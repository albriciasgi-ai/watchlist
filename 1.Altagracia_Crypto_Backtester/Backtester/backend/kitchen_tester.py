"""La cocina en el backtesting global (etapa 1, 29/11/2026; docs/PLAN_CENTRAL_ESTRATEGIAS.md).

El usuario prefirió armar las estrategias con la cocina de la simulación manual antes que con el formulario de la regla
del probador. Aquí una estrategia de la cocina se juzga como cualquier regla del probador (rule_tester.py): sus señales
entran a run() por donde entran las de una receta, y de ahí sigue todo lo de siempre:
  - simulate() con la capa «Salida» de la cocina: el stop en ATR, detrás de la vela de la señal, en el borde lejano de
    su zona o en el swing anterior, con su aire (kitchen.signal_plan, la misma cuenta de la página y de la suite), y el
    objetivo en R;
  - a mercado en la apertura siguiente, con sus costos, una posición a la vez y el tope de la comisión del probador;
  - los tres controles: la pared es el azar de toda la fase, con el margen por semana y por mes; el azar del trimestre
    y lado y el tramo, como información. El azar entra solo donde dejan el contexto y la zona de la estrategia, como con
    los filtros que miran el lado (H1 del motor 6);
  - las fases con sus candados, el registro de variantes, «Resumen», «Trades», «Todas», el tablero y el trade elegido.

De dónde salen las señales: el motor de la cocina (kitchen.py) evaluado en la fase entera, con su calentamiento y sin
mirar a la derecha, sobre las mismas velas que la corrida (las del tramo del probador). El order flow es el de la
detección de la fase del probador; lo que en la página calcula el gráfico (VWAP, interés abierto, CVD, delta y Swing) lo
arma kitchen_page.full_series con las fuentes de App 1 y con los ajustes que guarda cada versión.

Una estrategia de la cocina es otra regla del probador: su huella (rule_hash) es la del documento para el motor (sin los
identificadores de sus bloques, que cambian al copiarse), su salida y sus ajustes. `kitchenRef` (estrategia, versión y
nombre) no entra en la huella.

Lo que no se puede probar aquí, y lo dice: una zona fija (un dibujo, un nivel de un VP fijo o de un indicador, una franja
elegida con «Solo esta»): se eligió viendo lo que pasó. Los bloques de order flow, en una moneda sin almacén de trades.
"""
import collections
import hashlib
import json
import math
import threading
import time

import numpy as np

import kitchen
import kitchen_page
import kitchen_store
import of_elements as oe
import rule_tester as rt

TFS = (5, 15, 30, 60, 240, 1440)    # Los marcos del backtesting global que conoce el motor de la cocina (45 no)
TF_NAMES = {1: "1m", 5: "5m", 15: "15m", 30: "30m", 45: "45m", 60: "1h", 240: "4h", 1440: "1D"}
KEEP = 2                            # Fases enteras con sus cálculos en memoria: en 15m cada una pesa decenas de MB
TABLE_EXACT = ("of_maxd", "of_mind")   # Las casillas de la tabla de la vela que piden el flujo exacto de cada minuto

_lock = threading.Lock()
_facts = collections.OrderedDict()   # (moneda, marco, huella de las velas) -> Facts de la fase entera
_pages = collections.OrderedDict()   # (lo mismo, series, ajustes) -> lo que arma kitchen_page.full_series
_flows = collections.OrderedDict()   # (moneda, marco, fase, valores) -> el order flow de una detección propia
_span_flows = collections.OrderedDict()   # (moneda, marco, huella de las velas y de los eventos) -> span_flow
NO_FLOW = {"state": "none"}           # Sin almacén de trades: siempre el mismo, para no descartar lo calculado
_jobs = {}                            # trabajos en segundo plano: la detección de una fase o de un juego de valores


# ==================== La estrategia como regla del probador ====================

def canonical_doc(raw):
    """El documento para el motor, limpio, con identificadores por su lugar (c0, g1b2, z0) en vez de los de la página:
    dos copias de la misma estrategia dan la misma huella. La página reconoce cada bloque por el mismo lugar."""
    doc = kitchen.clean_doc(raw)
    for i, block in enumerate(doc["ctx"]):
        block["uid"] = f"c{i}"
    for s, step in enumerate(doc["gat"]):
        for j, block in enumerate(step["blocks"]):
            block["uid"] = f"g{s}b{j}"
    for i, pick in enumerate(doc["zone"]["picks"]):
        pick["uid"] = f"z{i}"
    return doc


