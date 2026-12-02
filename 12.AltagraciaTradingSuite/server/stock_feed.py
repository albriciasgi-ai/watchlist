# stock_feed.py - El SIP de las acciones minuto a minuto, 16 minutos tarde (30/11/2026, docs/PLAN_ACCIONES_SUITE.md,
# fase 1). Con el plan gratis de Alpaca no se pueden pedir los últimos 15 minutos del SIP: cada minuto que queda
# disponible se pide al histórico, de todas las acciones en un solo pedido, y se arma el día en curso.
#
#   - Núcleo: trades y quotes (el NBBO) del minuto; cada trade con su lado de Lee-Ready (alpaca_tape.py de App 1),
#     su bolsa, sus condiciones y el NBBO que tenía. Se agrega a live/tape/<ACC>/<año>/<ACC>_<día>.rec y, de la sesión
#     regular, al almacén y al flujo del día en curso (live/store y live/flow), que lee footprint_store con live=True.
#   - Todas las del registro: las velas de 1 minuto, en live/bars/<año>/<día>.jsonl.
# Los archivos son por día UTC, como los del conector. El lado de Lee-Ready sigue de una tanda a la siguiente: el
# último quote y el último precio quedan en data/stocks/feed.json.
#
# Pide en la franja de 04:00 a 20:00 de Nueva York de cada día de bolsa (calendario de Alpaca). Si la suite estuvo
# cerrada, se pone al día desde donde quedó (o desde las 04:00 de la sesión): el histórico lo guarda todo, así que no
# hay huecos ni hace falta la nube. En la sesión regular pide tandas de hasta 5 minutos, fuera de ella de hasta 30.
# Nunca envía nada. SUITE_STOCKS=0 lo apaga. Un solo proceso pide por carpeta (feed.lock).
import functools
import asyncio
import json
import logging
import os
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

import alpaca_data as ad
import alpaca_store                     # App 1 (su backend está en sys.path por alpaca_data)
import alpaca_tape                      # App 1
from stocks import DAY_MS, MINUTE_MS, StockPaths, _read_json, _write_json

logger = logging.getLogger("suite.stocks")

SIP_DELAY_MS = ad.SIP_DELAY_MS          # 16 minutos: el plan gratis no deja pedir los últimos 15
RTH_WINDOW_MIN = 5
OFF_WINDOW_MIN = 30
CHECK_AFTER_S = 3                        # tras el minuto que queda disponible
PAGE_LIMIT = ad.PAGE_LIMIT


def _env_off() -> bool:
    return os.environ.get("SUITE_STOCKS", "1") == "0"


def utc_day(t_ms: int) -> str:
    return _utc_day_n(int(t_ms) // 86_400_000)


@functools.lru_cache(maxsize=8192)
def _utc_day_n(n: int) -> str:
    return datetime.fromtimestamp(n * 86_400, tz=timezone.utc).strftime("%Y-%m-%d")


def day_start_ms(day: str) -> int:
    return int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp() * 1000)


# ---------- de las filas de Alpaca a columnas ----------
def trade_arrays(rows) -> dict:
    """Trades de Alpaca (dicts) -> arrays: t (us), p, s, f (banderas), x (bolsa). Sin los que no suman nada."""
    t, p, s, f, x = [], [], [], [], []
    for r in rows:
        flags, keep = alpaca_tape.flags_for(r.get("c"), r.get("z") or "", r.get("u"))
        if not keep:
            continue
        size = r.get("s") or 0
        price = r.get("p") or 0
        if size <= 0 or price <= 0:
            continue
        t.append(ad.ts_us(r["t"]))
        p.append(float(price))
        s.append(float(size))
        f.append(flags)
        x.append(alpaca_tape.exchange_code(r.get("x")))
    return {"t": np.asarray(t, np.int64), "p": np.asarray(p, np.float64), "s": np.asarray(s, np.float64),
            "f": np.asarray(f, np.uint16), "x": np.asarray(x, np.uint8)}


def quote_arrays(rows) -> dict:
    t, b, a = [], [], []
    for q in rows:
        t.append(ad.ts_us(q["t"]))
        b.append(float(q.get("bp") or 0))
        a.append(float(q.get("ap") or 0))
    return {"t": np.asarray(t, np.int64), "b": np.asarray(b, np.float64), "a": np.asarray(a, np.float64)}


