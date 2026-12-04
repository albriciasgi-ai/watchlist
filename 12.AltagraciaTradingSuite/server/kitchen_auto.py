# kitchen_auto.py - La semiautomatica de la central de estrategias (28/11/2026): el usuario deja listo un ticket por
# estrategia armada y moneda (lados, tamano fijo o por riesgo, stop y objetivo) y, cuando el vigilante (kitchen_watch.py)
# anota una senal, la orden va sola al bot por el mismo camino del panel de trading (bot_routes.trade_payload y
# /api/trade/manual del bot), con origen CENTRAL.
#
# Un ticket vale hasta que el usuario lo quita: no vence solo. Cada senal queda anotada con lo que se hizo, se opere o no.
#
# Frenos (cualquiera deja la senal en "solo aviso"):
#   - el interruptor general y el del ticket; el lado que el ticket permite;
#   - la senal llego tarde (mas de una vela, o mas de `late_s` segundos tras el cierre), con un hueco en las velas, con
#     el order flow atrasado o con bloques de la estrategia que no cuentan en vivo;
#   - el precio se alejo mas de `max_move_atr` ATR del cierre de la vela de la senal;
#   - ya hay una posicion o una orden en esa moneda (una posicion por moneda), o el bot esta en pausa o no responde;
#   - se llego al tope de ordenes por dia (UTC).
# Con el tamano por riesgo, lo que se arriesga incluye la comision de entrada y la de salida en el stop (monedas).
# Siempre con stop y objetivo. La clave de la senal viaja al bot (`client_key`): el no ejecuta dos veces la misma.
#
#   GET  /api/central/auto            configuracion, tickets y ordenes de hoy
#   POST /api/central/auto/config     {"enabled", "max_per_day", "late_s", "max_move_atr", "real"}; encender pide confirm
#                                     (ARMAR_SEMIAUTOMATICA; el permiso de operar en Real, OPERAR_EN_REAL)
#   POST /api/central/auto/ticket     {"arm", "symbol", ...ticket, "confirm": "ARMAR_SEMIAUTOMATICA"}
#   POST /api/central/auto/ticket/off {"arm", "symbol"}: quita un ticket
#   POST /api/central/auto/off        apaga todo: el interruptor general, cada ticket y cada automatica (sin palabra:
#                                     frenar es libre)
#
# Acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 5): la senal de una accion va al simulador de la suite
# (stock_sim.py), nunca al bot de Bybit ni a Alpaca: una orden a mercado en acciones enteras, con su stop y su objetivo y
# «cerrar antes del cierre», que se llena con los trades reales que siguen al reloj en diferido. Los frenos son los mismos
# (el precio es el del reloj) mas los del simulador (la bolsa abierta, una orden o posicion por accion). Queda en el
# journal de entrenamiento con el origen CENTRAL y el nombre de la estrategia.
#
# La automatica (02/12/2026, paso 5 del plan de la central, docs/PLAN_CENTRAL_ESTRATEGIAS.md): en lugar de un ticket por
# moneda, un interruptor por estrategia armada. Cada senal de esa estrategia, en cualquiera de sus monedas, sale con la
# capa «Salida» de la version armada (stop, objetivo y tamano), la misma que juzga el backtesting global de App 1. Pasa
# por los mismos frenos y el mismo tope del dia, y pide encendido el interruptor general. Un ticket de una moneda manda
# sobre ella: con su propia salida, o apagado, sin orden en esa moneda.
#   POST /api/central/auto/strategy   {"arm", "on": true, "confirm": "ARMAR_AUTOMATICA"} | {"arm", "on": false}
#
# Operar en Real (02/12/2026, pedido del usuario: «quiero poder cambiar facilmente de demo a real, sin codificar
# nuevamente»): la central (tickets y automatica) solo envia con una cuenta de practica activa en el bot (Demo o testnet
# de Bybit; paper de Alpaca si las acciones van al bot), salvo que este encendido el permiso `real` de la configuracion.
# Encenderlo pide "confirm": "OPERAR_EN_REAL"; apagarlo, no, y «apagar todo» tambien lo apaga. Con el permiso apagado, una
# senal con la cuenta Real activa, o sin saber cual esta activa, solo avisa. Pasar de Demo a Real es entonces activar la
# cuenta Real en el bot (Bot > Configuracion y riesgo > Cuentas), con el permiso encendido.
#
# Largo y corto en la misma vela (02/12/2026): el vigilante marca las dos senales (`both`) y ninguna abre, con ticket o en
# automatica, como el backtesting global (H19) y la cocina de App 1.
#
# Datos en data/kitchen/auto.json. Ninguna estrategia ha pasado las tres fases del probador: de fabrica todo esta apagado
# y el origen CENTRAL viene bloqueado en el bot.
import asyncio
import json
import logging
import math
import re
import time
from datetime import datetime, timezone

