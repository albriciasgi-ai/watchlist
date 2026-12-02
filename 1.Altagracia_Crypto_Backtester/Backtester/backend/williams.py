"""
Indicadores de Bill Williams para el probador de reglas (20/11/2026): el mismo cálculo de
frontend/src/components/indicators/williams.js, operación por operación (prueba de paridad en tests/test_williams.py).
Si cambia una regla aquí, hay que cambiarla allá.

Elementos del probador (solo necesitan velas: valen en todas las monedas, en las acciones y en 1D):
- WD, 1.er sabio: barra divergente lejos de la boca, con angulación y el AO en contra. La zona es la vela: con la
  entrada "stop", la orden va en su máximo (largo) o su mínimo (corto), y el stop "extremo de la vela" en el otro.
- WA, 2.º sabio: la tercera barra seguida del mismo color del AO tras una del otro. La zona es la vela.
- WF, 3.er sabio: el fractal de su lado, desde la vela en que se sabe; la zona es su nivel. Solo los que el precio
  pasó estando del lado correcto de los dientes (que se saben en la apertura de esa vela: van desplazados). info.expiry
  son las velas hasta que el precio lo pasó: la orden stop espera hasta ahí.

Todo se sabe al cerrar la vela del evento (`known`). Nada mira el futuro.

Motor 10 (28/11/2026, galería 3 del protocolo de pruebas, decidido por el usuario):
- WD pide además la angulación como la describe el usuario: el ángulo entre la recta del precio y la de los labios,
  desde la última vela que tocó el Alligator hasta la barra, de `minAngle` grados o más (20; 0 la apaga);
- WA solo con un 1.er sabio del mismo lado que todavía vale (`secondAfterFirst`): el precio no pasó su otro extremo (su
  stop), no hubo después uno del otro lado y tiene FIRST_LIFE velas o menos;
- WF, la vela cierra más allá del fractal (`thirdClose`; la mecha sola ya no lo rompe), y solo tras el 1.º y el 2.º
  (`thirdAfterSecond`): un 1.er sabio que vale y un 2.º después de él. Con la orden stop (la del libro) se llena al
  pasarlo, y se cancela si el 1.º y el 2.º no estaban al cierre de la vela anterior.

Motor 12 (29/11/2026, segunda revisión de la galería 3, decidido por el usuario: «es mejor medirlo por distancia»):
- WD pide además la «cauchera»: la barra entera a `minDistAtr` ATR o más de la línea más cercana del Alligator (1.0) y
  la mecha del lado del giro (la de abajo en una alcista) de `minWick` del rango o más (0.33). El ángulo del motor
  10 sigue (sin él volvía una barra que el usuario descartó, alineada con el Alligator). El 2.º y el 3.º piden este
  1.er sabio;
- WB, el sabio breakout (idea del usuario): con el Alligator dormido (las líneas cruzadas o con una abertura de menos de
  `sleepAtr` ATR) en cada una de las `wbBars` velas anteriores (5), una vela cierra más allá del último fractal de su lado
  con `wbVol` veces o más la mediana del volumen de las WB_VOL_BARS anteriores (2; 0 no pide volumen). Largo si rompe
  hacia arriba, corto hacia abajo; no pide el 1.º ni el 2.º. Se sabe al cerrar la vela; la zona va del fractal al cierre.

Motor 13 (30/11/2026, tercera revisión de la galería 3, decidido por el usuario: «sí, aplícalas»):
- WD a `minDistAtr` 1.3 ATR o más de las líneas (antes 1; «el precio debe estar muy alejado de ellos») y con la boca del
  Alligator abierta hacia la tendencia de la que viene la barra (`openMouth`): los labios más allá de la mandíbula (bajo
  ella en una alcista). El usuario la pidió «bien abierta»; el Alligator despierto de la app (las tres líneas en orden)
  sacaba 7 de sus 10 casos buenos. El 2.º y el 3.º piden este 1.er sabio;
- WA con el AO del otro lado del cero en la vela de la señal (`secondAoSide`): bajo el cero en un largo, sobre él en un
  corto («si es para un long, el AO sea negativo»). Es el mismo 2.º sabio en la cadena del 3.º;
- WB, además, con las tres líneas casi horizontales: en las `wbFlatBars` velas antes de la ruptura (12) caben en una
  franja de `wbFlatAtr` ATR de la vela anterior a la ruptura (1; 0 no lo pide).

Motor 14 (30/11/2026, cuarta revisión de la galería 3, decidido por el usuario):
- WD es un swing (`firstSwing`): la barra es un fractal de su lado (dos velas a cada lado, como los fractales de Williams;
  un mínimo en una alcista) y se sabe cuando se sabe el fractal, 2 velas después o más. El 2.º y el 3.º la cuentan desde
  ahí (`known`);
- WD tras una tendencia de `minTrendBars` velas o más (20; 0 no lo pide): las velas desde el máximo (en una alcista; el
  mínimo en una bajista) de las TREND_BACK velas anteriores. «Si ha bajado/subido poco tiempo, posiblemente va a seguir en
  su dirección»;
- WB, la opción de los labios por fuera (`wbLipsOut`, apagada): en la vela de la ruptura, los labios más allá de los
  dientes y de la mandíbula, en el sentido de la ruptura.

Filtros (filter_ok), en la vela de la señal y a favor del trade: el Alligator (despierto, del lado de los dientes o
dormido), la zona, y desde el 21/11 (pedido del usuario: faltaban el AO, el AC y los demás) el AO y el AC (su barra a
favor, del lado del cero a favor, o las dos), el Gator (comiendo, despierto o dormido) y el tipo de vela del MFI.
"""
import math
import statistics

