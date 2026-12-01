"""
Motor 10 (28/11/2026): lo que decidió el usuario en la galería 3 del protocolo de pruebas (Williams y SMC).
- Los tres sabios: la barra divergente con la angulación contra los labios, el 2.º solo tras un 1.er sabio que vale y
  la ruptura de fractal con el cierre más allá y solo tras el 1.º y el 2.º.
- SMC: la ruptura de estructura en la retracción (y la estructura mayor, la interna o las dos), el order block en el
  rebote, el breaker en el regreso (con la ruptura con volumen como casilla) y el barrido de iguales recientes en el giro.
Cada regla se comprueba contra su definición, escrita aparte, en velas al azar; y nada mira el futuro.
Uso: python -m pytest tests/test_motor10.py
"""
import math
import statistics

import pytest

import rule_tester as rt
import smc
import williams
from tests.test_williams_smc import MS, PHASE, rule_of, walk


# Los motores 12 y 13 apagados: aquí se prueba el 10 (con ellos, en estas velas al azar casi no quedan sabios)
LATER = {"minDistAtr": 0, "minWick": 0, "openMouth": False, "secondAoSide": False}


def columns(bars):
    return ([b["o"] for b in bars], [b["h"] for b in bars], [b["l"] for b in bars], [b["c"] for b in bars])


def first_valid(firsts, h, l, j, d):
    """La definición del usuario, escrita aparte: un 1.er sabio del lado d vale en la vela j si es anterior, tiene
    FIRST_LIFE velas o menos, el precio no pasó su otro extremo hasta j y no hubo después uno del otro lado."""
    for w in firsts:
        k = w["index"]
        if w["dir"] != d or k >= j or j - k > williams.FIRST_LIFE:
            continue
        if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
            continue
        if any(v["dir"] == -d and k < v["index"] <= j for v in firsts):
            continue
        yield w


# ==================== Los tres sabios ====================

def test_la_barra_divergente_pide_la_angulacion_contra_los_labios():
    bars = walk(3000, seed=8)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    new = [x for x in williams.wise_men(o, h, l, c, s) if x["wise"] == 1]
    old = [x for x in williams.wise_men(o, h, l, c, s, {"minAngle": 0}) if x["wise"] == 1]
    assert new and len(new) < len(old)
    assert {(x["index"], x["dir"]) for x in new} <= {(x["index"], x["dir"]) for x in old}, "solo se suma la angulación"
    for x in new:
        i, d = x["index"], x["dir"]
        assert x["angle"] >= 20
        # La cuenta de la galería (medir_galeria3_williams.py), aparte: atan de cada pendiente, del lado del trade
        touch = next(k for k in range(i - 1, i - 1 - williams.CONTACT_BACK, -1)
                     if ((h[k] >= min(s["jaw"][k], s["teeth"][k], s["lips"][k])) if d > 0 else (l[k] <= max(s["jaw"][k], s["teeth"][k], s["lips"][k]))))
        n, a = i - touch, s["atr"][i]
        line = (s["lips"][i] - s["lips"][touch]) / a / n
        price = ((h[i] + l[i]) / 2 - (h[touch] + l[touch]) / 2) / a / n
        assert x["angle"] == pytest.approx((math.degrees(math.atan(line)) - math.degrees(math.atan(price))) * d, abs=1e-9)
    stricter = [x for x in williams.wise_men(o, h, l, c, s, {"minAngle": 30}) if x["wise"] == 1]
    assert len(stricter) < len(new)


def test_el_segundo_sabio_solo_tras_un_primero_que_vale():
    bars = walk(3000, seed=8)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    out = williams.wise_men(o, h, l, c, s)
    firsts = [x for x in out if x["wise"] == 1]
    seconds = {(x["index"], x["dir"]) for x in out if x["wise"] == 2}
    raw = [x for x in williams.wise_men(o, h, l, c, s, {"secondAfterFirst": False}) if x["wise"] == 2]
    expected = {(x["index"], x["dir"]) for x in raw if any(first_valid(firsts, h, l, x["index"], x["dir"]))}
    assert seconds == expected
    assert 0 < len(seconds) < len(raw)


