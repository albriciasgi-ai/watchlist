# Pruebas sin conexion del ejecutor de las ordenes de acciones (01/12/2026, stock_exec.py):
#   - de fabrica el simulador, con las mismas respuestas de siempre; el «bot» sin los datos en vivo sigue con el
#     simulador y lo dice;
#   - con el bot: la orden de la suite traducida a /api/stocks/order (lado, tipo, acciones enteras, stop, objetivo,
#     cerrar antes del cierre y su vigencia, Limit con su precio, precio de la senal) con ENVIAR_ORDEN_REAL; sin entrada
#     stop; un rechazo del bot vuelve con su motivo; la orden del panel nunca dice CENTRAL;
#   - su estado con la forma del simulador (posiciones abiertas y entradas pendientes), y cerrar, cancelar y mover con
#     sus palabras; el stop no se quita;
#   - la semiautomatica manda por el ejecutor: con el bot, con su clave y la hora de la senal;
#   - (02/12) Activos, el periodo largo para el probador de App 1 con el calendario de años viejos, y Alpaca desde la
#     suite: cuentas, ajustes, orígenes, live_allowed, y el vivo y el ejecutor guardados en suite.json.
# El bot es falso: nunca se llama al real ni a Alpaca. Uso, desde 12.AltagraciaTradingSuite\server:
#   C:\Python314\python.exe -B tests\stock_exec_checks.py
import asyncio
import os
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_stock_exec_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_STOCKS"] = "0"
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main  # noqa: E402,F401
from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import stock_exec as se  # noqa: E402
from stock_sim import SimError  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


class FakeSim:
    def __init__(self):
        self.orders, self.placed, self.acts = [], [], []

    def clock(self):
        return 1_000

    async def last_price(self, symbol):
        return 200.0

    async def advance(self):
        pass

    async def place(self, body):
        if body.get("qty") == 0:
            raise SimError("la cantidad va en acciones enteras")
        self.placed.append(body)
        o = {"id": "sim-1", **body, "status": "pending"}
        self.orders.append(o)
        return o

    def public(self, o):
        return {k: o.get(k) for k in ("id", "symbol", "side", "type", "qty", "status")}

    def state(self, symbol=None):
        return {"clock": 1_000, "orders": [self.public(o) for o in self.orders], "recent": []}

    async def act(self, order_id, kind, field=None, price=None):
        self.acts.append((order_id, kind, field, price))
        return {"id": order_id, "status": "pending"}


class FakeBot:
    def __init__(self):
        self.calls = []
        self.refuse = None

    async def __call__(self, method, path, **kw):
        self.calls.append((method, path, kw.get("json")))
        if self.refuse and path == "/api/stocks/order":
            raise HTTPException(409, self.refuse)
        if path == "/api/stocks/status":
            return {"success": True, "account": {"name": "Paper", "mode": "paper"}, "active": True, "settings": {"eod_minutes": 5}}
        if path == "/api/stocks/positions":
            return {"success": True, "positions": [{"symbol": "AAPL", "side": "Buy", "size": 3, "entryPrice": "201.5",
                                                    "markPrice": "202.1", "stopLoss": 199.0, "takeProfit": 206.0,
                                                    "unrealizedPnl": "1.8"}]}
        if path == "/api/stocks/orders/open":
            return {"success": True, "orders": [
                {"symbol": "NVDA", "side": "Sell", "orderType": "Limit", "orderId": "abc-1", "role": "entry", "qty": 2,
                 "price": 180.0, "stopLoss": 183.0, "takeProfit": 174.0, "createdTime": 5},
                {"symbol": "AAPL", "side": "Sell", "orderType": "Stop", "orderId": "abc-2", "role": "stop_loss", "qty": 3}]}
        if path == "/api/stocks/order":
            return {"success": True, "status": "filled", "order_id": "ord-9", "quantity": kw["json"]["quantity"]}
        return {"success": True}


def app_for(ex):
    a = FastAPI()
    a.include_router(se.make_router(ex))
    return TestClient(a)


run = asyncio.new_event_loop().run_until_complete

