# kitchen_page.py - Lo que en la cocina calcula el grafico, calculado en el servidor (28/11/2026).
#
# Los bloques de la cocina que leen el VWAP y sus bandas, el interes abierto (sus tres modos), el CVD, el delta de
# volumen y el Swing reciben esas series de la pagina (IndicatorManager.getKitchenSeries de App 1). En vivo evalua el
# servidor, asi que las arma el, con la misma cuenta de cada indicador y sobre las mismas velas: las ultimas 1,000
# cerradas (lo recorrido de la cocina). Solo velas cerradas: nada mira a la derecha.
#
#   lines  vwap, vwap_u1..3, vwap_l1..3     vwap_calculator de App 1, como /api/vwap, con los ajustes del indicador
#   nums   oi_hist, oi, oi_flow             el interes abierto de /api/open-interest (local + Bybit), con la cuenta de
#                                           OpenInterestIndicator: cambio por vela, su suma y el flow (EMA 13 y suavizado)
#          delta                            el volumen con el signo de la vela (el estimado de VolumeIndicator)
#          cvd                              su suma, reiniciada cada `resetPeriod` velas (CVDIndicator)
#   marks  swing                            las senales del Swing del servidor, en la vela con que se conocen
#
# Los ajustes (tipo de VWAP, suavizado del flow, reinicio del CVD) son los del grafico al armar la estrategia: quedan
# guardados con ella. Sin ellos van los de fabrica de cada indicador. Las reglas del Swing son las del servidor.
#
# Diferencias con la pagina, a sabiendas:
#   - el delta es siempre el estimado de las velas. La pagina usa el real cuando todas las velas a la vista tienen su
#     footprint; para el delta real la cocina tiene sus propios bloques (Delta de la vela, CVD de N velas);
#   - el interes abierto, el flow y el CVD dependen de donde empieza la ventana, en la pagina y aqui: son las ultimas
#     1,000 velas cerradas.
import math

from fastapi.concurrency import run_in_threadpool

import candles   # is_stock: las acciones (01/12/2026, fase 5) tienen su VWAP de la sesion regular y no tienen OI

VIEW = 1000                 # Lo recorrido de la cocina (VIEW_BARS de kitchenDoc.js)
OI_EMA = 13                 # calculateFlowMode: EMA(OI, 13)
DEFAULTS = {
    "vwap": {"type": "session", "resetHour": 0, "rollingPeriod": 20, "bandMultipliers": [1.0, 2.0, 3.0], "anchorTimestamp": None,
             "applyCryptoAdjustment": True},
    "oi": {"smoothing": 3},
    "cvd": {"resetPeriod": 100},
}
LINE_KEYS = ("vwap",) + tuple(f"vwap_{side}{n}" for n in (1, 2, 3) for side in ("u", "l"))
OI_KEYS = ("oi", "oi_hist", "oi_flow")
SERVER_KEYS = set(LINE_KEYS) | set(OI_KEYS) | {"delta", "cvd", "swing"}


def _int(value, default, lo, hi):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return default
    return int(max(lo, min(hi, value)))


def clean_settings(raw) -> dict:
    """Los ajustes de los indicadores del grafico con que se armo la estrategia, dentro de rango. Lo que falta, de fabrica."""
    raw = raw if isinstance(raw, dict) else {}
    v = raw.get("vwap") if isinstance(raw.get("vwap"), dict) else {}
    try:
        bands = [float(x) for x in (v.get("bandMultipliers") or [])][:6]
        bands = [x for x in bands if math.isfinite(x) and 0 < x <= 20]
    except (TypeError, ValueError):
        bands = []
    anchor = v.get("anchorTimestamp")
    out = {
        "vwap": {"type": v.get("type") if v.get("type") in ("session", "anchored", "rolling") else "session",
                 "resetHour": _int(v.get("resetHour"), 0, 0, 23), "rollingPeriod": _int(v.get("rollingPeriod"), 20, 2, 5000),
                 "bandMultipliers": bands or [1.0, 2.0, 3.0],
                 "anchorTimestamp": int(anchor) if isinstance(anchor, (int, float)) and not isinstance(anchor, bool) and anchor > 0 else None,
                 "applyCryptoAdjustment": v.get("applyCryptoAdjustment") is not False},
        "oi": {"smoothing": _int((raw.get("oi") or {}).get("smoothing") if isinstance(raw.get("oi"), dict) else None, 3, 1, 200)},
        "cvd": {"resetPeriod": _int((raw.get("cvd") or {}).get("resetPeriod") if isinstance(raw.get("cvd"), dict) else None, 100, 1, 100_000)},
    }
    return out


