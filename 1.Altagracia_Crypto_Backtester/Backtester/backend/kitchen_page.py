# kitchen_page.py - Lo que en la cocina calcula el grafico, calculado en el servidor.
#
# Nacio en la suite (28/11/2026, server/kitchen_page.py) para la central en vivo. Desde el 29/11 vive en App 1: el
# backtesting global arma con el la fase entera (etapa 1 de la cocina en el global, docs/PLAN_CENTRAL_ESTRATEGIAS.md),
# y la suite lo importa sin copiarlo, como kitchen.py y kitchen_store.py.
#
# Los bloques de la cocina que leen el VWAP y sus bandas, el interes abierto (sus tres modos), el CVD, el delta de
# volumen y el Swing reciben esas series de la pagina (IndicatorManager.getKitchenSeries de App 1). Donde evalua el
# servidor (la suite en vivo, el backtesting global) las arma el, con la misma cuenta de cada indicador. Solo velas
# cerradas: nada mira a la derecha.
#
#   lines  vwap, vwap_u1..3, vwap_l1..3     el VWAP y sus bandas, con la cuenta del indicador VWAP de App 1
#   nums   oi_hist, oi, oi_flow             el interes abierto con la cuenta de OpenInterestIndicator: el cambio por vela,
#                                           el OI acumulado y el flow (EMA 13 y suavizado)
#          delta                            el volumen con el signo de la vela (el estimado de VolumeIndicator)
#          cvd                              el CVD de la cocina
#   marks  swing                            las senales del Swing, en la vela con que se conocen
#
# El CVD y el OI acumulado sin ventana (29/11, decidido por el usuario): hasta ese dia eran la suma desde el comienzo de
# las 1,000 velas a la vista, y cambiaban al correrse la ventana. Ahora, en la pagina, aqui y en la suite:
#   - el CVD es la suma del delta de las ultimas N velas, con N el reinicio del indicador CVD (100 de fabrica). Es lo que
#     la pagina veia en su ultima vela: con N = 100, "sobre cero" coincide en el 100 % de las velas (BTC, fase 1);
#   - el OI acumulado es el cambio del OI en las ultimas 1,000 velas (OI_BACK + 1).
# Con menos velas que eso a la vista, cuentan las que haya. En la fase entera (full_series) el OI de antes de la primera
# vela se lee de su serie: el cambio es exacto desde la primera vela de la fase.
#
# Diferencias con la pagina, a sabiendas:
#   - el delta es siempre el estimado de las velas. La pagina usa el real cuando todas las velas a la vista tienen su
#     footprint; para el delta real la cocina tiene sus propios bloques (Delta de la vela, CVD de N velas);
#   - el flow del interes abierto arranca con la primera vela que recibe: en unas 50 velas da lo mismo empiece donde empiece;
#   - el Swing de la fase entera no usa los rectangulos dibujados (el filtro VWAP del Swing solo actua dentro de ellos) ni
#     sus zonas de precio: los dos se dibujan sabiendo lo que paso.
import datetime as dt
import math

import numpy as np

import swing_rules

VIEW = 1000                 # Lo recorrido de la cocina (VIEW_BARS de kitchenDoc.js)
OI_BACK = VIEW - 1          # El OI acumulado: el cambio desde la vela de hace tantas (las ultimas 1,000 velas)
OI_EMA = 13                 # calculateFlowMode: EMA(OI, 13)
MIN_SESSION_MS = 23 * 60 * 60 * 1000   # Una sesion del VWAP se reinicia en su hora si paso al menos esto (como la pagina)
CRYPTO_ADJUSTMENT = 1.15
DEFAULTS = {
    "vwap": {"type": "session", "resetHour": 0, "rollingPeriod": 20, "bandMultipliers": [1.0, 2.0, 3.0], "anchorTimestamp": None,
             "applyCryptoAdjustment": True},
    "oi": {"smoothing": 3},
    "cvd": {"resetPeriod": 100},
}
LINE_KEYS = ("vwap",) + tuple(f"vwap_{side}{n}" for n in (1, 2, 3) for side in ("u", "l"))
OI_KEYS = ("oi", "oi_hist", "oi_flow")
SERVER_KEYS = set(LINE_KEYS) | set(OI_KEYS) | {"delta", "cvd", "swing"}
# Las familias del probador cuyos ajustes del modal lee la cocina (kitchen.SESSION_FAMILIES) y lo que los usa
SESSION_CODES = {"smc": {"BS", "OB", "BK", "EQ"}, "wise": {"WD", "WA", "WF"}, "rv": {"RF", "RB"}}
SWING_KEYS = ("swingBars", "direction", "volumeFilter")   # Lo del Swing que cambia sus marcas en el servidor


