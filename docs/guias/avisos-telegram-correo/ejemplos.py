# Arma los ejemplos de la guía de avisos (04/12/2026) con las mismas funciones que usa el servidor de la suite
# (trade_notify.py): el mensaje de Telegram de una apertura y de un cierre, y los dos correos. Escribe ejemplos/*.html,
# que capturar.cjs convierte en imágenes. El trade es un ejemplo (un Long de SOLUSDT en Demo); la imagen del gráfico,
# ejemplos/grafico.jpg, es una del journal de ese tipo de trade.
# Uso, desde la raíz del repositorio:  C:\Python314\python.exe -B docs\guias\avisos-telegram-correo\ejemplos.py
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / "12.AltagraciaTradingSuite" / "server"))
import trade_notify as tn  # noqa: E402

OPENED = int(time.mktime((2026, 12, 4, 10, 55, 2, 0, 0, -1)) * 1000)
TRADE = {
    "trade_id": "SOLUSDT-Buy-ejemplo", "symbol": "SOLUSDT", "side": "Buy", "size": 17.8, "entry": 64.53, "stop_loss": 63.97,
    "take_profit": 65.53, "leverage": 10, "opened_at": OPENED, "origin": "MANUAL", "pattern": "MANUAL_MARKET",
    "account": "Cuenta principal", "mode": "demo",
    "decision": {"order": {"type": "Market", "entry": 64.53, "stop": 63.97, "target": 65.53, "risk": 10},
                 "note": "Rebote en el soporte de la mañana con delta comprador.", "frame": "5m",
                 "levels": [{"label": "Soporte", "price": 64.2, "role": "entrada"}]},
}
CLOSED = {**TRADE, "status": "closed", "exit": 65.53, "pnl": 17.4, "r": 1.74, "closed_at": OPENED + 47 * 60000,
          "duration_min": 47, "initial_stop_loss": 63.97, "initial_take_profit": 65.53, "closed_qty": 17.8, "risk": 9.97}

CSS = """<style>
body { margin: 0; padding: 18px; background: #E6EBEE; font-family: 'Segoe UI', system-ui, sans-serif; }
.tg { width: 430px; background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,.15); }
.tg img { display: block; width: 100%; }
.tg .cap { padding: 8px 12px 6px; font-size: 14px; line-height: 1.38; white-space: pre-wrap; color: #000; }
.tg .t { text-align: right; font-size: 11px; color: #8A9099; padding: 0 10px 6px; }
.tg.no-img { padding-top: 4px; }
.mail { width: 640px; background: #fff; border-radius: 6px; box-shadow: 0 1px 3px rgba(0,0,0,.15); }
.mail .head { padding: 12px 18px; border-bottom: 1px solid #ECEDEF; font-size: 13px; color: #3A4049; }
.mail .head b { font-size: 16px; color: #1F2328; display: block; margin-bottom: 4px; }
.mail .body { padding: 14px 18px; }
.mail .att { margin: 0 18px 14px; display: inline-flex; gap: 8px; align-items: center; border: 1px solid #DADCE0; border-radius: 6px; padding: 6px 10px; font-size: 12px; color: #3A4049; }
</style>"""


def telegram(name, text, with_image, hour="10:55"):
    img = '<img src="grafico.jpg">' if with_image else ""
    page = (f"<!doctype html><meta charset='utf-8'>{CSS}<div class='tg {'' if with_image else 'no-img'}' id='cap'>{img}"
            f"<div class='cap'>{text}</div><div class='t'>{hour}</div></div>")
    (HERE / "ejemplos" / f"{name}.html").write_text(page, encoding="utf-8")


def email(name, parts):
    page = (f"<!doctype html><meta charset='utf-8'>{CSS}<div class='mail' id='cap'><div class='head'><b>{tn.html.escape(parts['subject'])}</b>"
            f"De: Altagracia &lt;tu-correo@gmail.com&gt; · Para: tu-correo@gmail.com</div><div class='body'>{parts['html']}</div>"
            f"<div class='att'>🖼 {"cierre" if "Cerrada" in parts["subject"] else "apertura"}.png</div></div>")
    (HERE / "ejemplos" / f"{name}.html").write_text(page, encoding="utf-8")


info = tn.summary(TRADE, "manual")
telegram("tg-apertura", tn.telegram_text(TRADE, "manual", info, True), True)
email("correo-apertura", tn.email_parts(TRADE, "manual", info))
cinfo = tn.close_summary(CLOSED, "manual")
telegram("tg-cierre", tn.close_telegram_text(CLOSED, "manual", cinfo, True), True, "11:42")
email("correo-cierre", tn.close_email_parts(CLOSED, "manual", cinfo))
print("ok")
