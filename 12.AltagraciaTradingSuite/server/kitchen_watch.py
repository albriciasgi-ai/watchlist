# kitchen_watch.py - La central de estrategias en vivo (28/11/2026): las estrategias de la cocina de App 1, armadas
# aqui, se evaluan al cierre de cada vela con el motor de App 1 (kitchen.py, sin copiarlo) y se anotan sus senales.
# Este modulo solo registra: no envia nada. Quien quiera hacer algo con una senal (avisar al celular, la
# semiautomatica y la automatica de kitchen_auto.py) se apunta con `listeners` y lo que devuelve queda anotado junto a la
# senal.
#
#   GET  /api/central/status   estado del vigilante
#   GET  /api/central/armed    lo armado
#   POST /api/central/arm      {"strategy", "v", "tf", "symbols": [...] | "all"}: arma una version exacta
#   POST /api/central/disarm   {"id"} o {"all": true}
#   GET  /api/central/state    como va ahora cada estrategia, moneda y lado (los semaforos), lo mas avanzado primero;
#                              desde el 01/12 cada fila trae `trail`, sus ultimas TRAIL velas capa por capa
#   GET  /api/central/candles/{symbol}?tf=&n=   las ultimas velas cerradas que guarda el vigilante (el detalle)
#   GET  /api/central/log      senales anotadas, las mas nuevas primero (?symbol=, ?limit=, ?day=AAAA-MM-DD)
#   y las rutas de la cocina, para la pestana de la suite: /api/kitchen/strategies (kitchen_store de App 1),
#   /api/kitchen/catalog y /api/kitchen/evaluate/{symbol}
#
# Datos en data/kitchen: armed.json, signals/AAAA-MM-DD.jsonl (por dia UTC en que se supo cada senal),
# actions/AAAA-MM-DD.jsonl (lo que se hizo con cada una) y detector.lock (un solo proceso vigila por carpeta).
# SUITE_KITCHEN=0 apaga el vigilante (sin esa variable vale SUITE_SWING, que las pruebas ponen en 0); las rutas siguen.
#
# Reglas:
#   - una estrategia armada apunta a una version exacta (no cambia aunque se guarde otra) y a un marco, para unas
#     monedas o para todas las de la suite;
#   - una senal se sabe al cerrar su vela. Su clave es estrategia, version, moneda, marco, vela y lado: no se repite;
#   - lo anterior a armar no cuenta, y tras un reinicio solo cuenta lo que cierra desde que arranco: nunca se dispara
#     una senal vieja;
#   - lo que en la cocina calcula el grafico (VWAP, interes abierto, CVD y delta, Swing) lo arma el servidor con la
#     misma cuenta (kitchen_page.py) y con los ajustes del grafico al armar. Si una serie no se pudo armar, el estado
#     lo dice y ese bloque no se cumple, asi que no hay senales falsas;
#   - con bloques de order flow se espera a que el almacen en vivo tenga la vela (va 1 a 2 minutos atras).
#
# Acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 5): una estrategia se arma tambien en acciones del registro
# (`stocks`). Van en diferido: su reloj (17.5 minutos atras), sus velas (stock_candles: 1h y 4h desde las 09:30) y, en el
# nucleo, su order flow hasta donde llego el minuto a minuto. Una noche o un fin de semana no son un hueco. La demora
# de una senal se mide contra ese reloj, y su `known_at` es la hora del mercado. «Todas» son las monedas de la suite.
import asyncio
import json
import logging
import os
import re
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool

import kitchen         # App 1 (su backend esta en sys.path)
import kitchen_store   # App 1: las estrategias en disco
import candles
import kitchen_page
import swing_watch

logger = logging.getLogger("suite.kitchen")

TFS = {"1m": ("1", 1), "5m": ("5", 5), "15m": ("15", 15), "1h": ("60", 60), "4h": ("240", 240)}
# Dias de velas de cada marco: lo recorrido y lo que calienta los indicadores (35 dias o 300 velas, como el probador)
DAYS = {"1m": 3, "5m": 10, "15m": 30, "1h": 60, "4h": 200}
CHECK_DELAY_MS = 4000      # tras el cierre, para que Bybit ya tenga la vela cerrada
RETRY_S = 4                # si a una moneda le falta la vela o el order flow, se vuelve a mirar
FLOW_WAIT_MS = 170_000     # cuanto se espera al almacen en vivo antes de evaluar sin la ultima vela de order flow
REFRESH_MS = 6 * 3_600_000 # cada cuanto se piden las velas completas otra vez
RECENT = 200
BACK = 12                  # velas hacia atras en que se buscan senales al evaluar (una pausa corta se recupera)
TRAIL = 60                 # velas de la tira de cada cuadro de los Semaforos (01/12): cada capa, vela a vela (kitchen.side_trail)
CANDLES_MAX = 300          # velas que puede pedir el detalle de los Semaforos
LATE_BARS = 1              # una senal anotada mas de tantas velas tarde lleva `late`
GAP_BARS = 60              # velas recientes en que se mira si falta alguna
MAX_PARALLEL = 3
LOG_MEMORY = 2000
MAX_ARMED = 40
MAX_SYMBOLS = 60
SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,20}USDT$")
SIDE_NAME = {1: "largo", -1: "corto"}


def _now_ms() -> int:
    return int(time.time() * 1000)


def _env_off() -> bool:
    return os.environ.get("SUITE_KITCHEN", os.environ.get("SUITE_SWING", "1")) == "0"


