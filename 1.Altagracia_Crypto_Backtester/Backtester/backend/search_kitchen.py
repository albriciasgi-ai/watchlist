"""
La búsqueda genética desde una estrategia de la cocina (02/12/2026, pedido del usuario: «no arrancar desde cero como se
hace ahora sino tomar las estrategias de la cocina y que sirvan de base para las iteraciones»).

Lo que queda fijo: la estructura de la estrategia (qué bloques tiene el gatillo y en qué pasos, qué zonas mira). Lo que se
varía, por partes que se eligen en la pestaña «Búsqueda» (PARTS):
  - params: los números y las opciones de cada bloque, con los rangos de la cocina (kitchen.BLOCK_PARAMS y
    kitchen.event_fields), y la EMA de un bloque que lee una. No los valores propios de un Elemento OF (familia «of»):
    cada juego distinto es otra detección de los trades de la fase entera, minutos por candidata;
  - steps: el plazo de cada paso, cómo se juntan sus bloques (todos, al menos N, cualquiera), el plazo entre pasos y, en
    un paso con varios bloques, quitar alguno (siempre queda uno);
  - context: quitar cada bloque del contexto, las velas en que cuenta un evento del contexto, y sumar un filtro de una
    lista corta (EXTRA_CONTEXT);
  - zone: qué se pide de la zona (cerca, la toca, sale de ella), a cuántos ATR, cuándo se mira, el sentido de cada tipo
    de zona y quitar cada una;
  - exit: el stop (en ATR, la vela, la zona o el swing), su ATR, su aire, el objetivo en R y el tope del stop;
  - side: operar solo largos o solo cortos (apagado de fábrica).

Cada gen es una lista de valores alrededor del de la estrategia, con el de la estrategia dentro: el genoma de la base es
la base exacta. Cada candidata es otra versión (otra huella del probador) y se juzga como una regla de la búsqueda de
siempre: los tramos del embudo, la puerta con cupo, el azar como pared y las vecinas. Como en la búsqueda de siempre, las
candidatas no se anotan en el registro del probador (runs.jsonl): la búsqueda lleva su cuenta, y el umbral de suerte del
informe cuenta todas las reglas probadas en todas las búsquedas guardadas.
"""
import copy
import hashlib
import json
import time

from collections import OrderedDict

import kitchen
import kitchen_page
import kitchen_store
import kitchen_tester
import of_elements as oe
import smc
import vpa
import williams

