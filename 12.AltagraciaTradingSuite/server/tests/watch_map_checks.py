# Pruebas sin conexion del mapa de la Watchlist (watch_map.py, 29/11/2026):
#   - la linea de 24 h de una moneda con sus velas de 15 min: apertura, un cierre cada 30 min hasta la ultima cerrada,
#     y el maximo y el minimo con la vela en curso;
#   - los tickers: los del scanner si estan al dia, si no los propios, a lo sumo una consulta cada 15 s;
#   - las velas de cada moneda se piden una vez por vela cerrada, y otra vez cuando cierra la siguiente;
#   - una moneda lenta responde sin su linea y la tiene en el pedido siguiente; una que falla se vuelve a pedir pasado
#     un minuto;
#   - la ruta: monedas validas, sin repetir, a lo sumo 80; y que main.py la usa.
# Uso, desde 12.AltagraciaTradingSuite\server:
#   C:\Python314\python.exe -B tests\watch_map_checks.py
import asyncio
import os
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_watchmap_"))
os.environ.update({"SUITE_DATA_DIR": str(TMP / "data"), "SUITE_RECORD": "0", "SUITE_OFFICIAL": "0", "SUITE_SWING": "0",
                   "SUITE_SCANNER": "0", "SUITE_BOT_URL": "http://127.0.0.1:9"})   # nadie escucha: nada sale
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import watch_map  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


Q = 900_000
# Domingo 29/11/2026 a las 20:07:30 en Colombia (01:07:30 UTC del 30/11)
NOW = 1796000850000
LAST_OPEN = NOW // Q * Q            # la vela en curso empezo aqui


def rows_until(last_open, n=97, base=100.0):
    """n velas de 15 min hasta la que empieza en last_open (la ultima, en curso), con precios que suben de a 0.1."""
    out = []
    for i in range(n):
        t = last_open - (n - 1 - i) * Q
        o = base + i * 0.1
        out.append({"timestamp": t, "open": o, "high": o + 0.5, "low": o - 0.4, "close": o + 0.1, "volume": 1.0,
                    "in_progress": t == last_open})
    return out


def ticker(sym, price, chg="0.0143"):
    return {"symbol": sym, "lastPrice": str(price), "price24hPcnt": chg, "turnover24h": "4909300000", "openInterest": "70000",
            "openInterestValue": "4183000000", "fundingRate": "0.0001", "fundingIntervalHour": "8", "bid1Price": str(price - 0.1),
            "ask1Price": str(price + 0.1), "prevPrice24h": "59188", "prevPrice1h": "60000"}


# ---------- La linea ----------
rows = rows_until(LAST_OPEN)
curve = watch_map.build_curve(rows, NOW)
closed = [r for r in rows if not r["in_progress"]]
check("la linea: un cierre cada 30 min, 48 puntos", curve and len(curve["closes"]) == 48, len(curve["closes"]) if curve else None)
check("la linea termina en la ultima vela cerrada", curve["closes"][-1] == closed[-1]["close"] and curve["last_t"] == closed[-1]["timestamp"])
check("la apertura es la de hace 24 h", curve["open24"] == [r for r in closed if r["timestamp"] >= NOW - 86_400_000][0]["open"])
check("el maximo y el minimo cuentan la vela en curso", curve["high24"] == rows[-1]["high"] and curve["low24"] < closed[0]["low"] + 1)
check("sin velas no hay linea", watch_map.build_curve([], NOW) is None and watch_map.build_curve(rows[-2:-1], NOW) is None)


# ---------- El mapa con Bybit falso ----------
class Fake:
    def __init__(self):
        self.now = NOW
        self.kline_calls = []
        self.ticker_calls = 0
        self.scanner = ({}, 0)
        self.slow = set()
        self.fail = set()

    async def klines(self, sym):
        self.kline_calls.append(sym)
        if sym in self.slow:
            await asyncio.sleep(0.3)
        if sym in self.fail:
            raise RuntimeError("Bybit: Too many visits")
        last = self.now // Q * Q
        return rows_until(last, base=60000.0 if sym == "BTCUSDT" else 1.0)

    async def tickers(self):
        self.ticker_calls += 1
        return [ticker("BTCUSDT", 60033.0), ticker("ETHUSDT", 1656.98, "0.0104"), {"symbol": "XYZUSDC", "lastPrice": "1"}]


