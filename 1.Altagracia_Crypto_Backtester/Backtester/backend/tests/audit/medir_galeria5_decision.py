"""
Protocolo de pruebas, galería 5: lo que decidió el usuario el 29/11/2026 y hacía falta medir antes del motor 11.
- Aceptación fuera del valor (VX): «mejor a más tiempo, unas 8 horas» en vez de las 2 horas propuestas. Se mide con
  32 cierres seguidos fuera (8 horas en 15m), contando los de antes de la sesión, con y sin que esas velas quepan en una
  caja de K ATR, y al lado 6 y 10 horas.
- Barrido de la zona (LIQz): «ese valor depende del timeframe», sobre que una zona barrida no vuelva a contar en 30 días.
  En 5m, 15m, 1h y 4h: 30 días en todos los marcos contra el mismo número de velas (2,880, que son 30 días en 15m), con el
  rechazo de la propuesta 5 y sin él.

Solo lee el almacén, las liquidaciones, el caché de velas y las corridas de la copia aislada. Uso, con el python del
.venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria5_decision.py
"""
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import medir_galeria5_liq as ml  # noqa: E402  (pone el entorno de la copia aislada y la carpeta del backend)
import medir_galeria5_perfil as mp  # noqa: E402

rt, ls, liq_store = ml.rt, ml.ls, ml.liq_store
SYMBOL = "BTCUSDT"
DAY = ml.DAY
BARS_30D_15M = 30 * 96  # 2,880 velas: 30 días en 15m


def vx_part():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = rt.load_run(mp.RUNS["VX"]["run"])["rule"]
    span = rt._warmed(SYMBOL, mp.TF, phase, rule, rt.detect_span(SYMBOL, mp.TF, phase, rule))
    bars = span["bars"]
    T = [b["t"] for b in bars]
    index = {t: i for i, t in enumerate(T)}
    atr = rt._context(SYMBOL, mp.TF, bars)["atr"]
    levels = rt._vp_levels(SYMBOL, mp.HOURS, 50, 70, T[0], T[-1] + mp.TF_MS)
    trades = {t["n"]: t for t in rt.load_run(mp.RUNS["VX"]["run"])["trades"]}
    today = Counter(e["code"] for e in mp.in_phase(mp.events(bars, atr, levels), phase))["VX"]
    print(f"=== Aceptación fuera del valor (VX), BTC 15m, fase 1: hoy {today:,} señales (2 cierres seguidos fuera, 30 minutos)")
    print("    en cada caso, dónde cae la señal del mismo lado (velas desde la del caso; ±64 velas)")
    for hours in (2, 6, 8, 10):
        n_bars = hours * 4
        for pre in (True, False):
            for box in (None, 3.0, 4.0, 6.0, 8.0):
                if hours == 2 and box not in (None, 3.0):
                    continue
                evs = mp.events(bars, atr, levels, vx={"bars": n_bars, "pre": pre, "box": box})
                count = sum(1 for e in mp.in_phase(evs, phase) if e["code"] == "VX")
                parts = []
                for n, mark in mp.CASES["VX"].items():
                    t = trades[n]
                    parts.append(f"{n} ({mark}): {mp.near(evs, 'VX', index[t['signal']], t['dir'], k=64)}")
                label = (f"{hours} horas ({n_bars} cierres)" + (", contando los de antes de la sesión" if pre else ", solo en la sesión")
                         + (f", en {box:g} ATR o menos" if box else ", sin caja"))
                print(f"  {label}: {count:,} ({count / today:.0%} de hoy)\n      casos: " + " · ".join(parts))
    print("  detalle con 8 horas, contando los de antes de la sesión, sin caja y con 6 ATR:")
    for box in (None, 6.0):
        evs = [e for e in mp.events(bars, atr, levels, vx={"bars": 32, "pre": True, "box": box}) if e["code"] == "VX"]
        for n, mark in mp.CASES["VX"].items():
            t = trades[n]
            i, d = index[t["signal"]], t["dir"]
            got = [e for e in evs if e["dir"] == d and abs(e["i"] - i) <= 64]
            print(f"    {'sin caja' if box is None else f'caja de {box:g} ATR'} · trade {n} ({mark}, señal de hoy {mp.col(T[i])}): "
                  + (", ".join(f"{e['i'] - i:+d} ({mp.col(e['t'])}, cierre {bars[e['i']]['c']:g})" for e in got) or "ninguna"))
    # La caja: el rango de las 32 velas en ATR, en las señales de 8 horas sin caja (para ver qué deja cada tope)
    evs = [e for e in mp.events(bars, atr, levels, vx={"bars": 32, "pre": True, "box": None}) if e["code"] == "VX"]
    spans = sorted((max(x["h"] for x in bars[e["i"] - 31:e["i"] + 1]) - min(x["l"] for x in bars[e["i"] - 31:e["i"] + 1])) / atr[e["i"]]
                   for e in evs if e["i"] >= 31 and atr[e["i"]] > 0)
    if spans:
        q = lambda p: spans[min(len(spans) - 1, int(p * len(spans)))]  # noqa: E731
        print(f"  el rango de las 32 velas, en ATR de 15m, en las señales de 8 horas sin caja: mediana {q(0.5):.1f}, "
              f"cuartos {q(0.25):.1f} y {q(0.75):.1f}, el 90% bajo {q(0.9):.1f}")


