# main.py - Servidor de Altagracia Trading Suite (puerto 13000 por defecto).
#
# Un solo servidor para la app en tiempo real:
#   - Mercado: velas de Bybit y, con los lectores de App 1, footprints, perfil real y liquidaciones.
#     Los footprints salen del almacen de order flow: dias oficiales, y donde faltan, lo que graban la
#     nube (Northflank) y el PC (backend 11000), unido por PanelOrderFlow/sync_nube.py.
#   - Bot: lee y maneja el bot (3.TradingBot_Python) por su API. El bot sigue siendo su propio proceso.
#   - Dibujos: guardados por moneda en data/drawings.
#   - Swing: detecta al cierre de cada vela con las reglas de App 1 y lo anota en data/swing (swing_watch.py).
#     No envia nada: las alertas quedan para la central de confluencia.
#   - Los tres sabios de Williams y la estructura SMC, igual, en data/wsmc (wise_smc_watch.py). Tampoco envia nada.
#   - DX en vivo (22/11): la hipotesis de los apilados desplazados, con la regla y el codigo del probador de App 1, en
#     data/dx (dx_watch.py). Registra ordenes, entradas y salidas sin enviar nada.
# Las rutas del mercado responden igual que las del backend de App 1, para que el grafico de App 1
# (MiniChart) se use tal cual, sin copiarlo.
#
# Uso:  C:\Python314\python.exe -B main.py      (o SUITE_PORT=13100 para otra copia)
import asyncio
import json
import math
import os
import re
import statistics
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

sys.path.insert(0, str(Path(__file__).resolve().parent))

# 04/12/2026, el servidor se paraba de 5 a 20 s: los hilos de fondo (DX, la historia de monedas, los Elementos OF)
# gastan casi un nucleo en Python, y Python corre un hilo a la vez (el GIL). El bucle que atiende los pedidos y los
# WebSocket del libro suelta el turno en cada lectura de red y esperaba 5 ms (el intervalo de fabrica) para recuperarlo:
# con cientos de mensajes por segundo se atrasaba sin fin. Con 0.5 ms lo recupera enseguida. Medido en una copia
# aislada con un hilo de fondo ocupado: el bot pasaba de 0.03 s a mas de 60 s; con este ajuste, 0.05 s.
# SUITE_SWITCH_INTERVAL lo cambia (en segundos).
sys.setswitchinterval(float(os.environ.get("SUITE_SWITCH_INTERVAL") or 0.0005))

from settings import CONFIG, SUITE_DIR  # noqa: E402
import settings  # noqa: E402

# Lectores de App 1: la pieza compartida. Sus carpetas salen de la configuracion de la suite
DATA = Path(CONFIG["orderflow_data"])
os.environ.setdefault("ORDERFLOW_STORE", str(DATA / "store"))
os.environ.setdefault("ORDERFLOW_LIVE_STORE", str(DATA / "live" / "store"))
os.environ.setdefault("ORDERFLOW_LIQ", str(DATA / "liquidations"))
os.environ.setdefault("ORDERFLOW_STRATEGIES", str(DATA / "strategies"))   # las estrategias de la cocina (kitchen_store de App 1)
sys.path.insert(0, CONFIG["app1_backend"])
import footprint_store  # noqa: E402
import liq_store  # noqa: E402
import candles  # noqa: E402  velas de Bybit, compartidas con market_routes
import market_routes  # noqa: E402  indicadores en vivo (OI, VWAP, S&R, Elementos OF, patrones)
import bot_routes  # noqa: E402  configuracion, riesgo, claves y ordenes del panel de trading
import journal_insights  # noqa: E402  el seguimiento del journal (03/12)
import journal_routes  # noqa: E402  journal (paso 4): imagenes, contexto de decision, medidas e informe
import journal_measures  # noqa: E402  las medidas de App 1 de un trade (tambien las del entrenamiento de acciones)
from journal_store import JournalStore  # noqa: E402
import official  # noqa: E402  dias oficiales que faltan, con las herramientas del panel
import recorder  # noqa: E402  grabacion propia de trades (live/local), un solo proceso a la vez
import book_recorder  # noqa: E402  libro completo de Bybit (live/book), un solo proceso a la vez
import hl_recorder  # noqa: E402  Hyperliquid: estado por moneda y posiciones de las ballenas (live/hyperliquid), solo lectura
import book_cloud  # noqa: E402  tapa los huecos del libro con lo que graba la nube (live/book_cloud)
import hl_cloud  # noqa: E402  baja de la nube lo que grabo de Hyperliquid (live/hyperliquid_cloud)
import book_heatmap  # noqa: E402  mapa de liquidez por vela y precio, para la pestana "Mapa"
import book_levels  # noqa: E402  niveles de liquidez sostenida, para la pestana "Mapa"
import book_defense  # noqa: E402  defensa de las zonas dibujadas, para la pestana "Mapa"
import ladder  # noqa: E402  price ladder de la pestana "Mapa", del libro en memoria
import swing_watch  # noqa: E402  Swing del servidor: detecta y anota, nunca envia
import wise_smc_watch  # noqa: E402  Sabios de Williams y estructura SMC del servidor: detecta y anota, nunca envia
import kitchen  # noqa: E402  App 1: el motor de la cocina de estrategias
import kitchen_page  # noqa: E402  App 1 (29/11): lo que en la cocina calcula el grafico (VWAP, OI, CVD, delta, Swing), armado en el servidor
import swing_rules  # noqa: E402  App 1 (29/11): las reglas del Swing Detector, en Python
import kitchen_auto  # noqa: E402  La semiautomatica de la central: el ticket listo va al bot cuando llega la senal
import kitchen_watch  # noqa: E402  La central de estrategias en vivo: evalua lo armado al cierre de cada vela y lo anota
import rule_watch  # noqa: E402  Reglas en vivo (Impulso, FVG nuevo y B1 del probador de App 1): registra y nunca envia
import dx_watch  # noqa: E402  DX en vivo: la regla del probador de App 1 sobre el almacen en vivo, registra y nunca envia
import scanner  # noqa: E402  scanner de monedas (22/11): mira todos los perpetuos USDT de Bybit; nunca envia ni graba
import scan_follow  # noqa: E402  seguimiento de los hallazgos del scanner (24/11): mide cada uno a las 24 h; nunca envia
import watch_map  # noqa: E402  el mapa de la Watchlist (29/11): precio, cambio y linea de 24 h de cada moneda; solo lee
import alpaca_data  # noqa: E402  acciones de EE. UU. desde Alpaca: footprints, velas y OI de opciones
import stocks  # noqa: E402  acciones (30/11): registro (núcleo y demás) y calendario de la bolsa de Nueva York
import stock_feed  # noqa: E402  el SIP minuto a minuto, 16 minutos tarde: el día en curso de las acciones
import stock_history  # noqa: E402  los días cerrados de las acciones: repaso nocturno e historia
import stock_routes  # noqa: E402  rutas /api/stocks
import stock_scanner  # noqa: E402  el scanner de acciones en diferido (fase 4)
import stock_sim  # noqa: E402  el simulador de órdenes de acciones y el journal de entrenamiento (fase 3)
import stock_candles  # noqa: E402  las velas de las acciones en diferido (17.5 minutos atrás), para el gráfico
import stock_detect  # noqa: E402  el Swing y los sabios de Williams y SMC en las acciones, en diferido (fase 6)
import stock_stream  # noqa: E402  listo para el vivo: el grabador por WebSocket (fase 7), apagado de fabrica
import stock_exec  # noqa: E402  el ejecutor de las ordenes de acciones: el simulador o el bot con Alpaca
import stock_assets  # noqa: E402  las acciones en el módulo «Activos» (02/12)
import mobile_devices  # noqa: E402  celulares emparejados y pedidos firmados
import mobile_events  # noqa: E402  vigilante del bot para el celular y avisos push
import mobile_gate  # noqa: E402  puerta movil: otro puerto, apagada de fabrica
import trade_notify  # noqa: E402  aviso de cada posicion abierta por Telegram y correo (04/12)
import quiet_log  # noqa: E402  el registro sin los pedidos que salen bien, sin repetir errores y con los lentos (23/11)
import coins  # noqa: E402  registro de monedas (23/11): que se graba de cada una y la historia de su almacen
import cpu_sampler  # noqa: E402  en que gasta el servidor su tiempo (01/12), solo cuando se pide
from symbols import SYMBOL_RE as COIN_RE, SymbolList  # noqa: E402

