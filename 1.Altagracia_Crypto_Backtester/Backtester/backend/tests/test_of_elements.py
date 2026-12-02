"""Elementos de Orderflows Unlocked. Uso: python -m pytest tests/test_of_elements.py"""
import datetime as dt

import numpy as np
import pytest

import footprint_store as fs
import of_elements as oe


def facts(ask, bid, o, c):
    return oe.bar_facts(np.array(ask, float), np.array(bid, float), o, c)


def test_step_de_analisis_redondo_y_multiplo_de_la_celda():
    assert oe.analysis_step(80000, 15, 1.0) == 10
    assert oe.analysis_step(80000, 60, 1.0) == 20
    assert oe.analysis_step(80000, 240, 1.0) == 50
    # Con celda de 0.2 no sale 2.4 ni 2.5: queda un valor de 1, 2 o 5
    assert oe.analysis_step(20000, 15, 0.2) == 2


def test_exhaustion_y_zero_se_miden_en_el_lado_pasivo_del_inicio():
    # Vela verde: el mínimo es el inicio y su lado pasivo es la venta (bid)
    f = facts(ask=[0, 40, 50, 60, 70], bid=[2, 30, 30, 30, 30], o=100, c=104)
    assert f["col"] == 1
    assert f["exh"] == pytest.approx(2 / f["meanlv"])
    assert not f["zero"]
    # Vela roja: el inicio es el máximo y su lado pasivo es la compra (ask) del nivel más alto
    f = facts(ask=[30, 30, 30, 30, 0], bid=[70, 60, 50, 40, 9], o=104, c=100)
    assert f["col"] == -1
    assert f["zero"]
    assert f["exh"] is None


def test_delta_tail_extremo_contrario_y_el_resto_a_favor():
    assert facts(ask=[0, 47, 27, 68], bid=[2, 10, 3, 26], o=1, c=4)["tail"]
    assert not facts(ask=[0, 47, 1, 68], bid=[2, 10, 3, 26], o=1, c=4)["tail"]


def test_retail_suck_decrece_desde_el_extremo():
    f = facts(ask=[10, 10, 10, 10, 10], bid=[584, 271, 258, 5, 5], o=1, c=5)
    assert f["suck"] == pytest.approx(584 / f["meanlv"])
    assert facts(ask=[10] * 5, bid=[17, 64, 207, 5, 5], o=1, c=5)["suck"] is None


def test_sequencing_cuenta_niveles_crecientes_desde_el_inicio():
    assert facts(ask=[41, 42, 81, 98, 193, 528], bid=[9] * 6, o=1, c=6)["seq"] == 6
    assert facts(ask=[41, 30, 81, 98], bid=[9] * 4, o=1, c=4)["seq"] == 1


def test_barrido_son_niveles_interiores_casi_sin_contrapartida():
    f = facts(ask=[5, 24, 10, 20, 50, 5], bid=[7, 0, 0, 0, 40, 5], o=1, c=6)
    assert f["sweep"] == (3, 1, 3)


def test_inverse_desequilibrios_contrarios_en_la_mitad_lejana():
    # Vela verde con dos ventas apiladas arriba: bid(p) >= 4 x ask(p+1)
    f = facts(ask=[20, 20, 20, 20, 10, 50], bid=[5, 5, 5, 5, 55, 235], o=1, c=6)
    # Nivel 4: venta 55 contra compra 50 de arriba no alcanza; nivel 3: 5 contra 10 tampoco.
    assert f["inverse"][0] == 0
    f = facts(ask=[20, 20, 20, 2, 10, 50], bid=[5, 5, 5, 55, 235, 300], o=1, c=6)
    assert f["inverse"][0] >= 2


def test_acumulacion_mayor_celda_pasiva_en_el_tercio_del_inicio():
    f = facts(ask=[20, 98, 60, 60, 60, 60], bid=[90, 158, 20, 20, 20, 20], o=1, c=6)
    assert f["accdist"][1] == 1
    assert facts(ask=[20, 98, 60, 60, 60, 60], bid=[90, 20, 20, 20, 158, 20], o=1, c=6)["accdist"] is None


