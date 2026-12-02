# Alpaca falso para las pruebas del bot (30/11/2026, fase 8 del plan de acciones). Nunca llama a Alpaca:
#   - la Trading API v2 y la foto de la API de datos por REST, con httpx.MockTransport (sin red);
#   - el WebSocket trade_updates en 127.0.0.1, con marcos binarios como el de paper.
# Comprueba las claves en cada pedido; llena las ordenes a mercado al ask (compra) o al bid (venta); arma brackets
# (patas "held" hasta llenarse la entrada; despues el objetivo "new" y el stop "held") y OCO; al cancelar una orden de
# un grupo cancela todo lo vivo del grupo (como dice Alpaca); reemplaza (PATCH) con otro id y deja la vieja en
# "replaced"; rechaza un client_order_id repetido (422) y anota cada ejecucion como actividad FILL.
import asyncio
import json
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import httpx

NY = timezone(timedelta(hours=-5))
LIVE = {"new", "accepted", "pending_new", "partially_filled", "held", "pending_replace", "accepted_for_bidding", "calculated"}
NOT_REPLACEABLE = {"accepted", "pending_new", "pending_cancel", "pending_replace"}


def now_ms():
    return int(time.time() * 1000)


def iso(ms, tz=timezone.utc):
    return datetime.fromtimestamp(ms / 1000.0, tz=tz).isoformat()


def ms_of(text):
    """Hora ISO (con Z u offset) en milisegundos; None si no hay."""
    if not text:
        return None
    return int(datetime.fromisoformat(str(text).replace("Z", "+00:00")).timestamp() * 1000)


def fmt(d):
    d = Decimal(str(d))
    return str(int(d)) if d == d.to_integral_value() else format(d.normalize(), "f")


def resp(status, data=None):
    if data is None:
        return httpx.Response(status)
    return httpx.Response(status, json=data)