def _blocks(doc):
    return doc["ctx"] + [b for g in doc["gat"] for b in g["blocks"]]


EMPTY_RECIPE = {"id": "cocina", "slots": [], "mode": "strict", "min": 1, "window": 1, "side": "both",
                "swing": {"on": False, "bars": 5, "flex": 0, "onSwing": False}, "momentum": False,
                "entry": {"on": False, "atr": 0.25, "bars": 2}}


def clean_rule(raw):
    """Una estrategia de la cocina como regla del probador, o None. raw: {"kitchen": {"doc", "exit"?, "settings"},
    "kitchenRef": {"id", "v", "name"}, "tf"}. La salida sale del documento si no viene aparte. Los ajustes se quedan con
    los que lee la estrategia."""
    raw = raw if isinstance(raw, dict) else {}
    part = raw.get("kitchen") if isinstance(raw.get("kitchen"), dict) else {}
    source = part.get("doc") if isinstance(part.get("doc"), dict) else None
    if source is None:
        return None
    doc = canonical_doc(source)
    if not any(g["blocks"] for g in doc["gat"]):
        return None
    try:
        tf = int(raw.get("tf") or 15)
    except (TypeError, ValueError):
        return None
    if tf not in TFS:
        return None
    exit_ = kitchen.clean_exit(part.get("exit") if isinstance(part.get("exit"), dict) else source.get("exit"))
    settings = kitchen_page.settings_for(doc, part.get("settings"))
    ref = raw.get("kitchenRef") if isinstance(raw.get("kitchenRef"), dict) else {}
    name = str(ref.get("name") or "Estrategia de la cocina").strip()[:50] or "Estrategia de la cocina"
    try:
        version = max(0, int(ref.get("v") or 0))
    except (TypeError, ValueError):
        version = 0
    sid = str(ref.get("id") or "")[:40] if kitchen_store.ID_RE.match(str(ref.get("id") or "")) else None
    return {
        "name": f"Cocina · {name}" + (f" v{version}" if version else ""), "tf": tf, "recipe": dict(EMPTY_RECIPE), "invert": False,
        "entry": {"type": "market", "at": "near", "expiry": 8},
        # El stop de la cocina (signal_plan); su ATR y su aire también aquí, para la sensibilidad y los textos
        "stop": {"type": "kitchen", "bars": 5, "atr": exit_["atr"], "buffer": exit_["buf"], "minAtr": 0.0, "maxAtr": 100.0},
        "exit": {"targetR": exit_["rr"], "trail": "none", "trailBars": 5, "horizon": None, "opposite": False},
        "oneAtATime": True, "cooldown": 0, "vaGap": 0.0, "filters": [],
        "target": oe.DEFAULT_TARGET, "volFilter": oe.DEFAULT_VOL_FILTER,
        "kitchen": {"doc": doc, "exit": exit_, "settings": settings},
        "kitchenRef": {"id": sid, "v": version, "name": name},
    }


def fixed_picks(doc):
    """Las zonas fijas de la capa de zona: no se pueden probar en el histórico (principio 6 del plan)."""
    return [p for p in doc["zone"]["picks"] if p["type"] == "one"]


def unsupported(symbol, rule):
    """Por qué no se puede probar esa estrategia en esa moneda, o []. Nunca se prueba en silencio otra cosa."""
    doc, tf = rule["kitchen"]["doc"], rule["tf"]
    out = []
    fixed = fixed_picks(doc)
    if fixed:
        out.append(f"tiene {'una zona fija' if len(fixed) == 1 else f'{len(fixed)} zonas fijas'} (un dibujo, un nivel elegido con "
                   "un clic o una franja «Solo esta»), que solo valen en la simulación: cámbiala por «todas las de su tipo» o quítala")
    if kitchen.uses_flow(doc) and rt._on_candles(symbol, tf, rule):
        out.append(f"{symbol} no tiene almacén de trades en {TF_NAMES.get(tf, tf)}: la estrategia tiene bloques de order flow"
                   if tf != rt.DAILY else "en 1 día la regla corre sobre velas: la estrategia tiene bloques de order flow")
    if kitchen.uses_profile(doc) and not rt.has_store(symbol):
        out.append(f"{symbol} no tiene almacén de trades: la estrategia usa el perfil de la sesión anterior")
    wanted = kitchen_page.needs(doc)
    if wanted & set(kitchen_page.OI_KEYS) and kitchen_page.oi_points(symbol, tf) is None:
        out.append(f"{symbol} no tiene interés abierto guardado: la estrategia lee el interés abierto")
    return out


