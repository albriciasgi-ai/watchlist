"""
Protocolo de pruebas, galería 3 (Williams y SMC), revisada por el usuario el 27/11/2026
(evidencia/etapa7/galeria_marcas_3.txt). La parte de SMC: mira con las velas de cada caso lo que hizo la app y mide en BTC
4h, fase 1, lo que harían las propuestas:
- order block: la señal en el rebote (el precio vuelve a la zona y cierra fuera de ella, del lado del OB), y con un FVG en
  la movida que rompió la estructura;
- breaker: la señal en el regreso a la zona rota (la toca y cierra fuera, del lado del breaker), y con volumen en la
  ruptura;
- barrido de iguales: los iguales recientes, y el giro confirmado después del barrido;
- ruptura de estructura: solo BOS, la estructura interna y fuera de una caja del Régimen.

Solo lee el almacén y las corridas de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria3_smc.py
"""
import datetime as dt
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
import smc  # noqa: E402

SYMBOL, TF = "BTCUSDT", 240
TF_MS = TF * 60000
RUNS = {  # Las corridas de la galería (copia aislada, motor 6) y los trades de los cuatro casos
    "BS": ("BTCUSDT_240_f1_9704b8fc0954b0bb_1795404664282bca7", {11: "Sí", 16: "No", 42: "No", 52: "Sí"}),
    "OB": ("BTCUSDT_240_f1_7f67dda5283198b5_17954046685059253", {11: "No", 16: "No", 42: "Sí, con nota", 52: "No"}),
    "BK": ("BTCUSDT_240_f1_1182d3401bfdc9b6_1795404673953fba3", {4: "Sí, con nota", 14: "Sí", 28: "No sé", 31: "Sí"}),
    "EQ": ("BTCUSDT_240_f1_af13daf3e03e90c1_179540467986946b0", {5: "No", 13: "Sí, con nota", 32: "No", 36: "No"}),
}
WAITS = (0, 3, None)       # Velas que puede tardar el rebote tras el primer toque (None: mientras la zona siga viva)
AGES = (30, 60)            # Barrido de iguales: velas como mucho entre el segundo pivote y el barrido
TURNS = (3, 6)             # Velas para confirmar el giro tras el barrido
VOL_BARS, VOL_X = 20, 2.0  # Volumen de la ruptura: veces la mediana de las 20 velas anteriores


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def side_name(d):
    return "largo" if d > 0 else "corto"