def test_la_ruptura_de_fractal_cierra_mas_alla_y_sigue_al_primero_y_al_segundo():
    bars = walk(3000, seed=8)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    out = williams.wise_men(o, h, l, c, s, LATER)
    firsts = [x for x in out if x["wise"] == 1]
    raw_seconds = [x for x in williams.wise_men(o, h, l, c, s, {**LATER, "secondAfterFirst": False}) if x["wise"] == 2]
    thirds = [x for x in out if x["wise"] == 3]
    assert thirds
    for x in thirds:
        j, d, level = x["hit"], x["dir"], x["entry"]
        assert (c[j] > level) if d > 0 else (c[j] < level), "la vela cierra más allá del fractal"
        assert any(any(v["dir"] == d and w["index"] < v["index"] <= j for v in raw_seconds) for w in first_valid(firsts, h, l, j, d)), \
            "tras un 1.er sabio que vale y un 2.º después de él"
    before = williams.wise_men(o, h, l, c, s, {**LATER, "minAngle": 0, "secondAfterFirst": False, "thirdClose": False, "thirdAfterSecond": False})
    old = [x for x in before if x["wise"] == 3]
    assert len(old) > len(thirds)
    assert any((h[x["hit"]] > x["entry"] >= c[x["hit"]]) for x in old if x["dir"] > 0), "antes bastaba la mecha"


def test_con_la_orden_stop_el_fractal_espera_al_primero_y_al_segundo():
    bars = walk(3000, seed=8)
    o, h, l, c = columns(bars)
    s = williams.compute(h, l, c)
    stop = williams.events(bars, 240, None, ("WF",), orders=True)
    before = williams.events(bars, 240, {"thirdAfterSecond": False}, ("WF",), orders=True)
    assert len(stop) == len(before), "una orden por fractal, se llene o no (F-06)"
    filled = [e for e in stop if e["info"]["broken"]]
    assert 0 < len(filled) < sum(e["info"]["broken"] for e in before)
    firsts, seconds = williams.first_second(o, h, l, c, s, williams.DEFAULTS)
    chain = williams.first_chains(firsts, seconds, h, l, len(h))[1]
    index = {b["t"]: i for i, b in enumerate(bars)}
    for e in filled:
        hit = index[e["t"]] + e["info"]["expiry"]
        assert (h[hit] > e["lo"]) if e["dir"] > 0 else (l[hit] < e["lo"]), "se llena al pasarlo, como el libro"
        assert chain[e["dir"]][hit - 1], "el 1.º y el 2.º ya estaban al cierre de la vela anterior"


# ==================== SMC ====================

def test_las_senales_smc_van_donde_se_opera():
    bars = walk(4000, seed=4)
    o, h, l, c = columns(bars)
    index = {b["t"]: i for i, b in enumerate(bars)}
    found = smc.events(bars, 240, {"swing": 20, "internal": 5}, ("BS", "OB", "BK", "EQ"))
    assert {"BS", "OB", "BK", "EQ"} <= {e["code"] for e in found}
    for e in found:
        i, d = index[e["t"]], e["dir"]
        assert e["known"] == e["t"] + MS and e["lo"] <= e["hi"]
        info = e["info"]
        if e["code"] == "BS":
            t, low, level = index[info["break"]], index[info["pullback"]], info["level"]
            assert t < low < i <= t + 30
            assert (c[t] > level) if d > 0 else (c[t] < level), "la ruptura cierra más allá del nivel"
            assert any((h[k] > h[t]) if d > 0 else (l[k] < l[t]) for k in range(t + 1, low)), "se alejó antes de volver"
            assert (l[low] <= level) if d > 0 else (h[low] >= level), "volvió al nivel roto"
            assert (l[i] >= l[low]) if d > 0 else (h[i] <= h[low]), "la señal no hace otro mínimo"
            assert e["first"] == info["pullback"] and info["extreme"] == (l[low] if d > 0 else h[low])
        elif e["code"] == "OB":
            touch, created = index[info["touch"]], index[info["created"]]
            assert created < touch <= i <= touch + 3
            assert (c[i] > e["hi"]) if d > 0 else (c[i] < e["lo"]), "cierra fuera de la zona, del lado del OB"
            assert not any((c[k] < e["lo"]) if d > 0 else (c[k] > e["hi"]) for k in range(created + 1, i + 1)), "sin romperse antes"
            assert e["first"] == info["touch"]
        elif e["code"] == "BK":
            touch, broken = index[info["touch"]], index[info["broken"]]
            assert broken < touch <= i <= touch + 3
            assert (c[i] > e["hi"]) if d > 0 else (c[i] < e["lo"]), "cierra fuera de la zona, del lado del breaker"
        elif e["code"] == "EQ":
            u, second = index[info["sweep"]], index[info["second"]]
            assert u - second <= 30 and u < i <= u + 6
            assert (c[i] > h[u]) if d > 0 else (c[i] < l[u]), "el giro cierra más allá del otro extremo del barrido"
            assert e["first"] == info["sweep"]


