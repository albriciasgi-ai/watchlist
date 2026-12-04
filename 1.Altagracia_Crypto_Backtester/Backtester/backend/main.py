# -*- coding: utf-8 -*-
from fastapi import FastAPI, Request, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, FileResponse, Response
from contextlib import asynccontextmanager
from typing import Optional
import httpx
import asyncio
import time
import json
import gzip
import sys
import re
import numpy as np
import footprint_store
import accept_guard
# En Windows, un cliente que se va a mitad del accept cerraba el puerto 9000 para siempre (04/12/2026, accept_guard.py).
# Se instala al cargar este archivo: uvicorn (también con --reload) lo carga antes de abrir el puerto
accept_guard.install("APP1")
import liq_store
import of_elements
import of_setups
import oi_store
import observer
import measures
import patterns
import rule_tester
import rule_frequency
import signal_sweep
import rule_search
import search_kitchen
import regime_detectors
import box_elements
import fvg_swing
import strategy_board
import liq_sweeps
import structure
import gaussian_channel
import candidate_review
import kitchen
import kitchen_formula
import kitchen_store
import kitchen_tester
import response_volume
import vp_sessions
from pathlib import Path
from datetime import datetime, timezone, timedelta
from collections import OrderedDict

# Rate Limiting
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address)

# Configuración global
COLOMBIA_TZ = timezone(timedelta(hours=-5))
# Relativas a la carpeta del backend, como siempre; instalado (of_paths.HOME), en la carpeta de datos
import of_paths  # noqa: E402
CACHE_DIR = of_paths.app1("cache")
CACHE_DIR.mkdir(parents=True, exist_ok=True)
BACKTESTING_CACHE_DIR = of_paths.app1("backtesting_cache")
BACKTESTING_CACHE_DIR.mkdir(parents=True, exist_ok=True)
SCREENSHOTS_DIR = of_paths.app1("screenshots") / "sessions"
SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)


# =============================================================================
# LRU CACHE CON LÍMITE DE MEMORIA
# =============================================================================
class LimitedMemoryCache:
    """
    Caché LRU (Least Recently Used) con límite de memoria.
    Evicta entradas antiguas cuando se supera el límite.
    """

    def __init__(self, max_size_mb: int = 100, name: str = "cache"):
        self.cache = OrderedDict()
        self.max_bytes = max_size_mb * 1024 * 1024
        self.current_bytes = 0
        self.name = name
        self.hits = 0
        self.misses = 0

    def _estimate_size(self, value) -> int:
        """Estima el tamaño en bytes de un valor."""
        try:
            # Para listas/dicts, serializar a JSON es más preciso
            if isinstance(value, (dict, list)):
                return len(json.dumps(value, default=str).encode('utf-8'))
            return sys.getsizeof(value)
        except:
            return 1024  # Fallback: asumir 1KB

    def get(self, key: str):
        """Obtiene un valor del caché, moviéndolo al final (más reciente)."""
        if key in self.cache:
            self.cache.move_to_end(key)
            self.hits += 1
            return self.cache[key]
        self.misses += 1
        return None

    def set(self, key: str, value):
        """Guarda un valor en el caché, evictando si es necesario."""
        size = self._estimate_size(value)

        # Si el valor es más grande que el límite total, no almacenar
        if size > self.max_bytes:
            print(f"[{self.name}] WARN: Valor demasiado grande ({size / 1024 / 1024:.1f}MB > {self.max_bytes / 1024 / 1024:.0f}MB), no se almacena")
            return

        # Si la key ya existe, remover primero para recalcular tamaño
        if key in self.cache:
            old_size = self._estimate_size(self.cache[key])
            self.current_bytes -= old_size
            del self.cache[key]

        # Evictar entradas antiguas hasta que haya espacio
        evicted = 0
        while self.current_bytes + size > self.max_bytes and self.cache:
            old_key, old_val = self.cache.popitem(last=False)  # FIFO - remueve el más antiguo
            old_size = self._estimate_size(old_val)
            self.current_bytes -= old_size
            evicted += 1

        if evicted > 0:
            print(f"[{self.name}] Evicted {evicted} entries to make room (current: {self.current_bytes / 1024 / 1024:.1f}MB)")

        # Guardar el nuevo valor
        self.cache[key] = value
        self.current_bytes += size

    def __contains__(self, key: str) -> bool:
        """Permite usar 'key in cache'."""
        return key in self.cache

    def __getitem__(self, key: str):
        """Permite usar cache[key]."""
        value = self.get(key)
        if value is None:
            raise KeyError(key)
        return value

    def __setitem__(self, key: str, value):
        """Permite usar cache[key] = value."""
        self.set(key, value)

    def stats(self) -> dict:
        """Retorna estadísticas del caché."""
        total_requests = self.hits + self.misses
        hit_rate = (self.hits / total_requests * 100) if total_requests > 0 else 0
        return {
            "name": self.name,
            "entries": len(self.cache),
            "size_mb": round(self.current_bytes / 1024 / 1024, 2),
            "max_size_mb": self.max_bytes / 1024 / 1024,
            "hits": self.hits,
            "misses": self.misses,
            "hit_rate_percent": round(hit_rate, 1)
        }

    def clear(self):
        """Limpia todo el caché."""
        self.cache.clear()
        self.current_bytes = 0
        self.hits = 0
        self.misses = 0


# >> Caché en memoria para velas de DTB (evitar enviar 11MB cada vez)
# Límite: 150MB (aproximadamente 13-14 símbolos × timeframe)
DTB_CANDLES_CACHE = LimitedMemoryCache(max_size_mb=150, name="DTB_CANDLES")

# >> Caché en memoria para patrones DTB divididos por chunks (sin sesgo de supervivencia)
# Límite: 50MB (patrones son más pequeños que velas)
DTB_PATTERNS_CACHE = LimitedMemoryCache(max_size_mb=50, name="DTB_PATTERNS")
# Formato: { "BTCUSDT_15m": { "2023-Q1": [...], "2023-Q2": [...], ... } }


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    from alert_sender import initialize_alert_sender
    await initialize_alert_sender()
    print("[STARTUP] Backend started successfully")
    print("[STARTUP] Alert sender initialized")
    print(f"[STARTUP] Backtesting cache directory: {BACKTESTING_CACHE_DIR.absolute()}")
    # Velas de las monedas nuevas, OI y funding del probador, en otro proceso (cada 2 horas como mucho)
    import market_update
    if market_update.start_in_background():
        print(f"[STARTUP] Actualizando velas, OI y funding del probador en segundo plano: {market_update.LOG}")

    # 🔍 DIAGNÓSTICO: Listar TODAS las rutas registradas al startup
    print("\n" + "="*80)
    print("🚀 TODAS LAS RUTAS REGISTRADAS:")
    print("="*80)
    for route in app.routes:
        path = getattr(route, 'path', str(route))
        methods = getattr(route, 'methods', set())
        name = getattr(route, 'name', 'unknown')
        methods_str = str(methods) if methods else 'N/A'
        print(f"  {methods_str:20s} {path:50s} (name: {name})")
    print("="*80)

    # 🔍 Específicamente screenshots
    print("\n" + "="*80)
    print("📸 SCREENSHOT ENDPOINTS:")
    print("="*80)
    for route in app.routes:
        path = str(getattr(route, 'path', ''))
        if "screenshot" in path.lower():
            methods = getattr(route, 'methods', set())
            name = getattr(route, 'name', 'unknown')
            methods_str = str(methods) if methods else 'N/A'
            print(f"  {methods_str:20s} {path:50s} (name: {name})")
    print("="*80 + "\n")

    yield

    # Shutdown
    from alert_sender import shutdown_alert_sender
    await shutdown_alert_sender()
    print("[SHUTDOWN] Backend shutdown complete")


app = FastAPI(
    title="Crypto Watchlist Backend",
    description="Servidor backend para la Watchlist de criptomonedas con Bybit Futures",
    version="2.7.0 - Rate Limiting",
    lifespan=lifespan
)

# Rate Limiting: registrar en la app
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# SEGURIDAD: CORS limitado a orígenes conocidos
# Backtester frontend corre en puerto 9001 o 9002 (si 9001 está ocupado)
ALLOWED_ORIGINS = [
    "http://localhost:9001",      # Backtester frontend (Vite - puerto principal)
    "http://127.0.0.1:9001",
    "http://localhost:9002",      # Backtester frontend (Vite - puerto alternativo)
    "http://127.0.0.1:9002",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
)

# Cache reducido a 30 minutos para datos más frescos
CACHE_MAX_AGE = 1800  # 30 minutos en segundos

# Límites máximos de días por timeframe
# NOTA: 1m y 5m tienen límites extendidos para backtesting
MAX_DAYS_BY_INTERVAL = {
    "1": 730,    # 1 minuto -> máx 2 años (1,051,200 velas) - BACKTESTING
    "3": 10,     # 3 min -> máx 10 días
    "5": 1825,   # 5 minutos -> máx 5 años (525,600 velas) - BACKTESTING
    "15": 1825,  # 15 min -> máx 5 años (175,200 velas) - BACKTESTING
    "30": 1825,  # 30 min -> máx 5 años
    "60": 1825,  # 1 hora -> máx 5 años (43,800 velas)
    "120": 1825, # 2 horas -> máx 5 años
    "240": 1825, # 4 horas -> máx 5 años (10,950 velas)
    "D": 1825,   # 1 día -> máx 5 años
    "W": 1825,   # 1 semana -> máx 5 años
}

def sanitize_filename(name: str) -> str:
    """
    Sanitiza un nombre para uso seguro en rutas de archivo.
    Previene Path Traversal eliminando caracteres peligrosos.
    """
    import re
    # Solo permite alfanuméricos, guiones y guiones bajos
    sanitized = re.sub(r'[^a-zA-Z0-9_\-]', '', name)
    # Previene nombres vacíos
    if not sanitized:
        sanitized = "invalid"
    return sanitized


