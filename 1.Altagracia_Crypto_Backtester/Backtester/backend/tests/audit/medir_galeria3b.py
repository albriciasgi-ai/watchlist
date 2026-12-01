"""
Protocolo de pruebas, galería 3 con el motor 10, segunda revisión del usuario (29/11/2026,
evidencia/etapa7/galeria_marcas_3b.txt): Sí 20, No 8. Mide en BTC 4h, fase 1, con las velas de la copia aislada:
- la barra divergente: qué separa los Sí de los No, con los 1.er sabios de los casos del 2.º y el 3.º (la mecha larga
  del lado del giro, la angulación sostenida, el Alligator entrecruzado, la distancia a las líneas);
- el order block: los dos No tienen el primer toque en una vela de impulso contra la zona; el usuario entra cuando el
  precio ya se devolvió;
- el «sabio breakout» que pidió: con el Alligator entrecruzado, una vela cierra más allá del último fractal con volumen.

Solo lee. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria3b.py
"""
import datetime as dt
import json
import math
import os
import statistics
import sys
from pathlib import Path

os.environ["ORDERFLOW_OBSERVER"] = r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\observer_aislado"
os.environ["TESTER_AUTO_UPDATE"] = "0"
BACKEND = Path(__file__).resolve().parents[2]
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "tests" / "audit"))
sys.stdout.reconfigure(encoding="utf-8")

import galeria_corridas_m10 as m10  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import smc  # noqa: E402
import williams  # noqa: E402

