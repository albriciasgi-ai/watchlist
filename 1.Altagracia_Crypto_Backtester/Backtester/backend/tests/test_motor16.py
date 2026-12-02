"""
Motor 16 del probador (02/12/2026): lo que decidió el usuario en la segunda revisión de la galería 5 del protocolo de
pruebas (pruebas_backtesting/revision_visual/G5_RESPUESTAS.md, sección 8). Sus tres No del extremo del valor («debería
apuntar al poc anterior, acá va para el otro lado») tenían la vela de la señal alejándose del POC y cerrando apenas fuera
del valor. Ahora el extremo tras tocar el borde pide que la vela cierre:
- dentro del valor (en el motor 11, a 0.5 ATR o menos del borde);
- hacia el POC: verde en un largo (en el VAL), roja en un corto (en el VAH).
Como en el motor 11, una vela que toca el borde sin cumplirlo no lo gasta.

Uso: python -m pytest tests/test_motor16.py
"""
import rule_tester as rt
import vp_sessions as vp

TF = 15
MS = TF * 60000
DAY = vp.DAY_MS
PHASE = {"phase": 1, "from": "2020-01-01", "to": "2020-01-31"}
LEVELS = {0: {"poc": 100.0, "vah": 102.0, "val": 98.0, "high": 104.0, "low": 96.0, "shape": "D"}}  # La sesión del día 0
EDGE11 = {"close": 0.5, "push": 2.0}  # El motor 11: cualquier color, a 0.5 ATR o menos
EDGE16 = {"close": vp.EDGE_CLOSE, "push": vp.EDGE_PUSH, "turn": vp.EDGE_TURN}


def day(prices, start=DAY):
    """Velas de 15m: cada precio es (apertura, máximo, mínimo, cierre) o un número para una vela plana."""
    bars = []
    for k, p in enumerate(prices):
        o, h, l, c = p if isinstance(p, tuple) else (p, p + 0.2, p - 0.2, p)
        bars.append({"t": start + k * MS, "o": o, "h": h, "l": l, "c": c, "delta": 0.0, "vol": 10.0})
    return bars


