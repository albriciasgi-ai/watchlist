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
    cfg = rs.clean_config({"base": {"from": "kitchen", "id": "kbase", "v": 1, "parts": list(sk.PARTS)}, "seed": 3})
    assert cfg["tfs"] == [240] and cfg["kitchen"]["parts"] == list(sk.PARTS)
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
    saved = rs.save_candidate(answer["search"], other["key"])
    assert saved["success"] and saved["v"] == 2
    item = kitchen_store.get("kbase")
    assert [v["v"] for v in item["versions"]] == [1, 2]
    again = kt.clean_rule({"kitchen": {"doc": item["versions"][1]["doc"], "exit": item["versions"][1]["doc"]["exit"]}, "kitchenRef": {}, "tf": 240})
    assert rs.rule_key(again) == other["key"]


def test_una_busqueda_de_elementos_basicos_no_cambia():
    cfg = rs.clean_config({"tfs": [240], "codes": ["RF"]})
    assert "kitchen" not in cfg and "e1" in rs._options(cfg)
    assert rs.complexity(rs.decode(rs.random_genome(cfg, random.Random(1)), cfg)) >= 1
    assert kitchen.clean_exit({"stop": "atr"})["stop"] == "atr"
