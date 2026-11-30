# El mapa de la Watchlist (29/11/2026, pedido del usuario: el mapa de calor con la curva de cada moneda dentro de cada
# cuadro). De cada moneda: el precio, el cambio de 24 h, el volumen de 24 h, el funding, el interes abierto, el rango de
# 24 h y la linea de sus ultimas 24 h (un cierre cada 30 min, de las velas de 15 min de Bybit).
#  - Los precios salen de los tickers del scanner si estan al dia (el scanner los pide cada 30 s para todos los
#    perpetuos, en una sola consulta). Si no, de una consulta propia a Bybit, a lo sumo cada 15 s.
#  - Las velas de 15 min de cada moneda se piden una vez por vela cerrada: entre cierres, la pagina suma a la linea el
#    precio de ahora.
#  - Una moneda que todavia no tiene su linea responde sin ella (`pending`) y se sigue pidiendo aparte: un pedido no
#    espera mas de unos segundos. Una que falla se vuelve a pedir pasado un minuto.
# Solo lee: no graba nada ni envia nada al bot.
import asyncio
import re
import time
from typing import Callable, Optional

from fastapi import APIRouter, HTTPException, Query

import candles
from scanner import parse_ticker   # la misma lectura de un ticker que usa el scanner
from settings import CONFIG

SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,24}USDT$")
MAX_SYMBOLS = 80
SCANNER_FRESH_MS = 90_000     # los tickers del scanner valen si tienen menos de 90 s
OWN_TICKERS_MS = 15_000       # los propios, una consulta cada 15 s como mucho
CANDLE_MS = 900_000           # velas de 15 min
DAY_MS = 86_400_000
CLOSE_GRACE_MS = 5_000        # Bybit da la vela cerrada unos segundos despues de su cierre
RETRY_MS = 60_000             # una moneda que fallo se vuelve a pedir pasado un minuto
EVERY = 2                     # un cierre cada 2 velas: cada 30 min


def _now_ms() -> int:
    return int(time.time() * 1000)


def build_curve(rows: list, now: int) -> Optional[dict]:
    """La linea de 24 h de una moneda con sus velas de 15 min (las de candles.klines, en orden): la apertura de hace 24 h,
    un cierre cada 30 min hasta la ultima vela cerrada (incluida), y el maximo y el minimo de las 24 h, con la vela en
    curso."""
    closed = [r for r in rows or [] if not r.get("in_progress")]
    window = [r for r in closed if r["timestamp"] >= now - DAY_MS][-96:]
    if len(window) < 2:
        return None
    forming = [r for r in rows or [] if r.get("in_progress") and r["timestamp"] > window[-1]["timestamp"]]
    span = window + forming
    closes = [r["close"] for r in window][::-1][::EVERY][::-1]   # la ultima cerrada siempre entra
    return {
        "open24": window[0]["open"], "closes": closes, "t0": window[0]["timestamp"], "last_t": window[-1]["timestamp"],
        "step_ms": CANDLE_MS * EVERY, "high24": max(r["high"] for r in span), "low24": min(r["low"] for r in span),
    }


async def _bybit_tickers() -> list:
    """Todos los tickers de los perpetuos lineales, en una sola consulta."""
    await candles.bybit_turn()
    r = await candles.client().get(f"{CONFIG['bybit_url']}/v5/market/tickers", params={"category": "linear"})
    data = r.json()
    if data.get("retCode") != 0:
        raise RuntimeError(f"Bybit: {data.get('retMsg')}")
    return data.get("result", {}).get("list") or []


async def _bybit_15m(symbol: str) -> list:
    return await candles.klines(symbol, "15", 1)


