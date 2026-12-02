# stocks.py - Las acciones de EE. UU. en la suite (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 1): el registro de
# acciones, el calendario de la bolsa de Nueva York y las carpetas de sus datos.
#
# Decidido por el usuario el 30/11: plan gratis de Alpaca y todo simulado. Las acciones van en diferido, con el SIP
# completo unos 17 minutos atrás (el plan gratis no deja pedir los últimos 15). Dos grupos:
#   - el núcleo: order flow completo (trades y quotes minuto a minuto, con Lee-Ready), 20 de fábrica;
#   - las demás («velas»): velas de 1 minuto en el día, y su almacén se arma cada noche con la regla del tick.
#
# Datos de mercado en OrderFlowData/alpaca (fuera de git):
#   tape/<ACC>/<año>/<ACC>_<día>.tape         la cinta de un día UTC cerrado (alpaca_tape.py de App 1, formato OFS1)
#   store/ y flow/                            el almacén y el flujo de la sesión regular (alpaca_store.py de App 1)
#   live/tape/<ACC>/<año>/<ACC>_<día>.rec     la cinta del día en curso, minuto a minuto; .json, su estado
#   live/store/ y live/flow/                  el almacén y el flujo del día en curso (los lee footprint_store con live)
#   live/bars/<año>/<día>.jsonl               las velas de 1 minuto del día, de todas las acciones del registro
# Estado de la suite en data/stocks: registry.json, calendar.json, feed.json y history.json.
import functools
import json
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Optional

SYMBOL_RE = re.compile(r"^[A-Z]{1,5}([.][A-Z]{1,2})?$")      # AAPL, BRK.B
# El núcleo decidido el 01/12 (docs/PLAN_ACCIONES_SUITE.md, decisión 5): de las 40 mayores por capitalización, las 20 con
# la mejor suma de su puesto por capitalización y por rendimiento de 3 años
NUCLEO_DEFAULT = ["NVDA", "AVGO", "MU", "AMD", "LLY", "WMT", "GOOGL", "PLTR", "AAPL", "JPM", "GE", "META", "ABBV", "AMZN",
                  "JNJ", "TSLA", "PANW", "MSFT", "CSCO", "COST"]
MAX_NUCLEO = 99
MAX_STOCKS = 400
DAY_MS = 86_400_000
MINUTE_MS = 60_000
CALENDAR_REFRESH_S = 12 * 3600
CALENDAR_BACK_DAYS = 400
CALENDAR_AHEAD_DAYS = 60


