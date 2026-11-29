"""
Protocolo de pruebas, galería 5 (perfil por sesión y liquidaciones), revisada por el usuario el 28/11/2026
(evidencia/etapa7/galeria_marcas_5.txt). La parte del perfil por sesión: mira con las velas de cada caso lo que hizo la
app y mide en BTC 15m, fase 1, lo que harían las propuestas que salen de sus notas:
- fallo fuera del valor (VF): un segundo intento. Antes salió del valor y dejó un extremo, volvió a cerrar dentro, y el
  intento nuevo llega a una parte de ese extremo sin pasarlo y cierra de vuelta dentro;
- aceptación fuera del valor (VX): más tiempo fuera (cierres seguidos fuera del mismo lado), contando o no las velas de
  antes de la sesión, y que esas velas formen una consolidación (su rango, en ATR);
- extremo del valor (VE): la vela que toca el borde cierra dentro del valor o cerca del borde, y no llega con mucho impulso.
El regreso al valor (VR) no cambia: sus 4 casos fueron Sí.

Solo lee el almacén y las corridas de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria5_perfil.py
"""
import datetime as dt
import json
import os
import sys
from collections import Counter
from pathlib import Path

os.environ["ORDERFLOW_OBSERVER"] = r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\observer_aislado"
os.environ["TESTER_AUTO_UPDATE"] = "0"
BACKEND = Path(__file__).resolve().parents[2]
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))
sys.stdout.reconfigure(encoding="utf-8")

import rule_tester as rt  # noqa: E402
import vp_sessions as vs  # noqa: E402