NAN = float("nan")

CODES = {
    "WD": "Barra divergente (1.er sabio de Williams)",
    "WA": "AO, tres barras del mismo color (2.º sabio)",
    "WF": "Ruptura de fractal (3.er sabio)",
    "WB": "Sabio breakout (ruptura de fractal con el Alligator dormido y volumen)",
}

DEFAULTS = {
    "jawLen": 13, "jawShift": 8, "teethLen": 8, "teethShift": 5, "lipsLen": 5, "lipsShift": 3, "sleepAtr": 0.5,
    "fast": 5, "slow": 34, "signal": 5, "maxRight": 20,
    "lookback": 1, "angBars": 5, "minGapAtr": 0.0, "requireAo": True, "pendingBars": 5, "alligatorFilter": True,
    # Motor 10 (ver arriba)
    "minAngle": 20.0, "secondAfterFirst": True, "thirdClose": True, "thirdAfterSecond": True,
    # Motor 12 (ver arriba; la distancia, 1.3 desde el motor 13)
    "minDistAtr": 1.3, "minWick": 0.33, "wbBars": 5, "wbVol": 2.0,
    # Motor 13 (ver arriba)
    "openMouth": True, "secondAoSide": True, "wbFlatBars": 12, "wbFlatAtr": 1.0,
    # Motor 14 (ver arriba)
    "firstSwing": True, "minTrendBars": 20, "wbLipsOut": False,
}

TREND_BACK = 100    # Velas hacia atrás para buscar el extremo donde empezó la tendencia (motor 14)
CONTACT_BACK = 150  # Velas hacia atrás para buscar el último contacto con el Alligator (la angulación del motor 10)
FIRST_LIFE = 50     # Velas que vale un 1.er sabio para el 2.º y el 3.º (motor 10)
WB_VOL_BARS = 20    # Velas anteriores con que se compara el volumen del sabio breakout (motor 12)

# Filtros del AO y el AC: color, su barra va a favor (verde, sube, en un largo; roja en un corto); zero, del lado del
# cero a favor (sobre el cero en un largo); both, las dos
MOMENTUM_MODES = ("color", "zero", "both")
# Gator: eating, las dos barras crecen (la boca se abre); open, al menos una crece (no duerme); sleeping, las dos se achican
GATOR_MODES = ("eating", "open", "sleeping")
# Tipo de vela del MFI (1 verde: suben el MFI y el volumen; 2 fade: bajan los dos; 3 fake: sube el MFI y baja el
# volumen; 4 squat: baja el MFI y sube el volumen) que deja pasar cada modo del filtro
MFI_TYPES = {1: "verde", 2: "fade", 3: "fake", 4: "squat"}
MFI_MODES = {"green": (1,), "squat": (4,), "volume": (1, 4), "notFake": (1, 2, 4)}


def _finite(x):
    return x == x and x not in (math.inf, -math.inf)


def sma(values, n):
    """Media simple de n con suma corrida, desde el primer valor finito (como williams.js)."""
    length = len(values)
    out = [NAN] * length
    first = 0
    while first < length and not _finite(values[first]):
        first += 1
    total = 0.0
    for i in range(first, length):
        total += values[i]
        if i - first >= n:
            total -= values[i - n]
        if i - first >= n - 1:
            out[i] = total / n
    return out


def smma(values, n):
    """Media suavizada de Wilder: la primera es la media simple de n; después (anterior × (n − 1) + valor) ÷ n."""
    length = len(values)
    out = [NAN] * length
    if length < n:
        return out
    total = 0.0
    for i in range(n):
        total += values[i]
    previous = total / n
    out[n - 1] = previous
    for i in range(n, length):
        previous = (previous * (n - 1) + values[i]) / n
        out[i] = previous
    return out


def atr_of(h, l, c, n=14):
    """Rango verdadero promedio de Wilder desde la primera vela."""
    out = [0.0] * len(h)
    for i in range(len(h)):
        previous = c[i - 1] if i else c[0]
        tr = max(h[i] - l[i], abs(h[i] - previous), abs(l[i] - previous))
        out[i] = out[i - 1] + (tr - out[i - 1]) / n if i else tr
    return out


def shifted(raw, shift):
    out = [NAN] * len(raw)
    for i in range(shift, len(raw)):
        out[i] = raw[i - shift]
    return out


def directions(values):
    """1 si sube respecto de la anterior, −1 si baja; un empate conserva la dirección anterior; 0 sin dato."""
    out = [0] * len(values)
    for i in range(1, len(values)):
        a, b = values[i], values[i - 1]
        if not _finite(a) or not _finite(b):
            continue
        out[i] = 1 if a > b else (-1 if a < b else out[i - 1])
    return out


