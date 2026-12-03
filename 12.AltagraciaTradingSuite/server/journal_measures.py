# journal_measures.py - Las medidas del Observador de App 1 para un trade real (paso 4 de la integracion, 12/11/2026).
#
# Usa measures.py de App 1 sin copiarlo (compute, row_at, read_row): las 58 medidas de 15m, 1h y 4h al cerrar la
# ultima vela de 15m anterior a la decision, con las velas de Bybit. Solo usan lo cerrado antes de ese momento.
# Suma lo maximo a favor y en contra del trade, en R del SL inicial, con velas de 5 minutos.
# Desde el 13/11/2026 (version 2) el delta lee tambien los dias de la nube y el PC donde falta el oficial, y el interes
# abierto es la serie local de App 1 mas lo que le falta de Bybit (journal_reading.oi_series). Antes, en los dias
# recientes ambos quedaban vacios. Las medidas guardadas de la version anterior se vuelven a calcular.
# Desde el 20/11/2026 (version 3) suma las de Williams y la estructura SMC (wise_smc_measures.py), con las mismas velas.
# Desde el 02/12/2026 (version 4) suma los indicadores testigo (watch_measures.py): EMA, VWAP, Lector VPA, Elementos OF,
# liquidaciones, Hyperliquid, funding, BTC y regimen, en todos los trades (manuales y de la central). Y (fase 3) las
# mismas medidas al abrirse y al cerrarse la posicion (`moments`), con la trayectoria del trade vela a vela.
import asyncio
import math
import time
from typing import Any, Dict, List

import numpy as np
from starlette.concurrency import run_in_threadpool

import book_measures  # medidas del libro grabado por la suite (13/11/2026)
import candles
import journal_reading
import measures  # App 1 (su backend esta en sys.path)
import market_routes
import watch_measures  # los indicadores testigo (02/12/2026)
import wise_smc_measures  # Williams y estructura SMC con williams.py y smc.py de App 1 (20/11/2026)

MEASURES_VERSION = 6  # 03/12: las liquidaciones de 30 dias de las monedas de la suite (Coinalyze) ya estan
BTC = "BTCUSDT"
MINUTE = 60000
DAY = 86400000
INTERVALS = {"5m": "5", "15m": "15", "1h": "60", "4h": "240"}
HISTORY_DAYS = {"15m": 45, "1h": 130, "4h": 400}  # lo que las medidas miran hacia atras (volumen por hora: 30 dias)
MAX_DAYS = {"5m": 30, "15m": 150, "1h": 450, "4h": 900}
CACHE_SECONDS = 600
_cache: Dict[tuple, tuple] = {}
_lock = asyncio.Lock()


# Las velas se piden en tramos de FETCH_STEP_DAYS dias (03/12): cada trade pide los dias de su edad, y con la cuenta
# exacta en la clave dos trades de la misma moneda casi nunca compartian el pedido (unos 11 s de Bybit por trade). Un
# pedido mas largo y fresco de la misma moneda y marco sirve recortado a los dias pedidos, desde la misma hora de fin
# (las mismas velas que daria klines con esos dias en ese momento)
FETCH_STEP_DAYS = 30


async def _candles(symbol: str, tag: str, days: int) -> List[Dict[str, Any]]:
    now = time.time()
    for (sym, tg, have), (t, end_ms, rows) in list(_cache.items()):
        if sym == symbol and tg == tag and have >= days and now - t < CACHE_SECONDS:
            start = end_ms - days * DAY
            return [r for r in rows if r["timestamp"] >= start]
    fetch = int(min(MAX_DAYS.get(tag, days), max(days, math.ceil(days / FETCH_STEP_DAYS) * FETCH_STEP_DAYS)))
    end_ms = int(time.time() * 1000)
    rows = await candles.klines(symbol, INTERVALS[tag], fetch)
    _cache[(symbol, tag, fetch)] = (time.time(), end_ms, rows)
    for old in [k for k, (t, _, _) in _cache.items() if time.time() - t > CACHE_SECONDS]:
        _cache.pop(old, None)
    start = end_ms - days * DAY
    return [r for r in rows if r["timestamp"] >= start]


