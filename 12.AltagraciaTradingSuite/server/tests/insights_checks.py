# Pruebas sin conexion del seguimiento del journal (journal_insights.py, 03/12/2026): la radiografia y su veredicto,
# la simulacion de una señal y de lo que hizo el precio tras un stop, la franja del backtest, el regimen, las lecciones,
# y las rutas con un journal, una central, una semiautomatica y velas falsas. Nada sale a la red.
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\insights_checks.py
import asyncio
import shutil
import sys
import tempfile
import types
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend"))

import numpy as np  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import candles  # noqa: E402
import journal_insights as ji  # noqa: E402
import journal_measures  # noqa: E402
from journal_store import JournalStore  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


M5 = 300_000
T0 = 1_796_000_000_000 // M5 * M5


def bars(path, start=T0, step=M5):
    """Velas de 5 minutos desde una lista de (bajo, alto, cierre)."""
    return [{"timestamp": start + i * step, "open": c, "high": h, "low": lo, "close": c, "volume": 1.0, "in_progress": False}
            for i, (lo, h, c) in enumerate(path)]


# --- la radiografia ---
good = {"ctx_1h": 0.5, "ctx_4h": 0.4, "w_ema50_4h": 2.0, "vol_bias_15m": 0.2, "vol_bias_1h": 0.2, "aggr_15m": 1.0,
        "delta_15m": 0.1, "delta_4h": 0.1, "w_of_favor_24h": 30, "w_of_contra_24h": 10, "w_vpa_meter_1h": 1.0,
        "w_vpa_meter_4h": 1.0, "smc_bias_4h": 1, "w_liq_ahead": 9.0, "w_liq_behind": 1.0, "w_funding": 0.5,
        "w_btc_chg_4h": 1.0, "w_btc_ema50_4h": 2.0}
x = ji.xray(good, "ETHUSDT")
check("radiografia: 7 señales, todas a favor con medidas a favor", len(x) == 7 and all(g["tone"] == "fav" for g in x), str([g["tone"] for g in x]))
bad = {k: -v if isinstance(v, (int, float)) else v for k, v in good.items()}
bad.update(w_of_favor_24h=10, w_of_contra_24h=30, w_liq_ahead=1.0, w_liq_behind=9.0)
xb = ji.xray(bad, "ETHUSDT")
check("con todo al reves, todas en contra", all(g["tone"] == "con" for g in xb), str([g["tone"] for g in xb]))
xbtc = ji.xray(good, "BTCUSDT")
check("en BTC la señal de BTC no aplica", next(g for g in xbtc if g["key"] == "btc")["tone"] == "nod")
empty = ji.xray({}, "ETHUSDT")
check("sin medidas, todas sin dato", all(g["tone"] == "nod" for g in empty))
import journal_measures as jm  # noqa: E402
er = jm.empty_reasons({"fvg_ahead_15m": None, "smc_ob_atr_4h": None, "smc_bias_4h": 1, "smc_ob_atr_1h": None,
                       "smc_bias_1h": None, "w_btc_chg_4h": None, "delta_4h": None, "fvg_behind_1h": 0.4}, "BTCUSDT")
check("medida vacia: dice por que solo si se sabe", er == {"fvg_ahead_15m": "ningún FVG", "smc_ob_atr_4h": "ningún order block",
      "w_btc_chg_4h": "no aplica: es BTC"}, str(er))
check("BTC: no aplica solo en BTC", "w_btc_chg_4h" not in jm.empty_reasons({"w_btc_chg_4h": None}, "ETHUSDT"))
nothing = ji.xray({"w_hl_ahead": 0.0, "w_hl_behind": 0.0, "w_liq_ahead": 0.0, "w_liq_behind": 0.0}, "ETHUSDT")
liq = next(g for g in nothing if g["key"] == "liq")
check("nada liquidado cerca a ningun lado: neutral, no sin dato", liq["tone"] == "neu"
      and all(i["value"] == 0 for i in liq["items"]), str(liq))
check("cada medida trae su lugar en la escala (0 a 1)",
      all(0 <= i["pos"] <= 1 for g in x for i in g["items"] if i["pos"] is not None) and x[0]["items"][0]["pos"] == 0.75)
v = ji.verdict(x, 1.5)
check("veredicto: buena entrada, buen resultado", v["label"] == "Buena entrada, buen resultado" and v["fav"] == 7 and v["con"] == 0)
check("veredicto: entrada floja, salio mal", ji.verdict(xb, -1.0)["label"] == "Entrada floja, salió mal")
check("veredicto de un trade abierto: sin resultado", ji.verdict(x, None)["tone"] == "neu")
check("la salida: capturo parte de lo posible", "Capturó 1.00 R de 2.00 R" in ji.exit_line(1.0, 2.0))
check("la salida: llego a +1R y perdio", "Llegó a +1.40 R" in ji.exit_line(-1.1, 1.4))
check("la salida: nunca fue a favor", "nunca fue a favor" in ji.exit_line(-1.0, 0.2).lower())
check("la salida: salio en lo mejor", "Salió en lo mejor" in ji.exit_line(2.76, 2.51))

