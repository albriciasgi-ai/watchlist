"""La cocina en el backtesting global (kitchen_tester.py, 29/11/2026): una estrategia de la cocina juzgada como una regla del
probador. Que el Impulso de la cocina dé los trades de la regla del Impulso, que la fase entera no mire a la derecha, que el
stop sea el de la capa «Salida», que el azar entre solo donde deja el contexto, la huella de cada versión, lo que no se
puede probar, que las series del servidor sean las de la página en la fase entera y que los ajustes viajen con la versión.
Uso: python -m pytest tests/test_kitchen_tester.py"""
import json
import random
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

import kitchen
import kitchen_page
import kitchen_store
import kitchen_tester as kt
import rule_tester as rt

MS = 60 * 60000
TF = 60
HERE = Path(__file__).resolve().parent
PHASE = {"phase": 1, "from": "1970-01-01", "to": "1970-06-01"}


def walk(n, seed=7, start=100.0, ms=MS):
    """Velas al azar con rachas de tendencia, mechas largas y volumen que a veces se dispara (las de test_kitchen.py)."""
    rnd = random.Random(seed)
    bars, price, drift = [], start, 0.0
    for i in range(n):
        if i % 60 == 0:
            drift = (rnd.random() - 0.5) * 0.01
        o = price
        c = o * (1 + drift + (rnd.random() - 0.5) * 0.02)
        up_w = rnd.random() * 0.03 if rnd.random() < 0.15 else rnd.random() * 0.006
        dn_w = rnd.random() * 0.03 if rnd.random() < 0.15 else rnd.random() * 0.006
        vol = (100 + rnd.random() * 900) * (4 if rnd.random() < 0.1 else 0.3 if rnd.random() < 0.2 else 1)
        bars.append({"t": i * ms, "o": o, "h": max(o, c) * (1 + up_w), "l": min(o, c) * (1 - dn_w), "c": c, "vol": vol, "delta": 0.0})
        price = c
    return bars


@pytest.fixture(autouse=True)
def sin_almacen(monkeypatch):
    monkeypatch.setattr(rt.fs, "minutes", lambda *a: None)
    kt._facts.clear()
    kt._pages.clear()


