"""El Contexto OI de la cocina (oi_context.py) frente al del gráfico (oiContext.js), sin futuro, y sus bloques (04/12/2026)."""
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pytest

import kitchen
import oi_context

HERE = Path(__file__).resolve().parent


def market(n=900, seed=7):
    """Velas al azar con tramos, un OI que sube en los tramos y cae de golpe en algunas velas de mucho volumen."""
    rng = np.random.default_rng(seed)
    o, h, l, c, v, oi, real = [], [], [], [], [], [], []
    price, level, trend = 100.0, 1000.0, 0.0
    for i in range(n):
        if i % 60 == 0:
            trend = rng.choice([-0.15, 0.0, 0.15])
        op = price
        price = max(1.0, price + trend + rng.normal(0, 0.4))
        hi, lo = max(op, price) + abs(rng.normal(0, 0.25)), min(op, price) - abs(rng.normal(0, 0.25))
        vol = abs(rng.normal(100, 25)) * (1 + 0.04 * (i % 60) * (trend != 0))
        change = (1.5 if trend != 0 else 0.0) + rng.normal(0, 1.0)
        if rng.random() < 0.025:   # Una liquidación: el OI cae de golpe con mucho volumen y una vela fuerte
            vol *= 5
            change = -25 - rng.random() * 10
            price = op + rng.choice([-1, 1]) * 3
            hi, lo = max(op, price) + 1.5, min(op, price) - 1.5
        level += change
        o.append(op), h.append(hi), l.append(lo), c.append(price), v.append(vol), oi.append(level)
        real.append(float(np.sign(price - op) * vol * rng.uniform(0.3, 1.0)) if i % 7 else np.nan)
    arr = lambda x: np.array(x, dtype=float)
    return arr(o), arr(h), arr(l), arr(c), arr(v), arr(oi), arr(real)


@pytest.mark.skipif(shutil.which("node") is None, reason="sin node")
@pytest.mark.parametrize("use_real,cfg", [(False, {}), (True, {}), (False, {"window": 9, "requireVolume": False, "liqOiX": 2.0, "swingTolPct": 0.5})])
def test_la_cocina_calcula_lo_mismo_que_el_grafico(use_real, cfg):
    o, h, l, c, v, oi, real = market()
    rows = [{"timestamp": i, "open": o[i], "high": h[i], "low": l[i], "close": c[i], "volume": v[i], "oi": oi[i],
             "realDelta": (None if not use_real or not np.isfinite(real[i]) else real[i]),
             "estDelta": float(v[i] if c[i] > o[i] else -v[i] if c[i] < o[i] else 0.0), "inProgress": False} for i in range(len(c))]
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump({"rows": rows, "cfg": cfg}, f)
    run = subprocess.run(["node", str(HERE / "oi_context_parity.mjs"), f.name], capture_output=True, text=True, timeout=60, encoding="utf-8")
    Path(f.name).unlink(missing_ok=True)
    assert run.returncode == 0, run.stderr[-600:]
    page = json.loads(run.stdout)
    got = oi_context.compute(o, h, l, c, v, oi, real if use_real else None, cfg)
    assert page["state"] == got["state"].tolist()
    assert page["weak"] == got["weak"].tolist()
    assert page["liq"] == got["liq"].tolist()
    swing = [(-1 if got["swings"].get(i) is None else got["swings"][i]["index"]) if got["liq"][i] else -1 for i in range(len(c))]
    assert page["swing"] == swing
    # Que la prueba vea algo: respaldo de los dos lados y alguna liquidación
    assert (got["state"] == 1).any() and (got["state"] == -1).any() and (got["liq"] != 0).any()


def test_lo_ya_cerrado_no_cambia_al_llegar_velas_nuevas():
    o, h, l, c, v, oi, real = market(700, seed=11)
    full = oi_context.compute(o, h, l, c, v, oi, real)
    part = oi_context.compute(o[:500], h[:500], l[:500], c[:500], v[:500], oi[:500], real[:500])
    for key in ("state", "weak", "liq"):
        assert part[key].tolist() == full[key][:500].tolist()


