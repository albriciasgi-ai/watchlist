"""
Protocolo de pruebas, galería 4, segunda revisión (27/11/2026): cuántas señales dan con el motor 9 el barrido real, la
absorción y el Exhaustion Print, contra el motor 8, en BTC 15m, fase 1. El motor 8 sale del caché de la fase de la copia
aislada (`_a10_e3`); el motor 9 se detecta con el código de hoy y queda en ese caché (`_a10_e4`), el que usará el
probador de la copia aislada.

Comprueba además, evento por evento, que el motor 9 es el motor 8 con las reglas nuevas, también en el borde de los
tramos de 60 días con que el probador detecta la fase (el Exhaustion Print necesita las 2 velas siguientes):
- el barrido real del motor 8 que domina en sus celdas y 5 a cada lado;
- la absorción del motor 8 cuya vela tiene la forma del rechazo;
- el Exhaustion Print del motor 8 en un swing de 5 velas (no los dos extremos) que las 2 siguientes no alcanzan.

Solo lee el almacén y escribe en el caché de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_motor9.py
"""
import collections
import os
import sys
import time
from pathlib import Path

os.environ["ORDERFLOW_OBSERVER"] = r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\observer_aislado"
os.environ["TESTER_AUTO_UPDATE"] = "0"
BACKEND = Path(__file__).resolve().parents[2]
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "tests" / "audit"))
sys.stdout.reconfigure(encoding="utf-8")

import numpy as np  # noqa: E402
import medir_galeria4b as m4b  # noqa: E402
import of_elements as oe  # noqa: E402
import rule_tester as rt  # noqa: E402

SYMBOL, TF = "BTCUSDT", 15
MS = TF * 60000
CHANGED = ("BR", "RL", "EX")
EXPECTED = {"BR": 3769, "RL": 2835, "EX": 684}  # Lo medido para las propuestas (G4_RESPUESTAS.md, sección 6)


def key(e):
    return (e["code"], e["t"], e["dir"])