# ==================== La fase entera ====================

def _table_needed(doc):
    return any(b["id"] in kitchen.PAGE_IDS and b["p"].get("s") in TABLE_EXACT for b in _blocks(doc))


def _own_params(doc):
    """Los juegos de valores propios de los Elementos OF de la estrategia (cada uno es otra detección)."""
    found = {kitchen.Facts.flow_params(b["id"], b["p"]) for b in _blocks(doc) if b["id"] in kitchen.OF_CODES}
    return sorted(found - {kitchen.OF_FACTORY}, key=repr)


def span_flow(symbol, tf, span, doc=None):
    """El order flow de las velas de una corrida, en la forma de FlowBook.get: los Elementos OF de la detección de la
    fase del probador (sus valores de fábrica) y, por vela, el delta y el volumen reales y el delta acumulado del día.
    El máximo y el mínimo exactos del delta no están en esa detección: los pide aparte _detect_flow.

    Es el mismo objeto para el mismo tramo: _set_flow toma uno nuevo como otro order flow y descarta lo calculado de
    los bloques, y en BTC 15m cada conteo lo volvía a hacer."""
    if rt._on_candles(symbol, tf, {"kitchen": {"doc": doc}} if doc else None):
        return NO_FLOW  # Una acción va sobre su almacén de Alpaca solo con bloques de order flow (rt.stock_flow)
    found = span["events"]
    ends = (found[0]["t"], found[0]["code"], found[-1]["t"], found[-1]["code"]) if found else None
    key = (symbol, int(tf), rt._bars_key(span["bars"]), len(found), ends)
    return _cached(_span_flows, key, KEEP, lambda: _span_flow(span))


def _span_flow(span):
    events = {}
    for e in span["events"]:
        if e["code"] in kitchen.OF_CODES:
            events.setdefault(e["code"], []).append((e["t"], e["known"], e["dir"]))
    bars, cum, day = {}, 0.0, None
    for b in span["bars"]:
        d = b["t"] // oe.DAY_MS
        if d != day:
            cum, day = 0.0, d
        cum += b["delta"]
        bars[b["t"]] = (b["delta"], b["vol"], cum, None, None)
    return {"state": "ready", "events": events, "bars": bars}


def _flow_key(params):
    return hashlib.sha1(json.dumps(params, default=str).encode("utf-8")).hexdigest()[:12]


def _flow_path(symbol, tf, phase, params):
    # _w: desde las velas de calentamiento (03/12); los archivos de antes empezaban en la fase y no se reusan
    key = f"kflow_{symbol}_{tf}_f{phase['phase']}_{phase['from']}_{phase['to']}_{_flow_key(params)}_e{rt.SPAN_VERSION}_w"
    return rt.tester_dir() / "cache" / (key.replace(".", "p") + ".npz")


def _detect_flow(symbol, tf, phase, params, progress=None):
    """El order flow de la fase entera con los valores de un bloque (params: Facts.flow_params; OF_FACTORY para la tabla
    de la vela exacta), por tramos como detect_span, y en disco: una fase no cambia."""
    path = _flow_path(symbol, tf, phase, params)
    with rt.path_lock(path):
        return _detect_flow_at(path, symbol, tf, phase, params, progress)


