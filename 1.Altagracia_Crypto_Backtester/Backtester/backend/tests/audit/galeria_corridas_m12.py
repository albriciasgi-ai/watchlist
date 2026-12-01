"""
Protocolo (29/11/2026), la galería de los cambios del motor 12 (segunda revisión de la galería 3). Pedido del usuario:
«dame otra galería sólo con los cambios para poder ver si en verdad es lo que quiero que identifique».

Las corridas, en la copia aislada (POST /api/tester/run/BTCUSDT):
- la barra divergente, el AO tres barras, la ruptura de fractal y el order block con el motor 12, con la misma regla de
  su corrida del motor 10;
- el sabio breakout, nuevo, con la regla de las demás (a mercado, stop de 1.5 ATR y 3R).

Los casos, solo de lo que cambió:
- la barra divergente: el motor 12 no suma barras, solo quita. Van 4 de las que quedan y que el usuario no vio;
- el AO tres barras y la ruptura de fractal: las señales nuevas. Con menos 1.er sabios, uno del otro lado que ya no
  cuenta deja de cancelar al que vale;
- el order block: los que se movieron por un toque de impulso, con los dos del usuario (el 4 y el 7);
- el sabio breakout: 4, con el 50 del usuario.

Escribe evidencia/etapa7/galeria_corridas_m12.json, la cola de captura evidencia/etapa7/cola_m12.json y, en cada carpeta
G12_<código> de evidencia/pantalla, cifras.json: lo que midió el motor 12 en cada caso, al pie de su imagen.

Uso (desde backend/, con el backend aislado del motor 12 en el 9300):
    python -X utf8 -B tests/audit/galeria_corridas_m12.py [códigos] [--cifras]
--cifras: rehace solo el pie de cada caso y la cola, con la corrida ya capturada.
"""
import copy
import datetime as dt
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
import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import smc  # noqa: E402
import williams  # noqa: E402

M12 = ("WD", "WA", "WF", "OB", "WB")
SYMBOL, TF = "BTCUSDT", 240
TF_MS = TF * 60000
WISE_11 = {"minDistAtr": 0, "minWick": 0}  # Lo de antes: el motor 10 sin la cauchera
SMC_11 = {"obImpulse": 0}
OPTS = {code: {"until": "signal", "after": 12 if code == "OB" else 8, "longBars": 1000000000, "before": 20, "panels": True} for code in M12}
MIN_BEFORE, MAX_BEFORE = 12, 80
# Los casos del usuario que siguen en el motor 12 en otra vela: trade de la corrida del motor 10 (galeria_corridas_m10.json)
USER_OB = (4, 7)
USER_WB = 50  # El 3.er sabio 50, que el usuario vio como un breakout


def col(ms):
    return m10.col(ms)


def price(x):
    return f"{x:,.1f}"


