"""Tablero de estrategias: celdas, criterio, lectura y orden. Uso: python -m pytest tests/test_strategy_board.py"""
import math

import pytest

import strategy_board as sb


def stats(rs, sides=None, base=0.0, leg=0.0, year="2024", quarters=None, ds=None):
    """El resumen de una corrida. ds: la ventaja de cada trade sobre el azar de su trimestre y lado (sin ella, no hay ese control)."""
    sides = sides or [1] * len(rs)
    out = {"n": len(rs), "sum": sum(rs), "sumsq": sum(r * r for r in rs), "wins": sum(1 for r in rs if r > 0),
           "longN": sum(1 for d in sides if d > 0), "longSum": sum(r for r, d in zip(rs, sides) if d > 0),
           "shortN": sum(1 for d in sides if d < 0), "shortSum": sum(r for r, d in zip(rs, sides) if d < 0),
           "years": {year: [len(rs), sum(rs)]}, "quarters": quarters or {},
           "base": {"avgR": base, "seR": 0.01}, "leg": {"avgR": leg, "seR": 0.01}}
    if ds is not None:
        out.update(sumD=sum(ds), sumsqD=sum(d * d for d in ds))
    return out


def test_la_celda_junta_las_monedas_como_el_informe_todas():
    a, b = [1.0, -1.0, 2.0, -1.0] * 30, [0.5, -1.0] * 40
    cell = sb._pool([("AAA", stats(a, base=0.1)), ("BBB", stats(b, base=-0.2))])
    rs = a + b
    mean = sum(rs) / len(rs)
    se = math.sqrt(sum((r - mean) ** 2 for r in rs) / (len(rs) - 1) / len(rs))
    control = (len(a) * 0.1 + len(b) * -0.2) / len(rs)  # El azar de cada moneda pesa por sus trades
    assert cell["n"] == len(rs) and cell["avgR"] == pytest.approx(mean, abs=1e-3) and cell["seR"] == pytest.approx(se, abs=1e-4)
    assert cell["edge"]["r"] == pytest.approx(mean - control, abs=1e-3) and cell["edge"]["control"] == pytest.approx(control, abs=1e-3)
    assert cell["positive"] == 1 and cell["topCoin"]["symbol"] == "AAA"


WIN = [1.0, -0.5] * 200     # +0.25 R por trade
TREND = [r - 0.24 for r in WIN]  # Contra un azar de su trimestre y lado de +0.24: casi nada


def test_la_pared_es_el_azar_y_el_trimestre_y_el_tramo_son_informacion():
    """Desde el 29/11 (pedido del usuario): pasa con R positivo, 30 trades o más y ventaja con margen sobre el azar."""
    both = sb._pool([("A", stats(WIN, base=0.0, leg=0.0, ds=WIN))])
    assert both["pass"] and both["beatsQuarter"] is True and both["beatsLeg"] is True and "lacks" not in both
    # Le gana al azar, pero ni a seguir el tramo ni al azar de su trimestre y lado: pasa igual, y lo dice
    market = sb._pool([("A", stats(WIN, base=0.0, leg=0.24, ds=TREND))])
    assert market["pass"] and market["beatsLeg"] is False and market["beatsQuarter"] is False
    # El tramo solo vale si lo tienen todas las monedas con trades: sin él no dice nada del tramo
    no_leg = stats(WIN)
    no_leg["leg"] = None
    cell = sb._pool([("A", no_leg), ("B", stats(WIN))])
    assert cell["legMissing"] and cell["pass"] and cell["beatsLeg"] is None and cell["beatsQuarter"] is None
    # Lo que le falta a una que no pasa, en orden: los trades, ganar y el azar
    few = sb._pool([("A", stats([2.0, -0.5] * 10, base=-0.5, leg=-0.5))])
    assert few["n"] == 20 and few["edge"]["low"] > 0 and not few["pass"] and few["lacks"].startswith("tiene menos de 30")
    lose = sb._pool([("A", stats([0.5, -1.0] * 200, base=-0.6, leg=-0.6))])  # Pierde, aunque pierda menos que el azar
    assert not lose["pass"] and lose["lacks"] == "pierde"
    like_chance = sb._pool([("A", stats(WIN, base=0.24, leg=0.0))])
    assert not like_chance["pass"] and like_chance["lacks"] == "no le gana al azar con margen"


