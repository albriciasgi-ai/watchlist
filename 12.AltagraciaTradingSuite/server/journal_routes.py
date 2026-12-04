# journal_routes.py - Rutas del journal de la suite (paso 4): imagenes, contexto de decision, medidas, lectura de la
# regla del laboratorio e informe. Los hechos de cada trade los da el bot (/api/bot/journal); aqui se suma lo del
# Observador de App 1.
import re
from typing import Optional

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse

import journal_measures
import journal_reading
from journal_store import ORDER_ID_RE, TRADE_ID_RE, JournalStore

REPORT_BATCH = 8  # medidas que el informe calcula por pedido (cada una pide velas a Bybit); el resto en la siguiente
READING_BATCH = 8  # lecturas de la regla por pedido del informe (cada una lee hasta 46 dias del almacen)


MOMENTS = ("decision", "open", "close")
MOMENT_WORDS = {"decision": "al decidir", "open": "al abrirse", "close": "al cerrarse"}


def group_of(trade) -> tuple:
    """El grupo del informe por estrategia (fase 4, 02/12/2026): (clave, nombre). Los de la semiautomatica, por su
    estrategia (sin la version: sus versiones juntas); los del panel, «Manuales»; lo demas, por su origen."""
    origin = (trade.get("origin") or "").upper()
    if origin == "CENTRAL":
        name = re.sub(r"\s+v\d+$", "", (trade.get("pattern") or "").strip()) or "sin nombre"
        return f"central:{name}", f"Central · {name}"
    if origin == "MANUAL":
        return "manual", "Manuales (panel)"
    return f"origen:{origin or 'externa'}", f"Origen {origin.lower() or 'externa'}"


def values_at(m, moment: str):
    """Las medidas de ese momento (la decision, la apertura o el cierre), o None si no estan."""
    if not m or not m.get("available"):
        return None
    if moment == "decision":
        return m.get("decision")
    got = (m.get("moments") or {}).get(moment)
    if not got:
        return None
    return m.get("decision") if got.get("same") == "decision" else got.get("values")


def trade_r(trade):
    import observer  # App 1
    return observer.r_multiple(journal_reading.as_observer_trade(trade, None))


def _fresh_measures(m) -> bool:
    """Medidas guardadas que no hay que volver a calcular: de un trade cerrado y de la version actual."""
    return bool(m and m.get("complete") and m.get("version") == journal_measures.MEASURES_VERSION)