def load_cache(symbol: str, interval: str, indicator: str):
    """Carga datos del cache si existen y son recientes"""
    # SEGURIDAD: Sanitizar inputs para prevenir Path Traversal
    safe_symbol = sanitize_filename(symbol)
    safe_interval = sanitize_filename(interval)
    safe_indicator = sanitize_filename(indicator)

    cache_file = CACHE_DIR / f"{safe_symbol}_{safe_interval}_{safe_indicator}.json"
    if cache_file.exists():
        try:
            with open(cache_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
                if 'timestamp' in data:
                    cache_age = time.time() - data['timestamp']
                    if cache_age < CACHE_MAX_AGE:
                        return data
                    else:
                        print(f"[CACHE EXPIRED] {symbol} {interval} {indicator} - {cache_age:.0f}s old")
        except Exception as e:
            print(f"[CACHE ERROR] {symbol} {interval} {indicator}: {str(e)}")
    return None

def save_cache(symbol: str, interval: str, indicator: str, data: dict):
    """Guarda datos en cache con timestamp"""
    # SEGURIDAD: Sanitizar inputs para prevenir Path Traversal
    safe_symbol = sanitize_filename(symbol)
    safe_interval = sanitize_filename(interval)
    safe_indicator = sanitize_filename(indicator)

    data['timestamp'] = time.time()
    cache_file = CACHE_DIR / f"{safe_symbol}_{safe_interval}_{safe_indicator}.json"
    with open(cache_file, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def calculate_volume_delta(candles_data):
    """Calcula Volume Delta y CVD a partir de datos de velas"""
    klines = []
    cvd = 0
    
    for candle in candles_data:
        open_price = candle['open']
        close_price = candle['close']
        volume = candle['volume']
        
        if close_price >= open_price:
            volume_delta = volume
        else:
            volume_delta = -volume
        
        cvd += volume_delta
        
        kline = {
            'timestamp': candle['timestamp'],
            'open': open_price,
            'high': candle['high'],
            'low': candle['low'],
            'close': close_price,
            'volume': volume,
            'volumeDelta': volume_delta,
            'cvd': cvd
        }
        klines.append(kline)
    
    return klines

@app.get("/api/status")
@limiter.limit("100/minute")
def status(request: Request):
    now_utc = datetime.now(timezone.utc)
    now_colombia = now_utc.astimezone(COLOMBIA_TZ)

    cache_files = list(CACHE_DIR.glob("*_volumedelta.json"))

    return {
        "status": "ok",
        "time_utc": int(now_utc.timestamp()),
        "time_colombia": now_colombia.strftime("%Y-%m-%d %H:%M:%S"),
        "timezone": "America/Bogota (UTC-5)",
        "cache_files": len(cache_files),
        "version": "2.6.0 - OPT: LRU Cache con límite de memoria",
        "cache_duration": "30 minutos",
        "cache_max_age_seconds": CACHE_MAX_AGE,
        "max_days_limits": MAX_DAYS_BY_INTERVAL,
        "memory_cache": {
            "dtb_candles": DTB_CANDLES_CACHE.stats(),
            "dtb_patterns": DTB_PATTERNS_CACHE.stats()
        }
    }

INTERVAL_MAP = {
    "1": "1",
    "3": "3",
    "5": "5",
    "15": "15",
    "30": "30",
    "60": "60",
    "120": "120",
    "240": "240",
    "D": "D",
    "W": "W",
}

def get_interval_minutes(interval: str) -> int:
    if interval == "D":
        return 1440
    elif interval == "W":
        return 10080
    else:
        return int(interval)

async def _fetch_historical_internal(symbol: str, interval: str = "15", days: int = 30, skip_day_limit: bool = False):
    """
    Función interna para obtener datos históricos SIN rate limiting.
    Usada por otros endpoints internamente.

    Args:
        symbol: Par de trading (ej: BTCUSDT)
        interval: Timeframe (1, 5, 15, 60, D, etc)
        days: Días de datos a obtener
        skip_day_limit: Si True, no aplica MAX_DAYS_BY_INTERVAL (para backtesting)
    """
    try:
        interval_clean = (
            interval.replace("m", "")
            .replace("h", "")
            .replace("d", "D")
            .replace("w", "W")
        )

        if "h" in interval.lower() and interval_clean.isdigit():
            interval_clean = str(int(interval_clean) * 60)

        interval_final = INTERVAL_MAP.get(interval_clean, "15")

        # Aplicar límite máximo por timeframe (opcional para backtesting)
        max_days_allowed = MAX_DAYS_BY_INTERVAL.get(interval_final, 30)
        if skip_day_limit:
            # Para backtesting, permitir hasta 1095 días (3 años)
            max_days_allowed = max(max_days_allowed, 1095)
        days_to_fetch = min(days, max_days_allowed)

        print(f"[{symbol}] [DATA] HISTORICAL: Recibido days={days}, aplicando límite -> days_to_fetch={days_to_fetch} (máx: {max_days_allowed}) @ {interval_final}")

        interval_minutes = get_interval_minutes(interval_final)
        minutes_in_period = days_to_fetch * 24 * 60
        total_candles_needed = int(minutes_in_period / interval_minutes)

        # CRÍTICO: Limitar a 1000 velas por request (máximo de Bybit)
        limit_per_request = min(1000, total_candles_needed)

        now_ms = int(time.time() * 1000)
        # Buffer de 10 minutos al futuro
        end_ms = now_ms + (10 * 60 * 1000)
        start_ms = now_ms - (days_to_fetch * 24 * 60 * 60 * 1000)

        all_candles = []
        current_start = start_ms

        # Para backtesting con muchos días, permitir más requests
        # 1m x 365 días = 525,600 velas = ~526 requests
        # 5m x 1095 días = 315,360 velas = ~316 requests
        max_requests = 600 if skip_day_limit else 10

        async with httpx.AsyncClient(timeout=120) as client:  # Timeout aumentado para cargas grandes
            request_count = 0

            while len(all_candles) < total_candles_needed and request_count < max_requests:
                request_count += 1
                candles_remaining = total_candles_needed - len(all_candles)
                fetch_limit = min(limit_per_request, candles_remaining)

                url = (
                    "https://api.bybit.com/v5/market/kline?"
                    f"category=linear&symbol={symbol}&interval={interval_final}"
                    f"&start={current_start}&limit={fetch_limit}"
                )

                r = await client.get(url)
                data = r.json()

                if data.get("retCode") != 0:
                    print(f"[ERROR {symbol}] Bybit error: {data.get('retMsg')}")
                    break

                batch_candles = data["result"]["list"]
                if not batch_candles:
                    break

                batch_candles.reverse()
                all_candles.extend(batch_candles)

                last_candle_ts = int(batch_candles[-1][0])
                current_start = last_candle_ts + (interval_minutes * 60 * 1000)

                if current_start >= end_ms:
                    break

                # Si ya tenemos suficientes velas, salir
                if len(all_candles) >= total_candles_needed:
                    break

                await asyncio.sleep(0.1)

        candles = []
        current_time_utc = int(time.time() * 1000)

        for c in all_candles:
            ts_ms = int(c[0])

            open_ = float(c[1])
            high = float(c[2])
            low = float(c[3])
            close = float(c[4])
            volume = float(c[5])

            ts_seconds = ts_ms / 1000
            dt_utc = datetime.fromtimestamp(ts_seconds, tz=timezone.utc)
            dt_colombia = dt_utc.astimezone(COLOMBIA_TZ)

            time_diff_minutes = (current_time_utc - ts_ms) / (1000 * 60)
            is_in_progress = time_diff_minutes < interval_minutes

            candles.append({
                "timestamp": ts_ms,
                "open": open_,
                "high": high,
                "low": low,
                "close": close,
                "volume": volume,
                "in_progress": is_in_progress,
                "datetime_colombia": dt_colombia.strftime("%Y-%m-%d %H:%M:%S")
            })

        # CRÍTICO: Limitar resultado final al número exacto de velas solicitadas
        if len(candles) > total_candles_needed:
            candles = candles[-total_candles_needed:]

        now_colombia = datetime.now(COLOMBIA_TZ)

        print(f"[{symbol}] Historical: OK Devolviendo {len(candles)} velas (esperadas: {total_candles_needed})")

        return {
            "symbol": symbol,
            "interval": interval_final,
            "data": candles,
            "updated": int(time.time() * 1000),
            "updated_colombia": now_colombia.strftime("%Y-%m-%d %H:%M:%S"),
            "timezone": "America/Bogota (UTC-5)",
            "success": True,
            "total_candles": len(candles),
            "requested_candles": total_candles_needed,
            "days_requested": days,
            "days_fetched": days_to_fetch,
            "max_days_allowed": max_days_allowed
        }

    except Exception as e:
        print(f"[ERROR {symbol}] {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "symbol": symbol,
            "error": str(e),
            "success": False
        }


@app.get("/api/historical/{symbol}")
@limiter.limit("60/minute")
async def get_historical(request: Request, symbol: str, interval: str = "15", days: int = 30):
    """Endpoint HTTP para obtener datos históricos (con rate limiting)."""
    return await _fetch_historical_internal(symbol, interval, days)

@app.get("/api/volume-delta/{symbol}")
@limiter.limit("60/minute")
async def get_volume_delta(request: Request, symbol: str, interval: str = "15", days: int = 30):
    """Endpoint para obtener Volume Delta con límites por timeframe"""
    try:
        interval_clean = (
            interval.replace("m", "")
            .replace("h", "")
            .replace("d", "D")
            .replace("w", "W")
        )
        
        if "h" in interval.lower() and interval_clean.isdigit():
            interval_clean = str(int(interval_clean) * 60)
        
        interval_final = INTERVAL_MAP.get(interval_clean, "15")
        
        # CRÍTICO: Aplicar límite máximo por timeframe (IGUAL QUE EN HISTORICAL)
        max_days_allowed = MAX_DAYS_BY_INTERVAL.get(interval_final, 30)
        days_to_fetch = min(days, max_days_allowed)
        
        print(f"[{symbol}] [CHART] VOLUME DELTA: Recibido days={days}, aplicando límite -> days_to_fetch={days_to_fetch} (máx: {max_days_allowed}) @ {interval_final}")
        
        # CRÍTICO: Calcular cuántas velas necesitamos para days_to_fetch
        interval_minutes = get_interval_minutes(interval_final)
        minutes_in_period = days_to_fetch * 24 * 60
        expected_candles = int(minutes_in_period / interval_minutes)
        
        # Intentar cargar del cache
        cached_data = load_cache(symbol, interval_final, "volumedelta")
        
        if cached_data and cached_data.get("symbol") == symbol and cached_data.get("timeframe") == interval_final:
            klines = cached_data.get("klines", [])
            cache_age = time.time() - cached_data.get('timestamp', 0)
            
            if len(klines) > 0:
                print(f"[CACHE CHECK] {symbol} {interval_final} - Cache: {len(klines)} velas, Necesita: {expected_candles} velas, Age: {cache_age:.0f}s")
                
                # Si el cache tiene suficientes velas para days_to_fetch, usarlo
                if len(klines) >= expected_candles:
                    klines_to_return = klines[-expected_candles:]
                    
                    processed_data = []
                    for candle in klines_to_return:
                        processed_data.append({
                            "timestamp": candle["timestamp"],
                            "volumeDelta": candle.get("volumeDelta", 0),
                            "cvd": candle.get("cvd", 0),
                            "volume": candle["volume"]
                        })
                    
                    print(f"[CACHE HIT] OK {symbol} {interval_final} devolviendo {len(processed_data)} velas desde cache")
                    
                    return {
                        "symbol": symbol,
                        "interval": interval_final,
                        "indicator": "volumeDelta",
                        "data": processed_data,
                        "success": True,
                        "from_cache": True,
                        "cache_age_seconds": int(cache_age),
                        "total_points": len(processed_data),
                        "days_requested": days,
                        "days_fetched": days_to_fetch,
                        "max_days_allowed": max_days_allowed
                    }
                else:
                    print(f"[CACHE MISS] [ERROR] {symbol} {interval_final} - Cache insuficiente, recalculando...")
        
        # Recalcular - USAR days_to_fetch (limitado)
        print(f"[CALCULATING] {symbol} {interval_final} Volume Delta con {days_to_fetch} días")

        historical = await _fetch_historical_internal(symbol, interval_final, days_to_fetch)
        
        if not historical.get('success') or not historical.get('data'):
            print(f"[ERROR] No se pudieron obtener datos históricos para {symbol}")
            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "volumeDelta",
                "data": [],
                "success": False,
                "message": "No se pudieron obtener datos históricos"
            }
        
        candles_data = historical['data']
        print(f"[CALCULATING] Obtenidos {len(candles_data)} velas, calculando Volume Delta...")
        
        klines = calculate_volume_delta(candles_data)
        
        # Guardar en cache
        cache_data = {
            "symbol": symbol,
            "timeframe": interval_final,
            "klines": klines
        }
        save_cache(symbol, interval_final, "volumedelta", cache_data)
        print(f"[CACHE SAVED] {symbol} {interval_final} Volume Delta guardado ({len(klines)} velas)")
        
        processed_data = []
        for candle in klines:
            processed_data.append({
                "timestamp": candle["timestamp"],
                "volumeDelta": candle["volumeDelta"],
                "cvd": candle["cvd"],
                "volume": candle["volume"]
            })
        
        print(f"[SUCCESS] {symbol} {interval_final} Volume Delta: {len(processed_data)} puntos")
        
        return {
            "symbol": symbol,
            "interval": interval_final,
            "indicator": "volumeDelta",
            "data": processed_data,
            "success": True,
            "from_cache": False,
            "calculated": True,
            "total_points": len(processed_data),
            "days_requested": days,
            "days_fetched": days_to_fetch,
            "max_days_allowed": max_days_allowed
        }
        
    except Exception as e:
        print(f"[ERROR] Volume Delta {symbol}: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "symbol": symbol,
            "error": str(e),
            "success": False
        }

@app.get("/api/open-interest/{symbol}")
async def get_open_interest(
    symbol: str,
    interval: str = "15",
    days: int = 30,
    start_timestamp_ms: Optional[int] = None,  # >> NUEVO: timestamp de inicio opcional (para backtesting)
    end_timestamp_ms: Optional[int] = None,    # >> NUEVO: timestamp de fin opcional (para backtesting)
    local_only: bool = False                   # Solo la serie local, sin consultar a Bybit
):
    """
    Endpoint para obtener Open Interest de Bybit Futures
    Calcula OI Flow Sentiment siguiendo el patrón LuxAlgo

    Parámetros opcionales para backtesting:
    - start_timestamp_ms: timestamp en milisegundos del inicio del rango
    - end_timestamp_ms: timestamp en milisegundos del fin del rango

    Si se proporcionan, se ignora el parámetro 'days' y se usa el rango exacto.
    """
    try:
        interval_clean = (
            interval.replace("m", "")
            .replace("h", "")
            .replace("d", "D")
            .replace("w", "W")
        )

        if "h" in interval.lower() and interval_clean.isdigit():
            interval_clean = str(int(interval_clean) * 60)

        interval_final = INTERVAL_MAP.get(interval_clean, "15")

        # Con un rango, primero la serie local: cubre años y no depende de lo que Bybit conserve
        if start_timestamp_ms is not None and end_timestamp_ms is not None:
            local = await run_in_threadpool(oi_store.series, sanitize_filename(symbol), interval_final, start_timestamp_ms, end_timestamp_ms)
            if local is not None:
                return {"symbol": symbol, "interval": interval_final, "indicator": "openInterest",
                        "success": True, "source": "local", **local}
            if local_only:
                return {"symbol": symbol, "interval": interval_final, "indicator": "openInterest",
                        "success": False, "source": "none", "data": []}

        # 🔧 FIX: Inicializar variables de metadata ANTES de usarlas
        # Esto previene UnboundLocalError si hay excepción temprana
        oi_first_timestamp = None
        oi_last_timestamp = None
        oi_first_date = ""
        oi_last_date = ""
        oi_interval = ""

        # Aplicar límite máximo por timeframe
        max_days_allowed = MAX_DAYS_BY_INTERVAL.get(interval_final, 30)
        days_to_fetch = min(days, max_days_allowed)

        print(f"[{symbol}] OPEN INTEREST: Recibido days={days}, aplicando limite -> days_to_fetch={days_to_fetch} (max: {max_days_allowed}) @ {interval_final}")

        # 🎯 USAR CACHÉ PERMANENTE (sin TTL, datos históricos inmutables)
        # Intentar cargar del caché permanente primero
        cached_data = load_oi_permanent_cache(symbol, interval_final)

        if cached_data and cached_data.get("symbol") == symbol and cached_data.get("interval") == interval_final:
            print(f"[OI PERMANENT CACHE] ✅ CACHE HIT para {symbol} @ {interval_final}")

            # Extraer metadata si existe
            oi_first_timestamp = cached_data.get("oi_first_timestamp")
            oi_last_timestamp = cached_data.get("oi_last_timestamp")
            oi_first_date = cached_data.get("oi_first_date", "")
            oi_last_date = cached_data.get("oi_last_date", "")
            oi_interval = cached_data.get("oi_interval", "unknown")

            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "openInterest",
                "data": cached_data.get("data", []),
                "success": True,
                "from_cache": True,
                "from_permanent_cache": True,
                "days_requested": days,
                "days_fetched": days_to_fetch,
                "max_days_allowed": max_days_allowed,
                "oi_first_timestamp": oi_first_timestamp,
                "oi_last_timestamp": oi_last_timestamp,
                "oi_first_date": oi_first_date,
                "oi_last_date": oi_last_date,
                "oi_interval": oi_interval
            }

        # Bybit Open Interest usa intervalos específicos
        # Disponibles: 5min, 15min, 30min, 1h, 4h, 1d
        # NOTA: 2h NO está disponible, usar 1h en su lugar
        oi_interval_map = {
            "5": "5min",
            "15": "15min",
            "30": "30min",
            "60": "1h",
            "120": "1h",  # 2h no disponible, usar 1h
            "240": "4h",
            "D": "1d"
        }

        # Mapeo inverso: de Bybit interval a minutos
        oi_interval_to_minutes = {
            "5min": 5,
            "15min": 15,
            "30min": 30,
            "1h": 60,
            "4h": 240,
            "1d": 1440
        }

        oi_interval = oi_interval_map.get(interval_final, "15min")
        oi_interval_minutes = oi_interval_to_minutes.get(oi_interval, 15)

        # CRÍTICO: Calcular puntos necesarios basándose en el intervalo de OI, NO el de las velas
        # Porque podemos tener velas de 2h pero OI de 1h (el doble de puntos)
        minutes_in_period = days_to_fetch * 24 * 60
        total_points_needed = int(minutes_in_period / oi_interval_minutes)

        print(f"[OI CALCULATION] interval_final={interval_final} -> oi_interval={oi_interval} ({oi_interval_minutes} min)")
        print(f"[OI CALCULATION] {days_to_fetch} días × 24h × 60min / {oi_interval_minutes} min = {total_points_needed} puntos necesarios")

        # Bybit devuelve máximo 200 puntos por request
        limit_per_request = 200

        # Calcular timestamps
        # >> CORREGIDO: Si se proporcionan timestamps específicos (backtesting), usarlos
        if start_timestamp_ms is not None and end_timestamp_ms is not None:
            start_ms = start_timestamp_ms
            end_ms = end_timestamp_ms
            print(f"[OI BACKTESTING MODE] Usando rango específico: {start_ms} - {end_ms}")
            start_date = datetime.fromtimestamp(start_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")
            end_date = datetime.fromtimestamp(end_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")
            print(f"[OI BACKTESTING MODE] Rango: {start_date} -> {end_date}")
        else:
            # Modo normal: desde ahora hacia atrás
            now_ms = int(time.time() * 1000)
            end_ms = now_ms + (10 * 60 * 1000)  # Buffer de 10 minutos al futuro
            start_ms = now_ms - (days_to_fetch * 24 * 60 * 60 * 1000)
            print(f"[OI LIVE MODE] Obteniendo desde ahora hacia atrás: {days_to_fetch} días")

        all_oi_data = []
        current_end = end_ms

        async with httpx.AsyncClient(timeout=30) as client:
            request_count = 0
            max_requests = 600  # 600 × 200 = 120,000 puntos max → 416 días en 5min, 1249 días en 15min, 6+ años en 1h+

            # Hacer múltiples requests hasta obtener todos los datos necesarios
            while len(all_oi_data) < total_points_needed and request_count < max_requests:
                request_count += 1

                url = (
                    "https://api.bybit.com/v5/market/open-interest?"
                    f"category=linear&symbol={symbol}&intervalTime={oi_interval}"
                    f"&limit={limit_per_request}&endTime={current_end}"
                )

                # Convertir timestamp a fecha para debug
                end_date = datetime.fromtimestamp(current_end / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")
                print(f"[BYBIT API] Request {request_count}/{max_requests}: endTime={current_end} ({end_date}) | {len(all_oi_data)}/{total_points_needed} puntos")
                # >> DEBUG: Log URL completa
                print(f"[OI DEBUG] Full URL: {url}")

                r = await client.get(url)
                data = r.json()

                # >> DEBUG: Log respuesta de Bybit
                print(f"[OI DEBUG] Bybit retCode={data.get('retCode')}, retMsg={data.get('retMsg', 'OK')}")
                if data.get("result"):
                    print(f"[OI DEBUG] Result list length: {len(data.get('result', {}).get('list', []))}")

                if data.get("retCode") != 0:
                    print(f"[ERROR {symbol}] Bybit OI error: {data.get('retMsg')}")
                    if request_count == 1:  # Solo error si es el primer request
                        return {
                            "symbol": symbol,
                            "interval": interval_final,
                            "indicator": "openInterest",
                            "data": [],
                            "success": False,
                            "error": data.get('retMsg', 'Unknown error')
                        }
                    break

                oi_batch = data["result"]["list"]

                if not oi_batch:
                    print(f"[INFO {symbol}] No más datos de OI disponibles en este request")
                    break

                # Log del batch recibido
                batch_oldest = datetime.fromtimestamp(int(oi_batch[-1]["timestamp"]) / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")
                batch_newest = datetime.fromtimestamp(int(oi_batch[0]["timestamp"]) / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")
                print(f"[BATCH] Recibidos {len(oi_batch)} puntos: {batch_oldest} -> {batch_newest}")

                # oi_batch viene en orden descendente (más reciente primero)
                # Agregar al inicio de all_oi_data para mantener orden cronológico
                all_oi_data = oi_batch + all_oi_data

                # Actualizar current_end para el siguiente batch
                # El más antiguo de este batch es el último elemento
                oldest_item = oi_batch[-1]
                oldest_ts = int(oldest_item["timestamp"])

                # Si ya llegamos al inicio del periodo, salir
                if oldest_ts <= start_ms:
                    print(f"[INFO {symbol}] Alcanzamos el inicio del periodo solicitado")
                    break

                # Siguiente request debe terminar justo antes del más antiguo de este batch
                current_end = oldest_ts - 1

                # Si ya tenemos suficientes puntos, salir
                if len(all_oi_data) >= total_points_needed:
                    print(f"[INFO {symbol}] Tenemos suficientes puntos ({len(all_oi_data)}/{total_points_needed})")
                    break

                # Pequeña pausa entre requests
                await asyncio.sleep(0.1)

            if not all_oi_data:
                print(f"[ERROR {symbol}] No hay datos de Open Interest disponibles")
                return {
                    "symbol": symbol,
                    "interval": interval_final,
                    "indicator": "openInterest",
                    "data": [],
                    "success": False,
                    "error": "No Open Interest data available"
                }

            print(f"[INFO {symbol}] Total obtenido: {len(all_oi_data)} puntos en {request_count} requests")

            # IMPORTANTE: all_oi_data está en orden DESCENDENTE (más reciente primero)
            # porque Bybit devuelve descendente y agregamos al inicio
            # Necesitamos invertirlo a ASCENDENTE (más antiguo primero)
            all_oi_data.reverse()

            # Verificar orden
            if len(all_oi_data) >= 2:
                first_ts = int(all_oi_data[0]["timestamp"])
                last_ts = int(all_oi_data[-1]["timestamp"])
                print(f"[INFO {symbol}] Orden de datos: primer_ts={first_ts}, último_ts={last_ts}, orden_correcto={first_ts < last_ts}")

            # Procesar datos
            # all_oi_data ahora sí está en orden cronológico ascendente
            processed_data = []

            for item in all_oi_data:
                ts_ms = int(item["timestamp"])
                oi_value = float(item["openInterest"])

                # Convertir timestamp a datetime Colombia
                ts_seconds = ts_ms / 1000
                dt_utc = datetime.fromtimestamp(ts_seconds, tz=timezone.utc)
                dt_colombia = dt_utc.astimezone(COLOMBIA_TZ)

                processed_data.append({
                    "timestamp": ts_ms,
                    "openInterest": oi_value,
                    "datetime_colombia": dt_colombia.strftime("%Y-%m-%d %H:%M:%S")
                })

            # 🎯 GUARDAR EN CACHÉ PERMANENTE (sin TTL)
            # Los datos históricos de OI son inmutables, igual que las velas
            cache_data = {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "openInterest",
                "data": processed_data,
                # Incluir metadata para referencia rápida
                "oi_first_timestamp": oi_first_timestamp,
                "oi_last_timestamp": oi_last_timestamp,
                "oi_first_date": oi_first_date,
                "oi_last_date": oi_last_date,
                "oi_interval": oi_interval,
                "total_points": len(processed_data),
                "days_fetched": days_to_fetch
            }
            save_oi_permanent_cache(symbol, interval_final, cache_data)
            print(f"[OI PERMANENT CACHE] 💾 {symbol} {interval_final} Open Interest guardado ({len(processed_data)} puntos)")

            print(f"[SUCCESS] {symbol} {interval_final} Open Interest: {len(processed_data)} puntos")

            # >> DEBUG: Log de respuesta final
            if len(processed_data) > 0:
                print(f"[OI DEBUG FINAL] {symbol} interval={interval_final} oi_interval={oi_interval}")
                print(f"[OI DEBUG FINAL] First 3 items: {processed_data[:3]}")
                print(f"[OI DEBUG FINAL] Last 3 items: {processed_data[-3:]}")
            else:
                print(f"[OI DEBUG FINAL] {symbol} WARNING: processed_data is EMPTY")

            # Calcular metadata de cobertura OI
            oi_first_timestamp = processed_data[0]["timestamp"] if processed_data else None
            oi_last_timestamp = processed_data[-1]["timestamp"] if processed_data else None
            oi_first_date = processed_data[0].get("datetime_colombia", "") if processed_data else ""
            oi_last_date = processed_data[-1].get("datetime_colombia", "") if processed_data else ""

            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "openInterest",
                "data": processed_data,
                "success": True,
                "from_cache": False,
                "calculated": True,
                "total_points": len(processed_data),
                "days_requested": days,
                "days_fetched": days_to_fetch,
                "max_days_allowed": max_days_allowed,
                "api_requests_made": request_count,
                "oi_first_timestamp": oi_first_timestamp,
                "oi_last_timestamp": oi_last_timestamp,
                "oi_first_date": oi_first_date,
                "oi_last_date": oi_last_date,
                "oi_interval": oi_interval
            }

    except Exception as e:
        # MEJORADO: Logging más detallado para debugging
        print(f"\n{'='*80}")
        print(f"❌ ERROR CRÍTICO en get_open_interest")
        print(f"{'='*80}")
        print(f"Symbol: {symbol}")
        print(f"Interval solicitado: {interval}")
        print(f"Interval final (OI): {interval_final}")
        print(f"Days: {days}")
        print(f"Start timestamp: {start_timestamp_ms} ({datetime.fromtimestamp(start_timestamp_ms/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M') if start_timestamp_ms else 'None'})")
        print(f"End timestamp: {end_timestamp_ms} ({datetime.fromtimestamp(end_timestamp_ms/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M') if end_timestamp_ms else 'None'})")
        print(f"Exception type: {type(e).__name__}")
        print(f"Exception message: {str(e)}")
        print(f"{'='*80}\n")
        import traceback
        traceback.print_exc()
        return {
            "symbol": symbol,
            "interval": interval_final,
            "indicator": "openInterest",
            "data": [],
            "success": False,
            "error": f"{type(e).__name__}: {str(e)}"
        }

@app.post("/api/clear-cache")
async def clear_cache(
    include_oi: bool = False,
    include_candles: bool = False,
    symbol: str = None  # Opcional: limpiar solo un símbolo específico
):
    """
    Endpoint para limpiar caché manualmente con opciones granulares.

    Parámetros:
    - include_oi: Si True, limpia caché permanente de Open Interest
    - include_candles: Si True, limpia caché permanente de velas (CUIDADO: descarga pesada)
    - symbol: Opcional, limpia solo este símbolo específico

    Por defecto: Solo limpia caché temporal (30 min TTL)
    """
    try:
        results = {
            "temp_cache": 0,
            "oi_cache": 0,
            "candles_cache": 0
        }

        # 1. Limpiar caché temporal (siempre)
        if symbol:
            # Limpiar solo archivos del símbolo específico
            pattern = f"{sanitize_filename(symbol)}_*.json"
            temp_files = list(CACHE_DIR.glob(pattern))
        else:
            # Limpiar todo el caché temporal
            temp_files = list(CACHE_DIR.glob("*.json"))

        for cache_file in temp_files:
            cache_file.unlink()
            results["temp_cache"] += 1

        print(f"[CLEAR CACHE] 🗑️ Caché temporal: {results['temp_cache']} archivos eliminados")

        # 2. Limpiar caché permanente de OI (opcional)
        if include_oi:
            if symbol:
                # Limpiar OI solo del símbolo específico
                pattern = f"{sanitize_filename(symbol)}_*_oi.json.gz"
                oi_files = list(BACKTESTING_CACHE_DIR.glob(pattern))
            else:
                # Limpiar todos los archivos de OI
                oi_files = list(BACKTESTING_CACHE_DIR.glob("*_oi.json.gz"))

            for oi_file in oi_files:
                oi_file.unlink()
                results["oi_cache"] += 1

            print(f"[CLEAR CACHE] 🗑️ Caché permanente OI: {results['oi_cache']} archivos eliminados")

        # 3. Limpiar caché permanente de velas (opcional, CUIDADO)
        if include_candles:
            if symbol:
                # Limpiar velas solo del símbolo específico
                pattern = f"{sanitize_filename(symbol)}_backtesting_data.json.gz"
                candle_files = list(BACKTESTING_CACHE_DIR.glob(pattern))
            else:
                # Limpiar todos los archivos de velas
                candle_files = list(BACKTESTING_CACHE_DIR.glob("*_backtesting_data.json.gz"))

            for candle_file in candle_files:
                candle_file.unlink()
                results["candles_cache"] += 1

            print(f"[CLEAR CACHE] ⚠️ Caché permanente VELAS: {results['candles_cache']} archivos eliminados (descarga pesada)")

        total_deleted = sum(results.values())

        message_parts = [f"Caché temporal: {results['temp_cache']} archivos"]
        if include_oi:
            message_parts.append(f"OI permanente: {results['oi_cache']} archivos")
        if include_candles:
            message_parts.append(f"Velas permanentes: {results['candles_cache']} archivos")

        return {
            "success": True,
            "message": f"Cache limpiado - {', '.join(message_parts)}",
            "total_deleted": total_deleted,
            "details": results
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

@app.post("/api/upload-cache/{symbol}")
async def upload_cache(symbol: str, interval: str, data: dict):
    """Endpoint para subir datos al cache manualmente"""
    try:
        if "klines" not in data or "symbol" not in data or "timeframe" not in data:
            return {"success": False, "message": "Estructura inválida"}

        save_cache(symbol, interval, "volumedelta", data)

        return {
            "success": True,
            "message": f"Datos cargados para {symbol} {interval}",
            "candles": len(data["klines"])
        }

    except Exception as e:
        return {"success": False, "error": str(e)}


# ==================== SUPPORT/RESISTANCE FUNCTIONS ====================
# Viven en sr_levels.py (las usa tambien la suite en tiempo real)
from sr_levels import (calculate_z_score, detect_pivots, cluster_levels, calculate_level_strength,  # noqa: E402
                       detect_consolidation_zones, determine_level_status)


@app.get("/api/support-resistance/{symbol}")
async def get_support_resistance(
    symbol: str,
    interval: str = "15",
    days: int = 30,
    volume_method: str = "zscore",
    z_score_threshold: float = 1.5,
    z_score_period: int = 50,
    left_bars: int = 15,
    right_bars: int = 15,
    min_touches: int = 1,
    cluster_distance: float = 0.5,
    max_levels: int = 20
):
    """
    Endpoint para detectar niveles de Soporte y Resistencia con volumen significativo

    Parámetros:
        - symbol: Par a analizar (ej: BTCUSDT)
        - interval: Intervalo temporal (15, 60, 240, D, etc.)
        - days: Días históricos a analizar
        - volume_method: "zscore" o "simple"
        - z_score_threshold: Umbral de z-score para filtrar volumen (1.5 por defecto)
        - z_score_period: Período para calcular z-score (50 por defecto)
        - left_bars: Barras a la izquierda del pivot (15 por defecto)
        - right_bars: Barras a la derecha del pivot (15 por defecto)
        - min_touches: Mínimo de toques para considerar nivel válido (1 por defecto)
        - cluster_distance: Distancia en % para agrupar niveles (0.5 por defecto)
        - max_levels: Máximo de niveles a retornar (20 por defecto)
    """
    try:
        interval_clean = (
            interval.replace("m", "")
            .replace("h", "")
            .replace("d", "D")
            .replace("w", "W")
        )

        if "h" in interval.lower() and interval_clean.isdigit():
            interval_clean = str(int(interval_clean) * 60)

        interval_final = INTERVAL_MAP.get(interval_clean, "15")

        print(f"[{symbol}] [DATA] SUPPORT/RESISTANCE: interval={interval_final}, days={days}, z_threshold={z_score_threshold}")

        # Intentar cargar del cache
        cache_key = f"sr_{volume_method}_{z_score_threshold}_{z_score_period}_{left_bars}_{right_bars}_{min_touches}_{cluster_distance}"
        cached_data = load_cache(symbol, interval_final, cache_key)

        if cached_data and cached_data.get("symbol") == symbol:
            cache_age = time.time() - cached_data.get('timestamp', 0)
            print(f"[CACHE HIT] OK {symbol} {interval_final} S/R desde cache (age: {cache_age:.0f}s)")

            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "supportResistance",
                "data": cached_data.get("data", {}),
                "config": cached_data.get("config", {}),
                "success": True,
                "from_cache": True,
                "cache_age_seconds": int(cache_age)
            }

        # Obtener datos históricos
        historical = await _fetch_historical_internal(symbol, interval_final, days)

        if not historical.get('success') or not historical.get('data'):
            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "supportResistance",
                "data": {},
                "success": False,
                "error": "No se pudieron obtener datos históricos"
            }

        candles = historical['data']
        print(f"[{symbol}] Analizando {len(candles)} velas para S/R")

        # Calcular Z-Score del volumen
        volumes = [c['volume'] for c in candles]
        z_scores = None

        if volume_method == "zscore":
            z_scores = calculate_z_score(volumes, z_score_period)
            print(f"[{symbol}] Z-Scores calculados (period={z_score_period})")

        # Detectar pivots
        pivots = detect_pivots(candles, left_bars, right_bars, z_scores, z_score_threshold)
        print(f"[{symbol}] Pivots detectados: {len(pivots)}")

        # Agrupar niveles
        levels = cluster_levels(pivots, cluster_distance)
        print(f"[{symbol}] Niveles agrupados: {len(levels)}")

        # Filtrar por mínimo de touches
        levels = [l for l in levels if l['touches'] >= min_touches]
        print(f"[{symbol}] Niveles después de filtrar por min_touches: {len(levels)}")

        # Calcular strength para cada nivel
        current_time_ms = int(time.time() * 1000)
        current_price = candles[-1]['close']

        for level in levels:
            level['strength'] = calculate_level_strength(level, current_time_ms)
            status, break_volume = determine_level_status(level, current_price, candles)
            level['status'] = status
            level['break_volume'] = break_volume

        # Ordenar por strength y limitar
        levels = sorted(levels, key=lambda x: x['strength'], reverse=True)[:max_levels]

        # Detectar zonas de consolidación
        consolidation_zones = detect_consolidation_zones(levels, min_levels=3, max_distance_pct=2.0)
        print(f"[{symbol}] Zonas de consolidación detectadas: {len(consolidation_zones)}")

        # Separar en soportes y resistencias
        resistances = [l for l in levels if l['type'] == 'resistance']
        supports = [l for l in levels if l['type'] == 'support']

        # Preparar respuesta
        response_data = {
            "resistances": [
                {
                    "price": r['price'],
                    "type": "resistance",
                    "strength": r['strength'],
                    "touches": r['touches'],
                    "avgVolume": r['avg_z_score'],
                    "firstTouch": r['first_touch'],
                    "lastTouch": r['last_touch'],
                    "status": r['status'],
                    "breakVolume": r['break_volume']
                }
                for r in resistances
            ],
            "supports": [
                {
                    "price": s['price'],
                    "type": "support",
                    "strength": s['strength'],
                    "touches": s['touches'],
                    "avgVolume": s['avg_z_score'],
                    "firstTouch": s['first_touch'],
                    "lastTouch": s['last_touch'],
                    "status": s['status'],
                    "breakVolume": s['break_volume']
                }
                for s in supports
            ],
            "consolidationZones": [
                {
                    "centerPrice": z['center_price'],
                    "minPrice": z['min_price'],
                    "maxPrice": z['max_price'],
                    "rangePct": z['range_pct'],
                    "numLevels": z['num_levels'],
                    "totalTouches": z['total_touches'],
                    "avgStrength": z['avg_strength']
                }
                for z in consolidation_zones
            ],
            "currentPrice": current_price,
            "volumeStats": {
                "method": volume_method,
                "zScoreThreshold": z_score_threshold if volume_method == "zscore" else None,
                "period": z_score_period if volume_method == "zscore" else None,
                "currentZScore": z_scores[-1] if z_scores else None
            }
        }

        config_used = {
            "volumeMethod": volume_method,
            "zScoreThreshold": z_score_threshold,
            "zScorePeriod": z_score_period,
            "leftBars": left_bars,
            "rightBars": right_bars,
            "minTouches": min_touches,
            "clusterDistance": cluster_distance,
            "maxLevels": max_levels
        }

        # Guardar en cache
        cache_data = {
            "symbol": symbol,
            "interval": interval_final,
            "data": response_data,
            "config": config_used
        }
        save_cache(symbol, interval_final, cache_key, cache_data)
        print(f"[CACHE SAVED] {symbol} {interval_final} S/R guardado")

        print(f"[SUCCESS] {symbol} {interval_final} S/R: {len(supports)} soportes, {len(resistances)} resistencias, {len(consolidation_zones)} zonas")

        return {
            "symbol": symbol,
            "interval": interval_final,
            "indicator": "supportResistance",
            "data": response_data,
            "config": config_used,
            "success": True,
            "from_cache": False
        }

    except Exception as e:
        print(f"[ERROR] Support/Resistance {symbol}: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "symbol": symbol,
            "interval": interval_final,
            "indicator": "supportResistance",
            "data": {},
            "success": False,
            "error": str(e)
        }


# ==================== REJECTION PATTERN ENDPOINTS ====================

from fastapi import Request
from typing import Optional
from rejection_detector import RejectionDetector, serialize_pattern
from alert_sender import send_pattern_alert
from double_topbottom_detector import DoubleTopBottomDetector, serialize_pattern as serialize_double_pattern
from vwap_calculator import vwap_calculator

rejection_detector = RejectionDetector()
double_detector = DoubleTopBottomDetector()


# >> Helper function para dividir patrones en chunks trimestrales
def divide_patterns_into_chunks(patterns):
    """
    Divide patrones en chunks por trimestre para evitar sesgo de supervivencia

    Returns:
        dict: { "2023-Q1": [...], "2023-Q2": [...], ... }
    """
    from datetime import datetime
    from collections import defaultdict

    chunks = defaultdict(list)

    for pattern in patterns:
        # Obtener timestamp del patrón (usar segundo extremo como referencia)
        timestamp = pattern.get('secondExtreme', {}).get('timestamp', 0)

        # Convertir a fecha
        dt = datetime.fromtimestamp(timestamp / 1000)  # timestamp en ms

        # Determinar trimestre
        quarter = (dt.month - 1) // 3 + 1
        chunk_key = f"{dt.year}-Q{quarter}"

        chunks[chunk_key].append(pattern)

    # Convertir defaultdict a dict normal y ordenar por clave
    return dict(sorted(chunks.items()))


@app.post("/api/rejection-patterns/detect")
async def detect_rejection_patterns(request: Request):
    """
    Detects rejection patterns based on user configuration

    Body:
    {
      "symbol": "BTCUSDT",
      "interval": "4h",
      "days": 7,
      "config": { ... },  # Pattern configuration
      "referenceContexts": [ ... ],  # Reference contexts
      "candles": [ ... ]  # Opcional, backtesting: velas ya cerradas en la hora simulada
    }

    Con candles no se piden velas recientes, cada vela solo se valida con niveles ya formados
    y no se envian alertas: es una simulacion.
    """
    try:
        body = await request.json()
        symbol = body.get('symbol')
        interval = body.get('interval', '4h')
        days = body.get('days', 7)
        config = body.get('config', {})
        reference_contexts = body.get('referenceContexts', [])

        if not symbol:
            return {
                "success": False,
                "error": "Symbol is required"
            }

        print(f"[REJECTION PATTERNS] Detecting patterns for {symbol} {interval}")
        print(f"  - Active contexts: {len([c for c in reference_contexts if c.get('enabled', False)])}")

        simulated_candles = body.get('candles')

        if simulated_candles:
            candles = simulated_candles
        else:
            # Get historical candles
            historical = await _fetch_historical_internal(symbol, interval, days)

            if not historical.get('success') or not historical.get('data'):
                return {
                    "success": False,
                    "error": "Could not fetch historical data"
                }

            candles = historical['data']

        # Detect patterns
        patterns = rejection_detector.detect_patterns(
            symbol,
            candles,
            config,
            reference_contexts,
            known_levels_only=bool(simulated_candles)
        )

        # Serialize patterns
        serialized_patterns = [serialize_pattern(p) for p in patterns]

        print(f"[REJECTION PATTERNS] OK Detected {len(patterns)} patterns for {symbol}")

        # Send alerts for high-confidence patterns
        if config.get('alertsEnabled', False) and not simulated_candles:
            for pattern_data in serialized_patterns:
                if pattern_data['confidence'] >= config.get('filters', {}).get('minConfidence', 60):
                    await send_pattern_alert(
                        symbol,
                        interval,
                        pattern_data,
                        config
                    )

        return {
            "success": True,
            "symbol": symbol,
            "interval": interval,
            "patterns": serialized_patterns,
            "totalPatterns": len(patterns),
            "activeContexts": len([c for c in reference_contexts if c.get('enabled', False)])
        }

    except Exception as e:
        print(f"[ERROR] Rejection patterns detection: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }


@app.get("/api/rejection-patterns/available-contexts/{symbol}")
async def get_available_contexts(symbol: str, interval: str = "4h"):
    """
    Returns all available reference contexts for a symbol

    This is a placeholder implementation. In production, this would:
    1. Query active Volume Profiles from frontend state or cache
    2. Query fixed ranges from localStorage or database
    3. Query active ranges from Range Detector

    For now, we return a sample structure that the frontend can populate.
    """
    contexts = []

    # Note: This would need to integrate with your Volume Profile and Range Detector data
    # For now, returning empty to let frontend manage the contexts

    return {
        "success": True,
        "symbol": symbol,
        "interval": interval,
        "contexts": contexts,
        "message": "Frontend should populate contexts from active indicators"
    }


# ==================== BACKTESTING ENGINE ENDPOINTS ====================

@app.get("/api/backtesting/test-metadata")
async def test_backtesting_metadata():
    """
    Endpoint de diagnóstico para probar la generación de metadata
    sin tener que esperar la carga completa de datos
    """
    try:
        print("[TEST-METADATA] Iniciando prueba...")

        # Simular timeframes_data con datos mínimos
        timeframes_data = {
            "1m": {"main": [{"timestamp": 1704067200000}], "subdivisions": [], "open_interest": []},
            "5m": {"main": [{"timestamp": 1704067200000}], "subdivisions": [], "open_interest": []},
            "15m": {"main": [{"timestamp": 1704067200000}], "subdivisions": [], "open_interest": []},
            "1h": {"main": [{"timestamp": 1704067200000}], "subdivisions": [], "open_interest": []},
            "4h": {"main": [{"timestamp": 1704067200000}], "subdivisions": [], "open_interest": []}
        }

        print("[TEST-METADATA] PASO 1: Calculando timestamps...")
        all_timestamps = []
        for tf_data in timeframes_data.values():
            all_timestamps.extend([c["timestamp"] for c in tf_data["main"]])

        print(f"[TEST-METADATA] PASO 2: Total timestamps: {len(all_timestamps)}")

        if all_timestamps:
            min_ts = min(all_timestamps)
            max_ts = max(all_timestamps)
            print(f"[TEST-METADATA] PASO 3: min_ts={min_ts}, max_ts={max_ts}")

            start_date = datetime.fromtimestamp(min_ts / 1000, tz=COLOMBIA_TZ)
            end_date = datetime.fromtimestamp(max_ts / 1000, tz=COLOMBIA_TZ)
            print(f"[TEST-METADATA] PASO 4: Fechas calculadas OK")
        else:
            start_date = end_date = datetime.now(COLOMBIA_TZ)

        print("[TEST-METADATA] PASO 5: Construyendo days_info...")
        days_info = {tf: cfg.get("days", 730) for tf, cfg in BACKTESTING_CONFIG.items()}
        print(f"[TEST-METADATA] days_info = {days_info}")

        print("[TEST-METADATA] PASO 6: Construyendo metadata...")
        metadata = {
            "cached_at": int(time.time() * 1000),
            "cached_at_colombia": datetime.now(COLOMBIA_TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "date_range": {
                "start": start_date.strftime("%Y-%m-%d %H:%M:%S"),
                "end": end_date.strftime("%Y-%m-%d %H:%M:%S"),
                "days_by_timeframe": days_info
            }
        }

        print("[TEST-METADATA] PASO 7: TODO OK!")
        return {
            "success": True,
            "message": "Metadata generado correctamente",
            "metadata": metadata,
            "days_info": days_info
        }

    except Exception as e:
        import traceback
        import sys
        print(f"\n[TEST-METADATA ERROR] {type(e).__name__}: {str(e)}")
        traceback.print_exc()

        exc_type, exc_value, exc_tb = sys.exc_info()
        if exc_tb:
            while exc_tb.tb_next:
                exc_tb = exc_tb.tb_next
            print(f"  Linea: {exc_tb.tb_lineno}")
            print(f"  Funcion: {exc_tb.tb_frame.f_code.co_name}")

        return {
            "success": False,
            "error": str(e),
            "error_type": type(e).__name__
        }


# Selección de intervalo OI para backtesting basada en resolución REAL del timeframe
# Bybit OI intervals: 5min, 15min, 30min, 1h, 4h, 1d
# Con 600 requests × 200 puntos = 120,000 puntos máximo por descarga
# Retención empírica Bybit OI (BTCUSDT, Oct 2026):
#   5min: ~416 días (600 req), 15min: ~1249 días (600 req),
#   1h: ~2268 días/6.2 años (271 req, dato más antiguo Jul 2020),
#   4h/1d: ~2253 días/6.2 años (dato más antiguo Ago 2020)
def get_best_oi_interval(candle_interval: str) -> str:
    """
    Mapea el intervalo de velas al intervalo OI de Bybit correspondiente.
    Descarga OI a la MISMA resolución del timeframe (sin forward-fill).
    Para 1m y 3m usa 5min (el mínimo de Bybit).
    """
    # Mapeo directo: intervalo de vela → intervalo OI más cercano
    CANDLE_TO_OI = {
        "1": "5",       # 1m → 5min OI (mínimo disponible)
        "3": "5",       # 3m → 5min OI (mínimo disponible)
        "5": "5",       # 5m → 5min OI (match exacto)
        "15": "15",     # 15m → 15min OI (match exacto)
        "30": "30",     # 30m → 30min OI (match exacto)
        "60": "60",     # 1h → 1h OI (match exacto)
        "120": "60",    # 2h → 1h OI (Bybit no tiene 2h)
        "240": "240",   # 4h → 4h OI (match exacto)
        "D": "D",       # 1d → 1d OI (match exacto)
        "W": "D",       # 1w → 1d OI (Bybit no tiene semanal)
    }
    result = CANDLE_TO_OI.get(candle_interval, "60")
    print(f"[OI INTERVAL] Velas {candle_interval} → OI intervalo {result} (resolución real)")
    return result


# Configuración de timeframes y subdivisiones para backtesting
# NOTA: 1m y 5m tienen configuración especial con menos días pero más velas
BACKTESTING_CONFIG = {
    "1m": {
        "interval": "1",
        "days": 730,   # 2 años = 1,051,200 velas principales
        "subdivisions": {
            "interval": "1",  # Sin subdivisiones (avanza vela completa)
            "count": 1,
            "days": 730       # Mismos días (son la misma resolución)
        }
    },
    "5m": {
        "interval": "5",
        "days": 1825,  # 5 años = 525,600 velas principales
        "subdivisions": {
            "interval": "5",  # 🔧 OPCIÓN B: Mismo timeframe que main
            "count": 5,       # Subdividir cada vela 5m en 5 estados (visual)
            "days": 1825      # Mismos días (apunta al mismo array)
        }
    },
    "15m": {
        "interval": "15",
        "days": 1825,  # 5 años = 175,200 velas principales
        "subdivisions": {
            "interval": "15",  # 🔧 OPCIÓN B: Mismo timeframe que main
            "count": 3,        # Subdividir cada vela 15m en 3 estados (visual)
            "days": 1825       # Mismos días (apunta al mismo array)
        }
    },
    "1h": {
        "interval": "60",
        "days": 1825,  # 5 años = 43,800 velas principales
        "subdivisions": {
            "interval": "60",  # 🔧 OPCIÓN B: Mismo timeframe que main
            "count": 4,        # Subdividir cada vela 1h en 4 estados (visual)
            "days": 1825       # Mismos días (apunta al mismo array)
        }
    },
    "4h": {
        "interval": "240",
        "days": 1825,  # 5 años = 10,950 velas principales
        "subdivisions": {
            "interval": "240",  # 🔧 OPCIÓN B: Mismo timeframe que main
            "count": 4,         # Subdividir cada vela 4h en 4 estados (visual)
            "days": 1825        # Mismos días (apunta al mismo array)
        }
    }
}


def save_backtesting_cache(symbol: str, data: dict):
    """Guarda datos de backtesting en caché permanente con compresión gzip"""
    safe_symbol = sanitize_filename(symbol)
    cache_file = BACKTESTING_CACHE_DIR / f"{safe_symbol}_backtesting_data.json.gz"
    json_bytes = json.dumps(data, ensure_ascii=False).encode('utf-8')
    raw_size_mb = len(json_bytes) / (1024 * 1024)
    with gzip.open(cache_file, 'wb', compresslevel=6) as f:
        f.write(json_bytes)
    compressed_size_mb = cache_file.stat().st_size / (1024 * 1024)
    ratio = (1 - compressed_size_mb / raw_size_mb) * 100 if raw_size_mb > 0 else 0
    print(f"[BACKTESTING CACHE] Guardado {safe_symbol} - {compressed_size_mb:.1f} MB (comprimido {ratio:.0f}% desde {raw_size_mb:.1f} MB)")
    # Eliminar archivo .json antiguo si existe (migración)
    old_json = BACKTESTING_CACHE_DIR / f"{safe_symbol}_backtesting_data.json"
    if old_json.exists():
        old_json.unlink()
        print(f"[BACKTESTING CACHE] Eliminado archivo antiguo .json de {safe_symbol}")


def drop_duplicate_subdivisions(data: dict) -> dict:
    """
    Quita "subdivisions" de cada marco cuando son las mismas velas de "main".

    Desde la OPCIÓN B las subdivisiones apuntan a main: se guardaban y se enviaban dos veces
    (en BTCUSDT la respuesta pesaba 422 MB en vez de 238 MB). Un caché guardado así deja de
    tener la copia al cargarlo y la pierde en disco al guardarse otra vez. Si un marco trae
    subdivisiones distintas de main no se tocan: no son una copia.
    """
    for tf_name, tf_data in (data.get("timeframes") or {}).items():
        subdivisions = tf_data.get("subdivisions")
        if subdivisions is None:
            continue
        if subdivisions is tf_data.get("main") or subdivisions == tf_data.get("main"):
            del tf_data["subdivisions"]
        else:
            print(f"[BACKTESTING CACHE] AVISO {tf_name}: subdivisions distinto de main, se conserva")
    return data


def load_backtesting_cache(symbol: str):
    """Carga datos de backtesting del caché (gzip con fallback a json para migración)"""
    safe_symbol = sanitize_filename(symbol)
    # Intentar .json.gz primero (formato nuevo)
    gz_file = BACKTESTING_CACHE_DIR / f"{safe_symbol}_backtesting_data.json.gz"
    if gz_file.exists():
        try:
            with gzip.open(gz_file, 'rb') as f:
                data = drop_duplicate_subdivisions(json.loads(f.read().decode('utf-8')))
            print(f"[BACKTESTING CACHE] Cargado {safe_symbol} desde caché gzip - {gz_file.stat().st_size / (1024*1024):.1f} MB en disco")
            return data
        except Exception as e:
            print(f"[BACKTESTING CACHE ERROR] {safe_symbol} gzip: {str(e)}")
    # Fallback a .json (formato antiguo, migración automática)
    json_file = BACKTESTING_CACHE_DIR / f"{safe_symbol}_backtesting_data.json"
    if json_file.exists():
        try:
            with open(json_file, 'r', encoding='utf-8') as f:
                data = drop_duplicate_subdivisions(json.load(f))
            print(f"[BACKTESTING CACHE] Cargado {safe_symbol} desde caché JSON antiguo - {json_file.stat().st_size / (1024*1024):.1f} MB")
            # Migrar automáticamente a gzip
            print(f"[BACKTESTING CACHE] Migrando {safe_symbol} a formato gzip...")
            save_backtesting_cache(safe_symbol, data)
            return data
        except Exception as e:
            print(f"[BACKTESTING CACHE ERROR] {safe_symbol} json: {str(e)}")
    return None


# =============================================================================
# 🎯 PERMANENT CACHE FOR OPEN INTEREST (Sin TTL, inmutable como velas)
# =============================================================================

def save_oi_permanent_cache(symbol: str, interval: str, data: dict):
    """
    Guarda datos de Open Interest en caché permanente con compresión gzip.
    Sin TTL - los datos históricos de OI no cambian.

    Args:
        symbol: Símbolo del par (ej: BTCUSDT)
        interval: Intervalo del timeframe (ej: 15, 60, 240)
        data: Dict con los datos de OI a guardar
    """
    safe_symbol = sanitize_filename(symbol)
    safe_interval = sanitize_filename(interval)

    cache_file = BACKTESTING_CACHE_DIR / f"{safe_symbol}_{safe_interval}_oi.json.gz"

    # Serializar a JSON
    json_bytes = json.dumps(data, ensure_ascii=False).encode('utf-8')
    raw_size_mb = len(json_bytes) / (1024 * 1024)

    # Comprimir y guardar
    with gzip.open(cache_file, 'wb', compresslevel=6) as f:
        f.write(json_bytes)

    compressed_size_mb = cache_file.stat().st_size / (1024 * 1024)
    ratio = (1 - compressed_size_mb / raw_size_mb) * 100 if raw_size_mb > 0 else 0

    print(f"[OI PERMANENT CACHE] 💾 Guardado {safe_symbol} @ {safe_interval} - {compressed_size_mb:.2f} MB (comprimido {ratio:.0f}% desde {raw_size_mb:.2f} MB)")

    # Eliminar caché temporal antiguo si existe (limpieza)
    old_temp_cache = CACHE_DIR / f"{safe_symbol}_{safe_interval}_openinterest.json"
    if old_temp_cache.exists():
        old_temp_cache.unlink()
        print(f"[OI PERMANENT CACHE] 🗑️ Eliminado caché temporal antiguo de {safe_symbol} @ {safe_interval}")


def load_oi_permanent_cache(symbol: str, interval: str):
    """
    Carga datos de Open Interest del caché permanente (sin TTL).

    Args:
        symbol: Símbolo del par (ej: BTCUSDT)
        interval: Intervalo del timeframe (ej: 15, 60, 240)

    Returns:
        Dict con los datos de OI, o None si no existe caché
    """
    safe_symbol = sanitize_filename(symbol)
    safe_interval = sanitize_filename(interval)

    cache_file = BACKTESTING_CACHE_DIR / f"{safe_symbol}_{safe_interval}_oi.json.gz"

    if cache_file.exists():
        try:
            with gzip.open(cache_file, 'rb') as f:
                data = json.loads(f.read().decode('utf-8'))

            file_size_mb = cache_file.stat().st_size / (1024 * 1024)
            data_points = len(data.get('data', []))

            # NUEVO: Validar que el cache realmente tenga datos
            if data_points == 0:
                print(f"[OI PERMANENT CACHE] ⚠️ Cache existe pero está VACÍO para {safe_symbol} @ {safe_interval}, forzando descarga")
                return None

            print(f"[OI PERMANENT CACHE] ✅ Cargado {safe_symbol} @ {safe_interval} desde caché permanente - {file_size_mb:.2f} MB en disco ({data_points} puntos)")

            return data
        except Exception as e:
            print(f"[OI PERMANENT CACHE ERROR] ❌ {safe_symbol} @ {safe_interval} gzip: {str(e)}")
            return None

    print(f"[OI PERMANENT CACHE] ⚠️ No existe caché para {safe_symbol} @ {safe_interval}")
    return None


async def fetch_backtesting_timeframe(symbol: str, interval: str, days: int = 1095):
    """
    Descarga datos históricos para un timeframe específico

    Args:
        symbol: Par de trading (ej: BTCUSDT)
        interval: Intervalo (5, 15, 60, 240)
        days: Días a descargar (default 1095 = 3 años)

    Returns:
        Lista de velas o None si hay error
    """
    try:
        interval_minutes = get_interval_minutes(interval)
        minutes_in_period = days * 24 * 60
        total_candles_needed = int(minutes_in_period / interval_minutes)

        print(f"[BACKTESTING] {symbol} @ {interval}m - Necesitamos {total_candles_needed} velas para {days} días")

        now_ms = int(time.time() * 1000)
        end_ms = now_ms + (10 * 60 * 1000)  # Buffer de 10 minutos
        start_ms = now_ms - (days * 24 * 60 * 60 * 1000)

        all_candles = []
        current_start = start_ms

        async with httpx.AsyncClient(timeout=180) as client:  # Timeout 3 min para cargas grandes
            request_count = 0
            # Calcular max_requests basado en las velas necesarias
            # Cada request trae máximo 1000 velas
            # 1m x 730 días = 1,051,200 velas = ~1052 requests
            # 5m x 1825 días = 525,600 velas = ~526 requests
            # 15m x 1825 días = 175,200 velas = ~176 requests
            # Límite aumentado de 600 a 1200 para soportar 1m con 730 días
            max_requests = min(1200, (total_candles_needed // 1000) + 10)
            print(f"[BACKTESTING] Permitiendo hasta {max_requests} requests para descargar todas las velas")

            while len(all_candles) < total_candles_needed and request_count < max_requests:
                request_count += 1
                candles_remaining = total_candles_needed - len(all_candles)
                fetch_limit = min(1000, candles_remaining)  # Bybit limit = 1000

                url = (
                    "https://api.bybit.com/v5/market/kline?"
                    f"category=linear&symbol={symbol}&interval={interval}"
                    f"&start={current_start}&limit={fetch_limit}"
                )

                # Sistema de reintentos para errores temporales de Bybit
                max_retries = 3
                retry_count = 0
                success = False

                while retry_count < max_retries and not success:
                    try:
                        r = await client.get(url)
                        data = r.json()

                        if data.get("retCode") != 0:
                            error_msg = data.get('retMsg')
                            # Errores temporales que se deben reintentar
                            if "Get kline failed" in error_msg or "svc error" in error_msg:
                                retry_count += 1
                                if retry_count < max_retries:
                                    print(f"[RETRY {symbol}] Error temporal de Bybit: {error_msg} - Reintento {retry_count}/{max_retries}")
                                    await asyncio.sleep(2)  # Esperar 2 segundos antes de reintentar
                                    continue
                                else:
                                    print(f"[ERROR {symbol}] Bybit error después de {max_retries} reintentos: {error_msg}")
                                    break
                            else:
                                # Otros errores (no temporales) - fallar inmediatamente
                                print(f"[ERROR {symbol}] Bybit error: {error_msg}")
                                break

                        success = True

                    except Exception as e:
                        retry_count += 1
                        if retry_count < max_retries:
                            print(f"[RETRY {symbol}] Error de red: {str(e)} - Reintento {retry_count}/{max_retries}")
                            await asyncio.sleep(2)
                        else:
                            print(f"[ERROR {symbol}] Error de red después de {max_retries} reintentos: {str(e)}")
                            break

                if not success:
                    # Si falló después de todos los reintentos, terminar la descarga
                    break

                batch_candles = data["result"]["list"]
                if not batch_candles:
                    print(f"[INFO {symbol}] No más datos disponibles")
                    break

                batch_candles.reverse()
                all_candles.extend(batch_candles)

                last_candle_ts = int(batch_candles[-1][0])
                current_start = last_candle_ts + (interval_minutes * 60 * 1000)

                if request_count % 10 == 0:
                    print(f"[BACKTESTING] {symbol} @ {interval}m - Descargadas {len(all_candles)}/{total_candles_needed} velas ({request_count} requests)")

                if current_start >= end_ms:
                    break

                if len(all_candles) >= total_candles_needed:
                    break

                # Rate limiting: 500ms entre requests para evitar Bybit rate limit
                # Con 175K velas necesitamos ~175 requests, a 500ms = ~88 segundos total
                await asyncio.sleep(0.5)

        # Procesar velas
        candles = []
        for c in all_candles:
            ts_ms = int(c[0])
            candles.append({
                "timestamp": ts_ms,
                "open": float(c[1]),
                "high": float(c[2]),
                "low": float(c[3]),
                "close": float(c[4]),
                "volume": float(c[5])
            })

        print(f"[BACKTESTING] OK {symbol} @ {interval}m - {len(candles)} velas descargadas")
        return candles

    except Exception as e:
        print(f"[ERROR] Backtesting fetch {symbol} @ {interval}m: {str(e)}")
        import traceback
        traceback.print_exc()
        return None


async def fetch_incremental_candles(symbol: str, interval: str, since_timestamp_ms: int):
    """
    Descarga solo velas NUEVAS desde un timestamp dado.
    Usado para actualizar cache existente sin re-descargar todo.
    """
    try:
        interval_minutes = get_interval_minutes(interval)
        now_ms = int(time.time() * 1000)
        # Protocolo de pruebas, F-03 (22/11/2026): se vuelve a pedir la última vela guardada, que pudo guardarse a medio
        # formar, y abajo se descarta la vela en formación (antes quedaba guardada así para siempre)
        start_ms = since_timestamp_ms

        if start_ms >= now_ms:
            return []  # Ya está actualizado

        all_candles = []
        current_start = start_ms

        async with httpx.AsyncClient(timeout=60) as client:
            request_count = 0
            max_requests = 50  # Suficiente para semanas de datos incrementales

            while request_count < max_requests:
                request_count += 1
                url = (
                    "https://api.bybit.com/v5/market/kline?"
                    f"category=linear&symbol={symbol}&interval={interval}"
                    f"&start={current_start}&limit=1000"
                )
                r = await client.get(url)
                data = r.json()

                if data.get("retCode") != 0:
                    break

                batch = data["result"]["list"]
                if not batch:
                    break

                batch.reverse()
                all_candles.extend(batch)

                last_ts = int(batch[-1][0])
                current_start = last_ts + (interval_minutes * 60 * 1000)

                if current_start >= now_ms:
                    break

                await asyncio.sleep(0.05)

        candles = []
        for c in all_candles:
            ts_ms = int(c[0])
            if ts_ms + interval_minutes * 60 * 1000 > now_ms:
                continue  # La vela en formación no se guarda (F-03)
            candles.append({
                "timestamp": ts_ms,
                "open": float(c[1]),
                "high": float(c[2]),
                "low": float(c[3]),
                "close": float(c[4]),
                "volume": float(c[5])
            })

        return candles

    except Exception as e:
        print(f"[ERROR] Incremental fetch {symbol} @ {interval}m: {type(e).__name__} {str(e)}")
        return []


async def fetch_historical_candles_backwards(symbol: str, interval: str, before_timestamp_ms: int, days_needed: int):
    """
    Descarga velas HACIA ATRÁS desde un timestamp dado.
    Usado para expandir caché existente cuando necesitamos más historia.

    Args:
        symbol: Par de trading (ej: BTCUSDT)
        interval: Intervalo (5, 15, 60, 240)
        before_timestamp_ms: Timestamp ANTES del cual descargar (primera vela del caché existente)
        days_needed: Cuántos días hacia atrás necesitamos

    Returns:
        (velas históricas ordenadas, reached_start). reached_start es True cuando Bybit respondió
        bien y no tiene velas entre el inicio pedido y la primera que trajo: el símbolo empieza ahí.
        Un error de Bybit o de red deja reached_start en False para volver a intentar.
    """
    reached_start = False
    try:
        interval_minutes = get_interval_minutes(interval)
        minutes_in_period = days_needed * 24 * 60
        total_candles_needed = int(minutes_in_period / interval_minutes)

        print(f"[BACKTESTING EXPANSION] 📥 Expandiendo hacia atrás: {symbol} @ {interval}m")
        print(f"  - Fecha límite: {datetime.fromtimestamp(before_timestamp_ms/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M')}")
        print(f"  - Días a descargar: {days_needed}")
        print(f"  - Velas necesarias: {total_candles_needed:,}")

        # Calcular rango temporal
        end_ms = before_timestamp_ms - (interval_minutes * 60 * 1000)  # Una vela antes del límite
        start_ms = end_ms - (days_needed * 24 * 60 * 60 * 1000)  # N días hacia atrás

        all_candles = []
        current_start = start_ms

        async with httpx.AsyncClient(timeout=180) as client:
            request_count = 0
            max_requests = min(600, (total_candles_needed // 1000) + 10)

            print(f"[BACKTESTING EXPANSION] Permitiendo hasta {max_requests} requests")

            while len(all_candles) < total_candles_needed and request_count < max_requests:
                request_count += 1
                candles_remaining = total_candles_needed - len(all_candles)
                fetch_limit = min(1000, candles_remaining)

                url = (
                    "https://api.bybit.com/v5/market/kline?"
                    f"category=linear&symbol={symbol}&interval={interval}"
                    f"&start={current_start}&limit={fetch_limit}"
                )

                r = await client.get(url)
                data = r.json()

                if data.get("retCode") != 0:
                    print(f"[ERROR {symbol}] Bybit error: {data.get('retMsg')}")
                    break

                batch_candles = data["result"]["list"]
                if not batch_candles:
                    print(f"[INFO {symbol}] No más datos históricos disponibles")
                    break

                # Bybit retorna en orden descendente, invertir a cronológico
                batch_candles.reverse()

                # Bybit entrega las primeras velas desde "start": si la primera llega más de una vela
                # después, no hay velas más viejas y el símbolo empieza ahí
                if request_count == 1 and int(batch_candles[0][0]) - start_ms >= interval_minutes * 60 * 1000:
                    reached_start = True

                # Filtrar velas que están ANTES del límite (no incluir velas del caché existente)
                filtered_batch = []
                for c in batch_candles:
                    ts = int(c[0])
                    if ts < before_timestamp_ms:
                        filtered_batch.append(c)
                    else:
                        # Ya llegamos al límite, detener
                        break

                all_candles.extend(filtered_batch)

                # Si ya no hay velas antes del límite, detener
                if len(filtered_batch) == 0:
                    print(f"[BACKTESTING EXPANSION] Alcanzado límite temporal, deteniendo descarga")
                    break

                # Actualizar punto de inicio para siguiente batch
                last_candle_ts = int(batch_candles[-1][0])
                current_start = last_candle_ts + (interval_minutes * 60 * 1000)

                # Detener si alcanzamos o superamos el límite temporal
                if current_start >= end_ms:
                    break

                if len(all_candles) >= total_candles_needed:
                    break

                # Logging cada 10 requests
                if request_count % 10 == 0:
                    print(f"[BACKTESTING EXPANSION] {symbol} @ {interval}m - Descargadas {len(all_candles):,}/{total_candles_needed:,} velas ({request_count} requests)")

                await asyncio.sleep(0.1)  # Rate limiting

        # Procesar velas a formato estándar
        candles = []
        for c in all_candles:
            ts_ms = int(c[0])
            candles.append({
                "timestamp": ts_ms,
                "open": float(c[1]),
                "high": float(c[2]),
                "low": float(c[3]),
                "close": float(c[4]),
                "volume": float(c[5])
            })

        # Ordenar cronológicamente
        candles.sort(key=lambda x: x["timestamp"])

        print(f"[BACKTESTING EXPANSION] ✅ {symbol} @ {interval}m - {len(candles):,} velas históricas descargadas")
        if candles:
            first_ts = candles[0]["timestamp"]
            last_ts = candles[-1]["timestamp"]
            print(f"  - Rango: {datetime.fromtimestamp(first_ts/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d')} → {datetime.fromtimestamp(last_ts/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d')}")
        if reached_start:
            print(f"[BACKTESTING EXPANSION] {symbol} @ {interval}m - Bybit no tiene velas más viejas")

        return candles, reached_start

    except Exception as e:
        print(f"[ERROR] Backwards fetch {symbol} @ {interval}m: {str(e)}")
        import traceback
        traceback.print_exc()
        return [], False


def merge_candles(existing: list, new_candles: list) -> list:
    """Mergea velas existentes con nuevas, deduplicando por timestamp"""
    if not new_candles:
        return existing
    if not existing:
        return new_candles
    # Usar dict para deduplicar (nuevas sobrescriben existentes)
    candle_map = {c["timestamp"]: c for c in existing}
    for c in new_candles:
        candle_map[c["timestamp"]] = c
    return sorted(candle_map.values(), key=lambda x: x["timestamp"])


@app.get("/api/backtesting/bulk-data/{symbol}")
@limiter.limit("10/minute")
async def get_backtesting_bulk_data(request: Request, symbol: str, force_refresh: bool = False, timeframe: str = None):
    """
    Descarga y cachea hasta 5 años de datos para backtesting.
    Soporta carga incremental: si el cache existe, solo descarga velas nuevas.

    - force_refresh=True: re-descarga todo desde cero
    - timeframe: si se especifica (ej: "15m"), solo descarga ese timeframe
    - Sin force_refresh: usa cache + carga incremental si faltan velas recientes

    Retorna (cada vela va una sola vez, en "main"):
    {
        "symbol": "BTCUSDT",
        "timeframes": {
            "15m": {
                "main": [...],  // Velas de 15 minutos
                "subdivision_count": 3,
                "open_interest": [...]
            },
            "1h": {...},
            "4h": {...}
        },
        "metadata": {
            "cached_at": timestamp,
            "total_size_mb": float,
            "date_range": {
                "start": datetime,
                "end": datetime
            }
        }
    }
    """
    try:
        # Intentar cargar del caché si existe
        cached_data = None
        if not force_refresh:
            cached_data = load_backtesting_cache(symbol)
            if cached_data:
                cached_at = cached_data.get("metadata", {}).get("cached_at", 0)
                now_ms = int(time.time() * 1000)
                age_hours = (now_ms - cached_at) / (1000 * 60 * 60)

                # 🎯 FIX: Sistema de expansión inteligente del caché
                # 1. Si tiene < 30 días → Descarga completa
                # 2. Si tiene datos pero faltan para llegar al máximo configurado → Expansión hacia atrás
                # 3. Si tiene suficientes datos → Actualización incremental (solo velas nuevas)
                needs_full_download = False
                needs_backwards_expansion = False
                expansion_info = {}  # Para guardar info de cuántos días expandir por timeframe

                configs_to_check = {timeframe: BACKTESTING_CONFIG[timeframe]} if timeframe and timeframe in BACKTESTING_CONFIG else BACKTESTING_CONFIG

                for tf_name, config in configs_to_check.items():
                    tf_data = cached_data.get("timeframes", {}).get(tf_name, {})
                    main_candles = tf_data.get("main", [])

                    if not main_candles:
                        # No hay datos para este timeframe, necesitamos descarga completa
                        print(f"[BACKTESTING] {tf_name}: Sin datos en caché - NECESITA DESCARGA COMPLETA")
                        needs_full_download = True
                        break

                    interval_minutes = get_interval_minutes(config["interval"])
                    actual_candles = len(main_candles)

                    # Mínimo absoluto: 30 días
                    min_days_required = 30
                    min_candles_required = int((min_days_required * 24 * 60) / interval_minutes)

                    # Máximo configurado para este timeframe
                    config_days = config.get("days", 1825)
                    expected_candles_config = int((config_days * 24 * 60) / interval_minutes)

                    # Calcular cobertura
                    coverage_pct = (actual_candles / expected_candles_config * 100)

                    if actual_candles < min_candles_required:
                        # Muy pocos datos - descarga completa
                        print(f"[BACKTESTING] {tf_name}: Solo {actual_candles:,} velas (< {min_candles_required:,}) - NECESITA DESCARGA COMPLETA")
                        needs_full_download = True
                        break
                    elif actual_candles < expected_candles_config * 0.95 and tf_data.get("first_available_ts") == main_candles[0]["timestamp"]:
                        # Bybit ya dijo que no tiene velas más viejas: el símbolo nació después del máximo
                        print(f"[BACKTESTING] {tf_name}: {actual_candles:,} velas ({coverage_pct:.1f}%) - desde el inicio del símbolo en Bybit")
                    elif actual_candles < expected_candles_config * 0.95:
                        # Tiene datos útiles pero le faltan para completar el máximo configurado
                        # Expandir hacia atrás en lugar de re-descargar todo
                        candles_missing = expected_candles_config - actual_candles
                        days_missing = int((candles_missing * interval_minutes) / (24 * 60)) + 5  # +5 días de buffer

                        print(f"[BACKTESTING] {tf_name}: {actual_candles:,}/{expected_candles_config:,} velas ({coverage_pct:.1f}%)")
                        print(f"  → Faltan ~{candles_missing:,} velas ({days_missing} días)")
                        print(f"  → Usando EXPANSIÓN HACIA ATRÁS (más rápido que descarga completa)")

                        needs_backwards_expansion = True
                        expansion_info[tf_name] = {
                            "days_missing": days_missing,
                            "first_candle_ts": main_candles[0]["timestamp"],
                            "config": config
                        }
                    else:
                        # Tiene casi todo el histórico configurado - solo informar
                        print(f"[BACKTESTING] {tf_name}: cache completo - {actual_candles:,} velas ({coverage_pct:.1f}% del máx configurado)")

                # Ejecutar acción según diagnóstico
                if timeframe and timeframe not in cached_data.get("timeframes", {}):
                    print(f"[BACKTESTING] Timeframe {timeframe} no encontrado en cache, descargando...")
                    needs_full_download = True
                elif needs_full_download:
                    if timeframe:
                        print(f"[BACKTESTING] {timeframe} necesita descarga completa (preservando otros timeframes)")
                        # No hacer cached_data = None para preservar otros timeframes
                    else:
                        print(f"[BACKTESTING] Descartando caché completo - necesita descarga desde cero")
                        cached_data = None
                elif needs_backwards_expansion or age_hours > 1.0:
                  updated = False     # hay algo que guardar
                  refreshed = False   # llegaron velas nuevas u OI: solo eso renueva cached_at
                  if needs_backwards_expansion:
                    # 🎯 NUEVA FUNCIONALIDAD: Expandir caché existente hacia atrás
                    print(f"\n[BACKTESTING] ⚡ EXPANSIÓN INCREMENTAL HACIA ATRÁS - {len(expansion_info)} timeframes")

                    for tf_name, info in expansion_info.items():
                        tf_data = cached_data["timeframes"][tf_name]
                        config = info["config"]

                        # Expandir velas principales hacia atrás
                        print(f"\n[{tf_name}] Expandiendo velas principales...")
                        historical_main, reached_start = await fetch_historical_candles_backwards(
                            symbol,
                            config["interval"],
                            info["first_candle_ts"],
                            info["days_missing"]
                        )

                        if historical_main:
                            # Mergear: [velas_históricas] + [velas_existentes]
                            tf_data["main"] = historical_main + tf_data["main"]
                            print(f"  [{tf_name}] main: +{len(historical_main):,} velas históricas (total: {len(tf_data['main']):,})")
                            updated = True
                        if reached_start:
                            # No volver a expandir este marco en cada carga
                            tf_data["first_available_ts"] = tf_data["main"][0]["timestamp"]
                            updated = True

                  # Después de expandir (o sin velas más viejas) siguen las velas nuevas
                  if age_hours > 1.0:
                    # Carga incremental: solo descargar velas nuevas
                    # Si se pidió un timeframe específico, solo actualizar ese
                    tfs_to_update = {timeframe: cached_data.get("timeframes", {}).get(timeframe, {})} if (timeframe and timeframe in cached_data.get("timeframes", {})) else cached_data.get("timeframes", {})
                    print(f"[BACKTESTING] Cache de {age_hours:.1f}h - actualizando incrementalmente ({len(tfs_to_update)} timeframes)...")
                    for tf_name, tf_data in tfs_to_update.items():
                        config = BACKTESTING_CONFIG.get(tf_name)
                        if not config:
                            continue
                        main_candles = tf_data.get("main", [])
                        if main_candles:
                            last_ts = max(c["timestamp"] for c in main_candles)
                            new_main = await fetch_incremental_candles(symbol, config["interval"], last_ts)
                            # La última guardada vuelve siempre (F-03): solo se guarda si alguna vela cambió o es nueva
                            tail = {c["timestamp"]: c for c in main_candles[-(len(new_main) + 2):]} if new_main else {}
                            if new_main and any(tail.get(c["timestamp"]) != c for c in new_main):
                                tf_data["main"] = merge_candles(main_candles, new_main)
                                print(f"  [{tf_name}] main: +{len(new_main)} velas (total: {len(tf_data['main'])})")
                                updated = refreshed = True

                        # OI: descargar si falta, está vacío, o tiene cobertura insuficiente
                        oi_data = tf_data.get("open_interest", [])
                        oi_needs_download = False
                        if not oi_data and main_candles:
                            oi_needs_download = True
                            print(f"  [{tf_name}] OI: falta en cache, descargando...")
                        elif oi_data and main_candles:
                            # Verificar cobertura: OI debe cubrir al menos 50% del rango de velas
                            candle_min_ts = min(c["timestamp"] for c in main_candles)
                            candle_max_ts = max(c["timestamp"] for c in main_candles)
                            candle_range = candle_max_ts - candle_min_ts
                            oi_min_ts = min(p["timestamp"] for p in oi_data)
                            oi_max_ts = max(p["timestamp"] for p in oi_data)
                            oi_range = oi_max_ts - oi_min_ts
                            coverage_pct = (oi_range / candle_range * 100) if candle_range > 0 else 0
                            if coverage_pct < 50:
                                oi_needs_download = True
                                print(f"  [{tf_name}] OI: cobertura insuficiente ({coverage_pct:.1f}% del rango de velas). Re-descargando...")

                        if oi_needs_download and main_candles:
                            min_ts = min(c["timestamp"] for c in main_candles)
                            max_ts = max(c["timestamp"] for c in main_candles)
                            tf_days = config.get("days", 730)
                            main_interval = config.get("interval", "60")
                            oi_interval_str = get_best_oi_interval(main_interval)
                            oi_response = await get_open_interest(
                                symbol,
                                oi_interval_str,
                                tf_days,
                                start_timestamp_ms=min_ts,
                                end_timestamp_ms=max_ts
                            )
                            new_oi = oi_response.get("data", []) if oi_response.get("success") else []
                            if new_oi:
                                # El caché permanente de OI guarda unas semanas: no reemplaza una serie más
                                # larga, se suman sus puntos a los que ya había (orden descendente, como antes)
                                merged_oi = {p["timestamp"]: p for p in oi_data}
                                known_points = len(merged_oi)
                                for p in new_oi:
                                    merged_oi.setdefault(p["timestamp"], p)
                                if len(merged_oi) > known_points:
                                    tf_data["open_interest"] = sorted(merged_oi.values(), key=lambda p: p["timestamp"], reverse=True)
                                    print(f"  [{tf_name}] OI: +{len(merged_oi) - known_points} puntos (total {len(merged_oi)}, intervalo: {oi_interval_str})")
                                    updated = refreshed = True
                                else:
                                    print(f"  [{tf_name}] OI: {len(new_oi)} puntos recibidos, ninguno nuevo")

                  if updated:
                      if refreshed:
                          cached_data["metadata"]["cached_at"] = now_ms
                          cached_data["metadata"]["cached_at_colombia"] = datetime.now(COLOMBIA_TZ).strftime("%Y-%m-%d %H:%M:%S")
                      save_backtesting_cache(symbol, cached_data)
                      print(f"[BACKTESTING] Cache actualizado (expansión y/o velas nuevas)")

                  return {
                      "success": True,
                      "from_cache": True,
                      "backwards_expansion": needs_backwards_expansion,
                      "incremental_update": refreshed,
                      **cached_data
                  }
                else:
                    print(f"[BACKTESTING CACHE] OK Cache reciente ({age_hours:.1f}h)")
                    return {
                        "success": True,
                        "from_cache": True,
                        **cached_data
                    }

        # Determinar qué timeframes descargar
        if timeframe and timeframe in BACKTESTING_CONFIG:
            tf_to_download = {timeframe: BACKTESTING_CONFIG[timeframe]}
            print(f"[BACKTESTING] Descargando solo {timeframe} para {symbol}...")
        else:
            tf_to_download = BACKTESTING_CONFIG
            print(f"[BACKTESTING] Descargando TODOS los timeframes para {symbol}...")

        # Si hay cache parcial (otros timeframes ya descargados), preservarlos
        timeframes_data = {}
        if cached_data and cached_data.get("timeframes"):
            timeframes_data = cached_data["timeframes"]

        # Descargar datos para cada timeframe solicitado
        for tf_name, config in tf_to_download.items():
            tf_days = config.get("days", 730)
            print(f"\n[BACKTESTING] ===== Procesando {tf_name} ({tf_days} días) =====")

            # Descargar velas principales
            main_interval = config["interval"]
            main_candles = await fetch_backtesting_timeframe(symbol, main_interval, tf_days)

            if not main_candles:
                print(f"[ERROR] No se pudieron obtener datos para {tf_name}")
                continue

            # 🔧 OPCIÓN B: sin subdivisiones aparte. Eran las mismas velas de main y se enviaban
            # dos veces; la vela en formación se arma con los marcos menores (replayClock.js)

            min_candle_ts = min(c["timestamp"] for c in main_candles)
            max_candle_ts = max(c["timestamp"] for c in main_candles)

            # Open Interest: descargar OI a la MISMA resolución del timeframe de velas.
            # Con 600 requests × 200 puntos = 120K puntos max, suficiente para años de datos.
            oi_data = []
            print(f"\n[BACKTESTING] Obteniendo Open Interest para {tf_name}...")
            print(f"[BACKTESTING] Rango de velas: {datetime.fromtimestamp(min_candle_ts/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M')} -> {datetime.fromtimestamp(max_candle_ts/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M')}")

            oi_interval_str = get_best_oi_interval(main_interval)
            print(f"[BACKTESTING] OI resolución real: velas {main_interval} → OI intervalo {oi_interval_str}")

            oi_response = await get_open_interest(
                symbol,
                oi_interval_str,
                tf_days,
                start_timestamp_ms=min_candle_ts,
                end_timestamp_ms=max_candle_ts
            )
            oi_data = oi_response.get("data", []) if oi_response.get("success") else []

            # NUEVO: Guardar OI en cache permanente para reutilización
            if oi_data:
                save_oi_permanent_cache(symbol, oi_interval_str, oi_data)
                print(f"[BACKTESTING] ✅ OI guardado en cache permanente: {len(oi_data)} puntos")

            timeframes_data[tf_name] = {
                "main": main_candles,
                "subdivision_count": config["subdivisions"]["count"],
                "open_interest": oi_data
            }

            print(f"[BACKTESTING] {tf_name} completado:")
            print(f"  - Main: {len(main_candles)} velas de {main_interval}m")
            print(f"  - Open Interest: {len(oi_data)} puntos")

        # Calcular metadata
        print(f"\n[BACKTESTING] PASO 1: Calculando metadata...")
        all_timestamps = []
        for tf_data in timeframes_data.values():
            all_timestamps.extend([c["timestamp"] for c in tf_data["main"]])

        print(f"[BACKTESTING] PASO 2: Total timestamps: {len(all_timestamps)}")

        if all_timestamps:
            min_ts = min(all_timestamps)
            max_ts = max(all_timestamps)
            print(f"[BACKTESTING] PASO 3: min_ts={min_ts}, max_ts={max_ts}")

            start_date = datetime.fromtimestamp(min_ts / 1000, tz=COLOMBIA_TZ)
            end_date = datetime.fromtimestamp(max_ts / 1000, tz=COLOMBIA_TZ)
            print(f"[BACKTESTING] PASO 4: start_date={start_date}, end_date={end_date}")
        else:
            start_date = end_date = datetime.now(COLOMBIA_TZ)
            print(f"[BACKTESTING] PASO 4: Sin timestamps, usando fecha actual")

        # Construir info de días por timeframe
        print(f"[BACKTESTING] PASO 5: Construyendo days_info...")
        days_info = {tf: cfg.get("days", 730) for tf, cfg in BACKTESTING_CONFIG.items()}
        print(f"[BACKTESTING] PASO 5: days_info = {days_info}")

        print(f"[BACKTESTING] PASO 6: Construyendo metadata dict...")
        metadata = {
            "cached_at": int(time.time() * 1000),
            "cached_at_colombia": datetime.now(COLOMBIA_TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "date_range": {
                "start": start_date.strftime("%Y-%m-%d %H:%M:%S"),
                "end": end_date.strftime("%Y-%m-%d %H:%M:%S"),
                "days_by_timeframe": days_info  # 1m=365, 5m=1095, otros=730
            }
        }
        print(f"[BACKTESTING] PASO 6: metadata construido OK")

        # Preparar respuesta
        print(f"[BACKTESTING] PASO 7: Preparando response_data...")
        response_data = {
            "symbol": symbol,
            "timeframes": timeframes_data,
            "metadata": metadata
        }
        print(f"[BACKTESTING] PASO 7: response_data listo, timeframes={list(timeframes_data.keys())}")

        # Guardar en caché
        print(f"[BACKTESTING] PASO 8: Guardando en caché...")
        save_backtesting_cache(symbol, response_data)
        print(f"[BACKTESTING] PASO 8: Caché guardado OK")

        print(f"\n[BACKTESTING] OK Datos completos para {symbol} listos")
        print(f"  - Timeframes: {list(timeframes_data.keys())}")
        print(f"  - Rango: {metadata['date_range']['start']} -> {metadata['date_range']['end']}")

        return {
            "success": True,
            "from_cache": False,
            **response_data
        }

    except Exception as e:
        import traceback
        import sys
        print(f"\n{'='*60}")
        print(f"[ERROR CRÍTICO] Backtesting bulk data {symbol}")
        print(f"[ERROR] Tipo: {type(e).__name__}")
        print(f"[ERROR] Mensaje: {str(e)}")
        print(f"[ERROR] Traceback completo:")
        print(f"{'='*60}")
        traceback.print_exc()

        # También imprimir info de la excepción con más detalle
        exc_type, exc_value, exc_tb = sys.exc_info()
        if exc_tb:
            print(f"\n[ERROR] Línea exacta del error:")
            while exc_tb.tb_next:
                exc_tb = exc_tb.tb_next
            print(f"  - Archivo: {exc_tb.tb_frame.f_code.co_filename}")
            print(f"  - Línea: {exc_tb.tb_lineno}")
            print(f"  - Función: {exc_tb.tb_frame.f_code.co_name}")
            print(f"  - Variables locales: {list(exc_tb.tb_frame.f_locals.keys())}")
        print(f"{'='*60}\n")

        return {
            "success": False,
            "error": str(e)
        }


@app.delete("/api/backtesting/cache/{symbol}")
async def delete_backtesting_cache(symbol: str):
    """Elimina el caché de backtesting para un símbolo específico"""
    try:
        cache_file = BACKTESTING_CACHE_DIR / f"{symbol}_backtesting_data.json"
        if cache_file.exists():
            cache_file.unlink()
            return {
                "success": True,
                "message": f"Caché de backtesting eliminado para {symbol}"
            }
        else:
            return {
                "success": False,
                "message": f"No existe caché para {symbol}"
            }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


@app.post("/api/backtesting/update/{symbol}")
async def update_backtesting_data(symbol: str):
    """
    >> NUEVO: Actualiza solo los datos nuevos desde la última vela cacheada

    Proceso:
    1. Lee el caché existente
    2. Obtiene el timestamp de la última vela
    3. Descarga solo las velas nuevas desde ese timestamp
    4. Concatena los datos nuevos al caché existente
    5. Actualiza el metadata

    Retorna:
    {
        "success": bool,
        "new_candles_added": int,
        "update_duration_seconds": float
    }
    """
    try:
        import time as time_module
        start_time = time_module.time()

        # Cargar caché existente
        cached_data = load_backtesting_cache(symbol)
        if not cached_data:
            return {
                "success": False,
                "error": "No existe caché para actualizar. Use bulk-data primero."
            }

        print(f"\n[BACKTESTING UPDATE] [UPDATE] Actualizando datos para {symbol}...")

        total_new_candles = 0

        # Actualizar cada timeframe
        for tf_name, tf_data in cached_data.get("timeframes", {}).items():
            main_candles = tf_data.get("main", [])

            if not main_candles:
                print(f"[BACKTESTING UPDATE] [WARN] {tf_name}: Sin datos en caché, saltando...")
                continue

            # Obtener timestamp de la última vela
            last_candle_ts = main_candles[-1]["timestamp"]
            last_candle_date = datetime.fromtimestamp(last_candle_ts / 1000, tz=COLOMBIA_TZ)

            print(f"[BACKTESTING UPDATE] {tf_name}: Última vela en caché: {last_candle_date.strftime('%Y-%m-%d %H:%M:%S')}")

            # Descargar solo las velas nuevas
            config = BACKTESTING_CONFIG.get(tf_name)
            if not config:
                continue

            main_interval = config["interval"]

            # Calcular cuántos días han pasado
            now_ms = int(time.time() * 1000)
            days_since = (now_ms - last_candle_ts) / (1000 * 60 * 60 * 24)
            fetch_days = max(1, int(days_since) + 1)  # Al menos 1 día

            print(f"[BACKTESTING UPDATE] {tf_name}: Descargando últimos {fetch_days} días...")

            # Fetch nuevas velas principales
            new_main_candles = await fetch_backtesting_timeframe(symbol, main_interval, fetch_days)
            if new_main_candles:
                # Filtrar solo velas más nuevas que la última cacheada
                truly_new_main = [c for c in new_main_candles if c["timestamp"] > last_candle_ts]
                main_candles.extend(truly_new_main)
                total_new_candles += len(truly_new_main)
                print(f"[BACKTESTING UPDATE] {tf_name} main: +{len(truly_new_main)} velas nuevas")

            # Actualizar en cached_data. Las subdivisiones eran las mismas velas de main:
            # ya no se descargan dos veces ni se guardan aparte
            cached_data["timeframes"][tf_name]["main"] = main_candles

            # Actualizar Open Interest (opcional - solo si hay datos nuevos)
            min_candle_ts = main_candles[0]["timestamp"] if main_candles else 0
            max_candle_ts = main_candles[-1]["timestamp"] if main_candles else 0

            oi_response = await get_open_interest(
                symbol,
                str(main_interval),
                fetch_days,
                start_timestamp_ms=min_candle_ts,
                end_timestamp_ms=max_candle_ts
            )
            oi_data = oi_response.get("data", []) if oi_response.get("success") else []

            # Mergear OI datos (evitar duplicados)
            existing_oi = tf_data.get("open_interest", [])
            existing_oi_timestamps = {item["timestamp"] for item in existing_oi}
            new_oi = [item for item in oi_data if item["timestamp"] not in existing_oi_timestamps]
            existing_oi.extend(new_oi)

            cached_data["timeframes"][tf_name]["open_interest"] = existing_oi
            print(f"[BACKTESTING UPDATE] {tf_name} OI: +{len(new_oi)} puntos nuevos")

            # NUEVO: Guardar OI actualizado en cache permanente
            if new_oi:
                save_oi_permanent_cache(symbol, str(main_interval), existing_oi)
                print(f"[BACKTESTING UPDATE] ✅ OI actualizado en cache permanente: {len(existing_oi)} puntos totales")

        # Actualizar metadata
        all_timestamps = []
        for tf_data in cached_data["timeframes"].values():
            all_timestamps.extend([c["timestamp"] for c in tf_data.get("main", [])])

        if all_timestamps:
            min_ts = min(all_timestamps)
            max_ts = max(all_timestamps)
            start_date = datetime.fromtimestamp(min_ts / 1000, tz=COLOMBIA_TZ)
            end_date = datetime.fromtimestamp(max_ts / 1000, tz=COLOMBIA_TZ)
        else:
            start_date = end_date = datetime.now(COLOMBIA_TZ)

        cached_data["metadata"]["cached_at"] = int(time.time() * 1000)
        cached_data["metadata"]["cached_at_colombia"] = datetime.now(COLOMBIA_TZ).strftime("%Y-%m-%d %H:%M:%S")
        cached_data["metadata"]["date_range"]["start"] = start_date.strftime("%Y-%m-%d %H:%M:%S")
        cached_data["metadata"]["date_range"]["end"] = end_date.strftime("%Y-%m-%d %H:%M:%S")

        # Guardar caché actualizado
        save_backtesting_cache(symbol, cached_data)

        duration = time_module.time() - start_time
        print(f"\n[BACKTESTING UPDATE] OK Actualización completada en {duration:.1f}s")
        print(f"[BACKTESTING UPDATE] Total de velas nuevas agregadas: {total_new_candles}")

        return {
            "success": True,
            "new_candles_added": total_new_candles,
            "update_duration_seconds": round(duration, 2),
            "updated_at": cached_data["metadata"]["cached_at_colombia"]
        }

    except Exception as e:
        print(f"[ERROR] Backtesting update {symbol}: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }


# ==================== DRAWING TOOLS ENDPOINTS ====================

DRAWINGS_DIR = of_paths.app1("drawings")
DRAWINGS_DIR.mkdir(parents=True, exist_ok=True)


@app.get("/api/drawings/{symbol}")
async def get_drawings(symbol: str):
    """
    Obtiene los dibujos guardados para un símbolo
    Los dibujos son globales para el símbolo (no por timeframe)
    """
    try:
        drawings_file = DRAWINGS_DIR / f"{symbol}.json"

        if drawings_file.exists():
            with open(drawings_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
                print(f"[DRAWINGS] Loaded {len(data.get('shapes', []))} shapes for {symbol}")
                return data
        else:
            print(f"[DRAWINGS] No drawings found for {symbol}")
            return {
                "symbol": symbol,
                "shapes": [],
                "updated_at": None
            }

    except Exception as e:
        print(f"[ERROR] Loading drawings for {symbol}: {str(e)}")
        return {
            "symbol": symbol,
            "shapes": [],
            "error": str(e)
        }


@app.post("/api/drawings/{symbol}")
async def save_drawings(symbol: str, request: Request):
    """
    Guarda los dibujos para un símbolo

    Body:
    {
      "interval": "15",
      "shapes": [...]
    }

    Los dibujos se guardan globalmente para el símbolo (no por timeframe)
    pero se puede usar el campo interval para referencia
    """
    try:
        body = await request.json()
        shapes = body.get('shapes', [])
        interval = body.get('interval', '')

        drawings_file = DRAWINGS_DIR / f"{symbol}.json"

        data = {
            "symbol": symbol,
            "interval": interval,  # Solo para referencia
            "shapes": shapes,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "total_shapes": len(shapes)
        }

        with open(drawings_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

        print(f"[DRAWINGS] OK Saved {len(shapes)} shapes for {symbol}")

        return {
            "success": True,
            "symbol": symbol,
            "shapes_saved": len(shapes),
            "updated_at": data['updated_at']
        }

    except Exception as e:
        print(f"[ERROR] Saving drawings for {symbol}: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }


@app.delete("/api/drawings/{symbol}")
async def delete_drawings(symbol: str):
    """Elimina todos los dibujos de un símbolo"""
    try:
        drawings_file = DRAWINGS_DIR / f"{symbol}.json"

        if drawings_file.exists():
            drawings_file.unlink()
            print(f"[DRAWINGS] OK Deleted all drawings for {symbol}")
            return {
                "success": True,
                "message": f"Drawings deleted for {symbol}"
            }
        else:
            return {
                "success": True,
                "message": f"No drawings to delete for {symbol}"
            }

    except Exception as e:
        print(f"[ERROR] Deleting drawings for {symbol}: {str(e)}")
        return {
            "success": False,
            "error": str(e)
        }


# ==================== DOUBLE TOP/BOTTOM ENDPOINTS ====================

@app.post("/api/double-topbottom/detect")
@limiter.limit("30/minute")
async def detect_double_topbottom(request: Request):
    """
    Detects double top/bottom patterns

    Body:
    {
      "symbol": "BTCUSDT",
      "interval": "60",
      "days": 90,
      "config": {
        "doubleTopBottom": {
          "lookbackCandles": 50,
          "candlesPerExtreme": 5,
          "priceMarginPercent": 2.0,
          "minCandlesBetween": 5,
          "maxCandlesBetween": 50,
          "rejectionPatterns": {
            "hammer": true,
            "shootingStar": true,
            "bullishEngulfing": true,
            "bearishEngulfing": true
          },
          "volumeFilter": {
            "enabled": false,
            "zScoreThreshold": 1.5,
            "zScorePeriod": 20
          }
        },
        "momentumConfirmation": {
          "enabled": false,
          "patterns": {
            "marubozu": {"enabled": true, "minBodyRatio": 0.8},
            "soldiers_crows": {"enabled": true, "minBodyRatio": 0.6},
            "bigBody": {"enabled": true, "minBodyRatio": 0.7, "allowBigWick": true}
          },
          "lookbackAfterPattern": 10,
          "requireMomentum": false
        },
        "filters": {
          "minConfidence": 60,
          "requireBothRejections": true,
          "minPatternDuration": 3,
          "maxPatternDuration": 72
        }
      }
    }
    """
    try:
        body = await request.json()
        symbol = body.get('symbol')
        interval = body.get('interval', '60')
        days = body.get('days', 90)
        config = body.get('config', {})

        if not symbol:
            return {
                "success": False,
                "error": "Symbol is required"
            }

        print(f"[DOUBLE TOP/BOTTOM] Detecting patterns for {symbol} {interval}")
        print(f"[DOUBLE TOP/BOTTOM] RELOADED V2 - detecting with updated algorithm")

        # >> Caché en memoria para velas (evitar enviar 11MB cada vez)
        cache_key = f"{symbol}_{interval}"
        candles = body.get('candles')

        if candles:
            # Guardar velas en caché
            DTB_CANDLES_CACHE[cache_key] = candles
            print(f"[DOUBLE TOP/BOTTOM] OK Guardadas {len(candles)} velas en caché para {cache_key}")
            if len(candles) > 0:
                print(f"[DOUBLE TOP/BOTTOM] Primera vela: timestamp={candles[0].get('timestamp')}")
                print(f"[DOUBLE TOP/BOTTOM] Última vela: timestamp={candles[-1].get('timestamp')}")
        elif cache_key in DTB_CANDLES_CACHE:
            # Usar velas del caché
            candles = DTB_CANDLES_CACHE[cache_key]
            print(f"[DOUBLE TOP/BOTTOM] [CACHE] Usando {len(candles)} velas del caché para {cache_key}")
        elif body.get('backtesting'):
            # Velas recientes de Bybit darian patrones de otra fecha: el frontend las reenvia
            return {
                "success": False,
                "needsCandles": True,
                "error": "Las velas ya no estan en memoria"
            }
        else:
            # Fetch desde Bybit API (modo normal)
            print(f"[DOUBLE TOP/BOTTOM] Fetching candles from Bybit API...")
            historical = await _fetch_historical_internal(symbol, interval, days)

            if not historical.get('success') or not historical.get('data'):
                return {
                    "success": False,
                    "error": "Could not fetch historical data"
                }

            candles = historical['data']

        # Detect patterns
        patterns = double_detector.detect_patterns(
            symbol,
            candles,
            config
        )

        # Serialize patterns
        serialized_patterns = [serialize_double_pattern(p) for p in patterns]

        print(f"[DOUBLE TOP/BOTTOM] [OK] Detected {len(patterns)} patterns for {symbol}")

        # >> Dividir patrones en chunks por trimestre y guardar en caché
        cache_key = f"{symbol}_{interval}"
        chunks = divide_patterns_into_chunks(serialized_patterns)
        DTB_PATTERNS_CACHE[cache_key] = chunks

        total_chunks = len(chunks)
        print(f"[DOUBLE TOP/BOTTOM] [CACHE] Patrones divididos en {total_chunks} chunks y guardados en caché")
        for chunk_key, chunk_patterns in list(chunks.items())[:3]:  # Mostrar primeros 3
            print(f"  - {chunk_key}: {len(chunk_patterns)} patrones")
        if total_chunks > 3:
            print(f"  - ... y {total_chunks - 3} chunks más")

        # Devolver metadata de chunks (no los patrones completos)
        return {
            "success": True,
            "symbol": symbol,
            "interval": interval,
            "cached": True,
            "totalPatterns": len(patterns),
            "chunks": list(chunks.keys()),
            "message": f"Patrones calculados y guardados en {total_chunks} chunks. Use /api/double-topbottom/chunk para obtenerlos."
        }

    except Exception as e:
        print(f"[ERROR] Double top/bottom detection: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }


@app.post("/api/double-topbottom/chunk")
@limiter.limit("60/minute")
async def get_dtb_chunk(request: Request):
    """
    Obtiene un chunk específico de patrones DTB

    Body:
    {
      "symbol": "BTCUSDT",
      "interval": "15m",
      "chunk": "2023-Q1"  // o "upTo": timestamp para obtener todos hasta esa fecha
    }
    """
    try:
        body = await request.json()
        symbol = body.get('symbol')
        interval = body.get('interval', '15')
        chunk_key = body.get('chunk')
        up_to_timestamp = body.get('upTo')  # Timestamp límite

        if not symbol:
            return {"success": False, "error": "Symbol is required"}

        cache_key = f"{symbol}_{interval}"

        # Verificar si hay patrones en caché
        if cache_key not in DTB_PATTERNS_CACHE:
            return {
                "success": False,
                "error": "No patterns in cache. Run /api/double-topbottom/detect first."
            }

        all_chunks = DTB_PATTERNS_CACHE[cache_key]

        # Opción A: Obtener chunk específico
        if chunk_key:
            if chunk_key not in all_chunks:
                return {
                    "success": False,
                    "error": f"Chunk {chunk_key} not found. Available: {list(all_chunks.keys())}"
                }

            patterns = all_chunks[chunk_key]
            print(f"[DTB CHUNK] Devolviendo {len(patterns)} patrones del chunk {chunk_key}")

            return {
                "success": True,
                "symbol": symbol,
                "interval": interval,
                "chunk": chunk_key,
                "patterns": patterns,
                "totalPatterns": len(patterns)
            }

        # Opción B: Obtener todos los patrones hasta cierta fecha
        if up_to_timestamp:
            from datetime import datetime

            result_patterns = []
            dt_limit = datetime.fromtimestamp(up_to_timestamp / 1000)
            limit_quarter = (dt_limit.month - 1) // 3 + 1
            limit_key = f"{dt_limit.year}-Q{limit_quarter}"

            # Recopilar chunks hasta el límite
            for chunk_name in sorted(all_chunks.keys()):
                if chunk_name <= limit_key:
                    chunk_patterns = all_chunks[chunk_name]
                    # Filtrar patrones individuales por timestamp
                    filtered = [
                        p for p in chunk_patterns
                        if p.get('knownAt', 0) <= up_to_timestamp
                    ]
                    result_patterns.extend(filtered)

            print(f"[DTB CHUNK] Devolviendo {len(result_patterns)} patrones hasta {datetime.fromtimestamp(up_to_timestamp/1000)}")

            return {
                "success": True,
                "symbol": symbol,
                "interval": interval,
                "upTo": up_to_timestamp,
                "patterns": result_patterns,
                "totalPatterns": len(result_patterns)
            }

        return {
            "success": False,
            "error": "Must provide either 'chunk' or 'upTo' parameter"
        }

    except Exception as e:
        print(f"[ERROR] DTB chunk retrieval: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }


# ==================== VWAP ENDPOINTS ====================

@app.get("/api/vwap/{symbol}")
async def get_vwap(
    symbol: str,
    interval: str = "60",
    days: int = 7,
    vwap_type: str = "session",
    reset_hour: int = 0,
    anchor_timestamp: Optional[int] = None,
    rolling_period: int = 20,
    band_multipliers: str = "1.0,2.0,3.0",
    apply_crypto_adjustment: bool = True
):
    """
    Calculate VWAP with standard deviation bands

    Args:
        symbol: Trading pair (e.g., BTCUSDT)
        interval: Candle interval (15, 60, 240, D)
        days: Historical data period
        vwap_type: Type of VWAP - 'session', 'anchored', or 'rolling'
        reset_hour: Hour (UTC) for session reset (default: 0 = midnight)
        anchor_timestamp: Timestamp (ms) for anchored VWAP (required if type='anchored')
        rolling_period: Period for rolling VWAP (default: 20)
        band_multipliers: Comma-separated multipliers (default: "1.0,2.0,3.0")
        apply_crypto_adjustment: Apply +15% volatility adjustment (default: True)

    Returns:
        VWAP data with bands for each candle
    """
    try:
        # Clean interval
        interval_clean = (
            interval.replace("m", "")
            .replace("h", "")
            .replace("d", "D")
            .replace("w", "W")
        )

        if "h" in interval.lower() and interval_clean.isdigit():
            interval_clean = str(int(interval_clean) * 60)

        interval_final = INTERVAL_MAP.get(interval_clean, "60")

        # Apply max days limit
        max_days_allowed = MAX_DAYS_BY_INTERVAL.get(interval_final, 30)
        days_to_fetch = min(days, max_days_allowed)

        print(f"[{symbol}] [DATA] VWAP: type={vwap_type}, interval={interval_final}, days={days_to_fetch}")

        # Check cache
        cache_key = f"vwap_{vwap_type}_{days_to_fetch}_{reset_hour}_{anchor_timestamp}_{rolling_period}_{band_multipliers}"
        cached_data = load_cache(symbol, interval_final, cache_key)

        if cached_data and cached_data.get("symbol") == symbol:
            cache_age = time.time() - cached_data.get('timestamp', 0)
            print(f"[CACHE HIT] [OK] {symbol} {interval_final} VWAP desde cache (age: {cache_age:.0f}s)")

            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "vwap",
                "vwap_type": vwap_type,
                "data": cached_data.get("data", []),
                "success": True,
                "from_cache": True,
                "cache_age_seconds": int(cache_age)
            }

        # Get historical data
        historical = await _fetch_historical_internal(symbol, interval_final, days_to_fetch)

        if not historical.get('success') or not historical.get('data'):
            return {
                "symbol": symbol,
                "interval": interval_final,
                "indicator": "vwap",
                "data": [],
                "success": False,
                "error": "Could not fetch historical data"
            }

        candles = historical['data']
        print(f"[{symbol}] Calculating VWAP for {len(candles)} candles")

        # Parse band multipliers
        try:
            multipliers = [float(x.strip()) for x in band_multipliers.split(',')]
        except:
            multipliers = [1.0, 2.0, 3.0]

        # Build config
        config = {
            'reset_hour': reset_hour,
            'anchor_timestamp': anchor_timestamp,
            'rolling_period': rolling_period,
            'band_multipliers': multipliers,
            'apply_crypto_adjustment': apply_crypto_adjustment
        }

        # Calculate VWAP
        vwap_data = vwap_calculator.calculate_vwap_with_bands(
            candles,
            vwap_type,
            config
        )

        # Format response
        processed_data = []
        for point in vwap_data:
            processed_point = {
                'timestamp': point['timestamp'],
                'vwap': point['vwap'],
                'typical_price': point.get('typical_price'),
                'bands': point.get('bands', {})
            }

            # Add type-specific metadata
            if 'session_start' in point:
                processed_point['session_start'] = point['session_start']
            elif 'anchor_timestamp' in point:
                processed_point['anchor_timestamp'] = point['anchor_timestamp']
            elif 'window_size' in point:
                processed_point['window_size'] = point['window_size']

            processed_data.append(processed_point)

        # Save to cache
        cache_data = {
            "symbol": symbol,
            "interval": interval_final,
            "vwap_type": vwap_type,
            "data": processed_data
        }
        save_cache(symbol, interval_final, cache_key, cache_data)
        print(f"[CACHE SAVED] {symbol} {interval_final} VWAP guardado ({len(processed_data)} puntos)")

        print(f"[SUCCESS] {symbol} {interval_final} VWAP: {len(processed_data)} puntos")

        return {
            "symbol": symbol,
            "interval": interval_final,
            "indicator": "vwap",
            "vwap_type": vwap_type,
            "data": processed_data,
            "config": {
                "reset_hour": reset_hour,
                "anchor_timestamp": anchor_timestamp,
                "rolling_period": rolling_period,
                "band_multipliers": multipliers,
                "crypto_adjustment": apply_crypto_adjustment
            },
            "success": True,
            "from_cache": False,
            "total_points": len(processed_data)
        }

    except Exception as e:
        print(f"[ERROR] VWAP {symbol}: {str(e)}")
        import traceback
        traceback.print_exc()
        return {
            "symbol": symbol,
            "interval": interval_final,
            "indicator": "vwap",
            "data": [],
            "success": False,
            "error": str(e)
        }


# ==================== SCREENSHOT ENDPOINTS ====================
# IMPORTANTE: Rutas específicas ANTES de rutas con parámetros para evitar conflictos

# 🔍 TEST: Endpoint de prueba simple sin subdirectorios
# NOTA: Sin rate limiter para descartar que sea la causa del 404
@app.get("/api/screenshot-test")
async def test_simple():
    """Endpoint de prueba simple"""
    print("[TEST] ✅ Endpoint simple alcanzado!")
    return {"test": "works"}

# 🔍 TEST: Endpoint de prueba - DEBE IR PRIMERO
# NOTA: Sin rate limiter para descartar que sea la causa del 404
@app.get("/api/screenshots/test")
async def test_screenshot_endpoint():
    """Endpoint de prueba para verificar que el routing funciona"""
    print("[SCREENSHOT TEST] ✅ Endpoint de prueba alcanzado!")
    return {"status": "ok", "message": "Screenshot endpoint is working"}

# 🔍 DEBUG: Endpoint sin parámetros para probar ruta base
@app.get("/api/screenshots")
async def test_screenshots_root():
    """Endpoint de prueba para ruta base /api/screenshots"""
    print("[SCREENSHOT ROOT] ✅ Ruta base alcanzada!")
    return {"status": "ok", "message": "Screenshots root endpoint working"}


@app.get("/api/screenshots/session/{session_id}/{filename}")
@limiter.limit("600/minute")
async def get_screenshot(request: Request, session_id: str, filename: str):
    """
    Retorna un screenshot de una sesión de backtesting.

    Args:
        session_id: ID de la sesión de backtesting
        filename: Nombre del archivo de screenshot

    Returns:
        FileResponse con la imagen PNG
    """
    try:
        safe_session_id = sanitize_filename(session_id)
        # sanitize_filename quita el punto: la extensión se separa antes
        stem = filename[:-4] if filename.lower().endswith('.png') else filename
        safe_filename = f"{sanitize_filename(stem)}.png"

        file_path = SCREENSHOTS_DIR / safe_session_id / safe_filename
        if not file_path.exists():
            raise HTTPException(status_code=404, detail="Screenshot no encontrado")

        return FileResponse(
            path=file_path,
            media_type="image/png",
            filename=safe_filename
        )

    except HTTPException:
        raise
    except Exception as e:
        print(f"[SCREENSHOT] ❌ Error obteniendo screenshot: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.delete("/api/screenshots/session/{session_id}")
@limiter.limit("10/minute")
async def delete_session_screenshots(request: Request, session_id: str):
    """
    Elimina todos los screenshots de una sesión de backtesting.

    Args:
        session_id: ID de la sesión de backtesting

    Returns:
        JSON con cantidad de archivos eliminados
    """
    try:
        # Sanitizar session_id
        safe_session_id = sanitize_filename(session_id)
        if not safe_session_id:
            raise HTTPException(status_code=400, detail="session_id inválido")

        session_dir = SCREENSHOTS_DIR / safe_session_id

        # Si el directorio no existe, retornar success (idempotente)
        if not session_dir.exists():
            return {
                "success": True,
                "deleted": 0,
                "message": "Directorio no existía"
            }

        # Contar y eliminar archivos
        deleted = 0
        for file_path in session_dir.glob("*.png"):
            try:
                file_path.unlink()
                deleted += 1
            except Exception as e:
                print(f"[SCREENSHOT] ⚠️ Error eliminando {file_path.name}: {e}")

        # Eliminar directorio vacío
        try:
            session_dir.rmdir()
        except Exception as e:
            print(f"[SCREENSHOT] ⚠️ No se pudo eliminar directorio {safe_session_id}: {e}")

        print(f"[SCREENSHOT] 🗑️ Eliminados {deleted} screenshots de sesión {safe_session_id}")

        return {
            "success": True,
            "deleted": deleted
        }

    except HTTPException:
        raise
    except Exception as e:
        print(f"[SCREENSHOT] ❌ Error eliminando screenshots: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/screenshots/session/{session_id}")
@limiter.limit("30/minute")
async def save_screenshot(request: Request, session_id: str, file: UploadFile = File(...)):
    """
    Guarda un screenshot para una sesión de backtesting.

    Args:
        session_id: ID de la sesión de backtesting
        file: Archivo de imagen (PNG) del screenshot

    Returns:
        JSON con ruta relativa del screenshot guardado
    """
    try:
        # Sanitizar session_id para prevenir path traversal
        safe_session_id = sanitize_filename(session_id)
        if not safe_session_id:
            raise HTTPException(status_code=400, detail="session_id inválido")

        # Crear directorio de sesión si no existe
        session_dir = SCREENSHOTS_DIR / safe_session_id
        session_dir.mkdir(parents=True, exist_ok=True)

        # Validar tipo de archivo
        if not file.content_type or not file.content_type.startswith('image/'):
            raise HTTPException(status_code=400, detail="El archivo debe ser una imagen")

        # Generar nombre de archivo único basado en timestamp
        timestamp = int(time.time() * 1000)
        filename = f"order_{timestamp}.png"
        file_path = session_dir / filename

        # Guardar archivo
        content = await file.read()
        with open(file_path, 'wb') as f:
            f.write(content)

        # Calcular metadata
        file_size = len(content)

        print(f"[SCREENSHOT] ✅ Guardado: {safe_session_id}/{filename} ({file_size} bytes)")

        return {
            "success": True,
            "screenshotPath": f"{safe_session_id}/{filename}",
            "metadata": {
                "size": file_size,
                "timestamp": timestamp
            }
        }

    except HTTPException:
        raise
    except Exception as e:
        print(f"[SCREENSHOT] ❌ Error guardando screenshot: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ==================== OBSERVADOR ====================

@app.post("/api/observer/orders")
@limiter.limit("120/minute")
async def observer_record_order(request: Request):
    """Guarda una orden con la lectura de ese minuto. La respuesta no incluye la lectura."""
    order = await request.json()
    if not all(key in order for key in ("id", "symbol", "side", "time")):
        raise HTTPException(status_code=400, detail="Faltan datos de la orden")
    order["symbol"] = sanitize_filename(order["symbol"])
    result = await run_in_threadpool(observer.record_order, order)
    await run_in_threadpool(measures.table_for, order["symbol"], order["time"])  # Si falta, se prepara aparte
    return result


@app.post("/api/observer/orders/{order_id}/events")
@limiter.limit("240/minute")
async def observer_record_event(request: Request, order_id: str):
    """Registra el llenado, el cierre o la cancelación de una orden."""
    details = await request.json()
    event = details.pop("event", None)
    try:
        return observer.record_event(order_id, event, details)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))


@app.get("/api/observer/orders")
@limiter.limit("120/minute")
async def observer_orders(request: Request, limit: int = 50):
    """Órdenes registradas. La lectura y las medidas solo aparecen cuando la orden terminó."""
    return {"orders": await run_in_threadpool(patterns.orders, limit)}


@app.get("/api/observer/report")
@limiter.limit("60/minute")
async def observer_report(request: Request, symbol: Optional[str] = None, blind: str = "all", include_rewound: bool = False,
                          account: Optional[str] = None):
    """Informe de condiciones, marcas y resultados de lo registrado. account: solo las ordenes de esa cuenta (28/11)."""
    account = account if account and re.fullmatch(r"manual|k:[\w-]{1,80}", account) else None
    return await run_in_threadpool(observer.report, symbol, blind, include_rewound, account)


@app.get("/api/observer/measures/{symbol}")
@limiter.limit("120/minute")
async def observer_measures(request: Request, symbol: str):
    """Medidas disponibles y estado de la tabla del símbolo. Si falta, se prepara aparte."""
    safe = sanitize_filename(symbol)
    await run_in_threadpool(measures.table_for, safe)
    # más las del libro grabado por la suite (14/11/2026), si está: solo órdenes desde el 13/11
    import book_reading
    return {"status": await run_in_threadpool(measures.status, safe), "measures": measures.catalog() + book_reading.catalog()}


@app.get("/api/observer/patterns/{symbol}")
@limiter.limit("30/minute")
async def observer_patterns(request: Request, symbol: str, blind: str = "all", include_rewound: bool = False, until: Optional[int] = None,
                            account: Optional[str] = None):
    """Qué distingue las entradas de los momentos sin entrada, y las ganadoras de las perdedoras. account: de una cuenta (28/11)."""
    account = account if account and re.fullmatch(r"manual|k:[\w-]{1,80}", account) else None
    return await run_in_threadpool(patterns.report, sanitize_filename(symbol), blind, include_rewound, until, account)


@app.get("/api/observer/export/{symbol}")
@limiter.limit("30/minute")
async def observer_export(request: Request, symbol: str, hide_dates: bool = False):
    """Registro completo en CSV: hechos, medidas y resultado de cada orden."""
    safe = sanitize_filename(symbol)
    content = await run_in_threadpool(patterns.export_csv, safe, hide_dates)
    headers = {"Content-Disposition": f'attachment; filename="registro_{safe}.csv"'}
    return Response(content="﻿" + content, media_type="text/csv; charset=utf-8", headers=headers)


@app.post("/api/observer/rule-test/{symbol}")
@limiter.limit("30/minute")
async def observer_rule_test(request: Request, symbol: str):
    """Prueba una regla en las fechas que no se operaron."""
    body = await request.json()
    options = {key: body[key] for key in ("side", "stop_atr", "target_r", "horizon", "cooldown", "until") if key in body}
    try:
        return await run_in_threadpool(patterns.rule_test, sanitize_filename(symbol), body.get("conditions") or [], **options)
    except (TypeError, ValueError) as error:
        raise HTTPException(status_code=400, detail=str(error))


@app.get("/api/observer/blind-start/{symbol}")
@limiter.limit("30/minute")
async def observer_blind_start(request: Request, symbol: str, first: int, last: int):
    """Fecha de inicio al azar entre first y last, con trades descargados."""
    return observer.blind_start(sanitize_filename(symbol), first, last)


# ==================== ORDER FLOW ====================

def _footprints_body(symbol, interval, start, end, cut, step, rules, limit, per_candle=False):
    """Calcula y serializa en un hilo: al desplazarse son hasta 200 ms que detendrían todo el backend."""
    result = footprint_store.footprints(symbol, int(interval), start, end, cut, step, rules, limit, cap_per_candle=per_candle)
    return json.dumps({
        "success": True,
        "footprints": result["footprints"],
        "count": len(result["footprints"]),
        "step_size": result["step_size"],
        "cell_size": result.get("cell_size"),
        "known_until": result["known_until"],
        "interval": interval,
        "source": "store"
    }, allow_nan=False, separators=(",", ":")).encode("utf-8")


@app.get("/api/orderflow/historical/{symbol}")
@limiter.limit("600/minute")
async def get_orderflow_historical(
    request: Request,
    symbol: str,
    interval: str = "1",
    days: int = 7,
    start_timestamp: Optional[int] = None,
    end_timestamp: Optional[int] = None,
    known_until: Optional[int] = None,
    step: Optional[float] = None,
    imbalance_ratio: float = 3.0,
    imbalance_mode: str = "level",
    imbalance_min_volume: float = 0.0,
    imbalance_candle_pct: float = 0.0,
    imbalance_candle_bars: int = 20,
    imbalance_cell_pct: float = 0.0,
    imbalance_zero: bool = False,
    stacked_levels: int = 3,
    max_levels: Optional[int] = None,
    step_cap: Optional[str] = None
):
    """
    Retorna footprints históricos para backtesting.

    step_cap="candle" (con step): el tope de niveles es de cada vela, y una vela ancha agrupa los suyos sin cambiar el step
    de las demás (el trade elegido del probador, con el step de los elementos de order flow: O-39, 25/11/2026).

    Con start_timestamp y end_timestamp lee el almacén diario de trades de Bybit, cortado en
    known_until para no mostrar el futuro. Sin ese rango usa el archivo local anterior
    (userData/footprint_archive/SYMBOL_1.json) y agrega 1min → intervalos mayores.
    """
    try:
        # 1. Validar interval
        if interval not in MAX_DAYS_BY_INTERVAL:
            return {
                "success": False,
                "message": f"Interval '{interval}' no soportado",
                "footprints": [],
                "count": 0
            }

        if start_timestamp is not None and end_timestamp is not None and interval.isdigit():
            cut = known_until if known_until is not None else end_timestamp
            rules = {
                "ratio": max(1.01, imbalance_ratio),
                "mode": imbalance_mode,
                "min_volume": max(0.0, imbalance_min_volume),
                "candle_volume_pct": max(0.0, imbalance_candle_pct),
                "candle_volume_bars": max(1, imbalance_candle_bars),
                "cell_share_pct": max(0.0, imbalance_cell_pct),
                "count_zero": imbalance_zero,
                "stacked_levels": max(2, stacked_levels),
            }
            limit = max(2, max_levels) if max_levels else None
            body = await run_in_threadpool(
                _footprints_body, sanitize_filename(symbol), interval, start_timestamp, end_timestamp, cut, step, rules, limit,
                step_cap == "candle"
            )
            return Response(content=body, media_type="application/json")

        # 2. Validar límite de días
        max_days = MAX_DAYS_BY_INTERVAL.get(interval, 30)
        if days > max_days:
            print(f"[ORDERFLOW] WARN: days={days} excede máximo {max_days} para interval={interval}")
            days = max_days

        # 3. Determinar ruta del archivo (simular estructura de OrderFlowDesktop)
        # En producción, esto debería apuntar a la carpeta real de userData
        # Por ahora, usar carpeta local en el proyecto
        archive_dir = of_paths.app1("orderflow_archive")
        archive_dir.mkdir(parents=True, exist_ok=True)

        safe_symbol = sanitize_filename(symbol)
        archive_file = archive_dir / f"{safe_symbol}_1.json"

        # 4. Verificar si archivo existe
        if not archive_file.exists():
            print(f"[ORDERFLOW] ❌ Archivo no encontrado: {archive_file}")
            return {
                "success": False,
                "message": f"Footprints históricos no disponibles para {symbol}. Descarga primero desde OrderFlowDesktop (App 9).",
                "footprints": [],
                "count": 0
            }

        # 5. Cargar archivo
        print(f"[ORDERFLOW] 📂 Cargando footprints desde: {archive_file}")
        with open(archive_file, 'r', encoding='utf-8') as f:
            data = json.load(f)

        footprints_1min = data.get('footprints', [])

        if len(footprints_1min) == 0:
            return {
                "success": False,
                "message": f"Archivo de footprints vacío para {symbol}",
                "footprints": [],
                "count": 0
            }

        print(f"[ORDERFLOW] ✅ Cargados {len(footprints_1min)} footprints de 1min")

        # 6. Filtrar por rango temporal
        original_count = len(footprints_1min)

        # Si se especificó end_timestamp, usarlo como referencia temporal
        if end_timestamp:
            # Filtrar hasta end_timestamp
            footprints_1min = [fp for fp in footprints_1min if fp['candle_timestamp'] <= end_timestamp]

            # Si también se especificó days, calcular desde end_timestamp hacia atrás
            if days > 0:
                cutoff_timestamp = end_timestamp - (days * 24 * 60 * 60 * 1000)
                footprints_1min = [fp for fp in footprints_1min if fp['candle_timestamp'] >= cutoff_timestamp]
                print(f"[ORDERFLOW] 📅 Filtrados {days} días hacia atrás desde {datetime.fromtimestamp(end_timestamp/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M')}: {original_count} → {len(footprints_1min)}")
            else:
                print(f"[ORDERFLOW] 📅 Filtrados hasta {datetime.fromtimestamp(end_timestamp/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M')}: {original_count} → {len(footprints_1min)}")

        # Si NO se especificó end_timestamp pero sí days, usar HOY como referencia
        elif days > 0:
            now = int(time.time() * 1000)
            cutoff_timestamp = now - (days * 24 * 60 * 60 * 1000)
            footprints_1min = [fp for fp in footprints_1min if fp['candle_timestamp'] >= cutoff_timestamp]
            print(f"[ORDERFLOW] 📅 Limitados a últimos {days} días desde HOY: {original_count} → {len(footprints_1min)}")

        # start_timestamp como filtro adicional independiente
        if start_timestamp:
            original_count = len(footprints_1min)
            footprints_1min = [fp for fp in footprints_1min if fp['candle_timestamp'] >= start_timestamp]
            print(f"[ORDERFLOW] 🔍 Filtrados desde {datetime.fromtimestamp(start_timestamp/1000, tz=COLOMBIA_TZ).strftime('%Y-%m-%d %H:%M')}: {original_count} → {len(footprints_1min)}")

        # 8. Si interval != 1, agregar footprints
        final_footprints = footprints_1min

        if interval != "1":
            print(f"[ORDERFLOW] 🔄 Agregando footprints de 1min → {interval}min...")
            final_footprints = aggregate_footprints(footprints_1min, interval)
            print(f"[ORDERFLOW] ✅ Agregación completa: {len(final_footprints)} footprints de {interval}min")

        # 9. Detectar step_size del primer footprint
        step_size = final_footprints[0].get('step_size', 0.1) if len(final_footprints) > 0 else 0.1

        return {
            "success": True,
            "footprints": final_footprints,
            "count": len(final_footprints),
            "step_size": step_size,
            "interval": interval,
            "message": f"Cargados {len(final_footprints)} footprints de {interval}min"
        }

    except Exception as e:
        print(f"[ORDERFLOW] ❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return {
            "success": False,
            "message": f"Error cargando footprints: {str(e)}",
            "footprints": [],
            "count": 0
        }


@app.get("/api/orderflow/profile/{symbol}")
@limiter.limit("600/minute")
async def get_orderflow_profile(
    request: Request,
    symbol: str,
    start_timestamp: int,
    end_timestamp: int,
    low: float,
    high: float,
    rows: int = 50,
    known_until: Optional[int] = None
):
    """Volumen real por franja de precio en un rango, cortado en la hora simulada."""
    rows = max(1, min(rows, 2000))
    result = await run_in_threadpool(
        footprint_store.profile, sanitize_filename(symbol), start_timestamp, end_timestamp, known_until, low, high, rows
    )
    return {"success": True, **result}


def _elements_body(symbol, interval, start, end, known_until, target, band_days, vol_filter, absorb_bars=of_elements.ABSORB_BARS):
    """Detecta y serializa en un hilo: la primera vez lee 30 días previos para calibrar."""
    result = of_elements.detect(symbol, interval, start, end, known_until, target, band_days, vol_filter,
                                absorb_bars=absorb_bars)
    return json.dumps({"success": True, "catalog": {k: v[:2] for k, v in of_elements.CATALOG.items()}, **result},
                      allow_nan=False, separators=(",", ":")).encode("utf-8")


@app.get("/api/orderflow/elements/{symbol}")
@limiter.limit("600/minute")
async def get_orderflow_elements(
    request: Request,
    symbol: str,
    interval: str,
    start_timestamp: int,
    end_timestamp: int,
    known_until: Optional[int] = None,
    target: float = 0.05,
    band_days: int = 3,
    vol_filter: float = 2.0,
    absorb_bars: int = 10
):
    """
    Elementos de Orderflows Unlocked de las velas cerradas entre start y end, cortados en known_until.
    Los umbrales relativos salen de los 30 días anteriores a cada vela. absorb_bars: velas en que puede llegar el
    segundo intento de la absorción (motor 8, de 1 a 50).
    """
    if not interval.isdigit() or int(interval) not in (1, 5, 15, 60, 240):
        return {"success": False, "message": f"Interval '{interval}' no soportado", "events": [], "bars": []}
    body = await run_in_threadpool(_elements_body, sanitize_filename(symbol), int(interval), start_timestamp,
                                   end_timestamp, known_until, target, max(0, min(band_days, 14)), vol_filter,
                                   max(1, min(absorb_bars, of_elements.ABSORB_MAX_BARS)))
    return Response(content=body, media_type="application/json")


def _setups_body(symbol, body):
    result = of_setups.setups(
        symbol, int(body["interval"]), int(body["start_timestamp"]), int(body["end_timestamp"]),
        int(body["known_until"]), body.get("recipes") or [], float(body.get("target", 0.05)),
        float(body.get("vol_filter", 2.0)))
    return json.dumps({"success": True, **result}, allow_nan=False, separators=(",", ":")).encode("utf-8")


@app.post("/api/orderflow/setups/{symbol}")
@limiter.limit("600/minute")
async def post_orderflow_setups(request: Request, symbol: str):
    """
    Coincidencias de las recetas de setups (body: interval, start_timestamp, end_timestamp, known_until,
    recipes, target, vol_filter). Cada coincidencia trae la hora en que se conoce.
    """
    body = await request.json()
    if str(body.get("interval")) not in ("1", "5", "15", "60", "240") or len(body.get("recipes") or []) > 200:
        return {"success": False, "message": "Marco o recetas no válidos", "matches": []}
    content = await run_in_threadpool(_setups_body, sanitize_filename(symbol), body)
    return Response(content=content, media_type="application/json")


@app.post("/api/orderflow/setups/{symbol}/evaluate")
@limiter.limit("60/minute")
async def post_orderflow_setups_evaluate(request: Request, symbol: str):
    """Una receta en los días anteriores a known_until: acierto y R neto contra las velas del mismo color."""
    body = await request.json()
    if str(body.get("interval")) not in ("1", "5", "15", "60", "240"):
        return {"success": False, "message": "Marco no válido"}
    reserve = int(body["reserve_ms"]) if body.get("reserve_ms") else None
    validation = bool(body.get("validation"))
    result = await run_in_threadpool(
        of_setups.evaluate, sanitize_filename(symbol), int(body["interval"]), body.get("recipe") or {},
        int(body["known_until"]), int(body.get("days", 180)), float(body.get("stop_atr", 1.5)),
        float(body.get("target_r", 2.0)), int(body.get("horizon", 96)), float(body.get("target", 0.05)),
        float(body.get("vol_filter", 2.0)), reserve, validation)
    if validation and result.get("success"):
        # La comprobación queda en disco con la receta exacta: así se sabe qué versión se probó y cuándo
        record = {"at": int(time.time() * 1000), "symbol": sanitize_filename(symbol), "interval": str(body["interval"]),
                  "recipe": body.get("recipe"), "version": body.get("version"), "reserve_ms": reserve,
                  "rules": result.get("rules"), "setup": result.get("setup"), "baseline": result.get("baseline"),
                  "edgeR": result.get("edgeR"), "from": result.get("from"), "to": result.get("to")}
        path = observer.OBSERVER_DIR / "setup_validations.jsonl"
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
    return Response(content=json.dumps(result, allow_nan=False, separators=(",", ":")).encode("utf-8"),
                    media_type="application/json")


@app.get("/api/orderflow/setups/{symbol}/validations")
@limiter.limit("60/minute")
async def get_setup_validations(request: Request, symbol: str):
    """Comprobaciones finales ya hechas de este símbolo, de la más nueva a la más vieja."""
    path = observer.OBSERVER_DIR / "setup_validations.jsonl"
    rows = []
    if path.exists():
        with open(path, encoding="utf-8") as fh:
            rows = [json.loads(line) for line in fh if line.strip()]
    rows = [r for r in rows if r.get("symbol") == sanitize_filename(symbol)]
    return {"success": True, "validations": rows[::-1]}


# ==================== PROBADOR DE REGLAS DEL OBSERVADOR ====================

def _json_response(data):
    return Response(content=json.dumps(data, allow_nan=False, separators=(",", ":")).encode("utf-8"),
                    media_type="application/json")


# Las estrategias de la cocina, en disco (28/11): las lee también la suite, que las vigila en vivo
app.include_router(kitchen_store.make_router())
# La cocina en el backtesting global (29/11): contar una estrategia en la fase 1 entera y qué fases gastó cada versión
app.include_router(kitchen_tester.make_router())


@app.get("/api/kitchen/catalog")
@limiter.limit("120/minute")
async def kitchen_catalog(request: Request):
    """Los bloques de la cocina de estrategias y los rangos de sus parámetros."""
    return {"success": True, **kitchen.catalog()}


@app.post("/api/kitchen/formula/check")
@limiter.limit("600/minute")
async def kitchen_formula_check(request: Request):
    """Si una fórmula del bloque por fórmula vale (body: {f}): {ok, error, flow}. No calcula nada."""
    body = await request.json()
    return {"success": True, **kitchen_formula.check((body or {}).get("f"))}


@app.post("/api/kitchen/evaluate/{symbol}")
@limiter.limit("600/minute")
async def kitchen_evaluate(request: Request, symbol: str):
    """La estrategia en borrador de la simulación manual sobre las velas que manda la página, todas ya cerradas en la
    hora simulada (body: tf en minutos, candles, doc, view, pick, pickPrice, offers). Dónde se cumple cada bloque, cada
    capa y la estrategia, y lo que hay en la vela elegida, con sus zonas y las que ofrece la página (los niveles de sus
    VP fijos). No guarda nada. Con bloques de order flow responde `pending` mientras se detectan en segundo plano."""
    body = await request.json()
    result = await run_in_threadpool(kitchen.evaluate, sanitize_filename(symbol), body.get("tf") or 15, body.get("candles") or [],
                                     body.get("doc"), body.get("view") or 1000, body.get("pick"), body.get("pickPrice"),
                                     body.get("offers"), body.get("page"), body.get("settings"))
    return _json_response(result)


@app.get("/api/tester/info/{symbol}")
@limiter.limit("120/minute")
async def tester_info(request: Request, symbol: str):
    """Fases del símbolo, elementos y medidas que puede usar una regla, y las corridas ya hechas."""
    safe = sanitize_filename(symbol)
    runs = await run_in_threadpool(rule_tester.history, safe)
    return {"success": True, "phases": await run_in_threadpool(rule_tester.phases, safe),
            "timeframes": list(rule_tester.TFS),
            "elements": [{"code": code, "name": item[0], "volume": code in of_elements.VOLUME_FILTERED,
                          "flow": code in of_elements.FLOW_CODES} for code, item in of_elements.CATALOG.items()
              if code not in of_elements.RETIRED]
            + [{"code": code, "name": liq_sweeps.CODES[code], "volume": False, "flow": False, "extra": True} for code in ("LIQ", "VH")]
            + [{"code": code, "name": vp_sessions.CODES[code], "volume": False, "flow": False, "extra": True, "vp": True} for code in rule_tester.VP_CODES]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True} for code, name in structure.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "pattern": True} for code, name in rule_tester.PATTERN_CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True} for code, name in response_volume.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True} for code, name in gaussian_channel.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "box": True} for code, name in box_elements.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True} for code, name in fvg_swing.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "williams": True} for code, name in rule_tester.williams.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "smc": True} for code, name in rule_tester.smc.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "vpa": True} for code, name in rule_tester.vpa.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "byko": True} for code, name in rule_tester.byko.CODES.items()]
            + [{"code": code, "name": name, "volume": False, "flow": False, "extra": True, "dale": True} for code, name in rule_tester.dale.CODES.items()],
            # Sin almacén de trades la moneda corre sobre las velas: solo valen los elementos de candleCodes
            "storeless": not rule_tester.has_store(safe),
            "candleCodes": sorted(rule_tester.codes_for(safe, 240) or rule_tester.CANDLE_CODES),
            "stock": rule_tester.is_stock(safe),
            # Una acción con su almacén de Alpaca (02/12): una regla con order flow corre solo en sus días
            "stockStore": (await run_in_threadpool(rule_tester.fs.coverage, safe)) if rule_tester.stock_store(safe) else None,
            "symbols": rule_tester.candle_symbols("all") + rule_tester.stock_symbols(),
            "baseSymbols": rule_tester.base_symbols(), "newSymbols": rule_tester.new_symbols(), "stockSymbols": rule_tester.stock_symbols(),
            "liqFrom": await run_in_threadpool(liq_sweeps.first_day, safe),
            "measures": measures.catalog(), "runs": runs[::-1][:200],
            "variantsPhase1": len({r["hash"] for r in runs if r["phase"] == 1})}


@app.get("/api/tester/chart-candles/{symbol}")
@limiter.limit("60/minute")
async def tester_chart_candles(request: Request, symbol: str, tf: int = 60):
    """Velas para el gráfico de la ventana de una moneda nueva o una acción, leídas del disco (las del probador). Nunca se
    piden a Bybit: así el caché de App 1, que está en git y decide cuáles son las monedas de siempre, no cambia."""
    safe = sanitize_filename(symbol)
    if safe in rule_tester.base_symbols():
        return {"success": False, "message": "Esa moneda usa el caché de App 1"}
    bars = await run_in_threadpool(rule_tester.candle_bars, safe, int(tf))
    return _json_response({"success": bool(bars), "t": [b["t"] for b in bars], "o": [b["o"] for b in bars], "h": [b["h"] for b in bars],
                           "l": [b["l"] for b in bars], "c": [b["c"] for b in bars], "v": [b["vol"] for b in bars],
                           "message": None if bars else "No hay velas de ese marco para ese símbolo"})


@app.get("/api/tester/candles/{symbol}")
@limiter.limit("60/minute")
async def tester_candles(request: Request, symbol: str, tf: int = 15, before: int = 0):
    """Velas del almacén de trades anteriores a `before`, desde el inicio de la fase 1: lo que no cubre el caché de velas."""
    cols = await run_in_threadpool(rule_tester.early_candles, sanitize_filename(symbol), tf, before)
    return _json_response({"success": True, **cols})


@app.post("/api/tester/run/{symbol}")
@limiter.limit("60/minute")
async def tester_run(request: Request, symbol: str):
    """Corre una regla en una fase (body: rule, phase, confirm). Responde un trabajo, o la corrida ya guardada."""
    body = await request.json()
    phase = int(body.get("phase", 1))
    if phase not in (1, 2, 3):
        return {"success": False, "message": "Fase no válida"}
    return await run_in_threadpool(rule_tester.start, sanitize_filename(symbol), body.get("rule") or {}, phase,
                                   bool(body.get("confirm")), body.get("free") is True)


@app.post("/api/tester/run-all")
@limiter.limit("60/minute")
async def tester_run_all(request: Request):
    """La regla en todas las monedas con velas guardadas (body: rule, phase, confirm), en un solo trabajo."""
    body = await request.json()
    phase = int(body.get("phase", 1))
    if phase not in (1, 2, 3):
        return {"success": False, "message": "Fase no válida"}
    group = body.get("group") if body.get("group") in rule_tester.GROUPS else "base"
    return await run_in_threadpool(rule_tester.start_all, body.get("rule") or {}, phase, bool(body.get("confirm")), group,
                                   body.get("free") is True)


@app.post("/api/tester/consolidated")
@limiter.limit("120/minute")
async def tester_consolidated(request: Request):
    """Informe de todas las monedas que ya corrieron esa regla exacta en la fase (body: rule, phase)."""
    body = await request.json()
    phase = int(body.get("phase", 1))
    if phase not in (1, 2, 3):
        return {"success": False, "message": "Fase no válida"}
    group = body.get("group") if body.get("group") in rule_tester.GROUPS else "base"
    return _json_response(await run_in_threadpool(rule_tester.consolidated, body.get("rule") or {}, phase, group))


# ==================== REVISIÓN DE CANDIDATOS ====================

@app.post("/api/review/start")
@limiter.limit("30/minute")
async def review_start(request: Request):
    """Abre una sesión de revisión (body: symbol, rule, days, anySymbol): la regla propone candidatos de un tramo de la fase 1."""
    body = await request.json()
    return await run_in_threadpool(candidate_review.start, sanitize_filename(str(body.get("symbol") or "")), body.get("rule") or {},
                                   body.get("days"), bool(body.get("anySymbol")))


def _review_number(value):
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None


@app.post("/api/review/decide")
@limiter.limit("240/minute")
async def review_decide(request: Request):
    """Una decisión sobre el candidato a la vista (body: session, i, action, stop, target, seconds)."""
    body = await request.json()
    index = body.get("i")
    return await run_in_threadpool(candidate_review.decide, str(body.get("session") or ""), index if isinstance(index, int) else -1,
                                   str(body.get("action") or ""), _review_number(body.get("stop")), _review_number(body.get("target")),
                                   _review_number(body.get("seconds")), bool(body.get("follow")), _review_number(body.get("entry")), _review_number(body.get("wait")))


@app.post("/api/review/end")
@limiter.limit("60/minute")
async def review_end(request: Request):
    body = await request.json()
    return await run_in_threadpool(candidate_review.end, str(body.get("session") or ""))


@app.get("/api/review/active/{symbol}")
@limiter.limit("240/minute")
async def review_active(request: Request, symbol: str):
    return await run_in_threadpool(candidate_review.active, sanitize_filename(symbol))


@app.get("/api/regime/catalog")
@limiter.limit("120/minute")
async def regime_catalog(request: Request):
    return {"success": True, "detectors": regime_detectors.catalog()}


@app.get("/api/regime/{symbol}")
@limiter.limit("120/minute")
async def regime_view(request: Request, symbol: str, tf: int = 240, detector: str = "er_box", params: str = "",
                      window: int = 48, min_run: int = 8, detect_tf: int = 0, major: int = 0,
                      major_atr: float = 8.0, major_buffer: float = 0.5, major_out: int = 1):
    """Referencia de regímenes (mira el futuro: solo para calificar) y zonas de horizontalidad de un detector, fase 1."""
    try:
        raw = json.loads(params) if params else {}
    except ValueError:
        raw = {}
    window, min_run = max(6, min(400, window)), max(1, min(100, min_run))
    return _json_response(await run_in_threadpool(regime_detectors.view, sanitize_filename(symbol), tf, detector, raw, window, min_run,
                                                          "2023-01-01", detect_tf or None, bool(major),
                                                          max(1.0, min(50.0, major_atr)), max(0.0, min(5.0, major_buffer)),
                                                          max(1, min(50, major_out))))


@app.post("/api/search/start")
@limiter.limit("30/minute")
async def search_start(request: Request):
    """Búsqueda genética de reglas en la fase 1 (body: config, o resume con el id de una búsqueda cortada)."""
    body = await request.json()
    resume = sanitize_filename(str(body["resume"])) if body.get("resume") else None
    return await run_in_threadpool(rule_search.start, body.get("config") or {}, resume)


@app.post("/api/search/stop/{search_id}")
@limiter.limit("30/minute")
async def search_stop(request: Request, search_id: str):
    return rule_search.stop(sanitize_filename(search_id))


@app.get("/api/search/list")
@limiter.limit("120/minute")
async def search_list(request: Request):
    return {"success": True, "searches": await run_in_threadpool(rule_search.history),
            "codes": list(rule_tester.CANDLE_CODES), "tfs": list(rule_search.SEARCH_TFS)}


@app.post("/api/search/kitchen-genes")
@limiter.limit("120/minute")
async def search_kitchen_genes(request: Request):
    """Desde una estrategia de la cocina (02/12): lo que la búsqueda puede variar (body: id, v, parts)."""
    body = await request.json()
    try:
        return {"success": True, **await run_in_threadpool(search_kitchen.preview, body if isinstance(body, dict) else {})}
    except (ValueError, OSError) as error:
        return {"success": False, "message": str(error)}


@app.get("/api/tester/result/{run_id}/regimes")
@limiter.limit("120/minute")
async def tester_result_regimes(request: Request, run_id: str):
    """En qué mercado de 4 horas cayó cada trade de una corrida y cómo le fue en cada uno (pestaña Régimen, 03/12)."""
    return await run_in_threadpool(rule_tester.result_regimes, sanitize_filename(run_id))


@app.post("/api/tester/rule-runs/{symbol}")
@limiter.limit("240/minute")
async def tester_rule_runs(request: Request, symbol: str):
    """La estrategia en la mesa (03/12): su última corrida en cada fase y las de sus otras versiones (body: rule)."""
    body = await request.json()
    return await run_in_threadpool(rule_tester.rule_runs, sanitize_filename(symbol), (body or {}).get("rule") or {})


@app.post("/api/search/{search_id}/save-version")
@limiter.limit("30/minute")
async def search_save_version(request: Request, search_id: str):
    """Desde una estrategia de la cocina: una candidata como estrategia nueva o, con as=version, como versión (body: key, as, label)."""
    body = await request.json()
    body = body if isinstance(body, dict) else {}
    key = str(body.get("key") or "")[:40]
    label = str(body.get("label") or "")[:14]
    return await run_in_threadpool(rule_search.save_candidate, sanitize_filename(search_id), key,
                                   body.get("as") != "version", label)


@app.get("/api/search/{search_id}")
@limiter.limit("600/minute")
async def search_summary(request: Request, search_id: str):
    found = await run_in_threadpool(rule_search.summary, sanitize_filename(search_id))
    if found is None:
        return {"success": False, "message": "No se encontró esa búsqueda"}
    return _json_response({"success": True, **found})


@app.post("/api/sweep/start")
@limiter.limit("30/minute")
async def sweep_start(request: Request):
    """Barrido de señales en la fase 1: qué elementos traen algo, sin entrada, stop ni objetivo (body: config)."""
    body = await request.json()
    return await run_in_threadpool(signal_sweep.start, body.get("config") or {})


@app.post("/api/sweep/kitchen-preview")
@limiter.limit("120/minute")
async def sweep_kitchen_preview(request: Request):
    """El barrido con la cocina (03/12): las familias del catálogo y cuántas pruebas daría lo elegido."""
    import sweep_kitchen
    body = await request.json()
    try:
        return {"success": True, **await run_in_threadpool(sweep_kitchen.preview, body if isinstance(body, dict) else {})}
    except (ValueError, OSError) as error:
        return {"success": False, "message": str(error)}


@app.get("/api/sweep/job/{job_id}")
@limiter.limit("600/minute")
async def sweep_job(request: Request, job_id: str):
    job = signal_sweep.job_status(sanitize_filename(job_id))
    return {"success": True, "job": job} if job else {"success": False, "message": "No se encontró ese barrido"}


@app.get("/api/sweep/list")
@limiter.limit("120/minute")
async def sweep_list(request: Request):
    return {"success": True, **(await run_in_threadpool(signal_sweep.history))}


@app.get("/api/sweep/{sweep_id}")
@limiter.limit("120/minute")
async def sweep_result(request: Request, sweep_id: str):
    found = await run_in_threadpool(signal_sweep.load, sanitize_filename(sweep_id))
    if found is None:
        return {"success": False, "message": "No se encontró ese barrido"}
    return _json_response({"success": True, **found})


@app.get("/api/review/report")
@limiter.limit("120/minute")
async def review_report(request: Request):
    return await run_in_threadpool(candidate_review.report)


@app.get("/api/tester/strategies")
@limiter.limit("60/minute")
async def tester_strategies(request: Request):
    """Tablero de estrategias: cada regla corrida, con su resultado por fase y por grupo de monedas."""
    return _json_response(await run_in_threadpool(strategy_board.board))


@app.post("/api/tester/strategies/note")
@limiter.limit("120/minute")
async def tester_strategy_note(request: Request):
    """Estado y nota del usuario para una estrategia (body: key, status, note)."""
    body = await request.json()
    return await run_in_threadpool(strategy_board.set_note, body.get("key"), body.get("status"), body.get("note"))


@app.get("/api/tester/job/{job_id}")
@limiter.limit("600/minute")
async def tester_job(request: Request, job_id: str):
    job = rule_tester.job_status(sanitize_filename(job_id))
    return {"success": job is not None, "job": job}


@app.get("/api/tester/result/{run_id}")
@limiter.limit("120/minute")
async def tester_result(request: Request, run_id: str):
    """Una corrida guardada: resumen, cortes y cada trade (sin sus medidas, que se piden por trade)."""
    result = await run_in_threadpool(lambda: rule_tester.public_run(rule_tester.with_leg_baseline(rule_tester.load_run(sanitize_filename(run_id)))))
    if result is None:
        return {"success": False, "message": "Corrida no encontrada"}
    return _json_response(result)


@app.get("/api/tester/result/{run_id}/trade/{number}")
@limiter.limit("600/minute")
async def tester_trade(request: Request, run_id: str, number: int):
    detail = await run_in_threadpool(rule_tester.trade_detail, sanitize_filename(run_id), number)
    return {"success": detail is not None, **(detail or {})}


@app.get("/api/tester/result/{run_id}/trade/{number}/context")
@limiter.limit("120/minute")
async def tester_trade_context(request: Request, run_id: str, number: int):
    """Lo que usó la regla alrededor del trade (líneas, elementos, filtros vela a vela y señales), para dibujarlo"""
    context = await run_in_threadpool(rule_tester.trade_context, sanitize_filename(run_id), number)
    if context is None:
        return {"success": False, "message": "No existe esa corrida o ese trade"}
    return context


@app.get("/api/tester/result/{run_id}/csv")
@limiter.limit("30/minute")
async def tester_csv(request: Request, run_id: str):
    safe = sanitize_filename(run_id)
    content = await run_in_threadpool(rule_tester.export_csv, safe)
    if content is None:
        return {"success": False, "message": "Corrida no encontrada"}
    headers = {"Content-Disposition": f'attachment; filename="probador_{safe}.csv"'}
    return Response(content="﻿" + content, media_type="text/csv; charset=utf-8", headers=headers)


@app.post("/api/tester/sensitivity/{symbol}")
@limiter.limit("30/minute")
async def tester_sensitivity(request: Request, symbol: str):
    """Solo fase 1: la regla con valores vecinos de objetivo, ventana y margen del stop."""
    body = await request.json()
    return _json_response(await run_in_threadpool(rule_tester.sensitivity, sanitize_filename(symbol), body.get("rule") or {}))


@app.post("/api/tester/frequency/{symbol}")
@limiter.limit("30/minute")
async def tester_frequency(request: Request, symbol: str):
    """Solo fase 1: cuántas veces pasa algo en las velas que siguen a la señal de una regla, sin entrada ni salida."""
    body = await request.json()
    return _json_response(await run_in_threadpool(rule_frequency.report, sanitize_filename(symbol), body.get("rule") or {},
                                                  body.get("question") or {}))


@app.get("/api/orderflow/coverage/{symbol}")
@limiter.limit("60/minute")
async def get_orderflow_coverage(request: Request, symbol: str):
    """Días disponibles en el almacén de trades para un símbolo."""
    return {"success": True, **footprint_store.coverage(sanitize_filename(symbol))}


# ==================== LIQUIDACIONES ====================

def _liquidations_body(symbol, start, end, known_until):
    """Lee y serializa en un hilo, como los footprints."""
    return json.dumps({"success": True, **liq_store.window(symbol, start, end, known_until)},
                      allow_nan=False, separators=(",", ":")).encode("utf-8")


@app.get("/api/liquidations/{symbol}")
@limiter.limit("600/minute")
async def get_liquidations(
    request: Request,
    symbol: str,
    start_timestamp: int,
    end_timestamp: int,
    known_until: Optional[int] = None
):
    """
    Liquidaciones conocidas en (start_timestamp, min(end_timestamp, known_until)], de todas las fuentes
    del símbolo, con el tramo que cubre cada una. Un día de MarginPad se conoce al cerrar: nada sale antes.
    """
    body = await run_in_threadpool(_liquidations_body, sanitize_filename(symbol), start_timestamp, end_timestamp, known_until)
    return Response(content=body, media_type="application/json")


def aggregate_footprints(footprints_1min, target_interval):
    """
    Agrega footprints de 1 minuto a intervalos mayores (5, 15, 60, 240).
    Simplificado - solo suma volúmenes y combina levels.
    """
    if not footprints_1min or len(footprints_1min) == 0:
        return []

    target_minutes = int(target_interval)
    aggregated = []

    # Agrupar por intervalos
    groups = {}
    for fp in footprints_1min:
        timestamp = fp['candle_timestamp']
        # Redondear timestamp al inicio del intervalo
        interval_start = (timestamp // (target_minutes * 60 * 1000)) * (target_minutes * 60 * 1000)

        if interval_start not in groups:
            groups[interval_start] = []
        groups[interval_start].append(fp)

    # Agregar cada grupo
    for interval_start in sorted(groups.keys()):
        group_fps = groups[interval_start]

        if len(group_fps) == 0:
            continue

        # Calcular OHLC del intervalo
        candle_open = group_fps[0].get('candle_open', group_fps[0].get('open', 0))
        candle_close = group_fps[-1].get('candle_close', group_fps[-1].get('close', 0))
        candle_high = max(fp.get('candle_high', fp.get('high', 0)) for fp in group_fps)
        candle_low = min(fp.get('candle_low', fp.get('low', 0)) for fp in group_fps)

        # Sumar volúmenes totales
        total_volume = sum(fp.get('total_volume', 0) for fp in group_fps)
        total_bid_volume = sum(fp.get('total_bid_volume', 0) for fp in group_fps)
        total_ask_volume = sum(fp.get('total_ask_volume', 0) for fp in group_fps)
        total_delta = total_ask_volume - total_bid_volume

        # Combinar levels (simplificado - usar step_size del primer footprint)
        step_size = group_fps[0].get('step_size', 0.1)

        # Crear mapa de levels combinados
        combined_levels_map = {}

        for fp in group_fps:
            levels = fp.get('levels', fp.get('price_levels', []))

            for level in levels:
                price = level.get('price', 0)
                # Redondear precio al step_size más cercano
                price_key = round(price / step_size) * step_size

                if price_key not in combined_levels_map:
                    combined_levels_map[price_key] = {
                        'price': price_key,
                        'price_min': price_key,
                        'price_max': price_key + step_size,
                        'bid_volume': 0,
                        'ask_volume': 0,
                        'total_volume': 0,
                        'delta': 0
                    }

                combined_levels_map[price_key]['bid_volume'] += level.get('bid_volume', 0)
                combined_levels_map[price_key]['ask_volume'] += level.get('ask_volume', 0)
                combined_levels_map[price_key]['total_volume'] += level.get('total_volume', 0)
                combined_levels_map[price_key]['delta'] += level.get('delta', 0)

        # Convertir a lista y ordenar por precio descendente
        combined_levels = sorted(combined_levels_map.values(), key=lambda x: x['price'], reverse=True)

        # Calcular POC (Point of Control)
        poc_price = None
        max_volume = 0
        for level in combined_levels:
            if level['total_volume'] > max_volume:
                max_volume = level['total_volume']
                poc_price = level['price']

        # Crear footprint agregado
        aggregated_fp = {
            'candle_timestamp': interval_start,
            'symbol': group_fps[0].get('symbol', ''),
            'interval': target_interval,
            'candle_open': candle_open,
            'candle_high': candle_high,
            'candle_low': candle_low,
            'candle_close': candle_close,
            'step_size': step_size,
            'levels': combined_levels,
            'num_levels': len(combined_levels),
            'total_volume': total_volume,
            'total_bid_volume': total_bid_volume,
            'total_ask_volume': total_ask_volume,
            'total_delta': total_delta,
            'delta': total_delta,
            'poc': poc_price
        }

        aggregated.append(aggregated_fp)

    return aggregated


# ==================== MAIN ====================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=9000,
        log_level="info"
    )