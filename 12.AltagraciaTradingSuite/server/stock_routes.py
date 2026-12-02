# stock_routes.py - Rutas de las acciones de EE. UU. (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fases 1 y 2).
#
#   GET  /api/stocks/status             registro, calendario, minuto a minuto e historia
#   GET  /api/stocks/registry           el núcleo y las demás
#   POST /api/stocks/registry           {"nucleo": [...], "velas": [...]}
#   POST /api/stocks/feed               {"enabled": bool}: el minuto a minuto
#   GET  /api/stocks/history            los trabajos del repaso nocturno y de la historia
#   POST /api/stocks/history            {"days": N}: baja la historia del núcleo (los últimos N días de bolsa)
#   POST /api/stocks/history/stop       cancela la historia pendiente (el repaso nocturno sigue)
#   POST /api/stocks/history/range      {"symbols", "from", "to", "confirm": "BAJAR_HISTORIA"}: un periodo largo de unas
#                                       acciones, con Lee-Ready, para el order flow del probador de App 1 (02/12)
#   POST /api/stocks/history/range/stop {"symbol"}: lo que falta de ese periodo (de una acción o de todas)
#   POST /api/stocks/history/velas      {"enabled": bool}: el día oficial de las demás, cada noche
#   GET  /api/stocks/bars/{ACC}?day=    las velas de 1 minuto del día en curso de una acción
#   GET  /api/stocks/clock              el reloj en diferido (17.5 minutos atrás), la hora de Nueva York y el mercado
#   GET  /api/stocks/stream?symbols=&interval=   de cada acción, la vela en curso y la anterior y el precio al reloj, con
#                                       la forma de las velas del WebSocket de Bybit (el vivo del gráfico)
#   GET  /api/stocks/tape/{ACC}?min_usd=&limit=   la cinta del núcleo hasta el reloj, con la forma de /api/book/tape
#   GET  /api/stocks/map?extra=         el mapa de la Watchlist: precio al reloj, cambio, hueco y línea de la sesión (y, con
#                                       extra, las acciones del scanner que no están en el registro, fase 4)
# Nunca muestran las claves de Alpaca ni envían nada al bot.
from datetime import date

from fastapi import APIRouter, HTTPException, Request

import alpaca_data as ad
import candles
import stock_candles as sc_mod
import stock_feed
from stocks import SYMBOL_RE, clean_symbols

MAX_STREAM_SYMBOLS = 120