PARTS = ("params", "steps", "context", "zone", "exit", "blocks", "side")
DEFAULT_PARTS = ("params", "steps", "context", "zone", "exit", "blocks")
# Sumar bloques de otros indicadores (03/12/2026, pedido del usuario: «que el algoritmo genético buscara en otros
# indicadores, por ejemplo un fractal o elementos del smc a lo que ya tenía una estrategia»). El catálogo va por grupos,
# que se eligen en la pestaña; cada bloque sumado tiene sus genes: qué bloque, dónde va, su sentido y sus parámetros
MAX_EXTRA = 5
DEFAULT_EXTRA = 2
SCALES = (1.0, 0.5, 1.5, 2.0)     # Los parámetros de un bloque sumado: los de fábrica, o multiplicados
CATALOG = OrderedDict((
    ("williams", ("Williams", [{"id": c} for c in williams.CODES] + [{"id": "awake"}, {"id": "sleep"}])),
    ("smc", ("SMC", [{"id": c} for c in smc.CODES])),
    ("vpa", ("VPA", [{"id": c} for c in vpa.CODES] + [{"id": "vpam"}])),
    ("velas", ("Velas y volumen", [{"id": c} for c in ("HM", "EN", "DJ", "VH", "RF", "RB", "CC")])),
    ("estructura", ("FVG, impulso, cajas y canal", [{"id": c} for c in ("FV", "IM", "SP", "BX", "BE", "CP", "GC")])),
    ("lineas", ("EMA y tramos", [{"id": "side", "p": {"line": "e50"}}, {"id": "side", "p": {"line": "e200"}}, {"id": "order"},
                                 {"id": "lejos", "p": {"line": "e50"}}, {"id": "cross", "p": {"line": "e20"}},
                                 {"id": "bounce", "p": {"line": "e50"}}, {"id": "xline", "p": {"a": "e20", "b": "e50"}},
                                 {"id": "tramo"}, {"id": "pausa"}])),
    ("orderflow", ("Order flow (solo monedas con almacén)", [{"id": c} for c in kitchen.OF_CODES] + [{"id": "delta"}, {"id": "cvd"}])),
))
DEFAULT_CATALOG = ("williams", "smc", "vpa", "velas", "estructura", "lineas")
COMPLEXITY_ADDED_R = 0.05   # Castigo por cada bloque sumado a la base (la búsqueda de siempre: 0.02 por pieza)
TF_MINUTES = {"5m": 5, "15m": 15, "1h": 60, "4h": 240}
FACTORS = (0.5, 0.75, 1.0, 1.5, 2.0)
INIT_CHANGE = 0.15     # Cada gen de un individuo nuevo cambia con esta probabilidad (cerca de la base)
EXTRA_CONTEXT = (
    None,
    {"id": "side", "p": {"line": "e50", "dir": "favor"}},
    {"id": "side", "p": {"line": "e200", "dir": "favor"}},
    {"id": "order", "p": {"dir": "favor"}},
    {"id": "cvd", "p": {"n": 20, "min": 0, "dir": "favor"}},
    {"id": "vpam", "p": {"u": 0.3, "dir": "favor"}},
)
EMA_LINES = ("e20", "e50", "e100", "e200")
EXIT_RR = (1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0)
EXIT_ATR = (0.75, 1.0, 1.5, 2.0, 2.5, 3.0)
EXIT_BUF = (0.0, 0.1, 0.25, 0.5)
EXIT_CAP = (3.0, 5.0, 8.0)
NAMES = {
    "IM": "Impulso", "FV": "FVG nuevo", "VH": "Volumen alto", "BX": "Ruptura de caja", "BE": "Borde de caja", "CP": "Compresión",
    "CC": "Cambio de carácter", "HM": "Martillo o estrella", "EN": "Envolvente", "DJ": "Doji", "RF": "Flecha de respuesta",
    "RB": "Rombo de respuesta", "GC": "Canal gaussiano", "SP": "Swing", "WD": "Barra divergente", "WA": "AO tres barras",
    "WF": "Ruptura de fractal", "WB": "Sabio breakout", "BS": "Ruptura de estructura", "OB": "Order block", "BK": "Breaker",
    "EQ": "Barrido de iguales", "side": "Lado de una línea", "lejos": "Lejos de una línea", "order": "EMA ordenadas",
    "awake": "Alligator despierto", "sleep": "Alligator dormido", "tramo": "Tras un tramo", "pausa": "Pausa",
    "vpam": "Medidor VPA", "delta": "Delta de la vela", "cvd": "CVD de N velas", "cross": "Cruza una línea",
    "bounce": "Rebota en una línea", "xline": "Cruce de dos líneas", "ztoca": "Llega a la zona", "zrech": "Rechazo en la zona",
    "psube": "Una serie sube o baja", "ppos": "Una serie sobre o bajo cero", "pumbral": "Un valor pasa un umbral",
    "pmark": "Una marca del gráfico", "pgrande": "Un valor muy grande", "pcruza": "Una serie cruza el cero", "pgiro": "Una serie gira",
}
ZONE_NAMES = {"sr": "soportes y resistencias", "fvg": "FVG", "ob": "order blocks", "liq": "zonas de liquidaciones",
              "sva": "el área de valor de la sesión anterior", "spoc": "el POC de la sesión anterior"}


KEY_WORDS = {"bars": "velas", "atr": "ATR", "n": "velas", "win": "velas", "minAtr": "hueco mínimo en ATR", "maxHeight": "alto máximo en ATR",
             "min": "mínimo", "u": "umbral", "k": "veces lo típico", "w": "velas de lo típico", "fire": "grado", "legAtr": "tramo en ATR",
             "trend": "pide tendencia previa", "trendBars": "velas de la tendencia", "minPart": "tamaño mínimo en ATR",
             "swingBefore": "velas del swing antes", "swingAfter": "velas del swing después", "minZ": "volumen mínimo (z)",
             "wick": "mecha mínima", "spike": "veces el volumen", "leg": "tramo en ATR", "period": "periodo", "mult": "ancho"}


def _field(key):
    return KEY_WORDS.get(key, key)


def block_name(bid):
    if bid in NAMES:
        return NAMES[bid]
    for codes in (williams.CODES, smc.CODES, vpa.CODES):
        if bid in codes:
            return codes[bid]
    if bid in oe.CATALOG:
        return oe.CATALOG[bid][0]
    return bid


def entry_key(entry):
    """La clave de un bloque del catálogo: su id, y su línea si la tiene («side:e200»)."""
    p = entry.get("p") or {}
    line = p.get("line") or (f"{p['a']}-{p['b']}" if p.get("a") else None)
    return entry["id"] + (f":{line}" if line else "")