# --- 1. de fabrica: el simulador ---
sim = FakeSim()
ex = se.Executor(sim, None, "", live=False)
c = app_for(ex)
r = c.post("/api/stocks/exec/order", json={"symbol": "AAPL", "side": "long", "type": "market", "qty": 2, "stop": 199, "target": 206,
                                          "origin": "CENTRAL"})
check("de fabrica el simulador recibe la orden del panel", ex.kind == "simulador" and r.status_code == 200
      and r.json()["executor"] == "simulador" and sim.placed and "origin" not in sim.placed[-1], r.text)
st = c.get("/api/stocks/exec/state").json()
check("el estado del simulador, con executor", st["executor"] == "simulador" and st["orders"][0]["id"] == "sim-1")
check("un rechazo del simulador vuelve con su motivo", c.post("/api/stocks/exec/order", json={"qty": 0}).status_code == 400)
c.post("/api/stocks/exec/sim-1/cancel", json={})
check("cancelar va al simulador", sim.acts[-1][:2] == ("sim-1", "cancel"))
ex2 = se.Executor(sim, se.BotStockExec(FakeBot(), sim), "bot", live=False)
check("el «bot» sin los datos en vivo sigue con el simulador y lo dice", ex2.kind == "simulador" and "en vivo" in (ex2.note or ""))

# --- 2. con el bot ---
bot = FakeBot()
bx = se.BotStockExec(bot, sim)
ex = se.Executor(sim, bx, "bot", live=True)
c = app_for(ex)
r = c.post("/api/stocks/exec/order", json={"symbol": "AAPL", "side": "long", "type": "market", "qty": 3, "stop": 199, "target": 206,
                                          "eod": True, "origin": "CENTRAL", "decision": {"note": "x"}})
p = bot.calls[-1][2]
check("con el bot: ENVIAR_ORDEN_REAL, Buy a mercado, 3 acciones, stop, objetivo, del dia y antes del cierre",
      r.status_code == 200 and r.json()["executor"] == "bot" and p["confirm"] == "ENVIAR_ORDEN_REAL" and p["side"] == "Buy"
      and p["order_type"] == "Market" and p["quantity"] == 3 and p["stop_loss"] == 199 and p["take_profit"] == 206
      and p["close_before_close"] is True and p["time_in_force"] == "day" and p["current_price"] == 200.0, p)
check("la orden del panel nunca dice CENTRAL", "origin" not in p)
check("la orden del panel no pide cuenta de practica", "practice_only" not in p)
r = c.post("/api/stocks/exec/order", json={"symbol": "AAPL", "side": "long", "type": "market", "qty": 1, "stop": 199, "target": 206,
                                          "origin": "CENTRAL", "practice_only": True})
check("la de la central sin el permiso de Real pasa practice_only al bot", r.status_code == 200 and bot.calls[-1][2].get("practice_only") is True,
      r.text)
r = c.post("/api/stocks/exec/order", json={"symbol": "NVDA", "side": "short", "type": "limit", "qty": 2, "entry": 180, "stop": 183,
                                          "target": 174, "eod": False})
p = bot.calls[-1][2]
check("una Limit con su precio; la que pasa la noche, gtc", p["order_type"] == "Limit" and p["limit_price"] == 180 and p["side"] == "Sell"
      and p["time_in_force"] == "gtc" and p["close_before_close"] is False)
n = len(bot.calls)
r = c.post("/api/stocks/exec/order", json={"symbol": "NVDA", "side": "long", "type": "stop", "qty": 1, "entry": 190, "stop": 180, "target": 200})
check("sin entrada stop con Alpaca (no llega al bot)", r.status_code == 400 and len(bot.calls) == n and "bracket" in r.json()["detail"])
bot.refuse = "mercado cerrado"
r = c.post("/api/stocks/exec/order", json={"symbol": "AAPL", "side": "long", "type": "market", "qty": 1, "stop": 199, "target": 206})
check("un rechazo del bot vuelve con su motivo", r.status_code == 400 and "mercado cerrado" in r.json()["detail"])
bot.refuse = None
st = c.get("/api/stocks/exec/state").json()
pos = next(o for o in st["orders"] if o["status"] == "open")
pend = next(o for o in st["orders"] if o["status"] == "pending")
check("el estado con la forma del simulador: la posicion y la entrada pendiente (no las patas)",
      len(st["orders"]) == 2 and pos["id"] == "pos:AAPL:Buy" and pos["side"] == "long" and pos["fill_price"] == 201.5
      and pos["stop"] == 199.0 and pend["id"] == "ord:NVDA:abc-1" and pend["side"] == "short" and pend["entry_req"] == 180.0
      and st["executor"] == "bot" and st["account"]["mode"] == "paper", st)
