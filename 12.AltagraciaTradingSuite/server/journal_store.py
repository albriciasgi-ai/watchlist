# journal_store.py - Lo que la suite suma al journal del bot (paso 4): el Observador de App 1 con trades reales.
#
# El bot anota los hechos de cada trade (apertura, cierres de Bybit, notas). La suite guarda aqui lo que solo ella ve:
# - Contexto de decision (panel de trading, al confirmar la orden): imagen del grafico, niveles y marcas elegidos con su
#   papel y nota, la nota del usuario y la orden propuesta.
# - Imagenes de apertura y de cierre: las toma la pagina al ver abrirse o cerrarse una posicion de la moneda a la vista.
# - Medidas al decidir (cache de journal_measures.py) y lectura de la regla del laboratorio (de journal_reading.py).
# - Analisis post-trade (13/11/2026): imagenes tomadas desde "Ver en el grafico", con su conclusion, y la capa de dibujos
#   de cada trade (data/journal/analysis).
#
# Todo en data/journal (SUITE_DATA_DIR), en archivos que solo se agregan. Se une a los trades del bot al leerlos:
# misma moneda y lado; la decision por su orden de Bybit si se sabe, si no por hora (merge).
import json
import re
import secrets
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

SYMBOL_RE = re.compile(r"^[A-Z0-9]{2,20}$")
SESSION_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
FILE_RE = re.compile(r"^[A-Za-z0-9_.-]{1,96}$")
IMAGE_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}/[A-Za-z0-9_.-]{1,96}$")
TRADE_ID_RE = re.compile(r"^[A-Za-z0-9:._-]{1,160}$")
ORDER_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
OUTCOMES = {"placed", "unknown"}
# "after" (12/11/2026): la imagen 10 velas despues del cierre, como la de cierre de App 1. Su `at` es la hora del cierre
# (se une al trade como la de cierre) y `until`, el final de lo que muestra
# "analysis" (13/11/2026): imagen del analisis post-trade, tomada desde "Ver en el grafico" con lo dibujado sobre el trade
# y una conclusion opcional. Se une al trade por su `trade_id`, a cualquier hora
KINDS = {"decision", "open", "close", "after", "analysis"}
REMOVED = "removed"  # linea que quita una imagen de analisis (no entra por /api/journal/context: no esta en KINDS)
MAX_IMAGE_BYTES = 12 * 1024 * 1024
MARK_STATES = {"excluded", "archived", "deleted"}  # trades apartados (04/12/2026): ver JournalStore.marks
# "counted": un trade de prueba que el usuario devolvio a los analisis (de prueba, sin apartar). Solo se guarda
STORED_STATES = MARK_STATES | {"counted"}
MAX_MARKS_PER_CALL = 1000
MAX_ANALYSIS_SHAPES = 300            # dibujos del analisis de un trade
MAX_ANALYSIS_BYTES = 2 * 1024 * 1024
MINUTE = 60000
# Ventanas para unir un contexto con su trade (respecto de la apertura o el cierre que anota el bot)
DECISION_BEFORE, DECISION_AFTER = 15 * MINUTE, 2 * MINUTE
OPEN_BEFORE, OPEN_AFTER = 1 * MINUTE, 5 * MINUTE
CLOSE_BEFORE, CLOSE_AFTER = 2 * MINUTE, 15 * MINUTE


def _num(value) -> Optional[float]:
    if isinstance(value, bool):
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    return f if f == f and abs(f) != float("inf") else None


def _text(value, limit: int) -> Optional[str]:
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value[:limit] if value else None


