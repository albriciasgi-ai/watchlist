"""
Protocolo de pruebas, galería 3 (Williams y SMC), los tres sabios de Bill Williams (27/11/2026). El usuario marcó:
- barra divergente (1.er sabio, WD): No en los casos 1 a 3 (trades 56, 165 y 246), Sí en el 4 (301). Pide que el precio
  esté lejos del Alligator y con «angulación»: un ángulo grande entre la recta del precio, desde que cruza el Alligator
  hasta la barra divergente, y el Alligator;
- AO tres barras (2.º sabio, WA): No en los cuatro (87, 144, 259 y 287): debe ir siempre después de un 1.er sabio;
- ruptura de fractal (3.er sabio, WF): No en el 1 (56) y el 4 (274), Sí en el 2 (83) y el 3 (219): solo después del 1.º
  y el 2.º; en el 1 la ruptura buena era un largo, y en el 4 no le parece que haya roto un fractal.

Mira cada caso con su vela, sus líneas y el código (williams.py), y mide en BTC 4h, fase 1, lo que harían las
propuestas: señales hoy, con la propuesta y cuántas de hoy siguen. Todo sin futuro: cada medida usa velas hasta la de la
señal.

Solo lee las corridas y el caché de la copia aislada. Uso, con el python del .venv de App 1:
    python -X utf8 -B tests/audit/medir_galeria3_williams.py
"""
import datetime as dt
import json
import math
import os
import sys
import time
from pathlib import Path

os.environ["ORDERFLOW_OBSERVER"] = r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\observer_aislado"
os.environ["TESTER_AUTO_UPDATE"] = "0"
BACKEND = Path(__file__).resolve().parents[2]
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(BACKEND / "tests" / "audit"))

import galeria_html as g  # noqa: E402
import rule_tester as rt  # noqa: E402
import williams  # noqa: E402

SYMBOL, TF = "BTCUSDT", 240
CASES = {  # lo que marcó el usuario en la galería 3
    "WD": {56: "No", 165: "No", 246: "No", 301: "Sí"},
    "WA": {87: "No", 144: "No", 259: "No", 287: "No"},
    "WF": {56: "No", 83: "Sí", 219: "Sí", 274: "No"},
}
# El largo en el mínimo de la izquierda del caso 2: «un punto más correcto era el swing low ... para abrir un Long»
WD_REFERENCE = 164
MAX_BACK = 150      # Velas hacia atrás para buscar el último contacto con el Alligator
PENDING = 5         # Velas que espera la orden stop de un sabio (pendingBars del indicador)
MAX_AGE = 50        # Velas que puede tener un 1.er sabio «vigente»
ANGLES = (15, 20, 25, 30)

O = H = L = C = T = None
S = None


def col(ms):
    return (dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(hours=5)).strftime("%d/%m/%y %H:%M")


def fin(x):
    return x == x and x not in (math.inf, -math.inf)


def deg(x):
    return math.degrees(math.atan(x))


def side_text(d):
    return "largo" if d > 0 else "corto"


def yes(v):
    return "sí" if v else "no"


# ---------------------------------------------------------------- 1.er sabio: la regla de hoy y las medidas nuevas

def wd_base(i, cfg):
    """La barra divergente de williams.wise_men sin la angulación: (lado, pasa la angulación y el hueco de hoy).
    Lado 0 si no es barra divergente (forma, entera fuera de las tres líneas y el AO en contra)."""
    k, back = max(1, int(cfg["angBars"])), max(1, int(cfg["lookback"]))
    if i < max(back, k):
        return 0, False
    jaw, teeth, lips, atr, aod = S["jaw"], S["teeth"], S["lips"], S["atr"], S["aoDir"]
    J, Tt, Lp = jaw[i], teeth[i], lips[i]
    if not (fin(J) and fin(Tt) and fin(Lp) and fin(jaw[i - k])):
        return 0, False
    mid = (H[i] + L[i]) / 2
    lowest = min(L[i - j] for j in range(1, back + 1))
    highest = max(H[i - j] for j in range(1, back + 1))
    if L[i] < lowest and C[i] > mid and H[i] < min(J, Tt, Lp):
        if cfg["requireAo"] and aod[i] != -1:
            return 0, False
        gap, before = J - H[i], jaw[i - k] - H[i - k]
        return 1, gap > before and gap >= cfg["minGapAtr"] * atr[i]
    if H[i] > highest and C[i] < mid and L[i] > max(J, Tt, Lp):
        if cfg["requireAo"] and aod[i] != 1:
            return 0, False
        gap, before = L[i] - J, L[i - k] - jaw[i - k]
        return -1, gap > before and gap >= cfg["minGapAtr"] * atr[i]
    return 0, False


