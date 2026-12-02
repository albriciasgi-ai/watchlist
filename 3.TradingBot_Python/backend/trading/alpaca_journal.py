"""
alpaca_journal.py - Journal de los trades reales de acciones del bot, en Alpaca (30/11/2026, fase 8 del plan de acciones).

Como el de Bybit (trade_journal.py), pero Alpaca no da cierres armados: un trade sale de juntar las ejecuciones de la
accion, la primera que entra con la primera que sale (FIFO).
- Ejecuciones (fill): del WebSocket trade_updates y, lo que paso con el bot apagado o sin conexion, de las actividades
  FILL de la cuenta. Cada una se anota una vez: su orden y la cantidad acumulada de esa orden la identifican
  (order_id:cum_qty), venga de donde venga.
- Punto de partida (baseline): la primera vez que se activa una cuenta se anota lo que ya tenia abierto, con su precio
  promedio de Alpaca, y solo cuentan las ejecuciones posteriores. Esos trades quedan como "anterior".
- Orden de entrada del bot (meta): origen, fuente, patron, stop y objetivo iniciales, vigencia, ticket (cerrar antes del
  cierre) y cuenta. La ejecucion que abre un trade lo une a su orden: asi sabe su origen. Sin orden del bot, "externa".
- Stop y objetivo vistos en la cuenta (protect): el stop inicial de un trade sin orden del bot y sus cambios.
- Resultado: el bruto FIFO menos las tasas regulatorias de las ventas: la de la SEC por monto y la TAF de la FINRA por
  accion, con su tope, cada una redondeada al centavo por orden (asi las cobra Alpaca). Alpaca no cobra comision. Las
  tarifas salen de la configuracion: el resultado es estimado mientras haya tasas (fees_estimated).
- R: el resultado neto sobre (entrada - stop inicial) x cantidad cerrada, como en Bybit.

Archivo de eventos que solo se agregan (JSONL): una linea cortada por un apagon se salta al leer y nada se reescribe.
Los trades se arman al pedirlos.
"""
import json
import time
from collections import deque
from decimal import ROUND_CEILING, Decimal
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from .alpaca_client import dec


def now_ms() -> int:
    return int(time.time() * 1000)


def _ceil_cent(value: Decimal) -> Decimal:
    if value <= 0:
        return Decimal("0")
    return (value * 100).to_integral_value(rounding=ROUND_CEILING) / 100


def _norm(value: Any) -> str:
    d = dec(value)
    return format(d.normalize(), "f") if d is not None else ""


def _f(value: Optional[Decimal]) -> Optional[float]:
    return float(value) if value is not None else None


