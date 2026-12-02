# Pruebas sin conexión del gráfico de acciones en diferido (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 2):
#   - el reloj (17.5 minutos atrás) y el estado del mercado (abierto, antes de abrir, cerrado, medio día);
#   - las velas de cada marco: 1, 5 y 15 minutos en UTC, 1 y 4 horas desde las 09:30 con la última hasta el cierre, el
#     día desde la medianoche de Nueva York, la semana y el mes; los días pasados del histórico solo en la sesión regular
#     y guardados; hoy, del minuto a minuto y, dentro del minuto, de la cinta; sin el minuto a minuto, del histórico;
#   - que nada posterior al reloj se vea (velas, precio, cinta y mapa);
#   - el vivo del gráfico (stream), la cinta en órdenes (igual armada de a poco que de una vez) y el mapa;
#   - las rutas, la delegación de candles.klines, el precio de /api/ticker, el corte de los Elementos OF y los frenos
#     (interés abierto y bot).
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\stock_chart_checks.py
import asyncio
import os
import shutil
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_stock_chart_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["ORDERFLOW_STORE"] = str(TMP / "of" / "store")
os.environ["ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["SUITE_ALPACA_KEY_ID"] = "PKTESTKEY"
os.environ["SUITE_ALPACA_SECRET_KEY"] = "SECRETTEST"
os.environ["SUITE_ALPACA_FEED"] = "sip"
os.environ["SUITE_STOCKS"] = "0"
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import main  # noqa: E402  primero: así "main" es el de la suite (los módulos de App 1 suman su carpeta a sys.path)
import json  # noqa: E402

import numpy as np  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import alpaca_data as A  # noqa: E402
import alpaca_tape as T  # noqa: E402
import bot_routes  # noqa: E402
import candles  # noqa: E402
import market_routes  # noqa: E402
import stock_candles as SC  # noqa: E402
import stock_routes  # noqa: E402
import stocks as S  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def ms(iso: str) -> int:
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


DAY = "2026-11-24"                       # martes, horario de invierno: 09:30 = 14:30 UTC
OPEN = ms(f"{DAY}T14:30:00Z")
CLOSE = ms(f"{DAY}T21:00:00Z")
CLOCK = ms(f"{DAY}T15:10:30Z")           # 10:10:30 de Nueva York
NOW = [CLOCK + SC.STOCK_LAG_MS]
HOLIDAY = "2026-11-26"                   # Acción de Gracias
HALF = "2026-11-27"                      # cierra a las 13:00


async def fake_calendar(start, end):
    rows = []
    d = date.fromisoformat(start)
    while d.isoformat() <= end:
        if d.weekday() < 5 and d.isoformat() != HOLIDAY:
            rows.append({"date": d.isoformat(), "open": "09:30", "close": "13:00" if d.isoformat() == HALF else "16:00"})
        d += timedelta(days=1)
    return rows


cal = S.MarketCalendar(TMP / "data", fetch=fake_calendar, ny_offset=A.ny_offset_ms, now=lambda: NOW[0])
asyncio.run(cal.refresh(force=True))
paths = S.StockPaths(TMP / "of" / "alpaca")


class FakeFeed:
    def __init__(self):
        self.cursor = NOW[0] - SC.SIP_DELAY_MS          # el minuto a minuto llega hasta 16 minutos atrás
        self.paths = paths

    def frontier(self):
        return self.cursor

    def status(self):
        return {"cursor": self.cursor}

    def set_enabled(self, on):
        pass


feed = FakeFeed()
fetch_calls = []


async def fake_bars(symbol, timeframe, start, end, adjustment="split"):
    """El histórico de Alpaca: de 13:00 a 23:00 UTC (pre y post incluidos) en 1 y 15 minutos; la diaria a la medianoche
    de Nueva York. El precio sube 1 centavo por minuto desde 100 + el número del día."""
    fetch_calls.append((symbol, timeframe, start, end, adjustment))
    out = []
    d = datetime.fromtimestamp(start / 1000, tz=timezone.utc).date()
    while day_ms(d) < end:
        if d.weekday() < 5 and d.isoformat() != HOLIDAY:
            base = 100 + d.day
            if timeframe == "1Day":
                t = S.et_to_utc_ms(d.isoformat(), 0, A.ny_offset_ms)
                out.append({"t": t, "o": base, "h": base + 5, "l": base - 1, "c": base + 3.9, "v": 1e6})
            else:
                step = 1 if timeframe == "1Min" else 15
                for m in range(13 * 60, 23 * 60, step):
                    t = day_ms(d) + m * 60_000
                    if start <= t < end:
                        o = base + (m - 13 * 60) * 0.01
                        out.append({"t": t, "o": o, "h": o + 0.05, "l": o - 0.03, "c": o + 0.01, "v": 100.0 + m})
        d += timedelta(days=1)
    return out


def day_ms(d) -> int:
    return int(datetime(d.year, d.month, d.day, tzinfo=timezone.utc).timestamp() * 1000)


closes_calls = []


async def fake_closes(symbols, day):
    closes_calls.append((tuple(symbols), day))
    return {s: 100.0 + date.fromisoformat(day).day + 3.9 for s in symbols}


def new_source():
    src = SC.StockCandles(paths, cal, feed, now=lambda: NOW[0], fetch_bars=fake_bars)
    src._fetch_closes = fake_closes
    return src


# ---------- hoy: velas de 1 minuto del minuto a minuto y la cinta del núcleo ----------
bars_path = paths.live_bars(DAY)
bars_path.parent.mkdir(parents=True, exist_ok=True)
with open(bars_path, "w", encoding="utf-8") as fh:
    for sym in ("AAPL", "KO"):
        for k in range(150):                          # de 14:30 a 16:59 UTC: el archivo va más allá del reloj
            t = OPEN + k * 60_000
            o = 200 + k * 0.01 + (0 if sym == "AAPL" else 50)
            fh.write(json.dumps({"S": sym, "t": t, "o": o, "h": o + 0.05, "l": o - 0.04, "c": o + 0.02,
                                 "v": 1000.0 + k}) + "\n")

rng = np.random.default_rng(11)
marks = np.sort(rng.choice(np.arange(ms(f"{DAY}T14:41:00Z") * 2 // 1000, ms(f"{DAY}T15:20:00Z") * 2 // 1000),
                           2000, replace=False))
t_us = marks.astype(np.int64) * 500_000                       # trades en medios segundos
n = len(t_us)
side = rng.choice(np.array([1, -1, 0], np.int8), n, p=[0.47, 0.47, 0.06])
price = np.round(200 + np.cumsum(rng.normal(0, 0.01, n)), 2)
qty = rng.integers(1, 400, n).astype(np.int64)
flags = rng.choice(np.array([0, 0, 0, T.ISO, T.ODD | T.NOPRICE, T.NODELTA | T.NOPRICE, T.AUCTION | T.NODELTA]), n)
exch = rng.integers(1, 22, n).astype(np.uint8)
# un barrido ISO de compra en tres bolsas (a 300 y 500 microsegundos), una venta grande sola y otra después del reloj
extra = [(ms(f"{DAY}T15:05:00Z") * 1000 + 100, 200.10, 50_000, 1, T.exchange_code("P"), T.ISO),
         (ms(f"{DAY}T15:05:00Z") * 1000 + 400, 200.11, 50_000, 1, T.exchange_code("Q"), T.ISO),
         (ms(f"{DAY}T15:05:00Z") * 1000 + 900, 200.12, 50_000, 1, T.exchange_code("Z"), T.ISO),
         (ms(f"{DAY}T15:06:00Z") * 1000 + 250, 199.90, 80_000, -1, T.exchange_code("D"), 0),
         (ms(f"{DAY}T15:12:00Z") * 1000 + 250, 199.00, 900_000, -1, T.exchange_code("N"), 0)]
t_us = np.r_[t_us, [e[0] for e in extra]]
price = np.r_[price, [e[1] for e in extra]]
qty = np.r_[qty, [e[2] for e in extra]]
side = np.r_[side, [e[3] for e in extra]].astype(np.int8)
exch = np.r_[exch, [e[4] for e in extra]].astype(np.uint8)
flags = np.r_[flags, [e[5] for e in extra]]
order = np.argsort(t_us, kind="stable")
cols = {"t": t_us[order], "p": np.round(price[order] * T.PRICE_SCALE).astype(np.int64),
        "q": (qty[order] * T.QTY_SCALE).astype(np.int64), "side": side[order], "x": exch[order],
        "f": flags[order].astype(np.uint16), "bo": np.zeros(len(order), np.int16), "ao": np.zeros(len(order), np.int16)}
T.append_live(paths.live_rec("AAPL", DAY), cols)

src = new_source()

# ---------- el reloj y el mercado ----------
check("el reloj va 17.5 minutos atrás", src.clock() == NOW[0] - SC.STOCK_LAG_MS == CLOCK)
check("con la bolsa abierta: abierta, con su cierre", src.market_state(CLOCK) == {"state": "open", "close": CLOSE,
                                                                                  "half": False})
check("antes de abrir: la apertura de hoy", src.market_state(ms(f"{DAY}T13:00:00Z"))
      == {"state": "pre", "open": OPEN, "day": DAY})
sat = ms("2026-11-28T15:00:00Z")
check("el sábado: cerrada, abre el lunes a las 09:30", src.market_state(sat)
      == {"state": "closed", "open": ms("2026-11-30T14:30:00Z"), "day": "2026-11-30"})
check("el feriado: cerrada, abre el viernes", src.market_state(ms(f"{HOLIDAY}T15:00:00Z"))["day"] == HALF)
check("el medio día cierra a las 13:00", src.market_state(ms(f"{HALF}T16:00:00Z"))
      == {"state": "open", "close": ms(f"{HALF}T18:00:00Z"), "half": True})
check("después del cierre: cerrada hasta mañana", src.market_state(ms(f"{DAY}T21:30:00Z"))["day"] == "2026-11-25")
check("la sesión que se muestra: hoy desde la apertura, antes la anterior", src.session_day(CLOCK) == DAY
      and src.session_day(ms(f"{DAY}T13:00:00Z")) == "2026-11-23" and src.session_day(sat) == HALF)


def run(coro):
    return asyncio.run(coro)


# ---------- velas de 1 minuto: hoy, la vela en curso con la cinta, y nada después del reloj ----------
rows = run(src.candles("AAPL", "1", 3))
today = [r for r in rows if r["timestamp"] >= OPEN]
check("1m: hoy desde la apertura hasta el minuto del reloj",
      [r["timestamp"] for r in today] == [OPEN + k * 60_000 for k in range(41)], len(today))
check("1m: nada posterior al reloj", max(r["timestamp"] for r in rows) <= CLOCK)
check("1m: los minutos cerrados son las velas del minuto a minuto",
      today[3]["open"] == 200.03 and today[3]["volume"] == 1003.0 and not today[39]["in_progress"])
minute = ms(f"{DAY}T15:10:00Z")
sel = (cols["t"] >= minute * 1000) & (cols["t"] <= CLOCK * 1000)
ok_price = sel & ((cols["f"] & T.NOPRICE) == 0)
pp = cols["p"][ok_price] / T.PRICE_SCALE
last = today[-1]
check("1m: la vela en curso sale de la cinta hasta el reloj",
      last["in_progress"] and last["open"] == pp[0] and last["close"] == pp[-1] and last["high"] == pp.max()
      and last["low"] == pp.min() and abs(last["volume"] - cols["q"][sel].sum() / T.QTY_SCALE) < 1e-9,
      (last, pp[:3], cols["q"][sel].sum()))
past = [r for r in rows if r["timestamp"] < OPEN]
past_days = sorted({datetime.fromtimestamp(r["timestamp"] / 1000, tz=timezone.utc).date().isoformat() for r in past})
check("1m: los días anteriores son días de bolsa", past_days == ["2026-11-23"], past_days)
check("1m: los días anteriores, solo la sesión regular (390 minutos)",
      len(past) == 390 and past[0]["timestamp"] == ms("2026-11-23T14:30:00Z")
      and past[-1]["timestamp"] == ms("2026-11-23T20:59:00Z"))
calls = len(fetch_calls)
run(src.candles("AAPL", "1", 3))
check("los días anteriores quedan guardados (no se vuelven a pedir)", len(fetch_calls) == calls)

# ---------- 5 y 15 minutos ----------
r5 = [r for r in run(src.candles("AAPL", "5", 3)) if r["timestamp"] >= OPEN]
check("5m: velas desde las 14:30 UTC, la última en curso",
      [r["timestamp"] for r in r5] == [OPEN + k * 300_000 for k in range(9)] and r5[-1]["in_progress"]
      and not r5[-2]["in_progress"])
check("5m: la vela suma sus minutos", abs(r5[0]["volume"] - sum(1000.0 + k for k in range(5))) < 1e-9
      and r5[0]["open"] == today[0]["open"] and r5[0]["close"] == today[4]["close"])
r15 = run(src.candles("AAPL", "15", 30))
check("15m: nada posterior al reloj y la última termina después", r15[-1]["timestamp"] == ms(f"{DAY}T15:00:00Z")
      and r15[-1]["in_progress"])

# ---------- 1 y 4 horas desde la apertura; el día, la semana y el mes ----------
r60 = run(src.candles("AAPL", "60", 10))
prev_day = [r for r in r60 if r["timestamp"] < OPEN and r["timestamp"] >= ms("2026-11-23T00:00:00Z")]
check("1h: siete velas por sesión, desde las 09:30 de Nueva York",
      [r["timestamp"] for r in prev_day] == [ms("2026-11-23T14:30:00Z") + k * 3_600_000 for k in range(7)])
check("1h: la última de la sesión es de media hora (20:30 a 21:00, dos velas de 15 minutos)",
      abs(prev_day[-1]["volume"] - sum(100.0 + m for m in (20 * 60 + 30, 20 * 60 + 45))) < 1e-6, prev_day[-1])
check("1h: hoy, la vela de las 14:30 en curso con lo que va", r60[-1]["timestamp"] == OPEN and r60[-1]["in_progress"]
      and r60[-1]["close"] == last["close"])
r240 = run(src.candles("AAPL", "240", 10))
prev4 = [r["timestamp"] for r in r240 if ms("2026-11-23T00:00:00Z") <= r["timestamp"] < OPEN]
check("4h: dos velas por sesión, 14:30 y 18:30 UTC", prev4 == [ms("2026-11-23T14:30:00Z"), ms("2026-11-23T18:30:00Z")])
half4 = [r for r in r240 if r["timestamp"] >= ms(f"{HALF}T00:00:00Z")]
check("4h: sin velas después del reloj (el viernes de medio día no llegó)", not half4)
rD = run(src.candles("AAPL", "D", 10))
check("día: a la medianoche de Nueva York (05:00 UTC), hoy en curso",
      rD[-1]["timestamp"] == ms(f"{DAY}T05:00:00Z") and rD[-1]["in_progress"]
      and rD[-2]["timestamp"] == ms("2026-11-23T05:00:00Z"))
check("día: la vela de hoy junta los minutos de hoy", rD[-1]["open"] == today[0]["open"]
      and rD[-1]["close"] == last["close"])
rW = run(src.candles("AAPL", "W", 30))
check("semana: desde el lunes a la medianoche de Nueva York", rW[-1]["timestamp"] == ms("2026-11-23T05:00:00Z"))
rM = run(src.candles("AAPL", "M", 70))
check("mes: desde el día 1 a la medianoche de Nueva York", rM[-1]["timestamp"] == ms("2026-11-01T04:00:00Z"))

# ---------- sin el minuto a minuto: hoy sale del histórico ----------
feed.cursor = OPEN + 5 * 60_000
src2 = new_source()
before = len(fetch_calls)
r1 = [r for r in run(src2.candles("KO", "1", 1)) if r["timestamp"] >= OPEN]
used = [c for c in fetch_calls[before:] if c[1] == "1Min" and c[4] == "raw"]
check("sin el minuto a minuto, el histórico de hoy (sin ajuste) hasta el reloj",
      used and used[-1][3] <= NOW[0] - SC.SIP_DELAY_MS and r1 and r1[-1]["timestamp"] <= CLOCK, used[-1:])
check("y lo del minuto a minuto que ya llegó manda", r1[0]["open"] == 250.0)
feed.cursor = NOW[0] - SC.SIP_DELAY_MS

# ---------- el vivo del gráfico ----------
st = run(src.stream("AAPL", "15"))
check("stream: la vela anterior cerrada y la actual en curso, con la forma de Bybit",
      [k["confirm"] for k in st["klines"]] == [True, False] and st["klines"][-1]["start"] == ms(f"{DAY}T15:00:00Z")
      and set(st["klines"][0]) == {"start", "open", "high", "low", "close", "volume", "confirm"})
check("stream: el precio al reloj y su cambio contra el cierre anterior",
      st["price"] == last["close"] and st["prev_close"] == 100 + 23 + 3.9
      and abs(st["change_pct"] - round((last["close"] / (126.9) - 1) * 100, 3)) < 1e-9, st)

# ---------- la cinta ----------
def expected_tape(clock, limit=80):
    keep = (cols["t"] >= (clock - SC.TAPE_KEEP_MS) * 1000) & (cols["t"] <= clock * 1000)
    idx = np.nonzero(keep)[0]
    orders = []
    for i in idx.tolist():
        s = int(cols["side"][i])
        o = orders[-1] if orders else None
        if o and s != 0 and s == o["side"] and int(cols["t"][i]) - o["last_t"] <= SC.ORDER_GAP_US:
            o["last_t"] = int(cols["t"][i])
            o["items"].append(i)
        else:
            orders.append({"side": s, "last_t": int(cols["t"][i]), "items": [i]})
    usd = []
    for o in orders:
        it = o["items"]
        usd.append(sum(cols["p"][i] / T.PRICE_SCALE * cols["q"][i] / T.QTY_SCALE for i in it))
    thr = float(np.percentile(usd, SC.TAPE_PCT)) if len(usd) >= 50 else float("inf")
    rows_ = []
    for o, u in reversed(list(zip(orders, usd))):
        if u > thr and len(rows_) < limit:
            it = o["items"]
            ps = [cols["p"][i] / T.PRICE_SCALE for i in it]
            rows_.append({"t": int(cols["t"][it[0]]) // 1000, "usd": round(u), "trades": len(it), "p0": ps[0],
                          "p1": ps[-1], "x": "".join(sorted({T.exchange_letter(int(cols["x"][i])) for i in it}))})
    buy = sum(u for o, u in zip(orders, usd) if o["side"] > 0 and int(cols["t"][o["items"][0]]) // 1000 >= clock - 30_000)
    return rows_, thr, len(orders), round(buy)


tp = src.tape("AAPL")
want, thr, count, buy30 = expected_tape(CLOCK)
check("cinta: las órdenes grandes, de la más nueva a la más vieja, iguales a armarlas a mano",
      [(r["t"], r["usd"], r["trades"], r["p0"], r["p1"], r["x"]) for r in tp["orders"]]
      == [(r["t"], r["usd"], r["trades"], r["p0"], r["p1"], r["x"]) for r in want], (tp["orders"][:3], want[:3]))
check("cinta: el mínimo automático es el percentil 99 de 30 minutos", tp["auto"] and tp["min_usd"] == round(thr)
      and tp["count"] == count)
sweep = [r for r in tp["orders"] if r["t"] == ms(f"{DAY}T15:05:00Z")]
check("cinta: el barrido ISO de tres bolsas es una sola orden",
      len(sweep) == 1 and sweep[0]["trades"] == 3 and sweep[0]["x"] == "PQZ" and sweep[0]["iso"]
      and sweep[0]["side"] == "buy" and sweep[0]["levels"] == 3 and sweep[0]["lo"] == 200.10, sweep)
check("cinta: nada posterior al reloj", all(r["t"] <= CLOCK for r in tp["orders"])
      and not any(r["usd"] > 100_000_000 for r in tp["orders"]))
check("cinta: lo comprado en los últimos 30 s", tp["buy_30s"] == buy30, (tp["buy_30s"], buy30))
fixed = src.tape("AAPL", min_usd=5_000_000)
check("cinta: con un mínimo fijo, solo lo que lo pasa",
      [r["t"] for r in fixed["orders"]] == [ms(f"{DAY}T15:06:00Z"), ms(f"{DAY}T15:05:00Z")] and not fixed["auto"])
# armada de a poco (cada segundo, con el reloj avanzando) es igual que de una vez
inc = new_source()
for k in range(0, 95, 7):
    NOW[0] = CLOCK + SC.STOCK_LAG_MS - 90_000 + k * 1000
    inc.tape("AAPL")
NOW[0] = CLOCK + SC.STOCK_LAG_MS
a, b = inc.tape("AAPL"), new_source().tape("AAPL")
check("cinta: armada de a poco es igual que de una vez", a["orders"] == b["orders"] and a["count"] == b["count"]
      and a["min_usd"] == b["min_usd"], (len(a["orders"]), len(b["orders"])))
check("cinta: sin trades de la acción, vacía con su nota", src.tape("KO")["orders"] == [] and src.tape("KO")["note"])

# ---------- el mapa ----------
m = run(src.map_row("AAPL"))
check("mapa: el precio al reloj, el cierre anterior y el cambio",
      m["price"] == today[-2]["close"] and m["prev_close"] == 126.9 and m["live"] and m["day"] == DAY, m)
check("mapa: el hueco de la apertura", m["gap_pct"] == round((200.0 / 126.9 - 1) * 100, 3))
check("mapa: la línea de la sesión, un cierre cada 5 minutos y el último",
      m["line"][0] == today[0]["close"] and m["line"][-1] == today[-2]["close"] and m["step_ms"] == 300_000
      and len(m["line"]) == 9, (len(m["line"]), m["line"][-2:]))
NOW[0] = sat + SC.STOCK_LAG_MS
ms_sat = run(new_source().map_row("AAPL"))
check("mapa: con el mercado cerrado, la última sesión (el viernes de medio día)",
      ms_sat["day"] == HALF and not ms_sat["live"] and ms_sat["prev_close"] == 100 + 25 + 3.9
      and ms_sat["last_t"] == ms(f"{HALF}T17:59:00Z"), ms_sat)
NOW[0] = CLOCK + SC.STOCK_LAG_MS
closes_calls.clear()
src3 = new_source()
run(src3.prev_closes(["AAPL", "KO", "MSFT"]))
check("los cierres anteriores de varias acciones en un solo pedido, y guardados",
      closes_calls == [(("AAPL", "KO", "MSFT"), "2026-11-23")] and run(src3.prev_closes(["KO"])) == {"KO": 126.9}
      and len(closes_calls) == 1)

# ---------- las rutas ----------
reg = S.StockRegistry(TMP / "data")
reg.save(["AAPL"], ["KO"])


class FakeHistory:
    def status(self):
        return {"jobs": []}


app = FastAPI()
app.include_router(stock_routes.make_router(reg, cal, feed, FakeHistory(), src))
client = TestClient(app)
c = client.get("/api/stocks/clock").json()
check("ruta del reloj: el reloj, el atraso, Nueva York y el mercado",
      c["clock"] == CLOCK and c["lag_ms"] == SC.STOCK_LAG_MS and c["ny_offset_min"] == -300
      and c["market"]["state"] == "open")
s = client.get("/api/stocks/stream?symbols=AAPL,KO&interval=15m").json()
check("ruta del vivo: varias acciones a la vez, con el marco escrito como en el gráfico",
      s["interval"] == "15" and set(s["items"]) == {"AAPL", "KO"} and s["items"]["AAPL"]["price"] == last["close"])
check("ruta del vivo: un símbolo raro no pasa", client.get("/api/stocks/stream?symbols=AA$PL").status_code == 400)
tr = client.get("/api/stocks/tape/AAPL?limit=5").json()
check("ruta de la cinta: con la forma de la de cripto", tr["success"] and len(tr["orders"]) <= 5
      and {"t", "side", "qty", "usd", "p0", "p1", "lo", "hi", "levels", "trades"} <= set(tr["orders"][0]))
mp = client.get("/api/stocks/map").json()
check("ruta del mapa: el núcleo y las demás, con el mercado",
      [r["symbol"] for r in mp["rows"]] == ["AAPL", "KO"] and mp["rows"][0]["nucleo"] and not mp["rows"][1]["nucleo"]
      and mp["market"]["state"] == "open")

# ---------- candles, /api/ticker, el corte de los Elementos OF y los frenos ----------
candles.STOCK_SOURCE = src.candles
market_routes.STOCK_CLOCK = src.clock
main.STOCK_CANDLES = src
check("candles: una acción se reconoce y una moneda no", candles.is_stock("AAPL") and candles.is_stock("BRK.B")
      and not candles.is_stock("BTCUSDT") and not candles.is_stock("1000PEPEUSDT"))
check("candles.klines de una acción sale de la fuente en diferido",
      run(candles.klines("AAPL", "15", 3))[-1]["timestamp"] == ms(f"{DAY}T15:00:00Z"))
mc = TestClient(main.app)
H = {"Host": "127.0.0.1:13000"}
hist = mc.get("/api/historical/AAPL?interval=60&days=10", headers=H).json()
check("/api/historical de una acción: las velas en diferido", hist["success"]
      and hist["data"][-1]["timestamp"] == OPEN and max(r["timestamp"] for r in hist["data"]) <= CLOCK)
tk = mc.get("/api/ticker/AAPL", headers=H).json()
check("/api/ticker de una acción: el precio al reloj, marcado en diferido", tk["price"] == last["close"] and tk["delayed"])
check("el corte de los footprints y Elementos OF de una acción no pasa del reloj",
      market_routes._live_cut("AAPL", None) <= CLOCK and market_routes._live_cut("AAPL", CLOCK - 60_000) == CLOCK - 60_000)
vw = mc.get("/api/vwap/AAPL?interval=60&days=10", headers=H).json()
pts = vw["data"]
firsts = [p for i, p in enumerate(pts) if i == 0 or p["timestamp"] // 86_400_000 != pts[i - 1]["timestamp"] // 86_400_000]
check("VWAP de una acción: vuelve a empezar en cada sesión regular",
      len(firsts) >= 3 and all(p["session_start"] == p["timestamp"] and abs(p["vwap"] - p["typical_price"]) < 1e-9
                                for p in firsts) and vw["config"].get("session") == "regular"
      and vw["config"]["crypto_adjustment"] is False, [(p["timestamp"], p["vwap"]) for p in firsts[:3]])
inside = [p for p in pts if p["timestamp"] // 86_400_000 == firsts[-1]["timestamp"] // 86_400_000]
check("VWAP de una acción: dentro de la sesión suma desde su primera vela",
      all(p["session_start"] == firsts[-1]["timestamp"] for p in inside))
oi = mc.get("/api/open-interest/AAPL?interval=15", headers=H).json()
check("el interés abierto de una acción no se pide a Bybit", oi["success"] is False and oi["data"] == [])
try:
    bot_routes._symbol("AAPL")
    refused = False
except Exception as e:
    refused = "no van al bot" in str(getattr(e, "detail", e))
check("una acción nunca va al bot de Bybit", refused)

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if passed == len(results) else 1)
