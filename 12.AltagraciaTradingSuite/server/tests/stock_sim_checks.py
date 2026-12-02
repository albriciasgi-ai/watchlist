# Pruebas sin conexión del simulador de órdenes de acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 3), regla por
# regla y trade a trade:
#   - a mercado, con el siguiente trade; limit y objetivo, solo cuando un trade pasa más allá (tocar no basta); stop, al
#     precio del trade que lo toca (en un salto, peor); el stop y el objetivo en el mismo minuto, el primero por su hora;
#   - sin los trades de condiciones especiales ni los del pre y el post; nunca con trades posteriores al reloj ni a lo que
#     trajo el minuto a minuto;
#   - cerrar antes del cierre, la entrada que vence, un cambio que vale desde su hora, cerrar y cancelar a mano;
#   - el costo por lado y el R; las velas de 1 minuto de las «solo velas»; una posición que pasa la noche;
#   - lo que se rechaza al poner una orden, el journal con la forma del del bot, lo guardado en disco y las rutas.
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\stock_sim_checks.py
import asyncio
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_stock_sim_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["ORDERFLOW_STORE"] = str(TMP / "of" / "store")
os.environ["ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["SUITE_ALPACA_KEY_ID"] = "PKTESTKEY"
os.environ["SUITE_ALPACA_SECRET_KEY"] = "SECRETTEST"
os.environ["SUITE_STOCKS"] = "0"
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main  # noqa: E402,F401  primero: así "main" es el de la suite
import numpy as np  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import alpaca_tape as T  # noqa: E402
import stock_sim as SIM  # noqa: E402
import stocks as S  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def ms(iso: str) -> int:
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


DAY = "2026-11-24"                       # martes, invierno: 09:30 = 14:30 UTC, 16:00 = 21:00 UTC
DAY2 = "2026-11-25"
OPEN, CLOSE = ms(f"{DAY}T14:30:00Z"), ms(f"{DAY}T21:00:00Z")
BOUNDS = {DAY: {"open": OPEN, "close": CLOSE, "half": False},
          DAY2: {"open": ms(f"{DAY2}T14:30:00Z"), "close": ms(f"{DAY2}T21:00:00Z"), "half": False}}
bounds_of = BOUNDS.get
M = 60_000


def arr(*pairs):
    """[(ms, precio), ...] -> (t en µs, precio)"""
    return np.array([a * 1000 for a, _ in pairs], dtype=np.int64), np.array([b for _, b in pairs], dtype=np.float64)


def order(**kw):
    o = {"id": "sim-x-1", "symbol": "AAPL", "side": "long", "type": "market", "qty": 10, "entry_req": None,
         "stop": 99.0, "target": 102.0, "initial_stop": 99.0, "initial_target": 102.0, "eod": False,
         "placed_at": OPEN + 10 * M, "expire_at": CLOSE, "status": "pending", "actions": [], "changes": []}
    o.update(kw)
    o["cursor_us"] = o["placed_at"] * 1000
    return o


P0 = OPEN + 10 * M
# --- a mercado ---
o = order()
t, p = arr((P0 - 5000, 95.0), (P0 + 300, 100.0), (P0 + 900, 100.5), (P0 + 2000, 101.0))
SIM.advance_order(o, t, p, (P0 + 60 * M) * 1000, bounds_of)
check("a mercado: con el siguiente trade después de ponerla, no con uno anterior",
      o["status"] == "open" and o["fill_price"] == 100.0 and o["fill_at"] == P0 + 300, o)

# --- limit de entrada: tocar no basta ---
o = order(type="limit", entry_req=100.0)
t, p = arr((P0 + 1000, 100.2), (P0 + 2000, 100.0), (P0 + 3000, 100.0), (P0 + 4000, 99.98), (P0 + 5000, 99.5))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("limit de compra: tocar su precio no la llena; un trade por debajo sí, a su precio",
      o["status"] == "open" and o["fill_price"] == 100.0 and o["fill_at"] == P0 + 4000, o)
o = order(side="short", type="limit", entry_req=100.0, stop=101.0, target=98.0, initial_stop=101.0, initial_target=98.0)
t, p = arr((P0 + 1000, 99.8), (P0 + 2000, 100.0), (P0 + 3000, 100.01))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("limit de venta: se llena cuando un trade pasa por encima", o["status"] == "open" and o["fill_at"] == P0 + 3000)

# --- stop de entrada: al precio del trade, peor en un salto ---
o = order(type="stop", entry_req=101.0, stop=100.0, target=104.0, initial_stop=100.0, initial_target=104.0)
t, p = arr((P0 + 1000, 100.5), (P0 + 2000, 101.4))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("stop de entrada: con el primer trade que lo pasa, a ese precio (101.40, no 101.00)",
      o["status"] == "open" and o["fill_price"] == 101.4)

# --- salidas ---
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 1000, 102.0), (P0 + 2000, 101.9), (P0 + 3000, 102.01), (P0 + 4000, 103))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("objetivo: tocarlo no basta; con un trade más allá sale a su precio",
      o["status"] == "closed" and o["exit_reason"] == "target" and o["exit_price"] == 102.0 and o["exit_at"] == P0 + 3000)
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 1000, 99.5), (P0 + 2000, 98.4))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("stop: sale con el primer trade que lo toca o lo pasa, a su precio (98.40 en un salto)",
      o["exit_reason"] == "stop" and o["exit_price"] == 98.4)
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 30_000, 102.5), (P0 + 30_001, 98.0))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("el stop y el objetivo en el mismo minuto: cuenta el que pasó primero por su hora (aquí el objetivo)",
      o["exit_reason"] == "target")
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 30_000, 98.0), (P0 + 30_001, 102.5))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
check("… y con el orden al revés, el stop", o["exit_reason"] == "stop")