def _detect_flow_at(path, symbol, tf, phase, params, progress):
    if path.exists():
        with np.load(path, allow_pickle=False) as z:
            events = collections.defaultdict(list)
            for code, t, known, way in zip(z["e_code"], z["e_t"], z["e_known"], z["e_dir"]):
                events[str(code)].append((int(t), int(known), int(way)))
            nan = lambda x: None if not x == x else float(x)
            bars = {int(t): (float(d), float(v), float(c), nan(mx), nan(mn))
                    for t, d, v, c, mx, mn in zip(z["t"], z["delta"], z["vol"], z["cum"], z["maxd"], z["mind"])}
        return {"state": "ready", "events": dict(events), "bars": bars}
    overrides = None if tuple(params) == kitchen.OF_FACTORY else {params[0]: dict(params[1])}
    tf_ms = tf * 60000
    # Desde las velas de calentamiento de la corrida (rt._warm_bars), no desde la primera vela de la fase (03/12/2026,
    # pruebas del backtesting global con las T de la cocina): la tabla exacta de la vela y los Elementos OF con valores
    # propios de esas velas faltaban, y en las primeras velas de cada fase «N veces lo típico» se medía con menos historia
    # que en la simulación (T24, 5m: una señal de menos a las 02:10 del primer día de la fase 2)
    start = phase["start"] - max(rt.LEAD_BARS * tf_ms, rt.LEAD_DAYS * oe.DAY_MS)
    end = phase["end"]
    events, bars = collections.defaultdict(list), {}
    total = max(1, math.ceil((end - start) / (rt.CHUNK_DAYS * oe.DAY_MS)))
    chunk_start, done = start, 0
    while chunk_start < end:
        chunk_end = min(end, chunk_start + rt.CHUNK_DAYS * oe.DAY_MS)
        part = oe.detect(symbol, tf, chunk_start, min(end, chunk_end + tf_ms) - 1, end, oe.DEFAULT_TARGET, 0, oe.DEFAULT_VOL_FILTER,
                         overrides=overrides)
        for b in part["bars"]:
            if chunk_start <= b["t"] < chunk_end:
                bars[b["t"]] = (b["delta"], b["vol"], b.get("cum"), b.get("maxd"), b.get("mind"))
        for e in part["events"]:
            if chunk_start <= e["t"] < chunk_end and e["known"] <= end and (overrides is None or e["code"] in overrides):
                events[e["code"]].append((e["t"], e["known"], e["dir"]))
        chunk_start = chunk_end
        done += 1
        if progress:
            progress(done, total)
    if bars:
        rows = [(code, *e) for code, items in events.items() for e in items]
        times = sorted(bars)
        number = lambda x: np.nan if x is None else x
        rt.save_npz(
            path, t=np.array(times, np.int64), delta=np.array([bars[t][0] for t in times]), vol=np.array([bars[t][1] for t in times]),
            cum=np.array([number(bars[t][2]) for t in times]), maxd=np.array([number(bars[t][3]) for t in times]),
            mind=np.array([number(bars[t][4]) for t in times]),
            e_code=np.array([r[0] for r in rows], dtype="U2"), e_t=np.array([r[1] for r in rows], np.int64),
            e_known=np.array([r[2] for r in rows], np.int64), e_dir=np.array([r[3] for r in rows], np.int8))
    return {"state": "ready", "events": dict(events), "bars": bars}


def _job(key, stage, fn):
    """Un trabajo en segundo plano por clave: lo mismo pedido dos veces es el mismo trabajo. Devuelve su estado."""
    with _lock:
        job = _jobs.get(key)
        if job is not None and job["state"] in ("running", "done"):
            return job
        job = _jobs[key] = {"state": "running", "stage": stage, "done": 0, "total": 1, "error": None, "result": None}

    def work():
        try:
            job["result"] = fn(lambda done, total: job.update(done=done, total=total))
            job["state"] = "done"
        except Exception as error:   # El hilo no puede dejar el trabajo colgado: se dice y se puede pedir otra vez
            job.update(state="error", error=f"{type(error).__name__}: {error}"[:200])

    threading.Thread(target=work, name=f"kitchen-global-{stage}", daemon=True).start()
    return job


def _cached(cache, key, keep, make):
    with _lock:
        found = cache.get(key)
        if found is not None:
            cache.move_to_end(key)
            return found
    found = make()
    with _lock:
        cache[key] = found
        while len(cache) > keep:
            cache.popitem(last=False)
    return found


def phase_facts(symbol, tf, bars):
    """Los cálculos de la cocina sobre las velas de una fase entera (con su calentamiento): los mismos mientras no cambie
    ninguna vela. Son las mismas velas de la corrida: la vela k del probador es la vela k de la cocina."""
    return _cached(_facts, (symbol, int(tf), rt._bars_key(bars)), KEEP, lambda: kitchen.Facts(symbol, tf, bars, full=True))


