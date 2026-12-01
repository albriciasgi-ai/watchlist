"""
Protocolo de pruebas, motor 12 (29/11/2026): lo que decidió el usuario en la segunda revisión de la galería 3 (Williams y
SMC), medido en BTC 4h, fase 1, con las velas de la copia aislada. Para cada elemento: las señales con las reglas del
motor 11 y con las del 12, y dónde queda cada caso que el usuario marcó (en las dos revisiones de la galería 3).

- La barra divergente con la cauchera: a minDistAtr ATR o más de la línea más cercana y la mecha del giro de minWick del
  rango o más; con ella cambian el 2.º y el 3.º, que la piden.
- El order block en el rebote sin la vela del toque si es un impulso contra la zona (obImpulse ATR).
- El sabio breakout, nuevo: el Alligator dormido en las wbBars velas anteriores, el cierre más allá del último fractal y
  wbVol veces la mediana del volumen.

Las reglas del motor 11 se piden con sus opciones (minDistAtr 0, minWick 0, obImpulse 0): así se comprueba también que
siguen dando lo de la galería del motor 10 (309, 169, 95 y 33 señales).

Solo lee. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_motor12.py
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
# Lo que marcó el usuario: la primera revisión (galería del motor 9, evidencia/etapa7/galeria_marcas_3.txt) y la segunda
# (galería del motor 10, galeria_marcas_3b.txt). El 301 de la primera es el 194 de la segunda: la misma barra
FIRST = {"WD": {56: "No", 165: "No", 246: "No", 301: "Sí", 164: "Sí (el que señaló)"}}
SECOND = {
    "WD": {57: "No", 113: "No", 127: "No", 194: "Sí"},
    "WA": {26: "Sí", 30: "Sí", 67: "No", 83: "No"},
    "WF": {16: "Sí", 23: "Sí", 50: "Sí, pero su 1.er sabio no: el sabio breakout", 62: "No"},
    "OB": {4: "No", 7: "No", 23: "Sí", 29: "Sí"},
}
WISE_BEFORE = {"minDistAtr": 0, "minWick": 0}
SMC_BEFORE = {"obImpulse": 0}


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def side(d):
    return "largo" if d > 0 else "corto"


def main():
    started = time.time()
    first_runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    runs = json.loads(g.RUNS.with_name("galeria_corridas_m10.json").read_text(encoding="utf-8"))
    res = {code: rt.load_run(runs[code]["run"]) for code in SECOND}
    res1 = rt.load_run(first_runs["WD"]["run"])
    trades = {code: {t["n"]: t for t in r["trades"]} for code, r in res.items()}
    trades1 = {t["n"]: t for t in res1["trades"]}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    span = rt._warmed(SYMBOL, TF, phase, res["WD"]["rule"], rt.detect_span(SYMBOL, TF, phase, res["WD"]["rule"]))
    bars, lead = span["bars"], span["lead"]
    T = [b["t"] for b in bars]
    first_t = T[lead]
    o, h, l, c, v = ([b[k] for b in bars] for k in ("o", "h", "l", "c", "vol"))
    idx = {t: i for i, t in enumerate(T)}
    print(f"BTC 4h, fase 1 ({phase['from']} a {phase['to']}): {len(bars) - lead:,} velas, más {lead} antes para calentar")

    # ------------------------------------------------------------------ los tres sabios
    wise = res["WD"]["rule"]["wise"]
    base = {"lookback": wise["lookback"], "angBars": wise["angBars"], "minGapAtr": wise["minGapAtr"], "requireAo": wise["requireAo"],
            "alligatorFilter": wise["teeth"]}
    before = williams.events(bars, TF, {**base, **WISE_BEFORE}, ("WD", "WA", "WF"), at_hit=True)
    after = williams.events(bars, TF, base, ("WD", "WA", "WF"), at_hit=True)

    def keyset(evs, code):
        return {(e["t"], e["dir"]) for e in evs if e["code"] == code and e["t"] >= first_t}

    s = williams.compute(h, l, c)
    print("\n=== Los tres sabios (a mercado: la ruptura de fractal en la vela que lo rompe)")
    for code in ("WD", "WA", "WF"):
        b, a = keyset(before, code), keyset(after, code)
        print(f"  {code}: motor 11 {len(b):,} (la corrida de la galería del motor 10: {runs[code]['signals']:,}) → motor 12 {len(a):,}"
              f" · de antes siguen {len(a & b):,}, nuevas {len(a - b):,}")
        for n, mark in SECOND[code].items():
            t = trades[code][n]
            print(f"    trade {n} ({mark}) · {side(t['dir'])} {col(t['signal'])}: {'sigue' if (t['signal'], t['dir']) in a else 'sale'}")
    wd = [e for e in after if e["code"] == "WD" and e["t"] >= first_t]
    print(f"  las barras del motor 12: distancia de {min(e['info']['dist'] for e in wd):.2f} a {max(e['info']['dist'] for e in wd):.2f} ATR"
          f" (mediana {statistics.median(e['info']['dist'] for e in wd):.2f}); mecha mediana {statistics.median(e['info']['wick'] for e in wd):.2f};"
          f" ángulo mediano {statistics.median(e['info']['angle'] for e in wd):.1f}°")
    print("  la primera revisión (galería del motor 9):")
    a = keyset(after, "WD")
    for n, mark in FIRST["WD"].items():
        t = trades1[n]
        i = idx[t["signal"]]
        dist, wick = williams.stretch(o, h, l, c, i, t["dir"], (s["jaw"][i], s["teeth"][i], s["lips"][i]), s["atr"])
        print(f"    trade {n} ({mark}) · {side(t['dir'])} {col(t['signal'])}: {'sigue' if (t['signal'], t['dir']) in a else 'sale'}"
              f" (a {dist:.2f} ATR, mecha {wick:.2f})")
    # Solo por la distancia, sin el ángulo del motor 10
    no_angle = williams.events(bars, TF, {**base, "minAngle": 0}, ("WD",), at_hit=True)
    na = keyset(no_angle, "WD")
    back = [n for n, mk in FIRST["WD"].items() if mk == "No" and (trades1[n]["signal"], trades1[n]["dir"]) in na]
    back2 = [n for n, mk in SECOND["WD"].items() if mk == "No" and (trades["WD"][n]["signal"], trades["WD"][n]["dir"]) in na]
    print(f"  solo la cauchera, sin el ángulo: {len(na):,} barras; vuelven los No {back} de la primera revisión y {back2} de la segunda")

    # ------------------------------------------------------------------ order block
    rule_sm = res["OB"]["rule"]["smc"]
    b = [e for e in smc.events(bars, TF, {**rule_sm, **SMC_BEFORE}, ("OB",)) if e["t"] >= first_t]
    a = [e for e in smc.events(bars, TF, rule_sm, ("OB",)) if e["t"] >= first_t]
    moved = [e for e in a if "impulse" in e["info"]]
    print(f"\n=== Order block en el rebote: motor 11 {len(b):,} (la corrida de la galería: {runs['OB']['signals']:,}) → motor 12 {len(a):,}")
    old_at = {(e["info"]["candle"], e["dir"]): e for e in b}
    new_at = {(e["info"]["candle"], e["dir"]): e for e in a}
    gone = [k for k in old_at if k not in new_at]
    print(f"  con el toque de impulso: {len(moved)} se mueven a una vela posterior; {len(gone)} salen (no rebotan en las 3 velas siguientes)")
    for e in moved:
        old = old_at.get((e["info"]["candle"], e["dir"]))
        print(f"    OB {'alcista' if e['dir'] > 0 else 'bajista'} de la vela del {col(e['info']['candle'])}: toque {col(e['info']['touch'])}"
              f" de {e['info']['impulse']:.2f} ATR en contra; señal {col(old['t']) if old else '—'} → {col(e['t'])}")
    for k in gone:
        e = old_at[k]
        print(f"    sale: OB {'alcista' if e['dir'] > 0 else 'bajista'} de la vela del {col(e['info']['candle'])} (señal de antes {col(e['t'])})")
    for n, mark in SECOND["OB"].items():
        t = trades["OB"][n]
        old = next((e for e in b if e["t"] == t["signal"] and e["dir"] == t["dir"]), None)
        new = new_at.get((old["info"]["candle"], old["dir"])) if old else None
        print(f"    trade {n} ({mark}) · {side(t['dir'])}, señal {col(t['signal'])} → {col(new['t']) if new else 'sale'}")

    # ------------------------------------------------------------------ sabio breakout
    print("\n=== Sabio breakout (WB): el Alligator dormido en las N velas anteriores, el cierre más allá del fractal y el volumen")
    t50 = trades["WF"][50]
    j50 = idx[t50["signal"]]
    state = s["state"]
    asleep = 0
    while j50 - 1 - asleep >= 0 and state[j50 - 1 - asleep] == 0:
        asleep += 1
    print(f"  el 3.er sabio 50 ({col(t50['signal'])}): {asleep} velas con el Alligator dormido antes de la ruptura; volumen "
          f"{v[j50] / statistics.median(v[j50 - 20:j50]):.1f} veces la mediana")
    for n_bars in (1, 3, 5, 8, 10, 12):
        for vol in (2.0, 1.5, 0):
            got = [e for e in williams.events(bars, TF, {**base, "wbBars": n_bars, "wbVol": vol}, ("WB",)) if e["t"] >= first_t]
            has50 = any(e["t"] == t50["signal"] and e["dir"] == t50["dir"] for e in got)
            mark = "  ← de fábrica" if (n_bars, vol) == (williams.DEFAULTS["wbBars"], williams.DEFAULTS["wbVol"]) else ""
            print(f"  {n_bars:>2} velas dormido · volumen {('≥ %.1f veces' % vol) if vol else 'sin pedir':<12} · {len(got):>4} señales"
                  f" ({sum(e['dir'] > 0 for e in got)} largos) · el 50: {'sí' if has50 else 'no'}{mark}")
    wb = [e for e in williams.events(bars, TF, base, ("WB",)) if e["t"] >= first_t]
    for code in ("WF",):
        for n in (16, 23, 62):
            t = trades[code][n]
            hit = any(e["t"] == t["signal"] and e["dir"] == t["dir"] for e in wb)
            print(f"  el 3.er sabio {n} ({SECOND[code][n]}) como sabio breakout: {'sí' if hit else 'no'}")
    print(f"\nListo en {time.time() - started:.0f} s.")


if __name__ == "__main__":
    main()
