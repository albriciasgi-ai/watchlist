"""
Protocolo (30/11/2026), la galería de los cambios del motor 14 (cuarta revisión de la galería 3). El usuario aprobó la
propuesta 19 («sí, que sea un swing»), pidió medir la tendencia de la que viene el 1.er sabio y usarla como filtro (sobre
el 22) y probar en el sabio breakout los labios por fuera; como con los motores 12 y 13, otra página solo con los cambios.

Las corridas, en la copia aislada (POST /api/tester/run/BTCUSDT), con la misma regla de su corrida del motor 13:
- la barra divergente, el AO tres barras y la ruptura de fractal con el motor 14 (lo nuevo es de fábrica: la regla de
  antes, sin cifras propias, ya lo trae);
- el sabio breakout con la opción nueva encendida: los labios por fuera.

Los casos, solo de lo que cambió:
- la barra divergente: la que el usuario vio mejor en la imagen de su 66 y 3 de las que quedan y no vio. Desde el motor
  14 la señal es la vela que confirma el swing: se compara por la barra (la vela del evento), no por la señal;
- el AO tres barras y la ruptura de fractal: las señales nuevas (al pie, la barra del otro lado que antes las cancelaba) y,
  si no llegan a 4, de las que quedan y no vio;
- el sabio breakout con la opción: 4 de los que quedan y no vio.

Imprime además qué casos del usuario (los de sus revisiones) quedan y cuáles salen con el motor 14.

Escribe evidencia/etapa7/galeria_corridas_m14.json, la cola de captura evidencia/etapa7/cola_m14.json y, en cada carpeta
G14_<código> de evidencia/pantalla, cifras.json: lo que midió el motor 14 en cada caso, al pie de su imagen.

Uso (desde backend/, con el backend aislado del motor 14 en el 9300):
    python -X utf8 -B tests/audit/galeria_corridas_m14.py [códigos] [--cifras]
--cifras: rehace solo el pie de cada caso y la cola, con la corrida ya capturada.
"""
import copy
import json
import os
import sys
import time
from pathlib import Path

os.environ.setdefault("ORDERFLOW_OBSERVER", r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\observer_aislado")
os.environ.setdefault("TESTER_AUTO_UPDATE", "0")
HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[1]
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(HERE))

import galeria_corridas_m10 as m10  # noqa: E402
import galeria_corridas_m13 as m13  # noqa: E402
import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import williams  # noqa: E402

M14 = ("WD", "WA", "WF", "WB")
SYMBOL, TF = "BTCUSDT", 240
TF_MS = TF * 60000
WISE_13 = {"firstSwing": False, "minTrendBars": 0}  # Lo de antes: el motor 13
LIPS = {"wbLipsOut": True}  # La opción nueva del sabio breakout
OPTS = {code: {"until": "signal", "after": 8, "longBars": 1000000000, "before": 20, "panels": True} for code in M14}
MIN_BEFORE, MAX_BEFORE = 12, 80
col, price = m13.col, m13.price


def seen_signals(code, pages):
    """Las velas que el usuario ya vio de ese elemento en las páginas de la galería 3 (3, 3b y 3c), por la vela del evento:
    hasta el motor 13 la señal de una barra divergente era su vela."""
    seen = set()
    for folder, runs in pages:
        path = g.SHOTS / f"{folder}_{code}"
        if code not in runs or not path.exists():
            continue
        numbers = {int(f.name[6:10]) for f in path.glob("trade_[0-9][0-9][0-9][0-9]*.jpg")}
        trades = {t["n"]: t for t in rt.load_run(runs[code]["run"])["trades"]}
        seen |= {(trades[n]["signal"], trades[n]["dir"]) for n in numbers if n in trades}
    return seen


def first_valid_at(firsts, h, l, j, d):
    """El 1.er sabio más reciente del lado d que vale en la vela j, con la vela en que se sabe (williams.first_chains del
    motor 14, escrito aparte): se sabe en j o antes, el precio no pasó su stop, no se supo uno del otro lado después de
    él y tiene FIRST_LIFE velas o menos."""
    best = None
    for w in firsts:
        k = w["index"]
        if w["dir"] != d or w.get("known", k) > j or k >= j or j - k > williams.FIRST_LIFE:
            continue
        if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
            continue
        if any(x["dir"] == -d and x["index"] > k and x.get("known", x["index"]) <= j for x in firsts):
            continue
        best = w
    return best