def needs(doc: dict, line_prefix="p:") -> set:
    """Las series del grafico que lee una estrategia (ya limpia con kitchen.clean_doc): claves de lines, nums y marks."""
    out = set()
    for block in doc["ctx"] + [b for g in doc["gat"] for b in g["blocks"]]:
        p = block["p"]
        if isinstance(p.get("s"), str):
            out.add(p["s"])
        for key in ("line", "a", "b"):
            if str(p.get(key, "")).startswith(line_prefix):
                out.add(str(p[key])[len(line_prefix):])
    return out & SERVER_KEYS


# ---------- cada serie, con la cuenta de su indicador ----------
def delta_series(tail: list) -> list:
    """VolumeIndicator.calculateVolumeDelta sin trades reales: el volumen con el signo de la vela."""
    return [c["volume"] if c["close"] > c["open"] else -c["volume"] if c["close"] < c["open"] else 0.0 for c in tail]


def cvd_series(tail: list, reset_period: int = 100) -> list:
    """CVDIndicator.calculateCVD: la suma del delta estimado, que vuelve a cero cada `reset_period` velas de la ventana."""
    out, total, count = [], 0.0, 0
    for value in delta_series(tail):
        if count >= reset_period:
            total, count = 0.0, 0
        total += value
        count += 1
        out.append(total)
    return out


def _ema(values: list, period: int) -> list:
    if not values:
        return []
    k = 2 / (period + 1)
    out = [values[0]]
    for value in values[1:]:
        out.append(value * k + out[-1] * (1 - k))
    return out


def oi_series(tail: list, points: list, smoothing: int = 3):
    """Los tres modos de OpenInterestIndicator sobre esas velas. points: [{timestamp, openInterest}] en orden.
    Cada vela toma el ultimo dato de OI en su hora de apertura o antes (findClosestOI). Devuelve None si ninguna vela
    tiene dato (la pagina tampoco manda la serie), o {"oi_hist", "oi", "oi_flow"}."""
    points = [p for p in points if p.get("openInterest") is not None]
    if not tail or not points:
        return None
    stamps = [p["timestamp"] for p in points]
    values, matched, j, last = [], 0, -1, points[0]["openInterest"]
    for candle in tail:
        while j + 1 < len(stamps) and stamps[j + 1] <= candle["timestamp"]:
            j += 1
        if j >= 0:
            last = points[j]["openInterest"]
            matched += 1
        values.append(last)       # antes del primer dato, el primero (como la pagina)
    if not matched:
        return None
    hist = [0.0] + [values[i] - values[i - 1] for i in range(1, len(values))]
    cumulative, total = [], 0.0
    for value in hist:
        total += value
        cumulative.append(total)
    ema = _ema(values, OI_EMA)
    flow = _ema([value - base for value, base in zip(values, ema)], smoothing)
    return {"oi_hist": hist, "oi": cumulative, "oi_flow": flow}


def vwap_lines(tail: list, vwap_points: list) -> dict:
    """Las lineas del VWAP en esas velas, como las manda la pagina: el VWAP y sus tres bandas por lado; None donde no hay."""
    by_time = {p["timestamp"]: p for p in vwap_points}
    found = [by_time.get(c["timestamp"]) for c in tail]
    if not any(found):
        return {}
    number = lambda x: float(x) if isinstance(x, (int, float)) and math.isfinite(x) else None
    out = {"vwap": [number((p or {}).get("vwap")) for p in found]}
    for band in (1, 2, 3):
        out[f"vwap_u{band}"] = [number(((p or {}).get("bands") or {}).get(f"upper_{band}")) for p in found]
        out[f"vwap_l{band}"] = [number(((p or {}).get("bands") or {}).get(f"lower_{band}")) for p in found]
    return out