def make_router(registry, calendar, feed, history, stock_candles=None, scanner=None) -> APIRouter:
    router = APIRouter()

    def _sym(value) -> str:
        s = str(value or "").strip().upper()
        if not SYMBOL_RE.match(s):
            raise HTTPException(400, "símbolo no válido")
        return s

    def _need_candles():
        if stock_candles is None or not ad.configured():
            raise HTTPException(503, "faltan las claves de Alpaca")
        return stock_candles

    @router.get("/api/stocks/clock")
    async def stocks_clock():
        src = _need_candles()
        clock = src.clock()
        return {"success": True, "clock": clock, "lag_ms": getattr(src, "lag_ms", sc_mod.STOCK_LAG_MS),
                "ny_offset_min": int(ad.ny_offset_ms([clock])[0] // 60_000), "market": src.market_state(clock),
                "feed_until": feed.cursor}

    @router.get("/api/stocks/stream")
    async def stocks_stream(symbols: str, interval: str = "15"):
        src = _need_candles()
        tf = candles.interval_code(interval)
        names = [_sym(s) for s in symbols.split(",") if s.strip()][:MAX_STREAM_SYMBOLS]
        items = {}
        for s in names:
            try:
                items[s] = await src.stream(s, tf)
            except ad.AlpacaError as e:
                items[s] = {"symbol": s, "error": str(e)[:200]}
        return {"success": True, "clock": src.clock(), "interval": tf, "items": items}

    @router.get("/api/stocks/tape/{symbol}")
    async def stocks_tape(symbol: str, min_usd: float = 0.0, limit: int = 80):
        src = _need_candles()
        res = src.tape(_sym(symbol), max(0.0, float(min_usd)), max(5, min(int(limit), 200)))
        return {"success": True, **res}

    @router.get("/api/stocks/map")
    async def stocks_map(extra: str = ""):
        src = _need_candles()
        reg = registry.load()
        names = reg["nucleo"] + reg["velas"]
        clock = src.clock()
        try:
            closes = await src.prev_closes(names, clock)       # un solo pedido para todas
        except ad.AlpacaError:
            closes = {}
        rows = []
        for s in names:
            try:
                row = await src.map_row(s, closes.get(s))
            except ad.AlpacaError as e:
                row = {"symbol": s, "error": str(e)[:200]}
            row["nucleo"] = s in reg["nucleo"]
            rows.append(row)
        if extra and scanner is not None:
            wanted = [x for x in clean_symbols(extra.split(","))[:60] if x not in names]
            for row in scanner.map_rows(wanted).values():
                row["nucleo"] = False
                rows.append(row)
        return {"success": True, "clock": clock, "market": src.market_state(clock), "rows": rows}

    @router.get("/api/stocks/status")
    async def stocks_status():
        reg = registry.load()
        return {"success": True, "configured": ad.configured(), "registry": reg, "calendar": calendar.status(),
                "feed": feed.status(), "history": history.status()}

    @router.get("/api/stocks/registry")
    async def stocks_registry():
        return {"success": True, **registry.load()}

    @router.post("/api/stocks/registry")
    async def stocks_registry_save(request: Request):
        body = await request.json()
        if not isinstance(body, dict) or not isinstance(body.get("nucleo"), list):
            raise HTTPException(400, "falta la lista del núcleo")
        bad = [s for s in (body.get("nucleo") or []) + (body.get("velas") or [])
               if not SYMBOL_RE.match(str(s).strip().upper())]
        if bad:
            raise HTTPException(400, f"símbolos no válidos: {', '.join(map(str, bad[:5]))}")
        current = registry.load()
        velas = body.get("velas") if isinstance(body.get("velas"), list) else current["velas"]
        return {"success": True, **registry.save(clean_symbols(body["nucleo"]), clean_symbols(velas))}

    @router.post("/api/stocks/feed")
    async def stocks_feed(request: Request):
        body = await request.json()
        if not isinstance(body, dict) or not isinstance(body.get("enabled"), bool):
            raise HTTPException(400, "enabled debe ser true o false")
        feed.set_enabled(body["enabled"])
        return {"success": True, "feed": feed.status()}

    @router.get("/api/stocks/history")
    async def stocks_history():
        return {"success": True, **history.status()}

    @router.post("/api/stocks/history")
    async def stocks_history_start(request: Request):
        body = await request.json()
        try:
            days = int(body.get("days"))
        except Exception:
            raise HTTPException(400, "days debe ser un número de días de bolsa")
        if days < 1 or days > 120:
            raise HTTPException(400, "days va de 1 a 120")
        added = history.enqueue_history(days)
        return {"success": True, "added": added, **history.status()}

    @router.post("/api/stocks/history/range")
    async def stocks_history_range(request: Request):
        """El periodo largo de unas acciones, para el order flow del probador de App 1 (02/12): {"symbols": [...],
        "from": "2023-01-01", "to": "2025-12-31", "confirm": "BAJAR_HISTORIA"}."""
        body = await request.json()
        if not isinstance(body, dict) or body.get("confirm") != "BAJAR_HISTORIA":
            raise HTTPException(400, "falta la confirmación BAJAR_HISTORIA")
        syms = body.get("symbols")
        if not isinstance(syms, list) or not 1 <= len(syms) <= 10:
            raise HTTPException(400, "symbols: de 1 a 10 acciones")
        known = set(registry.all())
        syms = [str(x or "").strip().upper() for x in syms]
        bad = [x for x in syms if x not in known]
        if bad:
            raise HTTPException(400, f"no están en el registro de acciones: {', '.join(bad)}")
        try:
            start = date.fromisoformat(str(body.get("from")))
            end = date.fromisoformat(str(body.get("to")))
        except Exception:
            raise HTTPException(400, "from y to van como AAAA-MM-DD")
        if start < date(2016, 1, 1) or end < start or (end - start).days > 6 * 366:
            raise HTTPException(400, "el periodo va desde 2016 y a lo sumo 6 años")
        await calendar.extend(start.isoformat(), end.isoformat())
        added = history.enqueue_range(list(dict.fromkeys(syms)), start.isoformat(), end.isoformat())
        return {"success": True, "added": added, "calendar": calendar.covers(start.isoformat(), end.isoformat()),
                **history.status()}

    @router.post("/api/stocks/history/range/stop")
    async def stocks_history_range_stop(request: Request):
        body = await request.json()
        sym = str((body or {}).get("symbol") or "").strip().upper() or None
        return {"success": True, "cancelled": history.stop_range(sym), **history.status()}

    @router.post("/api/stocks/history/stop")
    async def stocks_history_stop():
        return {"success": True, "cancelled": history.stop_history(), **history.status()}

    @router.post("/api/stocks/history/velas")
    async def stocks_history_velas(request: Request):
        body = await request.json()
        if not isinstance(body, dict) or not isinstance(body.get("enabled"), bool):
            raise HTTPException(400, "enabled debe ser true o false")
        history.set_velas_nightly(body["enabled"])
        return {"success": True, **history.status()}

    @router.get("/api/stocks/bars/{symbol}")
    async def stocks_bars(symbol: str, day: str = ""):
        symbol = symbol.strip().upper()
        if not SYMBOL_RE.match(symbol):
            raise HTTPException(400, "símbolo no válido")
        day = day or stock_feed.utc_day(feed.cursor or feed.frontier())
        if not ad.DAY_RE.match(day):
            raise HTTPException(400, "día no válido (AAAA-MM-DD)")
        return {"success": True, "symbol": symbol, "day": day, "bars": stock_feed.read_bars(feed.paths, symbol, day)}

    return router
