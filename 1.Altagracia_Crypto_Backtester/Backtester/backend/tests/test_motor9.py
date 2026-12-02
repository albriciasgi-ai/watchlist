"""
Motor 9 del probador (27/11/2026): lo que decidió el usuario en la segunda revisión de la galería 4 del protocolo de
pruebas (pruebas_backtesting/revision_visual/G4_RESPUESTAS.md, sección 6), en los elementos de order flow
(of_elements.py).

- Barrido real: además de su umbral, en las celdas de su primer y su último precio y 5 a cada lado, la agresión del
  lado del barrido suma al menos el doble que la del lado contrario.
- Absorción: en la vela de la señal, la mecha del rechazo mide un tercio del rango o más, o la del otro lado no pasa
  del 5%.
- Exhaustion Print: solo en un swing (el máximo o el mínimo de 5 velas, no los dos, y las 2 siguientes no lo alcanzan),
  conocido al cerrar la segunda; sin esas velas cerradas no hay evento.
- Qué corridas guardadas deja fuera (_stale), el caché de la fase y la cocina.

Uso: python -m pytest tests/test_motor9.py
"""
import datetime as dt

import numpy as np
import pytest

import footprint_store as fs
import kitchen
import of_elements as oe
import rule_tester as rt

SYMBOL = "TESTMOTORNUEVEUSDT"
DAY0 = dt.date(2026, 4, 1)
TEST_DAY = DAY0 + dt.timedelta(days=31)   # Con 31 días antes: los umbrales relativos ya existen
PS, QS, TICKS = 10, 1000, 10             # Precios por 10, cantidades por 1000 y celdas de 1 USD
MS = 15 * 60000                          # Con el precio cerca de 8,000 el step de análisis de 15 m es de 1 USD


def _minute(day, hour, minute=0):
    return int(dt.datetime(day.year, day.month, day.day, hour, minute, tzinfo=dt.timezone.utc).timestamp()) // 60


def _ms(day, hour=0, minute=0):
    return _minute(day, hour, minute) * 60000


def candle(minute, o, c, lo, hi, buy, sell, orders=()):
    """Una vela de 15 m en una sola fila de minuto: sus celdas de lo a hi (1 USD), con la compra y la venta de cada una
    (una lista o un número) y sus órdenes agresivas: (lado, BTC, precio menor, precio mayor, precios cruzados)."""
    levels = list(range(lo, hi + 1))
    buy = buy if isinstance(buy, (list, tuple)) else [buy] * len(levels)
    sell = sell if isinstance(sell, (list, tuple)) else [sell] * len(levels)
    cells = [(p, int(round(b * QS)), int(round(s * QS))) for p, b, s in zip(levels, buy, sell)]
    return (minute, o, hi, lo, c, cells, [(minute * 60000 + 1000 + k, *x) for k, x in enumerate(orders)])


def _background(rng, day, price):
    """Las 96 velas de un día: un recorrido cerca de 8,000, celdas al azar de 1 a 4 BTC por lado y un barrido chico por
    vela (de 0.5 a 3 BTC: unos 4,000 a 24,000 USD)."""
    rows = {}
    start = _minute(day, 0)
    for k in range(96):
        lo, hi = int(price) - int(rng.integers(2, 6)), int(price) + int(rng.integers(2, 6))
        pull = -2 if price > 8080 else (2 if price < 7920 else 0)
        close = float(min(hi, max(lo, int(price) + pull + int(rng.integers(-3, 4)))))
        n = hi - lo + 1
        first = int(rng.integers(lo, hi - 2))  # De 4 celdas: el barrido real del motor 15
        order = (1 if rng.random() < 0.5 else -1, float(rng.integers(500, 3000)) / QS, first, first + 3, 4)
        rows[start + 15 * k] = candle(start + 15 * k, float(int(price)), close, lo, hi,
                                      list(rng.integers(1000, 4000, n) / QS), list(rng.integers(1000, 4000, n) / QS), [order])
        price = close
    return rows, price


