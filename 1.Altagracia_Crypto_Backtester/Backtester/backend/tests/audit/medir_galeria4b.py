"""
Protocolo de pruebas, galería 4, segunda revisión del usuario (27/11/2026, evidencia/etapa7/galeria_marcas_4b.txt).
Mira con las celdas y las órdenes de su vela los casos que marcó No o con nota (barrido real, orden grande, absorción y
Exhaustion Print), y mide en BTC 15m, fase 1, lo que harían sus propuestas:
- barrido real: que el lado del barrido domine al contrario en su zona;
- absorción: que la forma de la vela vaya a favor de la señal;
- Exhaustion Print: que ocurra en un swing confirmado por las velas siguientes.

Solo lee el almacén y las corridas de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria4b.py
"""
import datetime as dt
import json
import os
import sys
import time
from collections import Counter
from pathlib import Path

os.environ["ORDERFLOW_OBSERVER"] = r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\observer_aislado"
os.environ["TESTER_AUTO_UPDATE"] = "0"
BACKEND = Path(__file__).resolve().parents[2]
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "tests" / "audit"))

import numpy as np  # noqa: E402
import galeria_html as g  # noqa: E402
import of_elements as oe  # noqa: E402
import rule_tester as rt  # noqa: E402

SYMBOL, TF, MIN = "BTCUSDT", 15, 60000
BAR = TF * MIN
DAY = 86400000
CASES = {  # lo que marcó el usuario en la segunda revisión
    "BR": {157: "Sí", 624: "No", 780: "No", 1558: "No"},
    "GR": {466: "Sí", 776: "Sí", 1240: "Sí", 1705: "No"},
    "RL": {450: "Sí", 451: "Sí, con nota", 1336: "Sí", 1364: "Sí"},
    "EX": {212: "Sí", 1095: "Sí, con nota", 1131: "Sí", 1820: "Sí"},
}
RATIOS = (1.5, 2.0, 3.0)


def utc_day(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).date()


