"""El barrido con la cocina (sweep_kitchen.py, 03/12/2026): las pruebas que arma (sumar cada bloque a una estrategia o
probarlo como su gatillo), una estrategia nueva desde cero, los topes y lo que no se puede, y el barrido de punta a punta:
lo que cada bloque deja contra lo que quita, las pruebas repetidas y «Sin gasto». Uso: python -m pytest tests/test_sweep_kitchen.py"""
import time

import pytest

import kitchen
import kitchen_store
import kitchen_tester as kt
import rule_tester as rt
import signal_sweep as sw
import sweep_kitchen as skw
from tests.test_rule_search import TF, fake_market

DOC = {
    "side": "both",
    "ctx": [{"uid": "c1", "id": "side", "p": {"line": "e50", "dir": "favor"}}],
    "zone": {"picks": [], "rel": "near", "atr": 0.5, "when": "first"},
    "gat": [{"mode": "all", "min": 1, "win": 5, "blocks": [{"uid": "g1", "id": "IM", "p": {"bars": 3, "atr": 2.0, "dir": "favor"}}]}],
    "links": [],
    "exit": {"stop": "atr", "atr": 1.5, "buf": 0.1, "rr": 3, "sizeMode": "risk", "amount": 10},
}


def store(monkeypatch, tmp_path, doc=DOC, tf="4h"):
    monkeypatch.setenv("ORDERFLOW_STRATEGIES", str(tmp_path / "strategies"))
    kitchen_store.upsert({"id": "kbase", "name": "Base", "symbol": "BTCUSDT", "tf": tf, "versions": [{"v": 1, "at": 1, "doc": doc}]})


def market(monkeypatch, tmp_path):
    fake_market(monkeypatch)
    monkeypatch.setattr(rt.fs, "minutes", lambda *a, **k: None)
    monkeypatch.setattr(rt, "_on_candles", lambda *a, **k: False)
    monkeypatch.setattr(sw, "sweep_dir", lambda: tmp_path / "sweep")
    kt._facts.clear()