class FakeAlpaca:
    def __init__(self, keys):
        self.keys = dict(keys)  # clave -> secreto
        self.lock = threading.RLock()
        self.calls = []         # (metodo, ruta, cuerpo, parametros)
        self.list_calls = []    # el status de cada GET /v2/orders
        self.hosts = []
        self.account = {"id": "acc-fake-1", "account_number": "PA3FAKE1234", "status": "ACTIVE", "currency": "USD",
                        "cash": "100000", "equity": "100000", "buying_power": "200000", "shorting_enabled": True,
                        "trading_blocked": False, "account_blocked": False}
        self.is_open = True
        self.close_in_s = 3 * 3600
        self.open_in_s = 18 * 3600
        self.assets = {}
        self.quotes = {}
        self.positions = {}     # simbolo -> {"qty": Decimal con signo, "avg": Decimal}
        self.orders = {}
        self.activities = []
        self.auto_fill = True
        self.fail = {}          # "submit": timeout_before | timeout_after | reject | server_error
        self.reject_types = set()
        self.ws_loop = None
        self.ws_conns = []
        self.ws_auth = []
        self.ws_listen = []
        self.ws_reject = False
        self.port = None

    # ---------- datos de la prueba ----------
    def add_asset(self, symbol, shortable=True, easy=True, tradable=True):
        self.assets[symbol] = {"id": str(uuid.uuid4()), "class": "us_equity", "exchange": "NASDAQ", "symbol": symbol,
                               "name": symbol, "status": "active", "tradable": tradable, "marginable": True,
                               "shortable": shortable, "easy_to_borrow": easy, "fractionable": True}

    def set_quote(self, symbol, bid, ask, last=None, age_s=1.0):
        self.quotes[symbol] = {"bid": bid, "ask": ask, "last": last if last is not None else (bid + ask) / 2, "age_s": age_s}

    def calls_of(self, method, path_start):
        return [c for c in self.calls if c[0] == method and c[1].startswith(path_start)]

    def live_orders(self, symbol=None):
        return [o for o in self.orders.values() if o["status"] in LIVE and (not symbol or o["symbol"] == symbol)]

    # ---------- REST ----------
    def handler(self, request: httpx.Request) -> httpx.Response:
        with self.lock:
            return self._handle(request)

    def _handle(self, request):
        key = request.headers.get("APCA-API-KEY-ID")
        secret = request.headers.get("APCA-API-SECRET-KEY")
        self.hosts.append(request.url.host)
        if not key or self.keys.get(key) != secret:
            return resp(401, {"code": 40110000, "message": "request is not authorized"})
        body = json.loads(request.content) if request.content else None
        params = dict(request.url.params)
        path, method = request.url.path, request.method
        self.calls.append((method, path, body, params))
        if request.url.host == "data.alpaca.markets":
            return self._data(path)
        if path == "/v2/account":
            return resp(200, self.account)
        if path == "/v2/clock":
            now = now_ms()
            return resp(200, {"timestamp": iso(now, NY), "is_open": self.is_open,
                              "next_open": iso(now + self.open_in_s * 1000, NY),
                              "next_close": iso(now + self.close_in_s * 1000, NY)})
        if path.startswith("/v2/assets/"):
            asset = self.assets.get(path.split("/")[-1])
            return resp(200, asset) if asset else resp(404, {"code": 40410000, "message": "asset not found"})
        if path == "/v2/positions" and method == "GET":
            return resp(200, [self._pos_json(s) for s in self.positions])
        if path.startswith("/v2/positions/") and method == "GET":
            symbol = path.split("/")[-1]
            if symbol not in self.positions:
                return resp(404, {"code": 40410000, "message": "position does not exist"})
            return resp(200, self._pos_json(symbol))
        if path == "/v2/orders" and method == "GET":
            nested = params.get("nested") == "true"
            symbols = set(params["symbols"].split(",")) if params.get("symbols") else None
            status = params.get("status") or "open"
            after, until = ms_of(params.get("after")), ms_of(params.get("until"))
            # Como Alpaca real (visto en paper el 30/11/2026): status=open NO trae las 'held' (el stop de un bracket
            # lleno o de una OCO); status=all trae todo. after/until (exclusivos) sobre submitted_at, del mas nuevo
            rows = [o for o in self.orders.values()
                    if (status == "all" or (status == "open" and o["status"] in LIVE - {"held"})
                        or (status == "closed" and o["status"] not in LIVE))
                    and (not symbols or o["symbol"] in symbols)
                    and (after is None or ms_of(o["submitted_at"]) > after)
                    and (until is None or ms_of(o["submitted_at"]) < until)]
            rows.sort(key=lambda o: ms_of(o["submitted_at"]), reverse=params.get("direction", "desc") == "desc")
            self.list_calls.append(status)
            return resp(200, [self._json(o, nested) for o in rows[:int(params.get("limit") or 50)]])
        if path == "/v2/orders:by_client_order_id":
            cid = params.get("client_order_id")
            found = next((o for o in self.orders.values() if o["client_order_id"] == cid), None)
            return resp(200, self._json(found, True)) if found else resp(404, {"code": 40410000, "message": "order not found"})
        if path == "/v2/orders" and method == "POST":
            return self._submit(body, request)
        if path.startswith("/v2/orders/"):
            oid = path.split("/")[-1]
            if oid not in self.orders:
                return resp(404, {"code": 40410000, "message": "order not found"})
            if method == "GET":
                return resp(200, self._json(self.orders[oid], params.get("nested") == "true"))
            if method == "DELETE":
                return self._cancel(oid)
            if method == "PATCH":
                return self._replace(oid, body or {}, request)
        if path == "/v2/account/activities/FILL":
            after = params.get("after")
            after_ms = int(datetime.fromisoformat(after.replace("Z", "+00:00")).timestamp() * 1000) if after else 0
            rows = [a for a in self.activities if a["_at"] > after_ms]
            token = params.get("page_token")
            if token:
                ids = [a["id"] for a in rows]
                rows = rows[ids.index(token) + 1:] if token in ids else []
            size = int(params.get("page_size") or 100)
            return resp(200, [{k: v for k, v in a.items() if k != "_at"} for a in rows[:size]])
        return resp(404, {"message": f"ruta falsa desconocida: {method} {path}"})

    def _data(self, path):
        parts = path.split("/")
        symbol = parts[3] if len(parts) > 3 else ""
        q = self.quotes.get(symbol)
        if not q:
            return resp(404, {"message": "no data"})
        t = iso(now_ms() - int(q["age_s"] * 1000))
        return resp(200, {"symbol": symbol, "latestTrade": {"t": t, "p": q["last"], "s": 100, "x": "V"},
                          "latestQuote": {"t": t, "bp": q["bid"], "ap": q["ask"], "bs": 2, "as": 3}})

    def _pos_json(self, symbol):
        p = self.positions[symbol]
        q = self.quotes.get(symbol) or {}
        price = Decimal(str(q.get("last") or p["avg"]))
        qty = p["qty"]
        closing = "sell" if qty > 0 else "buy"
        held = sum((Decimal(o["qty"]) - Decimal(o["filled_qty"]) for o in self.live_orders(symbol) if o["side"] == closing),
                   Decimal("0"))
        return {"asset_id": "a-" + symbol, "symbol": symbol, "exchange": "NASDAQ", "asset_class": "us_equity",
                "avg_entry_price": str(p["avg"]), "qty": fmt(qty), "qty_available": fmt(max(Decimal("0"), abs(qty) - held)),
                "side": "long" if qty > 0 else "short", "market_value": str(price * qty), "cost_basis": str(p["avg"] * qty),
                "unrealized_pl": str((price - p["avg"]) * qty), "unrealized_plpc": "0", "current_price": str(price),
                "lastday_price": str(price), "change_today": "0"}

    def _new_order(self, body, *, order_class="", group_id=None, group_role=None, status="new"):
        oid = str(uuid.uuid4())
        o = {"id": oid, "client_order_id": body.get("client_order_id") or str(uuid.uuid4()), "created_at": iso(now_ms()),
             "updated_at": iso(now_ms()), "submitted_at": iso(now_ms()), "filled_at": None, "symbol": body["symbol"],
             "asset_class": "us_equity", "qty": body["qty"], "filled_qty": "0", "filled_avg_price": None,
             "order_class": order_class, "type": body["type"], "order_type": body["type"], "side": body["side"],
             "time_in_force": body.get("time_in_force", "day"), "limit_price": body.get("limit_price"),
             "stop_price": body.get("stop_price"), "status": status, "extended_hours": bool(body.get("extended_hours")),
             "group_id": group_id, "group_role": group_role, "replaced_by": None, "replaces": None, "legs_ids": []}
        self.orders[oid] = o
        return o

    def _json(self, o, nested=False):
        out = {k: v for k, v in o.items() if k != "legs_ids"}
        out["legs"] = [self._json(self.orders[i]) for i in o["legs_ids"]] if (nested and o["legs_ids"]) else None
        return out

    def _submit(self, body, request):
        mode = self.fail.pop("submit", None)
        if mode == "timeout_before":
            raise httpx.ReadTimeout("respuesta perdida (sin crear)", request=request)
        if mode == "reject":
            return resp(403, {"code": 40310000, "message": "insufficient buying power"})
        if mode == "server_error":
            return resp(500, {"code": 50010000, "message": "internal server error"})
        cid = body.get("client_order_id")
        if cid and any(o["client_order_id"] == cid for o in self.orders.values()):
            return resp(422, {"code": 40010001, "message": "client_order_id must be unique"})
        if body.get("type") in self.reject_types:
            return resp(422, {"code": 42210000, "message": f"{body.get('type')} rechazada (prueba)"})
        if body.get("extended_hours") and body.get("order_class") == "bracket":
            return resp(422, {"code": 42210000, "message": "extended hours not supported for bracket"})
        symbol, side = body["symbol"], body["side"]
        opposite = "sell" if side == "buy" else "buy"
        order_class = body.get("order_class") or "simple"
        if order_class == "bracket":
            tp, sl = Decimal(body["take_profit"]["limit_price"]), Decimal(body["stop_loss"]["stop_price"])
            if (side == "buy" and tp <= sl) or (side == "sell" and tp >= sl):
                return resp(422, {"code": 42210000, "message": "take_profit.limit_price must be higher than stop_loss.stop_price"})
            group = str(uuid.uuid4())
            parent = self._new_order(body, order_class="bracket", group_id=group, group_role="entry")
            tp_o = self._new_order({"symbol": symbol, "qty": body["qty"], "side": opposite, "type": "limit",
                                    "limit_price": body["take_profit"]["limit_price"], "time_in_force": body["time_in_force"]},
                                   order_class="bracket", group_id=group, group_role="take_profit", status="held")
            sl_o = self._new_order({"symbol": symbol, "qty": body["qty"], "side": opposite, "type": "stop",
                                    "stop_price": body["stop_loss"]["stop_price"], "time_in_force": body["time_in_force"]},
                                   order_class="bracket", group_id=group, group_role="stop_loss", status="held")
            parent["legs_ids"] = [tp_o["id"], sl_o["id"]]
            self.event("new", parent)
            if body["type"] == "market" and self.auto_fill:
                self.fill(parent["id"])
            out = self._json(parent, True)
        elif order_class == "oco":
            group = str(uuid.uuid4())
            tp_o = self._new_order({**body, "type": "limit", "limit_price": body["take_profit"]["limit_price"]},
                                   order_class="oco", group_id=group, group_role="take_profit")
            sl_o = self._new_order({"symbol": symbol, "qty": body["qty"], "side": side, "type": "stop",
                                    "stop_price": body["stop_loss"]["stop_price"], "time_in_force": body["time_in_force"]},
                                   order_class="oco", group_id=group, group_role="stop_loss", status="held")
            tp_o["legs_ids"] = [sl_o["id"]]
            self.event("new", tp_o)
            out = self._json(tp_o, True)
        else:
            o = self._new_order(body)
            self.event("new", o)
            if body["type"] == "market" and self.auto_fill:
                self.fill(o["id"])
            out = self._json(o, True)
        if mode == "timeout_after":
            raise httpx.ReadTimeout("respuesta perdida (ya creada)", request=request)
        return resp(200, out)

    def _cancel(self, oid):
        o = self.orders[oid]
        if o["status"] not in LIVE:
            return resp(422, {"code": 42210000, "message": "order is not cancelable"})
        group = [x for x in self.orders.values() if o.get("group_id") and x.get("group_id") == o["group_id"]
                 and x["id"] != oid and x["status"] in LIVE]
        for x in [o] + group:
            x["status"] = "canceled"
            x["updated_at"] = iso(now_ms())
            self.event("canceled", x)
        return resp(204)

    def _replace(self, oid, changes, request):
        o = self.orders[oid]
        if o["status"] not in LIVE or o["status"] in NOT_REPLACEABLE:
            return resp(422, {"code": 42210000, "message": f"order is not replaceable ({o['status']})"})
        new = dict(o)
        new["id"] = str(uuid.uuid4())
        new["client_order_id"] = changes.get("client_order_id") or str(uuid.uuid4())
        new["status"] = "held" if o["status"] == "held" else "new"
        new["replaces"] = oid
        new["legs_ids"] = []
        new["created_at"] = new["submitted_at"] = new["updated_at"] = iso(now_ms())
        for key in ("limit_price", "stop_price", "qty", "time_in_force"):
            if key in changes:
                new[key] = changes[key]
        o["status"] = "replaced"
        o["replaced_by"] = new["id"]
        self.orders[new["id"]] = new
        for parent in self.orders.values():
            if oid in parent["legs_ids"]:
                parent["legs_ids"] = [new["id"] if i == oid else i for i in parent["legs_ids"]]
        self.event("replaced", o)
        self.event("new", new)
        return resp(200, self._json(new, True))

    # ---------- llenados ----------
    def open_position(self, symbol, qty, avg):
        """Una posicion abierta por fuera del bot (sin ordenes)."""
        self.positions[symbol] = {"qty": Decimal(str(qty)), "avg": Decimal(str(avg))}

    def fill(self, oid, price=None, qty=None):
        o = self.orders[oid]
        symbol = o["symbol"]
        q = self.quotes.get(symbol) or {}
        remaining = Decimal(o["qty"]) - Decimal(o["filled_qty"])
        q_fill = Decimal(str(qty)) if qty is not None else remaining
        if price is None:
            if o["type"] == "limit":
                price = o["limit_price"]
            elif o["type"] == "stop":
                price = o["stop_price"]
            else:
                price = q["ask"] if o["side"] == "buy" else q["bid"]
        px = Decimal(str(price))
        before = Decimal(o["filled_qty"])
        cum = before + q_fill
        prev_avg = Decimal(o["filled_avg_price"] or "0")
        o["filled_avg_price"] = str((prev_avg * before + px * q_fill) / cum)
        o["filled_qty"] = fmt(cum)
        o["status"] = "filled" if cum >= Decimal(o["qty"]) else "partially_filled"
        o["filled_at"] = iso(now_ms())
        signed = q_fill if o["side"] == "buy" else -q_fill
        pos = self.positions.get(symbol)
        opening_short = o["side"] == "sell" and (pos is None or pos["qty"] <= 0)
        if pos is None:
            self.positions[symbol] = {"qty": signed, "avg": px}
        else:
            new_qty = pos["qty"] + signed
            if (pos["qty"] > 0) == (signed > 0):
                pos["avg"] = (abs(pos["qty"]) * pos["avg"] + q_fill * px) / abs(new_qty)
                pos["qty"] = new_qty
            elif new_qty == 0:
                del self.positions[symbol]
            else:
                if (new_qty > 0) != (pos["qty"] > 0):
                    pos["avg"] = px
                pos["qty"] = new_qty
        at = now_ms()
        self.activities.append({"id": f"{at}::{uuid.uuid4()}", "activity_type": "FILL", "transaction_time": iso(at),
                                "type": "fill" if o["status"] == "filled" else "partial_fill", "price": str(px),
                                "qty": fmt(q_fill), "side": "sell_short" if opening_short else o["side"], "symbol": symbol,
                                "leaves_qty": fmt(Decimal(o["qty"]) - cum), "order_id": oid, "cum_qty": fmt(cum),
                                "order_status": o["status"], "_at": at})
        if o["status"] == "filled":
            for leg_id in o["legs_ids"]:
                leg = self.orders[leg_id]
                if leg["status"] == "held" and o.get("group_role") == "entry":
                    leg["status"] = "new" if leg["type"] == "limit" else "held"
            if o.get("group_id") and o.get("group_role") in ("take_profit", "stop_loss"):
                for x in self.orders.values():
                    if x.get("group_id") == o["group_id"] and x["id"] != oid and x["status"] in LIVE:
                        x["status"] = "canceled"
                        self.event("canceled", x)
        position = self.positions.get(symbol)
        self.push({"stream": "trade_updates", "data": {
            "event": "fill" if o["status"] == "filled" else "partial_fill", "execution_id": str(uuid.uuid4()),
            "order": self._json(o, True), "price": str(px), "qty": fmt(q_fill),
            "position_qty": fmt(position["qty"]) if position else "0", "timestamp": iso(at)}})

    def event(self, name, o):
        self.push({"stream": "trade_updates", "data": {"event": name, "order": self._json(o, True), "timestamp": iso(now_ms())}})

    # ---------- WebSocket trade_updates ----------
    async def _ws_handler(self, ws):
        msg = json.loads(await ws.recv())
        self.ws_auth.append(msg)
        ok = (msg.get("action") == "auth" and msg.get("key") in self.keys and self.keys[msg["key"]] == msg.get("secret")
              and not self.ws_reject)
        await ws.send(json.dumps({"stream": "authorization",
                                  "data": {"status": "authorized" if ok else "unauthorized", "action": "authenticate"}}).encode())
        if not ok:
            return
        self.ws_listen.append(json.loads(await ws.recv()))
        await ws.send(json.dumps({"stream": "listening", "data": {"streams": ["trade_updates"]}}).encode())
        self.ws_conns.append(ws)
        try:
            async for _ in ws:
                pass
        except Exception:
            pass
        finally:
            if ws in self.ws_conns:
                self.ws_conns.remove(ws)

    def start_ws(self, port):
        self.port = port
        ready = threading.Event()

        def run():
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            self.ws_loop = loop

            async def main_():
                from websockets.asyncio.server import serve
                async with serve(self._ws_handler, "127.0.0.1", port):
                    ready.set()
                    await asyncio.Future()
            loop.run_until_complete(main_())
        threading.Thread(target=run, daemon=True).start()
        ready.wait(10)

    def push(self, msg):
        if not self.ws_loop:
            return
        data = json.dumps(msg).encode()
        for ws in list(self.ws_conns):
            try:
                asyncio.run_coroutine_threadsafe(ws.send(data), self.ws_loop).result(5)
            except Exception:
                pass
