"""
Estructura SMC para el probador de reglas (20/11/2026): el mismo cálculo de
frontend/src/components/indicators/smcStructure.js (prueba de paridad en tests/test_smc.py). Reglas propias: no copia el
código de LuxAlgo (su licencia es CC BY-NC-SA, no comercial).

Elementos del probador (solo necesitan velas: valen en todas las monedas, en las acciones y en 1D):
- BS, ruptura de estructura: el cierre que pasa el último pivote (BOS o CHoCH, de la estructura elegida). La zona va
  del nivel roto al cierre: el stop "borde lejano de la zona" queda detrás del nivel.
- OB, order block: el que deja la ruptura, desde la vela que lo crea. La zona es el OB: con entrada limit en la zona,
  el trade espera que el precio vuelva a él; el stop "borde lejano" queda al otro lado.
- BK, breaker: un OB roto, del lado contrario, desde la vela que lo rompe. La zona es el OB.
- EQ, barrido de iguales: la vela que pasa el nivel de dos pivotes casi iguales y cierra de vuelta; va contra el lado
  barrido. La zona va del nivel al extremo de esa vela: el stop "borde lejano" queda detrás del barrido.

Para filtros y objetivo: `ranges` da en cada vela el rango mayor (techo, suelo) y la tendencia de la estructura mayor.

Motor 10 (28/11/2026, galería 3 del protocolo de pruebas, decidido por el usuario). Cada señal va donde el usuario
operaría; la de antes queda como opción (`bsAt`, `obAt`, `bkAt`, `eqAt`). Lo nuevo solo mira velas ya cerradas:
- BS en la retracción (`bsAt` "pullback"): tras la ruptura el precio se aleja (pasa el extremo de la vela de la
  ruptura), vuelve al nivel roto y hace un mínimo (un máximo en la bajista); la señal es la vela que lo confirma, la
  primera que no hace otro. Se anula si antes un cierre pasa el origen del tramo que rompió, y espera a lo sumo `bsWait`
  velas desde la ruptura. La zona va del mínimo de la
  retracción al cierre: el stop "borde lejano" queda detrás de él. La estructura puede ser la mayor, la interna o las
  dos (`scope` "both");
- OB en el rebote (`obAt` "bounce"): el precio vuelve a la zona y una vela cierra fuera de ella, del lado del OB, a lo
  sumo `obWait` velas después del primer toque y antes de romperla;
- BK en el regreso (`bkAt` "retest"): el precio vuelve a la zona rota y una vela cierra fuera, del lado del breaker, a lo
  sumo `bkWait` velas después del toque y antes de que la cruce de vuelta. Con `bkVol`, la vela que rompe el OB trae
  VOL_X veces o más la mediana del volumen de las VOL_BARS anteriores;
- EQ en el giro (`eqAt` "turn"): tras el barrido, la primera de las `eqTurn` velas siguientes que cierra más allá del
  otro extremo de la vela del barrido; solo con iguales recientes, el barrido a `eqAge` velas o menos del segundo
  pivote (0: sin límite).

Motor 12 (29/11/2026, segunda revisión de la galería 3, decidido por el usuario): en el rebote del OB, si la vela del
primer toque es un impulso contra la zona (su cuerpo de `obImpulse` ATR de 14 o más, del color contrario: roja en un OB
alcista), no cuenta como rebote aunque cierre fuera; se espera desde la vela siguiente, `obWait` velas (0 lo apaga). El
usuario entra «una vez que se ha devuelto».

Motor 13 (30/11/2026, tercera revisión de la galería 3, decidido por el usuario): una opción del rebote del order block,
apagada de fábrica (`obHalf`): esperar a que el precio llegue a la mitad de la zona. El rebote es entonces la primera vela
que cierra fuera desde esa, en la misma ventana (`obWait` velas desde donde empieza a mirar). El usuario veía que en sus
cuatro casos «entramos antes de tiempo»: el impulso apenas tocaba el borde y el precio entraba después.
"""
import math
import statistics

