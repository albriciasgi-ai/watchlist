"""
Protocolo de pruebas, galería 5 (perfil por sesión y liquidaciones), revisada por el usuario el 28/11/2026
(evidencia/etapa7/galeria_marcas_5.txt). La parte de las liquidaciones: mira con las velas y las zonas de cada caso lo que
hizo la app y mide en BTC 15m, fase 1, lo que harían las propuestas que salen de sus notas:
- barrido de la zona (LIQz): una zona ya barrida no vuelve a contar; el lado de la zona va con el barrido (bajar a través
  de una de largos liquidados, subir a través de una de cortos); el rechazo (la vela cierra de vuelta del otro lado del
  borde pasado, y en su mitad a favor);
- barrido de un swing en una zona (LIQs): el regreso rápido (cierre de vuelta del lado del swing en la vela del barrido o
  la siguiente) y la vela del barrido cerrando en su mitad a favor; además, el lado de la zona y lo hondo del barrido
  frente al rango de las 20 velas anteriores.

Solo lee el almacén, las liquidaciones y las corridas de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria5_liq.py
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
sys.stdout.reconfigure(encoding="utf-8")

import liq_store  # noqa: E402
import liq_sweeps as ls  # noqa: E402
import rule_tester as rt  # noqa: E402

SYMBOL, TF = "BTCUSDT", 15
TF_MS = TF * 60000
DAY = 86400000
RUNS = json.loads(Path(r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\evidencia\etapa7\galeria_corridas.json")
                  .read_text(encoding="utf-8"))
CASES = {  # lo que marcó el usuario (los casos sin nota son Sí)
    "LIQz": {229: "No", 571: "No", 914: "No", 1142: "No"},
    "LIQs": {165: "Sí", 411: "No", 575: "No", 821: "Sí"},
}
NEAR = 16
RANGE_BARS = 20


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def overlap(zone, used):
    """La zona cae sobre una ya barrida: comparten al menos la mitad de la más angosta."""
    lo, hi = max(zone["low"], used[0]), min(zone["high"], used[1])
    return hi - lo >= 0.5 * min(zone["high"] - zone["low"], used[1] - used[0])


def zone_events(bars, zones_by_bar, consumed_days=None, reclaim_bars=3, trigger="far"):
    """liq_sweeps.zone_sweeps con las zonas ya calculadas y, si se pide, sin las zonas ya barridas (consumed_days: la zona
    barrida no vuelve a contar en esos días, ni se arma). trigger: "far", la vela pasa el borde de enfrente (la app);
    "mid", le basta llegar a la mitad de la zona. Cada barrido trae r (cierra de vuelta del otro lado del borde de
    enfrente, como la variante «reclaim») y out (cierra fuera de la zona, del lado de donde vino). Sin opciones da lo
    mismo que la app (lo comprueba main)."""
    n = len(bars)
    closes = [b["c"] for b in bars]
    armed, used, out = {}, [], []
    for i, bar in enumerate(bars):
        zones = zones_by_bar[i]
        shown = {(z["low"], z["high"]) for z in zones or []}
        for key in [key for key in armed if (key[0], key[1]) not in shown]:
            del armed[key]
        if not zones:
            continue
        if consumed_days is not None:
            used = [u for u in used if bar["t"] - u[2] <= consumed_days * DAY]
        for zone in zones:
            if consumed_days is not None and any(overlap(zone, u) for u in used):
                continue
            for d in (1, -1):
                key = (zone["low"], zone["high"], d)
                level = zone["low"] if d > 0 else zone["high"]
                mark = level if trigger == "far" else (zone["low"] + zone["high"]) / 2
                beyond = bar["l"] < mark if d > 0 else bar["h"] > mark
                clear = bar["l"] > zone["high"] if d > 0 else bar["h"] < zone["low"]
                if armed.get(key) and beyond:
                    armed[key] = False
                    if consumed_days is not None:
                        used.append((zone["low"], zone["high"], bar["t"]))
                    r = next((x for x in range(i, min(n, i + reclaim_bars + 1)) if (closes[x] - level) * d > 0), None)
                    near_edge = zone["high"] if d > 0 else zone["low"]
                    back = next((x for x in range(i, min(n, i + reclaim_bars + 1)) if (closes[x] - near_edge) * d > 0), None)
                    out.append({"i": i, "dir": d, "zone": zone, "r": r, "out": back, "level": level})
                elif clear:
                    armed[key] = True
    return out


def half_ok(bar, d):
    mid = (bar["h"] + bar["l"]) / 2
    return bar["c"] >= mid if d > 0 else bar["c"] <= mid


def keep(ev, bars, side=False, reclaim=None, half=False, outside=False):
    """El barrido pasa las propuestas: el lado de la zona, el cierre de vuelta en `reclaim` velas (0 = la misma; con
    outside, fuera de la zona y del lado de donde vino) y la vela del barrido cerrando en su mitad a favor. Devuelve la
    vela en que se conoce (None si no pasa)."""
    d, i = ev["dir"], ev["i"]
    if side and ev["zone"]["side"] != ("long" if d > 0 else "short"):
        return None
    if half and not half_ok(bars[i], d):
        return None
    if reclaim is None:
        return i
    r = ev.get("out") if outside else ev["r"]
    return r if r is not None and r - i <= reclaim else None


def swing_events(bars, zones_by_bar, swing_bars=5, reclaim_bars=3):
    """Los barridos de un swing en una zona (LIQ de liq_sweeps.events con what="swing", pierce): cada uno con su zona,
    su vela de regreso y lo hondo del barrido frente al rango de las 20 velas anteriores."""
    by_bar = {}
    for s in ls.sweeps(bars, swing_bars, reclaim_bars):
        by_bar.setdefault(s["i"], []).append(s)
    out = []
    for i, found in by_bar.items():
        zones = zones_by_bar[i]
        if zones is None:
            continue
        for d in (1, -1):
            side = [s for s in found if s["dir"] == d]
            best, best_zone = None, None
            for s in side:
                margin = s["price"] * ls.TOLERANCE_PCT / 100
                zone = next((z for z in zones if z["low"] - margin <= s["price"] <= z["high"] + margin), None)
                if zone is not None and (best_zone is None or zone["total"] > best_zone["total"]):
                    best, best_zone = s, zone
            if best is None:
                continue
            window = bars[max(0, i - RANGE_BARS):i]
            span = max(b["h"] for b in window) - min(b["l"] for b in window) if window else 0
            extreme = bars[i]["l"] if d > 0 else bars[i]["h"]
            out.append({"i": i, "dir": d, "zone": best_zone, "r": best["r"], "swing": best["price"], "j": best["j"],
                        "ratio": abs(best["price"] - extreme) / span if span > 0 else 0.0})
    return out


def main():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = rt.load_run(RUNS["LIQz"]["run"])["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
    bars = span["bars"]
    T = [b["t"] for b in bars]
    index = {t: i for i, t in enumerate(T)}
    sources = liq_store._sources(SYMBOL)
    started = time.time()
    cache, zones_by_bar = {}, []
    for b in bars:
        zones, _ = ls.zones_at(SYMBOL, b["t"], b["o"], sources, cache)
        zones_by_bar.append(zones)
    print(f"BTC 15m, fase 1 ({phase['from']} a {phase['to']}): {len(bars):,} velas; zonas de cada vela en {time.time() - started:.0f} s "
          f"(liquidaciones desde {col(ls.first_day(SYMBOL))})")

    def in_phase(k):
        return k is not None and phase["start"] <= T[k] + TF_MS <= phase["end"] + TF_MS

    trades = {code: {t["n"]: t for t in rt.load_run(RUNS[code]["run"])["trades"]} for code in CASES}

    # ------------------------------------------------------------------ barrido de la zona
    print("\n=== Barrido de la zona de liquidaciones (LIQz)")
    app = ls.zone_sweeps(SYMBOL, bars, 3, sources)
    base = zone_events(bars, zones_by_bar)
    same = sorted((s["i"], s["dir"]) for s in app) == sorted((e["i"], e["dir"]) for e in base)
    print(f"  comprobación: la copia sin propuestas da los mismos barridos que liq_sweeps.zone_sweeps: {'sí' if same else 'NO'}")
    consumed = zone_events(bars, zones_by_bar, consumed_days=ls.LOOKBACK_DAYS)
    mid = zone_events(bars, zones_by_bar, consumed_days=ls.LOOKBACK_DAYS, trigger="mid")
    variants = [
        ("hoy", base, {}),
        ("sin las zonas ya barridas (30 días)", consumed, {}),
        ("con el lado de la zona", base, {"side": True}),
        ("con el rechazo: cierra de vuelta en la misma vela", base, {"reclaim": 0}),
        ("con el rechazo: cierra de vuelta en la misma vela, en su mitad a favor", base, {"reclaim": 0, "half": True}),
        ("con el rechazo: cierra de vuelta en esa vela o la siguiente, la del barrido en su mitad a favor", base, {"reclaim": 1, "half": True}),
        ("sin las ya barridas y con el lado", consumed, {"side": True}),
        ("sin las ya barridas, con el lado y el rechazo en la misma vela (mitad a favor)", consumed, {"side": True, "reclaim": 0, "half": True}),
        ("sin las ya barridas, con el lado y el rechazo en esa vela o la siguiente (mitad a favor)", consumed, {"side": True, "reclaim": 1, "half": True}),
        ("sin las ya barridas y con el rechazo en la misma vela (mitad a favor), sin el lado", consumed, {"reclaim": 0, "half": True}),
        ("sin las ya barridas y con el rechazo en esa vela o la siguiente (mitad a favor), sin el lado: lo mismo que se propone"
         " para el swing", consumed, {"reclaim": 1, "half": True}),
        ("con el rechazo fuera de la zona: cierra del lado de donde vino, en la misma vela", base, {"reclaim": 0, "outside": True}),
        ("sin las ya barridas y con el rechazo fuera de la zona en la misma vela", consumed, {"reclaim": 0, "outside": True}),
        ("sin las ya barridas y con el rechazo fuera de la zona en esa vela o la siguiente (mitad a favor)", consumed,
         {"reclaim": 1, "outside": True, "half": True}),
        ("llegando a la mitad de la zona (no al borde de enfrente), sin las ya barridas y con el rechazo fuera de la zona en la"
         " misma vela", mid, {"reclaim": 0, "outside": True}),
        ("lo mismo, con el lado de la zona", mid, {"reclaim": 0, "outside": True, "side": True}),
    ]
    today = sum(1 for e in base if in_phase(keep(e, bars)))
    for label, evs, opts in variants:
        known = [(keep(e, bars, **opts), e) for e in evs]
        known = [(k, e) for k, e in known if in_phase(k)]
        parts = []
        for n, mark in CASES["LIQz"].items():
            t = trades["LIQz"][n]
            i, d = index[t["signal"]], t["dir"]
            got = sorted({k - i for k, e in known if e["dir"] == d and abs(k - i) <= NEAR})
            parts.append(f"{n} ({mark}): " + (" ".join(f"{x:+d}" for x in got) or "ninguna"))
        print(f"  {label}: {len(known):,} ({len(known) / today:.0%} de hoy)\n      casos: " + " · ".join(parts))

    print("  los casos: la zona barrida, si ya se había barrido antes y lo que pasa con cada propuesta")
    for n, mark in CASES["LIQz"].items():
        t = trades["LIQz"][n]
        i, d = index[t["signal"]], t["dir"]
        ev = next(e for e in base if e["i"] == i and e["dir"] == d)
        z = ev["zone"]
        before = [e for e in base if e["i"] < i and overlap(z, (e["zone"]["low"], e["zone"]["high"])) and T[i] - T[e["i"]] <= 30 * DAY]
        prev = before[-1] if before else None
        bar = bars[i]
        print(f"    trade {n} ({mark}): {'largo' if d > 0 else 'corto'}, zona {z['low']:g}–{z['high']:g} de {z['total'] / 1e6:.2f} M "
              f"({'largos' if z['side'] == 'long' else 'cortos'} liquidados) · la vela o {bar['o']:g} h {bar['h']:g} l {bar['l']:g} "
              f"c {bar['c']:g}: {'cierra de vuelta' if (bar['c'] - ev['level']) * d > 0 else 'no cierra de vuelta'}, "
              f"{'en su mitad a favor' if half_ok(bar, d) else 'en su mitad en contra'} · antes: "
              + (f"barrida {'hacia abajo' if prev['dir'] > 0 else 'hacia arriba'} el {col(T[prev['i']])} ({i - prev['i']} velas antes)"
                 if prev else "sin barrer en los 30 días anteriores"))

    # Lo que el usuario vio como el barrido de verdad en la 571 y la 1142: la vela del extremo de las 60 anteriores
    print("  el barrido que vio el usuario en la 571 (la estrella de arriba) y en la 1142 (a la izquierda, las zonas de cortos):")
    for n in (571, 1142):
        t = trades["LIQz"][n]
        i = index[t["signal"]]
        k = max(range(i - 60, i), key=lambda x: bars[x]["h"])
        bar = bars[k]
        zones = zones_by_bar[k] or []
        print(f"    trade {n}: la vela del máximo, {col(T[k])} ({k - i} velas), o {bar['o']:g} h {bar['h']:g} l {bar['l']:g} c {bar['c']:g}; "
              f"zonas a la vista al abrirla: " + ("; ".join(f"{z['low']:g}–{z['high']:g} {z['total'] / 1e6:.2f} M "
                                                         f"{'largos' if z['side'] == 'long' else 'cortos'}" for z in zones) or "ninguna"))
        got = [(keep(e, bars, reclaim=0, outside=True), e) for e in mid if abs(e["i"] - k) <= 4]
        print("      barridos de zona en esas velas: " + ("; ".join(
            f"{'largo' if e['dir'] > 0 else 'corto'} {col(T[e['i']])} zona {e['zone']['low']:g}–{e['zone']['high']:g} "
            f"({'largos' if e['zone']['side'] == 'long' else 'cortos'}), llegando a la mitad y con el rechazo fuera: {'sí' if kk is not None else 'no'}"
            for kk, e in got) or "ninguno"))

    # ------------------------------------------------------------------ barrido de un swing
    print("\n=== Barrido de un swing en una zona (LIQs)")
    app = [e for e in ls.events(SYMBOL, bars, TF, 5, "pierce", 3, None, sources, what="swing") if e["code"] == "LIQ"]
    mine = swing_events(bars, zones_by_bar)
    same = sorted((e["t"], e["dir"]) for e in app) == sorted((T[e["i"]], e["dir"]) for e in mine)
    print(f"  comprobación: la copia da los mismos barridos que liq_sweeps.events: {'sí' if same else 'NO'} ({len(app):,} y {len(mine):,})")
    today = sum(1 for e in mine if in_phase(e["i"]))
    variants = [
        ("hoy (basta pasar el swing)", {}),
        ("cierra de vuelta en la misma vela", {"reclaim": 0}),
        ("cierra de vuelta en esa vela o la siguiente", {"reclaim": 1}),
        ("cierra de vuelta en 3 velas (la variante «reclaim» de hoy)", {"reclaim": 3}),
        ("la vela del barrido en su mitad a favor", {"half": True}),
        ("cierra de vuelta en esa vela o la siguiente y la del barrido en su mitad a favor", {"reclaim": 1, "half": True}),
        ("lo mismo, con el lado de la zona", {"reclaim": 1, "half": True, "side": True}),
        ("lo mismo (sin el lado), barrido de 0.3 del rango de 20 velas o más", {"reclaim": 1, "half": True, "ratio": 0.3}),
    ]
    for label, opts in variants:
        ratio = opts.pop("ratio", None)
        known = [(keep(e, bars, **opts), e) for e in mine if ratio is None or e["ratio"] >= ratio]
        known = [(k, e) for k, e in known if in_phase(k)]
        parts = []
        for n, mark in CASES["LIQs"].items():
            t = trades["LIQs"][n]
            i, d = index[t["signal"]], t["dir"]
            got = sorted({k - i for k, e in known if e["dir"] == d and abs(k - i) <= NEAR})
            parts.append(f"{n} ({mark}): " + (" ".join(f"{x:+d}" for x in got) or "ninguna"))
        print(f"  {label}: {len(known):,} ({len(known) / today:.0%} de hoy)\n      casos: " + " · ".join(parts))
    print("  los casos:")
    for n, mark in CASES["LIQs"].items():
        t = trades["LIQs"][n]
        i, d = index[t["signal"]], t["dir"]
        e = next(x for x in mine if x["i"] == i and x["dir"] == d)
        bar = bars[i]
        print(f"    trade {n} ({mark}): {'largo' if d > 0 else 'corto'}, swing {e['swing']:g} de {i - e['j']} velas antes, zona "
              f"{e['zone']['low']:g}–{e['zone']['high']:g} ({'largos' if e['zone']['side'] == 'long' else 'cortos'}) · la vela o {bar['o']:g} "
              f"h {bar['h']:g} l {bar['l']:g} c {bar['c']:g}, {'en su mitad a favor' if half_ok(bar, d) else 'en su mitad en contra'} · "
              f"cierra de vuelta: {'no' if e['r'] is None else ('en la misma vela' if e['r'] == i else f'{e['r'] - i} vela(s) después')} · "
              f"barrido de {e['ratio']:.2f} del rango de las {RANGE_BARS} velas anteriores")


if __name__ == "__main__":
    main()
