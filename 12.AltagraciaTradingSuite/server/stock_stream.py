# stock_stream.py - Listo para el vivo, los datos (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 7): el grabador de las
# acciones por el WebSocket de Alpaca. APAGADO DE FÁBRICA: se enciende con "stocks_live" en config/suite.json ("sip",
# con el plan de pago; "iex", el de un solo exchange, solo para probar) o con SUITE_STOCKS_LIVE.
#
# Arma el día en curso en los mismos archivos y con el mismo formato que el minuto a minuto (stock_feed.LiveDays): la
# cinta del núcleo con su lado de Lee-Ready, su almacén y su flujo de la sesión regular, y las velas de 1 minuto de todo
# el registro. Así todo lo que ya lee el día en curso (el gráfico, los footprints, la cocina, el simulador) no cambia.
#
#   - Las ráfagas se juntan por minuto: un minuto se escribe cuando terminó (y 2 s más, por lo que llega tarde).
#   - Un minuto sale del WebSocket solo si la conexión estuvo arriba todo el minuto. Si no (al arrancar, tras un corte o
#     si el minuto empezó antes de suscribirse), se pide al histórico de Alpaca del mismo feed, al momento: es la
#     curación. Con el SIP de pago y con IEX el histórico llega hasta ahora.
#   - El minuto a minuto (stock_feed) sigue corriendo de respaldo: lo que ya está guardado no lo vuelve a sumar
#     (LiveDays no repite minutos), y si este grabador se cae, él lo completa con su atraso.
#   - Los halts y los LULD (bandas de precio) quedan en data/stocks/stream/halts.jsonl y en el estado.
#   - Alpaca manda además, sin pedirlas, las anulaciones (T "x") y las correcciones (T "c") de trades: si su minuto todavía
#     no se escribió, el trade sale o se reemplaza; si ya se escribió, queda contado y lo arregla el repaso nocturno (el
#     día oficial del histórico ya trae las anulaciones aplicadas).
# Nunca envía nada. Un solo proceso por carpeta (stream.lock). SUITE_STOCKS=0 apaga todo lo de acciones.
#
# Con el vivo encendido, el reloj de las acciones va sin atraso (stock_candles.lag_ms = 0): ver main.py.
import asyncio
import json
import logging
import os
import threading
import time
from pathlib import Path

import numpy as np

import alpaca_data as ad
import stock_feed as sf
from stocks import MINUTE_MS

logger = logging.getLogger("suite.stocks")

STREAM_URL = "wss://stream.data.alpaca.markets/v2/{feed}"
FEEDS = ("sip", "iex")
GRACE_MS = 2000                 # tras el fin de un minuto, por lo que el WebSocket manda tarde
REST_WINDOW_MIN = 5             # la curación pide de a 5 minutos
RECONNECT_S = (1, 2, 5, 10, 30)


