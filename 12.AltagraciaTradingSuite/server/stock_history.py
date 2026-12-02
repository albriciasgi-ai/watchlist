# stock_history.py - Los días cerrados de las acciones (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 1): el repaso
# nocturno y la historia.
#
# Un día UTC cerrado se baja entero del SIP (trades y, en el núcleo, quotes) y queda como día oficial:
#   tape/<ACC>/<año>/<ACC>_<día>.tape (alpaca_tape.py de App 1) y el almacén y el flujo de la sesión regular
#   (alpaca_store.py de App 1). Lo del día en curso (live/) de ese día se borra.
# El núcleo va con Lee-Ready (los quotes del día, página a página, sin tenerlos todos en memoria); las demás acciones del
# registro, con la regla del tick. Los anulados e incorrectos (campo u) y las condiciones que no suman nada no entran.
#
# Trabajos (data/stocks/history.json):
#   - noche: los días que terminaron (los últimos 5 días de bolsa a los que les falta su día oficial), primero;
#   - historia: los últimos N días de bolsa del núcleo, a pedido (POST /api/stocks/history), del más nuevo al más viejo.
# Un día ya armado con la cinta nueva no se repite. Usa a lo sumo HISTORY_CAP pedidos por minuto de los 190 del
# conector: el minuto a minuto siempre tiene lugar. SUITE_STOCKS=0 lo apaga.
import asyncio
import logging
import os
import time
from datetime import date, timedelta
from pathlib import Path

import numpy as np

import alpaca_data as ad
import alpaca_store                     # App 1
import alpaca_tape                      # App 1
from stock_feed import (DAY_MS, SIP_DELAY_MS, _env_off, _save_npz, build_parts, concat, day_start_ms, quote_arrays,
                        sort_by_time, trade_arrays, utc_day)
from stocks import StockPaths, _read_json, _write_json

logger = logging.getLogger("suite.stocks")

HISTORY_CAP = 130          # pedidos por minuto que puede usar el historial (el conector usa 190)
WORKERS = 3
NIGHT_LOOKBACK = 3         # días de bolsa hacia atrás que el repaso nocturno revisa
MAX_HISTORY_DAYS = 120
CHECK_EVERY_S = 600


def _recent_calls() -> int:
    now = time.monotonic()
    return sum(1 for s in list(ad._slots) if now - s < 60)


async def _wait_turn():
    while _recent_calls() >= HISTORY_CAP:
        await asyncio.sleep(1.0)


async def _pages(path: str, params: dict, key: str):
    params = dict(params)
    while True:
        await _wait_turn()
        body = await ad._get(ad._data_url(), path, params)
        yield body.get(key) or []
        token = body.get("next_page_token")
        if not token:
            return
        params["page_token"] = token