# --- costo y R ---
o = order(qty=100)
t, p = arr((P0 + 100, 100.0), (P0 + 1000, 102.5))
SIM.advance_order(o, t, p, (P0 + M) * 1000, bounds_of)
fees = 100 * 100.0 * SIM.SIM_FEE + 100 * 102.0 * SIM.SIM_FEE
check("P&L neto del costo por lado (0.02 %) y R sobre el stop inicial",
      abs(o["pnl"] - (200.0 - fees)) < 1e-6 and abs(o["r"] - (200.0 - fees) / 100.0) < 1e-6 and abs(o["fees"] - fees) < 1e-6, o)

# --- nunca más allá del límite ---
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 5 * M, 103))
SIM.advance_order(o, t, p, (P0 + 2 * M) * 1000, bounds_of)
check("nada posterior al límite: el trade que llegaría al objetivo después no cuenta",
      o["status"] == "open" and o["cursor_us"] == (P0 + 2 * M) * 1000)
SIM.advance_order(o, t, p, (P0 + 6 * M) * 1000, bounds_of)
check("… y al avanzar el límite, sí", o["status"] == "closed" and o["exit_reason"] == "target")

# --- cerrar antes del cierre y vencer ---
EOD = CLOSE - SIM.EOD_BEFORE_MS
o = order(eod=True, expire_at=EOD)
t, p = arr((P0 + 100, 100.0), (EOD - 1000, 100.3), (EOD + 2000, 100.4), (EOD + 3000, 100.6))
SIM.advance_order(o, t, p, CLOSE * 1000, bounds_of)
check("cerrar antes del cierre: con el primer trade desde las 15:55 de Nueva York",
      o["exit_reason"] == "eod" and o["exit_price"] == 100.4 and o["exit_at"] == EOD + 2000, o.get("exit_at"))
o = order(type="limit", entry_req=95.0, eod=True, expire_at=EOD)
t, p = arr((P0 + 100, 100.0), (EOD + 1000, 94.0))
SIM.advance_order(o, t, p, CLOSE * 1000, bounds_of)
check("una entrada que no se llena vence: después de su hora ni un trade por debajo la llena",
      o["status"] == "canceled" and "venció" in o["cancel_reason"])

