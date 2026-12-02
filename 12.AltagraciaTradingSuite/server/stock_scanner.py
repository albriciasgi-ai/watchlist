# stock_scanner.py - El scanner de acciones en diferido (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 4).
#
# Como el de cripto (scanner.py), pero con el reloj de las acciones (17.5 minutos atrás) y solo con el histórico del SIP:
# nada de lo que mide pasa del reloj.
#   - El universo, una vez por sesión: las acciones activas de NYSE, Nasdaq y ARCA (y BATS y AMEX) de Alpaca, de 5 USD o
#     más y con un volumen promedio de 20 sesiones de 20 M USD o más (las más líquidas primero, hasta 1,500). Siempre
#     entran las del registro de la suite. De cada una: el cierre anterior, el ATR diario de 14, el máximo y el mínimo de
#     20 sesiones, y su perfil de volumen (el volumen acumulado a cada cuarto de hora de las 10 sesiones anteriores) y el
#     ATR de 15 minutos, para el volumen relativo a su hora y el costo en R.
#   - Hoy: las velas de 1 minuto de todo el universo, minuto a minuto hasta el reloj (varias acciones por pedido): el
#     precio, la apertura, el máximo y el mínimo, el volumen, la VWAP de la sesión y la línea del mapa.
#   - El costo en R: el spread del NBBO al reloj (el último quote antes del reloj, de las que están en una lista) contra un
#     stop de 1 ATR de 15 minutos. Sin quote, sin costo.
# Listas (cada una con su regla a la vista):
#   - En juego: volumen relativo a su hora de 2 o más, con 2 M USD negociados o más;
#   - Hueco de apertura: abrió 2 % o más lejos del cierre anterior;
#   - Tendencia con fuerza: rompe el máximo o el mínimo de 20 sesiones, va 0.5 ATR diario o más desde la apertura en esa
#     dirección y del mismo lado de la VWAP;
#   - Mis acciones: las del registro de la suite.
# Una acción que deja de cumplir sigue en su lista 30 minutos (del reloj), marcada; las entradas y salidas quedan en
# data/stocks/scanner/events/<día>.jsonl y, cada 15 minutos del reloj, la foto de las listas en log/<día>.jsonl.gz, para
# juzgar el scanner después. Antes de abrir y con la bolsa cerrada muestra la última sesión.
# Solo mira: no envía nada al bot, no graba la cinta de estas acciones ni las agrega a la suite (eso, con «Agregar a la
# suite», que las suma al registro). SUITE_STOCK_SCANNER=0 lo apaga; sin esa variable vale SUITE_STOCKS.
import asyncio
import bisect
import gzip
import json
import math
import os
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import alpaca_data as ad
from stock_feed import day_start_ms, utc_day
from stocks import DAY_MS, MINUTE_MS, SYMBOL_RE

EXCHANGES = {"NYSE", "NASDAQ", "ARCA", "NYSEARCA", "BATS", "AMEX"}
LISTS = ("enjuego", "hueco", "tendencia", "mias")
LIST_NAMES = {"enjuego": "En juego", "hueco": "Hueco de apertura", "tendencia": "Tendencia con fuerza", "mias": "Mis acciones"}
DAILY_BACK_DAYS = 40              # días de calendario para tener 20 sesiones y el ATR de 14
PROFILE_SESSIONS = 10
QUARTER = 15 * MINUTE_MS
BATCH_DAILY = 200                 # acciones por pedido
BATCH_MINUTE = 250
CHUNK_MS = 60 * MINUTE_MS         # al ponerse al día, de a una hora
LOOP_S = 15
RETRY_UNIVERSE_MS = 5 * 60_000
SPREAD_EVERY_MS = 5 * MINUTE_MS   # del reloj
SPREAD_MAX = 40                   # quotes por vuelta
SNAPSHOT_EVERY_MS = 15 * MINUTE_MS
LINE_STEP_MIN = 5
EVENTS_MEMORY = 1000
DEFAULT_CONFIG = {
    "enabled": True,
    "min_price": 5.0,
    "min_adv_usd": 20_000_000,
    "max_universe": 1500,
    "rvol_min": 2.0,
    "min_dollar_today": 2_000_000,
    "gap_min_pct": 2.0,
    "trend_atr_min": 0.5,
    "stop_atr15": 1.0,
    "hold_min": 30,
}
NUMBERS = {
    "min_price": (1, 1000, False), "min_adv_usd": (1_000_000, 5_000_000_000, False), "max_universe": (50, 3000, True),
    "rvol_min": (1.0, 20.0, False), "min_dollar_today": (0, 1_000_000_000, False), "gap_min_pct": (0.5, 50.0, False),
    "trend_atr_min": (0.1, 5.0, False), "stop_atr15": (0.25, 5.0, False), "hold_min": (0, 390, True),
}


