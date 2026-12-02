"""
Protocolo de pruebas, galería 4, tercera revisión (01/12/2026): el barrido real con «al menos 5 celdas seguidas», como
definición. La orden del barrido de cada vela pasa a ser la mayor que cruza N celdas del step de análisis o más (hoy, la
mayor que cruza 3 precios), con el umbral relativo y la dominancia del motor 9 sin cambios. Cuenta las señales de BTC
15m, fase 1, con N = 4 y 5, y dice qué pasa con los cuatro casos de la galería.

No cambia of_elements.py: reemplaza su _flow_facts solo en este proceso. Solo lee el almacén. Uso, con el python del
.venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria4c_eleccion.py
"""
import json
import sys
import time

import numpy as np

import medir_galeria4b as m  # noqa: E402  (fija las variables de la copia aislada)
import galeria_html as g  # noqa: E402
import of_elements as oe  # noqa: E402
import rule_tester as rt  # noqa: E402

CASES = {138: "Sí", 315: "Sí", 587: "No", 953: "Sí"}
_original = oe._flow_facts


def patched(min_cells):
    def flow_facts(flow, f, t0_min, tf, delta_minutes):
        _original(flow, f, t0_min, tf, delta_minutes)
        f.pop("sweep_real", None)
        if not f.get("orders_ok"):
            return
        ps, qs = int(flow["info"][0]), int(flow["info"][1])
        lo, hi = np.searchsorted(flow["ot"], [t0_min * 60000, (t0_min + tf) * 60000])
        if hi <= lo:
            return
        p0, p1 = flow["op0"][lo:hi] / ps, flow["op1"][lo:hi] / ps
        usd = flow["oq"][lo:hi] / qs * (p0 + p1) / 2
        step = f["step"]
        cells = np.floor(p1 / step + 1e-9) - np.floor(p0 / step + 1e-9) + 1
        ok = np.nonzero((flow["on"][lo:hi] >= 3) & (cells >= min_cells))[0]
        if len(ok):
            k = ok[np.argmax(usd[ok])]
            f["sweep_real"] = (float(usd[k]), int(flow["os"][lo + k]), float(p0[k]), float(p1[k]), int(flow["on"][lo + k]))
    return flow_facts


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    runs = json.loads(g.RUNS_M9.read_text(encoding="utf-8"))
    trades = {t["n"]: t for t in rt.load_run(runs["BR"]["run"])["trades"]}
    phase = next(p for p in rt.phases(m.SYMBOL) if p["phase"] == 1)
    for n_cells in (4, 5):
        oe._flow_facts = patched(n_cells)
        oe._cache.clear()
        m._facts.clear()
        started = time.time()
        events = [e for e in m.detect_phase(phase) if e["code"] == "BR"]
        print(f"=== Con {n_cells} celdas o más: {len(events):,} barridos reales en BTC 15m, fase 1"
              f" ({time.time() - started:.0f} s)")
        by_t = {e["t"]: e for e in events}
        for n, mark in CASES.items():
            t = trades[n]["signal"]
            e = by_t.get(t)
            f = m.facts(t)
            what = "sin orden de barrido" if "sweep_real" not in f else \
                f"orden {f['sweep_real'][0] / 1e6:.2f} M USD, de {f['sweep_real'][2]:g} a {f['sweep_real'][3]:g}"
            print(f"  trade {n} ({mark}) · {m.col_time(t)}: {'sigue' if e else 'sale'} · {what}")
    oe._flow_facts = _original


if __name__ == "__main__":
    main()
