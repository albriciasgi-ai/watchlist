# watch_measures.py - Los indicadores «testigo» de cada trade del journal (02/12/2026, fase 2 de «medir todo en cada
# trade»): lo que decían, al decidir, los indicadores que la suite tiene por defecto y que no estaban entre las medidas
# de App 1 (measures.py), las de Williams y SMC (wise_smc_measures.py) ni las del libro (book_measures.py). Van en todos
# los trades, manuales o de la central, en grupos «Testigos · …» del detalle y del informe.
#
# Sin futuro: cada marco usa su última vela cerrada antes de la hora pedida (`at`), y cada fuente solo lo conocido hasta
# ahí (liquidaciones por su `known`, Hyperliquid su última vuelta anterior, el funding su último cobro). Todo se lee
# desde el lado del trade: positivo es a favor. Usa las piezas de App 1 sin copiarlas (trade_regime._ema, vpa,
# vwap_calculator, of_elements, liq_store) y lo grabado de Hyperliquid (hl_recorder). Ninguna está validada contra el
# azar: son para mirar y comparar ganadoras contra perdedoras.
import json
import math
import os
import re
import threading
from bisect import bisect_left, bisect_right
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

import hl_recorder
import liq_store      # App 1 (su backend esta en sys.path)
import of_elements    # App 1
import trade_regime   # App 1
import vpa            # App 1
from vwap_calculator import vwap_calculator  # App 1

