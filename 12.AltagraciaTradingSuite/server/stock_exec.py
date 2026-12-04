# stock_exec.py - El ejecutor de las órdenes de acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, «Listo para los trades
# reales»): una sola puerta para el panel de trading de acciones, las posiciones en el gráfico y la semiautomática de la
# central. Detrás, el simulador de la suite (stock_sim, de fábrica) o el bot con Alpaca (fase 8, 3.TradingBot_Python).
#
#   "stocks_executor": ""     el simulador: todo como en las fases 3 a 5 (sin dinero)
#   "stocks_executor": "bot"  el bot con Alpaca, en la cuenta de Alpaca activa del bot (paper o live). Solo con los datos
#                             en vivo ("stocks_live"): con el reloj 17.5 minutos atrás, una señal llegaría vieja y su
#                             precio no sería el del mercado. Sin el vivo, la suite sigue con el simulador y lo dice.
#
# La orden es la misma (entrada, stop, objetivo y tamaño en acciones enteras): el ejecutor «bot» la traduce a
# /api/stocks/order del bot (bracket, con sus frenos), con la palabra ENVIAR_ORDEN_REAL, y su estado vuelve con la forma
# del simulador (orders y recent), para que el panel y el gráfico no cambien. Cerrar, cancelar y mover van a sus rutas
# con CERRAR_POSICION, CANCELAR_ORDEN y MOVER_STOP. El bot vuelve a validar todo contra Alpaca.
#
#   GET  /api/stocks/exec/state          el estado (con "executor", y la cuenta de Alpaca si es el bot)
#   POST /api/stocks/exec/order          una orden (la forma del simulador)
#   POST /api/stocks/exec/{id}/{accion}  cancel, close o move {field, price}
#   GET  /api/stocks/exec/journal?days=  los trades de acciones del bot (su journal de Alpaca), con su decisión
#
# La decisión de una orden al bot (02/12/2026: la imagen, lo elegido, la orden y la nota «Por qué entro») se guarda en el
# journal de la suite (journal_store, como la de Bybit) con el número de la orden de Alpaca, y se une al trade que esa
# orden abrió (open_order_id del journal de Alpaca del bot). El journal de entrenamiento sigue aparte.
import re
import time
from typing import Optional

from fastapi import APIRouter, HTTPException, Request

import stock_sim
from stock_sim import SimError

EXECUTORS = ("simulador", "bot")
SYMBOL_RE = re.compile(r"^[A-Z]{1,5}([.][A-Z]{1,2})?$")
ID_RE = re.compile(r"^(pos|ord):([A-Z.]{1,8}):([A-Za-z0-9-]{1,64})$")
CACHE_MS = 1500


def _num(v) -> Optional[float]:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    return n if n > 0 else None


