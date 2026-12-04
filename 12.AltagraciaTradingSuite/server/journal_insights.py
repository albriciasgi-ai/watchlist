# journal_insights.py - El seguimiento del journal (03/12/2026, pedido del usuario: «me gustan todas, hazlas completas»).
#
# Lo que el prototipo del lienzo mostro, con los datos de la suite:
#   - la radiografia de cada trade: 7 señales (tendencia, volumen, order flow, lectores, liquidaciones, multitud y BTC)
#     sacadas de las medidas que ya guarda el journal, con un veredicto y una linea sobre la salida;
#   - lo mejor y lo peor de cada trade (MFE/MAE), los stops barridos, el iman de las liquidaciones y el costo de entrar;
#   - las señales de la central que no se abrieron, simuladas con su salida, y lo amontonado;
#   - cada estrategia en vivo contra su backtest, que bloque sobra y como rinde segun el regimen de 4h;
#   - la radiografia en vivo de las posiciones abiertas y las lecciones que se prueban solas.
#
# Nada envia ni opera: solo lee el journal, la central, el bot (posiciones) y velas publicas de Bybit. Lo que ya no
# cambia (una señal resuelta, un stop medido a las 12 horas) queda guardado en data/journal/insights.
import asyncio
import json
import math
import os
import random
import re
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

import candles
import journal_measures
from journal_routes import group_of, trade_r, values_at
from journal_store import TRADE_ID_RE

MINUTE, HOUR, DAY = 60_000, 3_600_000, 86_400_000
TAKER = 0.00055
SIGNAL_HORIZON = 2 * DAY         # una señal simulada que no toca stop ni objetivo en 2 dias se cierra ahi
STOP_HORIZON = 12 * HOUR         # lo que hizo el precio tras un stop: las 12 horas siguientes
SIM_BATCH = 12                   # señales nuevas que se simulan por pedido (cada una pide velas a Bybit)
STOP_BATCH = 8
MEASURE_BATCH = 8
XRAY_BATCH = 4                   # radiografias de señales (lecciones) por pedido: cada una pide varias velas
MC_PATHS = 2000
# 04/12/2026, el servidor se paraba con los informes de 365 dias: los cuatro que simulan señales (señales, vivo contra
# backtest, bloques y regimen) pedian a la vez las velas de las mismas señales y llenaban la fila de Bybit
# (candles.bybit_turn, 10 por segundo y en orden de llegada) delante de las velas del grafico. Ahora la simulacion es
# de a un pedido por vez (el segundo usa lo que dejo el primero), lo de una señal aun abierta se guarda SIM_MEMO_S, y
# los informes tienen a lo sumo BACKGROUND_BYBIT pedidos a Bybit en la fila: el grafico pasa delante.
SIM_MEMO_S = 120
BACKGROUND_BYBIT = 2


# =============================================================== la radiografia =====

def _th(x, k=1.0):
    return None if x is None else math.tanh(float(x) * k)