def concat(parts: list, keys) -> dict:
    if not parts:
        return {k: np.zeros(0) for k in keys}
    return {k: np.concatenate([part[k] for part in parts]) for k in keys}


def sort_by_time(d: dict) -> dict:
    if len(d["t"]) and np.any(np.diff(d["t"]) < 0):
        o = np.argsort(d["t"], kind="stable")
        return {k: v[o] for k, v in d.items()}
    return d


def classify(trades: dict, quotes: dict, state: tuple):
    """Columnas de la cinta (alpaca_tape.COLUMNS) y el estado de Lee-Ready para la tanda siguiente."""
    trades = sort_by_time(trades)
    quotes = sort_by_time(quotes) if len(quotes.get("t", [])) else quotes
    last_quote, last_price, last_dir = state if state else (None, None, 0)
    side, f, bo, ao, new_state = alpaca_tape.lee_ready(
        trades["t"], trades["p"], trades["f"], quotes.get("t", np.zeros(0, np.int64)), quotes.get("b", np.zeros(0)),
        quotes.get("a", np.zeros(0)), last_quote, last_price, last_dir)
    cols = {"t": trades["t"], "p": np.round(trades["p"] * alpaca_tape.PRICE_SCALE).astype(np.int64),
            "q": np.round(trades["s"] * alpaca_tape.QTY_SCALE).astype(np.int64), "side": side,
            "x": trades["x"], "f": f, "bo": bo, "ao": ao}
    return cols, new_state


def split_days(cols: dict) -> dict:
    """{día UTC: columnas} de una tanda."""
    if not len(cols["t"]):
        return {}
    days = cols["t"] // (DAY_MS * 1000)
    out = {}
    for d in np.unique(days):
        m = days == d
        out[utc_day(int(d) * DAY_MS)] = {k: v[m] for k, v in cols.items()}
    return out


def rth_mask(t_us, bounds) -> np.ndarray:
    t_ms = np.asarray(t_us, dtype=np.int64) // 1000
    if not bounds:
        return np.zeros(t_ms.shape, dtype=bool)
    return (t_ms >= bounds["open"]) & (t_ms < bounds["close"])


def build_parts(cols: dict, bounds):
    """El almacén y el flujo de la sesión regular de esas columnas (None sin trades en la sesión)."""
    t, p, s, side, price_ok = alpaca_tape.for_store(cols, rth_mask(cols["t"], bounds))
    if not len(t):
        return None, None
    return alpaca_store.build_store_day(t, p, s, side, price_ok), alpaca_store.build_flow_day(t, p, s, side)


def _save_npz(path: Path, arrays: dict):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.stem + ".tmp.npz")
    np.savez_compressed(tmp, **arrays)
    os.replace(tmp, path)


def _load_npz(path: Path):
    try:
        with np.load(path) as z:
            return {k: z[k] for k in z.files}
    except Exception:
        return None