# --- simular una señal ---
up = bars([(100, 101, 100.5), (100.2, 103, 102.8), (102, 104.5, 104)])
s = ji.simulate(1, 100.0, 98.0, 104.0, up, T0, ji.SIGNAL_HORIZON)
check("simular: el largo toca el objetivo en la 3.ª vela", s["result"] == "objetivo" and s["r"] == 2.0 and s["final"], str(s))
both = bars([(97.5, 104.5, 100)])
check("una vela que toca los dos cuenta el stop", ji.simulate(1, 100.0, 98.0, 104.0, both, T0, ji.SIGNAL_HORIZON)["result"] == "stop")
short = bars([(99, 100.5, 100), (101, 102.2, 102)])
check("el corto toca su stop", ji.simulate(-1, 100.0, 102.0, 96.0, short, T0, ji.SIGNAL_HORIZON)["r"] == -1.0)
flat = bars([(99.5, 100.5, 100.2)] * 3)
o = ji.simulate(1, 100.0, 98.0, 104.0, flat, T0, ji.SIGNAL_HORIZON)
check("sin tocar nada y sin llegar a los 2 dias: abierta, no final", not o["final"] and o["result"] == "abierta")
long_flat = bars([(99.5, 100.5, 100.4)] * 600)
o2 = ji.simulate(1, 100.0, 98.0, 104.0, long_flat, T0, ji.SIGNAL_HORIZON)
check("a los 2 dias se cierra en el ultimo cierre", o2["final"] and o2["result"] == "a 2 días" and o2["r"] == 0.2, str(o2))
early = bars([(90, 110, 100)], start=T0 - 2 * M5)
check("lo anterior a la señal no cuenta", ji.simulate(1, 100.0, 98.0, 104.0, early + flat[1:], T0, ji.SIGNAL_HORIZON)["result"] == "abierta")
check("la comision en R", abs(ji.fee_r(100.0, 98.0) - 0.055) < 1e-9)

# --- lo que hizo el precio tras un stop ---
swept = bars([(97.6, 98.2, 98.0), (98, 100, 99.5), (99.5, 104.2, 104)])
st = ji.stop_outcome(1, 100.0, 98.0, 104.0, swept, T0)
check("barrido: tras el stop fue al objetivo", st["result"] == "objetivo" and st["final"] and st["beyond_r"] == 0.2, str(st))
worked = bars([(97, 98, 97.2), (95.5, 97, 96)])
st2 = ji.stop_outcome(1, 100.0, 98.0, 104.0, worked, T0)
check("bien cortado: siguio en contra 1R mas", st2["result"] == "en contra" and st2["beyond_r"] == 1.25, str(st2))
st3 = ji.stop_outcome(1, 100.0, 98.0, 104.0, bars([(98, 99, 98.5)] * 3), T0)
check("de lado y sin llegar a las 12 h: no final", not st3["final"])

# --- la franja del backtest ---
band = ji.fan([1.0, -1.0, 2.0, -1.0] * 10, 20)
check("franja: empieza en 0 y el 5 % bajo el 95 %", band["p5"][0] == 0 and all(a <= b for a, b in zip(band["p5"], band["p95"])) and len(band["p50"]) == 21)
check("un vivo muy malo cae bajo el 5 %", ji.place(band, -12.0, 12, [1.0, -1.0, 2.0, -1.0] * 10) < 5)
check("un vivo normal cae en el medio", 20 < ji.place(band, 3.0, 12, [1.0, -1.0, 2.0, -1.0] * 10) < 80)

# --- el regimen ---
check("regimen en palabras", ji.regime_name(1, 0) == "Tendencia a favor · volatilidad baja" and ji.regime_name(-1, 1).startswith("Tendencia en contra"))
check("sin dato, sin regimen", ji.regime_name(None, 1) is None and len(ji.REGIMES) == 6)

# --- las lecciones ---
try:
    ji.clean_lesson({"text": "x", "group": "trend", "when": "con"})
    check("leccion corta: rechazada", False)
except ValueError:
    check("leccion corta: rechazada", True)
try:
    ji.clean_lesson({"text": "no cortos con 4h a favor", "group": "nada", "when": "con"})
    check("leccion con una señal que no existe: rechazada", False)
except ValueError:
    check("leccion con una señal que no existe: rechazada", True)