c.post("/api/stocks/exec/pos:AAPL:Buy/close", json={})
check("cerrar: CERRAR_POSICION con la accion y el lado", bot.calls[-1][1:] == ("/api/stocks/position/close",
      {"confirm": "CERRAR_POSICION", "symbol": "AAPL", "side": "Buy"}))
c.post("/api/stocks/exec/ord:NVDA:abc-1/cancel", json={})
check("cancelar: CANCELAR_ORDEN con la orden", bot.calls[-1][2] == {"confirm": "CANCELAR_ORDEN", "symbol": "NVDA", "order_id": "abc-1"})
c.post("/api/stocks/exec/pos:AAPL:Buy/move", json={"field": "stop", "price": 199.456})
check("mover el stop: MOVER_STOP al centavo", bot.calls[-1][2] == {"confirm": "MOVER_STOP", "symbol": "AAPL", "side": "Buy", "stop_loss": 199.46})
c.post("/api/stocks/exec/pos:AAPL:Buy/move", json={"field": "target", "price": 0})
check("quitar el objetivo: take_profit 0", bot.calls[-1][2]["take_profit"] == 0)
n = len(bot.calls)
r1 = c.post("/api/stocks/exec/pos:AAPL:Buy/move", json={"field": "stop", "price": 0})
r2 = c.post("/api/stocks/exec/pos:AAPL:Buy/cancel", json={})
r3 = c.post("/api/stocks/exec/nada/close", json={})
check("el stop no se quita, una posicion se cierra (no se cancela) y un id ajeno es 404",
      r1.status_code == 400 and r2.status_code == 400 and r3.status_code == 404 and len(bot.calls) == n)

# --- 3. la semiautomatica, por el ejecutor ---
import kitchen_auto as ka  # noqa: E402


class Watch:
    def is_stock(self, s):
        return True


auto = ka.KitchenAuto.__new__(ka.KitchenAuto)
auto.sim = ex
bot.calls.clear()
sent = {"to": "bot (Alpaca)" if getattr(auto.sim, "kind", "simulador") == "bot" else "simulador"}
order = run(ex.place({"symbol": "AAPL", "side": "long", "type": "market", "qty": 2, "stop": 199, "target": 206, "eod": True,
                      "origin": "CENTRAL", "pattern": "Prueba v1", "client_key": "k1", "signal_at": 123, "current_price": 200.5}))
p = bot.calls[-1][2]
check("la semiautomatica: al bot con CENTRAL, su patron, su clave y la hora de la senal",
      sent["to"] == "bot (Alpaca)" and p["origin"] == "CENTRAL" and p["pattern"] == "Prueba v1" and p["client_key"] == "k1"
      and p["signal_at"] == 123 and p["current_price"] == 200.5 and order["bot_status"] == "filled")
check("main: de fabrica el ejecutor es el simulador", main.STOCK_EXEC.kind == "simulador" and main.AUTO.sim is main.STOCK_EXEC)

# --- 4. la decision de una orden al bot, en el journal de la suite (02/12) ---
from journal_store import JournalStore  # noqa: E402

js = JournalStore(TMP / "journal")
bot2 = FakeBot()
bx2 = se.BotStockExec(bot2, sim, journal=js, now=lambda: 1_700_000_000_000 + 60_000)
import time as _t  # noqa: E402
bx2._now = lambda: int(_t.time() * 1000)
run(bx2.place({"symbol": "AAPL", "side": "long", "type": "limit", "qty": 3, "entry": 200, "stop": 199, "target": 206,
               "decision": {"note": "rompe la caja", "image": "s1/d.png", "frame": "15m",
                            "levels": [{"id": "a", "label": "VAL", "price": 199.5, "role": "support"}]}}))
