"""
Motor 14 (30/11/2026): lo que decidió el usuario en la cuarta revisión de la galería 3 del protocolo de pruebas
(pruebas_backtesting/revision_visual/G3_RESPUESTAS.md, secciones 15 a 17).
- La barra divergente es un swing («Propuesta 19, sí, que sea un swing»): un fractal de su lado (dos velas a cada lado;
  un mínimo en una alcista), y se sabe cuando se sabe el fractal, 2 velas después o más. El 2.º y el 3.º la cuentan desde
  ahí.
- La barra divergente tras una tendencia de 20 velas o más (sobre el 22: «si ha bajado/subido poco tiempo, posiblemente va
  a seguir en su dirección»): las velas desde el máximo (en una alcista) de las 100 anteriores.
- El sabio breakout con los labios por fuera, como opción apagada («probemos con lo que dices de que los labios queden por
  fuera»): en la vela de la ruptura, los labios más allá de los dientes y de la mandíbula, a su favor.
Cada regla se comprueba contra su definición, escrita aparte, en velas al azar; y nada mira el futuro.
Uso: python -m pytest tests/test_motor14.py
"""
import pytest

import rule_tester as rt
import williams
from tests.test_motor12 import columns, spiky
from tests.test_williams_smc import MS, PHASE, rule_of

M14_OFF = {"firstSwing": False, "minTrendBars": 0}
LOOSE = {"minDistAtr": 0.5}  # Con la cauchera más corta hay más barras divergentes en estas velas


def firsts_of(o, h, l, c, s, cfg):
    return [x for x in williams.wise_men(o, h, l, c, s, cfg) if x["wise"] == 1]


def swing_known(h, l, i, d, max_right=20):
    """El swing de Williams, escrito aparte: el extremo de la vela i (su mínimo si la barra es alcista) pasa el de las dos
    velas anteriores, y a su derecha, saltando las iguales, hay dos que no lo alcanzan antes de una que lo pase, a lo sumo
    max_right velas después. La vela con que se sabe (la segunda), o None."""
    x = l if d > 0 else h
    passes = (lambda a: a < x[i]) if d > 0 else (lambda a: a > x[i])
    short = (lambda a: a > x[i]) if d > 0 else (lambda a: a < x[i])
    if i < 2 or not (short(x[i - 1]) and short(x[i - 2])):
        return None
    count = 0
    for k in range(i + 1, min(len(x), i + max_right + 1)):
        if passes(x[k]):
            return None
        if short(x[k]):
            count += 1
            if count == 2:
                return k
    return None


def trend_definition(h, l, i, d):
    """La tendencia, escrita aparte: las velas desde el máximo (alcista) o el mínimo (bajista) de las 100 velas anteriores
    y la barra; con extremos iguales, el más reciente."""
    best = i
    for k in range(i - 1, max(-1, i - 101), -1):
        if (h[k] > h[best]) if d > 0 else (l[k] < l[best]):
            best = k
    return i - best


# ==================== La barra divergente como swing ====================

def test_la_barra_divergente_es_un_swing_y_se_sabe_al_confirmarse():
    bars = spiky(8000, seed=3)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    old = firsts_of(o, h, l, c, s, {**LOOSE, **M14_OFF})
    new = firsts_of(o, h, l, c, s, {**LOOSE, "minTrendBars": 0})
    expected = {(x["index"], x["dir"]): swing_known(h, l, x["index"], x["dir"]) for x in old}
    expected = {key: known for key, known in expected.items() if known is not None}
    assert 0 < len(new) < len(old)
    assert {(x["index"], x["dir"]): x["known"] for x in new} == expected
    assert all(x["known"] >= x["index"] + 2 for x in new)
    assert all(x["known"] == x["index"] for x in old), "sin el swing, se sabe en su vela"


def test_la_barra_divergente_tras_una_tendencia():
    bars = spiky(8000, seed=3)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    swing = firsts_of(o, h, l, c, s, {**LOOSE, "minTrendBars": 0})
    assert all(x["trend"] == trend_definition(h, l, x["index"], x["dir"]) for x in swing)
    for need in (20, 30, 60):
        got = firsts_of(o, h, l, c, s, {**LOOSE, "minTrendBars": need})
        assert [(x["index"], x["dir"]) for x in got] == [(x["index"], x["dir"]) for x in swing if x["trend"] >= need], need
    assert len(firsts_of(o, h, l, c, s, LOOSE)) < len(swing), "las 20 de fábrica quitan alguna"
    # La tendencia mira solo hacia atrás: con más velas después, la de cada barra no cambia
    cut = firsts_of(*columns(bars[:5000]), williams.compute(*columns(bars[:5000])[1:]), {**LOOSE, "minTrendBars": 0})
    assert {(x["index"], x["trend"]) for x in cut} <= {(x["index"], x["trend"]) for x in swing}