# --- cambios con su hora ---
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 2 * M, 98.9), (P0 + 4 * M, 99.4))
o["actions"] = [{"type": "move", "field": "stop", "price": 99.5, "at": P0 + 3 * M}]
SIM.advance_order(o, t, p, (P0 + 5 * M) * 1000, bounds_of)
check("mover el stop vale desde su hora: un trade anterior cierra con el stop de antes",
      o["exit_reason"] == "stop" and o["exit_price"] == 98.9 and o["stop"] == 99.0)
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 2 * M, 99.6), (P0 + 4 * M, 99.4))
o["actions"] = [{"type": "move", "field": "stop", "price": 99.5, "at": P0 + M}]
SIM.advance_order(o, t, p, (P0 + 5 * M) * 1000, bounds_of)
check("… y uno posterior, con el nuevo (99.40 tras subirlo a 99.50)",
      o["exit_reason"] == "stop" and o["exit_price"] == 99.4 and o["changes"][0]["stop_loss"] == 99.5)
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 2 * M, 100.2), (P0 + 3 * M, 100.3))
o["actions"] = [{"type": "close", "at": P0 + 2 * M + 10}]
SIM.advance_order(o, t, p, (P0 + 5 * M) * 1000, bounds_of)
check("cerrar a mano: con el siguiente trade después de pedirlo", o["exit_reason"] == "manual" and o["exit_price"] == 100.3)
o = order(type="limit", entry_req=99.0, stop=98.0, initial_stop=98.0)
t, p = arr((P0 + 2 * M, 98.9))
o["actions"] = [{"type": "cancel", "at": P0 + M}]
SIM.advance_order(o, t, p, (P0 + 5 * M) * 1000, bounds_of)
check("cancelar antes de llenarse: un trade posterior ya no la llena", o["status"] == "canceled" and o["cancel_reason"] == "cancelada a mano")
o = order()
t, p = arr((P0 + 100, 100.0), (P0 + 2 * M, 102.5))
o["actions"] = [{"type": "move", "field": "target", "price": None, "at": P0 + M}]
SIM.advance_order(o, t, p, (P0 + 5 * M) * 1000, bounds_of)
check("quitar el objetivo: la posición sigue", o["status"] == "open" and o["target"] is None)

# --- recorrido de las velas de 1 minuto ---
bt, bp = SIM.bar_prints([{"t": OPEN, "o": 100, "h": 101, "l": 99.8, "c": 100.5},
                         {"t": OPEN + M, "o": 100.5, "h": 100.6, "l": 99, "c": 99.2}], OPEN + 2 * M)
check("velas de 1 minuto: apertura, el extremo más cercano, el otro y el cierre",
      bp.tolist() == [100, 99.8, 101, 100.5, 100.5, 100.6, 99, 99.2] and np.all(np.diff(bt) > 0))
bt, _ = SIM.bar_prints([{"t": OPEN, "o": 1, "h": 1, "l": 1, "c": 1}], OPEN + 30_000)
check("velas de 1 minuto: un minuto sin cerrar no entra", len(bt) == 0)


# ---------- el simulador con archivos ----------
class Reg:
    def __init__(self):
        self.core = ["AAPL"]
        self.rest = ["KO"]

    def nucleo(self):
        return list(self.core)

    def all(self):
        return self.core + self.rest


class Cal:
    def bounds(self, day):
        return BOUNDS.get(day)

    def next_day(self, day, step=1, limit=15):
        return DAY2 if day == DAY else None


class Feed:
    cursor = 0


CLOCK = [P0]


class Candles:
    def __init__(self):
        self.bars = {"KO": [{"t": OPEN + k * M, "o": 60 + k * 0.01, "h": 60.2 + k * 0.01, "l": 59.9 + k * 0.01,
                             "c": 60.1 + k * 0.01, "v": 100} for k in range(390)]}

    def clock(self):
        return CLOCK[0]

    def session_day(self, clock):
        return DAY if clock >= OPEN else DAY

    def market_state(self, clock):
        b = BOUNDS.get(datetime.fromtimestamp(clock / 1000, timezone.utc).date().isoformat())
        if b and b["open"] <= clock < b["close"]:
            return {"state": "open", "close": b["close"]}
        if b and clock < b["open"]:
            return {"state": "pre", "open": b["open"]}
        return {"state": "closed"}

    async def today_minutes(self, symbol, day, upto):
        return [b for b in self.bars.get(symbol, []) if b["t"] + M <= upto and day == DAY]

    async def _past_days(self, symbol, base, days):
        return {d: [b for b in self.bars.get(symbol, [])] if d == DAY else [] for d in days}


paths = S.StockPaths(TMP / "of" / "alpaca")
feed = Feed()
feed.cursor = P0
cand = Candles()
cand.bars["KO"][25]["l"] = 60.0            # el minuto 25 baja a 60.00: la limit de 60.05 se llena ahí


def rec_trades(symbol, day, rows):
    """rows: (ms, precio, banderas)"""
    cols = {"t": np.array([r[0] * 1000 for r in rows], np.int64), "p": np.array([round(r[1] * T.PRICE_SCALE) for r in rows], np.int64),
            "q": np.full(len(rows), 100 * T.QTY_SCALE, np.int64), "side": np.ones(len(rows), np.int8),
            "x": np.ones(len(rows), np.uint8), "f": np.array([r[2] for r in rows], np.uint16),
            "bo": np.zeros(len(rows), np.int16), "ao": np.zeros(len(rows), np.int16)}
    T.append_live(paths.live_rec(symbol, day), cols)