dec = js.decision_for(order_id="ord-9")
check("la decision de la orden al bot queda con su orden de Alpaca, su nota, su imagen y lo elegido",
      dec is not None and dec["symbol"] == "AAPL" and dec["side"] == "Buy" and dec["note"] == "rompe la caja"
      and dec["image"] == "s1/d.png" and dec["levels"][0]["price"] == 199.5 and dec["order"]["entry"] == 200
      and dec["outcome"] == "placed", dec)
trades = [{"trade_id": "alpaca:AAPL-Buy-1", "symbol": "AAPL", "side": "Buy", "opened_at": dec["at"] + 3_600_000,
           "open_order_id": "ord-9", "status": "open"}]
js.merge(trades)
check("se une al trade que abrio esa orden (open_order_id), aunque se llene una hora despues",
      trades[0]["decision"] and trades[0]["decision"]["note"] == "rompe la caja" and trades[0]["images"][0]["kind"] == "decision")
n = len(bot2.calls)
run(bx2.place({"symbol": "AAPL", "side": "long", "type": "market", "qty": 1, "stop": 199, "target": 206}))
check("sin decision (la semiautomatica) no se anota nada y la orden sale igual", len(js.contexts()) == 1 and len(bot2.calls) == n + 1)


class JournalBot(FakeBot):
    async def __call__(self, method, path, **kw):
        if path == "/api/stocks/journal/trades":
            self.calls.append((method, path, kw.get("params")))
            return {"success": True, "trades": [dict(trades[0], decision=None, images=[])], "broker": "alpaca"}
        if path == "/api/stocks/journal/sync":
            self.calls.append((method, path, None))
            return {"success": True, "added": 2}
        return await super().__call__(method, path, **kw)


jb = JournalBot()
a2 = FastAPI()
a2.include_router(se.make_router(se.Executor(sim, None, "", live=False), bot=jb, journal=js))
c2 = TestClient(a2)
j = c2.get("/api/stocks/exec/journal?days=10").json()
check("el journal de Alpaca, aunque el ejecutor sea el simulador, con la decision unida",
      j["trades"][0]["decision"]["note"] == "rompe la caja" and jb.calls[-1][2] == {"days": 10})
check("pedir las ejecuciones a Alpaca", c2.post("/api/stocks/exec/journal/sync").json()["added"] == 2)
al = c2.get("/api/stocks/exec/alpaca").json()
check("la cuenta de Alpaca en la Cabina, con el simulador de ejecutor",
      al["suite_executor"] == "simulador" and al["account"]["mode"] == "paper" and any(o["id"] == "pos:AAPL:Buy" for o in al["orders"]), al)
c2.post("/api/stocks/exec/alpaca/pos:AAPL:Buy/close", json={})
check("cerrar desde la Cabina va al bot con su palabra",
      jb.calls[-1][1:] == ("/api/stocks/position/close", {"confirm": "CERRAR_POSICION", "symbol": "AAPL", "side": "Buy"}))
check("desde la Cabina el stop tampoco se quita", c2.post("/api/stocks/exec/alpaca/pos:AAPL:Buy/move", json={"field": "stop", "price": 0}).status_code == 400)

# --- 5. Activos: las acciones del registro (02/12) ---
import stock_assets as sa  # noqa: E402
import stocks as st_mod  # noqa: E402

root = TMP / "alpaca"
for kind, ext, days in (("tape", "tape", ["2026-11-27", "2026-11-28"]), ("store", "npz", ["2026-11-26", "2026-11-27", "2026-11-28"]),
                        ("flow", "npz", ["2026-11-27"])):
    for d in days:
        f = root / kind / "NVDA" / "2026" / f"NVDA_{d}.{ext}"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(b"x" * 1048576)
(root / "candles").mkdir(parents=True, exist_ok=True)
(root / "candles" / "KO.json.gz").write_bytes(b"y" * 524288)
reg = st_mod.StockRegistry(TMP / "data_reg", root / "candles")
reg.save(["NVDA"], ["KO"])


class Hist:
    jobs = [{"symbol": "NVDA", "day": "2026-09-01", "state": "pending"}, {"symbol": "NVDA", "day": "2026-09-02", "state": "done"}]


