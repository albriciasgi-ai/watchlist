"""
Protocolo (02/12/2026), la galería de los cambios del motor 16 (segunda revisión de la galería 5). El usuario marcó No en
tres casos del extremo del valor («debería apuntar al poc anterior, acá va para el otro lado») y aprobó la propuesta 7
con las dos condiciones («Sí, las dos»): la vela que toca el borde cierra dentro del valor y hacia el POC. Como con los
motores 12 a 14, otra página solo con los cambios (5b); la página 5 queda como estaba, con sus marcas.

La corrida, en la copia aislada (POST /api/tester/run/BTCUSDT), con la misma regla de su corrida del motor 11 (lo nuevo
es de fábrica: la regla, sin cifras propias, ya lo trae).

Los casos:
- los tres No del usuario (56, 261 y 290 de la corrida del motor 11) en su señal nueva: la del mismo borde en la misma
  sesión. Al pie, de cuál viene;
- uno que el usuario no vio, un corto (los tres son largos), repartido en la fase.
El 358, su Sí, no cambia: queda en la página 5 con su marca (el script dice si sigue igual).

Escribe evidencia/etapa7/galeria_corridas_m16.json, la cola de captura evidencia/etapa7/cola_m16.json y, en
evidencia/pantalla/G16_VE, cifras.json: lo que midió el motor 16 en cada caso, al pie de su imagen.

Uso (desde backend/, con el backend aislado del motor 16 en el 9300):
    python -X utf8 -B tests/audit/galeria_corridas_m16.py [--sin-correr]
--sin-correr: no corre la regla otra vez: toma la corrida ya capturada (G16_VE/lineas.json).
"""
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

import galeria_corridas_m11 as m11  # noqa: E402
import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import vp_sessions as vs  # noqa: E402

CODE = "VE"
SYMBOL, TF = "BTCUSDT", 15
TF_MS = TF * 60000
FRESH = 1  # Casos que el usuario no vio
col, price = m11.col, m11.price


def eleven(rule):
    """La regla con lo del motor 11 en el extremo: cualquier color y hasta 0.5 ATR fuera del valor."""
    return rt.clean_rule({**rule, "vp": {**rule["vp"], "edgeClose": 0.5, "edgeTurn": False}})


def seen_signals(runs, runs_m11):
    """Las señales del extremo que el usuario ya vio: las de la página 5 de antes (G_VE) y las del motor 11 (G11_VE)."""
    seen = set()
    for folder, run in (("G_VE", runs[CODE]["run"]), ("G11_VE", runs_m11[CODE]["run"])):
        path = g.SHOTS / folder
        numbers = {int(f.name[6:10]) for f in path.glob("trade_[0-9][0-9][0-9][0-9].jpg")}
        trades = {t["n"]: t for t in rt.load_run(run)["trades"]}
        seen |= {(trades[n]["signal"], trades[n]["dir"]) for n in numbers if n in trades}
    return seen


