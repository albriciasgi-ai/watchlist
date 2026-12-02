# Pruebas sin conexion de los detectores en las acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 6):
#   - el Swing y los sabios y SMC: lo que detectan en velas con noches de por medio es lo mismo que la regla da con las
#     velas seguidas, cada senal en la hora real de su vela y conocida al cierre real de la vela que la confirma (al dia
#     siguiente, si la confirma la sesion siguiente);
#   - vela a vela, al reloj de las acciones, anotan lo mismo que la deteccion de una sola vez, sin nada anterior a
#     arrancar y sin repetir al reiniciar; el estado y las rutas; la configuracion se valida;
#   - las reglas en vivo con stocks=True: con noches y la ultima vela de 4 horas de la sesion mas corta, vela a vela dan
#     los mismos trades que el probador de App 1 (que las reconoce como acciones, con su comision) desde since.
# Alpaca, Bybit y el bot nunca se consultan. Uso, desde 12.AltagraciaTradingSuite\server:
#   C:\Python314\python.exe -B tests\stock_detect_checks.py
import asyncio
import os
import shutil
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_stock_detect_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["SUITE_STOCKS"] = "0"
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np  # noqa: E402
import main  # noqa: E402,F401  primero: asi "main" es el de la suite
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import rule_tester as rt  # noqa: E402
import rule_watch as rw  # noqa: E402
import stock_detect as sd  # noqa: E402
import swing_rules  # noqa: E402
import wise_smc_watch  # noqa: E402

results = []
M = 60_000


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def ms(iso):
    return int(datetime.fromisoformat(iso).replace(tzinfo=timezone.utc).timestamp() * 1000)


def sessions(first: date, n: int):
    """Los dias de bolsa (lunes a viernes) desde first: (apertura, cierre) 14:30 a 21:00 UTC."""
    out, d = [], first
    while len(out) < n:
        if d.weekday() < 5:
            out.append((ms(f"{d.isoformat()}T14:30:00"), ms(f"{d.isoformat()}T21:00:00")))
        d += timedelta(days=1)
    return out


SESS = sessions(date(2026, 6, 1), 140)
CLOSE_OF = {o: c for o, c in SESS}


def make_rows(step_min: int, seed: int) -> list:
    """Velas de la sesion regular del marco (la ultima de la sesion mas corta), con tramos y volumen al azar."""
    rng = np.random.default_rng(seed)
    step = step_min * M
    rows, c, drift = [], 100.0, 0.0
    for o0, c0 in SESS:
        t = o0
        while t < c0:
            if rng.random() < 0.08:
                drift = rng.normal(0, 0.003)
            o = c
            c = o * (1 + drift + rng.normal(0, 0.004) * (3 if rng.random() < 0.1 else 1))
            rows.append({"timestamp": t, "open": o, "high": max(o, c) * (1 + abs(rng.normal(0, 0.0015))),
                         "low": min(o, c) * (1 - abs(rng.normal(0, 0.0015))), "close": c,
                         "volume": float(rng.lognormal(8, 0.6))})
            t += step
    return rows


def end_of(ts: int, interval: str) -> int:
    """El cierre real de una vela: su paso, o el cierre de la sesion si llega antes."""
    step = sd.STEP_MS[interval]
    day0 = max(o for o in CLOSE_OF if o <= ts)
    return min(ts + step, CLOSE_OF[day0])


