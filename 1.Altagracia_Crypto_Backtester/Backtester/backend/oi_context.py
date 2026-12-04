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
    # Con ventanas de numpy (04/12): la vuelta vela por vela tardaba 7.6 s en 48,000 velas de 5m, y el armado de una
    # estrategia la repite con cada vela nueva. Misma regla; tests/test_oi_context.py la compara con la página
    win = np.lib.stride_tricks.sliding_window_view
    has_real = np.isfinite(real)
    real0 = np.where(has_real, real, 0.0)

    def window_delta(width):
        """Por vela i (desde width-1): la suma del delta de las `width` velas que terminan en i, la suma de su tamaño
        sin la última, y el de la última: el real si todas lo tienen, si no el estimado de todas."""
        complete = win(has_real, width).all(axis=1)
        sums = np.where(complete, win(real0, width).sum(axis=1), win(est, width).sum(axis=1))
        sizes = np.where(complete, np.abs(win(real0, width))[:, :-1].sum(axis=1), np.abs(win(est, width))[:, :-1].sum(axis=1))
        last = np.where(complete, real0[width - 1:], est[width - 1:])
        pad = np.full(width - 1, np.nan)
        return np.r_[pad, sums], np.r_[pad, sizes], np.r_[pad, last]

    # Respaldo
    start = max(W, 2 * VB - 1)
    if n > start:
        idx = np.arange(start, n)
        ois = win(oi, W + 1)[idx - W]                     # oi[i-W..i]
        finite = np.isfinite(ois).all(axis=1) & (ois[:, 0] != 0)
        with np.errstate(invalid="ignore", divide="ignore"):
            pct = (ois[:, -1] - ois[:, 0]) / np.where(ois[:, 0] != 0, ois[:, 0], 1.0) * 100
            k = np.arange(W) - (W - 1) / 2
            tail = ois[:, 1:]
            slope = ((tail - tail.mean(axis=1, keepdims=True)) * k).sum(axis=1) / (k * k).sum()
        oi_up = finite & (slope > 0) & (pct > cfg["oiRisePct"])
        dsum = window_delta(W)[0][idx]
        move = c[idx] - c[idx - W]
        delta_ok = (dsum != 0) & (move != 0) & (np.sign(dsum) == np.sign(move))
        means = win(v, VB).mean(axis=1)                    # media de v[j-VB+1..j] en means[j-VB+1]
        recent, before = means[idx - VB + 1], means[idx - 2 * VB + 1]
        vol_ok = (before > 0) & (recent > before * cfg["volRise"])
        backed = oi_up & delta_ok
        side = np.sign(dsum).astype(int)
        strong = backed & (vol_ok | (not cfg["requireVolume"]))
        state[idx] = np.where(strong, side, 0)
        weak[idx] = np.where(backed & ~strong, side, 0)

    # Liquidación candidata
    if n > R + 1:
        idx = np.arange(R + 1, n)
        doi = oi[idx] - oi[idx - 1]
        step = np.r_[np.nan, np.abs(np.diff(oi))]           # |oi[t] - oi[t-1]|, NaN si falta alguno
        ok_step = np.isfinite(step)
        counts = win(ok_step, R).sum(axis=1)[idx - R]       # t = i-R..i-1
        totals = win(np.where(ok_step, step, 0.0), R).sum(axis=1)[idx - R]
        ref_doi = np.where(counts >= R / 2, totals / np.maximum(counts, 1), 0.0)
        _, sizes, last = window_delta(R + 1)
        ref_delta = sizes[idx] / R
        delta = last[idx]
        ref_vol = win(v, R).mean(axis=1)[idx - R]
        with np.errstate(invalid="ignore"):
            hit = (np.isfinite(doi) & (doi < 0) & (ref_doi > 0) & (-doi >= cfg["liqOiX"] * ref_doi) & (v[idx] >= cfg["liqVolX"] * ref_vol)
                   & (ref_delta > 0) & (np.abs(delta) >= cfg["liqDeltaX"] * ref_delta))
        for i, d in zip(idx[hit], delta[hit]):
            shorts = d > 0
            liq[i] = -1 if shorts else 1
            swings[int(i)] = _swept_swing(h, l, int(i), "high" if shorts else "low", cfg)
    return {"state": state, "weak": weak, "liq": liq, "swings": swings}
