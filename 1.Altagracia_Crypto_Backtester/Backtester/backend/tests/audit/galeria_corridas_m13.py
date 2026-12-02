"""
Protocolo (30/11/2026), la galería de los cambios del motor 13 (tercera revisión de la galería 3). El usuario aprobó las
propuestas 15 a 18 («sí, aplícalas»); como con el motor 12, otra página solo con los cambios.

Las corridas, en la copia aislada (POST /api/tester/run/BTCUSDT), con la misma regla de su corrida del motor 12:
- la barra divergente, el AO tres barras, la ruptura de fractal y el sabio breakout con el motor 13 (lo nuevo es de
  fábrica: la regla de antes, sin cifras propias, ya lo trae);
- el order block con la opción nueva encendida: el rebote tras llegar a la mitad de la zona, con 10 velas.

Los casos, solo de lo que cambió:
- la barra divergente y el sabio breakout: el motor 13 solo quita. Van 4 de los que quedan y el usuario no vio en
  ninguna página;
- el AO tres barras y la ruptura de fractal: las señales nuevas (un 1.er sabio del otro lado que ya no vale deja de
  cancelar al que vale) y, si no llegan a 4, de las que quedan y no vio;
- el order block con la opción: los del usuario que se movieron (el 7 y el 17 de la página del motor 12) y otros 2.

Escribe evidencia/etapa7/galeria_corridas_m13.json, la cola de captura evidencia/etapa7/cola_m13.json y, en cada carpeta
G13_<código> de evidencia/pantalla, cifras.json: lo que midió el motor 13 en cada caso, al pie de su imagen.

Uso (desde backend/, con el backend aislado del motor 13 en el 9300):
    python -X utf8 -B tests/audit/galeria_corridas_m13.py [códigos] [--cifras]
--cifras: rehace solo el pie de cada caso y la cola, con la corrida ya capturada.
"""
import copy
import json
import os
import re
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
import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import smc  # noqa: E402
import williams  # noqa: E402

M13 = ("WD", "WA", "WF", "WB", "OB")
SYMBOL, TF = "BTCUSDT", 240
WISE_12 = {"minDistAtr": 1.0, "openMouth": False, "secondAoSide": False, "wbFlatAtr": 0}  # Lo de antes: el motor 12
OB_HALF = {"obHalf": True, "obWait": 10}  # La opción nueva del order block, con la ventana que se le propuso
OPTS = {code: {"until": "signal", "after": 12 if code == "OB" else 8, "longBars": 1000000000, "before": 20, "panels": True} for code in M13}
MIN_BEFORE, MAX_BEFORE = 12, 80
USER_OB = (7, 17)  # Los del usuario en la página del motor 12 que la opción mueve (trades de galeria_corridas_m12.json)


def col(ms):
    return m10.col(ms)


def price(x):
    return f"{x:,.1f}"


def seen_signals(code, runs1, runs10, runs12):
    """Las velas que el usuario ya vio de ese elemento, en las tres páginas de la galería 3: las capturas de cada una."""
    seen = set()
    for folder, runs in ((f"G_{code}", runs1), (f"G10_{code}", runs10), (f"G12_{code}", runs12)):
        path = g.SHOTS / folder
        if code not in runs or not path.exists():
            continue
        numbers = {int(m.group(1)) for f in path.glob("trade_*.jpg") if (m := re.fullmatch(r"trade_(\d{4})(_paneles)?[.]jpg", f.name))}
        trades = {t["n"]: t for t in rt.load_run(runs[code]["run"])["trades"]}
        seen |= {(trades[n]["signal"], trades[n]["dir"]) for n in numbers if n in trades}
    return seen


def chain_first(firsts, seconds, h, l, j, d):
    """El 1.er sabio de la cadena del 3.º en la vela j: el más reciente que vale en j y tiene un 2.º después."""
    best = None
    for w in firsts:
        k = w["index"]
        if w["dir"] != d or k >= j or j - k > williams.FIRST_LIFE:
            continue
        if any((l[u] < l[k]) if d > 0 else (h[u] > h[k]) for u in range(k + 1, j + 1)):
            continue
        if any(x["dir"] == -d and k < x["index"] <= j for x in firsts):
            continue
        if any(x["dir"] == d and k < x["index"] <= j for x in seconds):
            best = w
    return best