async def map_checks():
    f = Fake()
    wm = watch_map.WatchMap(ticker_source=lambda: f.scanner, ticker_fetch=f.tickers, kline_fetch=f.klines, now=lambda: f.now, wait_s=0.1)
    out = await wm.view(["BTCUSDT", "ETHUSDT"])
    btc = out["coins"]["BTCUSDT"]
    check("sin scanner, los tickers propios", out["source"] == "bybit" and f.ticker_calls == 1)
    check("precio, cambio, volumen, funding e interes abierto", btc["price"] == 60033.0 and abs(btc["chg24"] - 0.0143) < 1e-9
          and btc["turnover24h"] == 4909300000.0 and btc["funding"] == 0.0001 and btc["oi_usd"] == 4183000000.0, btc)
    check("con su linea", len(btc.get("closes") or []) == 48 and "pending" not in btc)
    check("las velas de cada moneda, una vez", sorted(f.kline_calls) == ["BTCUSDT", "ETHUSDT"], f.kline_calls)

    f.now += 10_000
    await wm.view(["BTCUSDT", "ETHUSDT"])
    check("en la misma vela no se piden otra vez", len(f.kline_calls) == 2, f.kline_calls)
    check("los tickers propios valen 15 s", f.ticker_calls == 1)
    f.now += 6_000
    await wm.view(["BTCUSDT"])
    check("pasados 15 s, otra consulta de tickers", f.ticker_calls == 2)

    # Al cerrar la vela siguiente (y 5 s mas), se piden otra vez
    f.now = LAST_OPEN + Q + 4_000
    await wm.view(["BTCUSDT"])
    check("antes de los 5 s del cierre, todavia no", f.kline_calls.count("BTCUSDT") == 1)
    f.now = LAST_OPEN + Q + 6_000
    out = await wm.view(["BTCUSDT"])
    check("cerrada la vela siguiente, otra vez", f.kline_calls.count("BTCUSDT") == 2)
    check("y la linea llega a la vela que cerro", out["coins"]["BTCUSDT"]["last_t"] == LAST_OPEN)

    # El scanner al dia manda: no hay consulta propia
    f.scanner = ({"BTCUSDT": {"price": 60100.0, "chg24h": 0.015, "turnover24h": 1.0, "funding": 0.0002, "oi_usd": 2.0}}, f.now - 30_000)
    calls = f.ticker_calls
    out = await wm.view(["BTCUSDT"])
    check("con el scanner al dia, sus tickers", out["source"] == "scanner" and out["coins"]["BTCUSDT"]["price"] == 60100.0 and f.ticker_calls == calls)
    f.scanner = (f.scanner[0], f.now - 120_000)
    out = await wm.view(["BTCUSDT"])
    check("con el scanner atrasado, los propios", out["source"] == "bybit")

    # Una lenta responde sin linea y la tiene despues
    f.slow.add("SOLUSDT")
    out = await wm.view(["SOLUSDT"])
    check("una moneda lenta responde sin su linea", out["coins"]["SOLUSDT"].get("pending") is True and "closes" not in out["coins"]["SOLUSDT"])
    await asyncio.sleep(0.35)
    out = await wm.view(["SOLUSDT"])
    check("y la tiene en el pedido siguiente", len(out["coins"]["SOLUSDT"].get("closes") or []) == 48 and f.kline_calls.count("SOLUSDT") == 1)

    # Una que falla dice por que, y se vuelve a pedir pasado un minuto
    f.fail.add("DOGEUSDT")
    out = await wm.view(["DOGEUSDT"])
    d = out["coins"]["DOGEUSDT"]
    check("una que falla dice por que", "Too many visits" in (d.get("error") or "") and not d.get("pending"), d)
    f.now += 30_000
    await wm.view(["DOGEUSDT"])
    check("no se vuelve a pedir antes del minuto", f.kline_calls.count("DOGEUSDT") == 1)
    f.fail.discard("DOGEUSDT")
    f.now += 31_000
    out = await wm.view(["DOGEUSDT"])
    check("pasado el minuto, otra vez, y ya sin error", f.kline_calls.count("DOGEUSDT") == 2 and "error" not in out["coins"]["DOGEUSDT"])

    # Un scanner que se rompe no rompe el mapa
    def broken():
        raise RuntimeError("scanner sin datos")
    wm2 = watch_map.WatchMap(ticker_source=broken, ticker_fetch=f.tickers, kline_fetch=f.klines, now=lambda: f.now, wait_s=0.1)
    out = await wm2.view(["ETHUSDT"])
    check("un scanner que falla no rompe el mapa", out["coins"]["ETHUSDT"]["price"] == 1656.98)


asyncio.run(map_checks())


# ---------- La ruta ----------
check("monedas validas, sin repetir", watch_map.parse_symbols("btcusdt, ETHUSDT,BTCUSDT, x, SOL/USDT,XRPUSDC") == ["BTCUSDT", "ETHUSDT"])
check("a lo sumo 80", len(watch_map.parse_symbols(",".join(f"C{i:03d}USDT" for i in range(120)))) == 80)
f2 = Fake()
app = FastAPI()
app.include_router(watch_map.make_router(watch_map.WatchMap(ticker_fetch=f2.tickers, kline_fetch=f2.klines, now=lambda: f2.now, wait_s=0.5)))
client = TestClient(app)
r = client.get("/api/watch/map?symbols=BTCUSDT,ETHUSDT")
check("la ruta responde con las dos", r.status_code == 200 and set(r.json()["coins"]) == {"BTCUSDT", "ETHUSDT"}, r.text[:200])
r = client.get("/api/watch/map?symbols=nada")
check("sin monedas validas, 400", r.status_code == 400)
main_src = (HERE.parent / "main.py").read_text(encoding="utf-8")
check("main.py usa el mapa con los tickers del scanner", "watch_map.WatchMap(ticker_source=lambda: (SCANNER.tickers, SCANNER.tickers_at))" in main_src
      and "watch_map.make_router(WATCH_MAP)" in main_src)

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
sys.exit(0 if passed == len(results) else 1)
