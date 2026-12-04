"""
alpaca_broker.py - El broker Alpaca del bot: acciones de EE. UU. (30/11/2026, fase 8 del plan de acciones de la suite).

Se construye y se prueba ahora (con un Alpaca falso y con paper) y queda apagado para las estrategias: los origenes
automaticos vienen todos bloqueados de fabrica, y una cuenta Live se activa solo si se permite aparte (live_allowed).

- Entrada: orden bracket (limit o a mercado) con el stop (orden stop) y el objetivo (limit) colgados, vigencia de dia
  o GTC, en acciones enteras por riesgo (si 1 accion arriesga mas que lo fijado, no sale) y con un client_order_id que
  sale de la client_key de la senal: un reintento no la duplica (Alpaca rechaza el id repetido y el bot devuelve la
  orden que ya existe). Nada en horario extendido ni fraccionarias.
- Frenos, en orden: pausa, origen, senal vieja, cuenta que cambia, mercado abierto (/v2/clock), el cierre del dia
  cerca (si la posicion se cierra antes del cierre), cuenta activa y sin bloqueos, la accion se opera (y un corto se
  puede pedir prestado: shortable y easy_to_borrow), sin posicion ni orden pendiente en la accion, cotizacion al dia
  (sin ella puede estar en halt), precio cerca de la senal y del lado correcto del stop, spread razonable para una
  orden a mercado, tamano, valor maximo, poder de compra, ordenes automaticas por dia y riesgo diario de Alpaca.
- Proteccion: una posicion que se queda sin su stop recibe uno nuevo en el precio que tenia; si no se puede, se cierra
  con el mercado abierto y se avisa. Una posicion de la que el bot nunca supo el stop (abierta a mano sin el) solo se
  avisa. Mover el stop o el objetivo reemplaza su pata (PATCH); quitar el objetivo o ponerlo cambia la estructura
  (cancelar una pata cancela el grupo entero) y el stop se vuelve a poner. Cerrar cancela antes las patas que quedan.
- Cerrar antes del cierre: por ticket (de fabrica, en marcos intradia), N minutos antes del cierre del dia segun el
  reloj de Alpaca (5 de fabrica: las 15:55 de Nueva York, o las 12:55 en un dia de cierre temprano).
"""
import asyncio
import hashlib
import logging
import re
import secrets
import time
from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional

from .alpaca_client import (LIVE_STATUSES, NOT_REPLACEABLE, AlpacaClient, dec, fmt_price, fmt_qty, iso_utc, num,
                            parse_time_ms, round_price)
from .alpaca_journal import AlpacaJournal, now_ms
from .alpaca_stream import AlpacaStream, order_role, protection_orders
from .brokers import ALPACA, BrokerSlot, DailyRisk, broker_for

logger = logging.getLogger("alpaca_broker")

STOCK_SYMBOL_RE = re.compile(r"^[A-Z][A-Z0-9]{0,5}(\.[A-Z0-9]{1,2})?$")

# Ajustes de las acciones (bot_settings.json, clave "alpaca"). Todos se cambian con /api/stocks/settings.
DEFAULT_SETTINGS: Dict[str, Any] = {
    "default_risk_amount": 10.0,     # USD que arriesga una orden por riesgo cuando no trae ni cantidad ni riesgo
    "max_spread_r": 0.10,            # spread maximo de una orden a mercado, en R (fraccion de la distancia al stop)
    "max_spread_pct": 0.5,           # y en % del precio
    "max_drift_r": 0.5,              # cuanto puede haberse alejado el precio de la senal, en R
    "max_signal_age_s": 120,         # una senal mas vieja se descarta (como las alertas del bot)
    "max_quote_age_s": 60,           # sin cotizacion de hace menos que esto (mercado abierto): puede estar en halt
    "max_auto_orders_per_day": 5,    # ordenes de origenes automaticos por dia (0 = sin tope)
    "max_order_value": 0.0,          # valor maximo de una orden en USD (0 = sin tope)
    "eod_minutes": 5,                # cerrar antes del cierre: minutos antes del cierre del dia
    "live_allowed": False,           # una cuenta Live de Alpaca solo se activa con esto encendido
    # Tasas regulatorias de las ventas (Alpaca no cobra comision). SEC: 20.60 USD por millon desde el 04/04/2026;
    # TAF de la FINRA: 0.000195 USD por accion con tope de 9.79 por orden en 2026. Se usan para el journal (estimado)
    "sec_fee_rate": 0.0000206,
    "taf_per_share": 0.000195,
    "taf_max": 9.79,
    "cat_fee_per_share": 0.0,
}
SETTING_LIMITS: Dict[str, tuple] = {
    "default_risk_amount": (0.01, 100000.0),
    "max_spread_r": (0.0, 1.0),
    "max_spread_pct": (0.0, 5.0),
    "max_drift_r": (0.0, 5.0),
    "max_signal_age_s": (5, 3600),
    "max_quote_age_s": (5, 3600),
    "max_auto_orders_per_day": (0, 1000),
    "max_order_value": (0.0, 10000000.0),
    "eod_minutes": (1, 120),
    "sec_fee_rate": (0.0, 0.001),
    "taf_per_share": (0.0, 0.01),
    "taf_max": (0.0, 100.0),
    "cat_fee_per_share": (0.0, 0.01),
}
INT_SETTINGS = {"max_signal_age_s", "max_quote_age_s", "max_auto_orders_per_day", "eod_minutes"}


class StockOrderError(Exception):
    """Una orden de acciones que no sale: el estado HTTP, el codigo (reason) y el motivo en palabras."""

    def __init__(self, status: int, reason: str, message: str):
        super().__init__(message)
        self.status = status
        self.reason = reason
        self.message = message


def is_intraday(timeframe: Any) -> Optional[bool]:
    """'15m', '1h', '4h' (o '15', '240') son intradia; '1D', '1W', '1M' no. Sin marco: None."""
    t = str(timeframe or "").strip()
    if not t:
        return None
    if t[-1] in ("m", "h", "H"):
        return True
    if t.isdigit():
        return int(t) < 1440
    return False


def _crossed(side: str, stop: Decimal, last: Decimal) -> bool:
    return last <= stop if side == "Buy" else last >= stop


