# Pruebas sin conexión del scanner de acciones en diferido (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 4):
#   - las cuentas: el histórico diario (cierre anterior, ATR, 20 sesiones, volumen en dólares), el perfil de volumen por
#     cuarto de hora, el volumen esperado a una hora, las velas del día, las medidas y las reglas de cada lista;
#   - el universo: bolsas, precio y volumen mínimos, el tope, las del registro siempre, y guardado por sesión;
#   - el día: minuto a minuto hasta el reloj (nunca un pedido posterior), poniéndose al día de a una hora;
#   - las listas: entrar, seguir 30 minutos marcada y salir, con sus entradas y salidas anotadas; el spread al reloj y el
#     costo en R; la foto de cada 15 minutos; antes de abrir, la última sesión;
#   - las filas del mapa y las rutas (también /api/stocks/map con extra).
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\stock_scanner_checks.py
import asyncio
import gzip
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_stock_scanner_"))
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
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import stock_scanner as SS  # noqa: E402
import stock_routes  # noqa: E402

results = []
M = 60_000


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def ms(iso: str) -> int:
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


# ---------- las cuentas ----------
bars = [{"t": i, "o": 10, "h": 11 + (i == 24) * 4, "l": 9, "c": 10 + i * 0.1, "v": 1_000_000} for i in range(25)]
d = SS.daily_stats(bars)
check("histórico diario: cierre anterior, máximo de 20 sesiones y volumen promedio en dólares",
      d["prev_close"] == bars[-1]["c"] and d["hi20"] == 15 and abs(d["adv_usd"] - sum(b["c"] * 1e6 for b in bars[-20:]) / 20) < 1e-3)
trs = [max(b["h"] - b["l"], abs(b["h"] - a["c"]), abs(b["l"] - a["c"])) for a, b in zip(bars, bars[1:])]
check("histórico diario: ATR de 14 con el rango verdadero (también el salto contra el cierre anterior)",
      abs(d["atr_d"] - sum(trs[-14:]) / 14) < 1e-9 and max(trs[-14:]) > 2, d["atr_d"])
check("histórico diario: menos de 15 sesiones no da medidas", SS.daily_stats(bars[:10]) is None)

OPEN0 = ms("2026-11-23T14:30:00Z")
sess = [{"open": OPEN0, "close": OPEN0 + 390 * M}, {"open": OPEN0 + 86_400_000, "close": OPEN0 + 86_400_000 + 390 * M}]
b15 = []
for s in sess:
    for k in range(26):
        b15.append({"t": s["open"] + k * 15 * M, "h": 101, "l": 100, "c": 100.5, "v": 100.0 if k else 1000.0})
prof = SS.volume_profile(b15, sess)
check("perfil: volumen acumulado promedio a cada cuarto de hora", prof["cum"][0] == 1000 and prof["cum"][25] == 1000 + 25 * 100 and prof["days"] == 2)
check("perfil: un medio día no entra", SS.volume_profile(b15, [{"open": OPEN0, "close": OPEN0 + 210 * M}]) is None)
check("volumen esperado: lineal entre cuartos de hora", SS.expected_volume(prof["cum"], 22 * M + 30_000) == 1000 + 50)
check("volumen esperado: antes de abrir, nada", SS.expected_volume(prof["cum"], 0) is None)

st = {}
for k, c in enumerate([10, 10.2, 10.1, 10.3, 10.5, 10.6, 10.4]):
    SS.add_bar(st, {"t": OPEN0 + k * M, "o": c - 0.05, "h": c + 0.1, "l": c - 0.1, "c": c, "v": 100, "vw": c}, OPEN0)
SS.add_bar(st, {"t": OPEN0 + 2 * M, "o": 1, "h": 99, "l": 0.5, "c": 50, "v": 1e9}, OPEN0)
check("velas del día: apertura, máximo, mínimo, volumen y la línea cada 5 minutos; una vela repetida no se suma",
      st["o"] == 9.95 and st["h"] == 10.7 and st["l"] == 9.9 and st["v"] == 700 and st["line"] == [10, 10.6] and st["line_last"] == 10.4)

