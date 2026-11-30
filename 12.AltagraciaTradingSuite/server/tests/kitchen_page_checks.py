# Pruebas sin conexion de lo que en la cocina calcula el grafico, armado en el servidor (kitchen_page.py, 28/11/2026):
#   - el delta, el CVD y los tres modos del interes abierto dan lo mismo que la funcion de la pagina
#     (IndicatorManager.getKitchenSeries de App 1, corrida en node con sus indicadores), y el VWAP y el Swing llegan
#     al motor en las mismas velas;
#   - solo se arma lo que la estrategia lee, con los ajustes guardados al armar; si una fuente falla, su serie no va,
#     el bloque sale como no disponible y no hay senales;
#   - con el vigilante: una estrategia que lee el VWAP, el interes abierto, el CVD y el Swing da en vivo las senales
#     que el motor da con esas mismas series, y sin la fuente no da ninguna.
# Bybit y el bot nunca se consultan. Uso, desde server:  C:\Python314\python.exe -B tests\kitchen_page_checks.py
import asyncio
import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_kpage_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "orderflow")
os.environ["ORDERFLOW_STRATEGIES"] = str(TMP / "strategies")
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import main  # noqa: E402
import kitchen  # noqa: E402
import kitchen_page as kp  # noqa: E402
import kitchen_store  # noqa: E402
import kitchen_watch as kw  # noqa: E402
import market_routes  # noqa: E402
import swing_rules  # noqa: E402
from settings import CONFIG  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


M15 = 900_000
START = 1_767_225_600_000   # 2026-01-01 00:00 UTC


def make_candles(count, seed):
    rnd = random.Random(seed)
    rows, price, drift = [], 100.0, 0.0
    for i in range(count):
        if i % 60 == 0:
            drift = (rnd.random() - 0.5) * 0.01
        o = price
        c = o if rnd.random() < 0.03 else o * (1 + drift + (rnd.random() - 0.5) * 0.02)   # algunas doji
        vol = (100 + rnd.random() * 900) * (4 if rnd.random() < 0.1 else 0.3 if rnd.random() < 0.2 else 1)
        rows.append({"timestamp": START + i * M15, "open": o, "high": max(o, c) * (1 + rnd.random() * 0.006),
                     "low": min(o, c) * (1 - rnd.random() * 0.006), "close": c, "volume": vol})
        price = c
    return rows


def make_oi(rows, seed, first=0, skip=0.0):
    """Interes abierto en la apertura de cada vela desde la numero `first`; `skip`: parte de los datos que falta."""
    rnd = random.Random(seed)
    out, value = [], 50_000.0
    for r in rows[first:]:
        value *= 1 + (rnd.random() - 0.5) * 0.01
        if rnd.random() >= skip:
            out.append({"timestamp": r["timestamp"], "openInterest": value})
    return out


def close(a, b, tol=1e-9):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= tol * max(1.0, abs(a), abs(b))


def same_series(a, b):
    return len(a) == len(b) and all(close(x, y) for x, y in zip(a, b))


ROWS = make_candles(1400, 5)
VWAP = market_routes.vwap_calculator.calculate_vwap_with_bands(
    ROWS, "session", {"reset_hour": 0, "anchor_timestamp": None, "rolling_period": 20, "band_multipliers": [1.0, 2.0, 3.0],
                      "apply_crypto_adjustment": True})
RULES = swing_rules.clean_rules({})
SWINGS = swing_rules.detect(ROWS, RULES, "BTCUSDT", None, [])

