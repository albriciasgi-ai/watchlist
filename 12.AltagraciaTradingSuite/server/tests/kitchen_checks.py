# Pruebas sin conexion de la central de estrategias en vivo (28/11/2026), paso 1: el vigilante.
#   - armar apunta a una version exacta, por moneda o por lista, y valida lo que recibe;
#   - vela a vela, anota las mismas senales que el motor de App 1 da de una sola vez con todas las velas (sin futuro);
#   - cada senal una vez; lo anterior a armar no cuenta; un reinicio no repite ni dispara senales viejas;
#   - si Bybit no da la vela o el almacen en vivo no llego, espera sin anotar nada;
#   - lo que solo calcula la pagina sale como no disponible y no da senales;
#   - lo que devuelve quien escucha una senal queda anotado, y si falla la senal no se repite;
#   - las rutas responden y nada se envia al bot.
# Bybit y el bot nunca se consultan; las estrategias y el almacen van a carpetas temporales. Uso, desde server:
#   C:\Python314\python.exe -B tests\kitchen_checks.py
import asyncio
import json
import os
import random
import shutil
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_kitchen_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "orderflow")     # ni el almacen ni las estrategias del usuario
os.environ["ORDERFLOW_STRATEGIES"] = str(TMP / "strategies")
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_SWING"] = "0"   # tambien apaga el vigilante de la central (SUITE_KITCHEN sigue a SUITE_SWING)
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"  # nadie escucha: el bot real nunca recibe nada
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from fastapi.testclient import TestClient  # noqa: E402
import main  # noqa: E402
import kitchen  # noqa: E402
import kitchen_store  # noqa: E402
import kitchen_watch as kw  # noqa: E402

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
        c = o * (1 + drift + (rnd.random() - 0.5) * 0.02)
        vol = (100 + rnd.random() * 900) * (4 if rnd.random() < 0.1 else 0.3 if rnd.random() < 0.2 else 1)
        rows.append({"timestamp": START + i * M15, "open": o, "high": max(o, c) * (1 + rnd.random() * 0.006),
                     "low": min(o, c) * (1 - rnd.random() * 0.006), "close": c, "volume": vol})
        price = c
    return rows


ALL = {"BTCUSDT": make_candles(1400, 1), "ETHUSDT": make_candles(1400, 2), "SOLUSDT": make_candles(1400, 3)}


class Clock:
    def __init__(self, bars, extra=5000):
        self.set(bars, extra)

    def set(self, bars, extra=5000):
        """`bars` velas cerradas y `extra` ms dentro de la siguiente."""
        self.ms = START + bars * M15 + extra

    def __call__(self):
        return self.ms


clock = Clock(1000)
hide_last = {"on": False}
calls = {"full": 0, "recent": 0}


def bybit_rows(symbol):
    rows = [r for r in ALL[symbol] if r["timestamp"] <= clock.ms]      # la ultima es la vela en curso
    if hide_last["on"]:
        return rows[:-2]                                               # Bybit todavia no trae la que acaba de cerrar
    return rows


async def fetch_full(symbol, interval, days):
    calls["full"] += 1
    return bybit_rows(symbol)


async def fetch_recent(symbol, interval, limit):
    calls["recent"] += 1
    return bybit_rows(symbol)[-limit:]


