"""
El barrido de señales con la cocina (03/12/2026, pedido del usuario: «tener 2 formatos del barrido, el actual y el que usa
la cocina; dentro del de la cocina, poder utilizar las estrategias que ya se han desarrollado [...] o estrategias nuevas
desde 0 y que se les puedan asignar su contexto, zonas, etc. [...] agrupar las opciones por familias»).

La base es una estrategia de la cocina: una guardada (con su versión) o una nueva armada aquí, con su lado, su contexto y
su zona (todas las de un tipo; nunca una zona fija, que no se puede probar en el histórico). Sobre ella se barre cada
bloque de las familias elegidas (las de la búsqueda desde una estrategia: search_kitchen.CATALOG), de dos maneras:
  - «add», sumarlo a la estrategia: en el contexto, dentro del último paso o como paso nuevo al final; a favor o en
    contra; con sus parámetros de fábrica o multiplicados. Pide que la estrategia tenga gatillo;
  - «trigger», probarlo como gatillo: el contexto y la zona de la estrategia, con ese bloque como único paso. Es la única
    manera para una estrategia nueva sin gatillo.

Cada prueba se mide como el barrido de siempre (signal_sweep: +2 ATR antes que −2 ATR contra las velas de su trimestre y
lado, fase 1, los dos primeros tramos del embudo, sin la puerta), y además contra su referencia: lo que el bloque deja
contra lo que quita. En «add» la referencia son las señales de la estrategia sola; en «trigger», las del bloque sin el
contexto ni la zona de la estrategia. La nota de cada fila es esa diferencia (el peor de los dos tramos, en errores), con
el umbral según el número de pruebas. Sin referencia (una estrategia nueva sin contexto ni zona) es la de siempre.

Las señales salen del motor de la cocina en la fase entera, sobre las mismas velas que el barrido mide (las del probador,
con su calentamiento): las mismas de «Probar», sin entrada ni salida.
"""
import copy
import json
import math

import numpy as np

import kitchen
import kitchen_page
import kitchen_tester
import rule_tester as rt
import search_kitchen as sk

MODES = ("add", "trigger")
PLACES = ("ctx", "last", "new")
DIRS = ("favor", "contra")
SCALES = sk.SCALES
DEFAULT_PLACES = ("ctx", "last")
DEFAULT_GROUPS = sk.DEFAULT_CATALOG
TFS = (5, 15, 30, 60, 240, 1440)   # Los del barrido que conoce el motor de la cocina (45 no)
TF_BY_NAME = {name: tf for tf, name in kitchen_tester.TF_NAMES.items()}
MAX_TESTS = 300      # Pruebas por barrido: con más, el umbral sube y la tabla no se puede leer
MIN_DROPPED = 20     # Señales que el bloque quita, por tramo, para comparar lo que deja contra lo que quita
NEW_ZONE_KINDS = kitchen.ZONE_KINDS


def _families(doc=None):
    """Las familias del catálogo con sus bloques, para la pestaña: clave, nombre y si es un estado."""
    out = []
    for group, (label, entries) in sk.CATALOG.items():
        items = [{"key": sk.entry_key(e), "id": e["id"], "p": e.get("p") or {}, "name": sk.entry_name(e),
                  "state": e["id"] in kitchen.STATE_IDS} for e in entries]
        out.append({"id": group, "name": label, "entries": items, "flow": group == "orderflow"})
    return out


def _entry_by_key():
    found = {}
    for _, (_, entries) in sk.CATALOG.items():
        for e in entries:
            found.setdefault(sk.entry_key(e), e)
    for e in ({"id": "ztoca"}, {"id": "zrech"}):
        found[e["id"]] = e
    return found


def _block(entry, place, direction="favor", scale=1.0, uid="sw"):
    given = dict(entry.get("p") or {})
    given["dir"] = direction
    block = kitchen.clean_block({"uid": uid, "id": entry["id"], "p": given}, "ctx" if place == "ctx" else "step")
    if block is None:
        return None
    block["p"] = sk._scaled(block["id"], block["p"], scale)
    return block


