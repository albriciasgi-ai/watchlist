# stock_detect.py - El Swing y los sabios de Williams y SMC en las acciones, en diferido (01/12/2026,
# docs/PLAN_ACCIONES_SUITE.md, fase 6).
#
# Las mismas reglas del servidor para cripto (swing_rules.detect y wise_smc_watch.detect, las de App 1), sobre las velas
# cerradas de las acciones del nucleo al reloj de las acciones (17.5 minutos atras, stock_candles). Nunca envia nada:
# anota, como los detectores de cripto, para la central de confluencia.
#
# Las velas de las acciones no son seguidas: entre una sesion y la siguiente hay una noche o un fin de semana, y la
# ultima vela de 1 h y de 4 h de la sesion es mas corta (cierra a las 16:00 de Nueva York). Por eso, para detectar, las
# velas se numeran seguidas (cada una, una vela del marco despues de la anterior), y lo detectado vuelve a su hora real:
#   - la vela de la senal, a la suya;
#   - cuando se supo (known_at), al cierre real de la vela que la confirma (la ultima de la derecha del swing, o la
#     vela con que se conoce el evento de Williams o SMC), aunque sea al dia siguiente.
# Asi una noche no es un hueco y lo que dice la regla no cambia: la regla solo cuenta velas.
#
#   GET  /api/stocks/swing/status, /config, /log      POST /api/stocks/swing/config {enabled, interval, symbols}
#   GET  /api/stocks/wsmc/status, /config, /log       POST /api/stocks/wsmc/config  {enabled, interval, symbols}
#
# Datos en data/stocks/swing y data/stocks/wsmc: config.json, signals/AAAA-MM-DD.jsonl y detector.lock. SUITE_STOCKS=0
# lo apaga.
import asyncio
import json
import logging
import os
import re
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

import swing_rules
import wise_smc_watch

logger = logging.getLogger("suite.stocks")

LOG_MEMORY = 3000
MAX_PARALLEL = 4
EVERY_S = 30                 # cada cuanto se mira (las velas cierran en el reloj de las acciones)
KINDS = {
    "swing": {"name": "Swing", "intervals": {"1": "1m", "5": "5m", "15": "15m", "60": "1h", "240": "4h"}, "interval": "15",
              "days": {"1": 3, "5": 10, "15": 20, "60": 60, "240": 200}},
    "wsmc": {"name": "Sabios de Williams y SMC", "intervals": {"15": "15m", "60": "1h", "240": "4h"}, "interval": "60",
             "days": {"15": 40, "60": 120, "240": 400}},
}
STEP_MS = {"1": 60_000, "5": 300_000, "15": 900_000, "60": 3_600_000, "240": 14_400_000}


def _env_off() -> bool:
    return os.environ.get("SUITE_STOCKS", "1") == "0"


def _day(ms) -> str:
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d")


def _retimed(rows: list, step: int) -> list:
    """Las velas numeradas seguidas: la misma vela, con su hora en base + i pasos."""
    base = rows[0]["timestamp"]
    return [dict(r, timestamp=base + i * step) for i, r in enumerate(rows)]


def detect_swing(rows: list, interval: str, rules: dict, symbol: str, end_of) -> list:
    """Los swings de las velas cerradas, con su hora real y cuando se supieron (el cierre real de la que los confirma)."""
    step = STEP_MS[interval]
    if len(rows) < rules["swingBars"] * 2 + 1:
        return []
    out = []
    for s in swing_rules.detect(_retimed(rows, step), rules, symbol, None, []):
        k = s["candleIndex"] + rules["swingBars"]
        if k >= len(rows):
            continue
        real = rows[s["candleIndex"]]["timestamp"]
        out.append({"type": s["type"], "direction": s["direction"], "price": s["price"], "timestamp": real,
                    "known_at": end_of(rows[k]["timestamp"], interval), "volume_z": round(float(s["volumeZScore"]), 4),
                    "swing_bars": rules["swingBars"]})
    return out


