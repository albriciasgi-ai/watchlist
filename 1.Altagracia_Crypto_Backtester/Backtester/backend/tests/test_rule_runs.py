"""La estrategia en la mesa del backtesting global (03/12): sus corridas por fase y las de sus otras versiones."""
import rule_tester as rt


def _record(run_id, phase, digest, at, version=None, sid="t02", n=10):
    rule = {"name": "x", "tf": 240}
    if version is not None:
        rule.update(kitchen={"doc": {}}, kitchenRef={"id": sid, "v": version, "name": "T02"})
    return {"id": run_id, "phase": phase, "hash": digest, "at": at, "symbol": "BTCUSDT", "tf": 240, "rule": rule,
            "summary": {"n": n, "avgR": 0.1, "winRate": 40}, "edge": {"r": 0.1, "low": -0.1, "high": 0.3, "clear": False}}


def test_cada_fase_trae_la_ultima_corrida_de_esa_regla_y_aparte_las_otras_versiones(monkeypatch):
    rows = [_record("a", 1, "h5", 100, 5), _record("b", 1, "h5", 200, 5, n=11), _record("c", 1, "h3", 50, 3),
            _record("d", 2, "h3", 60, 3), _record("e", 2, "h3", 70, 3, n=12), _record("f", 1, "zz", 80, 1, sid="otra")]
    monkeypatch.setattr(rt, "history", lambda symbol=None, stale=False: rows)
    monkeypatch.setattr(rt, "clean_rule", lambda raw: raw)
    monkeypatch.setattr(rt, "rule_hash", lambda symbol, rule: rule["h"])
    out = rt.rule_runs("BTCUSDT", {"h": "h5", "kitchen": {"doc": {}}, "kitchenRef": {"id": "t02", "v": 5}})
    assert out["success"] and out["hash"] == "h5"
    assert set(out["phases"]) == {"1"} and out["phases"]["1"]["id"] == "b" and out["phases"]["1"]["n"] == 11
    assert [(o["phase"], o["v"], o["id"]) for o in out["others"]] == [(1, 3, "c"), (2, 3, "e")]


def test_una_regla_de_avanzado_no_trae_otras_versiones(monkeypatch):
    rows = [_record("a", 1, "r1", 100), _record("b", 3, "r1", 120), _record("c", 1, "r2", 130)]
    monkeypatch.setattr(rt, "history", lambda symbol=None, stale=False: rows)
    monkeypatch.setattr(rt, "clean_rule", lambda raw: raw)
    monkeypatch.setattr(rt, "rule_hash", lambda symbol, rule: rule["h"])
    out = rt.rule_runs("BTCUSDT", {"h": "r1"})
    assert set(out["phases"]) == {"1", "3"} and out["others"] == []
    monkeypatch.setattr(rt, "clean_rule", lambda raw: None)
    assert not rt.rule_runs("BTCUSDT", {})["success"]