def entry_name(entry):
    p = entry.get("p") or {}
    line = p.get("line") or (f"{p['a']}-{p['b']}" if p.get("a") else None)
    return block_name(entry["id"]) + (f" ({line.replace('e', 'EMA ').replace('-', ' y ')})" if line else "")


def catalog_entries(groups, doc):
    """Los bloques que la búsqueda puede sumar, de los grupos elegidos (sin repetir). Los de la zona solo si la estrategia
    mira una zona."""
    out, seen = [], set()
    for group in groups:
        for entry in CATALOG.get(group, ("", []))[1]:
            key = entry_key(entry)
            if key not in seen:
                seen.add(key)
                out.append(entry)
    if doc["zone"]["picks"]:
        out += [{"id": "ztoca"}, {"id": "zrech"}]
    return out


def _scaled(bid, p, scale):
    """Los parámetros de un bloque con sus números multiplicados por `scale`, dentro de su rango."""
    if scale == 1.0:
        return p
    out = dict(p)
    for key, spec in (kitchen.BLOCK_PARAMS.get(bid) or {}).items():
        if isinstance(spec, tuple) and isinstance(out.get(key), (int, float)) and not isinstance(out.get(key), bool):
            default, low, high = spec
            value = max(low, min(high, out[key] * scale))
            out[key] = int(round(value)) if isinstance(default, int) else round(value, 3)
    for family, key, default, low, high, options in kitchen.event_fields(bid):
        if family == "of" or options is not None or not isinstance(out.get(key), (int, float)) or isinstance(out.get(key), bool):
            continue
        value = max(low, min(high, out[key] * scale))
        out[key] = int(round(value)) if isinstance(default, int) else round(value, 3)
    return out


def _nice(value, is_int):
    if is_int:
        return int(round(value))
    return round(value, 3 if abs(value) < 1 else 2)


def around(value, low, high, is_int, extra=()):
    """Valores alrededor de `value` dentro de [low, high], con `value` dentro. Un 0 (sin filtro, de cualquier alto) prueba
    también valores chicos del rango."""
    if value == 0:
        span = high - low
        base = [0, low + span * 0.02, low + span * 0.05, low + span * 0.1] if low == 0 else [low, low * 1.5, low * 2]
    else:
        base = [value * f for f in FACTORS]
        if is_int:
            base += [value - 1, value + 1]
    out = {_nice(min(high, max(low, x)), is_int) for x in list(base) + list(extra)}
    out.add(_nice(value, is_int))
    return sorted(out)


def _key(path):
    return ".".join(str(x) for x in path)


def _gene(genes, name, path, options, base, label, part):
    """Un gen con sus opciones (el valor de la base siempre dentro). Uno con una sola opción no se varía."""
    options = list(options)
    if base not in options:
        options.append(base)
    if len(options) < 2:
        return
    genes.append({"name": name, "path": path, "options": options, "base": options.index(base), "label": label, "part": part})


def _block_genes(genes, block, path, label, part):
    bid = block.get("id")
    given = block.get("p") or {}
    for key, spec in (kitchen.BLOCK_PARAMS.get(bid) or {}).items():
        if isinstance(spec, str):
            value = str(given.get(key) or spec)
            if value in EMA_LINES or (value[:1] == "e" and value[1:].isdigit()):
                _gene(genes, f"{_key(path)}.{key}", path + ["p", key], EMA_LINES, value, f"{label} · línea", part)
        elif isinstance(spec, list):
            _gene(genes, f"{_key(path)}.{key}", path + ["p", key], spec, given.get(key) if given.get(key) in spec else spec[0], f"{label} · {_field(key)}", part)
        else:
            default, low, high = spec
            value = kitchen._num(given.get(key), default, low, high)
            is_int = isinstance(default, int)
            value = int(round(value)) if is_int else value
            _gene(genes, f"{_key(path)}.{key}", path + ["p", key], around(value, low, high, is_int), value, f"{label} · {_field(key)}", part)
    for family, key, default, low, high, options in kitchen.event_fields(bid):
        if family == "of":
            continue   # Cada juego de valores propios de un Elemento OF es otra detección de la fase entera
        value = kitchen._field_value(given.get(key), default, low, high, options)
        if options is not None:
            _gene(genes, f"{_key(path)}.{key}", path + ["p", key], options, value, f"{label} · {_field(key)}", part)
        else:
            _gene(genes, f"{_key(path)}.{key}", path + ["p", key], around(value, low, high, isinstance(default, int)), value, f"{label} · {_field(key)}", part)