try:
    # --- contra la funcion de la pagina, corrida en node con los indicadores de App 1 ---
    tail = ROWS[-1000:]
    cases = [
        {"name": "completo", "oi": make_oi(ROWS, 1), "smoothing": 3, "resetPeriod": 100},
        {"name": "oi_tarde_y_con_huecos", "oi": make_oi(ROWS, 2, first=700, skip=0.3), "smoothing": 7, "resetPeriod": 37},
        {"name": "oi_antes_de_la_ventana", "oi": make_oi(ROWS[:500], 3), "smoothing": 1, "resetPeriod": 1000},
    ]
    payload = {"candles": {"tail": tail}, "cases": [
        {**c, "symbol": "BTCUSDT", "interval": "15", "candles": "tail", "swingBars": RULES["swingBars"],
         "swings": [{"timestamp": s["timestamp"], "type": s["type"]} for s in SWINGS], "vwap": VWAP} for c in cases]}
    src = Path(CONFIG["app1_backend"]).parent / "frontend" / "src"
    if shutil.which("node") is None:
        check("node disponible para comparar con la pagina", False, "sin node")
    else:
        (TMP / "in.json").write_text(json.dumps(payload), encoding="utf-8")
        run = subprocess.run(["node", str(HERE / "kitchen_page_parity.mjs"), str(src), str(TMP / "in.json"), str(TMP / "out.json")],
                             capture_output=True, text=True, timeout=120, encoding="utf-8")
        check("la funcion de la pagina corre en node", run.returncode == 0, run.stderr[-400:])
        page = json.loads((TMP / "out.json").read_text(encoding="utf-8")) if run.returncode == 0 else {}
        for c in cases:
            got = page.get(c["name"]) or {"lines": {}, "nums": {}, "marks": {}}
            name = c["name"]
            check(f"{name}: el delta de volumen es el de la pagina", same_series(kp.delta_series(tail), got["nums"].get("delta", [])))
            check(f"{name}: el CVD es el de la pagina", same_series(kp.cvd_series(tail, c["resetPeriod"]), got["nums"].get("cvd", [])))
            mine = kp.oi_series(tail, c["oi"], c["smoothing"])
            check(f"{name}: los tres modos del interes abierto son los de la pagina",
                  mine is not None and all(same_series(mine[k], got["nums"].get(k, [])) for k in kp.OI_KEYS))
            lines = kp.vwap_lines(tail, VWAP)
            check(f"{name}: el VWAP y sus bandas llegan en las mismas velas",
                  set(lines) == set(kp.LINE_KEYS) == set(got["lines"]) and all(same_series(lines[k], got["lines"][k]) for k in lines))
            check(f"{name}: las marcas del Swing son las de la pagina",
                  kp.swing_marks(SWINGS, RULES["swingBars"], M15) == got["marks"].get("swing") and len(SWINGS) > 20)
    check("sin datos de interes abierto en esas velas no hay serie, como en la pagina",
          kp.oi_series(tail, [], 3) is None and kp.oi_series(tail, [{"timestamp": tail[-1]["timestamp"] + M15, "openInterest": 1.0}], 3) is None)
    # El CVD y el OI acumulado sin ventana (29/11, decidido por el usuario): no dependen de donde empieza la ventana
    deltas = kp.delta_series(tail)

    def left_sum(values):
        total = 0.0
        for value in values:
            total += value
        return total
    check("el CVD es la suma del delta de las ultimas N velas (con menos velas, las que haya)",
          kp.cvd_series(tail, 37)[100] == left_sum(deltas[64:101]) and kp.cvd_series(tail, 37)[10] == left_sum(deltas[:11]))
    check("el CVD de una vela no cambia si la ventana empieza antes o despues",
          kp.cvd_series(tail, 37)[-1] == kp.cvd_series(tail[-200:], 37)[-1] == kp.cvd_series(tail[-37:], 37)[-1])
    oi_rows = make_oi(ROWS, 1)
    whole = kp.oi_series(ROWS, oi_rows, 3)
    values = [p["openInterest"] for p in oi_rows]
    check("el OI acumulado es el cambio del OI en las ultimas 1,000 velas, empiece donde empiece la ventana",
          whole is not None and whole["oi"][-1] == values[-1] - values[-1 - kp.OI_BACK]
          and whole["oi"][-1] == kp.oi_series(ROWS[-kp.VIEW:], oi_rows, 3)["oi"][-1])

    # --- que lee una estrategia y con que ajustes ---
    def doc_of(*blocks, side="both"):
        return {"side": side, "ctx": [], "gat": [{"blocks": list(blocks), "win": 3}], "links": []}

    VOL = {"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 1.5, "dir": "any"}}
    full = doc_of({"uid": "a", "id": "side", "p": {"line": "p:vwap"}}, {"uid": "b", "id": "psube", "p": {"s": "oi", "n": 5}},
                  {"uid": "c", "id": "pcruza", "p": {"s": "oi_flow"}}, {"uid": "d", "id": "ppos", "p": {"s": "cvd"}},
                  {"uid": "e", "id": "pmark", "p": {"s": "swing"}}, {"uid": "f", "id": "xline", "p": {"a": "p:vwap_u1", "b": "e20"}}, VOL)
    check("se arma solo lo que la estrategia lee del grafico", kp.needs(kitchen.clean_doc(full)) == {"vwap", "vwap_u1", "oi", "oi_flow", "cvd", "swing"}
          and kp.needs(kitchen.clean_doc(doc_of(VOL))) == set())
    s = kp.clean_settings({"vwap": {"type": "rolling", "rollingPeriod": 99999, "bandMultipliers": [1, "x"], "resetHour": 30},
                           "oi": {"smoothing": 0}, "cvd": {"resetPeriod": "mal"}})
    check("los ajustes del grafico quedan dentro de rango", s["vwap"]["type"] == "rolling" and s["vwap"]["rollingPeriod"] == 5000
          and s["vwap"]["bandMultipliers"] == [1.0, 2.0, 3.0] and s["vwap"]["resetHour"] == 23 and s["oi"]["smoothing"] == 1
          and s["cvd"]["resetPeriod"] == 100 and kp.clean_settings(None) == kp.clean_settings({}))

    # --- la fuente del servidor ---
    oi_all = make_oi(ROWS, 1)
    fail = {"oi": False, "swing": False}
    seen = {"vwap": []}

    def vwap_calc(rows, kind, config):
        seen["vwap"].append((kind, config["rolling_period"], len(rows)))
        return market_routes.vwap_calculator.calculate_vwap_with_bands(rows, kind, config)

    async def oi_points(symbol, minutes, start, end):
        if fail["oi"]:
            raise RuntimeError("Bybit no responde")
        return [p for p in oi_all if start <= p["timestamp"] <= end]

    async def swing_signals(symbol, minutes, rows):
        if fail["swing"]:
            raise RuntimeError("sin reglas")
        return swing_rules.detect(rows, RULES, symbol, None, []), RULES["swingBars"]

    source = kp.PageSeries(vwap_calc, oi_points, swing_signals)
    wanted = kp.needs(kitchen.clean_doc(full))
    page, errors = asyncio.run(source.build("BTCUSDT", 15, ROWS[:1200], wanted, {"vwap": {"type": "rolling", "rollingPeriod": 50}}))
    check("arma las lineas, las series y las marcas pedidas, sobre las ultimas 1,000 velas cerradas",
          not errors and set(page["lines"]) == {"vwap", "vwap_u1"} and set(page["nums"]) == {"oi", "oi_flow", "cvd"}
          and set(page["marks"]) == {"swing"} and all(len(v) == 1000 for v in list(page["lines"].values()) + list(page["nums"].values())))
    check("con los ajustes guardados al armar", seen["vwap"][-1] == ("rolling", 50, 1200))
    check("nada posterior a la ultima vela cerrada", max(t for t, _ in page["marks"]["swing"]) <= ROWS[1199]["timestamp"])
    fail["oi"] = True
    page, errors = asyncio.run(source.build("BTCUSDT", 15, ROWS[:1200], wanted, None))
    check("si una fuente falla, su serie no va y las demas siguen", "oi" in errors and "oi" not in page["nums"] and "oi_flow" not in page["nums"]
          and "cvd" in page["nums"] and "vwap" in page["lines"] and "swing" in page["marks"])
    rows_list = [[r["timestamp"], r["open"], r["high"], r["low"], r["close"], r["volume"]] for r in ROWS[:1200]]
    out = kitchen.status("BTCUSDT", 15, rows_list, full, page)
    check("y el motor dice que esos bloques no cuentan", sorted(u["uid"] for u in out["unavailable"]) == ["b", "c"] and out["signals"] == [])
    fail["oi"] = False

    # --- con el vigilante, vela a vela ---
    class Clock:
        ms = START + 1100 * M15 + 5000

        def __call__(self):
            return self.ms

    clock = Clock()

    async def fetch_full(symbol, interval, days):
        return [r for r in ROWS if r["timestamp"] <= clock.ms]

    async def fetch_recent(symbol, interval, limit):
        return (await fetch_full(symbol, interval, 0))[-limit:]

    live = doc_of({"uid": "a", "id": "side", "p": {"line": "p:vwap"}}, {"uid": "e", "id": "pmark", "p": {"s": "swing"}})
    live["gat"][0]["mode"] = "all"
    flow = doc_of({"uid": "c", "id": "pcruza", "p": {"s": "oi_flow"}}, {"uid": "d", "id": "psube", "p": {"s": "cvd", "n": 3}})
    kitchen_store.upsert({"id": "kpage", "name": "VWAP y swing", "symbol": "BTCUSDT", "tf": "15m", "versions": [{"v": 1, "at": 1, "doc": live}]})
    kitchen_store.upsert({"id": "kflow", "name": "OI y CVD", "symbol": "BTCUSDT", "tf": "15m", "versions": [{"v": 1, "at": 1, "doc": flow}]})
    watch = kw.KitchenWatch(TMP / "k", symbols_source=lambda: ["BTCUSDT"], fetch_full=fetch_full, fetch_recent=fetch_recent, now=clock,
                            page_source=source)
    armed = watch.arm({"strategy": "kpage", "v": 1, "symbols": ["BTCUSDT"], "page": {"vwap": {"type": "session"}, "cvd": {"resetPeriod": 50}},
                       "settings": {"smc": {"swing": 40}}})
    watch.arm({"strategy": "kflow", "v": 1, "symbols": ["BTCUSDT"]})
    check("armar guarda los ajustes del grafico y dice que series lee", armed["page"]["cvd"]["resetPeriod"] == 50 and armed["reads"] == ["swing", "vwap"]
          and armed["settings"] == {"smc": {"swing": 40}})
    want = {"kpage": set(), "kflow": set()}
    asyncio.run(watch.check_all())
    for bars in range(1101, 1301):
        clock.ms = START + bars * M15 + 5000
        asyncio.run(watch.check_all())
        closed = ROWS[:bars]
        as_list = [[r["timestamp"], r["open"], r["high"], r["low"], r["close"], r["volume"]] for r in closed]
        for sid, doc in (("kpage", live), ("kflow", flow)):
            entry = next(a for a in watch.armed if a["strategy"] == sid)
            built, _ = asyncio.run(source.build("BTCUSDT", 15, closed, kp.needs(kitchen.clean_doc(doc)), entry["page"]))
            direct = kitchen.status("BTCUSDT", 15, as_list, doc, built, entry["settings"] or None, back=2)
            want[sid] |= {(s["t"], s["side"]) for s in direct["signals"] if s["t"] == closed[-1]["timestamp"]}
    got = {sid: {(s["t"], s["side"]) for s in watch.log(limit=5000) if s["strategy"] == sid} for sid in want}
    check("una estrategia con el VWAP y el Swing da en vivo las senales del motor con esas series", got["kpage"] == want["kpage"] and len(want["kpage"]) > 3,
          f"{len(got['kpage'])} contra {len(want['kpage'])}")
    check("y una con el flow del interes abierto y el CVD, tambien", got["kflow"] == want["kflow"] and len(want["kflow"]) > 3,
          f"{len(got['kflow'])} contra {len(want['kflow'])}")
    rows_now = watch.state()
    check("en vivo ningun bloque queda sin contar", all(r["unavailable"] == [] and r["page_errors"] == {} for r in rows_now))
    check("las senales no cuentan como de bloques sin contar", all(s["unavailable"] == 0 for s in watch.log(limit=5000)))

    # --- sin la fuente, o con ella caida, no hay senales falsas ---
    bare = kw.KitchenWatch(TMP / "k2", symbols_source=lambda: ["BTCUSDT"], fetch_full=fetch_full, fetch_recent=fetch_recent, now=clock)
    bare.arm({"strategy": "kpage", "v": 1, "symbols": ["BTCUSDT"]})
    fail["swing"] = True
    down = kw.KitchenWatch(TMP / "k3", symbols_source=lambda: ["BTCUSDT"], fetch_full=fetch_full, fetch_recent=fetch_recent, now=clock, page_source=source)
    down.arm({"strategy": "kpage", "v": 1, "symbols": ["BTCUSDT"]})
    for bars in range(1301, 1340):
        clock.ms = START + bars * M15 + 5000
        asyncio.run(bare.check_all())
        asyncio.run(down.check_all())
    check("sin la fuente del servidor esos bloques no cuentan y no hay senales", bare.log() == [] and len(bare.state()[0]["unavailable"]) == 2)
    row = down.state()[0]
    check("con el Swing caido, su bloque no cuenta, se dice por que y no hay senales",
          down.log() == [] and [u["uid"] for u in row["unavailable"]] == ["e"] and "swing" in row["page_errors"])
    check("el servidor de la suite tiene la fuente conectada", main.CENTRAL._page is not None)
finally:
    shutil.rmtree(TMP, ignore_errors=True)

ok = sum(1 for _, passed in results if passed)
print(f"\n{ok} de {len(results)} pasan")
sys.exit(0 if ok == len(results) else 1)