async def fetch_day_cols(symbol: str, day: str, method: str) -> tuple:
    """Columnas de la cinta de un día UTC completo, y cuántos pedidos costó."""
    start = day_start_ms(day)
    params = {"start": ad.iso(start), "end": ad.iso(start + DAY_MS), "limit": ad.PAGE_LIMIT, "feed": "sip",
              "sort": "asc"}
    calls = 0
    parts = []
    async for rows in _pages(f"/v2/stocks/{symbol}/trades", params, "trades"):
        calls += 1
        if rows:
            parts.append(await asyncio.to_thread(trade_arrays, rows))
    tr = await asyncio.to_thread(lambda: sort_by_time(concat(parts, ("t", "p", "s", "f", "x"))))
    tr = {"t": tr["t"].astype(np.int64), "p": tr["p"].astype(np.float64), "s": tr["s"].astype(np.float64),
          "f": tr["f"].astype(np.uint16), "x": tr["x"].astype(np.uint8)}
    n = len(tr["t"])
    side = np.zeros(n, np.int8)
    flags = tr["f"].copy()
    bo = np.zeros(n, np.int16)
    ao = np.zeros(n, np.int16)
    state = (None, None, 0)
    done = 0

    def run(a, b, qt, qb, qa):
        nonlocal state
        s, f, o1, o2, state = alpaca_tape.lee_ready(tr["t"][a:b], tr["p"][a:b], tr["f"][a:b], qt, qb, qa, *state)
        side[a:b], flags[a:b], bo[a:b], ao[a:b] = s, f, o1, o2

    if method == "lee_ready" and n:
        qparams = dict(params, start=ad.iso(start - 5_000))
        async for rows in _pages(f"/v2/stocks/{symbol}/quotes", qparams, "quotes"):
            calls += 1
            if not rows:
                continue
            q = await asyncio.to_thread(lambda: sort_by_time(quote_arrays(rows)))
            # los trades hasta el último quote de esta página ya tienen su NBBO anterior aquí o antes
            upto = int(np.searchsorted(tr["t"], q["t"][-1], side="right"))
            if upto > done:
                await asyncio.to_thread(run, done, upto, q["t"], q["b"], q["a"])
                done = upto
            else:
                # sin trades en esta página: el último quote pasa a la tanda siguiente
                state = ((int(q["t"][-1]), float(q["b"][-1]), float(q["a"][-1])), state[1], state[2])
    if done < n:
        await asyncio.to_thread(run, done, n, np.zeros(0, np.int64), np.zeros(0), np.zeros(0))
    cols = {"t": tr["t"], "p": np.round(tr["p"] * alpaca_tape.PRICE_SCALE).astype(np.int64),
            "q": np.round(tr["s"] * alpaca_tape.QTY_SCALE).astype(np.int64), "side": side, "x": tr["x"], "f": flags,
            "bo": bo, "ao": ao}
    return cols, calls


