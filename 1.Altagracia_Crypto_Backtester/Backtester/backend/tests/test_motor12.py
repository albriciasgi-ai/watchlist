"""
Motor 12 (29/11/2026): lo que decidió el usuario en la segunda revisión de la galería 3 del protocolo de pruebas.
- La barra divergente con la «cauchera»: entera a 1 ATR o más de la línea más cercana del Alligator y con la mecha del
  lado del giro de 0.33 del rango o más («es mejor medirlo por distancia»); el 2.º y el 3.º piden este 1.er sabio.
- El sabio breakout (idea del usuario): con el Alligator dormido en las 5 velas anteriores, una vela cierra más allá del
  último fractal de su lado con 2 veces o más la mediana del volumen de las 20 anteriores; las velas y el volumen se
  eligen.
- El order block en el rebote: un toque de impulso contra la zona (cuerpo de 1.5 ATR o más, del color contrario) no es
  el rebote; se espera desde la vela siguiente.
Cada regla se comprueba contra su definición, escrita aparte, en velas al azar; y nada mira el futuro.
Uso: python -m pytest tests/test_motor12.py
"""
import random
import statistics

import pytest

import rule_tester as rt
import smc
import williams
from tests.test_williams_smc import MS, PHASE, rule_of, walk

M12_OFF = {"minDistAtr": 0, "minWick": 0}
# El motor 13 apagado: aquí se prueba el 12 (la distancia de fábrica era 1 ATR)
M13_OFF = {"minDistAtr": 1.0, "openMouth": False, "secondAoSide": False, "wbFlatAtr": 0}


def columns(bars):
    return ([b["o"] for b in bars], [b["h"] for b in bars], [b["l"] for b in bars], [b["c"] for b in bars])