def signal_key(strategy, v, symbol, tf, t, side) -> str:
    return f"{strategy}|{v}|{symbol}|{tf}|{t}|{side}"


def has_gap(rows: list, step: int, last: int = GAP_BARS) -> bool:
    """Si falta alguna vela entre las ultimas `last` cerradas."""
    tail = rows[-last:]
    return any(b["timestamp"] - a["timestamp"] != step for a, b in zip(tail, tail[1:]))


def _keep_prev(st: dict, out: dict):
    """Guarda el estado de la vela anterior al llegar el de una vela nueva (journal, 02/12): una decision que llega en
    el momento en que cierra otra vela toma el de la vela que ya estaba cerrada al decidir, nunca uno posterior."""
    now = st.get("now")
    if now is not None and now.get("t") != out.get("t"):
        st["prev"] = now


def _side_name(side) -> str:
    return "long" if side in (1, "long", "Buy") else "short"


def _reading_side(out: dict, side, trail: bool = True) -> dict:
    """El lado pedido del estado de la estrategia, tal como lo da kitchen.status: contexto, zona, cada paso (lo que
    lleva y lo que pide), cada bloque (hace cuantas velas se cumplio) y, con `trail`, la tira de sus ultimas velas."""
    want = 1 if side in (1, "long", "Buy") else -1
    for item in out.get("sides") or []:
        if item.get("side") == want:
            return item if trail else {k: v for k, v in item.items() if k != "trail"}
    return {}


