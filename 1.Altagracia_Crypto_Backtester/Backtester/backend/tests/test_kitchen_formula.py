"""El bloque por fórmula de la cocina (kitchen_formula.py, 04/12/2026)."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import kitchen  # noqa: E402
import kitchen_formula as kf  # noqa: E402


def walk(n, seed=7):
    rng = np.random.default_rng(seed)
    price = 100 + np.cumsum(rng.normal(0, 1, n))
    bars = []
    for i, c in enumerate(price):
        o = price[i - 1] if i else c
        bars.append({"t": 1_700_000_000_000 + i * 3_600_000, "o": float(o), "h": float(max(o, c) + 0.5), "l": float(min(o, c) - 0.5),
                     "c": float(c), "vol": float(100 + rng.integers(0, 50)), "delta": 0.0})
    return bars


@pytest.mark.parametrize("text", [
    "cierre > ema(cierre, 50)",
    "close > ema(close, 50) and volume > 2 * avg(ref(volume, 1), 20)",
    "(cierre - ant(cierre, 10)) * lado > 2 * atr",
    "rsi(cierre, 14) < 30 o hora = 13",
    "no cruza_arriba(cierre, media(cierre, 20))",
    "maximo(alto, 5) - minimo(bajo, 5) <= 1.5 * atr y dia != 6",
    "cierre > ema(cierre, 20) && !(volumen < mediana(volumen, 50))",
    "delta > 0",
])
def test_formulas_que_valen(text):
    assert kf.check(text)["ok"], kf.check(text)["error"]


@pytest.mark.parametrize("text, piece", [
    ("", "vacía"),
    ("cierre", "sí o no"),
    ("cierre + 1", "sí o no"),
    ("precio > 1", "no es una serie"),
    ("ema > 1", "no es una serie"),
    ("__import__('os').system('x') > 0", "función"),
    ("cierre.real > 0", "Attribute"),
    ("cierre[1] > 0", "Subscript"),
    ("ema(cierre, n) > 0", "entero fijo"),
    ("ema(cierre, 2.5) > 0", "entero fijo"),
    ("ema(cierre, 5000) > 0", "van de"),
    ("ant(cierre, -1) > 0", "entero fijo"),   # Un número negativo es una resta: no hay forma de pedir el futuro
    ("ema(cierre) > 0", "lleva 2"),
    ("cierre > 'x'", "números"),
    ("lambda: 1", "Lambda"),
    ("cierre > (ema(cierre, 5)", "No se entiende"),
])
def test_formulas_que_no_valen_dicen_por_que(text, piece):
    out = kf.check(text)
    assert not out["ok"] and piece in out["error"], out


def test_el_calculo_es_el_esperado():
    c = np.array([1, 2, 3, 2, 1, 5, 6.0])
    s = {"C": c, "SIDE": np.ones(7)}
    assert kf.evaluate("cierre > ant(cierre, 1)", s, 7).tolist() == [False, True, True, False, False, True, True]
    # Sin dato todavía (la primera vela no tiene anterior): no cuenta, ni con «no» delante
    assert kf.evaluate("no (cierre > ant(cierre, 1))", s, 7).tolist() == [False, False, False, True, True, False, False]
    assert kf.evaluate("maximo(cierre, 3) = 3", s, 7).tolist() == [False, False, True, True, True, False, False]
    assert kf.evaluate("media(cierre, 2) = 2.5", s, 7).tolist() == [False, False, True, True, False, False, False]
    assert kf.evaluate("cruza_arriba(cierre, 2.5)", s, 7).tolist() == [False, False, True, False, False, True, False]
    assert kf.evaluate("(cierre > 2) * 3 + 1 = 4", s, 7).tolist() == [False, False, True, False, False, True, True]
    # Una división por cero no vale
    assert not kf.evaluate("1 / (cierre - cierre) > 0", s, 7).any()


def test_la_ema_y_el_rsi_coinciden_con_los_del_probador():
    bars = walk(600)
    facts = kitchen.Facts("TEST", 60, bars)
    mine = kf.Calc({"C": facts.C}, facts.n)
    ema = mine._arr(mine.node(kf.parse("ema(cierre, 50) > 0").left))
    other = facts.line("e50")
    both = np.isfinite(ema) & np.isfinite(other)
    assert both.sum() > 500
    assert np.allclose(ema[both], other[both], rtol=1e-6)


def test_lo_ya_cerrado_no_cambia_al_llegar_velas_nuevas():
    """Sin futuro: la fórmula en las primeras 400 velas da lo mismo con 400 que con 700 velas."""
    bars = walk(700)
    text = ("cierre > ema(cierre, 20) y volumen > mediana(ant(volumen, 1), 30) o rsi(cierre, 14) < 35 "
            "o cruza_abajo(cierre, media(cierre, 10)) y desv(cierre, 20) > atr / 2")
    for fid in ("fx", "fxe"):
        block = kitchen.clean_block({"uid": "x", "id": fid, "p": {"f": text}}, "step")
        short = kitchen.Facts("TEST", 60, bars[:400]).truth(block, 1)
        full = kitchen.Facts("TEST", 60, bars).truth(block, 1)
        assert short.any()
        assert (short == full[:400]).all()


def test_el_bloque_en_la_cocina():
    bars = walk(500)
    facts = kitchen.Facts("TEST", 60, bars)
    text = "(cierre - ema(cierre, 20)) * lado > 0"
    block = kitchen.clean_block({"uid": "x", "id": "fx", "p": {"f": text, "dir": "favor"}}, "ctx")
    assert block["p"] == {"f": text, "dir": "favor"} and block["conv"] is None
    up, down = facts.truth(block, 1), facts.truth(block, -1)
    line = facts.line("e20")
    ok = np.isfinite(line)
    assert (up == (ok & (facts.C > np.where(ok, line, 0)))).all()
    assert (down == (ok & (facts.C < np.where(ok, line, 0)))).all()
    # «contra» le da la vuelta al lado
    contra = kitchen.clean_block({"uid": "x", "id": "fx", "p": {"f": text, "dir": "contra"}}, "ctx")
    assert (facts.truth(contra, 1) == down).all()
    # El evento: solo la vela en que pasa de no a sí
    event = kitchen.clean_block({"uid": "y", "id": "fxe", "p": {"f": text}}, "step")
    fired = facts.truth(event, 1)
    assert fired.sum() and (fired[1:] == (up[1:] & ~up[:-1])).all()
    # En el contexto, un evento cuenta si ocurrió hace poco
    assert kitchen.clean_block({"uid": "y", "id": "fxe", "p": {"f": text}}, "ctx")["conv"] == "recent"
    # Una fórmula que no vale se guarda, pero no se cumple nunca
    bad = kitchen.clean_block({"uid": "z", "id": "fx", "p": {"f": "precio > 1"}}, "step")
    assert bad and not facts.truth(bad, 1).any()


def test_la_fórmula_con_delta_pide_el_almacén_de_trades():
    with_delta = kitchen.clean_block({"uid": "x", "id": "fx", "p": {"f": "delta > 0"}}, "step")
    without = kitchen.clean_block({"uid": "x", "id": "fx", "p": {"f": "volumen > 0"}}, "step")
    assert kitchen.block_flow(with_delta) and not kitchen.block_flow(without)


def test_el_catalogo_conoce_el_bloque():
    catalog = kitchen.catalog()
    states = {b["id"]: b for b in catalog["states"]}
    events = {b["id"]: b for b in catalog["events"]}
    assert states["fx"]["p"]["f"]["text"] and events["fxe"]["p"]["f"]["text"]
    assert "cierre" in catalog["formula"]["series"] and "ema" in catalog["formula"]["funcs"]


def test_una_estrategia_con_fórmulas_se_evalúa_entera():
    bars = walk(800)
    rows = [[b["t"], b["o"], b["h"], b["l"], b["c"], b["vol"]] for b in bars]
    doc = {"side": "both",
           "ctx": [{"id": "fx", "p": {"f": "(cierre - ema(cierre, 50)) * lado > 0"}}],
           "gat": [{"mode": "all", "win": 5, "blocks": [{"id": "fxe", "p": {"f": "(cierre - ant(cierre, 5)) * lado > atr"}}]}]}
    out = kitchen.evaluate("TEST", 60, rows, doc, view=600)
    assert out["success"], out
