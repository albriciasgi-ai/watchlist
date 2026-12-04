# candles.py - Velas de Bybit y validaciones comunes del servidor de la suite.
#
# Lo usan main.py (/api/historical) y market_routes.py (indicadores que calculan con velas).
# El cliente HTTP lo crea main.py al arrancar y lo deja aqui con set_client().
import asyncio
import contextvars
import re
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from fastapi import HTTPException

from settings import CONFIG

COLOMBIA_TZ = timezone(timedelta(hours=-5))
SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,20}$")
# Marcos de Bybit y sus minutos. D, W y M (16/11/2026, pedido del usuario): dia, semana (empieza el lunes 00:00 UTC)
# y mes (empieza el dia 1): el mes no mide siempre lo mismo, por eso el final de una vela sale de candle_end()
INTERVALS = {"1": 1, "5": 5, "15": 15, "60": 60, "240": 240, "D": 1440, "W": 10080, "M": 43200}
CALENDAR = ("D", "W", "M")
# Dias de velas por marco para el grafico en vivo (cada pedido a Bybit trae 1000 velas)
LIVE_DAYS = {"1": 3, "5": 10, "15": 30, "60": 120, "240": 365, "D": 1000, "W": 2600, "M": 3000}
DAY_MS = 86_400_000
CANDLE_CACHE_SECONDS = 5
# Pedidos a Bybit por segundo desde este servidor. Bybit cuenta en una ventana de 1 s y responde "Too many visits"
# (retCode 10006) si se pasa: con la pagina recien abierta, cinco marcos, el Swing y la Watchlist piden a la vez
BYBIT_PER_SECOND = 10
TOO_MANY_VISITS = 10006

# Acciones de EE. UU. (30/11/2026, fase 2): las velas de un símbolo sin USDT salen de esta fuente (stock_candles.py, en
# diferido) en lugar de Bybit. La pone main.py; sin ella, nada cambia
STOCK_SOURCE = None          # async (símbolo, marco, días) -> velas con la forma de klines()
STOCK_RE = re.compile(r"^[A-Z]{1,5}([.][A-Z]{1,2})?$")

_client: Optional[httpx.AsyncClient] = None
_cache = {}


def is_stock(symbol: str) -> bool:
    s = (symbol or "").upper()
    return STOCK_SOURCE is not None and not s.endswith("USDT") and bool(STOCK_RE.match(s))
_bybit_slots = deque()   # horas reservadas para los pedidos a Bybit, en orden (pueden estar en el futuro)
# Dos filas (04/12/2026): la de fondo (scanner, fotos del libro, Swing, informes...) y la de la pagina (lo que pide un
# pedido HTTP de la pagina: las velas del grafico, sus indicadores). Antes era una sola, y las velas del grafico
# esperaban de 5 a 12 s detras del trabajo de fondo. Cada fila tiene su limite de BYBIT_PER_SECOND: entre las dos son
# a lo sumo 20 por segundo, muy por debajo de lo que permite Bybit (600 cada 5 s por IP en los datos publicos).
_page_slots = deque()
PAGE_LANE = contextvars.ContextVar("bybit_page_lane", default=False)   # main.py lo pone en los pedidos de la pagina


def _reserve_bybit_slot(slots=None) -> float:
    """Reserva la hora de un pedido: en ningun segundo caben mas de BYBIT_PER_SECOND. Sin await: no se intercala."""
    slots = _bybit_slots if slots is None else slots
    now = time.monotonic()
    while slots and now - slots[0] >= 1.0:
        slots.popleft()
    slot = now
    if len(slots) >= BYBIT_PER_SECOND:
        slot = max(now, slots[-BYBIT_PER_SECOND] + 1.0)
    slots.append(slot)
    return slot


async def bybit_turn():
    """Espera el turno de un pedido a Bybit: a lo sumo BYBIT_PER_SECOND en cualquier segundo por fila, en orden de
    llegada. La fila es la de la pagina si el pedido sale de una ruta que atiende a la pagina (PAGE_LANE)."""
    wait = _reserve_bybit_slot(_page_slots if PAGE_LANE.get() else _bybit_slots) - time.monotonic()
    if wait > 0:
        await asyncio.sleep(wait)


def set_client(client: Optional[httpx.AsyncClient]):
    global _client
    _client = client


def client() -> httpx.AsyncClient:
    if _client is None:
        raise HTTPException(status_code=503, detail="servidor sin cliente HTTP")
    return _client


def symbol_code(symbol: str) -> str:
    symbol = (symbol or "").upper()
    if not SYMBOL_RE.match(symbol) and not is_stock(symbol):
        raise HTTPException(status_code=400, detail="simbolo invalido")
    return symbol


