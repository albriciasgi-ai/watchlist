"""Contexto OI (04/12/2026): el cálculo del indicador del gráfico (frontend/.../indicators/oiContext.js) para la cocina.

La misma regla, vela por vela y sin futuro (tests/test_oi_context.py la compara con la de la página):

- Respaldo: en las últimas `window` velas el OI al cierre sube (pendiente positiva y el último supera al de hace
  `window` velas por `oiRisePct` %), la suma del delta va hacia el mismo lado que el precio, y el volumen medio de las
  últimas `volBars` velas supera en `volRise` veces al de las `volBars` anteriores. Sin el volumen, con
  `requireVolume`, queda «tenue».
- Liquidación candidata: el OI cae más de `liqOiX` veces su cambio medio de las `liqRef` velas anteriores, el delta pasa
  de `liqDeltaX` veces su media y el volumen de `liqVolX` veces la suya. Delta positivo: se liquidan cortos (lectura
  bajista, -1); negativo: largos (lectura alcista, +1). Con el swing que barrió, si hay: un pivote de `swingBars` velas
  confirmado antes de la vela, que nadie superó después, al que la mecha llega con `swingTolPct` % de margen.

El delta de una ventana es el real si todas sus velas lo tienen; si no, el estimado de todas (el volumen con el signo del
color de la vela, como el panel de volumen). Dónde vale la liquidación (zona de liquidaciones, iguales del SMC) lo decide
la cocina, que tiene esos datos."""
import numpy as np

DEFAULTS = {"window": 6, "oiRisePct": 0.1, "volBars": 3, "volRise": 1.05, "requireVolume": True,
            "liqRef": 20, "liqOiX": 3.0, "liqDeltaX": 2.0, "liqVolX": 2.5,
            "swingBars": 5, "swingLookback": 150, "swingTolPct": 0.15}


def estimated_delta(o, c, v):
    """El delta estimado del panel de volumen: el volumen, positivo en una vela verde y negativo en una roja."""
    return np.where(c > o, v, np.where(c < o, -v, 0.0))


def _slope(ys):
    n = len(ys)
    mx = (n - 1) / 2
    my = sum(ys) / n
    num = sum((i - mx) * (y - my) for i, y in enumerate(ys))
    den = sum((i - mx) ** 2 for i in range(n))
    return num / den if den else 0.0


def _deltas(real, est, a, b):
    """Delta de las velas a..b: el real si todas lo tienen; si no, el estimado de todas."""
    part = real[a:b + 1]
    if np.isfinite(part).all():
        return True, part
    return False, est[a:b + 1]


def _swept_swing(h, l, i, side, cfg):
    """El swing que barrió la vela i (side 'high' o 'low'), o None. Como sweptSwing de oiContext.js."""
    k = int(cfg["swingBars"])
    tol = cfg["swingTolPct"] / 100
    ext = h if side == "high" else l
    extreme = ext[i]
    best = None
    first = max(k, i - int(cfg["swingLookback"]))
    for j in range(i - k - 1, first - 1, -1):
        price = ext[j]
        window = ext[j - k:j + k + 1]
        if side == "high" and window.max() > price or side == "low" and window.min() < price:
            continue
        between = ext[j + 1:i]
        if len(between) and (between.max() > price if side == "high" else between.min() < price):
            continue
        reaches = extreme >= price * (1 - tol) if side == "high" else extreme <= price * (1 + tol)
        if not reaches:
            continue
        gap = abs(extreme - price)
        if best is None or gap < best["gap"]:
            best = {"index": j, "price": float(price), "kind": "alto" if side == "high" else "bajo", "gap": gap,
                    "swept": bool(extreme > price if side == "high" else extreme < price)}
    return best


def compute(o, h, l, c, v, oi, real_delta=None, cfg=None):
    """Por vela: state (1, -1 o 0), weak (1, -1 o 0) y liq (lado de la lectura: 1, -1 o 0), y los candidatos con su
    swing. oi: el OI al cierre de cada vela (NaN sin dato). real_delta: el delta real (NaN donde no hay), o None."""
    cfg = {**DEFAULTS, **(cfg or {})}
    o, h, l, c, v = (np.asarray(x, dtype=float) for x in (o, h, l, c, v))
    oi = np.asarray(oi, dtype=float)
    n = len(c)
    est = estimated_delta(o, c, v)
    real = np.full(n, np.nan) if real_delta is None else np.asarray(real_delta, dtype=float)
    W, VB, R = int(cfg["window"]), int(cfg["volBars"]), int(cfg["liqRef"])
    state, weak, liq = np.zeros(n, dtype=int), np.zeros(n, dtype=int), np.zeros(n, dtype=int)
    swings = {}
    for i in range(n):
        # Respaldo
        if i >= max(W, 2 * VB - 1):
            ois = oi[i - W:i + 1]
            oi_up = False
            if np.isfinite(ois).all() and ois[0] != 0:
                pct = (ois[-1] - ois[0]) / ois[0] * 100
                oi_up = _slope(list(ois[1:])) > 0 and pct > cfg["oiRisePct"]
            _, values = _deltas(real, est, i - W + 1, i)
            dsum = float(values.sum())
            move = c[i] - c[i - W]
            delta_ok = dsum != 0 and move != 0 and np.sign(dsum) == np.sign(move)
            recent, before = v[i - VB + 1:i + 1].mean(), v[i - 2 * VB + 1:i - VB + 1].mean()
            vol_ok = before > 0 and recent > before * cfg["volRise"]
            if oi_up and delta_ok:
                side = int(np.sign(dsum))
                if vol_ok or not cfg["requireVolume"]:
                    state[i] = side
                else:
                    weak[i] = side
        # Liquidación candidata
        if i >= R + 1 and np.isfinite(oi[i]) and np.isfinite(oi[i - 1]) and oi[i] - oi[i - 1] < 0:
            doi = oi[i] - oi[i - 1]
            dois = [abs(oi[t] - oi[t - 1]) for t in range(i - R, i) if np.isfinite(oi[t]) and np.isfinite(oi[t - 1])]
            _, values = _deltas(real, est, i - R, i)
            delta = values[-1]
            ref_delta = np.abs(values[:-1]).mean()
            ref_vol = v[i - R:i].mean()
            ref_doi = sum(dois) / len(dois) if len(dois) >= R / 2 else 0.0
            if (ref_doi > 0 and -doi >= cfg["liqOiX"] * ref_doi and v[i] >= cfg["liqVolX"] * ref_vol
                    and ref_delta > 0 and abs(delta) >= cfg["liqDeltaX"] * ref_delta):
                shorts = delta > 0
                liq[i] = -1 if shorts else 1
                swings[i] = _swept_swing(h, l, i, "high" if shorts else "low", cfg)
    return {"state": state, "weak": weak, "liq": liq, "swings": swings}