def explain(code, e, ctx, new_case):
    """Lo que midió el motor 13 en el caso, en una línea, y las velas de antes de la señal que tienen que verse."""
    T, o, h, l, c, v, s = (ctx[k] for k in ("T", "o", "h", "l", "c", "v", "s"))
    idx, firsts, seconds, old_firsts = ctx["idx"], ctx["firsts"], ctx["seconds"], ctx["old_firsts"]
    i, d, info = idx[e["t"]], e["dir"], e["info"]

    def first_text(w):
        return (f"el 1.er sabio del {col(T[w['index']])} ({i - w['index']} velas antes): a {w['dist']:.2f} ATR de las líneas,"
                f" con la boca del Alligator abierta {w['mouth']:.2f} ATR hacia la tendencia")

    def cancelled_by(w):
        """Con las barras del motor 12, el 1.er sabio del otro lado que cancelaba a este (con el 13 ya no cuenta)."""
        x = next((x for x in old_firsts if x["dir"] == -d and w["index"] < x["index"] <= i
                  and not any(f["index"] == x["index"] and f["dir"] == x["dir"] for f in firsts)), None)
        if x is None:
            return ""
        bar = "esta misma vela era una barra divergente" if x["index"] == i else f"la barra divergente del {col(T[x['index']])}"
        jaw, lips = s["jaw"][x["index"]], s["lips"][x["index"]]
        mouth = ((jaw - lips) if x["dir"] > 0 else (lips - jaw)) / s["atr"][x["index"]]
        why = []
        if x["dist"] < williams.DEFAULTS["minDistAtr"]:
            why.append(f"está a {x['dist']:.2f} ATR de las líneas, menos de {williams.DEFAULTS['minDistAtr']:g}")
        if mouth <= 0:
            why.append(f"la boca del Alligator estaba cruzada ({mouth:.2f} ATR)")
        return f"; con el motor 12, {bar} del otro lado y lo cancelaba; con el 13 ya no es un 1.er sabio: {' y '.join(why)}"

    if code == "WD":
        k = m10.touch_of(s, h, l, i, d)
        return (f"a {info['dist']:.2f} ATR de la línea más cercana del Alligator (pide 1.3), la boca abierta {info['mouth']:.2f} ATR hacia"
                f" la tendencia, mecha del giro {info['wick']:.2f} del rango, ángulo {info['angle']:.1f}° desde la vela que lo tocó"
                f" ({col(T[k])})"), max(20, i - k + 4)
    if code == "WA":
        w = m10.valid_first(firsts, h, l, i, d)
        text = (f"el AO en la señal: {s['ao'][i]:+,.1f} ({'bajo' if d > 0 else 'sobre'} el cero, como pediste en un "
                f"{'largo' if d > 0 else 'corto'}); tras {first_text(w)}")
        if new_case:
            text += " · nueva con el motor 13" + cancelled_by(w)
        return text, i - w["index"] + 5
    if code == "WF":
        w = chain_first(firsts, seconds, h, l, i, d)
        x = next(x for x in seconds if x["dir"] == d and w["index"] < x["index"] <= i)
        text = (f"la vela cierra {price(abs(c[i] - info['level']))} más allá del fractal ({price(info['level'])}); tras {first_text(w)},"
                f" y el 2.º del {col(T[x['index']])}, con el AO en {s['ao'][x['index']]:+,.1f}")
        if new_case:
            text += " · nueva con el motor 13" + cancelled_by(w)
        return text, i - w["index"] + 5
    if code == "WB":
        f = idx[info["fractal"]]
        asleep = 0
        while i - 1 - asleep >= 0 and s["state"][i - 1 - asleep] == 0:
            asleep += 1
        text = (f"las líneas del Alligator, en las {info['flatBars']} velas antes de la ruptura, en una franja de {info['flat']:.2f} ATR"
                f" (pide 1 o menos); dormido {asleep} velas seguidas (pide {info['asleep']}); la vela cierra"
                f" {price(abs(c[i] - info['level']))} más allá del fractal del {col(T[f])} ({price(info['level'])}), con"
                f" {info['volume']:.1f} veces la mediana del volumen de las 20 velas anteriores")
        return text, max(asleep, info["flatBars"], i - f) + 6
    if code == "OB":
        touch, half = idx[info["touch"]], idx[info["half"]]
        mid = (info["top"] + info["bottom"]) / 2
        impulse = f", un impulso de {info['impulse']:.2f} ATR en contra" if "impulse" in info else ""
        text = (f"order block de la vela del {col(info['candle'])} ({price(info['bottom'])} a {price(info['top'])}, mitad {price(mid)});"
                f" el primer toque, el {col(T[touch])}{impulse}; el precio llega a la mitad el {col(T[half])}"
                f" ({i - touch} {'vela' if i - touch == 1 else 'velas'} después del toque) y esta vela es la primera que cierra fuera"
                f" desde ahí")
        return text, i - touch + 20
    return "", 20


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    only = {a for a in sys.argv[1:] if not a.startswith("--")}
    runs1 = json.loads(g.RUNS.read_text(encoding="utf-8"))
    runs10 = json.loads(g.RUNS.with_name("galeria_corridas_m10.json").read_text(encoding="utf-8"))
    runs12 = json.loads(g.RUNS.with_name("galeria_corridas_m12.json").read_text(encoding="utf-8"))
    path = g.RUNS.with_name("galeria_corridas_m13.json")
    out = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    queue_path = g.RUNS.with_name("cola_m13.json")
    queue = {q["name"]: q for q in (json.loads(queue_path.read_text(encoding="utf-8")) if queue_path.exists() else [])}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    ctx = None
    for code in M13:
        if only and code not in only:
            continue
        t0 = time.time()
        old_run = runs12[code]["run"]
        old = rt.load_run(old_run)
        rule = copy.deepcopy(old["rule"])
        if code == "OB":
            rule["name"] = "PRUEBA E-OB · Order block tras la mitad de la zona"
            rule["smc"] = {**rule["smc"], **OB_HALF}
        if "--cifras" in flags and code in out:
            run_id = out[code]["run"]
            detail = m8.call("GET", f"/api/tester/result/{run_id}")
            result = detail.get("result") or detail
        else:
            run_id, result = m8.run(rule)
        rule = result["rule"]
        if ctx is None:
            span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
            bars = span["bars"]
            o, h, l, c = ([b[k] for b in bars] for k in ("o", "h", "l", "c"))
            s = williams.compute(h, l, c)
            # Los sabios con la regla de la barra divergente (la misma de las cuatro corridas de los sabios)
            full = {**williams.DEFAULTS, **m10.wise_cfg(rt.load_run(runs12["WD"]["run"])["rule"])}
            firsts, seconds = williams.first_second(o, h, l, c, s, full)
            old_firsts = williams.first_second(o, h, l, c, s, {**full, **WISE_12})[0]
            ctx = {"bars": bars, "T": [b["t"] for b in bars], "o": o, "h": h, "l": l, "c": c, "v": [b["vol"] for b in bars],
                   "idx": {b["t"]: i for i, b in enumerate(bars)}, "s": s, "firsts": firsts, "seconds": seconds, "old_firsts": old_firsts,
                   "lead": span["lead"]}
        bars = ctx["bars"]
        first_t = ctx["T"][ctx["lead"]]
        trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
        by_signal = {(t["signal"], t["dir"]): t["n"] for t in trades}
        trade_of = {t["n"]: t for t in trades}
        if code in williams.CODES:
            cfg = m10.wise_cfg(rule)
            for key in ("wbBars", "wbVol", "wbFlatBars", "wbFlatAtr"):
                if key in rule["wise"]:
                    cfg[key] = rule["wise"][key]
            new_events = williams.events(bars, TF, cfg, (code,), at_hit=True)
            old_events = williams.events(bars, TF, {**cfg, **WISE_12}, (code,), at_hit=True)
        else:
            new_events = smc.events(bars, TF, rule["smc"], (code,))
            old_events = smc.events(bars, TF, old["rule"]["smc"], (code,))
        new_events = [e for e in new_events if e["t"] >= first_t]
        old_events = [e for e in old_events if e["t"] >= first_t]
        new_at = {(e["t"], e["dir"]): e for e in new_events}
        old_keys = {(e["t"], e["dir"]) for e in old_events}
        seen = seen_signals(code, runs1, runs10, runs12)
        must, pool = [], []
        if code in ("WD", "WB"):
            # Solo quitó: de las que quedan, las que el usuario no vio
            pool = [t for t in trades if (t["signal"], t["dir"]) not in seen]
        elif code in ("WA", "WF"):
            # Primero las señales nuevas; si no llegan a 4, de las que quedan y el usuario no vio
            fresh = [t for t in trades if (t["signal"], t["dir"]) not in old_keys]
            if len(fresh) >= g.PER_ELEMENT:
                pool = fresh
            else:
                must = [t["n"] for t in fresh]
                pool = [t for t in trades if (t["signal"], t["dir"]) not in seen and t not in fresh]
        elif code == "OB":
            old_trades = {t["n"]: t for t in old["trades"]}
            old_at = {(e["t"], e["dir"]): e for e in old_events}
            for n in USER_OB:
                e_old = old_at[(old_trades[n]["signal"], old_trades[n]["dir"])]
                e_new = next((e for e in new_events if e["info"]["candle"] == e_old["info"]["candle"] and e["dir"] == e_old["dir"]), None)
                if e_new is not None and (e_new["t"], e_new["dir"]) in by_signal:
                    must.append(by_signal[(e_new["t"], e_new["dir"])])
            old_by_ob = {(e["info"]["candle"], e["dir"]): e["t"] for e in old_events}
            moved = [t for t in trades if old_by_ob.get((new_at[(t["signal"], t["dir"])]["info"]["candle"], t["dir"])) not in (None, t["signal"])]
            pool = [t for t in moved if t["n"] not in must]
        rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(pool)]
        picked = [it["n"] for it in g.pick(rest, g.PER_ELEMENT - len(must))] if g.PER_ELEMENT > len(must) else []
        chosen = sorted(set(must) | set(picked))
        keys = {str(n): f"{code}13-{n}" for n in chosen}
        figures, befores, fits = {}, {}, {}
        for n in chosen:
            t = trade_of[n]
            e = new_at[(t["signal"], t["dir"])]
            new_case = (t["signal"], t["dir"]) not in old_keys
            text, before = explain(code, e, ctx, new_case)
            if code == "OB":
                old_trades = {x["n"]: x for x in old["trades"]}
                for user in USER_OB:
                    e_old = next(x for x in old_events if x["t"] == old_trades[user]["signal"] and x["dir"] == old_trades[user]["dir"])
                    if e_old["info"]["candle"] == e["info"]["candle"]:
                        text += f" · era tu caso {user} de la página del motor 12 (allí, la señal del {col(e_old['t'])})"
                if n not in must:
                    e_old = next((x for x in old_events if x["info"]["candle"] == e["info"]["candle"] and x["dir"] == e["dir"]), None)
                    if e_old is not None:
                        text += f" · sin la opción, la señal del {col(e_old['t'])}"
            figures[str(n)] = text
            befores[str(n)] = before = max(MIN_BEFORE, min(MAX_BEFORE, before))
            i = ctx["idx"][e["t"]]
            span_bars = range(max(0, i - before), min(len(ctx["h"]), i + OPTS[code]["after"] + 1))
            lo, hi = min(ctx["l"][k] for k in span_bars), max(ctx["h"][k] for k in span_bars)
            fits[str(n)] = [lo - 0.08 * (hi - lo), hi + 0.08 * (hi - lo)]
        folder = g.SHOTS / f"G13_{code}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cifras.json").write_text(json.dumps(figures, ensure_ascii=False, indent=1), encoding="utf-8")
        queue[f"G13_{code}"] = {"name": f"G13_{code}", "run": run_id, "only": chosen,
                                "opts": {**OPTS[code], "befores": befores, "fit": fits}, "linesName": "lineas"}
        out[code] = {"run": run_id, "tf": rule["tf"], "engine": result.get("engine"), "trades": (result.get("summary") or {}).get("n"),
                     "before": (old.get("summary") or {}).get("n"), "signals": result.get("signals"), "events": len(new_events),
                     "eventsBefore": len(old_events), "new": len([k for k in new_at if k not in old_keys]), "chosen": chosen, "keys": keys,
                     "must": must, "pool": len(pool), "previous": {"run": old_run}}
        print(code, run_id, f"señales {len(old_events)} → {len(new_events)} ({out[code]['new']} nuevas); trades {out[code]['before']} → {out[code]['trades']};"
              f" casos {chosen} (del usuario {must}; de {len(pool)})", f"{time.time() - t0:.0f} s", flush=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        queue_path.write_text(json.dumps([queue[k] for k in sorted(queue, key=lambda x: M13.index(x[4:]))], ensure_ascii=False, indent=1),
                              encoding="utf-8")


if __name__ == "__main__":
    main()