STEP = {"5m": 300_000, "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000}
EMAS = (20, 50, 200)
SLOPE_BARS = 5
VPA_BARS = {"15m": 3000, "1h": 2000, "4h": 1200}
VWAP_BARS = 400                 # velas de 15m para la VWAP de la sesión (la sesión dura 96)
OF_BARS = 96                    # velas de 15m en que se cuentan los Elementos OF: las últimas 24 horas (02/12, pedido del usuario)
LIQ_DAYS = 30
LIQ_BAND = 0.03                 # liquidaciones a menos de 3 % del precio
HL_BAND = 5.0                   # Hyperliquid: liquidaciones a menos de 5 % del precio
HL_MAX_AGE = 45 * 60_000        # la última vuelta de posiciones vale si es de 45 minutos antes o menos
FUNDING_N = 90

GROUPS = {
    "ema": "Testigos · EMA", "vwap": "Testigos · VWAP", "vpa": "Testigos · Lector VPA", "of": "Testigos · Elementos OF",
    "liq": "Testigos · Liquidaciones", "hl": "Testigos · Hyperliquid", "fund": "Testigos · Funding",
    "btc": "Testigos · BTC", "reg": "Testigos · Régimen",
}
CATALOG: List[tuple] = []
for _tf in ("15m", "1h", "4h"):
    CATALOG += [(f"w_ema{p}_{_tf}", f"Distancia a la EMA {p} {_tf}, a favor (ATR)", "ema") for p in EMAS]
    CATALOG.append((f"w_ema50_slope_{_tf}", f"Pendiente de la EMA 50 {_tf} en {SLOPE_BARS} velas, a favor (ATR)", "ema"))
CATALOG += [
    ("w_vwap_sd_15m", "Distancia a la VWAP de la sesión, a favor (desviaciones de sus bandas)", "vwap"),
    ("w_vpa_meter_15m", "Medidor del Lector VPA 15m, a favor", "vpa"),
    ("w_vpa_meter_1h", "Medidor del Lector VPA 1h, a favor", "vpa"),
    ("w_vpa_meter_4h", "Medidor del Lector VPA 4h, a favor", "vpa"),
    ("w_of_favor_24h", "Elementos OF a favor en las últimas 24 horas (velas de 15m)", "of"),
    ("w_of_contra_24h", "Elementos OF en contra en las últimas 24 horas (velas de 15m)", "of"),
    ("w_liq_ahead", f"Liquidado en {LIQ_DAYS} días a menos de {int(LIQ_BAND * 100)} % por delante del trade (M USD)", "liq"),
    ("w_liq_behind", f"Liquidado en {LIQ_DAYS} días a menos de {int(LIQ_BAND * 100)} % por detrás del trade (M USD)", "liq"),
    ("w_hl_ahead", f"Hyperliquid: liquidaciones a menos de {int(HL_BAND)} % por delante (M USD)", "hl"),
    ("w_hl_behind", f"Hyperliquid: liquidaciones a menos de {int(HL_BAND)} % por detrás (M USD)", "hl"),
    ("w_hl_funding", "Hyperliquid: funding por hora a favor (bps; positivo, el trade cobra)", "hl"),
    ("w_funding", "Bybit: último funding a favor (bps; positivo, el trade cobra)", "fund"),
    ("w_funding_pct", f"Bybit: ese funding contra los {FUNDING_N} anteriores (percentil 0 a 100, sin el lado)", "fund"),
    ("w_btc_chg_4h", "BTC: cambio en 4 horas, a favor del trade (%)", "btc"),
    ("w_btc_chg_24h", "BTC: cambio en 24 horas, a favor del trade (%)", "btc"),
    ("w_btc_ema50_4h", "BTC: distancia a su EMA 50 de 4h, a favor (ATR)", "btc"),
    ("w_reg_trend_4h", "Régimen 4h (1 tendencia a favor, −1 en contra, 0 rango)", "reg"),
    ("w_reg_vol_4h", "Volatilidad 4h alta (1) o baja (0)", "reg"),
]


def catalog() -> List[Dict[str, str]]:
    return [{"key": key, "label": label, "group": GROUPS[g]} for key, label, g in CATALOG]


def _num(x, digits=3) -> Optional[float]:
    if x is None:
        return None
    try:
        x = float(x)
    except (TypeError, ValueError):
        return None
    return round(x, digits) if math.isfinite(x) else None


def last_closed(frame: Dict[str, np.ndarray], tag: str, at: int) -> int:
    """El índice de la última vela del marco cerrada en `at` o antes; −1 si ninguna."""
    ts = frame["ts"]
    return int(np.searchsorted(ts + STEP[tag], at, side="right")) - 1 if len(ts) else -1


def _atr(frame, k):
    h, l, c = frame["high"][:k + 1], frame["low"][:k + 1], frame["close"][:k + 1]
    return vpa.atr_of(h.tolist(), l.tolist(), c.tolist(), 14)[-1] if k >= 14 else None


def ema_block(frame, tag, k, side) -> Dict[str, Any]:
    out = {}
    if k < 30:
        return out
    close = frame["close"][:k + 1]
    atr = _atr(frame, k)
    if not atr:
        return out
    for p in EMAS:
        if k + 1 < p:
            continue
        ema = trade_regime._ema(close, p)
        out[f"w_ema{p}_{tag}"] = _num(side * (close[-1] - ema[-1]) / atr)
        if p == 50 and k >= SLOPE_BARS:
            out[f"w_ema50_slope_{tag}"] = _num(side * (ema[-1] - ema[-1 - SLOPE_BARS]) / atr)
    return out


def vwap_block(frame, k, side) -> Dict[str, Any]:
    """La VWAP de la sesión (UTC) de 15m con sus bandas, como el indicador del gráfico, en desviaciones."""
    if k < 2:
        return {}
    first = max(0, k + 1 - VWAP_BARS)
    rows = [{"timestamp": int(frame["ts"][i]), "open": float(frame["open"][i]), "high": float(frame["high"][i]),
             "low": float(frame["low"][i]), "close": float(frame["close"][i]), "volume": float(frame["volume"][i])}
            for i in range(first, k + 1)]
    points = vwap_calculator.calculate_vwap_with_bands(rows, "session", {"band_multipliers": [1.0]})
    if not points:
        return {}
    last = points[-1]
    vw, up = last.get("vwap"), (last.get("bands") or {}).get("upper_1")
    if vw is None or up is None or up - vw <= 0:
        return {}
    return {"w_vwap_sd_15m": _num(side * (rows[-1]["close"] - vw) / (up - vw))}


def vpa_block(frame, tag, k, side) -> Dict[str, Any]:
    if k < 50:
        return {}
    first = max(0, k + 1 - VPA_BARS[tag])
    cut = slice(first, k + 1)
    t = frame["ts"][cut].tolist()
    o, h, l, c, v = (frame[x][cut].tolist() for x in ("open", "high", "low", "close", "volume"))
    meter = vpa.compute(t, o, h, l, c, v, STEP[tag] // 60_000)["meter"][-1]
    return {f"w_vpa_meter_{tag}": _num(side * meter)}


def regime_block(frame, k, side) -> Dict[str, Any]:
    if k < 60:
        return {}
    trend, vol = trade_regime.block_labels(frame["high"][:k + 1], frame["low"][:k + 1], frame["close"][:k + 1])
    out = {}
    if trend[-1] != -9:
        out["w_reg_trend_4h"] = int(side * trend[-1])
    if vol[-1] != -9:
        out["w_reg_vol_4h"] = int(vol[-1])
    return out


def btc_block(btc: Optional[Dict[str, Dict[str, np.ndarray]]], at: int, side) -> Dict[str, Any]:
    if not btc:
        return {}
    out = {}
    f1 = btc.get("1h")
    if f1 is not None:
        k = last_closed(f1, "1h", at)
        if k >= 24:
            c = f1["close"]
            out["w_btc_chg_4h"] = _num(side * (c[k] / c[k - 4] - 1) * 100)
            out["w_btc_chg_24h"] = _num(side * (c[k] / c[k - 24] - 1) * 100)
    f4 = btc.get("4h")
    if f4 is not None:
        k = last_closed(f4, "4h", at)
        if k >= 60:
            atr = _atr(f4, k)
            ema = trade_regime._ema(f4["close"][:k + 1], 50)
            if atr:
                out["w_btc_ema50_4h"] = _num(side * (f4["close"][k] - ema[-1]) / atr)
    return out


def compute(frames: Dict[str, Dict[str, np.ndarray]], at: int, side: int, btc=None) -> Dict[str, Any]:
    """Lo que sale de las velas (EMA, VWAP, Lector VPA, régimen y BTC). Cada bloque que falla queda vacío."""
    out: Dict[str, Any] = {}
    for tag in ("15m", "1h", "4h"):
        f = frames.get(tag)
        if f is None:
            continue
        k = last_closed(f, tag, at)
        for fn in ((lambda: ema_block(f, tag, k, side)), (lambda: vpa_block(f, tag, k, side))):
            try:
                out.update(fn())
            except Exception:
                pass
        if tag == "15m":
            try:
                out.update(vwap_block(f, k, side))
            except Exception:
                pass
        if tag == "4h":
            try:
                out.update(regime_block(f, k, side))
            except Exception:
                pass
    try:
        out.update(btc_block(btc, at, side))
    except Exception:
        pass
    return out


def of_block(symbol: str, at: int, side: int, live: bool = True) -> Dict[str, Any]:
    """Elementos OF de las últimas OF_BARS velas de 15m (24 horas) cerradas antes de `at`, a favor y en contra."""
    step = STEP["15m"]
    end = at // step * step                     # inicio de la vela en curso: las anteriores ya cerraron
    res = of_elements.detect(symbol, 15, end - OF_BARS * step, end - 1, at, band_days=0, live=live)
    events = [e for e in res.get("events") or [] if end - OF_BARS * step <= e.get("t", 0) < end and e.get("known", 0) <= at]
    if not res.get("bars"):
        return {}                               # sin almacén de trades en esas velas
    return {"w_of_favor_24h": sum(1 for e in events if e.get("dir") == side),
            "w_of_contra_24h": sum(1 for e in events if e.get("dir") == -side)}


def liq_block(symbol: str, at: int, side: int, price: float) -> Dict[str, Any]:
    """Lo liquidado en los LIQ_DAYS días anteriores cerca del precio, por delante (hacia el objetivo) y por detrás."""
    if not price:
        return {}
    data = liq_store.window(symbol, at - LIQ_DAYS * 86_400_000, at, known_until=at)
    cells = data.get("cells") or []
    if not cells:
        return {}
    # Como el indicador: en cada fecha manda una sola fuente, la primera que la cubre (las fuentes vienen en orden);
    # sumar todas contaria dos veces lo mismo
    best: Dict[int, int] = {}
    for known, _s, _e, _lo, _hi, _lg, _sh, src in cells:
        day = int(known) // 86_400_000
        best[day] = min(src, best.get(day, src))
    ahead = behind = 0.0
    for known, start, end, low, high, longs, shorts, src in cells:
        if src != best[int(known) // 86_400_000]:
            continue
        mid = (low + high) / 2
        if abs(mid - price) / price > LIQ_BAND:
            continue
        usd = (longs or 0) + (shorts or 0)
        if side * (mid - price) > 0:
            ahead += usd
        else:
            behind += usd
    return {"w_liq_ahead": _num(ahead / 1e6), "w_liq_behind": _num(behind / 1e6)}


# ---------- Hyperliquid sin leer los días enteros (03/12) ----------
# Cada medida pedía hl_recorder.read_rows de dos días de posiciones (unas 90 líneas de ~100 KB por día, más la copia de
# la nube) y de contexto, y los convertía enteros, para usar solo la última vuelta antes de la hora: unos 3 s por momento
# y tres momentos por trade. Ahora se guarda, por archivo, la hora de cada línea y dónde empieza (se vuelve a armar si el
# archivo cambia de tamaño o de fecha), y se lee solo la línea que hace falta. Junta PC y nube con la regla de read_rows.
_T_HEAD = re.compile(rb'^\{"t":\s*(-?\d+)')
_HL_INDEX: Dict[str, Tuple[Tuple[int, int], List[Tuple[int, int]]]] = {}
_HL_LOCK = threading.Lock()
_HL_INDEX_MAX = 64


def _line_index(path: Path) -> List[Tuple[int, int]]:
    """(hora, posición del comienzo) de cada línea de un archivo, guardado mientras el archivo no cambie"""
    try:
        st = os.stat(path)
    except OSError:
        return []
    key = str(path)
    stamp = (st.st_size, st.st_mtime_ns)
    with _HL_LOCK:
        got = _HL_INDEX.get(key)
        if got and got[0] == stamp:
            return got[1]
    rows: List[Tuple[int, int]] = []
    try:
        with open(path, "rb") as fh:
            pos = 0
            for line in fh:
                m = _T_HEAD.match(line)
                if m and line.rstrip().endswith(b"}"):
                    rows.append((int(m.group(1)), pos))
                pos += len(line)
    except OSError:
        return []
    with _HL_LOCK:
        if len(_HL_INDEX) >= _HL_INDEX_MAX:
            _HL_INDEX.pop(next(iter(_HL_INDEX)))
        _HL_INDEX[key] = (stamp, rows)
    return rows


def _read_at(path: Path, pos: int) -> Optional[Dict[str, Any]]:
    try:
        with open(path, "rb") as fh:
            fh.seek(pos)
            row = json.loads(fh.readline().decode("utf-8"))
        return row if isinstance(row, dict) and isinstance(row.get("t"), int) else None
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def _day_lines(data_dir, kind: str, day: str) -> List[Tuple[int, Path, int]]:
    """Las líneas de un día como read_rows: lo del PC, y de la nube solo lo que el PC no tiene a menos de media vuelta"""
    mine_path = hl_recorder.root(data_dir) / kind / f"{day}.jsonl"
    cloud_path = hl_recorder.cloud_root(data_dir) / kind / f"{day}.jsonl"
    mine = sorted(_line_index(mine_path))
    times = [t for t, _ in mine]
    half = hl_recorder.KINDS.get(kind, 60) * 1000 // 2
    out = [(t, mine_path, p) for t, p in mine]
    for t, p in _line_index(cloud_path):
        i = bisect_left(times, t)
        near = [times[j] for j in (i - 1, i) if 0 <= j < len(times)]
        if all(abs(x - t) >= half for x in near):
            out.append((t, cloud_path, p))
    out.sort(key=lambda r: r[0])
    return out


def hl_last_row(data_dir, kind: str, at: int, days: List[str]) -> Optional[Dict[str, Any]]:
    """La última vuelta anotada hasta `at` (incluida) en esos días, leyendo solo su línea"""
    lines = [x for d in dict.fromkeys(days) for x in _day_lines(data_dir, kind, d)]
    lines.sort(key=lambda r: r[0])
    i = bisect_right([t for t, _, _ in lines], at) - 1
    while i >= 0:
        row = _read_at(lines[i][1], lines[i][2])
        if row is not None and row["t"] <= at:
            return row
        i -= 1
    return None


def hl_block(data_dir, symbol: str, at: int, side: int, price: float) -> Dict[str, Any]:
    """Hyperliquid: las liquidaciones de las cuentas seguidas en su última vuelta antes de `at`, y su funding."""
    coin = hl_recorder.hl_coin(symbol)
    out: Dict[str, Any] = {}
    days = [hl_recorder.day_of(at - 86_400_000), hl_recorder.day_of(at)]
    last = hl_last_row(data_dir, "positions", at, days)
    if last is not None and at - last["t"] <= HL_MAX_AGE and price:
        positions = [p for p in last.get("positions") or [] if len(p) >= 7 and p[1] == coin]
        m = hl_recorder.liq_map(positions, price, band_pct=HL_BAND)
        # Un largo avanza hacia arriba: allí se liquidan los cortos; por detrás, los largos
        ahead, behind = (m["shorts_usd"], m["longs_usd"]) if side > 0 else (m["longs_usd"], m["shorts_usd"])
        out.update(w_hl_ahead=_num(ahead / 1e6), w_hl_behind=_num(behind / 1e6))
    ctx = hl_last_row(data_dir, "ctx", at, days)
    if ctx is not None and at - ctx["t"] <= HL_MAX_AGE:
        item = (ctx.get("coins") or ctx.get("ctx") or {}).get(coin)
        funding = (item or {}).get("funding")
        if funding is not None:
            out["w_hl_funding"] = _num(-side * funding * 1e4)
    return out


def funding_block(history: List[Dict[str, Any]], at: int, side: int) -> Dict[str, Any]:
    """El último cobro de funding de Bybit hasta `at` y su lugar entre los FUNDING_N anteriores."""
    items = sorted((int(x["fundingRateTimestamp"]), float(x["fundingRate"])) for x in history or []
                   if int(x.get("fundingRateTimestamp", 0)) <= at)
    if not items:
        return {}
    rates = [r for _, r in items[-(FUNDING_N + 1):]]
    last = rates[-1]
    before = rates[:-1]
    out = {"w_funding": _num(-side * last * 1e4)}
    if len(before) >= 10:
        out["w_funding_pct"] = _num(100.0 * sum(1 for r in before if r <= last) / len(before), 1)
    return out
