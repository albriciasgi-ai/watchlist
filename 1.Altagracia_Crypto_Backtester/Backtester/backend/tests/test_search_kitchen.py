"""La búsqueda genética desde una estrategia de la cocina (search_kitchen.py, 02/12/2026): que el genoma de la base sea la
estrategia exacta, que cada candidata sea una regla válida con la misma estructura, que las partes elegidas limiten lo que
se varía, que no varíe los valores propios de un Elemento OF, que el azar entre solo donde deja el contexto, y que la
búsqueda corra de punta a punta con la base en el informe y guarde una candidata como versión nueva.
Uso: python -m pytest tests/test_search_kitchen.py"""
import random
import time

import numpy as np

import kitchen
import kitchen_store
import kitchen_tester as kt
import rule_search as rs
import rule_tester as rt
import search_kitchen as sk
from test_rule_search import TF, fake_market

DOC = {
    "side": "both",
    "ctx": [{"uid": "c1", "id": "side", "p": {"line": "e50", "dir": "favor"}}],
    "zone": {"picks": [], "rel": "near", "atr": 0.5, "when": "first"},
    "gat": [{"mode": "all", "min": 1, "win": 5, "blocks": [{"uid": "g1", "id": "IM", "p": {"bars": 3, "atr": 2.0, "dir": "favor"}}]},
            {"mode": "min", "min": 1, "win": 4, "blocks": [{"uid": "g2", "id": "VH", "p": {"dir": "favor"}},
                                                          {"uid": "g3", "id": "ST", "p": {"target": 5, "dir": "favor"}}]}],
    "links": [{"type": "after", "max": 10}],
    "exit": {"stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 3, "sizeMode": "risk", "amount": 10},
}


def store(monkeypatch, tmp_path, doc=DOC, tf="4h"):
    monkeypatch.setenv("ORDERFLOW_STRATEGIES", str(tmp_path / "strategies"))
    kitchen_store.upsert({"id": "kbase", "name": "Base", "symbol": "BTCUSDT", "tf": tf, "versions": [{"v": 1, "at": 1, "doc": doc}]})


def test_el_genoma_de_la_base_es_la_estrategia_exacta(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    part = sk.config_part({"id": "kbase", "v": 1})
    assert part["tf"] == 240 and part["genes"]
    for gene in part["genes"]:
        assert 0 <= gene["base"] < len(gene["options"]) and len(gene["options"]) >= 2
    rule = sk.decode(sk.base_genome(part["genes"]), part)[0]
    original = kt.clean_rule({"kitchen": {"doc": DOC, "exit": DOC["exit"]}, "kitchenRef": {"id": "kbase", "v": 1, "name": "Base"}, "tf": 240})
    assert rt.rule_hash("B", rule) == rt.rule_hash("B", original)
    assert sk.changes(part["genes"], sk.base_genome(part["genes"])) == []


def test_cada_candidata_es_una_regla_valida_con_la_misma_estructura(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    parts = [p for p in sk.PARTS if p != "blocks"]   # Sin sumar bloques: la estructura queda
    cfg = rs.clean_config({"base": {"from": "kitchen", "id": "kbase", "v": 1, "parts": parts}, "seed": 3})
    assert cfg["tfs"] == [240] and cfg["kitchen"]["parts"] == parts
    rng = random.Random(4)
    keys = set()
    for _ in range(300):
        genome = rs.random_genome(cfg, rng)
        rule = rs.decode(genome, cfg)
        assert rule is not None and rule == rt.clean_rule(rule)
        doc = rule["kitchen"]["doc"]
        assert len(doc["gat"]) == 2 and all(step["blocks"] for step in doc["gat"])
        assert {b["id"] for b in doc["gat"][0]["blocks"]} == {"IM"}
        assert {b["id"] for b in doc["gat"][1]["blocks"]} <= {"VH", "ST"}
        assert all(1 <= step["min"] <= len(step["blocks"]) for step in doc["gat"])
        keys.add(rs.rule_key(rule))
    assert len(keys) > 100   # Variadas de verdad


def test_las_partes_elegidas_limitan_lo_que_se_varia_y_no_los_valores_propios_de_order_flow(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    exit_only = sk.config_part({"id": "kbase", "v": 1, "parts": ["exit"]})
    assert exit_only["genes"] and all(g["part"] == "exit" for g in exit_only["genes"])
    full = sk.config_part({"id": "kbase", "v": 1, "parts": list(sk.PARTS)})
    # El Stacked Imbalance (ST) tiene valores propios (target, vol, min): cada juego es otra detección de la fase entera
    assert not any(g["path"][:4] == ["gat", 1, "blocks", 1] and g["path"][-2] == "p" for g in full["genes"])
    assert any(g["name"] == "side" for g in full["genes"])
    assert not any(g["name"] == "side" for g in sk.config_part({"id": "kbase", "v": 1})["genes"])   # Lado: apagado de fábrica
    # Sumar bloques: hasta 5, con los grupos elegidos; sin order flow de fábrica
    five = sk.config_part({"id": "kbase", "v": 1, "parts": ["blocks"], "maxExtra": 9})
    assert five["maxExtra"] == 5 and sum(1 for g in five["genes"] if g["name"].endswith(".what")) == 5
    whats = next(g for g in five["genes"] if g["name"] == "add0.what")["options"]
    assert {"id": "WF"} in whats and {"id": "BS"} in whats and not any(o and o["id"] == "ST" for o in whats)
    only = sk.config_part({"id": "kbase", "v": 1, "parts": ["blocks"], "catalog": ["smc"]})
    assert {o["id"] for o in next(g for g in only["genes"] if g["name"] == "add0.what")["options"] if o} == set(sk.smc.CODES)


def test_quitar_y_sumar_bloques_y_lo_que_cambio_en_palabras(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    part = sk.config_part({"id": "kbase", "v": 1})
    genome = sk.base_genome(part["genes"])
    names = {g["name"]: g for g in part["genes"]}
    genome["ctx0.on"] = names["ctx0.on"]["options"].index(False)
    genome["gat1.b0.on"] = names["gat1.b0.on"]["options"].index(False)
    genome["gat1.b1.on"] = names["gat1.b1.on"]["options"].index(False)   # Los dos: queda el primero
    genome["ctx.extra"] = 2   # EMA 200 a favor
    genome["exit.rr"] = names["exit.rr"]["options"].index(2.0)
    doc = sk.apply(part["doc"], part["genes"], genome)
    assert [b["p"].get("line") for b in doc["ctx"]] == ["e200"]
    assert [b["id"] for b in doc["gat"][1]["blocks"]] == ["VH"] and doc["gat"][1]["mode"] == "all"
    assert doc["exit"]["rr"] == 2.0
    words = sk.changes(part["genes"], genome)
    assert any("quitado" in w for w in words) and any("3 → 2" in w for w in words) and any("EMA 200" in w for w in words)
    # Una estrategia con una zona fija no se puede probar en el histórico
    fixed = {**DOC, "zone": {"picks": [{"type": "one", "kind": "draw", "lo": 1, "hi": 2, "from": 0}], "rel": "near"}}
    kitchen_store.upsert({"id": "kfija", "name": "Fija", "symbol": "BTCUSDT", "tf": "4h", "versions": [{"v": 1, "at": 1, "doc": fixed}]})
    try:
        sk.config_part({"id": "kfija", "v": 1})
        assert False, "tenía que decir que no"
    except ValueError as error:
        assert "zona fija" in str(error)


def test_el_azar_de_la_busqueda_entra_solo_donde_deja_el_contexto(monkeypatch, tmp_path):
    fake_market(monkeypatch)
    store(monkeypatch, tmp_path, {**DOC, "gat": DOC["gat"][:1], "links": []})
    cfg = rs.clean_config({"base": {"from": "kitchen", "id": "kbase", "v": 1}, "funnel": False, "split": "2021-07-01", "minTrades": 5, "minCoins": 1})
    evaluator = rs.Evaluator(cfg)
    rule = rs.decode(sk.base_genome(cfg["kitchen"]["genes"]), cfg)
    item = evaluator.load("AAAUSDT", TF, rule)
    trades = [{"dir": 1, "r": 0.0, "stop_atr": 1.5, "entry_t": 0, "exit_t": 0}]
    closed = {1: np.zeros(item["n"], dtype=bool), -1: np.zeros(item["n"], dtype=bool)}
    assert evaluator._control("AAAUSDT", TF, item, rule, trades, "train", "random", closed)["avgR"] is None
    result = evaluator.evaluate(rule)
    assert result["train"]["n"] > 0


def test_la_busqueda_desde_una_estrategia_corre_y_guarda_una_version(monkeypatch, tmp_path):
    fake_market(monkeypatch)
    store(monkeypatch, tmp_path, {**DOC, "gat": DOC["gat"][:1], "links": []})
    monkeypatch.setattr(rs, "search_dir", lambda: tmp_path / "search")
    kt._facts.clear()
    answer = rs.start({"base": {"from": "kitchen", "id": "kbase", "v": 1, "parts": ["params", "exit"]}, "seed": 5, "population": 5,
                       "generations": 2, "minTrades": 5, "minCoins": 1, "split": "2021-07-01", "funnel": False,
                       "checkNew": False, "checkStocks": False})
    assert answer["success"], answer
    for _ in range(3000):
        if rs.job_status(answer["job"])["state"] != "running":
            break
        time.sleep(0.2)
    status = rs.job_status(answer["job"])
    assert status["state"] == "done", status
    found = rs.summary(answer["search"])
    report = found["report"]
    assert report["base"]["changes"] == [] and report["base"]["train"]["n"] > 0
    assert any(row["changes"] == [] for row in found["best"]) or report["base"]["fitness"] < found["best"][-1]["fitness"]
    assert all("doc" in row and "changes" in row for row in found["best"])
    assert rs.history()[0]["config"]["kitchen"]["name"] == "Base" and "genes" not in rs.history()[0]["config"]["kitchen"]
    # Dos candidatas con los mismos trades tienen el mismo resultado, y solo la primera (la base, si es ella) queda en la lista
    state = rs.load(answer["search"])
    for record in state["evaluated"].values():
        if record.get("same"):
            assert record["train"] == state["evaluated"][record["same"]]["train"]
    assert len({r["sig"] for r in state["evaluated"].values() if not r.get("same")}) == sum(1 for r in state["evaluated"].values() if not r.get("same"))
    shown = {row["key"] for row in found["best"]}
    assert not any(state["evaluated"][k].get("same") for k in shown)
    other = next(row for row in found["best"] if row["changes"])
    # Como versión de la base
    saved = rs.save_candidate(answer["search"], other["key"], as_new=False)
    assert saved["success"] and saved["v"] == 2 and saved["id"] == "kbase" and not saved["new"]
    item = kitchen_store.get("kbase")
    assert [v["v"] for v in item["versions"]] == [1, 2]
    again = kt.clean_rule({"kitchen": {"doc": item["versions"][1]["doc"], "exit": item["versions"][1]["doc"]["exit"]}, "kitchenRef": {}, "tf": 240})
    assert rs.rule_key(again) == other["key"]
    # Otra vez la misma: no suma una versión igual (la anterior ya la tiene)
    twice = rs.save_candidate(answer["search"], other["key"], as_new=False)
    assert twice["success"] and twice["v"] == 2 and twice["already"] == "base"
    assert [v["v"] for v in kitchen_store.get("kbase")["versions"]] == [1, 2]
    # La estrategia tal como está no se guarda: es la versión 1
    base_key = next(k for k, r in state["evaluated"].items() if r["genome"] == sk.base_genome(state["config"]["kitchen"]["genes"]))
    same = rs.save_candidate(answer["search"], base_key)
    assert same["success"] and same["id"] == "kbase" and same["v"] == 1 and same["already"] == "base"
    # Como estrategia nueva (de fábrica): otra en la lista, con su nombre, la moneda y el marco de la base, una sola vez
    another = next((row for row in found["best"] if row["changes"] and row["key"] != other["key"]), None)
    if another is not None:
        fresh = rs.save_candidate(answer["search"], another["key"])
        assert fresh["success"] and fresh["new"] and fresh["v"] == 1 and fresh["id"] != "kbase"
        listed = kitchen_store.get(fresh["id"])
        assert listed["name"].startswith("Base · búsqueda") and listed["tf"] == kitchen_store.get("kbase")["tf"]
        assert rs.save_candidate(answer["search"], another["key"])["already"] == "saved"
        assert len(kitchen_store.load()["list"]) == 2


def test_una_busqueda_de_elementos_basicos_no_cambia():
    cfg = rs.clean_config({"tfs": [240], "codes": ["RF"]})
    assert "kitchen" not in cfg and "e1" in rs._options(cfg)
    assert rs.complexity(rs.decode(rs.random_genome(cfg, random.Random(1)), cfg)) >= 1
    assert kitchen.clean_exit({"stop": "atr"})["stop"] == "atr"


def test_sumar_bloques_en_el_contexto_en_un_paso_y_como_paso_nuevo_y_cambiar_por_otro_de_su_familia(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    part = sk.config_part({"id": "kbase", "v": 1, "parts": ["blocks"], "maxExtra": 3})
    names = {g["name"]: g for g in part["genes"]}
    genome = sk.base_genome(part["genes"])

    def pick(name, value):
        genome[name] = names[name]["options"].index(value)
    pick("add0.what", {"id": "WF"})
    pick("add0.where", "ctx")
    pick("add1.what", {"id": "BS"})
    pick("add1.where", "in0")
    pick("add1.dir", "contra")
    pick("add2.what", {"id": "EQ"})
    pick("add2.where", "new0")
    pick("add2.scale", 2.0)
    pick("swap.gat.0.blocks.0", "FV")   # El Impulso por el FVG nuevo (la misma familia)
    rule, doc = sk.decode(genome, part)
    clean = rule["kitchen"]["doc"]
    assert [b["id"] for b in clean["ctx"]] == ["side", "WF"]
    assert [[b["id"] for b in g["blocks"]] for g in clean["gat"]] == [["EQ"], ["FV", "BS"], ["VH", "ST"]]
    assert len(clean["links"]) == 2 and clean["gat"][1]["blocks"][1]["p"]["dir"] == "contra"
    assert clean["gat"][0]["blocks"][0]["p"]["eqLength"] == 6   # Sus parámetros ×2
    words = sk.changes(part["genes"], genome)
    assert "Suma Ruptura de fractal en el contexto" in words
    assert any(w.startswith("Suma Ruptura de estructura") and "en el paso 1" in w and "en contra" in w for w in words)
    assert any("como paso nuevo antes del paso 1" in w and "×2" in w for w in words)
    assert any(w.endswith("→ FVG nuevo") for w in words)
    assert rule == rt.clean_rule(rule)
    # Al azar: siempre reglas válidas y como mucho 4 pasos
    rng = random.Random(2)
    for _ in range(200):
        g = sk.base_genome(part["genes"])
        for gene in part["genes"]:
            if rng.random() < 0.4:
                g[gene["name"]] = rng.randrange(len(gene["options"]))
        rule = sk.decode(g, part)[0]
        assert rule is not None and rule == rt.clean_rule(rule) and len(rule["kitchen"]["doc"]["gat"]) <= kitchen.MAX_STEPS


def test_pedir_mas_r_que_la_base(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    cfg = rs.clean_config({"base": {"from": "kitchen", "id": "kbase", "v": 1}, "funnel": True, "minTrades": 20, "minCoins": 1})
    cfg["kitchen"]["baseR"] = {"a": 0.2, "b": 0.1}
    seg = lambda r: {"n": 100, "avgR": r, "edge": 0.3, "se": 0.05, "coinsUp": 3, "coinsWith": 3}
    better = {"parts": {"a": seg(0.3), "b": seg(0.15)}, "train": seg(0.2), "complexity": 1, "changes": ["x"]}
    worse = {"parts": {"a": seg(0.3), "b": seg(0.0)}, "train": seg(0.15), "complexity": 1, "changes": ["x"]}
    assert rs.beats_base(better, cfg) and not rs.beats_base(worse, cfg)
    assert rs.fitness(worse, cfg) == round(rs.fitness(better, cfg) - 0.1, 4)
    cfg["kitchen"]["beatBase"] = False
    assert rs.beats_base(worse, cfg) and rs.fitness(worse, cfg) == rs.fitness(better, cfg)
    # Un bloque sumado castiga 0.05 R (la búsqueda de siempre, 0.02 por pieza)
    assert rs.fitness({**better, "complexity": 2}, cfg) == round(rs.fitness(better, cfg) - 0.05, 4)


def test_sin_gasto_las_fases_2_y_3_corren_sin_confirmar_y_la_3_no_pide_la_2(monkeypatch):
    monkeypatch.setattr(rt, "phases", lambda symbol, rule=None: [{"phase": n, "available": True, "from": "x", "to": "y"} for n in (1, 2, 3)])
    monkeypatch.setattr(rt, "codes_for", lambda symbol, tf: None)
    monkeypatch.setattr(rt, "gate", lambda symbol, rule, n: {"hash": "h", "stored": None, "variantsPhase1": 0, "rulesInPhase": 0,
                                                             "ranPhase1": True, "ranPhase2": False,
                                                             "blocked": "La fase 3 pide haber corrido antes esta misma regla en la fase 2" if n == 3 else None})
    monkeypatch.setattr(rt.threading, "Thread", lambda target, daemon=True: type("T", (), {"start": lambda self: None})())
    rule = {"tf": 240, "codes": ["RF"], "recipe": {"slots": [{"codes": ["RF"]}], "mode": "strict", "min": 1, "window": 1}}
    assert rt.start("AAAUSDT", rule, 3)["success"] is False
    assert rt.start("AAAUSDT", rule, 2).get("needsConfirm")
    free3 = rt.start("AAAUSDT", rule, 3, free=True)
    assert free3["success"] and free3.get("job") and free3["gate"]["free"]
    assert rt.start("AAAUSDT", rule, 2, free=True).get("job")


def test_sin_gasto_en_la_fase_1_armar_da_los_trades_y_lo_probado_no_cuenta_como_variante(monkeypatch):
    from test_kitchen_tester import PHASE, im_doc, walk
    monkeypatch.setattr(rt.fs, "minutes", lambda *a: None)
    bars = walk(1500)
    doc = {**im_doc(), "exit": {"stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 3}}
    quick = kt._quick("TEST", 60, doc, {}, {"bars": bars, "events": []}, PHASE)
    rule = kt.clean_rule({"kitchen": {"doc": doc, "exit": doc["exit"], "settings": {}}, "tf": 60})
    summary = rt.run("TEST", rule, {"bars": bars, "events": []}, PHASE, None, base=False)["summary"]
    assert quick["n"] == summary["n"] > 0 and quick["avgR"] == summary["avgR"] and quick["winRate"] == summary["winRate"]
    # Una corrida sin gasto no cuenta como variante ni como fase gastada de su versión
    rows = [{"hash": "a", "phase": 1, "symbol": "X", "rule": {"kitchenRef": {"id": "k1", "v": 1}, "tf": 240}},
            {"hash": "b", "phase": 1, "symbol": "X", "free": True, "rule": {"kitchenRef": {"id": "k1", "v": 2}, "tf": 240}}]
    monkeypatch.setattr(rt, "history", lambda symbol=None, stale=False: rows)
    assert rt.gate("X", rule, 1)["variantsPhase1"] == 1
    monkeypatch.setattr(kitchen_store, "get", lambda sid: None)
    assert set(kt.spent("k1")["versions"]) == {"1"}
