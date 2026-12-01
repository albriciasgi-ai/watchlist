"""
Motor 13 (30/11/2026): lo que decidió el usuario en la tercera revisión de la galería 3 del protocolo de pruebas («sí,
aplícalas», propuestas 15 a 18 de pruebas_backtesting/revision_visual/G3_RESPUESTAS.md).
- La barra divergente a 1.3 ATR o más de las líneas (antes 1) y con la boca del Alligator abierta hacia la tendencia de
  la que viene: los labios más allá de la mandíbula. El 2.º y el 3.º piden este 1.er sabio.
- El 2.º sabio con el AO del otro lado del cero: bajo el cero en un largo, sobre él en un corto; también en la cadena del 3.º.
- El sabio breakout con las tres líneas casi horizontales: en las 12 velas de antes caben en una franja de 1 ATR (de la
  vela anterior a la ruptura).
- El order block: la opción, apagada de fábrica, de esperar a que el precio llegue a la mitad de la zona.
Cada regla se comprueba contra su definición, escrita aparte, en velas al azar; y nada mira el futuro.
Uso: python -m pytest tests/test_motor13.py
"""
import rule_tester as rt
import smc
import williams
from tests.test_motor12 import M13_OFF, breakout_definition, columns, jumpy, spiky
from tests.test_williams_smc import MS, PHASE, rule_of


def pick(out, wise):
    return {(x["index"], x["dir"]) for x in out if x["wise"] == wise}


# ==================== La barra divergente ====================

def test_la_barra_divergente_a_1_3_atr_y_con_la_boca_abierta():
    bars = spiky(3000, seed=3)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    new = [x for x in williams.wise_men(o, h, l, c, s) if x["wise"] == 1]
    old = [x for x in williams.wise_men(o, h, l, c, s, M13_OFF) if x["wise"] == 1]
    assert 0 < len(new) < len(old)
    # La definición, aparte: de las barras del motor 12, las que quedan a 1.3 ATR o más de la línea más cercana y con los
    # labios más allá de la mandíbula, del lado de la tendencia de la que viene la barra
    expected = set()
    for x in old:
        i, d = x["index"], x["dir"]
        jaw, lips, atr = s["jaw"][i], s["lips"][i], s["atr"][i]
        lines = (jaw, s["teeth"][i], lips)
        gap = (min(lines) - h[i]) if d > 0 else (l[i] - max(lines))
        mouth = (jaw - lips) if d > 0 else (lips - jaw)
        if gap >= 1.3 * atr - 1e-12 and mouth > 0:
            expected.add((i, d))
    assert {(x["index"], x["dir"]) for x in new} == expected
    assert all(x["mouth"] > 0 and x["dist"] >= 1.3 for x in new)
    # Cada parte se elige: sin la boca, o con la distancia de antes, quedan más
    no_mouth = [x for x in williams.wise_men(o, h, l, c, s, {"openMouth": False}) if x["wise"] == 1]
    near = [x for x in williams.wise_men(o, h, l, c, s, {"minDistAtr": 1.0}) if x["wise"] == 1]
    assert len(new) < len(no_mouth) and len(new) <= len(near)


def test_la_boca_en_el_evento_del_probador():
    bars = spiky(3000, seed=3)
    found = williams.events(bars, 240, None, ("WD",))
    assert found and all(e["info"]["mouth"] > 0 and e["info"]["dist"] >= 1.3 for e in found)


# ==================== El 2.º sabio ====================

def test_el_segundo_sabio_con_el_ao_del_otro_lado_del_cero():
    bars = spiky(3000, seed=3)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    ao = s["ao"]
    raw = williams.first_second(o, h, l, c, s, {**williams.DEFAULTS, "secondAoSide": False})[1]
    side = williams.first_second(o, h, l, c, s, williams.DEFAULTS)[1]
    # La definición, aparte: las tres barras del AO del mismo color tras una del otro, con la última bajo el cero en un
    # largo y sobre él en un corto
    expected = {(x["index"], x["dir"]) for x in raw if ao[x["index"]] == ao[x["index"]] and ao[x["index"]] * x["dir"] < 0}
    assert 0 < len(side) < len(raw)
    assert {(x["index"], x["dir"]) for x in side} == expected
    for x in side:
        i, d = x["index"], x["dir"]
        assert all(ao[k] * d < 0 for k in (i - 2, i - 1, i)), "si la última está del otro lado, lo están las tres"
    # El de la señal sigue pidiendo un 1.er sabio que vale
    out = williams.wise_men(o, h, l, c, s)
    seconds = pick(out, 2)
    assert seconds and seconds <= expected