SYMBOL, TF = "BTCUSDT", 240
# Lo que marcó el usuario en la página del motor 10 (trade de la corrida del motor 10: marca)
MARKS = {
    "WD": {57: "No", 113: "No", 127: "No", 194: "Sí"},
    "WA": {26: "Sí", 30: "Sí", 67: "No", 83: "No"},
    "WF": {16: "Sí", 23: "Sí", 50: "Sí (pero su 1.er sabio no)", 62: "No"},
    "OB": {4: "No", 7: "No", 23: "Sí", 29: "Sí"},
}


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def main():
    runs = json.loads(g.RUNS.with_name("galeria_corridas_m10.json").read_text(encoding="utf-8"))
    res = {code: rt.load_run(runs[code]["run"]) for code in ("WD", "WA", "WF", "OB")}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = res["WD"]["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
    bars, lead = span["bars"], span["lead"]
    T = [b["t"] for b in bars]
    o, h, l, c, v = ([b[k] for b in bars] for k in ("o", "h", "l", "c", "vol"))
    idx = {t: i for i, t in enumerate(T)}
    n_bars = len(bars)
    s = williams.compute(h, l, c)
    jaw, teeth, lips, atr = s["jaw"], s["teeth"], s["lips"], s["atr"]
    cfg = {**williams.DEFAULTS, **m10.wise_cfg(rule)}
    firsts, seconds = williams.first_second(o, h, l, c, s, cfg)
    print(f"BTC 4h, fase 1: {n_bars - lead:,} velas; 1.er sabios del motor 10 en la fase: {sum(w['index'] >= lead for w in firsts):,}")

    # ------------------------------------------------------------------ la barra divergente
    def measures(w):
        i, d = w["index"], w["dir"]
        k = m10.touch_of(s, h, l, i, d)
        rng = h[i] - l[i]
        wick = ((min(o[i], c[i]) - l[i]) if d > 0 else (h[i] - max(o[i], c[i]))) / rng if rng > 0 else 0
        lines = (jaw[i], teeth[i], lips[i])
        near = ((min(lines) - h[i]) if d > 0 else (l[i] - max(lines))) / atr[i]
        spread = (max(lines) - min(lines)) / atr[i]
        ordered = (lips[i] < teeth[i] < jaw[i]) if d > 0 else (lips[i] > teeth[i] > jaw[i])
        lips_out = (lips[i] < min(teeth[i], jaw[i])) if d > 0 else (lips[i] > max(teeth[i], jaw[i]))
        # Entrecruzado: en las 5 velas antes de la barra, alguna con las líneas cruzadas (ni abiertas hacia un lado ni al otro)
        crossed5 = sum(1 for q in range(i - 5, i) if not (lips[q] < teeth[q] < jaw[q] or lips[q] > teeth[q] > jaw[q]))
        # Angulación sostenida: el mismo ángulo, desde el contacto, pero con al menos 3 velas (si el contacto fue más cerca, desde 3 velas antes)
        def angle_from(c0):
            n = i - c0
            x = (lips[i] - lips[c0]) / atr[i] / n
            y = ((h[i] + l[i]) / 2 - (h[c0] + l[c0]) / 2) / atr[i] / n
            return math.atan2(d * (x - y), 1 + x * y) * 180 / math.pi
        return {"i": i, "d": d, "contact": k, "n": i - k, "angle": w["angle"], "angle3": angle_from(min(k, i - 3)),
                "angle5": angle_from(min(k, i - 5)), "wick": wick, "near": near, "spread": spread, "ordered": ordered,
                "lipsOut": lips_out, "crossed5": crossed5, "body": abs(c[i] - o[i]) / atr[i]}

    by_index = {(w["index"], w["dir"]): w for w in firsts}
    labelled = []  # (nombre, marca, medidas)

    def trade_of(code, n):
        t = next(t for t in res[code]["trades"] if t["n"] == n)
        return idx[t["signal"]], t["dir"]

    for n, mark in MARKS["WD"].items():
        i, d = trade_of("WD", n)
        labelled.append((f"WD {n}", mark, measures(by_index[(i, d)])))
    # La barra de la izquierda del 194 («mejor el segundo que el primero»)
    i194, d194 = trade_of("WD", 194)
    prev = [w for w in firsts if w["dir"] == d194 and i194 - 10 <= w["index"] < i194]
    for w in prev:
        labelled.append((f"WD de la izquierda del 194 ({col(T[w['index']])})", "peor que el 194", measures(w)))
    for code in ("WA", "WF"):
        for n, mark in MARKS[code].items():
            j, d = trade_of(code, n)
            w = m10.valid_first(firsts, h, l, j, d)
            mk = "Sí" if mark == "Sí" else "No"
            labelled.append((f"1.º de {code} {n}", mk, measures(w)))

    print("\n=== La barra divergente: los 1.er sabios que juzgó el usuario")
    print("  (ángulo: el de hoy; ang3/ang5: medido desde 3 o 5 velas antes si el contacto fue más cerca; mecha: la del lado"
          " del giro, en parte del rango; cerca: de la barra a la línea más cercana, en ATR; abert.: de las líneas, en ATR;"
          " orden: las tres abiertas contra la barra; labios: los labios ya fuera de las otras dos; cruz5: velas con las"
          " líneas cruzadas en las 5 de antes)")
    for name, mark, m in labelled:
        print(f"  {name:<44} {mark:<16} {col(T[m['i']])} {'largo' if m['d'] > 0 else 'corto'} · contacto {m['n']} velas antes · "
              f"ángulo {m['angle']:.1f}° · ang3 {m['angle3']:.1f}° · ang5 {m['angle5']:.1f}° · mecha {m['wick']:.2f} · cerca "
              f"{m['near']:.2f} · abert. {m['spread']:.2f} · orden {'sí' if m['ordered'] else 'no'} · labios "
              f"{'fuera' if m['lipsOut'] else 'no'} · cruz5 {m['crossed5']} · cuerpo {m['body']:.2f}")

    all_m = [measures(w) for w in firsts if w["index"] >= lead]

    def report(name, keep):
        kept = [m for m in all_m if keep(m)]
        cases = " · ".join(f"{nm.split(' (')[0]}={'sí' if keep(m) else 'no'}" for nm, mk, m in labelled)
        good = [keep(m) for nm, mk, m in labelled if mk == "Sí"]
        bad = [keep(m) for nm, mk, m in labelled if mk == "No"]
        print(f"  {name:<58} {len(kept):>4} de {len(all_m)} · Sí que quedan {sum(good)}/{len(good)} · No que salen "
              f"{len(bad) - sum(bad)}/{len(bad)}")
        return kept

    print("\nReglas (sumadas a la del motor 10):")
    report("hoy (ángulo ≥ 20°)", lambda m: True)
    for x in (0.25, 1 / 3, 0.4):
        report(f"mecha del giro ≥ {x:.2f} del rango", lambda m, x=x: m["wick"] >= x)
    for a in (25, 30):
        report(f"ángulo ≥ {a}°", lambda m, a=a: m["angle"] >= a)
    for a in (20, 25):
        report(f"ángulo sostenido (≥ 3 velas) ≥ {a}°", lambda m, a=a: m["angle3"] >= a)
        report(f"ángulo sostenido (≥ 5 velas) ≥ {a}°", lambda m, a=a: m["angle5"] >= a)
    report("las tres líneas abiertas contra la barra", lambda m: m["ordered"])
    report("los labios ya fuera de las otras dos", lambda m: m["lipsOut"])
    for k in (0, 1, 2):
        report(f"líneas cruzadas en {k} o menos de las 5 velas de antes", lambda m, k=k: m["crossed5"] <= k)
    for x in (0.5, 1.0):
        report(f"la barra a {x} ATR o más de las líneas", lambda m, x=x: m["near"] >= x)
    report("mecha ≥ 1/3 y ángulo sostenido (5) ≥ 20°", lambda m: m["wick"] >= 1 / 3 and m["angle5"] >= 20)
    report("mecha ≥ 1/3 y labios fuera", lambda m: m["wick"] >= 1 / 3 and m["lipsOut"])
    report("mecha ≥ 1/3 y cruzadas en 1 o menos de 5", lambda m: m["wick"] >= 1 / 3 and m["crossed5"] <= 1)
    report("mecha ≥ 1/3, ángulo sostenido (5) ≥ 20° y labios fuera", lambda m: m["wick"] >= 1 / 3 and m["angle5"] >= 20 and m["lipsOut"])

    # ------------------------------------------------------------------ order block
    print("\n=== Order block: el rebote")
    sm = res["OB"]["rule"]["smc"]
    r = smc.compute(o, h, l, c, {**smc.DEFAULTS, **sm})
    obs = [ob for ob in r["obs"] if ob["scope"] == (sm.get("scope") or "swing")]
    new = {e["t"]: e for e in smc.events(bars, TF, sm, ("OB",))}
    for n, mark in MARKS["OB"].items():
        t = next(t for t in res["OB"]["trades"] if t["n"] == n)
        e = new[t["signal"]]
        ob = next(x for x in obs if T[x["index"]] == e["info"]["candle"] and x["dir"] == e["dir"])
        touch = ob["touched"]
        print(f"\n  trade {n} ({mark}) · OB {'alcista' if ob['dir'] > 0 else 'bajista'} {ob['bottom']:g}–{ob['top']:g} · toque {col(T[touch])}"
              f" · se rompe {col(T[ob['broken']]) if ob['broken'] is not None else 'no'}")
        for j in range(touch - 1, min(n_bars, touch + 9)):
            color = "verde" if c[j] > o[j] else ("roja" if c[j] < o[j] else "doji")
            inside = "toca" if (l[j] <= ob["top"] if ob["dir"] > 0 else h[j] >= ob["bottom"]) else "     "
            out = "cierra fuera" if (c[j] > ob["top"] if ob["dir"] > 0 else c[j] < ob["bottom"]) else "            "
            mark_j = "  ← señal del motor 10" if j == idx[e["t"]] else ""
            print(f"    {j - touch:+d} {col(T[j])} o {o[j]:8.1f} h {h[j]:8.1f} l {l[j]:8.1f} c {c[j]:8.1f} {color:5s} cuerpo "
                  f"{abs(c[j] - o[j]) / atr[j]:.2f} ATR · {inside} · {out}{mark_j}")

    def bounce_rule(ob, mode, wait=3):
        """mode 'motor10': la primera que cierra fuera tras el primer toque. 'color': además del color del OB (verde en uno
        alcista). 'impulso': salta la vela del toque si es un impulso contra la zona (cuerpo de 1 ATR o más del color
        contrario) y espera desde la siguiente. 'retoque': cada toque nuevo vuelve a contar las velas de espera, con el
        color del OB."""
        d, top, bot = ob["dir"], ob["top"], ob["bottom"]
        touch = ob["touched"]
        if touch is None:
            return None
        start, limit = touch, touch + wait
        end = ob["broken"] if ob["broken"] is not None else n_bars
        for u in range(touch, min(n_bars, end)):
            touches = (l[u] <= top) if d > 0 else (h[u] >= bot)
            if mode == "retoque" and touches:
                limit = u + wait
            if u > limit:
                return None
            outside = (c[u] > top) if d > 0 else (c[u] < bot)
            right_color = (c[u] > o[u]) if d > 0 else (c[u] < o[u])
            impulse = abs(c[u] - o[u]) >= atr[u] and not right_color
            if mode == "impulso" and u == touch and impulse:
                limit = u + 1 + wait
                continue
            if outside and (mode in ("motor10", "impulso") or right_color):
                return u
        return None

    for mode in ("motor10", "color", "impulso", "retoque"):
        got = {}
        for ob in obs:
            u = bounce_rule(ob, mode)
            if u is not None and u >= lead:
                got[(T[ob["index"]], ob["dir"])] = u
        cases = []
        for n, mark in MARKS["OB"].items():
            t = next(t for t in res["OB"]["trades"] if t["n"] == n)
            e = new[t["signal"]]
            u = got.get((e["info"]["candle"], e["dir"]))
            cases.append(f"{n} ({mark}): {col(T[u]) if u is not None else 'sale'}")
        print(f"  {mode:<8} {len(got):>3} señales · " + " · ".join(cases))

    # ------------------------------------------------------------------ sabio breakout
    print("\n=== Sabio breakout: con el Alligator entrecruzado, una vela cierra más allá del último fractal con volumen")
    state = s["state"]

    def crossed(q):
        return not (lips[q] < teeth[q] < jaw[q] or lips[q] > teeth[q] > jaw[q])

    def loud(j, x):
        before = v[j - 20:j]
        return j >= 20 and v[j] >= x * statistics.median(before)

    def breakouts(asleep, vol_x, outside_mouth):
        pending, f_list, f, out = {1: None, -1: None}, s["fractals"], 0, []
        for j in range(n_bars):
            for side in (1, -1):
                p = pending[side]
                if p is None or not ((c[j] > p["price"]) if side > 0 else (c[j] < p["price"])):
                    continue
                ok = all(map(math.isfinite, (jaw[j], teeth[j], lips[j])))
                if ok and asleep == "estado":
                    ok = state[j - 1] == 0  # La vela de antes: el Alligator dormido (cruzado o con poca abertura)
                elif ok and asleep == "cruzadas":
                    ok = crossed(j - 1)
                elif ok and asleep == "cruzadas3":
                    ok = sum(crossed(q) for q in range(j - 3, j)) >= 2
                if ok and outside_mouth:
                    ok = (p["price"] > max(jaw[j], teeth[j], lips[j])) if side > 0 else (p["price"] < min(jaw[j], teeth[j], lips[j]))
                if ok and vol_x:
                    ok = loud(j, vol_x)
                if ok:
                    out.append((j, side, p["price"]))
                pending[side] = None
            while f < len(f_list) and f_list[f]["known"] == j:
                pending[f_list[f]["dir"]] = f_list[f]
                f += 1
        return [x for x in out if x[0] >= lead]

    j50, d50 = trade_of("WF", 50)
    print(f"  la ruptura del 3.er sabio 50 ({col(T[j50])}): volumen {v[j50] / statistics.median(v[j50 - 20:j50]):.1f} veces la mediana;"
          f" la vela de antes con el Alligator {'dormido' if state[j50 - 1] == 0 else 'despierto'} (abertura "
          f"{(max(jaw[j50 - 1], teeth[j50 - 1], lips[j50 - 1]) - min(jaw[j50 - 1], teeth[j50 - 1], lips[j50 - 1])) / atr[j50 - 1]:.2f} ATR,"
          f" líneas {'cruzadas' if crossed(j50 - 1) else 'abiertas'}); el fractal "
          f"{'fuera de la boca' if (h[j50] > 0 and 1) else ''}")
    for asleep in ("estado", "cruzadas", "cruzadas3"):
        for vol_x in (None, 1.5, 2.0):
            for mouth in (False, True):
                got = breakouts(asleep, vol_x, mouth)
                has50 = any(j == j50 and d == d50 for j, d, _ in got)
                print(f"  dormido por {asleep:<9} · volumen {('≥ %.1f veces' % vol_x) if vol_x else 'sin pedir':<12} · "
                      f"{'fractal fuera de la boca' if mouth else 'cualquier fractal':<24} · {len(got):>4} señales"
                      f" ({sum(d > 0 for _, d, _ in got)} largos) · el 50: {'sí' if has50 else 'no'}")

    # ------------------------------------------------------------------ las combinaciones
    print("\n=== La barra divergente con la cauchera (a 1 ATR o más de las líneas) y la mecha del giro (1/3 del rango)")
    for near_min, wick_min in ((1.0, 1 / 3), (0.75, 1 / 3), (1.0, 0.25)):
        keep = lambda m, a=near_min, b=wick_min: m["near"] >= a and m["wick"] >= b
        report(f"a {near_min} ATR o más y mecha ≥ {wick_min:.2f}", keep)
    near_min, wick_min = 1.0, 1 / 3
    strict = [w for w in firsts if (lambda m: m["near"] >= near_min and m["wick"] >= wick_min)(measures(w))]
    valid, chain = williams.first_chains(strict, seconds, h, l, n_bars)
    print(f"  Con esa barra, el 2.º y el 3.º (que la piden antes): 1.er sabios {sum(w['index'] >= lead for w in strict)};")
    wa_all = [x for x in seconds if x["index"] >= lead]
    wa_new = [x for x in wa_all if valid[x["dir"]][x["index"]]]
    loose = williams.wise_men(o, h, l, c, s, {**cfg, "thirdAfterSecond": False})
    wf_close = [x for x in loose if x["wise"] == 3 and x["hit"] >= lead]
    wf_new = [x for x in wf_close if chain[x["dir"]][x["hit"]]]
    print(f"    AO tres barras: {len(wa_new)} (con el motor 10, 169); ruptura de fractal: {len(wf_new)} (con el motor 10, 95)")
    for code, n in (("WA", 26), ("WA", 30), ("WA", 67), ("WA", 83)):
        j, d = trade_of(code, n)
        print(f"    {code} {n} ({MARKS[code][n]}): {'sigue' if valid[d][j] else 'sale'}")
    best = breakouts("cruzadas", 2.0, False)
    by_bar = {(j, d) for j, d, _ in best}
    for code, n in (("WF", 16), ("WF", 23), ("WF", 50), ("WF", 62)):
        j, d = trade_of(code, n)
        print(f"    {code} {n} ({MARKS[code][n]}): {'sigue' if chain[d][j] else 'sale'} como 3.er sabio · como sabio breakout "
              f"(líneas cruzadas y volumen ≥ 2 veces): {'sí' if (j, d) in by_bar else 'no'} · volumen {v[j] / statistics.median(v[j - 20:j]):.1f}"
              f" veces · la vela de antes con las líneas {'cruzadas' if crossed(j - 1) else 'abiertas'}")

    print("\n=== Order block: saltar la vela del toque cuando es un impulso contra la zona")
    for k_atr in (1.0, 1.5, 2.0):
        got = {}
        for ob in obs:
            d, top, bot, touch = ob["dir"], ob["top"], ob["bottom"], ob["touched"]
            if touch is None:
                continue
            start, limit = touch, touch + 3
            if abs(c[touch] - o[touch]) >= k_atr * atr[touch] and not ((c[touch] > o[touch]) if d > 0 else (c[touch] < o[touch])):
                start, limit = touch + 1, touch + 4
            end = ob["broken"] if ob["broken"] is not None else n_bars
            for u in range(start, min(n_bars, end, limit + 1)):
                if (c[u] > top) if d > 0 else (c[u] < bot):
                    if u >= lead:
                        got[(T[ob["index"]], ob["dir"])] = u
                    break
        cases = []
        for n, mark in MARKS["OB"].items():
            t = next(t for t in res["OB"]["trades"] if t["n"] == n)
            e = new[t["signal"]]
            u = got.get((e["info"]["candle"], e["dir"]))
            cases.append(f"{n} ({mark}): {col(T[u]) if u is not None else 'sale'}")
        print(f"  impulso de {k_atr} ATR o más: {len(got)} señales · " + " · ".join(cases))


if __name__ == "__main__":
    main()