def swing_marks(signals: list, swing_bars: int, step: int) -> list:
    """Las marcas del Swing como las manda la pagina: [hora de la vela con que se conoce, lado]. Un swing se conoce al
    cerrar la ultima vela de su derecha; un minimo es alcista (+1) y un maximo, bajista (−1)."""
    return [[s["timestamp"] + swing_bars * step, 1 if s["type"] == "SWING_LOW" else -1] for s in signals]


class PageSeries:
    """Arma, para una estrategia armada, lo que la pagina mandaria al motor. Cada fuente va aparte: si una falla, su
    serie no va (y el motor dice que ese bloque no cuenta), y las demas siguen."""

    def __init__(self, vwap_calc, oi_points, swing_signals):
        self._vwap_calc = vwap_calc          # (velas, tipo, config) -> puntos, como vwap_calculator.calculate_vwap_with_bands
        self._oi_points = oi_points          # async (moneda, minutos del marco, desde, hasta) -> [{timestamp, openInterest}]
        self._swing = swing_signals          # async (moneda, minutos del marco, velas cerradas) -> (senales, velas del swing)

    async def build(self, symbol: str, tf_minutes: int, rows: list, wanted: set, settings=None):
        """rows: velas cerradas (dict de Bybit), en orden. wanted: las claves que lee la estrategia (`needs`).
        Devuelve ({"lines", "nums", "marks"}, {clave: error}) con lo que se pudo armar."""
        cfg = clean_settings(settings)
        tail = rows[-VIEW:]
        page, errors = {"lines": {}, "nums": {}, "marks": {}}, {}
        if not tail or not wanted:
            return page, errors
        if "delta" in wanted:
            page["nums"]["delta"] = delta_series(tail)
        if "cvd" in wanted:
            page["nums"]["cvd"] = cvd_series(tail, cfg["cvd"]["resetPeriod"])
        stock = candles.is_stock(symbol)
        if wanted & set(LINE_KEYS):
            try:
                v = cfg["vwap"]
                conf = {"reset_hour": v["resetHour"], "anchor_timestamp": v["anchorTimestamp"], "rolling_period": v["rollingPeriod"],
                        "band_multipliers": v["bandMultipliers"], "apply_crypto_adjustment": v["applyCryptoAdjustment"]}
                if stock:
                    # Como el grafico (fase 2): la sesion regular de cada dia y sin el +15 % de las bandas, que es de cripto
                    conf["apply_crypto_adjustment"] = False
                    if v["type"] == "session":
                        conf["session_of"] = lambda t: int(t) // 86_400_000
                points = await run_in_threadpool(self._vwap_calc, rows, v["type"], conf)
                lines = vwap_lines(tail, points)
                page["lines"].update({k: lines[k] for k in wanted if k in lines})
            except Exception as e:
                errors["vwap"] = f"{type(e).__name__}: {e}"[:160]
        if wanted & set(OI_KEYS) and stock:
            errors["oi"] = "no aplica: las acciones no tienen interes abierto"
        elif wanted & set(OI_KEYS):
            try:
                step = max(tf_minutes, 5) * 60_000
                points = await self._oi_points(symbol, tf_minutes, tail[0]["timestamp"] - 3 * step, tail[-1]["timestamp"] + 1)
                series = oi_series(tail, points, cfg["oi"]["smoothing"])
                if series is None:
                    errors["oi"] = "sin interes abierto en esas velas"
                else:
                    page["nums"].update({k: series[k] for k in wanted if k in series})
            except Exception as e:
                errors["oi"] = f"{type(e).__name__}: {getattr(e, 'detail', e)}"[:160]
        if "swing" in wanted:
            try:
                signals, bars = await self._swing(symbol, tf_minutes, rows)
                page["marks"]["swing"] = swing_marks(signals, bars, tf_minutes * 60_000)
            except Exception as e:
                errors["swing"] = f"{type(e).__name__}: {e}"[:160]
        return page, errors