def test_desequilibrios_apilados_reversal_decline_thin_y_ratio():
    # Vela verde: compra del nivel contra venta del nivel inferior, 4x o más
    f = facts(ask=[5, 40, 40, 40, 0, 30], bid=[9, 2, 1, 1, 5, 20], o=1, c=6)
    # Niveles 1, 2 y 3 seguidos, y el 5 suelto (30 contra 5): tres apilados y cuatro en total
    assert f["stacked"][0] == 3 and f["imb_count"] == 4
    assert f["thin_rows"] == []
    # Venta del inicio contra la compra del nivel de arriba: desequilibrio contrario en el mínimo
    f = facts(ask=[5, 5, 30, 30, 30, 30], bid=[60, 3, 2, 1, 0, 9], o=1, c=6)
    assert f["reversal_rows"] == [0]
    assert f["decline"] is False  # El pasivo baja al alejarse del inicio: es Retail Suck, no Volume Decline
    f = facts(ask=[5, 10, 30, 30, 30], bid=[2, 4, 8, 0, 9], o=1, c=5)
    assert f["decline"] is True
    assert f["thin_rows"] == [3]
    assert f["ratio"] is False  # 4 / 2 = 2: entre 0.70 y 30
    assert facts(ask=[5, 10, 30], bid=[10, 3, 8], o=1, c=3)["ratio"] is True  # 3 / 10 = 0.3


def test_max_min_delta_exacto_y_ordenes_del_flujo():
    # Dos minutos con delta +5 y -3. Dentro del primero el delta llegó a +8 y a -2; en el segundo a +1 y -6
    qs, ps = 1000, 10
    flow = {"info": np.array([ps, qs, 1, 4]), "m": np.array([100, 101]),
            "dmx": np.array([8, 1]) * qs, "dmn": np.array([-2, -6]) * qs,
            "ot": np.array([100 * 60000 + 5, 101 * 60000 + 9]), "os": np.array([1, -1]),
            "oq": np.array([3 * qs, 40 * qs]), "op0": np.array([800000, 800100]), "op1": np.array([800050, 800100]),
            "on": np.array([4, 1])}
    f = {"step": 1.0}  # Celdas de 1 USD: el barrido de 80000 a 80005 cruza 6 (motor 15: 4 o más)
    oe._flow_facts(flow, f, 100, 2, np.array([5.0, -3.0]))
    assert f["xmaxd"] == 8  # max(0 + 8, 5 + 1)
    assert f["xmind"] == -2  # min(0 - 2, 5 - 6)
    assert f["sweep_real"][1] == 1 and f["sweep_real"][4] == 4  # El barrido de 4 precios es de compra
    assert f["big"][1] == -1  # La orden grande (40 BTC) es de venta
    # Con hora en segundos no se separan órdenes, pero el delta exacto sí vale
    flow["info"] = np.array([ps, qs, 0, 0])
    g = {"step": 1.0}
    oe._flow_facts(flow, g, 100, 2, np.array([5.0, -3.0]))
    assert g["xmaxd"] == 8 and "sweep_real" not in g and "big" not in g


def test_extremo_y_lado_que_no_tuvo_el_control():
    f = {"delta": 96.0, "vol": 400.0, "xmaxd": 100.0, "xmind": -1.0, "col": 1}
    assert oe._extreme(f) == pytest.approx(0.24)  # Cierra en 96% de su máximo
    assert oe._small(f) == pytest.approx(1 / 400)  # Los vendedores nunca pasaron de -1
    f["delta"] = 90.0
    assert oe._extreme(f) is None


def test_area_de_valor_crece_de_a_un_nivel():
    # Total 73, 70% = 51.1: al POC (50) se suma el vecino mayor, 10 abajo, y ya alcanza
    poc, lo, hi = oe._value_area(np.array([1, 2, 10, 50, 9, 1, 0], float))
    assert (poc, lo, hi) == (3, 2, 3)
    poc, lo, hi = oe._value_area(np.array([1, 2, 10, 50, 12, 1, 0], float))
    assert (poc, lo, hi) == (3, 3, 4)