def test_el_segundo_y_el_tercero_cuentan_la_barra_desde_que_se_sabe():
    n = 30
    h, l = [11.0] * n, [10.0] * n
    l[5], h[12] = 9.0, 12.0
    firsts = [{"index": 5, "dir": 1, "known": 7}, {"index": 12, "dir": -1, "known": 14}]
    seconds = [{"index": 6, "dir": 1}]
    valid, chain = williams.first_chains(firsts, seconds, h, l, n)
    assert [j for j in range(n) if valid[1][j]] == list(range(7, 14)), "vale desde que se sabe hasta que se sabe la del otro lado"
    assert chain[1][7] and not chain[1][6], "el 2.º de la vela 6 cuenta, pero el 1.º recién vale en la 7"
    # Sin la vela con que se sabe, como antes: desde la siguiente, y la del otro lado corta desde su vela
    plain = [{k: v for k, v in w.items() if k != "known"} for w in firsts]
    valid, _ = williams.first_chains(plain, seconds, h, l, n)
    assert [j for j in range(n) if valid[1][j]] == list(range(6, 12))


def test_el_probador_cuenta_la_barra_en_la_vela_que_confirma_su_swing():
    bars = spiky(8000, seed=3)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    found = williams.events(bars, 240, LOOSE, ("WD",))
    by_bar = {(x["index"], x["dir"]): x for x in firsts_of(o, h, l, c, s, LOOSE)}
    assert found and len(found) == len(by_bar)
    for e in found:
        i = e["t"] // MS
        w = by_bar[(i, e["dir"])]
        assert e["known"] == bars[w["known"]]["t"] + MS and e["first"] == e["t"]
        assert e["info"]["confirmed"] == bars[w["known"]]["t"] and e["info"]["trend"] == w["trend"]
        assert (e["lo"], e["hi"]) == (l[i], h[i]), "la zona es la barra"
    # Sin el swing, como antes: se sabe al cerrar su vela y sin `first`
    plain = williams.events(bars, 240, {**LOOSE, **M14_OFF}, ("WD",))
    assert all(e["known"] == e["t"] + MS and "first" not in e and "confirmed" not in e["info"] for e in plain)


def test_la_orden_stop_de_la_barra_espera_desde_que_se_sabe_y_su_stop_cubre_la_barra():
    bars = spiky(8000, seed=3)
    rule = rule_of(("WD",), entry={"type": "stop", "expiry": 5}, stop={"type": "candle", "maxAtr": 20}, exit={"targetR": 2},
                   wise={"minDistAtr": 0.5})
    result = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE)
    assert result["summary"]["n"] > 5
    index = {b["t"]: i for i, b in enumerate(bars)}
    for t in result["trades"]:
        k = index[t["signal"]]  # La vela que confirma el swing
        i = next(j for j in range(k - 2, max(0, k - 25), -1) if swing_known([b["h"] for b in bars], [b["l"] for b in bars], j, t["dir"]) == k)
        level = bars[i]["h"] if t["dir"] > 0 else bars[i]["l"]
        opened = bars[index[t["entry_t"]]]
        assert index[t["entry_t"]] > k, "se llena después de saberse"
        assert t["entry"] == pytest.approx(level) or t["entry"] == pytest.approx(opened["o"])
        assert t["stop"] == pytest.approx(bars[i]["l"] if t["dir"] > 0 else bars[i]["h"], rel=0.02), "el stop, en el otro extremo de la barra"