def doc_of(k=2.0, side="both", extra=None):
    blocks = [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": k, "dir": "any"}}] + (extra or [])
    return {"side": side, "ctx": [], "gat": [{"blocks": blocks, "win": 3}], "links": [], "exit": {"rr": 2}}


def strategy(sid, docs, name="Volumen alto"):
    return {"id": sid, "name": name, "symbol": "BTCUSDT", "tf": "15m",
            "versions": [{"v": i + 1, "at": 1000 + i, "doc": d} for i, d in enumerate(docs)]}


def new_watch(folder="k1", **more):
    return kw.KitchenWatch(TMP / folder, symbols_source=lambda: suite_coins, fetch_full=fetch_full, fetch_recent=fetch_recent,
                           now=clock, **more)


def engine_signals(symbol, doc, upto, back):
    """Lo que da el motor de App 1 de una sola vez con todas las velas hasta `upto`."""
    rows = [[r["timestamp"], r["open"], r["high"], r["low"], r["close"], r["volume"]] for r in ALL[symbol][:upto]]
    return {(s["t"], s["side"]) for s in kitchen.status(symbol, 15, rows, doc, back=back)["signals"]}


suite_coins = ["BTCUSDT", "ETHUSDT"]

try:
    kitchen_store.upsert(strategy("kvol", [doc_of(2.0), doc_of(3.0)]))
    kitchen_store.upsert(strategy("kpage", [doc_of(extra=[{"uid": "v", "id": "side", "p": {"line": "p:vwap"}}])], "Con VWAP"))
    kitchen_store.upsert(strategy("kflow", [doc_of(extra=[{"uid": "d", "id": "delta", "p": {}}])], "Con delta"))
    kitchen_store.upsert(strategy("kblank", [{"side": "long", "gat": [{"blocks": []}]}], "Vacia"))

    # --- armar ---
    watch = new_watch()
    bad = 0
    for body in ({"strategy": "no", "v": 1}, {"strategy": "kvol", "v": 9}, {"strategy": "kvol", "v": 1, "tf": "2h"},
                 {"strategy": "kvol", "v": 1, "symbols": ["btc"]}, {"strategy": "kvol", "v": 1, "symbols": []},
                 {"strategy": "kblank", "v": 1}, "texto"):
        try:
            watch.arm(body)
        except ValueError:
            bad += 1
    check("armar rechaza estrategia, version, marco, monedas o gatillo que no sirven", bad == 7 and watch.armed == [])
    armed = watch.arm({"strategy": "kvol", "v": 1, "tf": "15m", "symbols": ["BTCUSDT", "ETHUSDT"]})
    check("armar apunta a una version exacta y a un marco", armed["id"] == "kvol-v1-15m" and armed["v"] == 1 and armed["side"] == "both")
    check("lo armado queda en disco", json.loads((TMP / "k1" / "armed.json").read_text(encoding="utf-8"))["armed"][0]["id"] == armed["id"])

    # --- vela a vela contra el motor de una sola vez ---
    heard = []

    async def listener(signal):
        heard.append(signal["key"])
        if signal["symbol"] == "ETHUSDT":
            raise RuntimeError("fallo quien escucha")
        return {"status": "noted", "why": "prueba"}

    watch.listeners.append(listener)
    asyncio.run(watch.check_all())
    check("la primera revision muestra el estado y no anota nada", watch.log() == [] and all(r["ready"] for r in watch.state()))
    for bars in range(1001, 1121):
        clock.set(bars)
        asyncio.run(watch.check_all())
        asyncio.run(watch.check_all())     # otra vuelta en la misma vela no agrega nada
    got = {(s["symbol"], s["t"], s["side"]) for s in watch.log(limit=5000)}
    want = set()
    for symbol in ("BTCUSDT", "ETHUSDT"):
        want |= {(symbol, t, side) for t, side in engine_signals(symbol, doc_of(2.0), 1120, 121) if t + M15 > START + 1000 * M15 + 5000}
    check("vela a vela anota las senales que el motor da de una sola vez", got == want and len(want) > 10, f"{len(got)} contra {len(want)}")
    check("cada senal una sola vez", len(watch.log(limit=5000)) == len(got) == len(heard))
    pairs = {(sym, t) for sym, t, side in got if (sym, t, -side) in got}
    check("una senal dice si la misma vela dio largo y corto (02/12)",
          all(s["both"] == ((s["symbol"], s["t"]) in pairs) for s in watch.log(limit=5000)), f"{len(pairs)} velas dobles")
    check("ninguna senal es anterior a armar", min(s["known_at"] for s in watch.log(limit=5000)) > START + 1000 * M15 + 5000)
    check("cada una se anota al cerrar su vela, sin atraso", all(s["known_at"] == s["t"] + M15 and s["late"] == 0 and s["delay_ms"] == 5000
                                                                for s in watch.log(limit=5000)))
    check("la version armada es la 1 aunque haya otra guardada", all(s["v"] == 1 for s in watch.log(limit=5000))
          and engine_signals("BTCUSDT", doc_of(3.0), 1120, 121) != engine_signals("BTCUSDT", doc_of(2.0), 1120, 121))
    btc = [s for s in watch.log("BTCUSDT", 5000)]
    eth = [s for s in watch.log("ETHUSDT", 5000)]
    check("lo que devuelve quien escucha queda anotado con la senal", all(s["actions"] and s["actions"][0]["status"] == "noted" for s in btc))
    check("si quien escucha falla, queda el error y la senal no se repite", all(s["actions"][0]["status"] == "error" for s in eth))
    check("las velas se piden completas al empezar y cada 6 horas; entre medio, solo las ultimas", calls["full"] == 2 * (1 + 120 // 24) and calls["recent"] > 200, str(calls))
    day_files = sorted(p.name for p in (TMP / "k1" / "signals").glob("*.jsonl"))
    check("el registro va por dia en que se supo", len(day_files) >= 1 and all(len(n) == 16 for n in day_files))

    # --- la lectura de cada senal, para el journal (02/12) ---
    readings = {}
    for path in (TMP / "k1" / "readings").glob("*.jsonl"):
        for line in path.read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            readings[row["key"]] = row
    logged_all = watch.log(limit=5000)
    check("cada senal anota la lectura de su estrategia, aparte", set(readings) == {s["key"] for s in logged_all}
          and all("state" not in s for s in logged_all))
    check("la lectura es del lado de la senal, en su vela, con su tira",
          all(readings[s["key"]]["state"]["side"] == s["side"] and readings[s["key"]]["state"]["signal"]
              and readings[s["key"]]["sig_t"] == s["t"] == readings[s["key"]]["t"] and readings[s["key"]]["bars_after"] == 0
              and readings[s["key"]]["state"]["trail"]["sig"][-1] == "1" for s in logged_all))
    check("y dice cada bloque: el del paso se cumplio en esa vela",
          all(readings[s["key"]]["state"]["blocks"] == {"g": 0} for s in logged_all))
    one = btc[0]
    watch._append(watch._day_file(one["known_at"], "actions"), {"key": one["key"], "kind": "auto", "status": "sent", "order_id": "OID-1"})
    found = watch.order_reading("OID-1", None, one["known_at"] + 60_000)
    check("la orden de la semiautomatica lleva a su senal y a su lectura",
          found and found["signal"]["key"] == one["key"] and found["reading"]["key"] == one["key"] and found["action"]["order_id"] == "OID-1")
    check("una orden que no salio de la semiautomatica no tiene lectura", watch.order_reading("OTRA", None, one["known_at"]) is None)
    last_close = START + 1120 * M15
    snap = watch.snapshot("BTCUSDT", last_close + 1000, "Buy")
    check("al decidir una orden manual, el estado de cada estrategia armada en esa moneda, del lado de la orden",
          len(snap) == 1 and snap[0]["t"] == START + 1119 * M15 and snap[0]["state"]["side"] == 1 and snap[0]["state"].get("trail")
          and snap[0]["other"]["side"] == -1)
    before_close = watch.snapshot("BTCUSDT", last_close - 1, "Sell")
    check("nunca una vela que cerro despues de decidir: toma la anterior",
          len(before_close) == 1 and before_close[0]["t"] == START + 1118 * M15 and before_close[0]["state"]["side"] == -1)
    check("una moneda sin estrategias armadas no trae nada", watch.snapshot("SOLUSDT", last_close + 1000, "Buy") == [])
    check("la foto dice si el lado es el de la orden", snap[0]["same_side"] is True and before_close[0]["same_side"] is True)
    st_btc = watch._state[("kvol-v1-15m", "BTCUSDT")]
    saved_now = st_btc["now"]
    st_btc["now"] = {**saved_now, "sides": [x for x in saved_now["sides"] if x["side"] == 1]}   # como una de solo largos
    one_side = watch.snapshot("BTCUSDT", last_close + 1000, "Sell")
    st_btc["now"] = saved_now
    check("una estrategia de solo largos ante un corto da su lado y dice que no es el de la orden",
          one_side[0]["state"]["side"] == 1 and one_side[0]["same_side"] is False and one_side[0]["other"] is None)

    # --- el estado ---
    rows = watch.state()
    check("el estado trae una fila por estrategia, moneda y lado", len(rows) == 4 and {r["side"] for r in rows} == {1, -1}
          and all(r["stepsTotal"] == 1 and r["t"] == START + 1119 * M15 for r in rows))
    check("lo mas avanzado va primero", [r["rank"] for r in rows] == sorted((r["rank"] for r in rows), reverse=True))
    # La tira de los Semaforos (01/12): las ultimas TRAIL velas de cada fila, capa por capa, la ultima la de ahora
    check("cada fila trae su tira de las ultimas velas", all(r.get("trail") and r["trail"]["n"] == kw.TRAIL and len(r["trail"]["sig"]) == kw.TRAIL
                                                           and r["trail"]["t"] == START + (1120 - kw.TRAIL) * M15 for r in rows))
    check("la ultima columna de la tira es el estado de ahora",
          all(r["trail"]["sig"][-1] == ("1" if r["signal"] else "0") and r["trail"]["near"][-1] == ("1" if r["near"] else "0")
              and all(s["live"][-1] == ("1" if now["live"] else "0") and s["have"][-1] == str(min(9, now["have"]))
                      for s, now in zip(r["trail"]["steps"], r["steps"])) for r in rows))
    in_trail = {(r["symbol"], r["trail"]["t"] + k * M15, r["side"]) for r in rows for k, c in enumerate(r["trail"]["sig"]) if c == "1"}
    logged = {(s["symbol"], s["t"], s["side"]) for s in watch.log(limit=5000) if s["t"] >= START + (1120 - kw.TRAIL) * M15}
    check("las senales de la tira son las anotadas en esas velas", in_trail == logged and in_trail, f"{len(in_trail)} contra {len(logged)}")
    status = watch.status()
    check("el vigilante dice que solo registra", status["sends"] is False and status["armed"] == 1 and status["pairs"] == 2)

    # --- reinicio: no repite ni dispara senales viejas ---
    clock.set(1140)
    again = new_watch()
    before = len(again.log(limit=5000))
    asyncio.run(again.check_all())
    check("tras reiniciar lee lo anotado y lo armado", before == len(got) and again.armed[0]["id"] == "kvol-v1-15m")
    check("lo que cerro con la suite apagada no se dispara al volver", len(again.log(limit=5000)) == before)
    for bars in range(1141, 1161):
        clock.set(bars)
        asyncio.run(again.check_all())
    fresh = {(s["symbol"], s["t"], s["side"]) for s in again.log(limit=5000)} - got
    want2 = set()
    for symbol in ("BTCUSDT", "ETHUSDT"):
        want2 |= {(symbol, t, side) for t, side in engine_signals(symbol, doc_of(2.0), 1160, 30) if t + M15 > START + 1140 * M15 + 5000}
    check("y sigue anotando solo lo que cierra desde que arranco", fresh == want2 and want2, f"{len(fresh)} contra {len(want2)}")

    # --- una pausa corta se recupera, marcada como tarde ---
    clock.set(1164)
    asyncio.run(again.check_all())
    late = [s for s in again.log(limit=5000) if s["late"] > 0]
    want3 = {(symbol, t, side) for symbol in ("BTCUSDT", "ETHUSDT") for t, side in engine_signals(symbol, doc_of(2.0), 1164, 4)
             if START + 1160 * M15 < t + M15 < START + 1164 * M15}
    check("una pausa corta se recupera y la senal lleva su atraso", {(s["symbol"], s["t"], s["side"]) for s in late} == want3)

    # --- Bybit todavia no da la vela ---
    clock.set(1165)
    hide_last["on"] = True
    n0 = len(again.log(limit=5000))
    waiting = asyncio.run(again.check_all())
    check("si Bybit no da la vela recien cerrada espera sin anotar", waiting is True and len(again.log(limit=5000)) == n0
          and any(r.get("waiting") for r in again.state()))
    hide_last["on"] = False

    # --- las velas del detalle de los Semaforos (01/12) ---
    from fastapi import FastAPI  # noqa: E402
    mini = FastAPI()
    mini.include_router(kw.make_router(again))
    with TestClient(mini) as client:
        before = dict(calls)
        got = client.get("/api/central/candles/BTCUSDT?tf=15m&n=40").json()
        kept = again._candles[("BTCUSDT", "15m")]["rows"]
        check("las velas del detalle son las ultimas que guarda el vigilante, todas cerradas",
              got["candles"] == [[r["timestamp"], r["open"], r["high"], r["low"], r["close"]] for r in kept[-40:]]
              and all(c[0] + M15 <= clock.ms for c in got["candles"]))
        check("y no le piden nada a Bybit", calls == before, str(calls))
        sol = client.get("/api/central/candles/SOLUSDT?tf=1h&n=10")
        check("una moneda o un marco que no vigila se piden una vez", sol.status_code == 200 and len(sol.json()["candles"]) == 10
              and calls["full"] == before["full"] + 1)
        client.get("/api/central/candles/SOLUSDT?tf=1h&n=10")
        check("y despues quedan guardados", calls["full"] == before["full"] + 1)
        check("una moneda o un marco malos responden 400", client.get("/api/central/candles/btc?tf=15m").status_code == 400
              and client.get("/api/central/candles/BTCUSDT?tf=9h").status_code == 400)
        check("n va de 5 a 300 velas", len(client.get("/api/central/candles/BTCUSDT?tf=15m&n=1").json()["candles"]) == 5)

    # --- por lista: todas las de la suite, y una moneda que llega despues ---
    clock.set(1170)
    lists = new_watch("k2")
    entry = lists.arm({"strategy": "kvol", "v": 2, "symbols": "all"})
    check("armar con \"all\" vigila las monedas de la suite", lists.symbols_of(entry) == ["BTCUSDT", "ETHUSDT"] and entry["tf"] == "15m")
    asyncio.run(lists.check_all())
    suite_coins.append("SOLUSDT")
    for bars in range(1171, 1200):
        clock.set(bars)
        asyncio.run(lists.check_all())
    sol = [s for s in lists.log("SOLUSDT", 5000)]
    check("una moneda agregada a la suite entra sola y cuenta desde que llega", sol and min(s["known_at"] for s in sol) > START + 1171 * M15
          and {(t, sd) for t, sd in engine_signals("SOLUSDT", doc_of(3.0), 1199, 28) if t + M15 > START + 1171 * M15 + 5000}
          == {(s["t"], s["side"]) for s in sol})
    lists.arm({"strategy": "kvol", "v": 2, "symbols": ["BTCUSDT"]})
    check("armar otra vez la misma cambia sus monedas", [r["symbol"] for r in lists.state()] == ["BTCUSDT", "BTCUSDT"] and len(lists.armed) == 1)
    check("desarmar la quita", lists.disarm("kvol-v2-15m") == 1 and lists.armed == [] and lists.state() == [])
    suite_coins.remove("SOLUSDT")

    # --- lo que solo calcula la pagina, y el order flow ---
    clock.set(1200)
    page = new_watch("k3")
    page.arm({"strategy": "kpage", "v": 1, "symbols": ["BTCUSDT"]})
    for bars in range(1200, 1240):
        clock.set(bars)
        asyncio.run(page.check_all())
    row = page.state()[0]
    check("un bloque que lee el VWAP del grafico sale como no disponible en vivo", [u["why"] for u in row["unavailable"]] == ["page"])
    check("y no da senales falsas", page.log() == [])

    until = {"ms": 0}
    flow = new_watch("k4", flow_until=lambda symbol: until["ms"])
    flow.arm({"strategy": "kflow", "v": 1, "symbols": ["BTCUSDT"]})
    clock.set(1240)
    until["ms"] = START + 1240 * M15 - 60_000      # al almacen en vivo le falta el ultimo minuto de la vela
    waiting = asyncio.run(flow.check_all())
    check("con order flow espera a que el almacen tenga la vela", waiting is True and flow.state()[0]["waiting"] == "el order flow de la vela")
    until["ms"] = START + 1240 * M15
    waiting = asyncio.run(flow.check_all())
    row = flow.state()[0]
    check("sin almacen de trades el bloque de order flow no cuenta, y se dice", waiting is False and [u["why"] for u in row["unavailable"]] == ["none"])
    clock.set(1241, kw.FLOW_WAIT_MS + 1000)
    until["ms"] = START + 1240 * M15
    asyncio.run(flow.check_all())
    check("pasada la espera evalua igual y lo marca", flow.state()[0]["flow_late"] is True)

    # --- huecos y un archivo danado ---
    check("una vela que falta se nota", kw.has_gap(ALL["BTCUSDT"][:50] + ALL["BTCUSDT"][51:100], M15) and not kw.has_gap(ALL["BTCUSDT"][:100], M15))
    (TMP / "k5").mkdir()
    (TMP / "k5" / "armed.json").write_text("{roto", encoding="utf-8")
    broken = new_watch("k5")
    check("un armed.json danado no se da por bueno", broken.armed == [] and broken.armed_error)
    broken.arm({"strategy": "kvol", "v": 1, "symbols": ["BTCUSDT"]})
    check("al armar de nuevo, el danado queda copiado aparte", len(list((TMP / "k5").glob("armed.danado-*.json"))) == 1 and not broken.armed_error)

    # --- un solo proceso vigila por carpeta ---
    first, second = new_watch("k6"), new_watch("k6")
    check("un solo proceso toma la carpeta", first._take_lock() and not second._take_lock())
    first._release_lock()
    check("y el otro la toma al soltarse", second._take_lock())
    second._release_lock()

    # --- rutas ---
    with TestClient(main.app, base_url="http://127.0.0.1:13000") as client:
        st = client.get("/api/central/status").json()
        check("la ruta de estado dice que no envia y que esta apagado en las pruebas", st["sends"] is False and st["env_off"] is True and st["watching"] is False)
        check("las estrategias guardadas se leen por las rutas de App 1", {x["id"] for x in client.get("/api/kitchen/strategies").json()["list"]} >= {"kvol", "kpage"})
        r = client.post("/api/central/arm", json={"strategy": "kvol", "v": 2, "tf": "1h", "symbols": ["BTCUSDT"]})
        check("armar por la ruta", r.status_code == 200 and r.json()["armed"]["id"] == "kvol-v2-1h")
        check("un cuerpo malo responde 400", client.post("/api/central/arm", json={"strategy": "kvol", "v": 2, "tf": "9h"}).status_code == 400
              and client.post("/api/central/disarm", json={}).status_code == 400)
        check("lo armado, el estado y el registro responden", len(client.get("/api/central/armed").json()["armed"]) == 1
              and client.get("/api/central/state").json()["rows"][0]["ready"] is False
              and client.get("/api/central/log").json()["signals"] == [] and client.get("/api/central/log?day=mal").status_code == 400)
        check("el estado de la suite trae la central", client.get("/api/suite/status").json().get("central", {}).get("armed") == 1)
        check("desarmar todo", client.post("/api/central/disarm", json={"all": True}).json()["removed"] == 1)
        body = {"tf": 15, "candles": [[r["timestamp"], r["open"], r["high"], r["low"], r["close"], r["volume"]] for r in ALL["BTCUSDT"][:600]],
                "doc": doc_of(2.0), "view": 300}
        ev = client.post("/api/kitchen/evaluate/BTCUSDT", json=body).json()
        check("la cocina de la suite evalua con el motor de App 1", ev["success"] and ev["seen"] == 300 and len(ev["signals"]) > 0)
        check("y da su catalogo", "states" in client.get("/api/kitchen/catalog").json())
    check("la suite enciende el order flow en vivo del motor", kitchen.LIVE is True)
finally:
    shutil.rmtree(TMP, ignore_errors=True)

ok = sum(1 for _, passed in results if passed)
print(f"\n{ok} de {len(results)} pasan")
sys.exit(0 if ok == len(results) else 1)