def _mean(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def _ratio(a, b):
    """(delante − detrás) / (delante + detrás). Sin nada a ningún lado es 0 (neutral), no «sin dato» (03/12: Hyperliquid
    sin cuentas cerca salía «sin dato» en casi todas las monedas). Sin la medida, None."""
    if a is None or b is None:
        return None
    if a + b <= 0:
        return 0.0
    return (a - b) / (a + b)


def _word(score) -> str:
    if score is None:
        return "sin dato"
    return "a favor" if score > 0.15 else ("en contra" if score < -0.15 else "neutral")


TONE = {"a favor": "fav", "en contra": "con", "neutral": "neu", "sin dato": "nod"}

# Cada señal: su clave, su nombre y sus medidas (clave, etiqueta, tramo de la escala, peso en el puntaje). El puntaje es
# el promedio de tanh(valor * peso) de las que hay: positivo es a favor del trade, como las medidas.
GROUPS = [
    ("trend", "Tendencia", [("ctx_1h", "Dirección del precio 1h", -1, 1, 3), ("ctx_4h", "Dirección del precio 4h", -1, 1, 3),
                            ("w_ema50_4h", "Precio contra la EMA 50 de 4h (ATR)", -4, 4, 0.5)]),
    ("vol", "Volumen", [("vol_bias_15m", "Volumen a favor 15m", -0.5, 0.5, 5), ("vol_bias_1h", "Volumen a favor 1h", -0.5, 0.5, 5),
                        ("aggr_15m", "Velas de agresión a favor 15m", -1, 1, 1)]),
    ("of", "Order flow", [("delta_15m", "Delta de la última vela 15m", -0.3, 0.3, 8), ("delta_4h", "Delta de las últimas 4 h", -0.3, 0.3, 8),
                          ("_of_ratio", "Elementos OF de 24 h, a favor − en contra", -0.3, 0.3, 6)]),
    ("read", "Lector VPA y SMC", [("w_vpa_meter_1h", "Medidor VPA 1h", -2, 2, 1.5), ("w_vpa_meter_4h", "Medidor VPA 4h", -2, 2, 1.5),
                                  ("smc_bias_4h", "Estructura SMC 4h", -1, 1, 1)]),
    ("liq", "Liquidaciones", [("_liq_ratio", "Liquidado delante − detrás (30 días)", -1, 1, 2),
                              ("_hl_ratio", "Hyperliquid, delante − detrás", -1, 1, 2)]),
    ("crowd", "Multitud", [("w_funding", "Funding de Bybit (bps; + el trade cobra)", -1, 1, 2),
                           ("w_hl_funding", "Funding de Hyperliquid (bps)", -1, 1, 2)]),
    ("btc", "BTC", [("w_btc_chg_4h", "BTC en 4 h, a favor (%)", -2, 2, 1), ("w_btc_ema50_4h", "BTC contra su EMA 50 de 4h (ATR)", -4, 4, 0.5)]),
]
GROUP_NAMES = {key: name for key, name, _ in GROUPS}


def _fmt(x) -> str:
    if x is None:
        return "—"
    s = f"{x:.2f}"
    return ("+" + s) if x > 0 else s.replace("-", "−")


def xray(values: Optional[Dict[str, Any]], symbol: str) -> List[Dict[str, Any]]:
    """Las 7 señales de un momento: cada una con su puntaje (−1 a 1, a favor del trade), su palabra, su tono y sus
    medidas con su lugar en la escala (0 a 1). Sin medidas, todas «sin dato»."""
    v = dict(values or {})
    v["_of_ratio"] = _ratio(v.get("w_of_favor_24h"), v.get("w_of_contra_24h"))
    v["_liq_ratio"] = _ratio(v.get("w_liq_ahead"), v.get("w_liq_behind"))
    v["_hl_ratio"] = _ratio(v.get("w_hl_ahead"), v.get("w_hl_behind"))
    out = []
    for key, name, items in GROUPS:
        if key == "btc" and str(symbol).upper().startswith("BTC"):
            out.append({"key": key, "name": name, "score": None, "word": "es BTC", "tone": "nod", "items": [],
                        "detail": "El trade es de BTC: esta señal no aplica."})
            continue
        score = _mean([_th(v.get(k), w) for k, _, _, _, w in items])
        word = _word(score)
        shown = []
        for k, label, lo, hi, _ in items:
            val = v.get(k)
            pos = None if val is None else max(0.0, min(1.0, (float(val) - lo) / (hi - lo)))
            shown.append({"key": k, "label": label, "value": None if val is None else round(float(val), 3), "pos": pos})
        detail = ", ".join(f"{i['label'].split(' (')[0].lower()} {_fmt(i['value'])}" for i in shown if i["value"] is not None)
        out.append({"key": key, "name": name, "score": None if score is None else round(score, 3), "word": word,
                    "tone": TONE[word], "items": shown, "detail": detail or "No hay datos de esta parte."})
    return out


def tones(groups: List[Dict[str, Any]]) -> Dict[str, str]:
    return {g["key"]: g["tone"] for g in groups}


def verdict(groups: List[Dict[str, Any]], r: Optional[float]) -> Dict[str, Any]:
    """El veredicto: la entrada (cuantas señales a favor y en contra al decidir) separada del resultado."""
    fav = sum(1 for g in groups if g["tone"] == "fav")
    con = sum(1 for g in groups if g["tone"] == "con")
    good = fav - con >= 1
    if r is None:
        return {"label": "Entrada con más a favor" if good else "Entrada floja", "tone": "neu", "fav": fav, "con": con, "good": good}
    won = r > 0
    label, tone = {(True, True): ("Buena entrada, buen resultado", "fav"), (True, False): ("Buena entrada, mala suerte", "neu"),
                   (False, True): ("Entrada floja, salió bien", "neu"), (False, False): ("Entrada floja, salió mal", "con")}[(good, won)]
    return {"label": label, "tone": tone, "fav": fav, "con": con, "good": good, "won": won}


def exit_line(r: Optional[float], best: Optional[float]) -> str:
    """Una linea sobre la salida, con lo mejor que tuvo el trade."""
    if r is None or best is None:
        return ""
    if r > 0:
        if r >= best * 0.97:
            return f"Salió en lo mejor del recorrido ({r:.2f} R)."
        return f"Capturó {r:.2f} R de {best:.2f} R posibles ({100 * r / best:.0f} %)."
    if best >= 1:
        return f"Llegó a +{best:.2f} R y terminó en {_fmt(r)} R: un stop al punto de entrada tras +1R lo habría dejado en cero."
    if best >= 0.5:
        return f"Llegó a +{best:.2f} R antes de volverse: estuvo cerca."
    return f"Nunca fue a favor de verdad (lo mejor, {_fmt(best)} R): se fue en contra desde el principio; la salida no lo habría salvado."


# =============================================================== simular =====

def simulate(side: int, entry: float, stop: float, target: Optional[float], rows: List[Dict[str, Any]], start: int,
             horizon: int) -> Dict[str, Any]:
    """
    Lo que habria hecho una orden desde `start`: con las velas de 5 minutos, el primero que toca, el stop o el objetivo.
    Si una vela toca los dos, cuenta el stop (lo prudente). Sin tocar ninguno en `horizon`, se cierra al ultimo cierre.
    Devuelve el R en precio (sin comisiones), como termino y si ya termino (`final`).
    """
    risk = abs(entry - stop)
    if not risk:
        return {"final": True, "result": "sin riesgo", "r": None}
    last = None
    for c in rows:
        if c["timestamp"] + 5 * MINUTE <= start:
            continue
        if c["timestamp"] >= start + horizon:
            break
        if c.get("in_progress"):
            break
        hit_stop = c["low"] <= stop if side > 0 else c["high"] >= stop
        hit_target = target is not None and (c["high"] >= target if side > 0 else c["low"] <= target)
        if hit_stop:
            return {"final": True, "result": "stop", "r": -1.0, "at": c["timestamp"]}
        if hit_target:
            return {"final": True, "result": "objetivo", "r": round(abs(target - entry) / risk, 3), "at": c["timestamp"]}
        last = c
    now_done = rows and rows[-1]["timestamp"] + 5 * MINUTE >= start + horizon
    r_last = None if last is None else round(side * (last["close"] - entry) / risk, 3)
    return {"final": bool(now_done), "result": "a 2 días" if now_done else "abierta", "r": r_last}


def fee_r(entry: float, stop: float) -> float:
    risk = abs(entry - stop)
    return 2 * TAKER * entry / risk if risk else 0.0


def stop_outcome(side: int, entry: float, stop: float, target: Optional[float], rows: List[Dict[str, Any]], closed: int) -> Dict[str, Any]:
    """
    Lo que hizo el precio tras salir en el stop: hasta donde paso el stop en los 30 minutos siguientes (en R) y, en las
    12 horas siguientes, si llego antes al objetivo (un barrido) o a 1R mas alla del stop (el stop hizo su trabajo).
    """
    risk = abs(entry - stop)
    if not risk:
        return {"final": True, "result": "sin riesgo"}
    beyond, result, minutes, seen_end = 0.0, "de lado", None, False
    far = stop - side * risk
    for c in rows:
        if c["timestamp"] + 5 * MINUTE <= closed:
            continue
        if c["timestamp"] >= closed + STOP_HORIZON or c.get("in_progress"):
            seen_end = c["timestamp"] >= closed + STOP_HORIZON
            break
        mins = max(0, (c["timestamp"] - closed) // MINUTE)
        adverse = (stop - c["low"]) / risk if side > 0 else (c["high"] - stop) / risk
        if mins <= 30:
            beyond = max(beyond, adverse)
        if (c["low"] <= far) if side > 0 else (c["high"] >= far):
            result, minutes = "en contra", int(mins)
            break
        if target is not None and ((c["high"] >= target) if side > 0 else (c["low"] <= target)):
            result, minutes = "objetivo", int(mins)
            break
    final = result != "de lado" or seen_end
    return {"final": final, "result": result, "minutes": minutes, "beyond_r": round(max(0.0, beyond), 3)}


# =============================================================== Monte Carlo =====

def fan(backtest_r: List[float], steps: int, paths: int = MC_PATHS, seed: int = 7) -> Dict[str, Any]:
    """La franja de un backtest: `paths` caminos de `steps` trades tomados al azar (con reposicion) de sus R. Por paso, el
    5 %, la mitad y el 95 % del R acumulado."""
    if not backtest_r or steps <= 0:
        return {}
    rng = np.random.default_rng(seed)
    draws = rng.choice(np.asarray(backtest_r, dtype=float), size=(paths, steps), replace=True)
    cum = np.concatenate([np.zeros((paths, 1)), np.cumsum(draws, axis=1)], axis=1)
    return {"p5": np.percentile(cum, 5, axis=0).round(3).tolist(), "p50": np.percentile(cum, 50, axis=0).round(3).tolist(),
            "p95": np.percentile(cum, 95, axis=0).round(3).tolist(), "final": cum[:, -1]}


def place(fan_: Dict[str, Any], live_cum: float, n: int, backtest_r: List[float], seed: int = 7) -> Optional[float]:
    """En que parte de los caminos del backtest cae el R acumulado en vivo tras `n` trades (0 a 100)."""
    if not backtest_r or n <= 0:
        return None
    rng = np.random.default_rng(seed + n)
    sums = rng.choice(np.asarray(backtest_r, dtype=float), size=(MC_PATHS, n), replace=True).sum(axis=1)
    return round(float((sums <= live_cum).mean() * 100), 1)


# =============================================================== el regimen =====

def regime_name(trend: Optional[int], vol: Optional[int]) -> Optional[str]:
    """La casilla del regimen de 4h desde el lado del trade: tendencia a favor, rango o en contra; volatilidad alta o baja."""
    if trend is None or vol is None:
        return None
    t = {1: "Tendencia a favor", 0: "Rango", -1: "Tendencia en contra"}.get(int(trend))
    return None if t is None else f"{t} · volatilidad {'alta' if int(vol) else 'baja'}"


REGIMES = [f"{t} · volatilidad {v}" for t in ("Tendencia a favor", "Rango", "Tendencia en contra") for v in ("alta", "baja")]


def regime_at(f4: Dict[str, np.ndarray], at: int, side: int, labels=None) -> Optional[str]:
    """El regimen de 4h con la ultima vela de 4h cerrada antes de `at` (trade_regime de App 1), desde el lado `side`.
    `labels`: las etiquetas de todas las velas ya calculadas (son causales: la de la vela k sale igual con las velas
    hasta k que con todas; comprobado el 03/12 en ETH, 106 de 106), para no repetir el calculo en cada señal."""
    import trade_regime  # App 1
    import watch_measures
    k = watch_measures.last_closed(f4, "4h", at)
    if k < 60:
        return None
    if labels is None:
        trend, vol = trade_regime.block_labels(f4["high"][:k + 1], f4["low"][:k + 1], f4["close"][:k + 1])
        t, v = trend[-1], vol[-1]
    else:
        t, v = labels[0][k], labels[1][k]
    if t == -9 or v == -9:
        return None
    return regime_name(int(side * t), int(v))


# =============================================================== lo guardado =====

class InsightStore:
    """Lo que ya no cambia: señales simuladas resueltas, stops medidos, radiografias de señales y las lecciones."""

    def __init__(self, folder: Path):
        self.folder = Path(folder)
        self._mem: Dict[str, Dict[str, Any]] = {}

    def _path(self, name: str) -> Path:
        return self.folder / f"{name}.json"

    def load(self, name: str) -> Dict[str, Any]:
        if name not in self._mem:
            path = self._path(name)
            try:
                self._mem[name] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
            except (OSError, ValueError):
                self._mem[name] = {}
        return self._mem[name]

    def save(self, name: str):
        self.folder.mkdir(parents=True, exist_ok=True)
        path = self._path(name)
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(json.dumps(self._mem.get(name, {}), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        os.replace(tmp, path)


LESSON_TEXT_MAX = 300


def clean_lesson(body: Dict[str, Any]) -> Dict[str, Any]:
    if not isinstance(body, dict):
        raise ValueError("cuerpo invalido")
    text = str(body.get("text") or "").strip()
    if not 3 <= len(text) <= LESSON_TEXT_MAX:
        raise ValueError(f"la lección va de 3 a {LESSON_TEXT_MAX} caracteres")
    group = body.get("group")
    if group not in GROUP_NAMES:
        raise ValueError("group es una de las 7 señales")
    when = body.get("when")
    if when not in ("con", "fav", "neu"):
        raise ValueError("when es con, fav o neu")
    strategy = str(body.get("strategy") or "")
    if strategy and not re.match(r"^[\w .:+\-()/,áéíóúñÁÉÍÓÚÑ·]{1,120}$", strategy):
        raise ValueError("estrategia invalida")
    return {"text": text, "group": group, "when": when, "strategy": strategy}


def lesson_skips(lesson: Dict[str, Any], tone_map: Dict[str, str]) -> bool:
    """La leccion habria dejado pasar esta señal: la señal `group` estaba en el tono `when`."""
    return tone_map.get(lesson["group"]) == lesson["when"]


def strategy_key(signal: Dict[str, Any]) -> str:
    """El grupo del informe de una señal de la central: el mismo que su trade (group_of)."""
    return group_of({"origin": "CENTRAL", "pattern": f"{signal.get('name') or ''} v{signal.get('v')}"})[0]


# =============================================================== las rutas =====

def make_router(store, journal_router, bot, central=None, auto=None) -> APIRouter:
    """store: el JournalStore; journal_router: el de journal_routes (sus `helpers`); bot(method, path, **kw); central:
    el vigilante (kitchen_watch); auto: la semiautomatica (kitchen_auto), para la salida de cada señal."""
    h = journal_router.helpers
    keep = InsightStore(store.base / "insights")
    r = APIRouter()
    live_cache: Dict[str, Any] = {}
    lock = asyncio.Lock()
    bybit_gate = asyncio.Semaphore(BACKGROUND_BYBIT)   # los pedidos a Bybit de los informes que estan en la fila
    sim_lock = asyncio.Lock()                          # una simulacion de señales a la vez
    sim_memo: Dict[str, Any] = {}                      # señal -> (hora, resultado) de las aun abiertas

    async def bg_klines(symbol: str, interval: str, start_ms: int, end_ms: int):
        """candles.klines_range para los informes: sin ocupar la fila de Bybit que usa el grafico."""
        async with bybit_gate:
            return await candles.klines_range(symbol, interval, start_ms, end_ms)

    async def bg_candles(symbol: str, interval: str, days: int):
        async with bybit_gate:
            return await journal_measures._candles(symbol, interval, days)

    async def closed_trades(days: int, group: str = ""):
        return [t for t in await h["trades"](max(1, min(int(days), 3650)))
                if t.get("status") == "closed" and t.get("pnl") is not None and (not group or group_of(t)[0] == group)]

    async def with_measures(trades: List[Dict[str, Any]], batch: int = MEASURE_BATCH):
        """Las medidas de cada trade: guardadas, o calculadas de a `batch` por pedido. Devuelve [(trade, medidas)] y cuantas faltan."""
        out, pending, computed = [], 0, 0
        for t in trades:
            m = store.measures_get(t["trade_id"])
            fresh = bool(m and m.get("complete") and m.get("version") == journal_measures.MEASURES_VERSION)
            if not fresh:
                if t.get("pre_existing") or not t.get("opened_at"):
                    m = None
                elif computed < batch:
                    computed += 1
                    try:
                        m = await h["measures_for"](t)
                    except Exception:
                        m = None
                elif m is None:
                    pending += 1
            out.append((t, m))
        return out, pending

    def trade_row(t, m):
        side = 1 if t.get("side") == "Buy" else -1
        return {"trade_id": t["trade_id"], "symbol": t.get("symbol"), "side": t.get("side"), "group": group_of(t)[1],
                "group_key": group_of(t)[0], "opened_at": t.get("opened_at"), "closed_at": t.get("closed_at"),
                "r": trade_r(t), "pnl": t.get("pnl"), "best_r": (m or {}).get("best_r"), "worst_r": (m or {}).get("worst_r"),
                "side_n": side}

    # ---------- 1. la radiografia de un trade ----------
    @r.get("/api/journal/xray/{trade_id}")
    async def trade_xray(trade_id: str):
        if not TRADE_ID_RE.match(trade_id):
            raise HTTPException(400, "trade invalido")
        trade = await h["trade_by_id"](trade_id)
        m = await h["measures_for"](trade)
        if not m.get("available"):
            return {"success": True, "available": False, "reason": m.get("reason")}
        symbol = trade.get("symbol") or ""
        moments = {name: xray(values_at(m, name), symbol) if values_at(m, name) is not None else None
                   for name in ("decision", "open", "close")}
        rr = trade_r(trade) if trade.get("status") == "closed" else None
        return {"success": True, "available": True, "moments": moments, "verdict": verdict(moments["decision"], rr),
                "exit_line": exit_line(rr, m.get("best_r")), "best_r": m.get("best_r"), "worst_r": m.get("worst_r"),
                "trajectory": m.get("trajectory"), "r": rr, "status": trade.get("status")}

    # ---------- 2. lo mejor y lo peor de cada trade (MFE/MAE) ----------
    @r.get("/api/journal/insights/excursions")
    async def excursions(days: int = 90, group: str = ""):
        pairs, pending = await with_measures(await closed_trades(days, group))
        rows = [trade_row(t, m) for t, m in pairs if m and m.get("available") and m.get("best_r") is not None and trade_r(t) is not None]
        losers = [x for x in rows if x["r"] <= 0]
        winners = [x for x in rows if x["r"] > 0]
        win_mae = sorted(-(x["worst_r"] or 0) for x in winners)
        summary = {"n": len(rows), "wins": len(winners), "losers": len(losers),
                   "never_half": sum(1 for x in losers if (x["best_r"] or 0) < 0.5),
                   "lost_after_1r": sum(1 for x in losers if (x["best_r"] or 0) >= 1),
                   "win_mae_median": win_mae[len(win_mae) // 2] if win_mae else None,
                   "left_on_table": round(sum(max(0.0, (x["best_r"] or 0) - x["r"]) for x in winners), 2)}
        return {"success": True, "rows": rows, "summary": summary, "pending": pending}

    # ---------- 3. los stops barridos ----------
    @r.get("/api/journal/insights/stops")
    async def stops(days: int = 90, group: str = ""):
        saved = keep.load("stops")
        rows, pending, done = [], 0, 0
        now = int(time.time() * 1000)
        for t in await closed_trades(days, group):
            rr = trade_r(t)
            entry, stop, closed = t.get("entry"), t.get("initial_stop_loss"), t.get("closed_at")
            if rr is None or rr > -0.7 or not (entry and stop and closed):
                continue
            side = 1 if t.get("side") == "Buy" else -1
            got = saved.get(t["trade_id"])
            if got is None:
                if done >= STOP_BATCH:
                    pending += 1
                    continue
                done += 1
                try:
                    rows5 = await bg_klines(t["symbol"], "5", int(closed) - 5 * MINUTE, min(now, int(closed) + STOP_HORIZON + 5 * MINUTE))
                except Exception:
                    pending += 1
                    continue
                got = stop_outcome(side, entry, stop, t.get("initial_take_profit"), rows5, int(closed))
                if got.get("final"):
                    saved[t["trade_id"]] = got
                    keep.save("stops")
            rows.append({**trade_row(t, None), **got})
        final = [x for x in rows if x.get("final")]
        summary = {"n": len(final), "swept": sum(1 for x in final if x["result"] == "objetivo"),
                   "worked": sum(1 for x in final if x["result"] == "en contra"),
                   "sideways": sum(1 for x in final if x["result"] == "de lado"),
                   "far": sum(1 for x in final if x["result"] == "en contra" and (x.get("beyond_r") or 0) >= 1)}
        return {"success": True, "rows": rows, "summary": summary, "pending": pending}

    # ---------- 4. el iman de las liquidaciones ----------
    @r.get("/api/journal/insights/liquidations")
    async def liquidations(days: int = 90, group: str = ""):
        pairs, pending = await with_measures(await closed_trades(days, group))
        rows = []
        for t, m in pairs:
            d = (m or {}).get("decision") or {}
            a, b, rr = d.get("w_liq_ahead"), d.get("w_liq_behind"), trade_r(t)
            if a is None or b is None or rr is None:
                continue
            rows.append({**trade_row(t, m), "ahead": a, "behind": b, "hl_ahead": d.get("w_hl_ahead"), "hl_behind": d.get("w_hl_behind"),
                         "lean": _ratio(a, b)})
        rows.sort(key=lambda x: -(x["lean"] if x["lean"] is not None else -9))
        more_ahead = [x for x in rows if (x["lean"] or 0) > 0]
        more_behind = [x for x in rows if (x["lean"] or 0) <= 0]
        summary = {"n": len(rows), "ahead_n": len(more_ahead), "ahead_wins": sum(1 for x in more_ahead if x["r"] > 0),
                   "behind_n": len(more_behind), "behind_wins": sum(1 for x in more_behind if x["r"] > 0)}
        return {"success": True, "rows": rows, "summary": summary, "pending": pending}

    # ---------- las señales de la central, simuladas con su salida ----------
    def exit_for(signal):
        if auto is None:
            return None
        ticket = auto.tickets.get(f"{signal.get('arm')}|{signal.get('symbol')}")
        return ticket if ticket is not None else auto.exit_of(signal.get("strategy"), signal.get("v"))

    def plan_for(signal, entry):
        import kitchen  # App 1
        exit_ = exit_for(signal)
        if exit_ is None or not signal.get("atr"):
            return None
        plan = kitchen.signal_plan(exit_, {"side": signal["side"], "atr": signal["atr"], "zone": signal.get("zone"),
                                           "swing": signal.get("swing")}, {"low": signal.get("low"), "high": signal.get("high")},
                                   entry, fee=TAKER)
        return plan if plan.get("ok") else None

    def action_of(signal):
        acts = signal.get("actions") or []
        last = acts[-1] if acts else None
        if last is None:
            return "none", "sin ticket ni automática: solo avisó", None
        if last.get("status") == "sent":
            return "sent", "enviada al bot", last
        why = last.get("why") or last.get("status") or "?"
        return "skipped", why, last

    async def simulated(signals: List[Dict[str, Any]], budget: int = SIM_BATCH):
        """Cada señal con su resultado simulado (guardado si ya termino). Las que faltan, de a `budget` por pedido.
        Una simulacion a la vez (04/12): los informes que piden a la vez no bajan las mismas velas."""
        async with sim_lock:
            return await _simulated(signals, budget)

    async def _simulated(signals: List[Dict[str, Any]], budget: int):
        saved = keep.load("outcomes")
        now = int(time.time() * 1000)
        clock = time.time()
        for k in [k for k, v in sim_memo.items() if clock - v[0] >= SIM_MEMO_S]:
            sim_memo.pop(k, None)
        out, pending, done, changed = [], 0, 0, False
        for s in signals:
            if s.get("market") == "stocks" or s.get("both"):
                continue
            kind, why, act = action_of(s)
            got = saved.get(s["key"])
            if got is None and s["key"] in sim_memo:
                got = sim_memo[s["key"]][1]   # aun abierta: lo de hace menos de SIM_MEMO_S
            if got is None:
                entry = (act or {}).get("price") or s.get("close")
                plan = plan_for(s, entry)
                if plan is None:
                    continue
                if done >= budget:
                    pending += 1
                    out.append({"signal": s, "kind": kind, "why": why, "result": None})
                    continue
                done += 1
                try:
                    rows5 = await bg_klines(s["symbol"], "5", int(s["known_at"]) - 5 * MINUTE,
                                            min(now, int(s["known_at"]) + SIGNAL_HORIZON + 5 * MINUTE))
                except Exception:
                    pending += 1
                    continue
                sim = simulate(s["side"], plan["entry"], plan["stop"], plan.get("target"), rows5, int(s["known_at"]), SIGNAL_HORIZON)
                got = {"entry": plan["entry"], "stop": plan["stop"], "target": plan.get("target"), "result": sim["result"],
                       "final": sim["final"], "r": None if sim["r"] is None else round(sim["r"] - fee_r(plan["entry"], plan["stop"]), 3),
                       "at": sim.get("at")}
                if sim["final"]:
                    saved[s["key"]] = got
                    changed = True
                else:
                    sim_memo[s["key"]] = (clock, got)
            out.append({"signal": s, "kind": kind, "why": why, "result": got})
        if changed:
            keep.save("outcomes")
        return out, pending

    def signal_view(item):
        s, res = item["signal"], item["result"] or {}
        return {"key": s["key"], "symbol": s["symbol"], "tf": s.get("tf"), "t": s.get("t"), "known_at": s.get("known_at"),
                "side": s["side"], "name": s.get("name"), "v": s.get("v"), "strategy": s.get("strategy"),
                "group_key": strategy_key(s), "kind": item["kind"], "why": item["why"], "r": res.get("r"),
                "result": res.get("result"), "final": res.get("final")}

    async def signals_since(days: int):
        if central is None:
            return []
        since = int(time.time() * 1000) - max(1, min(int(days), 365)) * DAY
        return await run_in_threadpool(central.history, since)

    # ---------- 5. las señales que no se abrieron ----------
    @r.get("/api/journal/insights/signals")
    async def signals(days: int = 30, group: str = ""):
        sigs = [s for s in await signals_since(days) if not group or strategy_key(s) == group]
        items, pending = await simulated(sigs)
        views = [signal_view(x) for x in items]
        buckets: Dict[str, Dict[str, Any]] = {}
        for v in views:
            label = "Enviadas al bot" if v["kind"] == "sent" else (
                "Sin ticket ni automática: solo avisó" if v["kind"] == "none" else f"No abrió: {v['why']}")
            b = buckets.setdefault(label, {"label": label, "kind": v["kind"], "n": 0, "done": 0, "wins": 0, "sum_r": 0.0})
            b["n"] += 1
            if v["r"] is not None and v["final"]:
                b["done"] += 1
                b["wins"] += 1 if v["r"] > 0 else 0
                b["sum_r"] = round(b["sum_r"] + v["r"], 3)
        order = {"sent": 0, "skipped": 1, "none": 2}
        return {"success": True, "groups": sorted(buckets.values(), key=lambda b: (order.get(b["kind"], 3), -b["n"])),
                "signals": sorted(views, key=lambda v: -(v["known_at"] or 0)), "pending": pending,
                "available": central is not None and auto is not None}

    # ---------- 6. el costo de entrar ----------
    @r.get("/api/journal/insights/entry-costs")
    async def entry_costs(days: int = 30):
        trades = {t.get("open_order_id"): t for t in await h["trades"](max(1, min(int(days) + 2, 3650))) if t.get("open_order_id")}
        rows = []
        for s in await signals_since(days):
            for a in s.get("actions") or []:
                t = trades.get(a.get("order_id"))
                if a.get("status") != "sent" or t is None or not a.get("stop") or not a.get("price"):
                    continue
                side = 1 if t.get("side") == "Buy" else -1
                risk = abs(float(a["price"]) - float(a["stop"]))
                if not risk or not t.get("entry") or not t.get("opened_at"):
                    continue
                rows.append({"trade_id": t["trade_id"], "symbol": s["symbol"], "tf": s.get("tf"), "name": s.get("name"),
                             "t": s.get("t"), "signal_close": s.get("close"), "order_price": a["price"], "entry": t["entry"],
                             "seconds": round((t["opened_at"] - s["known_at"]) / 1000, 1),
                             "cost_r": round(side * (float(t["entry"]) - float(s["close"])) / risk, 3),
                             "fill_r": round(side * (float(t["entry"]) - float(a["price"])) / risk, 3)})
        rows.sort(key=lambda x: -(x["t"] or 0))
        slow = [x["cost_r"] for x in rows if x["seconds"] > 30]
        fast = [x["cost_r"] for x in rows if x["seconds"] <= 30]
        avg = lambda xs: round(sum(xs) / len(xs), 3) if xs else None  # noqa: E731
        return {"success": True, "rows": rows, "summary": {"n": len(rows), "avg": avg([x["cost_r"] for x in rows]),
                                                           "slow_n": len(slow), "slow_avg": avg(slow), "fast_n": len(fast), "fast_avg": avg(fast)}}

    # ---------- 7. lo amontonado ----------
    corr_cache: Dict[str, Any] = {}

    async def btc_link(symbol: str) -> Optional[float]:
        """La correlacion de los rendimientos de 1h de la moneda con los de BTC, en 14 dias (guardada 1 hora)."""
        if symbol == "BTCUSDT":
            return 1.0
        hit = corr_cache.get(symbol)
        if hit and time.time() - hit[0] < 3600:
            return hit[1]
        try:
            a = journal_measures.frame(await bg_candles(symbol, "1h", 14))
            b = journal_measures.frame(await bg_candles("BTCUSDT", "1h", 14))
            common = np.intersect1d(a["ts"], b["ts"])
            ca = a["close"][np.isin(a["ts"], common)]
            cb = b["close"][np.isin(b["ts"], common)]
            value = float(np.corrcoef(np.diff(np.log(ca)), np.diff(np.log(cb)))[0, 1]) if len(common) > 30 else None
        except Exception:
            value = None
        corr_cache[symbol] = (time.time(), value)
        return value

    @r.get("/api/journal/insights/crowding")
    async def crowding(days: int = 7):
        every = [t for t in await h["trades"](max(1, min(int(days), 90))) if t.get("opened_at")]
        now = int(time.time() * 1000)
        spans = sorted(({"trade_id": t["trade_id"], "symbol": t["symbol"], "side": t.get("side"), "group": group_of(t)[1],
                         "opened_at": t["opened_at"], "closed_at": t.get("closed_at") if t.get("status") == "closed" else None,
                         "status": t.get("status"), "r": trade_r(t) if t.get("status") == "closed" else None, "pnl": t.get("pnl")}
                        for t in every), key=lambda x: x["opened_at"])
        # Racimos: posiciones del mismo lado que estuvieron abiertas a la vez, de 3 o mas
        clusters = []
        for side in ("Buy", "Sell"):
            same = [x for x in spans if x["side"] == side]
            group, end = [], 0
            for x in same:
                xend = x["closed_at"] or now
                if group and x["opened_at"] < end:
                    group.append(x)
                    end = max(end, xend)
                else:
                    if len(group) >= 3:
                        clusters.append(group)
                    group, end = [x], xend
            if len(group) >= 3:
                clusters.append(group)
        out_clusters = [{"side": c[0]["side"], "n": len(c), "symbols": sorted({x["symbol"] for x in c}),
                         "groups": sorted({x["group"] for x in c}), "from": c[0]["opened_at"],
                         "to": max(x["closed_at"] or now for x in c), "pnl": round(sum(x["pnl"] or 0 for x in c if x["closed_at"]), 2),
                         "losers": sum(1 for x in c if (x["r"] or 0) < 0), "trade_ids": [x["trade_id"] for x in c]} for c in clusters]
        # Ahora: las posiciones abiertas del bot, por lado, con su riesgo y su lazo con BTC
        exposure = {"Buy": {"n": 0, "linked": 0, "risk": 0.0, "symbols": []}, "Sell": {"n": 0, "linked": 0, "risk": 0.0, "symbols": []}}
        try:
            positions = (await bot("GET", "/api/positions", params={"all": "true"})).get("positions") or []
        except Exception:
            positions = []
        for p in positions:
            size = float(p.get("size") or 0)
            side = p.get("side")
            if size <= 0 or side not in exposure:
                continue
            e = exposure[side]
            e["n"] += 1
            link = await btc_link(p.get("symbol") or "")
            if link is not None and link >= 0.6:
                e["linked"] += 1
            entry, sl = float(p.get("entryPrice") or p.get("avgPrice") or 0), float(p.get("stopLoss") or 0)
            if entry and sl:
                e["risk"] = round(e["risk"] + abs(entry - sl) * size, 2)
            e["symbols"].append({"symbol": p.get("symbol"), "link": None if link is None else round(link, 2)})
        alerts = [f"{e['n']} posiciones {'largas' if s == 'Buy' else 'cortas'} abiertas, {e['linked']} muy ligadas a BTC: "
                  f"en la práctica es una apuesta de {e['linked']} veces" for s, e in exposure.items() if e["linked"] >= 3]
        return {"success": True, "spans": spans, "clusters": out_clusters, "exposure": exposure, "alerts": alerts}

    # ---------- 8. cada estrategia en vivo contra su backtest ----------
    def backtest_r(strategy_id: str, v) -> Dict[str, Any]:
        """Los R de los trades del backtesting global de esa version (las corridas de su kitchenRef), fase por fase."""
        import rule_tester as rt  # App 1
        runs = [x for x in rt.history() if ((x.get("rule") or {}).get("kitchenRef") or {}).get("id") == strategy_id
                and str(((x.get("rule") or {}).get("kitchenRef") or {}).get("v")) == str(v)]
        out, phases, symbols = [], set(), set()
        for run in runs:
            got = rt.load_run(run["id"])
            for t in (got or {}).get("trades") or []:
                val = t.get("r") if t.get("r") is not None else t.get("rNet")
                if isinstance(val, (int, float)):
                    out.append(float(val))
            phases.add(run.get("phase"))
            symbols.add(run.get("symbol"))
        return {"r": out, "runs": len(runs), "phases": sorted(p for p in phases if p is not None), "symbols": sorted(s for s in symbols if s)}

    @r.get("/api/journal/insights/backtest")
    async def live_vs_backtest(days: int = 90):
        sigs = await signals_since(days)
        items, pending = await simulated(sigs)
        by: Dict[tuple, List[Dict[str, Any]]] = {}
        for x in items:
            res = x["result"] or {}
            if res.get("final") and res.get("r") is not None:
                s = x["signal"]
                by.setdefault((s.get("strategy"), s.get("v"), s.get("name")), []).append({"t": s["known_at"], "r": res["r"]})
        real: Dict[str, List[float]] = {}
        for t in await closed_trades(days):
            if (t.get("origin") or "").upper() == "CENTRAL" and trade_r(t) is not None:
                real.setdefault(t.get("pattern") or "", []).append(trade_r(t))
        out = []
        for (sid, v, name), rows in sorted(by.items(), key=lambda kv: -len(kv[1])):
            rows.sort(key=lambda x: x["t"])
            live = [x["r"] for x in rows]
            cum = np.cumsum(live).round(3).tolist()
            bt = await run_in_threadpool(backtest_r, sid, v)
            steps = max(len(live), 40)
            band = fan(bt["r"], steps) if len(bt["r"]) >= 20 else {}
            pct = place(band, cum[-1], len(live), bt["r"]) if band else None
            state = ("sin backtest" if not band else "por debajo de lo esperado" if pct is not None and pct < 5
                     else "por encima de lo esperado" if pct is not None and pct > 95 else "dentro de lo esperado")
            real_r = real.get(f"{name} v{v}") or []
            out.append({"strategy": sid, "v": v, "name": name, "live_n": len(live), "live_avg": round(sum(live) / len(live), 3),
                        "live_cum": cum, "backtest_n": len(bt["r"]), "backtest_avg": round(sum(bt["r"]) / len(bt["r"]), 3) if bt["r"] else None,
                        "backtest_runs": bt["runs"], "backtest_phases": bt["phases"],
                        "band": {k: band[k] for k in ("p5", "p50", "p95")} if band else None,
                        "percentile": pct, "state": state, "real_n": len(real_r),
                        "real_avg": round(sum(real_r) / len(real_r), 3) if real_r else None,
                        "small": len(live) < 20})
        return {"success": True, "strategies": out, "pending": pending}

    # ---------- 9. que bloque sobra ----------
    @r.get("/api/journal/insights/blocks")
    async def blocks(days: int = 90, group: str = ""):
        sigs = [s for s in await signals_since(days) if s.get("reading") and (not group or strategy_key(s) == group)]
        items, pending = await simulated(sigs)
        docs: Dict[tuple, Dict[str, str]] = {}
        per: Dict[tuple, Dict[str, Any]] = {}
        for x in items:
            res, s = x["result"] or {}, x["signal"]
            if not res.get("final") or res.get("r") is None:
                continue
            state = (s.get("reading") or {}).get("state") or {}
            ages = state.get("blocks") or {}
            if not ages:
                continue
            key = (s.get("strategy"), s.get("v"), s.get("name"))
            if key not in docs:
                docs[key] = block_labels(central, s.get("strategy"), s.get("v"))
            entry = per.setdefault(key, {"name": s.get("name"), "v": s.get("v"), "strategy": s.get("strategy"), "n": 0, "blocks": {}})
            entry["n"] += 1
            won = res["r"] > 0
            for uid, ago in ages.items():
                b = entry["blocks"].setdefault(uid, {"uid": uid, "label": docs[key].get(uid) or uid,
                                                     "fresh_n": 0, "fresh_w": 0, "stale_n": 0, "stale_w": 0, "fresh_r": 0.0, "stale_r": 0.0})
                fresh = ago is not None and ago <= 1
                b["fresh_n" if fresh else "stale_n"] += 1
                b["fresh_w" if fresh else "stale_w"] += 1 if won else 0
                b["fresh_r" if fresh else "stale_r"] = round(b["fresh_r" if fresh else "stale_r"] + res["r"], 3)
        out = []
        for entry in per.values():
            rows = []
            for b in entry["blocks"].values():
                a = b["fresh_w"] / b["fresh_n"] if b["fresh_n"] else None
                c = b["stale_w"] / b["stale_n"] if b["stale_n"] else None
                rows.append({**b, "fresh_rate": a, "stale_rate": c,
                             "diff": None if a is None or c is None else round(a - c, 3)})
            rows.sort(key=lambda b: -abs(b["diff"] or 0))
            # El documento de la version: la pagina nombra cada bloque con el catalogo de la cocina de App 1
            try:
                doc = ((central.store.version(entry["strategy"], entry["v"]) or (None, None))[1] or {}).get("doc")
            except Exception:
                doc = None
            out.append({**{k: entry[k] for k in ("name", "v", "strategy", "n")}, "blocks": rows, "small": entry["n"] < 30, "doc": doc})
        out.sort(key=lambda e: -e["n"])
        return {"success": True, "strategies": out, "pending": pending}

    # ---------- 10. cada estrategia segun el regimen de 4h ----------
    f4_cache: Dict[str, Any] = {}

    async def f4(symbol: str):
        hit = f4_cache.get(symbol)
        if hit and time.time() - hit[0] < 1800:
            return hit[1]
        import trade_regime  # App 1
        got = journal_measures.frame(await bg_candles(symbol, "4h", 420))
        # en otro hilo: con 420 dias de 4h tarda unas decimas, y paraba el bucle (04/12)
        labels = (await asyncio.to_thread(trade_regime.block_labels, got["high"], got["low"], got["close"])
                  if len(got["close"]) else None)
        f4_cache[symbol] = (time.time(), (got, labels))
        return got, labels

    @r.get("/api/journal/insights/regime")
    async def regime(days: int = 90):
        sigs = await signals_since(days)
        items, pending = await simulated(sigs)
        table: Dict[str, Dict[str, Any]] = {}
        for x in items:
            res, s = x["result"] or {}, x["signal"]
            if not res.get("final") or res.get("r") is None:
                continue
            try:
                frame4, labels4 = await f4(s["symbol"])
                cell = regime_at(frame4, int(s["known_at"]), s["side"], labels4)
            except Exception:
                cell = None
            if cell is None:
                continue
            label = f"{s.get('name')} v{s.get('v')}"
            row = table.setdefault(label, {"name": label, "group_key": strategy_key(s), "cells": {}})
            c = row["cells"].setdefault(cell, {"n": 0, "wins": 0, "sum_r": 0.0})
            c["n"] += 1
            c["wins"] += 1 if res["r"] > 0 else 0
            c["sum_r"] = round(c["sum_r"] + res["r"], 3)
        rows = sorted(table.values(), key=lambda x: -sum(c["n"] for c in x["cells"].values()))
        for row in rows:
            for c in row["cells"].values():
                c["avg_r"] = round(c["sum_r"] / c["n"], 3)
        return {"success": True, "regimes": REGIMES, "rows": rows, "pending": pending}

    regime_cache: Dict[str, Any] = {}

    @r.get("/api/journal/insights/regime-now/{symbol}")
    async def regime_now(symbol: str, side: int = 1, name: str = ""):
        """El regimen de 4h ahora en esa moneda y, si se da la estrategia (`name`, con su version), como le fue ahi."""
        try:
            symbol = candles.symbol_code(symbol)
        except Exception:
            raise HTTPException(400, "moneda invalida")
        side = 1 if side >= 0 else -1
        frame4, labels4 = await f4(symbol)
        cell = regime_at(frame4, int(time.time() * 1000), side, labels4)
        stats = None
        if name and cell:
            hit = regime_cache.get("report")
            if hit and time.time() - hit[0] < 300:
                report = hit[1]
            else:
                report = await regime(90)
                if not report.get("pending"):
                    regime_cache["report"] = (time.time(), report)
            row = next((x for x in report["rows"] if x["name"] == name), None)
            stats = (row or {}).get("cells", {}).get(cell)
        return {"success": True, "symbol": symbol, "side": side, "regime": cell, "stats": stats}

    # ---------- 11. la radiografia en vivo de las posiciones abiertas ----------
    live_fill: Dict[str, Any] = {"task": None}

    async def fill_live(trades, candle):
        """Las radiografias que faltan de las posiciones abiertas, una detras de otra y en segundo plano (cada una pide
        sus medidas, de 10 a 20 s): la ruta responde enseguida con lo que hay."""
        try:
            for t in trades:
                side = 1 if t.get("side") == "Buy" else -1
                if ("open", t["trade_id"]) not in live_cache:
                    got = await journal_measures.measure_at(t["symbol"], int(t["opened_at"]), side, t.get("entry"))
                    live_cache[("open", t["trade_id"])] = xray(got.get("values"), t["symbol"]) if got.get("available") else None
                if ("now", t["trade_id"], candle) not in live_cache:
                    got = await journal_measures.measure_at(t["symbol"], candle + 1, side, t.get("entry"))
                    if got.get("available"):
                        live_cache[("now", t["trade_id"], candle)] = xray(got.get("values"), t["symbol"])
                        for old in [k for k in live_cache if k[0] == "now" and k[1] == t["trade_id"] and k[2] != candle]:
                            live_cache.pop(old, None)
        except Exception:
            pass
        finally:
            live_fill["task"] = None

    @r.get("/api/journal/insights/live-xray")
    async def live_xray():
        trades = [t for t in await h["trades"](30, "open") if t.get("status") == "open" and t.get("opened_at") and not t.get("pre_existing")]
        now = int(time.time() * 1000)
        candle = now // (15 * MINUTE) * (15 * MINUTE)       # la ultima vela de 15m cerrada termina aqui
        out, missing = [], False
        for t in trades:
            base = live_cache.get(("open", t["trade_id"]))
            now_x = live_cache.get(("now", t["trade_id"], candle))
            if ("open", t["trade_id"]) not in live_cache or now_x is None:
                missing = True
            if now_x is None:   # mientras se calcula, la ultima que hubo
                prev = sorted((k for k in live_cache if k[0] == "now" and k[1] == t["trade_id"]), key=lambda k: k[2])
                now_x = live_cache.get(prev[-1]) if prev else None
            con_open = sum(1 for g in base or [] if g["tone"] == "con")
            con_now = sum(1 for g in now_x or [] if g["tone"] == "con")
            out.append({"trade_id": t["trade_id"], "symbol": t["symbol"], "side": t.get("side"), "group": group_of(t)[1],
                        "opened_at": t["opened_at"], "at_open": base, "now": now_x, "candle": candle,
                        "con_open": con_open, "con_now": con_now,
                        "alert": bool(now_x) and base is not None and con_now >= 4 and con_now > con_open})
        if missing and live_fill["task"] is None:
            live_fill["task"] = asyncio.create_task(fill_live(trades, candle))
        return {"success": True, "positions": out, "pending": sum(1 for x in out if x["now"] is None or x["at_open"] is None)}

    # ---------- 12. las lecciones que se prueban solas ----------
    def lessons() -> Dict[str, Any]:
        return keep.load("lessons")

    @r.get("/api/journal/lessons")
    async def list_lessons():
        return {"success": True, "lessons": sorted(lessons().values(), key=lambda x: -x["created_at"]),
                "groups": [{"key": k, "name": n} for k, n, _ in GROUPS]}

    @r.post("/api/journal/lessons")
    async def add_lesson(request: Request):
        try:
            body = clean_lesson(await request.json())
        except ValueError as e:
            raise HTTPException(400, str(e))
        lid = uuid.uuid4().hex[:10]
        item = {**body, "id": lid, "created_at": int(time.time() * 1000), "status": "prueba"}
        lessons()[lid] = item
        keep.save("lessons")
        return {"success": True, "lesson": item}

    @r.post("/api/journal/lessons/{lid}")
    async def change_lesson(lid: str, request: Request):
        if not re.match(r"^[0-9a-f]{10}$", lid) or lid not in lessons():
            raise HTTPException(404, "lección no encontrada")
        body = await request.json()
        if body.get("delete") is True:
            lessons().pop(lid)
        elif body.get("status") in ("prueba", "adoptada", "descartada"):
            lessons()[lid]["status"] = body["status"]
        else:
            raise HTTPException(400, "status es prueba, adoptada o descartada, o delete: true")
        keep.save("lessons")
        return {"success": True}

    async def signal_tones(items, budget: int = XRAY_BATCH):
        """La radiografia de cada señal en su vela (solo los tonos), guardada; de a `budget` nuevas por pedido."""
        saved = keep.load("signal_xray")
        pending, done = 0, 0
        out = {}
        for x in items:
            s = x["signal"]
            got = saved.get(s["key"])
            if got is None:
                if done >= budget:
                    pending += 1
                    continue
                done += 1
                m = await journal_measures.measure_at(s["symbol"], int(s["known_at"]), s["side"], s.get("close"))
                got = tones(xray(m.get("values"), s["symbol"])) if m.get("available") else {}
                saved[s["key"]] = got
                keep.save("signal_xray")
            out[s["key"]] = got
        return out, pending

    filler: Dict[str, Any] = {"task": None}

    async def fill_tones(finished):
        """Las radiografias de las señales que faltan, una detras de otra y en segundo plano: cada una pide sus medidas
        (unos 10 s), y la primera vez son decenas. Cada una queda guardada al terminar."""
        try:
            await signal_tones(finished, budget=10 ** 6)
        except Exception:
            pass
        finally:
            filler["task"] = None

    @r.get("/api/journal/lessons/report")
    async def lessons_report(days: int = 30):
        async with lock:   # una a la vez: cada vuelta pide velas para varias señales
            items, pending_sim = await simulated(await signals_since(days))
            finished = [x for x in items if (x["result"] or {}).get("final") and (x["result"] or {}).get("r") is not None]
            tone_map, pending_xray = await signal_tones(finished, budget=0)
        if pending_xray and filler["task"] is None:
            filler["task"] = asyncio.create_task(fill_tones(finished))
        out = []
        for lesson in sorted(lessons().values(), key=lambda x: -x["created_at"]):
            mine = [x for x in finished if not lesson["strategy"] or strategy_key(x["signal"]) == lesson["strategy"]]
            kept, skipped = [], []
            for x in mine:
                tm = tone_map.get(x["signal"]["key"])
                if tm is None:
                    continue
                (skipped if lesson_skips(lesson, tm) else kept).append(x)
            r_of = lambda xs: round(sum(x["result"]["r"] for x in xs), 3)  # noqa: E731
            after = [x for x in mine if x["signal"]["known_at"] >= lesson["created_at"]]
            cum_real, cum_shadow, acc_r, acc_s = [], [], 0.0, 0.0
            for x in sorted([y for y in mine if y["signal"]["key"] in tone_map], key=lambda y: y["signal"]["known_at"]):
                acc_r += x["result"]["r"]
                if not lesson_skips(lesson, tone_map[x["signal"]["key"]]):
                    acc_s += x["result"]["r"]
                cum_real.append(round(acc_r, 3))
                cum_shadow.append(round(acc_s, 3))
            out.append({**lesson, "group_name": GROUP_NAMES[lesson["group"]], "n": len(kept) + len(skipped),
                        "skipped_n": len(skipped), "skipped_wins": sum(1 for x in skipped if x["result"]["r"] > 0),
                        "skipped_r": r_of(skipped), "kept_r": r_of(kept), "gain_r": round(-r_of(skipped), 3),
                        "after_n": len(after), "cum_real": cum_real, "cum_shadow": cum_shadow,
                        "decided": len(kept) + len(skipped) >= 30})
        return {"success": True, "lessons": out, "pending": pending_sim + pending_xray}

    return r


def block_labels(central, strategy_id, v) -> Dict[str, str]:
    """El nombre de cada bloque de una version (su uid → su texto), del documento guardado de la estrategia."""
    out: Dict[str, str] = {}
    if central is None:
        return out
    try:
        _, version = central.store.version(strategy_id, v)
    except Exception:
        return out
    doc = (version or {}).get("doc") or {}

    def visit(node, where):
        if isinstance(node, dict):
            uid = node.get("uid")
            if uid and isinstance(uid, str):
                label = node.get("label") or node.get("text") or node.get("name") or node.get("kind") or uid
                out.setdefault(uid, f"{where}: {label}" if where else str(label))
            for k, sub in node.items():
                nxt = where
                if k == "context":
                    nxt = "Contexto"
                elif k == "zone":
                    nxt = "Zona"
                visit(sub, nxt)
        elif isinstance(node, list):
            for i, sub in enumerate(node):
                visit(sub, where)

    visit(doc.get("context"), "Contexto")
    visit(doc.get("zone"), "Zona")
    for i, step in enumerate(doc.get("steps") or []):
        visit(step, f"Paso {i + 1}")
    if not out:
        visit(doc, "")
    return out