def line_at(i, which):
    if which == "media":
        return (S["jaw"][i] + S["teeth"][i] + S["lips"][i]) / 3
    return S[{"labios": "lips", "dientes": "teeth", "mandíbula": "jaw"}[which]][i]


def contact(i, d):
    """La última vela antes de i que tocó el Alligator: su máximo llegó a la línea más baja (barra alcista, el precio
    viene de arriba) o su mínimo a la más alta (bajista). Desde la siguiente, todas quedan enteras fuera."""
    for c in range(i - 1, max(-1, i - 1 - MAX_BACK), -1):
        lines = (S["jaw"][c], S["teeth"][c], S["lips"][c])
        if not all(fin(x) for x in lines):
            return None
        if (H[c] >= min(lines)) if d > 0 else (L[c] <= max(lines)):
            return c
    return None


def angulation(i, d, which="labios"):
    """Ángulo entre la recta del precio y la de una línea del Alligator, desde el último contacto hasta la barra
    divergente: el precio medio de las dos velas contra la línea en esas mismas velas, en ATR de la barra por vela
    (1 ATR por vela = 45°). Positivo si el precio se aleja de la línea: cae más rápido que ella (barra alcista) o sube
    más rápido (bajista). (ángulo, vela del contacto, velas desde el contacto)."""
    c = contact(i, d)
    if c is None:
        return None, None, None
    n = i - c
    a = S["atr"][i]
    price = ((H[i] + L[i]) / 2 - (H[c] + L[c]) / 2) / a / n
    line = (line_at(i, which) - line_at(c, which)) / a / n
    return (deg(line) - deg(price)) * d, c, n


def stretch(i, d):
    """Distancia de la barra a la línea más cercana del Alligator, en ATR (el estiramiento de la cauchera)."""
    lines = (S["jaw"][i], S["teeth"][i], S["lips"][i])
    return ((min(lines) - H[i]) if d > 0 else (L[i] - max(lines))) / S["atr"][i]


def spread(i):
    lines = (S["jaw"][i], S["teeth"][i], S["lips"][i])
    return (max(lines) - min(lines)) / S["atr"][i]


def order_text(i):
    J, Tt, Lp = S["jaw"][i], S["teeth"][i], S["lips"][i]
    return "abiertas hacia abajo" if Lp < Tt < J else ("abiertas hacia arriba" if Lp > Tt > J else "cruzadas")


# ---------------------------------------------------------------- vigencia de un 1.er sabio

def wd_life(wds):
    """Para cada barra divergente (vela, lado): la vela en que el precio pasa su extremo contrario (su stop, que la
    anula), la vela en que se llena su orden stop (pasa su otro extremo en las PENDING velas siguientes, antes de tocar el
    stop; en la misma vela cuenta primero el llenado, como el indicador) y la vela del siguiente 1.er sabio contrario."""
    n = len(H)
    out = []
    opp_bars = {1: sorted(k for k, d in wds if d < 0), -1: sorted(k for k, d in wds if d > 0)}
    for k, d in wds:
        hi, lo = H[k], L[k]
        dead = next((j for j in range(k + 1, n) if (L[j] < lo if d > 0 else H[j] > hi)), n)
        filled = None
        for j in range(k + 1, min(n, k + PENDING + 1)):
            if H[j] > hi if d > 0 else L[j] < lo:
                filled = j
                break
            if j >= dead:
                break
        opp = next((j for j in opp_bars[d] if j > k), n)
        out.append({"k": k, "d": d, "dead": dead, "filled": filled, "opp": opp})
    # La vela en que se llena la orden del siguiente 1.er sabio contrario: para la variante en que uno contrario solo
    # anula al de antes si se activa
    for w in out:
        w["oppFill"] = min((x["filled"] for x in out if x["d"] == -w["d"] and x["k"] > w["k"] and x["filled"] is not None), default=n)
    return out


