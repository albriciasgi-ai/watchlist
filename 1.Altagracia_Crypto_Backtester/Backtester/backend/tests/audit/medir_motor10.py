"""
Protocolo de pruebas, motor 10 (28/11/2026): lo que decidió el usuario en la galería 3 (Williams y SMC), medido en BTC 4h,
fase 1, con las velas de la copia aislada. Para cada elemento: las señales con las reglas de antes (motor 9) y con las del
motor 10, y dónde queda cada caso de la galería (sus trades, con la señal de antes).

Las reglas de antes se piden con sus opciones (williams: minAngle 0 y sin las cadenas ni el cierre; smc: cada señal en
su vela de antes y sin límite de antigüedad): así se comprueba también que siguen dando lo mismo que las corridas de la
galería (844, 955, 978, 57, 57, 44 y 49 señales).

Solo lee. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_motor10.py
"""
import datetime as dt
import json
import os
import statistics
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

import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import smc  # noqa: E402
import williams  # noqa: E402

SYMBOL, TF = "BTCUSDT", 240
TF_MS = TF * 60000
CASES = {  # Lo que marcó el usuario en la galería 3 (evidencia/etapa7/galeria_marcas_3.txt)
    "WD": {56: "No", 165: "No", 246: "No", 301: "Sí"},
    "WA": {87: "No", 144: "No", 259: "No", 287: "No"},
    "WF": {56: "No", 83: "Sí", 219: "Sí", 274: "No"},
    "BS": {11: "Sí", 16: "No", 42: "No", 52: "Sí"},
    "OB": {11: "No", 16: "No", 42: "Sí", 52: "No"},
    "BK": {4: "Sí", 14: "Sí", 28: "No sé", 31: "Sí"},
    "EQ": {5: "No", 13: "Sí", 32: "No", 36: "No"},
}
WISE_BEFORE = {"minAngle": 0, "secondAfterFirst": False, "thirdClose": False, "thirdAfterSecond": False}
SMC_BEFORE = {"bsAt": "break", "obAt": "created", "bkAt": "break", "eqAt": "sweep", "eqAge": 0}


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def side(d):
    return "largo" if d > 0 else "corto"