ok = ji.clean_lesson({"text": "No entrar con la tendencia en contra", "group": "trend", "when": "con", "strategy": "central:T08 VPA"})
check("leccion valida", ok["group"] == "trend" and ok["strategy"] == "central:T08 VPA")
check("la leccion deja pasar segun el tono", ji.lesson_skips(ok, {"trend": "con"}) and not ji.lesson_skips(ok, {"trend": "fav"}))
check("la clave de la estrategia de una señal es la de su trade", ji.strategy_key({"name": "T08 VPA", "v": 3}) == "central:T08 VPA")

# --- el nombre de los bloques ---
fake_central = types.SimpleNamespace(store=types.SimpleNamespace(version=lambda sid, v: ({}, {"doc": {
    "context": [{"uid": "c1", "label": "EMA 200 a favor"}], "steps": [{"blocks": [{"uid": "b1", "label": "Ruptura de caja"}]}]}})))
labels = ji.block_labels(fake_central, "t04", 1)
check("el nombre de cada bloque, con su capa", labels.get("c1") == "Contexto: EMA 200 a favor" and labels.get("b1") == "Paso 1: Ruptura de caja", str(labels))

# --- las rutas, con todo falso ---
TMP = Path(tempfile.mkdtemp(prefix="insights_checks_"))
try:
    store = JournalStore(TMP / "journal")
    now = T0 + 3 * 86_400_000
    closed_loser = {"trade_id": "BTCUSDT-Sell-1", "symbol": "BTCUSDT", "side": "Sell", "status": "closed", "entry": 100.0,
                    "initial_stop_loss": 102.0, "initial_take_profit": 96.0, "opened_at": T0 - 3_600_000, "closed_at": T0,
                    "pnl": -10.0, "closed_qty": 5, "closes": [{"qty": 5, "price": 102.0}], "origin": "CENTRAL", "pattern": "T08 VPA v1",
                    "open_order_id": "ord-1"}
    closed_winner = {**closed_loser, "trade_id": "ETHUSDT-Buy-2", "symbol": "ETHUSDT", "side": "Buy", "entry": 50.0,
                     "initial_stop_loss": 49.0, "initial_take_profit": 52.0, "pnl": 10.0, "closes": [{"qty": 5, "price": 52.0}],
                     "origin": "MANUAL", "pattern": "MANUAL_LIMIT", "open_order_id": None}
    trades = [closed_loser, closed_winner]

    async def fake_trades(days):
        return trades

    measures = {"BTCUSDT-Sell-1": {"available": True, "complete": True, "version": journal_measures.MEASURES_VERSION,
                                    "decision": good, "best_r": 0.3, "worst_r": -1.2},
                "ETHUSDT-Buy-2": {"available": True, "complete": True, "version": journal_measures.MEASURES_VERSION,
                                  "decision": bad, "best_r": 2.4, "worst_r": -0.2}}
    for k, m in measures.items():
        store.measures_put(k, m)

    async def fake_measures_for(t):
        return measures[t["trade_id"]]

    async def fake_by_id(tid):
        return next(t for t in trades if t["trade_id"] == tid)

    jr = types.SimpleNamespace(helpers={"trades": fake_trades, "measures_for": fake_measures_for, "trade_by_id": fake_by_id})
    signal = {"key": "t08|1|BTCUSDT|15m|1|-1", "arm": "a1", "strategy": "t08", "name": "T08 VPA", "v": 1, "symbol": "BTCUSDT",
              "tf": "15m", "side": -1, "t": T0 - 900_000, "known_at": T0, "close": 100.0, "high": 100.5, "low": 99.5, "atr": 1.0,
              "zone": None, "swing": None, "market": "crypto", "both": False,
              "actions": [{"key": "t08|1|BTCUSDT|15m|1|-1", "kind": "auto", "status": "skipped", "why": "tope de 5 ordenes por dia"}],
              "reading": {"state": {"blocks": {"b1": 0, "b2": 5}}}}
    sent = {**signal, "key": "t08|1|BTCUSDT|15m|2|-1", "known_at": T0 + M5,
            "actions": [{"kind": "auto", "status": "sent", "order_id": "ord-1", "price": 100.2, "stop": 102.0, "target": 96.6}]}
    central = types.SimpleNamespace(history=lambda since: [signal, sent], store=fake_central.store)
    auto = types.SimpleNamespace(tickets={}, exit_of=lambda sid, v: {"stop": "atr", "atr": 2.0, "buf": 0.1, "target": 2.0})
    down = bars([(99.6, 100.3, 99.8), (98.5, 99.9, 98.7), (95.5, 98.8, 96.0)] + [(95, 96, 95.5)] * 600)

    async def fake_range(symbol, interval, start, end):
        return [c for c in down if start <= c["timestamp"] < end]

    async def fake_bot(method, path, **kw):
        return {"positions": [{"symbol": "BTCUSDT", "side": "Sell", "size": "1", "entryPrice": "100", "stopLoss": "102"}]}

    candles.klines_range = fake_range
    app = FastAPI()
    app.include_router(ji.make_router(store, jr, fake_bot, central=central, auto=auto))
    c = TestClient(app)

    xr = c.get("/api/journal/xray/BTCUSDT-Sell-1").json()
    check("ruta xray: radiografia, veredicto y salida", xr["available"] and len(xr["moments"]["decision"]) == 7
          and xr["verdict"]["label"] == "Buena entrada, mala suerte" and "nunca fue a favor" in xr["exit_line"].lower(), str(xr.get("verdict")))
    ex = c.get("/api/journal/insights/excursions").json()
    check("ruta MFE/MAE: los dos trades y su resumen", ex["summary"]["n"] == 2 and ex["summary"]["never_half"] == 1 and ex["summary"]["wins"] == 1, str(ex["summary"]))
    sg = c.get("/api/journal/insights/signals").json()
    labels_ = {g["label"]: g for g in sg["groups"]}
    check("ruta señales: el tope del dia y las enviadas, simuladas con su salida",
          "No abrió: tope de 5 ordenes por dia" in labels_ and labels_["Enviadas al bot"]["done"] == 1, str(sg["groups"]))
    tope = labels_["No abrió: tope de 5 ordenes por dia"]
    check("la frenada habria ganado: el corto llega a su objetivo de 2R, menos la comision", tope["wins"] == 1 and 1.9 < tope["sum_r"] < 2.0, str(tope))
    again = c.get("/api/journal/insights/signals").json()
    check("lo resuelto queda guardado y se repite igual", again["groups"] == sg["groups"] and (TMP / "journal" / "insights" / "outcomes.json").exists())
    ec = c.get("/api/journal/insights/entry-costs").json()
    check("ruta costo de entrar: la enviada con su trade", ec["summary"]["n"] == 1 and ec["rows"][0]["cost_r"] == 0.0, str(ec["rows"]))
    cr = c.get("/api/journal/insights/crowding").json()
    check("ruta amontonado: los tramos y la exposicion de ahora", len(cr["spans"]) == 2 and cr["exposure"]["Sell"]["n"] == 1
          and cr["exposure"]["Sell"]["risk"] == 2.0, str(cr["exposure"]))
    bl = c.get("/api/journal/insights/blocks").json()
    check("ruta bloques: cada bloque reciente o viejo, con su nombre", bl["strategies"] and
          {b["uid"] for b in bl["strategies"][0]["blocks"]} == {"b1", "b2"}, str(bl))
    lq = c.get("/api/journal/insights/liquidations").json()
    check("ruta liquidaciones: con mas por delante primero", lq["rows"][0]["trade_id"] == "BTCUSDT-Sell-1" and lq["summary"]["ahead_n"] == 1)

    async def stop_range(symbol, interval, start, end):
        return [c for c in bars([(101, 102.4, 102.2), (100, 102.2, 100.5), (95.5, 100.6, 96)] + [(95, 96, 95.5)] * 200, start=T0)
                if start <= c["timestamp"] < end]
    candles.klines_range = stop_range
    sp = c.get("/api/journal/insights/stops").json()
    check("ruta stops: el corto barrido fue despues a su objetivo", sp["summary"]["n"] == 1 and sp["summary"]["swept"] == 1, str(sp))

    ls = c.post("/api/journal/lessons", json={"text": "No cortos con la tendencia en contra", "group": "trend", "when": "con"}).json()
    check("leccion nueva: a prueba", ls["lesson"]["status"] == "prueba" and len(c.get("/api/journal/lessons").json()["lessons"]) == 1)
    check("leccion invalida: 400", c.post("/api/journal/lessons", json={"text": "x", "group": "trend", "when": "con"}).status_code == 400)
    lid = ls["lesson"]["id"]
    check("cambiar el estado de la leccion", c.post(f"/api/journal/lessons/{lid}", json={"status": "adoptada"}).status_code == 200
          and c.get("/api/journal/lessons").json()["lessons"][0]["status"] == "adoptada")
    check("estado invalido: 400", c.post(f"/api/journal/lessons/{lid}", json={"status": "otra"}).status_code == 400)
    check("leccion que no existe: 404", c.post("/api/journal/lessons/0123456789", json={"status": "prueba"}).status_code == 404)
    c.post(f"/api/journal/lessons/{lid}", json={"delete": True})
    check("borrar la leccion", c.get("/api/journal/lessons").json()["lessons"] == [])
    check("trade invalido en la radiografia: 400", c.get("/api/journal/xray/..%2Fx").status_code in (400, 404))
finally:
    shutil.rmtree(TMP, ignore_errors=True)

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} de {len(results)} pasan")
sys.exit(1 if failed else 0)