def interval_code(interval: str) -> str:
    """'15m', '1h', '4h', '60', '1D', '1W', '1M'... a la clave de Bybit ('15', '60', '240', 'D', 'W', 'M').
    '1M' (mayuscula) es el mes y '1m' el minuto: se mira antes de pasar a minusculas. Otro marco: 400."""
    raw = (str(interval) if interval is not None else "").strip()
    if raw in ("M", "1M") or raw.lower() in ("1mo", "mo", "43200"):
        return "M"
    if raw.lower() in ("d", "1d", "1440"):
        return "D"
    if raw.lower() in ("w", "1w", "10080"):
        return "W"
    text = raw.lower()
    if text.endswith("h") and text[:-1].isdigit():
        text = str(int(text[:-1]) * 60)
    elif text.endswith("m") and text[:-1].isdigit():
        text = text[:-1]
    if text not in INTERVALS:
        raise HTTPException(status_code=400, detail="marco no soportado")
    return text


def candle_end(ts: int, interval: str) -> int:
    """Donde termina la vela que empieza en ts (el mes, el dia 1 del mes siguiente)."""
    if interval == "M":
        d = datetime.fromtimestamp(ts / 1000, tz=timezone.utc)
        nxt = datetime(d.year + (d.month == 12), d.month % 12 + 1, 1, tzinfo=timezone.utc)
        return int(nxt.timestamp() * 1000)
    return int(ts) + INTERVALS[interval] * 60_000


def is_candle_start(ts: int, interval: str) -> bool:
    """Si ts es el comienzo de una vela del marco (la semana, el lunes; el mes, el dia 1), en UTC."""
    ts = int(ts)
    if interval in CALENDAR:
        if ts % DAY_MS:
            return False
        d = datetime.fromtimestamp(ts / 1000, tz=timezone.utc)
        return interval == "D" or (interval == "W" and d.weekday() == 0) or (interval == "M" and d.day == 1)
    return ts % (INTERVALS[interval] * 60_000) == 0


async def klines(symbol: str, interval: str, days: int):
    """Velas de Bybit de los ultimos `days` dias, en orden y con la forma del backend de App 1. Una accion: las de
    STOCK_SOURCE, en diferido."""
    if is_stock(symbol):
        return await STOCK_SOURCE(symbol.upper(), interval, days)
    end_ms = int(time.time() * 1000)
    return await klines_range(symbol, interval, end_ms - days * 86_400_000, end_ms)


async def klines_range(symbol: str, interval: str, start_ms: int, end_ms: int):
    """Velas de Bybit (no de acciones) desde `start_ms` hasta `end_ms`, con la forma de klines (03/12/2026: el journal
    mide lo que hizo el precio despues de una senal o de un cierre, desde esa hora y no desde ahora)."""
    out, cursor = [], int(start_ms)
    end_ms = int(end_ms)
    http = client()
    for _ in range(40):
        params = {"category": "linear", "symbol": symbol, "interval": interval, "start": cursor, "limit": 1000}
        # Bybit a veces tarda: tres intentos por pagina antes de responder 503 (antes era un error 500). Con "Too many
        # visits" se espera a que pase su ventana de 1 s y se vuelve a pedir
        for attempt in range(4):
            await bybit_turn()
            try:
                r = await http.get(f"{CONFIG['bybit_url']}/v5/market/kline", params=params)
                data = r.json()
            except (httpx.HTTPError, ValueError) as e:
                if attempt >= 2:
                    raise HTTPException(status_code=503, detail=f"Bybit no respondio las velas: {type(e).__name__}")
                await asyncio.sleep(1 + attempt)
                continue
            if data.get("retCode") == TOO_MANY_VISITS and attempt < 3:
                await asyncio.sleep(1.2 + attempt)
                continue
            break
        if data.get("retCode") != 0:
            raise HTTPException(status_code=502, detail=f"Bybit: {data.get('retMsg')}")
        batch = list(reversed(data["result"]["list"]))
        batch = [c for c in batch if int(c[0]) >= cursor]
        if not batch:
            break
        out.extend(batch)
        cursor = candle_end(int(batch[-1][0]), interval)
        if cursor > end_ms or len(batch) < 1000:
            break
    seen, candles = set(), []
    for c in out:
        ts = int(c[0])
        if ts in seen:
            continue
        seen.add(ts)
        candles.append({
            "timestamp": ts, "open": float(c[1]), "high": float(c[2]), "low": float(c[3]), "close": float(c[4]),
            "volume": float(c[5]), "in_progress": candle_end(ts, interval) > end_ms,
            "datetime_colombia": datetime.fromtimestamp(ts / 1000, tz=COLOMBIA_TZ).strftime("%Y-%m-%d %H:%M:%S"),
        })
    return candles


async def cached_klines(symbol: str, interval: str, days: int):
    """klines() con la misma cache corta de /api/historical: varios indicadores piden lo mismo a la vez."""
    days = max(1, min(int(days), LIVE_DAYS[interval]))
    key = (symbol, interval, days)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CANDLE_CACHE_SECONDS:
        return hit[1]
    candles = await klines(symbol, interval, days)
    _cache[key] = (time.time(), candles)
    return candles