# ---------------- Almacén sintético: sin futuro ----------------

SYMBOL = "TESTELEMENTS"
DAY0 = dt.date(2026, 3, 1)


def _write_day(root, day, rng, price):
    """Un día de minutos con celdas de 1 USD, en el formato de build_store.py."""
    ps, qs, ticks = 10, 1000, 10
    start = int(dt.datetime(day.year, day.month, day.day, tzinfo=dt.timezone.utc).timestamp()) // 60
    m, o, h, l, c, buy, sell, n, cr, cl, cb, cs, cn = ([] for _ in range(13))
    for k in range(1440):
        drift = rng.normal(0, 6)
        lo_p, hi_p = sorted((price, price + drift))
        lo_p -= abs(rng.normal(0, 3)); hi_p += abs(rng.normal(0, 3))
        levels = np.arange(int(lo_p), int(hi_p) + 1)
        b = rng.integers(0, 4000, len(levels)); s = rng.integers(0, 4000, len(levels))
        m.append(start + k); o.append(int(price * ps)); c.append(int((price + drift) * ps))
        h.append(int(hi_p * ps)); l.append(int(lo_p * ps))
        buy.append(int(b.sum())); sell.append(int(s.sum())); n.append(len(levels) * 3)
        cr += [k] * len(levels); cl += levels.tolist(); cb += b.tolist(); cs += s.tolist(); cn += [3] * len(levels)
        price += drift
    path = root / SYMBOL / str(day.year) / f"{SYMBOL}_{day.isoformat()}.npz"
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, m=np.array(m, np.int64), o=np.array(o), h=np.array(h), l=np.array(l), c=np.array(c),
                        buy=np.array(buy), sell=np.array(sell), n=np.array(n, np.int32), cr=np.array(cr, np.int32),
                        cl=np.array(cl, np.int64), cb=np.array(cb, np.int64), cs=np.array(cs, np.int64),
                        cn=np.array(cn, np.int32), info=np.array([ps, qs, ticks], np.int64))
    return price


@pytest.fixture(scope="module")
def store(tmp_path_factory):
    root = tmp_path_factory.mktemp("store")
    rng = np.random.default_rng(7)
    price = 80000.0
    for k in range(34):
        price = _write_day(root, DAY0 + dt.timedelta(days=k), rng, price)
    old = fs.STORE_DIR
    fs.STORE_DIR = root
    fs._days.clear(); oe._cache.clear(); oe._thr_cache.clear()
    yield root
    fs.STORE_DIR = old
    fs._days.clear(); oe._cache.clear(); oe._thr_cache.clear()


def _ms(day, hour=0):
    return int(dt.datetime(day.year, day.month, day.day, hour, tzinfo=dt.timezone.utc).timestamp()) * 1000


def _key(e):
    return (e["code"], e["dir"], e["t"], e["lo"], e["hi"])


def test_lo_conocido_no_cambia_al_avanzar_la_hora(store):
    day = DAY0 + dt.timedelta(days=32)
    start, end = _ms(day), _ms(day + dt.timedelta(days=1))
    cut = _ms(day, 12)
    full = oe.detect(SYMBOL, 15, start, end, end, band_days=0)
    early = oe.detect(SYMBOL, 15, start, end, cut, band_days=0)
    assert not full["warming"] and early["events"]
    known_full = {_key(e) for e in full["events"] if e["known"] <= cut}
    assert {_key(e) for e in early["events"]} == known_full
    assert all(e["known"] <= cut for e in early["events"])
    assert all(b["t"] + 15 * 60000 <= cut for b in early["bars"])


