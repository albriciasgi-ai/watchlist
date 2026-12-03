// La orden de una señal como la calcula la página (signalPlan de kitchenDoc.js), para compararla con la del motor
// (kitchen.signal_plan; test_kitchen.py, test_la_orden_de_una_senal_es_la_misma_en_el_motor_y_en_la_pagina).
// Uso: los casos entran por la entrada estándar, como JSON [{ exit, signal, candle, entry }]  → JSON con cada resultado
import { readFileSync } from 'node:fs';
import { signalPlan } from '../../frontend/src/components/kitchen/kitchenDoc.js';

const cases = JSON.parse(readFileSync(0, 'utf-8') || '[]');
process.stdout.write(JSON.stringify(cases.map(({ exit, signal, candle, entry, fee }) => signalPlan(exit, { signal, candle, entry, fee: fee ?? 0 }))));