def chain_first(firsts, seconds, h, l, j, d):
    """El 1.er sabio de la cadena del 3.º en la vela j: el más reciente que vale en j y tiene un 2.º después de él."""
    best = None
    for w in firsts:
        k = w["index"]
        if w["dir"] != d or w.get("known", k) > j or k >= j or j - k > williams.FIRST_LIFE:
            continue
        if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
            continue
        if any(x["dir"] == -d and x["index"] > k and x.get("known", x["index"]) <= j for x in firsts):
            continue
        if any(x["dir"] == d and k < x["index"] <= j for x in seconds):
            best = w
    return best


def trend_text(trend, d, start):
    """Las velas de la tendencia en palabras: con 100 (TREND_BACK) el extremo puede estar más atrás."""
    way = "bajada" if d > 0 else "subida"
    if trend >= williams.TREND_BACK:
        return f"{trend} velas de {way} o más"
    return f"{trend} velas de {way}, desde el {'máximo' if d > 0 else 'mínimo'} del {col(start)}"


def drawn_firsts(pages, ctx, runs):
    """Las barras divergentes que el usuario ya vio sin ser un caso suyo de la barra divergente: el «1» de las cadenas de
    los casos del AO tres barras y de la ruptura de fractal que juzgó (con las reglas del motor 13, que dibujaban un 1.er
    sabio igual o más amplio que el 14), y el mínimo que señaló a la izquierda de su 165 en la primera revisión (el 164 de
    esa corrida, que la app tomó). (vela, lado)"""
    T, h, l, idx = ctx["T"], ctx["h"], ctx["l"], ctx["idx"]
    old, seconds = [{**w, "known": w["index"]} for w in ctx["old_firsts"]], ctx["seconds"]
    out = set()
    for code in ("WA", "WF"):
        for (t_signal, d) in seen_signals(code, pages):
            j = idx.get(t_signal)
            if j is None:
                continue
            w = first_valid_at(old, h, l, j, d) if code == "WA" else chain_first(old, seconds, h, l, j, d)
            if w is not None:
                out.add((T[w["index"]], d))
    t164 = {t["n"]: t for t in rt.load_run(runs["m1"]["WD"]["run"])["trades"]}[164]
    out.add((t164["signal"], t164["dir"]))
    return out


def why_not_first(x, ctx):
    """Por qué una barra divergente del motor 13 ya no es un 1.er sabio con el 14."""
    h, l = ctx["h"], ctx["l"]
    i, d = x["index"], x["dir"]
    reasons = []
    if williams.trend_bars(h, l, i, d) < williams.DEFAULTS["minTrendBars"]:
        reasons.append(f"viene de {williams.trend_bars(h, l, i, d)} velas de tendencia (pide {williams.DEFAULTS['minTrendBars']})")
    if (i, -d) not in ctx["fractal_known"]:
        reasons.append("no es un swing")
    return " y ".join(reasons) or "?"


