# Pruebas sin conexion de la semiautomatica de la central de estrategias (28/11/2026), contra un bot falso:
#   - de fabrica todo esta apagado; encender y armar un ticket piden la palabra, apagar no;
#   - con el ticket listo, la senal envia una orden a mercado con stop y objetivo por el camino del panel, con origen
#     CENTRAL, la estrategia y su version, y la clave de la senal;
#   - cada freno deja la senal en solo aviso: ticket o interruptor apagados, lado, tarde, hueco, order flow atrasado,
#     bloques que no cuentan, precio alejado, posicion u orden en la moneda, bot en pausa o sin respuesta, tope del dia;
#   - un "no" del bot queda como fallida; sin respuesta, como desconocida, y cuenta para el tope;
#   - de punta a punta con el vigilante: cada senal se anota con lo que se hizo y nunca se envia dos veces;
#   - un ticket vale hasta que se quita: no vence;
#   - la automatica (02/12): un interruptor por estrategia armada, con la salida de la version, en todas sus monedas; un
#     ticket manda sobre ella; solo con una cuenta Demo de Bybit (paper de Alpaca en acciones con el bot); largo y corto
#     en la misma vela no abren ninguno, con ticket o en automatica.
# El bot real y Bybit nunca reciben nada. Uso, desde server:  C:\Python314\python.exe -B tests\kitchen_auto_checks.py
import asyncio
import json
import os
import random
import shutil
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="suite_kauto_"))
os.environ["SUITE_DATA_DIR"] = str(TMP / "data")
os.environ["SUITE_ORDERFLOW_DATA"] = str(TMP / "orderflow")
os.environ["ORDERFLOW_STRATEGIES"] = str(TMP / "strategies")
os.environ["SUITE_RECORD"] = "0"
os.environ["SUITE_OFFICIAL"] = "0"
os.environ["SUITE_SWING"] = "0"
os.environ["SUITE_BOT_URL"] = "http://127.0.0.1:9"  # nadie escucha: el bot real nunca recibe nada
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from fastapi import HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
import main  # noqa: E402
import kitchen  # noqa: E402
import kitchen_store  # noqa: E402
import kitchen_auto as ka  # noqa: E402
import kitchen_watch as kw  # noqa: E402

results = []


def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASA  " if cond else "FALLA ") + name + (f"  [{detail}]" if detail and not cond else ""))


M15 = 900_000
START = 1_767_225_600_000   # 2026-01-01 00:00 UTC


class Bot:
    """El bot falso: anota lo que recibe y responde segun su estado."""
    def __init__(self):
        self.calls, self.paused, self.positions, self.orders, self.fail, self.answer = [], False, [], [], None, None
        self.mode, self.stock_mode = "demo", "paper"     # la cuenta activa de Bybit y la de Alpaca

    async def __call__(self, method, path, **kw):
        self.calls.append((method, path, kw.get("json"), kw.get("params")))
        if self.fail and (path == self.fail[0] or self.fail[0] == "*"):
            raise HTTPException(status_code=self.fail[1], detail="fallo de prueba")
        if path == "/api/status":
            return {"trading_paused": self.paused, "mode": self.mode,
                    "account": {"name": "Prueba", "mode": self.mode} if self.mode else None}
        if path == "/api/stocks/status":
            return {"success": True, "mode": self.stock_mode, "account": {"mode": self.stock_mode} if self.stock_mode else None}
        if path == "/api/positions":
            return {"success": True, "positions": self.positions}
        if path == "/api/orders/open":
            return {"success": True, "orders": self.orders}
        if path == "/api/trade/manual":
            return self.answer or {"success": True, "status": "success", "order_id": f"o{len(self.trades())}", "order_link_id": "l1"}
        return {"success": True}

    def trades(self):
        return [c[2] for c in self.calls if c[1] == "/api/trade/manual"]


bot = Bot()
price = {"BTCUSDT": 100.0, "ETHUSDT": 100.0}


async def last_price(symbol):
    if price[symbol] is None:
        raise RuntimeError("sin precio")
    return price[symbol]


class Clock:
    ms = START + 1000 * M15 + 5000

    def __call__(self):
        return self.ms


clock = Clock()


def make_candles(count, seed):
    rnd = random.Random(seed)
    rows, p, drift = [], 100.0, 0.0
    for i in range(count):
        if i % 60 == 0:
            drift = (rnd.random() - 0.5) * 0.01
        o = p
        c = o * (1 + drift + (rnd.random() - 0.5) * 0.02)
        vol = (100 + rnd.random() * 900) * (4 if rnd.random() < 0.1 else 0.3 if rnd.random() < 0.2 else 1)
        rows.append({"timestamp": START + i * M15, "open": o, "high": max(o, c) * 1.003, "low": min(o, c) * 0.997, "close": c, "volume": vol})
        p = c
    return rows


ALL = {"BTCUSDT": make_candles(1300, 1), "ETHUSDT": make_candles(1300, 2)}


async def fetch_full(symbol, interval, days):
    return [r for r in ALL[symbol] if r["timestamp"] <= clock.ms]