def genes_for(doc, parts, catalog=None, max_extra=DEFAULT_EXTRA):
    """Los genes de una estrategia (su documento, como lo guarda la página, con la capa «Salida» dentro). catalog: los
    grupos de CATALOG de donde se suman bloques; max_extra: cuántos bloques se pueden sumar (1 a MAX_EXTRA)."""
    clean = kitchen.clean_doc(doc)
    exit_ = kitchen.clean_exit(doc.get("exit"))
    parts = [p for p in PARTS if p in (parts or DEFAULT_PARTS)]
    genes = []
    if "params" in parts:
        for i, block in enumerate(clean["ctx"]):
            _block_genes(genes, block, ["ctx", i], f"Contexto · {block_name(block['id'])}", "params")
        for s, step in enumerate(clean["gat"]):
            for j, block in enumerate(step["blocks"]):
                _block_genes(genes, block, ["gat", s, "blocks", j], f"Paso {s + 1} · {block_name(block['id'])}", "params")
    if "steps" in parts:
        for s, step in enumerate(clean["gat"]):
            n = len(step["blocks"])
            _gene(genes, f"gat{s}.win", ["gat", s, "win"], around(step["win"], 1, 20, True), step["win"], f"Paso {s + 1} · plazo en velas", "steps")
            if n > 1:
                _gene(genes, f"gat{s}.mode", ["gat", s, "mode"], ["all", "min", "any"], step["mode"], f"Paso {s + 1} · cómo se juntan", "steps")
                _gene(genes, f"gat{s}.min", ["gat", s, "min"], list(range(1, n + 1)), min(step["min"], n), f"Paso {s + 1} · al menos", "steps")
                for j, block in enumerate(step["blocks"]):
                    _gene(genes, f"gat{s}.b{j}.on", ["gat", s, "blocks", j, "#on"], [True, False], True,
                          f"Paso {s + 1} · {block_name(block['id'])} (quitarlo)", "steps")
        for i, link in enumerate(clean["links"]):
            _gene(genes, f"link{i}.max", ["links", i, "max"], around(link["max"], 1, 60, True), link["max"], f"Entre el paso {i + 1} y el {i + 2} · velas", "steps")
    if "context" in parts:
        for i, block in enumerate(clean["ctx"]):
            _gene(genes, f"ctx{i}.on", ["ctx", i, "#on"], [True, False], True, f"Contexto · {block_name(block['id'])} (quitarlo)", "context")
            if block["conv"] == "recent":
                _gene(genes, f"ctx{i}.cn", ["ctx", i, "cn"], around(block["cn"], 1, 50, True), block["cn"], f"Contexto · {block_name(block['id'])} · en las últimas velas", "context")
        _gene(genes, "ctx.extra", ["#extra"], list(EXTRA_CONTEXT), None, "Contexto · un filtro más", "context")
    zone = clean["zone"]
    if "zone" in parts and zone["picks"]:
        _gene(genes, "zone.rel", ["zone", "rel"], ["near", "in", "out"], zone["rel"], "Zona · qué se pide", "zone")
        _gene(genes, "zone.atr", ["zone", "atr"], around(zone["atr"], 0.1, 3.0, False), zone["atr"], "Zona · cerca, en ATR", "zone")
        _gene(genes, "zone.when", ["zone", "when"], ["first", "last"], zone["when"], "Zona · cuándo se mira", "zone")
        for i, pick in enumerate(zone["picks"]):
            name = ZONE_NAMES.get(pick.get("kind"), pick.get("kind"))
            if pick["type"] == "kind" and pick["kind"] != "liq":
                _gene(genes, f"zone{i}.dir", ["zone", "picks", i, "dir"], ["favor", "contra", "any"], pick["dir"], f"Zona · {name} · sentido", "zone")
            _gene(genes, f"zone{i}.on", ["zone", "picks", i, "#on"], [True, False], True, f"Zona · {name} (quitarla)", "zone")
    if "exit" in parts:
        stops = ["atr", "candle", "swing"] + (["zone"] if zone["picks"] else [])
        _gene(genes, "exit.stop", ["exit", "stop"], stops, exit_["stop"], "Salida · stop", "exit")
        _gene(genes, "exit.atr", ["exit", "atr"], EXIT_ATR, exit_["atr"], "Salida · stop en ATR", "exit")
        _gene(genes, "exit.buf", ["exit", "buf"], EXIT_BUF, exit_["buf"], "Salida · aire del stop, en ATR", "exit")
        _gene(genes, "exit.rr", ["exit", "rr"], EXIT_RR, exit_["rr"], "Salida · objetivo en R", "exit")
        _gene(genes, "exit.maxAtr", ["exit", "maxAtr"], EXIT_CAP, exit_.get("maxAtr", kitchen.EXIT_CAP[0]), "Salida · tope del stop en el swing o la zona, en ATR", "exit")
    if "blocks" in parts:
        entries = catalog_entries(catalog or DEFAULT_CATALOG, clean)
        n = len(clean["gat"])
        wheres = ["ctx"] + [f"in{s}" for s in range(n)] + ([f"new{s}" for s in range(n + 1)] if n < kitchen.MAX_STEPS else [])
        for k in range(max(1, min(MAX_EXTRA, int(max_extra)))):
            label = f"Bloque sumado {k + 1}"
            _gene(genes, f"add{k}.what", ["#add", k, "what"], [None] + entries, None, label, "blocks")
            _gene(genes, f"add{k}.where", ["#add", k, "where"], wheres, "ctx", f"{label} · dónde", "blocks")
            _gene(genes, f"add{k}.dir", ["#add", k, "dir"], ["favor", "contra"], "favor", f"{label} · sentido", "blocks")
            _gene(genes, f"add{k}.scale", ["#add", k, "scale"], list(SCALES), 1.0, f"{label} · sus parámetros, multiplicados", "blocks")
        # Cambiar un bloque por otro de su familia (los sabios entre sí, los elementos SMC entre sí, …)
        owned = [(["ctx", i], b, "Contexto") for i, b in enumerate(clean["ctx"])] +                 [(["gat", s, "blocks", j], b, f"Paso {s + 1}") for s, g in enumerate(clean["gat"]) for j, b in enumerate(g["blocks"])]
        for path, block, where in owned:
            family = kitchen.FAMILY_OF.get(block["id"])
            if family and len(kitchen.FAMILIES[family]) > 1:
                others = [c for c in kitchen.FAMILIES[family] if c != block["id"]]
                _gene(genes, f"swap.{_key(path)}", path + ["#swap"], [None] + others, None,
                      f"{where} · {block_name(block['id'])} (cambiarlo por otro de su familia)", "blocks")
    if "side" in parts:
        _gene(genes, "side", ["side"], ["both", "long", "short"], clean["side"], "Lado", "side")
    return genes


