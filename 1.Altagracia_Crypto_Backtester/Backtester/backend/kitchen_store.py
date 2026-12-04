# kitchen_store.py - Las estrategias de la cocina, en disco (28/11/2026).
#
# Hasta hoy vivían en el navegador de App 1 (`kitchen_strategies_v1`). Para que la suite las vigile en vivo tienen que
# estar donde las lean los dos: una carpeta común junto a los demás datos (OrderFlowData/strategies), fuera del
# repositorio. ORDERFLOW_STRATEGIES la cambia (las pruebas y las copias aisladas usan una temporal).
#
# La forma es la del navegador: {"list": [{id, name, symbol, tf, seen?, versions: [{v, at, doc, settings?}]}]}. Una
# versión guardada no cambia: una estrategia armada en la suite apunta a una versión exacta. Guardar otra vez una
# estrategia suma las versiones nuevas a las que ya había. Desde el 29/11 cada versión lleva los ajustes que lee
# (`settings`) y la estrategia, las fases que tocó al cocinarse (`seen`).
#
#   GET    /api/kitchen/strategies              todas
#   PUT    /api/kitchen/strategies/{id}         guarda una (suma sus versiones nuevas)
#   DELETE /api/kitchen/strategies/{id}         la quita
#   POST   /api/kitchen/strategies/import       {"list": [...]}: suma las que no estaban (la mudanza desde el navegador)
#
# La suite importa este módulo sin copiarlo y monta las mismas rutas.
import json
import os

import of_paths  # noqa: E402  (ORDERFLOW_DATA en un solo lugar)
import re
import threading
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

MAX_STRATEGIES = 300
MAX_VERSIONS = 40          # Las del navegador (kitchenDoc.js)
MAX_DOC_BYTES = 200_000
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")
SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,24}$")
TFS = ("1m", "5m", "15m", "1h", "4h")
_lock = threading.RLock()


def folder() -> Path:
    return Path(os.environ.get("ORDERFLOW_STRATEGIES", of_paths.data("strategies")))


def _path() -> Path:
    return folder() / "strategies.json"


