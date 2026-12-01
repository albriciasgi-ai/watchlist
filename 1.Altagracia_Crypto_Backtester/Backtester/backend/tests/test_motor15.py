"""
Motor 15 del probador (01/12/2026): lo que decidió el usuario en la tercera revisión de la galería 4 del protocolo de
pruebas (pruebas_backtesting/revision_visual/G4_RESPUESTAS.md, sección 7): el barrido real es la mayor orden de la vela
que cruza 4 celdas seguidas del step de análisis o más (antes bastaban 3 precios). El umbral relativo y la dominancia del
motor 9 no cambian.

Uso: python -m pytest tests/test_motor15.py
"""
import numpy as np

import of_elements as oe
import rule_tester as rt

PS, QS = 10, 1000


def _flow(orders):
    """Un minuto (el 100) con las órdenes (lado, BTC, precio de, precio a, precios cruzados)."""
    return {"info": np.array([PS, QS, 1, 4]), "m": np.array([100]), "dmx": np.array([0]), "dmn": np.array([0]),
            "ot": np.array([100 * 60000 + k for k in range(len(orders))]),
            "os": np.array([o[0] for o in orders]), "oq": np.array([int(o[1] * QS) for o in orders]),
            "op0": np.array([int(o[2] * PS) for o in orders]), "op1": np.array([int(o[3] * PS) for o in orders]),
            "on": np.array([o[4] for o in orders])}


def _sweep(orders, step):
    f = {"step": step}
    oe._flow_facts(_flow(orders), f, 100, 1, np.array([0.0]))
    return f


def test_el_barrido_real_pide_4_celdas_del_step_de_analisis():
    assert oe.SWEEP_MIN_CELLS == 4
    # La 587 de la galería: 12 precios, pero solo 2 celdas de 5 USD (51627.5 a 51631)
    assert "sweep_real" not in _sweep([(-1, 44.4, 51627.5, 51631.0, 12)], 5.0)
    # La 315: 4 celdas de 2 USD (17690 a 17696.5) sigue
    f = _sweep([(1, 100.0, 17690.0, 17696.5, 20)], 2.0)
    assert f["sweep_real"][2:4] == (17690.0, 17696.5)
    # Con celdas de 1 USD, la misma orden de la 587 cruza 5 y vale
    assert "sweep_real" in _sweep([(-1, 44.4, 51627.5, 51631.0, 12)], 1.0)


def test_es_la_mayor_orden_que_cruza_4_celdas_no_la_mayor_de_la_vela():
    orders = [(-1, 300.0, 1000.0, 1004.0, 9),   # La mayor, pero en 2 celdas de 5 USD
              (1, 20.0, 1000.0, 1019.0, 40),     # Cruza 4 celdas: es el barrido
              (1, 10.0, 1000.0, 1030.0, 60)]     # Cruza 7, pero es menor
    f = _sweep(orders, 5.0)
    assert f["sweep_real"][1] == 1 and f["sweep_real"][3] == 1019.0
    assert f["big"][1] == -1, "la orden grande sigue siendo la mayor de la vela"


def test_hacen_falta_3_precios_como_antes():
    assert "sweep_real" not in _sweep([(1, 50.0, 1000.0, 1004.0, 2)], 1.0)


def test_el_motor_15_deja_fuera_solo_las_corridas_del_barrido_real():
    def record(engine, codes):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}}}

    assert rt.ENGINE >= 15
    assert rt._stale(record(14, ("BR",))) and not rt._stale(record(15, ("BR",)))
    for code in ("GR", "RL", "EX", "SW"):
        assert not rt._stale(record(14, (code,))), f"{code} no cambió con el motor 15"
    assert rt.SPAN_VERSION >= 5