import numpy as np
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

import kitchen      # App 1: signal_plan, la misma cuenta de la orden que hace la cocina
import bot_routes
import swing_watch

logger = logging.getLogger("suite.kitchen.auto")

ORIGIN = "CENTRAL"
CONFIRM = "ARMAR_SEMIAUTOMATICA"
CONFIRM_AUTO = "ARMAR_AUTOMATICA"
CONFIRM_REAL = "OPERAR_EN_REAL"
# Las cuentas de practica: sin el permiso `real`, la central solo envia con una de ellas activa en el bot
PRACTICE_MODES = ("demo", "testnet", "paper")
DEFAULTS = {"enabled": False, "max_per_day": 5, "late_s": 90, "max_move_atr": 0.5, "real": False}
LIMITS = {"max_per_day": (1, 50), "late_s": (10, 600), "max_move_atr": (0.05, 3.0)}
SIDES = ("both", "long", "short")
SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,20}USDT$")
# En las monedas, el riesgo del ticket incluye la comision taker de entrada y de salida (02/12/2026, pedido del usuario:
# dos stops en Demo costaron 13 y 15 USDT con 10 de riesgo). Las acciones van al simulador sin comision
TAKER_FEE = kitchen.rt.TAKER_FEE
SENT = ("sent", "unknown")       # lo que cuenta para el tope del dia: una orden que salio o que pudo salir


def _now_ms() -> int:
    return int(time.time() * 1000)


def _num(value, name, lo, hi, integer=False):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not lo <= value <= hi:
        raise ValueError(f"{name} va de {lo} a {hi}")
    return int(value) if integer else float(value)


def practice_mode(status) -> str:
    """El modo de la cuenta activa segun el bot: demo, testnet o live en Bybit (/api/status), paper o live en Alpaca
    (/api/stocks/status). Vacio si no lo dice."""
    if not isinstance(status, dict):
        return ""
    account = status.get("account") if isinstance(status.get("account"), dict) else {}
    return str(status.get("mode") or account.get("mode") or "").lower()


def clean_ticket(body: dict) -> dict:
    """El ticket: que lados opera, el tamano y la salida (con los nombres y los rangos de la capa «Salida» de la cocina)."""
    sides = body.get("sides", "both")
    if sides not in SIDES:
        raise ValueError("sides es both, long o short")
    if body.get("stop") not in kitchen.EXIT_STOPS:
        raise ValueError("stop es atr, candle, zone o swing")
    if body.get("sizeMode") not in ("risk", "fixed"):
        raise ValueError("sizeMode es risk o fixed")
    # test (04/12/2026, pedido del usuario): los trades de este ticket son de prueba; el journal los marca y no los cuenta
    out = {"sides": sides, "stop": body["stop"], "sizeMode": body["sizeMode"], "test": body.get("test") is True}
    for key, (_, lo, hi) in kitchen.EXIT_LIMITS.items():
        out[key] = _num(body.get(key), key, lo, hi)
    return out