def new_doc(raw):
    """Una estrategia nueva, armada en la pestaña: su lado, su contexto (bloques del catálogo, cada uno con su sentido),
    su zona (tipos que detecta el motor, con lo que se pide de ellos) y, si se quiere, ningún gatillo."""
    raw = raw if isinstance(raw, dict) else {}
    entries = _entry_by_key()
    ctx = []
    for i, item in enumerate((raw.get("ctx") or [])[:kitchen.MAX_BLOCKS]):
        item = item if isinstance(item, dict) else {}
        entry = entries.get(str(item.get("key") or ""))
        if entry is None or entry["id"] in kitchen.ZONE_EVENT_IDS:
            continue
        block = _block(entry, "ctx", "contra" if item.get("dir") == "contra" else "favor", uid=f"nc{i}")
        if block is not None:
            ctx.append(block)
    zone = raw.get("zone") if isinstance(raw.get("zone"), dict) else {}
    picks = [{"uid": f"nz{i}", "type": "kind", "kind": kind, "dir": "favor"}
             for i, kind in enumerate(k for k in (zone.get("kinds") or []) if k in NEW_ZONE_KINDS)]
    doc = {"side": raw.get("side") if raw.get("side") in kitchen.SIDES else "both", "ctx": ctx, "ctxWhen": "first",
           "zone": {"picks": picks, "rel": zone.get("rel"), "atr": zone.get("atr"), "when": "last" if zone.get("when") == "last" else "first"},
           "gat": [], "links": []}
    out = kitchen.clean_doc(doc)
    out["exit"] = kitchen.clean_exit(None)
    return out


def clean_part(raw):
    """La parte de la configuración de un barrido con la cocina. ValueError con el motivo si no se puede."""
    raw = raw if isinstance(raw, dict) else {}
    if raw.get("source") == "new":
        try:
            tf = int(raw.get("tf") or 240)
        except (TypeError, ValueError):
            tf = 240
        if tf not in TFS:
            raise ValueError("El barrido con la cocina corre en 5m, 15m, 30m, 1h, 4h y 1D")
        doc, settings = new_doc(raw.get("doc")), None
        name = str(raw.get("name") or "").strip()[:50] or "Estrategia nueva"
        ref = {"source": "new", "id": None, "v": 0, "name": name, "symbol": None}
    else:
        item, version = sk.source(raw.get("id"), raw.get("v"))
        tf = TF_BY_NAME.get(item["tf"])
        if tf not in TFS:
            raise ValueError(f"El barrido con la cocina no corre en {item['tf']}")
        doc = kitchen.clean_doc(version["doc"])
        doc["exit"] = kitchen.clean_exit(version["doc"].get("exit"))
        settings = version.get("settings")
        if kitchen_tester.fixed_picks(doc):
            raise ValueError("Esa versión tiene una zona fija (un dibujo o «Solo esta»): no se puede barrer en el histórico")
        ref = {"source": "saved", "id": item["id"], "v": version["v"], "name": item["name"], "symbol": item["symbol"]}
    has_trigger = any(g["blocks"] for g in doc["gat"])
    mode = raw.get("mode") if raw.get("mode") in MODES else ("add" if has_trigger else "trigger")
    if mode == "add" and not has_trigger:
        raise ValueError("Para sumar bloques, la estrategia necesita un gatillo: sin él, prueba cada bloque como gatillo")
    places = [p for p in PLACES if p in (raw.get("places") or DEFAULT_PLACES)] or list(DEFAULT_PLACES)
    dirs = [d for d in DIRS if d in (raw.get("dirs") or ("favor",))] or ["favor"]
    scales = [s for s in SCALES if s in [float(x) for x in (raw.get("scales") or (1.0,)) if isinstance(x, (int, float))]] or [1.0]
    groups = [g for g in sk.CATALOG if g in (raw.get("groups") or DEFAULT_GROUPS)]
    if not groups:
        raise ValueError("Elige al menos una familia de bloques")
    skip = {str(k) for k in (raw.get("skip") or []) if isinstance(k, str)}
    part = {**ref, "tf": tf, "doc": doc, "settings": settings, "mode": mode, "places": places, "dirs": dirs, "scales": scales,
            "groups": groups, "skip": sorted(skip)}
    part["tests"] = [{k: t[k] for k in ("key", "label", "entry", "where", "dir", "scale", "flow")} for t in tests_of(part)]
    if not part["tests"]:
        raise ValueError("Con lo elegido no queda ningún bloque que barrer")
    if len(part["tests"]) > MAX_TESTS:
        raise ValueError(f"Son {len(part['tests'])} pruebas y el tope es {MAX_TESTS} por barrido: con más, el azar llena la lista. "
                         "Quita familias, lugares, sentidos o multiplicadores.")
    return part


def _present_keys(doc):
    return {sk.entry_key({"id": b["id"], "p": b["p"]}) for b in doc["ctx"] + [b for g in doc["gat"] for b in g["blocks"]]}


