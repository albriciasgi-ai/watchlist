# stock_candles.py - Las velas de las acciones en diferido (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 2).
#
# El reloj de las acciones va 17 minutos atrás (el plan gratis no deja pedir los últimos 15 minutos del SIP, y el minuto
# tiene que estar completo): nada de lo que se entrega pasa de ese reloj.
#   - Días anteriores: velas del histórico de Alpaca (1 minuto para 1m y 5m; 15 minutos para los demás marcos), solo de
#     la sesión regular y ajustadas por splits, como las de App 1. Se guardan en memoria: no cambian.
#   - Hoy: las velas de 1 minuto que arma el minuto a minuto (live/bars), y en el núcleo, dentro del minuto en curso, los
#     trades de su cinta hasta el reloj: la vela se forma como pasó. Si el minuto a minuto no llegó, el histórico.
# Marcos: 1, 5 y 15 minutos (alineados a la hora UTC, como la apertura de las 09:30), 1 y 4 horas desde la apertura de
# cada sesión (la última más corta, como en App 1), día (medianoche de Nueva York), semana (lunes) y mes.
# candles.py la usa para /api/historical y los indicadores del servidor; stock_routes, para el vivo (stream), la cinta
# y el mapa.
import asyncio
import json
import time
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import numpy as np

import alpaca_data as ad
import alpaca_tape                      # App 1
from stock_feed import SIP_DELAY_MS, day_start_ms, utc_day
from stocks import DAY_MS, MINUTE_MS, StockPaths, et_to_utc_ms

# 17 minutos y medio: el minuto del reloj ya está completo y el minuto a minuto tuvo tiempo de pedirlo
STOCK_LAG_MS = SIP_DELAY_MS + 90_000
COLOMBIA_TZ = timezone(timedelta(hours=-5))
# Días anteriores: 1 minuto para 1m y 5m, 15 minutos hasta 4h y la vela diaria de Alpaca para día, semana y mes (sus
# precios salen de la sesión regular; su volumen incluye el pre y el post)
BASE = {"1": "1Min", "5": "1Min", "15": "15Min", "60": "15Min", "240": "15Min", "D": "1Day", "W": "1Day", "M": "1Day"}
MINUTES = {"1": 1, "5": 5, "15": 15, "60": 60, "240": 240}
HIST_CACHE = 60_000                 # días (de una acción y una base) en memoria
TODAY_REST_TTL_S = 60
# La cinta (con la forma de la de cripto, /api/book/tape): órdenes de 30 minutos, el percentil 99 como mínimo automático y
# lo comprado y vendido en los últimos 30 s. Una orden son los trades del mismo lado a 1 ms o menos (como alpaca_store)
TAPE_KEEP_MS = 30 * 60_000
TAPE_SUMMARY_MS = 30_000
TAPE_PCT = 99.0
ORDER_GAP_US = 1000
TAPE_CACHE = 4                      # acciones con su cinta en memoria
STOCK_TICK = 0.01
LINE_STEP_MIN = 5                   # la línea de la sesión del mapa: un cierre cada 5 minutos


def _bar(t, o, h, l, c, v):
    return {"t": int(t), "o": float(o), "h": float(h), "l": float(l), "c": float(c), "v": float(v)}


def candle_dict(t, o, h, l, c, v, in_progress):
    return {"timestamp": int(t), "open": o, "high": h, "low": l, "close": c, "volume": v, "in_progress": in_progress,
            "datetime_colombia": datetime.fromtimestamp(t / 1000, tz=COLOMBIA_TZ).strftime("%Y-%m-%d %H:%M:%S")}