def phase_page(symbol, tf, bars, doc, settings):
    """Lo que la página calcularía en esas velas, con los ajustes de la versión (kitchen_page.full_series)."""
    wanted = kitchen_page.needs(doc)
    if not wanted:
        return {"lines": {}, "nums": {}, "marks": {}}, {}
    settings = settings or {}
    key = (symbol, int(tf), rt._bars_key(bars), tuple(sorted(wanted)), json.dumps(settings.get("page") or {}, sort_keys=True),
           json.dumps(settings.get("swing") or {}, sort_keys=True))
    return _cached(_pages, key, 4, lambda: kitchen_page.full_series(symbol, tf, bars, wanted, settings.get("page"), settings.get("swing")))


def _set_flow(facts, source, extra):
    """Pone el order flow en los cálculos. Si cambió (llegó la tabla exacta), lo calculado con el anterior se descarta."""
    with facts.lock:
        if facts.flow_source is not source:
            facts.flow_source = source
            facts._flow, facts._cvd, facts._flow_more = None, {}, {}
            facts._truth = {}
        for params, got in extra.items():
            if facts.flow_extra.get(params) is not got:
                facts.flow_extra[params] = got
                facts._flow_more.pop(params, None)
                facts._truth = {}


def flow_for(symbol, tf, phase, span, doc, wait=False):
    """El order flow que necesita la estrategia en esa fase: (fuente, extras, trabajos pendientes). Con wait (dentro de
    una corrida, que ya corre en un hilo) se detecta lo que falte; si no, se lanza en segundo plano."""
    base = span_flow(symbol, tf, span, doc)
    if base["state"] != "ready" or not kitchen.uses_flow(doc):
        return base, {}, []
    pending = []

    def get(params):
        key = (symbol, tf, phase["phase"], phase["from"], phase["to"], repr(params))
        found = _flows.get(key)
        if found is not None:
            return found
        if wait or _flow_path(symbol, tf, phase, params).exists():
            return _cached(_flows, key, 6, lambda: _detect_flow(symbol, tf, phase, params))
        job = _job(("flow",) + key, "order flow", lambda progress: _detect_flow(symbol, tf, phase, params, progress))
        if job["state"] == "done":
            return _cached(_flows, key, 6, lambda: job["result"])
        pending.append(job)
        return {"state": "loading" if job["state"] == "running" else "error", "done": job["done"], "total": job["total"],
                **({"message": job["error"]} if job["error"] else {})}

    # La tabla exacta de la vela (el máximo y el mínimo del delta) pide otra lectura de la fase, con todo lo de fábrica:
    # mientras llega, el order flow de la estrategia espera
    source = get(kitchen.OF_FACTORY) if _table_needed(doc) else base
    extra = {params: get(params) for params in _own_params(doc)}
    return source, extra, pending


def sides_of(facts, doc):
    """Los dos lados de la estrategia en esas velas: los dos siempre, también los que no opera, porque el azar del probador
    mira los filtros de los dos lados (como los que miran el lado del trade)."""
    return {sd: facts.side(doc, sd) for sd in (1, -1)}


def prepare(symbol, rule, span, ctx, phase):
    """Para run(): las señales de la estrategia como las de una receta, y en ctx lo que usan simulate() y los controles.
    span: el tramo con su calentamiento (las velas de ctx). Devuelve la lista de señales (`matches`)."""
    part = rule["kitchen"]
    doc, settings, tf = part["doc"], part["settings"] or {}, rule["tf"]
    bars, tf_ms = span["bars"], tf * 60000
    facts = phase_facts(symbol, tf, bars)
    source, extra, _ = flow_for(symbol, tf, phase, span, doc, wait=True)
    _set_flow(facts, source, extra)
    page, errors = phase_page(symbol, tf, bars, doc, settings)
    with facts.lock:
        facts.page = kitchen.clean_page(page, facts.n, 0)
        facts.session = kitchen.clean_session(settings.get("session"))
        facts.want_flow(span.get("lead", 0))
        sides = sides_of(facts, doc)
        matches = []
        for sd in kitchen.SIDES[doc["side"]]:
            s = sides[sd]
            for i in s["signals"]:
                matches.append({"known": bars[i]["t"] + tf_ms, "dir": sd, "votes": [], "t0": bars[i]["t"],
                                "kplan": {"zone": facts.zone_by(s["zone"], i) if s["zone"]["has"] else None, "swing": facts.swing_before(i)}})
        # El azar entra solo donde dejan el contexto y la zona, para cada lado (rt._side_ok)
        ctx["kitchenOK"] = {sd: sides[sd]["ctx"] & sides[sd]["zone"]["ok"] for sd in (1, -1)}
        ctx["kitchenSides"] = {sd: {"ctx": sides[sd]["ctx"], "zone": sides[sd]["zone"]["ok"], "has": sides[sd]["zone"]["has"],
                                    "steps": [{"gi": st["gi"], "reach": st["reach"], "done": st["done"]} for st in sides[sd]["steps"]],
                                    "shown": dict(sides[sd]["shown"]), "signals": list(sides[sd]["signals"])} for sd in (1, -1)}
        ctx["kitchenErrors"] = errors
        ctx["kitchenDoc"] = doc
    ctx["kitchenStop"] = stop_function(rule, ctx)
    matches.sort(key=lambda m: (m["known"], -m["dir"]))
    return matches