def tests_of(part):
    """Las pruebas: por bloque del catálogo, lugar, sentido y multiplicador, con su documento y su referencia."""
    doc = part["doc"]
    entries = sk.catalog_entries(part["groups"], doc)
    present = _present_keys(doc)
    steps = len(doc["gat"])
    out = []
    for entry in entries:
        key = sk.entry_key(entry)
        if key in part["skip"]:
            continue
        neutral = entry["id"] in kitchen.NEUTRAL
        for direction in (["favor"] if neutral else part["dirs"]):
            for scale in part["scales"]:
                tail = ("" if direction == "favor" else " · en contra") + ("" if scale == 1.0 else f" · parámetros ×{scale:g}")
                if part["mode"] == "trigger":
                    block = _block(entry, "step", direction, scale)
                    if block is None:
                        continue
                    variant = copy.deepcopy(doc)
                    variant["gat"], variant["links"] = [{"mode": "all", "min": 1, "win": 5, "blocks": [block]}], []
                    out.append({"key": f"{key}|g|{direction}|{scale:g}", "label": f"{sk.entry_name(entry)}{tail}",
                                "entry": entry, "where": "trigger", "dir": direction, "scale": scale, "doc": kitchen.clean_doc(variant),
                                "flow": bool(kitchen.block_flow(block))})
                    continue
                if key in present:
                    continue  # Ya está en la estrategia
                for place in part["places"]:
                    where = "ctx" if place == "ctx" else f"in{steps - 1}" if place == "last" else f"new{steps}"
                    variant = copy.deepcopy(doc)
                    before = sk.complexity(variant)
                    sk._add_blocks(variant, {0: {"what": entry, "where": where, "dir": direction, "scale": scale}})
                    if sk.complexity(variant) == before:
                        continue  # No cabía (tope de bloques o de pasos)
                    words = {"ctx": "contexto", "last": f"paso {steps}", "new": "paso nuevo"}[place]
                    added = next((b for b in variant["ctx"] + [b for g in variant["gat"] for b in g["blocks"]] if b["uid"] == "add0"), None)
                    out.append({"key": f"{key}|{place}|{direction}|{scale:g}", "label": f"{sk.entry_name(entry)} · {words}{tail}",
                                "entry": entry, "where": place, "dir": direction, "scale": scale, "doc": kitchen.clean_doc(variant),
                                "flow": bool(added and kitchen.block_flow(added))})
    return out


def _reference_doc(doc):
    """En «trigger»: el mismo gatillo sin el contexto ni la zona de la estrategia."""
    alone = copy.deepcopy(doc)
    alone["ctx"], alone["zone"] = [], kitchen.clean_zone(None)
    return alone


def has_filter(doc):
    return bool(doc["ctx"] or doc["zone"]["picks"])


# ==================== Señales en una moneda ====================

def _span_rule(part, tests):
    """La regla con que el probador arma el tramo de la fase (sus velas y, si hace falta, los Elementos OF)."""
    doc = copy.deepcopy(part["doc"])
    if not any(g["blocks"] for g in doc["gat"]):
        doc["gat"] = [copy.deepcopy(tests[0]["doc"]["gat"][0])]
    flow = next((t for t in tests if t["flow"]), None)
    if flow is not None and not kitchen.uses_flow(doc):
        block = next(b for b in flow["doc"]["ctx"] + [b for g in flow["doc"]["gat"] for b in g["blocks"]] if kitchen.block_flow(b))
        doc["gat"].append({"mode": "all", "min": 1, "win": 5, "blocks": [copy.deepcopy(block)]})
        doc["links"] = doc["links"] + [{"type": "after", "max": 5}]
    return kitchen_tester.clean_rule({"kitchen": {"doc": doc, "exit": part["doc"].get("exit"), "settings": part.get("settings")},
                                      "tf": part["tf"]})


def _union(docs):
    """Todos los bloques de todas las pruebas juntos: para saber qué order flow hay que leer."""
    seen, blocks = set(), []
    for doc in docs:
        for b in doc["ctx"] + [b for g in doc["gat"] for b in g["blocks"]]:
            mark = json.dumps([b["id"], b["p"]], sort_keys=True, default=str)
            if mark not in seen:
                seen.add(mark)
                blocks.append(b)
    return {"ctx": blocks, "gat": []}


def _signals(facts, doc):
    out = set()
    for sd in kitchen.SIDES[doc["side"]]:
        for i in facts.side(doc, sd)["signals"]:
            out.add((int(i), sd))
    return out