def base_genome(genes):
    return {g["name"]: g["base"] for g in genes}


def apply(doc, genes, genome):
    """El documento de la base con los valores del genoma. Las bajas (#on) se aplican al final, para no correr los
    índices; un paso nunca queda sin bloques."""
    out = copy.deepcopy(doc)
    out.setdefault("exit", {})
    clean = kitchen.clean_doc(doc)
    # El documento como lo limpia el motor, con los valores de la base (un campo que la página no guardó)
    out["ctx"], out["gat"], out["links"], out["zone"] = clean["ctx"], clean["gat"], clean["links"], clean["zone"]
    out["side"] = clean["side"]
    off, extra, adds, swaps = set(), None, {}, {}
    for gene in genes:
        index = genome.get(gene["name"], gene["base"])
        value = gene["options"][min(len(gene["options"]) - 1, max(0, int(index)))]
        path = gene["path"]
        if path[0] == "#add":
            adds.setdefault(path[1], {})[path[2]] = value
            continue
        if path[-1] == "#swap":
            if value is not None:
                swaps[tuple(path[:-1])] = value
            continue
        if path == ["#extra"]:
            extra = copy.deepcopy(value)
            continue
        if path[-1] == "#on":
            if value is False:
                off.add(tuple(path[:-1]))
            continue
        target = out
        for key in path[:-1]:
            target = target[key]
        target[path[-1]] = value
    for path, code in swaps.items():
        target = out
        for key in path[:-1]:
            target = target[key]
        old = target[path[-1]]
        target[path[-1]] = {"uid": old.get("uid", ""), "id": code, "p": {"dir": (old.get("p") or {}).get("dir", "favor")}, "cn": old.get("cn", 5)}
    out["ctx"] = [b for i, b in enumerate(out["ctx"]) if ("ctx", i) not in off]
    for s, step in enumerate(out["gat"]):
        kept = [b for j, b in enumerate(step["blocks"]) if ("gat", s, "blocks", j) not in off]
        step["blocks"] = kept or step["blocks"][:1]
        step["min"] = max(1, min(step["min"], len(step["blocks"])))
        if len(step["blocks"]) == 1:
            step["mode"] = "all"
    out["zone"]["picks"] = [p for i, p in enumerate(out["zone"]["picks"]) if ("zone", "picks", i) not in off]
    if extra is not None and not any(b["id"] == extra["id"] and b.get("p", {}).get("line") == extra["p"].get("line") for b in out["ctx"]):
        out["ctx"].append({"uid": "busq", **extra})
    _add_blocks(out, adds)
    if out["exit"].get("stop") not in kitchen.CAPPED_STOPS:
        out["exit"].pop("maxAtr", None)
    if kitchen.clean_exit(out["exit"])["stop"] == "atr":
        # Con el stop en ATR el aire no se usa: queda el de la base, para que la regla sea la misma
        out["exit"]["buf"] = kitchen.clean_exit(doc.get("exit"))["buf"]
    return out