def _env_off() -> bool:
    return os.environ.get("SUITE_STOCK_SCANNER", os.environ.get("SUITE_STOCKS", "1")) == "0"


def clean_config(body: dict, current: dict) -> dict:
    out = dict(current)
    for k, v in (body or {}).items():
        if k == "enabled":
            if not isinstance(v, bool):
                raise ValueError("enabled debe ser verdadero o falso")
            out[k] = v
        elif k in NUMBERS:
            lo, hi, integer = NUMBERS[k]
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not lo <= v <= hi:
                raise ValueError(f"{k} va de {lo} a {hi}")
            if integer and v != int(v):
                raise ValueError(f"{k} debe ser un entero")
            out[k] = int(v) if integer else float(v)
        else:
            raise ValueError(f"campo desconocido: {k}")
    return out


# ---------- cuentas (sin red ni archivos, para probarlas) ----------
def daily_stats(bars: list) -> Optional[dict]:
    """Del histórico diario (las sesiones anteriores, en orden): cierre anterior, ATR de 14, 20 sesiones y el volumen
    promedio en dólares. None con menos de 15 sesiones."""
    if len(bars) < 15:
        return None
    last = bars[-20:]
    trs = []
    for i in range(1, len(bars)):
        h, l, pc = bars[i]["h"], bars[i]["l"], bars[i - 1]["c"]
        trs.append(max(h - l, abs(h - pc), abs(l - pc)))
    atr = sum(trs[-14:]) / min(14, len(trs))
    return {"prev_close": bars[-1]["c"], "prev_high": bars[-1]["h"], "prev_low": bars[-1]["l"], "atr_d": atr,
            "hi20": max(b["h"] for b in last), "lo20": min(b["l"] for b in last),
            "adv_usd": sum(b["c"] * b["v"] for b in last) / len(last), "sessions": len(bars)}


