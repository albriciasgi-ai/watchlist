# Pruebas sin conexion del grabador en vivo de las acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 7):
#   - el protocolo de Alpaca con un WebSocket falso: la clave, la suscripcion (trades, quotes, velas, estados y LULD), lo
#     que llega queda por accion, y tras un corte vuelve a conectar y anota el corte;
#   - el dia en curso: los minutos que el WebSocket tuvo enteros salen de el, y los demas (antes de suscribirse, durante
#     un corte) del historico al momento. La cinta, el almacen y el flujo quedan IDENTICOS a armar todo de una vez con
#     el codigo del minuto a minuto (classify y LiveDays), con Lee-Ready seguido de un tramo al siguiente;
#   - lo que llega tarde dentro de los 2 s cuenta; el minuto a minuto de respaldo no repite nada; las velas y los halts;
#   - apagado de fabrica; con "stocks_live" el reloj va sin atraso y la ruta lo dice.
# Alpaca nunca se consulta. Uso, desde 12.AltagraciaTradingSuite\server:
#   C:\Python314\python.exe -B tests\stock_stream_checks.py
import asyncio
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_stock_stream_"))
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
import alpaca_tape  # noqa: E402
import stock_feed as sf  # noqa: E402
import stock_stream as ss  # noqa: E402
from stocks import StockPaths  # noqa: E402

results = []
M = 60_000


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def ms(iso):
    return int(datetime.fromisoformat(iso).replace(tzinfo=timezone.utc).timestamp() * 1000)