CODES = {
    "BS": "Ruptura de estructura (BOS o CHoCH)",
    "OB": "Order block (regreso a él)",
    "BK": "Breaker (OB roto, del lado contrario)",
    "EQ": "Barrido de iguales (EQH o EQL)",
}

DEFAULTS = {"internal": 5, "swing": 50, "scope": "swing", "break": "any", "pick": "extreme", "area": "full",
            "mitigation": "close", "eqLength": 3, "eqThreshold": 0.1, "reclaim": True,
            # Motor 10 (ver arriba)
            "bsAt": "pullback", "bsWait": 30, "obAt": "bounce", "obWait": 3, "bkAt": "retest", "bkWait": 3, "bkVol": False,
            "eqAt": "turn", "eqAge": 30, "eqTurn": 6,
            # Motor 12 (ver arriba)
            "obImpulse": 1.5,
            # Motor 13 (ver arriba)
            "obHalf": False}
SCOPES = ("swing", "internal", "both")
VOL_BARS, VOL_X = 20, 2.0  # El volumen de la ruptura del breaker (bkVol): veces la mediana de las velas anteriores


def atr_of(h, l, c, n=14):
    out = [0.0] * len(h)
    for i in range(len(h)):
        previous = c[i - 1] if i else c[0]
        tr = max(h[i] - l[i], abs(h[i] - previous), abs(l[i] - previous))
        out[i] = out[i - 1] + (tr - out[i - 1]) / n if i else tr
    return out


def leg_pivots(h, l, length):
    """Pivotes de tramo: {type: 1 máximo / −1 mínimo, index, price, known}, alternados."""
    out, leg = [], 0
    for t in range(length, len(h)):
        c = t - length
        max_right, min_right = -math.inf, math.inf
        for j in range(c + 1, t + 1):
            if h[j] > max_right:
                max_right = h[j]
            if l[j] < min_right:
                min_right = l[j]
        if leg >= 0 and h[c] > max_right:
            out.append({"type": 1, "index": c, "price": h[c], "known": t})
            leg = -1
        elif leg <= 0 and l[c] < min_right:
            out.append({"type": -1, "index": c, "price": l[c], "known": t})
            leg = 1
    return out


def _order_block(o, h, l, c, pivot_index, break_index, side, pick, area):
    last = max(pivot_index, break_index - 1)
    m = pivot_index
    for j in range(pivot_index, last + 1):
        if (l[j] < l[m]) if side > 0 else (h[j] > h[m]):
            m = j
    if pick == "opposite":
        for j in range(m, pivot_index - 1, -1):
            if (c[j] < o[j]) if side > 0 else (c[j] > o[j]):
                m = j
                break
    top, bottom = h[m], l[m]
    if area == "body" and max(o[m], c[m]) > min(o[m], c[m]):
        top, bottom = max(o[m], c[m]), min(o[m], c[m])
    return {"index": m, "top": top, "bottom": bottom, "mid": (top + bottom) / 2}