class KitchenAuto:
    def __init__(self, folder: Path, watch, bot, price, now=None, sim=None, on_test=None):
        self.path = Path(folder) / "auto.json"
        self.watch = watch
        self.sim = sim             # el simulador de acciones (stock_sim.StockSim): las senales de una accion van a el
        self._bot = bot            # async (metodo, ruta, **kw) -> dict; HTTPException si el bot dice que no o no responde
        self._price = price        # async (moneda) -> ultimo precio
        self._now = now or _now_ms
        # on_test(order_id, order_link_id): una orden de prueba que salio (04/12/2026), para que el journal la marque
        self._on_test = on_test
        self.error = None
        # El tope del dia con senales a la vez (03/12/2026): el vigilante evalua hasta 3 estrategias en paralelo y cada
        # una veia el tope antes de que la anterior anotara su orden. Ahora se decide una a la vez: el vigilante anota lo
        # que devuelve on_signal sin esperar nada, asi que la siguiente ya ve la anterior al tomar el turno
        self._send_lock = None
        # Lo enviado hoy, en disco (03/12/2026): el tope contaba solo las senales que el vigilante guarda en memoria (las
        # ultimas LOG_MEMORY); con muchas, las ordenes de la manana dejaban de contar. Dia UTC, como signals_today
        self.sent_path = Path(folder) / "auto_sent.json"
        self._sent = {"day": None, "keys": []}
        self._load_sent()
        self.config, self.tickets = dict(DEFAULTS), {}
        self.automatic = {}        # id de lo armado -> {"arm", "on", "created_at"}: la automatica de esa estrategia
        self._load()
        watch.listeners.append(self.on_signal)

    # --- disco ---
    def _load(self):
        if not self.path.exists():
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            cfg = raw.get("config") or {}
            self.config = {"enabled": cfg.get("enabled") is True,
                           **{k: _num(cfg.get(k, DEFAULTS[k]), k, *LIMITS[k], integer=k != "max_move_atr") for k in LIMITS},
                           "real": cfg.get("real") is True}
            self.tickets = {k: {**clean_ticket(t), "arm": t["arm"], "symbol": t["symbol"], "on": t.get("on") is True,
                                "created_at": t.get("created_at")}
                            for k, t in (raw.get("tickets") or {}).items()}
            automatic = raw.get("automatic") or {}
            if not isinstance(automatic, dict):
                raise ValueError("automatic no es un objeto")
            self.automatic = {k: {"arm": k, "on": a["on"] is True, "created_at": a.get("created_at"), "test": a.get("test") is True}
                              for k, a in automatic.items() if isinstance(k, str) and k and a["arm"] == k}
        except (ValueError, OSError, KeyError, AttributeError, TypeError) as e:
            # Un archivo ilegible deja todo apagado: nunca se opera con una configuracion a medias
            self.error = f"auto.json ilegible: {e}"[:200]
            self.config, self.tickets, self.automatic = dict(DEFAULTS), {}, {}

    def _save(self):
        swing_watch._write_atomic(self.path, json.dumps({"config": self.config, "tickets": self.tickets, "automatic": self.automatic},
                                                        indent=1, ensure_ascii=False))
        self.error = None

    # --- lo que cambia el usuario ---
    def set_config(self, body: dict) -> dict:
        cfg = dict(self.config)
        for key in ("enabled", "real"):
            if key in body:
                if not isinstance(body[key], bool):
                    raise ValueError(f"{key} es true o false")
                cfg[key] = body[key]
        for key in LIMITS:
            if key in body:
                cfg[key] = _num(body[key], key, *LIMITS[key], integer=key != "max_move_atr")
        self.config = cfg
        self._save()
        return cfg

    def set_ticket(self, body: dict) -> dict:
        arm, symbol = body.get("arm"), body.get("symbol")
        entry = next((a for a in self.watch.armed if a["id"] == arm), None)
        if entry is None:
            raise ValueError("esa estrategia no esta armada")
        if not isinstance(symbol, str) or not (SYMBOL_RE.match(symbol) or self.watch.is_stock(symbol)) \
                or symbol not in self.watch.symbols_of(entry):
            raise ValueError("esa moneda no esta entre las de la estrategia armada")
        ticket = {**clean_ticket(body), "arm": arm, "symbol": symbol, "on": body.get("on") is not False, "created_at": self._now()}
        self.tickets[f"{arm}|{symbol}"] = ticket
        self._save()
        return ticket

    def drop_ticket(self, arm, symbol) -> bool:
        if self.tickets.pop(f"{arm}|{symbol}", None) is None:
            return False
        self._save()
        return True

    def set_automatic(self, body: dict) -> dict:
        """Enciende o apaga la automatica de una estrategia armada. Encendida, cada senal sale con la salida de esa version
        exacta, en todas sus monedas; apagada, se quita (no tiene nada que conservar)."""
        arm = body.get("arm")
        entry = next((a for a in self.watch.armed if a["id"] == arm), None)
        if entry is None:
            raise ValueError("esa estrategia no esta armada")
        if body.get("on") is False:
            if self.automatic.pop(arm, None) is not None:
                self._save()
            return {"arm": arm, "on": False}
        if self.exit_of(entry["strategy"], entry["v"]) is None:
            raise ValueError("la version armada ya no esta guardada: no hay de donde tomar su salida")
        item = {"arm": arm, "on": True, "created_at": self._now(), "test": body.get("test") is True}
        self.automatic[arm] = item
        self._save()
        return item

    def exit_of(self, strategy, v):
        """La capa «Salida» de una version guardada (con sus valores de fabrica si no la trae), o None si ya no existe."""
        try:
            _, version = self.watch.store.version(strategy, v)
        except Exception:
            return None
        if not isinstance(version, dict):
            return None
        return kitchen.clean_exit((version.get("doc") or {}).get("exit"))

    def all_off(self) -> int:
        """El boton de desarmar todo: apaga el interruptor general, cada ticket, cada automatica y el permiso de operar
        en Real. Los tickets quedan escritos, apagados."""
        on = sum(1 for t in self.tickets.values() if t["on"]) + sum(1 for a in self.automatic.values() if a["on"])
        self.config["enabled"] = False
        self.config["real"] = False
        for t in self.tickets.values():
            t["on"] = False
        self.automatic = {}
        self._save()
        return on

    def prune(self):
        """Los tickets y la automatica de lo que ya no esta armado se van con ello."""
        alive = {(a["id"], s) for a in self.watch.armed for s in self.watch.symbols_of(a)}
        armed = {a["id"] for a in self.watch.armed}
        gone = [k for k, t in self.tickets.items() if (t["arm"], t["symbol"]) not in alive]
        for k in gone:
            del self.tickets[k]
        lost = [k for k in self.automatic if k not in armed]
        for k in lost:
            del self.automatic[k]
        if gone or lost:
            self._save()
        return len(gone) + len(lost)

    # --- la senal ---
    def _today(self) -> str:
        return datetime.fromtimestamp(self._now() / 1000, tz=timezone.utc).strftime("%Y-%m-%d")

    def _load_sent(self):
        try:
            raw = json.loads(self.sent_path.read_text(encoding="utf-8")) if self.sent_path.exists() else {}
            keys = raw.get("keys") if isinstance(raw, dict) else None
            if isinstance(raw.get("day"), str) and isinstance(keys, list):
                self._sent = {"day": raw["day"], "keys": [k for k in keys if isinstance(k, str)]}
        except (ValueError, OSError, AttributeError):
            pass   # ilegible: queda lo que el vigilante tenga anotado (el tope nunca cuenta de menos que antes)

    def _note_sent(self, key: str):
        today = self._today()
        if self._sent["day"] != today:
            self._sent = {"day": today, "keys": []}
        if key not in self._sent["keys"]:
            self._sent["keys"].append(key)
            try:
                swing_watch._write_atomic(self.sent_path, json.dumps(self._sent, ensure_ascii=False))
            except OSError as e:
                self.error = f"no se pudo guardar lo enviado hoy: {e}"[:200]

    def sent_today(self) -> int:
        """Las ordenes que salieron (o pudieron salir) hoy: las del registro en disco y las que el vigilante anoto."""
        noted = {s.get("key") for s in self.watch.signals_today(
            lambda s: any(a.get("kind") == "auto" and a.get("status") in SENT for a in s["actions"]))}
        own = set(self._sent["keys"]) if self._sent["day"] == self._today() else set()
        return len((noted | own) - {None})

    def _skip(self, why, **more):
        return {"kind": "auto", "status": "skipped", "why": why, **more}

    async def on_signal(self, signal: dict):
        """Lo que se hace con una senal recien anotada. None si no hay ticket ni automatica para ella (solo se registro).
        Un ticket de la moneda manda sobre la automatica de su estrategia: con su propia salida, o apagado, sin orden."""
        ticket = self.tickets.get(f"{signal['arm']}|{signal['symbol']}")
        automatic = self.automatic.get(signal["arm"])
        if ticket is None and not (automatic and automatic["on"]):
            return None
        via = "ticket" if ticket is not None else "auto"
        skip = lambda why, **more: self._skip(why, via=via, **more)   # noqa: E731
        side = "long" if signal["side"] > 0 else "short"
        if ticket is not None and not ticket["on"]:
            return skip("el ticket esta apagado")
        if not self.config["enabled"]:
            return skip("la semiautomatica esta apagada")
        if signal.get("both"):
            # Como la cocina y el backtesting global (H19): la vela no dice hacia donde va, y no se abre ninguno (02/12),
            # ni con ticket ni en automatica
            return skip("largo y corto en la misma vela: no abre ninguno")
        if ticket is not None and ticket["sides"] not in ("both", side):
            return skip(f"el ticket solo opera {'largos' if ticket['sides'] == 'long' else 'cortos'}")
        if signal.get("late") or signal.get("delay_ms", 0) > self.config["late_s"] * 1000:
            return skip("la senal llego tarde")
        if signal.get("gap"):
            return skip("falta alguna vela reciente: hueco en los datos")
        if signal.get("flow_late"):
            return skip("el order flow de la vela no habia llegado")
        if signal.get("unavailable"):
            return skip("la estrategia tiene bloques que no cuentan en vivo")
        if self._send_lock is None:
            self._send_lock = asyncio.Lock()
        test = bool(ticket["test"]) if ticket is not None else bool(automatic.get("test"))
        async with self._send_lock:
            out = await self._decide(signal, ticket, via, side, skip)
            if out and out.get("status") in SENT and signal.get("key"):
                self._note_sent(signal["key"])
            if out and test and out.get("status") in SENT:
                out["test"] = True
                if self._on_test is not None and (out.get("order_id") or out.get("order_link_id")):
                    try:
                        self._on_test(out.get("order_id"), out.get("order_link_id"))
                    except Exception as e:  # nunca frena el envio
                        self.error = f"no se pudo anotar la orden de prueba: {e}"[:200]
            return out

    async def _decide(self, signal, ticket, via, side, skip):
        """El tope, la salida, los frenos con el precio y el bot, y el envio: una senal a la vez (ver _send_lock)."""
        if self.sent_today() >= self.config["max_per_day"]:
            return skip(f"tope de {self.config['max_per_day']} ordenes por dia")
        # La salida: la del ticket, o la capa «Salida» de la version armada (la automatica)
        exit_ = ticket if ticket is not None else self.exit_of(signal["strategy"], signal["v"])
        if exit_ is None:
            return skip("la version armada ya no esta guardada: sin su salida")
        if self.watch.is_stock(signal["symbol"]):
            return await self._to_sim(signal, exit_, side, via)
        try:
            price = float(await self._price(signal["symbol"]))
        except Exception as e:
            return skip(f"sin precio de Bybit ({type(e).__name__})")
        atr = signal.get("atr") or 0
        if not atr > 0:
            return skip("la senal no trae ATR: no se puede poner el stop")
        if abs(price - signal["close"]) > self.config["max_move_atr"] * atr:
            return skip(f"el precio se alejo mas de {self.config['max_move_atr']} ATR del cierre de la senal", price=price)
        plan = kitchen.signal_plan(exit_, {"side": signal["side"], "atr": atr, "zone": signal.get("zone"), "swing": signal.get("swing")},
                                   {"low": signal.get("low"), "high": signal.get("high")}, price, fee=TAKER_FEE)
        if not plan["ok"]:
            return skip(plan["why"], price=price)
        # Una posicion por moneda: ni posicion abierta ni orden esperando, en cualquier lado
        try:
            status = await self._bot("GET", "/api/status")
            if status.get("trading_paused"):
                return skip("el bot esta en pausa")
            if not self.config["real"]:
                # Sin el permiso de operar en Real, la central solo envia con una cuenta de practica activa en el bot
                mode = practice_mode(status)
                if mode not in PRACTICE_MODES:
                    return skip("la cuenta activa del bot es Real y la central solo opera en Demo: Real se permite en el tablero"
                                if mode in ("live", "real") else "el bot no dice cual es su cuenta activa: la central solo opera en Demo", price=price)
            positions = (await self._bot("GET", "/api/positions", params={"all": "true"})).get("positions") or []
            if any(p.get("symbol") == signal["symbol"] and float(p.get("size") or 0) > 0 for p in positions):
                return skip("ya hay una posicion en esa moneda")
            orders = (await self._bot("GET", "/api/orders/open", params={"symbol": signal["symbol"]})).get("orders") or []
            if orders:
                return skip("ya hay una orden esperando en esa moneda")
        except HTTPException as e:
            return skip(f"el bot no responde ({e.status_code}): {e.detail}"[:200])
        label = f"{signal['name']} v{signal['v']}"[:60]
        try:
            payload = bot_routes.trade_payload({
                "symbol": signal["symbol"], "side": "Buy" if side == "long" else "Sell", "order_type": "Market",
                "quantity": plan["quantity"], "stop_loss": plan["stop"], "take_profit": plan["target"], "current_price": price})
        except HTTPException as e:
            return skip(f"la orden no es valida: {e.detail}", price=price)
        payload.update(origin=ORIGIN, pattern=label, client_key=signal["key"])
        if not self.config["real"]:
            # El bot lo comprueba con la cuenta con que de verdad envia (03/12/2026): la de arriba se leyo antes de pedir
            # las posiciones y las ordenes, y pudo pasar a Real entre tanto. Un bot de antes del 03/12 lo ignora
            payload["practice_only"] = True
        sent = {"price": price, "stop": plan["stop"], "target": plan["target"], "quantity": plan["quantity"], "side": side,
                "stop_from": plan["from"], "strategy": signal["strategy"], "v": signal["v"], "via": via}
        try:
            out = await self._bot("POST", "/api/trade/manual", json=payload)
        except HTTPException as e:
            # 4xx: el bot dijo que no y nada salio. 5xx: no se sabe; una orden pudo salir, y cuenta para el tope
            status = "failed" if 400 <= e.status_code < 500 else "unknown"
            return {"kind": "auto", "status": status, "why": f"{e.status_code}: {e.detail}"[:200], **sent}
        status = out.get("status")
        if out.get("success") and status != "unknown":
            return {"kind": "auto", "status": "sent", "order_id": out.get("order_id"), "order_link_id": out.get("order_link_id"),
                    "bot_status": status, **sent}
        if status == "unknown":
            return {"kind": "auto", "status": "unknown", "why": str(out.get("message") or "resultado desconocido")[:200], **sent}
        return {"kind": "auto", "status": "failed", "why": str(out.get("message") or status or "el bot no la acepto")[:200], **sent}

    async def _to_sim(self, signal: dict, exit_: dict, side: str, via: str = "ticket"):
        """Una accion: la orden va al simulador (fase 5), con los frenos de siempre al precio del reloj."""
        skip = lambda why, **more: self._skip(why, via=via, **more)   # noqa: E731
        if self.sim is None:
            return skip("sin el simulador de acciones")
        import stock_sim                      # aqui: el modulo del simulador no se carga si no hay acciones
        to_bot = getattr(self.sim, "kind", "simulador") == "bot"
        if to_bot and not self.config["real"]:
            # Con el bot, la orden va a Alpaca: sin el permiso de operar en Real, solo en una cuenta paper
            try:
                mode = practice_mode(await self._bot("GET", "/api/stocks/status"))
            except HTTPException as e:
                return skip(f"el bot no responde ({e.status_code}): {e.detail}"[:200])
            if mode not in PRACTICE_MODES:
                return skip("la cuenta activa de Alpaca es live y la central solo opera en paper: live se permite en el tablero"
                            if mode in ("live", "real") else "el bot no dice cual es la cuenta activa de Alpaca: la central solo opera en paper")
        try:
            price = await self.sim.last_price(signal["symbol"])
        except Exception as e:
            return skip(f"sin precio de la accion al reloj ({type(e).__name__})")
        if not price:
            return skip("sin precio de la accion al reloj")
        atr = signal.get("atr") or 0
        if not atr > 0:
            return skip("la senal no trae ATR: no se puede poner el stop")
        if abs(price - signal["close"]) > self.config["max_move_atr"] * atr:
            return skip(f"el precio se alejo mas de {self.config['max_move_atr']} ATR del cierre de la senal", price=price)
        plan = kitchen.signal_plan(exit_, {"side": signal["side"], "atr": atr, "zone": signal.get("zone"), "swing": signal.get("swing")},
                                   {"low": signal.get("low"), "high": signal.get("high")}, price)
        if not plan["ok"]:
            return skip(plan["why"], price=price)
        qty = int(math.floor(float(plan["quantity"]) + 1e-9))
        if qty < 1:
            return skip("con ese tamano no alcanza para una accion", price=price)
        label = f"{signal['name']} v{signal['v']}"[:60]
        import alpaca_data                     # la hora de Nueva York sin la base de zonas (Windows no la trae)
        from datetime import datetime, timezone
        ny_ms = signal["t"] + int(alpaca_data.ny_offset_ms(np.array([signal["t"]], np.int64))[0])
        bar = datetime.fromtimestamp(ny_ms / 1000, timezone.utc).strftime("%d/%m %H:%M")
        sent = {"price": price, "stop": plan["stop"], "target": plan["target"], "quantity": qty, "side": side,
                "stop_from": plan["from"], "strategy": signal["strategy"], "v": signal["v"], "via": via,
                "to": "bot (Alpaca)" if to_bot else "simulador"}
        mode_word = "Automática" if via == "auto" else "Semiautomática"
        try:
            order = await self.sim.place({
                "symbol": signal["symbol"], "side": side, "type": "market", "qty": qty, "stop": plan["stop"],
                "target": plan["target"], "eod": True, "origin": ORIGIN, "pattern": label, "current_price": price,
                "client_key": signal["key"], "signal_at": signal.get("known_at"),     # con el bot: sin duplicar ni tarde
                "decision": {"note": f"{mode_word}: {label} · señal de la vela de las {bar} de Nueva York", "levels": []},
                # Con el bot y sin el permiso de Real, el bot comprueba que la cuenta de Alpaca sea paper al enviar
                **({"practice_only": True} if to_bot and not self.config["real"] else {})})
        except stock_sim.SimError as e:
            return skip(f"{'el bot' if to_bot else 'el simulador'} no la puso: {e}"[:200], price=price)
        return {"kind": "auto", "status": "sent", "order_id": order["id"], "bot_status": order.get("bot_status") or "simulada", **sent}

    def view(self) -> dict:
        return {"success": True, "config": self.config, "limits": LIMITS, "tickets": list(self.tickets.values()),
                "automatic": list(self.automatic.values()), "practice_modes": list(PRACTICE_MODES),
                "sent_today": self.sent_today(), "origin": ORIGIN, "error": self.error,
                "exit_limits": {k: {"default": d, "min": lo, "max": hi} for k, (d, lo, hi) in kitchen.EXIT_LIMITS.items()}}