rec_trades("AAPL", DAY, [(P0 - 2000, 100.0, 0), (P0 + 30_000, 100.05, 0), (P0 + 70_000, 100.10, 0),
                         (P0 + 80_000, 103.0, T.NOPRICE), (P0 + 90_000, 103.0, T.EXT), (P0 + 5 * M, 102.5, 0)])
folder = TMP / "data" / "stocks"
sim = SIM.StockSim(folder, paths, Reg(), Cal(), cand, feed, now=lambda: CLOCK[0] + 1)


LOOP = asyncio.new_event_loop()


def run(coro):
    return LOOP.run_until_complete(coro)


def refused(body, text):
    try:
        run(sim.place(body))
        return False
    except SIM.SimError as e:
        return text in str(e)


base = {"symbol": "AAPL", "side": "long", "type": "market", "qty": 10, "stop": 99.0, "target": 102.0}
check("rechaza una acción fuera del registro", refused({**base, "symbol": "TSLA"}, "registro"))
check("rechaza la cantidad que no es entera", refused({**base, "qty": 1.5}, "enteras"))
check("rechaza sin stop", refused({**base, "stop": None}, "stop"))
check("rechaza el stop del lado equivocado", refused({**base, "stop": 101.0}, "lado equivocado"))
check("rechaza una limit que cruza el precio", refused({**base, "type": "limit", "entry": 100.5}, "cruza"))
check("rechaza un stop de entrada del lado del precio", refused({**base, "type": "stop", "entry": 99.5, "stop": 99.0}, "otro lado"))
CLOCK[0] = OPEN - 30 * M
check("a mercado, solo con la bolsa abierta al reloj", refused(base, "abierta"))
CLOCK[0] = P0
o1 = run(sim.place({**base, "decision": {"note": "rompe la apertura", "levels": [{"id": "a", "label": "VWAP", "price": 100}],
                                          "image": "journal/decision-1.png", "frame": "1m"}}))
check("pone una orden a mercado, con su decisión y su imagen", o1["status"] == "pending" and o1["decision"]["note"] == "rompe la apertura"
      and o1["images"][0]["kind"] == "decision")
check("una sola orden o posición por acción", refused(base, "una a la vez"))

# el minuto a minuto va atrás: no llena con lo que todavía no trajo, aunque el reloj sea posterior
feed.cursor = P0 + 10_000
CLOCK[0] = P0 + 6 * M
run(sim.advance())
check("el núcleo espera su cinta: sin el minuto a minuto, no se llena", o1["status"] == "pending")
feed.cursor = P0 + 2 * M
run(sim.advance())
check("con la cinta: se llena con el siguiente trade (100.05) y la cinta lo dice",
      o1["status"] == "open" and o1["fill_price"] == 100.05 and o1["fill_source"] == "cinta")
check("los trades de condiciones especiales y del pre y el post no disparan el objetivo", o1["status"] == "open")
feed.cursor = P0 + 6 * M
run(sim.advance())
check("… y el trade normal de 102.50 sí, a 102.00", o1["status"] == "closed" and o1["exit_price"] == 102.0)

# las demás, con sus velas de 1 minuto
CLOCK[0] = OPEN + 20 * M + 30_000
ko = run(sim.place({"symbol": "KO", "side": "long", "type": "limit", "entry": 60.05, "qty": 5, "stop": 59.0, "target": 70.0, "eod": False}))
CLOCK[0] = OPEN + 30 * M + 30_000
run(sim.advance())
check("una «solo velas» se llena con el recorrido de sus velas de 1 minuto",
      ko["status"] == "open" and ko["fill_source"] == "velas" and ko["fill_price"] == 60.05, ko)
check("… nunca con un minuto que no cerró al reloj", ko["cursor_us"] <= (OPEN + 30 * M) * 1000)

# pasa la noche: sin «cerrar antes del cierre» sigue en la sesión siguiente
cand.bars["KO"] += [{"t": BOUNDS[DAY2]["open"], "o": 58.5, "h": 58.6, "l": 58.4, "c": 58.5, "v": 10}]
orig = cand._past_days


async def past(symbol, base, days):
    out = await orig(symbol, base, days)
    for d in days:
        if d == DAY2:
            out[d] = [b for b in cand.bars.get(symbol, []) if b["t"] >= BOUNDS[DAY2]["open"]]
    return out