async def fetch_recent(symbol, interval, limit):
    return (await fetch_full(symbol, interval, 0))[-limit:]


def signal(n=1, **more):
    base = {"key": f"kvol|1|BTCUSDT|15m|{n}|1", "arm": "kvol-v1-15m", "strategy": "kvol", "name": "Volumen alto", "v": 1,
            "symbol": "BTCUSDT", "tf": "15m", "side": 1, "t": n, "known_at": n + M15, "detected_at": n + M15 + 5000, "delay_ms": 5000,
            "late": 0, "gap": False, "flow_late": False, "close": 100.0, "high": 101.0, "low": 99.0, "atr": 2.0, "zone": None,
            "unavailable": 0, "text": "Señal de largo"}
    return {**base, **more}


TICKET = {"arm": "kvol-v1-15m", "symbol": "BTCUSDT", "sides": "both", "sizeMode": "risk", "amount": 10, "stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 2}
run = asyncio.run

try:
    # Volumen alto a favor: el lado es el color de la vela (una sola senal por vela). Su capa «Salida» es la que usa la
    # automatica: stop a 2 ATR, objetivo 3R y 300 USDT de posicion
    doc = {"side": "both", "ctx": [], "gat": [{"blocks": [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "favor"}}], "win": 3}],
           "links": [], "exit": {"stop": "atr", "atr": 2.0, "buf": 0.1, "rr": 3.0, "sizeMode": "fixed", "amount": 300.0}}
    kitchen_store.upsert({"id": "kvol", "name": "Volumen alto", "symbol": "BTCUSDT", "tf": "15m", "versions": [{"v": 1, "at": 1, "doc": doc}]})
    watch = kw.KitchenWatch(TMP / "k", symbols_source=lambda: ["BTCUSDT", "ETHUSDT"], fetch_full=fetch_full, fetch_recent=fetch_recent, now=clock)
    auto = ka.KitchenAuto(TMP / "k", watch, bot, last_price, now=clock)
    watch.arm({"strategy": "kvol", "v": 1, "tf": "15m", "symbols": ["BTCUSDT", "ETHUSDT"]})

    # --- de fabrica, apagado ---
    check("de fabrica la semiautomatica esta apagada y sin tickets", auto.config["enabled"] is False and auto.tickets == {})
    check("una senal sin ticket solo se registra", run(auto.on_signal(signal())) is None and bot.calls == [])
    bad = 0
    for body in ({**TICKET, "arm": "otra"}, {**TICKET, "symbol": "SOLUSDT"}, {**TICKET, "stop": "ninguno"}, {**TICKET, "amount": 0},
                 {**TICKET, "rr": 99}, {**TICKET, "sides": "todos"}, {**TICKET, "sizeMode": "x"}):
        try:
            auto.set_ticket(body)
        except ValueError:
            bad += 1
    check("un ticket fuera de rango o de algo que no esta armado se rechaza", bad == 7 and auto.tickets == {})
    auto.set_ticket(TICKET)
    out = run(auto.on_signal(signal()))
    check("con el ticket listo pero el interruptor apagado, solo avisa", out["status"] == "skipped" and "apagada" in out["why"] and bot.calls == [])
    auto.set_config({"enabled": True})

    # --- la orden ---
    out = run(auto.on_signal(signal()))
    sent = bot.trades()
    check("con todo listo la senal envia una orden", out["status"] == "sent" and len(sent) == 1 and out["order_id"] == "o1")
    o = sent[0]
    check("a mercado, siempre con stop y objetivo a cada lado del precio", o["order_type"] == "Market" and o["side"] == "Buy"
          and o["stopLoss"] == 97.0 and o["takeProfit"] == 106.0 and o["currentPrice"] == 100.0)
    # El riesgo incluye la comision taker de entrada y la de salida en el stop (02/12): 3 de precio + 0.055% de 100 y de 97
    check("el tamano sale del riesgo del ticket, con las dos comisiones", abs(o["quantity"] - 10 / (3.0 + ka.TAKER_FEE * 197)) < 1e-9
          and abs(o["quantity"] * (3.0 + ka.TAKER_FEE * (100 + 97)) - 10) < 1e-9)
    check("lleva origen propio, la estrategia con su version y la clave de la senal",
          o["origin"] == "CENTRAL" and o["pattern"] == "Volumen alto v1" and o["client_key"] == signal()["key"])
    check("antes mira el bot: pausa, posiciones y ordenes de la moneda",
          [c[1] for c in bot.calls] == ["/api/status", "/api/positions", "/api/orders/open", "/api/trade/manual"])
    auto.set_ticket({**TICKET, "sizeMode": "fixed", "amount": 500, "stop": "candle", "rr": 3})
    out = run(auto.on_signal(signal(2, side=-1)))
    o = bot.trades()[-1]
    check("un corto con monto fijo y el stop detras de la vela", o["side"] == "Sell" and o["quantity"] == 5.0
          and abs(o["stopLoss"] - 101.2) < 1e-9 and abs(o["takeProfit"] - (100 - 3 * 1.2)) < 1e-9 and out["stop_from"] == "candle")
    auto.set_ticket({**TICKET, "stop": "swing", "buf": 0.5})
    run(auto.on_signal(signal(20, swing=[96.0, 104.0])))
    o = bot.trades()[-1]
    check("el stop en el swing anterior: bajo el ultimo minimo en un largo, con su aire", abs(o["stopLoss"] - 95.0) < 1e-9 and abs(o["takeProfit"] - 110.0) < 1e-9)
    out = run(auto.on_signal(signal(21, swing=[None, 104.0])))
    check("sin un swing de ese lado el stop vuelve al de ATR, y se anota", out["stop_from"] == "atr" and bot.trades()[-1]["stopLoss"] == 97.0)
    auto.set_ticket(TICKET)

    # --- los frenos ---
    def skipped(name, word, **more):
        before = len(bot.trades())
        got = run(auto.on_signal(signal(3, **more)))
        check(name, got["status"] == "skipped" and word in got["why"] and len(bot.trades()) == before, str(got))

    skipped("largo y corto en la misma vela no abren ninguno, como la cocina", "misma vela", both=True)
    skipped("una senal que llega una vela tarde solo avisa", "tarde", late=1)
    skipped("una que se anota mucho despues del cierre, tambien", "tarde", delay_ms=91_000)
    skipped("con un hueco en las velas solo avisa", "hueco", gap=True)
    skipped("con el order flow atrasado solo avisa", "order flow", flow_late=True)
    skipped("con bloques que no cuentan en vivo solo avisa", "no cuentan", unavailable=1)
    skipped("sin ATR no hay stop: solo avisa", "ATR", atr=None)
    price["BTCUSDT"] = 101.5
    skipped("con el precio alejado mas de 0.5 ATR solo avisa", "alejo")
    price["BTCUSDT"] = None
    skipped("sin precio de Bybit solo avisa", "precio")
    price["BTCUSDT"] = 100.0
    auto.set_ticket({**TICKET, "sides": "short"})
    skipped("un ticket de solo cortos no opera un largo", "cortos")
    auto.set_ticket({**TICKET, "on": False})
    skipped("un ticket apagado solo avisa", "ticket")
    auto.set_ticket(TICKET)
    bot.paused = True
    skipped("con el bot en pausa solo avisa", "pausa")
    bot.paused = False
    bot.positions = [{"symbol": "BTCUSDT", "side": "Sell", "size": "0.5"}]
    skipped("una posicion por moneda: con una abierta solo avisa", "posicion")
    bot.positions = [{"symbol": "ETHUSDT", "side": "Buy", "size": "1"}, {"symbol": "BTCUSDT", "side": "", "size": "0"}]
    bot.orders = [{"symbol": "BTCUSDT", "orderId": "x"}]
    skipped("con una orden esperando en la moneda solo avisa", "orden")
    bot.orders = []
    bot.fail = ("/api/positions", 503)
    skipped("si el bot no responde al consultarlo, no se envia nada", "no responde")
    bot.fail, bot.positions = None, []

    # --- la automatica (02/12): un interruptor por estrategia armada, con la salida de la version ---
    def eth(n, **more):
        return signal(n, symbol="ETHUSDT", key=f"kvol|1|ETHUSDT|15m|{n}|1", **more)

    bad = 0
    for body in ({"arm": "otra", "on": True}, {"arm": None}, {"on": True}):
        try:
            auto.set_automatic(body)
        except ValueError:
            bad += 1
    check("la automatica de algo que no esta armado se rechaza", bad == 3 and auto.automatic == {})
    # Estas senales van directo a on_signal, sin el vigilante; desde el 03/12 el tope del dia las cuenta (registro en
    # disco), asi que cada bloque empieza con el dia en blanco
    def fresh_day():
        auto._sent = {"day": None, "keys": []}
    fresh_day()
    check("sin ticket ni automatica, una senal de ETH solo se registra", run(auto.on_signal(eth(30))) is None)
    item = auto.set_automatic({"arm": "kvol-v1-15m", "on": True})
    check("encender la automatica la deja escrita", item["on"] is True and auto.automatic["kvol-v1-15m"]["on"] is True)
    out = run(auto.on_signal(eth(31)))
    o = bot.trades()[-1]
    check("en automatica, una moneda sin ticket sale con la salida de la version: stop a 2 ATR, 3R y 300 USDT",
          out["status"] == "sent" and out["via"] == "auto" and o["symbol"] == "ETHUSDT" and o["stopLoss"] == 96.0
          and o["takeProfit"] == 112.0 and abs(o["quantity"] - 3.0) < 1e-9 and o["origin"] == "CENTRAL", str(out))
    out = run(auto.on_signal(signal(32)))
    check("donde hay ticket manda el ticket (su stop de 1.5 ATR y su riesgo)", out["status"] == "sent" and out["via"] == "ticket"
          and bot.trades()[-1]["stopLoss"] == 97.0)
    auto.set_ticket({**TICKET, "on": False})
    skipped("un ticket apagado deja su moneda sin orden, aunque la estrategia este en automatica", "ticket")
    auto.set_ticket(TICKET)
    bot.mode = "live"
    out = run(auto.on_signal(eth(33)))
    check("sin el permiso de Real, la automatica no opera con una cuenta Real de Bybit", out["status"] == "skipped"
          and "Demo" in out["why"] and "Real" in out["why"] and bot.trades()[-1]["symbol"] == "BTCUSDT", str(out))
    out = run(auto.on_signal(signal(34)))
    check("el ticket tampoco: la central entera solo opera en Demo", out["status"] == "skipped" and out["via"] == "ticket" and "Demo" in out["why"])
    auto.set_config({"real": True})
    out = run(auto.on_signal(eth(42)))
    check("con el permiso de Real, la automatica opera con la cuenta Real", out["status"] == "sent" and out["via"] == "auto", str(out))
    check("con Real permitido la orden no pide cuenta de practica", "practice_only" not in bot.trades()[-1])
    check("y el ticket tambien", run(auto.on_signal(signal(43)))["status"] == "sent")
    auto.set_config({"real": False})
    bad = 0
    for body in ({"real": "si"}, {"real": 1}):
        try:
            auto.set_config(body)
        except ValueError:
            bad += 1
    check("el permiso de Real es true o false", bad == 2 and auto.config["real"] is False)
    bot.mode = None
    out = run(auto.on_signal(eth(35)))
    check("sin saber cual cuenta esta activa, la automatica solo avisa", out["status"] == "skipped" and "no dice" in out["why"])
    bot.mode = "testnet"
    check("con testnet sale", run(auto.on_signal(eth(36)))["status"] == "sent")
    check("sin el permiso de Real, la orden pide al bot una cuenta de practica (el la comprueba al enviar)",
          bot.trades()[-1].get("practice_only") is True)
    bot.mode = "demo"
    out = run(auto.on_signal(eth(37, both=True)))
    check("largo y corto en la misma vela: no abre, tampoco en automatica", out["status"] == "skipped" and "misma vela" in out["why"])
    check("ni con ticket", "misma vela" in run(auto.on_signal(signal(38, both=True)))["why"])
    fresh_day()   # las de arriba ya llenaron el tope de 5
    out = run(auto.on_signal(eth(39, v=99)))
    check("sin la version guardada no hay salida: solo avisa", out["status"] == "skipped" and "ya no esta guardada" in out["why"])
    auto.set_config({"enabled": False})
    check("con el interruptor general apagado, la automatica tampoco envia", "apagada" in run(auto.on_signal(eth(40)))["why"])
    auto.set_config({"enabled": True})

    # --- lo que contesta el bot ---
    fresh_day()
    bot.fail = ("/api/trade/manual", 403)
    out = run(auto.on_signal(signal(4)))
    check("un no del bot (origen bloqueado, direccion, riesgo diario) queda como fallida", out["status"] == "failed" and "403" in out["why"])
    bot.fail = ("/api/trade/manual", 504)
    out = run(auto.on_signal(signal(5)))
    check("sin respuesta del bot queda como desconocida: no se reintenta", out["status"] == "unknown" and "504" in out["why"])
    bot.fail = None
    bot.answer = {"success": False, "status": "failed", "message": "Bybit rechazo la orden"}
    out = run(auto.on_signal(signal(6)))
    check("una orden que Bybit rechaza queda como fallida con su motivo", out["status"] == "failed" and "Bybit" in out["why"])
    bot.answer = {"success": False, "status": "unknown", "message": "sin confirmar"}
    check("un resultado desconocido del bot queda como desconocido", run(auto.on_signal(signal(7)))["status"] == "unknown")
    bot.answer = None

    # --- el tope del dia, en disco (03/12/2026) ---
    fresh_day()
    auto.set_config({"max_per_day": 2})
    first = run(auto.on_signal(signal(60)))
    second = run(auto.on_signal(signal(61)))
    third = run(auto.on_signal(signal(62)))
    check("el tope cuenta lo enviado aunque el vigilante no lo tenga anotado (mas de 2,000 senales en el dia)",
          first["status"] == "sent" and second["status"] == "sent" and third["status"] == "skipped" and "tope" in third["why"], str(third))
    again = ka.KitchenAuto(TMP / "k", kw.KitchenWatch(TMP / "k", symbols_source=lambda: ["BTCUSDT", "ETHUSDT"], now=clock), bot, last_price, now=clock)
    check("y sigue contando al reiniciar la suite", again.sent_today() == 2 and again._sent["keys"] == ["kvol|1|BTCUSDT|15m|61|1", "kvol|1|BTCUSDT|15m|60|1"][::-1])
    again.watch.listeners.clear()
    clock.ms += 86_400_000
    check("al dia siguiente empieza de cero", auto.sent_today() == 0)
    clock.ms -= 86_400_000
    fresh_day()
    auto.set_config({"max_per_day": 5})

    # --- de punta a punta con el vigilante ---
    auto.set_ticket({**TICKET, "symbol": "ETHUSDT"})
    auto.set_config({"max_per_day": 3})
    n0 = len(bot.trades())
    run(watch.check_all())
    for bars in range(1001, 1101):
        clock.ms = START + bars * M15 + 5000
        for symbol in price:
            price[symbol] = next(r["close"] for r in ALL[symbol] if r["timestamp"] == START + (bars - 1) * M15)
        run(watch.check_all())
        run(watch.check_all())
    log = watch.log(limit=5000)
    autos = [(s, next((a for a in s["actions"] if a["kind"] == "auto"), None)) for s in log]
    done = [s for s, a in autos if a and a["status"] == "sent"]
    capped = [s for s, a in autos if a and a["status"] == "skipped" and "tope" in a["why"]]
    check("cada senal queda anotada con lo que se hizo, se opere o no", len(log) > 10 and all(a is not None for _, a in autos))
    check("nunca se envia dos veces la misma senal", len(bot.trades()) - n0 == len(done)
          and len({o["client_key"] for o in bot.trades()[n0:]}) == len(done))
    day = lambda s: s["known_at"] // 86_400_000
    per_day = {}
    for s in done:
        per_day[day(s)] = per_day.get(day(s), 0) + 1
    check("el tope de ordenes por dia se respeta y lo demas solo avisa", per_day and max(per_day.values()) <= 3 and capped, str(per_day))
    check("las ordenes llevan stop y objetivo a cada lado de la entrada", all(
        (o["stopLoss"] < o["currentPrice"] < o["takeProfit"]) if o["side"] == "Buy" else (o["takeProfit"] < o["currentPrice"] < o["stopLoss"])
        for o in bot.trades()[n0:]))

    # --- de punta a punta en automatica, y largo y corto en la misma vela ---
    # Sin tickets: las dos monedas de «Volumen alto» van con la salida de su version. «Cualquier lado» (el volumen alto
    # sin importar el color) da largo y corto en cada vela con senal: ninguna abre
    auto.drop_ticket("kvol-v1-15m", "BTCUSDT")
    auto.drop_ticket("kvol-v1-15m", "ETHUSDT")
    any_doc = {**doc, "gat": [{"blocks": [{"uid": "g", "id": "pgrande", "p": {"s": "vol", "k": 2.0, "dir": "any"}}], "win": 3}]}
    kitchen_store.upsert({"id": "kany", "name": "Cualquier lado", "symbol": "BTCUSDT", "tf": "15m", "versions": [{"v": 1, "at": 1, "doc": any_doc}]})
    watch.arm({"strategy": "kany", "v": 1, "tf": "15m", "symbols": ["BTCUSDT"]})
    auto.set_automatic({"arm": "kany-v1-15m", "on": True, "confirm": "ARMAR_AUTOMATICA"})
    auto.set_config({"max_per_day": 50})
    start_b = clock.ms
    n1 = len(bot.trades())
    for bars in range(1101, 1201):
        clock.ms = START + bars * M15 + 5000
        for symbol in price:
            price[symbol] = next(r["close"] for r in ALL[symbol] if r["timestamp"] == START + (bars - 1) * M15)
        run(watch.check_all())
        run(watch.check_all())
    log_b = [s for s in watch.log(limit=5000) if s["detected_at"] > start_b]
    act = lambda s: next((a for a in s["actions"] if a["kind"] == "auto"), None)   # noqa: E731
    kvol_b = [s for s in log_b if s["strategy"] == "kvol"]
    kany_b = [s for s in log_b if s["strategy"] == "kany"]
    sent_b = {s["key"]: s for s in kvol_b if act(s) and act(s)["status"] == "sent"}
    trades_b = bot.trades()[n1:]
    check("en automatica, la estrategia opera sola sus dos monedas con la salida de su version",
          len(sent_b) >= 3 and {s["symbol"] for s in sent_b.values()} == {"BTCUSDT", "ETHUSDT"}
          and all(act(s)["via"] == "auto" for s in sent_b.values())
          and all(abs(o["quantity"] * o["currentPrice"] - 300) < 1e-6 for o in trades_b), f"{len(sent_b)} enviadas")
    check("cada orden con su stop a 2 ATR de la senal y su objetivo a 3R", all(
        abs(abs(o["currentPrice"] - o["stopLoss"]) - 2 * sent_b[o["client_key"]]["atr"]) < 1e-6
        and abs(abs(o["takeProfit"] - o["currentPrice"]) - 3 * abs(o["currentPrice"] - o["stopLoss"])) < 1e-6 for o in trades_b))
    check("nunca dos veces la misma senal", len(trades_b) == len(sent_b) and {o["client_key"] for o in trades_b} == set(sent_b))
    check("largo y corto en la misma vela: cada senal se anota con `both` y ninguna abre",
          len(kany_b) >= 2 and all(s.get("both") for s in kany_b) and {s["side"] for s in kany_b} == {1, -1}
          and all(act(s) and act(s)["status"] == "skipped" and "misma vela" in act(s)["why"] for s in kany_b)
          and not any(o["pattern"].startswith("Cualquier lado") for o in trades_b), f"{len(kany_b)} senales")
    check("las de un solo lado llevan `both` en falso", all(s.get("both") is False for s in kvol_b))
    auto.set_ticket(TICKET)
    auto.set_ticket({**TICKET, "symbol": "ETHUSDT"})

    # --- un ticket no vence, y lo que se desarma se lleva sus tickets ---
    again = ka.KitchenAuto(TMP / "k", kw.KitchenWatch(TMP / "k", symbols_source=lambda: ["BTCUSDT", "ETHUSDT"], now=clock), bot, last_price, now=clock)
    check("tras reiniciar, los tickets y el interruptor siguen como estaban", again.config["enabled"] is True
          and set(again.tickets) == {"kvol-v1-15m|BTCUSDT", "kvol-v1-15m|ETHUSDT"} and all(t["on"] for t in again.tickets.values()))
    check("y la automatica de cada estrategia tambien", set(again.automatic) == {"kvol-v1-15m", "kany-v1-15m"}
          and all(a["on"] for a in again.automatic.values()))
    clock.ms += 400 * 86_400_000
    price["BTCUSDT"] = 100.0
    check("un ano despues el ticket sigue valiendo: no vence solo", run(again.on_signal(signal(8, known_at=clock.ms, detected_at=clock.ms)))["status"] == "sent")
    again.set_config({"real": True})
    turned = again.all_off()
    out = run(again.on_signal(signal(9)))
    out_auto = run(again.on_signal(eth(41)))
    check("desarmar todo apaga el interruptor, cada ticket, cada automatica y el permiso de Real", turned == 4
          and again.config["enabled"] is False and again.config["real"] is False and out["status"] == "skipped"
          and not any(t["on"] for t in again.tickets.values()) and again.automatic == {} and out_auto["status"] == "skipped", f"{turned} {out_auto}")
    watch.arm({"strategy": "kvol", "v": 1, "tf": "15m", "symbols": ["BTCUSDT"]})
    check("quitar una moneda de lo armado se lleva su ticket", auto.prune() == 1 and set(auto.tickets) == {"kvol-v1-15m|BTCUSDT"})
    watch.disarm("kany-v1-15m")
    check("desarmar una estrategia se lleva su automatica", auto.prune() == 1 and set(auto.automatic) == {"kvol-v1-15m"})
    (TMP / "k2").mkdir()
    (TMP / "k2" / "auto.json").write_text('{"config": {"enabled": true}, "tickets": {"x": {"arm": 1}}}', encoding="utf-8")
    broken = ka.KitchenAuto(TMP / "k2", watch, bot, last_price)
    check("un auto.json danado deja todo apagado", broken.config["enabled"] is False and broken.tickets == {} and broken.error)
    (TMP / "k2" / "auto.json").write_text('{"config": {"enabled": true}, "tickets": {}, "automatic": {"kvol-v1-15m": 3}}', encoding="utf-8")
    broken = ka.KitchenAuto(TMP / "k2", watch, bot, last_price)
    check("una automatica ilegible tambien deja todo apagado", broken.config["enabled"] is False and broken.automatic == {} and broken.error)

    # --- acciones en automatica: al simulador; con el bot (Alpaca), solo en una cuenta paper ---
    class Sim:
        def __init__(self, kind):
            self.kind, self.placed = kind, []

        async def last_price(self, symbol):
            return 100.0

        async def place(self, body):
            self.placed.append(body)
            return {"id": f"s{len(self.placed)}", "bot_status": "pending" if self.kind == "bot" else None}

    stock_watch = kw.KitchenWatch(TMP / "ks", symbols_source=lambda: [], now=clock,
                                  stocks={"ok": lambda s: s == "AAPL", "clock": clock, "rows": None})
    stock_watch.arm({"strategy": "kvol", "v": 1, "tf": "15m", "symbols": ["AAPL"]})
    sim = Sim("bot")
    sauto = ka.KitchenAuto(TMP / "ks", stock_watch, bot, last_price, now=clock, sim=sim)
    sauto.set_config({"enabled": True})
    sauto.set_automatic({"arm": "kvol-v1-15m", "on": True})
    aapl = lambda n: signal(n, symbol="AAPL", key=f"kvol|1|AAPL|15m|{n}|1")   # noqa: E731
    bot.stock_mode = "live"
    out = run(sauto.on_signal(aapl(50)))
    check("una accion en automatica con el bot y Alpaca live solo avisa", out["status"] == "skipped" and "paper" in out["why"] and not sim.placed, str(out))
    bot.stock_mode = "paper"
    out = run(sauto.on_signal(aapl(51)))
    check("con Alpaca paper sale, con la salida de la version y en acciones enteras", out["status"] == "sent" and out["via"] == "auto"
          and sim.placed[-1]["qty"] == 3 and sim.placed[-1]["stop"] == 96.0 and sim.placed[-1]["target"] == 112.0
          and sim.placed[-1]["decision"]["note"].startswith("Automática"), str(out))
    check("sin el permiso de Real, la accion al bot pide cuenta de practica (el bot lo comprueba)",
          sim.placed[-1].get("practice_only") is True)
    sim.kind = "simulador"
    calls = len(bot.calls)
    out = run(sauto.on_signal(aapl(52)))
    check("al simulador va sin preguntarle nada al bot", out["status"] == "sent" and out["to"] == "simulador" and len(bot.calls) == calls)
    sim.kind, bot.stock_mode = "bot", "live"
    sauto.set_config({"real": True})
    out = run(sauto.on_signal(aapl(53)))
    check("con el permiso de Real, la accion va a Alpaca live", out["status"] == "sent" and out["to"] == "bot (Alpaca)", str(out))
    check("con el permiso de Real, la accion no pide cuenta de practica", "practice_only" not in sim.placed[-1])
    sauto.set_config({"real": False})
    bot.stock_mode = "paper"

    # --- rutas ---
    with TestClient(main.app, base_url="http://127.0.0.1:13000") as client:
        view = client.get("/api/central/auto").json()
        check("la ruta muestra todo apagado de fabrica y el origen", view["config"]["enabled"] is False and view["tickets"] == [] and view["origin"] == "CENTRAL")
        check("encender sin la palabra responde 400", client.post("/api/central/auto/config", json={"enabled": True}).status_code == 400)
        r = client.post("/api/central/auto/config", json={"enabled": True, "confirm": "ARMAR_SEMIAUTOMATICA", "max_per_day": 2})
        check("con la palabra enciende", r.status_code == 200
              and r.json()["config"] == {"enabled": True, "max_per_day": 2, "late_s": 90, "max_move_atr": 0.5, "real": False})
        check("un limite fuera de rango responde 400", client.post("/api/central/auto/config", json={"max_per_day": 500}).status_code == 400)
        client.post("/api/central/arm", json={"strategy": "kvol", "v": 1, "tf": "15m", "symbols": ["BTCUSDT"]})
        check("armar un ticket sin la palabra responde 400", client.post("/api/central/auto/ticket", json=TICKET).status_code == 400)
        r = client.post("/api/central/auto/ticket", json={**TICKET, "confirm": "ARMAR_SEMIAUTOMATICA"})
        check("con la palabra queda armado", r.status_code == 200 and r.json()["ticket"]["on"] is True)
        r = client.post("/api/central/auto/off")
        check("apagar todo no pide palabra", r.status_code == 200 and r.json()["turned_off"] == 1 and r.json()["config"]["enabled"] is False)
        check("quitar un ticket", client.post("/api/central/auto/ticket/off", json={"arm": "kvol-v1-15m", "symbol": "BTCUSDT"}).json()["removed"] is True)
        r = client.post("/api/bot/settings/allowed-origins", json={"origin": "CENTRAL", "enabled": True, "confirm": "CAMBIAR_CONFIG"})
        check("el origen CENTRAL se permite desde la configuracion del bot (aqui el bot no escucha: 503)", r.status_code == 503)
        auto_on = {"arm": "kvol-v1-15m", "on": True, "confirm": "ARMAR_AUTOMATICA"}
        r = client.post("/api/central/auto/strategy", json={"arm": "kvol-v1-15m", "on": True, "confirm": "ARMAR_SEMIAUTOMATICA"})
        check("encender la automatica sin su palabra responde 400", r.status_code == 400 and "ARMAR_AUTOMATICA" in r.json()["detail"])
        r = client.post("/api/central/auto/strategy", json=auto_on)
        check("con su palabra queda encendida", r.status_code == 200 and r.json()["automatic"]["on"] is True)
        view = client.get("/api/central/auto").json()
        check("la ruta la muestra, y que solo opera en Demo", [a["arm"] for a in view["automatic"]] == ["kvol-v1-15m"]
              and view["config"]["real"] is False and "demo" in view["practice_modes"])
        r = client.post("/api/central/auto/strategy", json={**auto_on, "arm": "nada-v1-15m"})
        check("la de algo que no esta armado responde 400", r.status_code == 400)
        r = client.post("/api/central/auto/off")
        check("apagar todo apaga tambien la automatica", r.json()["turned_off"] == 1 and client.get("/api/central/auto").json()["automatic"] == [])
        client.post("/api/central/auto/strategy", json=auto_on)
        r = client.post("/api/central/auto/strategy", json={"arm": "kvol-v1-15m", "on": False})
        check("apagarla no pide palabra", r.status_code == 200 and client.get("/api/central/auto").json()["automatic"] == [])
        client.post("/api/central/auto/strategy", json=auto_on)
        client.post("/api/central/disarm", json={"id": "kvol-v1-15m"})
        check("desarmada, su automatica se va con ella", client.get("/api/central/auto").json()["automatic"] == [])
        # El permiso de operar en Real (02/12): su propia palabra para encenderlo; apagarlo es libre
        r = client.post("/api/central/auto/config", json={"real": True})
        r2 = client.post("/api/central/auto/config", json={"real": True, "confirm": "ARMAR_SEMIAUTOMATICA"})
        check("permitir Real sin su palabra responde 400", r.status_code == 400 and r2.status_code == 400 and "OPERAR_EN_REAL" in r.json()["detail"])
        r = client.post("/api/central/auto/config", json={"real": True, "confirm": "OPERAR_EN_REAL"})
        check("con su palabra queda permitido", r.status_code == 200 and r.json()["config"]["real"] is True
              and client.get("/api/central/auto").json()["config"]["real"] is True)
        r = client.post("/api/central/auto/config", json={"real": False})
        check("quitarlo no pide palabra", r.status_code == 200 and r.json()["config"]["real"] is False)
        client.post("/api/central/auto/config", json={"real": True, "confirm": "OPERAR_EN_REAL"})
        check("apagar todo quita tambien el permiso de Real", client.post("/api/central/auto/off").json()["config"]["real"] is False)
    # El tope con senales a la vez (03/12/2026): el vigilante evalua hasta 3 estrategias en paralelo. Cada senal debe ver la
    # orden anterior: con tope 2, tres senales a la vez sacan 2 ordenes, no 3
    class ParallelWatch:
        def __init__(self):
            self.listeners, self.rows, self.armed = [], [], []

        def is_stock(self, symbol):
            return False

        def symbols_of(self, entry):
            return []

        def signals_today(self, predicate=None):
            return [r for r in self.rows if predicate is None or predicate(r)]

        async def fire(self, sig):   # como _emit del vigilante: anota lo que devuelve el oyente sin esperar nada
            for listener in list(self.listeners):
                action = await listener(dict(sig))
                if action:
                    self.rows.append({**sig, "actions": [action]})

    class SlowBot(Bot):
        async def __call__(self, method, path, **kw):
            await asyncio.sleep(0.02)
            return await super().__call__(method, path, **kw)

    pw, slow = ParallelWatch(), SlowBot()
    par = ka.KitchenAuto(TMP / "kpar", pw, slow, last_price, now=clock)
    par.config.update(enabled=True, max_per_day=2)
    par.automatic["kvol-v1-15m"] = {"on": True}
    par.exit_of = lambda strategy, v: {"stop": "atr", "atr": 2.0, "buf": 0.1, "rr": 3.0, "sizeMode": "fixed", "amount": 300.0}

    async def three_at_once():
        await asyncio.gather(*(pw.fire(signal(900 + i, key=f"par|{i}")) for i in range(3)))
    run(three_at_once())
    check("tres senales a la vez con tope 2: salen 2 ordenes y la tercera ve el tope",
          len(slow.trades()) == 2 and sum(1 for r in pw.rows if "tope" in (r["actions"][0].get("why") or "")) == 1,
          str([(r["key"], r["actions"][0].get("status"), r["actions"][0].get("why")) for r in pw.rows]))

    # --- trades de prueba (04/12/2026): un ticket o una automatica de prueba anotan el numero de la orden ---
    noted = []
    tbot = Bot()
    tbot.answer = None
    twatch = kw.KitchenWatch(TMP / "kt", symbols_source=lambda: ["BTCUSDT", "ETHUSDT"], fetch_full=fetch_full, fetch_recent=fetch_recent, now=clock)
    tauto = ka.KitchenAuto(TMP / "kt", twatch, tbot, last_price, now=clock, on_test=lambda oid, lid: noted.append((oid, lid)))
    twatch.arm({"strategy": "kvol", "v": 1, "tf": "15m", "symbols": ["BTCUSDT", "ETHUSDT"]})
    tauto.set_config({"enabled": True})
    price["BTCUSDT"] = 100.0
    tauto.set_ticket({**TICKET, "test": True})
    out = run(tauto.on_signal(signal(700, known_at=clock.ms, detected_at=clock.ms)))
    check("un ticket de prueba envia igual y anota su orden como de prueba", out["status"] == "sent" and out.get("test") is True
          and noted == [(out["order_id"], out["order_link_id"])], str(out)[:200])
    tauto.set_ticket({**TICKET, "test": False})
    out = run(tauto.on_signal(signal(701, known_at=clock.ms, detected_at=clock.ms)))
    check("uno en firme no anota nada", out["status"] == "sent" and "test" not in out and len(noted) == 1, str(out)[:200])
    tauto.drop_ticket(TICKET["arm"], "BTCUSDT")
    tauto.set_automatic({"arm": "kvol-v1-15m", "on": True, "test": True})
    again_t = ka.KitchenAuto(TMP / "kt", twatch, tbot, last_price, now=clock)
    check("el ticket y la automatica guardan si son de prueba al reiniciar",
          again_t.automatic["kvol-v1-15m"]["test"] is True and ka.clean_ticket({**TICKET, "test": True})["test"] is True)
    out = run(tauto.on_signal(signal(702, known_at=clock.ms, detected_at=clock.ms)))
    check("la automatica de prueba tambien anota su orden", out["status"] == "sent" and out["via"] == "auto" and len(noted) == 2, str(out)[:200])
finally:
    shutil.rmtree(TMP, ignore_errors=True)

ok = sum(1 for _, passed in results if passed)
print(f"\n{ok} de {len(results)} pasan")
sys.exit(0 if ok == len(results) else 1)
