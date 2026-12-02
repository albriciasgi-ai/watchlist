"""
Protocolo de pruebas, galería 5, segunda revisión (01/12/2026; evidencia/etapa7/galeria_marcas_5b.txt): Sí 21 · No 3.
Los tres No son del extremo del valor (VE), casos 56, 261 y 290: «debería apuntar al POC anterior, acá va para el otro
lado». El cuarto, el 358, fue Sí.

Mira con las velas de cada caso la vela de la señal, dónde abrió la sesión y la caja del trade, y mide en BTC 15m, fase
1, lo que haría pedir que la vela de la señal ya vaya hacia el POC:
- color: cierra a favor del trade (verde en un largo, roja en un corto);
- mitad: cierra en su mitad a favor (la del lado del POC);
- las dos;
- mecha: su mecha del lado del borde es un tercio de su rango o más (ya medida en la primera revisión);
- dentro: cierra dentro del valor (el motor 11 deja hasta 0.5 ATR fuera); y color con dentro.
Como en el motor 11, una vela que toca el borde sin cumplirlo no lo gasta: la señal pasa a la siguiente que lo toca y
cumple. El usuario eligió «las dos» («color y dentro»): es el motor 16, y el script comprueba que la app con lo de
fábrica dé lo mismo.

Solo lee el almacén y las corridas de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria5b.py
"""
import datetime as dt
import json
import os
import statistics
import sys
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
EVID = Path(r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\evidencia\etapa7")
RUN_M11 = json.loads((EVID / "galeria_corridas_m11.json").read_text(encoding="utf-8"))["VE"]["run"]
RUN_OLD = json.loads((EVID / "galeria_corridas.json").read_text(encoding="utf-8"))["VE"]["run"]
CASES = {56: "No", 261: "No", 290: "No", 358: "Sí"}      # Galería del motor 11 (segunda revisión)
OLD = {55: "No", 270: "Sí", 377: "No", 538: "No"}         # Primera revisión (el 270 es la misma señal que el 261)
TURNS = (None, "color", "mitad", "las dos", "mecha", "dentro", "color y dentro")
NEAR = 16
CLOSE11 = 0.5  # El cierre del motor 11 (a 0.5 ATR o menos del borde); el motor 16 lo pone en 0 y pide el color


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def turn_ok(b, d, how, border=None):
    """La vela de la señal ya va hacia el POC, según `how` (`border`: el VAL en un largo, el VAH en un corto)."""
    rng = b["h"] - b["l"]
    if rng <= 0:
        return False
    color = b["c"] > b["o"] if d > 0 else b["c"] < b["o"]
    half = b["c"] >= b["l"] + rng / 2 if d > 0 else b["c"] <= b["h"] - rng / 2
    wick = ((min(b["o"], b["c"]) - b["l"]) if d > 0 else (b["h"] - max(b["o"], b["c"]))) >= rng / 3
    inside = border is None or (b["c"] >= border if d > 0 else b["c"] <= border)
    return {"color": color, "mitad": half, "las dos": color and half, "mecha": wick, "dentro": inside,
            "color y dentro": color and inside}[how]


def ve_events(bars, atr, levels, turn=None):
    """El extremo del valor del motor 11 (vp_sessions.events con edge de fábrica, solo VE) más la condición `turn`."""
    length = HOURS * vs.HOUR
    out, current, prior, s = [], None, None, None
    for i, b in enumerate(bars):
        start = vs.session_start(b["t"], HOURS)
        if start != current:
            current, prior = start, levels.get(start - length)
            if prior is not None:
                s = {"open": 1 if b["o"] > prior["vah"] else (-1 if b["o"] < prior["val"] else 0), "ve": set(), "o": b["o"]}
        if prior is None or s["open"] != 0:
            continue
        val, vah = prior["val"], prior["vah"]
        unit = atr[i] if atr[i] > 0 else None
        for d, border, touched in ((1, val, b["l"] <= val), (-1, vah, b["h"] >= vah)):
            if not touched or d in s["ve"]:
                continue
            beyond = (border - b["c"]) if d > 0 else (b["c"] - border)
            if unit is None or beyond > CLOSE11 * unit:
                continue
            if i >= vs.EDGE_PUSH_BARS:
                start_open = bars[i - vs.EDGE_PUSH_BARS]["o"]
                if ((start_open - b["c"]) if d > 0 else (b["c"] - start_open)) > vs.EDGE_PUSH * unit:
                    continue
            if turn and not turn_ok(b, d, turn, border):
                continue
            s["ve"].add(d)
            out.append({"dir": d, "i": i, "t": b["t"], "known": b["t"] + TF_MS, "prior": prior, "openPrice": s["o"]})
    return out


def candle(b, d):
    """La vela en palabras: color, dónde cierra en su rango (desde el lado del trade) y su mecha del lado del borde."""
    rng = b["h"] - b["l"]
    up = b["c"] > b["o"]
    pos = (b["c"] - b["l"]) / rng if rng > 0 else 0.5
    wick = ((min(b["o"], b["c"]) - b["l"]) if d > 0 else (b["h"] - max(b["o"], b["c"]))) / rng if rng > 0 else 0
    return (f"{'verde' if up else 'roja'} (o {b['o']:g} · h {b['h']:g} · l {b['l']:g} · c {b['c']:g}), cierra al "
            f"{pos:.0%} de su rango desde abajo, mecha del lado del borde {wick:.0%}")


def main():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    run = rt.load_run(RUN_M11)
    rule = run["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
    bars = span["bars"]
    T = [b["t"] for b in bars]
    index = {t: i for i, t in enumerate(T)}
    atr = rt._context(SYMBOL, TF, bars)["atr"]
    levels = rt._vp_levels(SYMBOL, HOURS, 50, 70, T[0], T[-1] + TF_MS)
    in_phase = lambda evs: [e for e in evs if phase["start"] <= e["known"] < phase["end"] + TF_MS]  # noqa: E731
    print(f"BTC 15m, fase 1 ({phase['from']} a {phase['to']}): {len(bars):,} velas, sesiones de 24 h (UTC)")
    print(f"regla de la galería: entrada {rule.get('entry')}, stop {rule.get('stop')}, salida {rule.get('exit')}, vp {rule.get('vp')}")

    # La copia sin la condición nueva da lo mismo que la app con las cifras del motor 11
    app = [e for e in vs.events(bars, TF, levels, HOURS, 2, 3, "touch", atr=atr,
                                edge={"close": CLOSE11, "push": vs.EDGE_PUSH}) if e["code"] == "VE"]
    mine = ve_events(bars, atr, levels)
    same = sorted((e["dir"], e["t"]) for e in app) == sorted((e["dir"], e["t"]) for e in mine)
    print(f"comprobación: la copia sin la condición nueva da las mismas señales que vp_sessions.events: {'sí' if same else 'NO'}"
          f" ({len(app):,} y {len(mine):,}; en la fase {len(in_phase(mine)):,})")
    # Y el motor 16 de la app (lo de fábrica de la regla) da lo mismo que «color y dentro» (motor 16, 01/12)
    edge16 = rt._vp11_rules({"hours": HOURS}, TF)[2]
    app16 = [e for e in vs.events(bars, TF, levels, HOURS, 2, 3, "touch", atr=atr, edge=edge16) if e["code"] == "VE"]
    if edge16.get("turn"):
        mine16 = ve_events(bars, atr, levels, "color y dentro")
        same16 = sorted((e["dir"], e["t"]) for e in app16) == sorted((e["dir"], e["t"]) for e in mine16)
        print(f"comprobación del motor 16 ({edge16}): la app da lo mismo que «color y dentro»: {'sí' if same16 else 'NO'}"
              f" ({len(in_phase(app16)):,} señales en la fase)")

    # Los casos, con su vela, su sesión y su caja
    trades = {t["n"]: t for t in run["trades"]}
    old_trades = {t["n"]: t for t in rt.load_run(RUN_OLD)["trades"]}
    by_signal = {(e["i"], e["dir"]): e for e in mine}
    print("\n=== Los casos de la segunda revisión")
    for n, mark in CASES.items():
        t = trades[n]
        i, d = index[t["signal"]], t["dir"]
        e = by_signal.get((i, d))
        p = e["prior"] if e else None
        reward, risk = abs(t["target"] - t["entry"]), abs(t["entry"] - t["stop"])
        print(f"  {n} ({mark}) · {'largo en el VAL' if d > 0 else 'corto en el VAH'} · señal {col(t['signal'])}")
        if p:
            where = "sobre" if e["openPrice"] > p["poc"] else "bajo"
            print(f"      sesión anterior: VAH {p['vah']:g} · POC {p['poc']:g} · VAL {p['val']:g} · perfil {p.get('shape')}; "
                  f"la sesión abrió en {e['openPrice']:g}, {where} el POC")
        print(f"      vela de la señal: {candle(bars[i], d)}")
        if p:
            out = ((p["val"] - bars[i]["c"]) if d > 0 else (bars[i]["c"] - p["vah"])) / atr[i]
            print(f"      cierra a {out:+.2f} ATR del borde (+ fuera, − dentro)")
        print(f"      caja: entrada {t['entry']:g} · stop {t['stop']:g} ({risk:,.1f}) · objetivo {t['target']:g} ({reward:,.1f}) · "
              f"R:R 1:{reward / risk:.2f} · resultado {t['r']:+.2f} R ({t.get('exitReason') or t.get('reason') or t.get('exit_reason')})")
        after = bars[i + 1:i + 9]
        print(f"      las 8 velas siguientes: mínimo {min(x['l'] for x in after):g}, máximo {max(x['h'] for x in after):g}")

    # Lo que medimos: en cada variante, las señales en la fase y dónde caen las de los casos
    print("\n=== Señales y casos con cada condición (velas desde la señal del caso, del mismo lado)")
    results = {}
    for turn in TURNS:
        evs = ve_events(bars, atr, levels, turn)
        results[turn] = evs
        idx = {(e["i"], e["dir"]): e for e in evs}
        count = len(in_phase(evs))
        label = "motor 11 (hoy)" if turn is None else f"la vela de la señal: {turn}"
        print(f"  {label}: {count:,} señales ({count / len(in_phase(mine)):.0%} de hoy)")
        moved = []
        for group, marks, src in (("2.ª revisión", CASES, trades), ("1.ª revisión", OLD, old_trades)):
            parts = []
            for n, mark in marks.items():
                t = src[n]
                i, d = index[t["signal"]], t["dir"]
                hits = [k for k in range(-NEAR, NEAR + 1) if (i + k, d) in idx]
                near = min(hits, key=abs) if hits else None
                parts.append(f"{n} ({mark}): " + ("sin señal" if near is None else
                                                   ("la misma" if near == 0 else f"{near:+d} ({col(T[i + near])})")))
                if turn and near not in (None, 0) and group == "2.ª revisión":
                    moved.append((n, i + near, d))
            print(f"      {group}: " + " · ".join(parts))
        for n, j, d in moved:
            p = idx[(j, d)]["prior"]
            print(f"      la señal nueva del {n}: {candle(bars[j], d)}; cierra a "
                  f"{((p['val'] - bars[j]['c']) if d > 0 else (bars[j]['c'] - p['vah'])) / atr[j]:+.2f} ATR del borde (+ fuera)")

    # La vela de la señal de hoy: cuántas cumplen cada condición
    print("\n=== La vela de la señal del motor 11 en la fase")
    evs = in_phase(mine)
    for how in TURNS[1:]:
        ok = sum(1 for e in evs if turn_ok(bars[e["i"]], e["dir"], how, e["prior"]["val"] if e["dir"] > 0 else e["prior"]["vah"]))
        print(f"  {how}: {ok:,} de {len(evs):,} ({ok / len(evs):.0%})")

    # La otra lectura posible: la caja (objetivo en el POC, stop detrás del extremo de la sesión anterior)
    print("\n=== La caja de los trades de la galería (otra lectura de «va para el otro lado»)")
    rr = [abs(t["target"] - t["entry"]) / abs(t["entry"] - t["stop"]) for t in run["trades"] if t.get("target") and t["entry"] != t["stop"]]
    print(f"  {len(rr):,} trades: R:R mediano 1:{statistics.median(rr):.2f}; con el objetivo más cerca que el stop (R:R < 1): "
          f"{sum(1 for x in rr if x < 1):,} ({sum(1 for x in rr if x < 1) / len(rr):.0%})")


if __name__ == "__main__":
    main()
