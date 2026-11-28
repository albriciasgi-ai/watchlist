"""Las estrategias de la cocina en disco (kitchen_store.py): forma, versiones que no cambian, mudanza desde el
navegador y un archivo dañado que no se pisa. Uso: python -m pytest tests/test_kitchen_store.py"""
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import kitchen_store


@pytest.fixture
def store(tmp_path, monkeypatch):
    monkeypatch.setenv("ORDERFLOW_STRATEGIES", str(tmp_path / "strategies"))
    return tmp_path / "strategies"


def item(sid="k1", versions=(1,), name="Prueba", **more):
    return {"id": sid, "name": name, "symbol": "BTCUSDT", "tf": "15m",
            "versions": [{"v": v, "at": 1000 + v, "doc": {"side": "long", "tag": f"{sid}-{v}", "exit": {"rr": 2}}} for v in versions], **more}


def test_guarda_con_la_forma_del_navegador_y_conserva_el_documento_tal_cual(store):
    assert kitchen_store.load() == {"list": []}
    kitchen_store.upsert(item())
    saved = json.loads((store / "strategies.json").read_text(encoding="utf-8"))
    assert saved["list"] == [item()] and saved["list"][0]["versions"][0]["doc"]["exit"] == {"rr": 2}
    assert not list(store.glob("*.tmp"))


def test_una_version_guardada_no_cambia_y_las_nuevas_se_suman(store):
    kitchen_store.upsert(item(versions=(1, 2)))
    changed = item(versions=(2, 3), name="Otro nombre")
    changed["versions"][0]["doc"]["tag"] = "pisada"
    out = kitchen_store.upsert(changed)
    assert [v["v"] for v in out["versions"]] == [1, 2, 3] and out["name"] == "Otro nombre"
    assert out["versions"][1]["doc"]["tag"] == "k1-2"          # La versión 2 es la que ya estaba
    strategy, version = kitchen_store.version("k1", 3)
    assert strategy["id"] == "k1" and version["doc"]["tag"] == "k1-3"
    assert kitchen_store.version("k1", 9) == (strategy, None) and kitchen_store.version("no", 1) == (None, None)


def test_la_mudanza_suma_solo_las_que_no_estaban(store):
    kitchen_store.upsert(item("k1"))
    out = kitchen_store.merge([item("k1", versions=(5,)), item("k2"), {"id": "malo"}, item("../x")])
    assert out == {"added": ["k2"], "skipped": 2}
    assert [x["id"] for x in kitchen_store.load()["list"]] == ["k1", "k2"]
    assert [v["v"] for v in kitchen_store.get("k1")["versions"]] == [1]
    assert kitchen_store.merge([item("k2")])["added"] == []


def test_lo_invalido_se_rechaza(store):
    for bad in (item("con espacio"), item(versions=()), {**item(), "symbol": "btc/usdt"}, "texto"):
        with pytest.raises(ValueError):
            kitchen_store.upsert(bad)
    assert kitchen_store.load() == {"list": []}


def test_un_archivo_danado_no_se_pisa(store):
    store.mkdir(parents=True)
    (store / "strategies.json").write_text("{roto", encoding="utf-8")
    with pytest.raises(OSError):
        kitchen_store.load()
    with pytest.raises(OSError):
        kitchen_store.upsert(item())
    assert (store / "strategies.json").read_text(encoding="utf-8") == "{roto"


def test_las_rutas(store):
    app = FastAPI()
    app.include_router(kitchen_store.make_router())
    client = TestClient(app)
    assert client.get("/api/kitchen/strategies").json()["list"] == []
    assert client.put("/api/kitchen/strategies/k1", json=item()).json()["item"]["id"] == "k1"
    assert client.put("/api/kitchen/strategies/otro", json=item()).status_code == 400
    assert client.put("/api/kitchen/strategies/k9", json={"id": "k9"}).status_code == 400
    assert client.post("/api/kitchen/strategies/import", json={"list": [item("k2")]}).json()["added"] == ["k2"]
    assert [x["id"] for x in client.get("/api/kitchen/strategies").json()["list"]] == ["k1", "k2"]
    assert client.delete("/api/kitchen/strategies/k1").json()["removed"] is True
    assert client.delete("/api/kitchen/strategies/k1").json()["removed"] is False
    (store / "strategies.json").write_text("{roto", encoding="utf-8")
    assert client.get("/api/kitchen/strategies").status_code == 500