def spiky(n, seed=3, start=100.0):
    """Velas al azar con tramos quietos (el Alligator se duerme) y volumen con picos (para el sabio breakout)."""
    rnd = random.Random(seed)
    bars, price = [], start
    for i in range(n):
        calm = (i // 40) % 2 == 0
        o = price
        c = o * (1 + (rnd.random() - 0.5) * (0.006 if calm else 0.04))
        h, l = max(o, c) * (1 + rnd.random() * 0.004), min(o, c) * (1 - rnd.random() * 0.004)
        vol = (100 + rnd.random() * 100) * (4 if rnd.random() < 0.12 else 1)
        bars.append({"t": i * MS, "o": o, "h": h, "l": l, "c": c, "vol": vol, "delta": 0.0})
        price = c
    return bars


def jumpy(n, seed=4, start=100.0):
    """Velas al azar con algunas mucho más grandes: impulsos que tocan un order block."""
    rnd = random.Random(seed)
    bars, price = [], start
    for i in range(n):
        o = price
        c = o * (1 + (rnd.random() - 0.5) * (0.04 if rnd.random() > 0.08 else 0.16))
        h, l = max(o, c) * (1 + rnd.random() * 0.015), min(o, c) * (1 - rnd.random() * 0.015)
        bars.append({"t": i * MS, "o": o, "h": h, "l": l, "c": c, "vol": 100 + rnd.random() * 900, "delta": 0.0})
        price = c
    return bars


# ==================== La barra divergente con la cauchera ====================

def test_la_barra_divergente_pide_la_distancia_y_la_mecha():
    bars = walk(4000, seed=8)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    new = [x for x in williams.wise_men(o, h, l, c, s, M13_OFF) if x["wise"] == 1]
    old = [x for x in williams.wise_men(o, h, l, c, s, {**M13_OFF, **M12_OFF}) if x["wise"] == 1]
    assert 0 < len(new) < len(old)
    # La definición, aparte: de las barras de antes, las que quedan lejos de las tres líneas y con la mecha del giro
    expected = set()
    for x in old:
        i, d = x["index"], x["dir"]
        lines = (s["jaw"][i], s["teeth"][i], s["lips"][i])
        gap = (min(lines) - h[i]) if d > 0 else (l[i] - max(lines))
        wick = ((min(o[i], c[i]) - l[i]) if d > 0 else (h[i] - max(o[i], c[i]))) / (h[i] - l[i])
        if gap >= 1.0 * s["atr"][i] - 1e-12 and wick >= 0.33:
            expected.add((i, d))
    assert {(x["index"], x["dir"]) for x in new} == expected
    for x in new:
        assert x["dist"] >= 1.0 and x["wick"] >= 0.33 and x["angle"] >= 20, "el ángulo del motor 10 sigue"
    # Se eligen: más distancia o más mecha, menos barras; sin la mecha, las mismas o más
    far = [x for x in williams.wise_men(o, h, l, c, s, {**M13_OFF, "minDistAtr": 2.0}) if x["wise"] == 1]
    long_wick = [x for x in williams.wise_men(o, h, l, c, s, {**M13_OFF, "minWick": 0.6}) if x["wise"] == 1]
    no_wick = [x for x in williams.wise_men(o, h, l, c, s, {**M13_OFF, "minWick": 0}) if x["wise"] == 1]
    assert len(far) < len(new) and len(long_wick) < len(new) <= len(no_wick)


def test_el_segundo_y_el_tercero_piden_el_primero_con_la_cauchera():
    bars = walk(4000, seed=8)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    new, old = williams.wise_men(o, h, l, c, s), williams.wise_men(o, h, l, c, s, M12_OFF)
    firsts = [x for x in new if x["wise"] == 1]
    valid, chain = williams.first_chains(firsts, [x for x in williams.wise_men(o, h, l, c, s, {"secondAfterFirst": False}) if x["wise"] == 2],
                                         h, l, len(h))
    seconds = [x for x in new if x["wise"] == 2]
    assert seconds and all(valid[x["dir"]][x["index"]] for x in seconds), "cada 2.º tras un 1.er sabio con la cauchera"
    pick = lambda out, w: {(x["index"], x["dir"]) for x in out if x["wise"] == w}
    assert pick(new, 2) < pick(old, 2) and pick(new, 3) <= pick(old, 3)


def test_la_cauchera_en_el_evento_del_probador():
    bars = walk(4000, seed=8)
    found = williams.events(bars, 240, None, ("WD",))
    assert found and all(e["info"]["dist"] >= 1.0 and e["info"]["wick"] >= 0.33 and e["info"]["angle"] >= 20 for e in found)


# ==================== El sabio breakout ====================

def breakout_definition(bars, s, n_bars=5, vol_x=2.0):
    """El sabio breakout como lo describió el usuario, escrito aparte: el último fractal de cada lado sabido antes de la
    vela j, que ningún cierre pasó desde que se supo; la vela j lo pasa con el cierre; el Alligator dormido (las líneas
    cruzadas o con una abertura de menos de 0.5 ATR) en cada una de las n_bars velas anteriores; y el volumen."""
    o, h, l, c = columns(bars)
    v = [b["vol"] for b in bars]
    jaw, teeth, lips, atr = s["jaw"], s["teeth"], s["lips"], s["atr"]

    def asleep(q):
        lines = (jaw[q], teeth[q], lips[q])
        if any(x != x for x in lines):
            return False
        ordered = lips[q] > teeth[q] > jaw[q] or lips[q] < teeth[q] < jaw[q]
        return not ordered or max(lines) - min(lines) < 0.5 * atr[q]

    out = set()
    fractals = s["fractals"]
    for j in range(len(bars)):
        for d in (1, -1):
            known = [f for f in fractals if f["dir"] == d and f["known"] < j]
            if not known:
                continue
            f = max(known, key=lambda x: x["known"])
            if any((c[u] > f["price"]) if d > 0 else (c[u] < f["price"]) for u in range(f["known"] + 1, j)):
                continue  # Ya lo gastó un cierre más allá
            if not ((c[j] > f["price"]) if d > 0 else (c[j] < f["price"])):
                continue
            if j < n_bars or not all(asleep(q) for q in range(j - n_bars, j)):
                continue
            if vol_x and (j < 20 or not v[j] >= vol_x * statistics.median(v[j - 20:j])):
                continue
            out.add((j, d, f["price"]))
    return out


def test_el_sabio_breakout_como_lo_describio_el_usuario():
    bars = spiky(3000, seed=3)
    o, h, l, c = columns(bars)
    v = [b["vol"] for b in bars]
    s = williams.compute(h, l, c)
    got = williams.breakouts(h, l, c, v, s, M13_OFF)
    assert len(got) >= 5, "las velas de prueba dan breakouts"
    assert {(x["index"], x["dir"], x["entry"]) for x in got} == breakout_definition(bars, s)
    assert {x["dir"] for x in got} == {1, -1}
    for x in got:
        j = x["index"]
        assert x["volume"] == pytest.approx(v[j] / statistics.median(v[j - 20:j]))
        assert x["fractalKnown"] < j


def test_el_sabio_breakout_se_elige_en_velas_y_volumen():
    bars = spiky(3000, seed=3)
    o, h, l, c = columns(bars)
    v = [b["vol"] for b in bars]
    s = williams.compute(h, l, c)
    pick = lambda cfg: {(x["index"], x["dir"]) for x in williams.breakouts(h, l, c, v, s, {**M13_OFF, **(cfg or {})})}
    base, longer, loose = pick(None), pick({"wbBars": 10}), pick({"wbVol": 0})
    assert longer < base < loose, "más velas dormido, menos; sin pedir volumen, más"
    for n_bars, vol_x in ((10, 2.0), (2, 0), (5, 1.5)):
        exact = {(j, d) for j, d, _ in breakout_definition(bars, s, n_bars, vol_x)}
        assert pick({"wbBars": n_bars, "wbVol": vol_x}) == exact, (n_bars, vol_x)


def test_el_sabio_breakout_en_el_probador_no_mira_el_futuro():
    bars = spiky(3000, seed=3)
    full = williams.events(bars, 240, None, ("WB",))
    assert full
    for e in full:
        assert e["known"] == e["t"] + MS
        level, close = e["info"]["level"], next(b["c"] for b in bars if b["t"] == e["t"])
        assert (e["lo"], e["hi"]) == (min(level, close), max(level, close)), "la zona va del fractal al cierre"
        assert e["info"]["asleep"] == 5
    cut = bars[:2200]
    part = williams.events(cut, 240, None, ("WB",))
    assert [(e["t"], e["dir"], e["info"]["level"]) for e in part] == \
        [(e["t"], e["dir"], e["info"]["level"]) for e in full if e["t"] <= cut[-1]["t"]]


def test_una_regla_del_sabio_breakout_corre_con_velas():
    bars = spiky(3000, seed=3)
    rule = rule_of(("WB",), stop={"type": "zone", "maxAtr": 20}, exit={"targetR": 2})
    assert "WB" in rt.CANDLE_CODES and rt.LABELS["WB"] == "Sabio breakout"
    result = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE)
    signals = {(e["t"], e["dir"]) for e in williams.events(bars, 240, None, ("WB",))}
    assert result["summary"]["n"] > 0
    assert all((t["signal"], t["dir"]) in signals for t in result["trades"])


