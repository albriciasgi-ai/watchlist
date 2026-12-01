"""
Protocolo de pruebas (30/11/2026): la cuarta revisión de la galería 3, la página de los cambios del motor 13
(GALERIA_3c_cambios_motor13.html; las marcas en evidencia/etapa7/galeria_marcas_3d.txt). Mide en BTC 4h, fase 1, con las
velas de la copia aislada:
- la barra divergente como swing confirmado (lo pidió el usuario): su extremo pasa el de las N velas anteriores y las M
  siguientes no lo alcanzan, y se sabe al cerrar la última de ellas (como los patrones de vela del motor 7); con ella
  cambian el 2.º y el 3.º, que la piden;
- lo que separa el 22 (No: «al final de una tendencia que ya lleva varios impulsos»; el Alligator «cambiando de
  orientación») y el 1.er sabio del AO 34 de los Sí;
- el sabio breakout con el Alligator alineado en el sentido de la ruptura (la opción que pidió);
- el order block a favor y en contra (con la regla de la galería; «Invertir» ya existe en la regla);
- el caso 9 del order block: las 50 velas siguientes.

Solo lee. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria3d.py
"""
import datetime as dt
import json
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
    load = lambda name: json.loads(g.RUNS.with_name(name).read_text(encoding="utf-8"))
    runs1, runs10, runs12, runs13 = json.loads(g.RUNS.read_text(encoding="utf-8")), load("galeria_corridas_m10.json"), \
        load("galeria_corridas_m12.json"), load("galeria_corridas_m13.json")
    trades = lambda runs, code: {t["n"]: t for t in rt.load_run(runs[code]["run"])["trades"]}
    t1, t10wd, t10wa = trades(runs1, "WD"), trades(runs10, "WD"), trades(runs10, "WA")
    t12wd, t12wa, t12wf = trades(runs12, "WD"), trades(runs12, "WA"), trades(runs12, "WF")
    t13 = {code: trades(runs13, code) for code in ("WD", "WA", "WF", "WB", "OB")}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule_wd = rt.load_run(runs13["WD"]["run"])["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule_wd, rt.detect_span(SYMBOL, TF, phase, rule_wd))
    bars, lead = span["bars"], span["lead"]
    T = [b["t"] for b in bars]
    o, h, l, c, v = ([b[k] for b in bars] for k in ("o", "h", "l", "c", "vol"))
    n = len(bars)
    idx = {t: i for i, t in enumerate(T)}
    s = williams.compute(h, l, c)
    cfg = {**williams.DEFAULTS, **m10.wise_cfg(rule_wd)}
    firsts, seconds = williams.first_second(o, h, l, c, s, cfg)
    allig = cfg["alligatorFilter"]
    print(f"BTC 4h, fase 1: {n - lead:,} velas. Motor 13: {sum(w['index'] >= lead for w in firsts)} barras divergentes")

    # ------------------------------------------------------------------ la barra divergente como swing confirmado
    def swing(k, d, before, after):
        """Como _pattern_swing del motor 7: el extremo de la vela k pasa el de las `before` anteriores (un empate no es
        swing) y las `after` siguientes no lo alcanzan. La vela que lo confirma, o None."""
        if k - before < 0 or k + after >= n:
            return None
        x = l[k] if d > 0 else h[k]
        reach = (lambda q: l[q] <= x) if d > 0 else (lambda q: h[q] >= x)
        if any(reach(q) for q in range(k - before, k)) or any(reach(q) for q in range(k + 1, k + after + 1)):
            return None
        return k + after

    def chains(fs, ss):
        """El 2.º y el 3.º (a mercado) con 1.er sabios que se saben en fs[i]["known"]: el 1.º vale desde que se sabe,
        mientras el precio no pase su otro extremo, no se sepa uno del otro lado y tenga FIRST_LIFE velas o menos."""
        valid = {1: [False] * n, -1: [False] * n}
        chain = {1: [False] * n, -1: [False] * n}
        for w in fs:
            k, d, known = w["index"], w["dir"], w["known"]
            end = min(n - 1, k + williams.FIRST_LIFE)
            for j in range(k + 1, end + 1):
                if (l[j] < l[k]) if d > 0 else (h[j] > h[k]):
                    end = j - 1
                    break
            opp = [x["known"] for x in fs if x["dir"] == -d and x["index"] > k]
            if opp:
                end = min(end, min(opp) - 1)
            follow = next((x["index"] for x in sorted(ss, key=lambda x: x["index"]) if x["dir"] == d and x["index"] > k), None)
            for j in range(max(k + 1, known), end + 1):
                valid[d][j] = True
                if follow is not None and follow <= j:
                    chain[d][j] = True
        wa = {(x["index"], x["dir"]) for x in ss if valid[x["dir"]][x["index"]] and x["index"] >= lead}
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

    base = [{**w, "known": w["index"]} for w in firsts]
    wa13, wf13 = chains(base, seconds)
    ev = williams.events(bars, TF, m10.wise_cfg(rule_wd), ("WA", "WF"), at_hit=True)
    assert wa13 == {(idx[e["t"]], e["dir"]) for e in ev if e["code"] == "WA" and e["t"] >= T[lead]}
    assert wf13 == {(idx[e["t"]], e["dir"]) for e in ev if e["code"] == "WF" and e["t"] >= T[lead]}

    def first_valid_at(fs, j, d):
        """El 1.er sabio más reciente del lado d que vale en la vela j (como valid_first, con la vela en que se sabe)."""
        best = None
        for w in fs:
            k = w["index"]
            if w["dir"] != d or w["known"] > j or k >= j or j - k > williams.FIRST_LIFE:
                continue
            if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
                continue
            if any(x["dir"] == -d and x["index"] > k and x["known"] <= j for x in fs):
                continue
            best = w
        return best

    def chain_first(fs, ss, j, d):
        best = None
        for w in fs:
            k = w["index"]
            if w["dir"] != d or w["known"] > j or k >= j or j - k > williams.FIRST_LIFE:
                continue
            if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
                continue
            if any(x["dir"] == -d and x["index"] > k and x["known"] <= j for x in fs):
                continue
            if any(x["dir"] == d and k < x["index"] <= j for x in ss):
                best = w
        return best

    # Los 1.er sabios que el usuario juzgó, en sus cuatro revisiones (los que el motor 13 conserva)
    cases = []
    seen = set()

    def add(name, i, d, mark):
        if i is None or (i, d) in seen:
            return
        seen.add((i, d))
        cases.append((name, i, d, mark))

    for n_, mk in {301: "Sí", 164: "Sí"}.items():
        add(f"barra {n_} (1.ª)", idx[t1[n_]["signal"]], t1[n_]["dir"], mk)
    add("barra 194 (2.ª)", idx[t10wd[194]["signal"]], t10wd[194]["dir"], "Sí")
    for n_, mk in {28: "Sí", 81: "Sí"}.items():
        add(f"barra {n_} (3.ª)", idx[t12wd[n_]["signal"]], t12wd[n_]["dir"], mk)
    for n_, mk in {22: "No", 24: "Sí", 47: "Sí", 66: "Sí"}.items():
        add(f"barra {n_} (4.ª)", idx[t13["WD"][n_]["signal"]], t13["WD"][n_]["dir"], mk)
    for n_ in (26, 30):
        t = t10wa[n_]
        w = first_valid_at(base, idx[t["signal"]], t["dir"])
        add(f"1.º del AO {n_} (2.ª)", w and w["index"], t["dir"], "Sí")
    for n_, mk in {10: "Sí", 13: "Sí", 34: "No (el 2.º, Sí)", 40: "Sí"}.items():
        t = t13["WA"][n_]
        w = first_valid_at(base, idx[t["signal"]], t["dir"])
        add(f"1.º del AO {n_} (4.ª)", w and w["index"], t["dir"], mk)
    for n_ in (14, 17, 25, 41):
        t = t12wf[n_]
        w = chain_first(base, seconds, idx[t["signal"]], t["dir"])
        add(f"1.º del fractal {n_} (3.ª)", w and w["index"], t["dir"], "Sí")
    for n_ in (17, 28, 29, 33):
        t = t13["WF"][n_]
        w = chain_first(base, seconds, idx[t["signal"]], t["dir"])
        add(f"1.º del fractal {n_} (4.ª)", w and w["index"], t["dir"], "Sí")
    # La barra divergente que el usuario ve mejor en la imagen del 66: la siguiente bajista
    i66 = idx[t13["WD"][66]["signal"]]
    later = next(w for w in firsts if w["dir"] < 0 and w["index"] > i66)
    add("la de la derecha del 66", later["index"], -1, "mejor que el 66")

    variants = [(5, 2), (3, 2), (2, 2), (5, 1), (3, 1), (1, 2)]
    print("\n=== La barra divergente como swing: el extremo pasa el de N velas anteriores y M siguientes no lo alcanzan")
    print(f"  {'caso':<28} {'marca':<16} {'fecha':<15} " + " ".join(f"{b}/{a}" for b, a in variants)
          + "   antes  después (mín. o máx. de las 2 siguientes contra la barra, en ATR)")
    for name, i, d, mk in cases:
        marks = []
        for b, a in variants:
            marks.append(" ✓ " if swing(i, d, b, a) is not None else " ✗ ")
        nxt = [(l[q] - l[i]) if d > 0 else (h[i] - h[q]) for q in range(i + 1, min(n, i + 3))]
        prev = [(l[q] - l[i]) if d > 0 else (h[i] - h[q]) for q in range(max(0, i - 5), i)]
        a = s["atr"][i]
        print(f"  {name:<28} {mk:<16} {col(T[i]):<15} " + " ".join(marks)
              + f"   {min(prev) / a:+.2f}  {', '.join(f'{x / a:+.2f}' for x in nxt)}")

    print("\n  señales (y los Sí que salen):")
    for b, a in variants:
        fs = []
        for w in firsts:
            k = swing(w["index"], w["dir"], b, a)
            if k is not None:
                fs.append({**w, "known": k})
        wa, wf = chains(fs, seconds)
        kept = {(w["index"], w["dir"]) for w in fs}
        out_yes = [name.split(" (")[0] for name, i, d, mk in cases if mk.startswith("Sí") and (i, d) not in kept]
        out_no = [name.split(" (")[0] for name, i, d, mk in cases if not mk.startswith("Sí") and mk != "mejor que el 66" and (i, d) not in kept]
        print(f"  · {b} antes y {a} después: barra divergente {sum(w['index'] >= lead for w in fs)}, AO tres barras {len(wa)},"
              f" ruptura de fractal {len(wf)} · salen los Sí {out_yes} · salen los No {out_no}"
              f" · la de la derecha del 66: {'queda' if (later['index'], -1) in kept else 'sale'}")

    # El swing de Williams: la barra divergente es un fractal (dos velas a cada lado, sin contar las iguales de la derecha),
    # y se sabe cuando se sabe el fractal
    fractal_known = {(f["index"], -f["dir"]): f["known"] for f in s["fractals"]}
    fs = [{**w, "known": fractal_known[(w["index"], w["dir"])]} for w in firsts if (w["index"], w["dir"]) in fractal_known]
    wa, wf = chains(fs, seconds)
    kept = {(w["index"], w["dir"]) for w in fs}
    out_yes = [name.split(" (")[0] for name, i, d, mk in cases if mk.startswith("Sí") and (i, d) not in kept]
    out_no = [name.split(" (")[0] for name, i, d, mk in cases if not mk.startswith("Sí") and mk != "mejor que el 66" and (i, d) not in kept]
    print(f"  · la barra es un fractal (el swing de Williams): barra divergente {sum(w['index'] >= lead for w in fs)}, AO tres barras {len(wa)},"
          f" ruptura de fractal {len(wf)} · salen los Sí {out_yes} · salen los No {out_no}"
          f" · la de la derecha del 66: {'queda' if (later['index'], -1) in kept else 'sale'}")
    delays = sorted(w["known"] - w["index"] for w in fs if w["index"] >= lead)
    print(f"    se sabe de {delays[0]} a {delays[-1]} velas después de la barra (mediana {delays[len(delays) // 2]})")

    # Los Sí que no son swing con 5 y 2: ¿hay una barra divergente swing en las velas siguientes, que la reemplace?
    print("\n  los Sí que salen con 5 antes y 2 después: las 4 velas siguientes (¿barra divergente del motor 13?, ¿swing?)")
    in13 = {(w["index"], w["dir"]) for w in firsts}
    for name, i, d, mk in cases:
        if not mk.startswith("Sí") or swing(i, d, 5, 2) is not None:
            continue
        row = []
        for q in range(i, min(n, i + 5)):
            ext = (l[q] - l[i]) if d > 0 else (h[i] - h[q])
            row.append(f"{col(T[q])} extremo {ext / s['atr'][i]:+.2f} ATR"
                       + (" · barra divergente" if (q, d) in in13 else "")
                       + (" · swing" if swing(q, d, 5, 2) is not None else ""))
        print(f"  {name}: " + " | ".join(row))

    # ------------------------------------------------------------------ lo que separa el 22 y el 1.º del AO 34
    print("\n=== La tendencia antes de la barra (el 22: «al final de una tendencia que ya lleva varios impulsos»)")
    print("  boca: de la mandíbula a los labios, en ATR, del lado de la tendencia; abierta desde: velas seguidas con la boca"
          " abierta; crece: la boca de hoy menos la de 3 velas antes; tramo: del extremo contrario de las 30 velas"
          " anteriores a la barra, en ATR; impulsos: extremos sucesivos de la tendencia (fractales) en esas 30 velas")
    f_list = s["fractals"]
    for name, i, d, mk in cases:
        a = s["atr"][i]
        mouth = lambda q: d * (s["jaw"][q] - s["lips"][q]) / s["atr"][q] if FIN(s["jaw"][q]) and FIN(s["lips"][q]) and s["atr"][q] > 0 else float("nan")
        run = 0
        while i - run >= 0 and mouth(i - run) > 0:
            run += 1
        window = range(max(0, i - 30), i)
        far = max(h[q] for q in window) if d > 0 else min(l[q] for q in window)
        leg = (far - l[i]) / a if d > 0 else (h[i] - far) / a
        # Impulsos: fractales del lado de la tendencia (mínimos en una bajista) sabidos en las 30 velas, cada uno más allá
        # del anterior
        fr = [f for f in f_list if f["dir"] == -d and i - 30 <= f["index"] < i and f["known"] <= i]
        steps, last = 0, None
        for f in fr:
            if last is None or ((f["price"] < last) if d > 0 else (f["price"] > last)):
                steps += 1
                last = f["price"]
        print(f"  {name:<28} {mk:<16} boca {mouth(i):+.2f}, abierta desde {run:>2} velas, crece {mouth(i) - mouth(i - 3):+.2f};"
              f" tramo {leg:5.1f} ATR; impulsos {steps}")

    # ------------------------------------------------------------------ cuántas velas lleva la tendencia (pedido del usuario)
    print("\n=== Cuántas velas lleva bajando (o subiendo) el precio antes de la barra (el usuario, sobre el 22: «es necesario que haya"
          " estado bajando por un buen tiempo»)")
    print("  desde el extremo: velas desde el máximo (en una alcista) de las W velas anteriores; bajo el Alligator: velas seguidas"
          " con el cierre del lado de la tendencia de los dientes (bajo ellos en una alcista) o de las tres líneas")

    def since_extreme(i, d, w):
        window = range(max(0, i - w), i + 1)
        q = max(window, key=lambda k: (h[k], k)) if d > 0 else min(window, key=lambda k: (l[k], -k))
        return i - q

    def beyond(i, d, key):
        run = 0
        while i - run >= 0:
            q = i - run
            line = s[key][q] if key != "all" else ((min(s["jaw"][q], s["teeth"][q], s["lips"][q])) if d > 0 else max(s["jaw"][q], s["teeth"][q], s["lips"][q]))
            if not FIN(line) or not ((c[q] < line) if d > 0 else (c[q] > line)):
                break
            run += 1
        return run

    keep_swing = {(w["index"], w["dir"]) for w in firsts if (w["index"], w["dir"]) in fractal_known}
    print(f"  {'caso':<28} {'marca':<16} swing  desde el extremo de 50 / 100 / 200   bajo los dientes   bajo las tres líneas")
    for name, i, d, mk in cases:
        print(f"  {name:<28} {mk:<16} {'sí' if (i, d) in keep_swing else 'no':<5}  {since_extreme(i, d, 50):>14} / {since_extreme(i, d, 100):>3} / {since_extreme(i, d, 200):>3}"
              f"   {beyond(i, d, 'teeth'):>16}   {beyond(i, d, 'all'):>20}")
    for w_bars in (100, 200):
        for need in (15, 20, 25, 30, 40):
            fs_t = [w for w in fs if since_extreme(w["index"], w["dir"], w_bars) >= need]
            wa_t, wf_t = chains(fs_t, seconds)
            kept = {(w["index"], w["dir"]) for w in fs_t}
            out_yes = [name.split(" (")[0] for name, i, d, mk in cases if mk.startswith("Sí") and (i, d) in keep_swing and (i, d) not in kept]
            out_no = [name.split(" (")[0] for name, i, d, mk in cases if not mk.startswith("Sí") and mk != "mejor que el 66" and (i, d) not in kept]
            print(f"  · con el swing y {need} velas o más desde el extremo de {w_bars}: barra divergente {sum(w['index'] >= lead for w in fs_t)},"
                  f" AO {len(wa_t)}, fractal {len(wf_t)} · salen los Sí {out_yes} · salen los No {out_no}")

    # ------------------------------------------------------------------ el sabio breakout con el Alligator alineado
    rule_wb = rt.load_run(runs13["WB"]["run"])["rule"]
    wb = [e for e in williams.events(bars, TF, m10.wise_cfg(rule_wb), ("WB",)) if e["t"] >= T[lead]]

    def aligned(j, d, mode):
        J, Tt, L = s["jaw"][j], s["teeth"][j], s["lips"][j]
        if mode == "orden":
            return (L > Tt > J) if d > 0 else (L < Tt < J)
        if mode == "labios":
            return (L > max(Tt, J)) if d > 0 else (L < min(Tt, J))
        if mode == "pendiente":
            return all(d * (s[k][j] - s[k][j - 1]) > 0 for k in ("jaw", "teeth", "lips"))
        if mode == "labios suben":
            return d * (s["lips"][j] - s["lips"][j - 1]) > 0
        return True

    wb_cases = {6: ("4.ª", "Sí"), 11: ("4.ª", "Sí"), 27: ("4.ª", "Sí"), 33: ("4.ª", "Sí (pidió la opción)")}
    t12wb = trades(runs12, "WB")
    print(f"\n=== El sabio breakout con el Alligator alineado en el sentido de la ruptura ({len(wb)} señales con el motor 13)")
    rows = [(f"{k} ({rev})", t13["WB"][k], mk) for k, (rev, mk) in wb_cases.items()] + \
        [(f"{k} (3.ª)", t12wb[k], "Sí") for k in (35, 45)]
    for name, t, mk in rows:
        j, d = idx[t["signal"]], t["dir"]
        J, Tt, L = s["jaw"][j], s["teeth"][j], s["lips"][j]
        a = s["atr"][j]
        order = " > ".join(x for _, x in sorted(((J, "mandíbula"), (Tt, "dientes"), (L, "labios")), reverse=True))
        flags = ", ".join(f"{m}: {'sí' if aligned(j, d, m) else 'no'}" for m in ("orden", "labios", "pendiente", "labios suben"))
        print(f"  {name:<26} {mk:<22} {side(d)} {col(T[j])}: de arriba abajo {order}; {flags}")
    for mode in ("orden", "labios", "pendiente", "labios suben"):
        kept = [e for e in wb if aligned(idx[e["t"]], e["dir"], mode)]
        print(f"  · con «{mode}»: {len(kept)} señales ({sum(e['dir'] > 0 for e in kept)} largos)")

    # ------------------------------------------------------------------ el order block a favor y en contra
    print("\n=== El order block a favor y en contra (la regla de la galería: a mercado, stop 1.5 ATR, 3R)")
    rule_ob = rt.load_run(runs12["OB"]["run"])["rule"]
    span_ob = rt._warmed(SYMBOL, TF, phase, rule_ob, rt.detect_span(SYMBOL, TF, phase, rule_ob))
    for label, extra in (("el rebote de fábrica", {}), ("tras la mitad de la zona (10 velas)", {"obHalf": True, "obWait": 10})):
        for invert in (False, True):
            rule = rt.clean_rule({**rule_ob, "smc": {**rule_ob["smc"], **extra}, "invert": invert})
            out = rt.run(SYMBOL, rule, span_ob, phase, None, base=True)
            sm, edge, leg = out["summary"], out.get("edge") or {}, out.get("legEdge") or {}
            print(f"  · {label}, {'en contra (Invertir)' if invert else 'a favor'}: {sm['n']} trades, {sm.get('winRate', 0):.1f}% ganan,"
                  f" {sm['avgR']:+.3f} R por trade; contra el azar {edge.get('r', float('nan')):+.3f}"
                  f" ({edge.get('low', float('nan')):+.2f} a {edge.get('high', float('nan')):+.2f}), contra seguir el tramo {leg.get('r', float('nan')):+.3f}")

    # ------------------------------------------------------------------ el caso 9 del order block: las 50 velas siguientes
    t9 = t13["OB"][9]
    i = idx[t9["signal"]]
    run_ob = rt.load_run(runs13["OB"]["run"])
    e9 = next(e for e in smc.events(bars, TF, run_ob["rule"]["smc"], ("OB",)) if e["t"] == t9["signal"] and e["dir"] == t9["dir"])
    top, bottom = e9["info"]["top"], e9["info"]["bottom"]
    win = range(i + 1, min(n, i + 51))
    hi_q = max(win, key=lambda q: h[q])
    lo_q = min(win, key=lambda q: l[q])
    a = s["atr"][i]
    print(f"\n=== El caso 9 del order block (tu 17): señal {col(T[i])}, zona de {bottom:,.1f} a {top:,.1f}")
    print(f"  el trade: entra en {t9['entry']:,.1f} (apertura de {col(t9['entry_t'])}), stop {t9['stop']:,.1f}, objetivo {t9['target']:,.1f};"
          f" sale por «{t9['reason']}» el {col(t9['exit_t'])} en {t9['exit']:,.1f}: {t9['r']:+.2f} R")
    print(f"  en las 50 velas siguientes ({col(T[i + 1])} a {col(T[min(n - 1, i + 50)])}): máximo {h[hi_q]:,.1f} el {col(T[hi_q])}"
          f" ({(h[hi_q] - t9['entry']) / a:+.1f} ATR desde la entrada); mínimo {l[lo_q]:,.1f} el {col(T[lo_q])}"
          f" ({(l[lo_q] - t9['entry']) / a:+.1f} ATR); cierre de la vela 50, {c[min(n - 1, i + 50)]:,.1f}")
    broke = next((q for q in win if c[q] < bottom), None)
    print(f"  primer cierre bajo la zona: {col(T[broke]) if broke is not None else 'ninguno'}"
          + (f" ({broke - i} velas después de la señal, en {c[broke]:,.1f})" if broke is not None else ""))
    for q in range(i + 1, min(n, i + 51), 5):
        print(f"    {col(T[q])}  cierre {c[q]:>9,.1f}  ({(c[q] - t9['entry']) / a:+.1f} ATR)")
    print(f"\nListo en {time.time() - started:.0f} s.")


if __name__ == "__main__":
    main()
