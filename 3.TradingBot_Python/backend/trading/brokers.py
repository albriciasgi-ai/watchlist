"""
brokers.py - La capa de broker del bot (30/11/2026, fase 8 del plan de acciones de la suite).

El bot opera con dos brokers, cada uno con su cuenta activa y su riesgo diario:
- Bybit: perpetuos USDT. Su cliente (bybit_client.py), su gestor de ordenes (order_manager.py), su WebSocket privado
  (private_stream.py) y su journal (trade_journal.py) son los de siempre y quedan detras de esta capa sin cambiar su
  comportamiento: AppState los lee de su BrokerSlot con los nombres de siempre (bybit_client, order_manager, stream...).
- Alpaca: acciones de EE. UU. (alpaca_broker.py), apagado para las estrategias de fabrica.

Reglas:
- Cada simbolo va a su broker por su nombre (broker_for): lo que termina en USDT (o USDC / PERP) es de Bybit; lo demas
  es una accion y va siempre a Alpaca, nunca al cliente de Bybit.
- La pausa del bot vale para los dos brokers. El riesgo diario es de cada broker (DailyRisk).
"""
import asyncio
from datetime import date
from typing import Any, Callable, Dict, Optional

BYBIT = "bybit"
ALPACA = "alpaca"
BROKERS = (BYBIT, ALPACA)
# Modo de una cuenta: Demo o Real en Bybit; Paper o Live en Alpaca
MODES = {BYBIT: ("demo", "live"), ALPACA: ("paper", "live")}
LABELS = {BYBIT: "Bybit", ALPACA: "Alpaca"}
_CRYPTO_SUFFIXES = ("USDT", "USDC", "PERP")


def broker_for(symbol: Optional[str]) -> str:
    """El broker de un simbolo: los perpetuos de Bybit terminan en USDT (o USDC / PERP); todo lo demas es una accion."""
    s = (symbol or "").strip().upper()
    return BYBIT if s.endswith(_CRYPTO_SUFFIXES) else ALPACA


def is_stock(symbol: Optional[str]) -> bool:
    return broker_for(symbol) == ALPACA


class DailyRisk:
    """
    Riesgo diario de un broker (lo de siempre del bot, ahora uno por broker): limite en USD (0 = sin limite), lo
    reservado hoy y las operaciones de hoy. Se reserva bajo su propio candado ANTES de enviar una orden y se devuelve
    si la orden no salio. Al cambiar el dia (fecha local del PC) vuelve a cero.
    `auto_orders` cuenta las ordenes de hoy de origenes automaticos (el tope por dia de las acciones).
    """

    def __init__(self, broker: str, log: Optional[Callable[[str, str], None]] = None,
                 save: Optional[Callable[[], None]] = None, tag: str = "[RISK]"):
        self.broker = broker
        self.limit = 0.0
        self.used = 0.0
        self.trades = 0
        self.auto_orders = 0
        self.date = ""
        self.lock = asyncio.Lock()
        self.tag = tag
        self._log = log or (lambda level, message: None)
        self._save = save or (lambda: None)

    def reset_if_new_day(self) -> None:
        today = date.today().isoformat()
        if self.date != today:
            if self.used > 0:
                self._log("info", f"{self.tag} New day detected. Previous day ({self.date}): "
                                  f"{self.trades} trades, ${self.used:.2f} risked")
            self.date = today
            self.used = 0.0
            self.trades = 0
            self.auto_orders = 0
            self._save()

    def check(self, risk_amount: float) -> Dict[str, Any]:
        """Consulta (sin reservar) si una operacion cabe en el limite diario."""
        self.reset_if_new_day()
        if self.limit <= 0:
            return {"allowed": True}
        remaining = round(self.limit - self.used, 6)
        if round(float(risk_amount), 6) > remaining + 1e-6:
            return {
                "allowed": False,
                "limit": self.limit,
                "used": self.used,
                "remaining": remaining,
                "requested": risk_amount,
                "trades_today": self.trades,
            }
        return {"allowed": True, "remaining": remaining - risk_amount}

    async def reserve(self, risk_amount: float, automatic: bool = False) -> Dict[str, Any]:
        """Reserva el riesgo bajo el candado del broker: dos ordenes a la vez no pueden pasar las dos el limite."""
        async with self.lock:
            check = self.check(risk_amount)
            if not check["allowed"]:
                return check
            self.used = round(self.used + float(risk_amount), 6)
            self.trades += 1
            if automatic:
                self.auto_orders += 1
            self._save()
            limit_str = f"${self.limit:.2f}" if self.limit > 0 else "sin limite"
            self._log("info", f"{self.tag} Daily risk: ${self.used:.2f} / {limit_str} ({self.trades} trades)")
            return {"allowed": True, "reserved": float(risk_amount)}

    async def release(self, risk_amount: float, automatic: bool = False) -> None:
        """Devuelve una reserva cuando la orden no llego a enviarse o el broker la rechazo."""
        async with self.lock:
            self.used = round(max(0.0, self.used - float(risk_amount)), 6)
            self.trades = max(0, self.trades - 1)
            if automatic:
                self.auto_orders = max(0, self.auto_orders - 1)
            self._save()

    def to_dict(self) -> Dict[str, Any]:
        return {"limit": self.limit, "used": self.used, "trades": self.trades, "auto_orders": self.auto_orders,
                "date": self.date}

    def load(self, data: Optional[Dict[str, Any]]) -> None:
        """Lo guardado en bot_settings.json; lo de hoy solo si es del mismo dia."""
        data = data if isinstance(data, dict) else {}
        try:
            self.limit = max(0.0, float(data.get("limit") or 0.0))
        except (TypeError, ValueError):
            self.limit = 0.0
        today = date.today().isoformat()
        if data.get("date") == today:
            self.used = float(data.get("used") or 0.0)
            self.trades = int(data.get("trades") or 0)
            self.auto_orders = int(data.get("auto_orders") or 0)
            self.date = today
        else:
            self.date, self.used, self.trades, self.auto_orders = today, 0.0, 0, 0

    def public(self) -> Dict[str, Any]:
        """Lo que sale por /api/settings."""
        self.reset_if_new_day()
        return {"limit": self.limit, "used": self.used, "trades": self.trades, "auto_orders": self.auto_orders,
                "date": self.date, "remaining": max(0.0, self.limit - self.used) if self.limit > 0 else None}


class BrokerSlot:
    """
    Lo de un broker dentro del bot: su cliente, su gestor de ordenes, su cuenta en vivo (WebSocket + fotos por REST),
    la cuenta activa ({"id", "name", "mode"}), si esta cambiando de cuenta (mientras tanto no empieza ninguna orden) y
    su riesgo diario.
    """

    def __init__(self, name: str, risk: DailyRisk):
        self.name = name
        self.client: Any = None
        self.order_manager: Any = None
        self.stream: Any = None
        self.account: Optional[Dict[str, Any]] = None
        self.switching: bool = False
        self.risk = risk

    @property
    def configured(self) -> bool:
        return self.client is not None

    def owns(self, symbol: Optional[str]) -> bool:
        return broker_for(symbol) == self.name
