# Pruebas sin conexion del broker Alpaca del bot (30/11/2026, fase 8 del plan de acciones): cuentas por broker, ruteo
# (una accion nunca va a Bybit), orden bracket con sus frenos, proteccion, cerrar, mover el stop o el objetivo,
# cerrar antes del cierre, cuenta en vivo (trade_updates + fotos por REST) y journal FIFO.
# Un Alpaca falso (tests/alpaca_fake.py) responde la Trading API por httpx.MockTransport y el WebSocket en 127.0.0.1;
# un Bybit falso hace de Bybit. Carpetas temporales: nunca se tocan las claves reales ni se llama a nadie.
# Uso, desde 3.TradingBot_Python\backend:  C:\Python314\python.exe -B tests\alpaca_checks.py
import asyncio
import json
import os
import shutil
import socket
import sys
import tempfile
import time
from decimal import Decimal
from pathlib import Path

import httpx

TMP = Path(tempfile.mkdtemp(prefix="bot_alpaca_"))
CONFIG = TMP / "config"
CONFIG.mkdir()
(CONFIG / "credentials.json").write_text(json.dumps({"api_key": "clave_bybit_1111", "api_secret": "s", "demo": True}))
_s = socket.socket()
_s.bind(("127.0.0.1", 0))
PORT = _s.getsockname()[1]
_s.close()
os.environ["BOT_CONFIG_DIR"] = str(CONFIG)
os.environ["BOT_LOG_DIR"] = str(TMP / "logs")
os.environ["BOT_JOURNAL_DIR"] = str(TMP / "journal")
os.environ["BOT_PRIVATE_STREAM"] = "0"                       # el WebSocket de Bybit nunca se conecta
os.environ["BOT_ALPACA_WS_URL"] = f"ws://127.0.0.1:{PORT}"    # trade_updates: el falso local
os.environ["BOT_ALPACA_SNAPSHOT_S"] = "0.3"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from alpaca_fake import FakeAlpaca, iso  # noqa: E402
import trading.alpaca_client as alpaca_client  # noqa: E402

FAKE = FakeAlpaca({"PKPAPER1111": "secreto_paper", "AKLIVE2222": "secreto_live"})
for sym in ("AAPL", "MSFT", "NVDA", "TSLA", "AMD", "META"):
    FAKE.add_asset(sym)
FAKE.add_asset("GME", shortable=False)
FAKE.add_asset("HTZ", easy=False)
FAKE.set_quote("AAPL", 229.98, 230.02, 230.00)
FAKE.set_quote("MSFT", 399.90, 400.10, 400.00)
FAKE.set_quote("NVDA", 179.99, 180.01, 180.00)
FAKE.set_quote("TSLA", 349.95, 350.05, 350.00)
FAKE.set_quote("AMD", 139.99, 140.01, 140.00)
FAKE.set_quote("META", 599.90, 600.10, 600.00)
FAKE.set_quote("GME", 24.99, 25.01, 25.00)
FAKE.set_quote("HTZ", 4.99, 5.01, 5.00)
FAKE.start_ws(PORT)
alpaca_client.DEFAULT_TRANSPORT = httpx.MockTransport(FAKE.handler)  # nada sale a la red

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