def kitchen_rule(doc, exit_=None, settings=None, tf=TF, name="Prueba", sid="kprueba", v=1):
    doc = {**doc, "exit": exit_ or {"stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 3}}
    return rt.clean_rule({"kitchen": {"doc": doc, "settings": settings or {}}, "kitchenRef": {"id": sid, "v": v, "name": name}, "tf": tf})


def im_doc(side="both", ctx=()):
    return {"side": side, "ctx": list(ctx), "gat": [{"blocks": [{"uid": "a1", "id": "IM", "p": {}}]}]}


def trades(result):
    return [(t["signal"], t["dir"], round(t["entry"], 9), t["exit_t"], round(t["r"], 9)) for t in result["trades"]]


def go(rule, bars):
    return rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE, None, base=False)


# ==================== El Impulso de la cocina y la regla del Impulso ====================

def test_el_impulso_de_la_cocina_da_los_trades_de_la_regla_del_impulso():
    """La regla del registro en vivo (rule_watch.RECORDS): IM de 2 ATR en 3 velas, a mercado, stop de 1.5 ATR, 3R, una
    posición a la vez. Medido también con las 7 monedas de siempre, 4h, fase 1: 804 trades iguales (29/11)."""
    probador = rt.clean_rule({"name": "Impulso", "tf": TF, "recipe": {"slots": [{"codes": ["IM"]}]}, "im": {"bars": 3, "atr": 2.0},
                              "stop": {"type": "atr", "atr": 1.5, "buffer": 0.1, "maxAtr": 6}, "exit": {"targetR": 3}})
    for seed in (3, 7, 11):
        bars = walk(3000, seed)
        a, b = go(probador, bars), go(kitchen_rule(im_doc()), bars)
        assert a["success"] and b["success"]
        assert len(a["trades"]) > 20
        assert trades(a) == trades(b)


def test_dos_senales_pegadas_dan_dos_senales_como_en_el_probador():
    """Desde el 29/11 no hay separación entre señales del mismo lado: tras un trade que ya salió, la señal siguiente entra
    aunque esté a menos de 4 velas de la anterior (con una posición abierta, no entra: una posición a la vez)."""
    assert kitchen.SIGNAL_GAP == 0


# ==================== Sin mirar a la derecha ====================

def test_la_fase_entera_da_en_cada_vela_lo_mismo_que_con_las_velas_de_ese_momento():
    bars = walk(2400, 5)
    doc = kitchen.clean_doc({
        "side": "both", "ctx": [{"uid": "c", "id": "side", "p": {"line": "e50", "dir": "favor"}}],
        "zone": {"picks": [{"uid": "z", "type": "kind", "kind": "fvg", "dir": "any"}], "rel": "near", "atr": 1.0, "when": "first"},
        "gat": [{"blocks": [{"uid": "h", "id": "HM", "p": {}}, {"uid": "v", "id": "VH", "p": {}}], "mode": "any", "win": 3},
                {"blocks": [{"uid": "i", "id": "IM", "p": {}}], "win": 5}],
        "links": [{"type": "after", "max": 12}]})
    full = kitchen.Facts("TEST", TF, bars, full=True)
    whole = {sd: full.side(doc, sd)["signals"] for sd in (1, -1)}
    assert sum(len(s) for s in whole.values()) > 5
    for cut in (900, 1500, 2100):
        part = kitchen.Facts("TEST", TF, bars[:cut], full=True)
        for sd in (1, -1):
            assert part.side(doc, sd)["signals"] == [i for i in whole[sd] if i < cut]


# ==================== El stop de la capa «Salida» ====================

@pytest.mark.parametrize("stop", ["candle", "swing", "zone"])
def test_el_stop_de_cada_trade_es_el_de_la_salida_de_la_cocina(stop):
    bars = walk(3000, 9)
    doc = {**im_doc(), "zone": {"picks": [{"uid": "z", "type": "kind", "kind": "fvg", "dir": "any"}], "rel": "near", "atr": 3.0, "when": "last"}}
    exit_ = {"stop": stop, "atr": 1.5, "buf": 0.2, "rr": 2}
    rule = kitchen_rule(doc, exit_)
    trace = {}
    result = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE, None, base=False, trace=trace)
    assert result["success"] and result["trades"]
    ctx = trace["ctx"]
    index = {t: i for i, t in enumerate(ctx["T"])}
    froms = set()
    for t in result["trades"]:
        k = index[t["signal"]]
        plan = kitchen.signal_plan(kitchen.clean_exit(exit_), {"side": t["dir"], "atr": ctx["atr"][k], "zone": t["kitchen"]["zone"],
                                                               "swing": t["kitchen"]["swing"]}, {"low": ctx["L"][k], "high": ctx["H"][k]}, t["entry"])
        assert t["stop"] == rt._snap(plan["stop"])
        assert t["kitchen"]["from"] == plan["from"]
        froms.add(plan["from"])
    assert stop in froms   # Al menos una señal con el stop pedido (las demás vuelven al de ATR, como en la página)


# ==================== El azar, donde deja el contexto ====================

def test_el_azar_entra_solo_donde_dejan_el_contexto_y_la_zona():
    bars = walk(3000, 4)
    rule = kitchen_rule(im_doc(ctx=[{"uid": "c", "id": "side", "p": {"line": "e50", "dir": "favor"}}]))
    assert rt._sided(rule)
    trace = {}
    rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE, None, base=False, trace=trace)
    ctx = trace["ctx"]
    ok = ctx["kitchenOK"]
    assert ok[1].any() and (~ok[1]).any()
    for k in range(400, 2900, 37):
        for sd in (1, -1):
            assert rt._side_ok(rule, ctx, k, sd) == bool(ok[sd][k])
    # Sin contexto ni zona, el azar va donde sea, como con una receta sin filtros
    assert not rt._sided(kitchen_rule(im_doc()))


# ==================== La huella de cada versión ====================