assets = sa.StockAssets(reg, Hist(), root)
t = assets.table()
nv = next(r for r in t["rows"] if r["symbol"] == "NVDA")
ko = next(r for r in t["rows"] if r["symbol"] == "KO")
check("Activos: el nucleo con Lee-Ready, sus dias, desde y hasta, lo que ocupa y lo que espera",
      nv["group"] == "nucleo" and nv["side_rule"] == "lee_ready" and nv["days"] == 3 and nv["with_tape"] == 2
      and nv["first"] == "2026-11-26" and nv["last"] == "2026-11-28" and nv["mb"]["official"] == 6.0 and nv["pending"] == 1, nv)
check("Activos: las demas, con sus velas y la regla del tick", ko["group"] == "velas" and ko["side_rule"] == "tick" and ko["candles"]
      and ko["days"] == 0 and ko["mb"]["candles"] == 0.5, ko)
a3 = FastAPI()
a3.include_router(sa.make_router(assets))
c3 = TestClient(a3)
r_no = c3.post("/api/stocks/assets/KO", json={"group": "nucleo"})
r_ok = c3.post("/api/stocks/assets/KO", json={"group": "nucleo", "confirm": "CAMBIAR_NUCLEO"})
check("pasar al nucleo pide su palabra, y con ella queda", r_no.status_code == 400 and r_ok.status_code == 200 and reg.nucleo() == ["NVDA", "KO"])
c3.post("/api/stocks/assets/NVDA", json={"group": "velas", "confirm": "CAMBIAR_NUCLEO"})
r_last = c3.post("/api/stocks/assets/KO", json={"group": "velas", "confirm": "CAMBIAR_NUCLEO"})
check("sacar del nucleo; la ultima no sale, y una ajena es 404",
      reg.nucleo() == ["KO"] and r_last.status_code == 400 and c3.post("/api/stocks/assets/ZZZ", json={"group": "velas", "confirm": "CAMBIAR_NUCLEO"}).status_code == 404)
check("la tabla se vuelve a medir tras un cambio", next(r for r in c3.get("/api/stocks/assets").json()["rows"] if r["symbol"] == "KO")["group"] == "nucleo")

# --- 6. El periodo largo para el probador de App 1 y el calendario de años viejos (02/12) ---
import stock_history as sh  # noqa: E402

CAL_ROWS = [{"date": d, "open": "09:30", "close": "16:00", "session_open": "0400", "session_close": "2000"}
            for d in ("2023-01-03", "2023-01-04", "2023-01-05", "2023-01-06")]   # el 2 de enero de 2023 no hubo bolsa
fetched = []


async def cal_fetch(start, end):
    fetched.append((start, end))
    if start < "2025-01-01":
        return [r for r in CAL_ROWS if start <= r["date"] <= end]
    return [{"date": "2026-12-01", "open": "09:30", "close": "16:00"}]


NOW = 1_796_169_600_000   # 2026-12-02
cal = st_mod.MarketCalendar(TMP / "data_cal", fetch=cal_fetch, now=lambda: NOW)
check("sin el calendario viejo, el 2 de enero de 2023 se toma como hábil", cal.day("2023-01-02") is not None)
ok_ext = asyncio.run(cal.extend("2023-01-01", "2023-01-08"))
check("el calendario de años viejos se pide aparte: el feriado sale y los días quedan",
      ok_ext and cal.day("2023-01-02") is None and cal.day("2023-01-03") is not None and cal.covers("2023-01-01", "2023-01-08"))
asyncio.run(cal.refresh(force=True))
cal2 = st_mod.MarketCalendar(TMP / "data_cal", fetch=cal_fetch, now=lambda: NOW)
check("el calendario de siempre no lo pisa, y queda guardado", cal.day("2023-01-02") is None and cal2.day("2023-01-02") is None
      and cal2.day("2023-01-04") is not None)
n_fetch = len(fetched)
asyncio.run(cal.extend("2023-01-02", "2023-01-05"))
check("un tramo ya pedido no se pide otra vez", len(fetched) == n_fetch)