def _int(value, default, lo, hi):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return default
    return int(max(lo, min(hi, value)))


def clean_settings(raw) -> dict:
    """Los ajustes de los indicadores del grafico (VWAP, flow del OI, CVD), dentro de rango. Lo que falta, de fabrica."""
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


def clean_swing(raw) -> dict:
    """Las reglas del Swing que cambian sus marcas en el servidor (velas por lado, direccion y filtro de volumen), sobre
    las de fabrica. Un valor fuera de rango deja el de fabrica."""
    raw = raw if isinstance(raw, dict) else {}
    out = swing_rules.clean_rules({})
    for key in SWING_KEYS:
        if key not in raw:
            continue
        try:
            out = swing_rules.clean_rules({key: raw[key]}, base=out)
        except ValueError:
            continue
    return {key: out[key] for key in SWING_KEYS}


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


def reads(doc: dict) -> set:
    """Los ajustes que lee una estrategia (limpia con kitchen.clean_doc): 'vwap', 'oi' (el suavizado, solo con el flow),
    'cvd', 'swing' y las familias del modal ('smc', 'wise', 'vpa', 'rv', 'sr'). Son los que viajan con su version."""
    import vpa
    vpa_codes = set(vpa.CODES)
    series = needs(doc)
    out = set()
    if series & set(LINE_KEYS):
        out.add("vwap")
    if "oi_flow" in series:
        out.add("oi")
    if "cvd" in series:
        out.add("cvd")
    if "swing" in series:
        out.add("swing")
    for block in doc["ctx"] + [b for g in doc["gat"] for b in g["blocks"]]:
        for family, codes in SESSION_CODES.items():
            if block["id"] in codes:
                out.add(family)
        if block["id"] in vpa_codes or block["id"] == "vpam":
            out.add("vpa")
    for pick in (doc.get("zone") or {}).get("picks") or []:
        if pick.get("type") == "kind" and pick.get("kind") == "sr":
            out.add("sr")
        if pick.get("type") == "kind" and pick.get("kind") == "ob":
            out.add("smc")
    return out


def settings_for(doc: dict, raw) -> dict:
    """De todos los ajustes del grafico ({page, session, swing}), los que lee la estrategia, limpios. Es lo que guarda cada
    version y lo que entra en su huella: un ajuste que la estrategia no lee no la cambia."""
    raw = raw if isinstance(raw, dict) else {}
    want = reads(doc)
    page = clean_settings(raw.get("page"))
    out = {}
    picked = {key: page[key] for key in ("vwap", "oi", "cvd") if key in want}
    if picked:
        out["page"] = picked
    session = raw.get("session") if isinstance(raw.get("session"), dict) else {}
    kept = {}
    for family in ("smc", "wise", "vpa", "rv", "sr"):
        item = session.get(family)
        if family in want and isinstance(item, dict):
            kept[family] = {str(k)[:24]: v for k, v in sorted(item.items()) if isinstance(v, (int, float, str, bool)) and v == v}
    if kept:
        out["session"] = kept
    if "swing" in want:
        out["swing"] = clean_swing(raw.get("swing"))
    return out


# ---------- cada serie, con la cuenta de su indicador ----------
def delta_series(tail: list) -> list:
    """VolumeIndicator.calculateVolumeDelta sin trades reales: el volumen con el signo de la vela."""
    return [c["volume"] if c["close"] > c["open"] else -c["volume"] if c["close"] < c["open"] else 0.0 for c in tail]


def cvd_series(tail: list, count: int = 100) -> list:
    """El CVD de la cocina (29/11): la suma del delta estimado de las ultimas `count` velas, la vela incluida, sumadas de
    la mas vieja a la mas nueva (igual que la pagina). Con menos velas, las que haya."""
    delta = np.asarray(delta_series(tail), dtype=float)
    return _rolling_sum(delta, int(count)).tolist()


EXACT_SUM_BARS = 5000      # Hasta tantas velas por suma, de izquierda a derecha como la pagina; con mas, por diferencias