def frame(rows: List[Dict[str, Any]]) -> Dict[str, np.ndarray]:
    """Velas cerradas en arreglos ordenados y sin repetidos, como read_candles de measures.py."""
    rows = [r for r in rows if not r.get("in_progress")]
    ts = np.array([r["timestamp"] for r in rows], dtype=np.int64)
    order = np.argsort(ts, kind="stable")
    ts = ts[order]
    keep = np.r_[np.diff(ts) > 0, True] if len(ts) else np.array([], dtype=bool)
    out = {"ts": ts[keep]}
    for key in ("open", "high", "low", "close", "volume"):
        out[key] = np.array([r[key] for r in rows], dtype=np.float64)[order][keep] if rows else np.array([])
    return out


def excursion(f5: Dict[str, np.ndarray], side: int, entry: float, stop: float, opened: int, closed: int):
    """Lo maximo a favor y en contra entre la apertura y el cierre, en R del SL inicial (velas de 5 minutos)."""
    risk = abs(entry - stop)
    if not risk or not len(f5["ts"]):
        return None, None
    mask = (f5["ts"] + 5 * MINUTE > opened) & (f5["ts"] < closed)
    if not mask.any():
        return None, None
    highs, lows = f5["high"][mask], f5["low"][mask]
    best = (highs.max() - entry) if side > 0 else (entry - lows.min())
    worst = (lows.min() - entry) if side > 0 else (entry - highs.max())
    return round(float(best / risk), 3), round(float(worst / risk), 3)


TRAJ_MAX = 600      # puntos de la trayectoria: con mas velas de 5 minutos se juntan de a varias