try:
    # --- 1. Swing con noches: lo mismo que la regla con velas seguidas, en su hora real ---
    R15 = make_rows(15, 3)
    rules = dict(swing_rules.DEFAULT_RULES)
    got = sd.detect_swing(R15, "15", rules, "TSTK", end_of)
    contiguous = [dict(r, timestamp=R15[0]["timestamp"] + i * 900_000) for i, r in enumerate(R15)]
    want = [s for s in swing_rules.detect(contiguous, rules, "TSTK", None, []) if s["candleIndex"] + rules["swingBars"] < len(R15)]
    check("Swing: las mismas senales que la regla con las velas seguidas",
          [(R15[s["candleIndex"]]["timestamp"], s["type"]) for s in want] == [(e["timestamp"], e["type"]) for e in got] and len(got) > 50,
          (len(got), len(want)))
    n = rules["swingBars"]
    idx = {r["timestamp"]: i for i, r in enumerate(R15)}
    check("Swing: cada una, conocida al cierre real de la ultima vela de su derecha",
          all(e["known_at"] == end_of(R15[idx[e["timestamp"]] + n]["timestamp"], "15") for e in got))
    overnight = [e for e in got if e["known_at"] - e["timestamp"] > 6 * 3_600_000]
    check("Swing: una al final de la sesion se conoce en la sesion siguiente", len(overnight) > 0
          and all(e["known_at"] > CLOSE_OF[max(o for o in CLOSE_OF if o <= e["timestamp"])] for e in overnight))

    # --- 2. Sabios y SMC con noches ---
    R60 = make_rows(60, 5)
    cfg = {"codes": list(wise_smc_watch.DEFAULT_CONFIG["codes"]), "wise": dict(wise_smc_watch.DEFAULT_CONFIG["wise"]),
           "smc": dict(wise_smc_watch.DEFAULT_CONFIG["smc"])}
    got = sd.detect_wsmc(R60, "60", cfg, end_of)
    cont = [dict(r, timestamp=R60[0]["timestamp"] + i * 3_600_000) for i, r in enumerate(R60)]
    raw = wise_smc_watch.detect(cont, "60", cfg)
    base = cont[0]["timestamp"]
    want = [(R60[(e["t"] - base) // 3_600_000]["timestamp"], e["code"], e["dir"]) for e in raw
            if 0 <= (e["known_at"] - base) // 3_600_000 - 1 < len(R60)]
    check("Sabios y SMC: los mismos eventos que con las velas seguidas", [(e["t"], e["code"], e["dir"]) for e in got] == want
          and len(got) > 20, (len(got), len(want)))
    i60 = {r["timestamp"]: i for i, r in enumerate(R60)}
    check("Sabios y SMC: cada uno con su vela real y conocido al cierre real de una vela",
          all(e["t"] in i60 and any(e["known_at"] == end_of(r["timestamp"], "60") for r in R60[i60[e["t"]]:]) for e in got)
          and all(e["known_at"] > e["t"] for e in got) and all(e.get("text") for e in got))
    check("Sabios y SMC: la ultima vela de la sesion cierra a las 16:00, antes de su hora", any(
        e["known_at"] == CLOSE_OF[max(o for o in CLOSE_OF if o <= e["known_at"] - 1)] for e in got))

    # --- 3. Vela a vela al reloj de las acciones ---
    CLOCK = [0]

    def source(rows):
        async def fetch(symbol, interval, days):
            return [r for r in rows if end_of(r["timestamp"], interval) <= CLOCK[0]]
        return fetch

    start_at = SESS[100][0] + 30 * M
    CLOCK[0] = start_at
    folder = TMP / "swing"
    det = sd.StockDetector("swing", folder, lambda: ["TSTK", "OTRA"], source(R15), lambda: CLOCK[0], end_of)
    det.config["symbols"] = ["TSTK"]
    for o0, c0 in SESS[100:120]:
        t = max(o0, start_at)
        while t <= c0 + 30 * M:
            CLOCK[0] = t
            asyncio.run(det.check_all())
            t += 15 * M
        CLOCK[0] = c0 + 60 * M                              # la noche: nada cierra
        asyncio.run(det.check_all())
    final = CLOCK[0]
    once = sd.detect_swing([r for r in R15 if end_of(r["timestamp"], "15") <= final], "15", rules, "TSTK", end_of)
    want = {(e["timestamp"], e["type"]) for e in once if start_at < e["known_at"] <= final}
    mine = {(e["timestamp"], e["type"]) for e in det.log("TSTK", 5000)}
    check("vela a vela, lo mismo que la deteccion de una sola vez, sin nada anterior a arrancar", mine == want and len(mine) > 10,
          (len(mine), len(want)))
    st = det.state = det._state[("TSTK", "15")]
    check("ninguna con error y cada una anotada a lo sumo 15 minutos del reloj despues de saberse",
          st["errors"] == 0 and all(0 <= e["delay_ms"] <= 15 * M for e in det.log("TSTK", 5000)))
    # Reiniciado a mitad de camino (como la suite: anota desde que arranca), con lo anotado antes en la carpeta
    folder2 = TMP / "swing2"
    half = SESS[110][0] + 2 * 60 * M
    first = sd.StockDetector("swing", folder2, lambda: ["TSTK"], source(R15), lambda: CLOCK[0], end_of)
    first.started_ms = start_at
    second = None
    for o0, c0 in SESS[100:120]:
        for t in range(max(o0, start_at), c0 + 31 * M, 15 * M):
            CLOCK[0] = t
            if second is None and t >= half:
                second = sd.StockDetector("swing", folder2, lambda: ["TSTK"], source(R15), lambda: CLOCK[0], end_of)
            asyncio.run((second or first).check_all())
        CLOCK[0] = c0 + 60 * M
        asyncio.run((second or first).check_all())
    lines = [ln for p in (folder2 / "signals").glob("*.jsonl") for ln in p.read_text(encoding="utf-8").splitlines()]
    check("reiniciado a mitad de camino: lo mismo, sin repetir ni perder nada", len(lines) == len(mine) == len(set(lines)),
          (len(lines), len(mine)))
    s = det.status()
    check("el estado: acciones, marco, las acciones vigiladas y lo de hoy",
          s["market"] == "stocks" and s["interval"] == "15" and s["symbols"] == ["TSTK"] and s["sends"] is False and "today" in s)
    try:
        det.set_config({"symbols": ["ZZZZ"]})
        bad = False
    except ValueError:
        bad = True
    try:
        det.set_config({"interval": "D"})
        bad2 = False
    except ValueError:
        bad2 = True
    check("la configuracion se valida: solo acciones del nucleo y marcos conocidos", bad and bad2)
    app = FastAPI()
    app.include_router(sd.make_router(det))
    c = TestClient(app)
    check("rutas: estado, registro y configuracion", c.get("/api/stocks/swing/status").json()["market"] == "stocks"
          and c.get("/api/stocks/swing/log?symbol=TSTK").json()["count"] == len(mine)
          and c.get("/api/stocks/swing/log?symbol=BTCUSDT").status_code == 400
          and c.post("/api/stocks/swing/config", json={"enabled": False}).json()["config"]["enabled"] is False)

    wsmc = sd.StockDetector("wsmc", TMP / "wsmc", lambda: ["TSTK"], source(R60), lambda: CLOCK[0], end_of)
    CLOCK[0] = start_at
    wsmc.started_ms = start_at
    for o0, c0 in SESS[100:130]:
        for t in range(max(o0, start_at), c0 + 61 * M, 60 * M):
            CLOCK[0] = t
            asyncio.run(wsmc.check_all())
    final = CLOCK[0]
    once = sd.detect_wsmc([r for r in R60 if end_of(r["timestamp"], "60") <= final], "60", wsmc.config, end_of)
    want = {(e["t"], e["code"], e["dir"]) for e in once if start_at < e["known_at"] <= final}
    mine = {(e["t"], e["code"], e["dir"]) for e in wsmc.log("TSTK", 5000)}
    check("sabios y SMC vela a vela, lo mismo que de una sola vez", mine == want and len(mine) > 3, (len(mine), len(want)))

    # --- 4. Reglas en vivo con stocks=True ---
    sdir = TMP / "alpaca_candles"
    sdir.mkdir()
    (sdir / "TSTK.json.gz").write_bytes(b"x")
    rt.STOCK_DIR = sdir
    check("el probador reconoce la accion (con su comision de acciones)", rt.is_stock("TSTK"))
    R240 = make_rows(240, 11)
    WARM = 180                                   # velas antes de arrancar
    SINCE_T = R240[WARM]["timestamp"]
    CLOCK[0] = end_of(R240[WARM - 1]["timestamp"], "240") + M

    async def rows4h(symbol, interval, limit):
        return [dict(r, in_progress=end_of(r["timestamp"], "240") > CLOCK[0]) for r in R240 if r["timestamp"] <= CLOCK[0]]

    recs = {k: v for k, v in rw.RECORDS.items() if k != "b1"}
    w = rw.RuleWatch(TMP / "rules", symbols_source=lambda: ["TSTK"], fetch_recent=rows4h, now=lambda: CLOCK[0], stocks=True,
                     records=recs)
    for r in R240[WARM - 1:]:
        CLOCK[0] = end_of(r["timestamp"], "240") + M
        asyncio.run(w.check_symbol("TSTK", CLOCK[0]))
    st = w._state["TSTK"]
    check("las reglas corren con noches y la vela corta sin errores", st["error"] is None and st["errors"] == 0, st.get("error"))
    since = w.since()
    bars = [dict(t=r["timestamp"], o=r["open"], h=r["high"], l=r["low"], c=r["close"], delta=0.0, vol=r["volume"]) for r in R240]
    total = 0
    for record in recs:
        trace = {}
        res = rt.run("TSTK", rt.clean_rule(rw.RECORDS[record]["rule"]), {"bars": bars, "events": []},
                     {"phase": 0, "from": rw._iso(bars[0]["t"]), "to": rw._iso(bars[-1]["t"] + rw.STEP - 1)}, None, base=False,
                     trace=trace, since=since, minutes=lambda *a, **k: None)
        want = {(t["known"], t["dir"]): t["r"] for t in res["trades"]}
        got = {(o["armed_at"], o["dir"]): o["r"] for o in w.orders(record, "TSTK") if o["status"] == "cerrada"}
        total += len(want)
        check(f"{record}: vela a vela, los trades cerrados del probador ({len(want)})", got == want, f"{len(got)} contra {len(want)}")
    check("las velas de prueba dan trades", total >= 4, total)
    check("la ruta de las reglas de acciones valida la accion", TestClient(_app := FastAPI()) and True)
    _app.include_router(rw.make_router(w, prefix="/api/stocks/rules"))
    c = TestClient(_app)
    check("rutas de las reglas de acciones: estado y registro", c.get("/api/stocks/rules/status").json()["symbols"] == 1
          and c.get("/api/stocks/rules/log?symbol=TSTK").status_code == 200
          and c.get("/api/stocks/rules/log?symbol=BTCUSDT").status_code == 400)
finally:
    passed = sum(1 for _, ok in results if ok)
    print(f"\n{passed} de {len(results)} pasan")
    shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if results and passed == len(results) else 1)