# ==================== El order block ====================

def test_el_toque_de_impulso_no_es_el_rebote_del_order_block():
    bars = jumpy(4000, seed=4)
    o, h, l, c = columns(bars)
    index = {b["t"]: i for i, b in enumerate(bars)}
    atr = smc.atr_of(h, l, c, 14)
    cfg = {"swing": 20, "internal": 5}
    new = smc.events(bars, 240, cfg, ("OB",))
    old = smc.events(bars, 240, {**cfg, "obImpulse": 0}, ("OB",))
    moved = [e for e in new if "impulse" in e["info"]]
    assert moved and all("impulse" not in e["info"] for e in old)
    r = smc.compute(o, h, l, c, {**smc.DEFAULTS, **cfg})
    by_candle = {(bars[ob["index"]]["t"], ob["dir"], ob["scope"]): ob for ob in r["obs"]}
    for e in new:
        ob = by_candle[(e["info"]["candle"], e["dir"], e["info"]["scope"])]
        t, d = ob["touched"], ob["dir"]
        impulse = abs(c[t] - o[t]) >= 1.5 * atr[t] and ((c[t] < o[t]) if d > 0 else (c[t] > o[t]))
        assert ("impulse" in e["info"]) == impulse
        # La señal, aparte: la primera vela que cierra fuera del lado del OB, desde el toque (o la siguiente, tras un
        # impulso) y a lo sumo 3 velas después, antes de romperse
        start = t + 1 if impulse else t
        end = min(len(bars), start + 4, ob["broken"] if ob["broken"] is not None else len(bars))
        u = next(k for k in range(start, end) if ((c[k] > ob["top"]) if d > 0 else (c[k] < ob["bottom"])))
        assert index[e["t"]] == u
    # Lo que no tocó un impulso queda igual
    keep = {(e["info"]["candle"], e["dir"]): e["t"] for e in new if "impulse" not in e["info"]}
    before = {(e["info"]["candle"], e["dir"]): e["t"] for e in old}
    assert all(before[k] == t for k, t in keep.items())


