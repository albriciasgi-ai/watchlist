"""La cocina de estrategias (kitchen.py): sin futuro, las capas (contexto, zona y pasos del gatillo), lo que hay en una
vela, las zonas, el order flow en segundo plano y que el motor y la página conozcan los mismos bloques.
Uso: python -m pytest tests/test_kitchen.py"""
import json
import random
import re
import shutil
import subprocess
import threading
import time
from pathlib import Path

import numpy as np
import pytest

import kitchen

MS = 60 * 60000
HERE = Path(__file__).resolve().parent
CATALOG_JS = HERE.parents[1] / "frontend" / "src" / "components" / "kitchen" / "kitchenCatalog.js"


def walk(n, seed=5, start=100.0, ms=MS):
    """Velas al azar con rachas de tendencia, mechas largas y volumen que a veces se dispara o se seca."""
    rnd = random.Random(seed)
    bars, price, drift = [], start, 0.0
    for i in range(n):
        if i % 60 == 0:
            drift = (rnd.random() - 0.5) * 0.01
        o = price
        c = o * (1 + drift + (rnd.random() - 0.5) * 0.02)
        up_w = rnd.random() * 0.03 if rnd.random() < 0.15 else rnd.random() * 0.006
        dn_w = rnd.random() * 0.03 if rnd.random() < 0.15 else rnd.random() * 0.006
        vol = (100 + rnd.random() * 900) * (4 if rnd.random() < 0.1 else 0.3 if rnd.random() < 0.2 else 1)
        bars.append({"t": i * ms, "o": o, "h": max(o, c) * (1 + up_w), "l": min(o, c) * (1 - dn_w), "c": c, "vol": vol, "delta": 0.0})
        price = c
    return bars


def rows(bars):
    return [[b["t"], b["o"], b["h"], b["l"], b["c"], b["vol"]] for b in bars]


def every_block():
    """Un bloque de cada clase, con sus valores de fábrica y los dos sentidos."""
    out = []
    for bid in kitchen.STATE_IDS + kitchen.LINE_EVENT_IDS + kitchen.OIC_EVENT_IDS + kitchen.EVENT_CODES:
        if bid in kitchen.PAGE_IDS:
            continue   # Lo que manda la página tiene sus propias pruebas
        for way in ("favor", "contra"):
            block = kitchen.clean_block({"uid": bid + way, "id": bid, "p": {"dir": way}}, "step")
            out.append(block)
            if bid in kitchen.NEUTRAL:
                break
    return out


def stub(n, arrays):
    """Un juego de velas cuya verdad por bloque se fija a mano: `arrays` va por uid, con las velas en que se cumple."""
    facts = kitchen.Facts("TEST", 60, walk(n))
    masks = {}
    for uid, where in arrays.items():
        mask = np.zeros(n, dtype=bool)
        mask[list(where)] = True
        masks[uid] = mask
    facts.truth = lambda block, side: masks[block["uid"]]
    return facts


def doc_of(ctx=(), steps=(), links=(), **more):
    """ctx: uids de estados. steps: por paso, (uids de eventos, uids de estados, extras)."""
    gat = []
    for step in steps:
        events, states = step[0], step[1] if len(step) > 1 else ()
        extra = step[2] if len(step) > 2 else {}
        gat.append({"blocks": [{"uid": u, "id": "HM"} for u in events] + [{"uid": u, "id": "side"} for u in states], **extra})
    return kitchen.clean_doc({"side": "long", "ctx": [{"uid": u, "id": "side"} for u in ctx], "gat": gat, "links": list(links), **more})


# ==================== Sin futuro ====================

def test_lo_cerrado_no_cambia_con_velas_posteriores():
    """Cada bloque, en las velas ya cerradas, dice lo mismo con 900 velas que con 1,200: nada mira a la derecha."""
    bars = walk(1200)
    short, long = kitchen.Facts("TEST", 60, bars[:900]), kitchen.Facts("TEST", 60, bars)
    seen = 0
    for block in every_block():
        for side in (1, -1):
            a, b = short.truth(block, side), long.truth(block, side)[:900]
            assert np.array_equal(a, b), f"{block['id']} {block['p']} cambia al llegar velas nuevas"
            seen += int(a.sum())
    assert seen > 500  # Las velas de prueba sí dan elementos


def test_un_evento_cuenta_en_la_vela_con_que_se_conoce():
    """Un patrón de vela se confirma dos velas después: la estrategia no puede usarlo antes."""
    facts = kitchen.Facts("TEST", 60, walk(1200))
    late = [(at, known) for at, known, _ in facts.events_of("HM") if known > at]
    assert late, "Las velas de prueba no dan un patrón confirmado después"
    block = kitchen.clean_block({"uid": "x", "id": "HM", "p": {}}, "step")
    both = facts.truth(block, 1) | facts.truth(block, -1)
    for at, known in late:
        assert both[known] and known - at <= 2


def test_todos_los_marcos_de_la_simulacion_corren():
    for tf in (1, 5, 15, 60, 240):
        bars = walk(700, ms=tf * 60000)
        result = kitchen.evaluate("TEST", tf, rows(bars), {"gat": [{"blocks": [{"uid": "a", "id": "VH"}, {"uid": "b", "id": "QB"}, {"uid": "c", "id": "CC"}]}]},
                                  view=300, pick=bars[-5]["t"])
        assert result["success"], result
        assert result["seen"] == 300 and len(result["times"]) == 300 and result["candle"] is not None


# ==================== Las capas ====================

def test_un_paso_con_un_evento_da_una_senal_por_aparicion_tambien_en_velas_pegadas():
    # Como el probador (29/11): cada aparición es una señal. Con una posición abierta, la que sigue no entra; tras un
    # trade que ya salió, sí. Hasta el 29/11 la de la vela 52 no contaba (a menos de 4 velas de la anterior)
    facts = stub(200, {"e": [50, 52, 60, 120]})
    out = facts.side(doc_of(steps=[(["e"],)]), 1)
    assert out["signals"] == [50, 52, 60, 120]


def test_todos_al_menos_n_y_cualquiera_dentro_de_las_velas_del_paso():
    arrays = {"a": [50, 100, 150], "b": [52, 110], "c": [150]}
    blank = dict(steps=[(["a", "b", "c"], (), {"win": 5})])
    all_of = stub(200, arrays).side(doc_of(**blank), 1)
    assert all_of["signals"] == []  # Los tres nunca caen en 5 velas
    two = stub(200, arrays).side(doc_of(steps=[(["a", "b", "c"], (), {"win": 5, "mode": "min", "min": 2})]), 1)
    assert two["signals"] == [52, 150]  # a y b en 50-52; a y c en la misma vela 150
    any_of = stub(200, arrays).side(doc_of(steps=[(["a", "b", "c"], (), {"win": 5, "mode": "any"})]), 1)
    assert any_of["signals"] == [50, 52, 100, 110, 150]  # Cada aparición, también la de b en 52 (desde el 29/11)


def test_el_contexto_se_mira_al_empezar_o_en_la_senal():
    arrays = {"ctx": range(40, 56), "e1": [50], "e2": [62]}
    steps, links = [(["e1"],), (["e2"],)], [{"type": "after", "max": 15}]
    first = stub(200, arrays).side(doc_of(ctx=["ctx"], steps=steps, links=links), 1)
    assert first["signals"] == [62]  # El contexto valía mientras se juntaba el paso 1 (velas 46 a 50)
    last = stub(200, arrays).side(doc_of(ctx=["ctx"], steps=steps, links=links, ctxWhen="last"), 1)
    assert last["signals"] == []     # Mientras se junta el último paso (velas 58 a 62) el contexto ya no vale
    close = stub(200, {**arrays, "e2": [58]}).side(doc_of(ctx=["ctx"], steps=steps, links=links, ctxWhen="last"), 1)
    assert close["signals"] == [58]  # Aquí sí: el contexto valía en las velas 54 y 55, dentro de las 5 del último paso
    gone = stub(200, {**arrays, "ctx": range(60, 70)}).side(doc_of(ctx=["ctx"], steps=steps, links=links), 1)
    assert gone["signals"] == []


def test_los_pasos_van_en_orden_y_con_un_plazo():
    steps = [(["e1"],), (["e2"],)]
    after = stub(200, {"e1": [50, 100], "e2": [50, 55, 130]})
    assert after.side(doc_of(steps=steps, links=[{"type": "after", "max": 8}]), 1)["signals"] == [55]  # 130 llega tarde; el de la vela 50 no es "después"
    same = stub(200, {"e1": [50, 100], "e2": [50, 130]})
    assert same.side(doc_of(steps=steps, links=[{"type": "same", "max": 8}]), 1)["signals"] == [50]
    any_order = stub(200, {"e1": [60], "e2": [55]})
    assert any_order.side(doc_of(steps=steps, links=[{"type": "after", "max": 8}]), 1)["signals"] == []
    assert any_order.side(doc_of(steps=steps, links=[{"type": "any", "max": 8}]), 1)["signals"] == [60]


def test_un_estado_en_un_paso_tiene_que_cumplirse_en_esas_velas_y_no_completa_el_paso_solo():
    facts = stub(200, {"e": [50, 90], "s": range(86, 95)})
    out = facts.side(doc_of(steps=[(["e"], ["s"], {"win": 3})]), 1)
    assert out["signals"] == [90]  # En la vela 50 el estado no se cumplía; y el estado solo (86 a 94) no da señal


def test_un_paso_de_solo_estados_da_senal_cuando_empieza_a_cumplirse():
    facts = stub(200, {"s": list(range(60, 80)) + list(range(120, 125))})
    assert facts.side(doc_of(steps=[((), ["s"])]), 1)["signals"] == [60, 120]


def test_a_punto_es_tras_el_penultimo_paso_y_antes_de_la_senal():
    facts = stub(200, {"e1": [50, 100], "e2": [54]})
    out = facts.side(doc_of(steps=[(["e1"],), (["e2"],)], links=[{"type": "after", "max": 6}]), 1)
    assert out["signals"] == [54]
    assert list(np.flatnonzero(out["near"])) == [50, 51, 52, 53] + list(range(100, 107))


def test_un_evento_en_el_contexto_cuenta_si_ocurrio_hace_poco():
    facts = kitchen.Facts("TEST", 60, walk(400))
    block = kitchen.clean_block({"uid": "x", "id": "VH", "cn": 4}, "ctx")
    assert block["conv"] == "recent"
    raw = facts.truth(block, 1)
    out = facts.side({"side": "long", "ctx": [block], "ctxWhen": "first", "gat": [], "links": []}, 1)
    first = int(np.flatnonzero(raw)[0])
    assert list(out["ctx"][first:first + 4]) == [True] * 4
    assert int(out["ctx"].sum()) > int(raw.sum())


# ==================== El documento ====================

def test_el_documento_queda_dentro_de_rango_y_sin_bloques_desconocidos():
    doc = kitchen.clean_doc({"side": "x", "ctx": [{"id": "nada"}, {"id": "lejos", "p": {"line": "e9999", "atr": 99, "dir": "contra"}}, {"id": "VH"}],
                             "gat": [{"mode": "z", "win": 500, "blocks": [{"id": "side", "p": {"line": "teeth"}}, {"id": "IM", "p": {"bars": 0}}]}] * 9,
                             "links": [{"type": "nunca", "max": 999}]})
    assert doc["side"] == "short" and len(doc["gat"]) == kitchen.MAX_STEPS and len(doc["links"]) == kitchen.MAX_STEPS - 1
    assert [b["id"] for b in doc["ctx"]] == ["lejos", "VH"]
    assert doc["ctx"][0]["p"] == {"line": "e50", "atr": 8.0, "dir": "contra"}
    assert doc["ctx"][1]["conv"] == "recent"          # Un evento en el contexto
    step = doc["gat"][0]
    assert step["mode"] == "all" and step["win"] == 20
    assert step["blocks"][0]["conv"] == "during" and step["blocks"][0]["p"]["line"] == "teeth"   # Un estado en un paso
    assert step["blocks"][1]["p"] == {"bars": 1, "atr": 2.0, "dir": "favor"}
    assert doc["links"][0] == {"type": "after", "max": 60}
    assert kitchen.clean_doc(None) == {"side": "short", "ctx": [], "ctxWhen": "first", "gat": [], "links": [],
                                       "zone": {"picks": [], "rel": "near", "atr": 0.5, "when": "first"}}


def test_la_capa_de_zona_queda_dentro_de_rango_y_sin_zonas_desconocidas():
    zone = kitchen.clean_zone({"rel": "in", "atr": 99, "when": "last", "picks": [
        {"uid": "a", "type": "kind", "kind": "sr", "dir": "contra"},
        {"uid": "b", "type": "kind", "kind": "liq", "dir": "favor"},          # Las de liquidaciones no tienen lado
        {"uid": "c", "type": "kind", "kind": "nube"},                         # Un tipo que el motor no detecta
        {"uid": "d", "type": "kind", "kind": "draw"},                         # Un dibujo solo puede ser una zona fija
        {"uid": "e", "type": "one", "kind": "draw", "lo": 120, "hi": 100, "from": 5000, "way": 7},
        {"uid": "f", "type": "one", "kind": "sr", "lo": "x", "hi": 100, "from": 5000},
        {"uid": "g", "type": "one", "kind": "ob", "lo": -5, "hi": 100, "from": 5000}]})
    assert zone["rel"] == "in" and zone["atr"] == 3.0 and zone["when"] == "last"
    assert zone["picks"] == [{"uid": "a", "type": "kind", "kind": "sr", "dir": "contra"},
                             {"uid": "b", "type": "kind", "kind": "liq", "dir": "any"},
                             {"uid": "e", "type": "one", "kind": "draw", "lo": 100.0, "hi": 120.0, "from": 5000, "way": 0}]
    many = kitchen.clean_zone({"picks": [{"uid": str(k), "type": "kind", "kind": "fvg"} for k in range(20)]})
    assert len(many["picks"]) == kitchen.MAX_PICKS and many["picks"][0]["dir"] == "any"
    doc = kitchen.clean_doc({"gat": [{"blocks": [{"id": "ztoca", "p": {"dir": "contra"}}, {"id": "zrech"}, {"id": "ST"}, {"id": "cvd", "p": {"n": 999}}]}]})
    assert [b["id"] for b in doc["gat"][0]["blocks"]] == ["ztoca", "zrech", "ST", "cvd"]
    assert doc["gat"][0]["blocks"][0]["p"] == {} and doc["gat"][0]["blocks"][2]["p"] == {"dir": "favor", "vol": 2.0, "min": 3}
    assert doc["gat"][0]["blocks"][3]["p"] == {"n": 100, "min": 0.0, "dir": "favor"} and doc["gat"][0]["blocks"][3]["conv"] == "during"
    assert kitchen.uses_flow(doc) and not kitchen.uses_flow(kitchen.clean_doc({"gat": [{"blocks": [{"id": "zrech"}, {"id": "VH"}]}]}))


# ==================== La respuesta ====================

def test_lo_que_se_ofrece_en_una_vela_se_cumple_en_esa_vela():
    """Sumar a la estrategia algo que se ofreció en una vela tiene que pintar esa vela (o la vela con que se supo)."""
    bars = walk(900)
    facts = kitchen.Facts("TEST", 60, bars)
    offered = 0
    for i in range(300, 900, 7):
        found = facts.candidates(i)
        for item in found["states"] + found["events"]:
            block = kitchen.clean_block({"uid": "x", "id": item["id"], "p": {"dir": "favor", **item["p"]}}, "step")
            side = item["d"] or 1
            assert facts.truth(block, side)[i + item.get("late", 0)], f"{item} no se cumple en la vela {i}"
            offered += 1
    assert offered > 300


