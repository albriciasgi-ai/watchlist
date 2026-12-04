# stock_sim.py - El simulador de órdenes de acciones y su journal de entrenamiento (01/12/2026, docs/PLAN_ACCIONES_SUITE.md,
# fase 3).
#
# Decidido por el usuario el 30/11: las acciones van todas simuladas, en diferido (el reloj de stock_candles, 17.5 minutos
# atrás). Una orden se decide al reloj y se llena con los trades que de verdad pasaron después de ponerla, que la pantalla
# todavía no había mostrado. Sin proyecciones:
#   - a mercado: al precio del siguiente trade;
#   - limit (entrada u objetivo): cuando un trade pasa más allá de su precio, a su precio (no basta con tocarlo, como en
#     App 1 desde el 13/11). En un hueco la limit se llena a su precio, no al del hueco (conservador);
#   - stop (entrada o salida): con el primer trade que lo toca o lo pasa, al precio de ese trade: si el precio saltó, sale
#     peor, como pasaría de verdad;
#   - el stop y el objetivo en el mismo minuto: se sabe cuál fue primero, cada trade trae su hora exacta;
#   - solo los trades que mueven el último precio de la vela y de la sesión regular: sin los de condiciones especiales
#     (precio promedio, fuera de secuencia, lote impar…: NOPRICE de alpaca_tape) ni los del pre y el post (EXT);
#   - supuestos: la orden no mueve el mercado ni hace cola.
# De dónde salen los trades:
#   - el núcleo: su cinta (el .rec del día en curso, o el .tape oficial de un día cerrado), hasta donde llegó el minuto a
#     minuto (feed.cursor) y nunca más allá del reloj;
#   - las demás («solo velas») y el núcleo sin cinta de ese día: las velas de 1 minuto, recorridas como el emulador de
#     TradingView y el probador de App 1 (apertura, el extremo más cercano, el otro y el cierre). Cada trade lo dice
#     (fill_source: «cinta» o «velas»).
# Costo: 0.02 % por lado (STOCK_FEE del probador de App 1 para acciones: sin comisión, el spread). No cuenta el préstamo de
# las acciones de un corto.
# Órdenes del día: una entrada que no se llena vence al cierre de la sesión (o al «cierre antes del cierre» si se pidió).
# «Cerrar antes del cierre» (de fábrica): la posición se cierra con el primer trade desde las 15:55 de Nueva York (5
# minutos antes del cierre, también en los medios días). Sin él, pasa la noche y sigue la sesión siguiente.
# Una sola orden o posición por acción a la vez, como en App 1 por cuenta.
# Un cambio (mover el SL o el TP, cerrar, cancelar) vale desde la hora del reloj en que se pidió: si el minuto a minuto va
# atrás, los trades anteriores a esa hora todavía pueden llenar lo de antes.
# Todo queda en data/stocks/sim/orders.json (temporal y reemplazo). Nunca envía nada a Alpaca ni al bot de Bybit.
import asyncio
import json
import os
import re
import time
from pathlib import Path
from typing import Optional

import numpy as np

import alpaca_tape                      # App 1
from stock_feed import utc_day
from stocks import DAY_MS, MINUTE_MS, SYMBOL_RE

SIM_FEE = 0.0002                        # por lado (STOCK_FEE de rule_tester.py de App 1)
EOD_BEFORE_MS = 5 * MINUTE_MS           # «cerrar antes del cierre»: 5 minutos antes (15:55 en un día normal)
MAX_QTY = 1_000_000
MAX_NOTE = 4000
MAX_LEVELS = 40
LOOP_S = 2.0
ID_RE = re.compile(r"^sim-[0-9a-z-]{4,40}$")
TYPES = ("market", "limit", "stop")
SIDES = ("long", "short")
ACTIVE = ("pending", "open")
IMAGE_KINDS = ("decision", "open", "close", "after", "analysis")
_NUM = (int, float)


class SimError(Exception):
    """Un pedido que no se puede hacer: el mensaje va a la página (400)."""


def _write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def _pos(value) -> Optional[float]:
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if v > 0 and np.isfinite(v) else None


def _r4(v):
    return None if v is None else round(float(v), 4)