class LiveDays:
    """El día en curso de cada acción: su cinta (.rec), su almacén, su flujo y su estado (.json, que lee
    footprint_store: covered_from, saved_at, final). Un minuto ya guardado no se vuelve a sumar."""

    def __init__(self, paths: StockPaths):
        self.paths = paths
        self._mem = {}
        # El minuto a minuto y el grabador en vivo (fase 7) escriben el mismo día desde dos hilos: uno a la vez
        self._lock = threading.RLock()

    def _get(self, symbol, day):
        key = (symbol, day)
        if key not in self._mem:
            state = _read_json(self.paths.live_state(symbol, day), {}) or {}
            rec = self.paths.live_rec(symbol, day)
            # lo escrito después del último guardado completo (un corte a mitad) se descarta
            if rec.exists() and "rec_bytes" in state and rec.stat().st_size > int(state["rec_bytes"]):
                with open(rec, "r+b") as fh:
                    fh.truncate(int(state["rec_bytes"]))
            self._mem[key] = {"store": _load_npz(self.paths.live_store(symbol, day)),
                              "flow": _load_npz(self.paths.live_flow(symbol, day)), "state": state}
        return self._mem[key]

    def saved_at(self, symbol, day) -> int:
        return int(self._get(symbol, day)["state"].get("saved_at") or 0)

    def add(self, symbol, day, cols, bounds, window_end_ms):
        """Suma una tanda (minutos enteros) al día en curso. Devuelve los trades nuevos."""
        with self._lock:
            return self._add(symbol, day, cols, bounds, window_end_ms)

    def _add(self, symbol, day, cols, bounds, window_end_ms):
        cur = self._get(symbol, day)
        st = cur["state"]
        done = int(st.get("saved_at") or 0)
        if done:
            keep = cols["t"] // 1000 >= done
            cols = {k: v[keep] for k, v in cols.items()}
        n = int(len(cols["t"]))
        rec = self.paths.live_rec(symbol, day)
        if n:
            alpaca_tape.append_live(rec, cols)
            store, flow = build_parts(cols, bounds)
            if store is not None:
                last = int(cur["store"]["m"][-1]) if cur["store"] is not None and len(cur["store"]["m"]) else -1
                if int(store["m"][0]) > last:            # nunca dos veces el mismo minuto
                    cur["store"] = alpaca_store.merge_store(cur["store"], store)
                    cur["flow"] = alpaca_store.merge_flow(cur["flow"], flow)
                    _save_npz(self.paths.live_store(symbol, day), cur["store"])
                    _save_npz(self.paths.live_flow(symbol, day), cur["flow"])
        st.setdefault("covered_from", day_start_ms(day))
        st["saved_at"] = max(done, int(window_end_ms))
        st["gaps"] = []
        st["complete"] = False
        st["final"] = False
        st["rec_bytes"] = rec.stat().st_size if rec.exists() else 0
        st["trades"] = int(st.get("trades") or 0) + n
        _write_json(self.paths.live_state(symbol, day), st)
        return n

    def finish(self, symbol, day):
        """El día UTC terminó: su estado queda final (footprint_store ya no corta en saved_at)."""
        with self._lock:
            self._finish(symbol, day)

    def _finish(self, symbol, day):
        cur = self._get(symbol, day)
        st = cur["state"]
        if st.get("final"):
            return
        st["final"] = True
        st["complete"] = True
        _write_json(self.paths.live_state(symbol, day), st)
        self._mem.pop((symbol, day), None)

    def forget(self, symbol, day):
        self._mem.pop((symbol, day), None)