cand._past_days = past
cand.today_minutes = (lambda f: (lambda s, d, u: f(s, d, u) if d == DAY else past(s, "1Min", [d])))(cand.today_minutes)


async def today2(symbol, day, upto):
    return [b for b in cand.bars.get(symbol, []) if b["t"] + M <= upto and (day == DAY2) == (b["t"] >= BOUNDS[DAY2]["open"])]
cand.today_minutes = today2
CLOCK[0] = BOUNDS[DAY2]["open"] + 3 * M
run(sim.advance())
check("una posición sin «cerrar antes del cierre» pasa la noche y su stop salta en la apertura (58.50)",
      ko["status"] == "closed" and ko["exit_reason"] == "stop" and ko["exit_price"] == 58.5, ko)

# el journal y el disco
j = sim.journal(30)
t1 = next(x for x in j if x["trade_id"] == o1["id"])
check("el journal con la forma del del bot", t1["side"] == "Buy" and t1["status"] == "closed" and t1["origin"] == "ENTRENAMIENTO"
      and t1["entry"] == 100.05 and t1["exit"] == 102.0 and t1["closes"][0]["pnl"] == t1["pnl"] and t1["decision"]["levels"][0]["label"] == "VWAP")
sim.add_note(o1["id"], "salí bien")
sim.add_image(o1["id"], {"kind": "close", "image": "journal/close-1.png", "frame": "1m", "at": 1})
again = SIM.StockSim(folder, paths, Reg(), Cal(), cand, feed)
t2 = next(x for x in again.journal(30) if x["trade_id"] == o1["id"])
check("lo guardado vuelve al reiniciar (notas e imágenes incluidas)", t2["notes"][0]["text"] == "salí bien" and len(t2["images"]) == 2)
(folder / "sim" / "orders.json").write_text("{dañado", encoding="utf-8")
broken = SIM.StockSim(folder, paths, Reg(), Cal(), cand, feed)
check("un archivo dañado no se pisa", broken.error and refused.__name__ and (folder / "sim" / "orders.json").read_text(encoding="utf-8") == "{dañado")
(folder / "sim" / "orders.json").unlink()

# las rutas
sim2 = SIM.StockSim(TMP / "data2", paths, Reg(), Cal(), cand, feed, now=lambda: CLOCK[0])
app = FastAPI()
app.include_router(SIM.make_router(sim2))
c = TestClient(app)
CLOCK[0] = P0
r = c.post("/api/stocks/sim/order", json={**base, "type": "limit", "entry": 99.5, "stop": 99.0, "target": 101.0})
oid = r.json()["order"]["id"]
check("ruta: poner una orden", r.status_code == 200 and r.json()["order"]["status"] == "pending")
check("ruta: el estado de la acción", c.get("/api/stocks/sim/state?symbol=AAPL").json()["orders"][0]["id"] == oid)
check("ruta: una orden inválida responde 400 con el motivo", c.post("/api/stocks/sim/order", json={**base, "qty": 0}).status_code == 400)
check("ruta: mover el stop al lado equivocado se rechaza", c.post(f"/api/stocks/sim/{oid}/move", json={"field": "stop", "price": 100.5}).status_code == 400)
check("ruta: el stop no se quita", c.post(f"/api/stocks/sim/{oid}/move", json={"field": "stop", "price": 0}).status_code == 400)
r = c.post(f"/api/stocks/sim/{oid}/cancel", json={})
check("ruta: cancelar", r.status_code == 200 and r.json()["order"]["status"] == "canceled")
check("ruta: una orden que no existe responde 404", c.post("/api/stocks/sim/sim-nada-1/cancel", json={}).status_code == 404)
check("ruta: el journal", c.get("/api/stocks/sim/journal?days=30").json()["success"])

# El día oficial (.tape, del repaso nocturno) en lugar del .rec del minuto a minuto (hallado el 01/12 al probar la
# central: el simulador leía mal ese archivo y la semiautomática no conseguía el precio)
live = paths.live_rec("AAPL", DAY)
cols = T.read_live(live)
T.write(paths.tape("AAPL", DAY), cols)
live.rename(live.with_suffix(".rec.aparte"))
got = sim._tape_cols("AAPL", DAY)
check("el día oficial (.tape) se lee como la cinta del minuto a minuto",
      got is not None and list(got["t"]) == list(cols["t"]) and list(got["p"]) == list(cols["p"]))

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if passed == len(results) else 1)