def test_la_barra_divergente_no_mira_el_futuro():
    bars = spiky(8000, seed=3)
    key = lambda e: (e["code"], e["dir"], e["t"], e["known"])
    full = williams.events(bars, 240, LOOSE, ("WD", "WA", "WF"), at_hit=True)
    for cut in (3000, 5000, 6500):
        part = williams.events(bars[:cut], 240, LOOSE, ("WD", "WA", "WF"), at_hit=True)
        last = bars[cut - 1]["t"] + MS
        assert {key(e) for e in part} == {key(e) for e in full if e["known"] <= last}, cut
    # Una barra que todavía no se confirma no está: cortando en la vela siguiente a la barra
    wd = next(e for e in full if e["code"] == "WD")
    i = wd["t"] // MS
    assert not any(e["code"] == "WD" and e["t"] == wd["t"] for e in williams.events(bars[:i + 2], 240, LOOSE, ("WD",)))
    assert any(e["code"] == "WD" and e["t"] == wd["t"] for e in williams.events(bars[:(wd["known"] // MS)], 240, LOOSE, ("WD",)))


# ==================== El sabio breakout con los labios por fuera ====================

def test_el_sabio_breakout_con_los_labios_por_fuera():
    bars = spiky(8000, seed=3)
    o, h, l, c = columns(bars)
    v = [b["vol"] for b in bars]
    s = williams.compute(h, l, c)
    cfg = {"wbFlatAtr": 0, "wbVol": 0}  # Sin la franja ni el volumen, para que haya más
    base = williams.breakouts(h, l, c, v, s, cfg)
    lips = williams.breakouts(h, l, c, v, s, {**cfg, "wbLipsOut": True})

    def out(j, d):
        J, T, L = s["jaw"][j], s["teeth"][j], s["lips"][j]
        return L > max(T, J) if d > 0 else L < min(T, J)

    assert 0 < len(lips) < len(base)
    assert [(x["index"], x["dir"]) for x in lips] == [(x["index"], x["dir"]) for x in base if out(x["index"], x["dir"])]
    assert williams.breakouts(h, l, c, v, s, {**cfg, "wbLipsOut": False}) == base, "apagada de fábrica"
    found = williams.events(bars, 240, {**cfg, "wbLipsOut": True}, ("WB",))
    assert len(found) == len(lips) and all(e["info"]["lipsOut"] for e in found)
    assert all("lipsOut" not in e["info"] for e in williams.events(bars, 240, cfg, ("WB",)))


# ==================== La regla, su identidad y las corridas que quedan fuera ====================

def test_lo_del_motor_14_solo_entra_a_la_regla_si_no_es_de_fabrica():
    plain = rule_of(("WD", "WA", "WF", "WB"))
    assert not {"firstSwing", "minTrendBars", "wbLipsOut"} & set(plain["wise"]), "de fábrica no se escribe"
    assert rule_of(("WD",), wise={"firstSwing": False})["wise"]["firstSwing"] is False
    assert rule_of(("WD",), wise={"minTrendBars": 0})["wise"]["minTrendBars"] == 0
    assert rule_of(("WD",), wise={"minTrendBars": 500})["wise"]["minTrendBars"] == williams.TREND_BACK, "hasta 100"
    assert rule_of(("WA",), wise={"minTrendBars": 30})["wise"]["minTrendBars"] == 30, "el 2.º pide el 1.º"
    assert "minTrendBars" not in rule_of(("WB",), wise={"minTrendBars": 30})["wise"], "el breakout no mira el 1.º"
    assert rule_of(("WB",), wise={"wbLipsOut": True})["wise"]["wbLipsOut"] is True
    assert "wbLipsOut" not in rule_of(("WD",), wise={"wbLipsOut": True})["wise"]
    assert rt.rule_hash("BTCUSDT", rule_of(("WD", "WB"))) == \
        rt.rule_hash("BTCUSDT", rule_of(("WD", "WB"), wise={"firstSwing": True, "minTrendBars": 20, "wbLipsOut": False}))


def test_el_motor_14_deja_fuera_solo_lo_que_cambio():
    def record(engine, codes, **extra):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}, **extra}}

    assert rt.ENGINE >= 14  # Después vino el motor 15 (galería 4), que no toca los sabios
    for code in ("WD", "WA", "WF"):
        assert rt._stale(record(13, (code,))) and not rt._stale(record(14, (code,))), code
    assert not rt._stale(record(13, ("WA",), wise={"secondAfterFirst": False})), "el 2.º sin mirar el 1.º no cambió"
    assert not rt._stale(record(13, ("WF",), wise={"thirdAfterSecond": False})), "el 3.º sin el 1.º y el 2.º no cambió"
    assert not rt._stale(record(13, ("WB",))), "el breakout de fábrica no cambió: los labios son una opción"
    for code in ("OB", "BS", "BK", "EQ", "FV", "VF"):
        assert not rt._stale(record(13, (code,))), f"{code} no cambió con el motor 14"