def _add_blocks(out, adds):
    """Los bloques sumados: en el contexto, dentro de un paso (a sus bloques) o como paso nuevo, con un plazo de 5 velas y
    hasta 10 velas desde el paso anterior. Primero los de dentro de un paso, después los pasos nuevos, del último al
    primero: así el número de paso de cada uno es el de la base."""
    news = []
    for k in sorted(adds):
        slot = adds[k]
        entry = slot.get("what")
        if not entry:
            continue
        given = dict(entry.get("p") or {})
        given["dir"] = slot.get("dir") or "favor"
        place = "ctx" if slot.get("where") == "ctx" else "step"
        block = kitchen.clean_block({"uid": f"add{k}", "id": entry["id"], "p": given}, place)
        if block is None:
            continue
        block["p"] = _scaled(block["id"], block["p"], slot.get("scale") or 1.0)
        where = str(slot.get("where") or "ctx")
        if where == "ctx":
            if len(out["ctx"]) < kitchen.MAX_BLOCKS:
                out["ctx"].append(block)
        elif where.startswith("in") and int(where[2:]) < len(out["gat"]):
            step = out["gat"][int(where[2:])]
            if len(step["blocks"]) < kitchen.MAX_BLOCKS:
                step["blocks"].append(block)
        elif where.startswith("new"):
            news.append((int(where[3:]), k, block))
    for position, _, block in sorted(news, key=lambda x: (-x[0], x[1])):
        n = len(out["gat"])
        if n >= kitchen.MAX_STEPS:
            continue
        position = min(position, n)
        out["gat"].insert(position, {"mode": "all", "min": 1, "win": 5, "blocks": [block]})
        link = {"type": "after", "max": 10}
        if position >= n:
            out["links"].append(link)
        else:
            out["links"].insert(max(0, position - 1), link)


def complexity(doc):
    return len(doc["ctx"]) + sum(len(g["blocks"]) for g in doc["gat"]) + (1 if doc["zone"]["picks"] else 0)


def changes(genes, genome):
    """Lo que cambió respecto de la base, en palabras: «Salida · objetivo en R: 3 → 2»."""
    out = []
    stop = next((g["options"][genome.get(g["name"], g["base"])] for g in genes if g["name"] == "exit.stop"), None)
    gone = [g["path"][:-1] for g in genes if g["path"][-1] == "#on" and g["options"][genome.get(g["name"], g["base"])] is False]
    slots = {}
    steps = next((sum(1 for o in g["options"] if str(o).startswith("in")) for g in genes if g["name"] == "add0.where"), 1)
    for gene in genes:
        if gene["path"][0] == "#add":
            slots.setdefault(gene["path"][1], {})[gene["path"][2]] = gene["options"][genome.get(gene["name"], gene["base"])]
            continue
        if gene["path"][-1] != "#on" and any(gene["path"][:len(p)] == p for p in gone):
            continue   # Un valor de un bloque que se quitó
        index = genome.get(gene["name"], gene["base"])
        if index == gene["base"]:
            continue
        if gene["name"] == "exit.maxAtr" and stop not in kitchen.CAPPED_STOPS:
            continue   # El tope solo vale con el stop en la zona o en el swing
        if gene["name"] == "exit.buf" and stop == "atr":
            continue   # El aire solo vale tras la vela, en la zona o en el swing
        old, new = gene["options"][gene["base"]], gene["options"][index]
        if gene["path"][-1] == "#swap":
            out.append(gene["label"].replace(" (cambiarlo por otro de su familia)", "") + f" → {block_name(new)}")
        elif gene["path"][-1] == "#on":
            out.append(gene["label"].replace(" (quitarlo)", "").replace(" (quitarla)", "") + ": quitado")
        elif gene["path"] == ["#extra"]:
            out.append(f"Contexto: más {block_name(new['id'])}" + (f" ({new['p']['line'].replace('e', 'EMA ')})" if new["p"].get("line") else ""))
        else:
            out.append(f"{gene['label']}: {_word(old)} → {_word(new)}")
    for k in sorted(slots):
        slot = slots[k]
        if not slot.get("what"):
            continue
        where = str(slot.get("where") or "ctx")
        place = ("en el contexto" if where == "ctx" else f"en el paso {int(where[2:]) + 1}" if where.startswith("in")
                 else f"como paso nuevo antes del paso {int(where[3:]) + 1}" if int(where[3:]) < steps else "como paso nuevo al final")
        extra = [] if slot.get("dir", "favor") == "favor" else ["en contra"]
        if slot.get("scale", 1.0) != 1.0:
            extra.append(f"parámetros ×{slot['scale']:g}")
        out.append(f"Suma {entry_name(slot['what'])} {place}" + (f" ({', '.join(extra)})" if extra else ""))
    return out