def _write_atomic(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(text)
        fh.flush()
        os.fsync(fh.fileno())
    os.replace(tmp, path)


MAX_SETTINGS_BYTES = 20_000
PHASES = (1, 2, 3)


def clean_version(raw):
    """Una versión: {v, at, doc} y, desde el 29/11, `settings`: los ajustes de los indicadores que lee la estrategia
    ({page, session, swing}, kitchen_page.settings_for), con los que se cocinó. Viajan con la versión: cambiarlos es otra.
    Una versión guardada antes no los trae."""
    if not isinstance(raw, dict) or not isinstance(raw.get("doc"), dict):
        return None
    try:
        v, at = int(raw.get("v")), int(raw.get("at") or 0)
    except (TypeError, ValueError):
        return None
    if v < 1 or len(json.dumps(raw["doc"])) > MAX_DOC_BYTES:
        return None
    out = {"v": v, "at": at, "doc": raw["doc"]}
    if isinstance(raw.get("settings"), dict) and len(json.dumps(raw["settings"])) <= MAX_SETTINGS_BYTES:
        out["settings"] = raw["settings"]
    return out


def clean_seen(raw):
    """Las fases del probador que tocaron las fechas en que se cocinó la estrategia en la simulación manual (29/11):
    {"phases": [2, 3]}. El backtesting global lo avisa al probar esas fases: no llegan limpias."""
    phases = raw.get("phases") if isinstance(raw, dict) else None
    found = sorted({int(p) for p in phases if isinstance(p, int) and not isinstance(p, bool) and p in PHASES}) if isinstance(phases, list) else []
    return {"phases": found} if found else None


def clean_item(raw):
    """Una estrategia con todo dentro de lo esperado, o ValueError con el motivo. El documento se guarda tal cual lo
    arma la página (el motor lo acota con clean_doc cada vez que lo evalúa): así no se pierde la capa «Salida»."""
    if not isinstance(raw, dict):
        raise ValueError("la estrategia debe ser un objeto")
    sid = str(raw.get("id") or "")
    if not ID_RE.match(sid):
        raise ValueError("id inválido")
    name = str(raw.get("name") or "").strip()[:60] or "Estrategia sin nombre"
    symbol = str(raw.get("symbol") or "").upper()
    if not SYMBOL_RE.match(symbol):
        raise ValueError("moneda inválida")
    tf = raw.get("tf") if raw.get("tf") in TFS else "15m"
    versions, seen = [], set()
    for entry in raw.get("versions") or []:
        entry = clean_version(entry)
        if entry and entry["v"] not in seen:
            seen.add(entry["v"])
            versions.append(entry)
    if not versions:
        raise ValueError("la estrategia no trae ninguna versión")
    versions.sort(key=lambda x: x["v"])
    out = {"id": sid, "name": name, "symbol": symbol, "tf": tf, "versions": versions[-MAX_VERSIONS:]}
    seen = clean_seen(raw.get("seen"))
    if seen:
        out["seen"] = seen
    return out


def load() -> dict:
    """El almacén. Sin archivo, vacío. Un archivo ilegible no se da por vacío: OSError, para no pisarlo."""
    path = _path()
    with _lock:
        if not path.exists():
            return {"list": []}
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except ValueError as e:
            raise OSError(f"strategies.json ilegible: {e}")
    if not isinstance(raw, dict) or not isinstance(raw.get("list"), list):
        raise OSError("strategies.json no tiene la forma esperada")
    return {"list": raw["list"], "saved_at": raw.get("saved_at")}


def _save(items):
    _write_atomic(_path(), json.dumps({"list": items, "saved_at": int(time.time() * 1000)}, ensure_ascii=False, separators=(",", ":")))


def upsert(raw) -> dict:
    """Guarda una estrategia. Las versiones que ya estaban no cambian (otra con el mismo número se ignora); las nuevas
    se suman. El nombre, la moneda y el marco son los últimos."""
    item = clean_item(raw)
    with _lock:
        items = load()["list"]
        found = next((x for x in items if x.get("id") == item["id"]), None)
        if found is None:
            if len(items) >= MAX_STRATEGIES:
                raise ValueError(f"hay {MAX_STRATEGIES} estrategias guardadas: borra alguna")
            items.append(item)
        else:
            have = {v["v"]: v for v in found.get("versions") or []}
            for entry in item["versions"]:
                have.setdefault(entry["v"], entry)
            item["versions"] = [have[v] for v in sorted(have)][-MAX_VERSIONS:]
            # Una fase vista mientras se cocinaba no se olvida: se suman las que ya tenía
            seen = sorted(set((clean_seen(found.get("seen")) or {}).get("phases", [])) | set((item.get("seen") or {}).get("phases", [])))
            if seen:
                item["seen"] = {"phases": seen}
            items[items.index(found)] = item
        _save(items)
    return item


def remove(sid: str) -> bool:
    with _lock:
        items = load()["list"]
        keep = [x for x in items if x.get("id") != sid]
        if len(keep) == len(items):
            return False
        _save(keep)
    return True


def merge(raw_list) -> dict:
    """La mudanza desde el navegador: suma las estrategias cuyo id no estaba. Las que ya estaban no se tocan."""
    added, skipped = [], 0
    with _lock:
        items = load()["list"]
        have = {x.get("id") for x in items}
        for raw in (raw_list or [])[:MAX_STRATEGIES]:
            try:
                item = clean_item(raw)
            except ValueError:
                skipped += 1
                continue
            if item["id"] in have or len(items) >= MAX_STRATEGIES:
                continue
            items.append(item)
            have.add(item["id"])
            added.append(item["id"])
        if added:
            _save(items)
    return {"added": added, "skipped": skipped}


def get(sid: str):
    return next((x for x in load()["list"] if x.get("id") == sid), None)


def version(sid: str, v: int):
    """La estrategia y esa versión exacta: (estrategia, {v, at, doc}) o (None, None)."""
    item = get(sid)
    if item is None:
        return None, None
    return item, next((x for x in item.get("versions") or [] if x.get("v") == v), None)


def make_router() -> APIRouter:
    router = APIRouter()

    def _fail(e):
        raise HTTPException(500, f"no se pudo leer el almacén de estrategias: {type(e).__name__}: {e}"[:200])

    @router.get("/api/kitchen/strategies")
    def strategies():
        try:
            return {"success": True, **load(), "folder": str(folder())}
        except OSError as e:
            _fail(e)

    @router.post("/api/kitchen/strategies/import")
    async def strategies_import(request: Request):
        body = await request.json()
        if not isinstance(body, dict) or not isinstance(body.get("list"), list):
            raise HTTPException(400, 'se necesita {"list": [...]}')
        try:
            return {"success": True, **merge(body["list"]), **load()}
        except OSError as e:
            _fail(e)

    @router.put("/api/kitchen/strategies/{sid}")
    async def strategies_put(sid: str, request: Request):
        body = await request.json()
        if not isinstance(body, dict) or body.get("id") != sid:
            raise HTTPException(400, "el id del cuerpo no es el de la ruta")
        try:
            item = upsert(body)
        except ValueError as e:
            raise HTTPException(400, str(e))
        except OSError as e:
            _fail(e)
        return {"success": True, "item": item}

    @router.post("/api/kitchen/settings-for")
    async def kitchen_settings_for(request: Request):
        """De los ajustes del gráfico ({page, session, swing}), los que lee una estrategia (29/11): los que guarda cada
        versión. La misma cuenta que usan el backtesting global y la suite (kitchen_page.settings_for)."""
        body = await request.json()
        if not isinstance(body, dict):
            raise HTTPException(400, "pedido inválido")
        import kitchen
        import kitchen_page
        return {"success": True, "settings": kitchen_page.settings_for(kitchen.clean_doc(body.get("doc")), body.get("settings"))}

    @router.delete("/api/kitchen/strategies/{sid}")
    def strategies_delete(sid: str):
        if not ID_RE.match(sid):
            raise HTTPException(400, "id inválido")
        try:
            return {"success": True, "removed": remove(sid)}
        except OSError as e:
            _fail(e)

    return router