def fractals(h, l, max_right=20):
    """Fractales en el orden en que se saben: {dir, index, price, known}."""
    out, open_ = [], []
    for i in range(len(h)):
        for f in open_:
            if f["done"]:
                continue
            x = h[i] if f["dir"] > 0 else l[i]
            if (x > f["price"] if f["dir"] > 0 else x < f["price"]) or i - f["index"] > max_right:
                f["done"] = True
                continue
            if x < f["price"] if f["dir"] > 0 else x > f["price"]:
                f["lower"] += 1
                if f["lower"] == 2:
                    out.append({"dir": f["dir"], "index": f["index"], "price": f["price"], "known": i})
                    f["done"] = True
        open_ = [f for f in open_ if not f["done"]]
        if i >= 2:
            if h[i] > h[i - 1] and h[i] > h[i - 2]:
                open_.append({"dir": 1, "index": i, "price": h[i], "lower": 0, "done": False})
            if l[i] < l[i - 1] and l[i] < l[i - 2]:
                open_.append({"dir": -1, "index": i, "price": l[i], "lower": 0, "done": False})
    return out


def alligator_state(jaw, teeth, lips, atr, sleep_atr):
    out = [0] * len(jaw)
    for i in range(len(jaw)):
        J, T, L = jaw[i], teeth[i], lips[i]
        if not (_finite(J) and _finite(T) and _finite(L)):
            continue
        spread = max(J, T, L) - min(J, T, L)
        if spread < sleep_atr * atr[i]:
            continue
        if L > T > J:
            out[i] = 1
        elif L < T < J:
            out[i] = -1
    return out


def compute(h, l, c, cfg=None, v=None):
    """Las series de Williams de velas cerradas (listas). cfg: los parámetros de DEFAULTS que cambian. Con el volumen
    (v), también el MFI y su tipo de vela."""
    cfg = {**DEFAULTS, **(cfg or {})}
    n = len(h)
    med = [(h[i] + l[i]) / 2 for i in range(n)]
    jaw_raw, teeth_raw, lips_raw = smma(med, cfg["jawLen"]), smma(med, cfg["teethLen"]), smma(med, cfg["lipsLen"])
    jaw, teeth, lips = shifted(jaw_raw, cfg["jawShift"]), shifted(teeth_raw, cfg["teethShift"]), shifted(lips_raw, cfg["lipsShift"])
    atr = atr_of(h, l, c, 14)
    fast, slow = sma(med, cfg["fast"]), sma(med, cfg["slow"])
    ao = [fast[i] - slow[i] if _finite(slow[i]) else NAN for i in range(n)]
    ao_dir = directions(ao)
    avg = sma(ao, cfg["signal"])
    ac = [ao[i] - avg[i] if _finite(avg[i]) else NAN for i in range(n)]
    ac_dir = directions(ac)
    zone = [NAN] * n
    for i in range(n):
        if ao_dir[i] and ac_dir[i]:
            zone[i] = 1 if ao_dir[i] == 1 and ac_dir[i] == 1 else (-1 if ao_dir[i] == -1 and ac_dir[i] == -1 else 0)
    # Gator: arriba |mandíbula − dientes| y abajo |dientes − labios| (el gráfico lo dibuja negativo), con las líneas como
    # se dibujan en la vela; cada barra crece (verde) o se achica (roja)
    g_up = [abs(jaw[i] - teeth[i]) if _finite(jaw[i]) and _finite(teeth[i]) else NAN for i in range(n)]
    g_down = [abs(teeth[i] - lips[i]) if _finite(teeth[i]) and _finite(lips[i]) else NAN for i in range(n)]
    out = {"med": med, "close": list(c), "jaw": jaw, "teeth": teeth, "lips": lips, "atr": atr, "ao": ao, "aoDir": ao_dir, "ac": ac, "acDir": ac_dir,
           "zone": zone, "state": alligator_state(jaw, teeth, lips, atr, cfg["sleepAtr"]), "fractals": fractals(h, l, cfg["maxRight"]),
           "gUp": g_up, "gDown": g_down, "gUpDir": directions(g_up), "gDownDir": directions(g_down)}
    if v is not None:
        # MFI: (máximo − mínimo) ÷ volumen; su tipo sale de la dirección del MFI y la del volumen (0: sin dato)
        mfi = [(h[i] - l[i]) / v[i] if v[i] > 0 else NAN for i in range(n)]
        mfi_dir, vol_dir = directions(mfi), directions([float(x) for x in v])
        kinds = [0] * n
        for i in range(n):
            if mfi_dir[i] and vol_dir[i]:
                kinds[i] = (1 if vol_dir[i] > 0 else 3) if mfi_dir[i] > 0 else (4 if vol_dir[i] > 0 else 2)
        out["mfi"], out["mfiType"] = mfi, kinds
    return out