def main():
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    rule = rt.load_run(RUNS["BS"][0])["rule"]
    span = rt._warmed(SYMBOL, TF, phase, rule, rt.detect_span(SYMBOL, TF, phase, rule))
    bars, lead = span["bars"], span["lead"]
    o, h, l, c = ([b[k] for b in bars] for k in ("o", "h", "l", "c"))
    vol = [b["vol"] for b in bars]
    T = [b["t"] for b in bars]
    index = {t: i for i, t in enumerate(T)}
    cfg = {**smc.DEFAULTS, **rule["smc"]}
    r = smc.compute(o, h, l, c, cfg)
    print(f"BTC 4h, fase 1 ({phase['from']} a {phase['to']}): {len(bars) - lead:,} velas, con {lead} antes de la fase")
    trades = {code: {t["n"]: t for t in rt.load_run(run)["trades"]} for code, (run, _) in RUNS.items()}

    def in_phase(i):
        return i is not None and i >= lead

    # ------------------------------------------------------------------ ruptura de estructura
    print("\n=== Ruptura de estructura (BS)")
    breaks = [b for b in r["breaks"] if in_phase(b["index"])]
    swing = [b for b in breaks if b["scope"] == cfg["scope"]]
    internal = [b for b in breaks if b["scope"] == "internal"]
    reg = rt.clean_rule({"tf": TF, "recipe": {"slots": [{"codes": ["BS"]}]}, "regime": {"mode": "outside"}})["regime"]
    outside = rt.regime_mask(reg, bars)
    print(f"  hoy (estructura mayor, 50 velas): {len(swing)} · BOS {sum(b['tag'] == 'BOS' for b in swing)} · CHoCH "
          f"{sum(b['tag'] == 'CHoCH' for b in swing)} · fuera del rango mayor del Régimen (el filtro «solo fuera», de fábrica): "
          f"{sum(bool(outside[b['index']]) for b in swing)}")
    print(f"  la estructura interna (5 velas): {len(internal)} · BOS {sum(b['tag'] == 'BOS' for b in internal)} · CHoCH "
          f"{sum(b['tag'] == 'CHoCH' for b in internal)}")
    by_index = {(b["index"], b["dir"]): b for b in swing}
    for n, mark in RUNS["BS"][1].items():
        t = trades["BS"][n]
        i = index[t["signal"]]
        b = by_index.get((i, t["dir"]))
        near = [x for x in internal if x["dir"] == t["dir"] and i - 30 <= x["index"] < i]
        print(f"  trade {n} ({mark}): {side_name(t['dir'])} {b['tag']} del pivote del {col(T[b['pivot']])} en {b['price']:g}, "
              f"cierre {c[i]:g} ({(c[i] - b['price']) * t['dir']:+.1f}) · fuera de caja: {'sí' if outside[i] else 'no'} · rupturas "
              f"internas del mismo lado en las 30 velas antes: "
              + (", ".join(f"{x['tag']} {col(T[x['index']])} en {x['price']:g}" for x in near) or "ninguna"))

    # ------------------------------------------------------------------ order block
    print("\n=== Order block (OB)")
    obs = [ob for ob in r["obs"] if ob["scope"] == cfg["scope"]]

    def bounce(ob, wait):
        """La vela del rebote: el precio vuelve a la zona (la toca) y una vela cierra fuera, del lado del OB, antes de
        cerrar más allá del borde lejano (roto) y a lo sumo `wait` velas después del primer toque. None si no hay."""
        d, top, bot = ob["dir"], ob["top"], ob["bottom"]
        touched = None
        for u in range(ob["known"] + 1, len(bars)):
            if touched is None and ((l[u] <= top) if d > 0 else (h[u] >= bot)):
                touched = u
            if touched is None:
                continue
            if (c[u] < bot) if d > 0 else (c[u] > top):
                return None
            if (c[u] > top) if d > 0 else (c[u] < bot):
                return u if wait is None or u - touched <= wait else None
            if wait is not None and u - touched >= wait:
                return None
        return None

    def fvg_in_move(ob):
        """Un FVG a favor en la movida que rompió la estructura: entre la vela del OB y la de la ruptura."""
        d, m, t = ob["dir"], ob["index"], ob["created"]
        return any((l[k] > h[k - 2]) if d > 0 else (h[k] < l[k - 2]) for k in range(m + 2, t + 1))

    born = [ob for ob in obs if in_phase(ob["known"])]
    print(f"  hoy (la señal en la ruptura que lo crea): {len(born)}")
    for wait in WAITS:
        got = [ob for ob in born if in_phase(bounce(ob, wait))]
        with_fvg = [ob for ob in got if fvg_in_move(ob)]
        print(f"  en el rebote, {'sin límite' if wait is None else f'hasta {wait} velas tras tocarla'}: {len(got)} · con FVG en "
              f"la movida: {len(with_fvg)}")
    print(f"  con FVG en la movida (de los de hoy): {sum(fvg_in_move(ob) for ob in born)}")
    inner = [ob for ob in r["obs"] if ob["scope"] == "internal" and in_phase(ob["known"])]
    print(f"  con la estructura interna (5 velas): {len(inner)} · con FVG en la movida {sum(fvg_in_move(ob) for ob in inner)} · "
          + " · ".join(f"en el rebote, {'sin límite' if w is None else f'hasta {w}'}: {sum(in_phase(bounce(ob, w)) for ob in inner)}"
                       f" (con FVG {sum(in_phase(bounce(ob, w)) and fvg_in_move(ob) for ob in inner)})" for w in WAITS))
    ob_at = {(ob["known"], ob["dir"]): ob for ob in obs}
    for n, mark in RUNS["OB"][1].items():
        t = trades["OB"][n]
        ob = ob_at[(index[t["signal"]], t["dir"])]
        d, top, bot = ob["dir"], ob["top"], ob["bottom"]
        first = next((u for u in range(ob["known"] + 1, len(bars)) if ((l[u] <= top) if d > 0 else (h[u] >= bot))), None)
        parts = []
        for wait in WAITS:
            u = bounce(ob, wait)
            parts.append(f"{'sin límite' if wait is None else wait}: {col(T[u]) if u is not None else 'no'}")
        print(f"  trade {n} ({mark}): OB {side_name(d)} de la vela del {col(T[ob['index']])}, {bot:g}–{top:g}, nace "
              f"{col(T[ob['known']])} (entrada de hoy {t['entry']:g}) · primer toque: {col(T[first]) if first else 'nunca'} · "
              f"roto: {col(T[ob['broken']]) if ob['broken'] is not None else 'no'} · rebote {' · '.join(parts)} · FVG en la "
              f"movida: {'sí' if fvg_in_move(ob) else 'no'}")

    # ------------------------------------------------------------------ breaker
    print("\n=== Breaker (BK)")

    def retest(ob, wait):
        """El regreso al breaker: tras romperse el OB, el precio vuelve a la zona desde el otro lado (la toca) y una vela
        cierra fuera, del lado del breaker, antes de cerrar de vuelta más allá de ella."""
        d, top, bot = -ob["dir"], ob["top"], ob["bottom"]
        touched = None
        for u in range(ob["broken"] + 1, len(bars)):
            if touched is None and ((l[u] <= top) if d > 0 else (h[u] >= bot)):
                touched = u
            if touched is None:
                continue
            if (c[u] < bot) if d > 0 else (c[u] > top):
                return None
            if (c[u] > top) if d > 0 else (c[u] < bot):
                return u if wait is None or u - touched <= wait else None
            if wait is not None and u - touched >= wait:
                return None
        return None

    def loud(i):
        before = vol[max(0, i - VOL_BARS):i]
        return len(before) == VOL_BARS and vol[i] >= VOL_X * statistics.median(before)

    broken = [ob for ob in obs if ob["broken"] is not None and in_phase(ob["broken"])]
    print(f"  hoy (la señal en la vela que rompe el OB): {len(broken)} · con volumen en la ruptura ({VOL_X:g} veces la "
          f"mediana de las {VOL_BARS} anteriores): {sum(loud(ob['broken']) for ob in broken)}")
    for wait in WAITS:
        got = [ob for ob in broken if in_phase(retest(ob, wait))]
        print(f"  en el regreso, {'sin límite' if wait is None else f'hasta {wait} velas tras tocarlo'}: {len(got)} · con "
              f"volumen en la ruptura: {sum(loud(ob['broken']) for ob in got)}")
    bk_at = {(ob["broken"], -ob["dir"]): ob for ob in obs if ob["broken"] is not None}
    for n, mark in RUNS["BK"][1].items():
        t = trades["BK"][n]
        ob = bk_at[(index[t["signal"]], t["dir"])]
        i = ob["broken"]
        before = vol[max(0, i - VOL_BARS):i]
        parts = []
        for wait in WAITS:
            u = retest(ob, wait)
            parts.append(f"{'sin límite' if wait is None else wait}: {col(T[u]) if u is not None else 'no'}")
        print(f"  trade {n} ({mark}): breaker {side_name(-ob['dir'])} del OB del {col(T[ob['index']])} ({ob['bottom']:g}–"
              f"{ob['top']:g}), roto el {col(T[i])}, {(T[i] - T[ob['index']]) / 86400000:.0f} días después · volumen de la "
              f"ruptura {vol[i] / statistics.median(before):.1f} veces la mediana · regreso {' · '.join(parts)}")

    # ------------------------------------------------------------------ barrido de iguales
    print("\n=== Barrido de iguales (EQ)")
    internal_all = [b for b in r["breaks"] if b["scope"] == "internal"]

    def turn(eq, k):
        """El giro tras el barrido: la primera vela de las k siguientes que cierra más allá del extremo contrario de la vela
        del barrido (sobre su máximo si barrió mínimos)."""
        u, d = eq["swept"], -eq["dir"]
        for w in range(u + 1, min(len(bars), u + k + 1)):
            if (c[w] > h[u]) if d > 0 else (c[w] < l[u]):
                return w
        return None

    def turn_structure(eq, k):
        u, d = eq["swept"], -eq["dir"]
        return next((b["index"] for b in internal_all if b["dir"] == d and u < b["index"] <= u + k), None)

    sweeps = [eq for eq in r["equals"] if eq["swept"] is not None and (not cfg["reclaim"] or eq["reclaimed"]) and in_phase(eq["swept"])]
    ages = sorted(eq["swept"] - eq["index"] for eq in sweeps)
    print(f"  hoy: {len(sweeps)} · velas entre el segundo pivote y el barrido: mediana {statistics.median(ages):.0f}, la mayor {ages[-1]}")
    for age in AGES:
        print(f"  con el barrido a {age} velas o menos del segundo pivote: {sum(eq['swept'] - eq['index'] <= age for eq in sweeps)}")
    for k in TURNS:
        print(f"  con el giro en {k} velas (cierra más allá de la vela del barrido): {sum(turn(eq, k) is not None for eq in sweeps)} · "
              f"con una ruptura interna a favor: {sum(turn_structure(eq, k) is not None for eq in sweeps)}")
    eq_at = {(eq["swept"], -eq["dir"]): eq for eq in r["equals"] if eq["swept"] is not None}
    for n, mark in RUNS["EQ"][1].items():
        t = trades["EQ"][n]
        u = index[t["signal"]]
        eq = eq_at[(u, t["dir"])]
        turns = " · ".join(f"en {k}: {col(T[w]) if (w := turn(eq, k)) is not None else 'no'}" for k in TURNS)
        structure = " · ".join(f"en {k}: {col(T[w]) if (w := turn_structure(eq, k)) is not None else 'no'}" for k in TURNS)
        print(f"  trade {n} ({mark}): {'máximos' if eq['dir'] > 0 else 'mínimos'} iguales del {col(T[eq['first']])} y del "
              f"{col(T[eq['index']])} en {eq['level']:g}; barrido {col(T[u])} ({eq['swept'] - eq['index']} velas después), vela "
              f"o {o[u]:g} h {h[u]:g} l {l[u]:g} c {c[u]:g} · giro {turns} · ruptura interna {structure}")


if __name__ == "__main__":
    main()