def compute(o, h, l, c, cfg=None):
    """Rupturas, order blocks con su vida, iguales y rango, como computeSmc de smcStructure.js."""
    cfg = {**DEFAULTS, **(cfg or {})}
    n = len(h)
    pivots = {"internal": leg_pivots(h, l, int(cfg["internal"])), "swing": leg_pivots(h, l, int(cfg["swing"]))}
    state = {scope: {"next": 0, "high": None, "low": None, "trend": 0} for scope in ("internal", "swing")}
    breaks, obs, live = [], [], []
    bias, top, bottom = [0] * n, [math.nan] * n, [math.nan] * n
    trail_top = trail_bottom = math.nan
    breakers = True
    for t in range(n):
        for ob in list(live):
            if ob["known"] >= t:
                continue
            if ob["broken"] is None:
                reach = l[t] if ob["dir"] > 0 else h[t]
                if ob["touched"] is None and (reach <= ob["top"] if ob["dir"] > 0 else reach >= ob["bottom"]):
                    ob["touched"] = t
                if ob["half"] is None and (reach <= ob["mid"] if ob["dir"] > 0 else reach >= ob["mid"]):
                    ob["half"] = t
                through = reach if cfg["mitigation"] == "wick" else c[t]
                if through < ob["bottom"] if ob["dir"] > 0 else through > ob["top"]:
                    ob["broken"] = t
            elif breakers and ob["breakerEnd"] is None and ob["broken"] < t:
                if ob["breakerTouched"] is None and (h[t] >= ob["bottom"] if ob["dir"] > 0 else l[t] <= ob["top"]):
                    ob["breakerTouched"] = t
                if c[t] > ob["top"] if ob["dir"] > 0 else c[t] < ob["bottom"]:
                    ob["breakerEnd"] = t
            if ob["broken"] is not None and ob["breakerEnd"] is not None:
                live.remove(ob)
        for scope in ("swing", "internal"):
            s = state[scope]
            for side in (1, -1):
                p = s["high"] if side > 0 else s["low"]
                if p is None or p["crossed"]:
                    continue
                if not (c[t] > p["price"] if side > 0 else c[t] < p["price"]):
                    continue
                p["crossed"] = True
                if scope == "internal":
                    twin = state["swing"]["high"] if side > 0 else state["swing"]["low"]
                    if twin is not None and twin["index"] == p["index"]:
                        continue
                tag = "CHoCH" if s["trend"] == -side else "BOS"
                s["trend"] = side
                ob = _order_block(o, h, l, c, p["index"], t, side, cfg["pick"], cfg["area"])
                breaks.append({"scope": scope, "dir": side, "tag": tag, "price": p["price"], "pivot": p["index"], "index": t, "known": t})
                block = {"scope": scope, "dir": side, **ob, "created": t, "known": t, "pivot": p["index"], "touched": None, "half": None,
                         "broken": None, "breakerTouched": None, "breakerEnd": None}
                obs.append(block)
                live.append(block)
        for scope in ("swing", "internal"):
            s = state[scope]
            while s["next"] < len(pivots[scope]) and pivots[scope][s["next"]]["known"] == t:
                p = {**pivots[scope][s["next"]], "crossed": False}
                if p["type"] > 0:
                    s["high"] = p
                    if scope == "swing":
                        trail_top = p["price"]
                else:
                    s["low"] = p
                    if scope == "swing":
                        trail_bottom = p["price"]
                s["next"] += 1
        if trail_top == trail_top:
            trail_top = max(trail_top, h[t])
        if trail_bottom == trail_bottom:
            trail_bottom = min(trail_bottom, l[t])
        top[t], bottom[t], bias[t] = trail_top, trail_bottom, state["swing"]["trend"]

    atr = atr_of(h, l, c, 200)
    equals, last = [], {1: None, -1: None}
    for p in leg_pivots(h, l, int(cfg["eqLength"])):
        previous = last[p["type"]]
        if previous is not None and abs(p["price"] - previous["price"]) < cfg["eqThreshold"] * atr[p["known"]]:
            level = max(p["price"], previous["price"]) if p["type"] > 0 else min(p["price"], previous["price"])
            item = {"dir": p["type"], "first": previous["index"], "firstPrice": previous["price"], "index": p["index"], "price": p["price"],
                    "level": level, "known": p["known"], "swept": None, "reclaimed": False}
            for u in range(p["known"] + 1, n):
                if h[u] > level if p["type"] > 0 else l[u] < level:
                    item["swept"] = u
                    item["reclaimed"] = c[u] < level if p["type"] > 0 else c[u] > level
                    break
            equals.append(item)
        last[p["type"]] = p
    return {"breaks": breaks, "obs": obs, "equals": equals, "top": top, "bottom": bottom, "bias": bias,
            "swingPivots": pivots["swing"], "internalPivots": pivots["internal"]}