COLOMBIA_TZ = timezone(timedelta(hours=-5))
SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,20}$")
INTERVALS = candles.INTERVALS       # tambien D, W y M (16/11): los de candles.py
LIVE_DAYS = candles.LIVE_DAYS
CANDLE_CACHE_SECONDS = 5
DRAWINGS_DIR = Path(CONFIG["data_dir"]) / "drawings"

app = FastAPI(title="Altagracia Trading Suite", version="0.1.0")
quiet_log.install(app)
_http: Optional[httpx.AsyncClient] = None
_candle_cache = {}
app.include_router(market_routes.router)
app.include_router(book_recorder.make_router())
app.include_router(book_cloud.make_router())
app.include_router(hl_recorder.make_router())
app.include_router(hl_cloud.make_router())
app.include_router(book_heatmap.make_router())
app.include_router(ladder.make_router())
app.include_router(book_levels.make_router())
app.include_router(book_defense.make_router(DRAWINGS_DIR))
SWING = swing_watch.SwingWatch(Path(CONFIG["data_dir"]) / "swing", DRAWINGS_DIR)
app.include_router(swing_watch.make_router(SWING))
WSMC = wise_smc_watch.WiseSmcWatch(Path(CONFIG["data_dir"]) / "wsmc", symbols_source=lambda: SYMBOLS.load())
app.include_router(wise_smc_watch.make_router(WSMC))
DX = dx_watch.DxWatch(Path(CONFIG["data_dir"]) / "dx", DATA, store_until=market_routes._store_until)
app.include_router(dx_watch.make_router(DX))
book_defense.ZONE_SOURCES.append(DX.zones)   # las limit de DX en la defensa de zona de la pestana Mapa
# Central de estrategias (28/11, docs/PLAN_CENTRAL_ESTRATEGIAS.md): el motor de la cocina lee aqui tambien los dias en
# vivo del order flow, y un bloque al que le falta la ultima vela se vuelve a detectar pronto (el almacen va 1-2 min atras)
kitchen.LIVE = True
kitchen.FLOW_STALE_S = 20
_OI_LIVE_CACHE = {}       # moneda -> (hora del pedido, desde, tiempos, valores)
_OI_LIVE_PAGES = 8        # De 200 datos de 5 minutos: unas 133 horas


def _kitchen_oi_live(symbol: str, start: int, end: int):
    """El OI de 5 minutos de Bybit entre start y end (ms), para los bloques del Contexto OI de la cocina (04/12): el archivo
    de App 1 solo se pone al dia al arrancar su backend. Corre en el hilo de la cocina (sincronico); se guarda un minuto."""
    cached = _OI_LIVE_CACHE.get(symbol)
    now = time.time()
    if cached and now - cached[0] < 60 and cached[1] <= start:
        return cached[2], cached[3]
    points, cursor = {}, end
    with httpx.Client(timeout=8) as http:
        for _ in range(_OI_LIVE_PAGES):
            r = http.get(CONFIG["bybit_url"] + "/v5/market/open-interest", params={
                "category": "linear", "symbol": symbol, "intervalTime": "5min", "limit": 200, "startTime": start, "endTime": cursor})
            batch = ((r.json().get("result") or {}).get("list") or []) if r.status_code == 200 else []
            if not batch:
                break
            for row in batch:
                points[int(row["timestamp"])] = float(row["openInterest"])
            oldest = min(int(row["timestamp"]) for row in batch)
            if oldest <= start or len(batch) < 200:
                break
            cursor = oldest - 1
    times = sorted(points)
    _OI_LIVE_CACHE[symbol] = (now, start, times, [points[t] for t in times])
    return _OI_LIVE_CACHE[symbol][2], _OI_LIVE_CACHE[symbol][3]


kitchen.OI_LIVE = _kitchen_oi_live
async def _central_oi(symbol: str, minutes: int, start: int, end: int) -> list:
    """El interes abierto que lee el indicador del grafico (/api/open-interest: local + Bybit), para esas velas."""
    data = await market_routes.open_interest(symbol, str(minutes), start_timestamp_ms=start, end_timestamp_ms=end)
    if not data.get("success"):
        raise RuntimeError(data.get("error") or "sin interes abierto")
    return data["data"]


async def _central_swing(symbol: str, minutes: int, rows: list, own=None):
    """Las senales del Swing del servidor sobre esas velas cerradas, con las reglas de la moneda. own (29/11): las de la
    version armada (velas por lado, direccion y filtro de volumen), sobre las de la moneda (su filtro VWAP y sus zonas)."""
    rules = SWING.rules_for(symbol)
    if own:
        rules = swing_rules.clean_rules(kitchen_page.clean_swing(own), base=rules)
    signals, _ = await SWING._detect(symbol, str(minutes), [{**r, "in_progress": False} for r in rows], rules)
    return signals, rules["swingBars"]


async def _central_stock_rows(symbol: str, tf: str) -> list:
    """Las velas cerradas de una accion al reloj en diferido (fase 5 de las acciones), con la forma de las de Bybit."""
    rows = await STOCK_CANDLES.candles(symbol, kitchen_watch.TFS[tf][0], kitchen_watch.DAYS[tf])
    return [{k: r[k] for k in ("timestamp", "open", "high", "low", "close", "volume")} for r in rows if not r.get("in_progress")]