def test_la_respuesta_cuenta_y_pinta_solo_lo_recorrido():
    bars = walk(900)
    doc = {"side": "both", "ctx": [{"uid": "c", "id": "side", "p": {"line": "e50"}}],
           "gat": [{"blocks": [{"uid": "g", "id": "VH"}], "win": 3}]}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=250, pick=bars[-10]["t"])
    assert result["success"] and result["bars"] == 900 and result["seen"] == 250
    assert result["times"] == [b["t"] for b in bars[-250:]]
    facts = kitchen.facts_for("TEST", 60, kitchen.bars_of(rows(bars)))
    vh = kitchen.clean_block({"uid": "g", "id": "VH"}, "step")
    expected = (facts.truth(vh, 1) | facts.truth(vh, -1))[-250:]
    assert result["blocks"]["g"]["count"] == int(expected.sum())
    painted = [i for a, b in result["blocks"]["g"]["runs"] for i in range(a, b + 1)]
    assert painted == [int(i) for i in np.flatnonzero(expected)]
    assert all(0 <= s["i"] < 250 and s["side"] in (1, -1) for s in result["signals"]) and result["signals"]
    assert set(result["lines"]) == {"e50"} and len(result["lines"]["e50"]) == 250
    assert result["candle"]["i"] == 240 and len(result["candle"]["diag"]) == 2
    assert kitchen.evaluate("TEST", 60, rows(bars), doc, view=250, pick=bars[100]["t"])["candle"] is None  # Fuera de lo recorrido
    assert not kitchen.evaluate("TEST", 60, rows(bars[:20]))["success"]
    assert not kitchen.evaluate("TEST", 7, rows(bars))["success"]


def test_la_cocina_en_blanco_no_da_senales():
    result = kitchen.evaluate("TEST", 60, rows(walk(400)), None, view=200)
    assert result["success"] and result["signals"] == [] and result["steps"] == [] and not result["context"]["has"]


# ==================== Las zonas ====================

def candle(i, o, h, l, c, ms=MS):
    return {"t": i * ms, "o": o, "h": h, "l": l, "c": c, "vol": 100.0, "delta": 0.0}


def flat(n, price=100.0):
    """Velas quietas, todas iguales: sin swings ni huecos. Cada prueba cambia a mano las que le hacen falta."""
    return [candle(i, price, price + 0.1, price - 0.1, price) for i in range(n)]


def zone_doc(*picks, **more):
    return kitchen.clean_zone({"picks": list(picks), **more})


def where(mask):
    return [int(i) for i in np.flatnonzero(mask)]


def test_las_zonas_ya_cerradas_no_cambian_con_velas_posteriores():
    """Las zonas de cada tipo, y lo que la capa de zona dice de cada vela, son iguales con 900 velas que con 1,200: una
    zona cuenta desde que se conoce y nada de lo que pasa después la cambia hacia atrás."""
    bars = walk(1200)
    short, long = kitchen.Facts("TEST", 60, bars[:900]), kitchen.Facts("TEST", 60, bars)
    fixed = [{"uid": "f", "type": "one", "kind": "sr", "lo": bars[500]["h"], "hi": bars[500]["h"], "from": bars[501]["t"], "way": -1},
             {"uid": "g", "type": "one", "kind": "draw", "lo": bars[600]["l"], "hi": bars[600]["h"], "from": bars[650]["t"]},
             {"uid": "h", "type": "one", "kind": "fvg", "lo": bars[400]["l"] * 0.97, "hi": bars[400]["l"] * 0.99, "from": bars[401]["t"], "way": 1}]
    layers = [zone_doc({"uid": "z", "type": "kind", "kind": kind, "dir": way}, rel=rel)
              for kind in ("sr", "fvg", "ob") for way in ("favor", "contra", "any") for rel in ("near", "in")]
    layers += [zone_doc(pick, rel="in") for pick in fixed] + [zone_doc(*fixed)]
    touched = 0
    for kind in ("sr", "fvg", "ob"):
        assert len(long.zones(kind)) > 20, f"Las velas de prueba casi no dan zonas {kind}"
    for zone in layers:
        for side in (1, -1):
            a, b = short.zone_layer(zone, side), long.zone_layer(zone, side)
            for field in ("ok", "near", "touch", "arrive", "reject"):
                assert np.array_equal(a[field], b[field][:900]), f"{zone['picks']} {zone['rel']}: {field} cambia al llegar velas nuevas"
            touched += int(a["touch"].sum())
    assert touched > 1000
    for i in range(300, 900, 13):
        assert short.zones_at(i, bars[i]["c"]) == long.zones_at(i, bars[i]["c"]), f"Las zonas de la vela {i} cambian"


def test_un_nivel_nace_con_su_swing_se_refuerza_con_otro_toque_y_termina_con_un_cierre_mas_alla():
    """El nivel es la línea que dibuja S&R v2 (el promedio de sus toques), y lo rompe un cierre más allá del más lejano."""
    bars = flat(120)
    bars[20].update(h=110.0)             # Un máximo solo: se conoce 5 velas después, en la 25
    bars[39].update(h=109.95)            # Se acerca sin tocarlo
    bars[40].update(h=110.1)             # Lo toca y cierra abajo
    bars[41].update(h=110.2)             # Otro máximo a menos de 0.3%: refuerza el mismo nivel (se conoce en la 46)
    bars[55].update(h=110.3, c=110.15)   # Cierra sobre la línea (110.1), pero no sobre el toque más alto: el nivel sigue
    bars[60].update(h=112.1, c=112.0)    # Cierra por encima de todos los toques: el nivel termina
    facts = kitchen.Facts("TEST", 60, bars)
    levels = [z for z in facts.zones("sr") if z["way"] == -1 and z["lo0"] == 110.0]
    assert len(levels) == 1 and not [z for z in facts.zones("sr") if z["way"] == 1]
    z = levels[0]
    assert (z["a"], z["b"]) == (26, 59)   # Desde la vela siguiente a la que lo da a conocer, hasta la anterior a la que lo rompe
    assert z["lo"] is z["hi"]             # Una línea, no una franja
    assert list(z["lo"]) == pytest.approx([110.0] * 21 + [110.1] * 13)        # La línea se corre al promedio desde la vela 47
    assert list(z["edge"]) == [110.0] * 21 + [110.2] * 13                     # Y el toque más lejano pasa a ser 110.2
    resistances = {"uid": "z", "type": "kind", "kind": "sr", "dir": "favor"}
    layer = facts.zone_layer(zone_doc(resistances, rel="in"), -1)
    assert where(layer["touch"]) == [40, 41, 55] and where(layer["ok"]) == [40, 41, 55]
    assert where(layer["arrive"]) == [40, 55]    # En la 41 sigue tocándolo: no es otra llegada
    assert where(layer["reject"]) == [40, 41]    # Las dos cierran por debajo; la 55 cierra por encima de la línea
    assert where(facts.zone_layer(zone_doc(resistances, rel="near"), -1)["ok"])[:3] == [39, 40, 41]
    # Para un largo, «a favor» son los soportes, y aquí no hay; «en contra», las resistencias: la 55 cierra de su lado
    assert not facts.zone_layer(zone_doc(resistances, rel="in"), 1)["touch"].any()
    against = facts.zone_layer(zone_doc({**resistances, "dir": "contra"}, rel="in"), 1)
    assert where(against["touch"]) == [40, 41, 55] and where(against["reject"]) == [55]
    # Con un clic en su precio: en la vela 45 la línea está en 110; en la 50 ya se corrió a 110.1, desde la vela 47
    early = [x for x in facts.zones_at(45, 110.0) if x["kind"] == "sr"]
    assert [(x["lo"], x["hi"], x["edge"], x["from"], x["under"]) for x in early] == [(110.0, 110.0, 110.0, 26 * MS, True)]
    later = [x for x in facts.zones_at(50, 110.1) if x["kind"] == "sr"]
    assert [(x["lo"], x["hi"], x["edge"], x["from"]) for x in later] == [(pytest.approx(110.1), pytest.approx(110.1), 110.2, 47 * MS)]
    assert facts.zones_at(45) == []   # Sin clic, y con la vela a 10 de distancia, no se ofrece: queda lejos
    # Elegida «solo esta» en la vela 50, la línea fija aguanta el cierre de la 55 como el nivel, por su toque más lejano
    alone = facts._fixed_zone(kitchen.clean_pick({"type": "one", "kind": "sr", "way": -1, **{k: later[0][k] for k in ("lo", "hi", "edge", "from")}}))
    assert (alone["a"], alone["b"]) == (47, 59)
    loose = facts._fixed_zone(kitchen.clean_pick({"type": "one", "kind": "sr", "way": -1, **{k: later[0][k] for k in ("lo", "hi", "from")}}))
    assert (loose["a"], loose["b"]) == (47, 54)   # Sin ese dato, una línea fija termina con el primer cierre más allá de ella


@pytest.mark.skipif(shutil.which("node") is None, reason="sin node")
def test_los_soportes_y_resistencias_son_los_niveles_que_dibuja_sr_v2():
    """Paridad con el indicador del navegador (swingLevels.js, con sus valores de fábrica): al abrir cada vela, la cocina
    tiene los mismos niveles vigentes, en el mismo precio y con el mismo toque más lejano."""
    bars = walk(900)
    at = list(range(60, 898, 19))
    payload = {"at": at, "candles": [{"timestamp": b["t"], "open": b["o"], "high": b["h"], "low": b["l"], "close": b["c"], "volume": b["vol"]}
                                     for b in bars]}
    run = subprocess.run(["node", str(HERE / "kitchen_levels_parity.mjs")], input=json.dumps(payload), capture_output=True, text=True, timeout=120)
    assert run.returncode == 0, run.stderr
    facts = kitchen.Facts("TEST", 60, bars)
    value = lambda edge, k: float(edge if np.isscalar(edge) else edge[k])
    total = 0
    for i, shown in zip(at, json.loads(run.stdout)):
        # La cocina cuenta un nivel en la vela i+1 si se conocía al cerrar la i y la i+1 no lo rompe
        theirs = sorted(row for row in shown if not (facts.C[i + 1] - row[2]) * row[0] < 0)
        mine = sorted([z["way"], value(z["lo"], i + 1 - z["a"]), value(z["edge"], i + 1 - z["a"])]
                      for z in facts.zones("sr") if z["a"] <= i + 1 <= z["b"])
        assert len(mine) == len(theirs), f"vela {i}: {len(mine)} niveles en la cocina y {len(theirs)} en el indicador"
        assert mine == [pytest.approx(row) for row in theirs], f"vela {i}"
        total += len(mine)
    assert total > 300


def test_un_fvg_se_recorta_con_cada_vela_que_entra_y_termina_cuando_se_llena():
    bars = [candle(i, 99.9, 100.0, 99.8, 99.9) for i in range(10)]
    bars += [candle(10, 99.9, 104.1, 99.9, 104.0), candle(11, 104.0, 105.1, 103.0, 105.0)]   # Hueco de 100 a 103
    bars += [candle(i, 104.5, 105.1, 104.0, 104.5) for i in range(12, 40)]
    bars[20].update(l=102.0)    # Entra en el hueco: queda de 100 a 102
    bars[21].update(l=102.5)    # Ya no lo alcanza
    bars[22].update(l=101.0)    # Entra otra vez: de 100 a 101
    bars[25].update(l=99.5)     # Lo llena entero
    facts = kitchen.Facts("TEST", 60, bars)
    gaps = facts.zones("fvg")
    assert len(gaps) == 1 and gaps[0]["way"] == 1
    z = gaps[0]
    assert (z["a"], z["b"], z["lo"]) == (12, 24, 100.0)
    assert list(z["hi"]) == [103.0] * 9 + [102.0] * 2 + [101.0] * 2      # Velas 12 a 20, 21 y 22, 23 y 24
    layer = facts.zone_layer(zone_doc({"uid": "z", "type": "kind", "kind": "fvg", "dir": "favor"}, rel="in"), 1)
    assert where(layer["touch"]) == [20, 22] and where(layer["arrive"]) == [20, 22] and where(layer["reject"]) == [20, 22]
    assert not facts.zone_layer(zone_doc({"uid": "z", "type": "kind", "kind": "fvg", "dir": "favor"}, rel="in"), -1)["touch"].any()
    offered = [x for x in facts.zones_at(23) if x["kind"] == "fvg"]
    assert [(x["lo"], x["hi"], x["from"]) for x in offered] == [(100.0, 101.0, 23 * MS)]   # Como se ve en esa vela
    alone = facts._fixed_zone({"kind": "fvg", "way": 1, "lo": 100.0, "hi": 101.0, "from": 23 * MS})
    assert (alone["a"], alone["b"], alone["lo"], alone["hi"]) == (23, 24, 100.0, 101.0)


def test_las_zonas_de_liquidaciones_cubren_todo_lo_recorrido(monkeypatch):
    """02/12, tanda 3 de las pruebas: las zonas se armaban solo en las últimas LIQ_BARS velas. Con lo adelantado lo
    recorrido llega a 3,000 velas, y la vela de ahora quedaba antes de ellas: sin zonas, sin señales."""
    data = object()
    monkeypatch.setattr(kitchen.liq_store, "_sources", lambda symbol: [(data, None)])
    monkeypatch.setattr(kitchen.liq_sweeps, "zones_at", lambda symbol, t, o, sources, cache: ([{"low": o - 1.0, "high": o + 1.0}], None))
    facts = kitchen.Facts("LIQSPAN", 60, walk(4000))
    first = min(z["a"] for z in facts.zones("liq"))
    assert first == facts.n - kitchen.LIQ_BARS
    facts.need_liq(2400)
    assert min(z["a"] for z in facts.zones("liq")) == facts.n - 2400 - (kitchen.LIQ_BARS - 1000)
    facts.need_liq(500)                      # Uno más corto no achica lo ya armado
    assert facts.liq_span == 2400 + kitchen.LIQ_BARS - 1000


def test_un_soporte_una_resistencia_o_un_order_block_valen_hasta_el_cierre_que_los_rompe():
    facts = kitchen.Facts("TEST", 60, walk(900))
    for kind in ("sr", "ob"):
        ended = 0
        for z in facts.zones(kind):
            # Lo que un cierre tiene que pasar: el borde lejano de un order block, o el toque más lejano de un nivel
            limit = z["edge"] if "edge" in z else z["lo"] if z["way"] > 0 else z["hi"]
            closes = facts.C[z["a"]:z["b"] + 1]
            assert (closes >= limit).all() if z["way"] > 0 else (closes <= limit).all()
            if z["b"] < facts.n - 1:
                last = float(limit if np.isscalar(limit) else limit[-1])
                assert facts.C[z["b"] + 1] < last if z["way"] > 0 else facts.C[z["b"] + 1] > last
                ended += 1
        assert ended > 10


def test_solo_esta_zona_es_una_franja_fija_que_cuenta_desde_que_se_conoce():
    bars = flat(80)
    for i in (30, 50, 70):
        bars[i].update(h=106.0)              # Tocan la franja de 105 a 107
    bars[60].update(h=108.0, c=107.5)        # La pasa y cierra por encima
    facts = kitchen.Facts("TEST", 60, bars)

    def touches(kind, way=0, since=40 * MS):
        pick = {"uid": "z", "type": "one", "kind": kind, "lo": 105.0, "hi": 107.0, "from": since, "way": way}
        return where(facts.zone_layer(zone_doc(pick, rel="in"), -1)["touch"])

    assert touches("draw") == [50, 60, 70]                # Un dibujo cuenta desde su vela, no antes, y no termina
    assert touches("liq") == [50, 60, 70]
    assert touches("draw", since=30 * MS) == [30, 50, 60, 70]
    assert touches("draw", since=50 * MS + 1) == [60, 70]  # Dibujado con la vela 50 a medias: cuenta desde la siguiente
    assert touches("sr", -1) == [50]                      # Una resistencia termina con el cierre por encima (vela 60)
    assert touches("ob", -1) == [50]
    assert touches("sr", 1) == []                         # Un soporte con el precio ya debajo está roto
    assert touches("fvg", 1) == []                        # Y un hueco alcista con el precio ya debajo está lleno
    assert touches("draw", since=80 * MS) == []           # Todavía no cuenta: empieza después de la última vela
    zone = zone_doc({"uid": "z", "type": "one", "kind": "draw", "lo": 105.0, "hi": 107.0, "from": 40 * MS}, rel="in")
    result = kitchen.evaluate("TEST", 60, rows(bars), {"side": "short", "zone": zone, "gat": [{"blocks": [{"uid": "g", "id": "zrech"}]}]}, view=80)
    assert [s["i"] for s in result["signals"]] == [50, 70]   # La vela 60 la toca, pero cierra arriba: no es un rechazo para un corto
    assert result["zone"]["picks"]["z"] == {"count": 1, "open": True, "spans": [[40, 79]], "bands": [[40 * MS, 80 * MS, 105.0, 107.0, 0]]}