def main():
    started = time.time()
    runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    res = {code: rt.load_run(runs[code]["run"]) for code in CASES}
    trades = {code: {t["n"]: t for t in r["trades"]} for code, r in res.items()}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    span = rt._warmed(SYMBOL, TF, phase, res["WD"]["rule"], rt.detect_span(SYMBOL, TF, phase, res["WD"]["rule"]))
    bars, lead = span["bars"], span["lead"]
    T = [b["t"] for b in bars]
    first_t = T[lead]
    o, h, l, c = ([b[k] for b in bars] for k in ("o", "h", "l", "c"))
    print(f"BTC 4h, fase 1 ({phase['from']} a {phase['to']}): {len(bars) - lead:,} velas, más {lead} antes para calentar")

    # ------------------------------------------------------------------ los tres sabios
    wise = res["WD"]["rule"]["wise"]
    base = {"lookback": wise["lookback"], "angBars": wise["angBars"], "minGapAtr": wise["minGapAtr"], "requireAo": wise["requireAo"],
            "alligatorFilter": wise["teeth"]}
    before = williams.events(bars, TF, {**base, **WISE_BEFORE}, ("WD", "WA", "WF"), at_hit=True, orders=False)
    after = williams.events(bars, TF, base, ("WD", "WA", "WF"), at_hit=True, orders=False)

    def keyset(evs, code):
        return {(e["t"], e["dir"]) for e in evs if e["code"] == code and e["t"] >= first_t}

    print("\n=== Los tres sabios (a mercado: la ruptura de fractal en la vela que lo rompe)")
    for code in ("WD", "WA", "WF"):
        b, a = keyset(before, code), keyset(after, code)
        print(f"  {code}: motor 9 {len(b):,} (la corrida de la galería: {runs[code]['signals']:,}) → motor 10 {len(a):,}"
              f" · de antes siguen {len(a & b):,}, nuevas {len(a - b):,}")
        for n, mark in CASES[code].items():
            t = trades[code][n]
            kept = (t["signal"], t["dir"]) in a
            print(f"    trade {n} ({mark}) · {side(t['dir'])} {col(t['signal'])}: {'sigue' if kept else 'sale'}")
    angles = sorted(e["info"]["angle"] for e in after if e["code"] == "WD" and e["t"] >= first_t)
    print(f"  la angulación de las barras del motor 10: de {angles[0]:.1f}° a {angles[-1]:.1f}°, mediana {statistics.median(angles):.1f}°")
    # Con la orden stop (la del libro), los fractales con su orden: cuántos se llenan con y sin el 1.º y el 2.º
    orders_before = williams.events(bars, TF, {**base, **WISE_BEFORE}, ("WF",), orders=True)
    orders_after = williams.events(bars, TF, base, ("WF",), orders=True)
    fill = lambda evs: sum(1 for e in evs if e["info"].get("broken") and e["t"] >= first_t)
    print(f"  WF con la orden stop: órdenes {sum(1 for e in orders_before if e['t'] >= first_t):,}; llenadas {fill(orders_before):,} con el"
          f" motor 9 y {fill(orders_after):,} con el 10 (solo tras el 1.º y el 2.º)")

    # ------------------------------------------------------------------ SMC
    sm = res["BS"]["rule"]["smc"]
    print(f"\n=== SMC (regla de la galería: {json.dumps(sm)})")
    for code in ("BS", "OB", "BK", "EQ"):
        rule_sm = res[code]["rule"]["smc"]
        b = [e for e in smc.events(bars, TF, {**rule_sm, **SMC_BEFORE}, (code,)) if e["t"] >= first_t]
        a = [e for e in smc.events(bars, TF, rule_sm, (code,)) if e["t"] >= first_t]
        print(f"\n  {code}: motor 9 {len(b):,} (la corrida de la galería: {runs[code]['signals']:,}) → motor 10 {len(a):,}")
        if code == "BS":
            for scope in ("internal", "both"):
                x = [e for e in smc.events(bars, TF, {**rule_sm, "scope": scope}, (code,)) if e["t"] >= first_t]
                y = [e for e in smc.events(bars, TF, {**rule_sm, **SMC_BEFORE, "scope": scope}, (code,)) if e["t"] >= first_t]
                print(f"    con la estructura {'interna' if scope == 'internal' else 'mayor y la interna'}: en la ruptura {len(y):,};"
                      f" en la retracción {len(x):,}")
            for tag in ("BOS", "CHoCH"):
                print(f"    {tag}: en la ruptura {sum(e['info']['tag'] == tag for e in b):,}; en la retracción {sum(e['info']['tag'] == tag for e in a):,}")
            waits = [(e["t"] - e["info"]["break"]) // TF_MS for e in a]
            if waits:
                print(f"    velas de la ruptura a la señal: mediana {statistics.median(waits):.0f}, la mayor {max(waits)}")
        if code == "BK":
            v = [e for e in smc.events(bars, TF, {**rule_sm, "bkVol": True}, (code,)) if e["t"] >= first_t]
            vb = [e for e in smc.events(bars, TF, {**rule_sm, **SMC_BEFORE, "bkVol": True}, (code,)) if e["t"] >= first_t]
            print(f"    con el volumen en la ruptura (casilla): en la ruptura {len(vb):,}; en el regreso {len(v):,}")
        if code == "EQ":
            age = [e for e in smc.events(bars, TF, {**rule_sm, **SMC_BEFORE, "eqAge": 30}, (code,)) if e["t"] >= first_t]
            print(f"    solo los iguales recientes (el barrido a 30 velas o menos), en el barrido: {len(age):,}")
        # Los casos: la señal de antes y la del motor 10 que sale del mismo elemento
        for n, mark in CASES[code].items():
            t = trades[code][n]
            old = next((e for e in b if e["t"] == t["signal"] and e["dir"] == t["dir"]), None)
            if old is None:
                print(f"    trade {n} ({mark}): no lo encuentro con las reglas de antes")
                continue
            if code == "BS":
                new = next((e for e in a if e["dir"] == old["dir"] and e["info"]["break"] == old["t"]), None)
            elif code in ("OB", "BK"):
                new = next((e for e in a if e["dir"] == old["dir"] and e["info"]["candle"] == old["info"]["candle"]), None)
            else:
                new = next((e for e in a if e["dir"] == old["dir"] and e["info"]["second"] == old["info"]["second"]), None)
            if new is None:
                print(f"    trade {n} ({mark}) · {side(t['dir'])}, señal de antes {col(old['t'])}: sale")
                continue
            i = T.index(new["t"])
            print(f"    trade {n} ({mark}) · {side(t['dir'])}, señal de antes {col(old['t'])} → {col(new['t'])}, "
                  f"{(new['t'] - old['t']) // TF_MS} velas después (cierre {c[i]:g}; entrada en la apertura siguiente"
                  f" {o[i + 1] if i + 1 < len(o) else float('nan'):g}; zona {new['lo']:g}–{new['hi']:g})")
    print(f"\nListo en {time.time() - started:.0f} s.")


if __name__ == "__main__":
    main()