def coin_signals(symbol, part, tests, phase, progress=None):
    """{clave: {(vela, lado)}} de la base, de cada prueba y de lo que cada una quita, y el contexto del probador; o
    (None, motivo) si la moneda no sirve."""
    tf = part["tf"]
    rule = _span_rule(part, tests)
    if rule is None:
        return None, "sin gatillo"
    reasons = kitchen_tester.unsupported(symbol, {"kitchen": {"doc": part["doc"]}, "tf": tf})
    if reasons:
        return None, reasons[0]
    span = rt._warmed(symbol, tf, phase, rule, rt.detect_span(symbol, tf, phase, rule))
    if len(span["bars"]) - span["lead"] < 200:
        return None, "pocas velas"
    bars = span["bars"]
    facts = kitchen_tester.phase_facts(symbol, tf, bars)
    flow_ok = kitchen_tester.span_flow(symbol, tf, span, _union([t["doc"] for t in tests]))["state"] == "ready"
    usable = [t for t in tests if flow_ok or not t["flow"]]
    source, extra, _ = kitchen_tester.flow_for(symbol, tf, phase, span, _union([part["doc"]] + [t["doc"] for t in usable]), wait=True)
    kitchen_tester._set_flow(facts, source, extra)
    page, _ = kitchen_tester.phase_page(symbol, tf, bars, part["doc"], part.get("settings"))
    signals = {}
    with facts.lock:
        facts.page = kitchen.clean_page(page, facts.n, 0)
        facts.session = kitchen.clean_session((part.get("settings") or {}).get("session"))
        facts.want_flow(span.get("lead", 0))
        base = _signals(facts, part["doc"]) if any(g["blocks"] for g in part["doc"]["gat"]) else None
        if base is not None:
            signals["base"] = base
        refs = {}
        for number, test in enumerate(usable, 1):
            if progress and number % 10 == 0:
                progress(number, len(usable))
            kept = _signals(facts, test["doc"])
            signals[test["key"]] = kept
            if part["mode"] == "add":
                signals[test["key"] + "~drop"] = base - kept
            elif has_filter(part["doc"]):
                alone = json.dumps(test["doc"]["gat"], sort_keys=True, default=str)
                if alone not in refs:
                    refs[alone] = _signals(facts, _reference_doc(test["doc"]))
                signals[test["key"] + "~drop"] = refs[alone] - kept
    ctx = rt._context(symbol, tf, bars)
    ctx["bars"], ctx["lead"] = bars, span["lead"]
    return (signals, ctx), None


# ==================== Corrida ====================

def _diff(kept, dropped):
    """Lo que deja menos lo que quita, en puntos de la lectura principal, con su error y su t."""
    if not kept or not dropped:
        return None
    se = math.sqrt(kept["se"] ** 2 + dropped["se"] ** 2)
    mean = kept["mean"] - dropped["mean"]
    return {"mean": round(mean, 2), "se": round(se, 2), "t": round(mean / se, 2) if se > 0 else 0.0}


