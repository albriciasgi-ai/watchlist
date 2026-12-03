# Pruebas sin conexión de la central con acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 5):
#   - armar en una acción del registro (y no en una que no lo está); «todas» siguen siendo las monedas;
#   - vela a vela con el reloj en diferido, las mismas señales que el motor de App 1 da de una sola vez, sin futuro; una
#     noche no es un hueco; la hora de cada señal es la del mercado y su demora se mide contra ese reloj; lo anterior a
#     armar no cuenta;
#   - el estado dice que es una acción y la ruta da su reloj; la tira de los Semáforos y las velas de su detalle (01/12)
#     son las de ese reloj, con la hora de cada vela;
#   - la semiautomática manda la señal de una acción al simulador (nunca al bot): a mercado, en acciones enteras, con su
#     stop, su objetivo y el origen CENTRAL; lo que el simulador rechaza queda como «solo aviso»;
#   - lo que calcula el gráfico: la VWAP de la sesión regular y el interés abierto como «no aplica»;
#   - el motor de App 1: con la suite, una acción del núcleo cuenta con su almacén de Alpaca para el order flow.
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\central_stock_checks.py
import asyncio
import os
import random
import shutil
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_central_stock_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["ORDERFLOW_STORE"] = str(TMP / "of" / "store")
os.environ["ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["ORDERFLOW_STRATEGIES"] = str(TMP / "strategies")
os.environ["SUITE_STOCKS"] = "0"
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main  # noqa: E402,F401  primero: así "main" es el de la suite
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import kitchen  # noqa: E402
import kitchen_auto as ka  # noqa: E402
import kitchen_page  # noqa: E402
import kitchen_store  # noqa: E402
import kitchen_watch as kw  # noqa: E402
import stock_sim  # noqa: E402

results = []
M15 = 900_000
LAG = 17 * 60_000 + 30_000


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def ms(iso):
    return int(datetime.fromisoformat(iso).replace(tzinfo=timezone.utc).timestamp() * 1000)


# 70 sesiones de 26 velas de 15 minutos (14:30 a 21:00 UTC), con las noches y los fines de semana de por medio
rnd = random.Random(7)
BARS = []
d, price = date(2026, 8, 3), 100.0
while len(BARS) < 70 * 26:
    if d.weekday() < 5:
        o0 = ms(f"{d.isoformat()}T14:30:00")
        for k in range(26):
            o = price
            c = o * (1 + (rnd.random() - 0.5) * 0.02)
            vol = (100 + rnd.random() * 900) * (4 if rnd.random() < 0.1 else 1)
            BARS.append({"timestamp": o0 + k * M15, "open": o, "high": max(o, c) * 1.003, "low": min(o, c) * 0.997, "close": c, "volume": vol})
            price = c
    d += timedelta(days=1)
CLOCK = [BARS[1000]["timestamp"] + 30_000]          # dentro de la vela 1000 (la 999 ya cerró)


async def stock_rows(symbol, tf):
    return [dict(b) for b in BARS if b["timestamp"] + M15 <= CLOCK[0]]

STOCKS = {"ok": lambda s: s in ("AAPL", "KO"), "clock": lambda: CLOCK[0], "rows": stock_rows, "flow_until": lambda s: None}
# Volumen alto a favor (el lado es el color de la vela): una señal por vela. Sin importar el color daría largo y corto en
# cada una, y desde el 02/12 ninguna de las dos abre (como el backtesting global)
DOC = {"side": "both", "ctx": [], "gat": [{"blocks": [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "favor"}}], "win": 3}],
       "links": [], "exit": {"rr": 2}}
kitchen_store.upsert({"id": "volacc", "name": "Volumen alto", "symbol": "AAPL", "tf": "15m", "versions": [{"v": 1, "at": 1, "doc": DOC}]})

watch = kw.KitchenWatch(TMP / "k", symbols_source=lambda: ["BTCUSDT"], now=lambda: CLOCK[0] + LAG, stocks=STOCKS)
LOOP = asyncio.new_event_loop()
run = LOOP.run_until_complete