class BotStockExec:
    """El ejecutor «bot»: la orden de la suite, al bot con Alpaca; su estado, con la forma del simulador."""

    kind = "bot"

    def __init__(self, bot, sim, now=None, journal=None):
        self._bot = bot                    # async (método, ruta, **kw) -> JSON del bot, o HTTPException
        self._sim = sim                    # el simulador: para el precio al reloj y el registro de acciones
        self._journal = journal            # journal_store: la decisión de cada orden (puede faltar)
        self._now = now or (lambda: int(time.time() * 1000))
        self._cache = None
        self.last_error = None

    async def _call(self, method, path, **kw):
        try:
            return await self._bot(method, path, **kw)
        except HTTPException as e:
            detail = e.detail if isinstance(e.detail, str) else str(e.detail)
            raise SimError(f"el bot: {detail}"[:300])

    async def last_price(self, symbol: str):
        return await self._sim.last_price(symbol)

    # --- poner una orden ---
    async def place(self, body: dict) -> dict:
        symbol = str(body.get("symbol") or "").strip().upper()
        if not SYMBOL_RE.match(symbol):
            raise SimError("símbolo de acción no válido")
        side = {"long": "Buy", "short": "Sell"}.get(body.get("side"))
        kind = {"market": "Market", "limit": "Limit"}.get(body.get("type"))
        if side is None:
            raise SimError("lado no válido")
        if kind is None:
            raise SimError("con Alpaca la entrada es a mercado o Limit: el bracket no lleva una orden stop de entrada")
        qty = body.get("qty")
        if not isinstance(qty, int) or isinstance(qty, bool) or qty < 1:
            raise SimError("la cantidad va en acciones enteras, de 1 en adelante")
        stop, target = _num(body.get("stop")), _num(body.get("target"))
        if stop is None or target is None:
            raise SimError("siempre con stop y objetivo")
        price = _num(body.get("current_price")) or await self.last_price(symbol)
        eod = body.get("eod") is not False
        payload = {"confirm": "ENVIAR_ORDEN_REAL", "symbol": symbol, "side": side, "order_type": kind, "quantity": qty,
                   "stop_loss": stop, "take_profit": target, "close_before_close": eod, "time_in_force": "day" if eod else "gtc"}
        if kind == "Limit":
            entry = _num(body.get("entry"))
            if entry is None:
                raise SimError("una Limit necesita su precio")
            payload["limit_price"] = entry
        if price:
            payload["current_price"] = price
        if body.get("origin") == "CENTRAL":
            payload["origin"] = "CENTRAL"                 # la semiautomática: el bot la trata como automática
        for key in ("pattern", "client_key", "signal_at"):
            if body.get(key) not in (None, ""):
                payload[key] = body[key]
        if body.get("practice_only") is True:
            payload["practice_only"] = True          # el bot la rechaza si la cuenta activa de Alpaca no es paper
        r = await self._call("POST", "/api/stocks/order", json=payload)
        if not isinstance(r, dict) or r.get("success") is False:
            raise SimError(f"el bot no la puso: {(r or {}).get('detail') or (r or {}).get('reason') or 'sin detalle'}"[:300])
        self._cache = None
        status = r.get("status")
        oid = r.get("order_id") or ""
        self._save_decision(body, symbol, side, kind, qty, payload, oid)
        return {"id": f"{'ord' if status == 'pending' else 'pos'}:{symbol}:{oid or side}", "symbol": symbol,
                "side": body.get("side"), "type": body.get("type"), "qty": int(r.get("quantity") or qty),
                "entry_req": payload.get("limit_price"), "stop": stop, "target": target, "status": "pending" if status == "pending" else "open",
                "origin": payload.get("origin") or "MANUAL", "pattern": body.get("pattern"), "eod": eod, "placed_at": self._now(),
                "bot_status": status, "order_id": oid, "executor": "bot"}

    def _save_decision(self, body, symbol, side, kind, qty, payload, oid):
        """La decisión del panel (imagen, lo elegido, nota) en el journal de la suite, con la orden de Alpaca. No frena la
        orden: si algo falla, la orden ya quedó y solo se pierde su decisión."""
        decision = body.get("decision")
        if self._journal is None or not isinstance(decision, dict):
            return
        try:
            self._journal.add_context({
                "kind": "decision", "symbol": symbol, "side": side, "at": self._now(),
                "image": decision.get("image"), "frame": decision.get("frame"), "note": decision.get("note"),
                "levels": decision.get("levels"),
                "order": {"type": kind, "qty": qty, "entry": payload.get("limit_price") or payload.get("current_price"),
                          "stop": payload["stop_loss"], "target": payload["take_profit"]},
                **({"order_id": oid, "outcome": "placed"} if oid else {"outcome": "unknown"}),
            })
        except (ValueError, OSError) as e:
            self.last_error = f"la orden quedó, pero su decisión no se guardó: {e}"[:300]

    # --- el estado, con la forma del simulador ---
    async def state(self, symbol: Optional[str] = None) -> dict:
        now = self._now()
        if self._cache and now - self._cache["at"] < CACHE_MS:
            data = self._cache["data"]
        else:
            status, pos, orders = None, {"positions": []}, {"orders": []}
            try:
                status = await self._call("GET", "/api/stocks/status")
                pos = await self._call("GET", "/api/stocks/positions")
                orders = await self._call("GET", "/api/stocks/orders/open")
                self.last_error = None
            except SimError as e:
                self.last_error = str(e)
            data = {"status": status, "positions": pos.get("positions") or [], "orders": orders.get("orders") or [],
                    "error": pos.get("error") or orders.get("error")}
            self._cache = {"at": now, "data": data}
        out = []
        for p in data["positions"]:
            sym = p.get("symbol")
            if symbol and sym != symbol:
                continue
            long = p.get("side") == "Buy"
            entry, last = _num(p.get("entryPrice")), _num(p.get("markPrice"))
            qty = int(float(p.get("size") or 0))
            out.append({"id": f"pos:{sym}:{p.get('side')}", "symbol": sym, "side": "long" if long else "short", "type": "market",
                        "qty": qty, "status": "open", "fill_price": entry, "last_price": last, "stop": _num(p.get("stopLoss")),
                        "target": _num(p.get("takeProfit")), "pnl": _num(p.get("unrealizedPnl")) if p.get("unrealizedPnl") is not None else None,
                        "executor": "bot"})
        for o in data["orders"]:
            sym = o.get("symbol")
            if o.get("role") != "entry" or (symbol and sym != symbol):
                continue
            out.append({"id": f"ord:{sym}:{o.get('orderId')}", "symbol": sym, "side": "long" if o.get("side") == "Buy" else "short",
                        "type": "limit" if o.get("orderType") == "Limit" else "market", "qty": int(float(o.get("qty") or 0)),
                        "status": "pending", "entry_req": _num(o.get("price")), "stop": _num(o.get("stopLoss")),
                        "target": _num(o.get("takeProfit")), "placed_at": o.get("createdTime"), "order_id": o.get("orderId"),
                        "executor": "bot"})
        st = data["status"] or {}
        account = st.get("account") or {}
        return {"clock": self._sim.clock(), "feed_until": None, "error": self.last_error or data["error"], "fee": 0.0,
                "eod_before_min": (st.get("settings") or {}).get("eod_minutes", 5), "orders": out, "recent": [],
                "executor": "bot", "account": {"name": account.get("name"), "mode": account.get("mode"),
                                               "active": bool(st.get("active") or account)},
                "paused": st.get("trading_paused")}

    # --- cancelar, cerrar y mover ---
    async def act(self, order_id: str, kind: str, field: Optional[str] = None, price=None) -> dict:
        m = ID_RE.match(order_id or "")
        if not m:
            raise KeyError(order_id)
        what, symbol, ref = m.groups()
        if kind == "cancel":
            if what != "ord":
                raise SimError("ya se llenó: ciérrala")
            r = await self._call("POST", "/api/stocks/orders/cancel", json={"confirm": "CANCELAR_ORDEN", "symbol": symbol, "order_id": ref})
        elif kind == "close":
            if what != "pos":
                raise SimError("todavía no se llenó: cancélala")
            r = await self._call("POST", "/api/stocks/position/close", json={"confirm": "CERRAR_POSICION", "symbol": symbol, "side": ref})
        elif kind == "move":
            if what != "pos":
                raise SimError("con Alpaca se mueven el stop y el objetivo de una posición: una orden pendiente se cancela y se pone otra")
            if field not in ("stop", "target"):
                raise SimError("solo se mueven el stop y el objetivo")
            value = _num(price)
            if field == "stop" and value is None:
                raise SimError("el stop no se quita: siempre con stop")
            body = {"confirm": "MOVER_STOP", "symbol": symbol, "side": ref}
            body["stop_loss" if field == "stop" else "take_profit"] = round(value, 2) if value else 0
            r = await self._call("POST", "/api/stocks/position/protection", json=body)
        else:
            raise SimError("acción desconocida")
        if isinstance(r, dict) and r.get("success") is False:
            raise SimError(f"el bot: {r.get('detail') or r.get('reason') or 'no se pudo'}"[:300])
        self._cache = None
        return {"id": order_id, "symbol": symbol, "status": "pending" if what == "ord" else "open", "executor": "bot", "result": r}