def run(cfg, progress=None):
    import signal_sweep as ss
    part = cfg["kitchen"]
    tests = tests_of(part)
    collector = ss.Collector(cfg)
    used, skipped, prints = [], [], {}
    symbols = list(rt.candle_symbols(cfg["group"]))
    for number, symbol in enumerate(symbols, 1):
        phase = next((p for p in rt.phases(symbol) if p["phase"] == 1), None)
        if phase is None or not phase["available"] or (rt._on_candles(symbol, part["tf"]) and not rt.has_candles(symbol, part["tf"])):
            skipped.append({"symbol": symbol, "reason": "sin velas de ese marco"})
            continue
        if progress:
            progress(f"{symbol} ({number} de {len(symbols)})", number - 1, len(symbols))
        got, reason = coin_signals(symbol, part, tests, phase,
                                   (lambda done, total, s=symbol, n=number: progress(f"{s} ({n} de {len(symbols)}): prueba {done} de {total}", n - 1, len(symbols))) if progress else None)
        if got is None:
            skipped.append({"symbol": symbol, "reason": reason})
            continue
        signals, ctx = got
        for t in tests:
            prints.setdefault(t["key"], []).append(hash(frozenset(signals.get(t["key"], ()))) if t["key"] in signals else None)
        collector.add_coin(symbol, ctx, signals)
        used.append(symbol)
    # Dos pruebas con las mismas señales en todas las monedas son una sola (un estado en el contexto o dentro del paso
    # suele dar lo mismo): queda la primera, y la otra no cuenta para el umbral
    seen, same = {}, []
    for t in list(tests):
        mark = tuple(prints.get(t["key"]) or ())
        if mark and mark in seen:
            same.append({"label": t["label"], "as": seen[mark]})
            tests.remove(t)
        elif mark:
            seen[mark] = t["label"]
    keys = ["base"] if part["mode"] == "add" else []
    for t in tests:
        keys += [t["key"], t["key"] + "~drop"]
    raw = collector.result([{"key": k, "codes": []} for k in keys])
    by = {r["key"]: r for r in raw["rows"]}
    main = ss.MAIN_X
    with_ref = part["mode"] == "add" or has_filter(part["doc"])
    rows = []
    for t in tests:
        row = by.get(t["key"])
        if row is None:
            continue
        drop = by.get(t["key"] + "~drop")
        row = {**row, "label": t["label"], "where": t["where"], "dir": t["dir"], "scale": t["scale"], "entry": t["entry"],
               "control": row["score"], "doc": t["doc"]}
        row["drop"] = {name: (drop["parts"][name] if drop else {"n": 0}) for name in ("a", "b", "both")}
        diff, ts = {}, []
        for name in ("a", "b", "both"):
            kept = (row["parts"][name].get("first") or {}).get(main) if row["parts"][name].get("n") else None
            lost = (row["drop"][name].get("first") or {}).get(main) if row["drop"][name].get("n") else None
            diff[name] = _diff(kept, lost)
        row["diff"] = diff
        if not with_ref:
            # Sin referencia (una estrategia nueva sin contexto ni zona): la nota es la del barrido de siempre
            row["vs"] = "control"
            row["score"] = row["control"]
        else:
            row["vs"] = "ref"
            enough = all(row["parts"][n]["n"] >= cfg["minSignals"] and row["drop"][n]["n"] >= MIN_DROPPED and diff[n] for n in ("a", "b"))
            row["judged"] = bool(enough)
            if enough:
                ts = [diff["a"]["t"], diff["b"]["t"]]
                row["score"] = 0.0 if min(ts) < 0 < max(ts) else (min(ts) if min(ts) > 0 else max(ts))
            else:
                row["score"] = None
        rows.append(row)
    judged = [r for r in rows if r["judged"]]
    need = ss.gate(len(judged))
    for r in rows:
        r["clear"] = bool(r["judged"] and need is not None and abs(r["score"]) >= need)
    rows.sort(key=lambda r: (r["score"] is None, -abs(r["score"] or 0)))
    pooled = [(r["diff"]["both"] or {}).get("t") if r["vs"] == "ref" else ((r["parts"]["both"].get("first") or {}).get(main) or {}).get("t")
              for r in judged]
    scores = [t for t in pooled if t is not None]
    base = by.get("base")
    return {"rows": rows, "tests": len(judged), "need": round(need, 2) if need else None, "scores": scores,
            "beyond2": sum(1 for t in scores if abs(t) >= 2), "expected2": round(len(scores) * 0.0455, 1),
            "clear": sum(1 for r in rows if r["clear"]), "base": base, "config": cfg, "symbols": used, "skipped": skipped,
            "horizons": list(ss.HORIZONS), "distances": list(ss.DISTANCES), "mainX": main, "mainH": ss.MAIN_H,
            "minDropped": MIN_DROPPED, "same": same, "kitchen": {k: part[k] for k in ("source", "id", "v", "name", "symbol", "tf", "mode", "places",
                                                                         "dirs", "scales", "groups")},
            "baseDoc": part["doc"]}


def preview(raw):
    """Para la pestaña: las familias del catálogo y, con una estrategia, cuántas pruebas daría lo elegido."""
    out = {"families": _families(), "zoneKinds": [{"id": k, "name": sk.ZONE_NAMES[k]} for k in NEW_ZONE_KINDS],
           "maxTests": MAX_TESTS, "tfs": list(TFS)}
    raw = raw if isinstance(raw, dict) else {}
    if raw.get("source") == "new" or raw.get("id"):
        part = clean_part(raw)
        out.update(tests=len(part["tests"]), mode=part["mode"], tf=part["tf"], name=part["name"],
                   hasTrigger=any(g["blocks"] for g in part["doc"]["gat"]), hasFilter=has_filter(part["doc"]),
                   steps=len(part["doc"]["gat"]))
    return out
