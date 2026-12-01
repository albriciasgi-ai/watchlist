"""
Protocolo de pruebas (30/11/2026): la tercera revisión de la galería 3, la página de los cambios del motor 12
(GALERIA_3b_cambios_motor12.html; las marcas en evidencia/etapa7/galeria_marcas_3c.txt). Mide en BTC 4h, fase 1, con
las velas de la copia aislada, lo que separa los Sí de los No y lo que haría cada propuesta:
- la barra divergente con el Alligator abierto (las líneas en el orden de la tendencia de la que viene la barra, no
  entrecruzadas) y más lejos de él; con ella cambian el 2.º y el 3.º, que la piden;
- el 2.º sabio con el AO del otro lado del cero (negativo en un largo, positivo en un corto);
- el sabio breakout con las líneas casi horizontales en las velas de antes;
- el order block: la ventana del rebote, un rebote que espera a que el precio entre en la zona, y el order block a
  favor de la tendencia que lo crea. Estos se corren con el motor del probador (rule_tester.run, con los controles),
  cambiando solo las señales del order block.

Los casos del usuario son los de las tres revisiones de la galería 3. Solo lee. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria3c.py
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

import galeria_corridas_m10 as m10  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import smc  # noqa: E402
import williams  # noqa: E402

SYMBOL, TF = "BTCUSDT", 240
TF_MS = TF * 60000
FIN = williams._finite


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def side(d):
    return "largo" if d > 0 else "corto"


def main():
    started = time.time()
    runs1 = json.loads(g.RUNS.read_text(encoding="utf-8"))
    runs10 = json.loads(g.RUNS.with_name("galeria_corridas_m10.json").read_text(encoding="utf-8"))
    runs12 = json.loads(g.RUNS.with_name("galeria_corridas_m12.json").read_text(encoding="utf-8"))
    res12 = {code: rt.load_run(runs12[code]["run"]) for code in ("WD", "WA", "WF", "OB", "WB")}
    t1 = {t["n"]: t for t in rt.load_run(runs1["WD"]["run"])["trades"]}
    t10 = {code: {t["n"]: t for t in rt.load_run(runs10[code]["run"])["trades"]} for code in ("WD", "WA", "WF")}
    t12 = {code: {t["n"]: t for t in r["trades"]} for code, r in res12.items()}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule_wd = res12["WD"]["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule_wd, rt.detect_span(SYMBOL, TF, phase, rule_wd))
    bars, lead = span["bars"], span["lead"]
    T = [b["t"] for b in bars]
    first_t = T[lead]
    o, h, l, c, v = ([b[k] for b in bars] for k in ("o", "h", "l", "c", "vol"))
    n = len(bars)
    idx = {t: i for i, t in enumerate(T)}
    print(f"BTC 4h, fase 1 ({phase['from']} a {phase['to']}): {n - lead:,} velas, más {lead} antes para calentar")

    s = williams.compute(h, l, c)
    cfg12 = {**williams.DEFAULTS, **m10.wise_cfg(rule_wd)}
    firsts, seconds = williams.first_second(o, h, l, c, s, cfg12)
    allig = cfg12["alligatorFilter"]

    def chain_signals(fs, ss_wa, ss_chain):
        """El 2.º (con los 2.º sabios ss_wa) y el 3.º (con la cadena de ss_chain), como williams.wise_men, a mercado."""
        valid, _ = williams.first_chains(fs, ss_wa, h, l, n)
        chain = williams.first_chains(fs, ss_chain, h, l, n)[1]
        wa = {(x["index"], x["dir"]) for x in ss_wa if valid[x["dir"]][x["index"]] and x["index"] >= lead}
        wf, pending, f_list, f = set(), {1: None, -1: None}, s["fractals"], 0
        for j in range(n):
            for sd in (1, -1):
                p = pending[sd]
                if p is None or not (c[j] > p["price"] if sd > 0 else c[j] < p["price"]):
                    continue
                teeth = s["teeth"][j]
                ok = not allig or (FIN(teeth) and (p["price"] > teeth if sd > 0 else p["price"] < teeth))
                if ok and chain[sd][j] and j >= lead:
                    wf.add((j, sd))
                pending[sd] = None
            while f < len(f_list) and f_list[f]["known"] == j:
                pending[f_list[f]["dir"]] = f_list[f]
                f += 1
        return wa, wf

    # Comprobación: con los 1.º y 2.º del motor 12, lo mismo que williams.events
    wa12, wf12 = chain_signals(firsts, seconds, seconds)
    ev = williams.events(bars, TF, m10.wise_cfg(rule_wd), ("WD", "WA", "WF"), at_hit=True)
    for code, mine in (("WA", wa12), ("WF", wf12)):
        theirs = {(idx[e["t"]], e["dir"]) for e in ev if e["code"] == code and e["t"] >= first_t}
        assert mine == theirs, (code, len(mine), len(theirs))
    wd12 = {(w["index"], w["dir"]) for w in firsts if w["index"] >= lead}
    print(f"motor 12: barra divergente {len(wd12)}, AO tres barras {len(wa12)}, ruptura de fractal {len(wf12)} (igual que williams.events)")

    def chain_first(j, d, fs, ss):
        """El 1.er sabio de la cadena del 3.º en la vela j: vale en j y tiene un 2.º después."""
        best = None
        for w in fs:
            k = w["index"]
            if w["dir"] != d or k >= j or j - k > williams.FIRST_LIFE:
                continue
            if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
                continue
            if any(x["dir"] == -d and k < x["index"] <= j for x in fs):
                continue
            if any(x["dir"] == d and k < x["index"] <= j for x in ss):
                best = w
        return best

    def gator(i, d):
        """El Alligator en la vela i para una barra de dirección d (viene de una tendencia en contra: −d)."""
        J, Tt, L, a = s["jaw"][i], s["teeth"][i], s["lips"][i], s["atr"][i]
        run = 0
        while i - run >= 0 and s["state"][i - run] == -d:
            run += 1
        return {"state": s["state"][i], "open": d * (J - L) / a, "run": run,
                "ordered": (L < Tt < J) if d > 0 else (L > Tt > J),
                "lipsOut": (L < min(Tt, J)) if d > 0 else (L > max(Tt, J)),
                "gap": min(d * (Tt - L), d * (J - Tt)) / a}

    # ------------------------------------------------------------------ los 1.er sabios que el usuario juzgó
    cases = []  # (nombre, índice, dir, marca)
    seen = set()

    def add(name, i, d, mark):
        if i is None or (i, d) in seen:
            return
        seen.add((i, d))
        cases.append((name, i, d, mark))

    for n_, mk in {301: "Sí", 164: "Sí", 56: "No", 165: "No", 246: "No"}.items():
        t = t1[n_]
        add(f"barra {n_} (1.ª revisión)", idx[t["signal"]], t["dir"], mk)
    for n_, mk in {194: "Sí", 57: "No", 113: "No", 127: "No"}.items():
        t = t10["WD"][n_]
        add(f"barra {n_} (2.ª)", idx[t["signal"]], t["dir"], mk)
    for n_, mk in {28: "Sí", 38: "No", 81: "Sí", 97: "No"}.items():
        t = t12["WD"][n_]
        add(f"barra {n_} (3.ª)", idx[t["signal"]], t["dir"], mk)
    firsts10, seconds10 = williams.first_second(o, h, l, c, s, {**cfg12, "minDistAtr": 0, "minWick": 0})
    for n_, mk in {26: "Sí", 30: "Sí", 67: "No", 83: "No"}.items():
        t = t10["WA"][n_]
        w = m10.valid_first(firsts10, h, l, idx[t["signal"]], t["dir"])
        add(f"1.º del AO {n_} (2.ª)", w["index"] if w else None, t["dir"], mk)
    for n_, mk in {7: "No (el 2.º, Sí)", 8: "No", 12: "No", 54: "No"}.items():
        t = t12["WA"][n_]
        w = m10.valid_first(firsts, h, l, idx[t["signal"]], t["dir"])
        add(f"1.º del AO {n_} (3.ª)", w["index"] if w else None, t["dir"], mk)
    for n_ in (14, 17, 25, 41):
        t = t12["WF"][n_]
        w = chain_first(idx[t["signal"]], t["dir"], firsts, seconds)
        add(f"1.º del fractal {n_} (3.ª)", w["index"] if w else None, t["dir"], "Sí (sin nota)")

    in12 = {(w["index"], w["dir"]): w for w in firsts}
    print("\n=== La barra divergente: el Alligator en la barra (la boca: de la mandíbula a los labios, en ATR; abierta"
          " si las líneas van en el orden de la tendencia de la que viene la barra, a 0.5 ATR o más)")
    print(f"  {'caso':<28} {'marca':<16} {'fecha':<15} {'motor 12':<9} {'orden':<10} {'boca':>6} {'velas abierto':>14} {'distancia':>10}")
    for name, i, d, mk in cases:
        gt = gator(i, d)
        w = in12.get((i, d))
        dist = williams.stretch(o, h, l, c, i, d, (s["jaw"][i], s["teeth"][i], s["lips"][i]), s["atr"])[0]
        order = "en orden" if gt["ordered"] else ("labios fuera" if gt["lipsOut"] else "cruzadas")
        print(f"  {name:<28} {mk:<16} {col(T[i]):<15} {'está' if w else 'no está':<9} {order:<10} {gt['open']:>6.3f} {gt['run']:>14}"
              f" {dist:>9.2f}")

    wd_rules = [
        ("motor 12", lambda w, gt: True),
        ("el Alligator abierto en la barra", lambda w, gt: gt["run"] >= 1),
        ("abierto en las 3 velas hasta la barra", lambda w, gt: gt["run"] >= 3),
        ("abierto en las 5 velas", lambda w, gt: gt["run"] >= 5),
        ("abierto en las 8 velas", lambda w, gt: gt["run"] >= 8),
        ("en orden y la boca de 1 ATR o más", lambda w, gt: gt["ordered"] and gt["open"] >= 1),
        ("los labios fuera y la boca de 0.5 ATR o más", lambda w, gt: gt["lipsOut"] and gt["open"] >= 0.5),
        ("abierto en las 5 velas y a 1.5 ATR o más de las líneas", lambda w, gt: gt["run"] >= 5 and w["dist"] >= 1.5),
        ("abierto en las 5 velas y a 2 ATR o más", lambda w, gt: gt["run"] >= 5 and w["dist"] >= 2),
        ("solo la boca abierta hacia la tendencia (los labios más allá de la mandíbula)", lambda w, gt: gt["open"] > 0),
        ("solo a 1.3 ATR o más de las líneas", lambda w, gt: w["dist"] >= 1.3),
        ("a 1.2 ATR o más y la boca abierta", lambda w, gt: w["dist"] >= 1.2 and gt["open"] > 0),
        ("a 1.3 ATR o más y la boca abierta", lambda w, gt: w["dist"] >= 1.3 and gt["open"] > 0),
        ("a 1.4 ATR o más y la boca abierta", lambda w, gt: w["dist"] >= 1.4 and gt["open"] > 0),
        ("a 1.5 ATR o más y la boca abierta", lambda w, gt: w["dist"] >= 1.5 and gt["open"] > 0),
        ("a 1.3 ATR o más y la boca de 0.1 ATR o más", lambda w, gt: w["dist"] >= 1.3 and gt["open"] >= 0.1),
    ]
    judged_wa = {**{(n_, "m12"): mk for n_, mk in {7: "Sí", 8: "No", 12: "No", 54: "No"}.items()},
                 **{(n_, "m10"): mk for n_, mk in {26: "Sí", 30: "Sí", 67: "No", 83: "No"}.items()}}
    judged_wf = {14: "Sí", 17: "Sí", 25: "Sí", 41: "Sí"}

    def wa_case(n_, run):
        t = (t12 if run == "m12" else t10)["WA"][n_]
        return idx[t["signal"]], t["dir"]

    def wf_case(n_):
        t = t12["WF"][n_]
        return idx[t["signal"]], t["dir"]

    def report(fs, ss_wa, ss_chain, label):
        wa, wf = chain_signals(fs, ss_wa, ss_chain)
        wd = {(w["index"], w["dir"]) for w in fs if w["index"] >= lead}
        yes = [name.split(" (")[0] for name, i, d, mk in cases if mk.startswith("Sí") and (i, d) in wd]
        no = [name.split(" (")[0] for name, i, d, mk in cases if not mk.startswith("Sí") and (i, d) in wd]
        lost = [name.split(" (")[0] for name, i, d, mk in cases if mk.startswith("Sí") and (i, d) not in wd]
        wa_cases = {f"AO {n_}": ("sigue" if wa_case(n_, run) in wa else "sale") + f" ({mk})" for (n_, run), mk in judged_wa.items()}
        wf_cases = {f"fractal {n_}": ("sigue" if wf_case(n_) in wf else "sale") + f" ({mk})" for n_, mk in judged_wf.items()}
        print(f"  · {label}: barra divergente {len(wd)}, AO tres barras {len(wa)}, ruptura de fractal {len(wf)}")
        print(f"      1.er sabios: siguen los Sí {yes}; salen los Sí {lost}; siguen los No {no}")
        print(f"      2.º: {wa_cases}")
        print(f"      3.º: {wf_cases}")
        return wd, wa, wf

    print("\n=== Las propuestas para la barra divergente (encima del motor 12), y lo que pasa con el 2.º y el 3.º")
    chosen_fs = {}
    for label, pred in wd_rules:
        fs = [w for w in firsts if pred(w, gator(w["index"], w["dir"]))]
        chosen_fs[label] = fs
        report(fs, seconds, seconds, label)

    # ------------------------------------------------------------------ el 2.º sabio con el AO del otro lado del cero
    print("\n=== El AO tres barras: el AO en la vela de la señal (en un largo, el usuario lo pide negativo)")
    for (n_, run), mk in judged_wa.items():
        i, d = wa_case(n_, run)
        print(f"  AO {n_} ({'2.ª' if run == 'm10' else '3.ª'} revisión, {mk}) · {side(d)} {col(T[i])}: AO {s['ao'][i]:+.1f}"
              f" → {'del otro lado del cero' if s['ao'][i] * d < 0 else 'del lado del trade'}")
    t = t12["WA"][12]
    i12 = idx[t["signal"]]
    w = m10.valid_first(firsts, h, l, i12, 1)
    print(f"  el AO 12 de la 3.ª revisión: los 2.º sabios que vio desde su 1.er sabio ({col(T[w['index']])}):")
    valid12 = williams.first_chains(firsts, seconds, h, l, n)[0]
    for x in seconds:
        if x["dir"] > 0 and w["index"] < x["index"] <= i12 and valid12[1][x["index"]]:
            print(f"    {col(T[x['index']])}: AO {s['ao'][x['index']]:+.1f}")
    ao_side = [x for x in seconds if FIN(s["ao"][x["index"]]) and s["ao"][x["index"]] * x["dir"] < 0]
    for label in ("motor 12", "a 1.3 ATR o más y la boca abierta"):
        fs = chosen_fs[label]
        print(f"  con la barra divergente «{label}»:")
        report(fs, ao_side, seconds, "el AO del otro lado del cero solo en el 2.º")
        report(fs, ao_side, ao_side, "también en el 2.º de la cadena del 3.º")

    # ------------------------------------------------------------------ el sabio breakout con las líneas casi horizontales
    rule_wb = res12["WB"]["rule"]
    wb = [e for e in williams.events(bars, TF, m10.wise_cfg(rule_wb), ("WB",)) if e["t"] >= first_t]
    print(f"\n=== El sabio breakout: {len(wb)} señales con el motor 12. Las líneas en las N velas antes de la ruptura:"
          " la franja que ocupan las tres (de la más alta a la más baja) y lo que se movió la que más se movió, en ATR")
    spans_n = (5, 8, 10, 12, 15, 20)

    def flat(j):
        a = s["atr"][j - 1]
        out = {}
        for N in spans_n:
            window = [(s["jaw"][q], s["teeth"][q], s["lips"][q]) for q in range(j - N, j)]
            if not all(FIN(x) for row in window for x in row):
                out[N] = (None, None)
                continue
            band = (max(max(row) for row in window) - min(min(row) for row in window)) / a
            drift = max(abs(s[k][j - 1] - s[k][j - N]) for k in ("jaw", "teeth", "lips")) / a
            out[N] = (band, drift)
        asleep = 0
        while j - 1 - asleep >= 0 and s["state"][j - 1 - asleep] == 0:
            asleep += 1
        return out, asleep

    wb_marks = {10: "No", 35: "Sí", 45: "Sí (el 50)", 47: "No"}
    for n_, mk in wb_marks.items():
        t = t12["WB"][n_]
        j = idx[t["signal"]]
        f, asleep = flat(j)
        cells = " · ".join(f"{N}: franja {f[N][0]:.2f}, se movió {f[N][1]:.2f}" for N in spans_n if f[N][0] is not None)
        print(f"  {n_} ({mk}) · {side(t['dir'])} {col(t['signal'])}, dormido {asleep} velas · {cells}")
    feats = [flat(idx[e["t"]]) for e in wb]
    for N in spans_n:
        bands = sorted(f[0][N][0] for f in feats if f[0][N][0] is not None)
        q = statistics.quantiles(bands, n=4)
        print(f"  las {len(bands)} señales, {N} velas: franja mediana {statistics.median(bands):.2f} ATR (cuartiles {q[0]:.2f} y {q[2]:.2f})")
    print("  señales que quedan (y los casos del usuario):")
    for N in (5, 8, 10, 12):
        for X in (1.0, 1.5, 2.0):
            kept = [e for e, f in zip(wb, feats) if f[0][N][0] is not None and f[0][N][0] <= X]
            got = {k for k, e in ((k, e) for k in wb_marks for e in kept) if e["t"] == t12["WB"][k]["signal"]}
            print(f"    las líneas en una franja de {X:.1f} ATR o menos en las {N:>2} velas de antes: {len(kept):>3} señales · siguen {sorted(got)}")
    for N, xs in ((10, (0.6, 0.7, 0.8)), (12, (0.8, 0.9, 1.0, 1.1, 1.2)), (15, (1.0, 1.2))):
        for X in xs:
            kept = [e for e, f in zip(wb, feats) if f[0][N][0] is not None and f[0][N][0] <= X]
            got = {k for k, e in ((k, e) for k in wb_marks for e in kept) if e["t"] == t12["WB"][k]["signal"]}
            print(f"    franja de {X:.1f} ATR o menos en las {N} velas de antes: {len(kept):>3} señales ({sum(e['dir'] > 0 for e in kept)} largos)"
                  f" · siguen {sorted(got)}")
    for N in (8, 10, 12, 15, 20):
        got = [e for e in williams.events(bars, TF, {**m10.wise_cfg(rule_wb), "wbBars": N}, ("WB",)) if e["t"] >= first_t]
        for X in (1.0, 1.5, 2.0):
            kept = []
            for e in got:
                f = flat(idx[e["t"]])[0]
                if N in f and f[N][0] is not None and f[N][0] <= X:
                    kept.append(e)
            have = sorted(k for k in wb_marks if any(e["t"] == t12["WB"][k]["signal"] for e in kept))
            print(f"    dormido {N:>2} velas y la franja de esas velas de {X:.1f} ATR o menos: {len(kept):>3} señales · siguen {have}")

    # ------------------------------------------------------------------ el order block
    res_ob = res12["OB"]
    rule_ob = res_ob["rule"]
    span_ob = rt._warmed(SYMBOL, TF, phase, rule_ob, rt.detect_span(SYMBOL, TF, phase, rule_ob))
    assert [b["t"] for b in span_ob["bars"]] == T, "las velas del order block no son las mismas"
    cfg_ob = {**smc.DEFAULTS, **rule_ob["smc"]}
    r = smc.compute(o, h, l, c, cfg_ob)
    atr14 = smc.atr_of(h, l, c, 14)
    obs = [ob for ob in r["obs"] if cfg_ob["scope"] in ("both", ob["scope"])]
    impulse = float(cfg_ob["obImpulse"] or 0)

    def start_of(ob):
        return ob["touched"] + (1 if smc.impulse_touch(o, c, ob, atr14, impulse) is not None else 0)

    def outside(u, ob):
        return c[u] > ob["top"] if ob["dir"] > 0 else c[u] < ob["bottom"]

    def bounce(ob, wait, half=False, color=False):
        """El rebote: desde el toque (o la vela siguiente si fue un impulso en contra) y, con half, desde que el precio
        llegó a la mitad de la zona; la primera vela que cierra fuera del lado del OB (con color, del color del OB), a lo
        sumo `wait` velas después de donde empieza a mirar el motor 12 y antes de romperse."""
        if ob["touched"] is None:
            return None
        start = start_of(ob)
        last = start + wait  # Como smc.bounce: la ventana cuenta desde donde empieza a mirar
        if half:
            if ob["half"] is None:
                return None
            start = max(start, ob["half"])
        for u in range(start, min(n, last + 1)):
            if ob["broken"] is not None and u >= ob["broken"]:
                return None
            if outside(u, ob) and (not color or ((c[u] > o[u]) if ob["dir"] > 0 else (c[u] < o[u]))):
                return u
        return None

    def ob_events(pick):
        out = []
        for ob in obs:
            u = pick(ob)
            if u is None or u < lead:
                continue
            info = {"scope": ob["scope"], "candle": T[ob["index"]], "top": ob["top"], "bottom": ob["bottom"]}
            out.append({"code": "OB", "dir": ob["dir"], "t": T[u], "known": T[u] + TF_MS, "first": T[ob["touched"]] if ob["touched"] is not None else T[u],
                        "lo": ob["bottom"], "hi": ob["top"], "info": info})
        out.sort(key=lambda e: (e["known"], e["code"]))
        return out

    m12 = [e for e in smc.events(bars, TF, rule_ob["smc"], ("OB",)) if e["t"] >= first_t]
    mine = ob_events(lambda ob: bounce(ob, int(cfg_ob["obWait"])))
    assert {(e["t"], e["dir"]) for e in m12} == {(e["t"], e["dir"]) for e in mine}, "el rebote del motor 12 no se repite"
    print(f"\n=== El order block en el rebote: {len(m12)} señales con el motor 12 (la corrida de la galería: {res_ob['summary']['n']} trades,"
          f" {res_ob['summary']['avgR']:+.3f} R por trade)")

    user_ob = {4: None, 7: None, 17: None, 24: None}
    for n_ in user_ob:
        t = t12["OB"][n_]
        e = next(e for e in m12 if e["t"] == t["signal"] and e["dir"] == t["dir"])
        user_ob[n_] = next(ob for ob in obs if T[ob["index"]] == e["info"]["candle"] and ob["dir"] == e["dir"])

    for n_, ob in user_ob.items():
        a = atr14[ob["touched"]]
        print(f"  caso {n_}: OB {'alcista' if ob['dir'] > 0 else 'bajista'} de la vela del {col(T[ob['index']])}, de {ob['bottom']:,.1f} a"
              f" {ob['top']:,.1f} (mitad {ob['mid']:,.1f}); primer toque {col(T[ob['touched']])}; llega a la mitad"
              f" {col(T[ob['half']]) if ob['half'] is not None else 'nunca'}; se rompe {col(T[ob['broken']]) if ob['broken'] is not None else 'no'}")
        for k in range(ob["touched"], min(n, ob["touched"] + 14)):
            edge = ob["top"] if ob["dir"] > 0 else ob["bottom"]
            pos = ob["dir"] * (c[k] - edge) / a
            print(f"      {col(T[k])}  a {o[k]:>9,.1f} m {h[k]:>9,.1f} n {l[k]:>9,.1f} c {c[k]:>9,.1f}  cierre a {pos:+.2f} ATR del borde"
                  f"{'  ← motor 12' if T[k] == t12['OB'][n_]['signal'] else ''}")

    variants = [("motor 12: el rebote a lo sumo 3 velas después del toque", lambda ob: bounce(ob, 3))]
    for w in (5, 10, 20, 50):
        variants.append((f"lo mismo, a lo sumo {w} velas", lambda ob, w=w: bounce(ob, w)))
    for w in (3, 10, 20):
        variants.append((f"tras llegar a la mitad de la zona, a lo sumo {w} velas después del toque", lambda ob, w=w: bounce(ob, w, half=True)))
    for w in (3, 10):
        variants.append((f"una vela del color del OB, a lo sumo {w} velas", lambda ob, w=w: bounce(ob, w, color=True)))
    variants.append(("tras llegar a la mitad y una vela del color del OB, a lo sumo 10 velas", lambda ob: bounce(ob, 10, half=True, color=True)))

    original = rt._smc_events
    table = []
    try:
        for label, pick in variants + [("a favor de la tendencia que lo crea: en la vela de la ruptura que lo deja (obAt «created»)", None)]:
            if pick is None:
                evs = [e for e in smc.events(bars, TF, {**rule_ob["smc"], "obAt": "created"}, ("OB",)) if e["t"] >= first_t]
            else:
                evs = ob_events(pick)
            rt._smc_events = lambda rule, span, evs=evs: evs
            out = rt.run(SYMBOL, rule_ob, span_ob, phase, None, base=True)
            sm = out["summary"]
            edge, leg = out.get("edge") or {}, out.get("legEdge") or {}
            moved = {}
            for n_, ob in user_ob.items():
                u = pick(ob) if pick is not None else ob["known"]
                tr = None
                if u is not None:
                    tr = next((x for x in out["trades"] if x["signal"] == T[u] and x["dir"] == ob["dir"]), None)
                moved[n_] = ("sin señal" if u is None else col(T[u])) + ("" if tr is None else f" ({tr['r']:+.2f} R)")
            print(f"  · {label}: {len(evs)} señales, {sm['n']} trades, {sm.get('winRate', 0):.1f}% ganan, {sm['avgR']:+.3f} R por trade;"
                  f" contra el azar {edge.get('r', float('nan')):+.3f} ({edge.get('low', float('nan')):+.2f} a {edge.get('high', float('nan')):+.2f}),"
                  f" contra seguir el tramo {leg.get('r', float('nan')):+.3f}")
            print(f"      los casos del usuario: {moved}")
            table.append((label, len(evs), sm["n"], sm["avgR"]))
    finally:
        rt._smc_events = original
    bk = rt.load_run(runs10["BK"]["run"])["summary"]
    print(f"  · el breaker de la galería del motor 10 (el OB roto, en el regreso): {bk['n']} trades, {bk.get('winRate', 0):.1f}% ganan,"
          f" {bk['avgR']:+.3f} R por trade")
    print(f"\nListo en {time.time() - started:.0f} s.")


if __name__ == "__main__":
    main()