class StockHistory:
    def __init__(self, folder: Path, orderflow_root: Path, registry, calendar, now=None, fetch=None):
        self.folder = Path(folder)
        self.paths = StockPaths(orderflow_root)
        self.registry = registry
        self.calendar = calendar
        self._now = now or (lambda: int(time.time() * 1000))
        self._fetch = fetch or fetch_day_cols
        self.jobs = []
        self.velas_nightly = False
        self.running = []
        self.errors = []
        self._tasks = []
        self._wake = None
        self._last_check = 0
        self._load()

    # --- estado ---
    def _path(self):
        return self.folder / "history.json"

    def _load(self):
        data = _read_json(self._path(), {}) or {}
        self.jobs = [j for j in data.get("jobs") or [] if isinstance(j, dict) and j.get("symbol") and j.get("day")]
        # el día oficial de las demás acciones cada noche: lo decide el usuario (docs/PLAN_ACCIONES_SUITE.md, decisión 7)
        self.velas_nightly = bool(data.get("velas_nightly", False))
        for j in self.jobs:
            if j.get("state") == "running":
                j["state"] = "pending"           # quedó a mitad al cerrar la suite

    def _save(self):
        # Hasta 30,000 en espera: el periodo largo del probador (02/12) son unos 750 días por acción
        keep = [j for j in self.jobs if j.get("state") not in ("done", "cancelled")][-30000:]
        done = [j for j in self.jobs if j.get("state") == "done"][-500:]
        keep += [j for j in self.jobs if j.get("state") == "cancelled"][-500:]
        self.jobs = done + keep
        _write_json(self._path(), {"jobs": self.jobs, "velas_nightly": self.velas_nightly, "saved": self._now()})

    def has_official(self, symbol, day) -> bool:
        """Día armado con la cinta nueva (los almacenes viejos del conector no tienen cinta: se rehacen). Un día sin
        sesión regular (el día UTC con la hora final del post) tiene cinta y no almacén."""
        return self.paths.tape(symbol, day).exists()

    def _known(self, symbol, day) -> bool:
        return any(j["symbol"] == symbol and j["day"] == day and j.get("state") in ("pending", "running", "done")
                   for j in self.jobs)

    def _add(self, symbol, day, kind) -> bool:
        if self._known(symbol, day) or self.has_official(symbol, day):
            return False
        method = "lee_ready" if symbol in self.registry.nucleo() else "tick"
        self.jobs.append({"symbol": symbol, "day": day, "method": method, "kind": kind, "state": "pending",
                          "added": self._now()})
        return True

    def enqueue_night(self, symbol, day):
        """Lo llama el minuto a minuto cuando un día UTC termina."""
        if self._add(symbol, day, "noche"):
            self._save()
            if self._wake:
                self._wake.set()

    def _ready(self, day) -> bool:
        return day_start_ms(day) + DAY_MS + SIP_DELAY_MS <= self._now()

    def check_nights(self) -> int:
        """Los últimos días de bolsa terminados a los que les falta su día oficial (también si la suite no corrió)."""
        today = utc_day(self._now())
        reg = self.registry.load()
        added = 0
        days = [d for d in self.calendar.trading_days(today, NIGHT_LOOKBACK + 1) if self._ready(d)][:NIGHT_LOOKBACK]
        for day in days:
            for sym in reg["nucleo"] + (reg["velas"] if self.velas_nightly else []):
                added += self._add(sym, day, "noche")
        # el día UTC siguiente a una sesión guarda la hora final de su post (en invierno): si tiene cinta en vivo
        for sym in reg["nucleo"]:
            for day in self.paths.live_days(sym):
                if self._ready(day):
                    added += self._add(sym, day, "noche")
        if added:
            self._save()
        return added

    def enqueue_history(self, days: int) -> int:
        days = max(1, min(MAX_HISTORY_DAYS, int(days)))
        today = utc_day(self._now())
        added = 0
        for day in self.calendar.trading_days(today, days + 1):
            if not self._ready(day):
                continue
            for sym in self.registry.nucleo():
                added += self._add(sym, day, "historia")
        self._save()
        if self._wake:
            self._wake.set()
        return added

    def stop_history(self) -> int:
        n = 0
        for j in self.jobs:
            if j.get("kind") == "historia" and j.get("state") == "pending":
                j["state"] = "cancelled"
                n += 1
        self._save()
        return n

    def enqueue_range(self, symbols, start: str, end: str) -> int:
        """Los días de bolsa de start a end de esas acciones (02/12/2026, para el order flow del probador de App 1: el
        usuario eligió AAPL, NVDA y GOOGL, de 2023 a 2025). Siempre con Lee-Ready, también una acción fuera del núcleo:
        es lo que usa el núcleo en vivo. Los días que ya están no se repiten; van del más nuevo al más viejo, después
        del repaso nocturno y de la historia más reciente."""
        today = utc_day(self._now())
        end = min(end, today)
        added = 0
        d = date.fromisoformat(end)
        first = date.fromisoformat(start)
        while d >= first:
            day = d.isoformat()
            if self.calendar.day(day) is not None and self._ready(day):
                for sym in symbols:
                    if not (self._known(sym, day) or self.has_official(sym, day)):
                        self.jobs.append({"symbol": sym, "day": day, "method": "lee_ready", "kind": "rango",
                                          "state": "pending", "added": self._now()})
                        added += 1
            d -= timedelta(days=1)
        self._save()
        if self._wake:
            self._wake.set()
        return added

    def stop_range(self, symbol=None) -> int:
        n = 0
        for j in self.jobs:
            if j.get("kind") == "rango" and j.get("state") == "pending" and (symbol is None or j["symbol"] == symbol):
                j["state"] = "cancelled"
                n += 1
        self._save()
        return n

    def range_status(self) -> dict:
        """Por acción, los días del periodo largo en cola, bajando, hechos y con error."""
        out = {}
        for j in self.jobs:
            if j.get("kind") != "rango":
                continue
            row = out.setdefault(j["symbol"], {"pending": 0, "running": 0, "done": 0, "error": 0, "cancelled": 0})
            st = j.get("state") or "pending"
            if st in row:
                row[st] += 1
        return out

    def set_velas_nightly(self, value: bool):
        self.velas_nightly = bool(value)
        self._save()

    # --- trabajo ---
    def _next_job(self):
        pending = [j for j in self.jobs if j.get("state") == "pending"]
        if not pending:
            return None
        night = [j for j in pending if j.get("kind") == "noche"]
        pool = night or pending
        return max(pool, key=lambda j: (j["day"], j["symbol"] in self.registry.nucleo()))

    async def build(self, job: dict):
        symbol, day, method = job["symbol"], job["day"], job["method"]
        t0 = time.time()
        cols, calls = await self._fetch(symbol, day, method)
        n = int(len(cols["t"]))
        await asyncio.to_thread(self._write_official, symbol, day, cols)
        job.update(state="done", trades=n, calls=calls, seconds=round(time.time() - t0, 1), done=self._now())

    def _write_official(self, symbol, day, cols):
        alpaca_tape.write(self.paths.tape(symbol, day), cols)      # también vacía: el día queda hecho
        if len(cols["t"]):
            store, flow = build_parts(cols, self.calendar.bounds(day))
            if store is not None:
                _save_npz(self.paths.store(symbol, day), store)
                _save_npz(self.paths.flow(symbol, day), flow)
        for path in (self.paths.live_rec(symbol, day), self.paths.live_state(symbol, day),
                     self.paths.live_store(symbol, day), self.paths.live_flow(symbol, day)):
            try:
                path.unlink()
            except FileNotFoundError:
                pass

    async def _worker(self, k: int):
        while True:
            job = self._next_job()
            if job is None:
                self._wake.clear()
                try:
                    await asyncio.wait_for(self._wake.wait(), timeout=60)
                except asyncio.TimeoutError:
                    pass
                continue
            job["state"] = "running"
            self.running.append(job)
            try:
                await self.build(job)
            except asyncio.CancelledError:
                job["state"] = "pending"
                raise
            except Exception as e:
                job.update(state="error", error=str(e)[:300], tries=int(job.get("tries") or 0) + 1)
                if job["tries"] < 3:
                    job["state"] = "pending"
                self.errors = (self.errors + [{"at": self._now(), "job": f"{job['symbol']} {job['day']}",
                                               "msg": str(e)[:300]}])[-20:]
                logger.error(f"[ACCIONES] {job['symbol']} {job['day']}: {e}")
                await asyncio.sleep(5)
            finally:
                if job in self.running:
                    self.running.remove(job)
                self._save()

    async def _checker(self):
        while True:
            try:
                await self.calendar.refresh()
                if self.check_nights():
                    self._wake.set()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"[ACCIONES] repaso nocturno: {e}")
            await asyncio.sleep(CHECK_EVERY_S)

    async def start(self):
        if _env_off() or self._tasks:
            return
        self._wake = asyncio.Event()
        self._tasks = [asyncio.create_task(self._checker())] + [
            asyncio.create_task(self._worker(k)) for k in range(WORKERS)]

    async def stop(self):
        for t in self._tasks:
            t.cancel()
        for t in self._tasks:
            try:
                await t
            except (asyncio.CancelledError, Exception):
                pass
        self._tasks = []
        for j in self.jobs:
            if j.get("state") == "running":
                j["state"] = "pending"
        if self.jobs:
            self._save()

    def status(self) -> dict:
        count = {}
        for j in self.jobs:
            k = (j.get("kind") or "?", j.get("state") or "?")
            count[f"{k[0]}:{k[1]}"] = count.get(f"{k[0]}:{k[1]}", 0) + 1
        pending = [j for j in self.jobs if j.get("state") == "pending"]
        return {"running": bool(self._tasks), "velas_nightly": self.velas_nightly, "counts": count,
                "pending": len(pending), "now": [f"{j['symbol']} {j['day']}" for j in self.running],
                "recent": [{k: j.get(k) for k in ("symbol", "day", "kind", "trades", "calls", "seconds", "state")}
                           for j in sorted((j for j in self.jobs if j.get("state") == "done"),
                                           key=lambda j: j.get("done") or 0)[-8:]],
                "errors": self.errors[-5:], "calls_last_min": _recent_calls(), "cap": HISTORY_CAP,
                "range": self.range_status()}