def _write(root, day, rows):
    """El día en el formato de build_store.py (almacén) y de build_flow.py (flujo)."""
    m, o, h, l, c, buy, sell, n, cr, cl, cb, cs, cn = ([] for _ in range(13))
    ot, osd, oq, op0, op1, on, dmx, dmn = ([] for _ in range(8))
    for r, minute in enumerate(sorted(rows)):
        _, op, hi, lo, cp, cells, orders = rows[minute]
        m.append(minute)
        o.append(int(round(op * PS))); h.append(hi * PS); l.append(lo * PS); c.append(int(round(cp * PS)))
        b, s = sum(x[1] for x in cells), sum(x[2] for x in cells)
        buy.append(b); sell.append(s); n.append(len(cells))
        dmx.append(max(b - s, 0)); dmn.append(min(b - s, 0))
        for p, cb_, cs_ in cells:
            cr.append(r); cl.append(p); cb.append(cb_); cs.append(cs_); cn.append(1)
        for t, side, qty, p0, p1, k in orders:
            ot.append(t); osd.append(side); oq.append(int(round(qty * QS))); op0.append(p0 * PS); op1.append(p1 * PS); on.append(k)
    name = f"{SYMBOL}_{day.isoformat()}.npz"
    store = root / "store" / SYMBOL / str(day.year) / name
    store.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(store, m=np.array(m, np.int64), o=np.array(o), h=np.array(h), l=np.array(l), c=np.array(c),
                        buy=np.array(buy), sell=np.array(sell), n=np.array(n, np.int32), cr=np.array(cr, np.int32),
                        cl=np.array(cl, np.int64), cb=np.array(cb, np.int64), cs=np.array(cs, np.int64),
                        cn=np.array(cn, np.int32), info=np.array([PS, QS, TICKS], np.int64))
    flow = root / "flow" / SYMBOL / str(day.year) / name
    flow.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(flow, m=np.array(m, np.int64), dmx=np.array(dmx, np.int64), dmn=np.array(dmn, np.int64),
                        ot=np.array(ot, np.int64), os=np.array(osd, np.int8), oq=np.array(oq, np.int64),
                        op0=np.array(op0, np.int64), op1=np.array(op1, np.int64), on=np.array(on, np.int32),
                        info=np.array([PS, QS, 1, 4]))


# Las velas hechas a mano del día de prueba
BR_PASS = _minute(TEST_DAY, 6)      # Compra de 1,000 BTC con la compra dominando alrededor: es barrido real
BR_FAIL = _minute(TEST_DAY, 7)      # La misma orden, con la venta dominando en sus celdas y 5 a cada lado
BR_SELL = _minute(TEST_DAY, 8)      # Venta en una roja, con la venta dominando: es barrido real
EX_SWING = _minute(TEST_DAY, 13)    # Exhaustion Print en el máximo de 5 velas; las 2 siguientes no lo alcanzan
EX_TOUCH = _minute(TEST_DAY, 16)    # El mismo, pero la vela siguiente pasa su máximo: no es swing
EX_BOTH = _minute(TEST_DAY, 19)     # Hace el máximo y el mínimo de 5 velas a la vez: no cuenta
EX_EDGE = _minute(TEST_DAY, 23, 45)  # En la última vela del día: lo confirman las 00:00 y las 00:15 del día siguiente


def _special(rows_today, rows_tomorrow):
    up = [3.0] * 26
    up_top = up[:-1] + [0.001]  # La compra casi en cero en el máximo: los compradores se agotan
    sell = [2.0] * 26
    rows_today[BR_PASS] = candle(BR_PASS, 8002, 8018, 8000, 8020, 10.0, 1.0, [(1, 1000.0, 8008, 8011, 4)])
    outside = [1000.0] * 3 + [5.0] * 14 + [1000.0] * 4   # Mucha compra solo fuera de la ventana (de 8003 a 8016)
    rows_today[BR_FAIL] = candle(BR_FAIL, 8002, 8018, 8000, 8020, outside, [1.0] * 3 + [20.0] * 14 + [1.0] * 4,
                                 [(1, 1000.0, 8008, 8011, 4)])
    rows_today[BR_SELL] = candle(BR_SELL, 8018, 8002, 8000, 8020, 1.0, 10.0, [(-1, 1000.0, 8008, 8011, 4)])
    for at, nxt_hi in ((EX_SWING, 8025), (EX_TOUCH, 8031)):
        for k in range(1, 5):  # Las 4 anteriores, más bajas
            rows_today[at - 15 * k] = candle(at - 15 * k, 8004, 8006, 8000, 8010, 3.0, 2.0)
        rows_today[at] = candle(at, 8006, 8028, 8005, 8030, up_top, sell)
        rows_today[at + 15] = candle(at + 15, 8024, 8012, 8010, nxt_hi, 2.0, 3.0)
        rows_today[at + 30] = candle(at + 30, 8024, 8012, 8010, 8025, 2.0, 3.0)
    for k in range(1, 5):
        rows_today[EX_BOTH - 15 * k] = candle(EX_BOTH - 15 * k, 8004, 8006, 8000, 8010, 3.0, 2.0)
    # Casi en cero en los dos extremos: con el motor 8 contaba, por el extremo donde empieza la vela
    rows_today[EX_BOTH] = candle(EX_BOTH, 7996, 8028, 7995, 8030, [3.0] * 35 + [0.001], [0.001] + [2.0] * 35)
    rows_today[EX_BOTH + 15] = candle(EX_BOTH + 15, 8024, 8012, 8010, 8025, 2.0, 3.0)
    rows_today[EX_BOTH + 30] = candle(EX_BOTH + 30, 8024, 8012, 8010, 8025, 2.0, 3.0)
    for k in range(1, 5):
        rows_today[EX_EDGE - 15 * k] = candle(EX_EDGE - 15 * k, 8004, 8006, 8000, 8010, 3.0, 2.0)
    rows_today[EX_EDGE] = candle(EX_EDGE, 8006, 8028, 8005, 8030, up_top, sell)
    for k in (1, 2):
        rows_tomorrow[EX_EDGE + 15 * k] = candle(EX_EDGE + 15 * k, 8024, 8012, 8010, 8025, 2.0, 3.0)