def test_el_tercero_pide_el_segundo_con_el_ao_del_otro_lado():
    bars = spiky(3000, seed=3)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    out = williams.wise_men(o, h, l, c, s)
    firsts = [x for x in out if x["wise"] == 1]
    seconds = williams.first_second(o, h, l, c, s, williams.DEFAULTS)[1]
    chain = williams.first_chains(firsts, seconds, h, l, len(h))[1]
    thirds = [x for x in out if x["wise"] == 3]
    assert thirds and all(chain[x["dir"]][x["hit"]] for x in thirds)
    # Sin el AO del otro lado del cero en la cadena, el 3.º tiene tantos o más
    loose = [x for x in williams.wise_men(o, h, l, c, s, {"secondAoSide": False}) if x["wise"] == 3]
    assert len(loose) >= len(thirds)


# ==================== El sabio breakout ====================

def flat_definition(bars, s, n_bars=12, width=1.0):
    """Las líneas casi horizontales, escrito aparte: en las n_bars velas antes de la vela j, entre la más alta y la más
    baja de las tres líneas hay width ATR (de la vela j − 1) o menos."""
    out = set()
    for j in range(n_bars, len(bars)):
        rows = [(s["jaw"][q], s["teeth"][q], s["lips"][q]) for q in range(j - n_bars, j)]
        if any(x != x for row in rows for x in row) or not s["atr"][j - 1] > 0:
            continue
        top, bottom = max(max(row) for row in rows), min(min(row) for row in rows)
        if top - bottom <= width * s["atr"][j - 1]:
            out.add(j)
    return out


def test_el_sabio_breakout_con_las_lineas_casi_horizontales():
    bars = spiky(8000, seed=3)
    o, h, l, c = columns(bars)
    v = [b["vol"] for b in bars]
    s = williams.compute(h, l, c)
    got = williams.breakouts(h, l, c, v, s)
    before = breakout_definition(bars, s)  # El del motor 12
    flat = flat_definition(bars, s)
    assert 0 < len(got) < len(before)
    assert {(x["index"], x["dir"], x["entry"]) for x in got} == {(j, d, p) for j, d, p in before if j in flat}
    for x in got:
        assert x["flat"] <= 1.0
    # Se elige: con más velas o una franja más angosta, menos; sin la franja (0), el del motor 12
    get = lambda cfg: {(x["index"], x["dir"]) for x in williams.breakouts(h, l, c, v, s, cfg)}
    base = get(None)
    assert get({"wbFlatBars": 20}) <= base and get({"wbFlatAtr": 0.6}) <= base
    assert get({"wbFlatAtr": 0}) == {(j, d) for j, d, _ in before}
    for n_bars, width in ((8, 0.8), (20, 1.5)):
        exact = {(j, d) for j, d, _ in before if j in flat_definition(bars, s, n_bars, width)}
        assert get({"wbFlatBars": n_bars, "wbFlatAtr": width}) == exact, (n_bars, width)


def test_el_sabio_breakout_dice_su_franja_y_no_mira_el_futuro():
    bars = spiky(8000, seed=3)
    full = williams.events(bars, 240, None, ("WB",))
    assert full and all(e["info"]["flat"] <= 1.0 and e["info"]["flatBars"] == 12 for e in full)
    cut = bars[:5000]
    part = williams.events(cut, 240, None, ("WB",))
    assert [(e["t"], e["dir"], e["info"]["level"]) for e in part] == \
        [(e["t"], e["dir"], e["info"]["level"]) for e in full if e["t"] <= cut[-1]["t"]]


def test_los_sabios_no_miran_el_futuro():
    bars = spiky(3000, seed=3)
    short = bars[:2200]
    last = short[-1]["t"] + MS
    key = lambda e: (e["code"], e["dir"], e["t"], e["known"], e["lo"], e["hi"])
    a = williams.events(short, 240, None, ("WD", "WA", "WF"), at_hit=True)
    b = williams.events(bars, 240, None, ("WD", "WA", "WF"), at_hit=True)
    assert a and {key(e) for e in a} == {key(e) for e in b if e["known"] <= last}


# ==================== El order block ====================