def ceil_minute(t_ms: int) -> int:
    return -(-int(t_ms) // MINUTE_MS) * MINUTE_MS


class FrontierView:
    """Hasta dónde llegó el día en curso del núcleo: lo más adelantado entre el minuto a minuto y el grabador en vivo.
    Lo leen las velas, el simulador, la central y la ruta del reloj (todos leen `.cursor`)."""

    def __init__(self, feed, stream_source):
        self._feed = feed
        self._stream = stream_source

    @property
    def cursor(self) -> int:
        s = self._stream()
        live = s.cursor if s is not None and s.running else 0
        return max(int(self._feed.cursor or 0), int(live or 0))


class StockStream:
    def __init__(self, folder: Path, feed, registry, calendar, feed_name: str = "sip", url: str = None, now=None,
                 keys=None, connect=None):
        if feed_name not in FEEDS:
            raise ValueError("el feed del vivo es sip o iex")
        self.folder = Path(folder)
        self.feeder = feed                           # el minuto a minuto: comparte su LiveDays y su _gather
        self.live = feed.live
        self.paths = feed.paths
        self.registry = registry
        self.calendar = calendar
        self.feed_name = feed_name
        self.url = url or os.environ.get("SUITE_ALPACA_STREAM_URL") or STREAM_URL.format(feed=feed_name)
        self._now = now or (lambda: int(time.time() * 1000))
        self._keys = keys or ad._keys
        self._connect = connect                      # para las pruebas: otra forma de abrir el WebSocket
        self.cursor = 0
        self.ws_since = None                         # desde cuándo está suscrito sin cortes (None: abajo)
        self.lr_state = {}
        self.trades, self.quotes, self.bars = {}, {}, []
        self.halts, self.luld = {}, {}
        self.fixes = {"anulados": 0, "anulados ya escritos": 0, "corregidos": 0, "corregidos ya escritos": 0}
        self.messages = 0
        self.connects = 0
        self.gaps = []                               # [desde, hasta] de cada corte, para el estado
        self._down_at = None
        self.last = {}
        self.errors = []
        self.running = False
        self._tasks = []
        self._lock_fh = None
        self._buf_lock = threading.Lock()

    # --- candado ---
    def _take_lock(self) -> bool:
        if self._lock_fh is not None:
            return True
        path = self.folder / "stream.lock"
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

    def _error(self, msg: str):
        logger.error(f"[ACCIONES VIVO] {msg}")
        self.errors = (self.errors + [{"at": self._now(), "msg": msg[:300]}])[-20:]

    # --- arranque ---
    async def start(self):
        if sf._env_off() or self._tasks:
            return
        if not self._take_lock():
            self._error("otro proceso graba el vivo con esta carpeta")
            return
        self.running = True
        self._tasks = [asyncio.create_task(self._ws_loop()), asyncio.create_task(self._flush_loop())]

    async def stop(self):
        self.running = False
        for t in self._tasks:
            t.cancel()
        for t in self._tasks:
            try:
                await t
            except (asyncio.CancelledError, Exception):
                pass
        self._tasks = []
        self._release_lock()

    # --- el WebSocket ---
    def _subscriptions(self):
        reg = self.registry.load()
        nucleo, everyone = reg["nucleo"], reg["nucleo"] + reg["velas"]
        return ({"action": "subscribe", "trades": nucleo, "quotes": nucleo, "bars": everyone},
                {"action": "subscribe", "statuses": nucleo, "lulds": nucleo})

    async def _open(self):
        if self._connect is not None:
            return await self._connect(self.url)
        import websockets
        return await websockets.connect(self.url, ping_interval=20, ping_timeout=20, max_size=None, open_timeout=15)

    async def _ws_loop(self):
        tries = 0
        while True:
            try:
                ws = await self._open()
                try:
                    key, secret = self._keys()
                    await ws.send(json.dumps({"action": "auth", "key": key, "secret": secret}))
                    ok = False
                    for _ in range(4):
                        for m in json.loads(await asyncio.wait_for(ws.recv(), 15)):
                            if m.get("T") == "error":
                                raise RuntimeError(f"Alpaca: {m.get('code')} {m.get('msg')}")
                            if m.get("T") == "success" and m.get("msg") == "authenticated":
                                ok = True
                        if ok:
                            break
                    if not ok:
                        raise RuntimeError("Alpaca no confirmó la clave")
                    main_sub, extra_sub = self._subscriptions()
                    await ws.send(json.dumps(main_sub))
                    await ws.send(json.dumps(extra_sub))
                    self.connects += 1
                    tries = 0
                    async for raw in ws:
                        self.on_messages(json.loads(raw))
                finally:
                    await ws.close()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self._error(f"el WebSocket se cortó: {type(e).__name__}: {e}")
            if self.ws_since is not None:
                self._down_at = self._now()             # el corte: hasta que vuelva la suscripción
            self.ws_since = None
            await asyncio.sleep(RECONNECT_S[min(tries, len(RECONNECT_S) - 1)])
            tries += 1

    def on_messages(self, items):
        """Lo que llega del WebSocket: se guarda por acción hasta que termine su minuto."""
        now = self._now()
        with self._buf_lock:
            for m in items if isinstance(items, list) else [items]:
                kind = m.get("T")
                sym = m.get("S")
                self.messages += 1
                if kind == "t":
                    self.trades.setdefault(sym, []).append(m)
                elif kind == "q":
                    self.quotes.setdefault(sym, []).append(m)
                elif kind == "b":
                    self.bars.append(m)
                elif kind == "subscription":
                    if self.ws_since is None and m.get("trades") is not None:
                        self.ws_since = now          # desde aquí el WebSocket tiene todo
                        if self._down_at:
                            self.gaps = (self.gaps + [[self._down_at, now]])[-20:]
                            self._down_at = None
                elif kind == "s":
                    self.halts[sym] = {k: m.get(k) for k in ("sc", "sm", "rc", "rm", "t", "z")}
                    self._note({"kind": "estado", "symbol": sym, **self.halts[sym]})
                elif kind == "l":
                    self.luld[sym] = {k: m.get(k) for k in ("u", "d", "i", "t", "z")}
                elif kind == "x":                       # anulación o error de un trade: sale si sigue esperando
                    rows = self.trades.get(sym, [])
                    keep = [r for r in rows if r.get("i") != m.get("i")]
                    self.fixes["anulados" if len(keep) < len(rows) else "anulados ya escritos"] += 1
                    self.trades[sym] = keep
                elif kind == "c":                       # corrección: el trade original con sus valores nuevos
                    rows = self.trades.get(sym, [])
                    hit = next((r for r in rows if r.get("i") == m.get("oi")), None)
                    if hit is not None:
                        hit.update(i=m.get("ci"), p=m.get("cp"), s=m.get("cs"), c=m.get("cc"))
                        self.fixes["corregidos"] += 1
                    else:
                        self.fixes["corregidos ya escritos"] += 1
                elif kind == "error":
                    self._error(f"Alpaca: {m.get('code')} {m.get('msg')}")

    def _note(self, entry: dict):
        path = self.folder / "halts.jsonl"
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps({"at": self._now(), **entry}, separators=(",", ":"), ensure_ascii=False) + "\n")

    # --- el día en curso, minuto a minuto ---
    async def _flush_loop(self):
        while True:
            try:
                await self.calendar.refresh()
                wait = await self.step()
                await asyncio.sleep(wait)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self._error(f"vuelta fallida: {type(e).__name__}: {e}")
                await asyncio.sleep(5)

    def _ws_has(self, minute: int) -> bool:
        return self.ws_since is not None and minute >= ceil_minute(self.ws_since)

    def _start_cursor(self, sess) -> int:
        """Desde dónde: lo que el día en curso ya tiene del núcleo (lo menos adelantado), o el inicio de la sesión."""
        day = sf.utc_day(sess["pre"])
        saved = [self.live.saved_at(s, day) for s in self.registry.nucleo()]
        done = min(saved) if saved and all(saved) else 0
        return max(sess["pre"], done // MINUTE_MS * MINUTE_MS)

    async def step(self) -> float:
        """Escribe el próximo tramo terminado. Devuelve los segundos hasta mirar otra vez."""
        now = self._now()
        ready = (now - GRACE_MS) // MINUTE_MS * MINUTE_MS            # minutos ya terminados
        sess = self.calendar.session_of(self.cursor or now)
        if sess is None:
            sess = self.calendar.next_session_start(self.cursor or now)
            if sess is None:
                return 60.0
            self.cursor = sess["pre"]
            self.lr_state = {}
        if not self.cursor:
            self.cursor = self._start_cursor(sess)
        if self.cursor < sess["pre"]:
            self.cursor = sess["pre"]
        if self.cursor >= sess["post"]:
            nxt = self.calendar.next_session_start(sess["post"])
            if nxt is None:
                return 60.0
            self.cursor, self.lr_state = nxt["pre"], {}
            self._drop_before(self.cursor)
            return 0.5
        end_cap = min(ready, sess["post"])
        if self.cursor >= end_cap:
            return max(0.25, min(5.0, (self.cursor + MINUTE_MS + GRACE_MS - now) / 1000))
        t0 = time.time()
        if self._ws_has(self.cursor):
            end = self.cursor + MINUTE_MS
            n = await self._from_ws(self.cursor, end, sess)
            source = "websocket"
        else:
            end = min(end_cap, self.cursor + REST_WINDOW_MIN * MINUTE_MS)
            if self.ws_since is not None:                 # lo que el WebSocket ya tiene entero no hace falta pedirlo
                end = max(self.cursor + MINUTE_MS, min(end, ceil_minute(self.ws_since)))
            n = await self._from_rest(self.cursor, end, sess)
            source = "histórico"
        self.last = {"start": self.cursor, "end": end, "source": source, "trades": n,
                     "seconds": round(time.time() - t0, 3), "at": self._now()}
        self.cursor = end
        self._drop_before(end)
        return 0.05

    def _drop_before(self, t_ms: int):
        """Lo del WebSocket anterior a t_ms ya no hace falta (salió del histórico o ya se escribió)."""
        with self._buf_lock:
            for book in (self.trades, self.quotes):
                for sym in list(book):
                    book[sym] = [m for m in book[sym] if ad.ts_us(m["t"]) // 1000 >= t_ms]
            self.bars = [b for b in self.bars if ad.ts_us(b["t"]) // 1000 >= t_ms]

    def _take(self, start: int, end: int):
        with self._buf_lock:
            trades, quotes = {}, {}
            for book, out in ((self.trades, trades), (self.quotes, quotes)):
                for sym, rows in book.items():
                    keep, mine = [], []
                    for m in rows:
                        t = ad.ts_us(m["t"]) // 1000
                        (mine if start <= t < end else keep).append(m)
                    book[sym] = keep
                    out[sym] = mine
            bars = [b for b in self.bars if start <= ad.ts_us(b["t"]) // 1000 < end]
            self.bars = [b for b in self.bars if not start <= ad.ts_us(b["t"]) // 1000 < end]
        return trades, quotes, bars

    async def _write(self, trades_by: dict, quotes_by: dict, start: int, end: int, sess) -> int:
        n = 0
        bounds = {}
        for sym in self.registry.nucleo():
            tr = trades_by.get(sym)
            qu = quotes_by.get(sym)
            tr = tr if isinstance(tr, dict) else sf.trade_arrays(tr or [])
            qu = qu if isinstance(qu, dict) else sf.quote_arrays(qu or [])
            cols, self.lr_state[sym] = await asyncio.to_thread(sf.classify, tr, qu, self.lr_state.get(sym))
            for day, part in (sf.split_days(cols) or {sf.utc_day(start): cols}).items():
                if day not in bounds:
                    bounds[day] = self.calendar.bounds(day)
                n += await asyncio.to_thread(self.live.add, sym, day, part, bounds[day],
                                             min(end, sf.day_start_ms(day) + sf.DAY_MS))
        return n

    async def _from_ws(self, start: int, end: int, sess) -> int:
        trades, quotes, bars = self._take(start, end)
        n = await self._write(trades, quotes, start, end, sess)
        if bars:
            await asyncio.to_thread(self.feeder._write_bars, self._bars_by_symbol(bars))
        return n

    @staticmethod
    def _bars_by_symbol(bars: list) -> dict:
        out = {}
        for b in bars:
            out.setdefault(b.get("S"), []).append(b)
        return {s: [rows] for s, rows in out.items()}

    async def _from_rest(self, start: int, end: int, sess) -> int:
        """La curación: el tramo del histórico de Alpaca, del mismo feed que el WebSocket."""
        reg = self.registry.load()
        nucleo, everyone = reg["nucleo"], reg["nucleo"] + reg["velas"]
        extra = {"feed": self.feed_name}
        n = 0
        if nucleo:
            trades, _ = await self.feeder._gather("/v2/stocks/trades", nucleo, start, end, "trades", sf.trade_arrays, extra)
            quotes, _ = await self.feeder._gather("/v2/stocks/quotes", nucleo, start, end, "quotes", sf.quote_arrays, extra)
            tr = {s: sf.concat(trades.get(s, []), ("t", "p", "s", "f", "x")) for s in nucleo}
            qu = {s: sf.concat(quotes.get(s, []), ("t", "b", "a")) for s in nucleo}
            n = await self._write(tr, qu, start, end, sess)
        if everyone:
            bars, _ = await self.feeder._gather("/v2/stocks/bars", everyone, start, end, "bars", lambda rows: rows,
                                                {**extra, "timeframe": "1Min", "adjustment": "raw"})
            await asyncio.to_thread(self.feeder._write_bars, bars)
        return n

    def status(self) -> dict:
        now = self._now()
        with self._buf_lock:
            waiting = sum(len(v) for v in self.trades.values()) + sum(len(v) for v in self.quotes.values())
        return {"running": self.running, "feed": self.feed_name, "connected": self.ws_since is not None,
                "since": self.ws_since, "cursor": self.cursor, "behind_s": round(max(0, now - self.cursor) / 1000, 1) if self.cursor else None,
                "messages": self.messages, "waiting": waiting, "fixes": self.fixes, "connects": self.connects, "gaps": self.gaps[-5:],
                "halts": self.halts, "luld": self.luld, "last": self.last, "errors": self.errors[-5:]}