def _write_json(path: Path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def _read_json(path: Path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def clean_symbols(values) -> list:
    out = []
    for v in values or []:
        s = str(v).strip().upper()
        if SYMBOL_RE.match(s) and s not in out:
            out.append(s)
    return out


# ---------- carpetas ----------
class StockPaths:
    """Las carpetas de las acciones en OrderFlowData/alpaca."""

    def __init__(self, root: Path):
        self.root = Path(root)

    def _p(self, kind: str, symbol: str, day: str, ext: str) -> Path:
        return self.root / kind / symbol / day[:4] / f"{symbol}_{day}.{ext}"

    def tape(self, symbol, day):
        return self._p("tape", symbol, day, "tape")

    def store(self, symbol, day):
        return self._p("store", symbol, day, "npz")

    def flow(self, symbol, day):
        return self._p("flow", symbol, day, "npz")

    def live_rec(self, symbol, day):
        return self._p("live/tape", symbol, day, "rec")

    def live_state(self, symbol, day):
        return self._p("live/tape", symbol, day, "json")

    def live_store(self, symbol, day):
        return self._p("live/store", symbol, day, "npz")

    def live_flow(self, symbol, day):
        return self._p("live/flow", symbol, day, "npz")

    def live_bars(self, day):
        return self.root / "live" / "bars" / day[:4] / f"{day}.jsonl"

    def official_days(self, symbol) -> list:
        return sorted(p.stem.rsplit("_", 1)[1] for p in (self.root / "store" / symbol).glob("*/*.npz"))

    def live_days(self, symbol) -> list:
        return sorted(p.stem.rsplit("_", 1)[1] for p in (self.root / "live" / "tape" / symbol).glob("*/*.rec"))


# ---------- registro ----------
class StockRegistry:
    """data/stocks/registry.json: {"nucleo": [...], "velas": [...]}. Sin archivo, el núcleo de fábrica y las demás
    acciones que App 1 tiene en sus velas (OrderFlowData/alpaca/candles)."""

    def __init__(self, data_dir, candles_dir: Optional[Path] = None):
        self.path = Path(data_dir) / "stocks" / "registry.json"
        self.candles_dir = Path(candles_dir) if candles_dir else None

    def _app1_stocks(self) -> list:
        if not self.candles_dir or not self.candles_dir.is_dir():
            return []
        return sorted(p.name.split(".")[0] for p in self.candles_dir.glob("*.json.gz"))

    def load(self) -> dict:
        data = _read_json(self.path)
        if isinstance(data, dict) and isinstance(data.get("nucleo"), list):
            nucleo = clean_symbols(data.get("nucleo"))[:MAX_NUCLEO]
            velas = [s for s in clean_symbols(data.get("velas")) if s not in nucleo]
            return {"nucleo": nucleo, "velas": velas[:MAX_STOCKS], "saved": True}
        nucleo = list(NUCLEO_DEFAULT)
        velas = [s for s in self._app1_stocks() if s not in nucleo]
        return {"nucleo": nucleo, "velas": velas, "saved": False}

    def save(self, nucleo, velas) -> dict:
        nucleo = clean_symbols(nucleo)[:MAX_NUCLEO]
        velas = [s for s in clean_symbols(velas) if s not in nucleo][:MAX_STOCKS]
        _write_json(self.path, {"version": 1, "nucleo": nucleo, "velas": velas, "updated": int(time.time() * 1000)})
        return self.load()

    def nucleo(self) -> list:
        return self.load()["nucleo"]

    def all(self) -> list:
        d = self.load()
        return d["nucleo"] + d["velas"]


# ---------- calendario ----------
def _hhmm(s: str) -> int:
    """'09:30' o '0930' -> minutos del día."""
    s = str(s or "").replace(":", "")
    return int(s[:2]) * 60 + int(s[2:4])


@functools.lru_cache(maxsize=65536)
def et_to_utc_ms(day: str, minutes: int, ny_offset) -> int:
    """Hora de Nueva York de un día (minutos desde la medianoche) -> milisegundos UTC, con el horario de verano.
    Guardada (01/12): las velas de cada acción la piden una y otra vez con los mismos días."""
    base = int(datetime.fromisoformat(day).replace(tzinfo=timezone.utc).timestamp() * 1000) + minutes * MINUTE_MS
    off = int(ny_offset([base + 5 * 3_600_000])[0])          # -4 h o -5 h; las sesiones nunca caen en el cambio
    return base - off


class MarketCalendar:
    """Días y horarios de la bolsa de Nueva York, del calendario de Alpaca (feriados y cierres a la 13:00).

    fetch(start, end) -> lista de {"date", "open", "close", "session_open", "session_close"} (la ruta /v2/calendar).
    Se guarda en data/stocks/calendar.json y se pide otra vez cada 12 horas. Sin calendario (sin red la primera vez),
    los días hábiles de 09:30 a 16:00, sin feriados, y lo dice."""

    def __init__(self, data_dir, fetch: Optional[Callable] = None, ny_offset=None, now=None):
        self.path = Path(data_dir) / "stocks" / "calendar.json"
        self._fetch = fetch
        self._ny_offset = ny_offset
        self._now = now or (lambda: int(time.time() * 1000))
        self._days = {}
        self.range = ("", "")
        self.fetched_at = 0
        self.error = ""
        # Los años viejos que se piden aparte (02/12, la historia del probador): calendar_extra.json, con sus tramos
        self.extra_path = self.path.with_name("calendar_extra.json")
        self._extra, self.extra_ranges = {}, []
        extra = _read_json(self.extra_path)
        if isinstance(extra, dict):
            self._extra = {d["date"]: d for d in extra.get("days") or [] if isinstance(d, dict) and d.get("date")}
            self.extra_ranges = [tuple(r) for r in extra.get("ranges") or [] if isinstance(r, list) and len(r) == 2]
        data = _read_json(self.path)
        if isinstance(data, dict):
            self._days = {d["date"]: d for d in data.get("days") or [] if isinstance(d, dict) and d.get("date")}
            self.fetched_at = int(data.get("fetched_at") or 0)
            rng = data.get("range") or []
            if len(rng) == 2:
                self.range = (rng[0], rng[1])

    def _today(self) -> date:
        return datetime.fromtimestamp(self._now() / 1000, tz=timezone.utc).date()

    async def refresh(self, force=False) -> bool:
        if self._fetch is None:
            return False
        if not force and self._days and self._now() - self.fetched_at < CALENDAR_REFRESH_S * 1000:
            return True
        today = self._today()
        start = (today - timedelta(days=CALENDAR_BACK_DAYS)).isoformat()
        end = (today + timedelta(days=CALENDAR_AHEAD_DAYS)).isoformat()
        try:
            rows = await self._fetch(start, end)
        except Exception as e:
            self.error = f"sin calendario de Alpaca: {e}"
            return False
        days = {}
        for r in rows or []:
            try:
                days[r["date"]] = {"date": r["date"], "open": _hhmm(r["open"]), "close": _hhmm(r["close"]),
                                   "pre": _hhmm(r.get("session_open") or "0400"),
                                   "post": _hhmm(r.get("session_close") or "2000")}
            except Exception:
                continue
        if not days:
            self.error = "el calendario de Alpaca llegó vacío"
            return False
        self._days, self.fetched_at, self.error, self.range = days, self._now(), "", (start, end)
        _write_json(self.path, {"fetched_at": self.fetched_at, "range": [start, end], "days": list(days.values())})
        return True

    def covers(self, start: str, end: str) -> bool:
        """Si el calendario de Alpaca (el de siempre o el de años viejos) cubre de start a end."""
        spans = ([self.range] if self._days and self.range[0] else []) + list(self.extra_ranges)
        return any(a <= start and end <= b for a, b in spans)

    async def extend(self, start: str, end: str) -> bool:
        """Pide a Alpaca el calendario de start a end (años viejos, para la historia del probador) y lo guarda aparte:
        el de siempre se pide otra vez cada 12 horas y no lo pisa. Sin red, esos días quedan como días hábiles."""
        if self.covers(start, end):
            return True
        if self._fetch is None:
            return False
        try:
            rows = await self._fetch(start, end)
        except Exception as e:
            self.error = f"sin calendario de Alpaca de {start} a {end}: {e}"
            return False
        got = 0
        for r in rows or []:
            try:
                self._extra[r["date"]] = {"date": r["date"], "open": _hhmm(r["open"]), "close": _hhmm(r["close"]),
                                          "pre": _hhmm(r.get("session_open") or "0400"),
                                          "post": _hhmm(r.get("session_close") or "2000")}
                got += 1
            except Exception:
                continue
        if not got:
            return False
        self.extra_ranges.append((start, end))
        _write_json(self.extra_path, {"ranges": [list(r) for r in self.extra_ranges], "days": list(self._extra.values())})
        return True

    def known(self) -> bool:
        return bool(self._days)

    def day(self, day: str) -> Optional[dict]:
        """El día de bolsa (con sus minutos de Nueva York) o None si no hay bolsa. Fuera de lo que trajo el calendario
        (más de 400 días atrás), los días hábiles de 09:30 a 16:00."""
        if self._days and (not self.range[0] or self.range[0] <= day <= self.range[1]):
            return self._days.get(day)
        if any(a <= day <= b for a, b in self.extra_ranges):
            return self._extra.get(day)
        d = date.fromisoformat(day)
        if d.weekday() >= 5:
            return None
        return {"date": day, "open": 570, "close": 960, "pre": 240, "post": 1200, "assumed": True}

    def bounds(self, day: str) -> Optional[dict]:
        """pre, open, close y post de un día de bolsa, en milisegundos UTC."""
        d = self.day(day)
        if d is None:
            return None
        return {k: et_to_utc_ms(day, d[k], self._ny_offset) for k in ("pre", "open", "close", "post")} | {
            "half": d["close"] < 960, "assumed": bool(d.get("assumed"))}

    def next_day(self, day: str, step=1, limit=15) -> Optional[str]:
        d = date.fromisoformat(day)
        for _ in range(limit):
            d += timedelta(days=step)
            if self.day(d.isoformat()) is not None:
                return d.isoformat()
        return None

    def trading_days(self, end_day: str, count: int) -> list:
        """Los últimos count días de bolsa hasta end_day (incluido), del más nuevo al más viejo."""
        out = []
        d = date.fromisoformat(end_day)
        for _ in range(count * 3 + 15):
            if self.day(d.isoformat()) is not None:
                out.append(d.isoformat())
                if len(out) >= count:
                    break
            d -= timedelta(days=1)
        return out

    def session_of(self, t_ms: int) -> Optional[dict]:
        """El día de bolsa (de Nueva York) cuya franja de 04:00 a 20:00 contiene ese instante, con sus límites."""
        for delta in (0, -1, 1):
            day = (datetime.fromtimestamp(t_ms / 1000, tz=timezone.utc).date() + timedelta(days=delta)).isoformat()
            b = self.bounds(day)
            if b and b["pre"] <= t_ms < b["post"]:
                return {"day": day, **b}
        return None

    def next_session_start(self, t_ms: int) -> Optional[dict]:
        """La próxima franja de 04:00 a 20:00 que empieza después de t_ms (o la que la contiene)."""
        cur = self.session_of(t_ms)
        if cur:
            return cur
        day = datetime.fromtimestamp(t_ms / 1000, tz=timezone.utc).date()
        for delta in range(-1, 16):
            d = (day + timedelta(days=delta)).isoformat()
            b = self.bounds(d)
            if b and b["pre"] > t_ms:
                return {"day": d, **b}
        return None

    def status(self) -> dict:
        today = datetime.fromtimestamp(self._now() / 1000, tz=timezone.utc).date().isoformat()
        return {"known": self.known(), "fetched_at": self.fetched_at, "error": self.error,
                "today": self.day(today), "next": self.next_day(today)}