reg2 = st_mod.StockRegistry(TMP / "data_reg2", root / "candles")
reg2.save(["NVDA"], ["KO"])
hist = sh.StockHistory(TMP / "data_hist", TMP / "of_hist", reg2, cal, now=lambda: NOW)
added = hist.enqueue_range(["NVDA", "KO"], "2023-01-01", "2023-01-08")
jobs = [j for j in hist.jobs if j["kind"] == "rango"]
check("el periodo: los días de bolsa de cada acción, con Lee-Ready también fuera del núcleo",
      added == 8 and {j["day"] for j in jobs} == {"2023-01-03", "2023-01-04", "2023-01-05", "2023-01-06"}
      and all(j["method"] == "lee_ready" for j in jobs), added)
check("pedirlo otra vez no repite nada", hist.enqueue_range(["NVDA"], "2023-01-01", "2023-01-08") == 0)
st = hist.range_status()
check("su estado por acción", st["NVDA"]["pending"] == 4 and st["KO"]["pending"] == 4, st)
hist.jobs.append({"symbol": "NVDA", "day": "2026-11-30", "method": "lee_ready", "kind": "historia", "state": "pending"})
check("lo más reciente va primero que el periodo", hist._next_job()["day"] == "2026-11-30")
check("detener el periodo de una acción deja las demás", hist.stop_range("KO") == 4 and hist.range_status()["KO"]["pending"] == 0
      and hist.range_status()["NVDA"]["pending"] == 4)
hist2 = sh.StockHistory(TMP / "data_hist", TMP / "of_hist", reg2, cal, now=lambda: NOW)
check("la cola del periodo queda guardada", hist2.range_status()["NVDA"]["pending"] == 4)

# La ruta, con el calendario falso
main.STOCK_CALENDAR._fetch = cal_fetch
cm = TestClient(main.app, base_url="http://127.0.0.1")
r_word = cm.post("/api/stocks/history/range", json={"symbols": ["NVDA"], "from": "2023-01-01", "to": "2023-01-08"})
r_bad = cm.post("/api/stocks/history/range", json={"symbols": ["ZZZZ"], "from": "2023-01-01", "to": "2023-01-08", "confirm": "BAJAR_HISTORIA"})
r_old = cm.post("/api/stocks/history/range", json={"symbols": ["NVDA"], "from": "2010-01-01", "to": "2011-01-08", "confirm": "BAJAR_HISTORIA"})
r_ok = cm.post("/api/stocks/history/range", json={"symbols": ["NVDA"], "from": "2023-01-01", "to": "2023-01-08", "confirm": "BAJAR_HISTORIA"})
check("la ruta pide su palabra, acciones del registro y un periodo desde 2016",
      r_word.status_code == 400 and r_bad.status_code == 400 and r_old.status_code == 400)
check("y con todo, encola el periodo y dice que tuvo el calendario", r_ok.status_code == 200 and r_ok.json()["added"] == 4
      and r_ok.json()["calendar"] is True and r_ok.json()["range"]["NVDA"]["pending"] == 4, r_ok.text[:300])
r_stop = cm.post("/api/stocks/history/range/stop", json={})
check("y lo detiene", r_stop.status_code == 200 and r_stop.json()["cancelled"] == 4)

# --- 7. Alpaca desde la suite: cuentas, ajustes, el vivo y el ejecutor (02/12) ---
import bot_routes  # noqa: E402
import settings as st_settings  # noqa: E402

calls = []


async def fake_bot(method, path, **kw):
    calls.append((method, path, kw.get("json")))
    return {"success": True}

a4 = FastAPI()
a4.include_router(bot_routes.make_router(fake_bot))
c4 = TestClient(a4)
c4.get("/api/bot/accounts?broker=alpaca")
check("las cuentas de Alpaca se piden al bot con su broker", calls[-1][1] == "/api/accounts?broker=alpaca")
r_mode = c4.post("/api/bot/accounts", json={"name": "P", "api_key": "k", "api_secret": "s", "broker": "alpaca", "confirm": "CAMBIAR_CLAVES"})
c4.post("/api/bot/accounts", json={"name": "P", "api_key": "k", "api_secret": "s", "broker": "alpaca", "mode": "paper", "confirm": "CAMBIAR_CLAVES"})
check("una cuenta de Alpaca necesita su modo, y va al bot con su broker", r_mode.status_code == 400
      and calls[-1][2] == {"name": "P", "api_key": "k", "api_secret": "s", "demo": True, "broker": "alpaca", "mode": "paper"})