def test_pedido_por_adelantado_la_tabla_y_los_footprints_de_una_vela_cerrada_no_cambian(store):
    """La página pide por adelantado (27/11): elementos, tabla de la vela y footprints de velas que la simulación todavía
    no vivió, y muestra cada uno cuando su vela cierra. Lo que se pide con la hora más adelante tiene que ser, para las
    velas ya cerradas, lo mismo que se pide en ese momento."""
    day = DAY0 + dt.timedelta(days=32)
    start, end = _ms(day), _ms(day + dt.timedelta(days=1))
    cut = _ms(day, 12)
    tf = 15 * 60000
    full = oe.detect(SYMBOL, 15, start, end, end, band_days=0)
    early = oe.detect(SYMBOL, 15, start, end, cut, band_days=0)
    ahead_bars = {b["t"]: b for b in full["bars"] if b["t"] + tf <= cut}
    assert early["bars"] and {b["t"]: b for b in early["bars"]} == ahead_bars

    for rules in ({"max_levels": 10}, {"step": 50.0}, {"step": 50.0, "imbalance": {"candle_volume_pct": 150, "candle_volume_bars": 20}}):
        ahead = fs.footprints(SYMBOL, 15, start, end, end, **rules)
        now = fs.footprints(SYMBOL, 15, start, end, cut, **rules)
        closed_now = {f["candle_timestamp"]: f for f in now["footprints"] if f["candle_timestamp"] + tf <= cut}
        closed_ahead = {f["candle_timestamp"]: f for f in ahead["footprints"] if f["candle_timestamp"] + tf <= cut}
        assert len(closed_now) == 48 and closed_now == closed_ahead, rules
        # Y pedido solo el tramo que viene, como hace el depósito: las mismas velas, iguales
        later = fs.footprints(SYMBOL, 15, cut, end, end, **rules)
        whole = {f["candle_timestamp"]: f for f in ahead["footprints"] if f["candle_timestamp"] >= cut}
        assert {f["candle_timestamp"]: f for f in later["footprints"]} == whole, rules


def test_frecuencia_cerca_del_objetivo(store):
    day = DAY0 + dt.timedelta(days=31)
    r = oe.detect(SYMBOL, 15, _ms(day), _ms(day + dt.timedelta(days=2)), _ms(day + dt.timedelta(days=2)), target=0.05, band_days=0)
    n = len(r["bars"])
    for code in ("DV", "AD", "OG"):
        share = sum(e["code"] == code for e in r["events"]) / n
        assert share < 0.15, (code, share)


def test_filtro_de_volumen_solo_deja_velas_de_mucho_volumen(store):
    day = DAY0 + dt.timedelta(days=31)
    start, end = _ms(day), _ms(day + dt.timedelta(days=2))
    every = oe.detect(SYMBOL, 15, start, end, end, band_days=0, vol_filter=0)
    strict = oe.detect(SYMBOL, 15, start, end, end, band_days=0, vol_filter=1.2)
    count = lambda r: sum(e["code"] in oe.VOLUME_FILTERED for e in r["events"])
    assert count(every) > count(strict)
    # Lo que queda con filtro también estaba sin él, y los demás elementos no cambian
    keys = lambda r, filtered: {_key(e) for e in r["events"] if (e["code"] in oe.VOLUME_FILTERED) == filtered}
    assert keys(strict, True) <= keys(every, True)
    assert keys(strict, False) == keys(every, False)
    assert all(e["value"] >= 1.2 for e in strict["events"] if e["code"] in oe.VOLUME_FILTERED and e["code"] != "VI")