def wait_until(cond, timeout=8.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if cond():
                return True
        except Exception:
            pass
        time.sleep(0.05)
    return False


class FakeBybit:
    """Bybit falso: anota cada llamada (una accion nunca debe llegar aqui)."""
    calls = []

    def __init__(self, api_key, api_secret, testnet=False, demo=False):
        self.api_key, self.api_secret, self.demo = api_key, api_secret, demo
        self.mode = "demo" if demo else "live"
        self.base_url = "simulado"
        self._position_mode = "one_way"

    async def close(self):
        pass

    async def check_api_key(self):
        return {"valid": True, "readOnly": False}

    def get_statistics(self):
        return {}

    async def get_instrument_info(self, symbol, category="linear"):
        FakeBybit.calls.append(("instrument", symbol))
        return {"success": False}

    async def _make_request(self, method, endpoint, params=None, **kw):
        FakeBybit.calls.append((endpoint, (params or {}).get("symbol")))
        return {"retCode": 0, "result": {"list": [], "nextPageCursor": ""}}

    async def get_position(self, symbol, *a, **k):
        FakeBybit.calls.append(("position", symbol))
        return {"success": True, "positions": []}


import main  # noqa: E402
main.BybitClient = FakeBybit
from fastapi.testclient import TestClient  # noqa: E402
from trading.alpaca_journal import AlpacaJournal  # noqa: E402

H = {"Host": "127.0.0.1:5000"}
ORDER = "ENVIAR_ORDEN_REAL"


def order(c, **kw):
    body = {"confirm": ORDER, "symbol": "AAPL", "side": "Buy", "order_type": "Market", "current_price": 230.0,
            "stop_loss": 229.0, "take_profit": 232.0, "risk_amount": 10, "timeframe": "15m"}
    body.update(kw)
    body = {k: v for k, v in body.items() if v is not None}
    return c.post("/api/stocks/order", headers=H, json=body)


def cancel_outside(symbol):
    """Alguien cancela en Alpaca las ordenes vivas de la accion; Alpaca avisa cada una por trade_updates."""
    gone = FAKE.live_orders(symbol)
    for o in gone:
        o["status"] = "canceled"
        FAKE.event("canceled", o)
    ids = [o["id"] for o in gone]
    wait_until(lambda: not any(oid in main.state.alpaca.stream.orders for oid in ids), timeout=5)
    return gone


def submitted():
    return [c for c in FAKE.calls if c[0] == "POST" and c[1] == "/v2/orders"]


try:
    with TestClient(main.app) as c:
        st = main.state
        alp = st.alpaca
        c.portal.call(alp.stop_loops)       # las vueltas se corren a mano en la prueba
        alp.entry_poll_s, alp.poll_interval, alp.cancel_wait_s = 1.5, 0.05, 2.0
        bybit_client = st.bybit_client

        # ================= cuentas por broker =================
        r = c.post("/api/accounts", headers=H, json={"name": "Alpaca paper", "api_key": "PKPAPER1111", "api_secret": "secreto_paper",
                                                     "broker": "alpaca", "mode": "paper"})
        paper = r.json().get("account", {})
        check("cuenta de Alpaca paper: validada con /v2/account, sin pasar a activa",
              r.status_code == 200 and paper.get("validated") is True and paper.get("broker") == "alpaca"
              and paper.get("mode") == "paper" and paper.get("demo") is True and not paper.get("active"), r.text)
        check("la validacion fue a paper-api y nunca a la cuenta real", FAKE.hosts and set(FAKE.hosts) == {"paper-api.alpaca.markets"})
        check("la API no devuelve el secreto ni la clave completa", "secreto_paper" not in r.text and "PKPAPER1111" not in r.text)
        r = c.post("/api/accounts", headers=H, json={"name": "Sin modo", "api_key": "x1", "api_secret": "y", "broker": "alpaca"})
        check("Alpaca sin modo: 400", r.status_code == 400, r.text)
        r = c.post("/api/accounts", headers=H, json={"name": "Mala", "api_key": "PKMALA", "api_secret": "z", "broker": "alpaca", "mode": "paper"})
        check("clave de Alpaca rechazada: se guarda con el motivo", r.json()["account"]["validated"] is False
              and "rechazo" in (r.json()["account"]["validation_message"] or ""), r.text)
        mala = r.json()["account"]["id"]
        r = c.post("/api/accounts", headers=H, json={"name": "Alpaca live", "api_key": "AKLIVE2222", "api_secret": "secreto_live",
                                                     "broker": "alpaca", "mode": "live"})
        live = r.json()["account"]
        check("cuenta Live guardada (validada en api.alpaca.markets)", live.get("mode") == "live" and live.get("demo") is False
              and "api.alpaca.markets" in FAKE.hosts, r.text)
        d = c.get("/api/accounts", headers=H).json()
        check("la lista de siempre sigue siendo la de Bybit", [a["broker"] for a in d["accounts"]] == ["bybit"] and d["active"], str(d))
        d = c.get("/api/accounts?broker=alpaca", headers=H).json()
        check("?broker=alpaca da las de Alpaca, ninguna activa", len(d["accounts"]) == 3 and not any(a["active"] for a in d["accounts"]), str(d))
        bybit_active = c.get("/api/accounts", headers=H).json()["active"]
        r = c.post(f"/api/accounts/{live['id']}/activate", headers=H)
        check("activar una cuenta Live sin permitirla: 409 y nada cambia", r.status_code == 409 and alp.client is None, r.text)
        r = c.post(f"/api/accounts/{mala}/activate", headers=H)
        check("activar una clave mala de Alpaca: 400", r.status_code == 400 and alp.client is None, r.text)
        r = c.post(f"/api/accounts/{paper['id']}/activate", headers=H)
        d = c.get("/api/accounts?broker=all", headers=H).json()
        check("activar Alpaca paper: activa en su broker y Bybit sigue con la suya",
              r.status_code == 200 and d["active_by_broker"]["alpaca"] == paper["id"] and d["active"] == bybit_active
              and st.bybit_client is bybit_client and alp.client is not None
              and alp.client.base_url == "https://paper-api.alpaca.markets", r.text)
        check("una activa por broker: las dos marcadas", sum(1 for a in d["accounts"] if a["active"]) == 2)
        check("trade_updates conectado con la clave paper (auth + listen)",
              wait_until(lambda: alp.stream and alp.stream.connected) and FAKE.ws_auth[-1] == {
                  "action": "auth", "key": "PKPAPER1111", "secret": "secreto_paper"}
              and FAKE.ws_listen[-1] == {"action": "listen", "data": {"streams": ["trade_updates"]}}, str(FAKE.ws_auth[-1:]))
        check("estado del stream sin claves", "secreto" not in c.get("/api/stocks/stream/status", headers=H).text)
        st_json = c.get("/api/status", headers=H).json()
        check("/api/status: lo de Bybit igual y Alpaca en brokers", st_json["account"]["id"] == bybit_active
              and st_json["brokers"]["alpaca"]["configured"] and st_json["brokers"]["alpaca"]["mode"] == "paper", str(st_json.get("brokers")))
        check("punto de partida del journal anotado al activar", wait_until(lambda: alp.journal.has_baseline(paper["id"])))
        alp._clock = None
        s = c.get("/api/stocks/status", headers=H).json()
        check("/api/stocks/status trae el reloj aunque todavia no se haya enviado nada",
              (s.get("clock") or {}).get("is_open") is True and s["clock"].get("next_close_ms"), str(s.get("clock")))
        s = c.get(f"/api/accounts/{paper['id']}/summary", headers=H).json()
        check("resumen de la cuenta Alpaca: patrimonio, efectivo y poder de compra", s.get("success") and s["balance"]["equity"] == 100000.0
              and s["balance"]["available"] == 200000.0, str(s))
        check("borrar la cuenta activa de Alpaca: 409", c.delete(f"/api/accounts/{paper['id']}", headers=H).status_code == 409)

        # ================= ruteo: una accion nunca va a Bybit =================
        FakeBybit.calls.clear()
        r = c.post("/api/trade/manual", headers=H, json={"symbol": "AAPL", "side": "Buy", "quantity": 1, "current_price": 230,
                                                          "stopLoss": 229, "takeProfit": 232})
        check("orden manual de Bybit con una accion: 400, sin tocar Bybit", r.status_code == 400 and not FakeBybit.calls, r.text)
        r = c.post("/api/watchlist-alert", headers=H, json={"origin": "ANALIZADOR", "source": "SWING_DETECTOR", "symbol": "AAPL",
                                                             "pattern": {"patternType": "SWING_LOW", "price": 230, "direction": "LONG"}})
        check("alerta de una accion: REJECTED_STOCK, sin tocar Bybit", r.json().get("reason") == "REJECTED_STOCK" and not FakeBybit.calls, r.text)
        for path, body in (("/api/position/close", {"symbol": "AAPL", "side": "Buy"}),
                           ("/api/position/trading-stop", {"symbol": "AAPL", "side": "Buy", "stop_loss": 1}),
                           ("/api/orders/cancel", {"symbol": "AAPL", "order_id": "x"}),
                           ("/api/config/leverage", {"symbol": "AAPL", "leverage": 2})):
            rr = c.post(path, headers=H, json=body)
            check(f"{path} con una accion: 400", rr.status_code == 400, rr.text)
        check("ninguna llamada a Bybit con una accion", not FakeBybit.calls, str(FakeBybit.calls))
        r = order(c, symbol="BTCUSDT")
        check("un perpetuo a la ruta de acciones: 400", r.status_code == 400 and not submitted(), r.text)
        r = c.post("/api/stocks/order", headers=H, json={"symbol": "AAPL", "side": "Buy", "stop_loss": 229, "take_profit": 232})
        check("orden de acciones sin la palabra: 400", r.status_code == 400 and "ENVIAR_ORDEN_REAL" in r.text)

        # ================= orden bracket =================
        FAKE.calls.clear()
        r = order(c, client_key="senal-1", pattern="Prueba")
        res = r.json()
        sent = submitted()
        body = sent[-1][2] if sent else {}
        per_share = Decimal("230.02") - Decimal("229.00") + Decimal("229.00") * Decimal("0.0000206") + Decimal("0.000195")
        expected_qty = int(Decimal("10") / per_share)
        check("market bracket: llenada, con sus patas vivas", r.status_code == 200 and res.get("status") == "success"
              and res.get("qty") == expected_qty and res.get("entry_price") == 230.02, r.text)
        check("cuerpo del bracket: market, day (marco 15m), acciones enteras, stop y objetivo, sin horario extendido",
              body.get("order_class") == "bracket" and body.get("type") == "market" and body.get("time_in_force") == "day"
              and body.get("qty") == str(expected_qty) and body.get("stop_loss") == {"stop_price": "229.00"}
              and body.get("take_profit") == {"limit_price": "232.00"} and body.get("extended_hours") is False, str(body))
        cid = body.get("client_order_id", "")
        check("client_order_id sale de la client_key y la cuenta (atb-e-...)", cid.startswith("atb-e-") and len(cid) <= 128
              and cid == alp.client_order_id("AAPL", "senal-1"), cid)
        check("el riesgo diario de Alpaca reservo la orden y el de Bybit no", alp.risk.trades == 1 and st.daily_risk_trades == 0
              and abs(alp.risk.used - expected_qty * float(per_share)) < 1e-6, str(alp.risk.to_dict()))
        n = len(submitted())
        r = order(c, client_key="senal-1", pattern="Prueba")
        check("reintento con la misma client_key: la misma orden, no se duplica", r.status_code == 200
              and r.json().get("status") == "duplicate" and r.json().get("order_id") == res.get("order_id") and len(submitted()) == n, r.text)
        check("la ejecucion llego por trade_updates y abrio el trade en el journal (origen MANUAL)",
              wait_until(lambda: any(t["symbol"] == "AAPL" and t["status"] == "open" and t["origin"] == "MANUAL"
                                     for t in alp.journal.trades())), str(alp.journal.trades()))
        t = next(t for t in alp.journal.trades() if t["symbol"] == "AAPL")
        check("trade con su stop y objetivo iniciales y el ticket (cerrar antes del cierre)", t["initial_stop_loss"] == 229.0
              and t["initial_take_profit"] == 232.0 and t["eod"] == {"enabled": True, "minutes": 5} and t["open_order_id"] == res["order_id"], str(t))
        pos = c.get("/api/stocks/positions", headers=H).json()
        p = next((x for x in pos.get("positions", []) if x["symbol"] == "AAPL"), {})
        check("posicion con su stop y su objetivo (de las patas; el stop 'held' cuenta)", p.get("side") == "Buy"
              and p.get("size") == expected_qty and p.get("stopLoss") == 229.0 and p.get("takeProfit") == 232.0, str(pos))
        alp.stream._full_scan_at = 0.0
        c.portal.call(alp.stream.snapshot)                     # una foto completa (95 dias)
        n_calls = len(FAKE.calls)
        c.portal.call(alp.stream.snapshot)                     # y la siguiente, acotada
        afters = [ps.get("after") for (m, pth, _, ps) in FAKE.calls[n_calls:] if m == "GET" and pth == "/v2/orders"
                  and ps.get("status") == "all"]
        a_ms = alpaca_client.parse_time_ms(afters[-1]) if afters else None
        p2 = next((x for x in alp.stream.position_list() if x["symbol"] == "AAPL"), {})
        check("la foto siguiente pide desde la orden viva mas vieja que conoce (no 95 dias), y sigue viendo el stop",
              a_ms and time.time() * 1000 - a_ms < 3600 * 1000 and p2.get("stopLoss") == 229.0, f"{afters} {p2}")
        open_only = c.portal.call(lambda: alp.client.list_orders(status="open", symbols=["AAPL"]))["data"]
        seen = c.portal.call(lambda: alp._open_orders("AAPL")) or []
        check("como Alpaca real: status=open no trae el stop 'held', y el bot lo ve igual",
              [o["group_role"] for o in open_only] == ["take_profit"]
              and sorted(o["group_role"] for o in seen) == ["stop_loss", "take_profit"], f"{open_only} | {seen}")
        hist = c.get("/api/orders/history?limit=5", headers=H).json()["orders"]
        check("la orden queda en el historial del bot con broker alpaca", hist and hist[0].get("broker") == "alpaca"
              and hist[0].get("order_id") == res["order_id"] and hist[0].get("method") == "bracket", str(hist[:1]))

        # ================= frenos =================
        def rejected(resp, reason):
            return resp.status_code in (403, 409, 423) and resp.json().get("reason") == reason

        n = len(submitted())
        check("ya hay una posicion en la accion: REJECTED_POSITION_EXISTS", rejected(order(c, client_key="otra"), "REJECTED_POSITION_EXISTS"))
        FAKE.is_open = False
        alp._clock = None
        check("mercado cerrado: REJECTED_MARKET_CLOSED", rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410),
                                                                   "REJECTED_MARKET_CLOSED"))
        FAKE.is_open, FAKE.close_in_s = True, 180
        alp._clock = None
        check("faltan 3 min y se cierra 5 min antes: REJECTED_NEAR_CLOSE",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410), "REJECTED_NEAR_CLOSE"))
        FAKE.close_in_s = 3 * 3600
        alp._clock = None
        FAKE.set_quote("MSFT", 399.90, 400.10, 400.00, age_s=600)
        check("sin cotizacion de los ultimos 60 s: REJECTED_HALTED",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410), "REJECTED_HALTED"))
        FAKE.set_quote("MSFT", 399.90, 400.10, 400.00)
        check("halt avisado por la suite: REJECTED_HALTED",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410, halted=True), "REJECTED_HALTED"))
        check("corto de una accion que no se puede vender en corto: REJECTED_NOT_SHORTABLE",
              rejected(order(c, symbol="GME", side="Sell", current_price=25, stop_loss=26, take_profit=23), "REJECTED_NOT_SHORTABLE"))
        check("corto de una accion dificil de pedir prestada: REJECTED_NOT_SHORTABLE",
              rejected(order(c, symbol="HTZ", side="Sell", current_price=5, stop_loss=5.5, take_profit=4), "REJECTED_NOT_SHORTABLE"))
        FAKE.account["buying_power"] = "100"
        check("poder de compra insuficiente: REJECTED_BUYING_POWER",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410), "REJECTED_BUYING_POWER"))
        FAKE.account["buying_power"] = "200000"
        FAKE.set_quote("MSFT", 399.70, 400.30, 400.00)
        check("spread de 0.6 con 4 de riesgo por accion (0.15 R) a mercado: REJECTED_SPREAD",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410), "REJECTED_SPREAD"))
        FAKE.set_quote("MSFT", 399.90, 400.10, 402.00)
        check("el precio se alejo de la senal mas de 0.5 R: REJECTED_PRICE_MOVED",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=397, take_profit=410), "REJECTED_PRICE_MOVED"))
        FAKE.set_quote("MSFT", 399.90, 400.10, 400.00)
        check("1 accion arriesga mas que lo fijado: REJECTED_SIZE (no sale)",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410, risk_amount=2), "REJECTED_SIZE"))
        check("senal vieja: REJECTED_STALE",
              rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410,
                             signal_at=int(time.time() * 1000) - 600000), "REJECTED_STALE"))
        r = order(c, symbol="MSFT", order_type="Limit", limit_price=400.5, current_price=400, stop_loss=396, take_profit=410)
        check("Limit que ya cruza el mercado: REJECTED_LIMIT_MARKETABLE", rejected(r, "REJECTED_LIMIT_MARKETABLE"), r.text)
        r = order(c, symbol="MSFT", close_before_close=False, time_in_force="day", current_price=400, stop_loss=396, take_profit=410)
        check("pasar la noche con vigencia de dia: 400 (el stop venceria al cierre)", r.status_code == 400, r.text)
        r = order(c, symbol="MSFT", side="Buy", current_price=400, stop_loss=401, take_profit=410)
        check("stop del lado equivocado: 400", r.status_code == 400, r.text)
        r = order(c, symbol="MSFT", origin="CENTRAL", client_key="c-1", current_price=400, stop_loss=396, take_profit=410)
        log = (TMP / "logs" / "alerts_received.log")
        check("origen CENTRAL bloqueado de fabrica para acciones: 403 y queda en el registro",
              rejected(r, "BLOCKED_ORIGIN") and log.exists() and "BLOCKED_ORIGIN:CENTRAL" in log.read_text(encoding="utf-8"), r.text)
        st.trading_paused = True
        check("bot en pausa: 423", rejected(order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410), "REJECTED_PAUSED"))
        st.trading_paused = False
        check("ningun freno mando nada a Alpaca", len(submitted()) == n, str(submitted()[n:]))

        # Riesgo diario por broker
        r = c.post("/api/settings/daily-risk-limit", headers=H, json={"broker": "alpaca", "daily_risk_limit": 12})
        check("limite diario de Alpaca, aparte del de Bybit", r.status_code == 200 and alp.risk.limit == 12 and st.daily_risk_limit == 0, r.text)
        r = order(c, symbol="MSFT", current_price=400, stop_loss=396, take_profit=410, risk_amount=10)
        check("riesgo diario de Alpaca alcanzado: BLOCKED_DAILY_LIMIT", rejected(r, "BLOCKED_DAILY_LIMIT") and len(submitted()) == n, r.text)
        c.post("/api/settings/daily-risk-limit", headers=H, json={"broker": "alpaca", "daily_risk_limit": 0})
        settings = c.get("/api/settings", headers=H).json()
        check("/api/settings: riesgo diario y origenes por broker", settings["daily_risk_by_broker"]["alpaca"]["trades"] == 1
              and settings["allowed_origins_by_broker"]["alpaca"]["CENTRAL"] is False and settings["daily_risk_limit"] == 0, str(settings.get("daily_risk_by_broker")))

        # Origen permitido y tope de ordenes automaticas
        r = c.post("/api/settings/allowed-origins", headers=H, json={"broker": "alpaca", "origin": "CENTRAL", "enabled": True})
        check("se permite CENTRAL solo para acciones", r.status_code == 200 and alp.allowed_origins["CENTRAL"] is True
              and st.allowed_origins["CENTRAL"] is False, r.text)
        r = c.post("/api/stocks/settings", headers=H, json={"confirm": "CAMBIAR_CONFIG", "max_auto_orders_per_day": 1})
        check("ajustes de acciones con su palabra", r.status_code == 200 and alp.settings["max_auto_orders_per_day"] == 1, r.text)
        r = c.post("/api/stocks/settings", headers=H, json={"confirm": "CAMBIAR_CONFIG", "max_spread_r": 7, "eod_minutes": 3})
        check("un ajuste fuera de rango no cambia ninguno", r.status_code == 400 and alp.settings["eod_minutes"] == 5, r.text)
        r = order(c, symbol="NVDA", origin="CENTRAL", client_key="c-2", current_price=180, stop_loss=178, take_profit=184, timeframe="1D")
        res_nvda = r.json()
        check("orden automatica permitida (marco diario: GTC y sin cerrar antes del cierre)", r.status_code == 200
              and res_nvda.get("status") == "success" and res_nvda.get("time_in_force") == "gtc"
              and res_nvda.get("close_before_close") is False and submitted()[-1][2]["time_in_force"] == "gtc", r.text)
        r = order(c, symbol="TSLA", origin="CENTRAL", client_key="c-3", current_price=350, stop_loss=346, take_profit=360)
        check("tope de ordenes automaticas del dia: REJECTED_DAILY_ORDERS", rejected(r, "REJECTED_DAILY_ORDERS"), r.text)
        nvda = next(t for t in alp.journal.trades() if t["symbol"] == "NVDA") if wait_until(
            lambda: any(t["symbol"] == "NVDA" for t in alp.journal.trades())) else {}
        check("el journal sabe el origen de la orden automatica", nvda.get("origin") == "CENTRAL" and nvda.get("source") == "ESTRATEGIA", str(nvda))

        # Limit pendiente y cancelar la entrada
        r = order(c, symbol="AMD", order_type="Limit", limit_price=139.5, current_price=140, stop_loss=138, take_profit=144)
        amd = r.json()
        check("Limit bracket: queda pendiente", r.status_code == 200 and amd.get("status") == "pending"
              and submitted()[-1][2].get("limit_price") == "139.50", r.text)
        legs = [o for o in FAKE.live_orders("AMD") if o["group_role"] in ("take_profit", "stop_loss")]
        r = c.post("/api/stocks/orders/cancel", headers=H, json={"confirm": "CANCELAR_ORDEN", "symbol": "AMD", "order_id": legs[0]["id"]})
        check("una pata de una entrada no se cancela sola: 400", r.status_code == 400, r.text)
        r = c.post("/api/stocks/orders/cancel", headers=H, json={"confirm": "CANCELAR_ORDEN", "symbol": "AMD", "order_id": amd["order_id"]})
        check("cancelar la entrada cancela todo el bracket", r.status_code == 200 and not FAKE.live_orders("AMD"), r.text)

        # Respuesta perdida: la orden se busca por su client_order_id
        FAKE.fail["submit"] = "timeout_after"
        r = order(c, symbol="TSLA", client_key="perdida-1", current_price=350, stop_loss=346, take_profit=360)
        check("respuesta perdida pero la orden llego: se encuentra y no se reenvia", r.status_code == 200
              and r.json().get("recovered") is True and r.json().get("status") == "success"
              and len([o for o in FAKE.orders.values() if o["symbol"] == "TSLA" and o["group_role"] == "entry"]) == 1, r.text)
        n_alerts = len(st.critical_alerts)
        FAKE.fail["submit"] = "timeout_before"
        r = order(c, symbol="MSFT", client_key="perdida-2", current_price=400, stop_loss=396, take_profit=410)
        check("respuesta perdida y la orden no aparece: unknown y aviso critico", r.status_code == 200 and r.json().get("status") == "unknown"
              and any(a.get("type") == "ORDER_UNKNOWN" and a.get("broker") == "alpaca" for a in st.critical_alerts[n_alerts:]), r.text)
        FAKE.fail["submit"] = "reject"
        used = alp.risk.used
        r = order(c, symbol="MSFT", client_key="rechazo-1", current_price=400, stop_loss=396, take_profit=410)
        check("Alpaca rechaza la orden: failed y el riesgo se devuelve", r.json().get("status") == "failed"
              and "insufficient" in r.json().get("error", "") and abs(alp.risk.used - used) < 1e-9, r.text)

        # ================= mover el stop y el objetivo =================
        w = "MOVER_STOP"
        r = c.post("/api/stocks/position/protection", headers=H, json={"confirm": w, "symbol": "AAPL", "stop_loss": 229.501})
        aapl_stops = [o for o in FAKE.live_orders("AAPL") if o["type"] == "stop"]
        check("mover el stop: PATCH a la pata, al centavo hacia el precio (229.51)", r.status_code == 200
              and r.json()["stop_loss"] == 229.51 and FAKE.calls_of("PATCH", "/v2/orders/")
              and [o["stop_price"] for o in aapl_stops] == ["229.51"], f"{r.text} {aapl_stops}")
        check("la pata vieja queda 'replaced'", any(o["status"] == "replaced" and o["symbol"] == "AAPL" for o in FAKE.orders.values()))
        # Como en paper: justo despues del PATCH el listado todavia da la vieja como 'held' junto a la nueva
        old_stop = next(o for o in FAKE.orders.values() if o["symbol"] == "AAPL" and o["status"] == "replaced")
        old_stop["status"] = "held"
        seen = c.portal.call(lambda: alp._open_orders("AAPL")) or []
        c.portal.call(alp.stream.snapshot)
        p_now = next((x for x in c.get("/api/stocks/positions", headers=H).json()["positions"] if x["symbol"] == "AAPL"), {})
        check("listado atrasado tras el PATCH: la vieja no cuenta, porque la nueva dice que la reemplaza",
              [o["stop_price"] for o in seen if o["type"] == "stop"] == ["229.51"] and p_now.get("stopLoss") == 229.51
              and p_now.get("stopQty") == p_now.get("size"), f"{[(o['stop_price'], o['status']) for o in seen]} {p_now}")
        old_stop["status"] = "replaced"
        for change, name in (({"stop_loss": 231}, "stop de un long sobre el precio"), ({"stop_loss": 0}, "quitar el stop"),
                             ({"take_profit": 229}, "objetivo de un long bajo el precio"), ({}, "sin cambios")):
            rr = c.post("/api/stocks/position/protection", headers=H, json={"confirm": w, "symbol": "AAPL", **change})
            check(f"rechazado: {name}", rr.status_code == 400, rr.text)
        rr = c.post("/api/stocks/position/protection", headers=H, json={"confirm": w, "symbol": "MSFT", "stop_loss": 390})
        check("mover el stop sin posicion: 404", rr.status_code == 404, rr.text)
        r = c.post("/api/stocks/position/protection", headers=H, json={"confirm": w, "symbol": "AAPL", "take_profit": 0})
        live_aapl = FAKE.live_orders("AAPL")
        check("quitar el objetivo: el grupo se cancela y el stop vuelve solo (GTC, mismo precio)", r.status_code == 200
              and len(live_aapl) == 1 and live_aapl[0]["type"] == "stop" and live_aapl[0]["stop_price"] == "229.51"
              and live_aapl[0]["time_in_force"] == "gtc" and live_aapl[0]["order_class"] == "", f"{r.text} {live_aapl}")
        r = c.post("/api/stocks/position/protection", headers=H, json={"confirm": w, "symbol": "AAPL", "take_profit": 233})
        live_aapl = FAKE.live_orders("AAPL")
        check("poner el objetivo: una OCO con el stop de antes", r.status_code == 200 and len(live_aapl) == 2
              and {o["order_class"] for o in live_aapl} == {"oco"} and sorted(o["type"] for o in live_aapl) == ["limit", "stop"]
              and next(o for o in live_aapl if o["type"] == "limit")["limit_price"] == "233.00", f"{r.text} {live_aapl}")
        check("el journal anoto los cambios del stop y el objetivo", wait_until(lambda: any(
            ch.get("take_profit") == 233.0 for ch in next(t for t in alp.journal.trades() if t["symbol"] == "AAPL")["changes"])))

        # ================= proteccion =================
        c.portal.call(alp.stream.snapshot)
        cancel_outside("AAPL")  # alguien cancelo las salidas en Alpaca
        c.portal.call(alp.stream.snapshot)
        n_alerts = len(st.critical_alerts)
        c.portal.call(lambda: alp.check_protection(grace=0))
        live_aapl = FAKE.live_orders("AAPL")
        check("posicion sin stop (y sin objetivo): se le pone de nuevo el stop que tenia, GTC",
              len(live_aapl) == 1 and live_aapl[0]["type"] == "stop" and live_aapl[0]["stop_price"] == "229.51"
              and live_aapl[0]["time_in_force"] == "gtc", str(live_aapl))
        check("aviso STOP_RESTORED (no critico)", any(a.get("type") == "STOP_RESTORED" and a.get("severity") == "WARNING"
                                                     for a in st.critical_alerts[n_alerts:]))
        # Una posicion abierta a mano sin stop: solo aviso
        FAKE.open_position("AMD", 5, 139)
        c.portal.call(alp.stream.snapshot)
        n_orders, n_alerts = len(FAKE.orders), len(st.critical_alerts)
        c.portal.call(lambda: alp.check_protection(grace=0))
        check("posicion abierta a mano sin stop conocido: aviso y ninguna orden",
              len(FAKE.orders) == n_orders and any(a.get("type") == "POSITION_WITHOUT_SL" and a.get("symbol") == "AMD"
                                                    for a in st.critical_alerts[n_alerts:]))
        alp._protect_tried.clear()
        c.portal.call(lambda: alp.check_protection(grace=0))
        check("el aviso no se repite", sum(1 for a in st.critical_alerts if a.get("type") == "POSITION_WITHOUT_SL" and a.get("symbol") == "AMD") == 1)
        del FAKE.positions["AMD"]
        # Sin poder poner el stop y con el mercado abierto: se cierra
        c.portal.call(alp.stream.snapshot)
        nvda_legs = cancel_outside("NVDA")
        FAKE.reject_types = {"stop", "limit"}
        c.portal.call(alp.stream.snapshot)
        alp._protect_tried.clear()
        n_alerts = len(st.critical_alerts)
        c.portal.call(lambda: alp.check_protection(grace=0))
        FAKE.reject_types = set()
        check("sin poder poner el stop con el mercado abierto: se cierra a mercado y se avisa",
              "NVDA" not in FAKE.positions and any(a.get("type") == "SL_FAILED_CLOSED" and a.get("symbol") == "NVDA"
                                                    for a in st.critical_alerts[n_alerts:]), str(st.critical_alerts[n_alerts:]))

        # Entrada llena a medias: Alpaca no activa el stop del bracket hasta llenarse toda
        r = order(c, symbol="META", order_type="Limit", limit_price=599, current_price=600, stop_loss=595, take_profit=610,
                  quantity=4, timeframe="1D")
        meta_res = r.json()
        check("Limit de META pendiente (4 acciones)", meta_res.get("status") == "pending", r.text)
        FAKE.fill(meta_res["order_id"], qty=2)  # se llenan 2 de 4
        wait_until(lambda: any(t["symbol"] == "META" for t in alp.journal.trades()))
        c.portal.call(alp.stream.snapshot)
        p_meta = next((x for x in c.get("/api/stocks/positions", headers=H).json()["positions"] if x["symbol"] == "META"), {})
        check("entrada a medias: la posicion se ve SIN stop (las patas siguen 'held' hasta llenarse toda)",
              p_meta.get("size") == 2 and p_meta.get("stopLoss") is None, str(p_meta))
        n_alerts = len(st.critical_alerts)
        alp._protect_tried.clear()
        c.portal.call(lambda: alp.check_protection(grace=0))
        live_meta = FAKE.live_orders("META")
        check("se cancela el resto de la entrada y lo lleno queda con su stop y su objetivo (OCO de 2)",
              FAKE.orders[meta_res["order_id"]]["status"] == "canceled" and len(live_meta) == 2
              and {o["order_class"] for o in live_meta} == {"oco"} and {o["qty"] for o in live_meta} == {"2"}
              and any(o["type"] == "stop" and o["stop_price"] == "595.00" for o in live_meta)
              and any(o["type"] == "limit" and o["limit_price"] == "610.00" for o in live_meta), str(live_meta))
        check("y se avisa por que", any(a.get("type") == "STOP_RESTORED" and "medias" in a.get("message", "")
                                       for a in st.critical_alerts[n_alerts:]), str(st.critical_alerts[n_alerts:]))
        # Con el mercado cerrado y sin poder poner el stop: un solo aviso
        cancel_outside("META")
        FAKE.is_open, FAKE.reject_types = False, {"stop", "limit"}
        alp._clock = None
        c.portal.call(alp.stream.snapshot)
        for _ in range(2):
            alp._protect_tried.clear()
            c.portal.call(lambda: alp.check_protection(grace=0))
        check("mercado cerrado y el stop no entra: no cierra y avisa una sola vez", "META" in FAKE.positions
              and sum(1 for a in st.critical_alerts if a.get("type") == "SL_FAILED" and a.get("symbol") == "META") == 1)
        FAKE.is_open, FAKE.reject_types = True, set()
        alp._clock = None
        alp._protect_tried.clear()
        c.portal.call(lambda: alp.check_protection(grace=0))
        check("al poder, el stop vuelve", any(o["type"] == "stop" and o["stop_price"] == "595.00" for o in FAKE.live_orders("META")))

        # ================= cerrar =================
        FAKE.calls.clear()
        r = c.post("/api/stocks/position/close", headers=H, json={"confirm": "CERRAR_POSICION", "symbol": "AAPL"})
        deletes = [i for i, x in enumerate(FAKE.calls) if x[0] == "DELETE"]
        posts = [i for i, x in enumerate(FAKE.calls) if x[0] == "POST" and x[1] == "/v2/orders"]
        check("cerrar: cancela antes el stop y el objetivo y despues vende a mercado", r.status_code == 200 and r.json().get("closed")
              and deletes and posts and max(deletes) < min(posts) and FAKE.calls[posts[0]][2]["type"] == "market"
              and FAKE.calls[posts[0]][2]["side"] == "sell" and "AAPL" not in FAKE.positions, r.text)
        check("cerrar sin posicion: 404", c.post("/api/stocks/position/close", headers=H,
                                                 json={"confirm": "CERRAR_POSICION", "symbol": "AAPL"}).status_code == 404)
        check("trade de AAPL cerrado en el journal, con su resultado y su R",
              wait_until(lambda: next(t for t in alp.journal.trades() if t["symbol"] == "AAPL")["status"] == "closed"))
        t = next(t for t in alp.journal.trades() if t["symbol"] == "AAPL")
        gross = (229.98 - 230.02) * expected_qty
        check("resultado: bruto FIFO menos las tasas de la venta (estimadas)", abs(t["pnl"] - (gross - t["fees"])) < 1e-6
              and t["fees"] > 0 and t["fees_estimated"] and t["r"] is not None, str({k: t.get(k) for k in ("pnl", "fees", "r", "exit")}))

        # ================= cerrar antes del cierre =================
        r = order(c, symbol="MSFT", client_key="eod-1", current_price=400, stop_loss=396, take_profit=410)
        check("posicion intradia abierta (15m)", r.json().get("status") == "success", r.text)
        r = order(c, symbol="NVDA", client_key="dia-1", current_price=180, stop_loss=178, take_profit=184, timeframe="1D")
        check("posicion de marco diario abierta (GTC, sin cerrar antes del cierre)", r.json().get("status") == "success", r.text)
        r = order(c, symbol="AMD", order_type="Limit", limit_price=139.5, current_price=140, stop_loss=138, take_profit=144,
                  client_key="eod-pend")
        check("Limit intradia pendiente de AMD", r.json().get("status") == "pending", r.text)
        wait_until(lambda: {t["symbol"] for t in alp.journal.trades() if t["status"] == "open"} >= {"MSFT", "TSLA", "NVDA"})
        FAKE.close_in_s = 200
        alp._clock = None
        closed = c.portal.call(alp.eod_tick)
        check("a 3 min del cierre con el ticket de 5 min: se cierran las intradia (MSFT y TSLA) y la diaria sigue",
              closed == 2 and "MSFT" not in FAKE.positions and "TSLA" not in FAKE.positions and "NVDA" in FAKE.positions
              and "META" in FAKE.positions, str(closed))
        check("y la entrada intradia pendiente se cancela (ya no debe abrir)", not FAKE.live_orders("AMD"))
        check("no se repite", c.portal.call(alp.eod_tick) == 0)
        FAKE.close_in_s = 3 * 3600
        alp._clock = None
        FAKE.is_open = False
        alp._clock = None
        check("con el mercado cerrado no se cierra nada", c.portal.call(alp.eod_tick) == 0)
        FAKE.is_open = True
        alp._clock = None

        # ================= journal: ejecuciones que no llegaron por el WebSocket =================
        before = len([e for e in alp.journal._load() if e["type"] == "fill"])
        ws, FAKE.ws_conns = FAKE.ws_conns, []          # el WebSocket no las ve
        o = FAKE._new_order({"symbol": "AMD", "qty": "3", "side": "buy", "type": "market", "time_in_force": "day"})
        FAKE.fill(o["id"])
        FAKE.ws_conns = ws
        r = c.post("/api/stocks/journal/sync", headers=H)
        check("ejecucion de la cuenta que no llego por el WebSocket: se toma de las actividades", r.json().get("added") == 1
              and len([e for e in alp.journal._load() if e["type"] == "fill"]) == before + 1, r.text)
        check("pedirlas otra vez no repite", c.post("/api/stocks/journal/sync", headers=H).json().get("added") == 0)
        amd_t = next(t for t in alp.journal.trades() if t["symbol"] == "AMD" and t["status"] == "open")
        r = c.post(f"/api/journal/trades/{amd_t['trade_id']}/note", headers=H, json={"text": "  prueba de nota  "})
        check("nota en un trade de acciones", r.status_code == 200 and next(t for t in alp.journal.trades()
                                                                            if t["trade_id"] == amd_t["trade_id"])["notes"][-1]["text"] == "prueba de nota")
        d = c.get("/api/journal/trades?broker=alpaca", headers=H).json()
        check("/api/journal/trades?broker=alpaca da los de acciones; el de siempre, los de Bybit", d.get("broker") == "alpaca"
              and d["count"] >= 3 and not any(t.get("broker") == "alpaca" for t in c.get("/api/journal/trades", headers=H).json()["trades"]))

        # ================= ordenes recientes: paginas y las que se estan cancelando =================
        base = int(time.time() * 1000)
        pag = [FAKE._new_order({"symbol": "PAGX", "qty": "1", "side": "buy", "type": "limit", "limit_price": "10",
                                "time_in_force": "gtc"}) for _ in range(7)]
        for i, o in enumerate(pag):
            o["submitted_at"] = iso(base - (i + 1) * 60000)  # una por minuto hacia atras
        before = len(FAKE.list_calls)
        r = c.portal.call(lambda: alp.client.list_recent_orders(["PAGX"], page_size=3))
        calls = len(FAKE.list_calls) - before
        check("ordenes recientes por paginas: las 7, sin repetir (el borde de cada pagina se vuelve a pedir)",
              r["ok"] and len(r["data"]) == 7 and len({o["id"] for o in r["data"]}) == 7 and 3 <= calls <= 4,
              f"{r.get('error')} {len(r.get('data') or [])} ordenes en {calls} pedidos")
        r = c.portal.call(lambda: alp.client.list_recent_orders(["PAGX"], page_size=3, max_pages=2))
        check("sin alcanzar a verlas todas: no ok (mejor no saber que ver de menos)", not r["ok"] and "no se revisaron" in r["error"])
        pag[0]["status"] = "pending_cancel"
        live_now = c.portal.call(lambda: alp._open_orders("PAGX")) or []
        with_c = c.portal.call(lambda: alp._open_orders("PAGX", with_cancelling=True)) or []
        check("una orden que se esta cancelando no protege, pero se espera a que se vaya", len(live_now) == 6 and len(with_c) == 7)
        check("y antes de cerrar se espera a que se vaya", c.portal.call(
            lambda: alp._wait_gone("PAGX", {pag[0]["id"]}, timeout=0.2)) is False)
        for o in pag:
            o["status"] = "canceled"

        # ================= la central sin el permiso de Real (03/12) =================
        posts = lambda: len([q for q in FAKE.calls if q[0] == "POST" and q[1] == "/v2/orders"])   # noqa: E731
        sent0 = posts()
        real_mode, alp.client.mode = alp.client.mode, "live"
        r = order(c, symbol="TSLA", client_key="po-1", current_price=350, stop_loss=346, take_profit=360, practice_only=True)
        check("orden que pide cuenta de practica con la de Alpaca en Live: 409 sin enviar nada",
              rejected(r, "REJECTED_NOT_PRACTICE") and posts() == sent0, r.text)
        alp.client.mode = real_mode
        r = order(c, symbol="TSLA", client_key="po-2", current_price=350, stop_loss=346, take_profit=360, practice_only=True)
        check("con la cuenta paper, practice_only no la frena", r.json().get("reason") != "REJECTED_NOT_PRACTICE", r.text)

        # ================= cambio de cuenta y apagar =================
        alp.switching = True
        r = order(c, symbol="TSLA", client_key="sw-1", current_price=350, stop_loss=346, take_profit=360)
        check("orden de acciones con la cuenta de Alpaca cambiando: 409", rejected(r, "REJECTED_ACCOUNT_SWITCH"), r.text)
        alp.switching = False
        r = c.post("/api/stocks/account/deactivate", headers=H, json={"confirm": "CAMBIAR_CUENTA"})
        check("apagar Alpaca: sin cuenta activa ni cliente", r.status_code == 200 and alp.client is None and alp.stream is None
              and c.get("/api/accounts?broker=all", headers=H).json()["active_by_broker"]["alpaca"] is None, r.text)
        r = order(c, symbol="TSLA", client_key="off-1", current_price=350, stop_loss=346, take_profit=360)
        check("con Alpaca apagado: 400 NOT_CONFIGURED", r.status_code == 400 and r.json().get("reason") == "NOT_CONFIGURED", r.text)
        check("Bybit no cambio en todo esto", st.bybit_client is bybit_client and st.active_account["id"] == bybit_active)

        # Clave rechazada por el WebSocket
        FAKE.ws_reject = True
        r = c.post(f"/api/accounts/{paper['id']}/activate", headers=H)
        check("trade_updates rechaza la clave: sin conexion y con el motivo; las posiciones siguen por REST",
              r.status_code == 200 and wait_until(lambda: alp.stream and alp.stream.last_error and "rechazo" in alp.stream.last_error)
              and not alp.stream.connected and c.get("/api/stocks/positions", headers=H).json().get("success"), str(alp.stream and alp.stream.status()))
        FAKE.ws_reject = False
        check("pagina ajena no manda ordenes de acciones: 403",
              c.post("/api/stocks/order", headers={**H, "Origin": "https://evil.example"}, json={"confirm": ORDER}).status_code == 403)