class WatchMap:
    def __init__(self, ticker_source: Optional[Callable] = None, ticker_fetch: Optional[Callable] = None,
                 kline_fetch: Optional[Callable] = None, now: Optional[Callable] = None, wait_s: float = 4.0):
        self.ticker_source = ticker_source   # () -> (tickers por moneda, hora en ms) del scanner
        self._ticker_fetch = ticker_fetch or _bybit_tickers
        self._kline_fetch = kline_fetch or _bybit_15m
        self._now = now or _now_ms
        self.wait_s = wait_s
        self.own, self.own_at, self.own_error = {}, 0, None
        self.curves = {}       # moneda -> linea (build_curve) y cuando se pidio
        self.errors = {}       # moneda -> (hora, texto) del ultimo pedido que fallo
        self.inflight = {}     # moneda -> la tarea que pide sus velas
        self.lock = asyncio.Lock()
        self.stats = {"kline_requests": 0, "ticker_requests": 0}

    async def tickers(self, now: int):
        """Los tickers mas frescos: los del scanner si estan al dia, si no los propios (a lo sumo una consulta cada 15 s)."""
        if self.ticker_source:
            try:
                got, at = self.ticker_source()
                if got and at and now - at <= SCANNER_FRESH_MS:
                    return got, "scanner", at
            except Exception:   # el scanner no tiene que romper el mapa
                pass
        if self.own and now - self.own_at < OWN_TICKERS_MS:
            return self.own, "bybit", self.own_at
        async with self.lock:
            if not (self.own and self._now() - self.own_at < OWN_TICKERS_MS):
                self.stats["ticker_requests"] += 1
                try:
                    out = {}
                    for t in await self._ticker_fetch():
                        sym = t.get("symbol") or ""
                        if SYMBOL_RE.match(sym):
                            p = parse_ticker(t, {})
                            if p:
                                out[sym] = p
                    if not out:
                        raise RuntimeError("Bybit no dio tickers")
                    self.own, self.own_at, self.own_error = out, self._now(), None
                except Exception as e:
                    self.own_error = f"{type(e).__name__}: {e}"
        return self.own, "bybit", self.own_at

    def stale(self, symbol: str, now: int) -> bool:
        """Si hace falta pedir sus velas: no las tiene, o ya cerro otra vela de 15 min. Tras un fallo, espera un minuto."""
        err = self.errors.get(symbol)
        if err and now - err[0] < RETRY_MS:
            return False
        c = self.curves.get(symbol)
        if not c:
            return True
        return now >= c["last_t"] + 2 * CANDLE_MS + CLOSE_GRACE_MS

    async def _load(self, symbol: str):
        self.stats["kline_requests"] += 1
        try:
            rows = await self._kline_fetch(symbol)
            curve = build_curve(rows, self._now())
            if curve is None:
                raise RuntimeError("sin velas de las ultimas 24 h")
            self.curves[symbol] = curve
            self.errors.pop(symbol, None)
        except Exception as e:
            detail = getattr(e, "detail", None) or str(e) or type(e).__name__
            self.errors[symbol] = (self._now(), str(detail))
        finally:
            self.inflight.pop(symbol, None)

    def _ensure(self, symbol: str):
        task = self.inflight.get(symbol)
        if task is None:
            task = asyncio.create_task(self._load(symbol))
            self.inflight[symbol] = task
        return task

    async def view(self, symbols: list) -> dict:
        now = self._now()
        ticks, source, at = await self.tickers(now)
        tasks = [self._ensure(s) for s in symbols if self.stale(s, now)]
        if tasks:
            await asyncio.wait(tasks, timeout=self.wait_s)
        coins = {}
        for s in symbols:
            t = ticks.get(s) or {}
            c = self.curves.get(s)
            item = {"price": t.get("price"), "chg24": t.get("chg24h"), "turnover24h": t.get("turnover24h"),
                    "funding": t.get("funding"), "oi_usd": t.get("oi_usd")}
            if c:
                item.update({k: c[k] for k in ("open24", "closes", "t0", "last_t", "step_ms", "high24", "low24")})
            else:
                item["pending"] = s in self.inflight or s not in self.errors
            if s in self.errors:
                item["error"] = self.errors[s][1]
            coins[s] = item
        return {"at": self._now(), "tickers_at": at, "source": source, "tickers_error": self.own_error if source == "bybit" else None,
                "coins": coins}


def parse_symbols(text: str) -> list:
    out = []
    for raw in (text or "").split(","):
        s = raw.strip().upper()
        if SYMBOL_RE.match(s) and s not in out:
            out.append(s)
    return out[:MAX_SYMBOLS]


def make_router(watch: WatchMap) -> APIRouter:
    router = APIRouter()

    @router.get("/api/watch/map")
    async def watch_map_view(symbols: str = Query("", max_length=2400)):
        syms = parse_symbols(symbols)
        if not syms:
            raise HTTPException(status_code=400, detail="Faltan las monedas (symbols=BTCUSDT,ETHUSDT)")
        return await watch.view(syms)

    return router