def found(bars, **kwargs):
    atr = [1.0] * len(bars)
    return [((e["t"] - DAY) // MS, e["dir"]) for e in vp.events(bars, TF, LEVELS, 24, atr=atr, **kwargs) if e["code"] == "VE"]


RED_IN = (100, 100.1, 97.9, 98.1)       # Toca el VAL (98) y cierra dentro, pero roja: todavía baja
GREEN_IN = (98.1, 98.6, 97.95, 98.5)    # La siguiente toca el VAL, cierra dentro y verde: ya sube hacia el POC


def test_las_cifras_de_fabrica():
    assert (vp.EDGE_CLOSE, vp.EDGE_PUSH, vp.EDGE_TURN) == (0.0, 2.0, True)


def test_la_vela_de_la_senal_ya_va_hacia_el_poc():
    bars = day([100, 100, 100, RED_IN, GREEN_IN, 99])
    assert found(bars, edge=EDGE11) == [(3, 1)], "el motor 11: la roja que toca el VAL"
    assert found(bars, edge=EDGE16) == [(4, 1)], "la roja no gasta el borde: la señal es la verde que sigue"
    assert found(bars, edge={**EDGE16, "turn": False}) == [(3, 1)], "sin pedir el color, la roja vale (cierra dentro)"
    # Sin una vela verde que toque el VAL después, no hay señal
    assert found(day([100, 100, 100, RED_IN, 99, 99]), edge=EDGE16) == []


def test_un_corto_en_el_vah_pide_la_vela_roja():
    green_up = (101.6, 102.3, 101.5, 101.9)   # Toca el VAH (102) y cierra dentro, pero verde: todavía sube
    red_down = (101.9, 102.1, 101.4, 101.6)   # La siguiente toca el VAH y cierra dentro, roja: ya baja hacia el POC
    bars = day([100, 100.5, 101, green_up, red_down, 101])
    assert found(bars, edge=EDGE11) == [(3, -1)]
    assert found(bars, edge=EDGE16) == [(4, -1)]


def test_un_cierre_fuera_del_valor_ya_no_cuenta():
    green_out = (97.5, 97.9, 97.4, 97.7)      # Verde, pero cierra 0.3 ATR bajo el VAL: fuera del valor
    green_back = (97.7, 98.4, 97.6, 98.3)     # La siguiente toca el VAL y cierra dentro, verde
    bars = day([99, 98.8, 98.5, green_out, green_back, 99])
    assert found(bars, edge=EDGE11) == [(3, 1)], "el motor 11 dejaba 0.5 ATR fuera"
    assert found(bars, edge=EDGE16) == [(4, 1)]
    assert found(bars, edge={**EDGE16, "close": 0.5}) == [(3, 1)], "con la tolerancia de antes, la verde de fuera vale"
    # Cerrar justo en el borde es cerrar dentro
    on_border = (97.6, 98.2, 97.5, 98.0)
    assert found(day([99, 98.8, 98.5, on_border, 99]), edge=EDGE16) == [(3, 1)]
    # Una vela sin cuerpo no va hacia ningún lado: no es la señal
    assert found(day([99, 98.8, 98.5, (98.0, 98.2, 97.8, 98.0), 99]), edge=EDGE16) == []


def test_las_reglas_del_motor_16_en_el_probador(monkeypatch):
    monkeypatch.setattr(rt.fs, "minutes", lambda *a: None)
    monkeypatch.setattr(rt, "_vp_levels", lambda *a: LEVELS)
    filler = day([100] * 96, start=0)
    prices = [100, 100, 100, RED_IN, GREEN_IN, 99]

    def signals(**vp_extra):
        rt._extra.clear()
        span = {"bars": filler + day(prices + [101] * 60), "events": []}
        rule = rt.clean_rule({"name": "V", "tf": TF, "recipe": {"slots": [{"codes": ["VE"]}]}, "vp": {"hours": 24, **vp_extra},
                              "stop": {"type": "atr", "atr": 1.0}, "exit": {"targetR": None, "horizon": 4}, "cooldown": 0})
        return [(t["signal"] - DAY) // MS for t in rt.run("X", rule, span, PHASE, None, base=False)["trades"]]

    # El relleno plano deja un ATR chico (unos 0.4): el impulso de fábrica (2 ATR) sacaría las dos velas, así que se abre
    assert signals(edgePush=50) == [4], "de fábrica, la vela verde"
    assert signals(edgePush=50, edgeTurn=False, edgeClose=0.5) == [3], "con lo del motor 11, la roja"
    assert signals(edgeCalm=False) == [3], "sin las condiciones, la primera vela que toca"
    assert signals() == [], "con el impulso de fábrica, las dos llegan con impulso"


def test_lo_del_motor_16_entra_a_la_regla_solo_si_no_es_de_fabrica():
    base = {"name": "V", "tf": TF, "recipe": {"slots": [{"codes": ["VE"]}]}}
    plain = rt.clean_rule({**base, "vp": {"hours": 24}})
    assert not {"edgeClose", "edgeTurn"} & set(plain["vp"])
    same = rt.clean_rule({**base, "vp": {"hours": 24, "edgeClose": 0, "edgeTurn": True}})
    assert rt.rule_hash("X", same) == rt.rule_hash("X", plain)
    old = rt.clean_rule({**base, "vp": {"hours": 24, "edgeClose": 0.5, "edgeTurn": False}})["vp"]
    assert (old["edgeClose"], old["edgeTurn"]) == (0.5, False)
    assert rt._vp11_rules(plain["vp"], TF)[2] == {"close": 0.0, "push": 2.0, "turn": True}
    assert rt._vp11_rules(old, TF)[2] == {"close": 0.5, "push": 2.0, "turn": False}
    # Sin las condiciones (la primera vela que toca) o con la orden esperando, edgeTurn no entra: no lo usan
    calm_off = rt.clean_rule({**base, "vp": {"hours": 24, "edgeCalm": False, "edgeTurn": False}})["vp"]
    assert calm_off["edgeCalm"] is False and "edgeTurn" not in calm_off and rt._vp11_rules(calm_off, TF)[2] is None
    resting = rt.clean_rule({**base, "vp": {"hours": 24, "veEntry": "resting", "edgeTurn": False}})["vp"]
    assert "edgeTurn" not in resting


def test_el_motor_16_deja_fuera_solo_las_corridas_del_extremo_tras_tocar():
    def record(engine, codes, **vp_extra):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}, "vp": {"hours": 24, **vp_extra}}}

    assert rt.ENGINE >= 16
    assert rt._stale(record(15, ("VE",))) and not rt._stale(record(16, ("VE",)))
    assert rt._stale(record(15, ("VE",), edgeClose=0.25)), "con otra tolerancia también: ahora pide el color"
    assert not rt._stale(record(15, ("VE",), veEntry="resting")), "la orden esperando no cambió"
    assert not rt._stale(record(15, ("VE",), edgeCalm=False)), "la primera vela que toca no cambió"
    for code in ("VR", "VF", "VX"):
        assert not rt._stale(record(15, (code,))), f"{code} no cambió con el motor 16"