# ==================== La regla, su identidad y las corridas que quedan fuera ====================

def test_lo_del_motor_12_solo_entra_a_la_regla_si_no_es_de_fabrica():
    plain = rule_of(("WD",))
    assert not {"minDistAtr", "minWick", "wbBars", "wbVol"} & set(plain["wise"]), "de fábrica no se escribe: misma identidad"
    assert rule_of(("WD",), wise={"minDistAtr": 1.5})["wise"]["minDistAtr"] == 1.5
    assert rule_of(("WA",), wise={"minWick": 0})["wise"]["minWick"] == 0
    assert "minDistAtr" not in rule_of(("WB",), wise={"minDistAtr": 1.5})["wise"], "el breakout no mira el 1.º"
    wb = rule_of(("WB",), wise={"wbBars": 8, "wbVol": 0})["wise"]
    assert (wb["wbBars"], wb["wbVol"]) == (8, 0)
    assert "wbBars" not in rule_of(("WD",), wise={"wbBars": 8})["wise"]
    assert rule_of(("OB",), smc={"obImpulse": 2})["smc"]["obImpulse"] == 2
    assert "obImpulse" not in rule_of(("OB",))["smc"] and "obImpulse" not in rule_of(("OB",), smc={"obAt": "created", "obImpulse": 2})["smc"]
    # La distancia de fábrica es 1.3 desde el motor 13
    assert rt.rule_hash("BTCUSDT", rule_of(("WD",))) == rt.rule_hash("BTCUSDT", rule_of(("WD",), wise={"minDistAtr": 1.3, "minWick": 0.33}))


def test_el_motor_12_deja_fuera_solo_lo_que_cambio():
    def record(engine, codes, **extra):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}, **extra}}

    assert rt.ENGINE >= 12  # Después vino el motor 13 (tercera revisión), que vuelve a cambiar los sabios
    for code in ("WD", "WA", "WF", "OB"):
        assert rt._stale(record(11, (code,))) and not rt._stale(record(rt.ENGINE, (code,))), code
    # El 2.º sin mirar el 1.º no cambió con el 12 (con el 13 sí: el AO del otro lado del cero)
    assert not rt._touched_by_engine12(record(11, ("WA",), wise={"secondAfterFirst": False})["rule"]), "el 2.º sin mirar el 1.º no cambió"
    assert not rt._stale(record(11, ("WF",), wise={"thirdAfterSecond": False}))
    assert not rt._stale(record(11, ("OB",), smc={"obAt": "created"})), "el OB al crearse no cambió"
    for code in ("BS", "BK", "EQ", "FV", "VF", "LIQ"):
        assert not rt._stale(record(11, (code,))), f"{code} no cambió con el motor 12"