uni = {"prev_close": 10.0, "atr_d": 0.5, "hi20": 10.3, "lo20": 9.0, "profile": {"cum": [100.0] * 26, "atr15": 0.1}}
m = SS.metrics_of("XYZ", uni, st, 7 * M)
check("medidas: cambio, hueco, volumen relativo, recorrido en ATR y rompe el máximo de 20 sesiones",
      abs(m["chg"] - 0.04) < 1e-9 and abs(m["gap"] + 0.005) < 1e-9 and abs(m["rvol"] - 700 / (100 * 7 / 15)) < 1e-9 and abs(m["move_atr"] - 0.9) < 1e-9
      and m["break20"] == 1 and m["vwap_side"] == 1, m)
cfg = dict(SS.DEFAULT_CONFIG, min_dollar_today=0)
hits = SS.rule_hits(m, cfg)
check("reglas: en juego y tendencia con fuerza; sin hueco de 2 %", hits == {"enjuego": 1, "tendencia": 1}, hits)
check("reglas: un hueco de 3 % entra", "hueco" in SS.rule_hits(dict(m, gap=-0.03), cfg))
check("reglas: tendencia del otro lado de la VWAP no entra", "tendencia" not in SS.rule_hits(dict(m, vwap_side=-1), cfg))
try:
    SS.clean_config({"rvol_min": 0.5}, SS.DEFAULT_CONFIG)
    bad = False
except ValueError:
    bad = True
check("la configuración se valida campo por campo", bad)


# ---------- el scanner con un Alpaca falso ----------
DAY = "2026-11-24"
OPEN, CLOSE = ms(f"{DAY}T14:30:00Z"), ms(f"{DAY}T21:00:00Z")
PRIOR = [f"2026-11-{d:02d}" for d in (3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 17, 18, 19, 20, 21, 23)] + \
        [f"2026-10-{d:02d}" for d in (27, 28, 29, 30, 31)]
CLOCK = [OPEN + 40 * M + 20_000]
ASKED = []


class Cal:
    def bounds(self, day):
        if day == DAY or day in PRIOR:
            o = ms(f"{day}T14:30:00Z")
            return {"open": o, "close": o + 390 * M, "half": False}
        return None


class Reg:
    def all(self):
        return ["AAA", "LOW"]

    def nucleo(self):
        return ["AAA"]


class Cand:
    def clock(self):
        return CLOCK[0]

    def session_day(self, clock):
        return DAY if clock >= OPEN else "2026-11-23"


ASSETS = [{"symbol": s, "exchange": x, "tradable": True} for s, x in
          (("AAA", "NASDAQ"), ("BBB", "NYSE"), ("CCC", "ARCA"), ("OTCX", "OTC"), ("PENNY", "NYSE"), ("LOW", "NYSE"))]
PRICE = {"AAA": 100.0, "BBB": 50.0, "CCC": 20.0, "OTCX": 30.0, "PENNY": 2.0, "LOW": 40.0}
VOL = {"AAA": 1_000_000, "BBB": 1_000_000, "CCC": 2_000_000, "OTCX": 5_000_000, "PENNY": 50_000_000, "LOW": 1000}


async def fetch_assets():
    return ASSETS