def iso_us(t_us):
    return datetime.fromtimestamp(t_us // 1_000_000, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S") + f".{t_us % 1_000_000:06d}Z"


DAY = "2026-11-24"
OPEN, CLOSE = ms(f"{DAY}T14:30:00"), ms(f"{DAY}T21:00:00")
SESS = {"day": DAY, "pre": ms(f"{DAY}T09:00:00"), "open": OPEN, "close": CLOSE, "post": ms(f"{DAY}T01:00:00") + 86_400_000}
NUCLEO, VELAS = ["AAA", "BBB"], ["CCC"]


class Cal:
    async def refresh(self, force=False):
        return True

    def session_of(self, t):
        return SESS if SESS["pre"] <= t < SESS["post"] else None

    def next_session_start(self, t):
        return SESS if t < SESS["pre"] else None

    def bounds(self, day):
        return {"open": OPEN, "close": CLOSE} if day == DAY else None


class Reg:
    def load(self):
        return {"nucleo": list(NUCLEO), "velas": list(VELAS)}

    def nucleo(self):
        return list(NUCLEO)


# Diez minutos desde las 15:00 UTC: trades y quotes de AAA y BBB, y una vela de 1 minuto por accion
START = ms(f"{DAY}T15:00:00")
rng = np.random.default_rng(3)
TRADES, QUOTES, BARS = [], [], []
for sym, base in (("AAA", 100.0), ("BBB", 50.0)):
    px = base
    for k in range(10):
        m0 = START + k * M
        t = m0 * 1000 + int(rng.integers(0, 2000))
        bid, ask = px - 0.01, px + 0.01
        while t < (m0 + M) * 1000:
            if rng.random() < 0.4:
                bid, ask = round(px - 0.01, 2), round(px + 0.01, 2)
                QUOTES.append({"T": "q", "S": sym, "t": iso_us(t), "bp": bid, "ap": ask, "bs": 1, "as": 1, "bx": "Q", "ax": "Q",
                               "c": ["R"], "z": "C"})
            else:
                px = round(px + float(rng.choice([-0.01, 0, 0.01])), 2)
                TRADES.append({"T": "t", "S": sym, "i": len(TRADES), "t": iso_us(t), "p": px, "s": int(rng.integers(1, 300)),
                               "x": "Q", "c": ["@"], "z": "C"})
            t += int(rng.integers(50_000, 900_000))
        BARS.append({"T": "b", "S": sym, "t": iso_us(m0 * 1000), "o": px, "h": px, "l": px, "c": px, "v": 100, "n": 3, "vw": px})
for k in range(10):
    BARS.append({"T": "b", "S": "CCC", "t": iso_us((START + k * M) * 1000), "o": 9, "h": 9, "l": 9, "c": 9, "v": 5, "n": 1, "vw": 9})


def t_ms(m):
    return sf.ad.ts_us(m["t"]) // 1000


async def fake_gather(path, symbols, start, end, key, parse, extra=None):
    """El historico de Alpaca: lo mismo que llego por el WebSocket, en el tramo pedido."""
    src = {"trades": TRADES, "quotes": QUOTES, "bars": BARS}[key]
    out = {s: [] for s in symbols}
    for s in symbols:
        rows = [{k: v for k, v in m.items() if k not in ("T", "S")} for m in src if m["S"] == s and start <= t_ms(m) < end]
        if rows:
            out[s].append(parse(rows))
    fake_gather.calls.append((key, start, end, (extra or {}).get("feed")))
    return out, 1
fake_gather.calls = []


def make(folder):
    feed = sf.StockFeed(folder / "data", folder / "of", Reg(), Cal())
    feed._gather = fake_gather
    return feed


LOOP = asyncio.new_event_loop()
run = LOOP.run_until_complete

try:
    # --- 1. el protocolo, con un WebSocket falso ---
    import websockets

    seen, served = [], {"n": 0}

    async def handler(ws):
        served["n"] += 1
        await ws.send(json.dumps([{"T": "success", "msg": "connected"}]))
        seen.append(json.loads(await ws.recv()))
        await ws.send(json.dumps([{"T": "success", "msg": "authenticated"}]))
        seen.append(json.loads(await ws.recv()))
        seen.append(json.loads(await ws.recv()))
        await ws.send(json.dumps([{"T": "subscription", "trades": NUCLEO, "quotes": NUCLEO, "bars": NUCLEO + VELAS}]))
        await ws.send(json.dumps(TRADES[:3] + QUOTES[:2] + [{"T": "s", "S": "AAA", "sc": "H", "sm": "Trading Halt", "rc": "T1",
                                                              "rm": "Halt News Pending", "t": TRADES[0]["t"], "z": "C"}]))
        if served["n"] == 1:
            await asyncio.sleep(0.2)
            await ws.close()                      # el corte
        else:
            await asyncio.sleep(5)

    async def protocol():
        server = await websockets.serve(handler, "127.0.0.1", 0)
        port = server.sockets[0].getsockname()[1]
        st = ss.StockStream(TMP / "p" / "stream", make(TMP / "p"), Reg(), Cal(), feed_name="iex",
                            url=f"ws://127.0.0.1:{port}", keys=lambda: ("CLAVE", "SECRETO"))
        ss.RECONNECT_S = (0.1,)
        task = asyncio.create_task(st._ws_loop())
        for _ in range(60):
            await asyncio.sleep(0.1)
            if st.connects >= 2 and st.ws_since is not None:
                break
        task.cancel()
        server.close()
        return st

    st = run(protocol())
    check("protocolo: la clave y la suscripcion de trades, quotes y velas del nucleo y velas de todas",
          seen[0] == {"action": "auth", "key": "CLAVE", "secret": "SECRETO"}
          and seen[1] == {"action": "subscribe", "trades": NUCLEO, "quotes": NUCLEO, "bars": NUCLEO + VELAS}
          and seen[2] == {"action": "subscribe", "statuses": NUCLEO, "lulds": NUCLEO})
    check("protocolo: lo que llega queda por accion, y el halt en el estado y en halts.jsonl",
          len(st.trades.get("AAA", [])) >= 3 and st.halts["AAA"]["sc"] == "H" and (TMP / "p" / "stream" / "halts.jsonl").exists())
    check("protocolo: tras el corte vuelve a conectar y anota el corte", st.connects == 2 and len(st.gaps) == 1
          and st.ws_since is not None)

    # --- 2. el dia en curso: WebSocket y curacion = todo de una vez ---
    NOW = [0]
    feed = make(TMP / "a")
    stream = ss.StockStream(TMP / "a" / "stream", feed, Reg(), Cal(), feed_name="sip", now=lambda: NOW[0])
    stream.cursor = START
    msgs = sorted(TRADES + QUOTES + BARS, key=t_ms)
    connected = [(START + 2 * M + 20_000, START + 5 * M + 30_000), (START + 6 * M + 40_000, None)]   # conexiones del WebSocket
    clock = START
    fed = 0
    while clock <= START + 11 * M:
        NOW[0] = clock
        # el WebSocket entrega lo de este instante mientras esta conectado (las velas llegan al cerrar su minuto)
        up = next(((a, b) for a, b in connected if a <= clock and (b is None or clock < b)), None)
        if up and stream.ws_since is None:
            stream.ws_since = up[0]
        if not up:
            stream.ws_since = None
        batch = []
        while fed < len(msgs) and (t_ms(msgs[fed]) + (M if msgs[fed]["T"] == "b" else 0)) <= clock:
            if up:
                batch.append(msgs[fed])
            fed += 1
        if batch:
            stream.on_messages(batch)
        run(stream.step())
        clock += 500
    want_feed = make(TMP / "b")
    for s in NUCLEO:
        tr = sf.trade_arrays([{k: v for k, v in m.items() if k not in ("T", "S")} for m in TRADES if m["S"] == s])
        qu = sf.quote_arrays([{k: v for k, v in m.items() if k not in ("T", "S")} for m in QUOTES if m["S"] == s])
        cols, _ = sf.classify(tr, qu, None)
        want_feed.live.add(s, DAY, cols, {"open": OPEN, "close": CLOSE}, START + 10 * M)
    pa, pb = StockPaths(TMP / "a" / "of"), StockPaths(TMP / "b" / "of")
    same_rec = all(pa.live_rec(s, DAY).read_bytes() == pb.live_rec(s, DAY).read_bytes() for s in NUCLEO)
    check("la cinta del nucleo es identica, byte a byte, a armarla de una vez (Lee-Ready seguido)", same_rec,
          [(pa.live_rec(s, DAY).stat().st_size, pb.live_rec(s, DAY).stat().st_size) for s in NUCLEO])
    sa, sb = [sf._load_npz(pa.live_store(s, DAY)) for s in NUCLEO], [sf._load_npz(pb.live_store(s, DAY)) for s in NUCLEO]
    fa, fb = [sf._load_npz(pa.live_flow(s, DAY)) for s in NUCLEO], [sf._load_npz(pb.live_flow(s, DAY)) for s in NUCLEO]
    check("el almacen y el flujo de la sesion, iguales",
          all(set(x) == set(y) and all(np.array_equal(x[k], y[k]) for k in x) for x, y in zip(sa + fa, sb + fb)))
    rest = sorted({k for c in fake_gather.calls if c[0] == "trades" and c[1] >= START for k in range((c[1] - START) // M, (c[2] - START) // M)})
    check("del historico salieron justo los minutos sin WebSocket entero: antes de suscribirse y el corte",
          rest == [0, 1, 2, 5, 6], rest)
    check("la curacion pide el mismo feed del WebSocket", all(c[3] == "sip" for c in fake_gather.calls if c[1] >= START))
    bars = sf.read_bars(pa, "CCC", DAY)
    check("las velas de 1 minuto de todas, sin repetir", len(bars) == 10 and len({b["t"] for b in bars}) == 10)
    # el minuto a minuto de respaldo, sobre lo que ya escribio el vivo
    tr = sf.trade_arrays([{k: v for k, v in m.items() if k not in ("T", "S")} for m in TRADES if m["S"] == "AAA"])
    cols, _ = sf.classify(tr, sf.quote_arrays([]), None)
    again = feed.live.add("AAA", DAY, cols, {"open": OPEN, "close": CLOSE}, START + 10 * M)
    check("el minuto a minuto de respaldo no repite nada", again == 0)
    s = stream.status()
    check("el estado: feed, cursor al dia y lo ultimo escrito", s["feed"] == "sip" and stream.cursor >= START + 10 * M
          and s["last"].get("source") in ("websocket", "histórico"))

    # --- 3. lo tardio dentro de los 2 s ---
    NOW[0] = START + 20 * M + 1500
    late = ss.StockStream(TMP / "c" / "stream", make(TMP / "c"), Reg(), Cal(), now=lambda: NOW[0])
    late.cursor = START + 19 * M
    late.ws_since = START
    tm = {"T": "t", "S": "AAA", "i": 1, "t": iso_us((START + 19 * M + 59_900) * 1000), "p": 101.0, "s": 5, "x": "Q", "c": ["@"], "z": "C"}
    run(late.step())
    before = late.cursor
    late.on_messages([tm])                       # llega 1.6 s despues del fin de su minuto
    NOW[0] = START + 20 * M + 2500
    run(late.step())
    rec = StockPaths(TMP / "c" / "of").live_rec("AAA", DAY)
    check("un trade que llega dentro de los 2 s de gracia entra en su minuto", before == START + 19 * M
          and rec.exists() and rec.stat().st_size == alpaca_tape.LIVE_DTYPE.itemsize)

    # --- 3b. anulaciones y correcciones de Alpaca ---
    fx = ss.StockStream(TMP / "d" / "stream", make(TMP / "d"), Reg(), Cal(), now=lambda: NOW[0])
    t1 = {"T": "t", "S": "AAA", "i": 7, "t": iso_us((START + 30 * M) * 1000), "p": 100.0, "s": 10, "x": "Q", "c": ["@"], "z": "C"}
    t2 = dict(t1, i=8, p=100.5)
    fx.on_messages([t1, t2, {"T": "x", "S": "AAA", "i": 7, "a": "C"}, {"T": "c", "S": "AAA", "oi": 8, "ci": 9, "cp": 100.25, "cs": 20, "cc": ["@"]},
                    {"T": "x", "S": "AAA", "i": 999, "a": "C"}])
    rows = fx.trades["AAA"]
    check("una anulacion saca el trade que espera y una correccion lo reemplaza; las de lo ya escrito quedan contadas",
          len(rows) == 1 and rows[0]["i"] == 9 and rows[0]["p"] == 100.25 and rows[0]["s"] == 20
          and fx.fixes == {"anulados": 1, "anulados ya escritos": 1, "corregidos": 1, "corregidos ya escritos": 0}, fx.fixes)

    # --- 4. apagado de fabrica, y con stocks_live el reloj sin atraso ---
    check("apagado de fabrica: sin grabador y el reloj con su atraso", main.STOCK_STREAM is None and main.STOCK_CANDLES.lag_ms > 0)
    from fastapi.testclient import TestClient
    c = TestClient(main.app, base_url="http://127.0.0.1")
    r = c.get("/api/stocks/live").json()
    check("la ruta del vivo dice que esta apagado", r["on"] is False and r["stream"] is None)
    view = ss.FrontierView(type("F", (), {"cursor": 100})(), lambda: type("S", (), {"cursor": 250, "running": True})())
    check("la frontera del dia en curso es lo mas adelantado entre el minuto a minuto y el vivo", view.cursor == 250)
    import subprocess
    env = dict(os.environ, SUITE_STOCKS_LIVE="iex", SUITE_ALPACA_KEY_ID="x", SUITE_ALPACA_SECRET_KEY="y")
    code = ("import sys; sys.path.insert(0, r'%s'); import main; "
            "print(main.STOCK_STREAM is not None, main.STOCK_CANDLES.lag_ms, main.STOCK_STREAM.feed_name)") % str(Path(__file__).resolve().parents[1])
    out = subprocess.run([sys.executable, "-B", "-c", code], env=env, capture_output=True, text=True, timeout=120).stdout.strip().splitlines()
    check("con stocks_live=iex: el grabador listo y el reloj sin atraso", out and out[-1] == "True 0 iex", out[-1:] if out else out)
finally:
    passed = sum(1 for _, ok in results if ok)
    print(f"\n{passed} de {len(results)} pasan")
    shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if results and passed == len(results) else 1)