SYMBOL, TF, HOURS = "BTCUSDT", 15, 24
TF_MS = TF * 60000
RUNS = json.loads(Path(r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\evidencia\etapa7\galeria_corridas.json")
                  .read_text(encoding="utf-8"))
CASES = {  # lo que marcó el usuario (los casos sin nota son Sí)
    "VR": {43: "Sí", 65: "Sí", 128: "Sí", 213: "Sí"},
    "VF": {117: "No", 464: "No", 810: "No", 1157: "Sí"},
    "VX": {99: "Sí, con nota", 296: "No", 592: "Sí", 986: "Sí"},
    "VE": {55: "No", 270: "Sí", 377: "No", 538: "No"},
}
NEAR = 16  # Velas a cada lado de la señal de un caso en que se busca la señal de la propuesta


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def events(bars, atr, levels, accept=2, fail_bars=3, vf=None, vx=None, ve=None):
    """
    vp_sessions.events con las propuestas como opciones (sin ellas da lo mismo que la app, lo comprueba main):
    - vf: {"window": velas, "reach": parte} el fallo pide un intento anterior del mismo lado en la sesión, en las últimas
      `window` velas, ya terminado (un cierre dentro); el intento nuevo no pasa su extremo y llega al menos a `reach` de
      su profundidad (desde el borde). Un intento empieza también si el cierre anterior estaba del otro lado del valor.
    - vx: {"bars": N, "pre": bool, "box": K o None} N cierres seguidos fuera del mismo lado (pre: contando las velas de
      antes de la sesión, comparadas con este valor); box: esas N velas caben en K ATR.
    - ve: {"close": T, "push": K o None, "shape": bool} la vela que toca el borde cierra dentro o a T ATR o menos del
      borde; push: las 4 últimas velas no avanzaron más de K ATR hacia el borde; shape: su mecha del lado del borde es un
      tercio de su rango o más. La primera que cumple, por lado y sesión.
    """
    length = HOURS * vs.HOUR
    out = []
    current, prior, s = None, None, None
    for i, b in enumerate(bars):
        start = vs.session_start(b["t"], HOURS)
        if start != current:
            current, prior = start, levels.get(start - length)
            if prior is not None:
                where = 1 if b["o"] > prior["vah"] else (-1 if b["o"] < prior["val"] else 0)
                s = {"open": where, "inside": 0, "outside": 0, "side": 0, "vr": where == 0, "vx": set(), "ve": set(),
                     "hi": b["h"], "lo": b["l"], "trip": None, "prev_in": where == 0,
                     "prev_c": bars[i - 1]["c"] if i else b["o"], "exc": {1: None, -1: None}, "done": {1: [], -1: []}}
                if vx and vx.get("pre"):
                    # Los cierres seguidos fuera de este valor que traía el precio antes de abrir la sesión
                    run, side = 0, 0
                    for k in range(i - 1, max(-1, i - 200), -1):
                        c = bars[k]["c"]
                        sd = 0 if prior["val"] <= c <= prior["vah"] else (1 if c > prior["vah"] else -1)
                        if not sd or (side and sd != side):
                            break
                        side, run = sd, run + 1
                    s["outside"], s["side"] = run, side
        if prior is None:
            continue
        vah, val, poc = prior["vah"], prior["val"], prior["poc"]
        s["hi"], s["lo"] = max(s["hi"], b["h"]), min(s["lo"], b["l"])
        close_in = val <= b["c"] <= vah
        side = 0 if close_in else (1 if b["c"] > vah else -1)
        unit = atr[i] if atr[i] > 0 else None

        def add(code, d, extra=None):
            out.append({"code": code, "dir": d, "i": i, "t": b["t"], "known": b["t"] + TF_MS, **(extra or {})})

        # VE
        if s["open"] == 0:
            for d, edge, touched in ((1, val, b["l"] <= val), (-1, vah, b["h"] >= vah)):
                if not touched or d in s["ve"]:
                    continue
                if ve is None:
                    s["ve"].add(d)
                    add("VE", d)
                    continue
                beyond = (edge - b["c"]) if d > 0 else (b["c"] - edge)  # cuánto cerró del lado de afuera
                if unit is None or beyond > ve["close"] * unit:
                    continue
                if ve.get("push") is not None and i >= 3:
                    push = (bars[i - 3]["o"] - b["c"]) if d > 0 else (b["c"] - bars[i - 3]["o"])
                    if push > ve["push"] * unit:
                        continue
                if ve.get("shape"):
                    rng = b["h"] - b["l"]
                    wick = (min(b["o"], b["c"]) - b["l"]) if d > 0 else (b["h"] - max(b["o"], b["c"]))
                    if not rng > 0 or wick < rng / 3:
                        continue
                s["ve"].add(d)
                add("VE", d)

        # Intentos fuera del valor (para el VF propuesto): cada lado con su extremo
        for d, beyond, ext in ((-1, b["h"] > vah, b["h"]), (1, b["l"] < val, b["l"])):  # -1: arriba del VAH (corto)
            if beyond:
                e = s["exc"][d]
                if e is None:
                    s["exc"][d] = {"ext": ext, "i": i}
                elif (ext > e["ext"]) if d < 0 else (ext < e["ext"]):
                    e["ext"], e["i"] = ext, i

        # VF
        if s["trip"] is None:
            fresh_up = s["prev_in"] if not (vf and vf.get("fresh", True)) else s["prev_c"] <= vah
            fresh_dn = s["prev_in"] if not (vf and vf.get("fresh", True)) else s["prev_c"] >= val
            if b["h"] > vah and fresh_up:
                s["trip"] = {"d": -1, "i": i, "ext": b["h"]}
            elif b["l"] < val and fresh_dn:
                s["trip"] = {"d": 1, "i": i, "ext": b["l"]}
        if s["trip"] is not None:
            trip = s["trip"]
            trip["ext"] = max(trip["ext"], b["h"]) if trip["d"] < 0 else min(trip["ext"], b["l"])
            if close_in:
                ok, ref = True, None
                if vf is not None:
                    d = trip["d"]
                    edge = vah if d < 0 else val
                    older = [e for e in s["done"][d] if e["i"] >= i - vf["window"]]
                    if not older:
                        ok = False
                    else:
                        ref = max(older, key=lambda e: e["ext"]) if d < 0 else min(older, key=lambda e: e["ext"])
                        depth_ref, depth = abs(ref["ext"] - edge), abs(trip["ext"] - edge)
                        broke = (trip["ext"] > ref["ext"]) if d < 0 else (trip["ext"] < ref["ext"])
                        ok = not broke and depth_ref > 0 and depth >= vf["reach"] * depth_ref
                if ok:
                    add("VF", trip["d"], {"ext": trip["ext"], "ref": ref})
                s["trip"] = None
            elif i - trip["i"] + 1 >= fail_bars:
                s["trip"] = None

        # Los intentos terminan con un cierre de vuelta (del VAH hacia abajo, del VAL hacia arriba)
        for d, back in ((-1, b["c"] <= vah), (1, b["c"] >= val)):
            if back and s["exc"][d] is not None:
                s["done"][d].append(s["exc"][d])
                s["exc"][d] = None

        # Cierres seguidos dentro o fuera
        s["inside"] = s["inside"] + 1 if close_in else 0
        s["outside"] = s["outside"] + 1 if side and side == s["side"] else (1 if side else 0)
        s["side"] = side

        # VR
        if not s["vr"] and s["inside"] >= accept:
            s["vr"] = True
            add("VR", -s["open"])

        # VX
        need = vx["bars"] if vx else accept
        if side and s["outside"] >= need and side not in s["vx"]:
            boxed = True
            if vx and vx.get("box") is not None:
                window = bars[i - need + 1:i + 1]
                boxed = unit is not None and max(x["h"] for x in window) - min(x["l"] for x in window) <= vx["box"] * unit
            if boxed:
                s["vx"].add(side)
                add("VX", side)

        s["prev_in"] = close_in
        s["prev_c"] = b["c"]
    return out


def in_phase(evs, phase):
    return [e for e in evs if phase["start"] <= e["known"] < phase["end"] + TF_MS]


def near(evs, code, i, d, k=NEAR):
    """Las señales de ese código y lado a `k` velas o menos de la vela i: «+0» es la misma vela."""
    got = sorted({e["i"] - i for e in evs if e["code"] == code and e["dir"] == d and abs(e["i"] - i) <= k})
    return " ".join(f"{x:+d}" for x in got) or "ninguna"


def main():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = rt.load_run(RUNS["VF"]["run"])["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
    bars = span["bars"]
    T = [b["t"] for b in bars]
    index = {t: i for i, t in enumerate(T)}
    atr = rt._context(SYMBOL, TF, bars)["atr"]
    levels = rt._vp_levels(SYMBOL, HOURS, 50, 70, T[0], T[-1] + TF_MS)
    print(f"BTC 15m, fase 1 ({phase['from']} a {phase['to']}): {len(bars):,} velas, sesiones de 24 h (UTC), "
          f"aceptación de 30 minutos (2 velas) y fallo en 3 velas, como las corridas de la galería")

    # La copia de events sin opciones da lo mismo que la app
    app = vs.events(bars, TF, levels, HOURS, 2, 3, "touch")
    mine = events(bars, atr, levels)
    key = lambda e: (e["code"], e["dir"], e["t"])  # noqa: E731
    same = sorted(map(key, app)) == sorted(map(key, mine))
    print(f"comprobación: la copia sin propuestas da las mismas señales que vp_sessions.events: {'sí' if same else 'NO'}"
          f" ({len(app):,} y {len(mine):,})")
    today = Counter(e["code"] for e in in_phase(mine, phase))
    print("señales de hoy en la fase: " + " · ".join(f"{c} {today[c]:,}" for c in ("VR", "VF", "VX", "VE")))
    trades = {code: {t["n"]: t for t in rt.load_run(RUNS[code]["run"])["trades"]} for code in CASES}

    def report(code, label, evs, show_cases=True):
        count = sum(1 for e in in_phase(evs, phase) if e["code"] == code)
        line = f"  {label}: {count:,} ({count / max(1, today[code]):.0%} de hoy)"
        if show_cases:
            parts = []
            for n, mark in CASES[code].items():
                t = trades[code][n]
                parts.append(f"{n} ({mark}): {near(evs, code, index[t['signal']], t['dir'])}")
            line += "\n      casos: " + " · ".join(parts)
        print(line)

    # ------------------------------------------------------------------ fallo fuera del valor
    print("\n=== Fallo fuera del valor (VF): señales y, en cada caso, dónde cae la señal del mismo lado (velas desde la del caso)")
    report("VF", "hoy", mine)
    for window in (16, 24, 32, 48, 96):
        for reach in (0.33, 0.5, 0.67):
            evs = events(bars, atr, levels, vf={"window": window, "reach": reach})
            report("VF", f"segundo intento, el primero en las {window} velas anteriores, llegando a {reach:.0%} de su extremo", evs,
                   show_cases=reach == 0.5 or window == 24)
    print("  detalle con 24 velas y 50%:")
    evs = events(bars, atr, levels, vf={"window": 24, "reach": 0.5})
    by_i = {(e["i"], e["dir"]): e for e in evs if e["code"] == "VF"}
    for n, mark in CASES["VF"].items():
        t = trades["VF"][n]
        i, d = index[t["signal"]], t["dir"]
        hits = [(k, by_i[(i + k, d)]) for k in range(-NEAR, NEAR + 1) if (i + k, d) in by_i]
        if not hits:
            print(f"    trade {n} ({mark}): sin señal a {NEAR} velas o menos")
        for k, e in hits:
            ref = e["ref"]
            print(f"    trade {n} ({mark}): señal {k:+d} ({col(T[i + k])}), intento hasta {e['ext']:g}; el anterior llegó a "
                  f"{ref['ext']:g} el {col(T[ref['i']])} ({i + k - ref['i']} velas antes)")

    # ------------------------------------------------------------------ aceptación fuera del valor
    print("\n=== Aceptación fuera del valor (VX)")
    report("VX", "hoy (2 cierres seguidos fuera, dentro de la sesión)", mine)
    for n_bars in (4, 6, 8, 12):
        for pre in (False, True):
            for box in (None, 3.0, 4.0):
                evs = events(bars, atr, levels, vx={"bars": n_bars, "pre": pre, "box": box})
                label = (f"{n_bars} cierres seguidos fuera ({n_bars * TF} min)" + (", contando los de antes de la sesión" if pre else "")
                         + (f", en {box:g} ATR o menos" if box else ""))
                report("VX", label, evs)

    # ------------------------------------------------------------------ extremo del valor
    print("\n=== Extremo del valor (VE)")
    report("VE", "hoy (la primera vela que toca cada borde)", mine)
    for close in (0.0, 0.25, 0.5):
        for push in (None, 2.0, 2.5, 3.0):
            for shape in (False, True):
                if shape and push not in (None, 2.0):
                    continue
                evs = events(bars, atr, levels, ve={"close": close, "push": push, "shape": shape})
                label = (f"cierra dentro o a {close:g} ATR del borde" + (f", 4 velas con menos de {push:g} ATR de impulso" if push else "")
                         + (", con su mecha del lado del borde" if shape else ""))
                report("VE", label, evs)
    print("  detalle con 0.5 ATR e impulso de 2 ATR o menos: las señales de las dos direcciones cerca de cada caso")
    evs = events(bars, atr, levels, ve={"close": 0.5, "push": 2.0})
    for n, mark in CASES["VE"].items():
        t = trades["VE"][n]
        i = index[t["signal"]]
        for d in (1, -1):
            got = [e for e in evs if e["code"] == "VE" and e["dir"] == d and abs(e["i"] - i) <= NEAR]
            print(f"    trade {n} ({mark}, {'largo' if t['dir'] > 0 else 'corto'}): {'largos' if d > 0 else 'cortos'} "
                  + (", ".join(f"{e['i'] - i:+d} ({col(e['t'])}, cierre {bars[e['i']]['c']:g})" for e in got) or "ninguno"))

    # ------------------------------------------------------------------ regreso al valor: no cambia
    print("\n=== Regreso al valor (VR): no cambia, sus 4 casos fueron Sí")
    report("VR", "hoy", mine)


if __name__ == "__main__":
    main()