def aggregate(bars, tf):
    """Velas de 15m unidas en bloques UTC de tf minutos; solo los bloques completos."""
    step, out, group = tf * 60000, [], []
    for b in bars:
        if group and b["t"] // step != group[0]["t"] // step:
            if len(group) == tf // 15:
                out.append(group)
            group = []
        group.append(b)
    if len(group) == tf // 15:
        out.append(group)
    return [{"t": g[0]["t"] // step * step, "o": g[0]["o"], "h": max(x["h"] for x in g), "l": min(x["l"] for x in g),
             "c": g[-1]["c"]} for g in out]


def liq_part():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = rt.load_run(ml.RUNS["LIQz"]["run"])["rule"]
    span = rt._warmed(SYMBOL, 15, phase, rule, rt.detect_span(SYMBOL, 15, phase, rule))
    base15 = span["bars"]
    sources = liq_store._sources(SYMBOL)
    first = ls.first_day(SYMBOL)
    print(f"\n=== Barrido de la zona (LIQz), BTC, fase 1 ({phase['from']} a {phase['to']}); liquidaciones desde {ml.col(first)}")
    print("    señales en la fase: hoy · sin las ya barridas (30 días o 2,880 velas) · lo mismo con el rechazo de la propuesta 5")
    five = [b for b in rt.candle_bars(SYMBOL, 5) if phase["start"] - 40 * DAY <= b["t"] <= phase["end"]]
    sets = [(5, five), (15, base15), (60, aggregate(base15, 60)), (240, aggregate(base15, 240))]
    for tf, bars in sets:
        if not bars:
            print(f"  {tf} minutos: sin velas")
            continue
        started = time.time()
        cache, zones_by_bar = {}, []
        for b in bars:
            zones, _ = ls.zones_at(SYMBOL, b["t"], b["o"], sources, cache)
            zones_by_bar.append(zones)
        tf_ms = tf * 60000

        def in_phase(k):
            return k is not None and phase["start"] <= bars[k]["t"] + tf_ms <= phase["end"] + tf_ms

        def count(evs, **opts):
            return sum(1 for e in evs if in_phase(ml.keep(e, bars, **opts)))

        base = ml.zone_events(bars, zones_by_bar)
        line = [f"hoy {count(base):,}"]
        for label, days in (("30 días", 30.0), (f"2,880 velas ({BARS_30D_15M * tf / 1440:g} días)", BARS_30D_15M * tf / 1440)):
            evs = ml.zone_events(bars, zones_by_bar, consumed_days=days)
            line.append(f"{label}: {count(evs):,} y con el rechazo {count(evs, reclaim=1, half=True):,}")
        since = ml.col(bars[0]["t"]) if tf == 5 else None
        print(f"  {tf} minutos ({len(bars):,} velas{', desde ' + since if since else ''}; zonas en {time.time() - started:.0f} s): "
              + " · ".join(line))


if __name__ == "__main__":
    vx_part()
    liq_part()