def explain(e, bars, idx, atr, old=None):
    """Lo que midió el motor 16 en el caso, las velas de antes que tienen que verse y el precio a la vista."""
    info, d = e["info"], e["dir"]
    i = idx[e["known"] - TF_MS]
    b = bars[i]
    border, side = (info["val"], "VAL") if d > 0 else (info["vah"], "VAH")
    color = "verde" if b["c"] > b["o"] else "roja"
    push = info["pushAtr"]
    moved = (f"las 4 velas hasta ella avanzaron {push:.2f} ATR hacia el borde (el tope es {vs.EDGE_PUSH:g})" if push >= 0
             else f"en las 4 velas hasta ella el precio se alejó {-push:.2f} ATR del borde: llegó sin impulso")
    text = (f"toca el {side} ({price(border)}) y cierra dentro del valor, en {price(b['c'])}, {color}: va hacia el POC "
            f"({price(info['poc'])}); {moved}")
    if old is not None:
        o = bars[idx[old["signal"]]]
        o_color = "verde" if o["c"] > o["o"] else "roja"
        o_out = ((info["val"] - o["c"]) if d > 0 else (o["c"] - info["vah"])) / atr[idx[old["signal"]]]
        where = f"cerraba a {o_out:.2f} ATR fuera del valor" if o_out > 0 else "cerraba dentro"
        text += (f" · era tu caso {old['n']} (No): su vela, la {o_color} de las {col(old['signal'])[-5:]}, se alejaba del POC y "
                 f"{where}; no gastó el borde")
    start = idx.get(info["session"], i)
    lows, highs = [b["l"], info["val"]], [b["h"], info["vah"]]
    return text, i - start + 2, (lows, highs)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    reuse = "--sin-correr" in sys.argv
    runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    runs_m11 = json.loads(g.RUNS.with_name("galeria_corridas_m11.json").read_text(encoding="utf-8"))
    path = g.RUNS.with_name("galeria_corridas_m16.json")
    queue_path = g.RUNS.with_name("cola_m16.json")
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    t0 = time.time()
    old_run = runs_m11[CODE]["run"]
    old = m8.call("GET", f"/api/tester/result/{old_run}")
    old = old.get("result") or old
    if reuse:
        run_id = json.loads((g.SHOTS / f"G16_{CODE}" / "lineas.json").read_text(encoding="utf-8"))["run"]
        result = m8.call("GET", f"/api/tester/result/{run_id}")
        result = result.get("result") or result
    else:
        run_id, result = m8.run(old["rule"])
    rule = result["rule"]
    assert result.get("engine", 0) >= 16, f"la corrida es del motor {result.get('engine')}: ¿el backend aislado tiene el motor 16?"
    span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
    bars = span["bars"]
    ctx = rt._context(SYMBOL, TF, bars)
    idx = {b["t"]: i for i, b in enumerate(bars)}
    trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
    by_signal = {(t["signal"], t["dir"]): t["n"] for t in trades}
    old_trades = {t["n"]: t for t in old.get("trades") or []}
    new_at = m11.events_of(CODE, rule, span, ctx)
    old_at = m11.events_of(CODE, eleven(rule), span, ctx)
    marks = {int(n): key for n, key in runs_m11[CODE]["keys"].items()}
    keep, follow, gone = {}, {}, []
    for n, key in sorted(marks.items()):
        t = old_trades[n]
        if (t["signal"], t["dir"]) in by_signal and (t["signal"], t["dir"]) in new_at:
            keep[by_signal[(t["signal"], t["dir"])]] = key  # La misma vela: queda en la página 5 con su marca
            continue
        e_old = old_at.get((t["signal"], t["dir"]))
        e_new = m11.same_element(CODE, e_old, new_at) if e_old else None
        m = by_signal.get((e_new["known"] - TF_MS, e_new["dir"])) if e_new else None
        if m is not None and m not in keep and m not in follow:
            follow[m] = t
        else:
            gone.append(n)
    seen = seen_signals(runs, runs_m11)
    rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(trades)
            if t["n"] not in follow and t["n"] not in keep and (t["signal"], t["dir"]) not in seen]
    shorts = [it for it in rest if it["side"] == "corto"] or rest
    fresh = [it["n"] for it in g.pick(shorts, FRESH)]
    keys = {**{str(n): f"{CODE}16-{n}" for n in list(follow) + fresh}}
    trade_of = {t["n"]: t for t in trades}
    figures, befores, fits = {}, {}, {}
    for n in sorted(int(x) for x in keys):
        e = new_at[(trade_of[n]["signal"], trade_of[n]["dir"])]
        text, before, (lows, highs) = explain(e, bars, idx, ctx["atr"], follow.get(n))
        figures[str(n)] = text
        befores[str(n)] = before = max(m11.MIN_BEFORE, min(m11.MAX_BEFORE, before))
        i = idx[trade_of[n]["signal"]]
        window = range(max(0, i - before), min(len(bars), i + m11.VP_OPTS["after"] + 1))
        lo, hi = min(lows + [bars[k]["l"] for k in window]), max(highs + [bars[k]["h"] for k in window])
        fits[str(n)] = [round(lo - 0.08 * (hi - lo), 3), round(hi + 0.08 * (hi - lo), 3)]
    folder = g.SHOTS / f"G16_{CODE}"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "cifras.json").write_text(json.dumps(figures, ensure_ascii=False, indent=1), encoding="utf-8")
    opts = {**m11.VP_OPTS, "befores": befores, "fit": fits}
    queue = [{"name": f"G16_{CODE}", "run": run_id, "only": sorted(int(x) for x in keys), "opts": opts, "linesName": "lineas"}]
    queue_path.write_text(json.dumps(queue, ensure_ascii=False, indent=1), encoding="utf-8")
    out = {CODE: {"title": g.E[CODE][0], "run": run_id, "tf": rule["tf"], "engine": result.get("engine"),
                  "trades": (result.get("summary") or {}).get("n"), "before": (old.get("summary") or {}).get("n"),
                  "signals": result.get("signals"), "chosen": sorted(int(n) for n in keys), "keys": keys,
                  "previous": {"run": old_run, "cases": sorted(marks.items()), "follow": {str(m): t["n"] for m, t in follow.items()},
                               "keep": {str(m): key for m, key in keep.items()}, "gone": gone}}}
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(CODE, run_id, f"motor {result.get('engine')}: {out[CODE]['before']} → {out[CODE]['trades']} trades;",
          "siguen (en la página 5)", sorted(keep.values()), "a su señal nueva", {t["n"]: m for m, t in follow.items()},
          "salen", gone, "nuevos", fresh, f"{time.time() - t0:.0f} s", flush=True)
    for n in sorted(int(x) for x in keys):
        print(f"  {n}: {figures[str(n)]}")


if __name__ == "__main__":
    main()