def test_la_huella_es_la_del_documento_su_salida_y_sus_ajustes():
    base = kitchen_rule(im_doc(), name="A", sid="ka", v=1)
    copy = kitchen_rule({**im_doc(), "gat": [{"blocks": [{"uid": "otro", "id": "IM", "p": {}}]}]}, name="B", sid="kb", v=4)
    assert rt.rule_hash("BTCUSDT", base) == rt.rule_hash("BTCUSDT", copy)   # Los ids de los bloques, el nombre y kitchenRef no cuentan
    other_exit = kitchen_rule(im_doc(), {"stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 2})
    assert rt.rule_hash("BTCUSDT", base) != rt.rule_hash("BTCUSDT", other_exit)
    vwap = {**im_doc(), "ctx": [{"uid": "c", "id": "side", "p": {"line": "p:vwap", "dir": "favor"}}]}
    a = kitchen_rule(vwap, settings={"page": {"vwap": {"type": "session"}}})
    b = kitchen_rule(vwap, settings={"page": {"vwap": {"type": "rolling", "rollingPeriod": 50}}})
    assert rt.rule_hash("BTCUSDT", a) != rt.rule_hash("BTCUSDT", b)
    # Un ajuste que la estrategia no lee no la cambia
    c = kitchen_rule(im_doc(), settings={"page": {"vwap": {"type": "rolling"}}, "session": {"smc": {"swing": 30}}})
    assert rt.rule_hash("BTCUSDT", c) == rt.rule_hash("BTCUSDT", base)
    # Limpiar otra vez lo ya limpio (al cargarla del registro o del tablero) da la misma regla
    again = rt.clean_rule(json.loads(json.dumps(b)))
    assert again == b


def test_lo_que_no_se_puede_probar_lo_dice_y_no_corre():
    fixed = kitchen_rule({**im_doc(), "zone": {"picks": [{"uid": "z", "type": "one", "kind": "draw", "lo": 99.0, "hi": 101.0, "from": MS}]}})
    assert any("zona fija" in why for why in kt.unsupported("TESTUSDT", fixed))
    flow = kitchen_rule({**im_doc(), "gat": [{"blocks": [{"uid": "s", "id": "ST", "p": {}}]}]})
    assert any("almacén de trades" in why for why in kt.unsupported("TESTUSDT", flow))   # Sin almacén: corre sobre velas
    assert kt.unsupported("TESTUSDT", kitchen_rule(im_doc())) == []
    assert kt.clean_rule({"kitchen": {"doc": {"side": "long", "ctx": [], "gat": [{"blocks": []}]}}, "tf": 60}) is None   # Sin gatillo
    assert kt.clean_rule({"kitchen": {"doc": im_doc()}, "tf": 1}) is None   # El backtesting global no tiene 1 minuto


def test_las_filas_del_trade_elegido_son_las_de_la_cocina():
    bars = walk(3000, 7)
    rule = kitchen_rule(im_doc(ctx=[{"uid": "c", "id": "side", "p": {"line": "e50", "dir": "favor"}}]))
    trace = {}
    result = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE, None, base=False, trace=trace)
    trade = result["trades"][0]
    k = trace["ctx"]["T"].index(trade["signal"])
    rows = kt.context_rows(trace, trade["dir"], k - 20, k + 20, k)
    keys = {row["key"] for row in rows}
    assert {"kctx", "kstep0", "kb:c0", "kb:g0b0"} <= keys
    at = {row["key"]: dict(row["items"])[trade["signal"]] for row in rows}
    assert at["kctx"] == 1 and at["kstep0"] == 1 and at["kb:g0b0"] == 1   # En la vela de la señal se cumplía todo


def test_la_zona_de_cada_senal_es_la_misma_que_recorriendo_todas_las_zonas():
    """zone_by mira solo las zonas vivas y cerca de la vela (en BTC 15m, recorrerlas todas en cada señal tardaba 6 s):
    da lo mismo que recorrerlas todas, en cada vela."""
    bars = walk(3000, 11)
    facts = kitchen.Facts("TEST", TF, bars, full=True)
    doc = kitchen.clean_doc({"side": "long", "ctx": [], "gat": [{"blocks": [{"uid": "i", "id": "IM", "p": {}}]}],
                             "zone": {"picks": [{"uid": "f", "type": "kind", "kind": "fvg", "dir": "any"},
                                                {"uid": "s", "type": "kind", "kind": "sr", "dir": "any"}],
                                      "rel": "near", "atr": 1.0, "when": "first"}})
    layer = facts.side(doc, 1)["zone"]

    def every(i):
        atr = float(facts.atr[i]) if facts.atr[i] > 0 else 0.0
        best = None
        for chosen in layer["picks"].values():
            for z in chosen:
                if not z["a"] <= i <= z["b"]:
                    continue
                lo = float(z["lo"] if np.isscalar(z["lo"]) else z["lo"][i - z["a"]])
                hi = float(z["hi"] if np.isscalar(z["hi"]) else z["hi"][i - z["a"]])
                gap = max(0.0, lo - float(facts.H[i]), float(facts.L[i]) - hi)
                if gap <= kitchen.CANDLE_ZONE_ATR * atr and (best is None or gap < best[0]):
                    best = (gap, lo, hi)
        return None if best is None else [best[1], best[2]]

    found = 0
    for i in range(300, facts.n):
        got = facts.zone_by(layer, i)
        assert got == every(i)
        found += got is not None
    assert found > 300


def test_las_zonas_de_la_vela_elegida_son_las_mismas_que_recorriendo_todas():
    """zones_at mira solo las zonas vivas que pueden quedar cerca de la vela o del clic, y saca «desde cuándo» con numpy
    (en BTC 15m, el recorrido de antes tardaba 24 s por vela): da lo mismo que el recorrido de antes."""
    bars = walk(3000, 13)
    facts = kitchen.Facts("TEST", TF, bars, full=True)

    def before(i, price=None):
        atr = float(facts.atr[i]) if facts.atr[i] > 0 else 0.0
        found, seen = [], set()
        for kind in kitchen.ZONE_KINDS:
            for z in facts.zones(kind):
                if not z["a"] <= i <= z["b"]:
                    continue
                k = i - z["a"]
                moving = [z[f] for f in ("lo", "hi", "edge") if f in z and not np.isscalar(z[f])]
                lo, hi = (float(z[f] if np.isscalar(z[f]) else z[f][k]) for f in ("lo", "hi"))
                edge = None if "edge" not in z else float(z["edge"] if np.isscalar(z["edge"]) else z["edge"][k])
                while k > 0 and all(values[k - 1] == values[k] for values in moving) and moving:
                    k -= 1
                since = z["a"] + k if moving else z["a"]
                gap = max(0.0, lo - float(facts.H[i]), float(facts.L[i]) - hi)
                off = None if price is None else max(0.0, lo - price, price - hi)
                if min(gap, gap if off is None else off) > kitchen.CANDLE_ZONE_ATR * atr or (kind, z["way"], lo, hi) in seen:
                    continue
                seen.add((kind, z["way"], lo, hi))
                under = off is not None and off <= 0.15 * atr
                found.append({"kind": kind, "way": z["way"], "lo": lo, "hi": hi, "touch": gap == 0,
                              "gapAtr": round(gap / atr, 2) if atr else None, "under": under, "from": bars[since]["t"],
                              **({} if edge is None else {"edge": edge}),
                              "rank": (0, hi - lo, off) if under else (1, gap if off is None else off, hi - lo)})
        found.sort(key=lambda item: item["rank"])
        return [{key: value for key, value in item.items() if key != "rank"} for item in found[:kitchen.CANDLE_ZONES]]

    rng = random.Random(5)
    offered = 0
    for i in range(400, facts.n, 7):
        price = None if i % 2 else float(facts.L[i] + (facts.H[i] - facts.L[i]) * rng.random() + facts.atr[i] * rng.uniform(-4, 4))
        got = facts.zones_at(i, price)
        assert got == before(i, price)
        offered += len(got)
    assert offered > 500


def test_la_vela_elegida_en_la_fase_entera_arma_las_liquidaciones_solo_hasta_esa_vela(monkeypatch):
    """Armar las zonas de liquidaciones de toda la fase solo para mirar una vela tardaba (BTC 4h, unos 3 s): se arman con
    las LIQ_BARS velas hasta la elegida, y dan lo mismo que la simulación manual en ese momento."""
    bars = walk(3000, 9)
    calls = []

    def zones_at(symbol, t, opened, sources, cache):
        calls.append(t)
        step = 0.002 * opened * (1 + (t // MS) % 3)   # Los bordes cambian cada tanto: la zona sigue siendo la misma
        return [{"low": opened - step, "high": opened + step}], None

    monkeypatch.setattr(kitchen.liq_store, "_sources", lambda symbol: [([symbol], None)])
    monkeypatch.setattr(kitchen.liq_sweeps, "zones_at", zones_at)
    i = 2500
    full = kitchen.Facts("TLIQA", TF, bars, full=True)
    got = [z for z in full.zones_at(i) if z["kind"] == "liq"]
    assert len(calls) == kitchen.LIQ_BARS and calls[-1] == bars[i]["t"]   # Ninguna vela posterior ni de toda la fase
    assert got
    window = kitchen.Facts("TLIQB", TF, bars[:i + 1])   # La simulación manual con las velas hasta la elegida
    assert got == [z for z in window.zones_at(i) if z["kind"] == "liq"]


# ==================== Las ayudas en palabras ====================

def test_las_ayudas_dicen_el_costo_del_stop_y_el_acierto_minimo():
    bars = walk(2000, 6)
    facts = kitchen.Facts("TEST", TF, bars, full=True)
    doc = kitchen.clean_doc(im_doc())
    out = kitchen.answer(facts, doc, 300, page_marks=0, lines=False, funnel=True)
    got = kt.costs(facts, doc, {"stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 3}, out["signals"], 300)
    assert got["n"] == len(out["signals"]) > 0
    # Ganar 3R menos la comisión contra perder 1R más la comisión: el acierto con que se empata (la comisión, sin redondear)
    assert abs(got["minWin"] - 100 * (1 + got["feeR"]) / 4) <= 0.15
    assert out["funnel"]["signals"] == len(out["signals"]) and out["funnel"]["bars"] == len(bars) - 300
    assert out["lines"] == {}   # La fase entera no manda las líneas: serían cientos de miles de valores
    rle = kt.times_rle([0, 10, 20, 40, 50], 10)
    assert rle == [[0, 10, 3], [40, 10, 2]]


# ==================== Las series del servidor, las de la página en la fase entera ====================

def candles_of(bars):
    return [{"timestamp": b["t"], "open": b["o"], "high": b["h"], "low": b["l"], "close": b["c"], "volume": b["vol"]} for b in bars]


def close(a, b, tol=1e-9):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= tol * max(1.0, abs(a), abs(b))


def same(a, b, tol=1e-9):
    return len(a) == len(b) and all(close(x, y, tol) for x, y in zip(a, b))


@pytest.mark.skipif(shutil.which("node") is None, reason="sin node")
def test_las_series_del_servidor_son_las_de_la_pagina_en_la_fase_entera(tmp_path):
    bars = walk(3200, 2, ms=15 * 60000)
    candles = candles_of(bars)
    rnd = random.Random(1)
    oi, value = [], 50_000.0
    for c in candles:
        value *= 1 + (rnd.random() - 0.5) * 0.01
        oi.append({"timestamp": c["timestamp"], "openInterest": value})
    cases = [
        {"name": "sesion", "vwap": {"type": "session", "resetHour": 0, "rollingPeriod": 20, "bandMultipliers": [1.0, 2.0, 3.0], "anchorTimestamp": None,
                                     "applyCryptoAdjustment": True}, "smoothing": 3, "resetPeriod": 100},
        {"name": "movil", "vwap": {"type": "rolling", "resetHour": 0, "rollingPeriod": 48, "bandMultipliers": [0.5, 1.5, 2.5], "anchorTimestamp": None,
                                    "applyCryptoAdjustment": False}, "smoothing": 7, "resetPeriod": 37},
        {"name": "anclado", "vwap": {"type": "anchored", "resetHour": 0, "rollingPeriod": 20, "bandMultipliers": [1.0, 2.0, 3.0],
                                      "anchorTimestamp": candles[0]["timestamp"], "applyCryptoAdjustment": True}, "smoothing": 1, "resetPeriod": 6000},
    ]
    payload = {"candles": candles, "cases": [{**c, "symbol": "BTCUSDT", "interval": "15", "oi": oi} for c in cases]}
    (tmp_path / "in.json").write_text(json.dumps(payload), encoding="utf-8")
    run = subprocess.run(["node", str(HERE / "kitchen_full_parity.mjs"), str(tmp_path / "in.json"), str(tmp_path / "out.json")],
                         capture_output=True, text=True, timeout=180, encoding="utf-8")
    assert run.returncode == 0, run.stderr[-600:]
    page = json.loads((tmp_path / "out.json").read_text(encoding="utf-8"))
    wanted = set(kitchen_page.LINE_KEYS) | set(kitchen_page.OI_KEYS) | {"delta", "cvd"}
    times = np.array([p["timestamp"] for p in oi], dtype=np.int64)
    values = np.array([p["openInterest"] for p in oi], dtype=float)
    for c in cases:
        settings = {"vwap": c["vwap"], "oi": {"smoothing": c["smoothing"]}, "cvd": {"resetPeriod": c["resetPeriod"]}}
        mine, errors = kitchen_page.full_series("BTCUSDT", 15, bars, wanted, settings, oi=(times, values))
        got = page[c["name"]]
        assert not errors, errors
        assert same(mine["nums"]["delta"], got["nums"]["delta"]), c["name"]
        # Con más de 5,000 velas por suma el servidor resta sumas acumuladas: igual salvo el redondeo
        assert same(mine["nums"]["cvd"], got["nums"]["cvd"], 1e-9 if c["resetPeriod"] <= kitchen_page.EXACT_SUM_BARS else 1e-7), c["name"]
        for key in kitchen_page.OI_KEYS:
            assert same(mine["nums"][key], got["nums"][key]), (c["name"], key)
        lines = {k: v for k, v in mine["lines"].items()}
        assert set(lines) == set(got["lines"]), c["name"]
        for key in lines:
            assert same(lines[key], got["lines"][key], 1e-9), (c["name"], key)


def test_el_oi_acumulado_de_la_fase_mira_la_serie_antes_de_la_primera_vela():
    """En la fase entera, las primeras velas leen el OI de hace 999 velas en la serie (la página, en su ventana, solo ve sus
    velas). Desde la vela 999 los dos dan lo mismo: el cambio del OI en las últimas 1,000 velas."""
    bars = walk(1500, 8, ms=15 * 60000)
    step = 15 * 60000
    times = np.array([bars[0]["t"] - 1000 * step + k * step for k in range(2500)], dtype=np.int64)
    values = np.linspace(1000.0, 3500.0, len(times))
    mine, _ = kitchen_page.full_series("BTCUSDT", 15, bars, {"oi"}, None, oi=(times, values))
    at = lambda t: float(values[int(np.searchsorted(times, t, side="right")) - 1])
    for i in (0, 10, 500, 998, 999, 1400):
        t = bars[i]["t"]
        assert close(mine["nums"]["oi"][i], at(t) - at(t - kitchen_page.OI_BACK * step))


# ==================== Los ajustes viajan con la versión ====================

def test_otros_ajustes_de_sr_v2_dan_las_mismas_zonas_y_senales_en_el_global_y_en_la_simulacion():
    """S&R v2 con otras velas por lado: la cocina de la simulación (kitchen.evaluate, con los ajustes de la sesión) y el
    backtesting global (la fase entera, con los ajustes de la versión) dan las mismas señales en las mismas velas."""
    bars = walk(3000, 12)
    doc = {"side": "both", "ctx": [], "zone": {"picks": [{"uid": "z", "type": "kind", "kind": "sr", "dir": "any"}], "rel": "near", "atr": 0.5, "when": "last"},
           "gat": [{"blocks": [{"uid": "h", "id": "zrech", "p": {}}]}]}
    session = {"sr": {"bars": 3, "cluster": 0.3}}
    clean = kitchen.clean_doc(doc)
    settings = kitchen_page.settings_for(clean, {"session": session})
    assert settings == {"session": session}
    # El global: la fase entera, con los ajustes de la versión
    full = kitchen.Facts("TEST", TF, bars, full=True)
    full.session = kitchen.clean_session(settings["session"])
    whole = sorted(bars[i]["t"] for sd in (1, -1) for i in full.side(clean, sd)["signals"])
    full.session = kitchen.clean_session(None)
    factory = sorted(bars[i]["t"] for sd in (1, -1) for i in full.side(clean, sd)["signals"])
    assert whole != factory   # Con otras velas por lado, otras zonas
    # La simulación manual: las últimas 1,000 velas, con los ajustes de la sesión
    rows = [[b["t"], b["o"], b["h"], b["l"], b["c"], b["vol"]] for b in bars]
    sim = kitchen.evaluate("TEST", TF, rows, doc, view=1000, settings=session)
    seen = sorted(sim["times"][s["i"]] for s in sim["signals"])
    # Lejos del comienzo de la ventana (los niveles que nacieron antes la simulación también los ve: usa todas las velas)
    late = bars[-500]["t"]
    assert [t for t in seen if t >= late] == [t for t in whole if t >= late]
    assert [t for t in seen if t >= late]


def test_cada_version_guarda_sus_ajustes_y_las_fases_que_vio(tmp_path, monkeypatch):
    monkeypatch.setenv("ORDERFLOW_STRATEGIES", str(tmp_path))
    doc = {**im_doc(), "exit": {"stop": "atr", "atr": 1.5, "rr": 3}}
    kitchen_store.upsert({"id": "kx", "name": "X", "symbol": "BTCUSDT", "tf": "4h",
                          "versions": [{"v": 1, "at": 1, "doc": doc, "settings": {"page": {"cvd": {"resetPeriod": 50}}}}],
                          "seen": {"phases": [2]}})
    kitchen_store.upsert({"id": "kx", "name": "X", "symbol": "BTCUSDT", "tf": "4h", "versions": [{"v": 2, "at": 2, "doc": doc}],
                          "seen": {"phases": [3]}})
    item = kitchen_store.get("kx")
    assert [v["v"] for v in item["versions"]] == [1, 2]
    assert item["versions"][0]["settings"] == {"page": {"cvd": {"resetPeriod": 50}}}
    assert "settings" not in item["versions"][1]
    assert item["seen"] == {"phases": [2, 3]}   # Una fase vista no se olvida
    assert kitchen_store.clean_seen({"phases": [1, 2, 7, True]}) == {"phases": [1, 2]}


# ==================== El order flow de la fase, desde el calentamiento (03/12) ====================

def test_el_order_flow_propio_de_la_fase_se_lee_desde_las_velas_de_calentamiento(tmp_path, monkeypatch):
    """Pruebas del global con las T de la cocina (03/12/2026): la tabla exacta de la vela (Máx Δ, Mín Δ) y los Elementos
    OF con valores propios se leían desde la primera vela de la fase, sin las de calentamiento. En sus primeras velas
    «N veces lo típico» se medía con menos historia que en la simulación (T24, 5m: una señal de menos al empezar la fase 2)."""
    monkeypatch.setattr(rt, "tester_dir", lambda: tmp_path)
    day = kt.oe.DAY_MS
    phase = {"phase": 2, "from": "1970-03-01", "to": "1970-03-20", "start": 59 * day, "end": 78 * day}
    asked = []

    def detect(symbol, tf, start, end, known, *args, **kwargs):
        asked.append((start, end))
        step = tf * 60000
        first = -(-start // step) * step
        bars = [{"t": t, "delta": 1.0, "vol": 10.0, "cum": 1.0, "maxd": 2.0, "mind": -1.0} for t in range(first, end + 1, step)]
        return {"bars": bars, "events": []}

    monkeypatch.setattr(kt.oe, "detect", detect)
    got = kt._detect_flow("TEST", 60, phase, kitchen.OF_FACTORY)
    warm = max(rt.LEAD_BARS * 60 * 60000, rt.LEAD_DAYS * day)
    assert min(a for a, _ in asked) == phase["start"] - warm
    assert min(got["bars"]) == phase["start"] - warm          # las velas de calentamiento traen su tabla
    assert max(got["bars"]) < phase["end"]
    assert kt._flow_path("TEST", 60, phase, kitchen.OF_FACTORY).name.endswith("_w.npz")   # los archivos de antes no se reusan