@pytest.fixture(scope="module")
def store(tmp_path_factory):
    root = tmp_path_factory.mktemp("motor9")
    rng = np.random.default_rng(9)
    price = 8000.0
    days = {}
    for k in range(33):
        day = DAY0 + dt.timedelta(days=k)
        days[day], price = _background(rng, day, price)
    _special(days[TEST_DAY], days[TEST_DAY + dt.timedelta(days=1)])
    for day, rows in days.items():
        _write(root, day, rows)
    old_store, old_flow = fs.STORE_DIR, oe.FLOW_DIR
    fs.STORE_DIR, oe.FLOW_DIR = root / "store", root / "flow"
    fs._days.clear(); oe._cache.clear()
    yield root
    fs.STORE_DIR, oe.FLOW_DIR = old_store, old_flow
    fs._days.clear(); oe._cache.clear()


def _events(code, start, end, known, **kw):
    got = oe.detect(SYMBOL, 15, start, end, known, band_days=0, **kw)
    return [e for e in got["events"] if e["code"] == code]


# ==================== Barrido real ====================

def test_la_dominancia_se_mide_en_las_celdas_de_la_orden_y_5_a_cada_lado():
    ask, bid = np.ones(30), np.ones(30)
    ask[8:15] = 10.0  # La compra en la zona: de la fila 5 a la 17 están las celdas de 10 a 12 y 5 a cada lado
    assert oe._sweep_dominance(ask, bid, 0, 1.0, 1, 10.0, 12.5) == pytest.approx((7 * 10 + 6) / 13)
    bid[4] = bid[18] = 500.0   # Una venta enorme a 6 celdas no cuenta
    assert oe._sweep_dominance(ask, bid, 0, 1.0, 1, 10.0, 12.5) == pytest.approx((7 * 10 + 6) / 13)
    bid[5] = 500.0             # A 5 celdas, sí
    assert oe._sweep_dominance(ask, bid, 0, 1.0, 1, 10.0, 12.5) < 1
    assert oe._sweep_dominance(ask, bid, 0, 1.0, -1, 10.0, 12.5) > 1, "en una venta, la venta contra la compra"
    # Las celdas con el step de análisis: con celdas de 5 USD desde la 100 (precio 500), la orden de 529 a 535 toca las
    # filas 5, 6 y 7 (caso 780: tres celdas, no una)
    ask, bid = np.zeros(20), np.zeros(20)
    ask[5:8], bid[0] = 1.0, 1.0
    assert oe._sweep_dominance(ask, bid, 100, 5.0, 1, 529.0, 535.0) == pytest.approx(3.0)
    assert oe._sweep_dominance(np.ones(5), np.zeros(5), 0, 1.0, 1, 1.0, 2.0) == 99.0, "sin nada del lado contrario"


def test_el_barrido_real_pide_que_su_lado_domine(store):
    found = {e["t"]: e for e in _events("BR", _ms(TEST_DAY, 5), _ms(TEST_DAY, 9), _ms(TEST_DAY, 9))}
    assert BR_PASS * 60000 in found and found[BR_PASS * 60000]["dir"] == 1
    assert BR_FAIL * 60000 not in found, "la venta domina en sus celdas y 5 a cada lado, aunque en la vela gane la compra"
    assert BR_SELL * 60000 in found and found[BR_SELL * 60000]["dir"] == -1
    # El umbral de siempre: las dos órdenes de 1,000 BTC lo pasan, y el de la vela que no domina es el mismo
    bars = {f["t"]: f for f in oe._load_bars(SYMBOL, 15, TEST_DAY, 10 ** 12)}
    assert bars[BR_FAIL * 60000]["sweep_dom"] < oe.SWEEP_DOMINANCE <= bars[BR_PASS * 60000]["sweep_dom"]
    assert found[BR_PASS * 60000]["value"] > found[BR_PASS * 60000]["thr"]