def explain(code, e, ctx, new_case, trade):
    """Lo que midió el motor 14 en el caso, en una línea, y las velas de antes de la señal que tienen que verse."""
    T, h, l, c, s = (ctx[k] for k in ("T", "h", "l", "c", "s"))
    idx, firsts, seconds, old_firsts = ctx["idx"], ctx["firsts"], ctx["seconds"], ctx["old_firsts"]
    i, d, info = idx[e["t"]], e["dir"], e["info"]

    def first_text(w, j):
        return (f"el 1.er sabio del {col(T[w['index']])} ({j - w['index']} velas antes), un swing confirmado el"
                f" {col(T[w['known']])}, tras {trend_text(w['trend'], w['dir'], T[w['index'] - w['trend']])}")

    def cancelled_by(w, j):
        """Con el motor 13, la barra divergente del otro lado que cancelaba a este 1.er sabio en la vela j."""
        for x in old_firsts:
            if x["dir"] != -d or not (w["index"] < x["index"] <= j):
                continue
            new_x = next((f for f in firsts if f["index"] == x["index"] and f["dir"] == x["dir"]), None)
            bar = "esta misma vela era una barra divergente" if x["index"] == j else f"la barra divergente del {col(T[x['index']])}"
            if new_x is None:
                return f"; con el motor 13, {bar} del otro lado lo cancelaba; con el 14 ya no es un 1.er sabio: {why_not_first(x, ctx)}"
            if new_x["known"] > j:
                return (f"; con el motor 13, {bar} del otro lado lo cancelaba; con el 14 es un swing que se confirma el"
                        f" {col(T[new_x['known']])}, y lo cancela desde ahí")
        return ""

    if code == "WD":
        k = idx[info["confirmed"]] if "confirmed" in info else i
        q = i - info["trend"]
        moved = f"{(c[k] - c[i]) * d / s['atr'][i]:+.2f}".replace("-0.00", "+0.00")
        text = (f"la barra del {col(T[i])} (el recuadro) es un swing: las 2 velas siguientes no llegan a su"
                f" {'mínimo' if d > 0 else 'máximo'}, y se sabe al cerrar la del {col(T[k])}, la señal ({k - i} velas después);"
                f" en esas velas el cierre se movió {moved} ATR a favor. Viene de {trend_text(info['trend'], d, T[q])} (pide 20 o más)."
                f" A {info['dist']:.2f} ATR de las líneas, la boca abierta {info['mouth']:.2f} ATR, ángulo {info['angle']:.1f}°")
        if ctx.get("user66") == i:
            text += (f" · es la barra que viste mejor en la imagen de tu 66 (la del {col(T[ctx['i66']])}, a su izquierda, no es un"
                     f" swing: el precio siguió {'bajando' if d > 0 else 'subiendo'})")
        return text, max(min(info["trend"] + 4, MAX_BEFORE), 20)
    if code == "WA":
        w = first_valid_at(firsts, h, l, i, d)
        text = (f"el AO en la señal: {s['ao'][i]:+,.1f} ({'bajo' if d > 0 else 'sobre'} el cero); tras {first_text(w, i)}")
        if new_case:
            text += " · nueva con el motor 14" + cancelled_by(w, i)
        return text, i - w["index"] + 5
    if code == "WF":
        w = chain_first(firsts, seconds, h, l, i, d)
        x = next(x for x in seconds if x["dir"] == d and w["index"] < x["index"] <= i)
        text = (f"la vela cierra {price(abs(c[i] - info['level']))} más allá del fractal ({price(info['level'])}); tras {first_text(w, i)},"
                f" y el 2.º del {col(T[x['index']])}, con el AO en {s['ao'][x['index']]:+,.1f}")
        if new_case:
            text += " · nueva con el motor 14" + cancelled_by(w, i)
        return text, i - w["index"] + 5
    if code == "WB":
        f = idx[info["fractal"]]
        J, Tt, L = s["jaw"][i], s["teeth"][i], s["lips"][i]
        out = (L - max(Tt, J)) if d > 0 else (min(Tt, J) - L)
        text = (f"en la vela de la ruptura los labios ({price(L)}) quedan {'sobre' if d > 0 else 'bajo'} los dientes ({price(Tt)}) y la"
                f" mandíbula ({price(J)}), a {out / s['atr'][i]:.2f} ATR de la más cercana; antes, las líneas en una franja de"
                f" {info['flat']:.2f} ATR en {info['flatBars']} velas; la vela cierra {price(abs(c[i] - info['level']))} más allá del fractal"
                f" del {col(T[f])} ({price(info['level'])}), con {info['volume']:.1f} veces la mediana del volumen de las 20 anteriores")
        return text, max(info["flatBars"], i - f) + 6
    return "", 20