def test_los_bloques_de_la_cocina_leen_el_contexto_oi(monkeypatch):
    o, h, l, c, v, oi, _ = market(800, seed=5)
    bars = [{"t": 1700000000000 + i * 3600000, "o": o[i], "h": h[i], "l": l[i], "c": c[i], "vol": v[i]} for i in range(len(c))]
    monkeypatch.setattr(kitchen.oi_history, "at_close", lambda symbol, b, tf, source="bybit", field="oi": oi[:len(b)])
    facts = kitchen.Facts("TEST", 60, bars)
    block = lambda bid, **p: kitchen.clean_block({"uid": bid, "id": bid, "p": p}, "step")
    ref = oi_context.compute(o, h, l, c, v, oi)
    # Respaldo a favor de un largo: las velas verdes del indicador; de un corto, las rojas
    assert facts.truth(block("oir"), 1).tolist() == (ref["state"] == 1).tolist()
    assert facts.truth(block("oir"), -1).tolist() == (ref["state"] == -1).tolist()
    # Nace el respaldo: la primera vela de cada tramo
    born = facts.truth(block("oin"), 1)
    assert born.sum() <= (ref["state"] == 1).sum() and all(ref["state"][i] == 1 and (i == 0 or ref["state"][i - 1] != 1) for i in np.flatnonzero(born))
    # Sin condiciones, todas las liquidaciones con lectura de ese lado; con la de swing, solo las que barrieron uno
    every = facts.truth(block("oil", zona="no", smc="no", swing="no"), 1)
    assert every.tolist() == (ref["liq"] == 1).tolist() and every.any()
    at_swing = facts.truth(block("oil", zona="no", smc="no", swing="si"), 1)
    assert at_swing.tolist() == [bool(ref["liq"][i] == 1 and ref["swings"].get(i) is not None) for i in range(len(c))]
    # Sin datos de liquidaciones de la moneda, la condición de zona sola no deja ninguna
    assert not facts.truth(block("oil", zona="si", smc="no", swing="no"), 1).any()
    # El delta real espera el almacén de trades: el bloque lo dice
    assert kitchen.block_flow(block("oil", src="real")) and not kitchen.block_flow(block("oil"))


def test_sin_oi_de_la_moneda_no_se_cumple_nada():
    o, h, l, c, v, _, _ = market(300)
    bars = [{"t": 1700000000000 + i * 3600000, "o": o[i], "h": h[i], "l": l[i], "c": c[i], "vol": v[i]} for i in range(len(c))]
    facts = kitchen.Facts("NOEXISTE", 60, bars)
    for bid in ("oir", "oin", "oil"):
        assert not facts.truth(kitchen.clean_block({"uid": bid, "id": bid, "p": {}}, "step"), 1).any()


def test_en_vivo_las_ultimas_velas_toman_el_oi_de_bybit(monkeypatch):
    """El archivo de 5 minutos se pone al día al arrancar el backend: en la suite, lo que le falta al final sale de Bybit
    (kitchen.OI_LIVE), con la misma regla de cierre (cada dato vale 5 minutos después de su marca)."""
    o, h, l, c, v, oi, _ = market(400, seed=3)
    step = 3600000
    bars = [{"t": 1700000000000 + i * step, "o": o[i], "h": h[i], "l": l[i], "c": c[i], "vol": v[i]} for i in range(len(c))]
    cut = 350
    stale = oi.copy()
    stale[cut:] = np.nan
    monkeypatch.setattr(kitchen.oi_history, "at_close", lambda symbol, b, tf, source="bybit", field="oi": stale[:len(b)])
    monkeypatch.setattr(kitchen.flow_filters, "oi_at_close", lambda symbol, b, tf: None)
    asked = []
    # Bybit da un dato cada 5 minutos: el de la marca cierre - 5 min es el OI de esa vela
    times = np.array([b["t"] + step - kitchen.oi_history.LAG_MS for b in bars], dtype=np.int64)
    monkeypatch.setattr(kitchen, "OI_LIVE", lambda symbol, start, end: (asked.append((start, end)), (times, oi))[1])
    facts = kitchen.Facts("TEST", 60, bars)
    got = facts.oi_close()
    assert asked and asked[0][0] <= bars[cut]["t"]
    assert np.allclose(got, oi)
    # Sin la suite (App 1), esas velas quedan sin OI
    monkeypatch.setattr(kitchen, "OI_LIVE", None)
    assert np.isnan(kitchen.Facts("TEST", 60, bars).oi_close()[cut:]).all()


def test_es_rapido_con_las_velas_de_un_pedido():
    """04/12: la vuelta vela por vela tardaba 7.6 s en 48,000 velas de 5m, y el armado (App 1) y la central (suite) lo
    repiten con cada vela nueva, en cada moneda: la suite dejó de responder. Con ventanas de numpy, menos de 1 s."""
    import time
    n = 48000
    rng = np.random.default_rng(1)
    c = 100 + np.cumsum(rng.normal(0, 0.3, n))
    o = np.r_[c[0], c[:-1]]
    h, l = np.maximum(o, c) + 0.2, np.minimum(o, c) - 0.2
    v = np.abs(rng.normal(100, 30, n))
    oi = 1000 + np.cumsum(rng.normal(0, 2, n))
    t0 = time.time()
    oi_context.compute(o, h, l, c, v, oi)
    assert time.time() - t0 < 1.0
