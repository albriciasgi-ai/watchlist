# trade_notify.py - Aviso de cada posicion abierta por Telegram y por correo (04/12/2026, pedido del usuario para la
# app 15).
#
# Cada pocos segundos lee el journal del bot (el mismo que lee el vigilante del celular) y, cuando aparece un trade
# nuevo, manda:
#   - Telegram: la orden en pocas lineas y la imagen que toma el journal al abrirse la posicion (la de apertura; si no
#     llega, la de la decision del panel). Sin ninguna imagen, solo el texto.
#   - Correo: todo lo que se sabe del trade al abrir: la orden, el riesgo, la cuenta, el origen (manual, semiautomatica
#     o automatica), la estrategia y su senal, la nota y los niveles elegidos, con la imagen adjunta si la hay.
# Vale para toda apertura del bot: el panel de trading (manual), los tickets de la central (semiautomatica), la
# automatica de la central y las alertas de otras apps; cada grupo se puede apagar.
#
# La imagen la toma la pagina (tambien la de una moneda que no esta a la vista, OffscreenCapture): el aviso espera
# hasta IMAGE_WAIT_S a que llegue. Con la suite (o la app 15) cerrada no hay imagen; el aviso sale igual con el texto.
#
# Ajustes en data/notify/config.json (el token de Telegram y la clave del correo quedan en este PC; la pagina nunca
# los vuelve a leer). Solo lee el bot: nunca le envia nada.
import asyncio
import html
import json
import mimetypes
import smtplib
import ssl
import time
from datetime import datetime
from email.message import EmailMessage
from email.utils import formataddr, parseaddr
from pathlib import Path
from typing import Any, Awaitable, Callable, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Request

POLL_SECONDS = 5
FRESH_MS = 15 * 60_000        # una apertura vista mas tarde que esto (la suite estaba cerrada) no se avisa
IMAGE_WAIT_S = 75             # lo que se espera la imagen de apertura (la de fuera de pantalla tarda hasta ~35 s)
IMAGE_STEP_S = 5
KEEP_SEEN = 3000
KEEP_LOG = 60
TELEGRAM_PHOTO_MAX = 10 * 1024 * 1024
CONFIRM_SAVE = "GUARDAR_AVISOS"
CONFIRM_TEST = "ENVIAR_AVISO_PRUEBA"
GROUPS = ("manual", "semi", "auto", "other")
GROUP_NAMES = {"manual": "Manual (panel de trading)", "semi": "Semiautomática (ticket de la central)",
               "auto": "Automática (central)", "other": "Alerta de otra app"}
SECURITY = ("starttls", "ssl", "none")

DEFAULT_CONFIG: Dict[str, Any] = {
    "telegram": {"enabled": False, "token": "", "chat_id": ""},
    "email": {"enabled": False, "host": "smtp.gmail.com", "port": 587, "security": "starttls", "user": "", "password": "",
              "sender": "", "to": ""},
    "groups": {g: True for g in GROUPS},
    # Que se avisa (04/12/2026: el cierre tambien, con el mismo formato que la apertura)
    "events": {"open": True, "close": True},
}


def now_ms() -> int:
    return int(time.time() * 1000)


# ---------- texto ----------
def _num(v) -> Optional[float]:
    if isinstance(v, bool):
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f and abs(f) != float("inf") else None


def _price(v) -> str:
    f = _num(v)
    if f is None:
        return "—"
    return f"{f:,.2f}" if abs(f) >= 100 else f"{f:.6g}"


def _money(v) -> str:
    f = _num(v)
    return "—" if f is None else f"{f:,.2f}"


def _when(ms) -> str:
    return datetime.fromtimestamp(ms / 1000).strftime("%d/%m/%Y %H:%M:%S") if ms else "—"


def group_of(trade: Dict[str, Any], reading: Optional[Dict[str, Any]]) -> str:
    """manual, semi, auto u other. La central dice si la orden salio de un ticket o de la automatica."""
    origin = str(trade.get("origin") or "").upper()
    if origin == "MANUAL" or origin.startswith("MANUAL"):
        return "manual"
    if origin == "CENTRAL":
        via = ((reading or {}).get("action") or {}).get("via")
        return "auto" if via == "auto" else "semi"
    return "other"