def test_la_estructura_puede_ser_las_dos_y_cada_vela_da_una_ruptura():
    bars = walk(4000, seed=4)
    cfg = {"swing": 20, "internal": 5}
    keys = lambda evs: {(e["t"], e["dir"]) for e in evs}
    swing = smc.events(bars, 240, cfg, ("BS",))
    internal = smc.events(bars, 240, {**cfg, "scope": "internal"}, ("BS",))
    both = smc.events(bars, 240, {**cfg, "scope": "both"}, ("BS",))
    assert keys(both) == keys(swing) | keys(internal)
    assert len(both) == len(keys(both)), "una sola señal por vela y lado"
    obs = smc.events(bars, 240, {**cfg, "scope": "both"}, ("OB",))
    assert {e["info"]["scope"] for e in obs} == {"swing", "internal"}


def test_el_breaker_con_volumen_es_una_casilla():
    bars = walk(4000, seed=4)
    for i, b in enumerate(bars):
        if i % 7 == 0:
            b["vol"] *= 4  # Algunas velas con mucho volumen
    vol = [b["vol"] for b in bars]
    index = {b["t"]: i for i, b in enumerate(bars)}
    cfg = {"swing": 20, "internal": 5}
    quiet = smc.events(bars, 240, cfg, ("BK",))
    loud = smc.events(bars, 240, {**cfg, "bkVol": True}, ("BK",))
    assert 0 < len(loud) < len(quiet)
    assert {(e["t"], e["dir"]) for e in loud} <= {(e["t"], e["dir"]) for e in quiet}
    for e in loud:
        k = index[e["info"]["broken"]]
        assert vol[k] >= 2 * statistics.median(vol[k - 20:k])
    # Sin volumen en las velas (la suite), la casilla no deja pasar ninguna
    assert smc.events([{key: v for key, v in b.items() if key != "vol"} for b in bars], 240, {**cfg, "bkVol": True}, ("BK",)) == []


def test_las_senales_de_antes_siguen_como_opcion():
    bars = walk(4000, seed=4)
    o, h, l, c = columns(bars)
    cfg = {"swing": 20, "internal": 5, "bsAt": "break", "obAt": "created", "bkAt": "break", "eqAt": "sweep", "eqAge": 0}
    r = smc.compute(o, h, l, c, {**smc.DEFAULTS, **cfg})
    found = smc.events(bars, 240, cfg, ("BS", "OB", "BK", "EQ"))
    count = lambda code: sum(e["code"] == code for e in found)
    assert count("BS") == sum(b["scope"] == "swing" for b in r["breaks"])
    assert count("OB") == sum(ob["scope"] == "swing" for ob in r["obs"])
    assert count("BK") == sum(ob["scope"] == "swing" and ob["broken"] is not None for ob in r["obs"])
    assert count("EQ") == sum(eq["swept"] is not None and eq["reclaimed"] for eq in r["equals"])