def wd_ok(life, j, d, mode, window=None, max_age=MAX_AGE, opp_active=False):
    """Si hay un 1.er sabio del lado d que vale en la vela j (la señal se conoce al cerrarla):
    - 'ventana': uno en las `window` velas anteriores, sin otro contrario después;
    - 'vigente': su extremo contrario no se pasó (dead > j), sin otro contrario, y con max_age velas o menos;
    - 'activado': vigente, y su orden stop ya se llenó (en j o antes).
    opp_active: uno contrario solo lo anula si su orden se llenó (no basta con que aparezca)."""
    for w in life:
        if w["d"] != d or w["k"] >= j:
            continue
        if (w["oppFill"] if opp_active else w["opp"]) <= j:
            continue
        if mode == "ventana":
            if j - w["k"] <= window:
                return w
            continue
        if w["dead"] <= j or (max_age is not None and j - w["k"] > max_age):
            continue
        if mode == "activado" and (w["filled"] is None or w["filled"] > j):
            continue
        return w
    return None


# ---------------------------------------------------------------- 3.er sabio con otras reglas de ruptura

def thirds(cfg, mode="mecha", where="dientes"):
    """El 3.er sabio de williams.wise_men con otra ruptura: 'mecha' (hoy: el máximo o el mínimo pasa el fractal) o
    'cierre' (la vela cierra más allá). where: 'dientes' (hoy: el fractal del lado correcto de los dientes en la vela
    que lo pasa), 'boca' (más allá de las tres líneas) o 'despierto' (los dientes, y el Alligator despierto a favor).
    [(vela que lo pasa, lado, nivel, vela del fractal)]"""
    teeth, jaw, lips, state = S["teeth"], S["jaw"], S["lips"], S["state"]
    pending, f_list, f, out = {1: None, -1: None}, S["fractals"], 0, []
    for j in range(len(H)):
        for side in (1, -1):
            p = pending[side]
            if p is None:
                continue
            x = (C[j] if mode == "cierre" else H[j]) if side > 0 else (C[j] if mode == "cierre" else L[j])
            if not (x > p["price"] if side > 0 else x < p["price"]):
                continue
            Tt = teeth[j]
            valid = fin(Tt) and (p["price"] > Tt if side > 0 else p["price"] < Tt)
            if valid and where == "boca":
                top, bottom = max(jaw[j], Tt, lips[j]), min(jaw[j], Tt, lips[j])
                valid = p["price"] > top if side > 0 else p["price"] < bottom
            if valid and where == "despierto":
                valid = state[j] == side
            if valid:
                out.append((j, side, p["price"], p["index"]))
            pending[side] = None
        while f < len(f_list) and f_list[f]["known"] == j:
            pending[f_list[f]["dir"]] = f_list[f]
            f += 1
    return out