# Las acciones en la central (01/12/2026, fase 5): las del registro, con su reloj, sus velas y, en el nucleo, el order
# flow hasta donde llego el minuto a minuto. Se leen al usarse: STOCK_* se arman mas abajo
_CENTRAL_STOCKS = {
    "ok": lambda s: s in STOCK_REGISTRY.all(),
    "clock": lambda: STOCK_CANDLES.clock(),
    "rows": _central_stock_rows,
    "flow_until": lambda s: (STOCK_FRONTIER.cursor or None) if s in STOCK_REGISTRY.nucleo() else None,
} if alpaca_data.configured() else None
CENTRAL = kitchen_watch.KitchenWatch(
    Path(CONFIG["data_dir"]) / "kitchen", symbols_source=lambda: SYMBOLS.load(),
    flow_until=lambda symbol: market_routes._store_until(symbol, int(time.time() * 1000)),
    page_source=kitchen_page.PageSeries(market_routes.vwap_calculator.calculate_vwap_with_bands, _central_oi, _central_swing),
    stocks=_CENTRAL_STOCKS)
app.include_router(kitchen_watch.make_router(CENTRAL))
RULES = rule_watch.RuleWatch(Path(CONFIG["data_dir"]) / "rules")   # docs/PLAN_REGLAS_EN_VIVO.md
app.include_router(rule_watch.make_router(RULES))
SCANNER = scanner.Scanner(Path(CONFIG["data_dir"]) / "scanner", symbols_source=lambda: SYMBOLS.load())
app.include_router(scanner.make_router(SCANNER))
# El mapa de la Watchlist (29/11): precio, cambio y linea de 24 h de cada moneda, con los tickers del scanner si estan al dia
WATCH_MAP = watch_map.WatchMap(ticker_source=lambda: (SCANNER.tickers, SCANNER.tickers_at))
app.include_router(watch_map.make_router(WATCH_MAP))
# Seguimiento de los hallazgos del scanner (24/11, docs/PLAN_SEGUIMIENTO_SCANNER.md): lee su registro y mide cada hallazgo
# a las 24 h con la historia de Bybit. Nunca envia nada
FOLLOW = scan_follow.FollowTracker(Path(CONFIG["data_dir"]) / "scanner",
                                   price_of=lambda s: (SCANNER.tickers.get(s) or {}).get("price"))
app.include_router(scan_follow.make_router(FOLLOW))
app.include_router(alpaca_data.make_router())


# Acciones de EE. UU. (30/11/2026, docs/PLAN_ACCIONES_SUITE.md): plan gratis de Alpaca y todo simulado, en diferido. El
# SIP se pide minuto a minuto 16 minutos tarde (stock_feed) y cada día cerrado queda oficial (stock_history)
async def _stock_calendar(start: str, end: str) -> list:
    return await alpaca_data._get(alpaca_data._trading_url(), "/v2/calendar", {"start": start, "end": end})

STOCK_REGISTRY = stocks.StockRegistry(CONFIG["data_dir"], DATA / "alpaca" / "candles")
STOCK_CALENDAR = stocks.MarketCalendar(CONFIG["data_dir"], fetch=_stock_calendar, ny_offset=alpaca_data.ny_offset_ms)
STOCK_HISTORY = stock_history.StockHistory(Path(CONFIG["data_dir"]) / "stocks", DATA / "alpaca", STOCK_REGISTRY,
                                           STOCK_CALENDAR)
STOCK_FEED = stock_feed.StockFeed(Path(CONFIG["data_dir"]) / "stocks", DATA / "alpaca", STOCK_REGISTRY, STOCK_CALENDAR,
                                  on_day_final=STOCK_HISTORY.enqueue_night)
# El gráfico de una acción (fase 2): velas, footprints y Elementos OF cortados en el reloj en diferido
# Listo para el vivo (01/12/2026, fase 7): con "stocks_live" ("sip" con el plan de pago; "iex" solo para probar), el
# grabador por WebSocket arma el día en curso al momento y el reloj de las acciones va sin atraso. Apagado de fábrica:
# el minuto a minuto, 16 minutos tarde, sigue siendo la fuente (y queda de respaldo con el vivo encendido)
_STOCKS_LIVE = str(CONFIG.get("stocks_live") or "").strip().lower()
if _STOCKS_LIVE and _STOCKS_LIVE not in stock_stream.FEEDS:
    print(f"[SUITE] stocks_live {_STOCKS_LIVE!r} no es sip ni iex: el vivo de las acciones queda apagado")
STOCK_STREAM = (stock_stream.StockStream(Path(CONFIG["data_dir"]) / "stocks" / "stream", STOCK_FEED, STOCK_REGISTRY,
                                         STOCK_CALENDAR, feed_name=_STOCKS_LIVE)
                if _STOCKS_LIVE in stock_stream.FEEDS and alpaca_data.configured() else None)
STOCK_FRONTIER = stock_stream.FrontierView(STOCK_FEED, lambda: STOCK_STREAM)   # hasta dónde llegó el día en curso
STOCK_CANDLES = stock_candles.StockCandles(STOCK_FEED.paths, STOCK_CALENDAR, STOCK_FRONTIER)
if STOCK_STREAM is not None:
    STOCK_CANDLES.lag_ms = 0


@app.get("/api/stocks/live")
async def stocks_live_status():
    """El vivo de las acciones (fase 7): apagado, o el estado del grabador por WebSocket."""
    return {"success": True, "on": STOCK_STREAM is not None, "setting": _STOCKS_LIVE or None,
            "lag_ms": STOCK_CANDLES.lag_ms, "stream": STOCK_STREAM.status() if STOCK_STREAM is not None else None}
if alpaca_data.configured():
    candles.STOCK_SOURCE = STOCK_CANDLES.candles
    market_routes.STOCK_CLOCK = STOCK_CANDLES.clock
# El scanner de acciones en diferido (fase 4): el universo líquido, minuto a minuto hasta el reloj, y sus listas
STOCK_SCANNER = stock_scanner.StockScanner(Path(CONFIG["data_dir"]) / "stocks", STOCK_REGISTRY, STOCK_CALENDAR, STOCK_CANDLES)
app.include_router(stock_scanner.make_router(STOCK_SCANNER))
app.include_router(stock_routes.make_router(STOCK_REGISTRY, STOCK_CALENDAR, STOCK_FEED, STOCK_HISTORY, STOCK_CANDLES,
                                            scanner=STOCK_SCANNER))