finally:
    shutil.rmtree(TMP, ignore_errors=True)

# ================= journal FIFO, sin el bot =================
tmp = Path(tempfile.mkdtemp(prefix="bot_alpaca_journal_"))
try:
    rates = {"sec_fee_rate": 0.0000206, "taf_per_share": 0.000195, "taf_max": 9.79, "cat_fee_per_share": 0.0}
    j = AlpacaJournal(tmp / "j.jsonl", fees=lambda: rates)
    acc = {"id": "acct00000001", "name": "Paper", "mode": "paper"}
    T0 = int(time.time() * 1000) - 3600000
    j.record_baseline(acc, [{"symbol": "MSFT", "side": "Buy", "qty": "5", "entry": "400"}], at=T0 + 1000)
    j.record_meta({"account_id": acc["id"], "order_id": "A", "symbol": "XYZ", "side": "Buy", "stop": 98.0, "target": 110.0,
                   "origin": "MANUAL", "source": "MANUAL_TRADE", "pattern": "MANUAL_MARKET"})

    def fill(order_id, side, qty, price, cum, at, **kw):
        return j.record_fill({"order_id": order_id, "symbol": kw.get("symbol", "XYZ"), "side": side, "qty": qty, "price": price,
                              "cum_qty": cum, "at": T0 + at, "exec_id": kw.get("exec_id")}, acc)

    fill("A", "buy", "10", "100", "10", 2000)
    fill("B", "buy", "5", "102", "5", 3000)
    fill("C", "sell", "12", "105", "12", 4000)
    t = next(x for x in j.trades() if x["symbol"] == "XYZ")
    check("FIFO: 12 de 15 cerradas, sigue abierto", t["status"] == "open" and t["closed_qty"] == 12 and t["size"] == 15)
    fill("D", "sell", "3", "101", "3", 5000)
    t = next(x for x in j.trades() if x["symbol"] == "XYZ")
    gross = 10 * 5 + 2 * 3 + 3 * -1
    # Tasas por orden de venta, al centavo: C 1260 USD -> SEC 0.03 + TAF 0.01; D 303 USD -> SEC 0.01 + TAF 0.01
    check("FIFO: la primera que entra con la primera que sale (bruto 53) menos las tasas de las ventas (0.06)",
          t["status"] == "closed" and abs(t["pnl"] - (gross - 0.06)) < 1e-9 and abs(t["fees"] - 0.06) < 1e-9, str(t))
    check("R contra el stop inicial de su orden: 52.94 / ((100.667 - 98) x 15)", t["r"] is not None and abs(t["r"] - 52.94 / 40.0) < 0.001
          and t["origin"] == "MANUAL" and t["initial_stop_loss"] == 98.0, str(t))
    check("la misma ejecucion (por el WebSocket y por las actividades) se anota una vez",
          not fill("D", "sell", "3", "101", "3", 5000, exec_id="otra") and not fill("D", "sell", "3", "101", "2", 5001))
    fill("S", "sell_short", "10", "50", "10", 6000, symbol="SHRT")
    fill("T", "buy", "10", "48", "10", 7000, symbol="SHRT")
    s = next(x for x in j.trades() if x["symbol"] == "SHRT")
    check("corto: paga sus tasas al entrar (vende) y no al salir; externa", s["side"] == "Sell" and abs(s["pnl"] - (20 - 0.03)) < 1e-9
          and s["origin"] == "externa", str(s))
    fill("F1", "buy", "10", "20", "10", 8000, symbol="FLIP")
    fill("F2", "sell", "15", "21", "15", 9000, symbol="FLIP")
    flips = [x for x in j.trades() if x["symbol"] == "FLIP"]
    check("da vuelta: cierra el long y abre un corto con lo que sobra", len(flips) == 2
          and {(x["side"], x["status"]) for x in flips} == {("Buy", "closed"), ("Sell", "open")}, str(flips))
    m = next(x for x in j.trades() if x["symbol"] == "MSFT")
    check("lo abierto al punto de partida queda como 'anterior'", m["origin"] == "anterior" and m["pre_existing"] and m["status"] == "open")
    fill("M1", "sell", "5", "410", "5", 10000, symbol="MSFT")
    m = next(x for x in j.trades() if x["symbol"] == "MSFT")
    check("y se cierra con su precio de entonces", m["status"] == "closed" and abs(m["pnl"] - (50 - m["fees"])) < 1e-9, str(m))
    check("una ejecucion anterior al punto de partida no cuenta", fill("OLD", "buy", "1", "1", "1", 500, symbol="OLDS")
          and not any(x["symbol"] == "OLDS" for x in j.trades()))
    with open(tmp / "j.jsonl", "a", encoding="utf-8") as f:
        f.write('{"type": "fill", "fill_id": "rot')
    again = AlpacaJournal(tmp / "j.jsonl", fees=lambda: rates)
    check("una linea cortada se salta y lo demas sigue", next(x for x in again.trades() if x["symbol"] == "XYZ")["pnl"] == t["pnl"])
finally:
    shutil.rmtree(tmp, ignore_errors=True)

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} de {len(results)} pruebas pasan")
sys.stdout.flush()
os._exit(1 if failed else 0)  # el WebSocket falso corre en otro hilo: se termina sin esperarlo