class StockCandles:
    def __init__(self, paths: StockPaths, calendar, feed=None, now=None, fetch_bars=None):
        self.paths = paths
        self.calendar = calendar
        self.feed = feed
        self._now = now or (lambda: int(time.time() * 1000))
        self.lag_ms = STOCK_LAG_MS       # 0 con el vivo encendido (fase 7): el reloj sin atraso
        self._fetch_bars = fetch_bars or self._rest_bars
        self._hist = OrderedDict()       # (símbolo, base, día) -> barras de la sesión regular de un día pasado
        self._today = {}                 # día -> {"offset": bytes leídos, "bars": {símbolo: {t: barra}}}
        self._rest_today = {}            # (símbolo, día) -> (leído a las, {t: barra})
        self._tape = OrderedDict()       # símbolo -> órdenes de la cinta ya armadas
        self._closes = {}                # (símbolo, día) -> cierre del día (vela diaria de Alpaca, ajustada por splits)
        self._fetch_closes = None        # pruebas: async (símbolos, día) -> {símbolo: cierre}

    # --- el reloj ---
    def clock(self) -> int:
        return self._now() - self.lag_ms

    def ny_day(self, t_ms: int) -> str:
        """El día de Nueva York de un instante de la sesión regular (siempre cae en el mismo día UTC)."""
        return utc_day(t_ms)

    def bounds(self, day: str) -> Optional[dict]:
        return self.calendar.bounds(day)

    def session_day(self, clock: int) -> str:
        """El día de la última sesión que ya abrió al reloj: hoy, o la anterior antes de abrir y en los días sin bolsa
        (con el mercado cerrado se muestra la última sesión)."""
        today = utc_day(clock)
        b = self.bounds(today)
        if b and clock >= b["open"]:
            return today
        back = self._days_back(today, 10)
        return back[-1] if back else today

    def market_state(self, clock: int) -> dict:
        """Abierta, antes de abrir o cerrada, con el cierre o la próxima apertura (todo a la hora del reloj)."""
        today = utc_day(clock)
        b = self.bounds(today)
        if b and b["open"] <= clock < b["close"]:
            return {"state": "open", "close": b["close"], "half": b["half"]}
        if b and clock < b["open"]:
            return {"state": "pre", "open": b["open"], "day": today}
        nxt = self.calendar.next_day(today)
        nb = self.bounds(nxt) if nxt else None
        return {"state": "closed", "open": nb["open"] if nb else None, "day": nxt}

    # --- días pasados: el histórico de Alpaca ---
    async def _rest_bars(self, symbol: str, timeframe: str, start: int, end: int, adjustment: str = "split") -> list:
        params = {"timeframe": timeframe, "start": ad.iso(start), "end": ad.iso(end), "limit": ad.PAGE_LIMIT,
                  "feed": "sip", "adjustment": adjustment, "sort": "asc"}
        out = []
        async for rows in ad._pages(ad._data_url(), f"/v2/stocks/{symbol}/bars", params, "bars"):
            for b in rows:
                out.append(_bar(ad.ts_us(b["t"]) // 1000, b["o"], b["h"], b["l"], b["c"], b["v"]))
        return out

    def _rth(self, bars: list, day: str, base: str) -> list:
        b = self.bounds(day)
        if not b:
            return []
        if base == "1Day":
            return bars
        return [x for x in bars if b["open"] <= x["t"] < b["close"]]

    async def _past_days(self, symbol: str, base: str, days: list) -> dict:
        """{día: barras de la sesión regular} de días pasados, del caché o del histórico (un pedido por tramo seguido)."""
        out, missing = {}, []
        for d in days:
            key = (symbol, base, d)
            if key in self._hist:
                self._hist.move_to_end(key)
                out[d] = self._hist[key]
            else:
                missing.append(d)
        if missing:
            start = day_start_ms(min(missing))
            end = day_start_ms(max(missing)) + DAY_MS
            bars = await self._fetch_bars(symbol, base, start, end)
            by_day = {}
            for x in bars:
                by_day.setdefault(utc_day(x["t"]), []).append(x)
            for d in missing:
                rows = self._rth(by_day.get(d, []), d, base)
                self._hist[(symbol, base, d)] = rows
                out[d] = rows
            while len(self._hist) > HIST_CACHE:
                self._hist.popitem(last=False)
        return out

    # --- hoy: el minuto a minuto (o el histórico, si no llegó) ---
    def _read_today(self, day: str) -> dict:
        path = self.paths.live_bars(day)
        cur = self._today.setdefault(day, {"offset": 0, "bars": {}})
        if not path.exists():
            return cur["bars"]
        size = path.stat().st_size
        if size > cur["offset"]:
            with open(path, "rb") as fh:
                fh.seek(cur["offset"])
                chunk = fh.read(size - cur["offset"])
            end = chunk.rfind(b"\n") + 1
            cur["offset"] += end
            for line in chunk[:end].splitlines():
                try:
                    b = json.loads(line)
                except ValueError:
                    continue
                cur["bars"].setdefault(b["S"], {})[int(b["t"])] = _bar(b["t"], b["o"], b["h"], b["l"], b["c"], b["v"])
        for old in [d for d in self._today if d < day]:
            del self._today[old]
        return cur["bars"]

    def _feed_until(self) -> int:
        return int(getattr(self.feed, "cursor", 0) or 0) if self.feed is not None else 0

    async def today_minutes(self, symbol: str, day: str, upto: int) -> list:
        """Las velas de 1 minuto de la sesión regular de hoy que terminan hasta upto (minutos enteros)."""
        b = self.bounds(day)
        if not b:
            return []
        upto = min(upto, b["close"])
        if upto <= b["open"]:
            return []
        mine = self._read_today(day).get(symbol, {})
        # Sin velas del minuto a minuto (una acción del scanner que no está en el registro, fase 4): el histórico
        if self._feed_until() >= upto and mine:
            return [mine[t] for t in sorted(mine) if b["open"] <= t and t + MINUTE_MS <= upto]
        # el minuto a minuto no llegó hasta ahí (no corre, o se está poniendo al día): el histórico, un minuto en caché
        key = (symbol, day)
        hit = self._rest_today.get(key)
        if not hit or time.time() - hit[0] > TODAY_REST_TTL_S or (hit[1] and max(hit[1]) + MINUTE_MS < upto - MINUTE_MS):
            end = min(upto, self._now() - SIP_DELAY_MS) // MINUTE_MS * MINUTE_MS
            rows = await self._fetch_bars(symbol, "1Min", b["open"], end, "raw") if end > b["open"] else []
            hit = (time.time(), {x["t"]: x for x in rows})
            self._rest_today[key] = hit
        merged = dict(hit[1])
        merged.update(mine)
        return [merged[t] for t in sorted(merged) if b["open"] <= t and t + MINUTE_MS <= upto]

    def partial_minute(self, symbol: str, minute_start: int, clock: int) -> Optional[dict]:
        """Los trades del minuto en curso hasta el reloj, de la cinta del día (solo el núcleo)."""
        day = utc_day(minute_start)
        path = self.paths.live_rec(symbol, day)
        if self._feed_until() < minute_start + MINUTE_MS or not path.exists():
            return None
        n = path.stat().st_size // alpaca_tape.LIVE_DTYPE.itemsize
        if not n:
            return None
        rec = np.memmap(path, dtype=alpaca_tape.LIVE_DTYPE, mode="r", shape=(n,))
        t = rec["t"]
        a = int(np.searchsorted(t, minute_start * 1000, side="left"))
        e = int(np.searchsorted(t, clock * 1000, side="right"))
        if e <= a:
            return None
        part = np.array(rec[a:e])
        del rec
        ok = (part["f"] & alpaca_tape.NOPRICE) == 0
        px = part["p"][ok] if ok.any() else part["p"]
        p = px / alpaca_tape.PRICE_SCALE
        return _bar(minute_start, p[0], p.max(), p.min(), p[-1], float(part["q"].sum()) / alpaca_tape.QTY_SCALE)

    # --- armar velas ---
    def _key(self, t: int, interval: str) -> int:
        if interval in MINUTES and MINUTES[interval] < 60:
            step = MINUTES[interval] * MINUTE_MS
            return t - t % step
        day = utc_day(t)
        if interval in ("60", "240"):
            b = self.bounds(day)
            step = MINUTES[interval] * MINUTE_MS
            return b["open"] + (t - b["open"]) // step * step if b else t - t % step
        midnight = et_to_utc_ms(day, 0, ad.ny_offset_ms)
        if interval == "D":
            return midnight
        d = date.fromisoformat(day)
        if interval == "W":
            d -= timedelta(days=d.weekday())
        else:
            d = d.replace(day=1)
        return et_to_utc_ms(d.isoformat(), 0, ad.ny_offset_ms)

    def _end(self, key: int, interval: str) -> int:
        if interval in MINUTES:
            day = utc_day(key)
            end = key + MINUTES[interval] * MINUTE_MS
            if MINUTES[interval] >= 60:
                b = self.bounds(day)
                if b:
                    end = min(end, b["close"])
            return end
        day = date.fromisoformat(utc_day(key + 6 * 3_600_000))
        if interval == "D":
            nxt = day + timedelta(days=1)
        elif interval == "W":
            nxt = day + timedelta(days=7)
        else:
            nxt = (day.replace(day=28) + timedelta(days=4)).replace(day=1)
        return et_to_utc_ms(nxt.isoformat(), 0, ad.ny_offset_ms)

    def aggregate(self, bars: list, interval: str) -> list:
        out = []
        cur = None
        for x in bars:
            k = self._key(x["t"], interval)
            if cur is None or cur[0] != k:
                if cur is not None:
                    out.append(cur)
                cur = [k, x["o"], x["h"], x["l"], x["c"], x["v"]]
            else:
                cur[2] = max(cur[2], x["h"])
                cur[3] = min(cur[3], x["l"])
                cur[4] = x["c"]
                cur[5] += x["v"]
        if cur is not None:
            out.append(cur)
        return out

    def _days_back(self, end_day: str, days: int) -> list:
        out = []
        d = date.fromisoformat(end_day)
        for _ in range(max(1, days)):
            d -= timedelta(days=1)
            if self.calendar.day(d.isoformat()) is not None:
                out.append(d.isoformat())
        return sorted(out)

    async def candles(self, symbol: str, interval: str, days: int, clock: Optional[int] = None) -> list:
        """Velas de los últimos days días hasta el reloj (la última, en curso), con la forma de candles.klines."""
        clock = self.clock() if clock is None else int(clock)
        today = utc_day(clock)
        base = BASE[interval]
        past = await self._past_days(symbol, base, self._days_back(today, days))
        bars = [x for d in sorted(past) for x in past[d]]
        minute = clock // MINUTE_MS * MINUTE_MS
        if self.calendar.day(today) is not None:
            todays = await self.today_minutes(symbol, today, minute)
            part = self.partial_minute(symbol, minute, clock)
            if part:
                todays = todays + [part]
            bars += todays
        # armar las velas es lo que más pesa: en un hilo aparte, para no frenar los pedidos de la página (01/12)
        return await asyncio.to_thread(self._shape, bars, interval, clock)

    def _shape(self, bars: list, interval: str, clock: int) -> list:
        rows = self.aggregate(bars, interval)
        return [candle_dict(k, o, h, l, c, v, self._end(k, interval) > clock) for k, o, h, l, c, v in rows]

    async def stream(self, symbol: str, interval: str) -> dict:
        """Lo que el gráfico necesita cada pocos segundos: la vela en curso y la anterior, el último precio y su cambio
        contra el cierre de la sesión anterior."""
        clock = self.clock()
        # días hacia atrás para tener también la vela anterior (fines de semana y feriados de por medio)
        back = 5 if interval in MINUTES else (10 if interval in ("D", "W") else 70)
        rows = await self.candles(symbol, interval, back, clock)
        last = rows[-2:]
        price = rows[-1]["close"] if rows else None
        prev = (await self.prev_closes([symbol], clock)).get(symbol)
        return {"symbol": symbol, "clock": clock, "price": price, "prev_close": prev,
                "change_pct": round((price / prev - 1) * 100, 3) if price and prev else None,
                "klines": [{"start": r["timestamp"], "open": r["open"], "high": r["high"], "low": r["low"],
                            "close": r["close"], "volume": r["volume"], "confirm": not r["in_progress"]}
                           for r in last]}

    async def _rest_closes(self, symbols: list, day: str) -> dict:
        """El cierre de un día de varias acciones, en un pedido (la vela diaria del SIP, ajustada por splits)."""
        start = day_start_ms(day)
        params = {"symbols": ",".join(symbols), "timeframe": "1Day", "start": ad.iso(start),
                  "end": ad.iso(start + DAY_MS), "limit": ad.PAGE_LIMIT, "feed": "sip", "adjustment": "split",
                  "sort": "asc"}
        out = {}
        async for page in ad._pages(ad._data_url(), "/v2/stocks/bars", params, "bars"):
            if isinstance(page, dict):
                for sym, rows in page.items():
                    if rows:
                        out[sym] = float(rows[-1]["c"])
        return out

    async def prev_closes(self, symbols: list, clock: Optional[int] = None) -> dict:
        """El cierre de la sesión anterior a la última que abrió al reloj, de cada acción (None si no lo hay)."""
        clock = self.clock() if clock is None else int(clock)
        back = self._days_back(self.session_day(clock), 10)
        if not back:
            return {s: None for s in symbols}
        prev = back[-1]
        missing = [s for s in symbols if (s, prev) not in self._closes]
        if missing:
            fetch = self._fetch_closes or self._rest_closes
            got = await fetch(missing, prev)
            for s in missing:
                self._closes[(s, prev)] = got.get(s)
        return {s: self._closes.get((s, prev)) for s in symbols}

    # --- cinta y mapa ---
    def _orders(self, part: np.ndarray, base: int) -> dict:
        """Une los trades (en orden) en órdenes, como la cinta de cripto: del mismo lado y a ORDER_GAP_US o menos del
        anterior (los barridos ISO tocan varias bolsas en el mismo milisegundo). Un trade sin lado va solo."""
        side = part["side"].astype(np.int8)
        t = part["t"]
        new = np.ones(len(part), dtype=bool)
        if len(part) > 1:
            new[1:] = (side[1:] != side[:-1]) | (np.diff(t) > ORDER_GAP_US) | (side[1:] == 0)
        s = np.nonzero(new)[0]
        e = np.r_[s[1:], len(part)] - 1
        p = part["p"].astype(np.int64)
        q = part["q"].astype(np.int64)
        f = part["f"].astype(np.int64)
        usd = p.astype(np.float64) / alpaca_tape.PRICE_SCALE * (q.astype(np.float64) / alpaca_tape.QTY_SCALE)
        return {"t": t[s] // 1000, "side": side[s], "q": np.add.reduceat(q, s), "usd": np.add.reduceat(usd, s),
                "p0": p[s], "p1": p[e], "lo": np.minimum.reduceat(p, s), "hi": np.maximum.reduceat(p, s),
                "n": (e - s + 1).astype(np.int64), "fo": np.bitwise_or.reduceat(f, s),
                "fa": np.bitwise_and.reduceat(f, s), "i0": s.astype(np.int64) + base, "i1": e.astype(np.int64) + base}

    def _tape_orders(self, symbol: str, day: str, clock: int):
        """Las órdenes de la cinta del día entre clock - TAPE_KEEP_MS y el reloj, y la cinta abierta (para sus bolsas).
        Se guardan por acción y solo se suman los trades nuevos: en la apertura, NVDA pasa de 300 mil trades en 30
        minutos."""
        path = self.paths.live_rec(symbol, day)
        n = path.stat().st_size // alpaca_tape.LIVE_DTYPE.itemsize if path.exists() else 0
        if not n:
            self._tape.pop(symbol, None)
            return None, None
        rec = np.memmap(path, dtype=alpaca_tape.LIVE_DTYPE, mode="r", shape=(n,))
        t = rec["t"]
        end = int(np.searchsorted(t, clock * 1000, side="right"))
        start = int(np.searchsorted(t, (clock - TAPE_KEEP_MS) * 1000, side="left"))
        del t
        hit = self._tape.get(symbol)
        orders = None
        if hit and hit["day"] == day and hit["n"] <= n and hit["upto"] <= end and hit["orders"] is not None:
            old = hit["orders"]
            # La última orden puede seguir con los trades nuevos: se vuelve a armar desde su primer trade
            cut = int(old["i0"][-1]) if len(old["t"]) else hit["upto"]
            keep = old["i0"] < cut
            old = {k: v[keep] for k, v in old.items()}
            fresh = self._orders(np.array(rec[cut:end]), cut) if end > cut else None
            orders = old if fresh is None else {k: np.concatenate([old[k], fresh[k]]) for k in old}
        elif end > start:
            orders = self._orders(np.array(rec[start:end]), start)
        if orders is not None:
            alive = orders["t"] >= clock - TAPE_KEEP_MS
            orders = {k: v[alive] for k, v in orders.items()}
        self._tape[symbol] = {"day": day, "n": n, "upto": end, "orders": orders}
        self._tape.move_to_end(symbol)
        while len(self._tape) > TAPE_CACHE:
            self._tape.popitem(last=False)
        return orders, rec

    def tape(self, symbol: str, min_usd: float = 0.0, limit: int = 80) -> dict:
        """La cinta del núcleo hasta el reloj, con la forma de /api/book/tape (TapePanel): las órdenes grandes más
        recientes (sobre el percentil 99 de los últimos 30 minutos, o sobre min_usd) y lo comprado y vendido en los
        últimos 30 s. Además, de cada orden: sus bolsas, y si fue ISO, de lote impar, de subasta o fuera de la agresión."""
        clock = self.clock()
        day = utc_day(clock)
        out = {"symbol": symbol, "clock": clock, "min_usd": None, "auto": not min_usd, "orders": [],
               "buy_30s": 0.0, "sell_30s": 0.0, "count": 0}
        orders, rec = self._tape_orders(symbol, day, clock)
        if orders is None or not len(orders["t"]):
            out["note"] = ("sin trades de esta acción a esta hora (la cinta es solo del núcleo, en la sesión regular)"
                           if self.calendar.day(day) is not None else "la bolsa no abre hoy")
            return out
        usd = orders["usd"]
        out["count"] = int(len(usd))
        if min_usd and min_usd > 0:
            thr = float(min_usd)
        else:
            thr = float(np.percentile(usd, TAPE_PCT)) if len(usd) >= 50 else float("inf")
        out["min_usd"] = None if not np.isfinite(thr) else round(thr)
        recent = orders["t"] >= clock - TAPE_SUMMARY_MS
        out["buy_30s"] = round(float(usd[recent & (orders["side"] > 0)].sum()))
        out["sell_30s"] = round(float(usd[recent & (orders["side"] < 0)].sum()))
        big = np.nonzero(usd > thr if out["auto"] else usd >= thr)[0][-limit:][::-1]
        ps, tick = alpaca_tape.PRICE_SCALE, STOCK_TICK
        rows = []
        for k in big.tolist():
            side = int(orders["side"][k])
            fo, fa = int(orders["fo"][k]), int(orders["fa"][k])
            lo, hi = orders["lo"][k] / ps, orders["hi"][k] / ps
            xs = sorted({alpaca_tape.exchange_letter(int(c)) for c in rec["x"][orders["i0"][k]:orders["i1"][k] + 1]})
            rows.append({"t": int(orders["t"][k]), "side": "buy" if side > 0 else ("sell" if side < 0 else "none"),
                         "qty": round(float(orders["q"][k]) / alpaca_tape.QTY_SCALE, 2), "usd": round(float(usd[k])),
                         "p0": orders["p0"][k] / ps, "p1": orders["p1"][k] / ps, "lo": lo, "hi": hi,
                         "levels": int(round((hi - lo) / tick)) + 1, "trades": int(orders["n"][k]),
                         "x": "".join(xs), "iso": bool(fo & alpaca_tape.ISO), "odd": bool(fa & alpaca_tape.ODD),
                         "auction": bool(fo & alpaca_tape.AUCTION), "nodelta": bool(fa & alpaca_tape.NODELTA)})
        del rec
        out["orders"] = rows
        return out

    async def map_row(self, symbol: str, prev_close: Optional[float] = None) -> dict:
        """La acción en el mapa de la Watchlist: precio al reloj, cambio contra el cierre anterior, hueco de la apertura y
        la línea de la sesión (un cierre cada 5 minutos). Con el mercado cerrado, la última sesión."""
        clock = self.clock()
        day = self.session_day(clock)
        if prev_close is None:
            prev_close = (await self.prev_closes([symbol], clock)).get(symbol)
        if day == utc_day(clock):
            rows = await self.today_minutes(symbol, day, clock // MINUTE_MS * MINUTE_MS)
        else:
            rows = (await self._past_days(symbol, "1Min", [day])).get(day, [])
        price = rows[-1]["c"] if rows else prev_close
        opening = rows[0]["o"] if rows else None
        line = [x["c"] for x in rows[::LINE_STEP_MIN]]
        if rows and (len(rows) - 1) % LINE_STEP_MIN:
            line.append(rows[-1]["c"])
        return {"symbol": symbol, "day": day, "live": day == utc_day(clock) and bool(rows), "price": price,
                "prev_close": prev_close, "open": opening,
                "change_pct": round((price / prev_close - 1) * 100, 3) if price and prev_close else None,
                "gap_pct": round((opening / prev_close - 1) * 100, 3) if opening and prev_close else None,
                "volume": round(sum(x["v"] for x in rows)), "high": max((x["h"] for x in rows), default=None),
                "low": min((x["l"] for x in rows), default=None), "line": line,
                "t0": rows[0]["t"] if rows else None, "last_t": rows[-1]["t"] if rows else None,
                "step_ms": LINE_STEP_MIN * MINUTE_MS, "clock": clock}