def pullback(h, l, c, br, wait):
    """
    La retracción tras una ruptura (motor 10): el precio se aleja primero (una vela pasa el extremo de la vela de la
    ruptura: en la alcista, un máximo más alto), después vuelve al nivel roto (un mínimo en el nivel o debajo, en una
    vela posterior) y hace un mínimo; la señal es la vela que lo confirma, la primera que no hace otro más bajo. Se anula
    si antes un cierre pasa el origen del tramo que rompió (el mínimo entre el pivote roto y la ruptura) y espera a lo
    sumo `wait` velas desde la ruptura. La bajista, al revés. (vela de la señal, vela del mínimo) o None.
    """
    d, t, level = br["dir"], br["index"], br["price"]
    n = len(h)
    seg = range(br["pivot"], t) if br["pivot"] < t else range(t, t + 1)
    origin = min(l[k] for k in seg) if d > 0 else max(h[k] for k in seg)
    extreme, moved, low = (h[t] if d > 0 else l[t]), False, None
    for j in range(t + 1, min(n, t + wait + 1)):
        if (c[j] < origin) if d > 0 else (c[j] > origin):
            return None
        if low is None:
            # El regreso cuenta desde la vela siguiente a la que se alejó: en la misma no se sabe qué fue primero
            if moved and ((l[j] <= level) if d > 0 else (h[j] >= level)):
                low = j
            elif (h[j] > extreme) if d > 0 else (l[j] < extreme):
                moved = True
            continue
        if (l[j] < l[low]) if d > 0 else (h[j] > h[low]):
            low = j
            continue
        return j, low
    return None


def _within(start, wait, last, n):
    """Las velas desde `start` hasta `wait` después, sin llegar a `last` (la vela que termina la zona, o None)."""
    stop = min(n, start + wait + 1)
    if last is not None:
        stop = min(stop, last)
    return range(start, stop)


def impulse_touch(o, c, ob, atr, impulse):
    """Motor 12: la vela del primer toque es un impulso contra la zona, con su cuerpo de `impulse` ATR o más y del color
    contrario al OB (roja en uno alcista). Su cuerpo en ATR, o None si no lo es (también con `impulse` 0)."""
    t = ob["touched"]
    if t is None or not impulse or not atr[t] > 0:
        return None
    body = abs(c[t] - o[t])
    against = (c[t] < o[t]) if ob["dir"] > 0 else (c[t] > o[t])
    return body / atr[t] if against and body >= impulse * atr[t] else None


def bounce(c, ob, wait, n, start=None, half=False):
    """El rebote en un order block (motor 10): tras el primer toque, la primera vela que cierra fuera de la zona del lado
    del OB (sobre su techo en uno alcista), a lo sumo `wait` velas después y antes de romperse. Con `start` (motor 12, el
    toque fue un impulso en contra), desde esa vela. Con `half` (motor 13), desde la vela que llegó a la mitad de la zona,
    sin mover el final de la ventana. La vela o None."""
    if ob["touched"] is None:
        return None
    window = _within(ob["touched"] if start is None else start, wait, ob["broken"], n)
    if half:
        if ob["half"] is None:
            return None
        window = range(max(window.start, ob["half"]), window.stop)
    for u in window:
        if (c[u] > ob["top"]) if ob["dir"] > 0 else (c[u] < ob["bottom"]):
            return u
    return None


def retest(c, ob, wait, n):
    """El regreso a un breaker (motor 10): tras romperse el OB, el precio vuelve a la zona desde el otro lado y una vela
    cierra fuera, del lado del breaker, a lo sumo `wait` velas después del toque y antes de que la cruce de vuelta. La
    vela o None."""
    if ob["broken"] is None or ob["breakerTouched"] is None:
        return None
    side = -ob["dir"]
    for u in _within(ob["breakerTouched"], wait, ob["breakerEnd"], n):
        if (c[u] > ob["top"]) if side > 0 else (c[u] < ob["bottom"]):
            return u
    return None