def angulation(h, l, series, i, d):
    """
    La angulación de la barra divergente del motor 10, como la describe el usuario (galería 3, 27/11/2026): el ángulo
    entre la recta del precio y la de los labios, desde la última vela que tocó el Alligator (donde el precio lo cruzó)
    hasta la barra. Las pendientes van en ATR de la barra por vela (1 ATR por vela son 45°): la del precio, del precio
    medio de esa vela al de la barra; la de los labios, en esas mismas velas. Positivo si el precio se aleja de los
    labios. En grados; None sin contacto en las CONTACT_BACK velas anteriores. Solo usa velas hasta la barra.
    Tocar el Alligator: en una barra alcista (bajo las líneas) el máximo llega a la línea más baja; en una bajista, el
    mínimo a la más alta.
    """
    jaw, teeth, lips, atr = series["jaw"], series["teeth"], series["lips"], series["atr"]
    touch = None
    for k in range(i - 1, max(-1, i - 1 - CONTACT_BACK), -1):
        J, T, L = jaw[k], teeth[k], lips[k]
        if not (_finite(J) and _finite(T) and _finite(L)):
            return None
        if (h[k] >= min(J, T, L)) if d > 0 else (l[k] <= max(J, T, L)):
            touch = k
            break
    if touch is None or not atr[i] > 0:
        return None
    n = i - touch
    x = (lips[i] - lips[touch]) / atr[i] / n
    y = ((h[i] + l[i]) / 2 - (h[touch] + l[touch]) / 2) / atr[i] / n
    # El ángulo entre las dos rectas: atan(x) − atan(y), del lado del trade
    return math.atan2(d * (x - y), 1 + x * y) * (180.0 / math.pi)


def first_chains(firsts, seconds, h, l, n):
    """
    Motor 10: en qué velas vale un 1.er sabio para el 2.º y el 3.º. Un 1.er sabio (vela k) vale en las velas siguientes
    mientras el precio no pase su otro extremo (su stop), no llegue uno del otro lado y tenga FIRST_LIFE velas o menos.
    valid[lado][j]: alguno vale en la vela j. chain[lado][j]: alguno vale y después de él (hasta j) hubo un 2.º sabio del
    mismo lado (seconds: las velas de todos los 2.º sabios, con o sin el 1.º).
    Motor 14: un 1.er sabio que se sabe después de su vela (el swing, `known`) vale desde que se sabe, y uno del otro lado
    lo corta desde que se sabe ese otro. Sin `known`, como antes.
    """
    valid = {1: [False] * n, -1: [False] * n}
    chain = {1: [False] * n, -1: [False] * n}
    by_side = {side: [(w["index"], w.get("known", w["index"])) for w in firsts if w["dir"] == side] for side in (1, -1)}
    second_at = {1: sorted(x["index"] for x in seconds if x["dir"] > 0), -1: sorted(x["index"] for x in seconds if x["dir"] < 0)}
    for w in firsts:
        k, d = w["index"], w["dir"]
        known = w.get("known", k)
        end = min(n - 1, k + FIRST_LIFE)
        for j in range(k + 1, end + 1):
            if (l[j] < l[k]) if d > 0 else (h[j] > h[k]):
                end = j - 1
                break
        opposite = [kn for index, kn in by_side[-d] if index > k]
        if opposite:
            end = min(end, min(opposite) - 1)
        follow = next((x for x in second_at[d] if x > k), None)
        for j in range(max(k + 1, known), end + 1):
            valid[d][j] = True
            if follow is not None and follow <= j:
                chain[d][j] = True
    return valid, chain


def trend_bars(h, l, i, d):
    """Motor 14: cuántas velas lleva la tendencia de la que viene una barra de dirección d en la vela i: las velas desde el
    máximo (d > 0: viene de una bajada) o el mínimo (d < 0) de las TREND_BACK velas anteriores; con extremos iguales, el
    más reciente."""
    window = range(max(0, i - TREND_BACK), i + 1)
    q = max(window, key=lambda k: (h[k], k)) if d > 0 else min(window, key=lambda k: (l[k], -k))
    return i - q


def stretch(o, h, l, c, i, d, lines, atr):
    """
    La «cauchera» de la barra divergente del motor 12 (segunda revisión de la galería 3, 29/11/2026): la distancia de la
    barra a la línea más cercana del Alligator, en ATR de la barra (en una alcista, de su máximo a la línea más baja), y la
    mecha del lado del giro (la de abajo en una alcista), en parte del rango. (distancia, mecha)
    """
    rng = h[i] - l[i]
    wick = ((min(o[i], c[i]) - l[i]) if d > 0 else (h[i] - max(o[i], c[i]))) / rng if rng > 0 else 0.0
    dist = ((min(lines) - h[i]) if d > 0 else (l[i] - max(lines))) / atr[i] if atr[i] > 0 else 0.0
    return dist, wick