def test_cada_senal_lleva_el_atr_de_su_vela_y_la_zona_que_le_toca():
    """Paso 1.3: de ahí sale el stop de la caja. Solo con la vela de la señal: nada posterior lo cambia."""
    bars = flat(80)
    for i in (50, 70):
        bars[i].update(h=106.0)              # Tocan la franja de 105 a 107 y cierran abajo: un rechazo para un corto
    zone = zone_doc({"uid": "z", "type": "one", "kind": "draw", "lo": 105.0, "hi": 107.0, "from": 40 * MS},
                    {"uid": "y", "type": "one", "kind": "draw", "lo": 90.0, "hi": 91.0, "from": 40 * MS}, rel="in")
    doc = {"side": "short", "zone": zone, "gat": [{"blocks": [{"uid": "g", "id": "zrech"}]}]}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=80)
    facts = kitchen.facts_for("TEST", 60, kitchen.bars_of(rows(bars)))
    assert [s["i"] for s in result["signals"]] == [50, 70]
    for s in result["signals"]:
        assert s["zone"] == [105.0, 107.0]                     # La que tocó, no la otra, que queda lejos
        assert s["atr"] == float(facts.atr[s["i"]]) and s["atr"] > 0
    # Con menos velas, la señal de la vela 50 dice lo mismo: no mira a la derecha
    short = kitchen.evaluate("TEST", 60, rows(bars[:60]), doc, view=60)
    assert short["signals"] == [result["signals"][0]]
    # Sin capa de zona no hay zona; y una zona a más de 3 ATR de la vela no es la de esa señal
    plain = kitchen.evaluate("TEST", 60, rows(walk(400)), {"side": "both", "gat": [{"blocks": [{"uid": "g", "id": "VH"}]}]}, view=200)
    assert plain["signals"] and all(s["zone"] is None and s["atr"] > 0 for s in plain["signals"])
    far = kitchen.Facts("TEST", 60, flat(80))
    layer = far.zone_layer(zone_doc({"uid": "z", "type": "one", "kind": "draw", "lo": 150.0, "hi": 151.0, "from": 0}), -1)
    assert far.zone_by(layer, 60) is None


def mask(n, cells):
    out = np.zeros(n, dtype=bool)
    out[list(cells)] = True
    return out


def layer_of(n=200, ok=(), arrive=(), reject=()):
    return {"has": True, "ok": mask(n, ok), "near": mask(n, ok), "touch": mask(n, ok), "arrive": mask(n, arrive),
            "reject": mask(n, reject), "picks": {}}


def test_la_zona_se_mira_al_empezar_el_gatillo_o_en_la_senal():
    facts = stub(200, {"e1": [50], "e2": [62]})
    steps, links = [(["e1"],), (["e2"],)], [{"type": "after", "max": 15}]
    first, last = doc_of(steps=steps, links=links), doc_of(steps=steps, links=links, zone={"when": "last"})
    facts.zone_layer = lambda zone, sd: layer_of(ok=range(40, 56))
    assert facts.side(first, 1)["signals"] == [62]   # La zona valía mientras se juntaba el paso 1 (velas 46 a 50)
    assert facts.side(last, 1)["signals"] == []      # Mientras se junta el último paso (velas 58 a 62) ya no
    facts.zone_layer = lambda zone, sd: layer_of(ok=range(58, 70))
    assert facts.side(first, 1)["signals"] == [] and facts.side(last, 1)["signals"] == [62]
    # Con el contexto: cada capa tiene su momento
    both = stub(200, {"ctx": range(40, 56), "e1": [50], "e2": [62]})
    both.zone_layer = lambda zone, sd: layer_of(ok=range(58, 70))
    assert both.side(doc_of(ctx=["ctx"], steps=steps, links=links, zone={"when": "last"}), 1)["signals"] == [62]
    assert both.side(doc_of(ctx=["ctx"], steps=steps, links=links, zone={"when": "last"}, ctxWhen="last"), 1)["signals"] == []


def test_llegar_a_la_zona_y_rechazarla_son_eventos_de_la_capa_de_zona():
    facts = stub(200, {})
    facts.zone_layer = lambda zone, sd: layer_of(ok=range(200), arrive=[70, 120], reject=[72] if sd < 0 else [121])
    doc = kitchen.clean_doc({"side": "both", "gat": [{"blocks": [{"uid": "a", "id": "ztoca"}]}, {"blocks": [{"uid": "r", "id": "zrech"}]}],
                             "links": [{"type": "after", "max": 5}]})
    assert facts.side(doc, -1)["signals"] == [72] and facts.side(doc, 1)["signals"] == [121]
    # Sin zonas elegidas no ocurren: la estrategia no da señales
    empty = kitchen.Facts("TEST", 60, walk(300))
    assert empty.side(doc, -1)["signals"] == [] and not empty.zone_layer(doc["zone"], 1)["has"] and empty.zone_layer(doc["zone"], 1)["ok"].all()
    # En el contexto, un evento de zona cuenta «si ocurrió en las últimas N velas»
    recent = kitchen.clean_doc({"side": "short", "ctx": [{"uid": "a", "id": "ztoca", "cn": 3}], "gat": []})
    assert where(facts.side(recent, -1)["ctx"]) == [70, 71, 72, 120, 121, 122]


def test_la_respuesta_pinta_y_cuenta_la_capa_de_zona():
    bars = walk(900)
    doc = {"side": "short", "zone": {"rel": "in", "picks": [{"uid": "r", "type": "kind", "kind": "sr", "dir": "favor"}]},
           "gat": [{"blocks": [{"uid": "g", "id": "zrech"}]}]}
    facts = kitchen.facts_for("TEST", 60, kitchen.bars_of(rows(bars)))
    layer = facts.zone_layer(kitchen.clean_doc(doc)["zone"], -1)
    hit = where(layer["reject"][300:])[-1] + 300
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=600, pick=bars[hit]["t"])
    assert result["zone"]["has"] and result["zone"]["count"] == int(layer["touch"][300:].sum()) > 0
    assert result["zone"]["arrivals"] == int(layer["arrive"][300:].sum()) > 0
    assert [i + 300 for a, b in result["zone"]["runs"] for i in range(a, b + 1)] == [i for i in where(layer["touch"]) if i >= 300]
    assert result["blocks"]["g"]["count"] == int(layer["reject"][300:].sum())
    assert result["signals"] and {s["i"] + 300 for s in result["signals"]} <= set(where(layer["reject"]))
    chosen = result["zone"]["picks"]["r"]
    assert chosen["count"] == len(chosen["bands"]) > 0 and all(b[4] == -1 and b[2] <= b[3] and b[0] < b[1] for b in chosen["bands"])
    assert result["candle"]["diag"][0]["zone"] is True
    assert {"id": "zrech", "p": {}, "d": 0, "late": 0} in result["candle"]["events"]   # Se ofrece donde ocurre
    blank = kitchen.evaluate("TEST", 60, rows(bars), None, view=600, pick=bars[hit]["t"])
    assert blank["zone"] == {"has": False, "runs": [], "count": 0, "arrivals": 0, "picks": {}}
    assert blank["candle"]["diag"][0]["zone"] is None and not [e for e in blank["candle"]["events"] if e["id"] in kitchen.ZONE_EVENT_IDS]


# ==================== Pedido por adelantado (27/11) ====================

def as_of(full, last_time, view):
    """La respuesta de un pedido con velas adelantadas, recortada a la hora simulada: lo mismo que hace `asOf` de
    kitchenDoc.js en la página. Si cambia una, cambia la otra."""
    times = full["times"]
    K = sum(1 for t in times if t <= last_time)
    off = max(0, K - view)
    tf = times[1] - times[0]
    idx = lambda items: [i - off for i in items if off <= i < K]
    runs = lambda items: [[max(a, off) - off, min(b, K - 1) - off] for a, b in items if max(a, off) <= min(b, K - 1)]
    total = lambda items: sum(b - a + 1 for a, b in items)
    out = {"times": times[off:K], "seen": K - off, "near": runs(full["near"]),
           "signals": [{**s, "i": s["i"] - off} for s in full["signals"] if off <= s["i"] < K],
           "lines": {name: values[off:K] for name, values in full["lines"].items()},
           "blocks": {uid: {"runs": runs(b["runs"]), "count": total(runs(b["runs"]))} for uid, b in full["blocks"].items()},
           "context": {"has": full["context"]["has"], "runs": runs(full["context"]["runs"]), "count": total(runs(full["context"]["runs"]))},
           "steps": [{"step": s["step"], "alone": idx(s["alone"]), "chained": idx(s["chained"]), "doneAt": idx(s["doneAt"]),
                      "done": len(idx(s["doneAt"])), "reached": len(idx(s["chained"]))} for s in full["steps"]]}
    zone = full["zone"]
    if not zone["has"]:
        out["zone"] = zone
        return out
    picks = {}
    for uid, pick in zone["picks"].items():
        spans = [[a, b] for a, b in pick["spans"] if a < K and b >= off]
        bands = [[s, min(e, last_time + tf), lo, hi, way] for s, e, lo, hi, way in pick["bands"] if s <= last_time and e > times[off]]
        picks[uid] = {"count": len(spans), "open": any(b >= K - 1 for a, b in spans),
                      "spans": [[a - off, min(b, K - 1) - off] for a, b in spans], "bands": bands}
    out["zone"] = {"has": True, "runs": runs(zone["runs"]), "count": total(runs(zone["runs"])), "arrivals": len(idx(zone["arriveAt"])),
                   "arriveAt": idx(zone["arriveAt"]), "picks": picks}
    return out


def test_un_pedido_por_adelantado_recortado_a_la_hora_es_igual_al_de_ese_momento():
    """La página pide con velas que todavía no ocurrieron en la simulación y muestra solo hasta la hora simulada.
    Recortada ahí, la respuesta tiene que ser la misma que daría el motor con las velas de ese momento: señales, pasos,
    contexto, zonas, líneas y cuentas. Si algo mirara a la derecha, aquí se vería."""
    bars = walk(1500)
    zone = {"picks": [{"uid": "s", "type": "kind", "kind": "sr", "dir": "any"}, {"uid": "f", "type": "kind", "kind": "fvg", "dir": "any"},
                      {"uid": "o", "type": "kind", "kind": "ob", "dir": "any"}], "rel": "near", "atr": 1.5}
    doc = {"side": "both", "ctx": [{"uid": "c", "id": "side", "p": {"line": "e50"}}], "zone": zone,
           "gat": [{"blocks": [{"uid": "g", "id": "VH"}, {"uid": "t", "id": "ztoca"}], "mode": "any"}, {"blocks": [{"uid": "h", "id": "HM"}, {"uid": "e", "id": "EN"}], "mode": "any"}],
           "links": [{"type": "same", "max": 30}]}
    view, ahead_bars = 300, 400
    ahead = kitchen.evaluate("TEST", 60, rows(bars[:1400]), doc, view=view + ahead_bars)
    assert ahead["signals"] and ahead["zone"]["count"] and ahead["context"]["count"]
    checked = 0
    for k in (1000, 1001, 1100, 1250, 1399, 1400):
        direct = kitchen.evaluate("TEST", 60, rows(bars[:k]), doc, view=view)
        cut = as_of(ahead, bars[k - 1]["t"], view)
        assert cut["times"] == direct["times"] and cut["seen"] == direct["seen"]
        assert cut["signals"] == direct["signals"], f"las señales cambian con velas adelantadas (k={k})"
        assert cut["near"] == direct["near"] and cut["lines"] == direct["lines"]
        assert cut["context"] == direct["context"]
        assert cut["blocks"] == {uid: {"runs": b["runs"], "count": b["count"]} for uid, b in direct["blocks"].items()}
        assert cut["steps"] == direct["steps"]
        for key in ("runs", "count", "arrivals", "arriveAt"):
            assert cut["zone"][key] == direct["zone"][key], key
        for uid, pick in direct["zone"]["picks"].items():
            assert cut["zone"]["picks"][uid] == pick, f"la zona {uid} cambia con velas adelantadas (k={k})"
        checked += len(direct["signals"])
    assert checked > 5


def test_las_zonas_de_la_vela_elegida_y_cada_una_sola_es_la_misma_franja():
    """Lo que se ofrece al elegir una vela: zonas que cuentan en ella, la más cercana al clic primero. Y elegida «solo
    esta», la franja toca esa vela igual que la zona de donde salió."""
    bars = walk(900)
    facts = kitchen.facts_for("TEST", 60, kitchen.bars_of(rows(bars)))
    tried = under = 0
    for i in range(400, 890, 7):
        result = kitchen.evaluate("TEST", 60, rows(bars), None, view=600, pick=bars[i]["t"], pick_price=bars[i]["h"])
        zones = result["candle"]["zones"]
        assert len(zones) <= kitchen.CANDLE_ZONES
        for z in zones:
            assert z["kind"] in kitchen.ZONE_KINDS and 0 < z["lo"] <= z["hi"] and z["from"] <= bars[i]["t"] and z["way"] in (1, -1)
            pick = {"uid": "p", "type": "one", "kind": z["kind"], "lo": z["lo"], "hi": z["hi"], "from": z["from"], "way": z["way"], "edge": z.get("edge")}
            layer = facts.zone_layer(zone_doc(pick, rel="in"), -1)
            assert bool(layer["touch"][i]) == z["touch"], f"{z} no es la misma franja en la vela {i}"
            tried += 1
            under += z["under"]
        if zones and zones[0]["under"]:
            assert zones[0]["lo"] - 0.15 * facts.atr[i] <= bars[i]["h"] <= zones[0]["hi"] + 0.15 * facts.atr[i]
    assert tried > 150 and under > 10


def test_un_nivel_de_un_vp_fijo_es_una_zona_fija_que_cuenta_desde_que_se_suma_y_no_termina():
    """El POC, el VAH, el VAL o el área de valor de un perfil de rango fijo del gráfico: la página manda su precio y
    desde cuándo cuenta (la hora simulada en que se sumó). Como un dibujo, vale desde ahí y hasta que se quita."""
    bars = flat(80)
    for i in (30, 50, 70):
        bars[i].update(h=106.0)              # Tocan el nivel de 105.5
    bars[60].update(h=108.0, c=107.5)        # Una vela lo pasa y cierra por encima: no lo termina
    facts = kitchen.Facts("TEST", 60, bars)
    poc = kitchen.clean_pick({"uid": "p", "type": "one", "kind": "vp", "shape": "poc", "lo": 105.5, "hi": 105.5, "from": 40 * MS, "way": 0})
    assert poc == {"uid": "p", "type": "one", "kind": "vp", "lo": 105.5, "hi": 105.5, "from": 40 * MS, "way": 0}
    assert where(facts.zone_layer(zone_doc(poc, rel="in"), -1)["touch"]) == [50, 60, 70]   # La vela 30 es de antes: no cuenta
    area = kitchen.clean_pick({"uid": "a", "type": "one", "kind": "vp", "lo": 107.0, "hi": 105.0, "from": 55 * MS})
    assert (area["lo"], area["hi"], area["way"]) == (105.0, 107.0, 0)
    assert where(facts.zone_layer(zone_doc(area, rel="in"), 1)["touch"]) == [60, 70]
    assert kitchen.clean_pick({"uid": "x", "type": "kind", "kind": "vp"}) is None          # No hay «todas»: solo zona fija
    doc = {"side": "short", "zone": zone_doc(poc, rel="in"), "gat": [{"blocks": [{"uid": "g", "id": "zrech"}]}]}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=80)
    assert [s["i"] for s in result["signals"]] == [50, 70]      # La vela 60 lo toca, pero cierra arriba: no es un rechazo
    assert result["zone"]["picks"]["p"] == {"count": 1, "open": True, "spans": [[40, 79]], "bands": [[40 * MS, 80 * MS, 105.5, 105.5, 0]]}
    zones = kitchen.catalog()["zones"]
    assert set(zones["user"]) == set(kitchen.USER_KINDS) == {"draw", "vp", "ind"} and set(zones["user"]) < set(zones["fixed"])