def test_valores_propios_por_elemento_sin_ellos_nada_cambia_y_cada_uno_mueve_solo_el_suyo(store):
    """28/11: un elemento puede llevar su propio umbral (`overrides`). Sin él, o con los valores de fábrica, detect da
    lo de siempre; con uno cambiado, cambia ese elemento y ningún otro."""
    day = DAY0 + dt.timedelta(days=31)
    start, end = _ms(day), _ms(day + dt.timedelta(days=2))
    run = lambda **own: oe.detect(SYMBOL, 15, start, end, end, band_days=0, vol_filter=0, overrides=own or None)
    base = run()
    keys = lambda r, code=None: sorted(_key(e) for e in r["events"] if code is None or e["code"] == code)
    others = lambda r, code: sorted(_key(e) for e in r["events"] if e["code"] != code)
    factory = {code: {field: spec[0] for field, spec in fields.items()} for code, fields in oe.OWN_FIELDS.items()}
    usual = oe.detect(SYMBOL, 15, start, end, end, band_days=0)     # Con el filtro de volumen de fábrica
    assert keys(oe.detect(SYMBOL, 15, start, end, end, band_days=0, overrides=factory)) == keys(usual)   # Todos los campos, de fábrica
    assert keys(run(ZZ={"min": 9}, ST={"nada": 1})) == keys(base)   # Lo desconocido se descarta
    assert oe.clean_overrides({"ST": {"min": 999, "vol": -4}}) == {"ST": {"min": 50, "vol": 0.0}}
    count = lambda r, code: len(keys(r, code))
    # La parte de las velas de un relativo: más parte, más marcas; y solo las suyas
    wide, tight = run(DV={"target": 0.25}), run(DV={"target": 0.01})
    assert count(wide, "DV") > count(base, "DV") > count(tight, "DV")
    assert others(wide, "DV") == others(base, "DV") and set(keys(tight, "DV")) <= set(keys(base, "DV"))
    # El filtro de volumen de uno solo: los demás siguen sin filtro
    busy = max(oe.VOLUME_FILTERED, key=lambda code: count(base, code))   # El que más marca en este almacén
    strict = run(**{busy: {"vol": 1.2}})
    assert count(strict, busy) < count(base, busy) and others(strict, busy) == others(base, busy)
    # El mínimo literal: con más niveles quedan menos, y con menos, más
    assert count(run(ST={"min": 5}), "ST") <= count(base, "ST") <= count(run(ST={"min": 1}), "ST")
    assert count(run(VI={"min": 12}), "VI") <= count(base, "VI") < count(run(VI={"min": 1}), "VI")
    assert count(run(IV={"min": 3}), "IV") <= count(base, "IV") <= count(run(IV={"min": 1}), "IV")
    assert count(run(SQ={"min": 9}), "SQ") <= count(base, "SQ")
    # El Open POC: con más margen quedan menos
    assert count(run(OP={"margin": 3.0}), "OP") <= count(base, "OP") <= count(run(OP={"margin": 0.0}), "OP")
    # La absorción: sus velas son las de `absorb_bars`, y con más celdas contando como mucho volumen hay al menos las mismas
    assert keys(run(RL={"absorb": 30}), "RL") == keys(oe.detect(SYMBOL, 15, start, end, end, band_days=0, vol_filter=0, absorb_bars=30), "RL")
    assert count(run(RL={"cell": 0.3}), "RL") >= count(base, "RL")
    # Las órdenes: un tamaño mínimo enorme las deja fuera
    assert count(run(GR={"usd": 1e12}), "GR") == 0 and count(run(BR={"usd": 1e12}), "BR") == 0


def test_un_dia_sin_flujo_se_recalcula_cuando_el_flujo_aparece(store, tmp_path, monkeypatch):
    flow_root = tmp_path / "flow"
    monkeypatch.setattr(oe, "FLOW_DIR", flow_root)
    day = DAY0 + dt.timedelta(days=2)
    oe._cache.clear()
    first = oe._load_bars(SYMBOL, 15, day, 10 ** 12)
    assert first and all("xmaxd" not in f for f in first)
    # Aparece el flujo del día: mismos minutos, delta dentro del minuto en cero
    with np.load(store / SYMBOL / str(day.year) / f"{SYMBOL}_{day.isoformat()}.npz") as z:
        minutes = z["m"]
    path = flow_root / SYMBOL / str(day.year) / f"{SYMBOL}_{day.isoformat()}.npz"
    path.parent.mkdir(parents=True)
    zeros = np.zeros(len(minutes), np.int64)
    np.savez(path, m=minutes, dmx=zeros, dmn=zeros, ot=np.zeros(0, np.int64), os=np.zeros(0, np.int8),
             oq=np.zeros(0, np.int64), op0=np.zeros(0, np.int64), op1=np.zeros(0, np.int64), on=np.zeros(0, np.int32),
             info=np.array([10, 1000, 1, 4]))
    again = oe._load_bars(SYMBOL, 15, day, 10 ** 12)
    assert all("xmaxd" in f for f in again)
    oe._cache.clear()