def loud(volume, i):
    """La vela i trae VOL_X veces o más la mediana del volumen de las VOL_BARS anteriores (sin volumen: no)."""
    if volume is None or i < VOL_BARS:
        return False
    before = volume[i - VOL_BARS:i]
    if any(v is None for v in before) or volume[i] is None:
        return False
    return volume[i] >= VOL_X * statistics.median(before)


def turn(h, l, c, eq, bars_after, n):
    """El giro tras barrer unos iguales (motor 10): la primera de las `bars_after` velas siguientes al barrido que
    cierra más allá del otro extremo de su vela (sobre su máximo si barrió mínimos). La vela o None."""
    u, side = eq["swept"], -eq["dir"]
    for w in range(u + 1, min(n, u + bars_after + 1)):
        if (c[w] > h[u]) if side > 0 else (c[w] < l[u]):
            return w
    return None


def events(bars, tf, cfg=None, codes=("BS", "OB", "BK", "EQ")):
    """Eventos del probador: {code, dir, t, known, lo, hi, info} con la forma de los de of_elements. Con el motor 10, cada
    señal en la vela que la confirma (ver arriba); `first` es la primera vela del elemento, para el stop "extremo de la
    vela del elemento"."""
    cfg = {**DEFAULTS, **(cfg or {})}
    tf_ms = int(tf) * 60000
    o, h, l, c = [b["o"] for b in bars], [b["h"] for b in bars], [b["l"] for b in bars], [b["c"] for b in bars]
    n = len(bars)
    r = compute(o, h, l, c, cfg)
    out = []
    t_of = lambda i: bars[i]["t"]

    def in_scope(scope):
        return cfg["scope"] in ("both", scope)

    seen = set()  # Con las dos estructuras, la misma vela puede romper dos pivotes: una sola señal
    for br in r["breaks"]:
        if not in_scope(br["scope"]) or "BS" not in codes:
            continue
        if cfg["break"] == "bos" and br["tag"] != "BOS" or cfg["break"] == "choch" and br["tag"] != "CHoCH":
            continue
        info = {"tag": br["tag"], "scope": br["scope"], "level": br["price"], "pivot": t_of(br["pivot"])}
        i = br["index"]
        if cfg["bsAt"] == "break":
            if (br["dir"], i) in seen:
                continue
            seen.add((br["dir"], i))
            out.append({"code": "BS", "dir": br["dir"], "t": t_of(i), "known": t_of(i) + tf_ms, "lo": min(br["price"], c[i]),
                        "hi": max(br["price"], c[i]), "info": info})
            continue
        found = pullback(h, l, c, br, int(cfg["bsWait"]))
        if found is None or (br["dir"], found[0]) in seen:
            continue
        j, low = found
        seen.add((br["dir"], j))
        extreme = l[low] if br["dir"] > 0 else h[low]
        out.append({"code": "BS", "dir": br["dir"], "t": t_of(j), "known": t_of(j) + tf_ms, "first": t_of(low),
                    "lo": min(extreme, c[j]), "hi": max(extreme, c[j]),
                    "info": {**info, "break": t_of(i), "pullback": t_of(low), "extreme": extreme}})
    volume = [b.get("vol") for b in bars] if bars and "vol" in bars[0] else None
    impulse = float(cfg["obImpulse"] or 0) if "OB" in codes and cfg["obAt"] != "created" else 0.0
    atr14 = atr_of(h, l, c, 14) if impulse else None
    for ob in r["obs"]:
        if not in_scope(ob["scope"]):
            continue
        info = {"scope": ob["scope"], "candle": t_of(ob["index"]), "top": ob["top"], "bottom": ob["bottom"]}
        if "OB" in codes:
            if cfg["obAt"] == "created":
                i = ob["known"]
                out.append({"code": "OB", "dir": ob["dir"], "t": t_of(i), "known": t_of(i) + tf_ms, "lo": ob["bottom"], "hi": ob["top"], "info": info})
            else:
                # Motor 12: un toque de impulso en contra no es el rebote; se espera desde la vela siguiente
                body = impulse_touch(o, c, ob, atr14, impulse) if impulse else None
                # Motor 13, la opción de esperar a que el precio llegue a la mitad de la zona
                u = bounce(c, ob, int(cfg["obWait"]), n, None if body is None else ob["touched"] + 1, bool(cfg.get("obHalf")))
                if u is not None:
                    extra = {"created": t_of(ob["known"]), "touch": t_of(ob["touched"])}
                    if body is not None:
                        extra["impulse"] = round(body, 2)
                    if cfg.get("obHalf"):
                        extra["half"] = t_of(ob["half"])
                    out.append({"code": "OB", "dir": ob["dir"], "t": t_of(u), "known": t_of(u) + tf_ms, "first": t_of(ob["touched"]),
                                "lo": ob["bottom"], "hi": ob["top"], "info": {**info, **extra}})
        if "BK" in codes and ob["broken"] is not None:
            if cfg["bkVol"] and not loud(volume, ob["broken"]):
                continue
            if cfg["bkAt"] == "break":
                i = ob["broken"]
                out.append({"code": "BK", "dir": -ob["dir"], "t": t_of(i), "known": t_of(i) + tf_ms, "lo": ob["bottom"], "hi": ob["top"], "info": info})
            else:
                u = retest(c, ob, int(cfg["bkWait"]), n)
                if u is not None:
                    out.append({"code": "BK", "dir": -ob["dir"], "t": t_of(u), "known": t_of(u) + tf_ms,
                                "first": t_of(ob["breakerTouched"]), "lo": ob["bottom"], "hi": ob["top"],
                                "info": {**info, "broken": t_of(ob["broken"]), "touch": t_of(ob["breakerTouched"])}})
    if "EQ" in codes:
        for eq in r["equals"]:
            if eq["swept"] is None or (cfg["reclaim"] and not eq["reclaimed"]):
                continue
            u = eq["swept"]
            if cfg["eqAge"] and u - eq["index"] > int(cfg["eqAge"]):
                continue
            extreme = h[u] if eq["dir"] > 0 else l[u]
            info = {"level": eq["level"], "first": t_of(eq["first"]), "second": t_of(eq["index"]), "reclaimed": eq["reclaimed"]}
            event = {"code": "EQ", "dir": -eq["dir"], "lo": min(eq["level"], extreme), "hi": max(eq["level"], extreme), "info": info}
            if cfg["eqAt"] == "sweep":
                out.append({**event, "t": t_of(u), "known": t_of(u) + tf_ms})
                continue
            w = turn(h, l, c, eq, int(cfg["eqTurn"]), n)
            if w is not None:
                out.append({**event, "t": t_of(w), "known": t_of(w) + tf_ms, "first": t_of(u), "info": {**info, "sweep": t_of(u)}})
    out.sort(key=lambda e: (e["known"], e["code"]))
    return out


def ranges(bars, cfg=None):
    """Techo, suelo y tendencia de la estructura mayor en cada vela (para los filtros y el objetivo "débil")."""
    o, h, l, c = [b["o"] for b in bars], [b["h"] for b in bars], [b["l"] for b in bars], [b["c"] for b in bars]
    r = compute(o, h, l, c, cfg)
    return {"top": r["top"], "bottom": r["bottom"], "bias": r["bias"]}


def filter_ok(smcf, rng, close, k, side):
    """pd: un largo solo en discount (bajo la mitad del rango) y un corto solo en premium. bias: a favor de la estructura mayor."""
    if smcf.get("pd"):
        top, bottom = rng["top"][k], rng["bottom"][k]
        if not (top == top and bottom == bottom and top > bottom):
            return False
        middle = (top + bottom) / 2
        if (close[k] - middle) * side >= 0:
            return False
    if smcf.get("bias") and rng["bias"][k] != side:
        return False
    return True
