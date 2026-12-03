# Pruebas sin conexion de los indicadores testigo del journal (watch_measures.py, 02/12/2026): cada bloque con velas
# armadas a mano, que todo se lea desde el lado del trade (el corto da el signo contrario), que lo posterior a la hora
# pedida no cambie nada, y las fuentes que no son velas (Elementos OF, liquidaciones, Hyperliquid y funding) con datos
# falsos en una carpeta temporal. Nada sale a la red.
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\watch_measures_checks.py
import json
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend"))

import numpy as np  # noqa: E402

import hl_recorder  # noqa: E402
import watch_measures as wm  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


rng = np.random.default_rng(7)
START = 1_790_000_000_000 // 14_400_000 * 14_400_000


def make_frame(tag, n, drift=0.0, back=0):
    step = wm.STEP[tag]
    ts = START + (np.arange(n, dtype=np.int64) - back) * step
    close = 1000 + np.cumsum(rng.normal(drift, 1, n))
    open_ = np.r_[close[0], close[:-1]]
    return {"ts": ts, "open": open_, "high": np.maximum(open_, close) + 2, "low": np.minimum(open_, close) - 2,
            "close": close, "volume": 50 + rng.random(n) * 20}


frames = {"15m": make_frame("15m", 3000, 0.3), "1h": make_frame("1h", 1200, 1.0, 400), "4h": make_frame("4h", 600, 2.0, 400)}
at = int(START + 2500 * wm.STEP["15m"] + 60_000)          # un minuto dentro de la vela 2500 de 15m
TMP = Path(tempfile.mkdtemp(prefix="suite_watch_"))
try:
    long_ = wm.compute(frames, at, 1)
    short = wm.compute(frames, at, -1)
    keys = [k for k, _, g in wm.CATALOG if g in ("ema", "vwap", "vpa", "reg")]
    check("de las velas salen la EMA, la VWAP, el Lector VPA y el regimen", all(long_.get(k) is not None for k in keys),
          str({k: long_.get(k) for k in keys if long_.get(k) is None}))
    check("con una subida, el precio queda sobre sus EMA: a favor de un largo",
          long_["w_ema20_4h"] > 0 and long_["w_ema200_1h"] > 0 and long_["w_ema50_slope_4h"] > 0)
    check("un corto lee lo mismo con el signo contrario",
          all(short[k] == -long_[k] for k in keys if k != "w_reg_vol_4h") and short["w_reg_vol_4h"] == long_["w_reg_vol_4h"])
    k15 = wm.last_closed(frames["15m"], "15m", at)
    check("la ultima vela usada es la que cerro antes de la hora pedida", k15 == 2499
          and frames["15m"]["ts"][k15] + wm.STEP["15m"] <= at < frames["15m"]["ts"][k15 + 1] + wm.STEP["15m"])
    cut = {t: {c: v[:wm.last_closed(f, t, at) + 1] for c, v in f.items()} for t, f in frames.items()}
    check("sin futuro: con solo las velas cerradas hasta entonces da lo mismo", wm.compute(cut, at, 1) == long_)
    later = {t: {**f, "close": f["close"].copy()} for t, f in frames.items()}
    for t, f in later.items():
        f["close"][wm.last_closed(f, t, at) + 1:] += 500       # lo que viene despues, muy distinto
    check("y cambiar lo posterior no cambia nada", wm.compute(later, at, 1) == long_)
    btc = {"1h": make_frame("1h", 1200, -1.0, 400), "4h": make_frame("4h", 600, -2.0, 400)}
    with_btc = wm.compute(frames, at, 1, btc)
    check("BTC a favor del trade: con BTC bajando, un largo lo tiene en contra",
          with_btc["w_btc_chg_24h"] < 0 and with_btc["w_btc_ema50_4h"] < 0 and wm.compute(frames, at, -1, btc)["w_btc_chg_24h"] > 0)
    check("sin BTC al lado (una operacion en BTC) esas quedan fuera", "w_btc_chg_4h" not in long_)
    check("el catalogo tiene sus grupos «Testigos · …» y claves unicas",
          len({c["key"] for c in wm.catalog()}) == len(wm.CATALOG) and all(c["group"].startswith("Testigos") for c in wm.catalog()))

    # --- Elementos OF: solo las ultimas velas cerradas, y lo conocido hasta la hora ---
    step = wm.STEP["15m"]
    end = at // step * step
    calls = []

    def fake_detect(symbol, tf, start, stop, known, **kw):
        calls.append((start, stop, known))
        return {"bars": [1], "events": [
            {"t": end - step, "dir": 1, "known": end}, {"t": end - 2 * step, "dir": 1, "known": end - step},
            {"t": end - 90 * step, "dir": -1, "known": end - 89 * step},     # hace 22.5 horas: cuenta
            {"t": end - 97 * step, "dir": 1, "known": end - 96 * step},         # fuera de las 24 horas
            {"t": end - step, "dir": -1, "known": at + 60_000}]}             # se conoce despues: no cuenta
    real_detect = wm.of_elements.detect
    wm.of_elements.detect = fake_detect
    try:
        of = wm.of_block("BTCUSDT", at, 1)
        of_short = wm.of_block("BTCUSDT", at, -1)
    finally:
        wm.of_elements.detect = real_detect
    check("Elementos OF: a favor y en contra en las ultimas 24 horas, sin lo conocido despues",
          of == {"w_of_favor_24h": 2, "w_of_contra_24h": 1} and of_short == {"w_of_favor_24h": 1, "w_of_contra_24h": 2}, str(of))
    check("y se piden solo hasta la hora de la decision", calls and all(k == at and s2 < end for _, s2, k in calls))

    # --- liquidaciones: una sola fuente por dia, por delante y por detras ---
    day = at // 86_400_000 * 86_400_000
    cells = [[day + 1000, 0, 0, 1010, 1012, 2e6, 1e6, 0], [day + 2000, 0, 0, 990, 992, 3e6, 0, 0],
             [day + 3000, 0, 0, 1011, 1011, 9e6, 9e6, 1],                       # otra fuente el mismo dia: no cuenta
             [day - 86_400_000, 0, 0, 1100, 1102, 5e6, 5e6, 1],                 # a mas de 3 %: no cuenta
             [day - 86_400_000, 0, 0, 995, 996, 4e6, 0, 1]]                     # otro dia, su unica fuente
    real_window = wm.liq_store.window
    asked = []
    wm.liq_store.window = lambda symbol, start, stop, known_until=None: (asked.append(known_until), {"cells": cells})[1]
    try:
        liq = wm.liq_block("BTCUSDT", at, 1, 1000.0)
        liq_short = wm.liq_block("BTCUSDT", at, -1, 1000.0)
    finally:
        wm.liq_store.window = real_window
    check("liquidaciones: por delante y por detras, una fuente por dia, a menos de 3 %",
          liq == {"w_liq_ahead": 3.0, "w_liq_behind": 7.0} and liq_short == {"w_liq_ahead": 7.0, "w_liq_behind": 3.0}, str(liq))
    check("y solo las conocidas hasta la decision", asked and all(k == at for k in asked))

    # --- Hyperliquid: la ultima vuelta antes de la hora, y su funding ---
    base = hl_recorder.root(TMP)
    (base / "positions").mkdir(parents=True)
    (base / "ctx").mkdir(parents=True)
    d = hl_recorder.day_of(at)
    rows = [{"t": at - 20 * 60_000, "positions": [["w1", "BTC", 1.0, 990, 960, 5, 2e6], ["w2", "BTC", -1.0, 1010, 1030, 5, 3e6],
                                                  ["w3", "ETH", -1.0, 10, 1020, 5, 9e6]]},
            {"t": at + 60_000, "positions": [["w9", "BTC", -1.0, 1000, 1001, 5, 50e6]]}]          # despues: no cuenta
    (base / "positions" / f"{d}.jsonl").write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
    ctx = [{"t": at - 60_000, "coins": {"BTC": {"funding": 0.00002}}}, {"t": at + 60_000, "coins": {"BTC": {"funding": -0.01}}}]
    (base / "ctx" / f"{d}.jsonl").write_text("\n".join(json.dumps(r) for r in ctx) + "\n", encoding="utf-8")
    hl = wm.hl_block(TMP, "BTCUSDT", at, 1, 1000.0)
    check("Hyperliquid: por delante de un largo, los cortos que se liquidan arriba; detras, los largos",
          hl.get("w_hl_ahead") == 3.0 and hl.get("w_hl_behind") == 2.0, str(hl))
    check("su funding a favor: un largo paga si es positivo", hl.get("w_hl_funding") == -0.2, str(hl))
    check("una vuelta vieja no cuenta", "w_hl_ahead" not in wm.hl_block(TMP, "BTCUSDT", at + 3 * 3_600_000, 1, 1000.0))

    # --- Hyperliquid sin leer los dias enteros (03/12): la misma vuelta que read_rows, con PC y nube juntos ---
    import random
    rnd = random.Random(11)
    for kind in ("positions", "ctx"):
        for base in (hl_recorder.root(TMP), hl_recorder.cloud_root(TMP)):
            for day_off in (0, 1):
                day = hl_recorder.day_of(at - day_off * 86_400_000)
                folder = base / kind
                folder.mkdir(parents=True, exist_ok=True)
                with open(folder / f"{day}.jsonl", "a", encoding="utf-8") as fh:
                    for _ in range(25):
                        t0 = at - day_off * 86_400_000 - rnd.randint(0, 80_000_000)
                        fh.write(json.dumps({"t": t0, "coins": {}, "positions": []}) + "\n")
                    fh.write('{"t": 123, "corta')                                              # una linea a medias
    worst = 0
    for _ in range(200):
        when = at - rnd.randint(-3_600_000, 2 * 86_400_000)
        days = [hl_recorder.day_of(when - 86_400_000), hl_recorder.day_of(when)]
        for kind in ("positions", "ctx"):
            old = [r for d in dict.fromkeys(days) for r in hl_recorder.read_rows(TMP, kind, d) if r["t"] <= when]
            got = wm.hl_last_row(TMP, kind, when, days)
            if (old[-1]["t"] if old else None) != (got["t"] if got else None):
                worst += 1
    check("Hyperliquid: leer solo la ultima linea da la misma vuelta que leer los dias enteros (400 horas al azar)", worst == 0, str(worst))

    # --- funding de Bybit ---
    hist = [{"fundingRateTimestamp": str(at - i * 28_800_000), "fundingRate": str(0.0001 * (i % 5))} for i in range(1, 60)]
    hist.append({"fundingRateTimestamp": str(at + 1000), "fundingRate": "0.5"})                         # despues: no cuenta
    fb = wm.funding_block(hist, at, 1)
    check("funding de Bybit: el ultimo cobro antes de la hora, a favor, y su percentil",
          fb["w_funding"] == -1.0 and 0 <= fb["w_funding_pct"] <= 100 and wm.funding_block(hist, at, -1)["w_funding"] == 1.0, str(fb))
    check("sin cobros, nada", wm.funding_block([], at, 1) == {})
finally:
    shutil.rmtree(TMP, ignore_errors=True)

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} de {len(results)} pasan")
sys.exit(1 if failed else 0)