# Las acciones en el módulo «Activos» (02/12/2026): su grupo, sus días de historia y lo que ocupan
STOCK_ASSETS = stock_assets.StockAssets(STOCK_REGISTRY, STOCK_HISTORY, DATA / "alpaca")
app.include_router(stock_assets.make_router(STOCK_ASSETS))
# El simulador de órdenes de acciones y su journal de entrenamiento (fase 3): llena con los trades reales que siguen
STOCK_SIM = stock_sim.StockSim(Path(CONFIG["data_dir"]) / "stocks", STOCK_FEED.paths, STOCK_REGISTRY, STOCK_CALENDAR,
                               STOCK_CANDLES, STOCK_FRONTIER, extra=lambda: STOCK_SCANNER.universe["stocks"].keys())
app.include_router(stock_sim.make_router(STOCK_SIM, journal_measures.trade_measures, journal=lambda: JOURNAL))


# Los detectores en las acciones del nucleo, en diferido (01/12/2026, fase 6): el Swing y los sabios y SMC con las reglas
# del servidor de cripto, y las reglas en vivo (Impulso y FVG nuevo; B1 usa el OI, que las acciones no tienen). Nunca
# envian nada. Solo las acciones que rule_tester reconoce como acciones (las que tienen velas en App 1) van a las reglas:
# sin ellas tomaria la comision de Bybit
_STORE_INFO = {}      # lo último de store_info del estado de la suite, con su hora


async def _stock_closed(symbol: str, interval: str, days: int) -> list:
    rows = await STOCK_CANDLES.candles(symbol, interval, days)
    return [r for r in rows if not r.get("in_progress")]


def _stock_rule_symbols() -> list:
    import rule_tester
    return [s for s in STOCK_REGISTRY.nucleo() if rule_tester.is_stock(s)]


async def _stock_rule_rows(symbol: str, interval: str, limit: int) -> list:
    return await STOCK_CANDLES.candles(symbol, interval, STOCK_RULE_DAYS)

STOCK_RULE_DAYS = 400      # unas 270 sesiones: la historia que calienta el ATR y el volumen por hora del probador
STOCK_SWING = stock_detect.StockDetector("swing", Path(CONFIG["data_dir"]) / "stocks" / "swing", STOCK_REGISTRY.nucleo,
                                         _stock_closed, STOCK_CANDLES.clock, STOCK_CANDLES._end)
STOCK_WSMC = stock_detect.StockDetector("wsmc", Path(CONFIG["data_dir"]) / "stocks" / "wsmc", STOCK_REGISTRY.nucleo,
                                        _stock_closed, STOCK_CANDLES.clock, STOCK_CANDLES._end)
STOCK_RULES = rule_watch.RuleWatch(Path(CONFIG["data_dir"]) / "stocks" / "rules", symbols_source=_stock_rule_symbols,
                                   fetch_recent=_stock_rule_rows, now=STOCK_CANDLES.clock, stocks=True,
                                   records={k: v for k, v in rule_watch.RECORDS.items() if k != "b1"})
app.include_router(stock_detect.make_router(STOCK_SWING))
app.include_router(stock_detect.make_router(STOCK_WSMC))
app.include_router(rule_watch.make_router(STOCK_RULES, prefix="/api/stocks/rules"))


@app.on_event("startup")
async def _startup():
    global _http
    _http = httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=5.0))
    candles.set_client(_http)
    alpaca_data.set_client(_http)
    DRAWINGS_DIR.mkdir(parents=True, exist_ok=True)
    try:
        suite_coins = SYMBOLS.load()
    except Exception as e:
        print(f"[SUITE] lista de monedas ilegible ({e}); se graban las de fabrica")
        from symbols import DEFAULT_SYMBOLS
        suite_coins = list(DEFAULT_SYMBOLS)
    rec = coins.recording_lists(COINS.registry, suite_coins)   # cada grabador, con las que lo tienen encendido
    await recorder.start(rec["trades"], DATA, SUITE_DIR.parent)
    await book_recorder.start(rec["book"], DATA, CONFIG["bybit_url"], _http, candles.bybit_turn)
    await hl_recorder.start(rec["hl"], DATA, _http)
    book_cloud.start(DATA, os.environ.get("SUITE_CLOUD_URL", book_cloud.DEFAULT_URL), _book_symbols, _http)
    hl_cloud.start(DATA, os.environ.get("SUITE_CLOUD_URL", book_cloud.DEFAULT_URL), _http)
    official.start(DATA, _official_symbols)
    await SWING.start()
    await WSMC.start()
    await DX.start()
    await RULES.start()
    await CENTRAL.start()
    await SCANNER.start()
    await FOLLOW.start()
    if alpaca_data.configured():
        await STOCK_FEED.start()
        if STOCK_STREAM is not None:
            await STOCK_STREAM.start()
        await STOCK_HISTORY.start()
        await STOCK_SIM.start()
        await STOCK_SCANNER.start()
        await STOCK_SWING.start()
        await STOCK_WSMC.start()
        await STOCK_RULES.start()
    COINS.start()
    if MOBILE_GATE.host and os.environ.get("SUITE_MOBILE", "1") != "0":
        MOBILE_EVENTS.start()
        MOBILE_GATE.start()
    if os.environ.get("SUITE_NOTIFY", "1") != "0":
        NOTIFY.start()
    print(f"[SUITE] Servidor en http://{CONFIG['host']}:{CONFIG['port']} | almacen {DATA} | bot {CONFIG['bot_url']}")


@app.on_event("shutdown")
async def _shutdown():
    await COINS.stop()
    await MOBILE_GATE.stop()
    await MOBILE_EVENTS.stop()
    await NOTIFY.stop()
    await SWING.stop()
    await WSMC.stop()
    await DX.stop()
    await RULES.stop()
    await CENTRAL.stop()
    await FOLLOW.stop()
    await SCANNER.stop()
    await STOCK_SIM.stop()
    await STOCK_SCANNER.stop()
    await STOCK_SWING.stop()
    await STOCK_WSMC.stop()
    await STOCK_RULES.stop()
    if STOCK_STREAM is not None:
        await STOCK_STREAM.stop()
    await STOCK_FEED.stop()
    await STOCK_HISTORY.stop()
    official.stop()
    await book_cloud.stop()
    await hl_cloud.stop()
    await hl_recorder.stop()
    await book_recorder.stop()
    await recorder.stop()
    if _http:
        await _http.aclose()


SYMBOLS = SymbolList(CONFIG["data_dir"])
# Registro de monedas (23/11, docs/PLAN_MONEDAS.md): el modulo "Monedas" de la pagina elige que se graba de cada una
# y baja la historia de su almacen. Sin elegir nada, todo sigue como antes
COINS = coins.Coins(
    CONFIG["data_dir"], DATA, SYMBOLS, swing=SWING, wsmc=WSMC, dx_symbols=dx_watch.SYMBOLS,
    bot=lambda *a, **kw: _bot(*a, **kw), http=lambda: _http, instrument=lambda s: _instrument(s),
    cloud_url=os.environ.get("SUITE_CLOUD_URL", book_cloud.DEFAULT_URL), app1_backend=CONFIG["app1_backend"],
    official_busy=lambda: official.status().get("running"))