def main():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = rt.clean_rule({"tf": TF, "recipe": {"slots": [{"codes": ["RL"]}]}})
    old_path = rt.tester_dir() / "cache" / f"{SYMBOL}_{TF}_f1_{phase['from']}_{phase['to']}_t0p05_v2p0_a10_e3.npz"
    with np.load(old_path) as z:
        old = [dict(code=str(c), t=int(t), dir=int(d), known=int(k)) for c, t, d, k in
               zip(z["e_code"], z["e_t"], z["e_dir"], z["e_known"])]
    started = time.time()
    span = rt.detect_span(SYMBOL, TF, phase, rule)
    new = span["events"]
    bars = span["bars"]
    index = {b["t"]: i for i, b in enumerate(bars)}
    print(f"BTC 15m, fase 1 ({phase['from']} a {phase['to']}, {len(bars):,} velas), detectada en {time.time() - started:.0f} s")
    count_old = collections.Counter(e["code"] for e in old)
    count_new = collections.Counter(e["code"] for e in new)
    print("Elemento · motor 8 · motor 9 · lo medido para la propuesta")
    for code in CHANGED + ("GR", "VD"):
        print(f"  {code} {oe.CATALOG[code][0]}: {count_old[code]:,} · {count_new[code]:,}"
              + (f" · {EXPECTED[code]:,}" if code in EXPECTED else ""))
    others = [c for c in sorted(set(count_old) | set(count_new)) if c not in CHANGED and count_old[c] != count_new[c]]
    print("Otros que cambiaron:", ", ".join(f"{c} {count_old[c]} → {count_new[c]}" for c in others) or "ninguno")
    same = {key(e) for e in old if e["code"] not in CHANGED} == {key(e) for e in new if e["code"] not in CHANGED}
    print("Los demás elementos, evento por evento:", "iguales" if same else "⚠ distintos")

    # ------------------------------------------------ el barrido real: el del motor 8 que domina
    print("\n=== Barrido real")
    facts = {}

    def fact(t):
        day = m4b.utc_day(t)
        if day not in facts:
            facts.clear()
            facts[day] = {f["t"]: f for f in oe._load_bars(SYMBOL, TF, day, 10 ** 15)}
        return facts[day][t]

    expected, dojis, differ, passed_dojis = set(), 0, 0, 0
    for e in (x for x in old if x["code"] == "BR"):
        f = fact(e["t"])
        dom = f["sweep_dom"]
        if "A" in f:  # La lectura de la segunda revisión, con las celdas de la vela (medir_galeria4b.sweep_checks)
            usd, side, p0, p1, _ = f["sweep_real"]
            checks, _ = m4b.sweep_checks(f, side, p0, p1, 0.0, usd, [])
            differ += abs(checks["zona±5"] - dom) > 1e-9
        else:
            dojis += 1
            passed_dojis += dom >= oe.SWEEP_DOMINANCE
        if dom >= oe.SWEEP_DOMINANCE:
            expected.add(key(e))
    got = {key(e) for e in new if e["code"] == "BR"}
    print(f"  la dominancia del motor 9 contra la de la medición: {'igual' if not differ else f'⚠ distinta en {differ}'}"
          f" (sin celdas en la medición: {dojis}, de ellas pasan {passed_dojis})")
    print(f"  el motor 9 es el 8 que domina: {'sí' if got == expected else '⚠ no'} ({len(got):,} señales)")

    # ------------------------------------------------ la absorción: la del motor 8 con la forma del rechazo
    print("\n=== Absorción")
    expected = {key(e) for e in old if e["code"] == "RL" and oe._rejects(bars[index[e["t"]]], e["dir"])}
    got = {key(e) for e in new if e["code"] == "RL"}
    print(f"  el motor 9 es el 8 con la forma del rechazo: {'sí' if got == expected else '⚠ no'} ({len(got):,} señales)")

    # ------------------------------------------------ el Exhaustion Print: el del motor 8 en un swing
    print("\n=== Exhaustion Print")
    expected, outside, edge = {}, 0, 0
    for e in (x for x in old if x["code"] == "EX"):
        i = index[e["t"]]
        b, near = bars[i], bars[max(0, i - oe.SWING_BARS + 1):i + 1]
        hi5, lo5 = b["h"] >= max(x["h"] for x in near), b["l"] <= min(x["l"] for x in near)
        if hi5 and lo5 and m4b.swing_ok(bars, i, e["dir"], 2):
            outside += 1  # La medición de la propuesta las contaba
        if hi5 == lo5 or i + 2 >= len(bars):
            continue
        after = bars[i + 1:i + 3]
        if all((x["h"] < b["h"]) if hi5 else (x["l"] > b["l"]) for x in after):
            expected[key(e)] = bars[i + 2]["t"] + MS
    got = {key(e): e["known"] for e in new if e["code"] == "EX"}
    print(f"  el motor 9 es el 8 en un swing confirmado por 2 velas: {'sí' if got == expected else '⚠ no'}"
          f" ({len(got):,} señales; la medición de la propuesta contaba además {outside} que hacen el máximo y el mínimo)")
    print(f"  se conoce al cerrar la segunda vela siguiente: {'sí' if all(got[k] == expected.get(k) for k in got) else '⚠ no'}")
    # El borde de los tramos de 60 días (rt.CHUNK_DAYS) con que el probador detecta la fase
    borders = list(range(phase["start"] + rt.CHUNK_DAYS * oe.DAY_MS, phase["end"], rt.CHUNK_DAYS * oe.DAY_MS))
    near_border = [k for k in expected if any(0 < b - k[1] <= 2 * MS for b in borders)]
    edge = sum(1 for k in near_border if k in got)
    print(f"  en las 2 últimas velas de un tramo de {rt.CHUNK_DAYS} días ({len(borders)} bordes): {edge} de {len(near_border)}"
          f" esperados están")
    lost = [k for k in expected if k not in got]
    extra = [k for k in got if k not in expected]
    if lost or extra:
        print("  ⚠ faltan:", lost[:10], "sobran:", extra[:10])
    # Con tramos de un día que terminan en la medianoche sin la vela de más (como los setups; el probador y la cocina
    # piden una): muchos más bordes. Las velas que confirman las de las 23:30 y 23:45 caen en el día siguiente
    days = 240
    start = phase["start"] + 600 * oe.DAY_MS
    end = start + days * oe.DAY_MS
    chunked, t = set(), start
    while t < end:
        part = oe.detect(SYMBOL, TF, t, t + oe.DAY_MS - 1, phase["end"], band_days=0)
        chunked |= {(e["t"], e["dir"], e["known"]) for e in part["events"] if e["code"] == "EX" and t <= e["t"] < t + oe.DAY_MS}
        t += oe.DAY_MS
    whole = {(e["t"], e["dir"], e["known"]) for e in new if e["code"] == "EX" and start <= e["t"] < end}
    at_end = sum(1 for x in whole if (x[0] + 2 * MS) // oe.DAY_MS != x[0] // oe.DAY_MS)
    print(f"  en tramos de un día ({days} días desde {m4b.utc_day(start)}): {'los mismos' if chunked == whole else '⚠ distintos'}"
          f" ({len(whole)} señales, {at_end} en las 2 últimas velas de su día)")


if __name__ == "__main__":
    main()