def first_second(o, h, l, c, series, cfg):
    """Los 1.er y 2.º sabios con la forma del libro (el 1.º con su angulación y, desde el motor 12, su distancia a las
    líneas y su mecha; desde el 13, con la boca abierta, y el 2.º con el AO del otro lado del cero; desde el 14, el 1.º
    como swing y tras una tendencia), antes de mirar si el 2.º sigue a un 1.º. cfg: DEFAULTS con lo que cambia.
    Cada 1.º lleva `known`, la vela con cuyo cierre se sabe (con el swing, la que confirma su fractal), y `trend`, las
    velas de la tendencia de la que viene (trend_bars). ([1.º], [2.º])"""
    jaw, teeth, lips, atr, ao_dir = series["jaw"], series["teeth"], series["lips"], series["atr"], series["aoDir"]
    ao = series["ao"]
    n = len(h)
    k, back = max(1, int(cfg["angBars"])), max(1, int(cfg["lookback"]))
    min_angle = float(cfg["minAngle"] or 0)
    min_dist, min_wick = float(cfg.get("minDistAtr") or 0), float(cfg.get("minWick") or 0)
    mouth_open, ao_side = cfg.get("openMouth") is not False, cfg.get("secondAoSide") is not False
    # Motor 14: la barra es un fractal de su lado (un mínimo en una alcista) y se sabe cuando se sabe el fractal
    swing, min_trend = cfg.get("firstSwing") is not False, max(0, int(cfg.get("minTrendBars") or 0))
    swing_known = {(f["index"], f["dir"]): f["known"] for f in series["fractals"]} if swing else None
    firsts, seconds = [], []
    for i in range(max(back, k), n):
        J, T, L = jaw[i], teeth[i], lips[i]
        if _finite(J) and _finite(T) and _finite(L) and _finite(jaw[i - k]):
            mid = (h[i] + l[i]) / 2
            lowest, highest = math.inf, -math.inf
            for j in range(1, back + 1):
                lowest, highest = min(lowest, l[i - j]), max(highest, h[i - j])
            if l[i] < lowest and c[i] > mid and h[i] < min(J, T, L):
                gap, before = J - h[i], jaw[i - k] - h[i - k]
                if gap > before and gap >= cfg["minGapAtr"] * atr[i] and (not cfg["requireAo"] or ao_dir[i] == -1):
                    dist, wick = stretch(o, h, l, c, i, 1, (J, T, L), atr)
                    # Motor 13: la boca abierta hacia la bajada de la que viene, los labios bajo la mandíbula
                    if dist >= min_dist and wick >= min_wick and (not mouth_open or J - L > 0):
                        angle = angulation(h, l, series, i, 1)
                        known = swing_known.get((i, -1)) if swing else i
                        trend = trend_bars(h, l, i, 1)
                        if (min_angle <= 0 or (angle is not None and angle >= min_angle)) and known is not None and trend >= min_trend:
                            firsts.append({"wise": 1, "dir": 1, "index": i, "known": known, "entry": h[i], "stop": l[i], "angle": angle,
                                           "dist": dist, "wick": wick, "mouth": (J - L) / atr[i] if atr[i] > 0 else 0.0, "trend": trend})
            elif h[i] > highest and c[i] < mid and l[i] > max(J, T, L):
                gap, before = l[i] - J, l[i - k] - jaw[i - k]
                if gap > before and gap >= cfg["minGapAtr"] * atr[i] and (not cfg["requireAo"] or ao_dir[i] == 1):
                    dist, wick = stretch(o, h, l, c, i, -1, (J, T, L), atr)
                    if dist >= min_dist and wick >= min_wick and (not mouth_open or L - J > 0):
                        angle = angulation(h, l, series, i, -1)
                        known = swing_known.get((i, 1)) if swing else i
                        trend = trend_bars(h, l, i, -1)
                        if (min_angle <= 0 or (angle is not None and angle >= min_angle)) and known is not None and trend >= min_trend:
                            firsts.append({"wise": 1, "dir": -1, "index": i, "known": known, "entry": l[i], "stop": h[i], "angle": angle,
                                           "dist": dist, "wick": wick, "mouth": (L - J) / atr[i] if atr[i] > 0 else 0.0, "trend": trend})
        if i >= 3:
            s = ao_dir[i]
            if s != 0 and ao_dir[i - 1] == s and ao_dir[i - 2] == s and ao_dir[i - 3] == -s:
                # Motor 13: el AO del otro lado del cero (bajo el cero en un largo); las tres barras lo están
                if not ao_side or (_finite(ao[i]) and ao[i] * s < 0):
                    seconds.append({"wise": 2, "dir": s, "index": i, "entry": h[i] if s > 0 else l[i], "stop": l[i] if s > 0 else h[i]})
    return firsts, seconds


def wise_men(o, h, l, c, series, cfg=None):
    """Señales de los tres sabios sin resolver su entrada (eso lo hace el probador con la orden stop):
    {wise, dir, index, entry, stop} del 1.º (con `angle`) y el 2.º, y {wise: 3, dir, index (vela en que se supo el
    fractal), entry, hit} del 3.º, solo si el precio lo pasó del lado correcto de los dientes. Con el motor 10: el 1.º con
    su angulación, el 2.º tras un 1.º que vale y el 3.º con el cierre más allá y tras el 1.º y el 2.º (ver arriba)."""
    cfg = {**DEFAULTS, **(cfg or {})}
    teeth = series["teeth"]
    n = len(h)
    firsts, seconds = first_second(o, h, l, c, series, cfg)
    valid, chain = first_chains(firsts, seconds, h, l, n)
    out = firsts + [x for x in seconds if not cfg["secondAfterFirst"] or valid[x["dir"]][x["index"]]]

    # El 3.º: el último fractal de cada lado espera hasta que el precio lo pasa (con el motor 10, hasta que una vela
    # cierra más allá) o llega otro. Una ruptura que no vale (del lado equivocado de los dientes, o sin el 1.º y el 2.º)
    # también lo gasta
    pending, f_list, f = {1: None, -1: None}, series["fractals"], 0
    for j in range(n):
        for side in (1, -1):
            p = pending[side]
            if p is None:
                continue
            x = c[j] if cfg["thirdClose"] else (h[j] if side > 0 else l[j])
            if not (x > p["price"] if side > 0 else x < p["price"]):
                continue
            T = teeth[j]
            ok = not cfg["alligatorFilter"] or (_finite(T) and (p["price"] > T if side > 0 else p["price"] < T))
            if ok and (not cfg["thirdAfterSecond"] or chain[side][j]):
                out.append({"wise": 3, "dir": side, "index": p["known"], "entry": p["price"], "hit": j, "fractal": p["index"]})
            pending[side] = None
        while f < len(f_list) and f_list[f]["known"] == j:
            pending[f_list[f]["dir"]] = f_list[f]
            f += 1
    out.sort(key=lambda s: (s["index"], s["wise"], -s["dir"]))
    return out


