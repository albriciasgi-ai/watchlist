# Pruebas sin conexion del aviso de posiciones abiertas por Telegram y correo (trade_notify.py, 04/12/2026).
# El bot, Telegram y el servidor de correo nunca reciben nada: los reemplazan fake_bot, httpx.MockTransport y un SMTP
# falso. Uso, desde 12.AltagraciaTradingSuite\server:  C:\Python314\python.exe -B tests\notify_checks.py
import asyncio
import json
import shutil
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE))
TMP = Path(tempfile.mkdtemp(prefix="suite_notify_checks_"))

import httpx  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import trade_notify  # noqa: E402
from journal_store import JournalStore  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 200
NOW = int(time.time() * 1000)
TRADES = []


async def fake_bot(method, path, **kw):
    assert method == "GET" and path == "/api/journal/trades"
    return {"trades": json.loads(json.dumps(TRADES))}


class FakeSender:
    def __init__(self):
        self.sent = []
        self.fail = set()

    async def telegram(self, cfg, text, image, filename="apertura.png"):
        if "telegram" in self.fail:
            raise RuntimeError("caido")
        self.sent.append(("telegram", text, image, filename))

    async def email(self, cfg, parts, image, filename="apertura.png"):
        self.sent.append(("email", parts, image, filename))


class FakeCentral:
    def order_reading(self, order_id=None, order_link_id=None, at=None):
        if order_id == "auto-1":
            return {"action": {"via": "auto", "price": 50.1, "stop_from": "atr"},
                    "signal": {"name": "Impulso", "v": 3, "tf": "15m", "close": 50.0}}
        if order_id == "ticket-1":
            return {"action": {"via": "ticket"}, "signal": {"name": "FVG", "v": 1, "tf": "1h", "close": 2.5}}
        return None


def trade(tid, origin, opened=None, **more):
    return {"trade_id": tid, "symbol": more.pop("symbol", "BTCUSDT"), "side": more.pop("side", "Buy"), "size": 0.01,
            "entry": 97000.0, "stop_loss": 96000.0, "take_profit": 99000.0, "leverage": 10, "opened_at": opened or NOW,
            "pre_existing": False, "origin": origin, "pattern": more.pop("pattern", None), "account": "Demo 1", "mode": "demo",
            "status": "open", **more}