app.include_router(coins.make_router(COINS))


def _official_symbols():
    """Las monedas cuyo almacen pone al dia official.py: las que lo tienen encendido en el registro, salvo las que baja
    o arma en ese momento el modulo "Monedas". Antes del registro eran las de la suite con almacen: es lo mismo."""
    try:
        return COINS.store_symbols()
    except Exception:
        return []


def _book_symbols():
    """Las monedas de la suite con el libro encendido: book_cloud.py les tapa los huecos con lo que graba la nube."""
    try:
        return coins.recording_lists(COINS.registry, SYMBOLS.load(), quiet=True)["book"]
    except Exception:
        return []


# ---------- proteccion: solo paginas de este PC ----------
@app.middleware("http")
async def _local_only(request: Request, call_next):
    allowed = set(CONFIG["allowed_origin_hosts"])
    host = (request.headers.get("host") or "").rsplit(":", 1)[0].strip("[]")
    if host not in allowed:
        return JSONResponse({"success": False, "error": "host no permitido"}, status_code=403)
    origin = request.headers.get("origin")
    if origin and origin != "null":
        if (urlsplit(origin).hostname or "") not in allowed:
            return JSONResponse({"success": False, "error": "origen no permitido"}, status_code=403)
    # Lo que pide la pagina va a Bybit por su propia fila (04/12, candles.PAGE_LANE): no espera al trabajo de fondo.
    # Los informes del journal se quedan en la de fondo: son largos y no deben atrasar el grafico
    lane = candles.PAGE_LANE.set(not request.url.path.startswith("/api/journal/"))
    try:
        response = await call_next(request)
    finally:
        candles.PAGE_LANE.reset(lane)
    # La pagina (index.html) siempre se revisa: si no, Electron podia usar una vieja de su cache tras armarla
    # de nuevo. Los archivos de assets llevan su huella en el nombre y si se guardan
    if request.url.path == "/" or request.url.path.endswith(".html"):
        response.headers["Cache-Control"] = "no-cache"
    return response


def _symbol(symbol: str) -> str:
    symbol = (symbol or "").upper()
    if not SYMBOL_RE.match(symbol) and not candles.is_stock(symbol):
        raise HTTPException(status_code=400, detail="simbolo invalido")
    return symbol


def _interval(interval: str) -> str:
    return candles.interval_code(interval)


def _json(body) -> Response:
    return Response(content=json.dumps(body, allow_nan=False, separators=(",", ":")).encode("utf-8"),
                    media_type="application/json")


# ---------- mercado ----------
async def _klines(symbol: str, interval: str, days: int):
    """Velas de Bybit (candles.klines, compartido con market_routes)."""
    return await candles.klines(symbol, interval, days)


@app.get("/api/historical/{symbol}")
async def historical(symbol: str, interval: str = "15", days: int = 30):
    """Velas de Bybit, con la misma respuesta que el backend de App 1."""
    symbol, interval = _symbol(symbol), _interval(interval)
    days = max(1, min(int(days), LIVE_DAYS[interval]))
    key = (symbol, interval, days)
    hit = _candle_cache.get(key)
    if hit and time.time() - hit[0] < CANDLE_CACHE_SECONDS:
        candles = hit[1]
    else:
        candles = await _klines(symbol, interval, days)
        _candle_cache[key] = (time.time(), candles)
    return {"symbol": symbol, "interval": interval, "data": candles, "success": True,
            "total_candles": len(candles), "days_fetched": days, "max_days_allowed": LIVE_DAYS[interval],
            "updated": int(time.time() * 1000)}


# ---------- step parejo de los footprints ----------
# El usuario lo pidio el 12/11: celdas iguales en todas las velas, como su App 1 (BTC 15m, 20 USD por nivel).
# Regla: un step redondo (1, 2, 2.5, 5 x 10^k) que deja unos 10 niveles en la vela tipica del marco, con la
# mediana del rango (alto - bajo) de las ultimas 500 velas cerradas. Se calcula una vez cada 6 horas.
UNIFORM_LEVELS = 10
UNIFORM_TTL = 6 * 3600
_uniform_steps = {}


def nice_step(raw: float) -> float:
    power = 10 ** math.floor(math.log10(raw))
    return round(min((k * power for k in (1, 2, 2.5, 5, 10)), key=lambda v: abs(v - raw)), 12)


async def _uniform_step(symbol: str, interval: str) -> Optional[float]:
    hit = _uniform_steps.get((symbol, interval))
    if hit and time.time() - hit[0] < UNIFORM_TTL:
        return hit[1]
    try:
        data = await candles.cached_klines(symbol, interval, candles.LIVE_DAYS[interval])
    except HTTPException:
        return None  # sin velas de Bybit: el lector usa su step automatico
    ranges = [c["high"] - c["low"] for c in data if not c.get("in_progress")][-500:]
    ranges = [r for r in ranges if r > 0]
    if len(ranges) < 20:
        return None
    step = nice_step(statistics.median(ranges) / UNIFORM_LEVELS)
    _uniform_steps[(symbol, interval)] = (time.time(), step)
    return step


@app.get("/api/orderflow/historical/{symbol}")
async def orderflow_historical(
    symbol: str, interval: str = "1", start_timestamp: Optional[int] = None, end_timestamp: Optional[int] = None,
    known_until: Optional[int] = None, step: Optional[float] = None, imbalance_ratio: float = 3.0,
    imbalance_mode: str = "level", imbalance_min_volume: float = 0.0, imbalance_zero: bool = False,
    stacked_levels: int = 3, max_levels: Optional[int] = None, step_mode: Optional[str] = None,
    imbalance_candle_pct: float = 0.0, imbalance_candle_bars: int = 20, imbalance_cell_pct: float = 0.0,
):
    """Footprints del almacen (oficial, y nube + PC donde falta el oficial), como el backend de App 1.
    step_mode=uniform (el grafico en vivo): un solo step para todas las velas; sin step, el de _uniform_step."""
    symbol, interval = _symbol(symbol), _interval(interval)
    if interval in ("W", "M"):
        # Semana y mes (16/11): sin footprints. La semana de Bybit empieza el lunes y el mes no mide lo mismo; el
        # almacen arma velas de minutos fijos desde 1970 (un jueves). El dia si (1440 minutos, desde las 00:00 UTC)
        return _json({"success": True, "footprints": [], "count": 0, "step_size": None, "cell_size": None,
                      "known_until": int(time.time() * 1000), "interval": interval, "source": "store",
                      "note": "sin footprints en semana ni mes"})
    now = int(time.time() * 1000)
    if start_timestamp is None or end_timestamp is None:
        end_timestamp = now
        start_timestamp = now - 12 * 3_600_000
    # Hasta donde llega de verdad el almacen (ultimo minuto armado), no "ahora": asi la pagina vuelve a pedir
    # las velas recientes hasta que lleguen sus trades. Antes respondia "ahora" y las daba por vistas, vacias
    cut = await run_in_threadpool(market_routes._live_cut, symbol, known_until)
    rules = {"ratio": max(1.01, imbalance_ratio), "mode": imbalance_mode if imbalance_mode in ("level", "diagonal") else "level",
             "min_volume": max(0.0, imbalance_min_volume), "candle_volume_pct": max(0.0, imbalance_candle_pct),
             "candle_volume_bars": max(1, imbalance_candle_bars), "cell_share_pct": max(0.0, imbalance_cell_pct),
             "count_zero": imbalance_zero,
             "stacked_levels": max(2, stacked_levels)}
    limit = max(2, max_levels) if max_levels else None
    if step_mode == "uniform":
        limit = None
        if step is None:
            step = await _uniform_step(symbol, interval)

    def body():
        result = footprint_store.footprints(symbol, INTERVALS[interval], start_timestamp, end_timestamp, cut, step, rules,
                                            limit, live=True)
        return {"success": True, "footprints": result["footprints"], "count": len(result["footprints"]),
                "step_size": result["step_size"], "cell_size": result.get("cell_size"),
                "known_until": result["known_until"], "interval": interval, "source": "store",
                "live_days": result.get("live_days", [])}

    return _json(await run_in_threadpool(body))


