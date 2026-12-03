# Pruebas sin conexion del origen CENTRAL en la orden manual del bot (28/11/2026): la semiautomatica de la central de
# estrategias de la suite entra por /api/trade/manual con su origen.
#   - CENTRAL viene bloqueado de fabrica: 403 y queda en el registro de alertas;
#   - permitido: siempre con stop y objetivo, la misma senal (client_key) no entra dos veces y no entra con una
#     posicion abierta en la moneda;
#   - una orden del panel (sin origen) sigue como antes.
# Carpeta de configuracion temporal y un Bybit simulado: nunca tocan las claves reales ni llaman a Bybit.
# Uso, desde 3.TradingBot_Python\backend:  C:\Python314\python.exe -B tests\central_checks.py
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="bot_central_"))
CONFIG = TMP / "config"
CONFIG.mkdir()
os.environ["BOT_CONFIG_DIR"] = str(CONFIG)
os.environ["BOT_LOG_DIR"] = str(TMP / "logs")
os.environ["BOT_PRIVATE_STREAM"] = "0"
(CONFIG / "credentials.json").write_text(json.dumps({"api_key": "clave_prueba_1234", "api_secret": "secreto", "demo": True}))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402
import main  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


class FakeClient:
    positions = []
    position_calls = 0

    def __init__(self, api_key, api_secret, testnet=False, demo=False):
        self.api_key, self.api_secret, self.demo = api_key, api_secret, demo
        self.mode = "demo" if demo else "live"
        self.base_url = "simulado"
        self._position_mode = None

    async def close(self):
        pass

    async def check_api_key(self):
        return {"valid": True, "readOnly": False}

    async def get_wallet_balance(self):
        return {"retCode": 0, "result": {"list": [{"totalEquity": "1000", "totalWalletBalance": "990", "totalAvailableBalance": "900"}]}}

    async def _make_request(self, method, endpoint, params=None, **kw):
        return {"retCode": 0, "result": {"list": []}}

    async def get_position(self, symbol, *a, **k):
        FakeClient.position_calls += 1
        return {"success": True, "positions": list(FakeClient.positions)}

    def get_statistics(self):
        return {}


main.BybitClient = FakeClient
H = {"Host": "127.0.0.1:5000"}
TRADE = {"symbol": "BTCUSDT", "side": "Buy", "quantity": "0.01", "current_price": "70000", "stopLoss": "69000", "takeProfit": "72000",
         "origin": "CENTRAL", "pattern": "Volumen alto v3", "client_key": "kvol|3|BTCUSDT|15m|1000|1"}

try:
    with TestClient(main.app) as c:
        main.state.trading_config["BTCUSDT"] = {"symbol": "BTCUSDT", "category": "linear", "risk_amount": 3.0,
                                               "stop_loss_percent": 0.02, "take_profit_percent": 0.04, "leverage": 10,
                                               "step_size": "0.001", "tick_size": "0.1", "min_qty": "0.001", "max_qty": "100"}
        main.state.direction_manager.directions["BTCUSDT"] = "BOTH"
        check("CENTRAL es un origen conocido, bloqueado de fabrica", main.DEFAULT_ALLOWED_ORIGINS.get("CENTRAL") is False
              and c.get("/api/settings", headers=H).json()["allowed_origins"].get("CENTRAL") is False)

        r = c.post("/api/trade/manual", headers=H, json=TRADE)
        check("bloqueado: 403 sin tocar Bybit", r.status_code == 403 and "CENTRAL" in r.text and FakeClient.position_calls == 0, r.text)
        log = (TMP / "logs" / "alerts_received.log")
        check("y queda en el registro de alertas como bloqueada por su origen", log.exists() and "BLOCKED_ORIGIN:CENTRAL" in log.read_text(encoding="utf-8"))
        check("un origen desconocido: 400", c.post("/api/trade/manual", headers=H, json={**TRADE, "origin": "OTRO"}).status_code == 400)

        r = c.post("/api/settings/allowed-origins", headers=H, json={"origin": "CENTRAL", "enabled": True})
        check("se permite desde los origenes del bot", r.status_code == 200 and r.json()["allowed_origins"]["CENTRAL"] is True)

        no_stop = {k: v for k, v in TRADE.items() if k != "stopLoss"}
        check("permitido pero sin stop: 400", c.post("/api/trade/manual", headers=H, json=no_stop).status_code == 400 and FakeClient.position_calls == 0)
        no_target = {k: v for k, v in TRADE.items() if k != "takeProfit"}
        check("permitido pero sin objetivo: 400", c.post("/api/trade/manual", headers=H, json=no_target).status_code == 400)

        FakeClient.positions = [{"symbol": "BTCUSDT", "side": "Buy", "size": "0.01"}]
        r = c.post("/api/trade/manual", headers=H, json=TRADE)
        check("con una posicion abierta en la moneda (del mismo lado): 409", r.status_code == 409 and "una por moneda" in r.text
              and FakeClient.position_calls == 1, r.text)
        r = c.post("/api/trade/manual", headers=H, json=TRADE)
        check("la misma senal otra vez: 409 por repetida, sin tocar Bybit", r.status_code == 409 and "repetida" in r.text.lower()
              and FakeClient.position_calls == 1, r.text)

        # Solo con cuenta de practica (03/12/2026): la central sin el permiso de Real lo pide y el bot lo comprueba con
        # la cuenta con que de verdad envia
        FakeClient.positions = []
        main.state.bybit_client.mode = "live"
        calls = FakeClient.position_calls
        r = c.post("/api/trade/manual", headers=H, json={**TRADE, "client_key": "practica|1", "practice_only": True})
        check("con la cuenta Real y practice_only: 409 sin tocar Bybit", r.status_code == 409 and "practica" in r.text
              and FakeClient.position_calls == calls, r.text)
        main.state.bybit_client.mode = "demo"
        r = c.post("/api/trade/manual", headers=H, json={**TRADE, "client_key": "practica|2", "practice_only": True})
        check("con la cuenta Demo y practice_only sigue su camino", r.status_code != 409 and FakeClient.position_calls == calls + 1,
              f"{r.status_code} {r.text[:120]}")
        main.state.bybit_client.mode = "live"
        r = c.post("/api/trade/manual", headers=H, json={**TRADE, "client_key": "practica|3"})
        check("sin practice_only (Real permitido) la cuenta Real no frena", "practica" not in r.text, r.text[:120])
        main.state.bybit_client.mode = "demo"

        # Una orden del panel, sin origen: no pasa por el filtro ni por la repeticion (aqui el Bybit simulado no ejecuta)
        FakeClient.positions = []
        manual = {k: v for k, v in TRADE.items() if k not in ("origin", "pattern", "client_key")}
        main.state.allowed_origins["CENTRAL"] = False
        base = FakeClient.position_calls
        r1 = c.post("/api/trade/manual", headers=H, json=manual)
        r2 = c.post("/api/trade/manual", headers=H, json=manual)
        check("una orden del panel sigue como antes: ni 403 ni repetida", r1.status_code not in (403, 409) and r2.status_code not in (403, 409)
              and FakeClient.position_calls == base + 2, f"{r1.status_code} {r2.status_code}")
finally:
    shutil.rmtree(TMP, ignore_errors=True)

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} de {len(results)} pruebas pasan")
sys.exit(1 if failed else 0)
