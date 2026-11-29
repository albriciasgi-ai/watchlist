"""
Protocolo (29/11/2026), galería 5 con el motor 11: las corridas del perfil por sesión y de las liquidaciones en la copia
aislada (POST /api/tester/run/BTCUSDT), con la regla de su corrida de antes y, en los dos barridos, el rechazo (la variante
de fábrica desde el motor 11). Lo decidió el usuario el 29/11 (revision_visual/G5_RESPUESTAS.md, «Lo que decidió el
usuario»). El regreso al valor no cambió.

Los casos, como en galeria_corridas_m10.py:
- una vela que ya era caso y sigue siendo trade conserva su clave (la marca del usuario sigue);
- de los demás casos de antes, la señal nueva del mismo elemento entra como caso nuevo si dio trade: el fallo y la
  aceptación de la misma sesión y lado, el extremo del valor del mismo borde en la sesión, el barrido del mismo swing o de
  la misma zona. Así se ve en qué quedó cada caso que el usuario marcó;
- el resto se elige con galeria_html.pick. Las claves nuevas son <código>11-<trade>.

Escribe evidencia/etapa7/galeria_corridas_m11.json, la cola de captura evidencia/etapa7/cola_m11.json (con las velas de
antes de cada caso, `befores`: desde que abre la sesión o desde el primer intento, O-48) y, en cada carpeta G11_<código> de
evidencia/pantalla, cifras.json: lo que midió el motor 11 en cada caso, al pie de su imagen.

Uso (desde backend/, con el backend aislado del motor 11 en el 9300):
    python -X utf8 -B tests/audit/galeria_corridas_m11.py [códigos] [--sin-correr]
--sin-correr: no corre las reglas otra vez (en la fase 1 cada pedido es una corrida nueva): toma la corrida ya capturada
(G11_<código>/lineas.json) y vuelve a escribir sus cifras y las claves.
"""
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

import galeria_corridas_m8 as m8  # noqa: E402
import galeria_html as g  # noqa: E402
import liq_sweeps as ls  # noqa: E402
import rule_tester as rt  # noqa: E402
import vp_sessions as vs  # noqa: E402

M11 = ("VF", "VX", "VE", "LIQz", "LIQs")
SYMBOL, TF = "BTCUSDT", 15
TF_MS = TF * 60000
VP_OPTS = {"until": "signal", "after": 8, "longBars": 1000000000, "before": 20}
LIQ_OPTS = {"until": "signal", "after": 8, "longBars": 1000000000, "before": 40}
MIN_BEFORE, MAX_BEFORE = 12, 110
NEAR = 16  # Velas a cada lado en que se busca la señal nueva de un caso de barrido


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def price(x):
    return f"{x:,.1f}"


def bars_text(n):
    return f"{n} vela{'s' if n != 1 else ''}"


def hours_text(bars):
    """Velas de 15 minutos en horas y minutos: «8 horas», «13 horas y 45 minutos»."""
    h, m = divmod(bars * TF, 60)
    return f"{h} hora{'s' if h != 1 else ''}" + (f" y {m} minutos" if m else "")


def before_rule(code, rule):
    """La regla con lo de antes del motor 11, para encontrar los casos de antes entre los eventos."""
    if code in ("VF", "VX", "VE"):
        return rt.clean_rule({**rule, "vp": {**rule["vp"], "failSecond": False, "outsideMin": rule["vp"]["accept"], "outsidePre": False,
                                             "outsideBox": 0, "edgeCalm": False}})
    return rt.clean_rule({**rule, "liq": {**rule["liq"], "variant": "pierce", "forget": 0}})


def events_of(code, rule, span, ctx):
    """Los eventos del elemento con la regla dada, por (vela de la señal, lado): la señal va en la vela con que se conoce."""
    want = "LIQ" if code.startswith("LIQ") else code
    found = rt._liq_vp_events(SYMBOL, rule, span, ctx)
    return {(e["known"] - TF_MS, e["dir"]): e for e in found if e["code"] == want}


def same_element(code, old, new_events):
    """La señal nueva del mismo elemento que la señal de antes, o None."""
    best = None
    for (t, d), e in new_events.items():
        if d != old["dir"]:
            continue
        if code in ("VF", "VX", "VE"):
            ok = e["info"].get("session") == old["info"].get("session")
        elif code == "LIQs":
            ok = e["info"].get("swing") == old["info"].get("swing") and abs(t - (old["known"] - TF_MS)) <= NEAR * TF_MS
        else:
            ok = abs(t - (old["known"] - TF_MS)) <= NEAR * TF_MS and max(e["info"]["zoneLow"], old["info"]["zoneLow"]) < min(
                e["info"]["zoneHigh"], old["info"]["zoneHigh"])
        if ok and (best is None or abs(t - old["t"]) < abs(best[0] - old["t"])):
            best = (t, e)
    return best[1] if best else None