class KitchenWatch:
    def __init__(self, folder: Path, symbols_source=None, fetch_full=None, fetch_recent=None, now=None, flow_until=None,
                 store=kitchen_store, page_source=None, stocks=None):
        self.folder = Path(folder)
        self._symbols_source = symbols_source or (lambda: [])
        self._fetch_full = fetch_full or candles.klines
        self._fetch_recent = fetch_recent or swing_watch.bybit_recent
        self._flow_until = flow_until          # (moneda) -> hasta que hora tiene trades el almacen en vivo, o None
        self._page = page_source               # kitchen_page.PageSeries: lo que en la cocina calcula el grafico
        # Las acciones (fase 5): {"ok": (simbolo) -> bool, "clock": () -> ms, "rows": async (simbolo, marco) -> velas
        # cerradas al reloj, "flow_until": (simbolo) -> ms o None}. Sin esto, solo monedas
        self._stocks = stocks
        self._now = now or _now_ms
        self.store = store
        self.started_ms = self._now()
        self.armed_error = None
        self.armed = self._load_armed()
        self.listeners = []                    # async (senal) -> dict | None: lo que se hizo con ella
        self._state = {}                       # (id de lo armado, moneda) -> estado
        self._candles = {}                     # (moneda, marco) -> {"rows", "full_at"}
        self._recent = deque(maxlen=LOG_MEMORY)
        self._actions = {}
        self._keys = set()
        self._key_order = deque()
        self._day_counts = {}
        self._lock_fh = None
        self._task = None
        self._wake = None
        self.other_process = False
        self.round = None
        self._load_recent()

    # --- lo armado ---
    def _armed_path(self) -> Path:
        return self.folder / "armed.json"

    def _load_armed(self) -> list:
        path = self._armed_path()
        if not path.exists():
            return []
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            return [a for a in raw.get("armed", []) if isinstance(a, dict) and a.get("id") and a.get("tf") in TFS]
        except (ValueError, OSError, AttributeError) as e:
            # Un archivo ilegible no se pisa ni se da por vacio en silencio: no se vigila nada hasta armar de nuevo
            self.armed_error = f"armed.json ilegible: {e}"[:200]
            return []

    def _save_armed(self):
        path = self._armed_path()
        if self.armed_error and path.exists():
            stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
            path.with_name(f"armed.danado-{stamp}.json").write_bytes(path.read_bytes())
        swing_watch._write_atomic(path, json.dumps({"armed": self.armed}, indent=1, ensure_ascii=False))
        self.armed_error = None

    def arm(self, body: dict) -> dict:
        """Arma una version exacta de una estrategia, en un marco, para unas monedas o para todas las de la suite.
        Armar otra vez la misma (estrategia, version y marco) cambia sus monedas: las que ya estaban conservan desde
        cuando cuentan y las nuevas cuentan desde ahora."""
        if not isinstance(body, dict):
            raise ValueError("el cuerpo debe ser un objeto")
        sid = str(body.get("strategy") or "")
        try:
            v = int(body.get("v"))
        except (TypeError, ValueError):
            raise ValueError("v es el numero de la version")
        strategy, version = self.store.version(sid, v)
        if strategy is None or version is None:
            raise ValueError("esa estrategia o esa version no estan guardadas")
        doc = kitchen.clean_doc(version["doc"])
        if not any(g["blocks"] for g in doc["gat"]):
            raise ValueError("la estrategia no tiene gatillo: no puede dar senales")
        tf = body.get("tf") or strategy.get("tf")
        if tf not in TFS:
            raise ValueError("el marco es 1m, 5m, 15m, 1h o 4h")
        symbols = body.get("symbols", [strategy.get("symbol")])
        if symbols != "all":
            if not isinstance(symbols, list) or not symbols or len(symbols) > MAX_SYMBOLS:
                raise ValueError(f'symbols es "all" o una lista de 1 a {MAX_SYMBOLS} monedas')
            clean = []
            for s in symbols:
                if not isinstance(s, str):
                    raise ValueError(f"moneda invalida: {s!r}")
                if not (SYMBOL_RE.match(s) or self.is_stock(s)):
                    raise ValueError(f"moneda invalida: {s} (ni moneda de Bybit ni accion del registro de la suite)")
                if s not in clean:
                    clean.append(s)
            symbols = clean
        now = self._now()
        aid = f"{sid}-v{v}-{tf}"
        found = next((a for a in self.armed if a["id"] == aid), None)
        if found is None and len(self.armed) >= MAX_ARMED:
            raise ValueError(f"hay {MAX_ARMED} estrategias armadas: desarma alguna")
        old = dict((found or {}).get("since") or {})
        was_all = found is not None and found.get("symbols") == "all"
        if symbols == "all":
            # De una lista a todas: las de la lista conservan su fecha y las demas cuentan desde ahora
            since, armed_at = old, found["armed_at"] if was_all else now
        else:
            since = {s: old.get(s, found["armed_at"] if was_all else now) for s in symbols}
            armed_at = found["armed_at"] if found else now
        entry = {"id": aid, "strategy": sid, "v": v, "name": strategy.get("name") or "Estrategia", "tf": tf,
                 "symbols": symbols, "armed_at": armed_at, "since": since, "side": doc["side"]}
        # Los ajustes: desde el 29/11 viajan con cada version (los que la estrategia lee: VWAP, flow del interes abierto,
        # CVD, Swing y los del modal de SMC, Williams, VPA, Volumen de Respuesta y S&R), y armarla los usa. Una version
        # guardada antes no los trae: van los del grafico al armar, como antes, y armar otra vez sin mandarlos conserva
        # los que habia
        own = version.get("settings") if isinstance(version.get("settings"), dict) else None
        if own is not None:
            entry["page"] = kitchen_page.clean_settings(own.get("page"))
            session = kitchen.clean_session(own.get("session"))
            entry["settings"] = {k: v for k, v in session.items() if k != "stamp"}
            if own.get("swing"):
                entry["swing"] = kitchen_page.clean_swing(own["swing"])
            entry["fromVersion"] = True
        else:
            entry["page"] = kitchen_page.clean_settings(body["page"]) if "page" in body else (found or {}).get("page") or kitchen_page.clean_settings(None)
            if "settings" in body:
                session = kitchen.clean_session(body["settings"])
                entry["settings"] = {k: v for k, v in session.items() if k != "stamp"}
            else:
                entry["settings"] = (found or {}).get("settings") or {}
        entry["reads"] = sorted(kitchen_page.needs(doc))
        self.armed = [a for a in self.armed if a["id"] != aid] + [entry]
        self._save_armed()
        keep = set(self.symbols_of(entry))
        self._state = {k: s for k, s in self._state.items() if k[0] != aid or k[1] in keep}
        if self._wake is not None:
            self._wake.set()
        return entry

    def disarm(self, aid=None, everything=False) -> int:
        before = len(self.armed)
        self.armed = [] if everything else [a for a in self.armed if a["id"] != aid]
        if len(self.armed) != before or self.armed_error:
            self._save_armed()
        alive = {a["id"] for a in self.armed}
        self._state = {k: s for k, s in self._state.items() if k[0] in alive}
        return before - len(self.armed)

    def is_stock(self, symbol) -> bool:
        try:
            return bool(self._stocks) and isinstance(symbol, str) and not SYMBOL_RE.match(symbol) and bool(self._stocks["ok"](symbol))
        except Exception:
            return False

    def _lag(self) -> int:
        """Cuanto va atras el reloj de las acciones (lo armado se anota con la hora de ahora)."""
        return max(0, self._now() - int(self._stocks["clock"]())) if self._stocks else 0

    def symbols_of(self, entry: dict) -> list:
        if entry["symbols"] == "all":
            try:
                return [s for s in self._symbols_source() if SYMBOL_RE.match(s)][:MAX_SYMBOLS]
            except Exception:
                return []
        return [s for s in entry["symbols"] if SYMBOL_RE.match(s) or self.is_stock(s)]

    def _since(self, entry: dict, symbol: str) -> int:
        """Desde cuando cuenta esa moneda: desde que se armo y nunca antes de que arrancara este proceso."""
        return max(self.started_ms, int((entry.get("since") or {}).get(symbol, entry["armed_at"])))

    # --- un solo proceso vigila por carpeta ---
    def _take_lock(self) -> bool:
        if self._lock_fh is not None:
            return True
        path = self.folder / "detector.lock"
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
        self._load_recent()   # lo que anoto el proceso anterior no se repite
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
        self._wake = asyncio.Event()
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

    def _next_wake(self, now: int) -> int:
        steps = {TFS[a["tf"]][1] * 60_000 for a in self.armed} or {60_000}
        wake = min((now - CHECK_DELAY_MS) // step * step + step + CHECK_DELAY_MS for step in steps)
        # Con acciones armadas, cada minuto de su reloj (sus velas de 1h y 4h van desde las 09:30, y el reloj va atras)
        if self._stocks and any(self.is_stock(s) for a in self.armed for s in self.symbols_of(a)):
            lag = self._lag()
            clock = now - lag
            wake = min(wake, (clock - CHECK_DELAY_MS) // 60_000 * 60_000 + 60_000 + CHECK_DELAY_MS + lag)
        return wake

    async def _run(self):
        retry = False
        while True:
            try:
                now = self._now()
                wait = RETRY_S if retry else max(0.05, (self._next_wake(now) - now) / 1000)
                try:
                    await asyncio.wait_for(self._wake.wait(), timeout=wait)
                    self._wake.clear()   # se armo o se desarmo algo: se mira ya
                except asyncio.TimeoutError:
                    pass
                if not self._take_lock():
                    self.other_process = True
                    retry = False
                    continue
                self.other_process = False
                retry = await self.check_all()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"[CENTRAL] vuelta fallida: {e}")
                await asyncio.sleep(5)

    async def check_all(self) -> bool:
        """Una vuelta: cada estrategia armada, en cada una de sus monedas. True si alguna quedo esperando (la vela de
        Bybit o el order flow) y hay que volver a mirar pronto."""
        began = time.time()
        gate = asyncio.Semaphore(MAX_PARALLEL)
        pairs = [(entry, symbol) for entry in list(self.armed) for symbol in self.symbols_of(entry)]

        async def one(entry, symbol):
            async with gate:
                return await self.check(entry, symbol)

        waiting = await asyncio.gather(*(one(e, s) for e, s in pairs), return_exceptions=True)
        self.round = {"at": self._now(), "seconds": round(time.time() - began, 2), "checks": len(pairs)}
        return any(w is True for w in waiting)

    async def _rows(self, symbol: str, tf: str, step: int, now: int) -> list:
        """Las velas cerradas de esa moneda y marco: completas la primera vez y cada 6 horas; entre medio, solo las
        ultimas, unidas a las de antes. Si entre unas y otras falta alguna, completas otra vez."""
        interval = TFS[tf][0]
        kept = self._candles.get((symbol, tf))
        if kept is not None and now - kept["full_at"] < REFRESH_MS:
            recent = await self._fetch_recent(symbol, interval, RECENT)
            if recent and recent[0]["timestamp"] <= kept["rows"][-1]["timestamp"] + step:
                merged = {r["timestamp"]: r for r in kept["rows"]}
                merged.update({r["timestamp"]: r for r in recent})
                # La vela en curso nunca se guarda: si Bybit tarda en dar la cerrada, no se toma por cerrada la copia a medias
                kept["rows"] = [merged[t] for t in sorted(merged) if t + step <= now]
                return kept["rows"]
        rows = await self._fetch_full(symbol, interval, DAYS[tf])
        rows = [{k: r[k] for k in ("timestamp", "open", "high", "low", "close", "volume")} for r in rows if r["timestamp"] + step <= now]
        self._candles[(symbol, tf)] = {"rows": rows, "full_at": now}
        while len(self._candles) > 400:
            self._candles.pop(next(iter(self._candles)))
        return rows

    async def check(self, entry: dict, symbol: str) -> bool:
        """Evalua una estrategia armada en una moneda si cerro una vela desde la ultima vez. Devuelve True si quedo
        esperando y hay que volver a mirar."""
        if self.is_stock(symbol):
            return await self.check_stock(entry, symbol)
        tf = entry["tf"]
        step = TFS[tf][1] * 60_000
        now = self._now()
        key = (entry["id"], symbol)
        st = self._state.get(key)
        if st is None:
            # Una moneda que aparece (recien armada, o agregada a la suite) cuenta desde ahora: nada anterior se anota tarde
            st = {"cut": max(self._since(entry, symbol), now), "checks": 0, "signals": 0, "errors": 0, "error": None, "last_check": None,
                  "now": None, "waiting": None, "wait_from": None, "gap": False, "flow_late": False, "page_errors": {}}
            self._state[key] = st
        newest_close = (now - CHECK_DELAY_MS) // step * step
        if newest_close <= st["cut"] and st["now"] is not None:
            return False
        try:
            strategy, version = self.store.version(entry["strategy"], entry["v"])
            if version is None:
                raise RuntimeError("la version armada ya no esta guardada")
            doc = kitchen.clean_doc(version["doc"])
            rows = await self._rows(symbol, tf, step, now)
            if not rows:
                raise RuntimeError("Bybit no dio velas cerradas")
            closed = rows[-1]["timestamp"] + step
            if closed < newest_close:
                # Bybit todavia no da la vela recien cerrada: se vuelve a mirar, sin anotar nada
                st["waiting"] = "la vela de Bybit"
                st["wait_from"] = st["wait_from"] or now
                if now - st["wait_from"] < 60_000:
                    return True
                raise RuntimeError("Bybit no da la ultima vela cerrada")
            flow_late = False
            if kitchen.uses_flow(doc) and self._flow_until is not None:
                until = await run_in_threadpool(self._flow_until, symbol)
                if until is not None and until < closed:
                    if now - closed < FLOW_WAIT_MS:
                        st["waiting"] = "el order flow de la vela"
                        return True
                    flow_late = True
            # Lo que en la cocina calcula el grafico: aqui lo arma el servidor, solo lo que la estrategia lee
            page, page_errors = None, {}
            wanted = kitchen_page.needs(doc)
            if wanted and self._page is not None:
                page, page_errors = await self._page.build(symbol, TFS[tf][1], rows, wanted, entry.get("page"), entry.get("swing"))
            out = await run_in_threadpool(kitchen.status, symbol, TFS[tf][1],
                                          [[r["timestamp"], r["open"], r["high"], r["low"], r["close"], r["volume"]] for r in rows],
                                          version["doc"], page, entry.get("settings") or None, BACK, trail=TRAIL)
            if not out.get("success"):
                raise RuntimeError(out.get("message") or "el motor no pudo evaluar")
            if out["pending"] and now - closed < FLOW_WAIT_MS:
                st["waiting"] = "el order flow (leyendo los trades)"
                return True
            gap = has_gap(rows, step)
            st["page_errors"] = page_errors      # la lectura de cada senal lo anota (journal, 02/12)
            if closed > st["cut"]:
                since = self._since(entry, symbol)
                for sig in out["signals"]:
                    known = sig["t"] + step
                    if st["cut"] < known <= closed and known > since:
                        await self._record(entry, symbol, sig, known, closed, step, gap, flow_late, out, st)
                st["cut"] = closed
            _keep_prev(st, out)
            st.update(now=out, waiting=None, wait_from=None, gap=gap, flow_late=flow_late, last_check=now, error=None, page_errors=page_errors)
            st["checks"] += 1
            return False
        except Exception as e:
            st["errors"] += 1
            st["waiting"], st["wait_from"] = None, None
            st["error"] = f"{type(e).__name__}: {e}"[:200]
            st["last_check"] = now
            logger.warning(f"[CENTRAL] {entry['id']} {symbol}: {st['error']}")
            return False

    async def check_stock(self, entry: dict, symbol: str) -> bool:
        """Una accion (fase 5): con su reloj en diferido y sus velas. Lo demas, como una moneda."""
        tf = entry["tf"]
        step = TFS[tf][1] * 60_000
        clock = int(self._stocks["clock"]())
        key = (entry["id"], symbol)
        st = self._state.get(key)
        since = self._since(entry, symbol) - self._lag()     # desde que se armo, en la hora del mercado
        if st is None:
            st = {"cut": max(since, clock), "checks": 0, "signals": 0, "errors": 0, "error": None, "last_check": None,
                  "now": None, "waiting": None, "wait_from": None, "gap": False, "flow_late": False, "page_errors": {},
                  "market": "stocks"}
            self._state[key] = st
        try:
            strategy, version = self.store.version(entry["strategy"], entry["v"])
            if version is None:
                raise RuntimeError("la version armada ya no esta guardada")
            doc = kitchen.clean_doc(version["doc"])
            rows = await self._stocks["rows"](symbol, tf)
            if not rows:
                raise RuntimeError("sin velas cerradas de la accion")
            closed = rows[-1]["timestamp"] + step
            if closed <= st["cut"] and st["now"] is not None:
                return False
            flow_late = False
            if kitchen.uses_flow(doc) and self._stocks.get("flow_until"):
                until = self._stocks["flow_until"](symbol)
                if until is not None and until < min(closed, clock):
                    flow_late = True             # el minuto a minuto va atras: los bloques de order flow lo dicen
            page, page_errors = None, {}
            wanted = kitchen_page.needs(doc)
            if wanted and self._page is not None:
                page, page_errors = await self._page.build(symbol, TFS[tf][1], rows, wanted, entry.get("page"))
            # La tira de los Semaforos (01/12), como en una moneda: con las noches y los fines de semana sin velas, cada
            # columna lleva su hora (`times`)
            out = await run_in_threadpool(kitchen.status, symbol, TFS[tf][1],
                                          [[r["timestamp"], r["open"], r["high"], r["low"], r["close"], r["volume"]] for r in rows],
                                          version["doc"], page, entry.get("settings") or None, BACK, trail=TRAIL)
            if not out.get("success"):
                raise RuntimeError(out.get("message") or "el motor no pudo evaluar")
            if out["pending"] and clock - closed < FLOW_WAIT_MS:
                st["waiting"] = "el order flow (leyendo los trades)"
                return True
            st["page_errors"] = page_errors
            if closed > st["cut"]:
                for sig in out["signals"]:
                    known = sig["t"] + step
                    if st["cut"] < known <= closed and known > since:
                        await self._record(entry, symbol, sig, known, closed, step, False, flow_late, out, st, now=clock)
                st["cut"] = closed
            _keep_prev(st, out)
            st.update(now=out, waiting=None, wait_from=None, gap=False, flow_late=flow_late, last_check=self._now(), error=None,
                      page_errors=page_errors)
            st["checks"] += 1
            return False
        except Exception as e:
            st["errors"] += 1
            st["waiting"], st["wait_from"] = None, None
            st["error"] = f"{type(e).__name__}: {e}"[:200]
            st["last_check"] = self._now()
            logger.warning(f"[CENTRAL] {entry['id']} {symbol}: {st['error']}")
            return False

    # --- registro ---
    def _day_file(self, ms: int, kind="signals") -> Path:
        return self.folder / kind / (datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d") + ".jsonl")

    def _remember(self, key: str):
        self._keys.add(key)
        self._key_order.append(key)
        while len(self._key_order) > LOG_MEMORY * 4:
            self._keys.discard(self._key_order.popleft())

    @staticmethod
    def _append(path: Path, entry: dict):
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry, separators=(",", ":"), ensure_ascii=False) + "\n")

    async def _record(self, entry, symbol, sig, known, closed, step, gap, flow_late, out, st, now=None):
        key = signal_key(entry["strategy"], entry["v"], symbol, entry["tf"], sig["t"], sig["side"])
        if key in self._keys:
            return
        stock = now is not None              # una accion: la demora, contra su reloj en diferido
        now = self._now() if now is None else now
        late = int((closed - known) // step)
        signal = {"key": key, "arm": entry["id"], "strategy": entry["strategy"], "name": entry["name"], "v": entry["v"],
                  "symbol": symbol, "tf": entry["tf"], "side": sig["side"], "t": sig["t"], "known_at": known,
                  "detected_at": now, "delay_ms": now - known, "late": late, "gap": bool(gap), "flow_late": bool(flow_late),
                  "close": sig["close"], "high": sig["high"], "low": sig["low"], "atr": sig["atr"], "zone": sig["zone"],
                  "swing": sig.get("swing"), "market": "stocks" if stock else "crypto",
                  "unavailable": len(out["unavailable"]),
                  # Largo y corto en la misma vela (02/12): ni el ticket ni la automatica abren ninguno, como la cocina y el
                  # backtesting global (H19)
                  "both": any(o["t"] == sig["t"] and o["side"] != sig["side"] for o in out["signals"]),
                  "text": f"Señal de {SIDE_NAME[sig['side']]} · {entry['name']} v{entry['v']} · {symbol} {entry['tf']}"}
        path = self._day_file(known)
        self._append(path, signal)      # primero se anota: pase lo que pase despues, la senal no se repite
        # La lectura de la estrategia en la vela de la senal (02/12, el journal de la suite): lo que decia cada capa y
        # cada bloque, con la tira de sus ultimas velas. Aparte de la senal, para no agrandar el registro que se lee
        try:
            self._append(self._day_file(known, "readings"), {
                "key": key, "known_at": known, "t": out["t"], "sig_t": sig["t"], "bars_after": int((out["t"] - sig["t"]) // step),
                "close": out.get("close"), "atr": out.get("atr"), "state": _reading_side(out, sig["side"]),
                "other": _reading_side(out, -sig["side"], trail=False) or None,
                "unavailable": out.get("unavailable") or [], "page_errors": st.get("page_errors") or {},
                "flowLiveDays": out.get("flowLiveDays"), "settings": entry.get("settings") or None,
                "page": entry.get("page") or None})
        except Exception as e:   # la lectura nunca impide anotar ni actuar sobre la senal
            logger.warning(f"[CENTRAL] lectura de {key}: {type(e).__name__}: {e}")
        self._remember(key)
        self._recent.append(signal)
        self._day_counts[path.stem] = self._day_counts.get(path.stem, 0) + 1
        st["signals"] += 1
        for listener in list(self.listeners):
            try:
                action = await listener(dict(signal))
            except Exception as e:
                action = {"status": "error", "why": f"{type(e).__name__}: {e}"[:200]}
            if action:
                action = {"key": key, "at": self._now(), **action}
                self._append(self._day_file(known, "actions"), action)
                self._actions.setdefault(key, []).append(action)

    def _load_recent(self):
        entries, actions = [], {}
        for kind in ("signals", "actions"):
            folder = self.folder / kind
            for path in (sorted(folder.glob("*.jsonl"))[-3:] if folder.exists() else []):
                for line in path.read_text(encoding="utf-8").splitlines():
                    try:
                        row = json.loads(line)
                    except ValueError:
                        continue   # una linea cortada (el PC se apago al escribir) no detiene la lectura
                    if kind == "signals":
                        entries.append(row)
                    elif row.get("key"):
                        actions.setdefault(row["key"], []).append(row)
        entries.sort(key=lambda x: (x.get("known_at") or 0, x.get("symbol") or ""))
        self._recent = deque(entries[-LOG_MEMORY:], maxlen=LOG_MEMORY)
        self._actions = actions
        self._day_counts = {}
        for x in entries:
            day = self._day_file(x.get("known_at") or 0).stem
            self._day_counts[day] = self._day_counts.get(day, 0) + 1
            if x.get("key"):
                self._remember(x["key"])

    # --- lo que lee el journal (02/12) ---
    def _day_rows(self, kind: str, day_ms: int, around: int = 1) -> list:
        """Las lineas de `kind` de los dias UTC alrededor de `day_ms` (el dia, y `around` antes y despues)."""
        out = []
        for k in range(-around, around + 1):
            path = self._day_file(day_ms + k * 86_400_000, kind)
            for line in (path.read_text(encoding="utf-8").splitlines() if path.exists() else []):
                try:
                    out.append(json.loads(line))
                except ValueError:
                    continue
        return out

    def order_reading(self, order_id: str = None, order_link_id: str = None, at: int = None) -> dict:
        """La senal de la semiautomatica que abrio una orden de Bybit, lo que se hizo con ella y la lectura de la
        estrategia en su vela. Se busca alrededor de `at` (la apertura del trade). None si ninguna la envio."""
        if not (order_id or order_link_id) or not at:
            return None
        action = None
        for row in self._day_rows("actions", int(at)):
            if row.get("kind") == "auto" and ((order_id and row.get("order_id") == order_id)
                                              or (order_link_id and row.get("order_link_id") == order_link_id)):
                action = row
        if action is None:
            return None
        key = action["key"]
        signal = next((r for r in self._day_rows("signals", int(at)) if r.get("key") == key), None)
        reading = next((r for r in self._day_rows("readings", int(at)) if r.get("key") == key), None)
        return {"action": action, "signal": signal, "reading": reading}

    def snapshot(self, symbol: str, at: int, side) -> list:
        """Lo que decia cada estrategia armada en esa moneda al decidir una orden manual: el estado de la ultima vela
        cerrada hasta `at` (nunca una posterior), del lado de la orden con su tira, y el otro lado en corto."""
        out = []
        for entry in self.armed:
            if symbol not in self.symbols_of(entry) or self.is_stock(symbol):
                continue
            st = self._state.get((entry["id"], symbol))
            if st is None:
                continue
            step = TFS[entry["tf"]][1] * 60_000
            now = next((x for x in (st.get("now"), st.get("prev")) if x and x["t"] + step <= at), None)
            base = {"arm": entry["id"], "strategy": entry["strategy"], "name": entry["name"], "v": entry["v"], "tf": entry["tf"]}
            if now is None:
                out.append({**base, "missing": "no habia una vela de su marco cerrada y evaluada antes de decidir"})
                continue
            opposite = -1 if _side_name(side) == "long" else 1
            state, other = _reading_side(now, side), _reading_side(now, opposite, trail=False)
            if not state:      # una estrategia de un solo lado: el que tiene, y se dice que no es el de la orden
                state, other = _reading_side(now, opposite), {}
            out.append({**base, "t": now["t"], "close": now.get("close"), "atr": now.get("atr"),
                        "same_side": state.get("side") == (1 if _side_name(side) == "long" else -1),
                        "state": state,
                        "other": {k: other.get(k) for k in ("side", "signal", "near", "stepsLive", "stepsTotal", "armed")} if other else None,
                        "unavailable": now.get("unavailable") or [], "error": st.get("error")})
        return out

    def _with_actions(self, entries: list, actions: dict) -> list:
        return [{**x, "actions": actions.get(x.get("key"), [])} for x in entries]

    def log(self, symbol: str = None, limit: int = 200, day: str = None) -> list:
        actions = self._actions
        if day:
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
                raise ValueError("day es AAAA-MM-DD")
            entries, actions = [], {}
            for kind in ("signals", "actions"):
                path = self.folder / kind / f"{day}.jsonl"
                for line in (path.read_text(encoding="utf-8").splitlines() if path.exists() else []):
                    try:
                        row = json.loads(line)
                    except ValueError:
                        continue
                    if kind == "signals":
                        entries.append(row)
                    elif row.get("key"):
                        actions.setdefault(row["key"], []).append(row)
        else:
            entries = list(self._recent)
        if symbol:
            entries = [x for x in entries if x.get("symbol") == symbol]
        entries.sort(key=lambda x: (x.get("known_at") or 0), reverse=True)
        return self._with_actions(entries[:max(1, min(int(limit), 5000))], actions)

    def history(self, since_ms: int) -> list:
        """Las senales anotadas desde `since_ms`, las mas viejas primero, cada una con lo que se hizo (`actions`) y la
        lectura de la estrategia en su vela (`reading`, desde el 02/12). Para el seguimiento del journal (03/12/2026)."""
        first = datetime.fromtimestamp(max(0, int(since_ms)) / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
        found = {"signals": [], "actions": {}, "readings": {}}
        for kind in found:
            folder = self.folder / kind
            for path in (sorted(folder.glob("*.jsonl")) if folder.exists() else []):
                if path.stem < first:
                    continue
                for line in path.read_text(encoding="utf-8").splitlines():
                    try:
                        row = json.loads(line)
                    except ValueError:
                        continue
                    if kind == "signals":
                        if (row.get("known_at") or 0) >= since_ms:
                            found["signals"].append(row)
                    elif row.get("key"):
                        if kind == "actions":
                            found["actions"].setdefault(row["key"], []).append(row)
                        else:
                            found["readings"][row["key"]] = row
        found["signals"].sort(key=lambda x: (x.get("known_at") or 0, x.get("symbol") or ""))
        return [{**x, "actions": found["actions"].get(x.get("key"), []), "reading": found["readings"].get(x.get("key"))}
                for x in found["signals"]]

    def signals_today(self, predicate=None) -> list:
        """Las senales de hoy (UTC) con lo que se hizo con cada una: para el tope de ordenes por dia."""
        today = datetime.fromtimestamp(self._now() / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
        rows = [x for x in self._recent if self._day_file(x.get("known_at") or 0).stem == today]
        rows = self._with_actions(rows, self._actions)
        return [x for x in rows if predicate is None or predicate(x)]

    # --- lo que se muestra ---
    def state(self) -> list:
        """Como va ahora cada estrategia armada, en cada moneda y lado, lo mas avanzado primero."""
        out = []
        for entry in self.armed:
            for symbol in self.symbols_of(entry):
                st = self._state.get((entry["id"], symbol))
                stock = self.is_stock(symbol)
                base = {"arm": entry["id"], "strategy": entry["strategy"], "name": entry["name"], "v": entry["v"], "tf": entry["tf"],
                        "symbol": symbol, "since": self._since(entry, symbol), "market": "stocks" if stock else "crypto"}
                if st is None or st["now"] is None:
                    out.append({**base, "side": None, "rank": -1, "ready": False, "error": (st or {}).get("error"),
                                "waiting": (st or {}).get("waiting") or "la primera revision"})
                    continue
                now = st["now"]
                for side in now["sides"]:
                    # high, low y swing (29/11): la vela de ahora y el swing anterior, para «Si se da» en los Semaforos
                    out.append({**base, **side, "ready": True, "t": now["t"], "close": now["close"], "atr": now["atr"],
                                "high": now.get("high"), "low": now.get("low"), "swing": now.get("swing"),
                                "unavailable": now["unavailable"], "checked": st["last_check"], "error": st["error"],
                                "waiting": st["waiting"], "gap": st["gap"], "flow_late": st["flow_late"], "signals": st["signals"],
                                "page_errors": st.get("page_errors") or {}, "flowLiveDays": now.get("flowLiveDays")})
        out.sort(key=lambda x: (-x["rank"], x["symbol"], x["name"]))
        return out

    def status(self) -> dict:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        errors = sum(1 for s in self._state.values() if s["error"])
        return {"success": True, "sends": False, "engine": "app1", "env_off": _env_off(),
                "watching": bool(self._task is not None and self._lock_fh is not None and self.armed),
                "other_process": self.other_process, "armed": len(self.armed),
                "pairs": sum(len(self.symbols_of(a)) for a in self.armed), "started_at": self.started_ms,
                "round": self.round, "today": self._day_counts.get(today, 0), "errors": errors,
                "armed_error": self.armed_error, "strategies_folder": str(self.store.folder())}

    def brief(self) -> dict:
        s = self.status()
        return {k: s[k] for k in ("watching", "armed", "pairs", "today", "errors", "other_process")}


def make_router(watch: KitchenWatch) -> APIRouter:
    router = APIRouter()
    router.include_router(kitchen_store.make_router())   # las estrategias guardadas: las mismas rutas de App 1

    async def _json_body(request: Request) -> dict:
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(400, "el cuerpo debe ser JSON")
        if not isinstance(body, dict):
            raise HTTPException(400, "el cuerpo debe ser un objeto")
        return body

    @router.get("/api/central/status")
    async def central_status():
        return watch.status()

    @router.get("/api/central/armed")
    async def central_armed():
        return {"success": True, "armed": watch.armed, "tfs": list(TFS), "error": watch.armed_error}

    @router.post("/api/central/arm")
    async def central_arm(request: Request):
        body = await _json_body(request)
        try:
            return {"success": True, "armed": await run_in_threadpool(watch.arm, body)}
        except ValueError as e:
            raise HTTPException(400, str(e))
        except OSError as e:
            raise HTTPException(500, f"no se pudo leer o guardar: {e}"[:200])

    @router.post("/api/central/disarm")
    async def central_disarm(request: Request):
        body = await _json_body(request)
        if body.get("all") is True:
            return {"success": True, "removed": watch.disarm(everything=True)}
        if not isinstance(body.get("id"), str):
            raise HTTPException(400, 'se necesita {"id": "..."} o {"all": true}')
        return {"success": True, "removed": watch.disarm(body["id"])}

    @router.get("/api/central/state")
    async def central_state():
        stock_clock = None
        if watch._stocks:
            try:
                stock_clock = int(watch._stocks["clock"]())
            except Exception:
                stock_clock = None
        return {"success": True, "rows": watch.state(), "status": watch.brief(), "now": watch._now(), "stock_clock": stock_clock}

    @router.get("/api/central/candles/{symbol}")
    async def central_candles(symbol: str, tf: str = "15m", n: int = 40):
        """Las ultimas `n` velas cerradas de una moneda y marco, [hora, apertura, maximo, minimo, cierre]: el detalle de
        los Semaforos (01/12). Salen de las que ya guarda el vigilante, sin pedirle nada a Bybit; solo si no las tiene
        (una moneda y un marco que no vigila) las pide una vez, y desde ahi quedan con las demas. Una accion, las de su
        reloj en diferido, las mismas que evalua el vigilante."""
        stock = watch.is_stock(symbol)
        if not (SYMBOL_RE.match(symbol) or stock) or tf not in TFS:
            raise HTTPException(400, "moneda o marco invalidos")
        n = max(5, min(int(n), CANDLES_MAX))
        if stock:
            try:
                rows = await watch._stocks["rows"](symbol, tf)
            except Exception as e:
                raise HTTPException(503, f"no llegaron las velas de la accion: {type(e).__name__}"[:200])
            return {"success": True, "symbol": symbol, "tf": tf, "market": "stocks",
                    "candles": [[r["timestamp"], r["open"], r["high"], r["low"], r["close"]] for r in (rows or [])[-n:]]}
        kept = watch._candles.get((symbol, tf))
        rows = kept["rows"] if kept else None
        if not rows:
            try:
                rows = await watch._rows(symbol, tf, TFS[tf][1] * 60_000, watch._now())
            except Exception as e:
                raise HTTPException(503, f"Bybit no dio las velas: {type(e).__name__}"[:200])
        return {"success": True, "symbol": symbol, "tf": tf,
                "candles": [[r["timestamp"], r["open"], r["high"], r["low"], r["close"]] for r in rows[-n:]]}

    @router.get("/api/central/log")
    async def central_log(symbol: str = None, limit: int = 200, day: str = None):
        if symbol is not None and not (SYMBOL_RE.match(symbol) or watch.is_stock(symbol)):
            raise HTTPException(400, "moneda invalida")
        try:
            return {"success": True, "signals": watch.log(symbol, limit, day)}
        except ValueError as e:
            raise HTTPException(400, str(e))

    # ---------- la cocina en la suite: el mismo motor y las mismas rutas de App 1 ----------
    @router.get("/api/kitchen/catalog")
    async def kitchen_catalog():
        return {"success": True, **kitchen.catalog()}

    @router.post("/api/kitchen/evaluate/{symbol}")
    async def kitchen_evaluate(symbol: str, request: Request):
        """La estrategia en borrador sobre las velas que manda la pagina, todas ya cerradas. No guarda nada."""
        body = await _json_body(request)
        try:
            symbol = candles.symbol_code(symbol)
        except Exception:
            raise HTTPException(400, "moneda invalida")
        result = await run_in_threadpool(kitchen.evaluate, symbol, body.get("tf") or 15, body.get("candles") or [],
                                         body.get("doc"), body.get("view") or 1000, body.get("pick"), body.get("pickPrice"),
                                         body.get("offers"), body.get("page"), body.get("settings"))
        return Response(content=json.dumps(result, allow_nan=False, separators=(",", ":")).encode("utf-8"),
                        media_type="application/json")

    return router