class AlpacaJournal:
    def __init__(self, path: Path, fees: Optional[Callable[[], Dict[str, float]]] = None):
        self.path = Path(path)
        self._fees = fees or (lambda: {})
        self._events: Optional[List[Dict[str, Any]]] = None
        self._fill_ids: set = set()
        self._fills_by_order: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
        self._last_protect: Dict[Tuple[str, str], Tuple[Any, Any]] = {}

    # ---------- archivo ----------
    def _load(self) -> List[Dict[str, Any]]:
        if self._events is None:
            events = []
            if self.path.exists():
                for line in self.path.read_text(encoding="utf-8").splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        event = json.loads(line)
                    except ValueError:
                        continue  # linea cortada por un apagon: se salta
                    if isinstance(event, dict) and event.get("type"):
                        events.append(event)
            self._events = events
            for e in events:
                self._index(e)
        return self._events

    def _index(self, e: Dict[str, Any]) -> None:
        if e.get("type") == "fill":
            self._fill_ids.add(e.get("fill_id"))
            self._fills_by_order.setdefault((e.get("account_id"), e.get("order_id")), []).append(e)
        elif e.get("type") == "protect":
            self._last_protect[(e.get("account_id"), e.get("symbol"))] = (e.get("stop"), e.get("target"))

    def _append(self, event: Dict[str, Any]) -> None:
        self._load()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.path, "a", encoding="utf-8") as f:
            f.write(json.dumps(event, ensure_ascii=False) + "\n")
            f.flush()
        self._events.append(event)
        self._index(event)

    # ---------- punto de partida ----------
    def baseline_at(self, account_id: Optional[str]) -> Optional[int]:
        for e in self._load():
            if e["type"] == "baseline" and e.get("account_id") == account_id:
                return e.get("at")
        return None

    def has_baseline(self, account_id: Optional[str]) -> bool:
        return self.baseline_at(account_id) is not None

    def record_baseline(self, account: Dict[str, Any], positions: List[Dict[str, Any]], at: Optional[int] = None) -> bool:
        """Lo que la cuenta ya tenia abierto la primera vez que se activo: [{symbol, side (Buy/Sell), qty, entry}]."""
        if self.has_baseline(account.get("id")):
            return False
        rows = []
        for p in positions or []:
            qty, entry = dec(p.get("qty")), dec(p.get("entry"))
            if qty and qty > 0 and p.get("symbol") and p.get("side") in ("Buy", "Sell"):
                rows.append({"symbol": p["symbol"], "side": p["side"], "qty": _norm(qty), "entry": _norm(entry) if entry else None})
        self._append({"type": "baseline", "account_id": account.get("id"), "account": account.get("name"),
                      "mode": account.get("mode"), "at": at or now_ms(), "positions": rows})
        return True

    # ---------- ejecuciones ----------
    def last_fill_at(self, account_id: Optional[str]) -> Optional[int]:
        last = None
        for e in self._load():
            if e["type"] == "fill" and e.get("account_id") == account_id:
                at = e.get("at") or 0
                last = at if last is None or at > last else last
        return last

    def record_fill(self, fill: Dict[str, Any], account: Optional[Dict[str, Any]]) -> bool:
        """
        Una ejecucion: {order_id, client_order_id, symbol, side (buy/sell/sell_short), qty, price, cum_qty, at, exec_id,
        source}. La misma, del WebSocket o de las actividades, se anota una vez. Devuelve si es nueva.
        """
        self._load()
        account_id = (account or {}).get("id")
        order_id = fill.get("order_id")
        qty, price, cum = dec(fill.get("qty")), dec(fill.get("price")), dec(fill.get("cum_qty"))
        if not order_id or not fill.get("symbol") or not qty or qty <= 0 or not price or price <= 0:
            return False
        fill_id = f"{account_id}:{order_id}:{_norm(cum) if cum is not None else 'x' + str(fill.get('exec_id') or fill.get('at'))}"
        if fill_id in self._fill_ids:
            return False
        exec_id = fill.get("exec_id")
        for e in self._fills_by_order.get((account_id, order_id), []):
            if exec_id and e.get("exec_id") == exec_id:
                return False
            # El mismo llenado con la cantidad acumulada atrasada: misma cantidad y precio, y nada acumulado de mas
            prev_cum = dec(e.get("cum_qty"))
            if (cum is not None and prev_cum is not None and cum <= prev_cum
                    and dec(e.get("qty")) == qty and dec(e.get("price")) == price):
                return False
        self._append({
            "type": "fill", "fill_id": fill_id, "account_id": account_id, "account": (account or {}).get("name"),
            "mode": (account or {}).get("mode"), "order_id": order_id, "client_order_id": fill.get("client_order_id") or None, "exec_id": exec_id or None,
            "symbol": fill["symbol"], "side": str(fill.get("side") or "").lower(), "qty": _norm(qty), "price": _norm(price),
            "cum_qty": _norm(cum) if cum is not None else None, "at": int(fill.get("at") or now_ms()),
            "source": fill.get("source") or "stream",
        })
        return True

    # ---------- orden de entrada del bot ----------
    def record_meta(self, meta: Dict[str, Any]) -> None:
        """La orden de entrada que envio el bot (con su id de Alpaca): origen, stop, objetivo, ticket, cuenta."""
        self._append({"type": "meta", "at": now_ms(), **meta})

    def meta_for(self, account_id: Optional[str], order_id: Optional[str]) -> Optional[Dict[str, Any]]:
        """La orden de entrada del bot con ese id, si la envio el."""
        for e in reversed(self._load()):
            if e["type"] == "meta" and e.get("account_id") == account_id and order_id and e.get("order_id") == order_id:
                return e
        return None

    def latest_meta(self, account_id: Optional[str], symbol: str, since: int = 0) -> Optional[Dict[str, Any]]:
        """La ultima orden de entrada del bot en esa accion desde `since` (ms)."""
        for e in reversed(self._load()):
            if (e["type"] == "meta" and e.get("account_id") == account_id and e.get("symbol") == symbol
                    and (e.get("at") or 0) >= since):
                return e
        return None

    # ---------- stop y objetivo vistos ----------
    def record_protect(self, account_id: Optional[str], symbol: str, side: str, stop: Optional[float],
                       target: Optional[float], at: Optional[int] = None) -> bool:
        """El stop y el objetivo de una posicion, si cambiaron desde lo ultimo anotado."""
        self._load()
        key = (account_id, symbol)
        if self._last_protect.get(key) == (stop, target):
            return False
        self._append({"type": "protect", "account_id": account_id, "symbol": symbol, "side": side, "stop": stop,
                      "target": target, "at": at or now_ms()})
        return True

    # ---------- notas ----------
    def exists(self, trade_id: str) -> bool:
        return trade_id in self._build()

    def add_note(self, trade_id: str, text: str) -> None:
        self._append({"type": "note", "trade_id": trade_id, "text": text, "at": now_ms()})

    # ---------- tasas ----------
    def _order_fees(self, fills: List[Dict[str, Any]]) -> Dict[Tuple[str, str], Decimal]:
        """Tasas de cada orden de venta: SEC por monto y TAF por accion (con tope), redondeadas al centavo."""
        rates = self._fees() or {}
        sec = Decimal(str(rates.get("sec_fee_rate") or 0))
        taf = Decimal(str(rates.get("taf_per_share") or 0))
        taf_max = Decimal(str(rates.get("taf_max") or 0))
        cat = Decimal(str(rates.get("cat_fee_per_share") or 0))
        totals: Dict[Tuple[str, str], List[Decimal]] = {}
        for f in fills:
            if not f["side"].startswith("sell"):
                continue
            t = totals.setdefault((f.get("account_id"), f.get("order_id")), [Decimal("0"), Decimal("0")])
            q, p = dec(f["qty"]), dec(f["price"])
            t[0] += q * p
            t[1] += q
        out = {}
        for key, (notional, qty) in totals.items():
            taf_fee = qty * taf
            if taf_max > 0:
                taf_fee = min(taf_fee, taf_max)
            out[key] = _ceil_cent(notional * sec) + _ceil_cent(taf_fee) + _ceil_cent(qty * cat)
        return out

    # ---------- lectura ----------
    def _build(self) -> Dict[str, Dict[str, Any]]:
        events = self._load()
        fills = [e for e in events if e["type"] == "fill"]
        metas: Dict[Tuple[Any, Any], Dict[str, Any]] = {}
        for e in events:
            if e["type"] == "meta":
                if e.get("order_id"):
                    metas[(e.get("account_id"), e["order_id"])] = e
                if e.get("client_order_id"):
                    metas[(e.get("account_id"), "cid:" + e["client_order_id"])] = e
        baselines: Dict[Any, Dict[str, Any]] = {}
        for e in events:
            if e["type"] == "baseline" and e.get("account_id") not in baselines:
                baselines[e.get("account_id")] = e
        protects: Dict[Tuple[Any, Any], List[Dict[str, Any]]] = {}
        for e in events:
            if e["type"] == "protect":
                protects.setdefault((e.get("account_id"), e.get("symbol")), []).append(e)
        order_fees = self._order_fees(fills)
        order_qty: Dict[Tuple[Any, Any], Decimal] = {}
        for f in fills:
            key = (f.get("account_id"), f.get("order_id"))
            order_qty[key] = order_qty.get(key, Decimal("0")) + dec(f["qty"])

        def fee_of(f: Dict[str, Any], part: Decimal) -> Decimal:
            key = (f.get("account_id"), f.get("order_id"))
            total = order_fees.get(key)
            if not total:
                return Decimal("0")
            return total * part / order_qty[key]

        trades: Dict[str, Dict[str, Any]] = {}

        def open_trade(account_id, account_name, mode, symbol, side, at, *, pre_existing=False, fill=None) -> Dict[str, Any]:
            trade_id = f"alpaca:{symbol}-{side}-{at}"
            n = 2
            while trade_id in trades:
                trade_id = f"alpaca:{symbol}-{side}-{at}-{n}"
                n += 1
            meta = None
            if fill is not None:
                meta = metas.get((account_id, fill.get("order_id"))) or (
                    metas.get((account_id, "cid:" + fill["client_order_id"])) if fill.get("client_order_id") else None)
            t = {
                "trade_id": trade_id, "broker": "alpaca", "symbol": symbol, "side": side, "account_id": account_id,
                "account": account_name, "mode": mode, "opened_at": at, "pre_existing": pre_existing,
                "origin": (meta or {}).get("origin") or ("anterior" if pre_existing else "externa"),
                "source": (meta or {}).get("source"), "pattern": (meta or {}).get("pattern"),
                "open_order_id": fill.get("order_id") if fill else None,
                "open_order_link_id": (fill or {}).get("client_order_id") or (meta or {}).get("client_order_id"),
                "meta_stop": (meta or {}).get("stop"), "meta_target": (meta or {}).get("target"),
                "eod": (meta or {}).get("eod"), "timeframe": (meta or {}).get("timeframe"),
                "time_in_force": (meta or {}).get("time_in_force"),
                "_entries": [], "_open_fee": Decimal("0"), "closes": [], "notes": [], "changes": [],
            }
            trades[trade_id] = t
            return t

        groups: Dict[Tuple[Any, Any], List[Dict[str, Any]]] = {}
        for f in fills:
            groups.setdefault((f.get("account_id"), f["symbol"]), []).append(f)
        # Las acciones con algo abierto al anotar el punto de partida, aunque no tengan ejecuciones despues
        for account_id, base in baselines.items():
            for p in base.get("positions") or []:
                groups.setdefault((account_id, p["symbol"]), [])

        for (account_id, symbol), group in groups.items():
            base = baselines.get(account_id)
            base_at = base.get("at") if base else None
            group.sort(key=lambda f: (f.get("at") or 0, dec(f.get("cum_qty") or 0) or 0))
            lots: deque = deque()
            trade = None
            if base:
                for p in base.get("positions") or []:
                    if p["symbol"] == symbol:
                        trade = open_trade(account_id, base.get("account"), base.get("mode"), symbol, p["side"],
                                           base_at, pre_existing=True)
                        price = dec(p.get("entry"))
                        lots.append([dec(p["qty"]), price])
                        trade["_entries"].append((dec(p["qty"]), price))
            for f in group:
                at = f.get("at") or 0
                if base_at is not None and at < base_at:
                    continue  # anterior al punto de partida: ya esta en lo que habia abierto
                q, px = dec(f["qty"]), dec(f["price"])
                fside = "Buy" if f["side"] == "buy" else "Sell"
                if trade is None:
                    trade = open_trade(account_id, f.get("account"), f.get("mode"), symbol, fside, at, fill=f)
                if fside == trade["side"]:
                    lots.append([q, px])
                    trade["_entries"].append((q, px))
                    if fside == "Sell":
                        trade["_open_fee"] += fee_of(f, q)  # un corto abre vendiendo: paga sus tasas al entrar
                    continue
                remaining = q
                matched = Decimal("0")
                cost = Decimal("0")
                gross = Decimal("0")
                while remaining > 0 and lots:
                    lot = lots[0]
                    m = min(remaining, lot[0])
                    lot_px = lot[1] if lot[1] is not None else px
                    gross += (px - lot_px) * m if trade["side"] == "Buy" else (lot_px - px) * m
                    cost += lot_px * m
                    matched += m
                    lot[0] -= m
                    remaining -= m
                    if lot[0] <= 0:
                        lots.popleft()
                if matched > 0:
                    fee = fee_of(f, matched) if fside == "Sell" else Decimal("0")
                    trade["closes"].append({
                        "close_id": f.get("fill_id"), "order_id": f.get("order_id"), "qty": float(matched),
                        "entry": float(cost / matched), "exit": float(px), "gross": float(gross), "fee": float(fee),
                        "pnl": float(gross - fee), "closed_at": at, "estimated": fee > 0,
                    })
                if not lots:
                    trade["_done"] = True
                    trade = None
                if remaining > 0:
                    # Da vuelta: lo que sobra abre otro trade del otro lado, al mismo precio
                    trade = open_trade(account_id, f.get("account"), f.get("mode"), symbol, fside, at, fill=f)
                    lots.append([remaining, px])
                    trade["_entries"].append((remaining, px))
                    if fside == "Sell":
                        trade["_open_fee"] += fee_of(f, remaining)

        notes: Dict[str, List[Dict[str, Any]]] = {}
        for e in events:
            if e["type"] == "note":
                notes.setdefault(e.get("trade_id"), []).append({"text": e.get("text"), "at": e.get("at")})

        for t in trades.values():
            entries = t.pop("_entries")
            size = sum((q for q, _ in entries), Decimal("0"))
            priced = [(q, p) for q, p in entries if p is not None]
            priced_qty = sum((q for q, _ in priced), Decimal("0"))
            entry = (sum((q * p for q, p in priced), Decimal("0")) / priced_qty) if priced_qty > 0 else None
            closes = t["closes"]
            closed_qty = sum(c["qty"] for c in closes)
            open_fee = t.pop("_open_fee")
            done = t.pop("_done", False)
            t["size"] = float(size)
            t["entry"] = _f(entry)
            t["closed_qty"] = closed_qty
            t["status"] = "closed" if done else "open"
            share = Decimal(str(closed_qty)) / size if size > 0 else Decimal("0")
            open_fee_part = open_fee * share
            realized = sum(c["pnl"] for c in closes) - float(open_fee_part)
            t["fees"] = round(float(open_fee_part) + sum(c["fee"] for c in closes), 6)
            t["pnl"] = round(realized, 6) if closes else None
            t["pnl_estimated"] = t["fees"] > 0
            t["fees_estimated"] = t["fees"] > 0
            t["exit"] = (sum(c["exit"] * c["qty"] for c in closes) / closed_qty) if closed_qty else None
            t["closed_at"] = max(c["closed_at"] for c in closes) if (closes and done) else None
            end = t["closed_at"] or now_ms()
            # Stop y objetivo: los de la orden del bot; sin ella, los primeros que se vieron en la cuenta
            seen = [p for p in protects.get((t["account_id"], t["symbol"]), [])
                    if (t["opened_at"] or 0) - 5000 <= (p.get("at") or 0) <= end]
            first_stop = next((p.get("stop") for p in seen if p.get("stop")), None)
            first_target = next((p.get("target") for p in seen if p.get("target")), None)
            t["initial_stop_loss"] = t.pop("meta_stop") or first_stop
            t["initial_take_profit"] = t.pop("meta_target") or first_target
            t["stop_loss"] = seen[-1].get("stop") if seen else t["initial_stop_loss"]
            t["take_profit"] = seen[-1].get("target") if seen else t["initial_take_profit"]
            t["changes"] = [{"at": p.get("at"), "stop_loss": p.get("stop"), "take_profit": p.get("target")} for p in seen]
            t["notes"] = notes.get(t["trade_id"], [])
            start = t.get("opened_at")
            t["duration_min"] = (round((t["closed_at"] - start) / 60000, 1)
                                 if t["closed_at"] and start and not t.get("pre_existing") else None)
            sl = t.get("initial_stop_loss")
            risk = abs(t["entry"] - sl) * closed_qty if (sl and t.get("entry") and closed_qty) else None
            t["risk"] = round(risk, 6) if risk else None
            t["r"] = round(t["pnl"] / risk, 3) if (risk and t["pnl"] is not None) else None
        return trades

    def trades(self, days: int = 30, symbol: Optional[str] = None, account: Optional[str] = None) -> List[Dict[str, Any]]:
        since = now_ms() - days * 86400000
        out = []
        for t in self._build().values():
            last = t.get("closed_at") or t.get("opened_at") or 0
            if t["status"] == "closed" and last < since:
                continue
            if symbol and t["symbol"] != symbol:
                continue
            if account and t.get("account_id") != account:
                continue
            out.append(t)
        return sorted(out, key=lambda t: (t["status"] != "open", -(t.get("closed_at") or t.get("opened_at") or 0)))

    def open_trade(self, account_id: Optional[str], symbol: str) -> Optional[Dict[str, Any]]:
        """El trade abierto de esa accion en esa cuenta (el mas nuevo), o None."""
        found = [t for t in self._build().values()
                 if t["status"] == "open" and t["symbol"] == symbol and t.get("account_id") == account_id]
        return max(found, key=lambda t: t.get("opened_at") or 0) if found else None