class AlpacaBroker(BrokerSlot):
    def __init__(self, *, risk: DailyRisk, journal_path: Path, origins: List[str],
                 log: Callable[[str, str], None], alert: Callable[[Dict[str, Any]], Awaitable[Any]],
                 broadcast: Callable[[str, Any], Awaitable[Any]], history: Callable[[Dict[str, Any]], None],
                 paused: Callable[[], bool], lock_for: Callable[[str], asyncio.Lock], save: Callable[[], None],
                 log_blocked: Optional[Callable[..., None]] = None):
        super().__init__(ALPACA, risk)
        self.settings: Dict[str, Any] = dict(DEFAULT_SETTINGS)
        self.allowed_origins: Dict[str, bool] = {o: False for o in origins}  # apagado para las estrategias
        self.journal = AlpacaJournal(journal_path, fees=self.fee_rates)
        self._log = log
        self._alert = alert
        self._broadcast = broadcast
        self._history = history
        self._paused = paused
        self.lock_for = lock_for
        self._save = save
        self._log_blocked = log_blocked or (lambda **kw: None)
        self.keys: Optional[Dict[str, str]] = None
        self.ws_url: Optional[str] = None
        self.ws_enabled = True
        self.stream_enabled = True
        self.snapshot_every = 4.0
        self.entry_poll_s = 4.0     # cuanto se espera el llenado de una orden a mercado
        self.poll_interval = 0.3
        self.cancel_wait_s = 6.0
        self._clock: Optional[Dict[str, Any]] = None
        self._unprotected_since: Dict[str, float] = {}
        self._protect_tried: Dict[str, float] = {}
        self._alerted: set = set()
        self._eod_done: set = set()
        self._last_stop: Dict[tuple, float] = {}
        self._tasks: List[asyncio.Task] = []

    # ------------------------------------------------------------------
    # Ajustes
    # ------------------------------------------------------------------
    def fee_rates(self) -> Dict[str, float]:
        return {k: self.settings[k] for k in ("sec_fee_rate", "taf_per_share", "taf_max", "cat_fee_per_share")}

    def load_settings(self, data: Optional[Dict[str, Any]]) -> None:
        data = data if isinstance(data, dict) else {}
        for key, default in DEFAULT_SETTINGS.items():
            value = data.get(key, default)
            if key == "live_allowed":
                self.settings[key] = value is True
                continue
            try:
                value = int(value) if key in INT_SETTINGS else float(value)
            except (TypeError, ValueError):
                value = default
            low, high = SETTING_LIMITS[key]
            self.settings[key] = value if low <= value <= high else default
        saved = data.get("allowed_origins") if isinstance(data.get("allowed_origins"), dict) else {}
        self.allowed_origins = {o: saved.get(o) is True for o in self.allowed_origins}

    def settings_to_dict(self) -> Dict[str, Any]:
        return {**self.settings, "allowed_origins": dict(self.allowed_origins)}

    def update_settings(self, changes: Dict[str, Any]) -> Dict[str, Any]:
        """Valida todo antes de cambiar nada: un valor fuera de rango no cambia ninguno."""
        new = dict(self.settings)
        origins = dict(self.allowed_origins)
        for key, value in changes.items():
            if key == "allowed_origins":
                if not isinstance(value, dict):
                    raise StockOrderError(400, "BAD_SETTING", "allowed_origins debe ser {origen: true|false}")
                for origin, enabled in value.items():
                    origin = str(origin).strip().upper()
                    if origin not in origins or not isinstance(enabled, bool):
                        raise StockOrderError(400, "BAD_SETTING", f"origen desconocido o valor no booleano: {origin}")
                    origins[origin] = enabled
                continue
            if key == "live_allowed":
                if not isinstance(value, bool):
                    raise StockOrderError(400, "BAD_SETTING", "live_allowed debe ser true o false")
                new[key] = value
                continue
            if key not in SETTING_LIMITS:
                raise StockOrderError(400, "BAD_SETTING", f"ajuste desconocido: {key}")
            if isinstance(value, bool):
                raise StockOrderError(400, "BAD_SETTING", f"{key} debe ser un numero")
            try:
                number = int(value) if key in INT_SETTINGS else float(value)
            except (TypeError, ValueError):
                raise StockOrderError(400, "BAD_SETTING", f"{key} debe ser un numero")
            low, high = SETTING_LIMITS[key]
            if not (low <= number <= high):
                raise StockOrderError(400, "BAD_SETTING", f"{key} va de {low} a {high}")
            new[key] = number
        self.settings, self.allowed_origins = new, origins
        self._save()
        return self.settings_to_dict()

    # ------------------------------------------------------------------
    # Cuenta activa y cuenta en vivo
    # ------------------------------------------------------------------
    async def apply_account(self, acc: Dict[str, Any]) -> None:
        """El broker pasa a operar con esta cuenta: cliente nuevo, punto de partida del journal y su cuenta en vivo."""
        await self.stop()
        mode = "live" if acc.get("mode") == "live" else "paper"
        self.client = AlpacaClient(acc["api_key"], acc["api_secret"], mode)
        self.account = {"id": acc["id"], "name": acc.get("name"), "mode": mode, "broker": ALPACA}
        self._clock = None
        self._unprotected_since.clear()
        self._protect_tried.clear()
        self._alerted.clear()
        self._last_stop.clear()
        if self.stream_enabled:
            self.stream = AlpacaStream(self.client, on_event=self._on_stream_event, on_fill=self._on_fill,
                                       on_resync=self.resync, ws_url=self.ws_url, ws_enabled=self.ws_enabled,
                                       snapshot_every=self.snapshot_every, fallback_every=self.snapshot_every)
            self.stream.start()
        else:
            await self.resync()
        self._log("info", f"[ALPACA] Cuenta activa: {acc.get('name')} ({mode.upper()}, {self.client.base_url})")

    async def stop(self) -> None:
        stream, self.stream = self.stream, None
        if stream:
            await stream.stop()
        client, self.client = self.client, None
        if client:
            try:
                await client.close()
            except Exception:
                pass

    def start_loops(self) -> None:
        """Vigilancia de los stops, cierre antes del cierre y ejecuciones que no llegaron por el WebSocket."""
        loop = asyncio.get_running_loop()
        self._tasks = [loop.create_task(self._every(10.0, self.check_protection)),
                       loop.create_task(self._every(15.0, self.eod_tick)),
                       loop.create_task(self._every(300.0, self.sync_fills))]

    async def stop_loops(self) -> None:
        for task in self._tasks:
            task.cancel()
        for task in self._tasks:
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        self._tasks = []

    async def _every(self, seconds: float, fn: Callable[[], Awaitable[Any]]) -> None:
        while True:
            await asyncio.sleep(seconds)
            try:
                if self.client is not None and not self.switching:
                    await fn()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self._log("warning", f"[ALPACA] {fn.__name__}: {e}")

    async def resync(self) -> None:
        """Al conectar: lo que ya habia abierto (la primera vez) y las ejecuciones que no se vieron."""
        acc, client = self.account, self.client
        if not acc or not client:
            return
        if not self.journal.has_baseline(acc["id"]):
            r = await client.get_positions()
            if not r["ok"] or client is not self.client:
                return  # sin la foto no se arranca el journal: se reintenta al reconectar
            positions = [{"symbol": p.get("symbol"), "side": "Sell" if str(p.get("side")).lower() == "short" else "Buy",
                          "qty": str(abs(dec(p.get("qty")) or 0)), "entry": p.get("avg_entry_price")}
                         for p in (r.get("data") or []) if isinstance(p, dict)]
            if self.journal.record_baseline(acc, positions):
                self._log("info", f"[ALPACA] Journal: punto de partida con {len(positions)} posicion(es) abierta(s)")
        await self.sync_fills()

    async def sync_fills(self) -> int:
        """Las ejecuciones de la cuenta (actividades FILL) desde la ultima anotada: lo del bot apagado o desconectado."""
        acc, client = self.account, self.client
        if not acc or not client:
            return 0
        base = self.journal.baseline_at(acc["id"])
        if base is None:
            return 0
        # Desde la ultima anotada, y al menos las ultimas 6 horas: una ejecucion perdida antes de otra que si llego por
        # el WebSocket tambien aparece (lo repetido no se anota dos veces)
        since = max(base, min((self.journal.last_fill_at(acc["id"]) or 0) - 60000, now_ms() - 6 * 3600 * 1000))
        added, token = 0, None
        for _ in range(20):
            r = await client.get_fill_activities(after=iso_utc(since), page_token=token)
            if not r["ok"] or client is not self.client:
                break
            rows = [a for a in (r.get("data") or []) if isinstance(a, dict)]
            for a in rows:
                at = parse_time_ms(a.get("transaction_time"))
                if at is None or at < base:
                    continue
                fill = {"order_id": a.get("order_id"), "symbol": a.get("symbol"), "side": a.get("side"),
                        "qty": a.get("qty"), "price": a.get("price"), "cum_qty": a.get("cum_qty"), "at": at,
                        "exec_id": str(a.get("id") or "").split("::")[-1] or None, "source": "rest"}
                if self.journal.record_fill(fill, acc):
                    added += 1
            if len(rows) < 100:
                break
            token = rows[-1].get("id")
        if added:
            self._log("info", f"[ALPACA] Journal: {added} ejecucion(es) nueva(s) de la cuenta")
            await self._broadcast("stock_journal_update", {"added": added})
        return added

    async def _on_fill(self, rec: Dict[str, Any]) -> None:
        acc = self.account
        fill = {"order_id": rec.get("orderId"), "client_order_id": rec.get("orderLinkId"), "symbol": rec.get("symbol"),
                "side": rec.get("sideRaw"), "qty": rec.get("qtyRaw"), "price": rec.get("priceRaw"),
                "cum_qty": rec.get("cumQty"), "at": rec.get("execTime") or now_ms(), "exec_id": rec.get("execId"),
                "source": "stream"}
        if self.journal.record_fill(fill, acc):
            await self._broadcast("stock_journal_update", {"added": 1})

    async def _on_stream_event(self, kind: str, data: Any) -> None:
        await self._broadcast(kind, data)
        if kind == "stock_position_update" and self.account:
            for p in data or []:
                if p.get("stopLoss"):
                    self._last_stop[(p["symbol"], p["side"])] = p["stopLoss"]
                self.journal.record_protect(self.account["id"], p["symbol"], p["side"], p.get("stopLoss"),
                                            p.get("takeProfit"))

    async def book(self):
        """Posiciones y ordenes abiertas: de la cuenta en vivo si esta al dia; si no, una foto por REST."""
        if self.client is None:
            raise StockOrderError(400, "NOT_CONFIGURED", "Alpaca no esta configurado: activa una cuenta de Alpaca")
        stream = self.stream
        if stream is not None and stream.client is self.client:
            if not stream.fresh():
                await stream.snapshot()
            if stream.ready:
                return stream, ("stream" if stream.connected else "rest")
        book = AlpacaStream(self.client)
        if await book.snapshot():
            return book, "rest"
        raise StockOrderError(502, "ALPACA_DOWN", f"Alpaca no respondio: {book.last_error}")

    # ------------------------------------------------------------------
    # Reloj, cotizacion, posicion
    # ------------------------------------------------------------------
    async def clock(self, max_age: float = 30.0) -> Optional[Dict[str, Any]]:
        """El reloj de Alpaca (abierto o no, y el proximo cierre y apertura). Se vuelve a pedir al pasar un borde."""
        c = self._clock
        now = time.time()
        if c and now - c["fetched"] < max_age:
            edge = c["next_close_ms"] if c["is_open"] else c["next_open_ms"]
            if not edge or self.now() < edge:
                return c
        r = await self.client.get_clock()
        if not r["ok"] or not isinstance(r.get("data"), dict):
            return c if c and now - c["fetched"] < 300 else None
        d = r["data"]
        stamp = parse_time_ms(d.get("timestamp"))
        self._clock = {"is_open": d.get("is_open") is True, "next_close_ms": parse_time_ms(d.get("next_close")),
                       "next_open_ms": parse_time_ms(d.get("next_open")), "timestamp_ms": stamp,
                       # La hora del PC puede ir corrida: lo que falta para el cierre se mide con la de Alpaca
                       "offset_ms": (stamp - int(now * 1000)) if stamp else 0, "fetched": now}
        return self._clock

    def now(self) -> int:
        """La hora de Alpaca en ms (la del PC corregida con la ultima lectura de su reloj)."""
        return now_ms() + int((self._clock or {}).get("offset_ms") or 0)

    async def quote(self, symbol: str) -> Optional[Dict[str, Any]]:
        """Bid, ask y ultimo trade de la foto de Alpaca (SIP con la suscripcion de pago; IEX sin ella)."""
        r = await self.client.get_snapshot(symbol)
        if not r["ok"] or not isinstance(r.get("data"), dict):
            return None
        snap = r["data"]
        q = snap.get("latestQuote") or {}
        t = snap.get("latestTrade") or {}
        return {"bid": dec(q.get("bp")), "ask": dec(q.get("ap")), "quote_at": parse_time_ms(q.get("t")),
                "last": dec(t.get("p")), "last_at": parse_time_ms(t.get("t"))}

    async def _position(self, symbol: str) -> Optional[Dict[str, Any]]:
        r = await self.client.get_position(symbol)
        if r["ok"] and isinstance(r.get("data"), dict) and abs(dec(r["data"].get("qty")) or 0) > 0:
            return r["data"]
        if r["status"] == 404 or r["ok"]:
            return None
        raise StockOrderError(502, "ALPACA_DOWN", f"Alpaca no dio la posicion de {symbol}: {r.get('error')}")

    async def _open_orders(self, symbol: str, with_cancelling: bool = False) -> Optional[List[Dict[str, Any]]]:
        """Las ordenes vivas de la accion, tambien las 'held' (el stop de un bracket lleno o de una OCO), que Alpaca
        no da con status=open. with_cancelling: tambien las que se estan cancelando (siguen apartando acciones)."""
        r = await self.client.list_live_orders([symbol], with_cancelling=with_cancelling)
        if not r["ok"]:
            return None
        return [o for o in (r.get("data") or []) if isinstance(o, dict) and o.get("symbol") == symbol]

    @staticmethod
    def _side_of(pos: Dict[str, Any]) -> str:
        return "Sell" if str(pos.get("side") or "").lower() == "short" else "Buy"

    async def _last_price(self, symbol: str) -> Optional[Decimal]:
        q = await self.quote(symbol)
        if not q:
            return None
        if q["last"] and q["last"] > 0:
            return q["last"]
        if q["bid"] and q["ask"] and q["bid"] > 0 and q["ask"] > 0:
            return (q["bid"] + q["ask"]) / 2
        return None

    # ------------------------------------------------------------------
    # Ordenes: envio sin duplicar
    # ------------------------------------------------------------------
    def client_order_id(self, symbol: str, client_key: Optional[str], kind: str = "e") -> str:
        """La misma senal (client_key) en la misma cuenta da siempre el mismo id: un reintento no duplica la orden."""
        if client_key:
            digest = hashlib.sha256(f"{(self.account or {}).get('id')}|{client_key}".encode("utf-8")).hexdigest()[:32]
            return f"atb-{kind}-{digest}"
        return f"atb-{kind}-{symbol.lower().replace('.', '_')}-{now_ms()}-{secrets.token_hex(3)}"

    async def _find_by_client_id(self, cid: str, attempts: int = 4, delay: float = 0.7) -> Optional[Dict[str, Any]]:
        for i in range(attempts):
            r = await self.client.get_order_by_client_id(cid)
            if r["ok"] and isinstance(r.get("data"), dict) and r["data"].get("id"):
                return r["data"]
            if i < attempts - 1:
                await asyncio.sleep(delay)
        return None

    async def _submit(self, body: Dict[str, Any]) -> Dict[str, Any]:
        """
        Envia una orden sin duplicarla: respuesta perdida o id repetido -> se busca por client_order_id.
        {"ok", "order", "recovered", "duplicate"} o {"ok": False, "unknown", "error", "status"}.
        """
        r = await self.client.submit_order(body)
        if r["ok"] and isinstance(r.get("data"), dict):
            return {"ok": True, "order": r["data"]}
        cid = body["client_order_id"]
        message = str(r.get("error") or "")
        duplicate = r.get("status") in (400, 409, 422) and "client_order_id" in message.lower()
        if r.get("unknown") or duplicate:
            self._log("warning", f"[ALPACA] Orden {cid}: {message}. Buscandola en Alpaca...")
            found = await self._find_by_client_id(cid)
            if found:
                return {"ok": True, "order": found, "recovered": True, "duplicate": duplicate}
            if r.get("unknown"):
                return {"ok": False, "unknown": True, "error": f"No se sabe si la orden llego a Alpaca ({message})"}
        return {"ok": False, "unknown": False, "error": message or "Alpaca rechazo la orden", "status": r.get("status")}

    async def _wait_order(self, order_id: str, done: Callable[[Dict[str, Any]], bool], timeout: float) -> Optional[Dict[str, Any]]:
        deadline = time.monotonic() + timeout
        last = None
        while True:
            r = await self.client.get_order(order_id, nested=True)
            if r["ok"] and isinstance(r.get("data"), dict):
                last = r["data"]
                if done(last):
                    return last
            if time.monotonic() >= deadline:
                return last
            await asyncio.sleep(self.poll_interval)

    async def _wait_gone(self, symbol: str, ids: set, timeout: Optional[float] = None) -> bool:
        """Espera a que ninguna de esas ordenes siga viva (cancelar una pata cancela su grupo)."""
        deadline = time.monotonic() + (timeout if timeout is not None else self.cancel_wait_s)
        while True:
            orders = await self._open_orders(symbol, with_cancelling=True)
            if orders is not None and not any(o.get("id") in ids for o in orders):
                return True
            if time.monotonic() >= deadline:
                return False
            await asyncio.sleep(self.poll_interval)

    def _exit_body(self, symbol: str, side: str, qty: Decimal, stop: Decimal, target: Optional[Decimal]) -> Dict[str, Any]:
        """Salida de una posicion abierta: un stop solo, o una OCO (objetivo limit + stop) si hay objetivo. GTC."""
        closing = "sell" if side == "Buy" else "buy"
        if target is not None:
            return {"symbol": symbol, "qty": fmt_qty(qty), "side": closing, "type": "limit", "time_in_force": "gtc",
                    "order_class": "oco", "take_profit": {"limit_price": fmt_price(target)},
                    "stop_loss": {"stop_price": fmt_price(stop)}, "client_order_id": self.client_order_id(symbol, None, "o")}
        return {"symbol": symbol, "qty": fmt_qty(qty), "side": closing, "type": "stop", "stop_price": fmt_price(stop),
                "time_in_force": "gtc", "client_order_id": self.client_order_id(symbol, None, "s")}

    async def _critical(self, kind: str, symbol: str, message: str, severity: str = "CRITICAL") -> None:
        await self._alert({"type": kind, "symbol": symbol, "message": message, "severity": severity,
                           "timestamp": time.time(), "broker": ALPACA})

    # ------------------------------------------------------------------
    # Entrada
    # ------------------------------------------------------------------
    def parse_order(self, req: Dict[str, Any]) -> Dict[str, Any]:
        symbol = str(req.get("symbol") or "").strip().upper()
        if broker_for(symbol) != ALPACA:
            raise StockOrderError(400, "NOT_A_STOCK", f"{symbol} es un perpetuo de Bybit: va a /api/trade/manual")
        if not STOCK_SYMBOL_RE.match(symbol):
            raise StockOrderError(400, "BAD_REQUEST", "simbolo de accion invalido")
        side = {"buy": "Buy", "long": "Buy", "sell": "Sell", "short": "Sell"}.get(str(req.get("side") or "").strip().lower())
        if not side:
            raise StockOrderError(400, "BAD_REQUEST", "side debe ser Buy (long) o Sell (short)")
        otype = str(req.get("order_type") or "Market").strip().capitalize()
        if otype not in ("Market", "Limit"):
            raise StockOrderError(400, "BAD_REQUEST", "order_type debe ser Market o Limit (el bracket no lleva stop de entrada)")

        def positive(*keys, required=False, what=""):
            for key in keys:
                value = req.get(key)
                if value not in (None, ""):
                    if isinstance(value, bool):
                        raise StockOrderError(400, "BAD_REQUEST", f"{key} invalido")
                    d = dec(value)
                    if d is None or d <= 0:
                        raise StockOrderError(400, "BAD_REQUEST", f"{key} debe ser positivo")
                    return d
            if required:
                raise StockOrderError(400, "BAD_REQUEST", what)
            return None

        stop = positive("stop_loss", "stopLoss", required=True, what="una orden de acciones va siempre con stop (stop_loss)")
        target = positive("take_profit", "takeProfit", required=True, what="una orden de acciones va siempre con objetivo (take_profit)")
        limit = positive("limit_price", required=otype == "Limit", what="limit_price es obligatorio en una Limit")
        if otype != "Limit":
            limit = None
        ref = positive("current_price", "currentPrice")
        quantity = positive("quantity")
        risk_amount = positive("risk_amount")
        if quantity is not None and quantity != quantity.to_integral_value():
            raise StockOrderError(400, "BAD_REQUEST", "la cantidad va en acciones enteras (sin fraccionarias)")
        tif = str(req.get("time_in_force") or "").strip().lower() or None
        if tif not in (None, "day", "gtc"):
            raise StockOrderError(400, "BAD_REQUEST", "time_in_force debe ser day o gtc")
        timeframe = str(req.get("timeframe") or "").strip()[:8]
        eod = req.get("close_before_close")
        if eod is not None and not isinstance(eod, bool):
            raise StockOrderError(400, "BAD_REQUEST", "close_before_close debe ser true o false")
        if eod is None:
            intraday = is_intraday(timeframe)
            eod = True if intraday is None else intraday
        minutes = req.get("close_minutes_before")
        if minutes in (None, ""):
            minutes = int(self.settings["eod_minutes"])
        else:
            try:
                minutes = int(minutes)
            except (TypeError, ValueError):
                raise StockOrderError(400, "BAD_REQUEST", "close_minutes_before debe ser un entero")
            if not (1 <= minutes <= 120):
                raise StockOrderError(400, "BAD_REQUEST", "close_minutes_before va de 1 a 120")
        if tif is None:
            tif = "day" if eod else "gtc"
        if not eod and tif == "day":
            raise StockOrderError(400, "BAD_REQUEST", "una posicion que pasa la noche va con time_in_force gtc: con day "
                                                     "su stop y su objetivo vencen al cierre")
        base = limit or ref
        long = side == "Buy"
        if base is not None and ((long and not (stop < base < target)) or (not long and not (target < base < stop))):
            raise StockOrderError(400, "BAD_REQUEST", "stop y objetivo deben quedar a cada lado del precio de entrada")
        if (long and stop >= target) or (not long and stop <= target):
            raise StockOrderError(400, "BAD_REQUEST", "stop y objetivo del lado equivocado")
        origin = str(req.get("origin") or "MANUAL").strip().upper()[:20]
        signal_at = num(req.get("signal_at")) or num(req.get("sent_at"))
        return {"symbol": symbol, "side": side, "order_type": otype, "limit": limit, "ref": ref, "stop": stop,
                "target": target, "quantity": quantity, "risk_amount": risk_amount, "tif": tif, "timeframe": timeframe,
                "eod": eod, "eod_minutes": minutes, "origin": origin, "automatic": origin != "MANUAL",
                "pattern": str(req.get("pattern") or "").strip()[:60],
                "client_key": (str(req.get("client_key") or "").strip()[:200] or None),
                "signal_at": signal_at, "halted": req.get("halted") is True,
                "practice_only": req.get("practice_only") is True}

    def _exit_fee_per_share(self, side: str, entry: Decimal, stop: Decimal) -> Decimal:
        """Tasas de la venta de una accion (la salida de un long en su stop, o la entrada de un corto)."""
        sell_px = stop if side == "Buy" else entry
        return sell_px * Decimal(str(self.settings["sec_fee_rate"])) + Decimal(str(self.settings["taf_per_share"])) \
            + Decimal(str(self.settings["cat_fee_per_share"]))

    def size(self, o: Dict[str, Any], entry: Decimal, stop: Decimal):
        """Acciones enteras por riesgo (o la cantidad pedida). Si 1 accion arriesga mas que lo fijado, no sale."""
        per_share = abs(entry - stop) + self._exit_fee_per_share(o["side"], entry, stop)
        if o["quantity"] is not None:
            qty = o["quantity"].to_integral_value(rounding=ROUND_FLOOR)
            if qty < 1:
                raise StockOrderError(400, "BAD_REQUEST", "la cantidad va en acciones enteras: al menos 1")
        else:
            risk = o["risk_amount"] or Decimal(str(self.settings["default_risk_amount"]))
            qty = (risk / per_share).to_integral_value(rounding=ROUND_FLOOR)
            if qty < 1:
                raise StockOrderError(409, "REJECTED_SIZE", (
                    f"1 accion de {o['symbol']} arriesga ${per_share:.2f} (entrada {fmt_price(entry)}, stop "
                    f"{fmt_price(stop)}), mas que el riesgo fijado (${risk}): orden no enviada"))
        return qty, qty * per_share

    async def place_order(self, req: Dict[str, Any]) -> Dict[str, Any]:
        """La orden de una accion (panel de la suite o semiautomatica): bracket con sus frenos. Ver el encabezado."""
        o = self.parse_order(req)
        symbol, side = o["symbol"], o["side"]
        if self.client is None:
            raise StockOrderError(400, "NOT_CONFIGURED", "Alpaca no esta configurado: activa una cuenta de Alpaca")
        if self._paused():
            raise StockOrderError(423, "REJECTED_PAUSED", "Bot en pausa: reanudalo para abrir operaciones")
        if o["automatic"]:
            if o["origin"] not in self.allowed_origins:
                raise StockOrderError(400, "BAD_REQUEST", f"origen desconocido: {o['origin']}")
            if self.allowed_origins.get(o["origin"]) is not True:
                self._log_blocked(symbol=symbol, side=side, pattern=o["pattern"] or o["origin"], origin=o["origin"],
                                  price=float(o["ref"] or o["limit"] or 0))
                raise StockOrderError(403, "BLOCKED_ORIGIN", (
                    f"Origen {o['origin']} bloqueado para acciones: el bot con Alpaca esta apagado para las estrategias"))
        if o["signal_at"]:
            age_s = time.time() - o["signal_at"] / 1000.0
            if age_s > self.settings["max_signal_age_s"]:
                raise StockOrderError(409, "REJECTED_STALE", f"Senal vieja: de hace {age_s:.0f} s")
        client = self.client
        async with self.lock_for(symbol):
            if self.switching or client is not self.client:
                raise StockOrderError(409, "REJECTED_ACCOUNT_SWITCH", "La cuenta de Alpaca esta cambiando: la orden no se envio")
            if o["practice_only"] and getattr(client, "mode", None) != "paper":
                # La central sin el permiso de Real (03/12/2026): se mira con el cliente con que de verdad se envia
                raise StockOrderError(409, "REJECTED_NOT_PRACTICE",
                                      "Esta orden pide una cuenta de practica y la activa de Alpaca es Live: no se envio")
            cid = self.client_order_id(symbol, o["client_key"])
            if o["client_key"]:
                existing = await client.get_order_by_client_id(cid)
                if existing["ok"] and isinstance(existing.get("data"), dict) and existing["data"].get("id"):
                    order = existing["data"]
                    return {"success": order.get("status") not in ("rejected", "canceled", "expired"), "status": "duplicate",
                            "broker": ALPACA, "symbol": symbol, "side": side, "order_id": order.get("id"),
                            "client_order_id": cid, "order_status": order.get("status"),
                            "message": "Esa senal ya se envio a Alpaca: es la misma orden (no se duplica)"}
            clock = await self.clock(max_age=5)
            if clock is None:
                raise StockOrderError(503, "ALPACA_DOWN", "Alpaca no dio su reloj: no se sabe si el mercado esta abierto")
            if not clock["is_open"]:
                raise StockOrderError(409, "REJECTED_MARKET_CLOSED", "Mercado cerrado: el bot opera acciones solo en la sesion regular")
            left_s = ((clock["next_close_ms"] or 0) - self.now()) / 1000.0
            if o["eod"] and left_s <= o["eod_minutes"] * 60:
                raise StockOrderError(409, "REJECTED_NEAR_CLOSE", (
                    f"Faltan {max(0, left_s) / 60:.0f} min para el cierre: una posicion que se cierra {o['eod_minutes']} min "
                    f"antes ya no tiene tiempo"))
            acc = await client.get_account()
            if not acc["ok"] or not isinstance(acc.get("data"), dict):
                raise StockOrderError(503, "ALPACA_DOWN", f"Alpaca no dio la cuenta: {acc.get('error')}")
            account = acc["data"]
            if str(account.get("status") or "").upper() != "ACTIVE" or account.get("trading_blocked") or account.get("account_blocked"):
                raise StockOrderError(409, "REJECTED_ACCOUNT_BLOCKED", f"La cuenta de Alpaca no puede operar (estado {account.get('status')})")
            asset_r = await client.get_asset(symbol)
            if not asset_r["ok"]:
                if asset_r["status"] == 404:
                    raise StockOrderError(400, "NOT_A_STOCK", f"Alpaca no tiene la accion {symbol}")
                raise StockOrderError(503, "ALPACA_DOWN", f"Alpaca no dio la accion: {asset_r.get('error')}")
            asset = asset_r["data"] or {}
            if not asset.get("tradable") or str(asset.get("status") or "active") != "active":
                raise StockOrderError(409, "REJECTED_NOT_TRADABLE", f"{symbol} no se puede operar en Alpaca ahora")
            if side == "Sell":
                if account.get("shorting_enabled") is False:
                    raise StockOrderError(409, "REJECTED_NO_SHORTS", "La cuenta no tiene cortos habilitados (hace falta margen: 2,000 USD o mas)")
                if not asset.get("shortable") or not asset.get("easy_to_borrow"):
                    raise StockOrderError(409, "REJECTED_NOT_SHORTABLE", f"{symbol} no se puede vender en corto ahora (no se consigue prestada)")
            if await self._position(symbol) is not None:
                raise StockOrderError(409, "REJECTED_POSITION_EXISTS", f"Ya hay una posicion abierta en {symbol}: una por accion")
            pending = await self._open_orders(symbol, with_cancelling=True)
            if pending is None:
                raise StockOrderError(503, "ALPACA_DOWN", "Alpaca no dio las ordenes abiertas")
            if pending:
                raise StockOrderError(409, "REJECTED_PENDING_ORDER", f"Ya hay {len(pending)} orden(es) abierta(s) en {symbol}")
            q = await self.quote(symbol)
            if o["halted"]:
                raise StockOrderError(409, "REJECTED_HALTED", f"{symbol} esta en halt")
            fresh_ms = self.settings["max_quote_age_s"] * 1000
            if (not q or not q["bid"] or not q["ask"] or q["bid"] <= 0 or q["ask"] <= 0 or q["ask"] < q["bid"]
                    or not q["quote_at"] or self.now() - q["quote_at"] > fresh_ms):
                raise StockOrderError(409, "REJECTED_HALTED", (
                    f"{symbol} sin cotizacion al dia (sin bid y ask de los ultimos {self.settings['max_quote_age_s']} s): "
                    f"puede estar en halt"))
            bid, ask = q["bid"], q["ask"]
            last = q["last"] if q["last"] and q["last"] > 0 else (bid + ask) / 2
            long = side == "Buy"
            if o["order_type"] == "Market":
                entry = ask if long else bid
            else:
                entry = round_price(o["limit"], ROUND_FLOOR if long else ROUND_CEILING)
                if (long and entry >= ask) or (not long and entry <= bid):
                    raise StockOrderError(409, "REJECTED_LIMIT_MARKETABLE", (
                        f"La Limit a {fmt_price(entry)} ya cruza el mercado (bid {fmt_price(bid)}, ask {fmt_price(ask)}): "
                        f"se llenaria a mercado"))
            stop = round_price(o["stop"], ROUND_CEILING if long else ROUND_FLOOR)
            target = round_price(o["target"], ROUND_FLOOR if long else ROUND_CEILING)
            if (long and not (stop < entry < target)) or (not long and not (target < entry < stop)):
                raise StockOrderError(409, "REJECTED_STOP_CROSSED", (
                    f"Con la entrada en {fmt_price(entry)}, el stop ({fmt_price(stop)}) y el objetivo ({fmt_price(target)}) "
                    f"no quedan a cada lado"))
            if _crossed(side, stop, last):
                raise StockOrderError(409, "REJECTED_STOP_CROSSED", f"El precio ({fmt_price(last)}) ya paso el stop ({fmt_price(stop)})")
            if o["ref"] is not None:
                drift = abs(last - o["ref"])
                allowed = Decimal(str(self.settings["max_drift_r"])) * abs(o["ref"] - stop)
                if drift > allowed:
                    raise StockOrderError(409, "REJECTED_PRICE_MOVED", (
                        f"El precio se alejo de la senal: {fmt_price(last)} contra {fmt_price(o['ref'])} "
                        f"({float(drift / abs(o['ref'] - stop)):.2f} R; el tope es {self.settings['max_drift_r']} R)"))
            if o["order_type"] == "Market":
                spread = ask - bid
                mid = (ask + bid) / 2
                risk_ps = abs(entry - stop)
                if (spread > Decimal(str(self.settings["max_spread_r"])) * risk_ps
                        or spread / mid * 100 > Decimal(str(self.settings["max_spread_pct"]))):
                    raise StockOrderError(409, "REJECTED_SPREAD", (
                        f"Spread de {fmt_price(spread)} ({float(spread / risk_ps):.2f} R, {float(spread / mid * 100):.3f}%): "
                        f"demasiado para una orden a mercado"))
            qty, planned = self.size(o, entry, stop)
            value = qty * entry
            max_value = Decimal(str(self.settings["max_order_value"]))
            if max_value > 0 and value > max_value:
                raise StockOrderError(409, "REJECTED_ORDER_VALUE", f"La orden vale ${value:.2f}, mas que el tope (${max_value:.2f})")
            buying_power = dec(account.get("buying_power")) or Decimal("0")
            if value > buying_power:
                raise StockOrderError(409, "REJECTED_BUYING_POWER", (
                    f"Poder de compra insuficiente: la orden vale ${value:.2f} y hay ${buying_power:.2f}"))
            cap = int(self.settings["max_auto_orders_per_day"])
            self.risk.reset_if_new_day()
            if o["automatic"] and cap > 0 and self.risk.auto_orders >= cap:
                raise StockOrderError(409, "REJECTED_DAILY_ORDERS", f"Ya van {self.risk.auto_orders} ordenes automaticas hoy (tope {cap})")
            reservation = await self.risk.reserve(float(planned), automatic=o["automatic"])
            if not reservation["allowed"]:
                await self._broadcast("daily_limit_reached", {"broker": ALPACA, "symbol": symbol, "side": side,
                                                              "limit": reservation["limit"], "used": reservation["used"]})
                raise StockOrderError(403, "BLOCKED_DAILY_LIMIT", (
                    f"Riesgo diario de Alpaca: ${reservation['used']:.2f} de ${reservation['limit']:.2f}. Esta orden "
                    f"arriesgaria ${float(planned):.2f}"))
            body = {"symbol": symbol, "qty": fmt_qty(qty), "side": "buy" if long else "sell",
                    "type": "market" if o["order_type"] == "Market" else "limit", "time_in_force": o["tif"],
                    "order_class": "bracket", "take_profit": {"limit_price": fmt_price(target)},
                    "stop_loss": {"stop_price": fmt_price(stop)}, "client_order_id": cid, "extended_hours": False}
            if o["order_type"] == "Limit":
                body["limit_price"] = fmt_price(entry)
            self._log("info", f"[ALPACA] {o['order_type'].upper()} bracket: {side} {symbol} x{qty} @ {fmt_price(entry)} "
                              f"SL {fmt_price(stop)} TP {fmt_price(target)} ({o['tif']}) | riesgo ~${float(planned):.2f} [{o['origin']}]")
            try:
                sent = await self._submit(body)
            except Exception:
                await self.risk.release(float(planned), automatic=o["automatic"])
                raise
            result = {"success": False, "broker": ALPACA, "symbol": symbol, "side": side, "qty": int(qty),
                      "order_type": o["order_type"], "entry_price": float(entry), "stop_loss": float(stop),
                      "take_profit": float(target), "time_in_force": o["tif"], "close_before_close": o["eod"],
                      "close_minutes_before": o["eod_minutes"], "client_order_id": cid, "planned_risk": round(float(planned), 4),
                      "account": self.account, "origin": o["origin"]}
            if not sent["ok"]:
                if sent.get("unknown"):
                    result.update(status="unknown", error=sent["error"])
                    await self._critical("ORDER_UNKNOWN", symbol, f"{sent['error']}. Revisa las ordenes en Alpaca antes de reintentar.")
                else:
                    await self.risk.release(float(planned), automatic=o["automatic"])
                    result.update(status="failed", error=f"Alpaca rechazo la orden: {sent['error']}")
                self._record_history(o, result, entry, stop, target, qty)
                return result
            if sent.get("duplicate"):
                # Otro pedido con la misma senal la envio primero: esa es la orden; esta reserva no cuenta
                await self.risk.release(float(planned), automatic=o["automatic"])
                order = sent["order"]
                return {**result, "success": True, "status": "duplicate", "order_id": order.get("id"),
                        "order_status": order.get("status"), "message": "Esa senal ya se envio a Alpaca: es la misma orden"}
            order = sent["order"]
            result["order_id"] = order.get("id")
            result["recovered"] = bool(sent.get("recovered"))
            self.journal.record_meta({
                "account_id": (self.account or {}).get("id"), "account": (self.account or {}).get("name"),
                "mode": (self.account or {}).get("mode"), "order_id": order.get("id"), "client_order_id": cid,
                "symbol": symbol, "side": side, "qty": str(qty), "entry": fmt_price(entry), "stop": float(stop),
                "target": float(target), "origin": o["origin"], "source": "ESTRATEGIA" if o["automatic"] else "MANUAL_TRADE",
                "pattern": o["pattern"] or (o["origin"] if o["automatic"] else f"MANUAL_{o['order_type'].upper()}"),
                "eod": {"enabled": o["eod"], "minutes": o["eod_minutes"]}, "timeframe": o["timeframe"] or None,
                "time_in_force": o["tif"], "order_type": o["order_type"],
            })
            outcome = await self._entry_outcome(order, o, stop, target)
            result["status"] = outcome["status"]
            result["order_status"] = (outcome.get("order") or order).get("status")
            if outcome["status"] == "failed":
                await self.risk.release(float(planned), automatic=o["automatic"])
                result["error"] = outcome.get("error")
            else:
                filled = outcome.get("order") or {}
                avg = dec(filled.get("filled_avg_price"))
                if avg:
                    result["entry_price"] = float(avg)
                if outcome.get("protection"):
                    result["protection"] = {k: v for k, v in outcome["protection"].items() if k != "placed"}
            result["success"] = result["status"] in ("success", "pending")
            self._record_history(o, result, entry, stop, target, qty)
            level = "success" if result["success"] else "error"
            self._log(level, f"[ALPACA] {symbol} {side} x{qty}: {result['status']} (orden {result.get('order_id')})"
                             f"{' - ' + result['error'] if result.get('error') else ''}")
            await self._broadcast("stock_trade_executed", result)
            return result

    async def _entry_outcome(self, order: Dict[str, Any], o: Dict[str, Any], stop: Decimal, target: Decimal) -> Dict[str, Any]:
        """
        Despues de enviar el bracket. A mercado se espera el llenado unos segundos: llena, sus patas deben estar vivas
        (si el stop falta, se pone; si no se puede, se cierra). Una Limit queda pendiente.
        """
        order_id = order.get("id")
        last = order
        deadline = time.monotonic() + (self.entry_poll_s if o["order_type"] == "Market" else 0.0)
        while True:
            status = last.get("status")
            if status == "filled":
                break
            if status in ("rejected", "canceled", "expired"):
                return {"status": "failed", "order": last, "error": f"Alpaca dejo la orden en '{status}'"}
            if time.monotonic() >= deadline:
                return {"status": "pending", "order": last}
            await asyncio.sleep(self.poll_interval)
            r = await self.client.get_order(order_id, nested=True)
            if r["ok"] and isinstance(r.get("data"), dict):
                last = r["data"]
        legs = last.get("legs") or []
        if any(order_role(leg) == "stop_loss" and leg.get("status") in LIVE_STATUSES for leg in legs):
            return {"status": "success", "order": last}
        prot = await self._restore_stop(o["symbol"], known_stop=stop, known_target=target,
                                        reason="el bracket se lleno sin su stop")
        if prot.get("ok"):
            return {"status": "success", "order": last, "protection": prot}
        return {"status": "closed_unprotected" if prot.get("closed") else "unprotected", "order": last, "protection": prot}

    def _record_history(self, o, result, entry, stop, target, qty) -> None:
        if result.get("status") == "failed":
            return
        try:
            self._history({
                "broker": ALPACA, "order_id": result.get("order_id"), "order_link_id": result.get("client_order_id"),
                "symbol": o["symbol"], "side": o["side"], "entry_price": result.get("entry_price") or float(entry),
                "quantity_coin": float(qty), "quantity_usdt": float(qty * entry), "stop_loss": float(stop),
                "take_profit": float(target), "sl_mode": "custom",
                "pattern": o["pattern"] or (o["origin"] if o["automatic"] else f"MANUAL_{o['order_type'].upper()}"),
                "confidence": 100, "source": "ESTRATEGIA" if o["automatic"] else "MANUAL_TRADE", "origin": o["origin"],
                "order_type": o["order_type"], "method": "bracket", "time_in_force": o["tif"],
                "status": result.get("status"), "error": result.get("error"),
            })
        except Exception as e:
            self._log("warning", f"[ALPACA] No se pudo anotar la orden en el historial: {e}")

    # ------------------------------------------------------------------
    # Proteccion
    # ------------------------------------------------------------------
    def _known_stop(self, symbol: str, side: str) -> Optional[Decimal]:
        """El stop que tenia la posicion: el ultimo visto en la cuenta, o el de su trade en el journal."""
        seen = self._last_stop.get((symbol, side))
        if seen:
            return dec(seen)
        trade = self.journal.open_trade((self.account or {}).get("id"), symbol)
        if trade and trade.get("side") == side:
            value = trade.get("stop_loss") or trade.get("initial_stop_loss")
            if value:
                return dec(value)
        return None

    def _known_target(self, symbol: str, side: str) -> Optional[Decimal]:
        """El objetivo del plan de la posicion (su trade en el journal), si lo tenia."""
        trade = self.journal.open_trade((self.account or {}).get("id"), symbol)
        if trade and trade.get("side") == side:
            value = trade.get("take_profit") or trade.get("initial_take_profit")
            if value:
                return dec(value)
        return None

    async def _alert_once(self, key: str, kind: str, symbol: str, message: str, severity: str = "CRITICAL") -> None:
        if key not in self._alerted:
            self._alerted.add(key)
            await self._critical(kind, symbol, message, severity)

    async def _restore_stop(self, symbol: str, known_stop: Optional[Decimal] = None,
                            known_target: Optional[Decimal] = None, reason: str = "") -> Dict[str, Any]:
        """
        Con el candado de la accion tomado. Si la posicion no tiene un stop vivo, le pone uno en el precio que tenia
        (con su objetivo, si lo tenia, en una OCO). Si el precio ya lo paso o no se puede poner: se cierra con el
        mercado abierto, y se avisa.
        """
        pos = await self._position(symbol)
        if pos is None:
            return {"ok": True, "note": "sin posicion"}
        side = self._side_of(pos)
        qty = abs(dec(pos.get("qty")) or Decimal("0"))
        orders = await self._open_orders(symbol)
        if orders is None:
            return {"ok": False, "error": "Alpaca no dio las ordenes abiertas: se revisa de nuevo en unos segundos"}
        stops, targets = protection_orders(orders, symbol, side)
        if stops:
            return {"ok": True, "note": "ya tiene stop"}
        # Una entrada llena a medias: Alpaca no activa su stop hasta llenarse toda. Se cancela el resto (su grupo, con
        # sus patas) y lo ya lleno se protege aparte con el stop y el objetivo de su plan
        partial = [o for o in orders if o.get("group_role") == "entry" and o.get("group_id")]
        if partial:
            groups = {o["group_id"] for o in partial}
            for o in partial:
                await self.client.cancel_order(o["id"])
            if not await self._wait_gone(symbol, {o["id"] for o in orders if o.get("group_id") in groups}):
                return {"ok": False, "error": "Alpaca no confirmo la cancelacion del resto de la entrada: se reintenta"}
            pos = await self._position(symbol)
            if pos is None:
                return {"ok": True, "note": "sin posicion"}
            qty = abs(dec(pos.get("qty")) or Decimal("0"))
            orders = await self._open_orders(symbol)
            if orders is None:
                return {"ok": False, "error": "Alpaca no dio las ordenes abiertas: se revisa de nuevo en unos segundos"}
            stops, targets = protection_orders(orders, symbol, side)
            if stops:
                return {"ok": True, "note": "ya tiene stop"}
            if known_target is None:
                known_target = self._known_target(symbol, side)
            reason = "la entrada se lleno a medias y Alpaca no activa su stop hasta llenarse toda: se cancelo el resto"
        if qty != qty.to_integral_value():
            await self._critical("STOP_MISSING", symbol, f"Posicion fraccionaria ({qty}) sin stop: el bot no la protege. Ponle un stop en Alpaca.")
            return {"ok": False, "error": "posicion fraccionaria"}
        stop = known_stop or self._known_stop(symbol, side)
        if stop is None:
            key = f"nostop:{symbol}:{side}"
            if key not in self._alerted:
                self._alerted.add(key)
                await self._critical("POSITION_WITHOUT_SL", symbol, (
                    f"Posicion {side} de {qty} {symbol} en Alpaca sin stop, y el bot no sabe donde ponerlo "
                    f"(no la abrio el). Ponle un stop."))
            return {"ok": False, "error": "sin un stop conocido"}
        stop = round_price(stop, ROUND_CEILING if side == "Buy" else ROUND_FLOOR)
        target = known_target if known_target is not None else (dec(targets[0].get("limit_price")) if targets else None)
        clock = await self.clock(max_age=15)
        market_open = bool(clock and clock["is_open"])
        last = await self._last_price(symbol)
        if last is not None and _crossed(side, stop, last):
            if market_open:
                closed = await self._close_locked(symbol)
                await self._critical("SL_CROSSED_CLOSED" if closed.get("closed") else "SL_FAILED", symbol, (
                    f"Sin stop ({reason or 'se perdio'}) y el precio ({fmt_price(last)}) ya paso {fmt_price(stop)}: "
                    + ("posicion cerrada a mercado." if closed.get("closed") else f"no se pudo cerrar ({closed.get('error')}). Cierrala en Alpaca.")))
                return {"ok": False, "closed": bool(closed.get("closed")), "error": "el precio ya paso el stop"}
            await self._alert_once(f"crossed:{symbol}:{side}", "SL_MISSING", symbol, (
                f"Sin stop y el precio ({fmt_price(last)}) ya paso {fmt_price(stop)}; el mercado esta cerrado: se cierra al abrir."))
            return {"ok": False, "closed": False, "error": "mercado cerrado"}
        if target is not None and ((side == "Buy" and target <= stop) or (side == "Sell" and target >= stop)):
            target = None
        if targets:
            for t in targets:
                await self.client.cancel_order(t["id"])
            await self._wait_gone(symbol, {t["id"] for t in targets})
        sent = await self._submit(self._exit_body(symbol, side, qty, stop, target))
        if sent["ok"]:
            self._last_stop[(symbol, side)] = float(stop)
            await self._critical("STOP_RESTORED", symbol, (
                f"La posicion estaba sin stop ({reason or 'se perdio'}): se le puso de nuevo en {fmt_price(stop)}"
                + (f" con su objetivo en {fmt_price(target)}" if target is not None else "") + "."), severity="WARNING")
            return {"ok": True, "placed": sent["order"], "stop": float(stop)}
        if market_open:
            closed = await self._close_locked(symbol)
            await self._critical("SL_FAILED_CLOSED" if closed.get("closed") else "SL_FAILED", symbol, (
                f"No se pudo poner el stop ({sent.get('error')}). "
                + ("La posicion se cerro a mercado." if closed.get("closed") else f"Tampoco se pudo cerrar ({closed.get('error')}): la posicion esta SIN PROTECCION. Cierrala en Alpaca.")))
            return {"ok": False, "closed": bool(closed.get("closed")), "error": sent.get("error")}
        await self._alert_once(f"slfail:{symbol}:{side}", "SL_FAILED", symbol, (
            f"No se pudo poner el stop ({sent.get('error')}) y el mercado esta cerrado: se reintenta cada minuto. "
            f"Revisa la posicion en Alpaca."))
        return {"ok": False, "closed": False, "error": sent.get("error")}

    async def check_protection(self, grace: float = 20.0) -> None:
        """Cada 10 s: una posicion sin stop por `grace` segundos recibe uno (una vez por minuto como mucho)."""
        if self.client is None or self.switching:
            return
        try:
            book, _ = await self.book()
        except StockOrderError:
            return
        now = time.time()
        open_keys = set()
        for p in book.position_list():
            key = f"{p['symbol']}:{p['side']}"
            open_keys.add(key)
            if p.get("stopLoss"):
                self._unprotected_since.pop(key, None)
                for prefix in ("nostop", "crossed", "slfail"):
                    self._alerted.discard(f"{prefix}:{p['symbol']}:{p['side']}")
                if p.get("stopQty") and p["stopQty"] + 1e-9 < p["size"] and f"partial:{key}" not in self._alerted:
                    self._alerted.add(f"partial:{key}")
                    await self._critical("STOP_PARTIAL", p["symbol"], (
                        f"El stop cubre {p['stopQty']:g} de {p['size']:g} acciones: revisa la posicion en Alpaca"), severity="WARNING")
                continue
            since = self._unprotected_since.setdefault(key, now)
            if now - since < grace or now - self._protect_tried.get(key, 0) < 60:
                continue
            lock = self.lock_for(p["symbol"])
            if lock.locked():
                continue  # una orden, un cierre o un cambio de stop en curso
            self._protect_tried[key] = now
            async with lock:
                if self.switching:
                    return
                await self._restore_stop(p["symbol"], reason="lo cancelaron o vencio")
        for key in list(self._unprotected_since):
            if key not in open_keys:
                self._unprotected_since.pop(key, None)

    # ------------------------------------------------------------------
    # Cerrar, mover el stop o el objetivo, cancelar
    # ------------------------------------------------------------------
    async def _close_locked(self, symbol: str) -> Dict[str, Any]:
        """Con el candado tomado: cancela las patas que quedan, espera que se vayan y cierra a mercado."""
        pos = await self._position(symbol)
        if pos is None:
            return {"closed": True, "note": "sin posicion"}
        clock = await self.clock(max_age=5)
        if not clock or not clock["is_open"]:
            return {"closed": False, "market_closed": True,
                    "error": "Mercado cerrado: una orden a mercado quedaria para la apertura. La posicion sigue con su stop"}
        side = self._side_of(pos)
        qty = abs(dec(pos.get("qty")) or Decimal("0"))
        closing = "sell" if side == "Buy" else "buy"
        orders = await self._open_orders(symbol)
        if orders is None:
            return {"closed": False, "error": "Alpaca no dio las ordenes abiertas: no se cerro nada"}
        exits = [o for o in orders if str(o.get("side") or "").lower().startswith(closing)]
        stops, targets = protection_orders(orders, symbol, side)
        old_stop = dec(stops[0].get("stop_price")) if stops else None
        old_target = dec(targets[0].get("limit_price")) if targets else None
        for o in exits:
            await self.client.cancel_order(o["id"])
        if exits and not await self._wait_gone(symbol, {o["id"] for o in exits}):
            return {"closed": False, "error": "Alpaca no confirmo la cancelacion del stop y el objetivo: no se cerro"}
        body = {"symbol": symbol, "qty": fmt_qty(qty), "side": closing, "type": "market", "time_in_force": "day",
                "client_order_id": self.client_order_id(symbol, None, "x")}
        sent = await self._submit(body)
        if sent["ok"]:
            filled = await self._wait_order(sent["order"]["id"], lambda x: x.get("status") in ("filled", "rejected", "canceled", "expired"),
                                            timeout=self.entry_poll_s)
            return {"closed": True, "order_id": sent["order"].get("id"), "filled": bool(filled and filled.get("status") == "filled"),
                    "order_status": (filled or sent["order"]).get("status")}
        # No salio: la posicion quedo sin sus patas. Se vuelven a poner
        stop = old_stop or self._known_stop(symbol, side)
        reprotected = False
        if stop is not None and not sent.get("unknown"):
            again = await self._submit(self._exit_body(symbol, side, qty, stop, old_target))
            reprotected = again["ok"]
        await self._critical("CLOSE_FAILED", symbol, (
            f"No se pudo cerrar ({sent.get('error')}). "
            + ("El stop se puso de nuevo." if reprotected else "La posicion puede estar SIN STOP: revisala en Alpaca.")))
        return {"closed": False, "error": sent.get("error"), "reprotected": reprotected}

    async def close_position(self, symbol: str, side: Optional[str] = None, reason: str = "a pedido") -> Dict[str, Any]:
        if self.client is None:
            raise StockOrderError(400, "NOT_CONFIGURED", "Alpaca no esta configurado: activa una cuenta de Alpaca")
        client = self.client
        async with self.lock_for(symbol):
            if self.switching or client is not self.client:
                raise StockOrderError(409, "REJECTED_ACCOUNT_SWITCH", "La cuenta de Alpaca esta cambiando: intentalo de nuevo")
            pos = await self._position(symbol)
            if pos is None or (side and self._side_of(pos) != side):
                raise StockOrderError(404, "NO_POSITION", f"No hay posicion{' ' + side if side else ''} abierta en {symbol}")
            result = await self._close_locked(symbol)
        if result.get("closed"):
            self._log("success", f"[ALPACA] {symbol} cerrada a mercado ({reason}, orden {result.get('order_id')})")
            await self._broadcast("stock_position_closed", {"symbol": symbol, "reason": reason, **result})
            if self.stream:
                asyncio.create_task(self.stream.snapshot())
        else:
            self._log("error", f"[ALPACA] No se pudo cerrar {symbol}: {result.get('error')}")
        return result

    async def _replace(self, order: Dict[str, Any], changes: Dict[str, Any]) -> Dict[str, Any]:
        """Reemplaza una pata (PATCH). Alpaca da otro id; se confirma que la nueva este viva."""
        if order.get("status") in NOT_REPLACEABLE:
            raise StockOrderError(409, "NOT_REPLACEABLE", f"La orden esta '{order.get('status')}': intentalo en unos segundos")
        r = await self.client.replace_order(order["id"], changes)
        if r["ok"] and isinstance(r.get("data"), dict):
            new = r["data"]
            done = await self._wait_order(new["id"], lambda x: x.get("status") in LIVE_STATUSES | {"rejected", "canceled"},
                                          timeout=3.0)
            if done and done.get("status") in LIVE_STATUSES:
                return {"ok": True, "order": done}
            return {"ok": False, "error": f"la orden nueva quedo en '{(done or new).get('status')}'"}
        if r.get("unknown"):
            old = await self._wait_order(order["id"], lambda x: x.get("status") == "replaced", timeout=3.0)
            if old and old.get("status") == "replaced" and old.get("replaced_by"):
                return {"ok": True, "order": {"id": old.get("replaced_by")}}
            return {"ok": False, "error": f"no se sabe si Alpaca hizo el cambio ({r.get('error')})"}
        return {"ok": False, "error": r.get("error") or "Alpaca rechazo el cambio"}

    async def move_protection(self, symbol: str, stop: Optional[Decimal] = None, target: Optional[Decimal] = None,
                              side: Optional[str] = None) -> Dict[str, Any]:
        """
        Mueve el stop o el objetivo de la posicion. El stop nunca se quita, solo se mueve; el objetivo se quita con 0.
        El stop de un long va bajo el precio y el objetivo encima (al reves en un corto). El stop se lleva al centavo
        hacia el precio (menos riesgo) y el objetivo al mas cercano.
        """
        if stop is None and target is None:
            raise StockOrderError(400, "BAD_REQUEST", "falta stop_loss o take_profit")
        if stop is not None and stop <= 0:
            raise StockOrderError(400, "BAD_REQUEST", "El stop no se quita: solo se mueve")
        if target is not None and target < 0:
            raise StockOrderError(400, "BAD_REQUEST", "take_profit invalido")
        if self.client is None:
            raise StockOrderError(400, "NOT_CONFIGURED", "Alpaca no esta configurado: activa una cuenta de Alpaca")
        client = self.client
        async with self.lock_for(symbol):
            if self.switching or client is not self.client:
                raise StockOrderError(409, "REJECTED_ACCOUNT_SWITCH", "La cuenta de Alpaca esta cambiando: intentalo de nuevo")
            pos = await self._position(symbol)
            if pos is None or (side and self._side_of(pos) != side):
                raise StockOrderError(404, "NO_POSITION", f"No hay posicion{' ' + side if side else ''} abierta en {symbol}")
            pside = self._side_of(pos)
            long = pside == "Buy"
            qty = abs(dec(pos.get("qty")) or Decimal("0"))
            last = await self._last_price(symbol)
            if last is None:
                raise StockOrderError(503, "ALPACA_DOWN", "Alpaca no dio el precio actual: intentalo de nuevo")
            orders = await self._open_orders(symbol)
            if orders is None:
                raise StockOrderError(502, "ALPACA_DOWN", "Alpaca no dio las ordenes abiertas")
            stops, targets = protection_orders(orders, symbol, pside)
            new_stop = new_target = None
            if stop is not None:
                new_stop = round_price(stop, ROUND_CEILING if long else ROUND_FLOOR)
                if (long and new_stop >= last) or (not long and new_stop <= last):
                    raise StockOrderError(400, "BAD_REQUEST", (
                        f"El stop de un {'long' if long else 'corto'} va {'por debajo' if long else 'por encima'} del precio actual ({fmt_price(last)})"))
            if target is not None and target > 0:
                new_target = round_price(target, ROUND_HALF_UP)
                if (long and new_target <= last) or (not long and new_target >= last):
                    raise StockOrderError(400, "BAD_REQUEST", (
                        f"El objetivo de un {'long' if long else 'corto'} va {'por encima' if long else 'por debajo'} del precio actual ({fmt_price(last)})"))
            cur_stop = dec(stops[0].get("stop_price")) if stops else None
            cur_target = dec(targets[0].get("limit_price")) if targets else None
            want_stop = new_stop if new_stop is not None else cur_stop
            if target is None:
                want_target = cur_target
            else:
                want_target = None if target == 0 else new_target
            if want_stop is None:
                raise StockOrderError(400, "BAD_REQUEST", "Esta posicion no tiene stop: ponle uno primero (stop_loss)")
            same_shape = bool(stops) and bool(targets) == (want_target is not None)
            if same_shape:
                if new_stop is not None and new_stop != cur_stop:
                    r = await self._replace(stops[0], {"stop_price": fmt_price(new_stop)})
                    if not r["ok"]:
                        raise StockOrderError(502, "REPLACE_FAILED", f"Alpaca no movio el stop: {r['error']}")
                if want_target is not None and want_target != cur_target:
                    r = await self._replace(targets[0], {"limit_price": fmt_price(want_target)})
                    if not r["ok"]:
                        raise StockOrderError(502, "REPLACE_FAILED", f"Alpaca no movio el objetivo: {r['error']}")
            else:
                # Otra estructura (poner o quitar el objetivo, o poner el stop que falta): cancelar una pata cancela
                # su grupo, asi que se cancelan las salidas y se ponen las nuevas
                exits = stops + targets
                for o in exits:
                    await self.client.cancel_order(o["id"])
                if exits and not await self._wait_gone(symbol, {o["id"] for o in exits}):
                    raise StockOrderError(502, "CANCEL_FAILED", "Alpaca no confirmo la cancelacion de las salidas: nada cambio")
                sent = await self._submit(self._exit_body(symbol, pside, qty, want_stop, want_target))
                if not sent["ok"]:
                    # Se vuelve a lo que habia; si tampoco se puede, la proteccion se encarga (cierra si hace falta)
                    back = None
                    if cur_stop is not None:
                        back = await self._submit(self._exit_body(symbol, pside, qty, cur_stop, cur_target))
                    if not back or not back["ok"]:
                        prot = await self._restore_stop(symbol, known_stop=cur_stop or want_stop, known_target=None,
                                                        reason="un cambio de stop/objetivo fallo")
                        raise StockOrderError(502, "REPLACE_FAILED", (
                            f"Alpaca no acepto el cambio ({sent.get('error')}); "
                            + ("el stop se puso de nuevo." if prot.get("ok") else "revisa la posicion en Alpaca.")))
                    raise StockOrderError(502, "REPLACE_FAILED", f"Alpaca no acepto el cambio ({sent.get('error')}): queda lo de antes")
            self._last_stop[(symbol, pside)] = float(want_stop)
        changes = [f"SL {fmt_price(new_stop)}" if new_stop is not None else "",
                   ("TP quitado" if target == 0 else f"TP {fmt_price(new_target)}") if target is not None else ""]
        self._log("success", f"[ALPACA] {symbol} {pside}: {', '.join(c for c in changes if c)}")
        if self.stream:
            asyncio.create_task(self.stream.snapshot())
        return {"success": True, "symbol": symbol, "side": pside,
                "stop_loss": float(want_stop), "take_profit": float(want_target) if want_target is not None else None}

    async def cancel_entry(self, symbol: str, order_id: str) -> Dict[str, Any]:
        """Cancela una orden de ENTRADA pendiente (con un bracket, todo el grupo). El stop y el objetivo de una posicion no."""
        if self.client is None:
            raise StockOrderError(400, "NOT_CONFIGURED", "Alpaca no esta configurado: activa una cuenta de Alpaca")
        client = self.client
        async with self.lock_for(symbol):
            if self.switching or client is not self.client:
                raise StockOrderError(409, "REJECTED_ACCOUNT_SWITCH", "La cuenta de Alpaca esta cambiando: intentalo de nuevo")
            orders = await self._open_orders(symbol)
            if orders is None:
                raise StockOrderError(502, "ALPACA_DOWN", "Alpaca no respondio: no se pudo revisar la orden")
            order = next((o for o in orders if o.get("id") == order_id), None)
            if order is None:
                raise StockOrderError(404, "NOT_FOUND", "Esa orden ya no esta abierta")
            pos = await self._position(symbol)
            if order_role(order, self._side_of(pos) if pos else None) != "entry":
                raise StockOrderError(400, "NOT_AN_ENTRY", "Esa orden es el stop o el objetivo: muevela desde la posicion")
            r = await self.client.cancel_order(order_id)
            if not r["ok"]:
                again = await self._open_orders(symbol)
                if again is None or any(o.get("id") == order_id for o in again):
                    raise StockOrderError(502, "CANCEL_FAILED", f"Alpaca no cancelo la orden: {r.get('error')}")
        self._log("success", f"[ALPACA] {symbol}: orden {order_id} cancelada a pedido")
        if self.stream:
            asyncio.create_task(self.stream.snapshot())
        return {"success": True, "symbol": symbol, "orderId": order_id}

    # ------------------------------------------------------------------
    # Cerrar antes del cierre
    # ------------------------------------------------------------------
    async def eod_tick(self) -> int:
        """Cada 15 s: con la sesion por terminar, cierra las posiciones cuyo ticket lo pide (una vez por trade)."""
        if self.client is None or self.switching:
            return 0
        clock = await self.clock(max_age=60)
        if not clock or not clock["is_open"] or not clock.get("next_close_ms"):
            return 0
        left_s = (clock["next_close_ms"] - self.now()) / 1000.0
        if left_s <= 0 or left_s > 120 * 60:
            return 0
        try:
            book, _ = await self.book()
        except StockOrderError:
            return 0
        closed = 0
        account_id = (self.account or {}).get("id")
        session = clock["next_close_ms"]
        # Una entrada pendiente de un ticket que se cierra antes del cierre ya no debe abrir: se cancela
        for o in book.order_list():
            if not o.get("entry"):
                continue
            eod = (self.journal.meta_for(account_id, o.get("orderId")) or {}).get("eod") or {}
            key = f"entry:{o.get('orderId')}"
            if (not eod.get("enabled") or key in self._eod_done
                    or left_s > int(eod.get("minutes") or self.settings["eod_minutes"]) * 60):
                continue
            self._eod_done.add(key)
            try:
                await self.cancel_entry(o["symbol"], o["orderId"])
                self._log("warning", f"[ALPACA] {o['symbol']}: entrada pendiente cancelada antes del cierre (su ticket)")
            except StockOrderError as e:
                self._log("warning", f"[ALPACA] {o['symbol']}: no se pudo cancelar la entrada antes del cierre: {e.message}")
        synced = False
        for p in book.position_list():
            trade = self.journal.open_trade(account_id, p["symbol"])
            if (not trade or trade.get("side") != p["side"]) and not synced:
                synced = True  # una ejecucion que no llego por el WebSocket: se piden las de la cuenta
                await self.sync_fills()
                trade = self.journal.open_trade(account_id, p["symbol"])
            ref = None
            eod = {}
            if trade and trade.get("side") == p["side"]:
                eod, ref = trade.get("eod") or {}, trade["trade_id"]
            if not eod:
                meta = self.journal.latest_meta(account_id, p["symbol"], since=now_ms() - 12 * 3600 * 1000)
                if meta and meta.get("side") == p["side"]:
                    eod, ref = meta.get("eod") or {}, meta.get("order_id")
            if not eod.get("enabled"):
                continue
            minutes = int(eod.get("minutes") or self.settings["eod_minutes"])
            key = f"{account_id}:{p['symbol']}:{ref}:{session}"
            if left_s > minutes * 60 or key in self._eod_done:
                continue
            self._eod_done.add(key)
            try:
                result = await self.close_position(p["symbol"], reason=f"cerrar antes del cierre ({minutes} min)")
            except StockOrderError as e:
                result = {"closed": False, "error": e.message}
            if result.get("closed"):
                closed += 1
                await self._critical("EOD_CLOSED", p["symbol"], (
                    f"Cerrada {minutes} min antes del cierre, como pedia su ticket"), severity="WARNING")
            else:
                await self._critical("EOD_CLOSE_FAILED", p["symbol"], (
                    f"No se pudo cerrar antes del cierre: {result.get('error')}. Revisa la posicion en Alpaca"))
        return closed

    # ------------------------------------------------------------------
    # Estado
    # ------------------------------------------------------------------
    def status(self) -> Dict[str, Any]:
        stream = self.stream
        clock = self._clock
        return {
            "broker": ALPACA,
            "configured": self.client is not None,
            "account": self.account,
            "mode": (self.account or {}).get("mode"),
            "base_url": getattr(self.client, "base_url", None),
            "switching": self.switching,
            "stream": stream.status() if stream else {"enabled": self.stream_enabled, "running": False},
            "clock": {k: clock.get(k) for k in ("is_open", "next_close_ms", "next_open_ms")} if clock else None,
            "allowed_origins": dict(self.allowed_origins),
            "daily_risk": self.risk.public(),
        }