@app.get("/api/orderflow/profile/{symbol}")
async def orderflow_profile(symbol: str, start_timestamp: int, end_timestamp: int, low: float, high: float,
                            rows: int = 50, known_until: Optional[int] = None):
    symbol = _symbol(symbol)
    rows = max(1, min(rows, 2000))
    cut = min(known_until if known_until is not None else int(time.time() * 1000), int(time.time() * 1000))
    result = await run_in_threadpool(footprint_store.profile, symbol, start_timestamp, end_timestamp, cut, low, high,
                                     rows, True)
    return {"success": True, **result}


@app.get("/api/liquidations/{symbol}")
async def liquidations(symbol: str, start_timestamp: int, end_timestamp: int, known_until: Optional[int] = None):
    symbol = _symbol(symbol)
    return _json(await run_in_threadpool(lambda: {"success": True, **liq_store.window(symbol, start_timestamp, end_timestamp, known_until)}))


# ---------- dibujos ----------
@app.get("/api/drawings/{symbol}")
async def get_drawings(symbol: str):
    symbol = _symbol(symbol)
    path = DRAWINGS_DIR / f"{symbol}.json"
    if not path.exists():
        return {"symbol": symbol, "shapes": [], "updated_at": None}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"dibujos ilegibles: {e}")


@app.post("/api/drawings/{symbol}")
async def save_drawings(symbol: str, request: Request):
    symbol = _symbol(symbol)
    body = await request.json()
    shapes = body.get("shapes")
    if not isinstance(shapes, list):
        raise HTTPException(status_code=400, detail="shapes debe ser una lista")
    data = {"symbol": symbol, "interval": str(body.get("interval", "")), "shapes": shapes,
            "updated_at": datetime.now(timezone.utc).isoformat(), "total_shapes": len(shapes)}
    path = DRAWINGS_DIR / f"{symbol}.json"
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)
    return {"success": True, "total_shapes": len(shapes)}


# ---------- bot ----------
async def _bot(method: str, path: str, **kw):
    # 503: no hubo conexion, el bot no recibio nada. 504: se envio y no llego respuesta: una orden pudo salir
    try:
        r = await _http.request(method, CONFIG["bot_url"] + path, **kw)
    except httpx.ConnectError as e:
        raise HTTPException(status_code=503, detail=f"bot no disponible: {type(e).__name__}")
    except httpx.HTTPError as e:
        raise HTTPException(status_code=504, detail=f"sin respuesta del bot ({type(e).__name__}): revisa Bybit antes de reintentar")
    try:
        data = r.json()
    except ValueError:
        raise HTTPException(status_code=502, detail=f"respuesta del bot no es JSON ({r.status_code})")
    if r.status_code >= 400:
        raise HTTPException(status_code=r.status_code, detail=data.get("detail") if isinstance(data, dict) else str(data))
    return data


@app.get("/api/bot/overview")
async def bot_overview():
    """Estado, pausa, avisos criticos y ultimas ordenes del bot. No consulta Bybit."""
    status, critical, orders = await asyncio.gather(
        _bot("GET", "/api/status"), _bot("GET", "/api/alerts/critical", params={"limit": 20}),
        _bot("GET", "/api/orders/history", params={"limit": 50}))
    return {"success": True, "status": status, "critical": critical.get("alerts", []),
            "orders": orders.get("orders", []), "orders_total": orders.get("total")}


@app.get("/api/bot/positions")
async def bot_positions():
    """Posiciones abiertas de todas las monedas. El bot las tiene al dia por su WebSocket privado (un bot viejo
    ignora `all` y da solo las configuradas)."""
    return await _bot("GET", "/api/positions", params={"all": "true"})


ALERTS_ALL_MINUTES = 3650 * 1440   # diez anos: «todo el historial» de alertas del bot


@app.get("/api/bot/alerts")
async def bot_alerts(minutes: int = 240):
    """Alertas recibidas por el bot en los ultimos `minutes` minutos; 0, todas (29/11, pedido del usuario: hasta 6 meses
    o todo el historial; antes, hasta 7 dias). El bot las lee de su registro (logs/alerts_received.log)."""
    minutes = ALERTS_ALL_MINUTES if minutes <= 0 else min(minutes, ALERTS_ALL_MINUTES)
    return await _bot("GET", "/api/alerts/recent", params={"minutes": minutes})


@app.post("/api/bot/pause")
async def bot_pause(request: Request):
    """Pausa o reanuda todo el trading del bot. Exige {"paused": bool, "confirm": "CAMBIAR_PAUSA"}."""
    body = await request.json()
    if body.get("confirm") != "CAMBIAR_PAUSA" or not isinstance(body.get("paused"), bool):
        raise HTTPException(status_code=400, detail='se necesita {"paused": true|false, "confirm": "CAMBIAR_PAUSA"}')
    return await _bot("POST", "/api/settings/trading-paused", json={"paused": body["paused"]})


JOURNAL = JournalStore(Path(CONFIG["data_dir"]) / "journal")
app.include_router(bot_routes.make_router(lambda *a, **kw: _bot(*a, **kw), journal_store=JOURNAL))  # _bot se busca al llamar (las pruebas lo cambian)
_JOURNAL_ROUTER = journal_routes.make_router(JOURNAL, lambda *a, **kw: _bot(*a, **kw), central=CENTRAL)
app.include_router(_JOURNAL_ROUTER)