def stop_function(rule, ctx):
    """El stop de una señal de la cocina, con la cuenta de la página (kitchen.signal_plan): en ATR, detrás de la vela de
    la señal, en el borde lejano de su zona o en el swing anterior, con su aire; si no se puede, en ATR; nunca a menos de
    0.25 ATR de la entrada. El ATR y el aire son los de la regla (los de la salida, salvo en la sensibilidad)."""
    exit_ = {**rule["kitchen"]["exit"], "atr": rule["stop"]["atr"], "buf": rule["stop"]["buffer"]}

    def stop(k, side, entry):
        plan = ctx.get("kplan") or {}
        got = kitchen.signal_plan(exit_, {"side": side, "atr": ctx["atr"][k], "zone": plan.get("zone"), "swing": plan.get("swing")},
                                  {"low": ctx["L"][k], "high": ctx["H"][k]}, entry)
        ctx["kitchenLast"] = got
        return got["stop"] if got.get("ok") else None
    return stop


def context_rows(trace, side, lo, hi, k):
    """Las filas de la cocina en el trade elegido: una por capa (contexto, zona, cada paso encadenado) y una por bloque,
    con si se cumple en cada vela de la ventana, para el lado del trade. Las claves van con el lugar de cada bloque
    (c0, g1b0): la página les pone su nombre."""
    ctx = trace["ctx"]
    sides = ctx.get("kitchenSides") or {}
    s = sides.get(side)
    if not s:
        return []
    T = ctx["T"]

    def row(key, label, mask, note):
        return {"key": key, "label": label, "items": [[T[i], 1 if mask[i] else 0] for i in range(lo, hi)], "note": note, "kitchen": True}

    out = []
    doc = ctx.get("kitchenDoc")
    if doc is not None and doc["ctx"]:
        out.append(row("kctx", "Capa 1 · Contexto", s["ctx"], "en la señal: " + ("se cumple" if s["ctx"][k] else "no se cumple")))
    if s["has"]:
        out.append(row("kzone", "Capa 2 · Zona", s["zone"], "en la señal: " + ("se cumple" if s["zone"][k] else "no se cumple")))
    for step in s["steps"]:
        out.append(row(f"kstep{step['gi']}", f"Paso {step['gi'] + 1} (encadenado con lo anterior)", step["reach"],
                       "en la señal: " + ("se cumple" if step["reach"][k] else "se cumplió antes, dentro de su plazo" if step["reach"][max(0, k - 60):k + 1].any() else "no se cumple")))
    for uid, mask in s["shown"].items():
        out.append(row(f"kb:{uid}", uid, mask, "en la señal: " + ("se cumple" if mask[k] else "no se cumple")))
    return out


# ==================== La pestaña «Armar» del backtesting global ====================

def times_rle(times, step):
    """Las horas de las velas en tramos seguidos [primera, paso, cuántas]: la fase entera de 15m son 130 mil horas."""
    out = []
    for t in times:
        if out and t == out[-1][0] + out[-1][1] * out[-1][2]:
            out[-1][2] += 1
        else:
            out.append([int(t), int(step), 1])
    return out