def user_cases(ctx, events14, runs):
    """Los casos que el usuario juzgó en sus revisiones: cuáles siguen con el motor 14. La barra divergente, por su vela; el
    AO tres barras y la ruptura de fractal, por la vela de la señal."""
    T, idx = ctx["T"], ctx["idx"]
    trades = lambda key, code: {t["n"]: t for t in rt.load_run(runs[key][code]["run"])["trades"]}
    wd_bars = {(e["t"], e["dir"]) for e in events14["WD"]}
    lists = {
        "WD": [("1.ª", "m1", (301, 164)), ("2.ª", "m10", (194,)), ("3.ª", "m12", (28, 81)), ("4.ª", "m13", (22, 24, 47, 66))],
        "WA": [("2.ª", "m10", (26, 30)), ("4.ª", "m13", (10, 13, 34, 40))],
        "WF": [("3.ª", "m12", (14, 17, 25, 41)), ("4.ª", "m13", (17, 28, 29, 33))],
    }
    out = {}
    for code, groups in lists.items():
        have = wd_bars if code == "WD" else {(e["t"], e["dir"]) for e in events14[code]}
        for review, key, numbers in groups:
            tr = trades(key, code)
            for n in numbers:
                t = tr[n]
                out[f"{code} {n} ({review})"] = (col(t["signal"]), (t["signal"], t["dir"]) in have)
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    only = {a for a in sys.argv[1:] if not a.startswith("--")}
    runs = {"m1": json.loads(g.RUNS.read_text(encoding="utf-8"))}
    for key in ("m10", "m12", "m13"):
        runs[key] = json.loads(g.RUNS.with_name(f"galeria_corridas_{key}.json").read_text(encoding="utf-8"))
    pages = (("G", runs["m1"]), ("G10", runs["m10"]), ("G12", runs["m12"]), ("G13", runs["m13"]))
    path = g.RUNS.with_name("galeria_corridas_m14.json")
    out = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    queue_path = g.RUNS.with_name("cola_m14.json")
    queue = {q["name"]: q for q in (json.loads(queue_path.read_text(encoding="utf-8")) if queue_path.exists() else [])}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    ctx, events14 = None, {}
    # El AO tres barras y la ruptura de fractal primero: la barra divergente no repite el 1.er sabio de sus casos
    for code in ("WA", "WF", "WD", "WB"):
        if only and code not in only:
            continue
        t0 = time.time()
        old_run = runs["m13"][code]["run"]
        old = rt.load_run(old_run)
        rule = copy.deepcopy(old["rule"])
        if code == "WB":
            rule["name"] = "PRUEBA E-WB · Sabio breakout con los labios por fuera"
            rule["wise"] = {**rule["wise"], **LIPS}
        if "--cifras" in flags and code in out:
            run_id = out[code]["run"]
            detail = m8.call("GET", f"/api/tester/result/{run_id}")
            result = detail.get("result") or detail
        else:
            run_id, result = m8.run(rule)
        assert result.get("engine") == rt.ENGINE == 14, result.get("engine")
        rule = result["rule"]
        if ctx is None:
            span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
            bars = span["bars"]
            o, h, l, c = ([b[k] for b in bars] for k in ("o", "h", "l", "c"))
            s = williams.compute(h, l, c)
            # Los sabios con la regla de la barra divergente (la misma de las tres corridas de los sabios)
            full = {**williams.DEFAULTS, **m10.wise_cfg(rt.load_run(runs["m13"]["WD"]["run"])["rule"])}
            firsts, seconds = williams.first_second(o, h, l, c, s, full)
            old_firsts = williams.first_second(o, h, l, c, s, {**full, **WISE_13})[0]
            T = [b["t"] for b in bars]
            idx = {t: i for i, t in enumerate(T)}
            ctx = {"bars": bars, "T": T, "o": o, "h": h, "l": l, "c": c, "idx": idx, "s": s, "firsts": firsts, "seconds": seconds,
                   "old_firsts": old_firsts, "lead": span["lead"],
                   "fractal_known": {(f["index"], f["dir"]): f["known"] for f in s["fractals"]}}
            # La barra que el usuario vio mejor en la imagen de su 66: la siguiente bajista, que sí es un swing
            t66 = {t["n"]: t for t in rt.load_run(runs["m13"]["WD"]["run"])["trades"]}[66]
            i66 = idx[t66["signal"]]
            later = next(w for w in firsts if w["dir"] == t66["dir"] and w["index"] > i66)
            assert later["index"] - i66 <= 10, later["index"] - i66
            ctx["i66"], ctx["user66"] = i66, later["index"]
        bars, T, idx = ctx["bars"], ctx["T"], ctx["idx"]
        first_t = T[ctx["lead"]]
        trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
        trade_of = {t["n"]: t for t in trades}
        cfg = m10.wise_cfg(rule)
        for key in ("wbBars", "wbVol", "wbFlatBars", "wbFlatAtr", "wbLipsOut"):
            if key in rule["wise"]:
                cfg[key] = rule["wise"][key]
        new_events = [e for e in williams.events(bars, TF, cfg, (code,), at_hit=True) if e["t"] >= first_t]
        old_cfg = {k: v for k, v in cfg.items() if k != "wbLipsOut"}
        old_events = [e for e in williams.events(bars, TF, {**old_cfg, **WISE_13}, (code,), at_hit=True) if e["t"] >= first_t]
        events14[code] = new_events
        # La señal de cada trade es la vela con que se sabe el evento (en la barra divergente, la que confirma el swing)
        by_signal = {(e["known"] - TF_MS, e["dir"]): e for e in new_events}
        old_keys = {(e["t"], e["dir"]) for e in old_events}
        seen = seen_signals(code, pages)
        must, pool = [], []
        if code == "WD":
            for t in trades:
                e = by_signal[(t["signal"], t["dir"])]
                if idx[e["t"]] == ctx["user66"]:
                    must.append(t["n"])
            seen = seen | drawn_firsts(pages, ctx, runs) | ctx.get("case_firsts", set())
            pool = [t for t in trades if t["n"] not in must and (by_signal[(t["signal"], t["dir"])]["t"], t["dir"]) not in seen]
        elif code in ("WA", "WF"):
            fresh = [t for t in trades if (t["signal"], t["dir"]) not in old_keys]
            if len(fresh) >= g.PER_ELEMENT:
                pool = fresh
            else:
                must = [t["n"] for t in fresh]
                pool = [t for t in trades if (t["signal"], t["dir"]) not in seen and t not in fresh]
        elif code == "WB":
            pool = [t for t in trades if (t["signal"], t["dir"]) not in seen]
        rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(pool)]
        picked = [it["n"] for it in g.pick(rest, g.PER_ELEMENT - len(must))] if g.PER_ELEMENT > len(must) else []
        chosen = sorted(set(must) | set(picked))
        keys = {str(n): f"{code}14-{n}" for n in chosen}
        if code in ("WA", "WF"):
            for n in chosen:
                j, d = idx[trade_of[n]["signal"]], trade_of[n]["dir"]
                w = (first_valid_at(ctx["firsts"], ctx["h"], ctx["l"], j, d) if code == "WA"
                     else chain_first(ctx["firsts"], ctx["seconds"], ctx["h"], ctx["l"], j, d))
                ctx.setdefault("case_firsts", set()).add((T[w["index"]], d))
        figures, befores, fits = {}, {}, {}
        for n in chosen:
            t = trade_of[n]
            e = by_signal[(t["signal"], t["dir"])]
            new_case = (e["t"], e["dir"]) not in old_keys
            text, before = explain(code, e, ctx, new_case, t)
            figures[str(n)] = text
            befores[str(n)] = before = max(MIN_BEFORE, min(MAX_BEFORE, before + (idx[t["signal"]] - idx[e["t"]])))
            i = idx[t["signal"]]
            span_bars = range(max(0, i - before), min(len(ctx["h"]), i + OPTS[code]["after"] + 1))
            lo, hi = min(ctx["l"][k] for k in span_bars), max(ctx["h"][k] for k in span_bars)
            fits[str(n)] = [lo - 0.08 * (hi - lo), hi + 0.08 * (hi - lo)]
        folder = g.SHOTS / f"G14_{code}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cifras.json").write_text(json.dumps(figures, ensure_ascii=False, indent=1), encoding="utf-8")
        queue[f"G14_{code}"] = {"name": f"G14_{code}", "run": run_id, "only": chosen,
                                "opts": {**OPTS[code], "befores": befores, "fit": fits}, "linesName": "lineas"}
        out[code] = {"run": run_id, "tf": rule["tf"], "engine": result.get("engine"), "trades": (result.get("summary") or {}).get("n"),
                     "before": (old.get("summary") or {}).get("n"), "signals": result.get("signals"), "events": len(new_events),
                     "eventsBefore": len(old_events), "new": len([e for e in new_events if (e["t"], e["dir"]) not in old_keys]),
                     "chosen": chosen, "keys": keys, "must": must, "pool": len(pool), "previous": {"run": old_run}}
        print(code, run_id, f"señales {len(old_events)} → {len(new_events)} ({out[code]['new']} nuevas); trades {out[code]['before']} → {out[code]['trades']};"
              f" casos {chosen} (fijos {must}; de {len(pool)})", f"{time.time() - t0:.0f} s", flush=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        queue_path.write_text(json.dumps([queue[k] for k in sorted(queue, key=lambda x: M14.index(x[4:]))], ensure_ascii=False, indent=1),
                              encoding="utf-8")
    if all(code in events14 for code in ("WD", "WA", "WF")):
        print("\nTus casos con el motor 14 (sigue / sale):")
        for name, (when, kept) in user_cases(ctx, events14, runs).items():
            print(f"  {name:<14} {when}  {'sigue' if kept else 'SALE'}")


if __name__ == "__main__":
    main()