# ---------- puerta movil (21/11): celulares emparejados, vigilante de eventos y avisos push ----------
_MOBILE_DIR = Path(CONFIG["data_dir"]) / "mobile"
MOBILE_DEVICES = mobile_devices.DeviceStore(_MOBILE_DIR)
MOBILE_EVENTS = mobile_events.EventWatch(
    _MOBILE_DIR, lambda *a, **kw: _bot(*a, **kw), MOBILE_DEVICES,
    sender=mobile_events.FcmSender(CONFIG["mobile_fcm_credentials"], lambda: _http))
MOBILE_GATE = mobile_gate.Gate(
    mobile_gate.make_app(MOBILE_DEVICES, MOBILE_EVENTS, lambda *a, **kw: _bot(*a, **kw), JOURNAL, app.version),
    CONFIG["mobile_host"], CONFIG["mobile_port"])
app.include_router(mobile_gate.make_local_router(MOBILE_DEVICES, MOBILE_GATE, MOBILE_EVENTS))

# ---------- aviso de cada posicion abierta por Telegram y por correo (04/12/2026) ----------
NOTIFY = trade_notify.TradeNotifier(Path(CONFIG["data_dir"]) / "notify", lambda *a, **kw: _bot(*a, **kw), JOURNAL,
                                    central=CENTRAL, http_source=lambda: _http)
app.include_router(trade_notify.make_router(NOTIFY))


# ---------- central de estrategias: la semiautomatica y el aviso al celular (28/11) ----------
async def _last_price(symbol: str) -> float:
    return (await ticker(symbol))["price"]


# El ejecutor de las ordenes de acciones (01/12/2026): el simulador de fabrica; el bot con Alpaca (fase 8) con
# "stocks_executor": "bot" y los datos en vivo. El panel, el grafico y la semiautomatica le hablan a el
_STOCKS_EXECUTOR = str(CONFIG.get("stocks_executor") or "").strip().lower() or "simulador"
STOCK_EXEC = stock_exec.Executor(
    STOCK_SIM, stock_exec.BotStockExec(lambda *a, **kw: _bot(*a, **kw), STOCK_SIM, journal=JOURNAL) if _STOCKS_EXECUTOR == "bot" else None,
    _STOCKS_EXECUTOR, live=STOCK_STREAM is not None)
if STOCK_EXEC.note:
    print(f"[SUITE] acciones: {STOCK_EXEC.note}")
app.include_router(stock_exec.make_router(STOCK_EXEC, bot=lambda *a, **kw: _bot(*a, **kw), journal=JOURNAL))


@app.get("/api/stocks/exec/config")
async def stocks_exec_config():
    """Lo que dice config/suite.json del vivo y del ejecutor de las acciones, y lo que corre ahora (02/12/2026). Lo
    guardado vale al reiniciar la suite; `env` dice si una variable SUITE_* lo tapa."""
    saved = {}
    try:
        saved = json.loads(settings.config_path().read_text(encoding="utf-8")) if settings.config_path().exists() else {}
    except Exception:
        saved = {}
    return {"success": True,
            "saved": {"live": str(saved.get("stocks_live") or ""), "executor": str(saved.get("stocks_executor") or "") or "simulador"},
            "running": {"live": _STOCKS_LIVE if STOCK_STREAM is not None else "", "executor": STOCK_EXEC.kind,
                        "note": STOCK_EXEC.note},
            "env": {k: os.environ.get(k) for k in ("SUITE_STOCKS_LIVE", "SUITE_STOCKS_EXECUTOR") if os.environ.get(k) is not None},
            "alpaca_keys": alpaca_data.configured()}


@app.post("/api/stocks/exec/config")
async def stocks_exec_config_save(request: Request):
    """Guarda en config/suite.json el vivo de las acciones ("", "iex" o "sip") y el ejecutor ("simulador" o "bot"), con
    la palabra CAMBIAR_CONFIG. Vale al reiniciar la suite. El ejecutor «bot» manda órdenes a la cuenta de Alpaca activa
    del bot (paper o live): pide además "orders": "ENVIAR_ORDEN_REAL"."""
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="cuerpo JSON invalido")
    if not isinstance(body, dict) or body.get("confirm") != "CAMBIAR_CONFIG":
        raise HTTPException(status_code=400, detail='se necesita "confirm": "CAMBIAR_CONFIG"')
    changes = {}
    if "live" in body:
        live = str(body.get("live") or "").strip().lower()
        if live not in ("", "iex", "sip"):
            raise HTTPException(status_code=400, detail='live va vacío (apagado), "iex" o "sip"')
        changes["stocks_live"] = live
    if "executor" in body:
        ex = str(body.get("executor") or "").strip().lower()
        if ex not in ("simulador", "bot"):
            raise HTTPException(status_code=400, detail='executor va "simulador" o "bot"')
        if ex == "bot" and body.get("orders") != "ENVIAR_ORDEN_REAL":
            raise HTTPException(status_code=400, detail='el ejecutor «bot» manda órdenes a Alpaca: pide "orders": "ENVIAR_ORDEN_REAL"')
        changes["stocks_executor"] = "" if ex == "simulador" else "bot"
    if not changes:
        raise HTTPException(status_code=400, detail="nada que cambiar")
    try:
        await run_in_threadpool(settings.save_keys, changes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"no se pudo escribir config/suite.json: {e}")
    return {"success": True, "restart": True, **(await stocks_exec_config())}
AUTO = kitchen_auto.KitchenAuto(Path(CONFIG["data_dir"]) / "kitchen", CENTRAL, lambda *a, **kw: _bot(*a, **kw), _last_price,
                                sim=STOCK_EXEC,   # las senales de una accion van a su ejecutor (fase 5: el simulador)
                                on_test=JOURNAL.note_test_order)  # trades de prueba (04/12): el journal los marca
app.include_router(kitchen_auto.make_router(AUTO))
# El seguimiento del journal (03/12): la radiografia, el MFE/MAE, los stops, las señales no abiertas, lo amontonado,
# el vivo contra el backtest, los bloques, el regimen, la radiografia en vivo y las lecciones. Solo lee
app.include_router(journal_insights.make_router(JOURNAL, _JOURNAL_ROUTER, lambda *a, **kw: _bot(*a, **kw), central=CENTRAL, auto=AUTO))


async def _central_to_mobile(signal: dict):
    """Cada senal de la central, tambien al celular, si la puerta movil esta encendida. No decide nada."""
    if not MOBILE_GATE.host or os.environ.get("SUITE_MOBILE", "1") == "0":
        return None
    await MOBILE_EVENTS.notify("signal", signal["text"], f"Cierre {signal['close']} · vela de {signal['tf']}", symbol=signal["symbol"])
    return {"kind": "mobile", "status": "pushed"}