def test_los_niveles_de_los_vp_fijos_se_ordenan_con_las_zonas_de_la_vela_elegida():
    """La página ofrece los niveles de sus VP fijos para la vela elegida y el motor los ordena con sus zonas: bajo el
    clic, la línea antes que la franja que la contiene. Vuelven con su `ref`; lo que no es una franja de precio, o no
    es del usuario, se descarta."""
    bars = flat(80)
    bars[70].update(h=106.0)
    offers = [{"ref": "r1|va", "kind": "vp", "lo": 107.0, "hi": 104.0}, {"ref": "r1|poc", "kind": "vp", "lo": 105.5, "hi": 105.5},
              {"ref": "r1|val", "kind": "vp", "lo": 104.0, "hi": 104.0}, {"ref": "lejos", "kind": "vp", "lo": 500.0, "hi": 500.0},
              {"ref": "mal", "kind": "vp", "lo": "x", "hi": 1}, {"ref": "ajena", "kind": "sr", "lo": 105.0, "hi": 105.0},
              {"ref": "cero", "kind": "draw", "lo": 0, "hi": 5}, "nada"]
    clean = kitchen.clean_offers(offers)
    assert [o["ref"] for o in clean] == ["r1|va", "r1|poc", "r1|val", "lejos"] and (clean[0]["lo"], clean[0]["hi"]) == (104.0, 107.0)
    assert kitchen.clean_offers(None) == [] and len(kitchen.clean_offers([offers[0]] * 99)) == kitchen.MAX_OFFERS
    ask = lambda **more: kitchen.evaluate("TEST", 60, rows(bars), None, view=80, pick=bars[70]["t"], **more)["candle"]["zones"]
    zones = [z for z in ask(pick_price=105.5, offers=offers) if "ref" in z]
    assert [z["ref"] for z in zones] == ["r1|poc", "r1|va", "r1|val"]        # El de 500 queda a más de 3 ATR: no se ofrece
    assert zones[0] == {"kind": "vp", "way": 0, "lo": 105.5, "hi": 105.5, "touch": True, "gapAtr": 0.0, "under": True, "ref": "r1|poc"}
    assert zones[1]["under"] and zones[1]["touch"] and (zones[1]["lo"], zones[1]["hi"]) == (104.0, 107.0)
    assert not zones[2]["under"] and zones[2]["touch"] and "from" not in zones[2]   # Desde cuándo cuenta lo pone la página
    assert [z for z in ask(pick_price=105.5) if "ref" in z] == []            # Sin oferta de la página, solo las del motor
    assert [z["ref"] for z in ask(offers=offers) if "ref" in z][0] == "r1|poc"   # Sin clic, por cercanía a la vela

class FakeFlow:
    """Un almacén de trades de mentira, con la firma de of_elements.detect: cada vela trae su delta, un «ST» cada 7
    velas y una «VA» cada 11, que se conoce una vela después. Como el de verdad, no da nada posterior a `known`."""

    def __init__(self):
        self.calls, self.hold, self.missing = [], None, set()

    @staticmethod
    def delta(t):
        return float((t // MS * 37) % 11 - 5)

    def __call__(self, symbol, tf, start, end, known, target, band_days, vol_filter, live=False, absorb_bars=10, overrides=None):
        if self.hold is not None:
            self.hold.wait(10)
        self.calls.append((start, end, known))
        own = tuple(sorted((code, tuple(sorted(fields.items()))) for code, fields in (overrides or {}).items()))
        self.params = getattr(self, "params", set()) | {(target, vol_filter, absorb_bars, own)}
        bars, events = [], []
        t = -(-start // MS) * MS
        while t <= end and t + MS <= known:
            k = t // MS
            if k not in self.missing:
                d = self.delta(t)
                bars.append({"t": t, "delta": d, "vol": 100.0, "cum": d * 2, "maxd": max(0.0, d) + 1.0, "mind": min(0.0, d) - 1.0})
                if k % 7 == 0:
                    events.append({"code": "ST", "t": t, "known": t + MS, "dir": 1 if k % 2 else -1})
                if k % 11 == 0 and t + 2 * MS <= known:
                    events.append({"code": "VA", "t": t, "known": t + 2 * MS, "dir": 1})
            t += MS
        return {"events": events, "bars": bars}


@pytest.fixture
def flow(monkeypatch):
    """Una moneda «FLOW» con almacén de mentira. Lo guardado en memoria no pasa de una prueba a otra."""
    fake = FakeFlow()
    monkeypatch.setattr(kitchen.oe, "detect", fake)
    monkeypatch.setattr(kitchen, "has_store", lambda symbol: symbol == "FLOW")
    kitchen._books.clear()
    kitchen._facts.clear()
    yield fake
    if fake.hold is not None:
        fake.hold.set()
    kitchen._books.clear()
    kitchen._facts.clear()


def ask(symbol, tf, candles, doc, **more):
    """Pregunta hasta que el order flow esté listo, como hace la página."""
    for _ in range(500):
        result = kitchen.evaluate(symbol, tf, candles, doc, **more)
        if not result["pending"]:
            return result
        time.sleep(0.02)
    raise AssertionError("El order flow no terminó")


def ready(bars, first=0):
    facts = kitchen.Facts("FLOW", 60, bars)
    facts.want_flow(first)
    assert facts.flow(30)["state"] == "ready"
    return facts


def test_el_order_flow_llega_despues_y_el_pedido_no_espera(flow, monkeypatch):
    flow.hold = threading.Event()                 # La detección queda detenida, como la primera vez de un tramo
    monkeypatch.setattr(kitchen, "FLOW_WAIT", 0.05)
    bars = walk(700)
    doc = {"side": "long", "ctx": [{"uid": "c", "id": "cvd", "p": {"n": 5}}],
           "gat": [{"mode": "any", "blocks": [{"uid": "g", "id": "ST"}, {"uid": "v", "id": "VH"}]}]}
    began = time.perf_counter()
    first = kitchen.evaluate("FLOW", 60, rows(bars), doc, view=300)
    assert time.perf_counter() - began < 5 and first["success"] and first["pending"]
    assert first["flow"]["state"] == "loading" and first["flow"]["done"] == 0 and first["flow"]["total"] == 4
    assert first["blocks"]["g"] == {"runs": [], "count": 0, "pending": "loading"} and first["blocks"]["c"]["pending"] == "loading"
    assert "pending" not in first["blocks"]["v"] and first["blocks"]["v"]["count"] > 0    # Lo que no es de order flow ya cuenta
    flow.hold.set()
    done = ask("FLOW", 60, rows(bars), doc, view=300)
    assert done["flow"] == {"state": "ready", "cover": 1.0} and "pending" not in done["blocks"]["g"]
    painted = [i + 400 for a, b in done["blocks"]["g"]["runs"] for i in range(a, b + 1)]
    assert painted == [i for i in range(400, 700) if i % 7 == 0 and i % 2]                # Los «ST» alcistas: a favor de un largo
    assert done["blocks"]["c"]["count"] > 0 and done["signals"]
    # Una moneda sin almacén: los bloques de order flow no cuentan y nadie queda esperando
    none = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300)
    assert not none["pending"] and none["flow"] == {"state": "none"} and none["blocks"]["g"] == {"runs": [], "count": 0, "pending": "none"}
    # Sin bloques de order flow ni vela elegida, ni se pide
    assert kitchen.evaluate("FLOW", 60, rows(bars), {"gat": [{"blocks": [{"uid": "v", "id": "VH"}]}]}, view=300)["flow"] is None


def test_el_order_flow_no_mira_el_futuro(flow):
    """Con 900 velas o con 1,200, lo ya cerrado dice lo mismo. Y un bloque detectado con más velas no le adelanta nada a
    un pedido con menos, que es lo que pasa cuando la simulación retrocede."""
    bars = walk(1200)
    blocks = [kitchen.clean_block({"uid": "a", "id": "ST", "p": {"dir": way}}, "step") for way in ("favor", "contra")]
    blocks += [kitchen.clean_block({"uid": "b", "id": bid, "p": {"n": 9}}, "step") for bid in ("VA", "delta", "cvd")]

    def truths(count):
        facts = ready(bars[:count])
        return [facts.truth(block, side) for block in blocks for side in (1, -1)]

    long = truths(1200)    # Primero el pedido largo: sus bloques quedan en memoria
    short = truths(900)
    assert sum(int(t.sum()) for t in short) > 1000
    for a, b in zip(short, long):
        assert np.array_equal(a, b[:900])
    kitchen._books.clear()
    for a, b in zip(truths(900), short):    # Detectado de cero da lo mismo
        assert np.array_equal(a, b)
    # La «VA» de la vela 891 se conoce al cerrar la 892: ahí cuenta, no antes
    va = short[4]
    assert va[892] and not va[891]


def test_el_delta_y_el_cvd_salen_del_almacen_con_la_cuenta_del_probador(flow):
    bars = walk(400)
    facts = ready(bars)
    delta = np.array([flow.delta(b["t"]) for b in bars])
    block = kitchen.clean_block({"uid": "d", "id": "delta"}, "ctx")
    assert np.array_equal(facts.truth(block, 1), delta > 0) and np.array_equal(facts.truth(block, -1), delta < 0)
    run = np.array([delta[i - 5:i + 1].sum() if i >= 5 else 0.0 for i in range(400)])   # Seis velas, con la de la señal
    block = kitchen.clean_block({"uid": "c", "id": "cvd", "p": {"n": 6}}, "ctx")
    assert np.array_equal(facts.truth(block, 1), run > 0) and np.array_equal(facts.truth(block, -1), run < 0)
    # Lo que se ofrece al elegir una vela: la 301 (7 × 43, impar) trae un «ST» alcista; la 300, un delta de −4 sobre 100
    assert {"id": "ST", "p": {"vol": 2.0, "min": 3}, "d": 1, "late": 0} in facts.candidates(301)["events"]
    found = facts.candidates(300)
    assert delta[300] == -4 and {"id": "delta", "p": {}, "d": -1, "obs": {"share": 4.0}} in found["states"]
    assert [s["d"] for s in found["states"] if s["id"] == "cvd"] == [1 if delta[281:301].sum() > 0 else -1]


def test_donde_el_almacen_no_tiene_velas_el_order_flow_no_cuenta(flow):
    flow.missing = set(range(200, 240))
    bars = walk(400)
    facts = ready(bars)
    assert facts.flow()["cover"] == 0.9
    up = kitchen.clean_block({"uid": "d", "id": "delta"}, "ctx")
    assert not (facts.truth(up, 1) | facts.truth(up, -1))[200:240].any()
    run = kitchen.clean_block({"uid": "c", "id": "cvd", "p": {"n": 6}}, "ctx")
    both = facts.truth(run, 1) | facts.truth(run, -1)
    assert not both[200:245].any() and both[245:260].any()   # El CVD de seis velas vuelve cuando las seis tienen delta


def test_una_vela_nueva_vuelve_a_detectar_solo_el_ultimo_bloque(flow):
    bars = walk(701)
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "g", "id": "ST"}]}]}
    ask("FLOW", 60, rows(bars[:700]), doc, view=300)
    assert sorted(call[0] for call in flow.calls) == [240 * MS, 360 * MS, 480 * MS, 600 * MS]   # Bloques de 5 días
    before = len(flow.calls)
    ask("FLOW", 60, rows(bars), doc, view=300)
    assert [call[0] for call in flow.calls[before:]] == [600 * MS]   # El que contiene la vela nueva
    ask("FLOW", 60, rows(bars), {**doc, "side": "short"}, view=300)
    assert len(flow.calls) == before + 1                             # Cambiar la estrategia no detecta nada


def test_un_dia_ilegible_del_almacen_se_dice_y_no_deja_la_cocina_esperando(flow, monkeypatch):
    def broken(*args, **more):
        raise OSError("día ilegible")
    monkeypatch.setattr(kitchen.oe, "detect", broken)
    bars = walk(400)
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "g", "id": "ST"}]}]}
    result = None
    for _ in range(100):
        result = kitchen.evaluate("FLOW", 60, rows(bars), doc, view=200)
        if result["flow"]["state"] != "loading":
            break
        time.sleep(0.02)
    assert result["flow"]["state"] == "error" and "día ilegible" in result["flow"]["message"] and not result["pending"]
    assert result["blocks"]["g"]["pending"] == "error"


# ==================== El motor y la página ====================

def test_la_pagina_conoce_los_mismos_bloques_que_el_motor():
    if not CATALOG_JS.exists():
        pytest.skip("Sin la página a la vista")
    text = CATALOG_JS.read_text(encoding="utf-8")
    ids = set(re.findall(r"\bid: '([A-Za-z]+)'", text)) | set(re.findall(r"^\s{2}([A-Z]{2}): ", text, flags=re.M))
    listed = lambda name: set(re.findall(r"'([A-Za-z]+)'", (re.search(name + r" = \[(.*?)\]", text, flags=re.S) or [None, ""])[1]))
    ids |= listed("OF_ELEMENTS")
    wanted = set(kitchen.STATE_IDS + kitchen.LINE_EVENT_IDS + kitchen.ZONE_EVENT_IDS + kitchen.PAGE_EVENT_IDS + kitchen.FORMULA_EVENT_IDS + kitchen.OIC_EVENT_IDS + kitchen.EVENT_CODES)
    assert wanted <= ids, f"La página no conoce: {sorted(wanted - ids)}"
    catalog = kitchen.catalog()
    assert {b["id"] for b in catalog["states"] + catalog["events"]} == wanted
    # Las zonas y lo que sale del almacén de trades, igual en los dos lados
    assert listed("ZONE_KINDS") == set(kitchen.ZONE_KINDS) == set(catalog["zones"]["kinds"])
    assert listed("USER_ZONE_KINDS") == set(kitchen.USER_KINDS) == set(catalog["zones"]["user"])
    assert listed("OF_ELEMENTS") == set(kitchen.OF_CODES) == set(catalog["flow"]["events"])
    assert listed("FLOW_STATES") == set(kitchen.FLOW_STATE_IDS)


# ==================== Variables de VPA, Williams, SMC y order flow (27/11) ====================

@pytest.mark.skipif(shutil.which("node") is None, reason="sin node")
def test_los_campos_de_cada_evento_son_los_mismos_en_la_pagina_y_en_el_motor():
    """La página tiene su propia lista de campos por bloque (kitchenCatalog.js). Tiene que ser la del motor: los mismos
    campos, el mismo valor de fábrica, el mismo rango y las mismas opciones. Si no, un valor que la pantalla deja
    escribir se recortaría sin aviso, o un campo no haría nada."""
    run = subprocess.run(["node", str(HERE / "kitchen_fields.mjs")], capture_output=True, text=True, timeout=60, encoding="utf-8")
    assert run.returncode == 0, run.stderr[-600:]
    page = json.loads(run.stdout)
    assert set(page) == set(kitchen.EVENT_CODES)
    for code in kitchen.EVENT_CODES:
        wanted_p, nums, opts = {}, {}, {}
        for _, field, default, low, high, options in kitchen.event_fields(code):
            wanted_p[field] = default
            if options is None:
                nums[field] = [low, high]
            else:
                opts[field] = options
        assert page[code]["p"] == wanted_p, f"{code}: valores de fábrica distintos"
        assert page[code]["nums"] == nums, f"{code}: rangos distintos"
        assert page[code]["opts"] == opts, f"{code}: opciones distintas"