def trajectory(f5: Dict[str, np.ndarray], side: int, entry: float, stop: float, opened: int, closed: int) -> Dict[str, Any]:
    """
    La trayectoria del trade vela a vela (fase 3, 02/12/2026): en R del SL inicial, con velas de 5 minutos entre la
    apertura y el cierre (o ahora): por vela, el cierre (`r`), lo mejor (`hi`) y lo peor (`lo`) a favor. Con mas de
    TRAJ_MAX velas se juntan de a varias. Y en resumen: a cuantos minutos de la apertura toco +1R por primera vez y
    -0.5R, cuando hizo lo mejor y lo peor, y lo peor antes de lo mejor.
    """
    risk = abs(entry - stop)
    if not risk or not len(f5["ts"]):
        return {}
    mask = (f5["ts"] + 5 * MINUTE > opened) & (f5["ts"] < closed)
    if not mask.any():
        return {}
    ts = f5["ts"][mask]
    r_close = side * (f5["close"][mask] - entry) / risk
    best_px, worst_px = (f5["high"][mask], f5["low"][mask]) if side > 0 else (f5["low"][mask], f5["high"][mask])
    r_hi, r_lo = side * (best_px - entry) / risk, side * (worst_px - entry) / risk
    n = len(ts)
    group = max(1, -(-n // TRAJ_MAX))
    cut = list(range(0, n, group))
    path = {"t0": int(ts[0]), "step": 5 * MINUTE * group,
            "r": [round(float(r_close[min(i + group, n) - 1]), 3) for i in cut],
            "hi": [round(float(r_hi[i:i + group].max()), 3) for i in cut],
            "lo": [round(float(r_lo[i:i + group].min()), 3) for i in cut]}

    def minutes_to(index):
        return None if index is None else round(max(0, int(ts[index]) + 5 * MINUTE - opened) / MINUTE)

    first = lambda cond: int(np.flatnonzero(cond)[0]) if cond.any() else None
    best_i, worst_i = int(np.argmax(r_hi)), int(np.argmin(r_lo))
    summary = {"to_1r_min": minutes_to(first(r_hi >= 1)), "to_2r_min": minutes_to(first(r_hi >= 2)),
               "to_minus_half_min": minutes_to(first(r_lo <= -0.5)),
               "best_min": minutes_to(best_i), "worst_min": minutes_to(worst_i),
               "worst_before_best": round(float(r_lo[:best_i + 1].min()), 3),
               "bars": n, "minutes": round((closed - opened) / MINUTE)}
    return {"path": path, "summary": summary}


async def moment(symbol, frames, table, at: int, side: int, planned, btc) -> Dict[str, Any]:
    """Todas las medidas en un momento (la decision, la apertura o el cierre), con lo cerrado antes de `at`."""
    row = measures.row_at(table, int(at))
    if row is None:
        return {}
    out = measures.read_row(table, row, side)
    try:
        out.update(await run_in_threadpool(wise_smc_measures.compute, frames, int(at), side, planned))
    except Exception:  # nunca impiden las demas medidas
        pass
    out.update(await run_in_threadpool(watch_measures.compute, frames, int(at), side, btc))
    # Los testigos que no salen de las velas (02/12): Elementos OF, liquidaciones, Hyperliquid y funding. Cada uno
    # que falle queda vacio y no impide los demas
    out.update(await watch_extra(symbol, int(at), side, price_at(frames, int(at))))
    for item in watch_measures.catalog():   # lo que no se pudo leer queda vacio ("—"), como las demas
        out.setdefault(item["key"], None)
    return {"values": out, "empty": empty_reasons(out, symbol), "candle": int(table["close_time"][row]), "at": int(at)}


def empty_reasons(values: Dict[str, Any], symbol: str) -> Dict[str, str]:
    """Por que quedo vacia una medida, solo cuando se sabe que no es un dato perdido (03/12, pedido del usuario: que no
    diga «—» lo que en realidad no habia). Las velas del momento existen: un FVG o un order block vacio es que no habia."""
    out: Dict[str, str] = {}
    for key, v in values.items():
        if v is not None:
            continue
        if key.startswith(("fvg_behind_", "fvg_ahead_")):
            out[key] = "ningún FVG"
        elif key.startswith("smc_ob_atr_") and values.get("smc_bias_" + key.rsplit("_", 1)[1]) is not None:
            out[key] = "ningún order block"
        elif key.startswith("since_signal_") and values.get("vol_rel_" + key.rsplit("_", 1)[1]) is not None:
            out[key] = "ninguno"
        elif key.startswith("w_btc_") and symbol == BTC:
            out[key] = "no aplica: es BTC"
    return out


async def trade_measures(trade: Dict[str, Any]) -> Dict[str, Any]:
    side = 1 if trade.get("side") == "Buy" else -1
    decision = trade.get("decision") or {}
    at = decision.get("at") or trade.get("opened_at")
    if not at or (trade.get("pre_existing") and not decision):
        return {"available": False, "reason": "Sin hora de decisión: la posición ya estaba abierta antes del journal."}
    now = int(time.time() * 1000)
    age = max(0.0, (now - at) / DAY)
    symbol = trade["symbol"]
    opened, closed = trade.get("opened_at"), trade.get("closed_at") if trade.get("status") == "closed" else None
    last = max(int(at), int(closed or 0))
    async with _lock:  # una a la vez: cada una pide varias paginas de velas a Bybit
        frames = {}
        for tag in ("15m", "1h", "4h"):
            days = int(min(MAX_DAYS[tag], math.ceil(age) + HISTORY_DAYS[tag]))
            frames[tag] = frame(await _candles(symbol, tag, days))
        if any(len(frames[t]["ts"]) < 60 for t in frames):
            return {"available": False, "reason": "Bybit no dio velas suficientes para las medidas."}
        # El OI hasta el ultimo momento que se mide: cada fila de la tabla lee solo el anterior a su vela
        oi = await journal_reading.oi_series(symbol, int(at) - journal_reading.OI_LOOKBACK_MS, last)
        table = await run_in_threadpool(measures.compute, symbol, frames, oi, True)
        if measures.row_at(table, int(at)) is None:
            return {"available": False, "reason": "La hora de la decisión queda fuera de las velas que se pudieron pedir."}
        # Los testigos (02/12): con BTC al lado para las demas monedas
        btc = None
        if symbol != BTC and not candles.is_stock(symbol):
            try:
                btc = {tag: frame(await _candles(BTC, tag, int(min(MAX_DAYS[tag], math.ceil(age) + HISTORY_DAYS[tag]))))
                       for tag in ("1h", "4h")}
            except Exception:
                btc = None
        # Williams y SMC con la entrada planeada en el panel (o la del trade)
        planned = (decision.get("order") or {}).get("entry") or trade.get("entry")
        first = await moment(symbol, frames, table, int(at), side, planned, btc)
        result = {
            "available": True, "version": MEASURES_VERSION, "decision_at": int(at), "decision_candle": first["candle"],
            "decision": first["values"], "empty": first.get("empty") or {},
            "complete": trade.get("status") == "closed", "moments": {},
        }
        # Fase 3 (02/12): las mismas medidas al abrirse la posicion y al cerrarse, si caen en otra vela de 15m
        for name, when in (("open", opened if not trade.get("pre_existing") else None), ("close", closed)):
            if not when:
                continue
            got = await moment(symbol, frames, table, int(when), side, trade.get("entry"), btc)
            if got and got["candle"] != first["candle"]:
                result["moments"][name] = got
            elif got:
                result["moments"][name] = {"same": "decision", "candle": got["candle"], "at": int(when)}
        entry, stop = trade.get("entry"), trade.get("initial_stop_loss")
        if entry and stop and opened and not trade.get("pre_existing"):
            days5 = int(min(MAX_DAYS["5m"], math.ceil((now - opened) / DAY) + 1))
            f5 = frame(await _candles(symbol, "5m", days5))
            result["best_r"], result["worst_r"] = excursion(f5, side, entry, stop, opened, closed or now)
            result["trajectory"] = trajectory(f5, side, entry, stop, opened, closed or now)
    # Las del libro grabado por la suite: van con las demas, en el grupo "Libro". Sin libro de esas horas, "—"
    try:
        reasons: Dict[str, str] = {}
        result["decision"].update(await run_in_threadpool(book_measures.compute, trade, None, book_measures.executed_usd, reasons))
        if result.get("available") and reasons:
            result.setdefault("empty", {}).update(reasons)
    except Exception as e:  # el libro nunca impide las demas medidas
        result["book_error"] = str(e)[:200]
    return result


async def measure_at(symbol: str, at: int, side: int, planned=None) -> Dict[str, Any]:
    """
    Las medidas (las de App 1, Williams y SMC y los testigos) en cualquier momento, sin un trade: para la radiografia en
    vivo de una posicion abierta y para las señales de la central que miden las lecciones (03/12/2026). Lo cerrado antes
    de `at`. Los dias pedidos van de a semanas, asi varias señales de la misma moneda comparten las velas guardadas.
    """
    now = int(time.time() * 1000)
    weeks = math.ceil(max(0.0, (now - at) / DAY) / 7) * 7
    async with _lock:
        frames = {}
        for tag in ("15m", "1h", "4h"):
            frames[tag] = frame(await _candles(symbol, tag, int(min(MAX_DAYS[tag], weeks + HISTORY_DAYS[tag]))))
        if any(len(frames[t]["ts"]) < 60 for t in frames):
            return {"available": False, "reason": "Bybit no dio velas suficientes para las medidas."}
        oi = await journal_reading.oi_series(symbol, int(at) - journal_reading.OI_LOOKBACK_MS, int(at))
        table = await run_in_threadpool(measures.compute, symbol, frames, oi, True)
        if measures.row_at(table, int(at)) is None:
            return {"available": False, "reason": "La hora queda fuera de las velas que se pudieron pedir."}
        btc = None
        if symbol != BTC and not candles.is_stock(symbol):
            try:
                btc = {tag: frame(await _candles(BTC, tag, int(min(MAX_DAYS[tag], weeks + HISTORY_DAYS[tag]))))
                       for tag in ("1h", "4h")}
            except Exception:
                btc = None
        got = await moment(symbol, frames, table, int(at), side, planned, btc)
    if not got:
        return {"available": False, "reason": "Sin vela cerrada antes de esa hora."}
    return {"available": True, "values": got["values"], "candle": got["candle"], "at": int(at)}


def price_at(frames, at: int):
    """El cierre de la ultima vela de 15m cerrada antes de `at` (el precio que se conocia)."""
    f = frames.get("15m")
    if f is None:
        return None
    k = watch_measures.last_closed(f, "15m", at)
    return float(f["close"][k]) if k >= 0 else None


async def _funding(symbol: str, at: int) -> list:
    """Los cobros de funding de Bybit hasta `at` (los ultimos 200)."""
    await candles.bybit_turn()
    r = await candles.client().get(f"{market_routes.CONFIG['bybit_url']}/v5/market/funding/history",
                                   params={"category": "linear", "symbol": symbol, "endTime": at, "limit": 200})
    data = r.json()
    return (data.get("result") or {}).get("list") or [] if data.get("retCode") == 0 else []


async def watch_extra(symbol: str, at: int, side: int, price) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    jobs = [lambda: watch_measures.of_block(symbol, at, side)]
    if not candles.is_stock(symbol):
        jobs += [lambda: watch_measures.liq_block(symbol, at, side, price),
                 lambda: watch_measures.hl_block(market_routes.DATA, symbol, at, side, price)]
    for job in jobs:
        try:
            out.update(await run_in_threadpool(job))
        except Exception:
            pass
    if not candles.is_stock(symbol):
        try:
            out.update(watch_measures.funding_block(await _funding(symbol, at), at, side))
        except Exception:
            pass
    return out


def catalog() -> List[Dict[str, str]]:
    return measures.catalog() + book_measures.catalog() + wise_smc_measures.catalog() + watch_measures.catalog()