def test_la_lectura_dice_si_ademas_le_gana_a_su_trimestre_y_a_la_tendencia():
    item = _strategy("Sigue el tramo", {
        "1": {"base": [("A", stats(WIN, ds=WIN)), ("B", stats(WIN, ds=WIN))]},
        "2": {"new": [("C", stats(WIN, leg=0.24, ds=TREND)), ("D", stats(WIN, leg=0.24, ds=TREND))]},
    })
    found = sb.analyze(item)
    assert found["tone"] == "good" and found["failed"] == 0 and found["passed"] == 1
    assert found["verdict"] == ("Pasa 1 comprobación y le falta la fase 3; no le gana ni a su trimestre ni a la tendencia:"
                                " gana lo que da el mercado")
    texts = [p["text"] for p in found["points"]]
    assert any(t.endswith("Pasa, y le gana también a su trimestre y a la tendencia.") for t in texts)
    assert any(t.endswith("Pasa, y no le gana ni a su trimestre ni a la tendencia: gana lo que da el mercado.") for t in texts)
    item["cells"]["3"] = {"new": sb._pool([("C", stats(WIN, ds=WIN)), ("D", stats(WIN, ds=WIN))])}
    assert sb.analyze(item)["verdict"] == ("Pasa todas las comprobaciones, incluida la fase 3; le gana también a su trimestre"
                                           " en 1 de 2 y a la tendencia en 1 de 2")


def test_el_orden_pone_antes_lo_que_ademas_le_gana_a_su_trimestre_y_a_la_tendencia():
    q = {"2024-1": [100, 30.0, 10.0], "2024-2": [100, 20.0, 5.0], "2024-3": [100, 25.0, -2.0]}
    explore = {"1": {"base": [("A", stats(WIN)), ("B", stats(WIN))]}}
    both = _strategy("Les gana", {**explore, "2": {"new": [("C", stats(WIN, quarters=q, ds=WIN)), ("D", stats(WIN, ds=WIN))]}}, "t")
    market = _strategy("Lo del mercado", {**explore, "2": {"new": [("C", stats(WIN, leg=0.24, ds=TREND)), ("D", stats(WIN, leg=0.24, ds=TREND))]}}, "g")
    fell = _strategy("Cae", {**explore, "2": {"new": [("C", stats([0.1, -0.2] * 100)), ("D", stats([0.1, -0.2] * 100))]}}, "c")
    for s in (both, market, fell):
        s["analysis"] = sb.analyze(s)
    ranking = sb.rank([fell, market, both])
    assert [r["key"] for r in ranking] == ["t", "g", "c"]
    # Cada estrategia cuenta sus trimestres: antes del 29/11 salían los de la última revisada
    assert ranking[0]["why"].endswith("2 de 3 trimestres a favor") and "trimestres a favor" not in ranking[1]["why"]
    assert "gana lo que da el mercado" in ranking[1]["why"]


def _strategy(name, cells, key="k"):
    return {"key": key, "name": name, "names": [name], "rule": {}, "tf": 240, "lastAt": 0, "runs": 1,
            "cells": {p: {g: sb._pool(items) for g, items in groups.items()} for p, groups in cells.items()}}


def test_la_lectura_dice_que_cayo_y_de_que_lado_esta_la_ventaja():
    good = [1.0, -0.5] * 100
    sides = [1, -1] * 100
    shorts_only = [(-0.5 if d > 0 else 1.5) for d in sides]
    item = _strategy("Regla", {
        "1": {"base": [("A", stats(good, sides)), ("B", stats(good, sides))]},
        "2": {"new": [("C", stats(shorts_only, sides)), ("D", stats(shorts_only, sides))]},
        "3": {"new": [("C", stats([0.1, -0.2] * 100, sides, base=0.0))]},
    })
    found = sb.analyze(item)
    assert found["verdict"].startswith("Cayó en la fase 3")
    texts = " ".join(p["text"] for p in found["points"])
    assert "La ventaja está en los cortos" in texts


def test_el_orden_pone_primero_lo_que_no_cayo_y_deja_fuera_una_sola_moneda():
    good, bad = [1.0, -0.5] * 100, [0.1, -0.2] * 100
    passed = _strategy("Pasa", {"1": {"base": [("A", stats(good)), ("B", stats(good))]}, "2": {"new": [("C", stats(good)), ("D", stats(good))]}}, "p")
    fell = _strategy("Cae", {"1": {"base": [("A", stats(good)), ("B", stats(good))]}, "2": {"new": [("C", stats(bad)), ("D", stats(bad))]}}, "c")
    single = _strategy("Una", {"1": {"base": [("A", stats(good))]}}, "u")
    for s in (passed, fell, single):
        s["analysis"] = sb.analyze(s)
    order = [r["key"] for r in sb.rank([fell, single, passed])]
    assert order == ["p", "c"]