def test_cada_variable_de_un_evento_queda_en_rango_y_llega_a_la_regla_del_probador():
    """Cada campo que la cocina deja cambiar en un elemento de VPA, Williams o SMC entra a la regla del probador con su
    nombre y dentro del rango de clean_rule; una opción desconocida vuelve a la de fábrica, y un sí o no llega como tal."""
    facts = kitchen.Facts("TEST", 60, walk(700))
    seen = 0
    for code in kitchen.EVENT_CODES:
        if code in kitchen.OF_CODES:
            continue
        for rule_key, field, default, low, high, options in kitchen.event_fields(code):
            wild = {field: "nada" if options else 1e9}
            block = kitchen.clean_block({"uid": "x", "id": code, "p": wild}, "step")
            assert block["p"][field] == (default if options else high), f"{code}.{field} fuera de rango"
            other = options[1] if options else (low if default != low else high)
            block = kitchen.clean_block({"uid": "x", "id": code, "p": {field: other}}, "step")
            assert block["p"][field] == other
            asked = {}
            real = facts.family
            facts.family = lambda name, extra=None: (asked.update(extra or {}), real(name, extra))[1]
            facts.events_of(code, block["p"])
            facts.family = real
            want = (other == "si") if options in (kitchen.YES_NO, kitchen.NO_YES) else int(other) if options and all(str(o).isdigit() for o in options) else other
            assert asked[rule_key][field] == want, f"{code}.{field} no llegó a la regla"
            # Y la regla que arma el probador lo conserva: el rango de la cocina es el suyo
            rule = facts.rule((code,), {rule_key: {field: want}})
            assert rule[rule_key][field] == want, f"{code}.{field}: el probador lo cambia"
            seen += 1
    assert seen >= 40
    assert not list(kitchen.event_fields("WA"))   # El AO de tres barras no tiene nada que cambiar


def test_una_variable_cambia_lo_que_detecta_el_bloque():
    bars = walk(1500)
    facts = kitchen.Facts("TEST", 60, bars)
    count = lambda code, **p: len(facts.events_of(code, kitchen.clean_block({"uid": "x", "id": code, "p": p}, "step")["p"]))
    # El medidor VPA cruza su umbral más veces con un umbral bajo que con uno alto
    assert count("QE", meter=0.3) > count("QE", meter=2.5)
    # Un elemento del lector cuenta desde un grado: con el grado al máximo quedan menos
    assert count("QA", fire=0.1) >= count("QA", fire=1.0) and count("QV", fire=0.1) > count("QV", fire=1.0)
    # La estructura interna rompe más veces que la mayor, y pedir solo los cambios de carácter deja menos
    assert count("BS", scope="internal") > count("BS", scope="swing")
    assert count("BS", scope="internal", **{"break": "choch"}) < count("BS", scope="internal")
    # Los iguales: con más tolerancia hay más barridos; sin pedir el cierre de vuelta, al menos los mismos
    assert count("EQ", eqThreshold=1.5) > count("EQ", eqThreshold=0.02)
    assert count("EQ", reclaim="no") >= count("EQ", reclaim="si")
    # La barra divergente sin pedir el AO en contra sale al menos tantas veces
    assert count("WD", requireAo="no") >= count("WD", requireAo="si")


def test_las_variables_de_patrones_cajas_respuesta_y_canal_cambian_lo_que_detectan():
    """28/11: patrones de vela, cambio de carácter, cajas, Volumen de Respuesta y canal gaussiano, con sus campos."""
    bars = walk(3000)
    facts = kitchen.Facts("TEST", 60, bars)
    count = lambda code, **p: len(facts.events_of(code, kitchen.clean_block({"uid": "x", "id": code, "p": p}, "step")["p"]))
    # Un patrón sin pedir tamaño ni swing sale al menos tantas veces; sin tendencia previa, también
    for code in ("HM", "EN", "DJ"):
        assert count(code, minPart=0, swingBefore=0, swingAfter=0) >= count(code)
        assert count(code, trend="no") >= count(code)
    assert count("HM", minPart=0, swingBefore=0, swingAfter=0, wick=0.5) > count("HM", minPart=0, swingBefore=0, swingAfter=0, wick=6)
    # El cambio de carácter: con swings de más velas hay menos
    assert count("CC", swing=2) > count("CC", swing=12)
    # La flecha del Volumen de Respuesta: con más volumen pedido quedan menos, y «como sea» da al menos las de «a favor»
    assert count("RF", spike=1.2, arrow="any") > count("RF", spike=6, arrow="any")
    assert count("RF", arrow="any") >= count("RF", arrow="with")
    # El canal gaussiano: sin pedir el canal a favor, al menos las mismas; otro periodo es otro canal
    assert count("GC", trend="no") >= count("GC", trend="si")
    asked = {}
    real = facts.family
    facts.family = lambda name, extra=None: (asked.update(extra or {}), real(name, extra))[1]
    facts.events_of("GC", {"period": 50, "poles": 2, "mult": 2.0, "trend": "no"})
    assert asked["gc"] == {"period": 50, "poles": 2, "mult": 2.0, "trend": False}
    # Las cajas: 0 es «de cualquier alto» (la regla lo lleva como sin tope), y un tope deja a lo sumo las mismas
    facts.events_of("BX", {"maxHeight": 0})
    assert facts.rule(("BX",), {"bx": asked["bx"]})["bx"]["maxHeight"] is None
    facts.family = real
    assert count("BX", maxHeight=1.0) <= count("BX", maxHeight=0)
    assert count("BE", share=0.4, maxBody=0, rejection=0) >= count("BE")
    # El filtro de volumen del patrón: 0 es sin filtro (la regla lo lleva como None), y pedir volumen deja a lo sumo los mismos
    loose = dict(minPart=0, swingBefore=0, swingAfter=0)
    facts.family = lambda name, extra=None: (asked.update(extra or {}), real(name, extra))[1]
    facts.events_of("EN", {"minZ": 0})
    assert asked["pat"]["minZ"] is None
    facts.events_of("EN", {"minZ": 1.5})
    assert asked["pat"]["minZ"] == 1.5
    # El borde de caja con patrón de rechazo: viene apagado, y pedirlo deja a lo sumo los mismos
    facts.events_of("BE", {})
    assert asked["be"]["pattern"] is False and "pattern" not in facts.rule(("BE",), {"be": asked["be"]})["be"]
    facts.events_of("BE", {"pattern": "si"})
    assert asked["be"]["pattern"] is True and facts.rule(("BE",), {"be": asked["be"]})["be"]["pattern"] is True
    facts.family = real
    for code in ("HM", "EN", "DJ"):
        assert count(code, minZ=2, **loose) <= count(code, **loose)
    assert count("EN", minZ=2, **loose) < count("EN", **loose)
    assert count("BE", share=0.4, maxBody=0, rejection=0, pattern="si") <= count("BE", share=0.4, maxBody=0, rejection=0)


def test_un_campo_de_fabrica_deja_mandar_al_ajuste_del_modal_y_uno_cambiado_manda():
    facts = kitchen.Facts("TEST", 60, walk(700))
    facts.session = kitchen.clean_session({"vpa": {"meter": 2.0, "decay": 0.5}})
    asked = {}
    real = facts.family
    facts.family = lambda name, extra=None: (asked.update(extra or {}), real(name, extra))[1]
    facts.events_of("QE", {"meter": 1.0, "decay": 0.75})          # Los dos de fábrica: valen los del modal
    assert (asked["vpa"]["meter"], asked["vpa"]["decay"]) == (2.0, 0.5)
    facts.events_of("QE", {"meter": 0.4, "decay": 0.75})          # El umbral cambiado en el bloque manda; la memoria, la del modal
    assert (asked["vpa"]["meter"], asked["vpa"]["decay"]) == (0.4, 0.5)
    facts.family = real


def test_un_elemento_of_con_sus_variables_tiene_su_propia_deteccion(flow):
    """Cada juego de valores de un Elemento OF es otra detección sobre los trades: en su propio libro, en segundo plano,
    con su propio estado. Dos bloques con los valores de fábrica, o con los mismos, comparten una."""
    assert kitchen.Facts.flow_params("ST", {"vol": 3.5, "target": 9, "min": 5}) == ("ST", (("min", 5), ("vol", 3.5)))   # El ST no tiene `target`
    assert kitchen.Facts.flow_params("EX", {"target": 8}) == ("EX", (("target", 0.08),))
    assert kitchen.Facts.flow_params("RL", {"absorb": 25, "cell": 2, "target": 9}) == ("RL", (("absorb", 25), ("cell", 0.02)))
    assert kitchen.Facts.flow_params("OP", {"margin": 0.5, "bars": 5}) == ("OP", (("margin", 0.5),))    # Lo que sigue de fábrica no viaja
    assert kitchen.Facts.flow_params("GR", {"usd": 2e6}) == ("GR", (("usd", 2e6),))
    assert kitchen.Facts.flow_params("ST", {"vol": 2, "min": 3}) == kitchen.OF_FACTORY                  # Todo de fábrica: la detección de siempre
    assert kitchen.Facts.flow_params("VA", {"vol": 9, "target": 9, "absorb": 9}) == kitchen.OF_FACTORY   # La VA no tiene variables
    block = kitchen.clean_block({"uid": "x", "id": "RL", "p": {"cell": 99, "absorb": 0}}, "step")
    assert (block["p"]["cell"], block["p"]["absorb"]) == (30.0, 1)
    bars = walk(400, ms=MS)
    doc = {"side": "both", "gat": [{"mode": "any", "blocks": [{"uid": "a", "id": "ST"}, {"uid": "b", "id": "ST", "p": {"vol": 3.5}},
                                                              {"uid": "c", "id": "ST", "p": {"vol": 3.5, "dir": "contra"}}]}]}
    first = kitchen.evaluate("FLOW", 60, rows(bars), doc, view=200)
    assert first["success"]
    result = ask("FLOW", 60, rows(bars), doc, view=200)
    # Dos detecciones: la de fábrica y la del bloque, que lleva lo suyo como valores propios de su elemento
    assert flow.params == {(0.05, 2.0, 10, ()), (0.05, 2.0, 10, (("ST", (("vol", 3.5),)),))}
    assert all("pending" not in result["blocks"][uid] for uid in "abc")
    assert result["blocks"]["a"]["count"] == result["blocks"]["b"]["count"] > 0   # El almacén de mentira no mira el filtro
    # Mientras su detección no llega, ese bloque lo dice y los demás ya cuentan
    import threading
    flow.hold = threading.Event()
    slow = {"side": "both", "gat": [{"mode": "any", "blocks": [{"uid": "a", "id": "ST"}, {"uid": "d", "id": "ST", "p": {"vol": 5}}]}]}
    waiting = kitchen.evaluate("FLOW", 60, rows(bars), slow, view=200)
    assert waiting["pending"] and waiting["blocks"]["d"].get("pending") == "loading" and "pending" not in waiting["blocks"]["a"]
    assert waiting["blocks"]["a"]["count"] > 0
    flow.hold.set()
    done = ask("FLOW", 60, rows(bars), slow, view=200)
    assert "pending" not in done["blocks"]["d"] and done["blocks"]["d"]["count"] > 0


# ==================== Lo que calcula el gráfico, con los ajustes de la sesión (27/11) ====================

def test_una_linea_del_grafico_sirve_como_cualquier_linea():
    """El VWAP que manda la página (un valor por vela cerrada) se usa en «cierra de un lado», «lejos», «cruza» y «rebota»."""
    bars = walk(600)
    closes = [b["c"] for b in bars]
    line = [c * 0.99 for c in closes[-300:]]          # Siempre por debajo del cierre: el precio está encima
    doc = {"side": "long", "ctx": [{"uid": "a", "id": "side", "p": {"line": "p:vwap"}}], "gat": []}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300, page={"lines": {"vwap": line}})
    assert result["success"] and result["blocks"]["a"]["count"] == 300
    assert result["lines"]["p:vwap"][0] == pytest.approx(line[0])
    # Sin la línea en el pedido, el bloque no se cumple nunca
    empty = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300)
    assert empty["blocks"]["a"]["count"] == 0
    # Y otra línea da otro resultado con las mismas velas: los cálculos no se mezclan
    above = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300, page={"lines": {"vwap": [c * 1.01 for c in closes[-300:]]}})
    assert above["blocks"]["a"]["count"] == 0


def test_una_linea_del_grafico_solo_cuenta_donde_la_pagina_la_mando():
    bars = walk(600)
    line = [b["c"] * 0.99 for b in bars[-100:]]
    doc = {"side": "long", "ctx": [{"uid": "a", "id": "side", "p": {"line": "p:vwap"}}], "gat": []}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300, page={"lines": {"vwap": line}})
    assert result["blocks"]["a"]["count"] == 100 and result["blocks"]["a"]["runs"] == [[200, 299]]


def test_una_serie_de_un_panel_sube_o_esta_sobre_cero():
    bars = walk(400)
    series = [float(i) for i in range(-100, 100)]     # Sube siempre; pasa de negativa a positiva en la mitad
    doc = {"side": "long", "ctx": [{"uid": "up", "id": "psube", "p": {"s": "oi", "n": 5}}, {"uid": "pos", "id": "ppos", "p": {"s": "oi"}}], "gat": []}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=200, page={"nums": {"oi": series}})
    assert result["blocks"]["up"]["count"] == 195      # Las 5 primeras no tienen con qué comparar
    assert result["blocks"]["pos"]["count"] == 99      # De 1 a 99
    short = kitchen.evaluate("TEST", 60, rows(bars), {**doc, "side": "short"}, view=200, page={"nums": {"oi": series}})
    assert short["blocks"]["up"]["count"] == 0 and short["blocks"]["pos"]["count"] == 100


def test_una_marca_del_grafico_es_un_evento_en_la_vela_con_que_se_conoce():
    bars = walk(400)
    marks = [[bars[-50]["t"], 1], [bars[-20]["t"], -1], [bars[-10]["t"], 0], [123, 1]]
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "m", "id": "pmark", "p": {"s": "swing"}}]}]}
    result = kitchen.evaluate("TEST", 60, rows(bars), doc, view=200, pick=bars[-50]["t"], page={"marks": {"swing": marks}})
    assert result["blocks"]["m"]["runs"] == [[150, 150], [190, 190]]     # La alcista y la que no tiene lado
    assert any(e["id"] == "pmark" and e["p"] == {"s": "swing"} and e["d"] == 1 for e in result["candle"]["events"])


def test_la_vela_elegida_lista_lo_que_manda_la_pagina():
    bars = walk(400)
    page = {"lines": {"vwap": [b["c"] - 5 * (b["h"] - b["l"]) - 50 for b in bars[-100:]]}, "nums": {"oi": [float(i) for i in range(100)], "delta": [float(i) for i in range(-50, 50)]}}
    result = kitchen.evaluate("TEST", 60, rows(bars), {}, view=200, pick=bars[-3]["t"], page=page)
    states = result["candle"]["states"]
    assert any(s["id"] == "side" and s["p"]["line"] == "p:vwap" and s["d"] == 1 for s in states)
    assert any(s["id"] == "psube" and s["p"]["s"] == "oi" and s["d"] == 1 for s in states)
    # «Sobre cero» solo se ofrece en una serie que cambia de signo: el interés abierto siempre es positivo
    assert any(s["id"] == "ppos" and s["p"]["s"] == "delta" for s in states)
    assert not any(s["id"] == "ppos" and s["p"]["s"] == "oi" for s in states)