def summary(trade: Dict[str, Any], group: str, reading: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Lo que se sabe del trade al abrir, en filas (nombre, valor) y unos datos sueltos para el titulo."""
    long_ = str(trade.get("side")).lower() in ("buy", "long")
    entry, size = _num(trade.get("entry")), _num(trade.get("size"))
    stop = _num(trade.get("stop_loss")) or _num(trade.get("initial_stop_loss"))
    target = _num(trade.get("take_profit")) or _num(trade.get("initial_take_profit"))
    decision = trade.get("decision") or {}
    order = decision.get("order") or {}
    action = (reading or {}).get("action") or {}
    signal = (reading or {}).get("signal") or {}
    rows: List[tuple] = []
    rows.append(("Moneda", f"{trade.get('symbol')} · {'Long (compra)' if long_ else 'Short (venta)'}"))
    rows.append(("Origen", GROUP_NAMES[group] + (f" · {trade.get('origin')}" if group == "other" and trade.get("origin") else "")))
    if trade.get("pattern"):
        rows.append(("Estrategia o patrón", str(trade["pattern"])))
    account = " · ".join(str(x) for x in (trade.get("account"), trade.get("mode")) if x)
    if account:
        rows.append(("Cuenta", account))
    rows.append(("Abierta", _when(trade.get("opened_at"))))
    rows.append(("Tipo de orden", order.get("type") or ("Market" if group in ("semi", "auto") else "—")))
    rows.append(("Entrada", _price(entry)))
    if size is not None:
        rows.append(("Tamaño", f"{size:g}" + (f" · {_money(size * entry)} USDT" if entry else "")))
    if _num(trade.get("leverage")):
        rows.append(("Apalancamiento", f"{_num(trade['leverage']):g}x"))
    risk = reward = None
    if stop and entry:
        pct = abs(entry - stop) / entry * 100
        risk = abs(entry - stop) * size if size else None
        rows.append(("Stop (SL)", f"{_price(stop)} · {pct:.2f}%" + (f" · riesgo {_money(risk)} USDT" if risk is not None else "")))
    else:
        rows.append(("Stop (SL)", "SIN STOP"))
    if target and entry:
        pct = abs(target - entry) / entry * 100
        reward = abs(target - entry) * size if size else None
        rows.append(("Objetivo (TP)", f"{_price(target)} · {pct:.2f}%" + (f" · {_money(reward)} USDT" if reward is not None else "")))
    else:
        rows.append(("Objetivo (TP)", "sin TP"))
    if stop and target and entry and abs(entry - stop) > 0:
        rows.append(("Relación R:B", f"1 : {abs(target - entry) / abs(entry - stop):.2f}"))
    if order:
        planned = " · ".join(x for x in (
            f"entrada {_price(order.get('entry'))}" if order.get("entry") else "",
            f"stop {_price(order.get('stop'))}" if order.get("stop") else "",
            f"objetivo {_price(order.get('target'))}" if order.get("target") else "",
            f"riesgo {_money(order.get('risk'))} USDT" if order.get("risk") else "") if x)
        if planned:
            rows.append(("Orden decidida en el panel", planned))
    if decision.get("frame"):
        rows.append(("Marco a la vista", str(decision["frame"])))
    if signal:
        rows.append(("Señal de la central", f"{signal.get('name') or 'Estrategia'} v{signal.get('v')} · vela de {signal.get('tf')} · "
                                           f"cierre {_price(signal.get('close'))}"))
    if action:
        if action.get("price"):
            rows.append(("Precio al enviar", _price(action.get("price"))))
        if action.get("stop_from"):
            rows.append(("Stop desde", str(action["stop_from"])))
    if decision.get("note"):
        rows.append(("Nota", str(decision["note"])))
    levels = [lv for lv in (decision.get("levels") or []) if isinstance(lv, dict)]
    if levels:
        text = []
        for lv in levels[:20]:
            where = _price(lv.get("price")) if lv.get("price") is not None else (
                f"{_price(lv.get('low'))}–{_price(lv.get('high'))}" if lv.get("low") is not None else "")
            text.append(" ".join(x for x in (lv.get("label") or lv.get("kind") or "nivel", where,
                                             f"({lv['role']})" if lv.get("role") else "", f"— {lv['note']}" if lv.get("note") else "") if x))
        rows.append(("Niveles y marcas elegidos", "\n".join(text)))
    rows.append(("Trade", str(trade.get("trade_id"))))
    return {"rows": rows, "long": long_, "entry": entry, "stop": stop, "target": target, "risk": risk}


def telegram_text(trade: Dict[str, Any], group: str, info: Dict[str, Any], with_image: bool) -> str:
    """Pocas lineas (va de pie de foto: hasta 1024 caracteres)."""
    e = html.escape
    head = f"{'🟢 LONG' if info['long'] else '🔴 SHORT'} <b>{e(str(trade.get('symbol')))}</b> · posición abierta"
    lines = [head, f"Origen: {e(GROUP_NAMES[group])}"]
    if trade.get("pattern"):
        lines.append(f"Estrategia: {e(str(trade['pattern']))[:80]}")
    account = " · ".join(str(x) for x in (trade.get("account"), trade.get("mode")) if x)
    if account:
        lines.append(f"Cuenta: {e(account)}")
    lines.append(f"Entrada: <b>{_price(info['entry'])}</b> · tamaño {e(str(trade.get('size') or '—'))}")
    lines.append(f"SL: {_price(info['stop']) if info['stop'] else '⚠️ SIN STOP'} · TP: {_price(info['target']) if info['target'] else 'sin TP'}")
    if info["risk"] is not None:
        lines.append(f"Riesgo: {_money(info['risk'])} USDT")
    rr = next((v for k, v in info["rows"] if k == "Relación R:B"), None)
    if rr:
        lines.append(f"R:B {e(rr)}")
    lines.append(_when(trade.get("opened_at")))
    if not with_image:
        lines.append("<i>(sin imagen del journal)</i>")
    return "\n".join(lines)[:1024]


def _email_body(side: str, trade: Dict[str, Any], info: Dict[str, Any], what: str, color: str) -> Dict[str, str]:
    plain = "\n".join(f"{k}: {v}" for k, v in info["rows"])
    cells = "".join(
        f"<tr><td style='padding:4px 10px;color:#666;vertical-align:top'>{html.escape(k)}</td>"
        f"<td style='padding:4px 10px'>{html.escape(str(v)).replace(chr(10), '<br>')}</td></tr>" for k, v in info["rows"])
    body = (f"<div style='font-family:Segoe UI,Arial,sans-serif;font-size:14px'>"
            f"<h2 style='color:{color};margin:0 0 8px'>{side} {html.escape(str(trade.get('symbol')))} · {what}</h2>"
            f"<table style='border-collapse:collapse'>{cells}</table>"
            f"<p style='color:#888;font-size:12px'>Aviso de la suite de Altagracia. La imagen del journal va adjunta si se tomó.</p></div>")
    return {"plain": plain, "html": body}


def email_parts(trade: Dict[str, Any], group: str, info: Dict[str, Any]) -> Dict[str, str]:
    side = "Long" if info["long"] else "Short"
    parts = _email_body(side, trade, info, "posición abierta", "#1a7f37" if info["long"] else "#c62828")
    parts["subject"] = f"[Altagracia] Abierta: {side} {trade.get('symbol')} a {_price(info['entry'])} ({GROUP_NAMES[group].split(' (')[0]})"
    return parts


def _duration(minutes) -> str:
    m = _num(minutes)
    if m is None:
        return "—"
    if m < 60:
        return f"{m:.0f} min"
    h = m / 60
    return f"{h:.1f} h" if h < 48 else f"{h / 24:.1f} días"


def exit_reason(trade: Dict[str, Any]) -> str:
    """Por donde salio: el stop, el objetivo u otra (a mano, un cierre parcial...). Por el precio de salida contra el SL
    y el TP de la posicion (o los iniciales), con un margen de 0.15 % del precio."""
    exit_, entry = _num(trade.get("exit")), _num(trade.get("entry"))
    if exit_ is None or not entry:
        return "—"
    near = lambda level: level is not None and abs(exit_ - level) <= entry * 0.0015  # noqa: E731
    for key, name in (("stop_loss", "Stop (SL)"), ("initial_stop_loss", "Stop (SL)"),
                      ("take_profit", "Objetivo (TP)"), ("initial_take_profit", "Objetivo (TP)")):
        if near(_num(trade.get(key))):
            return name
    return "Otra (a mano o fuera del SL y el TP)"


def close_summary(trade: Dict[str, Any], group: str) -> Dict[str, Any]:
    """Lo que se sabe del trade al cerrarse, con el mismo formato que al abrir."""
    long_ = str(trade.get("side")).lower() in ("buy", "long")
    entry, exit_ = _num(trade.get("entry")), _num(trade.get("exit"))
    size = _num(trade.get("closed_qty")) or _num(trade.get("size"))
    pnl, r = _num(trade.get("pnl")), _num(trade.get("r"))
    approx = " (aproximado)" if trade.get("pnl_estimated") else ""
    rows: List[tuple] = [
        ("Moneda", f"{trade.get('symbol')} · {'Long (compra)' if long_ else 'Short (venta)'}"),
        ("Origen", GROUP_NAMES[group] + (f" · {trade.get('origin')}" if group == "other" and trade.get("origin") else "")),
    ]
    if trade.get("pattern"):
        rows.append(("Estrategia o patrón", str(trade["pattern"])))
    account = " · ".join(str(x) for x in (trade.get("account"), trade.get("mode")) if x)
    if account:
        rows.append(("Cuenta", account))
    result = "—" if pnl is None else f"{'+' if pnl >= 0 else ''}{_money(pnl)} USDT{approx}"
    if r is not None:
        result += f" · {'+' if r >= 0 else ''}{r:.2f} R"
    rows += [
        ("Resultado (neto)", result),
        ("Salida por", exit_reason(trade)),
        ("Abierta", _when(trade.get("opened_at"))),
        ("Cerrada", _when(trade.get("closed_at"))),
        ("Duración", _duration(trade.get("duration_min"))),
        ("Entrada", _price(entry)),
        ("Salida", _price(exit_)),
    ]
    if entry and exit_:
        move = (exit_ - entry) / entry * 100 * (1 if long_ else -1)
        rows.append(("Movimiento a favor", f"{'+' if move >= 0 else ''}{move:.2f}%"))
    if size is not None:
        rows.append(("Tamaño", f"{size:g}" + (f" · {_money(size * entry)} USDT" if entry else "")))
    stop0, target0 = _num(trade.get("initial_stop_loss")), _num(trade.get("initial_take_profit"))
    rows.append(("Stop inicial", _price(stop0) if stop0 else "sin stop"))
    rows.append(("Objetivo inicial", _price(target0) if target0 else "sin TP"))
    if _num(trade.get("risk")):
        rows.append(("Riesgo inicial", f"{_money(trade['risk'])} USDT"))
    closes = [c for c in (trade.get("closes") or []) if isinstance(c, dict)]
    if len(closes) > 1:
        rows.append(("Cierres", f"{len(closes)} partes"))
    if (trade.get("decision") or {}).get("note"):
        rows.append(("Nota", str(trade["decision"]["note"])))
    rows.append(("Trade", str(trade.get("trade_id"))))
    return {"rows": rows, "long": long_, "entry": entry, "exit": exit_, "pnl": pnl, "r": r, "approx": bool(approx)}


def close_telegram_text(trade: Dict[str, Any], group: str, info: Dict[str, Any], with_image: bool) -> str:
    e = html.escape
    pnl, r = info["pnl"], info["r"]
    head = f"{'🟢 LONG' if info['long'] else '🔴 SHORT'} <b>{e(str(trade.get('symbol')))}</b> · posición cerrada"
    lines = [head]
    if pnl is not None:
        mark = "✅" if pnl >= 0 else "❌"
        lines.append(f"{mark} Resultado: <b>{'+' if pnl >= 0 else ''}{_money(pnl)} USDT</b>"
                     + (f" ({'+' if r >= 0 else ''}{r:.2f} R)" if r is not None else "") + (" ≈" if info["approx"] else ""))
    lines.append(f"Origen: {e(GROUP_NAMES[group])}")
    if trade.get("pattern"):
        lines.append(f"Estrategia: {e(str(trade['pattern']))[:80]}")
    account = " · ".join(str(x) for x in (trade.get("account"), trade.get("mode")) if x)
    if account:
        lines.append(f"Cuenta: {e(account)}")
    lines.append(f"Entrada: {_price(info['entry'])} · Salida: <b>{_price(info['exit'])}</b>")
    lines.append(f"Salida por: {e(exit_reason(trade))}")
    lines.append(f"Duración: {_duration(trade.get('duration_min'))}")
    lines.append(_when(trade.get("closed_at")))
    if not with_image:
        lines.append("<i>(sin imagen del journal)</i>")
    return "\n".join(lines)[:1024]


def close_email_parts(trade: Dict[str, Any], group: str, info: Dict[str, Any]) -> Dict[str, str]:
    side = "Long" if info["long"] else "Short"
    pnl, r = info["pnl"], info["r"]
    result = "" if pnl is None else f" {'+' if pnl >= 0 else ''}{_money(pnl)} USDT" + (f" ({'+' if r >= 0 else ''}{r:.2f} R)" if r is not None else "")
    parts = _email_body(side, trade, info, "posición cerrada", "#1a7f37" if (pnl or 0) >= 0 else "#c62828")
    parts["subject"] = f"[Altagracia] Cerrada: {side} {trade.get('symbol')}{result} ({GROUP_NAMES[group].split(' (')[0]})"
    return parts


# ---------- envio ----------
class Sender:
    def __init__(self, http_source: Callable[[], Any]):
        self.http_source = http_source

    @staticmethod
    def _clean(error: Exception, secrets_: List[str]) -> str:
        text = f"{type(error).__name__}: {error}"
        for s in secrets_:
            if s:
                text = text.replace(s, "***")
        return text[:300]

    async def telegram(self, cfg: Dict[str, Any], text: str, image: Optional[bytes], filename: str = "apertura.png") -> None:
        token, chat = cfg.get("token"), cfg.get("chat_id")
        if not token or not chat:
            raise ValueError("falta el token del bot de Telegram o el chat")
        http = self.http_source()
        if http is None:
            raise RuntimeError("el servidor aun no arranca")
        base = f"https://api.telegram.org/bot{token}"
        try:
            if image:
                method = "sendPhoto" if len(image) <= TELEGRAM_PHOTO_MAX else "sendDocument"
                field = "photo" if method == "sendPhoto" else "document"
                r = await http.post(f"{base}/{method}", data={"chat_id": chat, "caption": text, "parse_mode": "HTML"},
                                    files={field: (filename, image, "image/png")}, timeout=60)
            else:
                r = await http.post(f"{base}/sendMessage", json={"chat_id": chat, "text": text, "parse_mode": "HTML",
                                                                 "disable_web_page_preview": True}, timeout=20)
        except Exception as e:
            raise RuntimeError(self._clean(e, [token])) from None
        try:
            data = r.json()
        except ValueError:
            data = {}
        if r.status_code != 200 or not data.get("ok"):
            raise RuntimeError(f"Telegram respondio {r.status_code}: {str(data.get('description') or r.text)[:200]}".replace(token, "***"))

    async def email(self, cfg: Dict[str, Any], parts: Dict[str, str], image: Optional[bytes], filename: str = "apertura.png") -> None:
        for key, name in (("host", "el servidor SMTP"), ("to", "el destinatario")):
            if not cfg.get(key):
                raise ValueError(f"falta {name}")
        msg = EmailMessage()
        msg["Subject"] = parts["subject"]
        # El envio sale siempre desde el usuario (Gmail corta la conexion con un MAIL FROM que no es una direccion).
        # El remitente es una direccion o, sin @, solo el nombre visible (04/12/2026: «ALTAGRACIA_BOT» lo cortaba)
        address = cfg.get("user") if "@" in str(cfg.get("user") or "") else cfg["to"]
        sender = str(cfg.get("sender") or "").strip()
        if "@" in sender:
            # «correo» o «Nombre <correo>» (04/12/2026: con Brevo el usuario no es un remitente verificado)
            name, addr = parseaddr(sender)
            if "@" in addr:
                address, sender = addr, name
        msg["From"] = formataddr((sender, address)) if sender else address
        msg["To"] = cfg["to"]
        msg.set_content(parts["plain"])
        msg.add_alternative(parts["html"], subtype="html")
        if image:
            msg.add_attachment(image, maintype="image", subtype="png", filename=filename)

        password = cfg.get("password") or ""
        gmail = "gmail" in str(cfg.get("host") or "").lower()
        if gmail:
            password = password.replace(" ", "")  # Google la muestra en grupos de 4: «abcd efgh ijkl mnop»
        stage = ["al conectar"]

        def send():
            port = int(cfg.get("port") or 587)
            security = cfg.get("security") or "starttls"
            context = ssl.create_default_context()
            if security == "ssl":
                server = smtplib.SMTP_SSL(cfg["host"], port, timeout=30, context=context)
            else:
                server = smtplib.SMTP(cfg["host"], port, timeout=30)
            try:
                if security == "starttls":
                    stage[0] = "al cifrar (STARTTLS)"
                    server.starttls(context=context)
                if cfg.get("user"):
                    stage[0] = "al iniciar sesión"
                    server.login(cfg["user"], password)
                stage[0] = "al enviar"
                server.send_message(msg, from_addr=cfg.get("user") if "@" in str(cfg.get("user") or "") else address)
            finally:
                try:
                    server.quit()
                except Exception:
                    pass

        try:
            await asyncio.to_thread(send)
        except Exception as e:
            text = f"{stage[0]}: " + self._clean(e, [cfg.get("password") or "", password])
            # Gmail corta (o dice 535) con la clave normal de la cuenta: pide una contrasena de aplicacion de 16 letras
            if gmail and stage[0] == "al iniciar sesión" and not (len(password) == 16 and password.isalpha()):
                text += (" · Gmail pide una «contraseña de aplicación» (16 letras), no la clave de tu cuenta: "
                         "Cuenta de Google › Seguridad › Contraseñas de aplicaciones")
            raise RuntimeError(text[:400]) from None


# ---------- el vigilante ----------
class TradeNotifier:
    def __init__(self, base_dir, bot: Callable[..., Awaitable[Any]], journal, central=None,
                 http_source: Callable[[], Any] = lambda: None, sender: Optional[Sender] = None, clock=now_ms,
                 image_wait_s: float = IMAGE_WAIT_S, image_step_s: float = IMAGE_STEP_S):
        self.base = Path(base_dir)
        self.config_file = self.base / "config.json"
        self.state_file = self.base / "seen.json"
        self.log_file = self.base / "sent.jsonl"
        self.bot, self.journal, self.central, self.clock = bot, journal, central, clock
        self.sender = sender or Sender(http_source)
        self.image_wait_s, self.image_step_s = image_wait_s, image_step_s
        self.config = self._load_config()
        # Lo ya visto: aperturas y cierres. El archivo de antes del 04/12 (solo aperturas) toma los cierres como base
        state = self._load_json(self.state_file)
        if isinstance(state, dict) and isinstance(state.get("open"), dict):
            self.seen: Optional[Dict[str, int]] = state["open"]
            self.closed: Optional[Dict[str, int]] = state.get("closed") if isinstance(state.get("closed"), dict) else None
        else:
            self.seen, self.closed = (state if isinstance(state, dict) else None), None
        self._open_jobs: Dict[str, asyncio.Task] = {}
        self.log: List[Dict[str, Any]] = []
        self._trades: Dict[str, Dict[str, Any]] = {}
        self._task: Optional[asyncio.Task] = None
        self._jobs: set = set()
        self.last_ok: Optional[int] = None
        self.last_error: Optional[str] = None
        if self.log_file.exists():
            for line in self.log_file.read_text(encoding="utf-8").splitlines()[-KEEP_LOG:]:
                try:
                    self.log.append(json.loads(line))
                except ValueError:
                    pass

    # ---------- disco ----------
    @staticmethod
    def _load_json(path: Path):
        if not path.exists():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except ValueError:
            return None

    def _write(self, path: Path, data) -> None:
        self.base.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        tmp.replace(path)

    def _load_config(self) -> Dict[str, Any]:
        cfg = json.loads(json.dumps(DEFAULT_CONFIG))
        saved = self._load_json(self.config_file)
        if isinstance(saved, dict):
            for part in ("telegram", "email", "groups", "events"):
                if isinstance(saved.get(part), dict):
                    cfg[part].update({k: v for k, v in saved[part].items() if k in cfg[part]})
        return cfg

    def public_config(self) -> Dict[str, Any]:
        """Lo que ve la pagina: sin el token ni la clave, solo si estan puestos."""
        t, m = dict(self.config["telegram"]), dict(self.config["email"])
        t["token_set"] = bool(t.pop("token"))
        m["password_set"] = bool(m.pop("password"))
        return {"telegram": t, "email": m, "groups": dict(self.config["groups"]), "events": dict(self.config["events"])}

    def save_config(self, body: Dict[str, Any]) -> Dict[str, Any]:
        """Cambia lo que trae el cuerpo. Un token o una clave vacios dejan el guardado; clear_token/clear_password lo
        borran."""
        cfg = json.loads(json.dumps(self.config))
        t, m, g, ev = body.get("telegram"), body.get("email"), body.get("groups"), body.get("events")
        if isinstance(t, dict):
            if "enabled" in t:
                cfg["telegram"]["enabled"] = bool(t["enabled"])
            if isinstance(t.get("chat_id"), (str, int)):
                cfg["telegram"]["chat_id"] = str(t["chat_id"]).strip()[:64]
            if isinstance(t.get("token"), str) and t["token"].strip():
                token = t["token"].strip()
                if ":" not in token or len(token) > 100 or any(c.isspace() for c in token):
                    raise ValueError("el token de Telegram tiene la forma 123456:ABC... (lo da @BotFather)")
                cfg["telegram"]["token"] = token
            if t.get("clear_token"):
                cfg["telegram"]["token"] = ""
        if isinstance(m, dict):
            if "enabled" in m:
                cfg["email"]["enabled"] = bool(m["enabled"])
            for key, limit in (("host", 120), ("user", 200), ("sender", 200), ("to", 500)):
                if isinstance(m.get(key), str):
                    cfg["email"][key] = m[key].strip()[:limit]
            if "port" in m:
                port = _num(m["port"])
                if port is None or not (1 <= port <= 65535):
                    raise ValueError("puerto SMTP invalido")
                cfg["email"]["port"] = int(port)
            if "security" in m:
                if m["security"] not in SECURITY:
                    raise ValueError("seguridad: starttls, ssl o none")
                cfg["email"]["security"] = m["security"]
            if isinstance(m.get("password"), str) and m["password"]:
                cfg["email"]["password"] = m["password"][:200]
            if m.get("clear_password"):
                cfg["email"]["password"] = ""
        if isinstance(g, dict):
            for key in GROUPS:
                if key in g:
                    cfg["groups"][key] = bool(g[key])
        if isinstance(ev, dict):
            for key in ("open", "close"):
                if key in ev:
                    cfg["events"][key] = bool(ev[key])
        if cfg["telegram"]["enabled"] and not (cfg["telegram"]["token"] and cfg["telegram"]["chat_id"]):
            raise ValueError("para encender Telegram faltan el token del bot y el chat")
        if cfg["email"]["enabled"] and not (cfg["email"]["host"] and cfg["email"]["to"]):
            raise ValueError("para encender el correo faltan el servidor SMTP y el destinatario")
        self.config = cfg
        self._write(self.config_file, cfg)
        return self.public_config()

    def _record(self, entry: Dict[str, Any]) -> None:
        self.log.append(entry)
        del self.log[:-KEEP_LOG]
        self.base.mkdir(parents=True, exist_ok=True)
        with self.log_file.open("a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    # ---------- una vuelta ----------
    async def poll(self) -> List[tuple]:
        """Lee el bot una vez y devuelve lo nuevo desde la ultima vuelta: ("open", trade_id) y ("close", trade_id), ya
        anotado como visto. La primera vez todo es linea de base."""
        data = await self.bot("GET", "/api/journal/trades", params={"days": 3})
        trades = {t["trade_id"]: t for t in (data.get("trades") or []) if isinstance(t, dict) and t.get("trade_id")}
        self._trades = trades
        self.last_ok, self.last_error = self.clock(), None
        first, first_closed = self.seen is None, self.closed is None
        if first:
            self.seen = {}
        if first_closed:
            self.closed = {}
        now = self.clock()
        new: List[tuple] = []
        for tid, t in trades.items():
            if tid not in self.seen:
                self.seen[tid] = now
                if not (first or t.get("pre_existing") or not t.get("opened_at") or now - t["opened_at"] > FRESH_MS):
                    new.append(("open", tid))   # visto mas tarde (la suite estaba cerrada): ya paso
            if t.get("status") == "closed" and tid not in self.closed:
                self.closed[tid] = now
                if not (first_closed or not t.get("closed_at") or now - t["closed_at"] > FRESH_MS):
                    new.append(("close", tid))
        for book in (self.seen, self.closed):
            if len(book) > KEEP_SEEN:
                for tid in sorted(book, key=book.get)[: len(book) - KEEP_SEEN]:
                    del book[tid]
        if first or first_closed or new:
            self._write(self.state_file, {"open": self.seen, "closed": self.closed})
        return new

    def _reading(self, trade: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        if self.central is None or str(trade.get("origin") or "").upper() != "CENTRAL":
            return None
        try:
            return self.central.order_reading(trade.get("open_order_id"), trade.get("open_order_link_id"), trade.get("opened_at"))
        except Exception:
            return None

    def _merged(self, tid: str) -> Optional[Dict[str, Any]]:
        t = self._trades.get(tid)
        if t is None:
            return None
        return self.journal.merge([json.loads(json.dumps(t))])[0]

    def _image_bytes(self, trade: Dict[str, Any], kinds=("open", "decision")) -> Optional[bytes]:
        images = trade.get("images") or []
        pick = next((i for k in kinds for i in images if i.get("kind") == k), None)
        if not pick or "/" not in str(pick.get("image")):
            return None
        path = self.journal.image_path(*pick["image"].split("/", 1))
        try:
            return path.read_bytes() if path else None
        except OSError:
            return None

    async def _wait_image(self, tid: str, trade: Dict[str, Any], kind: str) -> Dict[str, Any]:
        waited = 0.0
        while waited < self.image_wait_s:
            if any(i.get("kind") == kind for i in (trade.get("images") or [])):
                break
            await asyncio.sleep(self.image_step_s)
            waited += self.image_step_s
            trade = self._merged(tid) or trade
        return trade

    async def _send(self, out: Dict[str, Any], channels: List[str], tg_text: str, mail: Dict[str, str], image) -> Dict[str, Any]:
        cfg = self.config
        for channel in channels:
            for attempt in (1, 2):
                try:
                    name = "cierre.png" if out.get("event") == "close" else "apertura.png"
                    if channel == "telegram":
                        await self.sender.telegram(cfg["telegram"], tg_text, image, name)
                    else:
                        await self.sender.email(cfg["email"], mail, image, name)
                    out[channel] = "enviado"
                    break
                except Exception as e:
                    out[channel] = f"falló: {e}"[:300]
                    if attempt == 1:
                        await asyncio.sleep(10)
        self._record(out)
        return out

    def _channels(self, trade: Dict[str, Any], group: str, event: str) -> List[str]:
        cfg = self.config
        if not cfg["events"].get(event, True) or not cfg["groups"].get(group, True):
            return []
        return [c for c in ("telegram", "email") if cfg[c]["enabled"]]

    async def handle(self, tid: str) -> Dict[str, Any]:
        """Apertura: espera la imagen de apertura (el SL secuencial tambien llega en esos segundos) y manda los avisos."""
        trade = self._merged(tid)
        if trade is None:
            return {}
        group = group_of(trade, self._reading(trade))
        channels = self._channels(trade, group, "open")
        if not channels:
            return {}
        trade = await self._wait_image(tid, trade, "open")
        info = summary(trade, group, self._reading(trade))
        image = self._image_bytes(trade, ("open", "decision"))
        out = {"at": self.clock(), "event": "open", "trade_id": tid, "symbol": trade.get("symbol"), "side": trade.get("side"),
               "group": group, "image": bool(image)}
        return await self._send(out, channels, telegram_text(trade, group, info, bool(image)), email_parts(trade, group, info), image)

    async def handle_close(self, tid: str) -> Dict[str, Any]:
        """Cierre: despues del aviso de su apertura (si sigue en camino), espera la imagen de cierre y manda los avisos."""
        opening = self._open_jobs.get(tid)
        if opening is not None and not opening.done():
            try:
                await opening
            except Exception:
                pass
        trade = self._merged(tid)
        if trade is None:
            return {}
        group = group_of(trade, self._reading(trade))
        channels = self._channels(trade, group, "close")
        if not channels:
            return {}
        trade = await self._wait_image(tid, trade, "close")
        info = close_summary(trade, group)
        image = self._image_bytes(trade, ("close",))
        out = {"at": self.clock(), "event": "close", "trade_id": tid, "symbol": trade.get("symbol"), "side": trade.get("side"),
               "group": group, "image": bool(image), "pnl": info["pnl"], "r": info["r"]}
        return await self._send(out, channels, close_telegram_text(trade, group, info, bool(image)),
                                close_email_parts(trade, group, info), image)

    def _spawn(self, kind: str, tid: str) -> None:
        job = asyncio.create_task(self.handle(tid) if kind == "open" else self.handle_close(tid))
        self._jobs.add(job)
        job.add_done_callback(self._jobs.discard)
        if kind == "open":
            self._open_jobs[tid] = job
            job.add_done_callback(lambda _j, t=tid: self._open_jobs.pop(t, None))

    async def _loop(self) -> None:
        while True:
            try:
                for kind, tid in await self.poll():
                    self._spawn(kind, tid)
            except asyncio.CancelledError:
                raise
            except Exception as e:
                self.last_error = (getattr(e, "detail", None) or f"{type(e).__name__}: {e}")
                self.last_error = str(self.last_error)[:200]
            await asyncio.sleep(POLL_SECONDS)

    def start(self) -> None:
        if self._task is None:
            self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        for job in list(self._jobs):
            job.cancel()
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def test(self, channel: str) -> Dict[str, Any]:
        """Un aviso de prueba por un canal, con lo guardado (encendido o no)."""
        trade = {"trade_id": "prueba", "symbol": "BTCUSDT", "side": "Buy", "size": 0.01, "entry": 97000, "stop_loss": 96000,
                 "take_profit": 99000, "opened_at": self.clock(), "origin": "MANUAL", "account": "Prueba", "mode": "demo",
                 "decision": {"order": {"type": "Limit", "entry": 97000, "stop": 96000, "target": 99000, "risk": 10},
                              "note": "Aviso de prueba de la suite: no es un trade."}}
        info = summary(trade, "manual")
        if channel == "telegram":
            await self.sender.telegram(self.config["telegram"], "🧪 <b>Prueba</b>\n" + telegram_text(trade, "manual", info, False), None)
        elif channel == "email":
            parts = email_parts(trade, "manual", info)
            parts["subject"] = "[Altagracia] Prueba de avisos"
            await self.sender.email(self.config["email"], parts, None)
        else:
            raise ValueError("canal: telegram o email")
        return {"channel": channel, "status": "enviado"}

    def status(self) -> Dict[str, Any]:
        return {"running": self._task is not None, "last_ok": self.last_ok, "last_error": self.last_error,
                "baseline": self.seen is not None, "pending": len(self._jobs), "sent": list(reversed(self.log[-20:]))}


def make_router(notifier: TradeNotifier) -> APIRouter:
    r = APIRouter()

    @r.get("/api/notify")
    async def get_notify():
        return {"success": True, "config": notifier.public_config(), "status": notifier.status()}

    @r.post("/api/notify/config")
    async def save_notify(request: Request):
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="cuerpo JSON invalido")
        if not isinstance(body, dict) or body.get("confirm") != CONFIRM_SAVE:
            raise HTTPException(status_code=400, detail=f"falta confirm={CONFIRM_SAVE}")
        try:
            return {"success": True, "config": notifier.save_config(body)}
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))

    @r.post("/api/notify/test")
    async def test_notify(request: Request):
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="cuerpo JSON invalido")
        if not isinstance(body, dict) or body.get("confirm") != CONFIRM_TEST:
            raise HTTPException(status_code=400, detail=f"falta confirm={CONFIRM_TEST}")
        try:
            return {"success": True, **(await notifier.test(str(body.get("channel"))))}
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=502, detail=str(e)[:300])

    return r
