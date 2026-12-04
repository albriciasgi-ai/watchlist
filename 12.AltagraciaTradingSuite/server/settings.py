# settings.py - Configuracion del servidor de la suite: rutas y puertos, nunca en el codigo.
#
# Orden: valores de fabrica < config/suite.json < variables de entorno (SUITE_*).
# El servidor se construye como si ya fuera el servidor 24/7: escucha en 127.0.0.1 por defecto,
# arranca sin ventana y nada que opere depende del navegador.
import json
import os
from pathlib import Path

SUITE_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = SUITE_DIR.parent


def _altagracia_home():
    """Carpeta de datos de una instalacion de Altagracia (16.AltagraciaInstalador, 04/12/2026): ALTAGRACIA_HOME o el
    instalacion.json que el instalador deja en la raiz del programa. Sin ninguno (este PC), None y todo sigue igual."""
    if os.environ.get("ALTAGRACIA_HOME"):
        return Path(os.environ["ALTAGRACIA_HOME"])
    try:
        home = json.loads((REPO_DIR / "instalacion.json").read_text(encoding="utf-8-sig")).get("home")
        return Path(home) if home else None
    except (OSError, ValueError, AttributeError):
        return None


HOME = _altagracia_home()
# Datos de mercado: ORDERFLOW_DATA (la misma variable de App 1); instalado, HOME/OrderFlowData
ORDERFLOW_DATA = os.environ.get("ORDERFLOW_DATA") or (str(HOME / "OrderFlowData") if HOME else r"C:\Users\inven\OrderFlowData")
# Instalado: config/suite.json (con las claves de Alpaca) y los datos (journal, central...) en la carpeta de datos
DEFAULT_CONFIG = HOME / "config" / "suite.json" if HOME else SUITE_DIR / "config" / "suite.json"

DEFAULTS = {
    "host": "127.0.0.1",
    "port": 13000,
    # Bot (3.TradingBot_Python): sigue siendo su propio proceso; la suite lo lee y lo maneja por su API
    "bot_url": "http://127.0.0.1:5000",
    # Almacen de order flow: oficial (store/), nube y PC (live/store, que arma el backend 11000)
    "orderflow_data": ORDERFLOW_DATA,
    # Backend de App 1: sus lectores (footprint_store, liq_store) son la pieza compartida
    "app1_backend": str(REPO_DIR / "1.Altagracia_Crypto_Backtester" / "Backtester" / "backend"),
    "data_dir": str(HOME / "suite" if HOME else SUITE_DIR / "data"),
    "bybit_url": "https://api.bybit.com",
    # Paginas que pueden usar la API (el frontend de desarrollo y el servido por este mismo servidor)
    "allowed_origin_hosts": ["localhost", "127.0.0.1"],
    # Alpaca (acciones de EE. UU., alpaca_data.py): las claves van en config/suite.json (no va a git) o en
    # SUITE_ALPACA_KEY_ID / SUITE_ALPACA_SECRET_KEY. Sirven las de una cuenta paper. feed: sip (todos los exchanges,
    # gratis salvo los ultimos 15 minutos) o iex (un exchange, en tiempo real)
    "alpaca_key_id": "",
    "alpaca_secret_key": "",
    "alpaca_feed": "sip",
    "alpaca_data_url": "https://data.alpaca.markets",
    "alpaca_trading_url": "https://paper-api.alpaca.markets",
    # Acciones en vivo (fase 7, stock_stream.py): apagado de fabrica (""). "sip" con el plan de pago de Alpaca (Algo
    # Trader Plus): el grabador por WebSocket y el reloj de las acciones sin atraso. "iex" solo para probar: un exchange,
    # cerca del 4 % del volumen. Tambien con SUITE_STOCKS_LIVE
    "stocks_live": "",
    # El ejecutor de las ordenes de acciones (stock_exec.py): "" el simulador (de fabrica); "bot" el bot con Alpaca
    # (fase 8), en la cuenta de Alpaca activa del bot. Solo con stocks_live encendido. Tambien con SUITE_STOCKS_EXECUTOR
    "stocks_executor": "",
    # Puerta movil (mobile_gate.py): apagada de fabrica. mobile_host es la direccion por la que entra el celular
    # (la IP de Tailscale del PC); vacia, no se abre ningun puerto ni corre el vigilante de avisos.
    # mobile_fcm_credentials: ruta del archivo de la cuenta de servicio de Firebase, para los avisos push
    "mobile_host": "",
    "mobile_port": 13002,
    "mobile_fcm_credentials": "",
}


def load() -> dict:
    cfg = dict(DEFAULTS)
    path = Path(os.environ.get("SUITE_CONFIG") or DEFAULT_CONFIG)
    if path.exists():
        try:
            cfg.update(json.loads(path.read_text(encoding="utf-8")))
        except Exception as e:
            print(f"[SUITE] config ilegible ({path}): {e}; se usan los valores de fabrica")
    for key in DEFAULTS:
        env = os.environ.get("SUITE_" + key.upper())
        if env is not None:
            cfg[key] = int(env) if isinstance(DEFAULTS[key], int) else env
    return cfg


def config_path() -> Path:
    return Path(os.environ.get("SUITE_CONFIG") or DEFAULT_CONFIG)


def save_keys(changes: dict) -> dict:
    """Cambia unas claves de config/suite.json sin tocar las demás (02/12/2026: el vivo y el ejecutor de las acciones,
    desde la página). Con temporal y reemplazo; un archivo ilegible no se pisa. Vale al reiniciar la suite: lo que ya
    arrancó (el grabador, el ejecutor) no cambia en caliente. Devuelve el archivo como quedó, sin las claves de Alpaca."""
    path = config_path()
    data = {}
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))   # ilegible: el error sube y no se escribe nada
        if not isinstance(data, dict):
            raise ValueError("config/suite.json no es un objeto")
    data.update(changes)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)
    return {k: v for k, v in data.items() if "key" not in k.lower() and "secret" not in k.lower()}


CONFIG = load()