def test_un_bloque_del_grafico_sin_clave_valida_no_entra():
    assert kitchen.clean_block({"uid": "a", "id": "psube", "p": {"s": "OI; drop"}}, "ctx") is None
    assert kitchen.clean_block({"uid": "a", "id": "pmark", "p": {}}, "step") is None
    assert kitchen.clean_line("p:vwap_u1", "e50") == "p:vwap_u1" and kitchen.clean_line("p:../x", "e50") == "e50"


def test_un_nivel_de_un_indicador_es_una_zona_fija_como_un_dibujo():
    """Lo que se elige con un clic en el gráfico (una zona de liquidaciones, un POC, un borde de FVG) entra como franja
    fija: cuenta desde que se suma y no termina. Y se ordena con las zonas del motor en la vela elegida."""
    bars = walk(400)
    price = bars[-5]["c"]
    offers = kitchen.clean_offers([{"ref": "liq|1", "kind": "ind", "lo": price * 0.999, "hi": price * 1.001}])
    assert offers and offers[0]["kind"] == "ind"
    result = kitchen.evaluate("TEST", 60, rows(bars), {}, view=200, pick=bars[-5]["t"], pick_price=price, offers=offers)
    assert any(z.get("ref") == "liq|1" and z["under"] for z in result["candle"]["zones"])
    pick = kitchen.clean_pick({"uid": "z", "type": "one", "kind": "ind", "lo": price * 0.999, "hi": price * 1.001, "from": bars[-30]["t"]})
    assert pick is not None
    doc = {"zone": {"picks": [pick], "rel": "in"}, "gat": [{"blocks": [{"uid": "t", "id": "ztoca"}]}]}
    out = kitchen.evaluate("TEST", 60, rows(bars), doc, view=200)
    assert out["zone"]["picks"]["z"]["count"] == 1 and out["zone"]["picks"]["z"]["open"]


def test_los_tres_modos_del_interes_abierto_cada_uno_a_su_manera():
    """El histograma, con un umbral frente a lo típico; el flow, cuando cruza el cero o gira (pasa un máximo y empieza a
    bajar, o un mínimo y empieza a subir). El acumulado va con «sube o baja en N velas»."""
    bars = walk(500)
    hist = [1.0 if i % 2 else -1.0 for i in range(200)]
    hist[150], hist[170] = 9.0, -9.0                       # Dos valores muy grandes, uno de cada signo
    flow = [float(abs((i % 40) - 20) - 10) for i in range(200)]   # Dientes de sierra entre −10 y 10
    doc = {"side": "long", "gat": [{"mode": "any", "blocks": [
        {"uid": "big", "id": "pgrande", "p": {"s": "oi_hist", "k": 3}},
        {"uid": "cross", "id": "pcruza", "p": {"s": "oi_flow"}},
        {"uid": "turn", "id": "pgiro", "p": {"s": "oi_flow"}}]}]}
    page = {"nums": {"oi_hist": hist, "oi_flow": flow}}
    up = kitchen.evaluate("TEST", 60, rows(bars), doc, view=200, page=page)["blocks"]
    assert up["big"]["runs"] == [[150, 150]]               # Solo la subida grande: es un largo y va a favor
    assert up["turn"]["runs"] == [[21, 21], [61, 61], [101, 101], [141, 141], [181, 181]]   # Tras cada mínimo
    assert up["cross"]["count"] == 5                       # Cada vez que pasa de negativo a positivo
    down = kitchen.evaluate("TEST", 60, rows(bars), {**doc, "side": "short"}, view=200, page=page)["blocks"]
    assert down["big"]["runs"] == [[170, 170]]
    assert down["turn"]["runs"] == [[41, 41], [81, 81], [121, 121], [161, 161]]     # Tras cada máximo
    # Lo típico sale de las velas anteriores: un valor grande no cambia lo que se dijo antes de él
    longer = kitchen.evaluate("TEST", 60, rows(bars), doc, view=200, page={"nums": {"oi_hist": hist[:160] + [50.0] * 40, "oi_flow": flow}})["blocks"]
    assert longer["big"]["runs"][0] == [150, 150]


def test_el_volumen_es_una_serie_del_motor_con_su_umbral_y_su_ventana():
    """El volumen (27/11) no viene de la página: el motor lo tiene. Una vela con `k` veces lo típico de las `w`
    anteriores, de cualquier color o del color pedido; y el promedio de N velas contra las N anteriores, que no depende
    del lado del trade."""
    bars = walk(500)
    for b in bars:
        b["vol"] = 10.0
    for i in range(420, 440):
        bars[i]["vol"] = 10.0 + (i - 419) * 2.0             # Crece 20 velas seguidas
    bars[460]["vol"] = 80.0
    bars[460]["o"], bars[460]["c"] = bars[460]["l"], bars[460]["h"]   # Alcista
    block = lambda uid, bid, p: {"uid": uid, "id": bid, "p": {"s": "vol", **p}}
    doc = {"side": "short", "ctx": [block("crece", "psube", {"n": 5, "how": "avg", "dir": "up"}),
                                    block("seguidas", "psube", {"n": 4, "how": "steps", "dir": "up"}),
                                    block("mucho", "psube", {"n": 5, "how": "avg", "dir": "up", "min": 50, "unit": "pct"})],
           "gat": [{"mode": "any", "blocks": [block("big", "pgrande", {"k": 5, "dir": "any"}),
                                              block("verde", "pgrande", {"k": 5, "dir": "up"}),
                                              block("roja", "pgrande", {"k": 5, "dir": "down"}),
                                              block("corta", "pgrande", {"k": 5, "w": 20, "dir": "any"})]}]}
    out = kitchen.evaluate("TEST", 60, rows(bars), doc, view=500)["blocks"]
    assert [460, 460] in out["big"]["runs"] and [460, 460] in out["verde"]["runs"] and [460, 460] not in out["roja"]["runs"]
    assert [460, 460] in out["corta"]["runs"]
    assert any(a <= 430 <= b for a, b in out["crece"]["runs"])
    assert [423, 439] in out["seguidas"]["runs"]            # Desde la 4.ª subida seguida hasta la última
    assert 0 < out["mucho"]["count"] < out["crece"]["count"]   # El mínimo quita las subidas chicas
    # No depende del lado: en un largo dice lo mismo, y sin la página
    again = kitchen.evaluate("TEST", 60, rows(bars), {**doc, "side": "long"}, view=500)["blocks"]
    assert again["crece"]["runs"] == out["crece"]["runs"] and again["verde"]["runs"] == out["verde"]["runs"]
    assert not kitchen.uses_page(kitchen.clean_block(block("a", "psube", {}), "ctx"))
    # Y sin futuro: lo dicho con 470 velas no cambia con 500
    short = kitchen.evaluate("TEST", 60, rows(bars[:470]), doc, view=470)["blocks"]
    assert short["big"]["runs"] == [r for r in out["big"]["runs"] if r[1] < 470]


def test_una_serie_sube_con_un_minimo_y_el_delta_con_su_peso():
    """«Sube en N velas» deja pedir cuánto: en veces el cambio típico o en % del valor de partida. Sin mínimo queda
    como antes. Un valor desconocido de `how` o `unit` vuelve al de fábrica."""
    bars = walk(400)
    oi = [1000.0 + (i % 7) for i in range(300)]
    oi[250:] = [1000.0 + (i - 249) * 30 for i in range(250, 300)]      # Desde la 250 sube 3 % por vela
    doc = {"side": "long", "ctx": [{"uid": "a", "id": "psube", "p": {"s": "oi", "n": 5}},
                                   {"uid": "x", "id": "psube", "p": {"s": "oi", "n": 5, "min": 3, "unit": "x"}},
                                   {"uid": "p", "id": "psube", "p": {"s": "oi", "n": 5, "min": 5, "unit": "pct"}}], "gat": []}
    out = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300, page={"nums": {"oi": oi}})["blocks"]
    assert out["a"]["count"] > out["x"]["count"] > 0 and out["a"]["count"] > out["p"]["count"] > 0
    assert all(a >= 250 for a, _ in out["p"]["runs"])
    clean = kitchen.clean_block({"id": "psube", "p": {"s": "oi", "how": "raro", "unit": "kg", "min": -4}}, "ctx")["p"]
    assert clean["how"] == "ends" and clean["unit"] == "x" and clean["min"] == 0.0
    assert kitchen.clean_block({"id": "side", "p": {"dir": "up"}}, "ctx")["p"]["dir"] == "favor"   # El sentido fijo es solo de las series


def test_las_casillas_de_la_tabla_de_la_vela_son_series_con_umbral(flow):
    """La tabla de la vela de Elementos OF (27/11): delta, Δ/Vol, Máx Δ, Mín Δ y acumulado salen del almacén de trades
    y cada una acepta un umbral: al menos, o no más de, tal cual o en % del volumen. Sin almacén no cuentan."""
    bars = walk(400)
    block = lambda uid, p: {"uid": uid, "id": "pumbral", "p": p}
    doc = {"side": "long", "gat": [], "ctx": [
        block("dv", {"s": "of_dvol", "op": "ge", "u": 4, "unit": "abs", "dir": "up"}),
        block("max", {"s": "of_maxd", "op": "ge", "u": 5, "unit": "vol", "dir": "up"}),
        block("min", {"s": "of_mind", "op": "le", "u": 1, "unit": "vol"}),
        block("favor", {"s": "of_delta", "op": "ge", "u": 3, "unit": "abs"})]}
    out = ask("FLOW", 60, rows(bars), doc, view=300)
    times = out["times"]
    hit = lambda uid: {times[i] for a, z in out["blocks"][uid]["runs"] for i in range(a, z + 1)}
    delta = FakeFlow.delta
    assert hit("dv") == {t for t in times if delta(t) >= 4}                  # Volumen 100: el Δ/Vol en % es el delta
    assert hit("max") == {t for t in times if max(0.0, delta(t)) + 1 >= 5}
    assert hit("min") == {t for t in times if abs(min(0.0, delta(t)) - 1) <= 1}   # El Mín Δ casi no se movió
    assert hit("favor") == {t for t in times if delta(t) >= 3}               # A favor de un largo: positivo
    short = ask("FLOW", 60, rows(bars), {**doc, "side": "short"}, view=300)
    assert {times[i] for a, z in short["blocks"]["favor"]["runs"] for i in range(a, z + 1)} == {t for t in times if delta(t) <= -3}
    # La tarjeta de la vela ofrece sus casillas con el umbral que cumple justo
    i = next(k for k, t in enumerate(times) if delta(t) == 5)
    states = ask("FLOW", 60, rows(bars), doc, view=300, pick=times[i])["candle"]["states"]
    offered = {s["p"]["s"]: s["p"] for s in states if s["id"] == "pumbral"}
    assert offered["of_dvol"]["u"] == 5.0 and offered["of_maxd"]["u"] == 6.0 and offered["of_mind"]["dir"] == "down"
    # Sin almacén de trades no cuentan, y no rompen nada
    none = kitchen.evaluate("TEST", 60, rows(bars), doc, view=300)
    assert all(none["blocks"][uid]["count"] == 0 for uid in ("dv", "max", "min", "favor"))


def test_los_detectores_calculan_con_los_ajustes_de_la_sesion():
    """Los ajustes del modal de cada indicador llegan al motor (27/11): cambian lo que cuenta, y sin ellos, o con los
    de fábrica, todo queda como antes. Dos ajustes distintos no se mezclan en lo guardado."""
    bars = walk(900)
    doc = {"side": "long", "zone": {"picks": [{"kind": "sr", "mode": "type"}]},
           "gat": [{"mode": "any", "blocks": [{"uid": code, "id": code} for code in ("EQ", "WD", "QA")]}]}
    def count(settings=None):
        out = kitchen.evaluate("TEST", 60, rows(bars), doc, view=600, settings=settings)
        return {**{uid: block["count"] for uid, block in out["blocks"].items()}, "zone": json.dumps(out.get("zone"), sort_keys=True)}
    base = count()
    assert count({}) == base and count({"sr": {"bars": 5, "cluster": 0.3}}) == base
    # Desde el motor 10 (galería 3) el barrido de iguales pide iguales recientes y el giro: en estas velas sale con
    # iguales más cortos y una tolerancia más ancha. Con los sabios de los motores 12 a 14 (la cauchera, la boca abierta, el
    # swing y la tendencia) estas velas no dan barras divergentes: se apagan para que el ajuste se note
    for name, settings, moves in (("smc", {"eqLength": 2, "eqThreshold": 1.0}, "EQ"), ("wise", {"requireAo": False, "lookback": 3, "firstSwing": False, "minTrendBars": 0, "minDistAtr": 0,
                                            "openMouth": False, "minWick": 0, "minAngle": 0}, "WD"),
                                  ("vpa", {"legAtr": 4, "fire": 0.8}, "QA"), ("sr", {"bars": 12, "cluster": 1.5}, "zone")):
        moved = count({name: settings})
        assert moved[moves] != base[moves], name                                  # Cada familia toma los suyos
        assert all(moved[key] == base[key] for key in base if key != moves), name  # Y no toca a las demás
    assert count() == base                                          # Lo de fábrica no quedó contaminado
    clean = kitchen.clean_session({"smc": {"internal": 9, "x": [1]}, "otra": {"a": 1}, "sr": {"bars": 99, "cluster": "x"}})
    assert clean["smc"] == {"internal": 9} and "otra" not in clean and clean["sr"] == {"bars": 15, "cluster": 0.3}


# ==================== Cómo va ahora (la central en vivo de la suite, 28/11) ====================

def live_doc():
    """Contexto, dos pasos con plazo y largos y cortos: lo que mira el estado en vivo."""
    return {"side": "both", "ctx": [{"uid": "c", "id": "side", "p": {"line": "e50"}}],
            "gat": [{"blocks": [{"uid": "a", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "any"}}], "win": 3},
                    {"blocks": [{"uid": "b", "id": "cross", "p": {"line": "e20"}}], "win": 3}],
            "links": [{"type": "same", "max": 12}]}


def test_el_estado_vela_a_vela_es_igual_al_calculo_de_una_sola_vez():
    """Sin futuro: lo que la central dice al cierre de cada vela, con las velas de ese momento, es lo mismo que se lee
    en esa vela con todas las velas ya conocidas. Y las señales anotadas vela a vela son las de la corrida entera."""
    bars = walk(700, seed=11)
    doc = kitchen.clean_doc(live_doc())
    full = kitchen.Facts("TEST", 60, bars)
    whole = {sd: full.side(doc, sd) for sd in (1, -1)}
    seen, stages = set(), set()
    for end in range(560, 701):
        out = kitchen.status("TEST", 60, rows(bars[:end]), live_doc(), back=5)
        assert out["success"] and out["t"] == bars[end - 1]["t"] and not out["unavailable"]
        for now in out["sides"]:
            blocks = now.pop("blocks")
            assert now == kitchen.side_now(full, doc, whole[now["side"]], end - 1)
            # Cada bloque (02/12, el journal de la suite): hace cuántas velas se cumplió, igual que con todas las velas
            assert blocks == {uid: kitchen._ago(m, end - 1) for uid, m in whole[now["side"]]["shown"].items()}
            assert set(blocks) == {"c", "a", "b"}
            stages.add((now["stepsLive"], now["signal"], now["armed"]))
        for sig in out["signals"]:
            if sig["t"] == bars[end - 1]["t"]:
                seen.add((sig["t"], sig["side"]))
    expected = {(bars[i]["t"], sd) for sd in (1, -1) for i in whole[sd]["signals"] if i >= 559}
    assert seen == expected and expected            # Cada señal sale justo al cerrar su vela, y ninguna de más
    assert {live for live, _, _ in stages} >= {0, 1, 2}   # La prueba pasó por todas las etapas