try:
    watch.arm({"strategy": "volacc", "v": 1, "tf": "15m", "symbols": ["ZZZZ"]})
    refused = False
except ValueError as e:
    refused = "registro" in str(e)
check("armar: una acción que no está en el registro no se acepta", refused)
entry = watch.arm({"strategy": "volacc", "v": 1, "tf": "15m", "symbols": ["AAPL"]})
check("armar: en una acción del registro", entry["symbols"] == ["AAPL"] and watch.symbols_of(entry) == ["AAPL"])
check("«todas» siguen siendo las monedas de la suite", watch.symbols_of({"symbols": "all"}) == ["BTCUSDT"])

# vela a vela, con las noches de por medio
got = []


async def listen(sig):
    got.append(sig)
    return None
watch.listeners.append(listen)
armed_at = CLOCK[0]
for i in range(1000, 1600):
    CLOCK[0] = BARS[i]["timestamp"] + 30_000
    run(watch.check_all())
    CLOCK[0] = BARS[i]["timestamp"] + M15 + 5_000      # justo después del cierre (también el de la sesión)
    run(watch.check_all())
rows = [[b["timestamp"], b["open"], b["high"], b["low"], b["close"], b["volume"]] for b in BARS[:1599]]
once = {(s["t"], s["side"]) for s in kitchen.status("AAPL", 15, rows, DOC, back=1000)["signals"] if s["t"] + M15 > armed_at}
mine = {(s["t"], s["side"]) for s in got}
check("vela a vela, las mismas señales que el motor de una sola vez (sin futuro)", mine == once and len(mine) > 3, (len(mine), len(once)))
check("ninguna anterior a armar", all(s["known_at"] > armed_at for s in got))
check("la hora de la señal es la del mercado y la demora se mide contra el reloj en diferido",
      all(s["known_at"] <= s["detected_at"] and s["delay_ms"] < M15 for s in got) and all(s["market"] == "stocks" for s in got))
check("una noche o un fin de semana no son un hueco", all(not s["gap"] for s in got))
check("cada señal, una vez", len(got) == len({s["key"] for s in got}))
rows_state = watch.state()
check("el estado dice que es una acción", rows_state and all(r["market"] == "stocks" for r in rows_state) and rows_state[0]["ready"])
app = FastAPI()
app.include_router(kw.make_router(watch))
c = TestClient(app)
check("la ruta del estado da el reloj de las acciones", c.get("/api/central/state").json()["stock_clock"] == CLOCK[0])
check("el registro de una acción se lee por su símbolo", c.get("/api/central/log?symbol=AAPL").status_code == 200)

# la tira y las velas del detalle de los Semáforos (01/12): las de su reloj en diferido, con las noches de por medio
closed = [b for b in BARS if b["timestamp"] + M15 <= CLOCK[0]]
trail = (rows_state[0].get("trail") or {}) if rows_state else {}
check("la tira de una acción: sus últimas velas, cada una con su hora (las noches no son velas)",
      trail.get("n") == kw.TRAIL and trail.get("times") == [b["timestamp"] for b in closed[-kw.TRAIL:]]
      and len(trail.get("sig") or "") == kw.TRAIL, {k: trail.get(k) for k in ("n", "t")})


async def no_bybit(*a, **k_):
    raise AssertionError("las velas de una acción no se piden a Bybit")
watch._fetch_full = watch._fetch_recent = no_bybit
got_candles = c.get("/api/central/candles/AAPL?tf=15m&n=40").json()
check("las velas del detalle de una acción: las de su reloj en diferido, sin pedir a Bybit",
      got_candles.get("market") == "stocks" and [x[0] for x in got_candles["candles"]] == [b["timestamp"] for b in closed[-40:]]
      and got_candles["candles"][-1][4] == closed[-1]["close"], {k: got_candles.get(k) for k in ("success", "market")})
check("una acción que no está en el registro no tiene velas", c.get("/api/central/candles/ZZZZ?tf=15m").status_code == 400)