def explain(code, e, ctx, new_case):
    """Lo que midió el motor 12 en el caso, en una línea, y las velas de antes de la señal que tienen que verse."""
    T, o, h, l, c, v, s = (ctx[k] for k in ("T", "o", "h", "l", "c", "v", "s"))
    idx, firsts, seconds, old_firsts = ctx["idx"], ctx["firsts"], ctx["seconds"], ctx["old_firsts"]
    i, d, info = idx[e["t"]], e["dir"], e["info"]

    def first_text(w):
        return (f"el 1.er sabio del {col(T[w['index']])} ({i - w['index']} velas antes): a {w['dist']:.2f} ATR de las líneas,"
                f" mecha del giro {w['wick']:.2f} del rango, ángulo {w['angle']:.1f}°")

    def cancelled_by(w):
        """Con las barras de antes, el 1.er sabio del otro lado que cancelaba a este (y con el motor 12 ya no cuenta)."""
        x = next((x for x in old_firsts if x["dir"] == -d and w["index"] < x["index"] <= i), None)
        if x is None:
            return ""
        side = "bajista" if d > 0 else "alcista"
        bar = f"esta misma vela era una barra divergente {side}" if x["index"] == i else f"la barra divergente {side} del {col(T[x['index']])}"
        # Por qué ya no es un 1.er sabio: lo que le falta de la cauchera
        why = []
        if x["dist"] < williams.DEFAULTS["minDistAtr"]:
            why.append(f"está a {x['dist']:.2f} ATR de las líneas, menos de {williams.DEFAULTS['minDistAtr']:g}")
        if x["wick"] < williams.DEFAULTS["minWick"]:
            shown = next(f"{x['wick']:.{k}f}" for k in (2, 3, 4, 6) if float(f"{x['wick']:.{k}f}") < williams.DEFAULTS["minWick"])
            why.append(f"su mecha del giro es {shown} del rango, menos de {williams.DEFAULTS['minWick']:g}")
        return f"; con el motor 10, {bar} y lo cancelaba; con el motor 12 ya no es un 1.er sabio: {' y '.join(why)}"

    if code == "WD":
        k = m10.touch_of(s, h, l, i, d)
        return (f"a {info['dist']:.2f} ATR de la línea más cercana del Alligator, mecha del giro {info['wick']:.2f} del rango, "
                f"ángulo {info['angle']:.1f}° desde la vela que lo tocó ({col(T[k])})"), max(20, i - k + 4)
    if code == "WA":
        w = m10.valid_first(firsts, h, l, i, d)
        text = first_text(w)
        if new_case:
            text += " · nueva con el motor 12" + cancelled_by(w)
        return text, i - w["index"] + 5
    if code == "WF":
        w = m10.valid_first(firsts, h, l, i, d)
        x = next(x for x in seconds if x["dir"] == d and w["index"] < x["index"] <= i)
        text = (f"la vela cierra {price(abs(c[i] - info['level']))} más allá del fractal ({price(info['level'])}); tras {first_text(w)},"
                f" y el 2.º del {col(T[x['index']])}")
        if new_case:
            text += " · nueva con el motor 12" + cancelled_by(w)
        return text, i - w["index"] + 5
    if code == "OB":
        touch = idx[info["touch"]]
        text = (f"order block de la vela del {col(info['candle'])} ({price(info['bottom'])} a {price(info['top'])}); el primer "
                f"toque, el {col(T[touch])}, fue un impulso de {info['impulse']:.2f} ATR en contra: no cuenta como rebote. Esta"
                f" vela, {i - touch} {'vela' if i - touch == 1 else 'velas'} después, es la siguiente que cierra fuera")
        return text, i - touch + 20
    if code == "WB":
        f = idx[info["fractal"]]
        asleep = 0
        while i - 1 - asleep >= 0 and s["state"][i - 1 - asleep] == 0:
            asleep += 1
        text = (f"el Alligator dormido {asleep} velas seguidas antes de la ruptura (pide {info['asleep']}); la vela cierra "
                f"{price(abs(c[i] - info['level']))} más allá del fractal del {col(T[f])} ({price(info['level'])}), con "
                f"{info['volume']:.1f} veces la mediana del volumen de las 20 velas anteriores")
        return text, max(asleep, i - f) + 6
    return "", 20


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    only = {a for a in sys.argv[1:] if not a.startswith("--")}
    runs10 = json.loads(g.RUNS.with_name("galeria_corridas_m10.json").read_text(encoding="utf-8"))
    path = g.RUNS.with_name("galeria_corridas_m12.json")
    out = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    queue_path = g.RUNS.with_name("cola_m12.json")
    queue = {q["name"]: q for q in (json.loads(queue_path.read_text(encoding="utf-8")) if queue_path.exists() else [])}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    ctx = None
    for code in M12:
        if only and code not in only:
            continue
        t0 = time.time()
        base_code = "WF" if code == "WB" else code
        old_run = runs10[base_code]["run"]
        old = m8.call("GET", f"/api/tester/result/{old_run}")
        old = old.get("result") or old
        rule = copy.deepcopy(old["rule"])
        if code == "WB":
            rule["name"] = "PRUEBA E-WB · Sabio breakout a mercado"
            rule["recipe"] = {**rule["recipe"], "id": rule["name"], "slots": [{"codes": ["WB"], "group": 0}]}
        if "--cifras" in flags and code in out:
            # Solo el pie y la cola, con la corrida que ya se capturó (sin repetirla: la copia guardaría otra igual)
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
            full = {**williams.DEFAULTS, **m10.wise_cfg(old["rule"])}
            firsts, seconds = williams.first_second(o, h, l, c, s, full)
            old_firsts = williams.first_second(o, h, l, c, s, {**full, **WISE_11})[0]
            ctx = {"bars": bars, "T": [b["t"] for b in bars], "o": o, "h": h, "l": l, "c": c, "v": [b["vol"] for b in bars],
                   "idx": {b["t"]: i for i, b in enumerate(bars)}, "s": s, "firsts": firsts, "seconds": seconds, "old_firsts": old_firsts}
        bars = ctx["bars"]
        trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
        by_signal = {(t["signal"], t["dir"]): t["n"] for t in trades}
        trade_of = {t["n"]: t for t in trades}
        if code in williams.CODES:
            new_events = williams.events(bars, TF, m10.wise_cfg(rule), (code,), at_hit=True)
            old_events = [] if code == "WB" else williams.events(bars, TF, {**m10.wise_cfg(old["rule"]), **WISE_11}, (code,), at_hit=True)
        else:
            new_events = smc.events(bars, TF, rule["smc"], (code,))
            old_events = smc.events(bars, TF, {**old["rule"]["smc"], **SMC_11}, (code,))
        new_at = {(e["t"], e["dir"]): e for e in new_events}
        old_keys = {(e["t"], e["dir"]) for e in old_events}
        old_trades = {t["n"]: t for t in old.get("trades") or []}
        # Los casos que el usuario ya vio en la página del motor 10
        judged = {(old_trades[int(n)]["signal"], old_trades[int(n)]["dir"]) for n in runs10[base_code]["chosen"] if int(n) in old_trades}
        must, pool = [], []
        if code == "WD":
            # Solo quitó barras: las que quedan y el usuario no vio
            pool = [t for t in trades if (t["signal"], t["dir"]) not in judged]
        elif code in ("WA", "WF"):
            pool = [t for t in trades if (t["signal"], t["dir"]) not in old_keys]
        elif code == "OB":
            old_at = {(e["info"]["candle"], e["dir"]): e for e in old_events}
            def moved_one(t):
                e = new_at[(t["signal"], t["dir"])]
                before = old_at.get((e["info"]["candle"], t["dir"]))
                return "impulse" in e["info"] and (before is None or before["t"] != t["signal"])
            moved = [t for t in trades if moved_one(t)]
            for n in USER_OB:
                ot = old_trades[n]
                e_old = next(e for e in old_events if e["t"] == ot["signal"] and e["dir"] == ot["dir"])
                e_new = next(e for e in new_events if e["info"]["candle"] == e_old["info"]["candle"] and e["dir"] == e_old["dir"])
                m = by_signal.get((e_new["t"], e_new["dir"]))
                if m is not None:
                    must.append(m)
            pool = [t for t in moved if t["n"] not in must]
        elif code == "WB":
            ot = old_trades[USER_WB]  # La regla del sabio breakout sale de la de la ruptura de fractal del motor 10
            m = by_signal.get((ot["signal"], ot["dir"]))
            if m is not None:
                must.append(m)
            pool = [t for t in trades if t["n"] not in must]
        rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(pool)]
        fresh = [it["n"] for it in g.pick(rest, g.PER_ELEMENT - len(must))] if g.PER_ELEMENT > len(must) else []
        chosen = sorted(set(must) | set(fresh))
        keys = {str(n): f"{code}12-{n}" for n in chosen}
        figures, befores, fits = {}, {}, {}
        for n in chosen:
            t = trade_of[n]
            e = new_at[(t["signal"], t["dir"])]
            new_case = (t["signal"], t["dir"]) not in old_keys
            text, before = explain(code, e, ctx, new_case)
            if n in must:
                text += " · era el caso del usuario" if code == "OB" else " · es el caso 50 del usuario (3.er sabio del motor 10)"
            figures[str(n)] = text
            befores[str(n)] = before = max(MIN_BEFORE, min(MAX_BEFORE, before))
            i = ctx["idx"][e["t"]]
            span = range(max(0, i - before), min(len(ctx["h"]), i + OPTS[code]["after"] + 1))
            lo, hi = min(ctx["l"][k] for k in span), max(ctx["h"][k] for k in span)
            fits[str(n)] = [lo - 0.08 * (hi - lo), hi + 0.08 * (hi - lo)]
        folder = g.SHOTS / f"G12_{code}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cifras.json").write_text(json.dumps(figures, ensure_ascii=False, indent=1), encoding="utf-8")
        queue[f"G12_{code}"] = {"name": f"G12_{code}", "run": run_id, "only": chosen,
                                "opts": {**OPTS[code], "befores": befores, "fit": fits}, "linesName": "lineas"}
        signals = {"WD": len(new_events), "WA": len(new_events), "WF": len(new_events), "OB": len(new_events), "WB": len(new_events)}
        out[code] = {"run": run_id, "tf": rule["tf"], "engine": result.get("engine"), "trades": (result.get("summary") or {}).get("n"),
                     "before": None if code == "WB" else (old.get("summary") or {}).get("n"), "signals": result.get("signals"),
                     "events": signals[code], "chosen": chosen, "keys": keys, "must": must, "pool": len(pool),
                     "previous": {"run": old_run}}
        print(code, run_id, f"{out[code]['before']} → {out[code]['trades']} trades; casos {chosen} (del usuario {must}; de {len(pool)} que cambiaron)",
              f"{time.time() - t0:.0f} s", flush=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        queue_path.write_text(json.dumps([queue[k] for k in sorted(queue, key=lambda x: M12.index(x[4:]))], ensure_ascii=False, indent=1),
                              encoding="utf-8")


if __name__ == "__main__":
    main()