def breakouts(h, l, c, v, series, cfg=None):
    """
    El sabio breakout del motor 12 (pedido del usuario en la galería 3, 29/11/2026: «con los alligators entrecruzados,
    romper el fractal con volumen para hacer un breakout», y entrecruzados «durante varias velas»): con el Alligator
    dormido (su estado 0: las líneas cruzadas o con una abertura de menos de sleepAtr ATR) en cada una de las `wbBars`
    velas anteriores, una vela cierra más allá del último fractal de su lado con `wbVol` veces o más la mediana del
    volumen de las WB_VOL_BARS anteriores (0: no pide volumen). Largo si rompe hacia arriba, corto si rompe hacia abajo;
    no pide el 1.º ni el 2.º sabio. Como en el 3.º, cada fractal espera hasta que un cierre lo pasa o llega otro del mismo
    lado, y un cierre más allá sin lo demás también lo gasta. Se sabe al cerrar la vela; nada mira el futuro.
    Motor 13 (tercera revisión: «que también lleven muchas velas casi horizontales»): además, en las `wbFlatBars` velas
    anteriores las tres líneas caben en una franja de `wbFlatAtr` ATR de la vela anterior a la ruptura (0 no lo pide).
    Motor 14 (cuarta revisión: los Alligator «alineados para subir si es para un long», como opción): con `wbLipsOut`, en
    la vela de la ruptura los labios quedan más allá de los dientes y de la mandíbula, en el sentido de la ruptura.
    [{wise: "B", dir, index (vela de la ruptura), entry (nivel del fractal), fractal, fractalKnown, volume (veces la
    mediana, o None), flat (la franja de las líneas en esas velas, en ATR, o None)}]
    """
    cfg = {**DEFAULTS, **(cfg or {})}
    jaw, teeth, lips, state, atr = series["jaw"], series["teeth"], series["lips"], series["state"], series["atr"]
    asleep_bars = max(1, int(cfg["wbBars"]))
    vol_x = float(cfg["wbVol"] or 0)
    flat_bars, flat_atr = max(1, int(cfg["wbFlatBars"])), float(cfg["wbFlatAtr"] or 0)
    lips_out = cfg.get("wbLipsOut") is True
    n = len(h)
    pending, f_list, f, out = {1: None, -1: None}, series["fractals"], 0, []
    for j in range(n):
        for side in (1, -1):
            p = pending[side]
            if p is None or not (c[j] > p["price"] if side > 0 else c[j] < p["price"]):
                continue
            pending[side] = None  # El cierre más allá lo gasta, valga o no
            if j < asleep_bars or not all(_finite(jaw[q]) and _finite(teeth[q]) and _finite(lips[q]) and state[q] == 0
                                          for q in range(j - asleep_bars, j)):
                continue
            flat = None
            if j >= flat_bars and atr[j - 1] > 0:
                window = [(jaw[q], teeth[q], lips[q]) for q in range(j - flat_bars, j)]
                if all(_finite(x) for row in window for x in row):
                    flat = (max(max(row) for row in window) - min(min(row) for row in window)) / atr[j - 1]
            if flat_atr > 0 and (flat is None or flat > flat_atr):
                continue
            # Motor 14: los labios por fuera, del lado de la ruptura (sobre los dientes y la mandíbula en un largo)
            if lips_out and not (_finite(jaw[j]) and _finite(teeth[j]) and _finite(lips[j])
                                 and (lips[j] > max(teeth[j], jaw[j]) if side > 0 else lips[j] < min(teeth[j], jaw[j]))):
                continue
            ratio = None
            if v is not None and j >= WB_VOL_BARS:
                base = statistics.median(v[j - WB_VOL_BARS:j])
                if base > 0:
                    ratio = v[j] / base
                if vol_x > 0 and not (base > 0 and v[j] >= vol_x * base):
                    continue
            elif vol_x > 0:
                continue
            out.append({"wise": "B", "dir": side, "index": j, "entry": p["price"], "fractal": p["index"],
                        "fractalKnown": p["known"], "volume": ratio, "flat": flat})
        while f < len(f_list) and f_list[f]["known"] == j:
            pending[f_list[f]["dir"]] = f_list[f]
            f += 1
    return out


