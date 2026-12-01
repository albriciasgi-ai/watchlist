"""
Protocolo (29/11/2026), galería 3 con el motor 10: las corridas de los tres sabios y de SMC en la copia aislada
(POST /api/tester/run/BTCUSDT), con la misma regla de su corrida de antes. Lo que cambió lo decidió el usuario el 28/11
(revision_visual/G3_RESPUESTAS.md, «Lo que decidió el usuario»).

Los casos:
- una vela que ya era caso y sigue siendo trade conserva su clave (la marca del usuario sigue): solo puede pasar en la
  barra divergente, que sigue en su vela;
- de los demás casos de antes, la señal nueva del mismo elemento entra como caso nuevo si dio trade: la ruptura de
  fractal del mismo fractal, la ruptura de estructura en su retracción, el order block en su rebote, el breaker en su
  regreso, los iguales en su giro. Así se ve en qué quedó cada caso que el usuario marcó;
- el resto se elige con galeria_html.pick. Las claves nuevas son <código>10-<trade>.

Escribe evidencia/etapa7/galeria_corridas_m10.json, la cola de captura evidencia/etapa7/cola_m10.json (con las velas de
antes de cada caso, `befores`, para que entre lo que la señal pide antes: O-45 y O-46) y, en cada carpeta G10_<código> de
evidencia/pantalla, cifras.json: lo que midió el motor 10 en cada caso, al pie de su imagen.

Uso (desde backend/, con el backend aislado del motor 10 en el 9300):
    python -X utf8 -B tests/audit/galeria_corridas_m10.py [códigos]
"""
import datetime as dt
import json
import os
import statistics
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

import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import smc  # noqa: E402
import williams  # noqa: E402

M10 = ("WD", "WA", "WF", "BS", "OB", "BK", "EQ")
SYMBOL, TF = "BTCUSDT", 240
TF_MS = TF * 60000
WISE_BEFORE = {"minAngle": 0, "secondAfterFirst": False, "thirdClose": False, "thirdAfterSecond": False}
SMC_BEFORE = {"bsAt": "break", "obAt": "created", "bkAt": "break", "eqAt": "sweep", "eqAge": 0}
# Hasta la señal y unas velas después; el order block y el breaker, más, para ver si la zona aguanta (O-46)
OPTS = {code: {"until": "signal", "after": 12 if code in ("OB", "BK") else 8, "longBars": 1000000000, "before": 20} for code in M10}
MIN_BEFORE, MAX_BEFORE = 12, 80


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def price(x):
    return f"{x:,.1f}"


def wise_cfg(rule, before=False):
    w = rule["wise"]
    cfg = {"lookback": w["lookback"], "angBars": w["angBars"], "minGapAtr": w["minGapAtr"], "requireAo": w["requireAo"],
           "alligatorFilter": w["teeth"], **{k: w[k] for k in ("minAngle", "secondAfterFirst", "thirdClose", "thirdAfterSecond") if k in w}}
    return {**cfg, **WISE_BEFORE} if before else cfg


def events_of(code, rule, bars, before=False):
    if code in williams.CODES:
        return williams.events(bars, TF, wise_cfg(rule, before), (code,), at_hit=True)
    return smc.events(bars, TF, {**rule["smc"], **(SMC_BEFORE if before else {})}, (code,))


def touch_of(s, h, l, i, d):
    """La última vela que tocó el Alligator antes de la barra i (la de la angulación del motor 10)."""
    for k in range(i - 1, max(-1, i - 1 - williams.CONTACT_BACK), -1):
        lines = (s["jaw"][k], s["teeth"][k], s["lips"][k])
        if (h[k] >= min(lines)) if d > 0 else (l[k] <= max(lines)):
            return k
    return None


def valid_first(firsts, h, l, j, d):
    """El 1.er sabio más reciente del lado d que vale en la vela j (williams.first_chains, escrito aparte)."""
    best = None
    for w in firsts:
        k = w["index"]
        if w["dir"] != d or k >= j or j - k > williams.FIRST_LIFE:
            continue
        if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
            continue
        if any(v["dir"] == -d and k < v["index"] <= j for v in firsts):
            continue
        best = w
    return best


