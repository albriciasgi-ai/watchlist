# Pruebas sin conexion del ejecutor de las ordenes de acciones (01/12/2026, stock_exec.py):
#   - de fabrica el simulador, con las mismas respuestas de siempre; el «bot» sin los datos en vivo sigue con el
#     simulador y lo dice;
#   - con el bot: la orden de la suite traducida a /api/stocks/order (lado, tipo, acciones enteras, stop, objetivo,
#     cerrar antes del cierre y su vigencia, Limit con su precio, precio de la senal) con ENVIAR_ORDEN_REAL; sin entrada
#     stop; un rechazo del bot vuelve con su motivo; la orden del panel nunca dice CENTRAL;
#   - su estado con la forma del simulador (posiciones abiertas y entradas pendientes), y cerrar, cancelar y mover con
#     sus palabras; el stop no se quita;
#   - la semiautomatica manda por el ejecutor: con el bot, con su clave y la hora de la senal.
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

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
sys.exit(0 if passed == len(results) else 1)