def test_el_estado_dice_el_paso_vigente_y_las_velas_que_le_quedan():
    facts = stub(200, {"e1": [50], "e2": [54], "s": range(40, 60)})
    doc = doc_of(ctx=["s"], steps=[(["e1"],), (["e2"],)], links=[{"type": "after", "max": 6}])
    side = facts.side(doc, 1)
    before, mid, late, hit = (kitchen.side_now(facts, doc, side, i) for i in (49, 52, 57, 54))
    assert before["stepsLive"] == 0 and before["armed"] and before["context"] == {"has": True, "ok": True, "bars": 10}
    assert mid["stepsLive"] == 1 and mid["steps"][0]["left"] == 4 and mid["near"] and not mid["signal"]
    assert hit["signal"] and hit["stepsLive"] == 2 and hit["rank"] > mid["rank"] > before["rank"]
    assert late["stepsLive"] == 0 and late["steps"][0]["left"] == -1    # El plazo del paso 1 ya venció
    assert kitchen.side_now(facts, doc, side, 70)["context"]["ok"] is False


def test_lo_que_calcula_la_pagina_sale_como_no_disponible_y_no_da_senales():
    bars = walk(400, seed=3)
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "v", "id": "cross", "p": {"line": "p:vwap"}}]}]}
    out = kitchen.status("TEST", 60, rows(bars), doc)
    assert [u["why"] for u in out["unavailable"]] == ["page"] and out["signals"] == []
    series = {"oi": [None] * 400}
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "o", "id": "psube", "p": {"s": "oi", "n": 5}}]}]}
    assert kitchen.status("TEST", 60, rows(bars), doc)["unavailable"][0]["why"] == "page"
    assert kitchen.status("TEST", 60, rows(bars), doc, page={"nums": series})["unavailable"] == []
    # El volumen y las EMA los tiene el motor: no dependen de la página
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "any"}}]}]}
    assert kitchen.status("TEST", 60, rows(bars), doc)["unavailable"] == []


def test_el_order_flow_en_vivo_solo_lo_enciende_quien_lo_pide(monkeypatch):
    calls = []

    def fake(symbol, tf, start, end, known, target, band, vol, live=False, absorb_bars=0, overrides=None):
        calls.append(live)
        return {"bars": [], "events": []}

    monkeypatch.setattr(kitchen.oe, "detect", fake)
    book = kitchen.FlowBook("TEST", 60)
    book._detect(0, 10 * MS)
    monkeypatch.setattr(kitchen, "LIVE", True)
    book._detect(0, 10 * MS)
    assert calls == [False, True]     # App 1 lee solo los días oficiales; la suite, también la nube y el PC


@pytest.mark.skipif(shutil.which("node") is None, reason="sin node")
def test_la_orden_de_una_senal_es_la_misma_en_el_motor_y_en_la_pagina():
    """La semiautomática de la suite arma la orden en el servidor (kitchen.signal_plan) con la cuenta que la cocina hace
    en la página (signalPlan): entrada, stop, objetivo y cantidad, y de dónde salió el stop."""
    rnd = random.Random(21)
    cases = []
    for _ in range(300):
        entry = rnd.choice([0.0123, 1.7, 98.4, 65000.0]) * (1 + rnd.random())
        atr = entry * rnd.choice([0.002, 0.01, 0.05])
        side = rnd.choice([1, -1])
        zone = None if rnd.random() < 0.3 else sorted(entry + side * atr * rnd.uniform(-4, 2) + atr * x for x in (0, rnd.random()))
        candle = None if rnd.random() < 0.1 else {"low": entry - atr * rnd.uniform(-0.5, 2), "high": entry + atr * rnd.uniform(-0.5, 2)}
        swing = rnd.choice([None, [entry - atr * rnd.uniform(0.2, 6), entry + atr * rnd.uniform(0.2, 6)], [None, entry + atr], [entry + atr, None]])
        exit_ = {"stop": rnd.choice(["atr", "candle", "zone", "swing", "otro"]), "atr": rnd.choice([0.1, 1.5, 3, 40]), "buf": rnd.choice([0, 0.1, 5]),
                 "rr": rnd.choice([0.1, 2, 3.5, 60]), "sizeMode": rnd.choice(["risk", "fixed"]), "amount": rnd.choice([0, 10, 250.5])}
        if rnd.random() < 0.7:
            exit_["maxAtr"] = rnd.choice([0, 1, 2.5, 5, 80])
        cases.append({"exit": exit_, "signal": {"side": side, "atr": atr if rnd.random() > 0.05 else None, "zone": zone, "swing": swing}, "candle": candle, "entry": entry,
                      "fee": rnd.choice([0.0, 0.00055])})
    run = subprocess.run(["node", str(HERE / "kitchen_plan.mjs")], input=json.dumps(cases), capture_output=True, text=True, timeout=60, encoding="utf-8")
    assert run.returncode == 0, run.stderr[-600:]
    page = json.loads(run.stdout)
    kinds = set()
    for case, want in zip(cases, page):
        got = kitchen.signal_plan(case["exit"], case["signal"], case["candle"], case["entry"], fee=case["fee"])
        assert got["ok"] == want["ok"], (case, got, want)
        if not got["ok"]:
            continue
        kinds.add((got["from"], bool(got["note"])))
        assert got["side"] == want["side"] and got["from"] == want["from"] and bool(got["note"]) == bool(want["note"]), (case, got, want)
        for key in ("entry", "stop", "target", "risk", "riskAtr", "rr", "quantity"):
            assert got[key] == pytest.approx(want[key], rel=1e-12), (key, case, got, want)
    assert {kind for kind, _ in kinds} == {"atr", "candle", "zone", "swing"} and (("atr", True) in kinds)   # Pasó por cada camino del stop


def test_con_el_vivo_encendido_una_moneda_sin_almacen_oficial_usa_sus_dias_en_vivo(monkeypatch):
    """En la suite (LIVE) una moneda que solo tiene trades grabados en vivo sirve para los bloques de order flow, y se
    dice con cuántos días se calibra. En App 1 (sin LIVE) sigue la condición del probador."""
    days = {"VIVA": 17, "POCA": 2, "NADA": 0}
    monkeypatch.setattr(kitchen.rt, "has_store", lambda symbol: symbol == "OFICIAL")
    monkeypatch.setattr(kitchen, "live_days", lambda symbol: days.get(symbol, 0))
    monkeypatch.setattr(kitchen, "_stores", {})
    assert [kitchen.has_store(s) for s in ("OFICIAL", "VIVA", "POCA", "NADA")] == [True, False, False, False]   # App 1
    monkeypatch.setattr(kitchen, "_stores", {})
    monkeypatch.setattr(kitchen, "LIVE", True)
    assert kitchen.store_info("OFICIAL") == (True, None)        # Con almacén oficial nada cambia
    assert kitchen.store_info("VIVA") == (True, 17)
    assert kitchen.store_info("POCA") == (False, 2)             # Menos de LIVE_MIN_DAYS: todavía no
    assert kitchen.store_info("NADA") == (False, 0)
    # Y el estado en vivo lo dice cuando la estrategia tiene un bloque de order flow
    monkeypatch.setattr(kitchen.oe, "detect", lambda *a, **k: {"bars": [], "events": []})
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "s", "id": "ST", "p": {}}]}]}
    out = kitchen.status("VIVA", 60, rows(walk(300, seed=4)), doc, wait=2.0)
    assert out["flowLiveDays"] == 17
    plain = {"side": "long", "gat": [{"blocks": [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "any"}}]}]}
    assert kitchen.status("VIVA", 60, rows(walk(300, seed=4)), plain)["flowLiveDays"] is None


def test_el_swing_anterior_de_una_senal_es_el_ultimo_confirmado_de_cada_lado_y_no_mira_despues():
    """El stop «en el swing anterior»: el mínimo confirmado más reciente bajo el cierre de la vela de la señal y el
    máximo confirmado más reciente sobre él. Un swing pide 5 velas a cada lado ya cerradas: nada posterior a la señal."""
    price = [100.0] * 60
    for k, value in ((10, 90.0), (20, 112.0), (30, 95.0), (40, 108.0), (48, 93.0)):
        price[k] = value
    bars = [candle(i, 100.0, max(100.5, price[i]), min(99.5, price[i]), 100.0) for i in range(60)]
    facts = kitchen.Facts("TEST", 60, bars)
    assert facts.swing_before(59) == [93.0, 108.0]
    assert facts.swing_before(53) == [93.0, 108.0]            # El mínimo de la vela 48 se confirma al cerrar la 53
    assert facts.swing_before(52) == [95.0, 108.0]            # Antes de eso, todavía es el de la vela 30
    assert facts.swing_before(44) == [95.0, 112.0]            # Y el máximo de la 40 aún no se conoce
    assert facts.swing_before(12) == [None, None]
    # Con más velas después, lo de cada vela no cambia
    more = kitchen.Facts("TEST", 60, bars + [candle(60 + i, 100.0, 130.0, 70.0, 100.0) for i in range(30)])
    assert all(more.swing_before(i) == facts.swing_before(i) for i in range(60))
    # Un swing del lado equivocado del cierre no sirve de stop: se busca el siguiente hacia atrás
    bars[55] = candle(55, 100.0, 100.5, 94.0, 94.0)
    assert kitchen.Facts("TEST", 60, bars).swing_before(55)[0] == 93.0
    # Y cada señal lo trae, en el estado en vivo y en la cocina
    walk_bars = walk(400, seed=9)
    doc = {"side": "both", "gat": [{"blocks": [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "any"}}]}]}
    out = kitchen.status("TEST", 60, rows(walk_bars), doc, back=200)
    ev = kitchen.evaluate("TEST", 60, rows(walk_bars), doc, view=200)
    assert out["signals"] and all(len(s["swing"]) == 2 for s in out["signals"] + ev["signals"])
    lows = [s["swing"][0] for s in out["signals"] if s["swing"][0] is not None]
    assert lows and all(low < s["close"] for s in out["signals"] for low in [s["swing"][0]] if low is not None)
    plan = kitchen.signal_plan({"stop": "swing", "buf": 0.1, "rr": 2, "sizeMode": "risk", "amount": 10},
                               {"side": 1, "atr": 2.0, "swing": [95.0, 108.0]}, None, 100.0)
    assert plan["from"] == "swing" and plan["stop"] == pytest.approx(94.8) and plan["target"] == pytest.approx(110.4)
    short = kitchen.signal_plan({"stop": "swing", "buf": 0.0}, {"side": -1, "atr": 2.0, "swing": [95.0, 108.0]}, None, 100.0)
    assert short["from"] == "swing" and short["stop"] == 108.0
    none = kitchen.signal_plan({"stop": "swing"}, {"side": 1, "atr": 2.0, "swing": [None, 108.0]}, None, 100.0)
    assert none["from"] == "atr" and "swing" in none["note"] and none["stop"] == pytest.approx(97.0)


def test_el_stop_en_el_swing_o_en_la_zona_tiene_tope_en_atr():
    """02/12, pedido del usuario tras la tanda 2: un corto de T08 entró con el stop en el swing a 9 % del precio y quedó
    abierto semanas. Más lejos que `maxAtr` ATR de la entrada (5 de fábrica; 0 = sin tope), el stop va en ATR."""
    far = {"side": -1, "atr": 2.0, "swing": [95.0, 116.0], "zone": [110.0, 116.0]}
    for stop in ("swing", "zone"):
        plan = kitchen.signal_plan({"stop": stop, "buf": 0.0, "atr": 1.5}, far, None, 100.0)   # 16 = 8 ATR > 5
        assert plan["from"] == "atr" and "5 ATR" in plan["note"] and plan["stop"] == pytest.approx(103.0)
        loose = kitchen.signal_plan({"stop": stop, "buf": 0.0, "maxAtr": 10}, far, None, 100.0)
        assert loose["from"] == stop and loose["stop"] == 116.0
        free = kitchen.signal_plan({"stop": stop, "buf": 0.0, "maxAtr": 0}, far, None, 100.0)
        assert free["from"] == stop and free["stop"] == 116.0
    # Las salidas sin ese stop conservan su huella: no traen maxAtr
    assert "maxAtr" not in kitchen.clean_exit({"stop": "atr", "maxAtr": 3}) and "maxAtr" not in kitchen.clean_exit({"stop": "candle"})
    assert kitchen.clean_exit({"stop": "swing"})["maxAtr"] == 5.0 and kitchen.clean_exit({"stop": "zone", "maxAtr": 99})["maxAtr"] == 50.0


def test_salir_de_la_zona_es_una_condicion_de_la_capa_estuvo_en_ella_y_cierra_fuera():
    """«Sale de la zona» (28/11, pedido del usuario): alguna de las velas anteriores, dentro del plazo, tocó la zona, y
    esta cierra fuera de ella por el lado pedido. Vale vela tras vela mientras dure el plazo: no es un gatillo. Nada
    mira a la derecha, y una zona sin esa relación queda como antes."""
    bars = flat(80)                                   # Quietas en 100: lejos de la zona de 105 a 106
    bars[40].update(h=105.5, c=105.2)                 # Entra y cierra dentro
    bars[41].update(o=105.2, h=107.5, l=105.1, c=107.0)   # La toca y cierra por encima: la 40 ya había estado en ella
    for i in (42, 43, 44):
        bars[i].update(o=107.0, h=107.3, l=106.8, c=107.0)    # Sigue arriba, sin tocarla
    bars[60].update(h=105.4, c=100.0)                 # La toca y vuelve abajo en la misma vela: es un rechazo, no una salida
    bars[61].update(c=99.9)                           # La siguiente cierra abajo: salió hacia abajo
    area = kitchen.clean_pick({"uid": "a", "type": "one", "kind": "draw", "lo": 105.0, "hi": 106.0, "from": 0, "way": 0})
    facts = kitchen.Facts("TEST", 60, bars)
    plain = kitchen.clean_zone({"picks": [area], "rel": "in"})
    assert "outDir" not in plain and "outBars" not in plain                       # Sin «sale», la zona no cambia
    out = lambda **more: facts.zone_layer(kitchen.clean_zone({"picks": [area], "rel": "out", **more}), 1)
    assert kitchen.clean_zone({"picks": [area], "rel": "out", "outBars": 999, "outDir": "raro"})["outBars"] == 50
    assert where(out(outBars=3)["ok"]) == [41, 42, 43, 44, 61, 62, 63]            # Cualquier lado, hasta 3 velas después de la última que la tocó (la 41 y la 60)
    assert where(out(outBars=3, outDir="up")["ok"]) == [41, 42, 43, 44]
    assert where(out(outBars=3, outDir="down")["ok"]) == [61, 62, 63]
    assert where(out(outBars=1)["ok"]) == [41, 42, 61]
    # A favor del trade: hacia arriba en un largo y hacia abajo en un corto
    favor = kitchen.clean_zone({"picks": [area], "rel": "out", "outBars": 3, "outDir": "favor"})
    assert where(facts.zone_layer(favor, 1)["ok"]) == [41, 42, 43, 44] and where(facts.zone_layer(favor, -1)["ok"]) == [61, 62, 63]
    # No mira a la derecha: con las velas cortadas en la 42 da lo mismo hasta ahí
    short = kitchen.Facts("TEST", 60, bars[:43])
    assert where(short.zone_layer(kitchen.clean_zone({"picks": [area], "rel": "out", "outBars": 3}), 1)["ok"]) == [41, 42]
    # Como capa: un paso cualquiera da señal solo donde la zona se cumple, y el estado en vivo lo dice
    doc = {"side": "long", "zone": {"picks": [area], "rel": "out", "outBars": 3, "outDir": "down"},
           "gat": [{"blocks": [{"uid": "g", "id": "pausa", "p": {"n": 2, "atr": 50}}]}]}
    now = kitchen.status("TEST", 60, rows(bars[:63]), doc)["sides"][0]["zone"]
    assert now["rel"] == "out" and now["left"] is True and now["ok"] is True
    assert kitchen.status("TEST", 60, rows(bars[:61]), doc)["sides"][0]["zone"]["left"] is False     # En la 60 la toca, pero antes no estuvo


