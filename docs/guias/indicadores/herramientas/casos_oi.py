"""
Casos y medición de la guía de Interés abierto (04/12/2026).

    python -B docs/guias/indicadores/herramientas/casos_oi.py [salida.json]

Lee las velas de BTC del caché de App 1 (backend/backtesting_cache) y el OI de 5 minutos de OrderFlowData/oi, con la
misma regla del panel: el OI de cada vela es el del inicio de la vela (o el último conocido antes), y el cambio por vela
es el de una vela a la siguiente.

1. Casos: en 1h, ventanas de 24 velas que terminan a medianoche de Colombia (así la simulación manual, iniciada ese
   día, las tiene a la vista). Para cada cuadrante de precio y OI, las ventanas más marcadas; y las velas de 1h con la
   mayor caída del OI (purgas).
2. Medición descriptiva en 4h (2021-2026): después de un día (6 velas) en cada cuadrante, qué hizo el precio las 6
   velas siguientes, en ATR de 14. Sin costos ni entradas: solo describe.
"""
import csv
import datetime as dt
import gzip
import json
import math
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[4]
CACHE = ROOT / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend" / "backtesting_cache" / "BTCUSDT_backtesting_data.json.gz"
OI_CSV = Path(os.environ.get("ORDERFLOW_OI", r"C:\Users\inven\OrderFlowData\oi")) / "BTCUSDT_5min.csv"
COL = dt.timezone(dt.timedelta(hours=-5))
HOUR = 3600_000


def load_oi():
    rows = []
    with open(OI_CSV, newline="") as f:
        for r in csv.DictReader(f):
            rows.append((int(r["timestamp_ms"]), float(r["open_interest"])))
    rows.sort()
    t = np.array([r[0] for r in rows], dtype=np.int64)
    v = np.array([r[1] for r in rows])
    return t, v


def oi_at(times, values, stamps):
    """Como findClosestOI del panel: el dato exacto o el último antes (forward fill)."""
    k = np.searchsorted(times, stamps, side="right") - 1
    out = np.where(k >= 0, values[np.clip(k, 0, None)], np.nan)
    return out


def candles(tf):
    data = json.load(gzip.open(CACHE))["timeframes"][tf]["main"]
    ts = np.array([c["timestamp"] for c in data], dtype=np.int64)
    o, h, l, c, vol = (np.array([x[k] for x in data], dtype=float) for k in ("open", "high", "low", "close", "volume"))
    return ts, o, h, l, c, vol


def atr(h, l, c, n=14):
    prev = np.r_[c[0], c[:-1]]
    tr = np.maximum(h - l, np.maximum(abs(h - prev), abs(l - prev)))
    out = np.full(len(tr), np.nan)
    a = tr[:n].mean()
    out[n - 1] = a
    for i in range(n, len(tr)):
        a = (a * (n - 1) + tr[i]) / n
        out[i] = a
    return out


def col(ms):
    return dt.datetime.fromtimestamp(ms / 1000, COL).strftime("%Y-%m-%d %H:%M")