def test_motor8_la_recarga_una_franja_por_celda_y_reglas_de_la_vela(store):
    """Motor 8 (galería 4): la recarga va en una franja por celda compartida; el Delta Divergence no cuenta en una vela que
    hace el máximo y el mínimo de 5 velas a la vez, y el Inverse Imbalance cierra en la mitad de su color."""
    day = DAY0 + dt.timedelta(days=31)
    start, end = _ms(day), _ms(day + dt.timedelta(days=2))
    r = oe.detect(SYMBOL, 15, start, end, end, band_days=0, vol_filter=0)
    bars = {b["t"]: b for b in r["bars"]}
    times = sorted(bars)
    reloads = [e for e in r["events"] if e["code"] == "RD"]
    assert reloads
    for e in reloads:
        assert e["hi"] - e["lo"] == pytest.approx(bars[e["t"]]["step"])
    for code in ("DD", "IV"):
        assert any(e["code"] == code for e in r["events"]), code
    for e in r["events"]:
        b = bars[e["t"]]
        if e["code"] == "IV":
            position = (b["c"] - b["l"]) / (b["h"] - b["l"])
            assert position >= 0.5 if b["c"] > b["o"] else position <= 0.5
        k = times.index(e["t"])
        if e["code"] == "DD" and k >= 4:
            near = [bars[t] for t in times[k - 4:k + 1]]
            assert not (b["h"] >= max(x["h"] for x in near) and b["l"] <= min(x["l"] for x in near))


def test_sin_historia_avisa_y_no_marca_relativos(store):
    r = oe.detect(SYMBOL, 15, _ms(DAY0 + dt.timedelta(days=1)), _ms(DAY0 + dt.timedelta(days=2)), _ms(DAY0 + dt.timedelta(days=2)), band_days=0)
    assert r["warming"]
    assert not any(oe.CATALOG[e["code"]][2] for e in r["events"])


def test_los_umbrales_de_cada_dia_se_guardan_entre_pedidos_sin_cambiar_lo_que_dan(store, monkeypatch):
    """02/12: los umbrales de un día salen de sus 30 días anteriores; se guardan entre pedidos con una huella de esas
    velas. Un pedido repetido no los calcula otra vez y da lo mismo; si cambian las velas de la ventana, sí."""
    day = DAY0 + dt.timedelta(days=32)
    start, end = _ms(day), _ms(day + dt.timedelta(days=1))
    oe._thr_cache.clear()
    calls = []
    real = oe._thresholds
    monkeypatch.setattr(oe, "_thresholds", lambda *a, **k: calls.append(1) or real(*a, **k))
    first = oe.detect(SYMBOL, 15, start, end, end, band_days=1)
    n = len(calls)
    assert n > 0 and oe._thr_cache
    again = oe.detect(SYMBOL, 15, start, end, end, band_days=1)
    assert len(calls) == n and again == first
    oe._thr_cache.clear()
    assert oe.detect(SYMBOL, 15, start, end, end, band_days=1) == first
    # Otro tramo que toca los mismos días: con lo guardado da lo mismo que calculando todo de nuevo
    wide = oe.detect(SYMBOL, 15, start - 86_400_000, end, end, band_days=1)
    oe._thr_cache.clear()
    assert oe.detect(SYMBOL, 15, start - 86_400_000, end, end, band_days=1) == wide
    assert oe.detect(SYMBOL, 15, start, end, end, band_days=1) == first
    # Una huella distinta (otras velas en la ventana) no usa lo guardado
    before = len(calls)
    keys = list(oe._thr_cache)
    for k in keys:
        oe._thr_cache[k[:4] + (k[4][:1] + (k[4][1] + 1,) + k[4][2:],)] = oe._thr_cache.pop(k)
    oe.detect(SYMBOL, 15, start, end, end, band_days=1)
    assert len(calls) > before
