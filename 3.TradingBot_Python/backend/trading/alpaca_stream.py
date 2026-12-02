"""
alpaca_stream.py - La cuenta de Alpaca en tiempo real (30/11/2026, fase 8 del plan de acciones de la suite).

- WebSocket trade_updates (paper: wss://paper-api.alpaca.markets/stream; live: wss://api.alpaca.markets/stream):
  cada orden nueva, llena, cancelada o reemplazada y cada ejecucion. Autenticacion {"action": "auth", "key", "secret"}
  y escucha {"action": "listen", "data": {"streams": ["trade_updates"]}}. Los mensajes llegan en marcos binarios
  (JSON en bytes).
- Alpaca no tiene un stream de posiciones: una foto por REST (posiciones y ordenes abiertas, cada pata por separado)
  cada pocos segundos, y otra enseguida tras cada ejecucion. Lo que el WebSocket cambio despues de pedir la foto manda
  sobre ella: una foto vieja no revive una orden cancelada.
- Solo lee: nunca envia ordenes.
- Reconecta solo (5 a 60 s; 5 minutos si Alpaca rechaza las claves). Los pings son los del protocolo (cada 20 s):
  trade_updates calla cuando no pasa nada.
- Al conectar (y al reconectar) avisa on_resync: el bot pide las ejecuciones que no vio (actividades FILL).
"""
import asyncio
import json
import logging
import time
from collections import deque
from typing import Any, Awaitable, Callable, Dict, Iterable, List, Optional, Tuple

from .alpaca_client import LIVE_STATUSES, STOP_TYPES, num, parse_time_ms, side_name, superseded_ids

logger = logging.getLogger("alpaca_stream")


def _connect():
    try:
        from websockets.asyncio.client import connect  # websockets >= 13
    except ImportError:  # pragma: no cover - version vieja
        from websockets import connect
    return connect


def _price(value) -> Optional[float]:
    f = num(value)
    return f if f and f > 0 else None


def order_type(o: Dict[str, Any]) -> str:
    return str(o.get("type") or o.get("order_type") or "").lower()


def order_role(o: Dict[str, Any], position_side: Optional[str] = None) -> str:
    """
    Que es una orden: "entry" (abre), "stop_loss", "take_profit" o "exit" (cierra a mercado). Primero lo que dice
    Alpaca (group_role de un bracket o una OCO, o position_intent); si no dice nada, por el lado de la posicion abierta.
    """
    role = o.get("group_role")
    if role in ("entry", "take_profit", "stop_loss"):
        return role
    intent = str(o.get("position_intent") or "").lower()
    if intent.endswith("_to_close"):
        closing = True
    elif intent.endswith("_to_open"):
        closing = False
    else:
        closing = bool(position_side) and side_name(o.get("side")) != position_side
    if not closing:
        return "entry"
    typ = order_type(o)
    if typ in STOP_TYPES:
        return "stop_loss"
    if typ == "limit":
        return "take_profit"
    return "exit"


def order_record(o: Dict[str, Any], position_side: Optional[str] = None) -> Dict[str, Any]:
    """Una orden de Alpaca con los nombres que ya usa el bot con Bybit (y su papel: entrada, stop u objetivo)."""
    role = order_role(o, position_side)
    rec = {
        "broker": "alpaca",
        "orderId": o.get("id"),
        "orderLinkId": o.get("client_order_id"),
        "symbol": o.get("symbol"),
        "side": side_name(o.get("side")),
        "orderType": order_type(o).capitalize(),
        "orderStatus": o.get("status"),
        "price": _price(o.get("limit_price")),
        "triggerPrice": _price(o.get("stop_price")),
        "qty": num(o.get("qty")),
        "filledQty": num(o.get("filled_qty")),
        "avgPrice": _price(o.get("filled_avg_price")),
        "timeInForce": o.get("time_in_force"),
        "orderClass": o.get("order_class") or "simple",
        "groupId": o.get("group_id"),
        "role": role,
        "entry": role == "entry",
        "createdTime": parse_time_ms(o.get("created_at")),
        "updatedTime": parse_time_ms(o.get("updated_at")),
    }
    for leg in o.get("legs") or []:
        leg_role = order_role(leg)
        if leg_role == "stop_loss":
            rec["stopLoss"] = _price(leg.get("stop_price"))
        elif leg_role == "take_profit":
            rec["takeProfit"] = _price(leg.get("limit_price"))
    return rec


