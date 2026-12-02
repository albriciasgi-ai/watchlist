# stock_assets.py - Las acciones en el módulo «Activos» (02/12/2026, docs/PLAN_ACCIONES_SUITE.md, «Monedas» pasa a
# «Activos»): por acción, su grupo (núcleo con order flow completo, o las demás con sus velas), cómo se arma su lado del
# agresor (Lee-Ready con el NBBO en el núcleo, la regla del tick en las demás), los días de historia que tiene, lo que
# ocupa en OrderFlowData/alpaca y lo que espera en la cola de la historia. Solo lee el disco; la lista se guarda 60 s.
#
#   GET  /api/stocks/assets             la tabla
#   POST /api/stocks/assets/{ACC}       {"group": "nucleo"|"velas"}: pasarla al núcleo o sacarla (con la palabra
#                                       CAMBIAR_NUCLEO): cambia lo que baja el minuto a minuto
# Cada fila dice además sus días en cada fase del probador de App 1 y lo del periodo largo (POST /api/stocks/history/range).
# Nunca envía nada a Alpaca ni al bot.
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

from stocks import MAX_NUCLEO, SYMBOL_RE

CACHE_S = 60
PHASE_CUTS = ("2024-01-01", "2025-07-01")   # Los cortes de las fases del probador de App 1 (rule_tester.CUTS)
CONFIRM = "CAMBIAR_NUCLEO"


def _walk(folder: Path):
    """(días, bytes) de una carpeta <kind>/<ACC>: los archivos de cada año."""
    days, size = [], 0
    if folder.is_dir():
        for p in folder.glob("*/*"):
            if p.is_file():
                size += p.stat().st_size
                stem = p.stem
                if "_" in stem:
                    days.append(stem.rsplit("_", 1)[1])
    return sorted(set(days)), size


class StockAssets:
    def __init__(self, registry, history, root: Path, now=None):
        self.registry = registry
        self.history = history
        self.root = Path(root)
        self._now = now or time.time
        self._cache = None
        self._at = 0.0

    def _row(self, symbol: str, group: str, pending: dict, ranges: dict) -> dict:
        r = self.root
        tape_days, tape_b = _walk(r / "tape" / symbol)
        store_days, store_b = _walk(r / "store" / symbol)
        _, flow_b = _walk(r / "flow" / symbol)
        live_days, live_b = _walk(r / "live" / "tape" / symbol)
        _, live_store_b = _walk(r / "live" / "store" / symbol)
        _, live_flow_b = _walk(r / "live" / "flow" / symbol)
        candles = r / "candles" / f"{symbol}.json.gz"
        candles_b = candles.stat().st_size if candles.is_file() else 0
        days = sorted(set(store_days) | set(tape_days))
        mb = lambda b: round(b / 1048576, 1)
        return {
            "symbol": symbol, "group": group,
            "side_rule": "lee_ready" if group == "nucleo" else "tick",
            "days": len(store_days), "with_tape": len(tape_days), "first": days[0] if days else None,
            "last": days[-1] if days else None, "live_days": len(live_days),
            "candles": candles_b > 0,
            "mb": {"official": mb(tape_b + store_b + flow_b), "live": mb(live_b + live_store_b + live_flow_b),
                   "candles": mb(candles_b), "total": mb(tape_b + store_b + flow_b + live_b + live_store_b
                                                         + live_flow_b + candles_b)},
            "pending": pending.get(symbol, 0),
            # Los días de su almacén en cada fase del probador de App 1 (cortes 2024-01-01 y 2025-07-01): el order flow
            # de una acción corre solo en ellos (02/12)
            "phases": [sum(1 for d in store_days if d < PHASE_CUTS[0]),
                       sum(1 for d in store_days if PHASE_CUTS[0] <= d < PHASE_CUTS[1]),
                       sum(1 for d in store_days if d >= PHASE_CUTS[1])],
            "range": ranges.get(symbol),
        }

    def table(self, force=False) -> dict:
        if not force and self._cache and self._now() - self._at < CACHE_S:
            return self._cache
        reg = self.registry.load()
        pending = {}
        for j in getattr(self.history, "jobs", []) or []:
            if j.get("state") in ("pending", "running"):
                pending[j["symbol"]] = pending.get(j["symbol"], 0) + 1
        ranges = self.history.range_status() if hasattr(self.history, "range_status") else {}
        rows = [self._row(s, "nucleo", pending, ranges) for s in reg["nucleo"]]
        rows += [self._row(s, "velas", pending, ranges) for s in reg["velas"]]
        total = round(sum(x["mb"]["total"] for x in rows), 1)
        self._cache = {"rows": rows, "nucleo_max": MAX_NUCLEO, "total_mb": total, "measured": int(self._now() * 1000)}
        self._at = self._now()
        return self._cache

    def set_group(self, symbol: str, group: str) -> dict:
        reg = self.registry.load()
        nucleo = [s for s in reg["nucleo"] if s != symbol]
        velas = [s for s in reg["velas"] if s != symbol]
        if symbol not in reg["nucleo"] and symbol not in reg["velas"]:
            raise HTTPException(404, f"{symbol} no está en el registro de acciones")
        if group == "nucleo":
            if symbol not in reg["nucleo"] and len(reg["nucleo"]) >= MAX_NUCLEO:
                raise HTTPException(400, f"el núcleo ya tiene {MAX_NUCLEO} acciones: saca una antes")
            nucleo = reg["nucleo"] if symbol in reg["nucleo"] else reg["nucleo"] + [symbol]
        else:
            if len(nucleo) == 0:
                raise HTTPException(400, "el núcleo necesita al menos una acción")
            velas = [symbol] + velas
        out = self.registry.save(nucleo, velas)
        self._cache = None
        return out


def make_router(assets: StockAssets) -> APIRouter:
    router = APIRouter()

    @router.get("/api/stocks/assets")
    async def stock_assets(force: bool = False):
        import asyncio
        return {"success": True, **(await asyncio.to_thread(assets.table, force))}

    @router.post("/api/stocks/assets/{symbol}")
    async def stock_assets_group(symbol: str, request: Request):
        s = str(symbol or "").strip().upper()
        if not SYMBOL_RE.match(s):
            raise HTTPException(400, "símbolo no válido")
        body = await request.json()
        if not isinstance(body, dict) or body.get("group") not in ("nucleo", "velas"):
            raise HTTPException(400, 'group debe ser "nucleo" o "velas"')
        if body.get("confirm") != CONFIRM:
            raise HTTPException(400, f"falta la confirmación {CONFIRM}")
        reg = assets.set_group(s, body["group"])
        return {"success": True, "registry": reg}

    return router
