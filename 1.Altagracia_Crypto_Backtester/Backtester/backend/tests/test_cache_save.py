"""El caché de las fases se guarda sin chocar (02/12): dos pedidos que arman la misma fase a la vez daban
«PermissionError: [WinError 32]» al cambiar de nombre el temporal."""
import threading
import time

import numpy as np

import rule_tester as rt


def test_varios_hilos_guardan_el_mismo_archivo_sin_error(tmp_path):
    path = tmp_path / "cache" / "BTCUSDT_15_f1.npz"
    errors, done = [], []

    def save(k):
        try:
            done.append(rt.save_npz(path, t=np.arange(20000) + k))
        except Exception as e:      # noqa: BLE001
            errors.append(e)

    threads = [threading.Thread(target=save, args=(k,)) for k in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert not errors and all(done)
    with np.load(path) as z:
        assert len(z["t"]) == 20000
    assert not list(path.parent.glob("*.tmp.npz")), "No quedan temporales"


def test_con_el_archivo_abierto_por_otro_reintenta(tmp_path):
    path = tmp_path / "a.npz"
    rt.save_npz(path, x=np.arange(3))
    handle = open(path, "rb")                  # En Windows, un archivo abierto no se puede reemplazar
    threading.Timer(0.3, handle.close).start()
    assert rt.save_npz(path, x=np.arange(5))
    with np.load(path) as z:
        assert len(z["x"]) == 5


def test_la_misma_fase_pedida_a_la_vez_se_arma_una_sola_vez(tmp_path, monkeypatch):
    calls = []

    def fake_detect(symbol, tf, a, b, end, *args, **kw):
        calls.append(a)
        time.sleep(0.05)
        return {"bars": [{"t": a, "o": 1, "h": 2, "l": 0.5, "c": 1.5, "delta": 0.0, "vol": 1.0}], "events": []}

    monkeypatch.setattr(rt.oe, "detect", fake_detect)
    monkeypatch.setattr(rt, "_span_path", lambda *a: tmp_path / "span.npz")
    monkeypatch.setattr(rt, "_on_candles", lambda *a: False)
    monkeypatch.setattr(rt, "_store_settled", lambda *a: True)
    rt._spans.clear()
    phase = {"start": 0, "end": rt.CHUNK_DAYS * rt.oe.DAY_MS * 3}
    rule = {"target": 0.05, "volFilter": 2.0}
    out, errors = [], []

    def run():
        try:
            out.append(rt.detect_span("BTCUSDT", 15, phase, rule))
        except Exception as e:      # noqa: BLE001
            errors.append(e)

    threads = [threading.Thread(target=run) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    rt._spans.clear()
    assert not errors and len(out) == 4
    assert len(calls) == 3, f"La fase se armó {len(calls) // 3} veces"
    assert all(o is out[0] for o in out)