def col_time(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


_facts, _flows = {}, {}


def facts(t):
    day = utc_day(t)
    if day not in _facts:
        _facts[day] = {f["t"]: f for f in oe._load_bars(SYMBOL, TF, day, 10 ** 12)}
        if len(_facts) > 80:
            _facts.pop(next(iter(_facts)))
    return _facts[day].get(t)


def orders(t):
    """Las órdenes agresivas guardadas de la vela: (USD, lado, BTC, precio menor, precio mayor, precios cruzados)."""
    day = utc_day(t)
    if day not in _flows:
        _flows[day] = oe._load_flow(SYMBOL, day)
        if len(_flows) > 80:
            _flows.pop(next(iter(_flows)))
    flow = _flows[day]
    if flow is None or not bool(flow["info"][2]):
        return []
    ps, qs = int(flow["info"][0]), int(flow["info"][1])
    lo, hi = np.searchsorted(flow["ot"], [t, t + BAR])
    out = []
    for k in range(lo, hi):
        p0, p1 = flow["op0"][k] / ps, flow["op1"][k] / ps
        qty = flow["oq"][k] / qs
        out.append((qty * (p0 + p1) / 2, int(flow["os"][k]), qty, p0, p1, int(flow["on"][k])))
    return out


def cells(f):
    """Celdas de la vela en orden de precio: (precio bajo de cada celda, venta, compra)."""
    bid, ask = (f["P"], f["A"]) if f["col"] > 0 else (f["A"][::-1], f["P"][::-1])
    return (f["lo"] + np.arange(f["n"])) * f["step"], np.asarray(bid, float), np.asarray(ask, float)


def row_of(f, price):
    return int(np.floor(price / f["step"] + 1e-9)) - f["lo"]


def sweep_checks(f, side, p0, p1, qty, usd, candle_orders):
    """Las lecturas de dominio del barrido (lado +1 compra, −1 venta) que propone la segunda revisión."""
    lows, bid, ask = cells(f)
    same, opp = (ask, bid) if side > 0 else (bid, ask)
    n = len(lows)
    j0, j1 = max(0, row_of(f, p0)), min(n - 1, row_of(f, p1))
    out = {}
    for k in (0, 3, 5):
        a, b = max(0, j0 - k), min(n - 1, j1 + k)
        s, o = float(same[a:b + 1].sum()), float(opp[a:b + 1].sum())
        out[f"zona±{k}"] = s / o if o > 0 else 99.0
    a, b = max(0, j0 - 5), min(n - 1, j1 + 5)
    out["celda contraria ±5"] = qty / float(opp[a:b + 1].max()) if opp[a:b + 1].max() > 0 else 99.0
    out["vela"] = float(same.sum()) / float(opp.sum()) if opp.sum() > 0 else 99.0
    rivals = [o[0] for o in candle_orders if o[1] == -side]
    out["orden contraria"] = usd / max(rivals) if rivals else 99.0
    return out, (j0, j1)


def shape(bar, side):
    """Mechas y cierre de la vela frente al lado de la señal."""
    o, h, l, c = bar["o"], bar["h"], bar["l"], bar["c"]
    rng = h - l
    up, dn = h - max(o, c), min(o, c) - l
    pos = (c - l) / rng if rng > 0 else 0.5
    wick_ok = (dn >= up) if side > 0 else (up >= dn)
    half_ok = (pos >= 0.5) if side > 0 else (pos <= 0.5)
    color_ok = (c > o) if side > 0 else (c < o)
    return {"mecha a favor": wick_ok, "cierre en su mitad": half_ok, "color a favor": color_ok,
            "mecha y cierre": wick_ok and half_ok, "mecha y color": wick_ok and color_ok,
            "_txt": f"{'verde' if c > o else 'roja' if c < o else 'doji'}, mecha arriba {up / rng:.0%} y abajo {dn / rng:.0%}"
                    f" del rango, cierre al {pos:.0%}" if rng > 0 else "sin rango"}


def swing_ok(bars, i, side, after):
    """La vela i hace el extremo de 5 velas (con ella; empatar cuenta) y las `after` siguientes no lo alcanzan."""
    if i + after >= len(bars):
        return False
    b = bars[i]
    if side < 0:
        return b["h"] >= max(x["h"] for x in bars[max(0, i - 4):i + 1]) and all(x["h"] < b["h"] for x in bars[i + 1:i + after + 1])
    return b["l"] <= min(x["l"] for x in bars[max(0, i - 4):i + 1]) and all(x["l"] > b["l"] for x in bars[i + 1:i + after + 1])


def run_trades(code):
    runs = json.loads((g.RUNS_M8 if code in ("RL", "EX") else g.RUNS).read_text(encoding="utf-8"))
    res = rt.load_run(runs[code]["run"])
    return {t["n"]: t for t in res["trades"]}


def detect_phase(phase):
    """Los eventos de la fase con su primer intento (t0), por tramos de 60 días: lo mismo que el probador."""
    out, t = [], phase["start"]
    while t < phase["end"]:
        end = min(phase["end"], t + 60 * DAY)
        res = oe.detect(SYMBOL, TF, t, end - 1, 10 ** 15, band_days=0)
        out += [e for e in res["events"] if e["code"] in ("BR", "GR", "RL", "EX", "VD") and t <= e["t"] < end]
        t = end
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    started = time.time()
    events = detect_phase(phase)
    span = rt.detect_span(SYMBOL, TF, phase, rt.clean_rule({"tf": TF, "recipe": {"slots": [{"codes": ["RL"]}]}}))
    bars = span["bars"]
    index = {b["t"]: i for i, b in enumerate(bars)}
    print(f"BTC 15m, fase 1 ({phase['from']} a {phase['to']}): {len(bars):,} velas; eventos en {time.time() - started:.0f} s")
    by_key = {}
    for e in events:
        by_key.setdefault((e["code"], e["t"]), []).append(e)

    # ---------------------------------------------------------------- casos de la galería
    for code, marks in CASES.items():
        trades = run_trades(code)
        print(f"\n=== {code} {oe.CATALOG[code][0]}")
        for n, mark in marks.items():
            tr = trades[n]
            t, side = tr["signal"], tr["dir"]
            f = facts(t)
            print(f"\n-- trade {n} ({mark}) · señal {col_time(t)} (Colombia) · {'largo' if side > 0 else 'corto'}"
                  f" · celdas de {f['step']:g} USD")
            if code in ("BR", "GR"):
                key = "sweep_real" if code == "BR" else "big"
                usd, oside, p0, p1 = f[key][:4]
                lst = orders(t)
                big = next(o for o in lst if abs(o[0] - usd) < 1e-6 * max(1.0, usd))
                print(f"   orden: {usd / 1e6:.2f} M USD, {'compra' if oside > 0 else 'venta'}, {big[2]:.2f} BTC, de {p0:g} a"
                      f" {p1:g} ({big[5]} precios)")
                lows, bid, ask = cells(f)
                tot = bid + ask
                poc = int(np.argmax(tot))
                print(f"   POC de la vela: {lows[poc]:g} con {tot[poc]:.2f} BTC (venta {bid[poc]:.2f} | compra {ask[poc]:.2f});"
                      f" delta de la vela {f['delta']:+.1f} BTC de {f['vol']:.1f}")
                checks, (j0, j1) = sweep_checks(f, oside, p0, p1, big[2], usd, lst)
                print("   " + " · ".join(f"{k} {v:.2f}x" for k, v in checks.items()))
                a, b = max(0, j0 - 6), min(len(lows) - 1, j1 + 6)
                for j in range(b, a - 1, -1):
                    tag = " <- orden" if j0 <= j <= j1 else (" <- POC" if j == poc else "")
                    print(f"     {lows[j]:>10g}  venta {bid[j]:7.2f} | compra {ask[j]:7.2f}{tag}")
                top = sorted(lst, reverse=True)[:6]
                print("   las mayores órdenes de la vela: " + "; ".join(
                    f"{o[0] / 1e6:.2f} M {'compra' if o[1] > 0 else 'venta'} {o[3]:g}-{o[4]:g}" for o in top))
            elif code == "RL":
                ev = next((e for e in by_key.get(("RL", t), []) if e["dir"] == side), None)
                bar = bars[index[t]]
                sh = shape(bar, side)
                print(f"   vela de la señal (segundo intento): {sh.pop('_txt')}")
                print("   " + " · ".join(f"{k} {'sí' if v else 'no'}" for k, v in sh.items()))
                if ev is not None and ev.get("t0") in index:
                    first = shape(bars[index[ev["t0"]]], side)
                    print(f"   primer intento ({col_time(ev['t0'])}): {first.pop('_txt')} · mecha a favor"
                          f" {'sí' if first['mecha a favor'] else 'no'}")
            elif code == "EX":
                i = index[t]
                print(f"   swing confirmado por 2 velas: {'sí' if swing_ok(bars, i, side, 2) else 'no'} · por 3:"
                      f" {'sí' if swing_ok(bars, i, side, 3) else 'no'}")

    # ---------------------------------------------------------------- toda la fase
    print("\n=== Señales en toda la fase (hoy · con la propuesta)")
    br = [e for e in events if e["code"] == "BR"]
    counts = Counter()
    for e in br:
        f = facts(e["t"])
        if f is None or "A" not in f:
            counts["sin celdas"] += 1
            continue
        usd, oside, p0, p1, _ = f["sweep_real"]
        lst = orders(e["t"])
        big = next((o for o in lst if abs(o[0] - usd) < 1e-6 * max(1.0, usd)), None)
        checks, _ = sweep_checks(f, oside, p0, p1, big[2] if big else usd / ((p0 + p1) / 2), usd, lst)
        for name, value in checks.items():
            for r in RATIOS if name != "celda contraria ±5" else (1.0, 1.5):
                counts[f"{name} {r}x"] += value >= r
    print(f"  BR barrido real: {len(br):,} señales")
    for name in sorted(counts):
        print(f"    {name}: {counts[name]:,} ({counts[name] / len(br):.0%})")

    rl = [e for e in events if e["code"] == "RL"]
    counts = Counter()
    for e in rl:
        sh = shape(bars[index[e["t"]]], e["dir"])
        first = shape(bars[index[e["t0"]]], e["dir"]) if e.get("t0") in index else None
        for name, ok in sh.items():
            if name.startswith("_"):
                continue
            counts[name] += ok
            if first is not None:
                counts[f"{name}, en las dos velas"] += ok and first[name]
    print(f"  RL absorción: {len(rl):,} señales")
    for name in sorted(counts):
        print(f"    {name}: {counts[name]:,} ({counts[name] / len(rl):.0%})")

    for code in ("EX", "VD"):
        evs = [e for e in events if e["code"] == code]
        print(f"  {code} {oe.CATALOG[code][0]}: {len(evs):,} señales")
        for after in (2, 3):
            ok = sum(swing_ok(bars, index[e["t"]], e["dir"], after) for e in evs if e["t"] in index)
            print(f"    en un swing confirmado por {after} velas: {ok:,} ({ok / len(evs):.0%})")


if __name__ == "__main__":
    main()