# la semiautomática: al simulador, nunca al bot
class FakeSim:
    def __init__(self):
        self.placed = []
        self.refuse = None

    async def last_price(self, symbol):
        return BARS[1500]["close"]

    async def place(self, body):
        if self.refuse:
            raise stock_sim.SimError(self.refuse)
        self.placed.append(body)
        return {"id": "sim-x-1"}


bot_calls = []


async def bot(*a, **kw_):
    bot_calls.append(a)
    raise AssertionError("una acción nunca va al bot")

sim = FakeSim()
auto = ka.KitchenAuto(TMP / "k", watch, bot, lambda s: 0, now=lambda: CLOCK[0] + LAG, sim=sim)
auto.config["enabled"] = True
auto.set_ticket({"arm": entry["id"], "symbol": "AAPL", "sides": "both", "stop": "atr", "sizeMode": "risk", "atr": 1.5,
                 "buf": 0.1, "rr": 2, "amount": 50})
sig = dict(got[-1], close=BARS[1500]["close"], late=0, delay_ms=1000, unavailable=0, atr=0.5,
           both=False)   # con «volumen alto» en los dos lados cada senal sale doble, y desde el 02/12 esas no abren
out = run(auto.on_signal(sig))
p = sim.placed[-1] if sim.placed else {}
check("la señal de una acción va al simulador: a mercado, en acciones enteras, con stop, objetivo y origen CENTRAL",
      out["status"] == "sent" and out["to"] == "simulador" and p.get("type") == "market" and isinstance(p.get("qty"), int)
      and p["qty"] >= 1 and p["stop"] and p["target"] and p["origin"] == "CENTRAL" and p["eod"] is True and not bot_calls, (out, p))
check("la nota dice la hora de la vela en Nueva York", "de Nueva York" in p.get("decision", {}).get("note", "")
      and str(sig["t"]) not in p["decision"]["note"], p.get("decision"))
sim.refuse = "la bolsa está cerrada al reloj: las órdenes son del día"
out = run(auto.on_signal(dict(sig, key=sig["key"] + "b")))
check("lo que el simulador rechaza queda como «solo aviso», con el motivo", out["status"] == "skipped" and "cerrada" in out["why"])
sim.refuse = None
out = run(auto.on_signal(dict(sig, close=sig["close"] * 1.2)))
check("con el precio lejos del cierre de la señal, solo avisa", out["status"] == "skipped" and "alejo" in out["why"])

# lo que calcula el gráfico


class Rec:
    conf = None

calls = []


def vwap_calc(rows, typ, conf):
    calls.append(conf)
    return [{"timestamp": r["timestamp"], "vwap": r["close"], "upper_band_1": r["close"], "lower_band_1": r["close"]} for r in rows]


async def oi_points(*a):
    raise AssertionError("una acción no pide interés abierto")


async def swing(*a):
    return [], 3

pages = kitchen_page.PageSeries(vwap_calc, oi_points, swing)
page, errors = run(pages.build("AAPL", 15, BARS[:200], {"vwap", "oi"}, None))
check("VWAP de una acción: la de la sesión regular, sin el ajuste de cripto",
      calls and calls[-1].get("session_of") and calls[-1]["apply_crypto_adjustment"] is False and "vwap" in page["lines"])
check("el interés abierto de una acción: «no aplica», sin pedirlo", "no aplica" in errors.get("oi", ""))

# el motor de App 1: el almacén de Alpaca de una acción del núcleo, solo con la suite
fs = kitchen.rt.fs
for root in (fs.ALPACA_STORE_DIR, fs.ALPACA_LIVE_DIR):
    for day in ("2026-11-26", "2026-11-27", "2026-11-30"):
        f = root / "TSTK" / day[:4] / f"TSTK_{day}.npz"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(b"")
kitchen._stores.clear()
check("con la suite, una acción del núcleo cuenta con su almacén de Alpaca para el order flow", kitchen.store_info("TSTK") == (True, 6))
kitchen.LIVE = False
kitchen._stores.clear()
check("en App 1 (sin LIVE) las acciones siguen sin almacén", kitchen.store_info("TSTK")[0] is False)
kitchen.LIVE = True

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if passed == len(results) else 1)