def _word(value):
    words = {"all": "todos", "min": "al menos N", "any": "cualquiera", "near": "cerca", "in": "la toca", "out": "sale de ella",
             "first": "al empezar", "last": "en la señal", "favor": "a favor", "contra": "en contra", "atr": "en ATR",
             "candle": "tras la vela", "zone": "en la zona", "swing": "en el swing", "both": "los dos", "long": "solo largos",
             "short": "solo cortos", True: "sí", False: "no", "si": "sí", None: "ninguno"}
    if isinstance(value, bool) or value is None:
        return words[value]
    if isinstance(value, (int, float)):
        return f"{value:g}"
    if value in words:
        return words[value]
    if isinstance(value, str) and value.startswith("e") and value[1:].isdigit():
        return f"EMA {value[1:]}"
    return str(value)


def source(sid, v):
    """La estrategia y su versión del almacén: (estrategia, versión), o ValueError con el motivo."""
    try:
        number = int(v)
    except (TypeError, ValueError):
        raise ValueError("Falta la versión de la estrategia")
    item, version = kitchen_store.version(str(sid or ""), number)
    if item is None:
        raise ValueError("No se encontró esa estrategia de la cocina")
    if version is None:
        raise ValueError("Esa estrategia no tiene esa versión")
    return item, version


def config_part(raw):
    """La parte de la configuración de una búsqueda desde una estrategia: todo lo que hace falta para seguirla después,
    aunque la estrategia cambie (sus genes, su documento y sus ajustes van dentro)."""
    raw = raw if isinstance(raw, dict) else {}
    item, version = source(raw.get("id"), raw.get("v"))
    tf = TF_MINUTES.get(item["tf"])
    if tf is None:
        raise ValueError(f"La búsqueda no corre en {item['tf']}: sí en 5m, 15m, 1h y 4h")
    parts = [p for p in PARTS if p in (raw.get("parts") or DEFAULT_PARTS)] or list(DEFAULT_PARTS)
    doc = version["doc"]
    catalog = [g for g in CATALOG if g in (raw.get("catalog") or DEFAULT_CATALOG)] or list(DEFAULT_CATALOG)
    try:
        max_extra = max(1, min(MAX_EXTRA, int(raw.get("maxExtra") or DEFAULT_EXTRA)))
    except (TypeError, ValueError):
        max_extra = DEFAULT_EXTRA
    genes = genes_for(doc, parts, catalog, max_extra)
    if not genes:
        raise ValueError("Con lo elegido no queda nada que variar en esa estrategia")
    rule = kitchen_tester.clean_rule({"kitchen": {"doc": doc, "exit": doc.get("exit"), "settings": version.get("settings")},
                                      "kitchenRef": {"id": item["id"], "v": version["v"], "name": item["name"]}, "tf": tf})
    if rule is None:
        raise ValueError("Esa versión no tiene gatillo: no se puede probar")
    fixed = kitchen_tester.fixed_picks(rule["kitchen"]["doc"])
    if fixed:
        raise ValueError("Esa versión tiene una zona fija (un dibujo o «Solo esta»): no se puede probar en el histórico")
    return {"id": item["id"], "v": version["v"], "name": item["name"], "symbol": item["symbol"], "tf": tf, "parts": parts,
            "catalog": catalog, "maxExtra": max_extra, "beatBase": raw.get("beatBase") is not False,
            "doc": doc, "settings": version.get("settings"), "genes": genes,
            "baseComplexity": complexity(kitchen.clean_doc(doc))}


