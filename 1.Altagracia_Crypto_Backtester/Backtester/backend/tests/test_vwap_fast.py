# -*- coding: utf-8 -*-
"""Las bandas del VWAP sin repetir trabajo (01/12/2026) dan igual al bit que el calculo de antes.

La referencia es el calculate_std_bands de antes, copiado tal cual: buscaba el comienzo de la sesion desde la primera
vela en cada punto y recalculaba el precio tipico de cada vela de su ventana."""
import copy
import os
import random
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from vwap_calculator import VWAPCalculator  # noqa: E402

DAY = 24 * 60 * 60 * 1000


def bands_reference(candles, vwap_data, multipliers, apply_crypto_adjustment, crypto_adjustment=1.15):
    if apply_crypto_adjustment:
        adjusted = [m * crypto_adjustment for m in multipliers]
    else:
        adjusted = multipliers
    for i in range(len(vwap_data)):
        point = vwap_data[i]
        vwap_value = point['vwap']
        if 'session_start' in point:
            session_start_ts = point['session_start']
            start_idx = 0
            for j in range(i + 1):
                if vwap_data[j]['timestamp'] >= session_start_ts:
                    start_idx = j
                    break
            window = candles[start_idx:i + 1]
        elif 'anchor_index' in point:
            anchor_idx = point['anchor_index']
            window = candles[anchor_idx:anchor_idx + i + 1]
        elif 'window_size' in point:
            window = candles[max(0, i - point['period'] + 1):i + 1]
        else:
            window = candles[:i + 1]
        if len(window) < 2:
            point['bands'] = {}
            for j, _ in enumerate(adjusted):
                point['bands'][f'upper_{j+1}'] = vwap_value
                point['bands'][f'lower_{j+1}'] = vwap_value
            continue
        total_sq = 0.0
        total_volume = 0.0
        for candle in window:
            tp = (candle['high'] + candle['low'] + candle['close']) / 3.0
            volume = candle['volume']
            total_sq += ((tp - vwap_value) ** 2) * volume
            total_volume += volume
        std_dev = np.sqrt(total_sq / total_volume) if total_volume > 0 else 0.0
        point['bands'] = {}
        point['std_dev'] = std_dev
        for j, mult in enumerate(adjusted):
            point['bands'][f'upper_{j+1}'] = vwap_value + (std_dev * mult)
            point['bands'][f'lower_{j+1}'] = vwap_value - (std_dev * mult)
    return vwap_data


def market(n, step_ms, seed, zero_volume=False, offset_h=7):
    """Velas que empiezan offset_h horas despues de la medianoche UTC (a media sesion), en horas redondas como Bybit."""
    rnd = random.Random(seed)
    t0 = 1_700_000_000_000 - (1_700_000_000_000 % DAY) + offset_h * 60 * 60 * 1000
    price, out = 60000.0, []
    for i in range(n):
        o = price
        price += rnd.uniform(-120, 120)
        h, l = max(o, price) + rnd.uniform(0, 40), min(o, price) - rnd.uniform(0, 40)
        v = 0.0 if zero_volume and rnd.random() < 0.05 else rnd.uniform(1, 500)
        out.append({'timestamp': t0 + i * step_ms, 'open': o, 'high': h, 'low': l, 'close': price, 'volume': v})
    return out


def compare(candles, vwap_type, config):
    calc = VWAPCalculator()
    fast = calc.calculate_vwap_with_bands(candles, vwap_type, dict(config))
    if vwap_type == 'session':
        raw = calc.calculate_session_vwap(candles, config.get('reset_hour', 0), config.get('session_of'))
    elif vwap_type == 'anchored':
        raw = calc.calculate_anchored_vwap(candles, config['anchor_timestamp'])
    else:
        raw = calc.calculate_rolling_vwap(candles, config.get('rolling_period', 20))
    ref = bands_reference(candles, raw, config.get('band_multipliers', [1.0, 2.0, 3.0]),
                          config.get('apply_crypto_adjustment', True))
    assert len(fast) == len(ref)
    for a, b in zip(fast, ref):
        assert a['vwap'] == b['vwap']
        assert a['bands'] == b['bands'], (a['timestamp'], a['bands'], b['bands'])
        assert a.get('std_dev') == b.get('std_dev')


def test_sesion_igual_al_bit_en_cada_marco():
    for step, n in ((60_000, 2000), (5 * 60_000, 1500), (15 * 60_000, 1200), (60 * 60_000, 900), (4 * 60 * 60_000, 700)):
        for reset in (0, 13):
            # 4h desde las 07:00 nunca cae en la hora 0: una sola sesion larga, otro caso que tiene que dar igual
            compare(market(n, step, seed=step + reset, offset_h=8 if step == 4 * 60 * 60_000 else 7), 'session',
                    {'reset_hour': reset, 'band_multipliers': [1.0, 2.0, 3.0], 'apply_crypto_adjustment': True})
            compare(market(n // 2, step, seed=step + reset + 1, offset_h=7), 'session',
                    {'reset_hour': reset, 'band_multipliers': [1.0, 2.0, 3.0], 'apply_crypto_adjustment': True})


def test_sesion_de_acciones_volumen_cero_y_sin_ajuste():
    candles = market(1500, 5 * 60_000, seed=7, zero_volume=True)
    compare(candles, 'session', {'session_of': lambda t: int(t) // DAY, 'band_multipliers': [0.5, 1.5],
                                 'apply_crypto_adjustment': False})


def test_anclado_y_movil_iguales_al_bit():
    candles = market(1200, 15 * 60_000, seed=3)
    # Anclado en medio de las velas da error, antes y ahora (devuelve menos puntos que velas): solo desde la primera
    compare(candles, 'anchored', {'anchor_timestamp': candles[0]['timestamp'] - 1})
    for period in (1, 2, 20, 200):
        compare(candles, 'rolling', {'rolling_period': period})


def test_pocas_velas():
    for n in (0, 1, 2, 3):
        compare(market(n, 60_000, seed=n), 'session', {})


def test_es_mucho_mas_rapido():
    candles = market(2190, 4 * 60 * 60_000, seed=11, offset_h=0)  # 365 dias de 4h, sesiones de 6 velas
    calc = VWAPCalculator()
    t = time.perf_counter()
    calc.calculate_vwap_with_bands(candles, 'session', {})
    fast = time.perf_counter() - t
    raw = calc.calculate_session_vwap(copy.deepcopy(candles))
    t = time.perf_counter()
    bands_reference(candles, raw, [1.0, 2.0, 3.0], True)
    slow = time.perf_counter() - t
    assert fast * 5 < slow, (fast, slow)