def test_el_estado_dice_los_precios_de_la_zona_mas_cercana():
    """Los Semáforos de la suite dibujan la franja de la zona junto al precio (29/11): el estado en vivo dice los precios
    de la más cercana, la misma de la que sale la distancia en ATR. Sin zona, o sin ninguna vigente, no dice nada."""
    bars = flat(80)                                   # Quietas en 100
    near = kitchen.clean_pick({"uid": "a", "type": "one", "kind": "draw", "lo": 101.0, "hi": 101.5, "from": 0, "way": 0})
    far = kitchen.clean_pick({"uid": "b", "type": "one", "kind": "draw", "lo": 110.0, "hi": 111.0, "from": 0, "way": 0})
    doc = {"side": "long", "zone": {"picks": [far, near], "rel": "in"},
           "gat": [{"blocks": [{"uid": "g", "id": "pausa", "p": {"n": 2, "atr": 50}}]}]}
    zone = kitchen.status("TEST", 60, rows(bars), doc)["sides"][0]["zone"]
    assert (zone["lo"], zone["hi"]) == (101.0, 101.5)
    assert zone["distAtr"] is not None and zone["distAtr"] > 0
    plain = {"side": "long", "gat": [{"blocks": [{"uid": "g", "id": "pausa", "p": {"n": 2, "atr": 50}}]}]}
    zone = kitchen.status("TEST", 60, rows(bars), plain)["sides"][0]["zone"]
    assert zone["has"] is False and zone["lo"] is None and zone["hi"] is None


def test_el_estado_trae_la_vela_de_ahora_y_el_swing_anterior():
    """«Si se da» en los Semáforos de la suite (29/11): la orden que saldría con una señal ya, con la cuenta de
    `signal_plan`. El estado trae la vela de ahora (su máximo y su mínimo) y el swing anterior a ella, el mismo que
    tendría una señal en esa vela."""
    bars = flat(80)
    bars[60] = {**bars[60], "l": 95.0}                # un swing bajo confirmado (5 velas a cada lado)
    bars[40] = {**bars[40], "h": 104.0}               # y uno alto
    doc = {"side": "long", "gat": [{"blocks": [{"uid": "g", "id": "pausa", "p": {"n": 2, "atr": 50}}]}]}
    out = kitchen.status("TEST", 60, rows(bars), doc)
    assert out["high"] == bars[-1]["h"] and out["low"] == bars[-1]["l"]
    facts = kitchen.facts_for("TEST", 60, kitchen.bars_of(rows(bars)))
    assert out["swing"] == facts.swing_before(facts.n - 1)
    assert out["swing"][0] == 95.0 and out["swing"][1] == 104.0


def test_la_tira_de_cada_vela_es_lo_que_el_estado_decia_en_ella():
    """La tira de los Semáforos de la suite (01/12): cada columna es lo que el estado decía al cierre de esa vela, con las
    velas de ese momento, y la última es la de ahora. Sin pedirla, el estado queda como antes."""
    bars = walk(700, seed=11)
    plain = kitchen.status("TEST", 60, rows(bars), live_doc())
    assert all("trail" not in side for side in plain["sides"])
    out = kitchen.status("TEST", 60, rows(bars), live_doc(), trail=40)
    assert out["signals"] == plain["signals"]
    assert [{k: v for k, v in side.items() if k != "trail"} for side in out["sides"]] == plain["sides"]
    then = {end: {side["side"]: side for side in kitchen.status("TEST", 60, rows(bars[:end]), live_doc())["sides"]} for end in range(661, 701)}
    seen = set()
    for side in out["sides"]:
        tr = side["trail"]
        assert tr["n"] == 40 and tr["t"] == bars[660]["t"] and "times" not in tr and tr["zone"] is None and tr["dist"] is None
        assert [step["need"] for step in tr["steps"]] == [1, 1] and len(tr["ctx"]) == len(tr["sig"]) == len(tr["near"]) == 40
        for k, end in enumerate(range(661, 701)):
            past = then[end][side["side"]]
            assert tr["ctx"][k] == ("1" if past["context"]["ok"] else "0")
            assert tr["sig"][k] == ("1" if past["signal"] else "0") and tr["near"][k] == ("1" if past["near"] else "0")
            for step, was in zip(tr["steps"], past["steps"]):
                assert step["live"][k] == ("1" if was["live"] else "0") and step["have"][k] == str(min(9, was["have"]))
            seen.add((tr["ctx"][k], tr["steps"][0]["live"][k]))
    assert {ctx for ctx, _ in seen} == {"0", "1"} and "1" in {live for _, live in seen}   # Pasó por capas encendidas y apagadas
    assert kitchen.status("TEST", 60, rows(bars), live_doc(), trail=999)["sides"][0]["trail"]["n"] == kitchen.TRAIL_MAX


def test_la_tira_dice_la_zona_y_la_hora_de_cada_vela_si_falta_alguna():
    """En la tira, la zona va como un dígito hexadecimal (1 se cumple, 2 la toca, 4 cerca, 8 salió) con su distancia en
    ATR; sin contexto, su fila no va. Si entre las velas de la tira falta alguna, trae la hora de cada una."""
    bars = flat(80)
    bars[75].update(h=101.2)                          # La vela 75 toca la zona
    near = kitchen.clean_pick({"uid": "a", "type": "one", "kind": "draw", "lo": 101.0, "hi": 101.5, "from": 0, "way": 0})
    doc = {"side": "long", "zone": {"picks": [near], "rel": "in"},
           "gat": [{"blocks": [{"uid": "g", "id": "pausa", "p": {"n": 2, "atr": 50}}]}]}
    tr = kitchen.status("TEST", 60, rows(bars), doc, trail=10)["sides"][0]["trail"]
    assert tr["ctx"] is None and len(tr["zone"]) == len(tr["dist"]) == 10 and "times" not in tr
    for k, end in enumerate(range(71, 81)):
        past = kitchen.status("TEST", 60, rows(bars[:end]), doc)["sides"][0]["zone"]
        flags = int(tr["zone"][k], 16)
        assert (bool(flags & 1), bool(flags & 2), bool(flags & 4), bool(flags & 8)) == (past["ok"], past["touch"], past["near"], past["left"])
        assert tr["dist"][k] == (None if past["distAtr"] is None else round(past["distAtr"], 1))
    assert int(tr["zone"][75 - 70], 16) & 2 and tr["dist"][75 - 70] == 0
    gap = rows(bars[:75] + bars[76:])                  # Falta la vela 75
    tr = kitchen.status("TEST", 60, gap, doc, trail=10)["sides"][0]["trail"]
    assert tr["times"] == [b["t"] for b in (bars[:75] + bars[76:])[-10:]]


def test_salir_de_una_zona_que_termina_al_salir_tambien_cuenta():
    """Un soporte fijo termina con el cierre que lo rompe: esa vela es justo la que sale de la zona hacia abajo, y cuenta,
    con las del plazo que siguen."""
    bars = flat(80)
    bars[40].update(l=94.9, c=95.5, o=96.0, h=96.2)        # Toca el soporte de 95 y cierra encima
    for i in range(41, 80):
        bars[i].update(o=93.0, h=93.2, l=92.8, c=93.0)     # Desde la 41 cierra por debajo: el soporte termina en la 40
    support = kitchen.clean_pick({"uid": "s", "type": "one", "kind": "sr", "lo": 95.0, "hi": 95.0, "from": 0, "way": 1})
    facts = kitchen.Facts("TEST", 60, bars)
    layer = facts.zone_layer(kitchen.clean_zone({"picks": [support], "rel": "out", "outBars": 3, "outDir": "down"}), -1)
    assert layer["picks"]["s"][0]["b"] == 40
    assert where(layer["ok"]) == [41, 42, 43]
    assert where(facts.zone_layer(kitchen.clean_zone({"picks": [support], "rel": "out", "outBars": 3, "outDir": "up"}), -1)["ok"]) == []


def test_el_estado_dice_cuantos_bloques_de_un_paso_estan_juntos():
    """Para que el semáforo se vea avanzar: de un paso sin cumplir, cuántos de sus bloques ya están dentro de sus velas."""
    bars = walk(300)
    doc = kitchen.clean_doc({"side": "long", "gat": [{"mode": "min", "min": 3, "win": 15, "blocks": [{"uid": "a", "id": "VH"}, {"uid": "b", "id": "FV"}, {"uid": "c", "id": "IM"}]}]})
    facts = kitchen.Facts("TEST", 60, bars)
    s = facts.side(doc, 1)
    step = s["steps"][0]
    for i in (120, 200, 299):
        now = kitchen.side_now(facts, doc, s, i)["steps"][0]
        assert (now["need"], now["of"], now["win"]) == (3, 3, 15)
        assert now["have"] == int(step["count"][i]) and 0 <= now["have"] <= 3
        assert now["done"] == bool(step["done"][i]) and (not now["done"] or now["have"] >= 3)


# ==================== Zonas guardadas por moneda y marco (02/12) ====================

def _with_history(monkeypatch, hist, symbol="HIST"):
    monkeypatch.setattr(kitchen, "HISTORY_SOURCE", lambda s, tf: hist if s == symbol else [])
    kitchen._history.clear()


def _layers():
    return [zone_doc({"uid": "z", "type": "kind", "kind": kind, "dir": way}, rel=rel)
            for kind in ("sr", "fvg", "ob") for way in ("favor", "contra") for rel in ("near", "in")]


def test_las_zonas_salen_de_la_historia_y_no_dependen_de_cuantas_velas_trae_el_pedido(monkeypatch):
    """Con la historia de la moneda, un pedido de 700 velas y otro de 1,700 que terminan en la misma vela ven las mismas
    zonas en sus velas comunes, y son las de armarlas con toda la historia hasta esa vela: nada de después."""
    hist = walk(6000, seed=11)
    _with_history(monkeypatch, hist)
    end = 4300
    short = kitchen.Facts("HIST", 60, hist[end - 700:end])
    long = kitchen.Facts("HIST", 60, hist[end - 1700:end])
    ref = kitchen.Facts("REF", 60, hist[:end])          # Toda la historia hasta la última vela del pedido, sin la de después
    plain = kitchen.Facts("REF", 60, hist[end - 700:end])
    for kind in ("sr", "fvg", "ob"):
        assert short._history() is not None
        a = {(z["kind"], z["way"], z["a"] + end - 700, z["lo0"]) for z in short.zones(kind) if z["a"] > 0}
        b = {(z["kind"], z["way"], z["a"] + end - 1700, z["lo0"]) for z in long.zones(kind) if z["a"] + end - 1700 > end - 700}
        c = {(z["kind"], z["way"], z["a"], z["lo0"]) for z in ref.zones(kind) if z["a"] > end - 700}
        assert len(c) > 5 and a == b == c, f"{kind}: las zonas cambian con el largo del pedido o miran a la derecha"
    old = lambda f: sum(1 for k in ("sr", "fvg", "ob") for z in f.zones(k) if z["a"] == 0)
    assert old(short) > old(plain), "Con la historia, el pedido corto tiene que conocer zonas nacidas antes de sus velas"
    for zone in _layers():
        for side in (1, -1):
            x, y = short.zone_layer(zone, side), long.zone_layer(zone, side)
            for field in ("touch", "arrive", "reject"):
                assert np.array_equal(x[field][300:], y[field][1300:]), f"{zone['picks']}: {field} cambia con el largo del pedido"


def test_sin_historia_que_cubra_el_pedido_o_con_otras_velas_se_arman_con_las_del_pedido(monkeypatch):
    hist = walk(3000, seed=12)
    _with_history(monkeypatch, hist[:2500])        # La historia no llega a la última vela (la suite en vivo)
    window = hist[2000:2800]
    late = kitchen.Facts("HIST", 60, window)
    plain = kitchen.Facts("REF", 60, window)
    assert late._history() is None
    for kind in ("sr", "fvg", "ob"):
        assert [(z["a"], z["b"], z["lo0"]) for z in late.zones(kind)] == [(z["a"], z["b"], z["lo0"]) for z in plain.zones(kind)]
    other = [dict(b, c=b["c"] * 1.001) for b in hist]
    _with_history(monkeypatch, other)              # Las mismas horas con otros precios: no son las mismas velas
    assert kitchen.Facts("HIST", 60, window)._history() is None


def test_los_pedidos_cuya_ultima_vela_cae_en_el_mismo_bloque_comparten_el_tramo(monkeypatch):
    hist = walk(9000, seed=13)
    _with_history(monkeypatch, hist)
    a = kitchen.Facts("HIST", 60, hist[3000:4100])._history()[0]
    b = kitchen.Facts("HIST", 60, hist[3500:4900])._history()[0]
    c = kitchen.Facts("HIST", 60, hist[7000:8100])._history()[0]
    assert a is b and a is not c and len(kitchen._history) == 2


# ==================== El perfil de la sesión anterior (03/12) ====================

def test_el_perfil_de_la_sesion_anterior_da_sus_elementos_y_sus_zonas_sin_mirar_el_futuro(monkeypatch):
    """VR, VF, VX y VE salen de vp_sessions con el valor de la sesión anterior, y sus zonas (el área de valor y el POC)
    cuentan en toda la sesión siguiente. Con menos velas, lo de antes del corte es igual. Sin almacén, nada."""
    import vp_sessions
    bars = walk(900, ms=3600000)   # Velas de 1 hora: 37 días

    def fake_sessions(symbol, hours, start, end, rows=50, share=0.7):
        out, length = {}, hours * vp_sessions.HOUR
        s = vp_sessions.session_start(start, hours)
        while s < end:
            inside = [b for b in bars if s <= b["t"] < s + length]
            if inside:
                lo, hi = min(b["l"] for b in inside), max(b["h"] for b in inside)
                out[s] = {"poc": (lo + hi) / 2, "vah": lo + (hi - lo) * 0.8, "val": lo + (hi - lo) * 0.2, "high": hi, "low": lo, "shape": "D"}
            s += length
        return out

    kitchen._VP_LEVELS.clear()
    monkeypatch.setattr(vp_sessions, "sessions", fake_sessions)
    monkeypatch.setattr(kitchen.rt, "has_store", lambda symbol: True)
    full = kitchen.Facts("TEST", 60, bars)
    events = full.family("vps")
    assert sum(len(v) for v in events.values()) > 0
    zones = full.zones("sva")
    assert zones and all(z["way"] == 0 and z["lo"] < z["hi"] for z in zones)
    assert all(z["lo"] == z["hi"] for z in full.zones("spoc"))
    # Cada zona es el valor de la sesión anterior a sus velas
    first = zones[1]
    start = vp_sessions.session_start(bars[first["a"]]["t"], 24)
    prior = fake_sessions("TEST", 24, start - 24 * vp_sessions.HOUR, start - 24 * vp_sessions.HOUR + 1)
    assert first["lo"] == pytest.approx(list(prior.values())[0]["val"])
    kitchen._VP_LEVELS.clear()
    cut = kitchen.Facts("TEST", 60, bars[:600])
    before = cut.family("vps")
    for code in events:
        assert [e for e in events[code] if e[1] < 590] == [e for e in before[code] if e[1] < 590], code
    kitchen._VP_LEVELS.clear()
    monkeypatch.setattr(kitchen.rt, "has_store", lambda symbol: False)
    assert kitchen.Facts("TEST", 60, bars).zones("sva") == []
    doc = kitchen.clean_doc({"side": "long", "gat": [{"blocks": [{"uid": "a", "id": "VR", "p": {}}]}],
                             "zone": {"picks": [{"type": "kind", "kind": "spoc", "dir": "favor"}]}})
    assert kitchen.uses_profile(doc) and doc["zone"]["picks"][0]["dir"] == "any"