# ==================== Absorción ====================

def bar(o, c, h=100.0, l=0.0):
    return {"o": o, "c": c, "h": h, "l": l}


def test_la_vela_de_la_absorcion_tiene_la_forma_del_rechazo():
    # Los cuatro casos de la galería (rango de 0 a 100)
    assert oe._rejects(bar(48, 47), 1), "450, largo: doji con 47% de mecha abajo"
    assert not oe._rejects(bar(98, 67), -1), "451, corto: roja con 67% de mecha abajo y 2% arriba"
    assert oe._rejects(bar(0, 84), -1), "1336, corto: verde sin mecha abajo (la del otro lado no pasa del 5%)"
    assert oe._rejects(bar(40, 87), 1), "1364, largo: verde con 40% de mecha abajo"
    # En el borde: un tercio justo, o la otra mecha del 5% justo (en un corto, la de abajo)
    assert oe._rejects(bar(100 / 3, 90), 1) and oe._rejects(bar(5, 80), -1)
    assert not oe._rejects(bar(33, 90), 1) and not oe._rejects(bar(6, 80), -1)


def test_la_absorcion_solo_da_la_senal_con_esa_forma(store, monkeypatch):
    # Un segundo intento de cada lado en cada vela (las velas del almacén al azar): la señal queda solo donde la vela
    # tiene la forma del rechazo de su lado
    def every(bars, first, last, threshold_of, absorb_bars, tf):
        return {i: [(side, b["l"], b["h"], 50.0, 40.0, b["t"] - MS) for side in (1, -1)] for i, b in enumerate(bars)
                if first <= i <= last}
    monkeypatch.setattr(oe, "_absorptions", every)
    start, end = _ms(TEST_DAY, 0), _ms(TEST_DAY, 4)
    got = oe.detect(SYMBOL, 15, start, end, end, band_days=0)
    found = {(e["t"], e["dir"]) for e in got["events"] if e["code"] == "RL"}
    expected = {(b["t"], side) for b in got["bars"] for side in (1, -1) if oe._rejects(b, side)}
    assert found == expected and 0 < len(found) < 2 * len(got["bars"])


# ==================== Exhaustion Print ====================

def test_el_swing_del_exhaustion_print():
    def bars(nxt):
        return [{"h": 10, "l": 0, "turn_top": None}] * 4 + [{"h": 20, "l": 5, "turn_top": True}] + \
               [{"h": h, "l": 6, "turn_top": None} for h in nxt]
    assert oe._ex_swing(bars([15, 19]), 4) == 6
    assert oe._ex_swing(bars([15, 20]), 4) is None, "empatar el máximo después no deja swing"
    assert oe._ex_swing(bars([15]), 4) is None, "sin la segunda vela cerrada no hay evento"
    both = bars([15, 19])
    both[4] = {**both[4], "turn_top": None}
    assert oe._ex_swing(both, 4) is None, "una vela que hace el máximo y el mínimo a la vez"
    low = [{"h": 10, "l": 5, "turn_top": None}] * 4 + [{"h": 9, "l": 1, "turn_top": False}] + [{"h": 9, "l": 2}, {"h": 9, "l": 1.5}]
    assert oe._ex_swing(low, 4) == 6


def test_el_exhaustion_print_va_en_un_swing_y_se_conoce_al_cerrar_la_segunda_vela(store):
    end = _ms(TEST_DAY, 21)
    found = {e["t"]: e for e in _events("EX", _ms(TEST_DAY, 12), end, end)}
    e = found.get(EX_SWING * 60000)
    assert e is not None and e["dir"] == -1, "los compradores se agotan en el máximo: bajista"
    assert e["known"] == EX_SWING * 60000 + 3 * MS, "se conoce al cerrar la segunda vela siguiente"
    assert (e["lo"], e["hi"]) == (8030.0, 8031.0), "la celda del máximo"
    assert EX_TOUCH * 60000 not in found, "la vela siguiente pasa el máximo"
    assert EX_BOTH * 60000 not in found, "hace el máximo y el mínimo de 5 velas a la vez"


