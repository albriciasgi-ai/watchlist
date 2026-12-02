"""
alpaca_client.py - Cliente REST de Alpaca para el bot (30/11/2026, fase 8 del plan de acciones de la suite).

Trading API v2 (cuenta, reloj, activos, ordenes, posiciones y actividades) y la foto de una accion de la API de datos.
- Paper (https://paper-api.alpaca.markets) o Live (https://api.alpaca.markets), segun la cuenta. Datos:
  https://data.alpaca.markets, sin `feed`: Alpaca da el SIP con la suscripcion de pago y el IEX sin ella.
- Claves en los encabezados APCA-API-KEY-ID y APCA-API-SECRET-KEY. Nunca van al registro.
- Una orden (POST /v2/orders) y un reemplazo (PATCH /v2/orders/{id}) nunca se reenvian a ciegas: si la respuesta se
  pierde, el resultado queda "desconocido" (unknown) y quien llama busca la orden por su client_order_id. Una lectura
  que no llego a salir (sin conexion), un 429 (Alpaca no la proceso) o un 5xx en una lectura si se reintentan.
- Pruebas: DEFAULT_TRANSPORT (un httpx.MockTransport) reemplaza a la red, asi nunca se llama a Alpaca.
"""
import asyncio
import logging
import re
from datetime import datetime, timezone
from decimal import ROUND_CEILING, ROUND_FLOOR, ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any, Dict, List, Optional

import httpx

logger = logging.getLogger("alpaca_client")

TRADING_URLS = {"paper": "https://paper-api.alpaca.markets", "live": "https://api.alpaca.markets"}
DATA_URL = "https://data.alpaca.markets"
STREAM_URLS = {"paper": "wss://paper-api.alpaca.markets/stream", "live": "wss://api.alpaca.markets/stream"}

# Solo para pruebas: un httpx.MockTransport que reemplaza a la red (asi nunca se llama a Alpaca)
DEFAULT_TRANSPORT: Optional[httpx.AsyncBaseTransport] = None

# Estados de una orden que sigue viva (protege, o puede llenarse). "held": las patas de un bracket antes de llenarse
# la entrada (y el stop de una OCO, que Alpaca guarda hasta que se dispara)
LIVE_STATUSES = {"new", "accepted", "pending_new", "partially_filled", "held", "pending_replace",
                 "accepted_for_bidding", "calculated"}
# Alpaca no reemplaza una orden en estos estados
NOT_REPLACEABLE = {"accepted", "pending_new", "pending_cancel", "pending_replace"}
STOP_TYPES = {"stop", "stop_limit", "trailing_stop"}


# ---------------------------------------------------------------------------
# Utilidades compartidas (cliente, cuenta en vivo, journal y ordenes)
# ---------------------------------------------------------------------------

_FRACTION_RE = re.compile(r"(\.\d{1,6})\d*")


def parse_time_ms(value: Any) -> Optional[int]:
    """Hora de Alpaca (ISO 8601 con Z u offset, hasta nanosegundos) en milisegundos UTC. None si no se lee."""
    if value in (None, ""):
        return None
    if isinstance(value, (int, float)):
        return int(value)
    text = str(value).strip().replace("Z", "+00:00")
    text = _FRACTION_RE.sub(lambda m: m.group(1), text, count=1)
    try:
        when = datetime.fromisoformat(text)
    except ValueError:
        return None
    if when.tzinfo is None:
        when = when.replace(tzinfo=timezone.utc)
    return int(when.timestamp() * 1000)


def superseded_ids(orders: List[Dict[str, Any]]) -> set:
    """
    Ordenes ya reemplazadas por otra viva de la misma lista (su 'replaces'). Visto en paper el 30/11/2026: justo
    despues de un PATCH, el listado de Alpaca todavia daba la vieja como 'held' junto a la nueva, aunque ya estaba
    'replaced' (replaced_at igual al created_at de la nueva). Solo cuenta un reemplazo vivo: si el nuevo se rechaza,
    la vieja sigue.
    """
    return {o.get("replaces") for o in orders if isinstance(o, dict) and o.get("replaces")
            and o.get("status") in LIVE_STATUSES}