def fractal_orders(h, l, series, cfg=None, chain=None):
    """
    El 3.er sabio como orden stop, desde la vela en que se supo cada fractal (F-06 del protocolo de pruebas, 22/11/2026):
    espera hasta que el precio lo pasa, llega otro fractal del mismo lado o se acaban las velas. Si lo pasa del lado
    equivocado de los dientes (con el filtro del Alligator), se cancela en esa vela. Antes solo existía la orden de los
    fractales que el precio rompía después: los trades eran los mismos, pero la señal dependía del futuro.
    Con el motor 10 y `chain` (first_chains), también se cancela si al cierre de la vela anterior no estaban el 1.º y el
    2.º sabio. Se llena al pasar el fractal, como el libro: el cierre más allá es de las demás entradas.
    [{dir, index (vela en que se supo), entry, fractal, expiry (velas que espera, desde la siguiente), hit (vela del llenado o None)}]
    """
    cfg = {**DEFAULTS, **(cfg or {})}
    teeth, fractals_found, n = series["teeth"], series["fractals"], len(h)
    pending, f, out = {1: None, -1: None}, 0, []

    def close(p, last, hit):
        out.append({"dir": p["dir"], "index": p["known"], "entry": p["price"], "fractal": p["index"],
                    "expiry": max(0, last - p["known"]), "hit": hit})

    for j in range(n):
        for side in (1, -1):
            p = pending[side]
            if p is None or not (h[j] > p["price"] if side > 0 else l[j] < p["price"]):
                continue
            T = teeth[j]
            valid = not cfg["alligatorFilter"] or (_finite(T) and (p["price"] > T if side > 0 else p["price"] < T))
            if valid and chain is not None and cfg["thirdAfterSecond"]:
                valid = j > 0 and chain[side][j - 1]
            close(p, j if valid else j - 1, j if valid else None)  # Del lado equivocado: se cancela antes de llenarse
            pending[side] = None
        while f < len(fractals_found) and fractals_found[f]["known"] == j:
            old = pending[fractals_found[f]["dir"]]
            if old is not None:
                close(old, j, None)  # Llega otro: la de antes esperó hasta esta vela
            pending[fractals_found[f]["dir"]] = fractals_found[f]
            f += 1
    for side in (1, -1):
        if pending[side] is not None:
            close(pending[side], n - 1, None)
    out.sort(key=lambda o: (o["index"], -o["dir"]))
    return out


def events(bars, tf, cfg=None, codes=("WD", "WA", "WF"), at_hit=False, orders=False):
    """Eventos del probador: {code, dir, t, known, lo, hi, info} con la forma de los de of_elements.
    El 3.er sabio va en la vela en que se supo su fractal, para la orden stop que espera en él (info["expiry"]: las velas
    hasta que el precio lo pasa). Con at_hit va en la vela que lo pasa: para cualquier otra entrada, porque antes de esa
    vela no se sabe si el precio lo pasará (21/11: con entrada a mercado, la regla entraba sabiendo que lo rompería).
    Con orders (el probador, con la orden stop; F-06, 22/11/2026): una orden por fractal desde que se supo, se rompa o
    no (info["broken"]; info["expiry"]: las velas que espera). Sin orders, solo los fractales que el precio pasa, como
    los lee la suite (wise_smc_watch.detect pasa cada uno a la vela que lo pasa con su expiry: así no mira el futuro).
    El sabio breakout (WB, motor 12) va siempre en la vela de la ruptura: el volumen y el cierre se saben al cerrarla."""
    tf_ms = int(tf) * 60000
    o, h, l, c = [b["o"] for b in bars], [b["h"] for b in bars], [b["l"] for b in bars], [b["c"] for b in bars]
    series = compute(h, l, c, cfg)
    code_of = {1: "WD", 2: "WA", 3: "WF"}
    out = []
    pending = orders and not at_hit
    if "WB" in codes:
        v = [b.get("vol") or 0.0 for b in bars]
        for s in breakouts(h, l, c, v, series, cfg):
            t = bars[s["index"]]["t"]
            full = {**DEFAULTS, **(cfg or {})}
            info = {"wise": "B", "fractal": bars[s["fractal"]]["t"], "level": s["entry"], "asleep": int(full["wbBars"]),
                    "volume": None if s["volume"] is None else round(s["volume"], 2),
                    # Motor 13: la franja de las líneas en las velas de antes, en ATR
                    "flat": None if s["flat"] is None else round(s["flat"], 2), "flatBars": int(full["wbFlatBars"])}
            if full.get("wbLipsOut") is True:
                info["lipsOut"] = True  # Motor 14: con los labios por fuera, del lado de la ruptura
            out.append({"code": "WB", "dir": s["dir"], "t": t, "known": t + tf_ms, "lo": min(s["entry"], c[s["index"]]),
                        "hi": max(s["entry"], c[s["index"]]), "info": info})
    if "WF" in codes and pending:
        # Con la orden stop: una por fractal, desde que se supo (F-06), y con el motor 10 solo tras el 1.º y el 2.º
        full = {**DEFAULTS, **(cfg or {})}
        firsts, seconds = first_second(o, h, l, c, series, full)
        chain = first_chains(firsts, seconds, h, l, len(h))[1]
        for order in fractal_orders(h, l, series, cfg, chain):
            t = bars[order["index"]]["t"]
            info = {"wise": 3, "fractal": bars[order["fractal"]]["t"], "level": order["entry"], "expiry": order["expiry"],
                    "broken": order["hit"] is not None}
            out.append({"code": "WF", "dir": order["dir"], "t": t, "known": t + tf_ms, "lo": order["entry"], "hi": order["entry"], "info": info})
    for s in (wise_men(o, h, l, c, series, cfg) if set(codes) & {"WD", "WA", "WF"} else []):
        code = code_of[s["wise"]]
        if code not in codes or (code == "WF" and pending):
            continue
        i = s["hit"] if s["wise"] == 3 and at_hit else s["index"]
        t = bars[i]["t"]
        if s["wise"] == 3:
            info = {"wise": 3, "fractal": bars[s["fractal"]]["t"], "level": s["entry"], "expiry": s["hit"] - s["index"]}
            if at_hit:
                info["atHit"] = True
            out.append({"code": code, "dir": s["dir"], "t": t, "known": t + tf_ms, "lo": s["entry"], "hi": s["entry"], "info": info})
        else:
            info = {"wise": s["wise"], "entry": s["entry"], "stop": s["stop"]}
            if s.get("angle") is not None:
                info["angle"] = round(s["angle"], 1)  # La angulación del motor 10, en grados
            if s.get("dist") is not None:
                info["dist"], info["wick"] = round(s["dist"], 2), round(s["wick"], 2)  # La cauchera del motor 12
            if s.get("mouth") is not None:
                info["mouth"] = round(s["mouth"], 2)  # La boca del Alligator del motor 13, en ATR
            if s.get("trend") is not None:
                info["trend"] = s["trend"]  # Motor 14: las velas de la tendencia de la que viene
            known = s.get("known", i)
            event = {"code": code, "dir": s["dir"], "t": t, "known": bars[known]["t"] + tf_ms, "lo": l[i], "hi": h[i], "info": info}
            if known != i:
                # Motor 14: el swing se sabe velas después (la que confirma su fractal). El voto cae en esa vela, y el
                # stop "extremo de la vela del elemento" cubre desde la barra, como los patrones del motor 7 (H16)
                info["confirmed"] = bars[known]["t"]
                event["first"] = t
            out.append(event)
    return out