def costs(facts, doc, exit_raw, signals, start):
    """Las ayudas en palabras: el stop de las señales (su distancia mediana en % del precio, con la entrada al cierre de
    la vela de la señal), lo que cuesta la comisión de ida y vuelta en R y el acierto mínimo para ganar con esa salida.
    Solo informa: no es un resultado."""
    exit_ = kitchen.clean_exit(exit_raw)
    pct, fees = [], []
    for item in signals:
        i = item["i"] + start
        entry = float(facts.C[i])
        plan = kitchen.signal_plan(exit_, {"side": item["side"], "atr": item.get("atr"), "zone": item.get("zone"), "swing": item.get("swing")},
                                   {"low": float(facts.L[i]), "high": float(facts.H[i])}, entry)
        if plan.get("ok") and plan["risk"] > 0:
            pct.append(plan["risk"] / entry * 100)
            fees.append(2 * rt.TAKER_FEE * entry / plan["risk"])
    if not pct:
        return {"n": 0, "rr": exit_["rr"]}
    fee = float(np.median(fees))
    return {"n": len(pct), "rr": exit_["rr"], "stopPct": round(float(np.median(pct)), 4), "feeR": round(fee, 3),
            "minWin": round(100 * (1 + fee) / (exit_["rr"] + 1), 1), "capped": sum(1 for f in fees if f > rt.MAX_FEE_R)}


def _span_ready(symbol, tf, phase, doc=None):
    """El tramo de la fase con su calentamiento, o el trabajo que lo está detectando (la primera vez tarda minutos).
    Con la estrategia (doc), una acción con bloques de order flow va sobre su almacén de Alpaca (rt.stock_flow)."""
    rule = {"target": oe.DEFAULT_TARGET, "volFilter": oe.DEFAULT_VOL_FILTER}
    if doc:
        rule["kitchen"] = {"doc": doc}
    path = rt._span_path(symbol, tf, phase, rule)
    if rt._on_candles(symbol, tf, rule) or path.exists():
        return rt._warmed(symbol, tf, phase, rule, rt.detect_span(symbol, tf, phase, rule)), None
    key = ("span", symbol, tf, phase["phase"], phase["from"], phase["to"], rt.stock_flow(symbol, rule))
    job = _job(key, "elementos de la fase", lambda progress: rt.detect_span(symbol, tf, phase, rule, progress))
    if job["state"] == "done":
        return rt._warmed(symbol, tf, phase, rule, job["result"]), None
    return None, job


def evaluate_phase(symbol, tf, doc_raw, settings_raw=None, pick=None, pick_price=None, phase_number=1, free=False):
    """Lo que cuenta la estrategia en la fase 1 entera de una moneda, para la pestaña «Armar»: la forma de
    kitchen.evaluate (bloques, capas, pasos, señales, la vela elegida), con el embudo, las horas en tramos y las ayudas.
    Contar no cuenta como variante: no queda en el registro. Nunca R ni acierto: eso es «Probar».
    Salvo sin gasto de las fases (free, 03/12/2026, pedido del usuario): además `quick`, los trades de la estrategia en la
    fase con su salida (rt.run, sin controles ni registro): cuántos, el acierto, el R por trade y el R total."""
    began = time.perf_counter()
    try:
        tf = int(tf)
    except (TypeError, ValueError):
        return {"success": False, "message": "Marco no válido"}
    if tf == 1:
        return {"success": False, "message": "El backtesting global no tiene 1 minuto: elige 5m o más."}
    if tf not in TFS:
        return {"success": False, "message": "La cocina no tiene ese marco en el backtesting global (5m, 15m, 30m, 1h, 4h o 1D)."}
    doc = kitchen.clean_doc(doc_raw)
    frule = {"kitchen": {"doc": doc}}
    phase = next((p for p in rt.phases(symbol, frule) if p["phase"] == phase_number), None)
    if phase is None or not phase["available"]:
        return {"success": False, "message": f"{symbol} no tiene datos de la fase {phase_number}"
                + (" en los días de su almacén de Alpaca." if rt.stock_flow(symbol, frule) else ".")}
    if rt._on_candles(symbol, tf, frule) and not rt.has_candles(symbol, tf):
        return {"success": False, "message": f"{symbol} no tiene velas de {TF_NAMES.get(tf, tf)} guardadas."}
    span, job = _span_ready(symbol, tf, phase, doc)
    if span is None:
        if job["state"] == "error":
            return {"success": False, "message": f"No se pudieron leer las velas de la fase: {job['error']}"}
        return {"success": True, "pending": True, "loading": {"stage": "Leyendo los trades de la fase (la primera vez tarda unos minutos)",
                                                              "done": job["done"], "total": job["total"]}}
    bars, lead = span["bars"], span["lead"]
    if len(bars) - lead < 100:
        return {"success": False, "message": "Sin velas suficientes en la fase."}
    settings = settings_raw if isinstance(settings_raw, dict) else {}
    chosen = kitchen_page.settings_for(doc, settings)
    facts = phase_facts(symbol, tf, bars)
    source, extra, pending = flow_for(symbol, tf, phase, span, doc)
    _set_flow(facts, source, extra)
    page, errors = phase_page(symbol, tf, bars, doc, chosen)
    out = kitchen.answer(facts, doc, lead, pick, pick_price, None, page, chosen.get("session"), page_marks=0, lines=False, funnel=True)
    out["timesRle"] = times_rle(out.pop("times"), tf * 60000)
    out["phase"] = {"phase": phase["phase"], "from": phase["from"], "to": phase["to"], "start": phase["start"], "end": phase["end"]}
    out["costs"] = costs(facts, doc, (doc_raw or {}).get("exit"), out["signals"], lead)
    out["pageErrors"] = errors
    out["settings"] = chosen
    out["fixed"] = [p["uid"] for p in fixed_picks(doc)]
    if pending:
        out["pending"] = True
        job = pending[0]
        out["loading"] = {"stage": "Leyendo el order flow de la fase con los valores propios de un bloque", "done": job["done"], "total": job["total"]}
    if free and not pending and out.get("signals"):
        out["quick"] = _quick(symbol, tf, doc_raw, chosen, span, phase)
    out["ms"] = int((time.perf_counter() - began) * 1000)
    return out