# ---------- el motor (sin archivos ni red, para probarlo) ----------
def bar_prints(bars: list, limit_ms: int):
    """Los «trades» de las velas de 1 minuto cerradas hasta limit_ms: apertura, el extremo más cercano a la apertura, el
    otro y el cierre, a los 1, 20, 40 y 59 s del minuto (el recorrido supuesto del probador de App 1)."""
    t, p = [], []
    for b in bars:
        if b["t"] + MINUTE_MS > limit_ms:
            continue
        o, h, l, c = b["o"], b["h"], b["l"], b["c"]
        first, second = (h, l) if abs(h - o) <= abs(o - l) else (l, h)
        for k, price in ((1, o), (20, first), (40, second), (59, c)):
            t.append((b["t"] + k * 1000) * 1000)
            p.append(price)
    return np.asarray(t, dtype=np.int64), np.asarray(p, dtype=np.float64)


def _first(mask: np.ndarray) -> int:
    """El índice del primer verdadero, o -1."""
    if not len(mask):
        return -1
    i = int(np.argmax(mask))
    return i if mask[i] else -1


def _fees(qty, price):
    return qty * price * SIM_FEE


def _close(o: dict, t_us: int, price: float, reason: str):
    o["status"] = "closed"
    o["exit_at"] = int(t_us // 1000)
    o["exit_price"] = float(price)
    o["exit_reason"] = reason
    d = 1 if o["side"] == "long" else -1
    fees = _fees(o["qty"], o["fill_price"]) + _fees(o["qty"], price)
    o["fees"] = round(fees, 4)
    o["pnl"] = round(d * (price - o["fill_price"]) * o["qty"] - fees, 4)
    risk = abs(o["fill_price"] - o["initial_stop"]) * o["qty"] if o.get("initial_stop") else 0
    o["risk"] = round(risk, 4) if risk else None
    o["r"] = round(o["pnl"] / risk, 4) if risk else None


def _entry_hit(o: dict, p: np.ndarray) -> np.ndarray:
    long = o["side"] == "long"
    if o["type"] == "market":
        return np.ones(len(p), dtype=bool)
    if o["type"] == "limit":
        return p < o["entry_req"] if long else p > o["entry_req"]
    return p >= o["entry_req"] if long else p <= o["entry_req"]          # stop de entrada


def _entry_price(o: dict, p: float) -> float:
    return float(o["entry_req"]) if o["type"] == "limit" else float(p)


def run_phase(o: dict, t: np.ndarray, p: np.ndarray, end_us: int, bounds_of) -> None:
    """Lleva la orden por los trades (t en microsegundos, en orden) posteriores a su cursor y hasta end_us.
    bounds_of(día) da {open, close} en ms (o None). Cambia la orden en su lugar."""
    while o["status"] in ACTIVE:
        cur = int(o["cursor_us"])
        if end_us <= cur:
            return
        a = int(np.searchsorted(t, cur, side="right"))
        e = int(np.searchsorted(t, end_us, side="right"))
        tt, pp = t[a:e], p[a:e]
        if o["status"] == "pending":
            exp = int(o["expire_at"]) * 1000
            ok = tt < exp
            i = _first(_entry_hit(o, pp) & ok)
            if i < 0:
                if end_us >= exp:
                    o["status"] = "canceled"
                    o["cancel_reason"] = "venció al cierre" if not o.get("eod") else "venció (cierre antes del cierre)"
                    o["canceled_at"] = exp // 1000
                if len(tt):
                    o["last_price"] = float(pp[-1])
                o["cursor_us"] = max(cur, min(end_us, exp))
                return
            o["status"] = "open"
            o["fill_at"] = int(tt[i] // 1000)
            o["fill_price"] = _entry_price(o, pp[i])
            o["last_price"] = float(pp[i])
            o["cursor_us"] = int(tt[i])
            if o.get("eod"):
                b = bounds_of(utc_day(o["fill_at"]))
                o["eod_at"] = (b["close"] - EOD_BEFORE_MS) if b else None
            continue
        # abierta: el primero entre stop, objetivo, cierre pedido y cierre antes del cierre
        long = o["side"] == "long"
        n = len(tt)
        cands = []
        if o.get("closing_at") is not None:
            i = _first(tt > int(o["closing_at"]) * 1000)
            if i >= 0:
                cands.append((i, "manual", float(pp[i])))
        if o.get("stop"):
            i = _first(pp <= o["stop"] if long else pp >= o["stop"])
            if i >= 0:
                cands.append((i, "stop", float(pp[i])))
        if o.get("target"):
            i = _first(pp > o["target"] if long else pp < o["target"])
            if i >= 0:
                cands.append((i, "target", float(o["target"])))
        if o.get("eod_at"):
            i = _first(tt >= int(o["eod_at"]) * 1000)
            if i >= 0:
                cands.append((i, "eod", float(pp[i])))
        if cands:
            i, reason, price = min(cands, key=lambda c: c[0])      # en el mismo trade, el orden de la lista: stop antes
            _close(o, int(tt[i]), price, reason)
            o["cursor_us"] = int(tt[i])
            return
        if n:
            o["last_price"] = float(pp[-1])
        o["cursor_us"] = int(end_us)
        return


def apply_action(o: dict, act: dict) -> None:
    """Un cambio pedido (ya llegó su hora en los trades)."""
    kind = act["type"]
    if kind == "cancel" and o["status"] == "pending":
        o["status"] = "canceled"
        o["cancel_reason"] = "cancelada a mano"
        o["canceled_at"] = int(act["at"])
    elif kind == "close" and o["status"] == "open":
        o["closing_at"] = int(act["at"])
    elif kind == "move" and o["status"] in ACTIVE:
        field = act["field"]
        o[field] = act["price"]
        o.setdefault("changes", []).append({"at": int(act["at"]), ("stop_loss" if field == "stop" else "take_profit"): act["price"] or 0})


def advance_order(o: dict, t: np.ndarray, p: np.ndarray, limit_us: int, bounds_of) -> None:
    """Hasta limit_us, con los cambios pedidos en su hora."""
    acts = sorted(o.get("actions") or [], key=lambda a: a["at"])
    while o["status"] in ACTIVE:
        nxt = next((a for a in acts if not a.get("done")), None)
        stop_us = limit_us if nxt is None else min(limit_us, int(nxt["at"]) * 1000)
        run_phase(o, t, p, stop_us, bounds_of)
        if nxt is None or int(nxt["at"]) * 1000 > limit_us or o["status"] not in ACTIVE:
            break
        if int(o["cursor_us"]) < int(nxt["at"]) * 1000:
            o["cursor_us"] = int(nxt["at"]) * 1000          # sin trades hasta el cambio
        apply_action(o, nxt)
        nxt["done"] = True
    o["actions"] = [a for a in acts if not a.get("done")]
    if o["status"] not in ACTIVE:
        o["actions"] = []


# ---------- el journal: la forma de los trades del journal del bot (JournalView) ----------
def as_journal(o: dict) -> dict:
    side = "Buy" if o["side"] == "long" else "Sell"
    closed = o["status"] == "closed"
    out = {
        "trade_id": o["id"], "symbol": o["symbol"], "side": side, "status": "closed" if closed else "open",
        "origin": o.get("origin") or "ENTRENAMIENTO", "pattern": o.get("pattern"), "source": o.get("fill_source"),
        "account": "Entrenamiento", "mode": "sim", "leverage": 1,
        "size": o["qty"], "closed_qty": o["qty"] if closed else 0, "entry": o.get("fill_price"),
        "exit": o.get("exit_price"), "initial_stop_loss": o.get("initial_stop"), "initial_take_profit": o.get("initial_target"),
        "stop_loss": o.get("stop"), "take_profit": o.get("target"), "opened_at": o.get("fill_at"),
        "closed_at": o.get("exit_at"), "pnl": o.get("pnl"), "r": o.get("r"), "risk": o.get("risk"), "fees": o.get("fees"),
        "duration_min": round((o["exit_at"] - o["fill_at"]) / 60000, 1) if closed and o.get("fill_at") else None,
        "changes": o.get("changes") or [], "notes": o.get("notes") or [], "decision": o.get("decision"),
        "images": o.get("images") or [], "exit_reason": o.get("exit_reason"), "order_type": o["type"],
        "eod": bool(o.get("eod")),
    }
    if closed:
        out["closes"] = [{"close_id": f"{o['id']}-x", "closed_at": o["exit_at"], "qty": o["qty"], "exit": o["exit_price"],
                          "pnl": o["pnl"]}]
    return out


# ---------- el simulador ----------
class StockSim:
    def __init__(self, folder: Path, paths, registry, calendar, stock_candles, feed, now=None, extra=None):
        self.folder = Path(folder) / "sim"
        self.paths = paths
        self.registry = registry
        self.calendar = calendar
        self.candles = stock_candles
        self.feed = feed
        self._now = now or (lambda: int(time.time() * 1000))
        self._extra = extra              # las acciones del universo del scanner (fase 4): también se operan simuladas
        self.orders = []
        self.seq = 0
        self.error = None
        self.ran_at = 0
        self._lock = asyncio.Lock()
        self._task = None
        self._load()

    # --- disco ---
    def _path(self):
        return self.folder / "orders.json"

    def _load(self):
        try:
            data = json.loads(self._path().read_text(encoding="utf-8"))
        except FileNotFoundError:
            return
        except Exception as e:
            # Un archivo dañado no se pisa: el simulador queda sin órdenes hasta arreglarlo
            self.error = f"orders.json ilegible: {e}"
            self._broken = True
            return
        self.orders = list(data.get("orders") or [])
        self.seq = int(data.get("seq") or len(self.orders))

    def _save(self):
        if getattr(self, "_broken", False):
            return
        _write_json(self._path(), {"seq": self.seq, "orders": self.orders})

    # --- reloj y datos ---
    def clock(self) -> int:
        return self.candles.clock()

    def _bounds(self, day):
        return self.calendar.bounds(day)

    def _feed_until(self) -> int:
        return int(getattr(self.feed, "cursor", 0) or 0) if self.feed is not None else 0

    def _tape_cols(self, symbol: str, day: str):
        """La cinta de un día (el .rec del minuto a minuto o el .tape oficial) en arreglos, o None."""
        rec = self.paths.live_rec(symbol, day)
        if rec.exists() and rec.stat().st_size >= alpaca_tape.LIVE_DTYPE.itemsize:
            n = rec.stat().st_size // alpaca_tape.LIVE_DTYPE.itemsize
            m = np.memmap(rec, dtype=alpaca_tape.LIVE_DTYPE, mode="r", shape=(n,))
            cols = {"t": np.array(m["t"]), "p": np.array(m["p"]), "f": np.array(m["f"])}
            del m
            return cols
        tape = self.paths.tape(symbol, day)
        if tape.exists():
            _meta, cols = alpaca_tape.read(tape)          # read da (encabezado, columnas)
            return {"t": np.asarray(cols["t"]), "p": np.asarray(cols["p"]), "f": np.asarray(cols["f"])}
        return None

    async def prints(self, symbol: str, day: str, end_ms: int):
        """Los trades de la sesión regular de un día hasta end_ms: (t en µs, precio, «cinta» o «velas»)."""
        b = self._bounds(day)
        if not b:
            return np.zeros(0, np.int64), np.zeros(0), None
        end_ms = min(end_ms, b["close"])
        today = utc_day(self.clock())
        in_core = symbol in self.registry.nucleo()
        tape_ok = in_core and (day < today or self._feed_until() >= end_ms)
        cols = self._tape_cols(symbol, day) if tape_ok else None
        if cols is not None and len(cols["t"]):
            keep = ((cols["f"] & (alpaca_tape.NOPRICE | alpaca_tape.EXT)) == 0) \
                & (cols["t"] >= b["open"] * 1000) & (cols["t"] < min(end_ms, b["close"]) * 1000)
            t = cols["t"][keep].astype(np.int64)
            p = cols["p"][keep].astype(np.float64) / alpaca_tape.PRICE_SCALE
            order = np.argsort(t, kind="stable")
            return t[order], p[order], "cinta"
        if day == today:
            bars = await self.candles.today_minutes(symbol, day, end_ms // MINUTE_MS * MINUTE_MS)
        else:
            bars = (await self.candles._past_days(symbol, "1Min", [day])).get(day, [])
        t, p = bar_prints(bars, end_ms)
        return t, p, "velas"

    def data_limit(self, symbol: str) -> int:
        """Hasta dónde se puede llenar: el reloj y, en el núcleo, lo que ya trajo el minuto a minuto."""
        clock = self.clock()
        until = self._feed_until()
        # El núcleo, con el minuto a minuto corriendo hoy, espera su cinta; sin él (apagado o de otro día), las velas
        if symbol in self.registry.nucleo() and until and utc_day(until) == utc_day(clock):
            return min(clock, until)
        return clock

    async def last_price(self, symbol: str) -> Optional[float]:
        """El último precio de la sesión regular al reloj (el de la última sesión con la bolsa cerrada)."""
        clock = self.clock()
        day = self.candles.session_day(clock)
        end = self.data_limit(symbol) if day == utc_day(clock) else clock
        t, p, _src = await self.prints(symbol, day, end)
        return float(p[-1]) if len(p) else None

    # --- avanzar ---
    async def _advance_one(self, o: dict):
        limit_ms = self.data_limit(o["symbol"])
        start_day = utc_day(int(o["cursor_us"]) // 1000)
        day = start_day
        for _ in range(30):                  # una posición que pasa noches: sesión por sesión
            if o["status"] not in ACTIVE or day > utc_day(limit_ms):
                break
            if self._bounds(day):
                t, p, src = await self.prints(o["symbol"], day, limit_ms)
                if src and (o["status"] == "pending" or not o.get("fill_source")):
                    o["fill_source"] = src          # de dónde salió el llenado: la cinta o las velas de 1 minuto
                b = self._bounds(day)
                end_ms = min(limit_ms, b["close"]) if utc_day(limit_ms) > day else limit_ms
                if src == "velas":
                    end_ms = end_ms // MINUTE_MS * MINUTE_MS   # el minuto sin cerrar se recorre cuando cierre
                end_us = end_ms * 1000
                advance_order(o, t, p, end_us, self._bounds)
                if o["status"] in ACTIVE and utc_day(limit_ms) > day:
                    o["cursor_us"] = max(int(o["cursor_us"]), b["close"] * 1000)
            nxt = self.calendar.next_day(day)
            if not nxt:
                break
            day = nxt

    async def advance(self) -> int:
        """Lleva cada orden activa hasta el reloj. Devuelve cuántas cambiaron de estado."""
        async with self._lock:
            changed = 0
            for o in self.orders:
                if o["status"] not in ACTIVE:
                    continue
                before = (o["status"], o.get("fill_at"), o.get("exit_at"))
                try:
                    await self._advance_one(o)
                    o.pop("error", None)
                except Exception as e:      # una acción sin datos no frena a las demás
                    o["error"] = str(e)[:200]
                if (o["status"], o.get("fill_at"), o.get("exit_at")) != before:
                    changed += 1
            self.ran_at = self._now()
            if changed:
                self._save()
            return changed

    async def start(self):
        if self._task is None:
            self._task = asyncio.create_task(self._run())

    async def stop(self):
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):
                pass
            self._task = None

    async def _run(self):
        while True:
            try:
                if any(o["status"] in ACTIVE for o in self.orders):
                    await self.advance()
            except Exception as e:
                self.error = str(e)[:200]
            await asyncio.sleep(LOOP_S)

    # --- pedidos ---
    def _find(self, order_id: str) -> dict:
        if not ID_RE.match(str(order_id or "")):
            raise SimError("orden no válida")
        o = next((x for x in self.orders if x["id"] == order_id), None)
        if o is None:
            raise KeyError(order_id)
        return o

    def _clean_levels(self, levels):
        out = []
        for lv in (levels or [])[:MAX_LEVELS]:
            if isinstance(lv, dict):
                out.append({k: v for k, v in lv.items() if isinstance(v, (str, int, float, bool)) or v is None})
        return out

    async def place(self, body: dict) -> dict:
        if getattr(self, "_broken", False):
            raise SimError(self.error or "el archivo de órdenes está dañado")
        symbol = str(body.get("symbol") or "").strip().upper()
        known = set(self.registry.all()) | set(self._extra() if self._extra else ())
        if not SYMBOL_RE.match(symbol) or symbol not in known:
            raise SimError("esa acción no está en el registro de la suite ni en el universo del scanner")
        side = body.get("side")
        kind = body.get("type")
        if side not in SIDES or kind not in TYPES:
            raise SimError("lado o tipo de orden no válidos")
        qty = body.get("qty")
        if not isinstance(qty, int) or isinstance(qty, bool) or not 1 <= qty <= MAX_QTY:
            raise SimError("la cantidad va en acciones enteras, de 1 en adelante")
        stop, target = _pos(body.get("stop")), _pos(body.get("target"))
        if stop is None or target is None:
            raise SimError("siempre con stop y objetivo")
        clock = self.clock()
        market = self.candles.market_state(clock)
        if kind == "market" and market["state"] != "open":
            raise SimError("a mercado solo con la bolsa abierta al reloj")
        if market["state"] == "closed":
            raise SimError("la bolsa está cerrada al reloj: las órdenes son del día")
        async with self._lock:
            if any(o["symbol"] == symbol and o["status"] in ACTIVE for o in self.orders):
                raise SimError(f"{symbol} ya tiene una orden o una posición: una a la vez")
            last = await self.last_price(symbol)
            if not last:
                raise SimError("sin precio de la acción al reloj")
            long = side == "long"
            entry = last if kind == "market" else _pos(body.get("entry"))
            if entry is None:
                raise SimError("falta el precio de entrada")
            if kind == "limit" and (entry >= last if long else entry <= last):
                raise SimError("una limit así cruza el precio: se llenaría a mercado")
            if kind == "stop" and (entry <= last if long else entry >= last):
                raise SimError("un stop de entrada va del otro lado del precio")
            if not ((stop < entry < target) if long else (target < entry < stop)):
                raise SimError("el stop o el objetivo están del lado equivocado de la entrada")
            b = self._bounds(utc_day(clock))
            eod = bool(body.get("eod", True))
            expire = (b["close"] - EOD_BEFORE_MS) if (b and eod) else (b["close"] if b else clock + DAY_MS)
            if expire <= clock:
                raise SimError("ya pasó el cierre antes del cierre: desmarca «cerrar antes del cierre» o espera la sesión siguiente")
            self.seq += 1
            oid = f"sim-{clock // 1000:x}-{self.seq}"
            dec = body.get("decision") if isinstance(body.get("decision"), dict) else {}
            note = str(dec.get("note") or "")[:MAX_NOTE]
            o = {
                "id": oid, "symbol": symbol, "side": side, "type": kind, "qty": qty,
                "entry_req": None if kind == "market" else round(entry, 4), "stop": round(stop, 4), "target": round(target, 4),
                "initial_stop": round(stop, 4), "initial_target": round(target, 4), "eod": eod,
                "placed_at": clock, "placed_wall": self._now(), "cursor_us": clock * 1000, "expire_at": expire,
                "status": "pending", "price_at_placing": last, "actions": [], "changes": [], "notes": [], "images": [],
                # Quien la puso: el panel (ENTRENAMIENTO) o la semiautomatica de la central (CENTRAL, fase 5)
                "origin": "CENTRAL" if body.get("origin") == "CENTRAL" else "ENTRENAMIENTO",
                "pattern": str(body.get("pattern") or "")[:60] or None,
                "decision": {"at": clock, "note": note, "levels": self._clean_levels(dec.get("levels")),
                             "order": {"type": kind.capitalize(), "qty": qty, "entry": round(entry, 4), "stop": round(stop, 4),
                                       "target": round(target, 4)}},
            }
            img = dec.get("image")
            if isinstance(img, str) and img:
                o["images"].append({"kind": "decision", "image": img[:300], "frame": str(dec.get("frame") or "")[:8], "at": clock})
            self.orders.append(o)
            self._save()
        return o

    async def act(self, order_id: str, kind: str, field: Optional[str] = None, price=None) -> dict:
        o = self._find(order_id)
        clock = self.clock()
        async with self._lock:
            if o["status"] not in ACTIVE:
                raise SimError("esa orden ya terminó")
            if kind == "cancel":
                if o["status"] != "pending":
                    raise SimError("ya se llenó: ciérrala")
                o.setdefault("actions", []).append({"type": "cancel", "at": clock})
            elif kind == "close":
                if o["status"] != "open":
                    raise SimError("todavía no se llenó: cancélala")
                o.setdefault("actions", []).append({"type": "close", "at": clock})
            elif kind == "move":
                if field not in ("stop", "target"):
                    raise SimError("solo se mueven el stop y el objetivo")
                value = _pos(price)
                if field == "stop" and value is None:
                    raise SimError("el stop no se quita: siempre con stop")
                if value is not None:
                    ref = o.get("last_price") or o.get("fill_price") or o.get("entry_req") or o.get("price_at_placing")
                    long = o["side"] == "long"
                    below = field == "stop" if long else field == "target"
                    if ref and (value >= ref if below else value <= ref):
                        raise SimError(f"{'el stop' if field == 'stop' else 'el objetivo'} va {'por debajo' if below else 'por encima'} del precio")
                    value = round(value, 4)
                o.setdefault("actions", []).append({"type": "move", "field": field, "price": value, "at": clock})
            else:
                raise SimError("acción desconocida")
            self._save()
        await self.advance()
        return o

    def add_image(self, order_id: str, body: dict) -> dict:
        o = self._find(order_id)
        kind = body.get("kind")
        image = body.get("image")
        if kind not in IMAGE_KINDS or not isinstance(image, str) or not image or len(image) > 300:
            raise SimError("imagen no válida")
        if any(i["kind"] == kind for i in o.get("images") or []) and kind not in ("after", "analysis"):
            return o                         # una por momento (la pestaña 1 no la repite)
        item = {"kind": kind, "image": image, "frame": str(body.get("frame") or "")[:8], "at": int(body.get("at") or self.clock())}
        if kind == "analysis" and body.get("note"):
            item["note"] = str(body["note"])[:MAX_NOTE]
        if body.get("until"):
            item["until"] = int(body["until"])
        o.setdefault("images", []).append(item)
        self._save()
        return o

    def remove_image(self, order_id: str, image: str) -> dict:
        """Solo una imagen del análisis post-trade (como en el journal del bot). El archivo queda: es una imagen más."""
        o = self._find(order_id)
        imgs = o.get("images") or []
        keep = [i for i in imgs if not (i["kind"] == "analysis" and i["image"] == image)]
        if len(keep) == len(imgs):
            raise KeyError(image)
        o["images"] = keep
        self._save()
        return o

    def add_note(self, order_id: str, text: str) -> dict:
        o = self._find(order_id)
        text = str(text or "").strip()
        if not 1 <= len(text) <= MAX_NOTE:
            raise SimError("la nota va de 1 a 4000 caracteres")
        o.setdefault("notes", []).append({"at": self._now(), "text": text})
        self._save()
        return o

    # --- lectura ---
    def public(self, o: dict) -> dict:
        keep = ("id", "symbol", "side", "type", "qty", "entry_req", "stop", "target", "initial_stop", "initial_target", "origin", "pattern",
                "eod", "placed_at", "expire_at", "status", "fill_at", "fill_price", "last_price", "exit_at", "exit_price",
                "exit_reason", "pnl", "r", "fees", "fill_source", "cancel_reason", "eod_at", "error", "price_at_placing")
        out = {k: o.get(k) for k in keep}
        out["pending_actions"] = [{"type": a["type"], "field": a.get("field"), "price": a.get("price"), "at": a["at"]}
                                  for a in o.get("actions") or []]
        out["decision"] = o.get("decision")
        return out

    def state(self, symbol: Optional[str] = None) -> dict:
        clock = self.clock()
        active = [self.public(o) for o in self.orders if o["status"] in ACTIVE and (not symbol or o["symbol"] == symbol)]
        since = clock - DAY_MS
        recent = [self.public(o) for o in self.orders if o["status"] not in ACTIVE
                  and (o.get("exit_at") or o.get("canceled_at") or 0) >= since and (not symbol or o["symbol"] == symbol)]
        return {"clock": clock, "feed_until": self._feed_until(), "ran_at": self.ran_at, "error": self.error,
                "fee": SIM_FEE, "eod_before_min": EOD_BEFORE_MS // MINUTE_MS, "orders": active, "recent": recent[-20:]}

    def journal(self, days: int = 30, symbol: Optional[str] = None) -> list:
        since = self.clock() - max(1, int(days)) * DAY_MS
        out = []
        for o in self.orders:
            if symbol and o["symbol"] != symbol:
                continue
            if o["status"] == "open" or (o["status"] == "closed" and (o.get("exit_at") or 0) >= since):
                out.append(as_journal(o))
        return out

    def trade(self, order_id: str) -> dict:
        o = self._find(order_id)
        if o["status"] not in ("open", "closed"):
            raise KeyError(order_id)
        return as_journal(o)


def make_router(sim: "StockSim", measures_for=None, journal=None):
    """journal (04/12/2026): una funcion que da el JournalStore de la suite, por los trades apartados de los analisis."""
    from fastapi import APIRouter, HTTPException, Request

    router = APIRouter()

    def _ok(fn):
        try:
            return fn()
        except SimError as e:
            raise HTTPException(400, str(e))
        except KeyError:
            raise HTTPException(404, "orden no encontrada")

    @router.get("/api/stocks/sim/state")
    async def sim_state(symbol: Optional[str] = None):
        if symbol and not SYMBOL_RE.match(symbol.upper()):
            raise HTTPException(400, "símbolo no válido")
        if any(o["status"] in ACTIVE for o in sim.orders):
            await sim.advance()
        return {"success": True, **sim.state(symbol.upper() if symbol else None)}

    @router.post("/api/stocks/sim/order")
    async def sim_order(request: Request):
        body = await request.json()
        if not isinstance(body, dict):
            raise HTTPException(400, "pedido no válido")
        try:
            o = await sim.place(body)
        except SimError as e:
            raise HTTPException(400, str(e))
        return {"success": True, "order": sim.public(o)}

    @router.post("/api/stocks/sim/{order_id}/{action}")
    async def sim_action(order_id: str, action: str, request: Request):
        try:
            body = await request.json()
        except Exception:
            body = {}
        body = body if isinstance(body, dict) else {}
        try:
            if action in ("cancel", "close", "move"):
                o = await sim.act(order_id, action, body.get("field"), body.get("price"))
            elif action == "image":
                o = sim.add_image(order_id, body)
            elif action == "note":
                o = sim.add_note(order_id, body.get("text"))
            elif action == "unimage":
                o = sim.remove_image(order_id, str(body.get("image") or ""))
            else:
                raise HTTPException(404, "acción desconocida")
        except SimError as e:
            raise HTTPException(400, str(e))
        except KeyError:
            raise HTTPException(404, "orden no encontrada")
        return {"success": True, "order": sim.public(o)}

    @router.get("/api/stocks/sim/journal")
    async def sim_journal(days: int = 30, symbol: Optional[str] = None, marked: int = 0):
        days = max(1, min(3650, int(days)))
        trades = sim.journal(days, symbol.upper() if symbol else None)
        store = journal() if journal is not None else None
        if store is not None:
            trades = store.apply_marks(trades, "listed" if marked else "open")
        return {"success": True, "trades": trades}

    @router.get("/api/stocks/sim/measures/{order_id}")
    async def sim_measures(order_id: str):
        trade = _ok(lambda: sim.trade(order_id))
        if measures_for is None:
            return {"success": True, "available": False, "reason": "sin medidas"}
        cached = (sim._find(order_id).get("measures") or None)
        if cached and cached.get("complete"):
            return {"success": True, "cached": True, **cached}
        result = await measures_for(trade)
        # Se guarda cuando ya cerraron al reloj las velas de 5 minutos del recorrido (lo máximo a favor y en contra)
        if result.get("available") and trade["status"] == "closed" and sim.clock() >= (trade.get("closed_at") or 0) + 10 * MINUTE_MS:
            result["complete"] = True
            sim._find(order_id)["measures"] = result
            sim._save()
        return {"success": True, "cached": False, **result}

    return router
