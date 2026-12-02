"""
Protocolo de pruebas, galería 4, tercera revisión del usuario (01/12/2026, evidencia/etapa7/galeria_marcas_4c.txt).
El barrido real 587 (motor 9) lo marcó No: «deberían ser al menos 5 celdas seguidas, en este caso son sólo 2». Mide
cuántas celdas del step de análisis cruza la orden de cada caso del barrido real y, en BTC 15m, fase 1, cuántas señales
quedan si se piden 3, 4, 5 o 6 celdas.

Solo lee el almacén y las corridas de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria4c.py
"""
import json
import sys
import time
from collections import Counter

import medir_galeria4b as m  # noqa: E402  (fija las variables de la copia aislada)
import galeria_html as g  # noqa: E402
import of_elements as oe  # noqa: E402
import rule_tester as rt  # noqa: E402

CASES = {138: "Sí", 315: "Sí", 587: "No", 953: "Sí"}
MINS = (3, 4, 5, 6)


def cells_of(f):
    """Celdas del step de análisis que cruza la mayor orden de barrido de la vela, y los precios de la orden."""
    usd, side, p0, p1 = f["sweep_real"][:4]
    return m.row_of(f, p1) - m.row_of(f, p0) + 1, usd, side, p0, p1


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    runs = json.loads(g.RUNS_M9.read_text(encoding="utf-8"))
    trades = {t["n"]: t for t in rt.load_run(runs["BR"]["run"])["trades"]}
    print("=== Casos del barrido real (motor 9)")
    for n, mark in CASES.items():
        t = trades[n]["signal"]
        f = m.facts(t)
        k, usd, side, p0, p1 = cells_of(f)
        big = next(o for o in m.orders(t) if abs(o[0] - usd) < 1e-6 * max(1.0, usd))
        print(f"  trade {n} ({mark}) · {m.col_time(t)} · {'compra' if side > 0 else 'venta'} de {big[2]:.1f} BTC"
              f" ({usd / 1e6:.2f} M USD), de {p0:g} a {p1:g}: {big[5]} precios, {k} celdas de {f['step']:g} USD")

    phase = next(p for p in rt.phases(m.SYMBOL) if p["phase"] == 1)
    started = time.time()
    events = [e for e in m.detect_phase(phase) if e["code"] == "BR"]
    hist = Counter()
    for e in events:
        f = m.facts(e["t"])
        hist[min(cells_of(f)[0], 12)] += 1
    print(f"\n=== BTC 15m, fase 1: {len(events):,} barridos reales (motor 9), en {time.time() - started:.0f} s")
    print("  celdas que cruza la orden: " + " · ".join(f"{k}{'+' if k == 12 else ''}: {v:,}" for k, v in sorted(hist.items())))
    for lo in MINS:
        kept = sum(v for k, v in hist.items() if k >= lo)
        print(f"  con {lo} celdas o más: {kept:,} ({kept / len(events):.0%})")


if __name__ == "__main__":
    main()