def explain(code, e, bars, idx, atr):
    """Lo que midió el motor 11 en el caso, en una línea, las velas de antes que tienen que verse y el precio a la vista."""
    info, d = e["info"], e["dir"]
    i = idx[e["known"] - TF_MS]
    lows, highs = [bars[i]["l"]], [bars[i]["h"]]
    if code in ("VF", "VX", "VE"):
        start = max(0, idx.get(info["session"], i) if info["session"] in idx else i)
        first = start
        border = info["vah"] if (d < 0 if code != "VX" else d > 0) else info["val"]
        side = "VAH" if border == info["vah"] else "VAL"
        if code == "VF":
            ref = info["first"]
            k = idx[ref["t"]]
            depth_ref, depth = abs(ref["ext"] - border), abs(info["extreme"] - border)
            text = (f"segundo intento: el 1.º llegó a {price(ref['ext'])} el {col(ref['t'])} ({bars_text(i - k)} antes); este llega a "
                    f"{price(info['extreme'])}, el {depth / depth_ref:.0%} de su distancia al {side} ({price(border)}), sin pasarlo, "
                    f"y cierra dentro del valor")
            first = min(first, k)
        elif code == "VX":
            t0, c0 = info["from"]
            k = idx[t0]
            window = bars[i - 31:i + 1]
            box = (max(x["h"] for x in window) - min(x["l"] for x in window)) / atr[i]
            pre = " (antes de abrir la sesión)" if t0 < info["session"] else ""
            text = (f"{hours_text(i - k + 1)} de cierres {'sobre el VAH' if d > 0 else 'bajo el VAL'} ({price(border)}): el primero el "
                    f"{col(t0)}{pre}; las 32 velas de las 8 horas caben en {box:.1f} ATR (el tope es {vs.OUTSIDE_BOX:g})")
            first = min(first, k)
        else:
            closing = "dentro del valor" if info["closeAtr"] == 0 else f"a {info['closeAtr']:.2f} ATR de él"
            text = (f"toca el {side} ({price(border)}) y cierra {closing} (el tope es {vs.EDGE_CLOSE:g}); las 4 velas hasta ella "
                    f"avanzaron {info['pushAtr']:.2f} ATR hacia el borde (el tope es {vs.EDGE_PUSH:g})")
        lows += [info["val"]]
        highs += [info["vah"]]
        return text, i - first + 2, (lows, highs, first)
    zone = f"{price(info['zoneLow'])}–{price(info['zoneHigh'])}, {info['usd'] / 1e6:.2f} M de {'largos' if info['zoneSide'] == 'long' else 'cortos'} liquidados"
    sweep = idx[info["t"]]
    back = "en la misma vela" if sweep == i else "en la vela siguiente"
    half = "de arriba" if d > 0 else "de abajo"
    level = "sobre" if d > 0 else "bajo"
    if code == "LIQz":
        used = [row for row in info["zones"] if len(row) > 5 and row[5]]
        extra = f"; a la vista, {len(used)} zona{'s' if len(used) != 1 else ''} ya barrida{'s' if len(used) != 1 else ''}, que no cuenta{'n' if len(used) != 1 else ''}" if used else ""
        text = (f"zona {zone}, sin barrer en los 30 días anteriores; la vela del barrido cierra en su mitad {half} y {back} cierra de "
                f"vuelta {level} el borde pasado ({price(info['swing'])}){extra}")
    else:
        text = (f"swing de {price(info['swing'])}, {bars_text(info['swingAgeBars'])} antes, en la zona {zone}; la vela del barrido cierra en "
                f"su mitad {half} y {back} cierra de vuelta {level} el swing")
    return text, LIQ_OPTS["before"], None


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    reuse = "--sin-correr" in sys.argv
    only = {a for a in sys.argv[1:] if not a.startswith("--")}
    runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    path = g.RUNS.with_name("galeria_corridas_m11.json")
    out = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    queue_path = g.RUNS.with_name("cola_m11.json")
    queue = {q["name"]: q for q in (json.loads(queue_path.read_text(encoding="utf-8")) if queue_path.exists() else [])}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    span = ctx = bars = idx = None
    for code in M11:
        if only and code not in only:
            continue
        t0 = time.time()
        old_run = runs[code]["run"]
        cases = m8.page_cases(code)
        old = m8.call("GET", f"/api/tester/result/{old_run}")
        old = old.get("result") or old
        rule = old["rule"]
        if code.startswith("LIQ"):
            rule = {**rule, "liq": {**rule["liq"], "variant": ls.DEFAULT_VARIANT}}
        if reuse:
            run_id = json.loads((g.SHOTS / f"G11_{code}" / "lineas.json").read_text(encoding="utf-8"))["run"]
            result = m8.call("GET", f"/api/tester/result/{run_id}")
            result = result.get("result") or result
        else:
            run_id, result = m8.run(rule)
        rule = result["rule"]
        if span is None:
            span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
            bars = span["bars"]
            ctx = rt._context(SYMBOL, TF, bars)
            idx = {b["t"]: i for i, b in enumerate(bars)}
        trades = sorted(result.get("trades") or [], key=lambda t: t["n"])
        by_signal = {(t["signal"], t["dir"]): t["n"] for t in trades}
        old_trades = {t["n"]: t for t in old.get("trades") or []}
        new_at = events_of(code, rule, span, ctx)
        old_at = events_of(code, before_rule(code, rule), span, ctx)
        keep, follow, gone = {}, [], []
        for n, key in cases:
            t = old_trades[n]
            if (t["signal"], t["dir"]) in by_signal and (t["signal"], t["dir"]) in new_at:
                keep[by_signal[(t["signal"], t["dir"])]] = key  # La misma vela: su marca sigue
                continue
            e_old = old_at.get((t["signal"], t["dir"]))
            e_new = same_element(code, e_old, new_at) if e_old else None
            m = by_signal.get((e_new["known"] - TF_MS, e_new["dir"])) if e_new else None
            if m is not None and m not in keep and m not in follow:
                follow.append(m)
            else:
                gone.append(n)
        chosen = set(keep) | set(follow)
        rest = [{"i": k + 1, "side": "largo" if t["dir"] > 0 else "corto", "n": t["n"]} for k, t in enumerate(trades)
                if t["n"] not in chosen]
        missing = g.PER_ELEMENT - len(chosen)
        fresh = [it["n"] for it in g.pick(rest, missing)] if missing > 0 else []
        keys = {**{str(n): key for n, key in keep.items()}, **{str(n): f"{code}11-{n}" for n in follow + fresh}}
        figures, befores, fits = {}, {}, {}
        trade_of = {t["n"]: t for t in trades}
        for n in sorted(int(x) for x in keys):
            e = new_at[(trade_of[n]["signal"], trade_of[n]["dir"])]
            text, before, box = explain(code, e, bars, idx, ctx["atr"])
            figures[str(n)] = text + (" · era el caso del usuario" if n in follow else "")
            befores[str(n)] = before = max(MIN_BEFORE, min(MAX_BEFORE, before))
            if box is not None:
                # El valor entero a la vista, con las velas desde que abre la sesión (o el primer intento) y un margen
                lows, highs, first = box
                i = idx[trade_of[n]["signal"]]
                window = range(max(0, i - before), min(len(bars), i + VP_OPTS["after"] + 1))
                lo, hi = min(lows + [bars[k]["l"] for k in window]), max(highs + [bars[k]["h"] for k in window])
                fits[str(n)] = [round(lo - 0.08 * (hi - lo), 3), round(hi + 0.08 * (hi - lo), 3)]
        folder = g.SHOTS / f"G11_{code}"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "cifras.json").write_text(json.dumps(figures, ensure_ascii=False, indent=1), encoding="utf-8")
        opts = dict(VP_OPTS if code in ("VF", "VX", "VE") else LIQ_OPTS)
        opts["befores"] = befores
        if fits:
            opts["fit"] = fits
        queue[f"G11_{code}"] = {"name": f"G11_{code}", "run": run_id, "only": sorted(int(x) for x in keys), "opts": opts, "linesName": "lineas"}
        out[code] = {"title": g.E[code][0], "run": run_id, "tf": rule["tf"], "engine": result.get("engine"),
                     "trades": (result.get("summary") or {}).get("n"), "before": (old.get("summary") or {}).get("n"),
                     "signals": result.get("signals"), "chosen": sorted(int(n) for n in keys), "keys": keys,
                     "previous": {"run": old_run, "cases": cases, "follow": follow, "gone": gone}}
        print(code, run_id, f"{out[code]['before']} → {out[code]['trades']} trades;", "siguen", sorted(keep.values()),
              "del mismo elemento", follow, "salen", gone, "nuevos", fresh, f"{time.time() - t0:.0f} s", flush=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
        queue_path.write_text(json.dumps([queue[k] for k in sorted(queue, key=lambda x: M11.index(x[4:]))], ensure_ascii=False, indent=1),
                              encoding="utf-8")


if __name__ == "__main__":
    main()