def make_router(store: JournalStore, bot, central=None) -> APIRouter:
    """bot(method, path, **kw) llama al bot y devuelve su JSON. central: el vigilante de la central de estrategias
    (kitchen_watch.KitchenWatch), para la lectura de la estrategia de cada trade (02/12/2026); sin el, no se anota."""
    r = APIRouter()

    # ---------- imagenes (el mismo contrato que App 1: MiniChart.captureScreenshot las sube aqui) ----------
    @r.post("/api/screenshots/session/{session_id}")
    async def save_screenshot(session_id: str, file: UploadFile = File(...)):
        content = await file.read()
        try:
            path = store.save_image(session_id, content)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        return {"success": True, "screenshotPath": path, "metadata": {"size": len(content)}}

    @r.get("/api/screenshots/session/{session_id}/{filename}")
    async def get_screenshot(session_id: str, filename: str):
        path = store.image_path(session_id, filename)
        if not path:
            raise HTTPException(status_code=404, detail="imagen no encontrada")
        return FileResponse(path, media_type="image/png")

    # ---------- contexto: decision (panel), apertura y cierre (imagenes) ----------
    @r.post("/api/journal/context")
    async def add_context(request: Request):
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="cuerpo JSON invalido")
        try:
            event = store.add_context(body)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        if event["kind"] == "decision" and central is not None:
            # Lo que decia cada estrategia armada en esa moneda al decidir (02/12): solo velas cerradas antes de `at`
            try:
                items = central.snapshot(event["symbol"], event["at"], event["side"])
                if items:
                    store.central_put(event, items)
            except Exception:  # nunca impide guardar la decision
                pass
        return {"success": True, "context": event}

    @r.get("/api/journal/decision")
    async def decision(order_id: Optional[str] = None, order_link_id: Optional[str] = None):
        """La decision de una orden de Bybit: al cancelar una Limit del panel, lo elegido para ella vuelve a la lista."""
        for value in (order_id, order_link_id):
            if value is not None and not ORDER_ID_RE.match(value):
                raise HTTPException(status_code=400, detail="orden invalida")
        if not order_id and not order_link_id:
            raise HTTPException(status_code=400, detail="falta order_id u order_link_id")
        return {"success": True, "decision": store.decision_for(order_id, order_link_id)}

    async def trades(days: int, keep: str = "none"):
        """Los trades de los analisis: sin los apartados (04/12/2026). keep="listed": los de la lista (la ficha)."""
        data = await bot("GET", "/api/journal/trades", params={"days": days})
        return store.apply_marks(store.merge(data.get("trades") or []), keep)

    async def measures_for(trade):
        cached = store.measures_get(trade["trade_id"])
        if _fresh_measures(cached):
            return cached
        result = await journal_measures.trade_measures(trade)
        if result.get("available") and result.get("complete"):
            store.measures_put(trade["trade_id"], result)  # cerrado: ya no cambia
        return result

    async def trade_by_id(trade_id: str):
        trade = next((t for t in await trades(3650, "listed") if t.get("trade_id") == trade_id), None)
        if trade is None:
            raise HTTPException(status_code=404, detail="trade no encontrado")
        return trade

    # ---------- trades apartados de los analisis (04/12/2026) ----------
    @r.post("/api/journal/marks")
    async def set_marks(request: Request):
        """{trade_ids: [...], state: excluded|archived|deleted|""}: aparta trades de prueba o los devuelve. Un borrado
        no vuelve desde aqui. Sirve para los de Bybit, Alpaca y el entrenamiento (por su trade_id)."""
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="cuerpo JSON invalido")
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="cuerpo invalido")
        try:
            changed = store.set_marks(body.get("trade_ids"), body.get("state") or None)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        return {"success": True, "changed": changed}

    # ---------- medidas de un trade ----------
    @r.get("/api/journal/measures/{trade_id}")
    async def trade_measures(trade_id: str):
        if not TRADE_ID_RE.match(trade_id):
            raise HTTPException(status_code=400, detail="trade invalido")
        cached = store.measures_get(trade_id)
        if _fresh_measures(cached):
            return {"success": True, "cached": True, **cached}
        return {"success": True, "cached": False, **(await measures_for(await trade_by_id(trade_id)))}

    @r.get("/api/journal/catalog")
    async def catalog():
        return {"success": True, "measures": journal_measures.catalog()}

    # ---------- la estrategia de la central en cada trade (02/12/2026) ----------
    @r.get("/api/journal/strategy/{trade_id}")
    async def trade_strategy(trade_id: str):
        """
        Lo que decia la estrategia en la vela de la senal (un trade de la semiautomatica, origen CENTRAL): cada capa
        con su valor, cada paso, cada bloque y la tira de sus ultimas velas, con la version exacta que estaba armada.
        Y, si el trade salio del panel, lo que decia cada estrategia armada en esa moneda al decidir. Todo se anoto en
        su momento: nada posterior a la senal o a la decision.
        """
        if not TRADE_ID_RE.match(trade_id):
            raise HTTPException(status_code=400, detail="trade invalido")
        trade = await trade_by_id(trade_id)
        out = {"success": True, "signal": None, "watching": store.central_get(trade.get("decision")), "docs": {}}
        if central is None:
            return {**out, "available": False, "reason": "Sin la central de estrategias en este servidor."}
        found = None
        if trade.get("origin") == "CENTRAL":
            found = central.order_reading(trade.get("open_order_id"), trade.get("open_order_link_id"), trade.get("opened_at"))
        if found:
            out["signal"] = found
        wanted = []
        if found and found.get("signal"):
            wanted.append((found["signal"]["strategy"], found["signal"]["v"]))
        wanted += [(x["strategy"], x["v"]) for x in (out["watching"] or [])]
        for sid, v in wanted:
            try:
                strategy, version = central.store.version(sid, v)
            except Exception:
                strategy, version = None, None
            if version is not None:
                out["docs"][f"{sid}|{v}"] = {"doc": version.get("doc"), "name": (strategy or {}).get("name")}
        out["available"] = bool(found or out["watching"])
        if not out["available"]:
            out["reason"] = ("La semiautomática no anotó la señal de esta orden." if trade.get("origin") == "CENTRAL"
                             else "Al decidir no había estrategias armadas en esta moneda, o la decisión es anterior al 02/12.")
        return out

    # ---------- analisis post-trade: la capa de dibujos de cada trade (13/11/2026) ----------
    @r.get("/api/journal/analysis/{trade_id}/drawings")
    async def analysis_drawings(trade_id: str):
        if not TRADE_ID_RE.match(trade_id):
            raise HTTPException(status_code=400, detail="trade invalido")
        return {"success": True, "shapes": store.analysis_drawings_get(trade_id)}

    @r.post("/api/journal/analysis/{trade_id}/drawings")
    async def save_analysis_drawings(trade_id: str, request: Request):
        if not TRADE_ID_RE.match(trade_id):
            raise HTTPException(status_code=400, detail="trade invalido")
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="cuerpo JSON invalido")
        try:
            count = store.analysis_drawings_put(trade_id, body.get("shapes") if isinstance(body, dict) else None)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        return {"success": True, "count": count}

    @r.delete("/api/journal/analysis/{trade_id}/image")
    async def delete_analysis_image(trade_id: str, image: str = ""):
        """Borra una imagen del analisis post-trade de ese trade (solo de analisis). La pagina pide confirmacion antes"""
        try:
            store.remove_analysis_image(trade_id, image)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except KeyError as e:
            raise HTTPException(status_code=404, detail=str(e.args[0]) if e.args else "imagen no encontrada")
        return {"success": True}

    # ---------- lectura de la regla del laboratorio (como el Observador de App 1: solo con el trade cerrado) ----------
    @r.get("/api/journal/reading/{trade_id}")
    async def trade_reading(trade_id: str):
        if not TRADE_ID_RE.match(trade_id):
            raise HTTPException(status_code=400, detail="trade invalido")
        cached = store.readings_get(trade_id)
        if cached and cached.get("version") == journal_reading.READING_VERSION:
            return {"success": True, "cached": True, **cached}
        trade = await trade_by_id(trade_id)
        if trade.get("status") != "closed":
            return {"success": True, "available": False, "hidden": True,
                    "reason": "La lectura de la regla se ve cuando el trade se cierra, como en el Observador de App 1."}
        return {"success": True, "cached": False, **(await journal_reading.reading_for(store, trade))}

    def _in_window(t, since: int, until: int) -> bool:
        """El cierre del trade dentro de [since, until) en ms (03/12/2026): un mes elegido en la pagina («Noviembre») no
        es «los ultimos N dias», que tambien traia los cierres del mes en curso. 0 = sin limite de ese lado."""
        at = t.get("closed_at") or 0
        return (not since or at >= since) and (not until or at < until)

    # ---------- informe: que distingue a las ganadoras de las perdedoras (como el Observador) ----------
    @r.get("/api/journal/report")
    async def report(days: int = 90, group: str = "", moment: str = "decision", since: int = 0, until: int = 0):
        """
        Ganadoras contra perdedoras en cada medida. Desde el 02/12 (fase 4): `group` deja solo los trades de una
        estrategia de la central, los manuales o un origen (claves de `groups`), y `moment` compara las medidas al
        decidir, al abrirse o al cerrarse. `groups` trae cada grupo con sus trades, su acierto, su P&L y su R.
        """
        try:
            import patterns  # App 1
        except Exception as e:  # pragma: no cover - sin el backend de App 1
            raise HTTPException(status_code=503, detail=f"informe no disponible: {e}")
        if moment not in MOMENTS:
            raise HTTPException(status_code=400, detail="moment es decision, open o close")
        every = [t for t in await trades(max(1, min(days, 3650))) if t.get("status") == "closed" and t.get("pnl") is not None
                 and _in_window(t, since, until)]
        stats = {}
        for t in every:
            key, label = group_of(t)
            g = stats.setdefault(key, {"key": key, "label": label, "n": 0, "wins": 0, "pnl": 0.0, "r_sum": 0.0, "with_r": 0})
            g["n"] += 1
            g["wins"] += 1 if t["pnl"] > 0 else 0
            g["pnl"] += t["pnl"]
            r_ = trade_r(t)
            if r_ is not None:
                g["r_sum"] += r_
                g["with_r"] += 1
        groups = sorted(({**g, "pnl": round(g["pnl"], 2), "win_rate": g["wins"] / g["n"],
                          "avg_r": round(g["r_sum"] / g["with_r"], 3) if g["with_r"] else None} for g in stats.values()),
                        key=lambda g: (-g["n"], g["label"]))
        closed = [t for t in every if not group or group_of(t)[0] == group]
        winners, losers, without, pending, computed = [], [], 0, 0, 0
        for t in closed:
            m = store.measures_get(t["trade_id"])
            if not _fresh_measures(m):
                if m is None and (t.get("pre_existing") or not t.get("opened_at")):
                    without += 1
                    continue
                if computed < REPORT_BATCH:
                    computed += 1
                    again = await measures_for(t)
                    # Si no se pudo volver a calcular, sirven las de la version anterior (solo les falta delta y OI)
                    m = again if again.get("available") or m is None else m
                elif m is None:
                    pending += 1
                    continue
            values = values_at(m, moment)
            if not m.get("available") or values is None:
                without += 1
                continue
            (winners if t["pnl"] > 0 else losers).append(values)
        labels = {k["key"]: (k["label"], k["group"]) for k in journal_measures.catalog()}
        comparison = (patterns.compare_groups(winners, losers, list(labels), labels)
                      if winners and losers else {"rows": [], "threshold": None})
        return {
            "success": True, "group": group, "moment": moment, "moment_words": MOMENT_WORDS[moment], "groups": groups,
            "closed": len(closed), "winners": len(winners), "losers": len(losers),
            "without_measures": without, "pending": pending,
            "small_sample": min(len(winners), len(losers)) < patterns.MIN_GROUP or len(winners) + len(losers) < 30,
            **comparison,
            "rule": await rule_report(closed),
        }

    @r.get("/api/journal/measures-table")
    async def measures_table(days: int = 90, group: str = "", since: int = 0, until: int = 0):
        """
        Todas las medidas de cada trade cerrado, al decidir, al abrirse y al cerrarse, con su trayectoria en resumen:
        para el Excel del informe (fase 4, 02/12/2026). Calcula hasta REPORT_BATCH que falten por pedido; `pending`
        dice cuantas quedan (se piden otra vez).
        """
        closed = [t for t in await trades(max(1, min(days, 3650))) if t.get("status") == "closed" and t.get("pnl") is not None
                  and (not group or group_of(t)[0] == group) and _in_window(t, since, until)]
        rows, pending, computed = [], 0, 0
        for t in closed:
            m = store.measures_get(t["trade_id"])
            if not _fresh_measures(m):
                if t.get("pre_existing") or not t.get("opened_at"):
                    m = None
                elif computed < REPORT_BATCH:
                    computed += 1
                    m = await measures_for(t)
                else:
                    pending += 1
                    m = None
            rows.append({
                "trade_id": t["trade_id"], "symbol": t.get("symbol"), "side": t.get("side"), "group": group_of(t)[1],
                "origin": t.get("origin"), "pattern": t.get("pattern"), "opened_at": t.get("opened_at"),
                "closed_at": t.get("closed_at"), "entry": t.get("entry"), "exit": t.get("exit"), "pnl": t.get("pnl"),
                "r": trade_r(t), "best_r": (m or {}).get("best_r"), "worst_r": (m or {}).get("worst_r"),
                "trajectory": ((m or {}).get("trajectory") or {}).get("summary"),
                **{moment: values_at(m, moment) for moment in MOMENTS},
            })
        return {"success": True, "rows": rows, "pending": pending, "catalog": journal_measures.catalog(),
                "moments": MOMENT_WORDS}

    async def rule_report(closed):
        """
        Lo que leia la regla del laboratorio en los trades cerrados, con las tablas del informe del Observador de App 1
        (sus funciones, sin copiarlas). Solo con lecturas completas: una parcial (la moneda tiene menos de 45 dias
        grabados antes de la decision) contaria como ausente lo que la regla no pudo ver.
        """
        import observer  # App 1
        group, partial, without, pending, computed = [], 0, 0, 0, 0
        for t in closed:
            cached = store.readings_get(t["trade_id"])
            if cached and cached.get("version") == journal_reading.READING_VERSION:
                reading = cached
            elif journal_reading.reading_time(t) is None:
                without += 1
                continue
            elif computed < READING_BATCH:
                computed += 1
                reading = await journal_reading.reading_for(store, t)
            else:
                pending += 1
                continue
            if not reading.get("available"):
                without += 1
            elif not reading.get("complete"):
                partial += 1
            else:
                group.append(journal_reading.as_observer_trade(t, reading["reading"]))
        entries = [item["reading"]["entry"] for item in group if item["reading"].get("entry")]
        return {
            "complete": len(group), "partial": partial, "without": without, "pending": pending,
            "small_sample": len(group) < observer.SMALL_SAMPLE,
            "overall": observer._stats(group),
            "conditions": [observer._condition_row(key, label, group, check) for key, label, check in observer.CONDITIONS],
            "habits": observer._habits(group),
            "zones": {
                "orders": len(entries), "near": sum(bool(entry["near"]) for entry in entries),
                "chance": sum(entry["chance"] for entry in entries) / len(entries) if entries else None,
            },
            "best_worst": observer._best_and_worst(group),
        }

    # Lo que usan las vistas del seguimiento (journal_insights.py, 03/12/2026): los mismos trades y las mismas medidas
    r.helpers = {"trades": trades, "measures_for": measures_for, "trade_by_id": trade_by_id}
    return r