def test_lo_conocido_no_cambia_con_velas_posteriores():
    bars = walk(2600, seed=13)
    short = bars[:2000]
    last = short[-1]["t"] + MS
    key = lambda e: (e["code"], e["dir"], e["t"], e["known"], e["lo"], e["hi"])
    a = williams.events(short, 240, LATER, ("WD", "WA", "WF"), at_hit=True)
    b = williams.events(bars, 240, LATER, ("WD", "WA", "WF"), at_hit=True)
    assert a and {key(e) for e in a} == {key(e) for e in b if e["known"] <= last}
    for scope in ("swing", "both"):
        cfg = {"swing": 20, "internal": 5, "scope": scope}
        a = smc.events(short, 240, cfg, ("BS", "OB", "BK", "EQ"))
        b = smc.events(bars, 240, cfg, ("BS", "OB", "BK", "EQ"))
        assert a and {key(e) for e in a} == {key(e) for e in b if e["known"] <= last}


# ==================== Probador ====================

def test_la_regla_guarda_solo_lo_que_no_es_de_fabrica():
    assert rule_of(("WD",))["wise"] == {"lookback": 1, "angBars": 5, "minGapAtr": 0.0, "requireAo": True, "teeth": True}
    wf = rule_of(("WF",), wise={"minAngle": 25, "thirdClose": False, "secondAfterFirst": False})["wise"]
    assert wf["minAngle"] == 25 and wf["thirdClose"] is False and wf["secondAfterFirst"] is False and "thirdAfterSecond" not in wf
    assert "thirdClose" not in rule_of(("WD",), wise={"thirdClose": False})["wise"], "es del 3.º: sin él no entra"
    sm = rule_of(("BS",), smc={"bsAt": "pullback", "bsWait": 30, "obAt": "created"})["smc"]
    assert not {"bsAt", "bsWait", "obAt"} & set(sm), "lo de fábrica y lo de otro elemento no entran"
    sm = rule_of(("OB", "BK", "EQ"), smc={"obAt": "created", "bkVol": True, "bkWait": 5, "eqAge": 0, "scope": "both"})["smc"]
    assert sm["obAt"] == "created" and sm["bkVol"] is True and sm["bkWait"] == 5 and sm["eqAge"] == 0 and sm["scope"] == "both"
    # El formulario manda todo: con lo de fábrica, la regla es la misma de antes
    assert rt.rule_hash("X", rule_of(("BS",), smc={"bsAt": "pullback", "bsWait": 30})) == rt.rule_hash("X", rule_of(("BS",)))
    assert rt.rule_hash("X", rule_of(("WD",), wise={"minAngle": 20, "secondAfterFirst": True})) == rt.rule_hash("X", rule_of(("WD",)))


def test_el_motor_10_deja_fuera_solo_las_corridas_de_los_sabios_y_smc():
    def record(engine, codes):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}}}

    assert rt.ENGINE >= 10  # Después vinieron el motor 11 (galería 5), que no toca estos elementos, y el 12 (abajo)
    for code in ("WD", "WA", "WF", "BS", "OB", "BK", "EQ"):
        assert rt._stale(record(9, (code,)))
        # El motor 12 (segunda revisión de la galería 3) cambió la barra divergente, el 2.º y el 3.º que la piden y el
        # order block en el rebote: esas corridas del 10 también quedan fuera
        assert rt._stale(record(10, (code,))) == (code in ("WD", "WA", "WF", "OB")), code
    for code in ("FV", "BR", "HM", "QB", "LIQ"):
        assert not rt._stale(record(10, (code,))) or code == "BR", f"{code} no cambió con el motor 10"
    assert not rt._stale(record(15, ("BR",))), "el barrido real cambió con el motor 15, no con el 10"


def test_el_probador_entra_en_la_retraccion_con_el_stop_detras_de_ella():
    bars = walk(4000, seed=4)
    o, h, l, c = columns(bars)
    index = {b["t"]: i for i, b in enumerate(bars)}
    events = {(e["t"], e["dir"]): e for e in smc.events(bars, 240, {"swing": 20, "internal": 5}, ("BS",))}
    rule = rule_of(("BS",), smc={"swing": 20}, stop={"type": "candle", "maxAtr": 50}, exit={"targetR": 2})
    result = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE)
    assert result["summary"]["n"] > 5
    for t in result["trades"]:
        e = events[(t["signal"], t["dir"])]
        low = index[e["info"]["pullback"]]
        # El stop "extremo de la vela del elemento" cubre desde el mínimo de la retracción
        assert (t["stop"] < l[low]) if t["dir"] > 0 else (t["stop"] > h[low])