def main():
    global O, H, L, C, T, S
    sys.stdout.reconfigure(encoding="utf-8")
    started = time.time()
    runs = json.loads(g.RUNS.read_text(encoding="utf-8"))
    res = {code: rt.load_run(runs[code]["run"]) for code in ("WD", "WA", "WF")}
    trades = {code: {t["n"]: t for t in r["trades"]} for code, r in res.items()}
    wise = res["WD"]["rule"]["wise"]
    assert all(r["rule"]["wise"] == wise for r in res.values()), "las tres corridas tienen los mismos sabios"
    cfg = {"lookback": wise["lookback"], "angBars": wise["angBars"], "minGapAtr": wise["minGapAtr"],
           "requireAo": wise["requireAo"], "alligatorFilter": wise["teeth"]}
    phase = next(p for p in rt.phases(SYMBOL) if p["phase"] == 1)
    span = rt._warmed(SYMBOL, TF, phase, res["WD"]["rule"], rt.detect_span(SYMBOL, TF, phase, res["WD"]["rule"]))
    bars, lead = span["bars"], span["lead"]
    O, H, L, C, T = ([b[k] for b in bars] for k in ("o", "h", "l", "c", "t"))
    S = williams.compute(H, L, C)
    idx = {t: i for i, t in enumerate(T)}
    n_bars = len(bars)
    print(f"BTC 4h, fase 1 ({phase['from']} a {phase['to']}): {n_bars - lead:,} velas, más {lead} de antes para calentar")
    print(f"Sabios de las tres corridas: {json.dumps(wise)} (a mercado, stop 1.5 ATR, 3R)")

    # ------------------------------------------------------------ las señales de hoy, como el probador
    today = williams.events(bars, TF, cfg, ("WD", "WA", "WF"), at_hit=True, orders=False)
    first_t = T[lead]
    sig = {code: [(idx[e["t"]], e["dir"]) for e in today if e["code"] == code and e["t"] >= first_t] for code in ("WD", "WA", "WF")}
    for code in ("WD", "WA", "WF"):
        print(f"  {code}: {len(sig[code]):,} señales (la corrida de la galería: {runs[code]['signals']:,})")
    wise_list = williams.wise_men(O, H, L, C, S, cfg)
    third_today = [(x["hit"], x["dir"], x["entry"], x["fractal"]) for x in wise_list if x["wise"] == 3]

    # ============================================================ 1.er sabio
    print("\n" + "=" * 100 + "\n1.er SABIO · BARRA DIVERGENTE (WD)")
    base = {}
    for i in range(n_bars):
        d, ok = wd_base(i, cfg)
        if d:
            base[(i, d)] = ok
    in_phase = {key: ok for key, ok in base.items() if key[0] >= lead}
    mine = {key for key, ok in in_phase.items() if ok}
    print(f"\nLa regla de hoy, repetida aquí: {len(mine):,} señales (igual a las de hoy: {yes(mine == set(sig['WD']))})")
    print(f"  forma, entera fuera de las tres líneas y AO en contra: {len(in_phase):,} velas;")
    print(f"  la «angulación» de hoy (angBars = {cfg['angBars']}) deja {len(mine):,}: quita {len(in_phase) - len(mine):,}"
          f" ({(len(in_phase) - len(mine)) / len(in_phase):.0%}).")
    print(f"  minGapAtr = {cfg['minGapAtr']}: con 0 no pide nada (una barra entera fuera ya está lejos de la mandíbula).")

    measures = {}
    for (i, d) in base:
        if i < lead:
            continue
        angle, c, n = angulation(i, d)
        measures[(i, d)] = {
            "ang": angle, "c": c, "n": n, "near": stretch(i, d),
            "jaw": ((S["jaw"][i] - H[i]) if d > 0 else (L[i] - S["jaw"][i])) / S["atr"][i],
            "ang_teeth": angulation(i, d, "dientes")[0], "ang_mean": angulation(i, d, "media")[0],
        }

    case_keys = {}
    print("\nLos casos (y el largo de la izquierda del caso 2, que el usuario señaló como mejor):")
    for n_trade, mark in list(CASES["WD"].items()) + [(WD_REFERENCE, "referencia")]:
        tr = trades["WD"][n_trade]
        i, d = idx[tr["signal"]], tr["dir"]
        case_keys[n_trade] = (i, d)
        m = measures[(i, d)]
        k = cfg["angBars"]
        gap_now = ((S["jaw"][i] - H[i]) if d > 0 else (L[i] - S["jaw"][i]))
        gap_before = ((S["jaw"][i - k] - H[i - k]) if d > 0 else (L[i - k] - S["jaw"][i - k]))
        print(f"\n-- trade {n_trade} ({mark}) · señal {col(T[i])} (Colombia) · {side_text(d)} · resultado {tr['r']:+.2f} R ({tr['reason']})")
        print(f"   vela: apertura {O[i]:g}, máximo {H[i]:g}, mínimo {L[i]:g}, cierre {C[i]:g} · ATR {S['atr'][i]:.1f}")
        print(f"   Alligator: mandíbula {S['jaw'][i]:.1f}, dientes {S['teeth'][i]:.1f}, labios {S['lips'][i]:.1f} ({order_text(i)});"
              f" abertura {spread(i):.2f} ATR (hace {k} velas, {spread(i - k):.2f})")
        print(f"   estiramiento (de la barra a la línea más cercana): {m['near']:.2f} ATR · hasta la mandíbula: {m['jaw']:.2f} ATR")
        print(f"   angulación de hoy: hueco a la mandíbula {gap_now:.1f} contra {gap_before:.1f} hace {k} velas: {'pasa' if gap_now > gap_before else 'no pasa'}")
        if m["c"] is not None:
            c = m["c"]
            print(f"   último contacto con el Alligator: {col(T[c])} ({m['n']} velas antes), precio medio {((H[c] + L[c]) / 2):.1f} →"
                  f" {((H[i] + L[i]) / 2):.1f}; labios {S['lips'][c]:.1f} → {S['lips'][i]:.1f}")
            print(f"   ángulo contra los labios {m['ang']:.1f}° · contra los dientes {m['ang_teeth']:.1f}° · contra la media de las tres {m['ang_mean']:.1f}°")
        # Con la entrada del libro: orden stop en el otro extremo de la barra, que espera PENDING velas y se cancela si
        # antes el precio pasa el extremo de su stop
        filled, cancel = None, None
        for j in range(i + 1, min(n_bars, i + PENDING + 1)):
            if H[j] > H[i] if d > 0 else L[j] < L[i]:
                filled = j
                break
            if L[j] < L[i] if d > 0 else H[j] > H[i]:
                cancel = j
                break
        if filled is not None:
            book = f"se llena en {col(T[filled])}"
        elif cancel is not None:
            book = f"no se llena: se cancela en {col(T[cancel])}, cuando el precio pasa su {'mínimo' if d > 0 else 'máximo'} {L[i] if d > 0 else H[i]:g}"
        else:
            book = f"no se llena en {PENDING} velas: vence"
        print(f"   con la orden stop del libro (en {H[i] if d > 0 else L[i]:g}, el otro extremo de la barra): {book}")

    angles = sorted(measures[key]["ang"] for key in mine if measures[key]["ang"] is not None)
    quant = " · ".join(f"{int(q * 100)}%: {angles[int(q * (len(angles) - 1))]:.1f}°" for q in (0.1, 0.25, 0.5, 0.75, 0.9))
    print(f"\nLa angulación contra los labios en las {len(angles):,} señales de hoy (percentiles): {quant}")

    print("\nPropuestas, sumadas a la regla de hoy (señales en la fase; casos 56 · 165 · 246 · 301 y la referencia 164):")

    def report(name, keep):
        kept = {key for key in mine if keep(key)}
        cases = " · ".join(yes(case_keys[n] in kept) for n in list(CASES["WD"]) + [WD_REFERENCE])
        print(f"  {name:<58} {len(kept):>5,} de {len(mine):,} ({len(kept) / len(mine):.0%}) · casos {cases}")
        return kept

    report("hoy", lambda key: True)
    for a in ANGLES:
        report(f"angulación contra los labios ≥ {a}°", lambda key, a=a: measures[key]["ang"] is not None and measures[key]["ang"] >= a)
    for a in (25, 30, 35):
        report(f"  (otra línea) contra los dientes ≥ {a}°", lambda key, a=a: measures[key]["ang_teeth"] is not None and measures[key]["ang_teeth"] >= a)
    for x in (1.0, 1.5):
        report(f"estiramiento ≥ {x:g} ATR", lambda key, x=x: measures[key]["near"] >= x)
    for x in (1.5, 2.0):
        report(f"minGapAtr = {x:g} (hueco a la mandíbula, el parámetro de hoy)", lambda key, x=x: measures[key]["jaw"] >= x)
    report("angulación ≥ 20° y estiramiento ≥ 1 ATR", lambda key: (measures[key]["ang"] or -99) >= 20 and measures[key]["near"] >= 1)
    no_contact = sum(1 for key in mine if measures[key]["c"] is None)
    print(f"  (sin contacto con el Alligator en las {MAX_BACK} velas anteriores: {no_contact}; no pasan la angulación nueva)")

    print("\nSi la angulación nueva reemplaza a la de hoy (forma, fuera de las líneas, AO en contra y el ángulo):")
    for a in (20, 25):
        new = {key for key in in_phase if measures[key]["ang"] is not None and measures[key]["ang"] >= a}
        cases = " · ".join(yes(case_keys[n] in new) for n in list(CASES["WD"]) + [WD_REFERENCE])
        print(f"  ángulo ≥ {a}°: {len(new):,} señales; de hoy siguen {len(new & mine):,}; nuevas {len(new - mine):,} · casos {cases}")

    # La ficha de la galería dice «las tres líneas del Alligator, que se van abriendo»: la app no lo mide
    opening = sum(1 for (i, d) in mine if S["state"][i] == -d and spread(i) > spread(i - cfg["angBars"]))
    awake = sum(1 for (i, d) in mine if S["state"][i] == -d)
    crossed = sum(1 for (i, d) in mine if order_text(i) == "cruzadas")
    print(f"\nLas líneas en las {len(mine):,} señales de hoy: abiertas contra la barra (el Alligator despierto en la dirección de la"
          f" que viene el precio) {awake:,} ({awake / len(mine):.0%}), y además abriéndose en {cfg['angBars']} velas {opening:,}"
          f" ({opening / len(mine):.0%}); cruzadas {crossed:,} ({crossed / len(mine):.0%}).")

    # ============================================================ 2.º sabio
    print("\n" + "=" * 100 + "\n2.º SABIO · AO TRES BARRAS (WA)")
    wd_all = [(i, d) for (i, d), ok in base.items() if ok]  # también las de las velas de calentamiento: ya pasaron
    wd_all.sort()
    life_today = wd_life(wd_all)
    proposed_wd = sorted((i, d) for (i, d), ok in base.items() if ok and (i < lead or (measures[(i, d)]["ang"] or -99) >= 20))
    life_new = wd_life(proposed_wd)
    case_wa = {n: (idx[trades["WA"][n]["signal"]], trades["WA"][n]["dir"]) for n in CASES["WA"]}
    for n_trade, mark in CASES["WA"].items():
        j, d = case_wa[n_trade]
        tr = trades["WA"][n_trade]
        print(f"\n-- trade {n_trade} ({mark}) · señal {col(T[j])} · {side_text(d)} · resultado {tr['r']:+.2f} R ({tr['reason']})")
        same = [w for w in life_today if w["d"] == d and w["k"] < j]
        opp = [w for w in life_today if w["d"] == -d and w["k"] < j]
        if same:
            w = same[-1]
            k = w["k"]
            what = []
            what.append(f"su {'mínimo' if d > 0 else 'máximo'} ({L[k] if d > 0 else H[k]:g}) se pasó en {col(T[w['dead']])}"
                        if w["dead"] < n_bars else f"su {'mínimo' if d > 0 else 'máximo'} no se pasó")
            what.append(f"su orden stop se llenó en {col(T[w['filled']])}" if w["filled"] is not None else "su orden stop no se llenó")
            what.append(f"después hubo un 1.er sabio contrario ({col(T[w['opp']])})" if w["opp"] < j else "sin uno contrario después")
            print(f"   último 1.er sabio del mismo lado: {col(T[k])}, {j - k} velas antes; " + "; ".join(what))
            m = measures.get((k, d))
            if m is not None:
                print(f"     esa barra: máximo {H[k]:g}, mínimo {L[k]:g}, cierre {C[k]:g}; estiramiento {m['near']:.2f} ATR;"
                      f" angulación contra los labios {m['ang']:.1f}°")
        else:
            print("   no hubo 1.er sabio del mismo lado antes")
        if opp:
            print(f"   último 1.er sabio contrario: {col(T[opp[-1]['k']])}, {j - opp[-1]['k']} velas antes")
        print("   vale con: " + " · ".join(f"{name} {yes(wd_ok(life_today, j, d, mode, win) is not None)}"
                                         for name, mode, win in (("10 velas", "ventana", 10), ("20 velas", "ventana", 20),
                                                                 ("vigente", "vigente", None), ("activado", "activado", None))))

    print("\nPropuesta: el 2.º sabio solo con un 1.er sabio del mismo lado antes (casos 87 · 144 · 259 · 287):")
    wa = sig["WA"]

    def report_wa(name, life, mode, window=None, max_age=MAX_AGE, opp_active=False):
        kept = [(j, d) for (j, d) in wa if wd_ok(life, j, d, mode, window, max_age, opp_active) is not None]
        cases = " · ".join(yes(case_wa[n] in set(kept)) for n in CASES["WA"])
        print(f"  {name:<74} {len(kept):>4,} de {len(wa):,} ({len(kept) / len(wa):.0%}) · casos {cases}")

    report_wa("uno en las 10 velas anteriores, sin otro contrario después", life_today, "ventana", 10)
    report_wa("uno en las 20 velas anteriores, sin otro contrario después", life_today, "ventana", 20)
    report_wa(f"vigente: su extremo contrario sin pasar, sin otro contrario, ≤ {MAX_AGE} velas", life_today, "vigente")
    report_wa("vigente, sin tope de velas", life_today, "vigente", max_age=None)
    report_wa("vigente, y uno contrario lo anula solo si su orden se llena", life_today, "vigente", opp_active=True)
    report_wa("activado: vigente y con su orden stop ya llenada", life_today, "activado")
    report_wa("activado, con el 1.er sabio de la angulación nueva (≥ 20° contra los labios)", life_new, "activado")

    # ============================================================ 3.er sabio
    print("\n" + "=" * 100 + "\n3.er SABIO · RUPTURA DE FRACTAL (WF)")
    mine3 = sorted((j, d) for (j, d, _, _) in third_today if j >= lead)
    print(f"\nLa regla de hoy, repetida aquí: {len(mine3):,} señales (igual a las de hoy: {yes(sorted(mine3) == sorted(sig['WF']))};"
          f" el 3.er sabio de este script, igual al de williams.py: {yes(sorted(thirds(cfg)) == sorted(third_today))})")
    by_bar = {(j, d): (lvl, fi) for (j, d, lvl, fi) in third_today}
    case_wf = {n: (idx[trades["WF"][n]["signal"]], trades["WF"][n]["dir"]) for n in CASES["WF"]}
    for n_trade, mark in CASES["WF"].items():
        j, d = case_wf[n_trade]
        tr = trades["WF"][n_trade]
        lvl, fi = by_bar[(j, d)]
        known = next(f["known"] for f in S["fractals"] if f["index"] == fi and f["dir"] == d)
        beyond = (H[j] - lvl) if d > 0 else (lvl - L[j])
        close_side = (C[j] - lvl) * d
        print(f"\n-- trade {n_trade} ({mark}) · señal {col(T[j])} · {side_text(d)} · resultado {tr['r']:+.2f} R ({tr['reason']})")
        print(f"   fractal {'alto' if d > 0 else 'bajo'} {lvl:g}: su vela {col(T[fi])}, se supo al cerrar {col(T[known])}")
        print(f"   vela de la señal: apertura {O[j]:g}, máximo {H[j]:g}, mínimo {L[j]:g}, cierre {C[j]:g} · ATR {S['atr'][j]:.1f}")
        print(f"   lo pasó con la {'mecha' if close_side <= 0 else 'vela'}: {'máximo' if d > 0 else 'mínimo'} {beyond:.1f} más allá"
              f" ({beyond / S['atr'][j]:.2f} ATR); cerró {abs(close_side):.1f} {'más allá' if close_side > 0 else 'de vuelta del otro lado'}")
        print(f"   Alligator: mandíbula {S['jaw'][j]:.1f}, dientes {S['teeth'][j]:.1f}, labios {S['lips'][j]:.1f} ({order_text(j)}, estado"
              f" {S['state'][j]:+d}); el fractal {'fuera de la boca' if (lvl > max(S['jaw'][j], S['teeth'][j], S['lips'][j]) if d > 0 else lvl < min(S['jaw'][j], S['teeth'][j], S['lips'][j])) else 'dentro de la boca: pasa los dientes, pero no las tres líneas'}")
        print(f"   entrada a mercado en la apertura siguiente: {tr['entry']:g}, a {abs(tr['entry'] - lvl):.1f} del fractal")
        w1 = wd_ok(life_today, j, d, "vigente")
        a1 = [x["index"] for x in wise_list if w1 is not None and x["wise"] == 2 and x["dir"] == d and w1["k"] < x["index"] <= j]
        before = [w for w in life_today if w["d"] == d and w["k"] < j]
        text = f"   1.er sabio vigente antes: {yes(w1 is not None)}"
        if w1 is not None:
            k = w1["k"]
            m = measures.get((k, d)) or {}
            text += (f" ({col(T[k])}: máximo {H[k]:g}, mínimo {L[k]:g}; su orden stop"
                     f" {'llenada en ' + col(T[w1['filled']]) if w1['filled'] is not None else 'sin llenar'};"
                     f" angulación contra los labios {m.get('ang', float('nan')):.1f}°)")
        elif before:
            text += f" (el último del mismo lado fue el {col(T[before[-1]['k']])}, {j - before[-1]['k']} velas antes, y ya no valía)"
        text += f" · 2.º sabio después de él: {yes(a1)}" + (f" ({', '.join(col(T[x]) for x in a1)})" if a1 else "")
        print(text)

    # El caso 1 en su ventana: los 3.er sabios de los dos lados, los fractales y los trades de la corrida
    j56 = case_wf[56][0]
    print("\nEl caso 1 en la ventana de su imagen (los 3.er sabios que dibuja el indicador y los trades de la corrida):")
    trades_at = {trades["WF"][n]["signal"]: n for n in trades["WF"]}
    for j in range(j56 - 12, j56 + 7):
        tags = []
        for f in S["fractals"]:
            if f["index"] == j:
                tags.append(f"fractal {'alto' if f['dir'] > 0 else 'bajo'} {f['price']:g}")
        for (hj, d, lvl, fi) in third_today:
            if hj == j:
                tags.append(f"3 {'verde (largo)' if d > 0 else 'rojo (corto)'}: pasa el fractal {lvl:g} de {col(T[fi])}")
        if T[j] in trades_at:
            tr = trades["WF"][trades_at[T[j]]]
            tags.append(f"TRADE {trades_at[T[j]]} {side_text(tr['dir'])}, sale {col(tr['exit_t'])} ({tr['reason']})")
        print(f"  {col(T[j])}  máx {H[j]:8.1f} mín {L[j]:8.1f} cierre {C[j]:8.1f} | dientes {S['teeth'][j]:8.1f} estado {S['state'][j]:+d} | {'; '.join(tags)}")

    near = [w for w in life_today if j56 - 60 <= w["k"] < j56 + 7]
    print("  1.er sabios de los dos lados en las 60 velas anteriores: " +
          ("; ".join(f"{col(T[w['k']])} {side_text(w['d'])}" for w in near) if near else "ninguno"))
    for jj in (j56 - 8, j56 + 6):
        ok = wd_ok(life_today, jj, 1, "vigente") is not None
        loose = wd_ok(life_today, jj, 1, "vigente", max_age=None, opp_active=True)
        print(f"  el largo de {col(T[jj])}, ¿con un 1.er sabio largo vigente antes? {yes(ok)}; sin tope de velas y con los"
              f" contrarios que no se activaron: {yes(loose is not None)}" + (f" (el de {col(T[loose['k']])})" if loose else ""))

    print("\nPropuestas (casos 56 · 83 · 219 · 274):")

    def report_wf(name, kept):
        kept = set(kept)
        cases = " · ".join(yes(case_wf[n] in kept) for n in CASES["WF"])
        print(f"  {name:<74} {len(kept):>4,} de {len(mine3):,} ({len(kept) / len(mine3):.0%}) · casos {cases}")
        return kept

    report_wf("hoy", mine3)

    def after_wd_wa(j, d, life, mode, opp_active=False):
        w = wd_ok(life, j, d, mode, opp_active=opp_active)
        if w is None:
            return False
        return any(x["wise"] == 2 and x["dir"] == d and w["k"] < x["index"] <= j for x in wise_list)

    report_wf("tras un 1.er sabio vigente y un 2.º sabio del mismo lado después de él",
              [(j, d) for (j, d) in mine3 if after_wd_wa(j, d, life_today, "vigente")])
    report_wf("igual, y un 1.er sabio contrario lo anula solo si su orden se llena",
              [(j, d) for (j, d) in mine3 if after_wd_wa(j, d, life_today, "vigente", True)])
    report_wf("igual, con el 1.er sabio activado (su orden stop llenada)",
              [(j, d) for (j, d) in mine3 if after_wd_wa(j, d, life_today, "activado")])
    report_wf("igual, con el 1.er sabio de la angulación nueva (≥ 20°) activado",
              [(j, d) for (j, d) in mine3 if after_wd_wa(j, d, life_new, "activado")])
    report_wf("solo tras un 1.er sabio vigente (sin pedir el 2.º)",
              [(j, d) for (j, d) in mine3 if wd_ok(life_today, j, d, "vigente") is not None])
    close = [(j, d) for (j, d, _, _) in thirds(cfg, "cierre") if j >= lead]
    report_wf("(otra regla) la vela cierra más allá del fractal, no solo su mecha", close)
    print(f"    de hoy siguen {len(set(close) & set(mine3)):,}; nuevas {len(set(close) - set(mine3)):,}"
          " (el cierre más allá llega en otra vela, o el fractal no se consumió con una mecha)")
    report_wf("las dos: la vela cierra más allá, tras un 1.er sabio vigente y un 2.º después",
              [(j, d) for (j, d) in close if after_wd_wa(j, d, life_today, "vigente")])
    report_wf("(otra regla) el fractal más allá de las tres líneas, no solo de los dientes",
              [(j, d) for (j, d, _, _) in thirds(cfg, "mecha", "boca") if j >= lead])
    report_wf("(otra regla) el Alligator despierto a favor en la vela que lo pasa",
              [(j, d) for (j, d, _, _) in thirds(cfg, "mecha", "despierto") if j >= lead])

    wick_back = sum(1 for (j, d) in mine3 if (C[j] - by_bar[(j, d)][0]) * d <= 0)
    print(f"\nDe las {len(mine3):,} rupturas de hoy, {wick_back:,} ({wick_back / len(mine3):.0%}) pasan el fractal solo con la mecha y"
          " cierran de vuelta: a mercado, la entrada queda del otro lado del fractal.")
    gray = 0
    for (j, d) in mine3:
        lvl, fi = by_bar[(j, d)]
        known = next(f["known"] for f in S["fractals"] if f["index"] == fi and f["dir"] == d)
        tk = S["teeth"][known]
        if not fin(tk) or not (lvl > tk if d > 0 else lvl < tk):
            gray += 1
    print(f"El indicador Fractales pinta en gris («dentro de la boca») los fractales del lado equivocado de los dientes en la vela en"
          f" que se saben; el 3.er sabio mira los dientes en la vela que lo pasa. Rupturas de hoy con su fractal en gris: {gray:,}.")
    print(f"\nListo en {time.time() - started:.0f} s.")


if __name__ == "__main__":
    main()