def _momentum_ok(mode, values, dirs, k, side):
    """El AO o el AC a favor del trade en la vela k: color, su barra va a favor; zero, del lado del cero a favor; both."""
    if mode in ("color", "both") and dirs[k] != side:
        return False
    if mode in ("zero", "both") and not (_finite(values[k]) and values[k] * side > 0):
        return False
    return True


def filter_ok(bw, series, k, side):
    """Filtros de Williams en la vela k a favor del trade. alligator: awake (despierto a su favor), side (el cierre del
    lado de los dientes) o sleeping (dormido). zone: la zona de la vela a favor (verde en un largo). ao y ac: ver
    MOMENTUM_MODES. gator: ver GATOR_MODES (no mira el lado). mfi: el tipo de vela del MFI (MFI_MODES; no mira el lado).
    Una vela sin el dato que pide un filtro no pasa."""
    mode = bw.get("alligator")
    if mode == "awake" and series["state"][k] != side:
        return False
    if mode == "sleeping" and (series["state"][k] != 0 or not all(_finite(series[key][k]) for key in ("jaw", "teeth", "lips"))):
        return False  # Sin las tres líneas todavía no hay Alligator: el estado 0 no es "dormido" (F-13, 22/11/2026)
    if mode == "side":
        teeth = series["teeth"][k]
        if not _finite(teeth) or (series["close"][k] - teeth) * side <= 0:
            return False
    if bw.get("zone") and series["zone"][k] != side:
        return False
    if bw.get("ao") and not _momentum_ok(bw["ao"], series["ao"], series["aoDir"], k, side):
        return False
    if bw.get("ac") and not _momentum_ok(bw["ac"], series["ac"], series["acDir"], k, side):
        return False
    gator = bw.get("gator")
    if gator:
        up, down = series["gUpDir"][k], series["gDownDir"][k]
        if not up or not down:
            return False
        if gator == "eating" and not (up > 0 and down > 0):
            return False
        if gator == "open" and not (up > 0 or down > 0):
            return False
        if gator == "sleeping" and not (up < 0 and down < 0):
            return False
    if bw.get("mfi"):
        kinds = series.get("mfiType")
        if kinds is None or kinds[k] not in MFI_MODES.get(bw["mfi"], ()):
            return False
    return True


def filter_known(bw, series, k):
    """Si la vela k tiene los datos que miran los filtros de bw (para dibujar en gris lo que todavía no se sabe)."""
    if bw.get("alligator") and not all(_finite(series[key][k]) for key in ("jaw", "teeth", "lips")):
        return False
    if bw.get("zone") and not _finite(series["zone"][k]):
        return False
    if bw.get("ao") and not (_finite(series["ao"][k]) and series["aoDir"][k]):
        return False
    if bw.get("ac") and not (_finite(series["ac"][k]) and series["acDir"][k]):
        return False
    if bw.get("gator") and not (series["gUpDir"][k] and series["gDownDir"][k]):
        return False
    if bw.get("mfi") and not (series.get("mfiType") and series["mfiType"][k]):
        return False
    return True