def test_sin_las_dos_velas_siguientes_no_hay_exhaustion_print(store):
    start, at = _ms(TEST_DAY, 12), EX_SWING * 60000
    for known in (at + MS, at + 2 * MS):  # Cerró la vela del Exhaustion Print, o también la siguiente
        assert at not in {e["t"] for e in _events("EX", start, known, known)}
    assert at in {e["t"] for e in _events("EX", start, at + 3 * MS, at + 3 * MS)}
    # Lo conocido no cambia al avanzar: con más velas, el mismo evento
    later = _ms(TEST_DAY, 22)
    assert [e for e in _events("EX", start, later, later) if e["t"] == at] == \
           [e for e in _events("EX", start, at + 3 * MS, at + 3 * MS) if e["t"] == at]


def test_el_exhaustion_print_de_la_ultima_vela_del_tramo_no_se_pierde(store):
    """Las velas que lo confirman caen en el día siguiente: un tramo que termina en la medianoche las carga si ya
    cerraron (el probador y la cocina piden una vela de más; los setups, ninguna)."""
    at = EX_EDGE * 60000
    known = _ms(TEST_DAY + dt.timedelta(days=1), 6)
    for end in (_ms(TEST_DAY + dt.timedelta(days=1)) - 1, _ms(TEST_DAY + dt.timedelta(days=1)) + MS - 1):
        e = [x for x in _events("EX", _ms(TEST_DAY, 22), end, known) if x["t"] == at]
        assert e and e[0]["known"] == at + 3 * MS
    # Partido en dos tramos en la medianoche, como el probador: los mismos eventos que de una vez
    whole = _events("EX", _ms(TEST_DAY, 0), known, known)
    split = [x for x in _events("EX", _ms(TEST_DAY, 0), _ms(TEST_DAY + dt.timedelta(days=1)) + MS - 1, known)
             if x["t"] < _ms(TEST_DAY + dt.timedelta(days=1))] + \
            [x for x in _events("EX", _ms(TEST_DAY + dt.timedelta(days=1)), known, known)]
    assert {(x["t"], x["dir"], x["known"]) for x in split} == {(x["t"], x["dir"], x["known"]) for x in whole}


# ==================== Probador y cocina ====================

def test_el_motor_9_deja_fuera_solo_las_corridas_que_usan_lo_que_cambio():
    def record(engine, codes=("FV",)):
        return {"engine": engine, "rule": {"recipe": {"slots": [{"codes": list(codes)}]}}}

    assert rt.ENGINE >= 9  # Después vino el motor 10 (galería 3), que no toca estos elementos
    for code in ("BR", "RL", "EX"):
        assert rt._stale(record(8, (code,))) and not rt._stale(record(rt.ENGINE, (code,)))
    assert not rt._stale(record(9, ("RL",))) and not rt._stale(record(9, ("EX",)))  # El BR cambió otra vez con el motor 15
    for code in ("GR", "VD", "DT", "SQ"):
        assert not rt._stale(record(8, (code,))), f"{code} no cambió con el motor 9"
    assert rt._stale(record(7, ("VD",))), "lo del motor 8 sigue fuera"
    assert rt._stale(record(8, ("ZP", "EX"))), "basta un elemento que cambió"


def test_el_cache_de_la_fase_se_arma_otra_vez_y_el_exhaustion_print_lleva_su_vela():
    phase = {"phase": 1, "from": "2021-01-01", "to": "2021-02-01"}
    rule = rt.clean_rule({"tf": 15, "recipe": {"slots": [{"codes": ["EX"]}]}})
    assert rt.SPAN_VERSION >= 4 and rt._span_path("BTCUSDT", 15, phase, rule).name.endswith(f"_a10_e{rt.SPAN_VERSION}.npz")
    events = rt._span_first([{"code": "EX", "t": 1, "known": 4}, {"code": "VA", "t": 1, "known": 2}])
    assert events[0]["first"] == 1, "el stop por la vela del elemento cubre desde la del Exhaustion Print"
    assert "first" not in events[1]


def test_la_cocina_vuelve_a_detectar_un_bloque_hasta_que_se_conocen_sus_ultimas_velas():
    book = kitchen.FlowBook("BTCUSDT", 15)
    start = 0
    end = start + book.size
    book.blocks[start] = {"known": end + MS, "short": False, "at": 0}
    assert not book._fresh(start, end + 2 * MS), "el Exhaustion Print de su última vela se conoce una vela después"
    book.blocks[start]["known"] = end + 2 * MS
    assert book._fresh(start, end + 2 * MS) and book._fresh(start, end + 50 * MS)
    assert oe.CONFIRM_BARS == 2