def make_router(auto: KitchenAuto) -> APIRouter:
    router = APIRouter()

    async def _body(request: Request) -> dict:
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(400, "el cuerpo debe ser JSON")
        if not isinstance(body, dict):
            raise HTTPException(400, "el cuerpo debe ser un objeto")
        return body

    def _need(body):
        if body.get("confirm") != CONFIRM:
            raise HTTPException(400, f'se necesita "confirm": "{CONFIRM}"')

    @router.get("/api/central/auto")
    async def auto_view():
        auto.prune()
        return auto.view()

    @router.post("/api/central/auto/config")
    async def auto_config(request: Request):
        body = await _body(request)
        if body.get("enabled") is True:
            _need(body)       # encender puede mover dinero: con la palabra. Apagar o bajar un limite, no
        if body.get("real") is True and body.get("confirm") != CONFIRM_REAL:
            # Operar en Real (02/12): su propia palabra. Encender a la vez el interruptor y el permiso no se puede
            raise HTTPException(400, f'se necesita "confirm": "{CONFIRM_REAL}"')
        try:
            return {"success": True, "config": auto.set_config(body)}
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.post("/api/central/auto/ticket")
    async def auto_ticket(request: Request):
        body = await _body(request)
        if body.get("on") is not False:
            _need(body)
        try:
            return {"success": True, "ticket": auto.set_ticket(body)}
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.post("/api/central/auto/ticket/off")
    async def auto_ticket_off(request: Request):
        body = await _body(request)
        return {"success": True, "removed": auto.drop_ticket(body.get("arm"), body.get("symbol"))}

    @router.post("/api/central/auto/strategy")
    async def auto_strategy(request: Request):
        """La automatica de una estrategia armada: encenderla pide su palabra (mueve dinero en todas sus monedas);
        apagarla, no."""
        body = await _body(request)
        if body.get("on") is not False and body.get("confirm") != CONFIRM_AUTO:
            raise HTTPException(400, f'se necesita "confirm": "{CONFIRM_AUTO}"')
        try:
            return {"success": True, "automatic": auto.set_automatic(body)}
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.post("/api/central/auto/off")
    async def auto_off():
        return {"success": True, "turned_off": auto.all_off(), "config": auto.config}

    return router