def volume_profile(bars15: list, sessions: list) -> Optional[dict]:
    """bars15: velas de 15 minutos (t, h, l, c, v) de las sesiones anteriores; sessions: [{open, close}] de esas sesiones
    (solo las completas, de 6.5 h). Da el volumen acumulado promedio a cada cuarto de hora desde la apertura (26 marcas) y
    el ATR de 15 minutos (el promedio de los últimos 14 rangos verdaderos de la sesión regular)."""
    if not bars15 or not sessions:
        return None
    by_t = sorted(bars15, key=lambda b: b["t"])
    marks = [0.0] * 26
    used = 0
    for s in sessions:
        if s["close"] - s["open"] != 390 * MINUTE_MS:
            continue
        rows = [b for b in by_t if s["open"] <= b["t"] < s["close"]]
        if len(rows) < 20:
            continue
        acc = [0.0] * 26
        for b in rows:
            k = int((b["t"] - s["open"]) // QUARTER)
            if 0 <= k < 26:
                acc[k] += b["v"]
        run = 0.0
        for k in range(26):
            run += acc[k]
            marks[k] += run
        used += 1
    if not used:
        return None
    rth = [b for b in by_t if any(s["open"] <= b["t"] < s["close"] for s in sessions)]
    trs = []
    for i in range(1, len(rth)):
        trs.append(max(rth[i]["h"] - rth[i]["l"], abs(rth[i]["h"] - rth[i - 1]["c"]), abs(rth[i]["l"] - rth[i - 1]["c"])))
    atr15 = sum(trs[-14:]) / min(14, len(trs)) if trs else None
    return {"cum": [m / used for m in marks], "days": used, "atr15": atr15}


def expected_volume(cum: list, elapsed_ms: int) -> Optional[float]:
    """El volumen acumulado típico a elapsed_ms desde la apertura (lineal entre cuartos de hora)."""
    if not cum or elapsed_ms <= 0:
        return None
    x = min(elapsed_ms, 26 * QUARTER) / QUARTER
    k = int(x)
    lo = cum[k - 1] if k >= 1 else 0.0
    hi = cum[k] if k < 26 else cum[25]
    return lo + (hi - lo) * (x - k)


def add_bar(day_state: dict, b: dict, open_ms: int) -> None:
    """Suma una vela de 1 minuto (t, o, h, l, c, v, vw) al día de una acción."""
    if day_state.get("last_t") is not None and b["t"] <= day_state["last_t"]:
        return
    if day_state.get("o") is None:
        day_state.update(o=b["o"], h=b["h"], l=b["l"], v=0.0, dv=0.0, t0=b["t"], line=[])
    day_state["h"] = max(day_state["h"], b["h"])
    day_state["l"] = min(day_state["l"], b["l"])
    day_state["c"] = b["c"]
    day_state["v"] += b["v"]
    day_state["dv"] += (b.get("vw") or b["c"]) * b["v"]
    if ((b["t"] - open_ms) // MINUTE_MS) % LINE_STEP_MIN == 0 or not day_state["line"]:
        day_state["line"].append(b["c"])
        day_state["line_last"] = None
    else:
        day_state["line_last"] = b["c"]
    day_state["last_t"] = b["t"]


def metrics_of(sym: str, uni: dict, st: dict, elapsed_ms: int) -> Optional[dict]:
    """Las medidas de una acción al reloj (None si todavía no negoció hoy)."""
    if not st or st.get("o") is None:
        return None
    pc, atr = uni.get("prev_close"), uni.get("atr_d")
    c, o = st["c"], st["o"]
    exp = expected_volume((uni.get("profile") or {}).get("cum"), elapsed_ms)
    vwap = st["dv"] / st["v"] if st["v"] else None
    m = {"symbol": sym, "price": c, "open": o, "high": st["h"], "low": st["l"], "volume": st["v"], "dollar": st["dv"],
         "prev_close": pc, "chg": c / pc - 1 if pc else None, "gap": o / pc - 1 if pc else None,
         "from_open": c / o - 1 if o else None, "move_atr": (c - o) / atr if atr else None,
         "range_atr": (st["h"] - st["l"]) / atr if atr else None, "rvol": st["v"] / exp if exp else None,
         "vwap": vwap, "vwap_side": (1 if c > vwap else -1 if c < vwap else 0) if vwap else 0,
         "break20": 1 if uni.get("hi20") and c > uni["hi20"] else -1 if uni.get("lo20") and c < uni["lo20"] else 0,
         "adv_usd": uni.get("adv_usd"), "atr_d": atr, "atr15": (uni.get("profile") or {}).get("atr15"),
         "last_t": st.get("last_t")}
    if m["gap"] and o != pc:
        m["gap_fill"] = (o - c) / (o - pc)        # parte del hueco ya cerrada (1 = volvió al cierre anterior)
    return m


def rule_hits(m: dict, cfg: dict) -> dict:
    """Las listas cuya regla cumple, con su dirección."""
    out = {}
    if m.get("rvol") is not None and m["rvol"] >= cfg["rvol_min"] and (m.get("dollar") or 0) >= cfg["min_dollar_today"]:
        out["enjuego"] = 1 if (m.get("from_open") or 0) > 0 else -1 if (m.get("from_open") or 0) < 0 else 0
    if m.get("gap") is not None and abs(m["gap"]) * 100 >= cfg["gap_min_pct"]:
        out["hueco"] = 1 if m["gap"] > 0 else -1
    b, mv = m.get("break20", 0), m.get("move_atr")
    if b and mv is not None and mv * b >= cfg["trend_atr_min"] and m.get("vwap_side") == b:
        out["tendencia"] = b
    return out


def _pct(x, digits=1):
    return f"{x * 100:+.{digits}f}%"


def chips_of(m: dict, lista: str) -> list:
    out = []
    add = lambda text, title: out.append({"text": text, "title": title})   # noqa: E731
    if m.get("rvol") is not None and lista in ("enjuego", "mias", "hueco"):
        add(f"vol ×{m['rvol']:.1f}", "Volumen de hoy contra el típico a esta hora (10 sesiones anteriores)")
    if lista == "hueco" and m.get("gap") is not None:
        add(f"hueco {_pct(m['gap'])}", "La apertura contra el cierre anterior")
        if m.get("gap_fill") is not None:
            add(f"cerrado {max(0, min(1, m['gap_fill'])) * 100:.0f}%", "Parte del hueco que el precio ya devolvió")
    if lista == "tendencia":
        add("máx. 20 s" if m.get("break20", 0) > 0 else "mín. 20 s", "Rompe el máximo o el mínimo de las 20 sesiones anteriores")
        if m.get("move_atr") is not None:
            add(f"{m['move_atr']:+.1f} ATR", "Desde la apertura, en ATR diario")
    if lista == "enjuego" and m.get("from_open") is not None:
        add(f"{_pct(m['from_open'])} desde la apertura", "Cambio desde la apertura de la sesión")
    if m.get("cost_r") is not None:
        add(f"{m['cost_r']:.2f} R", f"El spread al reloj en R de un stop de 1 ATR de 15 minutos ({m.get('spread_bps', 0):.1f} bps)")
    return out


# ---------- el scanner ----------
class StockScanner:
    def __init__(self, folder: Path, registry, calendar, stock_candles, now=None, fetch_assets=None, fetch_bars=None,
                 fetch_quote=None):
        self.folder = Path(folder) / "scanner"
        self.registry = registry
        self.calendar = calendar
        self.candles = stock_candles
        self._now = now or (lambda: int(time.time() * 1000))
        self._fetch_assets = fetch_assets or self._rest_assets
        self._fetch_bars = fetch_bars or self._rest_bars
        self._fetch_quote = fetch_quote or self._rest_quote
        self.config = dict(DEFAULT_CONFIG)
        self.config_error = None
        self._load_config()
        self.universe = {"day": None, "stocks": {}, "built_at": None, "assets": 0}
        self.today = {"day": None, "upto": None, "s": {}}
        self.metrics = {}
        self.members = {k: {} for k in ("enjuego", "hueco", "tendencia")}
        self.order = {k: [] for k in LISTS}
        self.spreads = {}               # símbolo -> {"bps", "at"} (al reloj)
        self.events = []
        self.errors = []
        self.building = None            # lo que está haciendo ahora, en palabras
        self.retry_at = 0
        self.spread_at = 0
        self.snapshot_at = 0
        self.cycle = None
        self._task = None
        self._lock = asyncio.Lock()

    # --- configuración ---
    def _cfg_path(self):
        return self.folder / "config.json"

    def _load_config(self):
        try:
            data = json.loads(self._cfg_path().read_text(encoding="utf-8"))
            self.config = clean_config(data, DEFAULT_CONFIG)
        except FileNotFoundError:
            pass
        except Exception as e:
            self.config_error = f"config.json ilegible ({e}): se usan los valores de fábrica"

    def set_config(self, body: dict) -> dict:
        new = clean_config(body, self.config)
        self.folder.mkdir(parents=True, exist_ok=True)
        tmp = self._cfg_path().with_suffix(".tmp")
        tmp.write_text(json.dumps(new, indent=1), encoding="utf-8")
        os.replace(tmp, self._cfg_path())
        changed_universe = any(new[k] != self.config[k] for k in ("min_price", "min_adv_usd", "max_universe"))
        self.config = new
        self.config_error = None
        if changed_universe:
            self.universe["day"] = None          # se arma otra vez con el filtro nuevo
            self.retry_at = 0
        self._evaluate()
        return new

    def _error(self, text: str):
        self.errors.append({"at": self._now(), "text": text[:300]})
        self.errors = self.errors[-20:]

    # --- Alpaca ---
    async def _rest_assets(self) -> list:
        rows = await ad._get(ad._trading_url(), "/v2/assets", {"status": "active", "asset_class": "us_equity"})
        return rows if isinstance(rows, list) else []

    async def _rest_bars(self, symbols: list, timeframe: str, start: int, end: int) -> dict:
        params = {"symbols": ",".join(symbols), "timeframe": timeframe, "start": ad.iso(start), "end": ad.iso(end),
                  "limit": ad.PAGE_LIMIT, "feed": "sip", "adjustment": "split", "sort": "asc"}
        out = {}
        async for page in ad._pages(ad._data_url(), "/v2/stocks/bars", params, "bars"):
            if isinstance(page, dict):
                for sym, rows in page.items():
                    out.setdefault(sym, []).extend(
                        {"t": ad.ts_us(b["t"]) // 1000, "o": b["o"], "h": b["h"], "l": b["l"], "c": b["c"], "v": b["v"],
                         "vw": b.get("vw")} for b in rows)
        return out

    async def _rest_quote(self, symbol: str, end: int) -> Optional[dict]:
        """El último quote del NBBO antes del reloj (del histórico: nada posterior)."""
        params = {"start": ad.iso(end - 60_000), "end": ad.iso(end), "limit": 1, "feed": "sip", "sort": "desc"}
        body = await ad._get(ad._data_url(), f"/v2/stocks/{symbol}/quotes", params)
        rows = body.get("quotes") or []
        if not rows:
            return None
        q = rows[0]
        return {"bid": float(q.get("bp") or 0), "ask": float(q.get("ap") or 0)}

    # --- el universo de la sesión ---
    def _sessions_before(self, day: str, count: int) -> list:
        out = []
        d = date.fromisoformat(day)
        for _ in range(count * 3 + 10):
            d -= timedelta(days=1)
            b = self.calendar.bounds(d.isoformat())
            if b:
                out.append({"day": d.isoformat(), **b})
                if len(out) >= count:
                    break
        return sorted(out, key=lambda s: s["day"])

    def _uni_path(self, day: str) -> Path:
        return self.folder / "universe" / f"{day}.json"

    async def build_universe(self, day: str) -> None:
        cached = None
        try:
            cached = json.loads(self._uni_path(day).read_text(encoding="utf-8"))
        except (FileNotFoundError, ValueError):
            pass
        if cached and cached.get("filter") == self._filter_key():
            self.universe = {"day": day, "stocks": cached["stocks"], "built_at": cached.get("built_at"),
                             "assets": cached.get("assets", 0)}
            return
        cfg = self.config
        self.building = "leyendo la lista de acciones de Alpaca"
        assets = await self._fetch_assets()
        reg = set(self.registry.all())
        names = sorted({a["symbol"] for a in assets if a.get("tradable") and a.get("exchange") in EXCHANGES
                        and SYMBOL_RE.match(str(a.get("symbol") or ""))} | reg)
        start = day_start_ms(day) - DAILY_BACK_DAYS * DAY_MS
        end = day_start_ms(day)
        stats = {}
        for i in range(0, len(names), BATCH_DAILY):
            self.building = f"velas diarias: {i} de {len(names)} acciones"
            got = await self._fetch_bars(names[i:i + BATCH_DAILY], "1Day", start, end)
            for sym, rows in got.items():
                rows = [r for r in rows if r["t"] < end]
                s = daily_stats(rows)
                if s:
                    stats[sym] = s
        keep = [s for s, v in stats.items() if v["prev_close"] >= cfg["min_price"] and v["adv_usd"] >= cfg["min_adv_usd"]]
        keep = sorted(keep, key=lambda s: -stats[s]["adv_usd"])[:cfg["max_universe"]]
        keep = sorted(set(keep) | (reg & set(stats)))
        sessions = self._sessions_before(day, PROFILE_SESSIONS)
        if sessions:
            p_start = sessions[0]["open"]
            for i in range(0, len(keep), BATCH_MINUTE // 2):
                self.building = f"perfil de volumen: {i} de {len(keep)} acciones"
                got = await self._fetch_bars(keep[i:i + BATCH_MINUTE // 2], "15Min", p_start, end)
                for sym, rows in got.items():
                    if sym in stats:
                        stats[sym]["profile"] = volume_profile(rows, sessions)
        stocks = {s: stats[s] for s in keep}
        self.universe = {"day": day, "stocks": stocks, "built_at": self._now(), "assets": len(names)}
        self._uni_path(day).parent.mkdir(parents=True, exist_ok=True)
        tmp = self._uni_path(day).with_suffix(".tmp")
        tmp.write_text(json.dumps({"filter": self._filter_key(), "built_at": self.universe["built_at"], "assets": len(names),
                                   "stocks": stocks}), encoding="utf-8")
        os.replace(tmp, self._uni_path(day))
        for old in sorted((self.folder / "universe").glob("*.json"))[:-5]:
            old.unlink(missing_ok=True)

    def _filter_key(self):
        return [self.config["min_price"], self.config["min_adv_usd"], self.config["max_universe"]]

    # --- el día ---
    async def pull(self, day: str, bounds: dict, clock: int) -> bool:
        """Pide las velas de 1 minuto del universo desde donde quedó hasta el reloj (de a una hora). True si sumó."""
        if self.today["day"] != day:
            self.today = {"day": day, "upto": bounds["open"], "s": {}}
            self.members = {k: {} for k in self.members}
            self.spreads = {}
        target = min(clock // MINUTE_MS * MINUTE_MS, bounds["close"])
        upto = self.today["upto"]
        if target <= upto:
            return False
        end = min(target, upto + CHUNK_MS)
        syms = sorted(self.universe["stocks"])
        if end < target:
            self.building = f"poniéndose al día: {(end - bounds['open']) // MINUTE_MS} de {(target - bounds['open']) // MINUTE_MS} minutos"
        for i in range(0, len(syms), BATCH_MINUTE):
            got = await self._fetch_bars(syms[i:i + BATCH_MINUTE], "1Min", upto, end)
            for sym, rows in got.items():
                st = self.today["s"].setdefault(sym, {})
                for b in sorted(rows, key=lambda r: r["t"]):
                    if upto <= b["t"] and b["t"] + MINUTE_MS <= end:
                        add_bar(st, b, bounds["open"])
        self.today["upto"] = end
        if end >= target:
            self.building = None
        return True

    async def measure_spreads(self, clock: int):
        """El spread al reloj de las que están en una lista o en el registro (hasta SPREAD_MAX)."""
        want = [s for name in ("enjuego", "hueco", "tendencia") for s in self.order.get(name, [])]
        want += [s for s in self.registry.all() if s in self.metrics]
        seen, todo = set(), []
        for s in want:
            if s not in seen:
                seen.add(s)
                todo.append(s)
        end = min(clock, self.today["upto"] or clock)
        for s in todo[:SPREAD_MAX]:
            try:
                q = await self._fetch_quote(s, end)
            except ad.AlpacaError as e:
                self._error(f"quote de {s}: {e}")
                continue
            if q and q["bid"] > 0 and q["ask"] >= q["bid"]:
                mid = (q["bid"] + q["ask"]) / 2
                self.spreads[s] = {"bps": (q["ask"] - q["bid"]) / mid * 1e4, "at": end}

    def _evaluate(self):
        day = self.today["day"]
        bounds = self.calendar.bounds(day) if day else None
        if not bounds:
            return
        elapsed = (self.today["upto"] or bounds["open"]) - bounds["open"]
        cfg = self.config
        metrics = {}
        for sym, uni in self.universe["stocks"].items():
            m = metrics_of(sym, uni, self.today["s"].get(sym), elapsed)
            if m is None:
                continue
            sp = self.spreads.get(sym)
            if sp and m.get("atr15") and m["price"]:
                m["spread_bps"] = sp["bps"]
                m["cost_r"] = (sp["bps"] / 1e4) / (cfg["stop_atr15"] * m["atr15"] / m["price"])
            metrics[sym] = m
        self.metrics = metrics
        now = self.today["upto"] or bounds["open"]
        hold = cfg["hold_min"] * MINUTE_MS
        hits = {sym: rule_hits(m, cfg) for sym, m in metrics.items()}
        for name in self.members:
            mem = self.members[name]
            for sym, h in hits.items():
                if name in h:
                    if sym not in mem:
                        mem[sym] = {"since": now, "last_ok": now, "dir": h[name]}
                        self._event("entra", name, sym, now)
                    else:
                        mem[sym].update(last_ok=now, dir=h[name], grace=False)
            for sym in list(mem):
                if mem[sym]["last_ok"] < now:
                    mem[sym]["grace"] = True
                    if now - mem[sym]["last_ok"] > hold or sym not in metrics:
                        del mem[sym]
                        self._event("sale", name, sym, now)
        key = {"enjuego": lambda s: -(metrics.get(s, {}).get("rvol") or 0),
               "hueco": lambda s: -abs(metrics.get(s, {}).get("gap") or 0),
               "tendencia": lambda s: -abs(metrics.get(s, {}).get("move_atr") or 0)}
        for name, mem in self.members.items():
            self.order[name] = sorted(mem, key=lambda s: (mem[s].get("grace", False), key[name](s)))
        reg = self.registry.all()
        self.order["mias"] = sorted([s for s in reg if s in metrics], key=lambda s: -(metrics[s].get("dollar") or 0)) + \
            [s for s in reg if s not in metrics]

    def _event(self, kind: str, lista: str, sym: str, at: int):
        m = self.metrics.get(sym) or {}
        e = {"at": at, "type": kind, "list": lista, "symbol": sym, "chips": [c["text"] for c in chips_of(m, lista)]}
        self.events.append(e)
        self.events = self.events[-EVENTS_MEMORY:]
        try:
            path = self.folder / "events" / f"{utc_day(at)}.jsonl"
            path.parent.mkdir(parents=True, exist_ok=True)
            with open(path, "a", encoding="utf-8") as fh:
                fh.write(json.dumps(e, ensure_ascii=False) + "\n")
        except OSError as err:
            self._error(f"registro de entradas: {err}")

    def _snapshot(self, at: int):
        listed = {s for name in ("enjuego", "hueco", "tendencia") for s in self.order[name]}
        row = {"at": at, "universe": len(self.universe["stocks"]), "lists": {k: self.order[k] for k in ("enjuego", "hueco", "tendencia")},
               "metrics": {s: {k: (round(v, 5) if isinstance(v, float) else v) for k, v in self.metrics[s].items()
                               if k in ("price", "chg", "gap", "rvol", "move_atr", "range_atr", "dollar", "cost_r", "break20", "vwap_side")}
                           for s in listed if s in self.metrics}}
        try:
            path = self.folder / "log" / f"{utc_day(at)}.jsonl.gz"
            path.parent.mkdir(parents=True, exist_ok=True)
            with gzip.open(path, "at", encoding="utf-8") as fh:
                fh.write(json.dumps(row) + "\n")
        except OSError as err:
            self._error(f"registro de las listas: {err}")

    async def step(self) -> None:
        """Una vuelta: el universo de la sesión, las velas hasta el reloj, las listas y los spreads."""
        if not self.config["enabled"] or not ad.configured():
            return
        async with self._lock:
            clock = self.candles.clock()
            day = self.candles.session_day(clock)
            bounds = self.calendar.bounds(day)
            if not bounds:
                return
            if self.universe["day"] != day:
                if self._now() < self.retry_at:
                    return
                try:
                    await self.build_universe(day)
                except ad.AlpacaError as e:
                    self._error(f"universo: {e}")
                    self.retry_at = self._now() + RETRY_UNIVERSE_MS
                    self.building = None
                    return
            t0 = time.time()
            try:
                added = await self.pull(day, bounds, clock)
            except ad.AlpacaError as e:
                self._error(f"velas de 1 minuto: {e}")
                return
            if added:
                self._evaluate()
                upto = self.today["upto"]
                if upto - self.spread_at >= SPREAD_EVERY_MS and not self.building:
                    await self.measure_spreads(clock)
                    self.spread_at = upto
                    self._evaluate()
                if upto - self.snapshot_at >= SNAPSHOT_EVERY_MS and not self.building:
                    self._snapshot(upto)
                    self.snapshot_at = upto
                self.cycle = {"at": self._now(), "clock": upto, "seconds": round(time.time() - t0, 1)}

    async def start(self):
        if self._task is None and not _env_off():
            self._task = asyncio.create_task(self._run())

    async def stop(self):
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):
                pass
            self._task = None

    async def _run(self):
        await asyncio.sleep(20)                  # deja pasar primero el minuto a minuto y el gráfico
        while True:
            try:
                await self.step()
            except Exception as e:
                self._error(f"{type(e).__name__}: {e}")
            await asyncio.sleep(1 if self.building else LOOP_S)

    # --- lectura ---
    def row(self, sym: str, lista: str) -> dict:
        m = self.metrics.get(sym) or {}
        mem = self.members.get(lista, {}).get(sym) if lista in self.members else None
        r = {k: m.get(k) for k in ("price", "chg", "gap", "from_open", "rvol", "move_atr", "range_atr", "dollar", "prev_close",
                                   "cost_r", "spread_bps", "break20", "vwap_side", "adv_usd", "gap_fill")}
        r.update(symbol=sym, chips=chips_of(m, lista), pending=not m, in_suite=sym in self.registry.all(),
                 nucleo=sym in self.registry.nucleo())
        if mem:
            r["member"] = {"since": mem["since"], "grace": bool(mem.get("grace")), "dir": mem.get("dir")}
        return r

    def rule_text(self, lista: str) -> str:
        cfg = self.config
        if lista == "enjuego":
            return (f"Volumen de hoy {cfg['rvol_min']:g} veces o más el típico a esta hora (10 sesiones anteriores), con "
                    f"{cfg['min_dollar_today'] / 1e6:g} M USD negociados o más. Ordena por el volumen relativo.")
        if lista == "hueco":
            return f"Abrió a {cfg['gap_min_pct']:g}% o más del cierre anterior. Ordena por el tamaño del hueco."
        if lista == "tendencia":
            return (f"Rompe el máximo o el mínimo de las 20 sesiones anteriores, va {cfg['trend_atr_min']:g} ATR diario o más "
                    "desde la apertura en esa dirección y del mismo lado de la VWAP de la sesión. Ordena por el recorrido.")
        return "Las acciones del registro de la suite, de más a menos dólares negociados hoy."

    def list_view(self, lista: str, limit: int = 50) -> dict:
        if lista not in LISTS:
            raise ValueError(f"lista es {', '.join(LISTS)}")
        syms = self.order.get(lista, [])[:max(1, min(int(limit), 200))]
        return {"success": True, "lista": lista, "name": LIST_NAMES[lista], "rule": self.rule_text(lista),
                "day": self.today["day"], "clock": self.today["upto"], "building": self.building,
                "total": len(self.order.get(lista, [])), "rows": [self.row(s, lista) for s in syms]}

    def stock(self, sym: str) -> dict:
        if sym not in self.universe["stocks"]:
            raise KeyError(sym)
        lists = [n for n in LISTS if sym in self.order.get(n, [])]
        uni = self.universe["stocks"][sym]
        return {"success": True, "lists": lists, "row": self.row(sym, lists[0] if lists else "mias"),
                "daily": {k: uni.get(k) for k in ("prev_close", "atr_d", "hi20", "lo20", "adv_usd", "sessions")},
                "atr15": (uni.get("profile") or {}).get("atr15"), "profile_days": (uni.get("profile") or {}).get("days")}

    def map_rows(self, symbols: list) -> dict:
        """Las acciones del scanner con la forma de /api/stocks/map (para las que no están en el registro)."""
        out = {}
        day = self.today["day"]
        b = self.calendar.bounds(day) if day else None
        for sym in symbols:
            st = self.today["s"].get(sym)
            uni = self.universe["stocks"].get(sym)
            if not st or st.get("o") is None or not uni:
                continue
            pc = uni.get("prev_close")
            line = list(st.get("line") or [])
            if st.get("line_last") is not None:
                line.append(st["line_last"])
            out[sym] = {"symbol": sym, "day": day, "live": True, "price": st["c"], "prev_close": pc, "open": st["o"],
                        "change_pct": round((st["c"] / pc - 1) * 100, 3) if pc else None,
                        "gap_pct": round((st["o"] / pc - 1) * 100, 3) if pc else None, "volume": round(st["v"]),
                        "high": st["h"], "low": st["l"], "line": line, "t0": st.get("t0") or (b or {}).get("open"),
                        "last_t": st.get("last_t"), "step_ms": LINE_STEP_MIN * MINUTE_MS, "clock": self.today["upto"],
                        "from_scanner": True}
        return out

    def status(self) -> dict:
        return {"success": True, "sends": False, "enabled": self.config["enabled"], "env_off": _env_off(),
                "configured": ad.configured(), "running": self._task is not None and self.config["enabled"],
                "day": self.today["day"], "universe_day": self.universe["day"], "universe": len(self.universe["stocks"]),
                "assets": self.universe.get("assets"), "built_at": self.universe.get("built_at"), "clock": self.today["upto"],
                "building": self.building, "cycle": self.cycle, "spreads": len(self.spreads),
                "lists": {k: len(v) for k, v in self.order.items()}, "errors": self.errors[-5:],
                "config_error": self.config_error}


def make_router(scanner: StockScanner):
    from fastapi import APIRouter, HTTPException, Request

    router = APIRouter()

    @router.get("/api/stocks/scanner/status")
    async def ss_status():
        return scanner.status()

    @router.get("/api/stocks/scanner/config")
    async def ss_config():
        return {"success": True, "config": scanner.config, "defaults": DEFAULT_CONFIG, "lists": LIST_NAMES, "sends": False}

    @router.post("/api/stocks/scanner/config")
    async def ss_set_config(request: Request):
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(400, "el cuerpo debe ser JSON")
        try:
            return {"success": True, "config": scanner.set_config(body)}
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.get("/api/stocks/scanner/list")
    async def ss_list(lista: str = "enjuego", limit: int = 50):
        try:
            return scanner.list_view(lista, limit)
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.get("/api/stocks/scanner/stock/{symbol}")
    async def ss_stock(symbol: str):
        s = (symbol or "").upper()
        if not SYMBOL_RE.match(s):
            raise HTTPException(400, "símbolo no válido")
        try:
            return scanner.stock(s)
        except KeyError:
            raise HTTPException(404, f"{s} no está en el universo del scanner de hoy")

    @router.get("/api/stocks/scanner/events")
    async def ss_events(limit: int = 50):
        return {"success": True, "events": list(reversed(scanner.events[-max(1, min(int(limit), 500)):]))}

    return router