def main():
    out_path = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    oit, oiv = load_oi()
    result = {"oi_desde": col(int(oit[0])), "oi_hasta": col(int(oit[-1]))}

    # 1. Casos en 1h
    ts, o, h, l, c, vol = candles("1h")
    oi = oi_at(oit, oiv, ts)
    ok = np.isfinite(oi) & (ts >= oit[0])
    W = 24
    windows = []
    for end in range(W, len(ts)):
        # La ventana termina al cierre de la vela end-1; end empieza a medianoche de Colombia
        if dt.datetime.fromtimestamp(ts[end] / 1000, COL).hour != 0 or not ok[end - W:end + 1].all():
            continue
        dp = (c[end - 1] / o[end - W] - 1) * 100
        doi = (oi[end] / oi[end - W] - 1) * 100
        windows.append({"fecha": dt.datetime.fromtimestamp(ts[end] / 1000, COL).strftime("%Y-%m-%d"),
                        "desde": col(int(ts[end - W])), "precio_pct": round(dp, 2), "oi_pct": round(doi, 2)})
    quad = {
        "precio_sube_oi_sube": lambda w: w["precio_pct"] > 0 and w["oi_pct"] > 0,
        "precio_sube_oi_baja": lambda w: w["precio_pct"] > 0 and w["oi_pct"] < 0,
        "precio_baja_oi_sube": lambda w: w["precio_pct"] < 0 and w["oi_pct"] > 0,
        "precio_baja_oi_baja": lambda w: w["precio_pct"] < 0 and w["oi_pct"] < 0,
    }
    recent = [w for w in windows if w["fecha"] >= "2025-01-01"]
    result["casos_1h"] = {}
    for name, test in quad.items():
        # Lo más marcado: los dos cambios grandes a la vez (el menor de los dos en valor absoluto)
        cands = sorted((w for w in recent if test(w)), key=lambda w: -min(abs(w["precio_pct"]), abs(w["oi_pct"]) * 1.5))
        result["casos_1h"][name] = cands[:8]

    d_oi = np.r_[np.nan, np.diff(oi)]
    d_pct = d_oi / np.r_[np.nan, oi[:-1]] * 100
    order = np.argsort(np.nan_to_num(d_pct, nan=0))
    purgas = []
    for k in order[:40]:
        if ts[k] < 1735689600000:  # desde 2025
            continue
        purgas.append({"vela": col(int(ts[k])), "oi_pct": round(float(d_pct[k]), 2),
                       "precio_pct": round((c[k] / o[k] - 1) * 100, 2)})
    result["purgas_1h"] = purgas[:12]
    result["saltos_1h"] = [{"vela": col(int(ts[k])), "oi_pct": round(float(d_pct[k]), 2),
                            "precio_pct": round((c[k] / o[k] - 1) * 100, 2)}
                           for k in order[::-1][:60] if ts[k] >= 1735689600000 and np.isfinite(d_pct[k])][:12]

    # 2. Medición descriptiva en 4h
    ts4, o4, h4, l4, c4, v4 = candles("4h")
    oi4 = oi_at(oit, oiv, ts4)
    a4 = atr(h4, l4, c4)
    N = 6
    rows = []
    for k in range(N, len(ts4) - N):
        if ts4[k - N] < oit[0] or not np.isfinite(a4[k]) or not np.isfinite(oi4[k - N]) or not np.isfinite(oi4[k + 1]):
            continue
        # Lo conocido al cierre de la vela k: precio de las N velas y OI del inicio de k-N+1 al inicio de k+1
        dp = c4[k] - c4[k - N]
        doi = oi4[k + 1] - oi4[k - N + 1]
        fwd = (c4[k + N] - c4[k]) / a4[k]
        rows.append((ts4[k], dp, doi, fwd))
    rows = np.array(rows)
    phase = {"2021-2023": rows[:, 0] < 1704067200000, "2024-2026": rows[:, 0] >= 1704067200000}
    table = []
    for name, sel in (("Precio sube, OI sube", (rows[:, 1] > 0) & (rows[:, 2] > 0)),
                      ("Precio sube, OI baja", (rows[:, 1] > 0) & (rows[:, 2] < 0)),
                      ("Precio baja, OI sube", (rows[:, 1] < 0) & (rows[:, 2] > 0)),
                      ("Precio baja, OI baja", (rows[:, 1] < 0) & (rows[:, 2] < 0)),
                      ("Todas", np.ones(len(rows), dtype=bool))):
        entry = {"cuadrante": name}
        for pname, psel in phase.items():
            f = rows[sel & psel, 3]
            # Lo que siguió en la misma dirección del día anterior (continúa), en ATR
            same = np.sign(rows[sel & psel, 1]) * f
            # Margen de la media (95 %): las ventanas de 6 velas se pisan, así que se cuenta una de cada 6 como independiente
            margin = 1.96 * float(f.std()) / math.sqrt(max(1, len(f) / N))
            entry[pname] = {"n": int(len(f)), "media_atr": round(float(f.mean()), 3), "margen_atr": round(margin, 3),
                            "sigue_atr": round(float(same.mean()), 3), "sube_pct": round(float((f > 0).mean() * 100), 1)}
        table.append(entry)
    result["medicion_4h"] = table
    result["medicion_4h_nota"] = (f"BTC 4h, {col(int(rows[0, 0]))} a {col(int(rows[-1, 0]))}: el precio y el OI de las "
                                  f"últimas {N} velas al cierre de cada vela, y el precio de las {N} siguientes en ATR de 14.")

    text = json.dumps(result, ensure_ascii=False, indent=1)
    if out_path:
        out_path.write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