def decode(genome, part):
    """La regla del probador de una candidata, y su documento como lo guarda la página. (None, None) sin gatillo."""
    doc = apply(part["doc"], part["genes"], genome)
    rule = kitchen_tester.clean_rule({"kitchen": {"doc": doc, "exit": doc.get("exit"), "settings": part.get("settings")},
                                      "kitchenRef": {"id": part["id"], "v": part["v"], "name": part["name"] + " (búsqueda)"},
                                      "tf": part["tf"]})
    return (rule, doc) if rule else (None, None)


def filter_sig(rule):
    """Lo que decide dónde entra el azar (el contexto y la zona de la estrategia): la clave de su control."""
    doc = rule["kitchen"]["doc"]
    text = json.dumps([doc["ctx"], doc["ctxWhen"], doc["zone"], rule["kitchen"].get("settings")], sort_keys=True, default=str)
    return hashlib.sha1(text.encode()).hexdigest()[:12]


def same_doc(a, b):
    """Dos documentos de la cocina que el motor lee igual (con su salida): el mismo valor escrito como 3 o 3.0, o un campo
    de fábrica que falta, no cuentan como un cambio."""
    try:
        return (kitchen.clean_doc(a) == kitchen.clean_doc(b)
                and kitchen.clean_exit((a or {}).get("exit")) == kitchen.clean_exit((b or {}).get("exit")))
    except (ValueError, TypeError, KeyError):
        return False


def save_candidate(part, doc, as_new=False, tag="", label=""):
    """La candidata guardada en la cocina, con los ajustes de la base (03/12).

    as_new: una estrategia nueva, con su propio nombre y la moneda y el marco de la base, que sale como una más en la lista
    de «Armar» y de la simulación manual. Si no, una versión nueva de la estrategia de la base.
    tag: lo que la distingue (la búsqueda y la candidata): guardarla otra vez no la repite.
    Una candidata igual a una versión que ya está (la estrategia tal como está, o la misma guardada antes) no se guarda:
    se devuelve esa. Devuelve {id, v, name, new, already}."""
    item = kitchen_store.get(part["id"])
    if item is None:
        raise ValueError("La estrategia de la base ya no está guardada")
    for version in item["versions"]:
        if same_doc(version["doc"], doc):
            return {"id": item["id"], "v": version["v"], "name": item["name"], "tf": item["tf"], "new": False, "already": "base"}
    if as_new:
        sid = "b" + hashlib.sha1(f"{tag}".encode()).hexdigest()[:14]
        found = kitchen_store.get(sid)
        if found is not None:
            return {"id": sid, "v": found["versions"][-1]["v"], "name": found["name"], "tf": found["tf"], "new": True, "already": "saved"}
        name = f"{item['name'][:44]} · {label}" if label else f"{item['name'][:48]} · búsqueda"
        entry = {"v": 1, "at": int(time.time() * 1000), "doc": doc}
        if part.get("settings"):
            entry["settings"] = part["settings"]
        saved = kitchen_store.upsert({"id": sid, "name": name, "symbol": item["symbol"], "tf": item["tf"], "versions": [entry]})
        return {"id": sid, "v": 1, "name": saved["name"], "tf": saved["tf"], "new": True, "already": None}
    number = max(v["v"] for v in item["versions"]) + 1
    entry = {"v": number, "at": int(time.time() * 1000), "doc": doc}
    if part.get("settings"):
        entry["settings"] = part["settings"]
    kitchen_store.upsert({"id": item["id"], "name": item["name"], "symbol": item["symbol"], "tf": item["tf"], "versions": [entry]})
    return {"id": item["id"], "v": number, "name": item["name"], "tf": item["tf"], "new": False, "already": None}


def save_version(part, doc):
    """La candidata como una versión nueva de su estrategia. Devuelve su número (o el de la versión igual que ya estaba)."""
    return save_candidate(part, doc)["v"]


def preview(raw):
    """Lo que se puede variar de una estrategia, para la pestaña: los genes por parte, con sus opciones."""
    part = config_part(raw)
    by = {}
    for gene in part["genes"]:
        by.setdefault(gene["part"], []).append({"label": gene["label"], "options": [_word(o) if not isinstance(o, dict) else entry_name(o) for o in gene["options"]],
                                               "base": gene["base"]})
    return {"name": part["name"], "v": part["v"], "tf": part["tf"], "genes": len(part["genes"]), "parts": by,
            "catalog": [{"group": g, "label": CATALOG[g][0], "n": len(CATALOG[g][1])} for g in CATALOG],
            "needs": sorted(kitchen_page.needs(kitchen.clean_doc(part["doc"])))}