def pending_entry_groups(orders: Iterable[Dict[str, Any]], symbol: Optional[str] = None) -> set:
    """Grupos (bracket) cuya entrada sigue viva: nueva o llena a medias."""
    return {o.get("group_id") for o in orders if o.get("group_id") and o.get("group_role") == "entry"
            and o.get("status") in LIVE_STATUSES and (not symbol or o.get("symbol") == symbol)}


def protection_orders(orders: Iterable[Dict[str, Any]], symbol: str, position_side: str) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Las ordenes vivas que cierran la posicion: (stops, objetivos). Una pata 'held' protege (Alpaca guarda el stop de
    una OCO o de un bracket lleno hasta que se dispara), salvo la de un bracket cuya entrada sigue viva: Alpaca no
    activa sus patas hasta que la entrada se llena entera, asi que lo ya lleno de una entrada a medias NO tiene stop.
    """
    orders = list(orders)
    closing = "sell" if position_side == "Buy" else "buy"
    pending = pending_entry_groups(orders, symbol)
    live = [o for o in orders if o.get("symbol") == symbol and o.get("status") in LIVE_STATUSES
            and str(o.get("side") or "").lower().startswith(closing) and o.get("group_id") not in pending]
    stops = [o for o in live if order_type(o) in STOP_TYPES]
    targets = [o for o in live if order_type(o) == "limit"]
    return stops, targets


def position_record(p: Dict[str, Any], orders: Iterable[Dict[str, Any]] = ()) -> Dict[str, Any]:
    """Una posicion de Alpaca con los nombres de /api/positions del bot. Su stop y su objetivo salen de sus ordenes."""
    qty = abs(num(p.get("qty")) or 0.0)
    side = "Sell" if str(p.get("side") or "").lower() == "short" else "Buy"
    stops, targets = protection_orders(orders, p.get("symbol"), side)
    rec = {
        "broker": "alpaca",
        "symbol": p.get("symbol"),
        "side": side,
        "size": qty,
        "sizeRaw": str(p.get("qty") or "0").lstrip("-"),
        "qtyAvailable": abs(num(p.get("qty_available")) or 0.0) if p.get("qty_available") is not None else None,
        "entryPrice": p.get("avg_entry_price"),
        "markPrice": p.get("current_price"),
        "unrealizedPnl": p.get("unrealized_pl"),
        "unrealizedPnlPct": num(p.get("unrealized_plpc")),
        "positionValue": p.get("market_value"),
        "lastdayPrice": p.get("lastday_price"),
        "leverage": None,
        "liqPrice": None,
        "stopLoss": _price(stops[0].get("stop_price")) if stops else None,
        "takeProfit": _price(targets[0].get("limit_price")) if targets else None,
        "stopOrderId": stops[0].get("id") if stops else None,
        "takeProfitOrderId": targets[0].get("id") if targets else None,
        "stopQty": sum(num(o.get("qty")) or 0 for o in stops) if stops else 0.0,
    }
    return rec


def execution_record(data: Dict[str, Any]) -> Dict[str, Any]:
    order = data.get("order") or {}
    return {
        "broker": "alpaca",
        "event": data.get("event"),
        "execId": data.get("execution_id"),
        "orderId": order.get("id"),
        "orderLinkId": order.get("client_order_id"),
        "symbol": order.get("symbol"),
        "side": side_name(order.get("side")),
        "sideRaw": str(order.get("side") or "").lower(),
        "price": num(data.get("price")),
        "priceRaw": data.get("price"),
        "qty": num(data.get("qty")),
        "qtyRaw": data.get("qty"),
        "cumQty": order.get("filled_qty"),
        "positionQty": num(data.get("position_qty")),
        "orderType": order_type(order),
        "role": order_role(order),
        "execTime": parse_time_ms(data.get("timestamp")),
    }


class AuthRejected(RuntimeError):
    """Alpaca rechazo las claves: no tiene sentido reintentar seguido."""


class AlpacaStream:
    def __init__(self, client, on_event: Optional[Callable[[str, Any], Awaitable[Any]]] = None,
                 on_fill: Optional[Callable[[Dict[str, Any]], Awaitable[Any]]] = None,
                 on_resync: Optional[Callable[[], Awaitable[Any]]] = None,
                 ws_url: Optional[str] = None, ws_enabled: bool = True,
                 snapshot_every: float = 4.0, fallback_every: float = 4.0):
        self.client = client
        self.ws_url = ws_url or getattr(client, "stream_url", None)
        self.ws_enabled = ws_enabled
        self.on_event = on_event
        self.on_fill = on_fill
        self.on_resync = on_resync
        self.snapshot_every = snapshot_every
        # Las patas 'held' salen solo con status=all: cada foto pide desde la orden viva mas vieja que ya conoce, y
        # cada `full_scan_every` segundos los 95 dias enteros (por si aparecio una salida vieja que no conocia)
        self.full_scan_every = 300.0
        self._full_scan_at = 0.0
        self.fallback_every = fallback_every
        self.positions: Dict[str, Dict[str, Any]] = {}   # simbolo -> posicion de Alpaca (tal cual)
        self.orders: Dict[str, Dict[str, Any]] = {}      # id -> orden viva de Alpaca (tal cual, cada pata aparte)
        self.executions: deque = deque(maxlen=500)
        self._exec_ids: deque = deque(maxlen=2000)
        self._touched: Dict[str, float] = {}
        self.connected = False
        self.ready = False
        self.last_message_at: Optional[float] = None
        self.last_snapshot_at: Optional[float] = None
        self.last_error: Optional[str] = None
        self.reconnects = 0
        self._want_snapshot = False
        self._task: Optional[asyncio.Task] = None
        self._stopped = False
        self._snapshot_lock = asyncio.Lock()

    # ---------- ciclo ----------
    def start(self) -> None:
        if self._task is None:
            self._task = asyncio.get_running_loop().create_task(self._run())

    async def stop(self) -> None:
        self._stopped = True
        task, self._task = self._task, None
        if task:
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass
        self.connected = False

    async def _resync(self) -> None:
        if self.on_resync:
            try:
                await self.on_resync()
            except Exception as e:
                logger.warning(f"[ALPACA STREAM] No se pudieron poner al dia las ejecuciones: {e}")

    async def _run(self) -> None:
        backoff = 5.0
        await self.snapshot()
        await self._resync()
        while not self._stopped:
            wait = backoff
            if self.ws_enabled and self.ws_url:
                try:
                    await self._listen()
                    backoff = 5.0
                except asyncio.CancelledError:
                    raise
                except AuthRejected as e:
                    self.last_error = str(e)
                    wait = 300.0
                    logger.warning(f"[ALPACA STREAM] {e}: se reintenta en 5 minutos")
                except Exception as e:
                    self.last_error = f"{type(e).__name__}: {e}"
                    logger.warning(f"[ALPACA STREAM] trade_updates sin conexion: {self.last_error}")
                self.connected = False
                if self._stopped:
                    break
                self.reconnects += 1
            # Sin WebSocket la foto por REST sigue cada pocos segundos
            deadline = time.monotonic() + wait
            while not self._stopped and time.monotonic() < deadline:
                await asyncio.sleep(max(0.05, min(self.fallback_every, deadline - time.monotonic())))
                await self.snapshot()
            backoff = min(backoff * 2, 60.0)

    async def _listen(self) -> None:
        connect = _connect()
        async with connect(self.ws_url, ping_interval=20, ping_timeout=20, open_timeout=10, close_timeout=2) as ws:
            await ws.send(json.dumps({"action": "auth", "key": self.client.api_key, "secret": self.client.api_secret}))
            status = None
            for _ in range(3):
                msg = self._decode(await asyncio.wait_for(ws.recv(), 10))
                if msg.get("stream") == "authorization":
                    status = (msg.get("data") or {}).get("status")
                    break
            if status != "authorized":
                raise AuthRejected(f"Alpaca rechazo la autenticacion de trade_updates ({status or 'sin respuesta'})")
            await ws.send(json.dumps({"action": "listen", "data": {"streams": ["trade_updates"]}}))
            for _ in range(3):
                msg = self._decode(await asyncio.wait_for(ws.recv(), 10))
                if msg.get("stream") == "listening":
                    if "trade_updates" not in ((msg.get("data") or {}).get("streams") or []):
                        raise RuntimeError("Alpaca no acepto escuchar trade_updates")
                    break
            self.connected = True
            self.last_error = None
            self.last_message_at = time.time()
            logger.info(f"[ALPACA STREAM] trade_updates conectado ({self.ws_url})")
            await self.snapshot()   # lo que paso entre la foto anterior y la suscripcion
            await self._resync()
            last_snap = time.monotonic()
            while not self._stopped:
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=1.0)
                except asyncio.TimeoutError:
                    raw = None
                if raw is not None:
                    self.last_message_at = time.time()
                    try:
                        await self.handle(self._decode(raw))
                    except Exception as e:  # un mensaje raro no corta la conexion
                        logger.warning(f"[ALPACA STREAM] Mensaje que no se pudo leer: {e}")
                now = time.monotonic()
                if self._want_snapshot or now - last_snap >= self.snapshot_every:
                    self._want_snapshot = False
                    await self.snapshot()
                    last_snap = now

    @staticmethod
    def _decode(raw: Any) -> Dict[str, Any]:
        if isinstance(raw, (bytes, bytearray)):
            raw = raw.decode("utf-8")
        msg = json.loads(raw)
        return msg if isinstance(msg, dict) else {}

    # ---------- mensajes ----------
    def _put_order(self, o: Dict[str, Any]) -> None:
        order_id = o.get("id")
        if not order_id:
            return
        self._touched["o:" + order_id] = time.monotonic()
        if o.get("status") in LIVE_STATUSES:
            self.orders[order_id] = {k: v for k, v in o.items() if k != "legs"}
        else:
            self.orders.pop(order_id, None)
        for leg in o.get("legs") or []:
            if isinstance(leg, dict):
                self._put_order(leg)

    async def handle(self, msg: Dict[str, Any]) -> None:
        if msg.get("stream") != "trade_updates":
            return
        data = msg.get("data") or {}
        order = data.get("order") or {}
        event = data.get("event")
        if isinstance(order, dict) and order.get("id"):
            self._put_order(order)
            await self._emit("stock_order_update", {"event": event, "order": order_record(order)})
        if event in ("fill", "partial_fill"):
            exec_id = data.get("execution_id")
            if exec_id and exec_id in self._exec_ids:
                return
            if exec_id:
                self._exec_ids.append(exec_id)
            record = execution_record(data)
            self.executions.append(record)
            self._want_snapshot = True  # la posicion cambio: la foto enseguida
            await self._emit("stock_execution", [record])
            if self.on_fill:
                try:
                    await self.on_fill(record)
                except Exception as e:
                    logger.warning(f"[ALPACA STREAM] No se pudo anotar la ejecucion: {e}")

    async def _emit(self, kind: str, data: Any) -> None:
        if self.on_event:
            try:
                await self.on_event(kind, data)
            except Exception as e:
                logger.warning(f"[ALPACA STREAM] No se pudo avisar {kind}: {e}")

    # ---------- foto por REST ----------
    def _merge(self, snap: Dict[str, Any], current: Dict[str, Any], prefix: str, started: float) -> Dict[str, Any]:
        merged = {}
        for key in set(snap) | set(current):
            if self._touched.get(prefix + key, 0) > started:
                if key in current:
                    merged[key] = current[key]
            elif key in snap:
                merged[key] = snap[key]
        return merged

    async def snapshot(self) -> bool:
        async with self._snapshot_lock:
            started = time.monotonic()
            try:
                pos = await self.client.get_positions()
                orders = await self.client.list_orders(status="open", nested=False, limit=500)
                recent = {"ok": True, "data": []}
                if pos.get("ok") and orders.get("ok"):
                    # status=open no trae las patas 'held' (el stop de un bracket lleno o de una OCO, visto en paper
                    # el 30/11/2026): se piden las recientes de las acciones con posicion u orden abierta
                    symbols = {p.get("symbol") for p in (pos.get("data") or []) if isinstance(p, dict)}
                    symbols |= {o.get("symbol") for o in (orders.get("data") or []) if isinstance(o, dict)}
                    symbols.discard(None)
                    if symbols:
                        since = None
                        full_due = not self.ready or time.monotonic() - self._full_scan_at >= self.full_scan_every
                        if not full_due:
                            known = [o for o in list(self.orders.values()) + list(orders.get("data") or [])
                                     if isinstance(o, dict) and o.get("symbol") in symbols]
                            stamps = [parse_time_ms(o.get("submitted_at") or o.get("created_at")) for o in known]
                            stamps = [s for s in stamps if s]
                            since = min(stamps) - 60000 if stamps else None
                        recent = await self.client.list_recent_orders(sorted(symbols), max_pages=4, since_ms=since)
                        if since is None and recent.get("ok"):
                            self._full_scan_at = time.monotonic()
            except Exception as e:
                self.last_error = f"foto por REST: {type(e).__name__}: {e}"
                return False
            if not pos.get("ok") or not orders.get("ok") or not recent.get("ok"):
                bad = pos if not pos.get("ok") else (orders if not orders.get("ok") else recent)
                self.last_error = f"foto por REST: {bad.get('error')} (HTTP {bad.get('status')})"
                return False
            snap_pos = {p["symbol"]: p for p in (pos.get("data") or []) if isinstance(p, dict) and p.get("symbol")
                        and abs(num(p.get("qty")) or 0) > 0}
            rows = {o["id"]: o for o in (orders.get("data") or []) if isinstance(o, dict) and o.get("id")}
            rows.update({o["id"]: o for o in (recent.get("data") or [])})  # la segunda lectura es la mas nueva
            gone = superseded_ids(list(rows.values()))  # el listado puede tardar en dar 'replaced' a la vieja
            snap_orders = {oid: {k: v for k, v in o.items() if k != "legs"} for oid, o in rows.items()
                           if o.get("status") in LIVE_STATUSES and oid not in gone}
            new_orders = self._merge(snap_orders, self.orders, "o:", started)
            pos_changed = snap_pos != self.positions
            orders_changed = new_orders != self.orders
            self.positions, self.orders = snap_pos, new_orders
            self.ready = True
            self.last_snapshot_at = time.time()
            cutoff = time.monotonic() - 600
            self._touched = {k: t for k, t in self._touched.items() if t > cutoff}
        if pos_changed or orders_changed:
            await self._emit("stock_position_update", self.position_list())
        if orders_changed:
            await self._emit("stock_open_orders", self.order_list())
        return True

    # ---------- lectura ----------
    def fresh(self, max_age: float = 15.0) -> bool:
        return self.ready and self.last_snapshot_at is not None and time.time() - self.last_snapshot_at < max_age

    def position_side(self, symbol: str) -> Optional[str]:
        p = self.positions.get(symbol)
        if not p:
            return None
        return "Sell" if str(p.get("side") or "").lower() == "short" else "Buy"

    def position_list(self, symbol: Optional[str] = None) -> List[Dict[str, Any]]:
        orders = list(self.orders.values())
        return [position_record(p, orders) for s, p in sorted(self.positions.items()) if not symbol or s == symbol]

    def order_list(self, symbol: Optional[str] = None) -> List[Dict[str, Any]]:
        return [order_record(o, self.position_side(o.get("symbol"))) for o in self.orders.values()
                if not symbol or o.get("symbol") == symbol]

    def status(self) -> Dict[str, Any]:
        return {
            "connected": self.connected,
            "ready": self.ready,
            "ws_enabled": self.ws_enabled,
            "url": self.ws_url,
            "last_message_at": self.last_message_at,
            "last_snapshot_at": self.last_snapshot_at,
            "last_error": self.last_error,
            "reconnects": self.reconnects,
            "positions": len(self.positions),
            "orders": len(self.orders),
            "executions": len(self.executions),
        }