async def main():
    journal = JournalStore(TMP / "journal")
    sender = FakeSender()
    clock = lambda: NOW + 1000  # noqa: E731
    n = trade_notify.TradeNotifier(TMP / "notify", fake_bot, journal, central=FakeCentral(), sender=sender, clock=clock,
                                   image_wait_s=0.2, image_step_s=0.05)

    # ---------- configuracion ----------
    pub = n.public_config()
    check("de fabrica todo apagado y sin secretos", not pub["telegram"]["enabled"] and not pub["email"]["enabled"]
          and "token" not in pub["telegram"] and "password" not in pub["email"])
    try:
        n.save_config({"telegram": {"enabled": True}})
        check("no enciende Telegram sin token", False)
    except ValueError:
        check("no enciende Telegram sin token", True)
    try:
        n.save_config({"telegram": {"token": "malo"}})
        check("rechaza un token sin la forma de BotFather", False)
    except ValueError:
        check("rechaza un token sin la forma de BotFather", True)
    pub = n.save_config({"telegram": {"enabled": True, "token": "123:ABC", "chat_id": "555"},
                         "email": {"enabled": True, "host": "smtp.x", "port": 465, "security": "ssl", "user": "u",
                                   "password": "secreta", "to": "yo@x"}})
    check("guarda y no devuelve los secretos", pub["telegram"]["token_set"] and pub["email"]["password_set"]
          and "secreta" not in json.dumps(pub) and "123:ABC" not in json.dumps(pub))
    n.save_config({"telegram": {"token": ""}, "email": {"password": ""}})
    check("un secreto vacio deja el guardado", n.config["telegram"]["token"] == "123:ABC" and n.config["email"]["password"] == "secreta")
    n2 = trade_notify.TradeNotifier(TMP / "notify", fake_bot, journal, sender=sender, clock=clock)
    check("la configuracion queda en disco", n2.config["email"]["port"] == 465 and n2.config["telegram"]["chat_id"] == "555")

    # ---------- linea de base: lo que ya estaba no se avisa ----------
    TRADES[:] = [trade("viejo", "MANUAL")]
    check("la primera vuelta es linea de base", await n.poll() == [])
    TRADES.append(trade("pre", "anterior", pre_existing=True))
    TRADES.append(trade("tarde", "MANUAL", opened=NOW - 20 * 60_000))
    check("ni las anteriores ni las vistas tarde", await n.poll() == [])

    # ---------- manual con imagen de apertura ----------
    TRADES.append(trade("m1", "MANUAL"))
    new = await n.poll()
    check("detecta la apertura nueva", new == [("open", "m1")], new)
    path = journal.save_image("s1", PNG)
    journal.add_context({"kind": "decision", "symbol": "BTCUSDT", "side": "Buy", "at": NOW - 30_000, "note": "rebote en el POC",
                         "order": {"type": "Limit", "entry": 97000, "stop": 96000, "target": 99000, "risk": 10},
                         "levels": [{"label": "POC", "price": 96950, "role": "entrada"}]})
    journal.add_context({"kind": "open", "symbol": "BTCUSDT", "side": "Buy", "at": NOW + 500, "image": path})
    out = await n.handle("m1")
    tg = [s for s in sender.sent if s[0] == "telegram"]
    em = [s for s in sender.sent if s[0] == "email"]
    check("Telegram con la imagen de apertura", tg and tg[-1][2] == PNG and "BTCUSDT" in tg[-1][1] and "Manual" in tg[-1][1])
    check("correo con la orden, la nota y los niveles", em and "Limit" in em[-1][1]["plain"] and "rebote en el POC" in em[-1][1]["plain"]
          and "POC" in em[-1][1]["plain"] and "riesgo 10.00 USDT" in em[-1][1]["plain"] and em[-1][2] == PNG, em and em[-1][1]["plain"])
    check("anota lo enviado", out.get("telegram") == "enviado" and out.get("email") == "enviado" and n.status()["sent"][0]["trade_id"] == "m1")

    # ---------- automatica, sin imagen: sale el texto ----------
    sender.sent.clear()
    TRADES.append(trade("a1", "CENTRAL", symbol="SOLUSDT", side="Sell", pattern="Impulso v3", open_order_id="auto-1"))
    check("detecta la automatica", await n.poll() == [("open", "a1")])
    out = await n.handle("a1")
    tg = [s for s in sender.sent if s[0] == "telegram"]
    em = [s for s in sender.sent if s[0] == "email"]
    check("automatica: grupo y aviso sin imagen", out["group"] == "auto" and tg and tg[0][2] is None and "sin imagen" in tg[0][1]
          and "SHORT" in tg[0][1], out)
    check("automatica: la senal de la central en el correo", em and "Impulso v3 · vela de 15m" in em[0][1]["plain"]
          and "Market" in em[0][1]["plain"], em and em[0][1]["plain"])

    # ---------- semiautomatica apagada por grupo ----------
    sender.sent.clear()
    n.save_config({"groups": {"semi": False}})
    TRADES.append(trade("t1", "CENTRAL", symbol="ETHUSDT", open_order_id="ticket-1"))
    await n.poll()
    out = await n.handle("t1")
    check("un grupo apagado no avisa", out == {} and not sender.sent)
    n.save_config({"groups": {"semi": True}})

    # ---------- un canal que falla no tapa el otro ----------
    sender.sent.clear()
    sender.fail.add("telegram")
    TRADES.append(trade("o1", "WATCHLIST", symbol="XRPUSDT"))
    await n.poll()
    task = asyncio.create_task(n.handle("o1"))
    await asyncio.sleep(0)
    out = await asyncio.wait_for(task, 30)
    check("Telegram falla y el correo sale", out["telegram"].startswith("falló") and out["email"] == "enviado"
          and out["group"] == "other", out)
    sender.fail.clear()

    # ---------- canales apagados: nada ----------
    sender.sent.clear()
    n.save_config({"telegram": {"enabled": False}, "email": {"enabled": False}})
    TRADES.append(trade("x1", "MANUAL", symbol="ADAUSDT"))
    await n.poll()
    check("sin canales no envia", await n.handle("x1") == {} and not sender.sent)

    # ---------- cierres (04/12): mismo formato que la apertura ----------
    n.save_config({"telegram": {"enabled": True}, "email": {"enabled": True}})
    sender.sent.clear()
    m1 = next(t for t in TRADES if t["trade_id"] == "m1")
    m1.update(status="closed", exit=99000.0, pnl=19.5, r=1.95, closed_at=NOW + 30_000, duration_min=10.0,
              initial_stop_loss=96000.0, initial_take_profit=99000.0, closed_qty=0.01, risk=10.0)
    check("detecta el cierre", await n.poll() == [("close", "m1")])
    check("un cierre se avisa una sola vez", await n.poll() == [])
    shot = journal.save_image("s1", PNG + b"cierre")
    journal.add_context({"kind": "close", "symbol": "BTCUSDT", "side": "Buy", "at": NOW + 30_500, "image": shot})
    out = await n.handle_close("m1")
    tg = [x for x in sender.sent if x[0] == "telegram"]
    em = [x for x in sender.sent if x[0] == "email"]
    check("cierre: Telegram con la imagen de cierre y el resultado", tg and tg[0][2] == PNG + b"cierre" and "posición cerrada" in tg[0][1]
          and "+19.50 USDT" in tg[0][1] and "+1.95 R" in tg[0][1] and "Objetivo (TP)" in tg[0][1], tg and tg[0][1])
    check("cierre: correo con asunto, salida y duración", em and em[0][1]["subject"].startswith("[Altagracia] Cerrada: Long BTCUSDT +19.50 USDT")
          and "Salida: 99,000.00" in em[0][1]["plain"] and "Duración: 10 min" in em[0][1]["plain"] and em[0][2] == PNG + b"cierre",
          em and em[0][1]["plain"])
    check("cierre: la imagen se llama cierre.png", tg[0][3] == "cierre.png" and em[0][3] == "cierre.png")
    check("cierre: anotado como cierre con su P&L", out["event"] == "close" and out["pnl"] == 19.5 and n.status()["sent"][0]["event"] == "close")

    sender.sent.clear()
    a1 = next(t for t in TRADES if t["trade_id"] == "a1")
    a1.update(status="closed", exit=50.2, pnl=-1.0, r=-1.0, closed_at=NOW + 700_000, duration_min=95, stop_loss=50.2)
    await n.poll()
    out = await n.handle_close("a1")
    tg = [x for x in sender.sent if x[0] == "telegram"]
    check("cierre en pérdida sin imagen: por el stop, sin imagen", out["group"] == "auto" and tg and tg[0][2] is None
          and "❌" in tg[0][1] and "Stop (SL)" in tg[0][1] and "1.6 h" in tg[0][1], tg and tg[0][1])

    sender.sent.clear()
    n.save_config({"events": {"close": False}})
    x1 = next(t for t in TRADES if t["trade_id"] == "x1")
    x1.update(status="closed", exit=1.0, pnl=0.1, closed_at=NOW + 800_000)
    await n.poll()
    check("con los cierres apagados no avisa el cierre", await n.handle_close("x1") == {} and not sender.sent)
    n.save_config({"events": {"close": True}})

    # abre y cierra entre dos lecturas: la apertura sale primero
    sender.sent.clear()
    TRADES.append(trade("q1", "MANUAL", symbol="DOGEUSDT", status="closed", exit=1.0, pnl=0.5, closed_at=NOW + 900_000))
    new = await n.poll()
    check("abre y cierra entre dos lecturas: apertura y cierre", new == [("open", "q1"), ("close", "q1")], new)
    for kind, tid in new:
        n._spawn(kind, tid)
    await asyncio.gather(*list(n._jobs))
    order = [("posición abierta" in x[1]) for x in sender.sent if x[0] == "telegram"]
    check("la apertura se avisa antes que el cierre", order == [True, False], order)

    # el archivo de antes (solo aperturas) toma los cierres como base: no avisa cierres viejos
    (TMP / "notify2").mkdir()
    (TMP / "notify2" / "seen.json").write_text(json.dumps({t["trade_id"]: NOW for t in TRADES}), encoding="utf-8")
    n3 = trade_notify.TradeNotifier(TMP / "notify2", fake_bot, journal, sender=sender, clock=clock)
    check("el estado viejo toma los cierres como base", await n3.poll() == [] and n3.closed and "m1" in n3.closed)

    # ---------- el Sender real contra un Telegram falso ----------
    calls = []

    def tg_handler(request):
        calls.append(request)
        if "badtoken" in str(request.url):
            return httpx.Response(401, json={"ok": False, "description": "Unauthorized"})
        return httpx.Response(200, json={"ok": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(tg_handler)) as http:
        real = trade_notify.Sender(lambda: http)
        await real.telegram({"token": "1:tok", "chat_id": "9"}, "hola", PNG)
        await real.telegram({"token": "1:tok", "chat_id": "9"}, "hola", None)
        check("Telegram: foto por sendPhoto y texto por sendMessage", str(calls[0].url).endswith("/sendPhoto")
              and str(calls[1].url).endswith("/sendMessage") and b"apertura.png" in calls[0].content)
        try:
            await real.telegram({"token": "1:badtoken", "chat_id": "9"}, "hola", None)
            check("un token malo da error sin mostrarlo", False)
        except RuntimeError as e:
            check("un token malo da error sin mostrarlo", "badtoken" not in str(e) and "401" in str(e), str(e))

    # ---------- el Sender real contra un SMTP falso ----------
    seen = {}

    class FakeSMTP:
        def __init__(self, host, port, timeout=None, context=None):
            seen.update(host=host, port=port, ssl=context is not None and not hasattr(self, "_plain"))

        def starttls(self, context=None):
            seen["starttls"] = True

        def login(self, user, password):
            seen["login"] = (user, password)
            if password == "clave-normal1":
                raise trade_notify.smtplib.SMTPServerDisconnected("Connection unexpectedly closed")

        def send_message(self, msg, from_addr=None):
            seen["msg"], seen["from_addr"] = msg, from_addr

        def quit(self):
            pass

    orig = (trade_notify.smtplib.SMTP, trade_notify.smtplib.SMTP_SSL)
    trade_notify.smtplib.SMTP = trade_notify.smtplib.SMTP_SSL = FakeSMTP
    try:
        real = trade_notify.Sender(lambda: None)
        parts = trade_notify.email_parts(trade("z", "MANUAL"), "manual", trade_notify.summary(trade("z", "MANUAL"), "manual"))
        await real.email({"host": "smtp.x", "port": 587, "security": "starttls", "user": "u", "password": "p", "to": "a@b"}, parts, PNG)
        msg = seen["msg"]
        check("correo: STARTTLS, login, asunto y adjunto", seen.get("starttls") and seen["login"] == ("u", "p")
              and "Abierta: Long BTCUSDT" in msg["Subject"] and any(p.get_filename() == "apertura.png" for p in msg.iter_attachments()))
        await real.email({"host": "smtp.x", "port": 587, "security": "starttls", "user": "bot@gmail.com", "password": "p",
                          "sender": "ALTAGRACIA_BOT", "to": "a@b"}, parts, None)
        check("correo: un remitente sin @ es solo el nombre; el envio sale del usuario",
              seen["msg"]["From"] == "ALTAGRACIA_BOT <bot@gmail.com>" and seen["from_addr"] == "bot@gmail.com", (seen["msg"]["From"], seen["from_addr"]))
        await real.email({"host": "smtp.x", "port": 587, "security": "starttls", "user": "bot@gmail.com", "password": "p",
                          "sender": "otro@x.com", "to": "a@b"}, parts, None)
        check("correo: un remitente con @ va en From y el envio sigue saliendo del usuario",
              seen["msg"]["From"] == "otro@x.com" and seen["from_addr"] == "bot@gmail.com")
        await real.email({"host": "smtp-relay.brevo.com", "port": 587, "security": "starttls", "user": "c6@smtp-brevo.com",
                          "password": "k", "sender": "ALTAGRACIA_BOT <yo@gmail.com>", "to": "a@b"}, parts, None)
        check("correo: «Nombre <correo>» da el nombre y la direccion del remitente",
              seen["msg"]["From"] == "ALTAGRACIA_BOT <yo@gmail.com>" and seen["from_addr"] == "c6@smtp-brevo.com", seen["msg"]["From"])
        await real.email({"host": "smtp.gmail.com", "port": 587, "security": "starttls", "user": "bot@gmail.com",
                          "password": "abcd efgh ijkl mnop", "to": "a@b"}, parts, None)
        check("Gmail: la contraseña de aplicación va sin los espacios", seen["login"] == ("bot@gmail.com", "abcdefghijklmnop"))
        try:
            await real.email({"host": "smtp.gmail.com", "port": 587, "security": "starttls", "user": "bot@gmail.com",
                              "password": "clave-normal1", "to": "a@b"}, parts, None)
            check("Gmail con la clave normal: dice el paso y pide la de aplicación", False)
        except RuntimeError as e:
            check("Gmail con la clave normal: dice el paso y pide la de aplicación",
                  str(e).startswith("al iniciar sesión") and "contraseña de aplicación" in str(e) and "clave-normal1" not in str(e), str(e))
    finally:
        trade_notify.smtplib.SMTP, trade_notify.smtplib.SMTP_SSL = orig

    # ---------- rutas ----------
    app = FastAPI()
    app.include_router(trade_notify.make_router(n))
    c = TestClient(app)
    r = c.get("/api/notify")
    check("GET /api/notify sin secretos", r.status_code == 200 and "secreta" not in r.text and "123:ABC" not in r.text)
    check("guardar pide su palabra", c.post("/api/notify/config", json={"groups": {}}).status_code == 400)
    r = c.post("/api/notify/config", json={"confirm": "GUARDAR_AVISOS", "groups": {"auto": False}})
    check("guardar con su palabra", r.status_code == 200 and r.json()["config"]["groups"]["auto"] is False)
    check("probar pide su palabra", c.post("/api/notify/test", json={"channel": "email"}).status_code == 400)
    r = c.post("/api/notify/test", json={"confirm": "ENVIAR_AVISO_PRUEBA", "channel": "email"})
    check("prueba de correo", r.status_code == 200 and sender.sent[-1][1]["subject"] == "[Altagracia] Prueba de avisos", r.text)


try:
    asyncio.run(main())
finally:
    shutil.rmtree(TMP, ignore_errors=True)

ok = sum(1 for _, c in results if c)
print(f"\n{ok}/{len(results)} pruebas pasan")
sys.exit(0 if ok == len(results) else 1)