def same_element(code, old, new_events):
    """La señal nueva del mismo elemento que la señal de antes, o None."""
    for e in new_events:
        if e["dir"] != old["dir"]:
            continue
        if code == "WD" and e["t"] == old["t"]:
            return e
        if code == "WF" and e["info"].get("fractal") == old["info"].get("fractal"):
            return e
        if code == "BS" and e["info"].get("break") == old["t"]:
            return e
        if code in ("OB", "BK") and e["info"].get("candle") == old["info"].get("candle"):
            return e
        if code == "EQ" and e["info"].get("second") == old["info"].get("second"):
            return e
    return None


def explain(code, e, ctx):
    """Lo que midió el motor 10 en el caso, en una línea, y las velas de antes de la señal que tienen que verse."""
    T, o, h, l, c, v, s, firsts, seconds = (ctx[k] for k in ("T", "o", "h", "l", "c", "v", "s", "firsts", "seconds"))
    idx = ctx["idx"]
    i, d, info = idx[e["t"]], e["dir"], e["info"]
    if code == "WD":
        k = touch_of(s, h, l, i, d)
        text = f"angulación de {info['angle']:.1f}° contra los labios, desde la vela que tocó el Alligator ({col(T[k])})"
        return text, i - k + 4
    if code == "WA":
        w = valid_first(firsts, h, l, i, d)
        return (f"tras el 1.er sabio del {col(T[w['index']])} ({i - w['index']} velas antes, angulación {w['angle']:.1f}°), "
                f"que todavía valía"), i - w["index"] + 5
    if code == "WF":
        w = valid_first(firsts, h, l, i, d)
        x = next(x for x in seconds if x["dir"] == d and w["index"] < x["index"] <= i)
        return (f"la vela cierra {price(abs(c[i] - info['level']))} más allá del fractal ({price(info['level'])}); "
                f"tras el 1.er sabio del {col(T[w['index']])} y el 2.º del {col(T[x['index']])}"), i - w["index"] + 5
    if code == "BS":
        t, low = idx[info["break"]], idx[info["pullback"]]
        scope = "mayor" if info["scope"] == "swing" else "interna"
        return (f"{info['tag']} de la estructura {scope}: el cierre pasa {price(info['level'])} el {col(T[t])}; el precio se "
                f"aleja, vuelve al nivel y hace su {'mínimo' if d > 0 else 'máximo'} en {price(info['extreme'])} el "
                f"{col(T[low])}; la señal es la vela que no hace otro"), i - t + 12
    if code == "OB":
        touch = idx[info["touch"]]
        return (f"order block de la vela del {col(info['candle'])} ({price(info['bottom'])} a {price(info['top'])}); el precio "
                f"lo toca el {col(T[touch])} y esta vela cierra fuera: el rebote"), i - touch + 20
    if code == "BK":
        broken, touch = idx[info["broken"]], idx[info["touch"]]
        ratio = v[broken] / statistics.median(v[broken - 20:broken])
        return (f"breaker: el OB de la vela del {col(info['candle'])} ({price(info['bottom'])} a {price(info['top'])}) se rompe "
                f"el {col(T[broken])}, con {ratio:.1f} veces la mediana del volumen; vuelve a la zona el {col(T[touch])} y esta "
                f"vela cierra fuera"), i - broken + 15
    if code == "EQ":
        u, first, second = idx[info["sweep"]], idx[info["first"]], idx[info["second"]]
        return (f"iguales del {col(T[first])} y el {col(T[second])} en {price(info['level'])}; barrido el {col(T[u])}, "
                f"{u - second} velas después del segundo; el giro cierra más allá de la vela del barrido"), i - first + 4
    return "", 20


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    only = set(sys.argv[1:])
    runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    path = g.RUNS.with_name("galeria_corridas_m10.json")
    out = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    queue_path = g.RUNS.with_name("cola_m10.json")
    queue = {q["name"]: q for q in (json.loads(queue_path.read_text(encoding="utf-8")) if queue_path.exists() else [])}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    bars = None
    for code in M10:
        if only and code not in only:
            continue
        t0 = time.time()
        old_run = runs[code]["run"]
        cases = m8.page_cases(code)
        old = m8.call("GET", f"/api/tester/result/{old_run}")
        old = old.get("result") or old
        run_id, result = m8.run(old["rule"])
        rule = result["rule"]
        if bars is None:
            span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
            bars = span["bars"]
            o, h, l, c = ([b[k] for b in bars] for k in ("o", "h", "l", "c"))
            ctx = {"T": [b["t"] for b in bars], "o": o, "h": h, "l": l, "c": c, "v": [b["vol"] for b in bars],
                   "idx": {b["t"]: i for i, b in enumerate(bars)}}
        if code in williams.CODES:
            ctx["s"] = williams.compute(ctx["h"], ctx["l"], ctx["c"])
            full = {**williams.DEFAULTS, **wise_cfg(rule)}
            ctx["firsts"], ctx["seconds"] = williams.first_second(ctx["o"], ctx["h"], ctx["l"], ctx["c"], ctx["s"], full)
        else:
            ctx["s"], ctx["firsts"], ctx["seconds"] = None, [], []
        trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
        by_signal = {(t["signal"], t["dir"]): t["n"] for t in trades}
        old_trades = {t["n"]: t for t in old.get("trades") or []}
        new_events = events_of(code, rule, bars)
        new_at = {(e["t"], e["dir"]): e for e in new_events}
        old_at = {(e["t"], e["dir"]): e for e in events_of(code, rule, bars, before=True)}
        keep, follow, gone = {}, [], []
        for n, key in cases:
            t = old_trades[n]
            if (t["signal"], t["dir"]) in by_signal and (t["signal"], t["dir"]) in new_at:
                keep[by_signal[(t["signal"], t["dir"])]] = key  # La misma vela: su marca sigue
                continue
            e_old = old_at.get((t["signal"], t["dir"]))
            e_new = same_element(code, e_old, new_events) if e_old else None
            m = by_signal.get((e_new["t"], e_new["dir"])) if e_new else None
            if m is not None and m not in keep and m not in follow:
                follow.append(m)
            else:
                gone.append(n)
        chosen = set(keep) | set(follow)
        rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(trades)
                if t["n"] not in chosen]
        missing = g.PER_ELEMENT - len(chosen)
        fresh = [it["n"] for it in g.pick(rest, missing)] if missing > 0 else []
        keys = {**{str(n): key for n, key in keep.items()}, **{str(n): f"{code}10-{n}" for n in follow + fresh}}
        # Lo que midió el motor 10 en cada caso y las velas de antes que tienen que verse
        figures, befores, fits = {}, {}, {}
        trade_of = {t["n"]: t for t in trades}
        for n in sorted(int(x) for x in keys):
            e = new_at[(trade_of[n]["signal"], trade_of[n]["dir"])]
            text, before = explain(code, e, ctx)
            figures[str(n)] = text + (" · era el caso del usuario" if n in follow else "")
            befores[str(n)] = before = max(MIN_BEFORE, min(MAX_BEFORE, before))
            # El precio de las velas a la vista con un margen: las marcas de los sabios y de los iguales van fuera de las
            # velas, y en el borde quedaban cortadas
            i = ctx["idx"][e["t"]]
            span = range(max(0, i - before), min(len(ctx["h"]), i + OPTS[code]["after"] + 1))
            lo, hi = min(ctx["l"][k] for k in span), max(ctx["h"][k] for k in span)
            fits[str(n)] = [lo - 0.08 * (hi - lo), hi + 0.08 * (hi - lo)]
        folder = g.SHOTS / f"G10_{code}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cifras.json").write_text(json.dumps(figures, ensure_ascii=False, indent=1), encoding="utf-8")
        queue[f"G10_{code}"] = {"name": f"G10_{code}", "run": run_id, "only": sorted(int(x) for x in keys),
                                "opts": {**OPTS[code], "befores": befores, "fit": fits,
                                         **({"panels": True} if code in williams.CODES else {})}, "linesName": "lineas"}
        out[code] = {"title": g.E[code][0], "run": run_id, "tf": rule["tf"], "engine": result.get("engine"),
                     "trades": (result.get("summary") or {}).get("n"), "before": (old.get("summary") or {}).get("n"),
                     "signals": result.get("signals"), "chosen": sorted(int(n) for n in keys), "keys": keys,
                     "previous": {"run": old_run, "cases": cases, "follow": follow, "gone": gone}}
        print(code, run_id, f"{out[code]['before']} → {out[code]['trades']} trades;", "siguen", sorted(keep.values()),
              "del mismo elemento", follow, "salen", gone, "nuevos", fresh, f"{time.time() - t0:.0f} s", flush=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        queue_path.write_text(json.dumps([queue[k] for k in sorted(queue, key=lambda x: M10.index(x[4:]))], ensure_ascii=False, indent=1),
                              encoding="utf-8")


if __name__ == "__main__":
    main()
