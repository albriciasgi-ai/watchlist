# Pruebas sin conexión de las acciones en la suite (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 1), con un Alpaca falso
# que sirve una sesión entera de trades, quotes y velas sintéticos:
#   - alpaca_tape (App 1): condiciones, Lee-Ready (también por tandas), cinta del día cerrado y del día en curso;
#   - alpaca_store (App 1): el precio de la vela sin lotes impares, el volumen sin delta y unir tramos de un día;
#   - el registro y el calendario (horario de verano, medio día, sesiones);
#   - el minuto a minuto: el día en curso armado tanda a tanda es igual al día completo, no repite minutos tras un
#     corte, se pone al día y pasa el día al repaso nocturno; footprint_store lo lee con live;
#   - el repaso nocturno y la historia: Lee-Ready página a página igual al de una vez, día oficial y borrado de lo en vivo;
#   - las rutas.
# Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\stocks_checks.py
import asyncio
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

TMP = Path(tempfile.mkdtemp(prefix="suite_stocks_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["ORDERFLOW_STORE"] = str(TMP / "of" / "store")          # footprint_store: alpaca/ queda junto a store/
os.environ["ORDERFLOW_DATA"] = str(TMP / "of")
os.environ["SUITE_ALPACA_KEY_ID"] = "PKTESTKEY"
os.environ["SUITE_ALPACA_SECRET_KEY"] = "SECRETTEST"
os.environ["SUITE_ALPACA_FEED"] = "sip"
os.environ["SUITE_STOCKS"] = "0"
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import httpx  # noqa: E402
import numpy as np  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import alpaca_data as A  # noqa: E402
import alpaca_store  # noqa: E402
import alpaca_tape as T  # noqa: E402
import footprint_store  # noqa: E402
import stock_feed as F  # noqa: E402
import stock_history as H  # noqa: E402
import stock_routes  # noqa: E402
import stocks as S  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


async def _no_sleep(_s=0):
    return None


REAL_SLEEP = asyncio.sleep
A.asyncio.sleep = _no_sleep          # el limitador y los reintentos no esperan en las pruebas
H.HISTORY_CAP = 10 ** 9


def ms(iso: str) -> int:
    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


def iso_us(t_us: int) -> str:
    sec, us = divmod(int(t_us), 1_000_000)
    return datetime.fromtimestamp(sec, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S") + f".{us:06d}Z"


# ---------- alpaca_tape: condiciones ----------
f, ok = T.flags_for(["@", "M"])
check("la oficial de cierre (M) no entra", not ok)
check("la anulada no entra", not T.flags_for(["@"], "C", "canceled")[1])
check("la incorrecta no entra", not T.flags_for(["@"], "C", "incorrect")[1])
check("la corregida entra", T.flags_for(["@"], "C", "corrected")[1])
f, _ = T.flags_for(["@", "W"])
check("precio promedio: sin delta y sin precio", f & T.NODELTA and f & T.NOPRICE)
f, _ = T.flags_for(["@", "I"])
check("lote impar: con delta, sin precio", (f & T.ODD) and (f & T.NOPRICE) and not (f & T.NODELTA))
f, _ = T.flags_for(["@", "F"])
check("barrido ISO marcado y con precio", (f & T.ISO) and not (f & T.NOPRICE))
f, _ = T.flags_for(["@", "O"])
check("subasta de apertura: sin delta, con precio", (f & T.AUCTION) and (f & T.NODELTA) and not (f & T.NOPRICE))
check("B en la cinta A es precio promedio", T.flags_for(["B"], "A")[0] & T.NOPRICE)
check("B en la cinta C es un trade agrupado con precio", not T.flags_for(["B"], "C")[0] & T.NOPRICE)
check("fuera de hora (T)", T.flags_for(["T"])[0] & T.EXT)
check("bolsa: código y vuelta", T.exchange_letter(T.exchange_code("D")) == "D" and T.exchange_code("?") == 0)

# ---------- alpaca_tape: Lee-Ready ----------
t = np.array([100, 200, 300, 400, 500, 600], np.int64)
p = np.array([10.02, 10.00, 10.01, 10.01, 10.03, 10.01])
fl = np.array([0, 0, 0, 0, T.NODELTA, 0], np.uint16)
qt = np.array([150, 300], np.int64)       # el quote de 300 no vale para el trade de 300 (estrictamente antes)
qb = np.array([10.00, 10.02])
qa = np.array([10.02, 10.04])
side, fo, bo, ao, st = T.lee_ready(t, p, fl, qt, qb, qa)
check("sin quote previo: regla del tick (el primero, sin lado)", side[0] == 0 and fo[0] & T.NOQUOTE)
check("bajo el medio: venta", side[1] == -1 and bo[1] == 0 and ao[1] == 2)
check("en el medio: regla del tick", side[2] == 1 and fo[2] & T.TICK, (side.tolist(), fo.tolist()))
check("el quote del mismo instante no cuenta", side[3] == -1 and not fo[3] & T.NOQUOTE, side.tolist())
check("sin delta: sin lado aunque tenga quote", side[4] == 0)
check("el último quote queda para la tanda siguiente", st[0] == (300, 10.02, 10.04))
rng = np.random.default_rng(7)
n = 3000
t = np.cumsum(rng.integers(1, 2000, n)).astype(np.int64)
p = np.round(100 + np.cumsum(rng.normal(0, 0.01, n)), 2)
fl = np.where(rng.random(n) < 0.1, T.NODELTA, 0).astype(np.uint16)
qt = np.sort(rng.integers(0, int(t[-1]), 4000)).astype(np.int64)
mid = np.interp(qt, t, p)
qb = np.round(mid - 0.01, 2)
qa = np.round(mid + 0.01, 2)
whole = T.lee_ready(t, p, fl, qt, qb, qa)
state = (None, None, 0)
parts = []
cuts = [0, 400, 401, 1777, 2500, n]
qcuts = np.searchsorted(qt, [0] + [int(t[c - 1]) + 1 for c in cuts[1:-1]] + [int(t[-1]) + 1])
for k in range(len(cuts) - 1):
    a, b = cuts[k], cuts[k + 1]
    qa_, qb_ = qcuts[k], qcuts[k + 1]
    s_, f_, bo_, ao_, state = T.lee_ready(t[a:b], p[a:b], fl[a:b], qt[qa_:qb_], qb[qa_:qb_], qa[qa_:qb_], *state)
    parts.append((s_, f_, bo_, ao_))
same = all(np.array_equal(np.concatenate([x[i] for x in parts]), whole[i]) for i in range(4))
check("Lee-Ready por tandas igual al de una vez", same)

# ---------- alpaca_tape: formatos ----------
cols = {"t": t * 1000, "p": np.round(p * 10_000).astype(np.int64), "q": rng.integers(1, 500, n) * 100,
        "side": whole[0], "x": rng.integers(0, 22, n).astype(np.uint8), "f": whole[1], "bo": whole[2],
        "ao": whole[3]}
meta, back = T.decode(T.encode(cols))
check("cinta del día cerrado: ida y vuelta", all(np.array_equal(back[k], np.asarray(cols[k]).astype(back[k].dtype))
                                                 for k in T.COLUMNS) and meta["n"] == n)
empty = {k: np.zeros(0, np.int64) for k in T.COLUMNS}
check("cinta vacía", T.decode(T.encode(empty))[0]["n"] == 0)
rec = TMP / "x.rec"
T.append_live(rec, {k: v[:10] for k, v in cols.items()})
with open(rec, "ab") as fh:
    fh.write(b"\x01\x02\x03")              # un registro cortado por un apagón
T.append_live(rec, {k: v[10:25] for k, v in cols.items()})
live = T.read_live(rec)
check("día en curso: se agrega y recorta un registro cortado",
      len(live["t"]) == 25 and np.array_equal(live["t"], cols["t"][:25]) and np.array_equal(live["bo"], cols["bo"][:25]))

# ---------- alpaca_store: precio sin lotes impares, volumen sin delta ----------
tt = np.array([0, 1, 2, 3, 60_000_000 + 5], np.int64) + 1_000_000_000_000
pp = np.array([10.0, 10.5, 9.0, 10.2, 11.0])
ss = np.array([100, 5, 100, 200, 10.0])
sd = np.array([1, 1, -1, 0, 1], np.int8)
pok = np.array([True, False, True, True, False])
st_ = alpaca_store.build_store_day(tt, pp, ss, sd, pok)
check("la vela no usa el lote impar para el precio", st_["h"][0] == 102000 and st_["l"][0] == 90000,
      (st_["h"].tolist(), st_["l"].tolist()))
check("un minuto solo con lotes impares usa sus precios", st_["o"][1] == 110000 and st_["c"][1] == 110000)
check("el volumen incluye todo", int(st_["buy"][0] + st_["sell"][0]) == 405 * 100)
check("sin lado: mitad y mitad, sin delta", int(st_["buy"][0] - st_["sell"][0]) == (105 - 100) * 100)
a1 = alpaca_store.build_store_day(tt[:4], pp[:4], ss[:4], sd[:4], pok[:4])
a2 = alpaca_store.build_store_day(tt[4:], pp[4:], ss[4:], sd[4:], pok[4:])
merged = alpaca_store.merge_store(a1, a2)
check("unir dos tramos del día da el día entero", all(np.array_equal(merged[k], st_[k]) for k in st_ if k != "info"))
fw = alpaca_store.build_flow_day(tt, pp, ss, sd)
fm = alpaca_store.merge_flow(alpaca_store.build_flow_day(tt[:4], pp[:4], ss[:4], sd[:4]),
                             alpaca_store.build_flow_day(tt[4:], pp[4:], ss[4:], sd[4:]))
check("unir dos tramos del flujo", all(np.array_equal(fm[k], fw[k]) for k in fw if k != "info"))

# ---------- registro ----------
candles = TMP / "of" / "alpaca" / "candles"
candles.mkdir(parents=True)
for sym in ("AAPL", "NVDA", "SPY", "KO", "F"):
    (candles / f"{sym}.json.gz").write_bytes(b"x")
reg = S.StockRegistry(TMP / "data", candles)
d = reg.load()
check("núcleo de fábrica", d["nucleo"] == S.NUCLEO_DEFAULT and not d["saved"])
check("las demás salen de las velas de App 1", d["velas"] == ["F", "KO", "SPY"])      # SPY salió del núcleo el 01/12
reg.save(["AAPL", "nvda", "AAPL", "BAD!", "BRK.B"], ["KO", "AAPL"])
d = reg.load()
check("guardar limpia y no repite", d["nucleo"] == ["AAPL", "NVDA", "BRK.B"] and d["velas"] == ["KO"] and d["saved"])

# ---------- calendario ----------
DAYS = [{"date": "2026-07-14", "open": "09:30", "close": "16:00", "session_open": "0400", "session_close": "2000"},
        {"date": "2026-07-15", "open": "09:30", "close": "16:00", "session_open": "0400", "session_close": "2000"},
        {"date": "2026-11-27", "open": "09:30", "close": "13:00", "session_open": "0400", "session_close": "1700"},
        {"date": "2026-11-30", "open": "09:30", "close": "16:00", "session_open": "0400", "session_close": "2000"}]


async def fake_calendar(start, end):
    return [d for d in DAYS if start <= d["date"] <= end]

NOW = {"t": ms("2026-10-01T12:00:00Z")}       # el calendario pide de 400 días atrás a 60 adelante
cal = S.MarketCalendar(TMP / "data", fetch=fake_calendar, ny_offset=A.ny_offset_ms, now=lambda: NOW["t"])
check("sin calendario: días hábiles supuestos", cal.day("2026-07-18") is None and cal.day("2026-07-17")["assumed"])
asyncio.run(cal.refresh(force=True))
NOW["t"] = ms("2026-07-15T12:00:00Z")
b = cal.bounds("2026-07-15")
check("verano: 09:30 EDT = 13:30 UTC", b["open"] == ms("2026-07-15T13:30:00Z") and b["pre"] == ms("2026-07-15T08:00:00Z"))
b = cal.bounds("2026-11-30")
check("invierno: 09:30 EST = 14:30 UTC", b["open"] == ms("2026-11-30T14:30:00Z") and b["post"] == ms("2026-12-01T01:00:00Z"))
b = cal.bounds("2026-11-27")
check("medio día: cierra a las 13:00", b["close"] == ms("2026-11-27T18:00:00Z") and b["half"])
check("sin bolsa ese día", cal.day("2026-11-26") is None and cal.bounds("2026-11-28") is None)
check("sesión de un instante", cal.session_of(ms("2026-07-15T14:00:00Z"))["day"] == "2026-07-15")
check("la próxima sesión", cal.next_session_start(ms("2026-07-15T23:59:00Z"))["day"] == "2026-07-15"
      and cal.next_session_start(ms("2026-07-15T03:00:00Z"))["day"] == "2026-07-15"
      and cal.next_session_start(ms("2026-07-16T00:10:00Z")) is None)     # en este calendario no hay otra en 16 días
check("los últimos días de bolsa", cal.trading_days("2026-07-15", 2) == ["2026-07-15", "2026-07-14"])
check("guardado en disco", S.MarketCalendar(TMP / "data", ny_offset=A.ny_offset_ms).known())

# ---------- Alpaca falso: una sesión de verano ----------
DAY = "2026-07-15"
BND = cal.bounds(DAY)
SYMS = ["AAPL", "NVDA"]
EX = "DQPKZVN"


def make_symbol(sym, seed):
    rng = np.random.default_rng(seed)
    times, k = [], BND["pre"] * 1000 + 1000
    while k < BND["post"] * 1000 - 1000:
        rth = BND["open"] * 1000 <= k < BND["close"] * 1000
        k += int(rng.integers(200_000, 2_000_000) if rth else rng.integers(5_000_000, 30_000_000))
        times.append(k)
    times = np.array(times[:-1], np.int64)
    n = len(times)
    price = np.round(150 + np.cumsum(rng.normal(0, 0.02, n)), 2)
    trades = []
    for i in range(n):
        tu = int(times[i])
        rth = BND["open"] * 1000 <= tu < BND["close"] * 1000
        conds = ["@"] if rth else ["@", "T"]
        size = int(rng.integers(1, 400))
        if size < 100:
            conds.append("I")
        r = rng.random()
        if r < 0.15:
            conds.append("F")
        elif r < 0.2:
            conds.append("4")
        row = {"t": iso_us(tu), "p": float(price[i]), "s": size, "x": EX[int(rng.integers(0, len(EX)))], "c": conds,
               "z": "C", "i": i}
        if r > 0.998:
            row["u"] = "canceled"
        trades.append(row)
        if rth and rng.random() < 0.01:
            trades.append({"t": iso_us(tu + 1), "p": float(price[i]), "s": 0, "x": "Q", "c": ["M"], "z": "C",
                           "i": 10 ** 6 + i})
    qtimes = np.sort(np.concatenate([times - rng.integers(1, 400_000, n), times + rng.integers(1, 400_000, n)]))
    mid = np.interp(qtimes, times, price)
    quotes = [{"t": iso_us(int(qtimes[j])), "bp": float(np.round(mid[j] - 0.01, 2)),
               "ap": float(np.round(mid[j] + 0.01, 2)), "bx": "Q", "ax": "P", "bs": 1, "as": 2}
              for j in range(len(qtimes))]
    return trades, quotes


DATA = {s: make_symbol(s, i + 1) for i, s in enumerate(SYMS)}
CALLS = {"n": 0, "recent_sip": 0}


def _window(rows, start, end):
    return [r for r in rows if start <= A.ts_us(r["t"]) // 1000 < end]


def handler(request: httpx.Request) -> httpx.Response:
    CALLS["n"] += 1
    url = urlsplit(str(request.url))
    q = {k: v[0] for k, v in parse_qs(url.query).items()}
    path = url.path
    if path == "/v2/calendar":
        return httpx.Response(200, json=[d for d in DAYS if q["start"] <= d["date"] <= q["end"]])
    start, end = A.ts_us(q["start"]) // 1000, A.ts_us(q["end"]) // 1000
    if end > NOW["t"] - 15 * 60_000:
        CALLS["recent_sip"] += 1
        return httpx.Response(403, json={"message": "subscription does not permit querying recent SIP data"})
    limit = int(q.get("limit", 10_000))
    offset = int(q.get("page_token") or 0)
    if path.startswith("/v2/stocks/") and path.count("/") == 4:          # una acción: /v2/stocks/AAPL/trades
        sym, kind = path.split("/")[3], path.split("/")[4]
        rows = _window(DATA.get(sym, ([], []))[0 if kind == "trades" else 1], start, end)
        page = rows[offset:offset + limit]
        nxt = str(offset + limit) if offset + limit < len(rows) else None
        return httpx.Response(200, json={kind: page, "symbol": sym, "next_page_token": nxt})
    kind = path.split("/")[-1]
    if kind == "bars" and q.get("timeframe") != "1Min":
        return httpx.Response(400, json={"message": "query parameter 'timeframe' is required"})
    syms = q["symbols"].split(",")
    flat = []
    for sym in sorted(syms):
        if kind == "bars":
            minutes = sorted({A.ts_us(r["t"]) // 60_000_000 for r in _window(DATA.get(sym, ([], []))[0], start, end)})
            flat += [(sym, {"t": iso_us(m * 60_000_000), "o": 1, "h": 2, "l": 0.5, "c": 1.5, "v": 100, "n": 3,
                            "vw": 1.2}) for m in minutes]
        else:
            flat += [(sym, r) for r in _window(DATA.get(sym, ([], []))[0 if kind == "trades" else 1], start, end)]
    page = flat[offset:offset + limit]
    out = {}
    for sym, r in page:
        out.setdefault(sym, []).append(r)
    nxt = str(offset + limit) if offset + limit < len(flat) else None
    return httpx.Response(200, json={kind: out, "next_page_token": nxt})


A.set_client(httpx.AsyncClient(transport=httpx.MockTransport(handler)))
A._slots.clear()

# ---------- el minuto a minuto ----------
reg.save(SYMS, ["KO"])
finals = []
feed = F.StockFeed(TMP / "data" / "stocks", TMP / "of" / "alpaca", reg, cal, now=lambda: NOW["t"],
                   on_day_final=lambda s, d: finals.append((s, d)))
NOW["t"] = BND["open"] + 47 * 60_000          # 10:17 EDT: pide desde las 04:00
check("la frontera va 16 minutos atrás", feed.frontier() == BND["open"] + 31 * 60_000)


async def run_until(t_end):
    steps = 0
    while steps < 5000:
        wait = await feed.step()
        steps += 1
        if feed.cursor >= min(t_end, feed.frontier()) and wait >= 1.0:
            break
    return steps

asyncio.run(run_until(BND["open"] + 31 * 60_000))
check("se puso al día desde las 04:00", feed.cursor == BND["open"] + 31 * 60_000, feed.cursor)
check("ningún pedido del SIP reciente", CALLS["recent_sip"] == 0)
paths = S.StockPaths(TMP / "of" / "alpaca")
state = json.loads(paths.live_state("AAPL", DAY).read_text())
check("el estado del día dice hasta dónde llegó", state["saved_at"] == feed.cursor and not state["final"])

# un corte a mitad: la misma tanda otra vez no repite minutos ni trades
before = T.read_live(paths.live_rec("AAPL", DAY))
saved = feed.cursor
feed.cursor -= 3 * 60_000
asyncio.run(feed.step())
after = T.read_live(paths.live_rec("AAPL", DAY))
check("repetir una tanda no repite trades", len(after["t"]) == len(before["t"]) and feed.cursor >= saved)

# el resto de la sesión, hasta las 20:00 y el cambio de día
NOW["t"] = BND["post"] + 20 * 60_000
asyncio.run(run_until(BND["post"]))
check("terminó la sesión", feed.cursor >= BND["post"], feed.cursor)
check("el día pasa al repaso nocturno", ("AAPL", DAY) in finals and ("NVDA", DAY) in finals, finals)
check("el estado del día queda final", json.loads(paths.live_state("AAPL", DAY).read_text())["final"])

# lo armado tanda a tanda es igual al día completo de una vez
for sym in SYMS:
    tr = F.trade_arrays(DATA[sym][0])
    qu = F.quote_arrays(DATA[sym][1])
    whole_cols, _ = F.classify(tr, qu, None)
    live_cols = T.read_live(paths.live_rec(sym, DAY))
    check(f"{sym}: la cinta en vivo es la del día completo",
          all(np.array_equal(live_cols[k], np.asarray(whole_cols[k]).astype(live_cols[k].dtype)) for k in T.COLUMNS),
          (len(live_cols["t"]), len(whole_cols["t"])))
    s_live = dict(np.load(paths.live_store(sym, DAY)))
    s_whole, f_whole = F.build_parts(whole_cols, BND)
    check(f"{sym}: el almacén en vivo es el del día completo",
          all(np.array_equal(s_live[k], s_whole[k]) for k in s_whole))
    f_live = dict(np.load(paths.live_flow(sym, DAY)))
    check(f"{sym}: el flujo en vivo es el del día completo", all(np.array_equal(f_live[k], f_whole[k]) for k in f_whole))
check("las anuladas y la oficial de cierre no entran",
      len(T.read_live(paths.live_rec("AAPL", DAY))["t"]) ==
      sum(1 for r in DATA["AAPL"][0] if r.get("u") != "canceled" and "M" not in r["c"]))
bars = F.read_bars(paths, "KO", DAY)
check("velas de 1 minuto de todas (KO no tiene trades: sin velas)", bars == [])
bars = F.read_bars(paths, "AAPL", DAY)
check("velas de 1 minuto del núcleo, sin repetir", len(bars) > 300 and len({b["t"] for b in bars}) == len(bars))

# footprint_store lee el día en curso de una acción sin día oficial
check("una acción con solo el día en curso es acción", footprint_store.is_stock("AAPL"))
data = footprint_store._load_day("AAPL", DAY, live=True)
check("footprint_store lee el día en curso", data is not None and data.get("_live") and data["_complete"])
check("sin live, no lo lee", footprint_store._load_day("NVDA", DAY, live=False) is None)

# ---------- el repaso nocturno y la historia ----------
NOW["t"] = ms("2026-07-16T01:00:00Z")
hist = H.StockHistory(TMP / "data" / "stocks", TMP / "of" / "alpaca", reg, cal, now=lambda: NOW["t"])
added = hist.check_nights()
kinds = {(j["symbol"], j["day"]): j for j in hist.jobs}
check("el repaso nocturno pone el día del núcleo", ("AAPL", DAY) in kinds and ("NVDA", DAY) in kinds, added)
check("las demás no, mientras el usuario no lo decida", ("KO", DAY) not in kinds and not hist.velas_nightly)
check("el núcleo va con Lee-Ready", kinds[("AAPL", DAY)]["method"] == "lee_ready")


async def build_all():
    while True:
        job = hist._next_job()
        if job is None:
            break
        job["state"] = "running"
        await hist.build(job)

asyncio.run(build_all())
for sym in SYMS:
    meta, off = T.read(paths.tape(sym, DAY))
    live_like, _ = F.classify(F.trade_arrays(DATA[sym][0]), F.quote_arrays(DATA[sym][1]), None)
    check(f"{sym}: Lee-Ready página a página igual al de una vez",
          all(np.array_equal(off[k], np.asarray(live_like[k]).astype(off[k].dtype)) for k in T.COLUMNS))
    st_off = dict(np.load(paths.store(sym, DAY)))
    s_whole, _ = F.build_parts(live_like, BND)
    check(f"{sym}: el almacén oficial", all(np.array_equal(st_off[k], s_whole[k]) for k in s_whole))
    check(f"{sym}: lo del día en curso se borra", not paths.live_rec(sym, DAY).exists()
          and not paths.live_store(sym, DAY).exists() and not paths.live_state(sym, DAY).exists())
check("un día hecho no se vuelve a poner", hist.check_nights() == 0 and hist.has_official("AAPL", DAY))
check("un día sin trades queda hecho (cinta vacía)", hist.has_official("AAPL", "2026-07-14")
      and T.read(paths.tape("AAPL", "2026-07-14"))[0]["n"] == 0)
data = footprint_store._load_day("AAPL", DAY, live=True)
check("footprint_store lee el día oficial", data is not None and not data.get("_live"))
hist.set_velas_nightly(True)
hist.check_nights()
kj = [j for j in hist.jobs if j["symbol"] == "KO"]
check("las demás, con la regla del tick, si se encienden", kj and all(j["method"] == "tick" for j in kj))
for sym in SYMS:
    paths.tape(sym, "2026-07-14").unlink()
hist.jobs = [j for j in hist.jobs if j["day"] != "2026-07-14" or j["symbol"] not in SYMS]
added = hist.enqueue_history(2)
check("la historia del núcleo, sin los días hechos", added == 2 and all(
    j["day"] == "2026-07-14" for j in hist.jobs if j.get("kind") == "historia"), added)
check("cancelar la historia", hist.stop_history() == 2)


async def failing(symbol, day, method):
    raise RuntimeError("Alpaca respondió 502")

hist2 = H.StockHistory(TMP / "data" / "stocks2", TMP / "of" / "alpaca", reg, cal, now=lambda: NOW["t"], fetch=failing)
hist2.jobs.append({"symbol": "AAPL", "day": "2026-07-14", "method": "lee_ready", "kind": "historia",
                   "state": "pending"})
hist2._wake = asyncio.Event()


async def one_round():
    task = asyncio.create_task(hist2._worker(0))
    for _ in range(50):
        await REAL_SLEEP(0)
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

asyncio.run(one_round())
check("un trabajo que falla se reintenta 3 veces y queda con su error",
      hist2.jobs[0]["state"] == "error" and hist2.jobs[0]["tries"] == 3 and hist2.errors)

# ---------- rutas ----------
app = FastAPI()
app.include_router(stock_routes.make_router(reg, cal, feed, hist))
c = TestClient(app)
r = c.get("/api/stocks/status").json()
check("estado: registro, calendario, minuto a minuto e historia",
      r["success"] and r["registry"]["nucleo"] == SYMS and "feed" in r and "history" in r)
check("el estado no muestra las claves", "SECRETTEST" not in json.dumps(r) and "PKTESTKEY" not in json.dumps(r))
check("registro: símbolo no válido", c.post("/api/stocks/registry", json={"nucleo": ["AAPL", "no vale"]}).status_code == 400)
r = c.post("/api/stocks/registry", json={"nucleo": ["AAPL", "NVDA", "MSFT"]}).json()
check("registro: se guarda y conserva las demás", r["nucleo"] == ["AAPL", "NVDA", "MSFT"] and r["velas"] == ["KO"])
check("minuto a minuto: pide un booleano", c.post("/api/stocks/feed", json={"enabled": "no"}).status_code == 400)
check("minuto a minuto: se apaga", c.post("/api/stocks/feed", json={"enabled": False}).json()["feed"]["enabled"] is False)
check("historia: días fuera de rango", c.post("/api/stocks/history", json={"days": 500}).status_code == 400)
r = c.get(f"/api/stocks/bars/AAPL?day={DAY}").json()
check("velas del día por la ruta", r["success"] and len(r["bars"]) > 300)
check("velas: día no válido", c.get("/api/stocks/bars/AAPL?day=ayer").status_code == 400)

# ---------- el horario de Nueva York, guardado (01/12): igual que calcularlo cada vez ----------
import numpy as _np  # noqa: E402
import stock_feed as _SF  # noqa: E402
from datetime import timedelta as _td  # noqa: E402

_pts = []
for _y in range(2016, 2031):
    for _edge in A.dst_bounds_ms(_y):
        _pts += [_edge + k * 60_000 for k in range(-3, 4)] + [_edge + k * 3_600_000 for k in (-30, -5, 5, 30)]
_pts += [1767225600000 + k * 7 * 86_400_000 for k in range(-60, 60)]
_one = [int(A.ny_offset_ms([p])[0]) for p in _pts]
_many = A.ny_offset_ms(_np.array(_pts, dtype=_np.int64)).tolist()
check("horario de NY: de a uno igual que de a muchos, junto a cada cambio de 2016 a 2030", _one == _many)
check("horario de NY: tres a la vez igual", A.ny_offset_ms(_pts[:3]).tolist() == _many[:3])
_bad = 0
_d = datetime(2016, 1, 1).date()
while _d.year < 2031:
    for _m in (0, 240, 570, 960, 1200):
        _base = int(datetime.fromisoformat(_d.isoformat()).replace(tzinfo=timezone.utc).timestamp() * 1000) + _m * 60_000
        _ref = _base - int(A.ny_offset_ms(_np.array([_base + 5 * 3_600_000]))[0])
        _bad += S.et_to_utc_ms(_d.isoformat(), _m, A.ny_offset_ms) != _ref
        _bad += S.et_to_utc_ms(_d.isoformat(), _m, A.ny_offset_ms) != _ref     # la segunda, de lo guardado
    _d += _td(days=1)
check("hora de NY a UTC guardada: igual en cada día de 2016 a 2030", _bad == 0)
_bad = sum(_SF.utc_day(t) != datetime.fromtimestamp(t / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
           for t in [86_400_000 * k + o for k in range(16_800, 20_800, 7) for o in (0, 1, 43_200_000, 86_399_999)])
check("día UTC guardado: igual en los bordes del día", _bad == 0)

shutil.rmtree(TMP, ignore_errors=True)
bad = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(bad)} de {len(results)} pasan")
sys.exit(1 if bad else 0)