def detect_wsmc(rows: list, interval: str, cfg: dict, end_of) -> list:
    """Los eventos de Williams y SMC, con la hora real de su vela y el cierre real de la vela con que se conocen."""
    step = STEP_MS[interval]
    syn = _retimed(rows, step)
    base = syn[0]["timestamp"] if syn else 0
    out = []
    for e in wise_smc_watch.detect(syn, interval, cfg):
        i = (e["t"] - base) // step
        k = (e["known_at"] - base) // step - 1          # la vela que cierra cuando se sabe
        if not (0 <= i < len(rows) and 0 <= k < len(rows)):
            continue
        real = dict(e, t=rows[i]["timestamp"], known_at=end_of(rows[k]["timestamp"], interval))
        real.pop("known", None)
        real["text"] = wise_smc_watch.describe(e)
        out.append(real)
    return out


class StockDetector:
    """Un detector (swing o wsmc) sobre las acciones: configuracion, vuelta cada 30 s, registro y estado."""

    def __init__(self, kind: str, folder: Path, symbols_source, rows, clock, end_of, now=None):
        if kind not in KINDS:
            raise ValueError("detector desconocido")
        self.kind = kind
        self.meta = KINDS[kind]
        self.folder = Path(folder)
        self._symbols_source = symbols_source       # las acciones que puede vigilar (el nucleo)
        self._rows = rows                           # async (accion, marco, dias) -> velas cerradas al reloj
        self._clock = clock
        self._end_of = end_of                       # (inicio de la vela, marco) -> su cierre real
        self._now = now or (lambda: int(time.time() * 1000))
        self.config_error = None
        self.config = self._load_config()
        self.started_ms = self._clock()
        self._state = {}
        self._recent = deque(maxlen=LOG_MEMORY)
        self._keys = set()
        self._day_counts = {}
        self._lock_fh = None
        self._task = None
        self.other_process = False
        self.round = None
        self._load_recent()

    # --- configuracion ---
    def _defaults(self) -> dict:
        cfg = {"enabled": True, "interval": self.meta["interval"], "symbols": "all"}
        if self.kind == "swing":
            cfg["rules"] = json.loads(json.dumps(swing_rules.DEFAULT_RULES))
        else:
            d = wise_smc_watch.DEFAULT_CONFIG
            cfg.update(codes=list(d["codes"]), wise=dict(d["wise"]), smc=dict(d["smc"]))
        return cfg

    def _load_config(self) -> dict:
        cfg = self._defaults()
        path = self.folder / "config.json"
        if path.exists():
            try:
                saved = json.loads(path.read_text(encoding="utf-8"))
                cfg = self.clean(saved, cfg)
            except (ValueError, OSError) as e:
                self.config_error = f"config.json ilegible: {e}"[:200]
                cfg["enabled"] = False
        return cfg

    def clean(self, body: dict, current: dict) -> dict:
        if not isinstance(body, dict):
            raise ValueError("la configuracion debe ser un objeto")
        out = json.loads(json.dumps(current))
        if "enabled" in body:
            if not isinstance(body["enabled"], bool):
                raise ValueError("enabled es true o false")
            out["enabled"] = body["enabled"]
        if "interval" in body:
            if str(body["interval"]) not in self.meta["intervals"]:
                raise ValueError(f"el marco es uno de {', '.join(self.meta['intervals'].values())}")
            out["interval"] = str(body["interval"])
        if "symbols" in body:
            symbols = body["symbols"]
            if symbols != "all":
                allowed = set(self._symbols_source())
                if not isinstance(symbols, list) or not symbols or any(s not in allowed for s in symbols):
                    raise ValueError('symbols es "all" o una lista de acciones del nucleo')
                symbols = list(dict.fromkeys(symbols))
            out["symbols"] = symbols
        return out

    def set_config(self, body: dict) -> dict:
        self.config = self.clean(body, self.config)
        self.config_error = None
        path = self.folder / "config.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.config, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, path)
        return self.config

    def symbols(self) -> list:
        allowed = list(self._symbols_source())
        chosen = self.config["symbols"]
        return allowed if chosen == "all" else [s for s in chosen if s in allowed]

    # --- candado: un solo proceso por carpeta ---
    def _take_lock(self) -> bool:
        if self._lock_fh is not None:
            return True
        path = self.folder / "detector.lock"
        path.parent.mkdir(parents=True, exist_ok=True)
        fh = open(path, "a+b")
        try:
            fh.seek(0)
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            fh.close()
            return False
        self._lock_fh = fh
        self._load_recent()
        return True

    def _release_lock(self):
        if self._lock_fh is not None:
            try:
                if os.name == "nt":
                    import msvcrt
                    self._lock_fh.seek(0)
                    msvcrt.locking(self._lock_fh.fileno(), msvcrt.LK_UNLCK, 1)
            except OSError:
                pass
            self._lock_fh.close()
            self._lock_fh = None

    # --- vuelta ---
    async def start(self):
        if _env_off() or self._task is not None:
            return
        self.other_process = not self._take_lock()
        self._task = asyncio.create_task(self._run())

    async def stop(self):
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except (asyncio.CancelledError, Exception):
                pass
            self._task = None
        self._release_lock()

    async def _run(self):
        while True:
            try:
                if not self._take_lock():
                    self.other_process = True
                elif self.config["enabled"]:
                    self.other_process = False
                    await self.check_all()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logger.error(f"[ACCIONES {self.kind}] vuelta fallida: {e}")
            await asyncio.sleep(EVERY_S)

    async def check_all(self):
        began = time.time()
        gate = asyncio.Semaphore(MAX_PARALLEL)
        symbols = self.symbols()

        async def one(symbol):
            async with gate:
                await self.check_symbol(symbol)

        await asyncio.gather(*(one(s) for s in symbols), return_exceptions=True)
        self.round = {"at": self._now(), "clock": self._clock(), "seconds": round(time.time() - began, 2), "symbols": len(symbols)}

    async def check_symbol(self, symbol: str):
        """Detecta en las velas cerradas al reloj y anota lo que se supo desde la revision anterior."""
        cfg = self.config
        interval = cfg["interval"]
        clock = self._clock()
        st = self._state.get((symbol, interval))
        if st is None:
            # Lo anterior a vigilar no cuenta: solo lo que se sabe desde que arranco (o desde que se agrego)
            st = {"cut": max(self.started_ms, clock) if self.round else self.started_ms, "checks": 0, "signals": 0,
                  "errors": 0, "error": None, "last_check": None, "last_close": None, "last_signal": None}
            self._state[(symbol, interval)] = st
        try:
            rows = await self._rows(symbol, interval, self.meta["days"][interval])
            if not rows:
                raise RuntimeError("sin velas cerradas de la accion")
            newest = self._end_of(rows[-1]["timestamp"], interval)
            if newest > st["cut"]:
                if self.kind == "swing":
                    found = await run_in_threadpool(detect_swing, rows, interval, cfg["rules"], symbol, self._end_of)
                else:
                    found = await run_in_threadpool(detect_wsmc, rows, interval, cfg, self._end_of)
                for e in found:
                    if st["cut"] < e["known_at"] <= newest:
                        self._record(symbol, interval, e, st, clock)
                st["cut"] = newest
                st["last_close"] = newest
            st["checks"] += 1
            st["last_check"] = clock
            st["error"] = None
        except Exception as e:
            st["errors"] += 1
            st["error"] = f"{type(e).__name__}: {e}"[:200]
            logger.warning(f"[ACCIONES {self.kind}] {symbol} {interval}: {st['error']}")

    # --- registro ---
    def _key(self, symbol, interval, e) -> str:
        if self.kind == "swing":
            return f"{symbol}|{interval}|{e['type']}|{e['timestamp']}"
        return f"{symbol}|{interval}|{e['code']}|{e['dir']}|{e['t']}|{(e.get('info') or {}).get('scope', '')}"

    def _day_file(self, ms: int) -> Path:
        return self.folder / "signals" / f"{_day(ms)}.jsonl"

    def _record(self, symbol, interval, e, st, clock):
        key = self._key(symbol, interval, e)
        if key in self._keys:
            return
        if self.kind == "swing":
            entry = {"symbol": symbol, "interval": interval, "type": e["type"], "direction": e["direction"],
                     "price": e["price"], "timestamp": e["timestamp"], "volume_z": e["volume_z"], "swing_bars": e["swing_bars"],
                     "gap": False}
        else:
            entry = {"symbol": symbol, "interval": interval, "code": e["code"], "name": wise_smc_watch.NAMES[e["code"]],
                     "dir": e["dir"], "t": e["t"], "lo": e["lo"], "hi": e["hi"], "info": e.get("info") or {}, "text": e["text"]}
        entry.update(known_at=e["known_at"], detected_at=clock, delay_ms=clock - e["known_at"], market="stocks")
        path = self._day_file(e["known_at"])
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry, separators=(",", ":"), ensure_ascii=False) + "\n")
        self._keys.add(key)
        self._recent.append(entry)
        self._day_counts[path.stem] = self._day_counts.get(path.stem, 0) + 1
        st["signals"] += 1
        st["last_signal"] = entry

    def _load_recent(self):
        folder = self.folder / "signals"
        files = sorted(folder.glob("*.jsonl"))[-3:] if folder.exists() else []
        entries = []
        for path in files:
            for line in path.read_text(encoding="utf-8").splitlines():
                try:
                    entries.append(json.loads(line))
                except ValueError:
                    continue
        entries.sort(key=lambda x: x.get("known_at") or 0)
        self._recent = deque(entries[-LOG_MEMORY:], maxlen=LOG_MEMORY)
        self._day_counts = {}
        for x in entries:
            day = _day(x.get("known_at") or 0)
            self._day_counts[day] = self._day_counts.get(day, 0) + 1
            try:
                self._keys.add(self._key(x.get("symbol"), x.get("interval"), x))
            except KeyError:
                continue

    def log(self, symbol: str = None, limit: int = 200, day: str = None) -> list:
        if day:
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
                raise ValueError("day es AAAA-MM-DD")
            path = self.folder / "signals" / f"{day}.jsonl"
            entries = []
            if path.exists():
                for line in path.read_text(encoding="utf-8").splitlines():
                    try:
                        entries.append(json.loads(line))
                    except ValueError:
                        continue
        else:
            entries = list(self._recent)
        if symbol:
            entries = [x for x in entries if x.get("symbol") == symbol]
        entries.sort(key=lambda x: x.get("known_at") or 0, reverse=True)
        return entries[:max(1, min(int(limit), 5000))]

    def status(self) -> dict:
        cfg = self.config
        symbols = self.symbols()
        today = _day(self._clock())
        by_symbol = {}
        for symbol in symbols:
            st = self._state.get((symbol, cfg["interval"])) or {}
            by_symbol[symbol] = {"last_check": st.get("last_check"), "last_close": st.get("last_close"),
                                 "signals": st.get("signals", 0), "errors": st.get("errors", 0), "error": st.get("error")}
        out = {"success": True, "sends": False, "market": "stocks", "enabled": cfg["enabled"], "env_off": _env_off(),
               "detecting": bool(self._task is not None and self._lock_fh is not None and cfg["enabled"]),
               "other_process": self.other_process, "interval": cfg["interval"],
               "intervalName": self.meta["intervals"][cfg["interval"]], "symbols": symbols, "allSymbols": cfg["symbols"] == "all",
               "started_at": self.started_ms, "since": self.started_ms, "round": self.round, "clock": self._clock(),
               "today": self._day_counts.get(today, 0), "config_error": self.config_error, "by_symbol": by_symbol}
        if self.kind == "wsmc":
            out.update(codes=cfg["codes"], names=wise_smc_watch.NAMES)
        return out


def make_router(detector: StockDetector) -> APIRouter:
    router = APIRouter()
    base = f"/api/stocks/{detector.kind}"

    @router.get(f"{base}/status")
    async def status():
        return detector.status()

    @router.get(f"{base}/config")
    async def config():
        return {"success": True, "config": detector.config, "intervals": detector.meta["intervals"], "sends": False}

    @router.post(f"{base}/config")
    async def set_config(request: Request):
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(400, "el cuerpo debe ser JSON")
        try:
            return {"success": True, "config": detector.set_config(body)}
        except ValueError as e:
            raise HTTPException(400, str(e))

    @router.get(f"{base}/log")
    async def log(symbol: str = None, limit: int = 200, day: str = None):
        if symbol is not None and symbol not in detector._symbols_source():
            raise HTTPException(400, "accion invalida")
        try:
            entries = detector.log(symbol, limit, day)
        except ValueError as e:
            raise HTTPException(400, str(e))
        return {"success": True, "signals": entries, "count": len(entries), "sends": False}

    return router