class Executor:
    """El que manda: el simulador, o el bot si está pedido y los datos van en vivo."""

    def __init__(self, sim, bot_exec: Optional[BotStockExec], wanted: str, live: bool):
        self.sim = sim
        self.bot = bot_exec
        self.wanted = wanted if wanted in EXECUTORS else "simulador"
        self.live = bool(live)
        self.note = None
        if self.wanted == "bot" and not self.live:
            self.note = "el ejecutor «bot» pide los datos en vivo (stocks_live): sin ellos las órdenes van al simulador"
        elif self.wanted == "bot" and self.bot is None:
            self.note = "el ejecutor «bot» no está disponible: las órdenes van al simulador"

    @property
    def kind(self) -> str:
        return "bot" if self.wanted == "bot" and self.live and self.bot is not None else "simulador"

    @property
    def active(self):
        return self.bot if self.kind == "bot" else self.sim

    # La interfaz que usa la semiautomática (kitchen_auto._to_sim): place y last_price, con SimError
    async def place(self, body: dict) -> dict:
        return await self.active.place(body)

    async def last_price(self, symbol: str):
        return await self.sim.last_price(symbol)


def make_router(ex: Executor, bot=None, journal=None) -> APIRouter:
    router = APIRouter()

    @router.get("/api/stocks/exec/journal")
    async def exec_journal(days: int = 30, symbol: Optional[str] = None, marked: int = 0):
        """Los trades de acciones del bot (journal de Alpaca), con la decisión de cada uno. Aunque el ejecutor sea el
        simulador: lo que haya hecho la cuenta de Alpaca se ve igual."""
        if bot is None:
            raise HTTPException(503, "sin el bot")
        params = {"days": max(1, min(int(days), 3650))}
        if symbol:
            if not SYMBOL_RE.match(symbol.upper()):
                raise HTTPException(400, "símbolo no válido")
            params["symbol"] = symbol.upper()
        data = await bot("GET", "/api/stocks/journal/trades", params=params)
        if journal is not None and isinstance(data, dict):
            # Los apartados (04/12/2026): marked=1 es la lista del Journal; sin el, sin los trades de prueba
            data["trades"] = journal.apply_marks(journal.merge(data.get("trades") or []), "listed" if marked else "open")
        return data

    # La cuenta de Alpaca del bot en la Cabina (02/12/2026): sus posiciones y entradas pendientes, aunque el ejecutor de
    # la suite sea el simulador (lo que haya en la cuenta se ve y se cierra igual). Las mismas acciones del ejecutor «bot»
    viewer = ex.bot or (BotStockExec(bot, ex.sim) if bot is not None else None)

    @router.get("/api/stocks/exec/alpaca")
    async def exec_alpaca():
        if viewer is None:
            raise HTTPException(503, "sin el bot")
        return {"success": True, **(await viewer.state()), "suite_executor": ex.kind}

    @router.post("/api/stocks/exec/alpaca/{order_id}/{action}")
    async def exec_alpaca_action(order_id: str, action: str, request: Request):
        if viewer is None:
            raise HTTPException(503, "sin el bot")
        try:
            body = await request.json()
        except Exception:
            body = {}
        body = body if isinstance(body, dict) else {}
        if action not in ("cancel", "close", "move"):
            raise HTTPException(404, "acción desconocida")
        try:
            o = await viewer.act(order_id, action, body.get("field"), body.get("price"))
        except SimError as e:
            raise HTTPException(400, str(e))
        except KeyError:
            raise HTTPException(404, "orden no encontrada")
        return {"success": True, "order": o}

    @router.post("/api/stocks/exec/journal/sync")
    async def exec_journal_sync():
        """Pedir ya a Alpaca las ejecuciones de la cuenta (el bot las pide solo)."""
        if bot is None:
            raise HTTPException(503, "sin el bot")
        return await bot("POST", "/api/stocks/journal/sync")

    @router.get("/api/stocks/exec/state")
    async def exec_state(symbol: Optional[str] = None):
        if symbol and not SYMBOL_RE.match(symbol.upper()):
            raise HTTPException(400, "símbolo no válido")
        sym = symbol.upper() if symbol else None
        if ex.kind == "bot":
            st = await ex.bot.state(sym)
        else:
            if any(o["status"] in stock_sim.ACTIVE for o in ex.sim.orders):
                await ex.sim.advance()
            st = {**ex.sim.state(sym), "executor": "simulador"}
        return {"success": True, **st, "wanted": ex.wanted, "note": ex.note}

    @router.post("/api/stocks/exec/order")
    async def exec_order(request: Request):
        body = await request.json()
        if not isinstance(body, dict):
            raise HTTPException(400, "pedido no válido")
        body.pop("origin", None)                      # el panel: una orden manual (la semiautomática no pasa por aquí)
        try:
            o = await ex.place(body)
        except SimError as e:
            raise HTTPException(400, str(e))
        return {"success": True, "order": o if ex.kind == "bot" else ex.sim.public(o), "executor": ex.kind}

    @router.post("/api/stocks/exec/{order_id}/{action}")
    async def exec_action(order_id: str, action: str, request: Request):
        try:
            body = await request.json()
        except Exception:
            body = {}
        body = body if isinstance(body, dict) else {}
        if action not in ("cancel", "close", "move"):
            raise HTTPException(404, "acción desconocida")
        try:
            o = await ex.active.act(order_id, action, body.get("field"), body.get("price"))
        except SimError as e:
            raise HTTPException(400, str(e))
        except KeyError:
            raise HTTPException(404, "orden no encontrada")
        return {"success": True, "order": o if ex.kind == "bot" else ex.sim.public(o), "executor": ex.kind}

    return router
