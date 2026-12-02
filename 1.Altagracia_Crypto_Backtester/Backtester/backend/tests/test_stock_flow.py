"""El order flow de las acciones en el probador (02/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 6): una regla con Elementos
OF en una acción con su almacén de Alpaca corre sobre ese almacén, solo en sus días, y sus fases salen de ellos; una regla
de solo velas en la misma acción sigue sobre sus velas desde 2016. Sin datos reales: el almacén se simula."""
import rule_tester as rt


def _stock(monkeypatch, days=400, first="2023-01-03", last="2026-12-01"):
    monkeypatch.setattr(rt, "is_stock", lambda s: s == "AAPL")
    monkeypatch.setattr(rt.fs, "coverage", lambda s: {"first": first, "last": last, "days": days} if s == "AAPL" else {"days": 0})
    monkeypatch.setattr(rt, "_candle_cover", lambda s: {"first": "2016-01-04", "last": "2026-12-01"})


def _rule(codes):
    return rt.clean_rule({"tf": 15, "recipe": {"mode": "threshold", "min": 1, "window": 1, "slots": [{"codes": codes}]},
                          "entry": {"type": "market"}, "stop": {"type": "atr", "atr": 1.5}, "exit": {"type": "rr", "rr": 2}})


def test_solo_una_regla_de_order_flow_va_al_almacen(monkeypatch):
    _stock(monkeypatch)
    of, candle = _rule(["ST"]), _rule(["HM"])
    assert rt.stock_flow("AAPL", of) and not rt.stock_flow("AAPL", candle)
    assert not rt._on_candles("AAPL", 15, of) and rt._on_candles("AAPL", 15, candle) and rt._on_candles("AAPL", 15)
    assert rt._on_candles("AAPL", rt.DAILY, of)          # en 1 día, siempre sobre velas


def test_los_elementos_permitidos(monkeypatch):
    _stock(monkeypatch)
    allowed = rt.codes_for("AAPL", 15)
    assert "ST" in allowed and "HM" in allowed and "LIQ" not in allowed
    assert "ST" not in rt.codes_for("AAPL", rt.DAILY)
    _stock(monkeypatch, days=10)                           # sin almacén suficiente: solo velas
    assert "ST" not in rt.codes_for("AAPL", 15) and not rt.stock_flow("AAPL", _rule(["ST"]))


def test_las_fases_salen_del_almacen(monkeypatch):
    _stock(monkeypatch)
    by_flow = {p["phase"]: p for p in rt.phases("AAPL", _rule(["ST"]))}
    by_candles = {p["phase"]: p for p in rt.phases("AAPL", _rule(["HM"]))}
    assert by_flow[1]["from"] > "2023-01-31" and by_flow[1]["to"] == "2023-12-31" and by_flow[1]["available"]
    assert by_candles[1]["from"] < "2017-01-01"
    assert by_flow[3]["to"] == "2026-12-01"


def test_el_cache_del_tramo_no_se_mezcla(monkeypatch):
    _stock(monkeypatch)
    phase = {"phase": 2, "from": "2024-01-01", "to": "2025-06-30"}
    assert rt._span_path("AAPL", 15, phase, _rule(["ST"])) != rt._span_path("AAPL", 15, phase, _rule(["HM"]))