async def fetch_bars(symbols, timeframe, start, end):
    ASKED.append((timeframe, start, end, len(symbols)))
    out = {}
    for s in symbols:
        rows = []
        if timeframe == "1Day":
            for i, day in enumerate(sorted(PRIOR)):
                t = ms(f"{day}T05:00:00Z")
                if start <= t < end:
                    rows.append({"t": t, "o": PRICE[s], "h": PRICE[s] * 1.02, "l": PRICE[s] * 0.98, "c": PRICE[s], "v": VOL[s], "vw": PRICE[s]})
        elif timeframe == "15Min":
            for day in PRIOR:
                o = ms(f"{day}T14:30:00Z")
                for k in range(26):
                    t = o + k * 15 * M
                    if start <= t < end:
                        rows.append({"t": t, "o": PRICE[s], "h": PRICE[s] + 0.2, "l": PRICE[s] - 0.2, "c": PRICE[s], "v": VOL[s] / 26})
        else:   # 1Min de hoy: BBB con mucho volumen y subiendo; AAA quieta; CCC con hueco de +3 %
            for k in range((start - OPEN) // M, (end - OPEN) // M):
                t = OPEN + k * M
                if t < OPEN or t >= CLOSE:
                    continue
                base = PRICE[s] * (1.03 if s == "CCC" else 1)
                c = base + (k * 0.04 if s == "BBB" else 0)
                v = VOL[s] / 390 * (6 if s == "BBB" else 1)
                rows.append({"t": t, "o": c, "h": c + 0.05, "l": c - 0.05, "c": c, "v": v, "vw": c})
        if rows:
            out[s] = rows
    return out


QUOTES = []


async def fetch_quote(sym, end):
    QUOTES.append(end)
    return {"bid": PRICE[sym] - 0.01, "ask": PRICE[sym] + 0.01}


LOOP = asyncio.new_event_loop()
run = LOOP.run_until_complete
sc = SS.StockScanner(TMP / "data" / "stocks", Reg(), Cal(), Cand(), now=lambda: CLOCK[0] + SS.SNAPSHOT_EVERY_MS,
                     fetch_assets=fetch_assets, fetch_bars=fetch_bars, fetch_quote=fetch_quote)
sc.config.update(min_adv_usd=10_000_000, min_dollar_today=1_000_000)
SS.ad.configured = lambda: True
run(sc.step())
u = sc.universe["stocks"]
check("universo: NYSE, Nasdaq y ARCA de 5 USD o más y con volumen suficiente; sin OTC ni centavos",
      {"AAA", "BBB", "CCC"} <= set(u) and "OTCX" not in u and "PENNY" not in u, sorted(u))
check("universo: las del registro entran siempre (LOW, poco volumen)", "LOW" in u)
check("universo: el histórico diario termina antes de la sesión", all(e <= ms(f"{DAY}T00:00:00Z") for tf, s, e, n in ASKED if tf in ("1Day", "15Min")))
check("universo: el perfil de volumen de las 10 sesiones anteriores", u["AAA"]["profile"]["days"] == 10 and u["AAA"]["profile"]["atr15"])
check("universo: guardado por sesión", (TMP / "data" / "stocks" / "scanner" / "universe" / f"{DAY}.json").exists())
first = [a for a in ASKED if a[0] == "1Min"]
check("el día: se pone al día de a una hora, y nunca pide un minuto posterior al reloj",
      first and all(e <= CLOCK[0] for tf, s, e, n in first) and sc.today["upto"] == (CLOCK[0] // M) * M, first)
check("el día: solo minutos enteros (el minuto en curso del reloj no entra)", sc.today["s"]["BBB"]["last_t"] == (CLOCK[0] // M) * M - M)
check("en juego: la de mucho volumen a su hora", sc.order["enjuego"][:1] == ["BBB"], sc.order)
check("hueco de apertura: la que abrió 3 % arriba", sc.order["hueco"] == ["CCC"], sc.order["hueco"])
check("tendencia con fuerza: rompe el máximo de 20 sesiones y sube desde la apertura sobre la VWAP", "BBB" in sc.order["tendencia"], sc.order)
check("mis acciones: las del registro", sc.order["mias"][:2] == ["AAA", "LOW"] or set(sc.order["mias"]) == {"AAA", "LOW"})
row = sc.row("BBB", "enjuego")
check("el spread al reloj y el costo en R de 1 ATR de 15 minutos",
      row["spread_bps"] and abs(row["cost_r"] - (0.02 / ((50 + 0) ) ) / (0.4 / row["price"])) < 0.05 and all(q <= CLOCK[0] for q in QUOTES), row)
check("cada fila dice por qué está", any("vol ×" in c["text"] for c in row["chips"]))
ev = (TMP / "data" / "stocks" / "scanner" / "events" / f"{DAY}.jsonl").read_text(encoding="utf-8").splitlines()
check("las entradas quedan anotadas con la hora del reloj", any(json.loads(x)["symbol"] == "BBB" and json.loads(x)["type"] == "entra" for x in ev))
check("la foto de las listas cada 15 minutos", (TMP / "data" / "stocks" / "scanner" / "log" / f"{DAY}.jsonl.gz").exists())

# deja de cumplir: sigue 30 minutos marcada y sale
old = fetch_bars


async def calm(symbols, timeframe, start, end):
    out = await old(symbols, timeframe, start, end)
    if timeframe == "1Min" and "CCC" in out:
        for r in out["CCC"]:
            r.update(o=20.0, h=20.05, l=19.95, c=20.0)
    return out
sc._fetch_bars = calm
sc.today["s"]["CCC"]["o"] = 20.0          # como si hubiera abierto sin hueco
CLOCK[0] += 10 * M
run(sc.step())
check("deja de cumplir: sigue en la lista, marcada", "CCC" in sc.order["hueco"] and sc.members["hueco"]["CCC"].get("grace"))
CLOCK[0] += 40 * M
run(sc.step())
run(sc.step())
check("… y a los 30 minutos sale, anotada", "CCC" not in sc.order["hueco"]
      and any(e["type"] == "sale" and e["symbol"] == "CCC" for e in sc.events))

rows = sc.map_rows(["BBB", "NADA"])
check("las filas del mapa de una acción del scanner", "BBB" in rows and "NADA" not in rows and rows["BBB"]["line"] and rows["BBB"]["from_scanner"])

# antes de abrir: la última sesión
sc2 = SS.StockScanner(TMP / "data2" / "stocks", Reg(), Cal(), Cand(), fetch_assets=fetch_assets, fetch_bars=fetch_bars, fetch_quote=fetch_quote)
check("sin pasos todavía no hay listas", sc2.order["enjuego"] == [])

# las rutas
app = FastAPI()
app.include_router(SS.make_router(sc))


class FakeCandles:
    def clock(self):
        return CLOCK[0]

    async def prev_closes(self, names, clock):
        return {}

    async def map_row(self, s, pc):
        return {"symbol": s}

    def market_state(self, clock):
        return {"state": "open"}


class FakeReg:
    def load(self):
        return {"nucleo": ["AAA"], "velas": []}


app.include_router(stock_routes.make_router(FakeReg(), Cal(), None, None, FakeCandles(), scanner=sc))
c = TestClient(app)
check("ruta: el estado", c.get("/api/stocks/scanner/status").json()["universe"] >= 4)
check("ruta: una lista", c.get("/api/stocks/scanner/list?lista=enjuego").json()["rows"][0]["symbol"] == "BBB")
check("ruta: una lista desconocida responde 400", c.get("/api/stocks/scanner/list?lista=nada").status_code == 400)
check("ruta: una acción", c.get("/api/stocks/scanner/stock/BBB").json()["daily"]["prev_close"] == 50.0)
check("ruta: una fuera del universo responde 404", c.get("/api/stocks/scanner/stock/ZZZZ").status_code == 404)
check("ruta: la configuración rechaza un valor fuera de rango", c.post("/api/stocks/scanner/config", json={"gap_min_pct": 99}).status_code == 400)
rows_map = c.get("/api/stocks/map?extra=BBB,AAA").json()["rows"]
check("ruta: el mapa suma las del scanner que no están en el registro", [r["symbol"] for r in rows_map] == ["AAA", "BBB"], rows_map)

passed = sum(1 for _, ok in results if ok)
print(f"\n{passed} de {len(results)} pasan")
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if passed == len(results) else 1)