def test_sumar_cada_bloque_en_los_lugares_sentidos_y_multiplicadores_elegidos(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    part = skw.clean_part({"source": "saved", "id": "kbase", "v": 1, "mode": "add", "places": ["ctx", "last", "new"],
                           "dirs": ["favor", "contra"], "scales": [1, 2], "groups": ["williams"]})
    assert part["tf"] == 240 and part["mode"] == "add"
    tests = skw.tests_of(part)
    entries = [e for e in skw.sk.CATALOG["williams"][1]]
    neutral = sum(1 for e in entries if e["id"] in kitchen.NEUTRAL)
    assert len(tests) == (len(entries) - neutral) * 3 * 2 * 2 + neutral * 3 * 2
    for t in tests:
        doc = t["doc"]
        added = [b for b in doc["ctx"] + [b for g in doc["gat"] for b in g["blocks"]] if b["uid"] == "add0"]
        assert len(added) == 1 and added[0]["id"] == t["entry"]["id"]
        assert added[0]["p"].get("dir", t["dir"]) == t["dir"] or t["entry"]["id"] in kitchen.NEUTRAL
        if t["where"] == "ctx":
            assert doc["ctx"][-1]["uid"] == "add0" and len(doc["gat"]) == 1
        elif t["where"] == "last":
            assert doc["gat"][0]["blocks"][-1]["uid"] == "add0"
        else:
            assert len(doc["gat"]) == 2 and doc["gat"][1]["blocks"][0]["uid"] == "add0" and len(doc["links"]) == 1
        # Cada prueba es una regla que el probador acepta
        assert kt.clean_rule({"kitchen": {"doc": doc, "exit": DOC["exit"]}, "tf": 240}) is not None
    # Un bloque que ya está en la estrategia no se suma otra vez
    lines = skw.clean_part({"source": "saved", "id": "kbase", "v": 1, "mode": "add", "groups": ["lineas"]})
    assert not any(t["key"].startswith("side:e50|") for t in skw.tests_of(lines))


def test_cada_bloque_como_gatillo_con_el_contexto_y_la_zona_de_la_estrategia(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    part = skw.clean_part({"source": "saved", "id": "kbase", "v": 1, "mode": "trigger", "groups": ["velas"]})
    for t in skw.tests_of(part):
        assert t["doc"]["ctx"] == kitchen.clean_doc(DOC)["ctx"] and len(t["doc"]["gat"]) == 1
        assert [b["id"] for b in t["doc"]["gat"][0]["blocks"]] == [t["entry"]["id"]]
        alone = skw._reference_doc(t["doc"])
        assert alone["ctx"] == [] and alone["gat"] == t["doc"]["gat"]


def test_una_estrategia_nueva_desde_cero_con_su_contexto_y_su_zona():
    part = skw.clean_part({"source": "new", "tf": 60, "name": "Mía", "groups": ["smc"],
                           "doc": {"side": "long", "ctx": [{"key": "side:e200", "dir": "favor"}, {"key": "nada"}],
                                   "zone": {"kinds": ["fvg", "ob", "otro"], "rel": "in"}}})
    doc = part["doc"]
    assert part["tf"] == 60 and part["name"] == "Mía" and part["mode"] == "trigger"
    assert doc["side"] == "long" and [b["id"] for b in doc["ctx"]] == ["side"] and doc["ctx"][0]["p"]["line"] == "e200"
    assert [p["kind"] for p in doc["zone"]["picks"]] == ["fvg", "ob"] and doc["zone"]["rel"] == "in"
    assert doc["gat"] == [] and skw.has_filter(doc)
    # Sin gatillo no se puede sumar: cada bloque va como gatillo, y la zona suma sus dos eventos
    with pytest.raises(ValueError):
        skw.clean_part({"source": "new", "mode": "add", "doc": {}})
    keys = {t["key"].split("|")[0] for t in skw.tests_of(part)}
    assert {"ztoca", "zrech"} <= keys
    # Sin contexto ni zona no hay referencia: es el barrido de siempre
    assert not skw.has_filter(skw.clean_part({"source": "new", "groups": ["smc"]})["doc"])


def test_los_topes_y_lo_que_no_se_puede(monkeypatch, tmp_path):
    store(monkeypatch, tmp_path)
    with pytest.raises(ValueError, match="tope"):
        skw.clean_part({"source": "saved", "id": "kbase", "v": 1, "places": ["ctx", "last", "new"], "dirs": ["favor", "contra"],
                        "scales": [1, 0.5, 1.5, 2], "groups": list(skw.sk.CATALOG)})
    with pytest.raises(ValueError, match="familia"):
        skw.clean_part({"source": "saved", "id": "kbase", "v": 1, "groups": ["nada"]})
    with pytest.raises(ValueError):
        skw.clean_part({"source": "saved", "id": "no-existe", "v": 1})
    fixed = {**DOC, "zone": {"picks": [{"uid": "z", "type": "one", "kind": "draw", "lo": 1, "hi": 2, "from": 0}]}}
    kitchen_store.upsert({"id": "kfix", "name": "Fija", "symbol": "BTCUSDT", "tf": "4h", "versions": [{"v": 1, "at": 1, "doc": fixed}]})
    with pytest.raises(ValueError, match="zona fija"):
        skw.clean_part({"source": "saved", "id": "kfix", "v": 1})
    # Por la ruta, el motivo vuelve como mensaje
    answer = sw.start({"from": "kitchen", "kitchen": {"source": "saved", "id": "kfix", "v": 1}})
    assert not answer["success"] and "zona fija" in answer["message"]


def test_el_barrido_sumando_compara_lo_que_deja_con_lo_que_quita(monkeypatch, tmp_path):
    market(monkeypatch, tmp_path)
    store(monkeypatch, tmp_path)
    cfg = sw.clean_config({"from": "kitchen", "split1": "2021-04-01", "split": "2021-10-01", "minSignals": 20,
                           "kitchen": {"source": "saved", "id": "kbase", "v": 1, "mode": "add", "places": ["ctx", "last"], "groups": ["velas"]}})
    out = sw.run(cfg)
    assert out["symbols"] == ["AAAUSDT", "BBBUSDT"] and out["base"]["parts"]["a"]["n"] > 0
    base = out["base"]["parts"]
    assert out["rows"], out
    for row in out["rows"]:
        assert row["vs"] == "ref" and " · " in row["label"]
        if row["where"] == "ctx":
            # Un filtro del contexto solo quita: lo que deja y lo que quita suman la estrategia sola
            for name in ("a", "b"):
                assert row["parts"][name]["n"] + row["drop"][name]["n"] == base[name]["n"]
        if row["judged"]:
            assert row["score"] is not None and row["diff"]["a"] and row["diff"]["b"]
    # Las que dieron las mismas señales que otra quedan fuera de la tabla y del umbral
    shown = {r["key"] for r in out["rows"]}
    assert len(shown) + len(out["same"]) == len(skw.tests_of(cfg["kitchen"]))
    assert out["tests"] == sum(1 for r in out["rows"] if r["judged"])


def test_cada_bloque_como_gatillo_y_sin_gasto(monkeypatch, tmp_path):
    market(monkeypatch, tmp_path)
    raw = {"from": "kitchen", "split1": "2021-04-01", "split": "2021-10-01", "minSignals": 20, "free": True,
           "kitchen": {"source": "new", "tf": TF, "groups": ["velas"], "doc": {"ctx": [{"key": "side:e50"}]}}}
    out = sw.run(sw.clean_config(raw))
    assert out["base"] is None and out["rows"]
    for row in out["rows"]:
        assert row["vs"] == "ref" and row["where"] == "trigger"
    # Sin contexto ni zona: la nota es la del barrido de siempre
    plain = sw.run(sw.clean_config({**raw, "kitchen": {**raw["kitchen"], "doc": {}}}))
    assert all(r["vs"] == "control" and r["score"] == r["control"] for r in plain["rows"])
    # Sin gasto: queda guardado y marcado, y no suma a la cuenta de pruebas de los demás
    answer = sw.start(raw)
    assert answer["success"], answer
    for _ in range(600):
        job = sw.job_status(answer["job"])
        if job["state"] != "running":
            break
        time.sleep(0.1)
    assert job["state"] == "done", job
    saved = sw.load(job["sweep"])
    assert saved["config"]["free"] and saved["kitchen"]["source"] == "new"
    past = sw.history()
    assert past["sweeps"][0]["free"] and past["sweeps"][0]["kitchen"] == "Estrategia nueva" and past["tests"] == 0


def test_el_barrido_de_siempre_no_cambia():
    cfg = sw.clean_config({"tf": 240, "codes": ["RF"]})
    assert "kitchen" not in cfg and cfg["free"] is False
    assert sw.clean_config({"tf": 240, "free": True})["free"] is True