def _quick(symbol, tf, doc_raw, settings, span, phase):
    """Sin gasto: lo que darían los trades de la estrategia en la fase, como «Probar» pero sin controles ni registro."""
    rule = clean_rule({"kitchen": {"doc": doc_raw, "exit": (doc_raw or {}).get("exit"), "settings": settings}, "tf": tf})
    if rule is None or fixed_picks(rule["kitchen"]["doc"]):
        return None
    try:
        result = rt.run(symbol, rule, span, phase, None, base=False)
    except Exception as error:   # Lo de siempre (contar) sale igual
        return {"error": f"{type(error).__name__}: {error}"[:200]}
    if not result.get("success"):
        return {"error": result.get("message")}
    summary = result.get("summary") or {}
    return {key: summary.get(key) for key in ("n", "winRate", "avgR", "totalR", "profitFactor")}


# ==================== Qué fases gastó cada versión ====================

def spent(strategy_id):
    """Por versión, en qué fases y monedas se probó (las corridas del registro con su kitchenRef), y las fases que tocaron
    sus fechas al cocinarse en la simulación manual (`seen` de la estrategia)."""
    out = {}
    for record in rt.history(stale=True):
        if record.get("free"):
            continue   # Sin gasto de las fases: no cuenta como gastada
        ref = (record.get("rule") or {}).get("kitchenRef") or {}
        if ref.get("id") != strategy_id:
            continue
        cell = out.setdefault(str(ref.get("v") or 0), {}).setdefault(str(record.get("phase")), {})
        cell.setdefault(TF_NAMES.get((record.get("rule") or {}).get("tf"), "?"), set()).add(record.get("symbol"))
    versions = {v: {phase: {tf: sorted(symbols) for tf, symbols in tfs.items()} for phase, tfs in phases.items()} for v, phases in out.items()}
    try:
        item = kitchen_store.get(strategy_id)
    except OSError:
        item = None
    return {"success": True, "versions": versions, "seen": ((item or {}).get("seen") or {}).get("phases", [])}


def make_router():
    from fastapi import APIRouter, HTTPException, Request
    from fastapi.concurrency import run_in_threadpool
    router = APIRouter()

    @router.post("/api/kitchen/global/evaluate/{symbol}")
    async def global_evaluate(symbol: str, request: Request):
        body = await request.json()
        if not isinstance(body, dict) or not kitchen_store.SYMBOL_RE.match(str(symbol).upper()):
            raise HTTPException(400, "pedido inválido")
        pick = body.get("pick")
        return await run_in_threadpool(evaluate_phase, str(symbol).upper(), body.get("tf"), body.get("doc"), body.get("settings"),
                                       int(pick) if isinstance(pick, (int, float)) and not isinstance(pick, bool) else None,
                                       body.get("pickPrice") if isinstance(body.get("pickPrice"), (int, float)) else None,
                                       1, body.get("free") is True)

    @router.get("/api/kitchen/global/spent/{sid}")
    def global_spent(sid: str):
        if not kitchen_store.ID_RE.match(sid):
            raise HTTPException(400, "id inválido")
        return spent(sid)

    return router
