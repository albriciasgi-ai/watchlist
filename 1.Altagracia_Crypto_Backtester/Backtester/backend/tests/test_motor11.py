"""
Motor 11 (29/11/2026, galería 5 del protocolo de pruebas, decidido por el usuario): el perfil por sesión y el barrido de
liquidaciones. Uso: python -m pytest tests/test_motor11.py

- el fallo fuera del valor es un segundo intento que no pasa el extremo del primero y llega a la mitad de él;
- la aceptación fuera del valor pide 8 horas de cierres fuera (con los de antes de la sesión) en una caja de 6 ATR;
- el extremo del valor tras tocar el borde pide un cierre dentro o a 0.5 ATR, sin un impulso de más de 2 ATR (desde el
  motor 16, dentro del valor y hacia el POC: test_motor16.py);
- una zona de liquidaciones barrida no vuelve a contar en 2,880 velas;
- el barrido pide el rechazo: la vela del barrido en su mitad a favor y un cierre de vuelta, en ella o en la siguiente.
"""
import numpy as np

import liq_sweeps as ls
import rule_tester as rt
import vp_sessions as vp

TF = 15
MS = TF * 60000
DAY = vp.DAY_MS
PHASE = {"phase": 1, "from": "2020-01-01", "to": "2020-01-31"}
LEVELS = {0: {"poc": 100.0, "vah": 102.0, "val": 98.0, "high": 104.0, "low": 96.0, "shape": "D"}}  # La sesión del día 0
FAIL = {"window": vp.FAIL_WINDOW, "reach": vp.FAIL_REACH}
EDGE = {"close": 0.5, "push": 2.0}  # Las cifras del motor 11 (el 16 pide cerrar dentro y hacia el POC: test_motor16.py)


def day(prices, start=DAY):
    """Velas de 15m: cada precio es (apertura, máximo, mínimo, cierre) o un número para una vela plana."""
    bars = []
    for k, p in enumerate(prices):
        o, h, l, c = p if isinstance(p, tuple) else (p, p + 0.2, p - 0.2, p)
        bars.append({"t": start + k * MS, "o": o, "h": h, "l": l, "c": c, "delta": 0.0, "vol": 10.0})
    return bars


def found(bars, code, **kwargs):
    atr = [1.0] * len(bars)
    return [e for e in vp.events(bars, TF, LEVELS, 24, atr=atr, **kwargs) if e["code"] == code]