class JournalStore:
    def __init__(self, base_dir):
        self.base = Path(base_dir)
        self.images = self.base / "images"
        self.contexts_file = self.base / "contexts.jsonl"
        self.measures_dir = self.base / "measures"
        self.readings_dir = self.base / "readings"
        self.analysis_dir = self.base / "analysis"
        # Lo que decian las estrategias armadas de la central al decidir una orden manual (02/12/2026): una linea por
        # decision, aparte de contexts.jsonl para no agrandar lo que se une a cada trade
        self.central_file = self.base / "central.jsonl"
        self._cache: Optional[List[Dict[str, Any]]] = None
        self._cache_key = None
        # Trades apartados de los analisis (04/12/2026): {trade_id: {state, at}}
        self.marks_file = self.base / "marks.json"
        self._marks: Optional[Dict[str, Dict[str, Any]]] = None
        self._marks_key = None
        # Ordenes de prueba (04/12/2026): las de un ticket o una automatica de prueba de la central, por su numero
        self.tests_file = self.base / "test_orders.jsonl"
        self._tests: Optional[set] = None
        self._tests_key = None

    # ---------- imagenes ----------
    def save_image(self, session: str, content: bytes) -> str:
        if not SESSION_RE.match(session or ""):
            raise ValueError("sesion invalida")
        if not content or len(content) > MAX_IMAGE_BYTES or not content.startswith(b"\x89PNG"):
            raise ValueError("la imagen debe ser un PNG de hasta 12 MB")
        folder = self.images / session
        folder.mkdir(parents=True, exist_ok=True)
        name = f"img_{int(time.time() * 1000)}_{secrets.token_hex(3)}.png"
        tmp = folder / (name + ".tmp")
        tmp.write_bytes(content)
        tmp.replace(folder / name)
        return f"{session}/{name}"

    def image_path(self, session: str, filename: str) -> Optional[Path]:
        if not SESSION_RE.match(session or "") or not FILE_RE.match(filename or "") or ".." in filename:
            return None
        path = self.images / session / filename
        return path if path.is_file() else None

    # ---------- contextos ----------
    @staticmethod
    def clean_context(body: Dict[str, Any]) -> Dict[str, Any]:
        """Solo lo esperado y acotado: lo escribe una pagina, pero queda en disco para siempre."""
        if not isinstance(body, dict):
            raise ValueError("cuerpo invalido")
        kind = body.get("kind")
        if kind not in KINDS:
            raise ValueError("kind debe ser decision, open, close, after o analysis")
        symbol = str(body.get("symbol") or "").upper()
        if not SYMBOL_RE.match(symbol):
            raise ValueError("simbolo invalido")
        side = body.get("side")
        if side not in ("Buy", "Sell"):
            raise ValueError("side debe ser Buy o Sell")
        at = _num(body.get("at"))
        now = time.time() * 1000
        if at is None or at < now - 400 * 86400000 or at > now + 60000:
            raise ValueError("hora invalida")
        event: Dict[str, Any] = {"kind": kind, "symbol": symbol, "side": side, "at": int(at), "saved_at": int(now)}
        image = body.get("image")
        if image is not None:
            if not isinstance(image, str) or not IMAGE_RE.match(image) or ".." in image:
                raise ValueError("imagen invalida")
            event["image"] = image
        if kind == "decision" and body.get("test") is True:
            event["test"] = True   # orden de prueba elegida en el panel (04/12/2026)
        frame = _text(body.get("frame"), 8)
        if frame:
            event["frame"] = frame
        if kind == "after":
            until = _num(body.get("until"))
            if until is None or until < at or until > now + 60000:
                raise ValueError("until invalido: el final de la imagen va despues del cierre y no en el futuro")
            event["until"] = int(until)
        note = _text(body.get("note"), 4000)
        if note:
            event["note"] = note
        if kind == "analysis":
            trade_id = body.get("trade_id")
            if not isinstance(trade_id, str) or not TRADE_ID_RE.match(trade_id):
                raise ValueError("trade_id invalido: el analisis va unido a un trade")
            if not event.get("image"):
                raise ValueError("el analisis lleva su imagen")
            event["trade_id"] = trade_id
        levels = body.get("levels")
        if isinstance(levels, list):
            clean = []
            for item in levels[:60]:
                if not isinstance(item, dict):
                    continue
                level = {k: _text(item.get(k), 300) for k in ("id", "kind", "label", "source", "note")}
                role = item.get("role")
                if isinstance(role, str):
                    level["role"] = role.strip()[:40]  # "" es "solo marca": se guarda tal cual
                for k in ("price", "time", "low", "high", "selectedAt"):
                    v = _num(item.get(k))
                    if v is not None:
                        level[k] = v
                level["mark"] = bool(item.get("mark"))
                clean.append({k: v for k, v in level.items() if v is not None})
            event["levels"] = clean
        order = body.get("order")
        if isinstance(order, dict):
            event["order"] = {k: v for k, v in {
                "type": _text(order.get("type"), 16), "qty": _num(order.get("qty")), "entry": _num(order.get("entry")),
                "stop": _num(order.get("stop")), "target": _num(order.get("target")), "risk": _num(order.get("risk")),
            }.items() if v is not None}
        # La orden de Bybit de esta decision (12/11/2026): une la decision con el trade que abra, aunque una Limit se
        # llene horas despues. outcome: "placed" (la orden quedo en Bybit) o "unknown" (no se supo la respuesta)
        if kind == "decision":
            for key in ("order_id", "order_link_id"):
                value = body.get(key)
                if value is not None:
                    if not isinstance(value, str) or not ORDER_ID_RE.match(value):
                        raise ValueError(f"{key} invalido")
                    event[key] = value
            if body.get("outcome") in OUTCOMES:
                event["outcome"] = body["outcome"]
        return event

    def decision_for(self, order_id: Optional[str] = None, order_link_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
        """La decision guardada de esa orden de Bybit (la mas reciente), o None."""
        if not order_id and not order_link_id:
            return None
        found = None
        for e in self.contexts():
            if e["kind"] != "decision":
                continue
            if (order_id and e.get("order_id") == order_id) or (order_link_id and e.get("order_link_id") == order_link_id):
                if found is None or e["at"] >= found["at"]:
                    found = e
        return found

    def add_context(self, body: Dict[str, Any]) -> Dict[str, Any]:
        event = self.clean_context(body)
        self.base.mkdir(parents=True, exist_ok=True)
        with open(self.contexts_file, "a", encoding="utf-8") as f:
            f.write(json.dumps(event, ensure_ascii=False) + "\n")
        self._cache = None
        return event

    def contexts(self) -> List[Dict[str, Any]]:
        key = self.contexts_file.stat().st_mtime_ns if self.contexts_file.exists() else None
        if self._cache is not None and key == self._cache_key:
            return self._cache
        events, removed = [], set()
        if key is not None:
            for line in self.contexts_file.read_text(encoding="utf-8").splitlines():
                try:
                    event = json.loads(line)
                except ValueError:
                    continue  # linea cortada por un apagon
                if not isinstance(event, dict):
                    continue
                if event.get("kind") in KINDS:
                    events.append(event)
                elif event.get("kind") == REMOVED and event.get("of") == "analysis":
                    removed.add((event.get("trade_id"), event.get("image")))
        # Una imagen de analisis borrada (13/11/2026): su linea sigue en el archivo, pero ya no se une al trade
        if removed:
            events = [e for e in events if not (e["kind"] == "analysis" and (e.get("trade_id"), e.get("image")) in removed)]
        self._cache, self._cache_key = events, key
        return events

    def remove_analysis_image(self, trade_id: str, image: str) -> None:
        """
        Borra una imagen del analisis post-trade de un trade (13/11/2026, pedido del usuario). El archivo de contextos solo
        se agrega: queda una linea que la quita del journal, y el PNG se borra si ningun otro contexto lo usa. Solo
        imagenes de analisis: las de decision, apertura y cierre no se borran desde aqui.
        """
        if not TRADE_ID_RE.match(trade_id or "") or not isinstance(image, str) or not IMAGE_RE.match(image) or ".." in image:
            raise ValueError("trade o imagen invalidos")
        if not any(e["kind"] == "analysis" and e.get("trade_id") == trade_id and e.get("image") == image for e in self.contexts()):
            raise KeyError("esa imagen no es de un analisis de ese trade")
        now = int(time.time() * 1000)
        self.base.mkdir(parents=True, exist_ok=True)
        with open(self.contexts_file, "a", encoding="utf-8") as f:
            f.write(json.dumps({"kind": REMOVED, "of": "analysis", "trade_id": trade_id, "image": image, "at": now,
                                "saved_at": now}, ensure_ascii=False) + "\n")
        self._cache = None
        if any(e.get("image") == image for e in self.contexts()):
            return  # otro contexto la usa todavia
        path = self.image_path(*image.split("/", 1))
        if path:
            try:
                path.unlink()
            except OSError:
                pass  # abierta en otro programa: queda en disco, pero ya no sale en el journal

    # ---------- trades apartados: excluidos, archivados o borrados (04/12/2026, pedido del usuario) ----------
    # Los trades de prueba (abiertos solo para probar la app) no deben contar en los analisis. Los hechos de cada trade
    # son del bot y de Bybit (su archivo solo se agrega y la sincronizacion los volveria a traer): la marca vive aqui,
    # en marks.json, por trade_id (sirve igual para los de Bybit, Alpaca y el entrenamiento).
    # - excluded: sigue en la lista del journal, marcado, pero no cuenta en cifras, informes ni seguimiento.
    # - archived: sale de la lista (se ve con el filtro «Archivados») y no cuenta en nada.
    # - deleted: sale del journal para siempre (la pagina no lo vuelve a mostrar); el registro del bot no cambia.
    def marks(self) -> Dict[str, Dict[str, Any]]:
        try:
            key = self.marks_file.stat().st_mtime_ns
        except OSError:
            return {}
        if self._marks is not None and key == self._marks_key:
            return self._marks
        try:
            data = json.loads(self.marks_file.read_text(encoding="utf-8"))
            marks = {k: v for k, v in (data.get("marks") or {}).items()
                     if isinstance(v, dict) and v.get("state") in STORED_STATES and TRADE_ID_RE.match(k)}
        except (OSError, ValueError, AttributeError):
            marks = {}
        self._marks, self._marks_key = marks, key
        return marks

    def set_marks(self, trade_ids: Any, state: Optional[str]) -> int:
        """Marca (o devuelve, con state vacio) una lista de trades. Devuelve cuantos cambiaron."""
        if state not in STORED_STATES and state not in (None, ""):
            raise ValueError("state debe ser excluded, archived, deleted, counted o vacio")
        if not isinstance(trade_ids, list) or not trade_ids or len(trade_ids) > MAX_MARKS_PER_CALL:
            raise ValueError(f"trade_ids: una lista de 1 a {MAX_MARKS_PER_CALL}")
        if not all(isinstance(t, str) and TRADE_ID_RE.match(t) for t in trade_ids):
            raise ValueError("trade invalido")
        marks = dict(self.marks())
        now = int(time.time() * 1000)
        changed = 0
        for trade_id in trade_ids:
            before = (marks.get(trade_id) or {}).get("state")
            if before == "deleted" and state != "deleted":
                continue  # un borrado no vuelve desde la pagina
            if state:
                if before != state:
                    marks[trade_id] = {"state": state, "at": now}
                    changed += 1
            elif trade_id in marks:
                marks.pop(trade_id)
                changed += 1
        if changed:
            self.base.mkdir(parents=True, exist_ok=True)
            tmp = self.marks_file.with_suffix(".json.tmp")
            tmp.write_text(json.dumps({"marks": marks}, ensure_ascii=False, indent=1), encoding="utf-8")
            tmp.replace(self.marks_file)
            self._marks = None
        return changed

    # ---------- trades de prueba (04/12/2026): elegidos al enviar la orden ----------
    # Desde el panel, la decision lleva `test`; desde un ticket o una automatica de prueba, la central anota aqui el
    # numero de la orden que salio. Un trade de prueba cuenta como excluido salvo que el usuario lo devuelva ("counted")
    def note_test_order(self, order_id: Optional[str] = None, order_link_id: Optional[str] = None) -> None:
        ids = [str(i) for i in (order_id, order_link_id) if i and ORDER_ID_RE.match(str(i))]
        if not ids:
            return
        self.base.mkdir(parents=True, exist_ok=True)
        with open(self.tests_file, "a", encoding="utf-8") as f:
            f.write(json.dumps({"ids": ids, "at": int(time.time() * 1000)}) + "\n")
        self._tests = None

    def test_orders(self) -> set:
        try:
            key = self.tests_file.stat().st_mtime_ns
        except OSError:
            return set()
        if self._tests is not None and key == self._tests_key:
            return self._tests
        ids = set()
        for line in self.tests_file.read_text(encoding="utf-8").splitlines():
            try:
                ids.update(str(i) for i in (json.loads(line).get("ids") or []))
            except (ValueError, AttributeError):
                continue  # linea cortada por un apagon
        self._tests, self._tests_key = ids, key
        return ids

    def is_test(self, t: Dict[str, Any], tests: Optional[set] = None) -> bool:
        if t.get("test") is True or (t.get("decision") or {}).get("test") is True:
            return True
        tests = self.test_orders() if tests is None else tests
        return bool(tests) and any(t.get(k) and str(t.get(k)) in tests for k in ("open_order_id", "open_order_link_id", "trade_id"))

    def apply_marks(self, trades: List[Dict[str, Any]], keep: str = "open") -> List[Dict[str, Any]]:
        """
        Pone `mark` en cada trade apartado y deja fuera los que no van. keep:
        - "listed": la lista del journal: todos menos los borrados (excluidos y archivados con su marca);
        - "open": lo de siempre (cabina, semaforos, graficos): sin los apartados, salvo los abiertos, que siguen siendo
          una posicion de verdad en Bybit (su origen y su SL inicial hacen falta en la cabina y en el grafico);
        - "none": los analisis: sin ningun apartado.
        """
        marks = self.marks()
        tests = self.test_orders()
        out = []
        for t in trades:
            mark = (marks.get(t.get("trade_id")) or {}).get("state")
            if self.is_test(t, tests):
                t["test"] = True
                mark = mark or "excluded"      # de prueba: no cuenta, salvo que se haya devuelto
            if mark == "counted":
                mark = None
            if mark:
                t["mark"] = mark
                if mark == "deleted" or keep == "none" or (keep == "open" and t.get("status") != "open"):
                    continue
            out.append(t)
        return out

    # ---------- union con los trades del bot ----------
    def merge(self, trades: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Suma a cada trade su contexto de decision y sus imagenes (misma moneda y lado).
        La decision es la de la orden que abrio el trade (open_order_id del bot), a cualquier hora: una Limit puede
        llenarse horas despues. Sin esa, por hora como antes (la mas reciente de 15 minutos antes a 2 despues de la
        apertura), nunca la de otra orden conocida: la de una Limit cancelada no pasa al trade que la reemplazo.
        """
        by_key: Dict[tuple, List[Dict[str, Any]]] = {}
        by_trade: Dict[str, List[Dict[str, Any]]] = {}  # analisis post-trade, por su trade_id
        for event in self.contexts():
            if event["kind"] == "analysis":
                by_trade.setdefault(event.get("trade_id"), []).append(event)
                continue
            by_key.setdefault((event["symbol"], event["side"]), []).append(event)
        for t in trades:
            events = by_key.get((t.get("symbol"), t.get("side")), [])
            opened, closed = t.get("opened_at"), t.get("closed_at")
            order_id, link_id = t.get("open_order_id"), t.get("open_order_link_id")
            decision, by_time, images = None, None, []
            for e in events:
                at = e["at"]
                if e["kind"] == "decision":
                    if (order_id and e.get("order_id") == order_id) or (link_id and e.get("order_link_id") == link_id):
                        if decision is None or at > decision["at"]:
                            decision = e
                        continue
                    other_order = (order_id or link_id) and (e.get("order_id") or e.get("order_link_id"))
                    if (not other_order and opened and not t.get("pre_existing")
                            and opened - DECISION_BEFORE <= at <= opened + DECISION_AFTER):
                        if by_time is None or at > by_time["at"]:
                            by_time = e
                elif e["kind"] == "open" and opened and not t.get("pre_existing") and opened - OPEN_BEFORE <= at <= opened + OPEN_AFTER:
                    images.append({"kind": "open", "image": e.get("image"), "at": at, "frame": e.get("frame")})
                elif e["kind"] in ("close", "after") and closed and closed - CLOSE_BEFORE <= at <= closed + CLOSE_AFTER:
                    shot = {"kind": e["kind"], "image": e.get("image"), "at": at, "frame": e.get("frame")}
                    if e.get("until"):
                        shot["until"] = e["until"]
                    images.append(shot)
            decision = decision or by_time
            if decision and decision.get("image"):
                images.insert(0, {"kind": "decision", "image": decision["image"], "at": decision["at"], "frame": decision.get("frame")})
            # Analisis post-trade: despues de las demas, en el orden en que se tomaron, con su conclusion
            analysis = sorted(by_trade.get(t.get("trade_id"), []), key=lambda e: e["at"])
            images += [{k: v for k, v in {"kind": "analysis", "image": e.get("image"), "at": e["at"], "frame": e.get("frame"),
                                          "note": e.get("note")}.items() if v is not None} for e in analysis]
            t["decision"] = decision
            t["images"] = [i for i in images if i.get("image")]
        return trades

    # ---------- medidas y lecturas de la regla (cache por trade, un archivo cada uno) ----------
    def _cache_file(self, folder: Path, trade_id: str) -> Optional[Path]:
        if not TRADE_ID_RE.match(trade_id or ""):
            return None
        return folder / (re.sub(r"[^A-Za-z0-9_.-]", "_", trade_id) + ".json")

    def _cache_get(self, folder: Path, trade_id: str) -> Optional[Dict[str, Any]]:
        path = self._cache_file(folder, trade_id)
        if not path or not path.exists():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            return None

    def _cache_put(self, folder: Path, trade_id: str, data: Dict[str, Any]) -> None:
        path = self._cache_file(folder, trade_id)
        if not path:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)

    def measures_get(self, trade_id: str) -> Optional[Dict[str, Any]]:
        return self._cache_get(self.measures_dir, trade_id)

    def measures_put(self, trade_id: str, data: Dict[str, Any]) -> None:
        self._cache_put(self.measures_dir, trade_id, data)

    # La lectura de la regla del laboratorio (journal_reading.py, 13/11/2026)
    def readings_get(self, trade_id: str) -> Optional[Dict[str, Any]]:
        return self._cache_get(self.readings_dir, trade_id)

    def readings_put(self, trade_id: str, data: Dict[str, Any]) -> None:
        self._cache_put(self.readings_dir, trade_id, data)

    # Las estrategias de la central al decidir (02/12/2026)
    def central_put(self, decision: Dict[str, Any], items: List[Dict[str, Any]]) -> None:
        self.base.mkdir(parents=True, exist_ok=True)
        row = {"symbol": decision["symbol"], "side": decision["side"], "at": decision["at"], "saved_at": decision["saved_at"],
               "items": items}
        with open(self.central_file, "a", encoding="utf-8") as f:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    def central_get(self, decision: Optional[Dict[str, Any]]) -> Optional[List[Dict[str, Any]]]:
        """Lo anotado con esa decision (misma moneda, lado y hora de guardado), o None."""
        if not decision or not self.central_file.exists():
            return None
        found = None
        for line in self.central_file.read_text(encoding="utf-8").splitlines():
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if (row.get("symbol"), row.get("side"), row.get("saved_at")) == (decision.get("symbol"), decision.get("side"), decision.get("saved_at")):
                found = row.get("items")
        return found

    # Analisis post-trade (13/11/2026): lo dibujado sobre el trade desde "Ver en el grafico". Es una capa aparte: el
    # grafico la muestra en lugar de los dibujos de la moneda mientras dura el analisis, y se puede seguir editando
    def analysis_drawings_get(self, trade_id: str) -> List[Dict[str, Any]]:
        data = self._cache_get(self.analysis_dir, trade_id)
        shapes = data.get("shapes") if isinstance(data, dict) else None
        return shapes if isinstance(shapes, list) else []

    def analysis_drawings_put(self, trade_id: str, shapes: Any) -> int:
        if not TRADE_ID_RE.match(trade_id or ""):
            raise ValueError("trade invalido")
        if (not isinstance(shapes, list) or len(shapes) > MAX_ANALYSIS_SHAPES
                or not all(isinstance(s, dict) and isinstance(s.get("type"), str) for s in shapes)):
            raise ValueError(f"shapes debe ser una lista de hasta {MAX_ANALYSIS_SHAPES} dibujos, cada uno con su type")
        data = {"shapes": shapes, "saved_at": int(time.time() * 1000)}
        if len(json.dumps(data, ensure_ascii=False).encode("utf-8")) > MAX_ANALYSIS_BYTES:
            raise ValueError("los dibujos del analisis pasan de 2 MB")
        self._cache_put(self.analysis_dir, trade_id, data)
        return len(shapes)