class StockFeed:
    """El SIP minuto a minuto del núcleo y las velas de 1 minuto de todas las acciones del registro."""

    def __init__(self, folder: Path, orderflow_root: Path, registry, calendar, now=None, on_day_final=None):
        self.folder = Path(folder)
        self.paths = StockPaths(orderflow_root)
        self.registry = registry
        self.calendar = calendar
        self._now = now or (lambda: int(time.time() * 1000))
        self.on_day_final = on_day_final            # (symbol, day) -> el repaso nocturno
        self.live = LiveDays(self.paths)
        self.enabled = True
        self.cursor = 0
        self.lr_state = {}
        self.last = {}
        self.errors = []
        self.other_process = False
        self._task = None
        self._lock_fh = None
        self._load()

    # --- estado ---
    def _state_path(self):
        return self.folder / "feed.json"

    def _load(self):
        data = _read_json(self._state_path(), {}) or {}
        self.enabled = bool(data.get("enabled", True))
        self.cursor = int(data.get("cursor") or 0)
        for sym, st in (data.get("lr") or {}).items():
            q = st.get("q")
            self.lr_state[sym] = (tuple(q) if q else None, st.get("p"), int(st.get("d") or 0))

    def _save(self):
        lr = {s: {"q": list(st[0]) if st[0] else None, "p": st[1], "d": st[2]} for s, st in self.lr_state.items()}
        _write_json(self._state_path(), {"enabled": self.enabled, "cursor": self.cursor, "lr": lr,
                                         "saved": self._now()})

    def set_enabled(self, value: bool):
        self.enabled = bool(value)
        self._save()

    def frontier(self) -> int:
        """El último minuto entero que el plan gratis deja pedir (su final)."""
        return (self._now() - SIP_DELAY_MS) // MINUTE_MS * MINUTE_MS

    # --- un solo proceso pide por carpeta ---
    def _take_lock(self) -> bool:
        if self._lock_fh is not None:
            return True
        path = self.folder / "feed.lock"
        path.parent.mkdir(parents=True, exist_ok=True)
        fh = open(path, "a+b")
        try:
            fh.seek(0)
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            fh.close()
            return False
        self._lock_fh = fh
        return True

    def _release_lock(self):
        if self._lock_fh is not None:
            try:
                if os.name == "nt":
                    import msvcrt
                    self._lock_fh.seek(0)
                    msvcrt.locking(self._lock_fh.fileno(), msvcrt.LK_UNLCK, 1)
            except OSError:
                pass
            self._lock_fh.close()
            self._lock_fh = None

    # --- bucle ---
    async def start(self):
        if _env_off() or self._task is not None:
            return
        self.other_process = not self._take_lock()
        self._task = asyncio.create_task(self._run())

    async def stop(self):
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):
                pass
            self._task = None
        self._release_lock()

    async def _run(self):
        while True:
            try:
                if not self._take_lock():
                    self.other_process = True
                    await asyncio.sleep(60)
                    continue
                self.other_process = False
                await self.calendar.refresh()
                wait = await self.step() if self.enabled else 30.0
                await asyncio.sleep(max(1.0, wait))
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self._error(f"vuelta fallida: {e}")
                await asyncio.sleep(20)

    def _error(self, msg: str):
        logger.error(f"[ACCIONES] {msg}")
        self.errors = (self.errors + [{"at": self._now(), "msg": msg[:300]}])[-20:]

    async def step(self) -> float:
        """Una tanda si hay minutos disponibles. Devuelve los segundos hasta la próxima mirada."""
        frontier = self.frontier()
        sess = self.calendar.session_of(self.cursor) if self.cursor else None
        if sess is None:
            sess = self.calendar.next_session_start(self.cursor or frontier)
            if sess is None:
                return 600.0
            if not self.cursor or self.cursor < sess["pre"]:
                self.cursor = sess["pre"]
                self.lr_state = {}           # sesión nueva: el último quote de ayer no vale para hoy
                self._save()
        if self.cursor >= sess["post"]:
            nxt = self.calendar.next_session_start(sess["post"])
            if nxt is None:
                return 600.0
            self._finish_days_before(nxt["pre"])
            self.cursor = nxt["pre"]
            self.lr_state = {}
            self._save()
            return 1.0
        in_rth = sess["open"] <= self.cursor < sess["close"]
        size = (RTH_WINDOW_MIN if in_rth else OFF_WINDOW_MIN) * MINUTE_MS
        end = min(frontier, sess["post"], self.cursor + size)
        if in_rth:
            end = min(end, max(sess["close"], self.cursor + MINUTE_MS))   # una tanda no cruza el cierre
        elif self.cursor < sess["open"]:
            end = min(end, sess["open"])
        if end <= self.cursor:
            # el próximo minuto queda disponible 16 minutos después de terminar
            ready = self.cursor + MINUTE_MS + SIP_DELAY_MS
            return max(1.0, (ready - self._now()) / 1000 + CHECK_AFTER_S)
        await self.pull(self.cursor, end, sess)
        self.cursor = end
        self._finish_days_before(self.cursor)
        self._save()
        return 0.2 if end < frontier else max(1.0, (end + MINUTE_MS + SIP_DELAY_MS - self._now()) / 1000 + CHECK_AFTER_S)

    def _finish_days_before(self, t_ms: int):
        """Los días UTC que ya terminaron quedan finales y pasan al repaso nocturno."""
        cut = utc_day(t_ms)
        for sym in self.registry.nucleo():
            for day in self.paths.live_days(sym):
                if day < cut:
                    st = _read_json(self.paths.live_state(sym, day), {}) or {}
                    if not st.get("final"):
                        self.live.finish(sym, day)
                        if self.on_day_final:
                            self.on_day_final(sym, day)

    async def _gather(self, path: str, symbols: list, start: int, end: int, key: str, parse, extra=None):
        """Las páginas de un pedido de varias acciones, pasadas a arrays por acción y por página."""
        out = {s: [] for s in symbols}
        params = {"symbols": ",".join(symbols), "start": ad.iso(start), "end": ad.iso(end), "limit": PAGE_LIMIT,
                  "feed": "sip", "sort": "asc", **(extra or {})}
        calls = 0
        async for page in ad._pages(ad._data_url(), path, params, key):
            calls += 1
            if isinstance(page, dict):
                for sym, rows in page.items():
                    if rows:
                        out.setdefault(sym, []).append(parse(rows))
        return out, calls

    async def pull(self, start: int, end: int, sess: dict):
        """Una tanda [start, end): trades y quotes del núcleo, y velas de 1 minuto de todas."""
        t0 = time.time()
        reg = self.registry.load()
        nucleo, everyone = reg["nucleo"], reg["nucleo"] + reg["velas"]
        calls = 0
        n_trades = n_quotes = 0
        if nucleo:
            trades, c1 = await self._gather("/v2/stocks/trades", nucleo, start, end, "trades", trade_arrays)
            quotes, c2 = await self._gather("/v2/stocks/quotes", nucleo, start, end, "quotes", quote_arrays)
            calls += c1 + c2
            bounds_by_day = {}
            for sym in nucleo:
                tr = concat(trades.get(sym, []), ("t", "p", "s", "f", "x"))
                qu = concat(quotes.get(sym, []), ("t", "b", "a"))
                n_quotes += len(qu["t"])
                cols, self.lr_state[sym] = await asyncio.to_thread(classify, tr, qu, self.lr_state.get(sym))
                for day, part in (split_days(cols) or {utc_day(start): cols}).items():
                    if day not in bounds_by_day:
                        bounds_by_day[day] = self.calendar.bounds(day)
                    n_trades += await asyncio.to_thread(self.live.add, sym, day, part, bounds_by_day[day],
                                                        min(end, day_start_ms(day) + DAY_MS))
        if everyone:
            bars, c3 = await self._gather("/v2/stocks/bars", everyone, start, end, "bars", lambda rows: rows,
                                          {"timeframe": "1Min", "adjustment": "raw"})
            calls += c3
            await asyncio.to_thread(self._write_bars, bars)
        self.last = {"start": start, "end": end, "trades": n_trades, "quotes": n_quotes, "calls": calls,
                     "seconds": round(time.time() - t0, 2), "at": self._now(), "session": sess["day"]}

    def _write_bars(self, bars: dict):
        lines = {}
        for sym, pages in bars.items():
            for rows in pages:
                for b in rows:
                    t = ad.ts_us(b["t"]) // 1000
                    lines.setdefault(utc_day(t), []).append(json.dumps(
                        {"S": sym, "t": t, "o": b.get("o"), "h": b.get("h"), "l": b.get("l"), "c": b.get("c"),
                         "v": b.get("v"), "n": b.get("n"), "vw": b.get("vw")}, separators=(",", ":")))
        for day, rows in lines.items():
            path = self.paths.live_bars(day)
            path.parent.mkdir(parents=True, exist_ok=True)
            with open(path, "a", encoding="utf-8") as fh:
                fh.write("\n".join(rows) + "\n")

    def status(self) -> dict:
        frontier = self.frontier()
        return {"enabled": self.enabled, "running": self._task is not None and not _env_off(),
                "other_process": self.other_process, "cursor": self.cursor, "frontier": frontier,
                "lag_min": round(max(0, frontier - self.cursor) / MINUTE_MS, 1) if self.cursor else None,
                "last": self.last, "errors": self.errors[-5:], "delay_min": SIP_DELAY_MS // MINUTE_MS}


def read_bars(paths: StockPaths, symbol: str, day: str) -> list:
    """Las velas de 1 minuto del día en curso de una acción, sin repetidas (la última manda), en orden."""
    path = paths.live_bars(day)
    if not path.exists():
        return []
    out = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if f'"S":"{symbol}"' not in line:
                continue
            try:
                b = json.loads(line)
            except ValueError:
                continue
            out[b["t"]] = b
    return [out[k] for k in sorted(out)]