import alpaca_data  # noqa: E402
old_keys = alpaca_data._keys
alpaca_data._keys = lambda: ("KEYID", "SECRET")
r_suite = c4.post("/api/bot/accounts/alpaca-from-suite", json={"confirm": "CAMBIAR_CLAVES"})
alpaca_data._keys = old_keys
check("la paper con las claves de la suite: del servidor al bot, sin que la página las vea",
      r_suite.status_code == 200 and calls[-1][2]["api_key"] == "KEYID" and calls[-1][2]["mode"] == "paper"
      and "KEYID" not in r_suite.text and "SECRET" not in r_suite.text)
r_live = c4.post("/api/bot/stocks/settings", json={"live_allowed": True, "confirm": "CAMBIAR_CONFIG"})
r_live2 = c4.post("/api/bot/stocks/settings", json={"live_allowed": True, "live": "PERMITIR_LIVE", "confirm": "CAMBIAR_CONFIG"})
r_unk = c4.post("/api/bot/stocks/settings", json={"taf_max": 1, "confirm": "CAMBIAR_CONFIG"})
check("permitir LIVE pide PERMITIR_LIVE; un ajuste ajeno no pasa", r_live.status_code == 400 and r_live2.status_code == 200
      and calls[-1][2] == {"live_allowed": True, "confirm": "CAMBIAR_CONFIG"} and r_unk.status_code == 400)
c4.post("/api/bot/stocks/settings", json={"allowed_origins": {"CENTRAL": True}, "confirm": "CAMBIAR_CONFIG"})
check("los orígenes de acciones van al bot", calls[-1][1] == "/api/stocks/settings" and calls[-1][2]["allowed_origins"] == {"CENTRAL": True})
r_off = c4.post("/api/bot/stocks/account/deactivate", json={"confirm": "CAMBIAR_CUENTA"})
check("apagar Alpaca, con su palabra", r_off.status_code == 200 and calls[-1][1] == "/api/stocks/account/deactivate")

cfg_file = TMP / "suite_cfg.json"
cfg_file.write_text('{"alpaca_key_id": "KEYID", "alpaca_secret_key": "SECRET", "port": 13000}', encoding="utf-8")
os.environ["SUITE_CONFIG"] = str(cfg_file)
r_exw = cm.post("/api/stocks/exec/config", json={"executor": "bot", "confirm": "CAMBIAR_CONFIG"})
r_ex = cm.post("/api/stocks/exec/config", json={"executor": "bot", "live": "iex", "orders": "ENVIAR_ORDEN_REAL", "confirm": "CAMBIAR_CONFIG"})
import json as _json  # noqa: E402
saved = _json.loads(cfg_file.read_text(encoding="utf-8"))
check("el ejecutor «bot» pide ENVIAR_ORDEN_REAL; con todo, queda en suite.json sin tocar lo demás",
      r_exw.status_code == 400 and r_ex.status_code == 200 and saved["stocks_executor"] == "bot" and saved["stocks_live"] == "iex"
      and saved["alpaca_key_id"] == "KEYID" and saved["port"] == 13000, r_ex.text[:200])
check("la respuesta dice lo guardado y lo que corre, sin las claves", r_ex.json()["saved"] == {"live": "iex", "executor": "bot"}
      and r_ex.json()["running"]["executor"] == "simulador" and "KEYID" not in r_ex.text)
cm.post("/api/stocks/exec/config", json={"executor": "simulador", "live": "", "confirm": "CAMBIAR_CONFIG"})
saved = _json.loads(cfg_file.read_text(encoding="utf-8"))
check("y vuelve al simulador y al diferido", saved["stocks_executor"] == "" and saved["stocks_live"] == ""
      and cm.post("/api/stocks/exec/config", json={"live": "otro", "confirm": "CAMBIAR_CONFIG"}).status_code == 400)
del os.environ["SUITE_CONFIG"]

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
sys.exit(0 if passed == len(results) else 1)