def test_el_order_block_puede_esperar_a_la_mitad_de_la_zona():
    bars = jumpy(4000, seed=4)
    o, h, l, c = columns(bars)
    index = {b["t"]: i for i, b in enumerate(bars)}
    atr = smc.atr_of(h, l, c, 14)
    cfg = {"swing": 20, "internal": 5, "obWait": 10}
    plain = smc.events(bars, 240, cfg, ("OB",))
    half = smc.events(bars, 240, {**cfg, "obHalf": True}, ("OB",))
    assert half and len(half) < len(plain)
    assert smc.events(bars, 240, {"swing": 20, "internal": 5}, ("OB",)) == smc.events(bars, 240, {"swing": 20, "internal": 5, "obHalf": False}, ("OB",)), \
        "apagada de fábrica"
    r = smc.compute(o, h, l, c, {**smc.DEFAULTS, **cfg})
    by_candle = {(bars[ob["index"]]["t"], ob["dir"], ob["scope"]): ob for ob in r["obs"]}
    seen = set()
    for e in half:
        ob = by_candle[(e["info"]["candle"], e["dir"], e["info"]["scope"])]
        seen.add(id(ob))
        t, d = ob["touched"], ob["dir"]
        impulse = abs(c[t] - o[t]) >= 1.5 * atr[t] and ((c[t] < o[t]) if d > 0 else (c[t] > o[t]))
        # La señal, aparte: desde donde mira el motor 12 (el toque o la vela siguiente a un impulso) y desde que el
        # precio llegó a la mitad, la primera vela que cierra fuera del lado del OB, a lo sumo 10 velas después de donde
        # mira el motor 12, antes de romperse
        start = t + 1 if impulse else t
        reach = next(k for k in range(t, len(bars)) if ((l[k] <= ob["mid"]) if d > 0 else (h[k] >= ob["mid"])))
        assert e["info"]["half"] == bars[reach]["t"]
        end = min(len(bars), start + 11, ob["broken"] if ob["broken"] is not None else len(bars))
        u = next(k for k in range(max(start, reach), end) if ((c[k] > ob["top"]) if d > 0 else (c[k] < ob["bottom"])))
        assert index[e["t"]] == u


# ==================== La regla, su identidad y las corridas que quedan fuera ====================

def test_lo_del_motor_13_solo_entra_a_la_regla_si_no_es_de_fabrica():
    plain = rule_of(("WD", "WA", "WF", "WB"))
    assert not {"minDistAtr", "openMouth", "secondAoSide", "wbFlatBars", "wbFlatAtr"} & set(plain["wise"]), "de fábrica no se escribe"
    assert rule_of(("WD",), wise={"minDistAtr": 1.0})["wise"]["minDistAtr"] == 1.0, "la distancia de antes ya no es la de fábrica"
    assert rule_of(("WD",), wise={"openMouth": False})["wise"]["openMouth"] is False
    assert "secondAoSide" not in rule_of(("WD",), wise={"secondAoSide": False})["wise"], "la barra divergente no mira el 2.º"
    assert rule_of(("WF",), wise={"secondAoSide": False})["wise"]["secondAoSide"] is False, "el 3.º pide el 2.º"
    wb = rule_of(("WB",), wise={"wbFlatBars": 20, "wbFlatAtr": 1.5})["wise"]
    assert (wb["wbFlatBars"], wb["wbFlatAtr"]) == (20, 1.5)
    off = rule_of(("WB",), wise={"wbFlatBars": 20, "wbFlatAtr": 0})["wise"]
    assert off["wbFlatAtr"] == 0 and "wbFlatBars" not in off, "sin la franja, sus velas no hacen nada"
    assert "wbFlatAtr" not in rule_of(("WD",), wise={"wbFlatAtr": 2})["wise"]
    assert rule_of(("OB",), smc={"obHalf": True})["smc"]["obHalf"] is True
    assert "obHalf" not in rule_of(("OB",))["smc"] and "obHalf" not in rule_of(("OB",), smc={"obAt": "created", "obHalf": True})["smc"]
    assert rt.rule_hash("BTCUSDT", rule_of(("WD",))) == rt.rule_hash("BTCUSDT", rule_of(("WD",), wise={"minDistAtr": 1.3, "openMouth": True}))


def test_el_motor_13_deja_fuera_solo_lo_que_cambio():
    def record(engine, codes, **extra):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}, **extra}}

    assert rt.ENGINE >= 13  # Después vino el motor 14 (cuarta revisión), que vuelve a cambiar la barra divergente
    for code in ("WD", "WA", "WF", "WB"):
        assert rt._stale(record(12, (code,))) and not rt._stale(record(rt.ENGINE, (code,))), code
    assert rt._stale(record(12, ("WA",), wise={"secondAfterFirst": False})), "el AO del otro lado del cero no mira el 1.º"
    assert not rt._stale(record(12, ("WF",), wise={"thirdAfterSecond": False})), "el 3.º sin el 1.º y el 2.º no cambió"
    for code in ("OB", "BS", "BK", "EQ", "FV", "VF"):
        assert not rt._stale(record(12, (code,))), f"{code} no cambió con el motor 13"


def test_una_regla_de_los_tres_sabios_corre_con_el_motor_13():
    bars = spiky(3000, seed=3)
    rule = rule_of(("WD", "WA", "WF", "WB"), stop={"type": "atr", "atr": 1.5, "maxAtr": 20}, exit={"targetR": 2})
    rule["recipe"]["mode"] = "threshold"
    rule["recipe"]["min"] = 1
    result = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE)
    # La vela con que se sabe cada señal (desde el motor 14, la barra divergente se sabe al confirmarse su swing)
    signals = {(e["known"] - MS, e["dir"]) for e in williams.events(bars, 240, None, ("WD", "WA", "WF", "WB"), at_hit=True)}
    assert result["summary"]["n"] > 0
    assert all((t["signal"], t["dir"]) in signals for t in result["trades"])