CENTRAL.listeners.append(_central_to_mobile)


# ---------- monedas y precio ----------
@app.get("/api/suite/symbols")
async def get_symbols():
    try:
        return {"success": True, "symbols": SYMBOLS.load()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"lista de monedas ilegible: {e}")


async def _instrument(symbol: str) -> bool:
    await candles.bybit_turn()
    r = await _http.get(CONFIG["bybit_url"] + "/v5/market/instruments-info", params={"category": "linear", "symbol": symbol})
    items = (r.json().get("result") or {}).get("list") or []
    return bool(items) and items[0].get("status") == "Trading" and items[0].get("quoteCoin") == "USDT"


@app.post("/api/suite/symbols")
async def add_symbol(request: Request):
    body = await request.json()
    symbol = str(body.get("symbol") or "").strip().upper()
    if not COIN_RE.match(symbol):
        raise HTTPException(status_code=400, detail="escribe una moneda como LINKUSDT")
    try:
        current = SYMBOLS.load()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"lista de monedas ilegible: {e}")
    if symbol not in current:
        try:
            ok = await _instrument(symbol)
        except (httpx.HTTPError, ValueError) as e:
            raise HTTPException(status_code=503, detail=f"no se pudo consultar Bybit: {type(e).__name__}")
        if not ok:
            raise HTTPException(status_code=404, detail=f"{symbol} no es un perpetuo USDT que cotice en Bybit")
    try:
        symbols = SYMBOLS.add(symbol)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    # Lo que se graba de ella: lo elegido antes en el modulo "Monedas" o, si no, todo (trades, libro y Hyperliquid)
    await coins.start_recording(symbol, COINS.recording_options(symbol))
    return {"success": True, "symbols": symbols}


@app.delete("/api/suite/symbols/{symbol}")
async def remove_symbol(symbol: str):
    try:
        return {"success": True, "symbols": SYMBOLS.remove(_symbol(symbol))}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


_tickers = {}


@app.get("/api/ticker/{symbol}")
async def ticker(symbol: str):
    """Ultimo precio de Bybit (cache de 1 s), para el panel de trading."""
    symbol = _symbol(symbol)
    hit = _tickers.get(symbol)
    if hit and time.time() - hit[0] < 1:
        return hit[1]
    if candles.is_stock(symbol):
        # Acciones (30/11): el precio al reloj en diferido, no el de Bybit
        try:
            item = await STOCK_CANDLES.stream(symbol, "1")
        except alpaca_data.AlpacaError as e:
            raise HTTPException(status_code=503, detail=f"sin precio de Alpaca: {e}")
        if item.get("price") is None:
            raise HTTPException(status_code=503, detail="sin precio de esta accion todavia")
        out = {"success": True, "symbol": symbol, "price": item["price"], "at": item["clock"], "delayed": True}
        _tickers[symbol] = (time.time(), out)
        return out
    try:
        await candles.bybit_turn()
        r = await _http.get(CONFIG["bybit_url"] + "/v5/market/tickers", params={"category": "linear", "symbol": symbol})
        item = ((r.json().get("result") or {}).get("list") or [{}])[0]
        price = float(item["lastPrice"])
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as e:
        raise HTTPException(status_code=503, detail=f"sin precio de Bybit: {type(e).__name__}")
    out = {"success": True, "symbol": symbol, "price": price, "at": int(time.time() * 1000)}
    _tickers[symbol] = (time.time(), out)
    return out


# ---------- estado de la suite ----------
@app.get("/api/suite/status")
async def suite_status():
    def store_info():
        # recorrer las carpetas del almacén pesa; cambia una vez por minuto: se guarda 2 minutos (01/12)
        hit = _STORE_INFO.get("v")
        if hit and time.monotonic() - hit[0] < 120:
            return hit[1]
        out = {}
        for sym in ("BTCUSDT", "ETHUSDT"):
            cov = footprint_store.coverage(sym)
            live_days = sorted(p.stem.rsplit("_", 1)[1] for p in (footprint_store.LIVE_DIR / sym).glob("*/*.npz"))
            out[sym] = {"official_last": cov.get("last"), "live_days": live_days[-5:]}
        _STORE_INFO["v"] = (time.monotonic(), out)
        return out

    async def local_tape():
        # 04/12: con el 11000 apagado, Windows tarda 2 s en negar la conexion, y el estado esperaba eso en cada pedido.
        # Se pregunta con 0.5 s de conexion y lo dicho se guarda 30 s
        hit = _STORE_INFO.get("tape")
        if hit and time.monotonic() - hit[0] < 30:
            return hit[1]
        try:
            r = await _http.get("http://127.0.0.1:11000/api/orderflow/local-tape", timeout=httpx.Timeout(3.0, connect=0.5))
            d = r.json()
            out = {"running": d.get("running"), "symbols": len(d.get("symbols", [])),
                   "last_build": (d.get("build") or {}).get("last_build")}
        except Exception:
            out = {"running": None}
        _STORE_INFO["tape"] = (time.monotonic(), out)
        return out

    async def bot():
        try:
            s = await _bot("GET", "/api/status")
            return {"online": True, "mode": s.get("mode"), "trading_paused": s.get("trading_paused")}
        except HTTPException:
            return {"online": False}

    store, tape, bot_state = await asyncio.gather(run_in_threadpool(store_info), local_tape(), bot())
    return {"success": True, "version": app.version, "now": int(time.time() * 1000), "store": store,
            "local_tape": tape, "bot": bot_state,
            "recorder": recorder.status(), "book": book_recorder.brief(), "book_cloud": book_cloud.brief(),
            "hyperliquid": hl_recorder.brief(), "hyperliquid_cloud": hl_cloud.brief(),
            "official": official.status(), "swing": SWING.brief(), "wsmc": WSMC.brief(), "dx": DX.brief(), "rules": RULES.brief(), "central": CENTRAL.brief(),
            "scanner": SCANNER.brief(), "follow": FOLLOW.brief()}


@app.get("/api/suite/cpu")
async def suite_cpu(seconds: float = 20.0):
    """En que gasta el servidor su tiempo (01/12/2026): mira sus hilos unos segundos (1 a 60) y cuenta. Solo lee."""
    return await run_in_threadpool(cpu_sampler.sample, seconds)


# Frontend ya armado (web/dist), servido desde aqui: una sola direccion para todo
_dist = SUITE_DIR / "web" / "dist"
if _dist.exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=str(_dist), html=True), name="web")


if __name__ == "__main__":
    import uvicorn
    import accept_guard
    # En Windows, un cliente que se va a mitad del accept cerraba el puerto para siempre (04/12/2026, accept_guard.py)
    accept_guard.install("SUITE")
    uvicorn.run(app, host=CONFIG["host"], port=int(CONFIG["port"]), log_level="info")