def iso_utc(ms: int) -> str:
    return datetime.fromtimestamp(ms / 1000.0, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def dec(value: Any) -> Optional[Decimal]:
    try:
        if value in (None, ""):
            return None
        d = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None
    return d if d.is_finite() else None


def num(value: Any) -> Optional[float]:
    d = dec(value)
    return float(d) if d is not None else None


def tick_for(price: Decimal) -> Decimal:
    """Variacion minima de precio de una accion: centavos desde 1 USD; debajo, 4 decimales (Alpaca rechaza el resto)."""
    return Decimal("0.01") if price >= 1 else Decimal("0.0001")


def round_price(price: Decimal, rounding) -> Decimal:
    tick = tick_for(price)
    return (price / tick).to_integral_value(rounding=rounding) * tick


def fmt_price(price: Decimal) -> str:
    tick = tick_for(price)
    return format(price.quantize(tick), "f")


def fmt_qty(qty: Decimal) -> str:
    return format(qty.normalize(), "f") if qty != qty.to_integral_value() else str(int(qty))


def side_name(alpaca_side: Any) -> str:
    """'buy' -> 'Buy'; 'sell' y 'sell_short' -> 'Sell' (los lados del bot)."""
    return "Buy" if str(alpaca_side or "").lower() == "buy" else "Sell"


def alpaca_side(side: str) -> str:
    return "buy" if side == "Buy" else "sell"


ROUND = {"floor": ROUND_FLOOR, "ceiling": ROUND_CEILING, "half_up": ROUND_HALF_UP}


# ---------------------------------------------------------------------------
# Cliente
# ---------------------------------------------------------------------------

class AlpacaClient:
    def __init__(self, api_key: str, api_secret: str, mode: str = "paper",
                 transport: Optional[httpx.AsyncBaseTransport] = None):
        self.api_key = (api_key or "").strip()
        self.api_secret = (api_secret or "").strip()
        self.mode = "live" if mode == "live" else "paper"
        self.base_url = TRADING_URLS[self.mode]
        self.data_url = DATA_URL
        self.stream_url = STREAM_URLS[self.mode]
        self._transport = transport if transport is not None else DEFAULT_TRANSPORT
        self._http: Optional[httpx.AsyncClient] = None
        self.request_count = 0
        self.last_error: Optional[str] = None

    # ---------- HTTP ----------
    def _headers(self) -> Dict[str, str]:
        return {"APCA-API-KEY-ID": self.api_key, "APCA-API-SECRET-KEY": self.api_secret, "Accept": "application/json"}

    async def _client(self) -> httpx.AsyncClient:
        if self._http is None or self._http.is_closed:
            kwargs: Dict[str, Any] = {
                "timeout": httpx.Timeout(connect=5.0, read=10.0, write=5.0, pool=5.0),
                "limits": httpx.Limits(max_connections=10, max_keepalive_connections=5, keepalive_expiry=30.0),
            }
            if self._transport is not None:
                kwargs["transport"] = self._transport
            self._http = httpx.AsyncClient(**kwargs)
        return self._http

    async def close(self) -> None:
        if self._http is not None and not self._http.is_closed:
            await self._http.aclose()
        self._http = None

    async def request(self, method: str, path: str, *, params: Optional[Dict[str, Any]] = None,
                      body: Optional[Dict[str, Any]] = None, data_api: bool = False, unsafe: bool = False,
                      retries: int = 3) -> Dict[str, Any]:
        """
        Devuelve {"ok", "status", "data"} o {"ok": False, "status", "error", "code", "unknown"}.
        unsafe=True (ordenes y reemplazos): si la peticion pudo llegar a Alpaca y no hay respuesta, no se reenvia:
        {"unknown": True}. Un 5xx de una orden tambien es desconocido.
        """
        url = (self.data_url if data_api else self.base_url) + path
        for attempt in range(retries):
            try:
                client = await self._client()
                resp = await client.request(method, url, params=params, json=body, headers=self._headers())
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout) as e:
                # La conexion no llego a abrirse: la peticion no salio, reintentar es seguro
                self.last_error = f"sin conexion con Alpaca: {type(e).__name__}"
                if attempt < retries - 1:
                    await asyncio.sleep(0.5 * (attempt + 1))
                    continue
                return {"ok": False, "status": 0, "error": self.last_error, "unknown": False}
            except Exception as e:
                # Timeout de lectura o conexion cortada a mitad: Alpaca pudo recibirla
                self.last_error = f"{type(e).__name__}: {e}"
                if unsafe:
                    logger.error(f"[ALPACA] {method} {path}: resultado desconocido ({self.last_error}). No se reenvia.")
                    return {"ok": False, "status": 0, "error": f"resultado desconocido ({self.last_error})", "unknown": True}
                if attempt < retries - 1:
                    await asyncio.sleep(0.5 * (attempt + 1))
                    continue
                return {"ok": False, "status": 0, "error": self.last_error, "unknown": False}
            self.request_count += 1
            status = resp.status_code
            try:
                data = resp.json() if resp.content else None
            except ValueError:
                data = None
            if 200 <= status < 300:
                return {"ok": True, "status": status, "data": data}
            message = None
            code = None
            if isinstance(data, dict):
                message = data.get("message") or data.get("error")
                code = data.get("code")
            message = message or f"HTTP {status}: {resp.text[:160]!r}"
            self.last_error = message
            if status == 429 and attempt < retries - 1:
                await asyncio.sleep(1.0 * (attempt + 1))  # Alpaca no la proceso: reintentar es seguro
                continue
            if status >= 500:
                if unsafe:
                    return {"ok": False, "status": status, "error": f"resultado desconocido ({message})", "code": code,
                            "data": data, "unknown": True}
                if attempt < retries - 1:
                    await asyncio.sleep(0.5 * (attempt + 1))
                    continue
            return {"ok": False, "status": status, "error": message, "code": code, "data": data, "unknown": False}
        return {"ok": False, "status": 0, "error": "sin respuesta de Alpaca", "unknown": unsafe}

    # ---------- cuenta ----------
    async def get_account(self) -> Dict[str, Any]:
        return await self.request("GET", "/v2/account")

    async def get_clock(self) -> Dict[str, Any]:
        return await self.request("GET", "/v2/clock")

    async def get_asset(self, symbol: str) -> Dict[str, Any]:
        return await self.request("GET", f"/v2/assets/{symbol}")

    async def check_keys(self) -> Dict[str, Any]:
        """Valida unas claves con /v2/account (privado, solo lectura). Nunca devuelve las claves."""
        r = await self.get_account()
        if r["ok"] and isinstance(r.get("data"), dict):
            acc = r["data"]
            number = str(acc.get("account_number") or "")
            blocked = bool(acc.get("trading_blocked") or acc.get("account_blocked"))
            return {"valid": True, "status": acc.get("status"), "trading_blocked": blocked,
                    "account_hint": f"...{number[-4:]}" if number else None, "retMsg": "OK"}
        return {"valid": False, "retCode": r.get("status"), "retMsg": r.get("error") or "sin respuesta"}

    # ---------- posiciones ----------
    async def get_positions(self) -> Dict[str, Any]:
        return await self.request("GET", "/v2/positions")

    async def get_position(self, symbol: str) -> Dict[str, Any]:
        """404 si no hay posicion en esa accion."""
        return await self.request("GET", f"/v2/positions/{symbol}")

    # ---------- ordenes ----------
    async def list_orders(self, status: str = "open", symbols: Optional[List[str]] = None, nested: bool = False,
                          limit: int = 500) -> Dict[str, Any]:
        """nested=False: cada pata de un bracket o una OCO viene como una orden aparte (con su group_role)."""
        params: Dict[str, Any] = {"status": status, "limit": limit, "nested": "true" if nested else "false"}
        if symbols:
            params["symbols"] = ",".join(symbols)
        return await self.request("GET", "/v2/orders", params=params)

    async def list_recent_orders(self, symbols: Optional[List[str]] = None, days: int = 95, max_pages: int = 8,
                                 page_size: int = 500, since_ms: Optional[int] = None) -> Dict[str, Any]:
        """
        Todas las ordenes de esas acciones (de cualquier estado) enviadas en los ultimos `days` dias (o desde
        since_ms), cada pata aparte. Visto en paper el 30/11/2026: el stop de un bracket lleno (y el de una OCO) queda
        'held' y NO sale con status=open (ni con nested=true); solo con status=all. Una GTC vence a los 90 dias: con 95
        hacia atras estan todas las vivas. Pagina hacia atras con `until`; si no alcanza con max_pages, no ok (mejor
        no saber que ver de menos).
        """
        import time as _time
        after = iso_utc(since_ms if since_ms is not None else int(_time.time() * 1000) - days * 86400000)
        seen: Dict[str, Dict[str, Any]] = {}
        until: Optional[str] = None
        status = 0
        for _ in range(max_pages):
            params: Dict[str, Any] = {"status": "all", "limit": page_size, "nested": "false", "direction": "desc",
                                      "after": after}
            if symbols:
                params["symbols"] = ",".join(symbols)
            if until:
                params["until"] = until
            r = await self.request("GET", "/v2/orders", params=params)
            if not r["ok"]:
                return r
            status = r["status"]
            page = [o for o in (r.get("data") or []) if isinstance(o, dict) and o.get("id")]
            for o in page:
                seen.setdefault(o["id"], o)
            if len(page) < page_size:
                return {"ok": True, "status": status, "data": list(seen.values())}
            oldest = min((parse_time_ms(o.get("submitted_at") or o.get("created_at")) or 0) for o in page)
            nxt = iso_utc(oldest + 1) if oldest else None
            if not nxt or nxt == until:
                break
            until = nxt  # exclusivo: +1 ms vuelve a traer las del mismo milisegundo (se quitan las repetidas)
        return {"ok": False, "status": status, "error": f"mas de {max_pages * page_size} ordenes en {days} dias: no se revisaron todas",
                "code": None, "unknown": False}

    async def list_live_orders(self, symbols: Optional[List[str]] = None, days: int = 95, max_pages: int = 8,
                               with_cancelling: bool = False) -> Dict[str, Any]:
        """Las ordenes vivas de esas acciones, tambien las 'held'. with_cancelling: cuenta tambien las pending_cancel."""
        r = await self.list_recent_orders(symbols, days=days, max_pages=max_pages)
        if r["ok"]:
            keep = LIVE_STATUSES | ({"pending_cancel"} if with_cancelling else set())
            gone = superseded_ids(r["data"])
            r["data"] = [o for o in r["data"] if o.get("status") in keep and o.get("id") not in gone]
        return r

    async def get_order(self, order_id: str, nested: bool = True) -> Dict[str, Any]:
        return await self.request("GET", f"/v2/orders/{order_id}", params={"nested": "true" if nested else "false"})

    async def get_order_by_client_id(self, client_order_id: str) -> Dict[str, Any]:
        return await self.request("GET", "/v2/orders:by_client_order_id", params={"client_order_id": client_order_id})

    async def submit_order(self, body: Dict[str, Any]) -> Dict[str, Any]:
        """Nunca se reenvia a ciegas: con la respuesta perdida queda unknown (buscar por client_order_id)."""
        return await self.request("POST", "/v2/orders", body=body, unsafe=True)

    async def replace_order(self, order_id: str, changes: Dict[str, Any]) -> Dict[str, Any]:
        """Reemplaza una orden (stop_price, limit_price, qty...). Devuelve la orden nueva, con otro id."""
        return await self.request("PATCH", f"/v2/orders/{order_id}", body=changes, unsafe=True)

    async def cancel_order(self, order_id: str) -> Dict[str, Any]:
        """Repetirlo no hace nada nuevo: Alpaca responde que ya no se puede cancelar."""
        return await self.request("DELETE", f"/v2/orders/{order_id}")

    # ---------- actividades ----------
    async def get_fill_activities(self, after: Optional[str] = None, page_token: Optional[str] = None,
                                  page_size: int = 100) -> Dict[str, Any]:
        params: Dict[str, Any] = {"direction": "asc", "page_size": page_size}
        if after:
            params["after"] = after
        if page_token:
            params["page_token"] = page_token
        return await self.request("GET", "/v2/account/activities/FILL", params=params)

    # ---------- datos ----------
    async def get_snapshot(self, symbol: str) -> Dict[str, Any]:
        """Ultimo trade, cotizacion (bid/ask) y barras de una accion. Sin `feed`: SIP o IEX segun la suscripcion."""
        return await self.request("GET", f"/v2/stocks/{symbol}/snapshot", data_api=True, retries=2)

    def get_statistics(self) -> Dict[str, Any]:
        return {"request_count": self.request_count, "mode": self.mode, "last_error": self.last_error}