def at(events, start=DAY):
    return [((e["t"] - start) // MS, e["dir"]) for e in events]


# ------------------------------------------------------------------ el perfil por sesión

def test_el_fallo_es_un_segundo_intento_que_no_pasa_el_primero():
    first = (100, 103.0, 99.9, 101.5)     # Sale del VAH hasta 103 y cierra dentro: el primer intento
    bars = day([100, first, 101, (101, 102.6, 100.8, 101.2), 101])  # El segundo llega a 102.6: el 60% de su extremo
    assert at(found(bars, "VF")) == [(1, -1), (3, -1)], "lo de antes: cada intento es un fallo"
    vf = found(bars, "VF", fail=FAIL)
    assert at(vf) == [(3, -1)]
    assert vf[0]["info"]["first"] == {"t": bars[1]["t"], "ext": 103.0} and vf[0]["info"]["extreme"] == 102.6
    assert (vf[0]["lo"], vf[0]["hi"]) == (102.0, 103.0), "la zona cubre los dos intentos: el stop queda detrás del primero"
    # El segundo pasa el extremo del primero: no falló, lo rompió
    assert found(day([100, first, 101, (101, 103.5, 100.8, 101.2), 101]), "VF", fail=FAIL) == []
    # No llega a la mitad del primero
    assert found(day([100, first, 101, (101, 102.3, 100.8, 101.2), 101]), "VF", fail=FAIL) == []
    # El primero quedó más atrás de 24 velas
    assert found(day([100, first] + [101] * 30 + [(101, 102.6, 100.8, 101.2), 101]), "VF", fail=FAIL) == []


def test_el_intento_empieza_aunque_el_cierre_anterior_estuviera_del_otro_lado():
    # Bajo el VAL: el primer intento llega a 97 y vuelve. Después el precio se queda encima del VAH (ese intento se
    # termina sin fallar) y el segundo sale desde ahí, en una vela ancha que baja hasta 97.4 y cierra dentro
    first = (100, 100.1, 97.0, 98.5)
    bars = day([100, first, (98.5, 102.6, 98.4, 102.5), 102.5, 102.5, (102.5, 102.6, 97.4, 98.6), 99])
    assert at(found(bars, "VF", fail=FAIL)) == [(5, 1)]
    assert [x for x in at(found(bars, "VF")) if x[1] > 0] == [(1, 1)], "lo de antes pedía el cierre anterior dentro del valor"


def test_la_aceptacion_pide_ocho_horas_fuera_en_una_caja():
    bars = day([100] + [102.5] * 40)  # Cierra encima del VAH desde la vela 1
    assert at(found(bars, "VX")) == [(2, 1)], "lo de antes: 2 cierres (30 minutos)"
    outside = {"bars": vp.OUTSIDE_MINUTES // TF, "pre": True, "box": vp.OUTSIDE_BOX}
    vx = found(bars, "VX", outside=outside)
    assert at(vx) == [(32, 1)] and vx[0]["info"]["from"] == [bars[1]["t"], 102.5]
    # Un tramo que se va: 32 velas fuera que no caben en 6 ATR
    trend = day([100] + [102.5 + 0.5 * k for k in range(40)])
    assert found(trend, "VX", outside=outside) == []
    assert at(found(trend, "VX", outside={**outside, "box": 0})) == [(32, 1)], "sin caja"


def test_la_aceptacion_cuenta_los_cierres_de_antes_de_la_sesion():
    before = day([102.5] * 20, start=DAY - 20 * MS)  # Las últimas 5 horas de la sesión anterior, encima de su VAH
    bars = before + day([102.5] * 40)
    outside = {"bars": 32, "pre": True, "box": vp.OUTSIDE_BOX}
    assert at(found(bars, "VX", outside=outside)) == [(11, 1)]
    assert at(found(bars, "VX", outside={**outside, "pre": False})) == [(31, 1)]


def test_el_extremo_del_valor_sin_cierre_lejos_ni_impulso():
    calm = day([100, 100, 100, (100, 100.1, 97.9, 98.1), 99])
    assert at(found(calm, "VE", edge=EDGE)) == [(3, 1)]
    ve = found(calm, "VE", edge=EDGE)[0]["info"]
    assert ve["closeAtr"] == 0 and ve["pushAtr"] == 1.9
    # Cierra a 1 ATR del VAL: no cuenta, y la vela que toca después y cierra dentro sí (el borde no se gastó)
    far = day([100, 100, 100, (100, 100.1, 96.9, 97.0), (97.0, 98.3, 96.95, 98.2), 99])
    assert at(found(far, "VE")) == [(3, 1)], "lo de antes: la primera vela que toca"
    assert at(found(far, "VE", edge=EDGE)) == [(4, 1)]
    # Llega con impulso: 4 velas que bajan 3.9 ATR
    push = day([101.5, 101, 100, (99, 99.1, 97.9, 98.1), 99])
    assert found(push, "VE", edge=EDGE) == []


def test_las_reglas_del_motor_11_en_el_probador(monkeypatch):
    monkeypatch.setattr(rt.fs, "minutes", lambda *a: None)
    monkeypatch.setattr(rt, "_vp_levels", lambda *a: LEVELS)
    filler = day([100] * 96, start=0)

    def trades(prices, codes, **vp_extra):
        rt._extra.clear()
        span = {"bars": filler + day(prices + [101] * 60), "events": []}
        rule = rt.clean_rule({"name": "V", "tf": TF, "recipe": {"slots": [{"codes": codes}]}, "vp": {"hours": 24, **vp_extra},
                              "stop": {"type": "atr", "atr": 1.0}, "exit": {"targetR": None, "horizon": 4}, "cooldown": 0})
        return rt.run("X", rule, span, PHASE, None, base=False)["trades"]

    first = (100, 103.0, 99.9, 101.5)
    single = [100, first, 101, 101]
    assert trades(single, ["VF"]) == [] and len(trades(single, ["VF"], failSecond=False)) == 1
    two = trades([100, first, 101, (101, 102.6, 100.8, 101.2), 101], ["VF"])
    assert len(two) == 1 and two[0]["vp"]["first"]["ext"] == 103.0 and two[0]["vp"]["openPrice"] == 100
    # El extremo del valor con impulso: sale solo con la regla de antes
    push = [101.5, 101, 100, (99, 99.1, 97.9, 98.1), 99]
    assert trades(push, ["VE"]) == [] and len(trades(push, ["VE"], edgeCalm=False)) == 1


def test_lo_del_motor_11_entra_a_la_regla_solo_si_no_es_de_fabrica():
    base = {"name": "V", "tf": TF, "recipe": {"slots": [{"codes": ["VF"]}, {"codes": ["VX"]}, {"codes": ["VE"]}], "mode": "threshold", "min": 1}}
    plain = rt.clean_rule({**base, "vp": {"hours": 24}})["vp"]
    assert not {"failSecond", "failWindow", "failReach", "outsideMin", "outsidePre", "outsideBox", "edgeCalm", "edgeClose", "edgePush"} & set(plain)
    same = rt.clean_rule({**base, "vp": {"hours": 24, "failWindow": 24, "failReach": 50, "outsideMin": 480, "outsideBox": 6,
                                         "edgeClose": vp.EDGE_CLOSE, "edgePush": 2}})
    assert rt.rule_hash("X", same) == rt.rule_hash("X", rt.clean_rule({**base, "vp": {"hours": 24}}))
    custom = rt.clean_rule({**base, "vp": {"hours": 24, "failWindow": 30, "outsideMin": 360, "outsidePre": False, "outsideBox": 0, "edgePush": 3}})["vp"]
    assert (custom["failWindow"], custom["outsideMin"], custom["outsidePre"], custom["outsideBox"], custom["edgePush"]) == (30, 360, False, 0, 3)
    old = rt.clean_rule({**base, "vp": {"hours": 24, "failSecond": False, "edgeCalm": False, "failWindow": 30}})["vp"]
    assert old["failSecond"] is False and old["edgeCalm"] is False and "failWindow" not in old
    # Con la orden esperando en el borde, lo del extremo no entra (no lo usa)
    resting = rt.clean_rule({"name": "V", "tf": TF, "recipe": {"slots": [{"codes": ["VE"]}]}, "vp": {"veEntry": "resting", "edgePush": 3}})["vp"]
    assert "edgePush" not in resting
    fail, outside, edge = rt._vp11_rules(plain, TF)
    assert fail == {"window": 24, "reach": 0.5} and outside == {"bars": 32, "pre": True, "box": 6.0}
    assert edge == {"close": vp.EDGE_CLOSE, "push": 2.0, "turn": True}, "desde el motor 16, dentro del valor y hacia el POC"
    assert rt._vp11_rules(plain, 60)[1]["bars"] == 8 and rt._vp11_rules(plain, 240)[1]["bars"] == 2


# ------------------------------------------------------------------ el barrido de liquidaciones

T0 = 40 * DAY


def flat(n=200, price=100.0):
    return [{"t": T0 + k * MS, "o": price, "h": price + 0.5, "l": price - 0.5, "c": price, "delta": 0.0, "vol": 10.0} for k in range(n)]


def source(cells):
    """Una fuente con celdas (conocida, precio, usd de largos)."""
    cells = sorted(cells)
    data = {"known": np.array([c[0] for c in cells], np.int64), "start": np.array([c[0] - DAY for c in cells], np.int64),
            "end": np.array([c[0] for c in cells], np.int64), "low": np.array([c[1] for c in cells], float),
            "high": np.array([c[1] for c in cells], float), "long": np.array([c[2] for c in cells], float),
            "short": np.zeros(len(cells))}
    return [(data, {"id": "prueba", "ranges": [[0, 400 * DAY]], "first": 0, "cell_width": 0.0})]


def zone_events(bars, src, variant="pierce", forget=0, tf=TF):
    return [e for e in ls.events("X", bars, tf, 5, variant, 3, sources=src, what="zone", forget=forget) if e["code"] == "LIQ"]


def test_una_zona_barrida_no_vuelve_a_contar():
    bars = flat()
    bars[40]["l"] = 97.5   # Pasa el borde de abajo de la zona (97.9 a 98.0)
    bars[80]["l"] = 97.5   # El precio volvió a estar entero encima: lo de antes la barre otra vez (E-22)
    src = source([(T0 - DAY, 97.95, 5e6)])
    assert [e["t"] for e in zone_events(bars, src)] == [bars[40]["t"], bars[80]["t"]]
    assert [e["t"] for e in zone_events(bars, src, forget=ls.FORGET_BARS)] == [bars[40]["t"]]
    # El plazo va en velas: 20 velas de 15 minutos son 5 horas, y a las 40 velas la zona vuelve a contar
    assert [e["t"] for e in zone_events(bars, src, forget=20)] == [bars[40]["t"], bars[80]["t"]]


def test_la_zona_ya_barrida_se_ve_con_su_barrido():
    bars = flat()
    bars[40]["l"] = 97.5    # Barre la zona de 98
    bars[80]["l"] = 95.5    # Barre la de 96; la de 98 ya no cuenta, pero sigue a la vista
    src = source([(T0 - DAY, 97.95, 5e6), (T0 - DAY, 95.95, 4e6)])
    swept = zone_events(bars, src, forget=ls.FORGET_BARS)
    assert [e["t"] for e in swept] == [bars[40]["t"], bars[80]["t"]]
    rows = swept[1]["info"]["zones"]
    assert [row[:2] for row in rows] == [[97.9, 98.0], [95.9, 96.0]]
    assert rows[0][4] is False and rows[0][5] == [bars[40]["t"], 97.9] and rows[1][4] is True and rows[1][5] is None
    assert swept[1]["info"]["forget"] == ls.FORGET_BARS
    # Una vela que barre las dos a la vez: ninguna estaba ya barrida
    both = flat()
    both[40]["l"] = 95.5
    rows = [e["info"]["zones"] for e in zone_events(both, src, forget=ls.FORGET_BARS)]
    assert len(rows) == 2 and all(row[5] is None for zones in rows for row in zones)


def test_el_barrido_de_la_zona_pide_el_rechazo():
    src = source([(T0 - DAY, 97.95, 5e6)])
    back = flat()
    back[40].update(l=97.5, c=99.5)                       # Cierra de vuelta en la misma vela, en su mitad de arriba
    got = zone_events(back, src, "reject")
    assert [(e["t"], e["known"]) for e in got] == [(back[40]["t"], back[41]["t"])]
    later = flat()
    later[40].update(o=98.5, h=98.5, l=96.9, c=97.8)      # Mitad de arriba, todavía bajo el borde
    later[41].update(o=97.8, h=98.4, l=97.7, c=98.2)      # La siguiente cierra de vuelta
    assert [(e["t"], e["known"]) for e in zone_events(later, src, "reject")] == [(later[40]["t"], later[42]["t"])]
    low_half = flat()
    low_half[40].update(h=100.5, l=97.5, c=97.6)          # Cierra en su mitad de abajo: sin rechazo
    low_half[41].update(o=97.6, c=99.0, l=97.5)
    assert zone_events(low_half, src, "reject") == [] and len(zone_events(low_half, src, "pierce")) == 1


def test_sin_rechazo_la_zona_queda_barrida_igual():
    src = source([(T0 - DAY, 97.95, 5e6)])
    bars = flat()
    bars[40].update(h=100.5, l=97.5, c=97.6)  # Barre sin rechazo
    bars[80].update(l=97.5, c=99.5)           # Un rechazo después, en la misma zona: ya no tiene liquidez
    assert zone_events(bars, src, "reject", forget=ls.FORGET_BARS) == []
    assert [e["t"] for e in zone_events(bars, src, "reject")] == [bars[80]["t"]]


def test_el_barrido_de_un_swing_pide_el_rechazo():
    src = source([(T0 - DAY, 98.05, 5e6)])
    bars = flat()
    bars[20]["l"] = 98.0                       # Un mínimo único: el swing, dentro de la zona
    bars[40].update(l=97.0, c=99.5)            # Lo pasa y cierra de vuelta encima, en su mitad de arriba
    swing = lambda variant: [e for e in ls.events("X", bars, TF, 5, variant, 3, sources=src) if e["code"] == "LIQ"]  # noqa: E731
    assert [(e["t"], e["known"]) for e in swing("reject")] == [(bars[40]["t"], bars[41]["t"])]
    bars[40].update(c=97.5)                    # Cierra bajo el swing, en su mitad de abajo
    assert swing("reject") == [] and len(swing("pierce")) == 1


def test_la_regla_de_fabrica_es_el_rechazo_y_las_guardadas_traen_la_suya():
    raw = {"name": "L", "tf": TF, "recipe": {"slots": [{"codes": ["LIQ"]}]}}
    zone = rt.clean_rule({**raw, "liq": {"what": "zone"}})["liq"]
    assert zone["variant"] == "reject" and "forget" not in zone
    assert rt.clean_rule({**raw, "liq": {"what": "zone", "forget": 96}})["liq"]["forget"] == 96
    assert rt.clean_rule({**raw, "liq": {"what": "zone", "variant": "pierce"}})["liq"]["variant"] == "pierce"
    assert "forget" not in rt.clean_rule({**raw, "liq": {"what": "swing", "forget": 96}})["liq"]


def test_las_corridas_que_quedan_fuera_con_el_motor_11():
    def rule(codes, **extra):
        return rt.clean_rule({"name": "R", "tf": TF, "recipe": {"slots": [{"codes": [c]} for c in codes], "mode": "threshold", "min": 1}, **extra})

    assert rt.ENGINE >= 11  # Después vino el motor 12 (segunda revisión de la galería 3), que no toca estos elementos
    assert rt._touched_by_engine11(rule(["VF"])) and rt._touched_by_engine11(rule(["VX"])) and rt._touched_by_engine11(rule(["VE"]))
    assert not rt._touched_by_engine11(rule(["VE"], vp={"veEntry": "resting"})) and not rt._touched_by_engine11(rule(["VR"]))
    assert rt._touched_by_engine11(rule(["LIQ"], liq={"what": "zone", "variant": "pierce"}))
    assert not rt._touched_by_engine11(rule(["LIQ"], liq={"what": "swing", "variant": "pierce"}))
    assert not rt._touched_by_engine11(rule(["EX", "VH"]))
    assert rt._stale({"engine": 10, "rule": rule(["VX"])}) and not rt._stale({"engine": 11, "rule": rule(["VX"])})
    assert not rt._stale({"engine": 10, "rule": rule(["VR"])})


def test_cada_zona_se_dibuja_desde_que_empieza_a_verse(monkeypatch):
    """O-47 del protocolo de pruebas: la imagen dibujaba las zonas del barrido en toda la ventana."""
    bars = flat()
    T = [b["t"] for b in bars]
    src = source([(T[30], 97.95, 5e6), (T0 - DAY, 98.95, 3e6)])   # La de 98 se conoce en la vela 30; la de 99, antes
    monkeypatch.setattr(ls.liq_store, "_sources", lambda symbol: src)
    zones, _ = ls.zones_at("X", T[60], 100.0, src)
    rows = ls._zone_rows(zones)
    since = rt._liq_since("X", bars, T, {"t": T[60], "zones": rows}, 10)
    by_low = {row[0]: s for row, s in zip(rows, since)}
    assert by_low[97.9] == T[30] and by_low[98.9] == T[10]