def _rolling_sum(values, count):
    """Por vela, la suma de las ultimas `count`, de izquierda a derecha (cumsum es secuencial: da lo mismo que el bucle
    de la pagina, bit por bit). Por tramos, para no armar una matriz enorme. Con mas de EXACT_SUM_BARS velas por suma
    (un reinicio del CVD muy largo) sale de restar sumas acumuladas: la diferencia con la pagina es de redondeo."""
    n = len(values)
    out = np.zeros(n)
    if not n:
        return out
    count = max(1, min(int(count), n))
    if count > EXACT_SUM_BARS:
        total = np.concatenate(([0.0], np.cumsum(values)))
        i = np.arange(n)
        return total[i + 1] - total[np.maximum(0, i + 1 - count)]
    padded = np.concatenate((np.zeros(count - 1), values))
    view = np.lib.stride_tricks.sliding_window_view(padded, count)
    chunk = max(1, 2_000_000 // count)
    for a in range(0, n, chunk):
        out[a:a + chunk] = np.cumsum(view[a:a + chunk], axis=1)[:, -1]
    return out


def _ema(values: list, period: int) -> list:
    if not values:
        return []
    k = 2 / (period + 1)
    out = [values[0]]
    for value in values[1:]:
        out.append(value * k + out[-1] * (1 - k))
    return out


def oi_values(tail: list, points: list):
    """El OI de cada vela, como findClosestOI: el ultimo dato en su hora de apertura o antes; antes del primer dato, el
    primero (como la pagina). Devuelve (valores, cuantas velas tienen dato), o (None, 0) sin datos."""
    points = [p for p in points if p.get("openInterest") is not None]
    if not tail or not points:
        return None, 0
    stamps = [p["timestamp"] for p in points]
    values, matched, j, last = [], 0, -1, points[0]["openInterest"]
    for candle in tail:
        while j + 1 < len(stamps) and stamps[j + 1] <= candle["timestamp"]:
            j += 1
        if j >= 0:
            last = points[j]["openInterest"]
            matched += 1
        values.append(last)       # antes del primer dato, el primero (como la pagina)
    return values, matched


def oi_series(tail: list, points: list, smoothing: int = 3, before=None):
    """Los tres modos de OpenInterestIndicator sobre esas velas. points: [{timestamp, openInterest}] en orden.
    Devuelve None si ninguna vela tiene dato (la pagina tampoco manda la serie), o {"oi_hist", "oi", "oi_flow"}.
    oi (29/11): el cambio del OI en las ultimas 1,000 velas. before(i): el OI de hace OI_BACK velas para una vela sin
    tantas velas antes (la fase entera lo lee de la serie); sin el, cuentan las velas que haya."""
    values, matched = oi_values(tail, points)
    if values is None or not matched:
        return None
    hist = [0.0] + [values[i] - values[i - 1] for i in range(1, len(values))]
    cumulative = []
    for i, value in enumerate(values):
        if i >= OI_BACK:
            cumulative.append(value - values[i - OI_BACK])
        else:
            base = before(i) if before is not None else None
            cumulative.append(value - (values[0] if base is None else base))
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


def _typical(c):
    return (c["high"] + c["low"] + c["close"]) / 3.0


def vwap_points(candles: list, vwap=None) -> list:
    """El VWAP y sus bandas con la cuenta del indicador VWAP de App 1 (VWAPIndicator.calculateVWAP y _calculateStdBands),
    operacion por operacion: de sesion (se reinicia en su hora, si paso al menos un dia menos una hora), movil o anclado.
    En una pasada, como la pagina: el de backend/vwap_calculator.py da lo mismo pero recorre cada sesion para cada vela, y
    en la fase entera de 15m serian horas. Puntos {timestamp, vwap, bands}; el anclado, desde su ancla y sin bandas si el
    ancla no es la primera vela (la pagina tampoco las calcula ahi)."""
    cfg = clean_settings({"vwap": vwap if isinstance(vwap, dict) else {}})["vwap"]
    if not candles:
        return []
    kind = cfg["type"]
    data = []
    if kind == "session":
        cum_pv = cum_volume = 0.0
        start = None
        for c in candles:
            hour = dt.datetime.fromtimestamp(c["timestamp"] / 1000, dt.timezone.utc).hour
            if start is None or hour == cfg["resetHour"]:
                if start is None or c["timestamp"] - start >= MIN_SESSION_MS:
                    cum_pv = cum_volume = 0.0
                    start = c["timestamp"]
            price = _typical(c)
            cum_pv += price * c["volume"]
            cum_volume += c["volume"]
            data.append({"timestamp": c["timestamp"], "vwap": cum_pv / cum_volume if cum_volume > 0 else price, "session_start": start})
    elif kind == "rolling":
        period = cfg["rollingPeriod"]
        for i, c in enumerate(candles):
            cum_pv = cum_volume = 0.0
            for w in candles[max(0, i - period + 1):i + 1]:
                cum_pv += _typical(w) * w["volume"]
                cum_volume += w["volume"]
            price = _typical(c)
            data.append({"timestamp": c["timestamp"], "vwap": cum_pv / cum_volume if cum_volume > 0 else price})
    else:
        anchor = 0
        if cfg["anchorTimestamp"]:
            anchor = next((i for i, c in enumerate(candles) if c["timestamp"] >= cfg["anchorTimestamp"]), 0)
        cum_pv = cum_volume = 0.0
        for c in candles[anchor:]:
            price = _typical(c)
            cum_pv += price * c["volume"]
            cum_volume += c["volume"]
            data.append({"timestamp": c["timestamp"], "vwap": cum_pv / cum_volume if cum_volume > 0 else price})
    if len(data) != len(candles):
        return data   # Como _calculateStdBands: con el ancla despues de la primera vela no hay bandas
    multipliers = [m * (CRYPTO_ADJUSTMENT if cfg["applyCryptoAdjustment"] else 1.0) for m in cfg["bandMultipliers"]]
    n = len(candles)
    starts = [0] * n
    if kind == "rolling":
        starts = [max(0, i - cfg["rollingPeriod"] + 1) for i in range(n)]
    elif kind == "session":
        s = 0
        for i in range(n):
            while s < i and candles[s]["timestamp"] < data[i]["session_start"]:
                s += 1
            starts[i] = s
    window = -1
    center = volumes = prices = squares = 0.0
    for i in range(n):
        start, vwap = starts[i], data[i]["vwap"]
        if kind != "rolling":
            if start != window:
                window, center = start, _typical(candles[start])
                volumes = prices = squares = 0.0
                for j in range(start, i):
                    price = _typical(candles[j]) - center
                    volumes += candles[j]["volume"]
                    prices += candles[j]["volume"] * price
                    squares += candles[j]["volume"] * price * price
            price = _typical(candles[i]) - center
            volumes += candles[i]["volume"]
            prices += candles[i]["volume"] * price
            squares += candles[i]["volume"] * price * price
        if i - start + 1 < 2:
            std = 0.0
        else:
            if kind == "rolling":
                volume = weighted = 0.0
                for j in range(start, i + 1):
                    gap = _typical(candles[j]) - vwap
                    weighted += gap * gap * candles[j]["volume"]
                    volume += candles[j]["volume"]
            else:
                volume = volumes
                offset = vwap - center
                weighted = squares - 2 * offset * prices + offset * offset * volume
            std = math.sqrt(max(0.0, weighted / volume)) if volume > 0 else 0.0
        data[i]["bands"] = {}
        for k, mult in enumerate(multipliers):
            data[i]["bands"][f"upper_{k + 1}"] = vwap + std * mult
            data[i]["bands"][f"lower_{k + 1}"] = vwap - std * mult
    return data


def swing_marks(signals: list, swing_bars: int, step: int) -> list:
    """Las marcas del Swing como las manda la pagina: [hora de la vela con que se conoce, lado]. Un swing se conoce al
    cerrar la ultima vela de su derecha; un minimo es alcista (+1) y un maximo, bajista (−1)."""
    return [[s["timestamp"] + swing_bars * step, 1 if s["type"] == "SWING_LOW" else -1] for s in signals]


class PageSeries:
    """Arma, para una estrategia armada en la suite, lo que la pagina mandaria al motor. Cada fuente va aparte: si una
    falla, su serie no va (y el motor dice que ese bloque no cuenta), y las demas siguen."""

    def __init__(self, vwap_calc, oi_points, swing_signals):
        self._vwap_calc = vwap_calc          # (velas, tipo, config) -> puntos, como vwap_calculator.calculate_vwap_with_bands
        self._oi_points = oi_points          # async (moneda, minutos del marco, desde, hasta) -> [{timestamp, openInterest}]
        self._swing = swing_signals          # async (moneda, minutos del marco, velas cerradas[, reglas]) -> (senales, velas del swing)

    async def build(self, symbol: str, tf_minutes: int, rows: list, wanted: set, settings=None, swing=None):
        """rows: velas cerradas (dict de Bybit), en orden. wanted: las claves que lee la estrategia (`needs`). swing: las
        reglas del Swing de la version armada (29/11); sin ellas, las del servidor para la moneda.
        Devuelve ({"lines", "nums", "marks"}, {clave: error}) con lo que se pudo armar."""
        from fastapi.concurrency import run_in_threadpool
        cfg = clean_settings(settings)
        tail = rows[-VIEW:]
        page, errors = {"lines": {}, "nums": {}, "marks": {}}, {}
        if not tail or not wanted:
            return page, errors
        if "delta" in wanted:
            page["nums"]["delta"] = delta_series(tail)
        if "cvd" in wanted:
            page["nums"]["cvd"] = cvd_series(tail, cfg["cvd"]["resetPeriod"])
        # Una accion de la suite (01/12/2026, fase 5 del plan de acciones): su simbolo no termina en USDT. Su VWAP es el de
        # la sesion regular, como en el grafico, y no tiene interes abierto
        stock = not str(symbol).endswith("USDT")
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
                found = await (self._swing(symbol, tf_minutes, rows, swing) if swing else self._swing(symbol, tf_minutes, rows))
                signals, bars = found
                page["marks"]["swing"] = swing_marks(signals, bars, tf_minutes * 60_000)
            except Exception as e:
                errors["swing"] = f"{type(e).__name__}: {e}"[:160]
        return page, errors


# ---------- la fase entera, para el backtesting global (29/11) ----------
def oi_points(symbol: str, tf_minutes: int):
    """El interes abierto local de App 1 para una moneda, en las horas de apertura de las velas del marco (como lo pide el
    indicador a /api/open-interest): la serie de 5 minutos de oi_store (BTC) o, si no, la de Bybit de oi_history.
    Devuelve (marcas en ms, valores) en orden, o None sin datos."""
    import oi_history
    import oi_store
    step = max(int(tf_minutes), 5) * 60_000
    loaded = oi_store.points(symbol)
    if loaded is not None:
        times, values = np.asarray(loaded[0], dtype=np.int64) * 60_000, np.asarray(loaded[1], dtype=float)
    else:
        found = oi_history.series(symbol, "bybit")
        if found is None:
            return None
        times, values = np.asarray(found[0], dtype=np.int64), np.asarray(found[1], dtype=float)
    keep = (times % step == 0) & np.isfinite(values)
    if not keep.any():
        return None
    return times[keep], values[keep]


def full_series(symbol: str, tf_minutes: int, bars: list, wanted: set, settings=None, swing=None, oi=None):
    """Lo que la pagina mandaria al motor, para todas esas velas (las de la fase con su calentamiento), con las fuentes
    de App 1: el VWAP con la cuenta de la pagina, el interes abierto local (oi_points; `oi` lo da hecho, para las pruebas)
    y el Swing de swing_rules con las reglas de la version. bars: velas del probador ({t, o, h, l, c, vol}).
    Devuelve ({"lines", "nums", "marks"} con una serie por vela, {clave: error})."""
    cfg = clean_settings(settings)
    page, errors = {"lines": {}, "nums": {}, "marks": {}}, {}
    if not bars or not wanted:
        return page, errors
    candles = [{"timestamp": b["t"], "open": b["o"], "high": b["h"], "low": b["l"], "close": b["c"], "volume": b["vol"]} for b in bars]
    step = int(tf_minutes) * 60_000
    if "delta" in wanted:
        page["nums"]["delta"] = delta_series(candles)
    if "cvd" in wanted:
        page["nums"]["cvd"] = cvd_series(candles, cfg["cvd"]["resetPeriod"])
    if wanted & set(LINE_KEYS):
        try:
            lines = vwap_lines(candles, vwap_points(candles, cfg["vwap"]))
            page["lines"].update({k: lines[k] for k in wanted if k in lines})
        except Exception as e:
            errors["vwap"] = f"{type(e).__name__}: {e}"[:160]
    if wanted & set(OI_KEYS):
        try:
            found = oi if oi is not None else oi_points(symbol, tf_minutes)
            if found is None:
                errors["oi"] = "sin interes abierto local de esta moneda"
            else:
                times, values = found
                points = [{"timestamp": int(t), "openInterest": float(v)} for t, v in zip(times, values)]

                def before(i):
                    # El OI de hace OI_BACK velas, leido de la serie: el de la ultima marca en esa hora o antes
                    target = candles[i]["timestamp"] - OI_BACK * step
                    k = int(np.searchsorted(times, target, side="right")) - 1
                    return float(values[k]) if k >= 0 else float(values[0])

                series = oi_series(candles, points, cfg["oi"]["smoothing"], before)
                if series is None:
                    errors["oi"] = "sin interes abierto en esas velas"
                else:
                    page["nums"].update({k: series[k] for k in wanted if k in series})
        except Exception as e:
            errors["oi"] = f"{type(e).__name__}: {e}"[:160]
    if "swing" in wanted:
        try:
            rules = swing_rules.clean_rules(clean_swing(swing))
            signals = swing_rules.detect(candles, rules, symbol, None, None)
            page["marks"]["swing"] = swing_marks(signals, rules["swingBars"], step)
        except Exception as e:
            errors["swing"] = f"{type(e).__name__}: {e}"[:160]
    return page, errors
