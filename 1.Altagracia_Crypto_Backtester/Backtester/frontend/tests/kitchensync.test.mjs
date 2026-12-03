// La cocina en el backtesting global (29/11): los ajustes que viajan con cada versión, las fases que vio al cocinarse, la
// regla de una versión para el probador, el paso de una estrategia entre las dos ventanas de App 1, las filas en orden
// para el gráfico y los textos de una estrategia en el informe. Uso: node tests/kitchensync.test.mjs
import assert from 'node:assert/strict';
import {
  KIND_ZONES, PHASE_CUTS, addBlock, asKindPick, blankDoc, kitchenBands, kitchenRule, normalizeDoc, sameSettings, seenPhases, withVersion
} from '../src/components/kitchen/kitchenDoc.js';
import { protoOf } from '../src/components/kitchen/kitchenCatalog.js';
import {
  HANDOFF_MS, docJson, globalUrl, handoffFor, handoffOf, readHandoff, takeHandoff, takesChange, writeHandoff
} from '../src/components/kitchen/kitchenSync.js';
import { expandTimes } from '../src/components/kitchen/kitchenApi.js';
import { describeRule, kitchenBlocks, kitchenContext, ruleIndicators } from '../src/components/backtesting/ruleTester.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const H = 3600000;
const T0 = Date.UTC(2023, 4, 10, 12);
const memory = () => { const map = new Map(); return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) }; };
const strategy = () => addBlock(blankDoc(), 'auto', protoOf('VH'), T0, H);

test('las fases que se veían en la simulación manual a esa hora simulada', () => {
  assert.deepEqual(seenPhases(Date.UTC(2023, 5, 1)), []);
  assert.deepEqual(seenPhases(PHASE_CUTS[0] + H), [2]);
  assert.deepEqual(seenPhases(Date.UTC(2025, 11, 1)), [2, 3]);
  assert.deepEqual(seenPhases(null), []);
});

test('los ajustes son iguales sin importar el orden de sus claves', () => {
  assert.ok(sameSettings({ page: { vwap: { type: 'session', resetHour: 0 } } }, { page: { vwap: { resetHour: 0, type: 'session' } } }));
  assert.ok(!sameSettings({ page: { cvd: { resetPeriod: 100 } } }, { page: { cvd: { resetPeriod: 50 } } }));
  assert.ok(sameSettings(undefined, null));
});

test('una versión guarda sus ajustes: con otros es otra versión, y una de antes sin ajustes es igual a una que no lee ninguno', () => {
  const doc = strategy();
  const meta = { id: null, name: 'Volumen', symbol: 'BTCUSDT', tf: '4h' };
  const first = withVersion({ list: [] }, { ...meta, settings: { page: { cvd: { resetPeriod: 100 } } } }, doc, 1000);
  assert.ok(first.saved);
  const item = first.store.list[0];
  assert.deepEqual(item.versions[0].settings, { page: { cvd: { resetPeriod: 100 } } });
  const same = withVersion(first.store, { ...meta, id: first.id, settings: { page: { cvd: { resetPeriod: 100 } } } }, doc, 2000);
  assert.ok(!same.saved && same.version === 1);
  const other = withVersion(first.store, { ...meta, id: first.id, settings: { page: { cvd: { resetPeriod: 50 } } } }, doc, 3000);
  assert.ok(other.saved && other.version === 2);
  // Sin cómo leerlos (la suite, un backend sin la ruta): se compara solo el documento, como antes
  assert.ok(!withVersion(first.store, { ...meta, id: first.id }, doc, 4000).saved);
  // Una versión de antes, sin ajustes
  const legacy = { list: [{ ...item, versions: [{ v: 1, at: 1, doc: normalizeDoc(doc) }] }] };
  assert.ok(!withVersion(legacy, { ...meta, id: item.id, settings: {} }, doc, 5000).saved);
  assert.ok(withVersion(legacy, { ...meta, id: item.id, settings: { page: { cvd: { resetPeriod: 100 } } } }, doc, 5000).saved);
});

test('las fases vistas se suman a la estrategia aunque no haya versión nueva', () => {
  const doc = strategy();
  const meta = { id: null, name: 'Volumen', symbol: 'BTCUSDT', tf: '4h' };
  const first = withVersion({ list: [] }, { ...meta, seen: [2] }, doc, 1000);
  assert.deepEqual(first.store.list[0].seen, { phases: [2] });
  const again = withVersion(first.store, { ...meta, id: first.id, seen: [2, 3] }, doc, 2000);
  assert.ok(!again.saved && again.touched);
  assert.deepEqual(again.store.list[0].seen, { phases: [2, 3] });
  const quiet = withVersion(again.store, { ...meta, id: first.id, seen: [3] }, doc, 3000);
  assert.ok(!quiet.saved && !quiet.touched);
  // Una versión nueva conserva las fases que ya tenía la estrategia
  const changed = withVersion(again.store, { ...meta, id: first.id }, addBlock(doc, 'auto', protoOf('HM'), T0 + 5 * H, H), 4000);
  assert.ok(changed.saved);
  assert.deepEqual(changed.store.list[0].seen, { phases: [2, 3] });
});

test('una zona fija pasa a todas las de su tipo solo si su tipo se calcula en el histórico', () => {
  assert.deepEqual(KIND_ZONES, ['sr', 'fvg', 'ob', 'liq', 'sva', 'spoc']);
  assert.deepEqual(asKindPick({ type: 'one', kind: 'sva', way: 0, lo: 1, hi: 2, from: 0 }, 'long'), { type: 'kind', kind: 'sva', dir: 'any' });
  assert.deepEqual(asKindPick({ type: 'one', kind: 'fvg', way: 1, lo: 1, hi: 2, from: 0 }, 'long'), { type: 'kind', kind: 'fvg', dir: 'favor' });
  assert.deepEqual(asKindPick({ type: 'one', kind: 'sr', way: 1, lo: 1, hi: 1, from: 0 }, 'short'), { type: 'kind', kind: 'sr', dir: 'contra' });
  assert.deepEqual(asKindPick({ type: 'one', kind: 'liq', way: -1, lo: 1, hi: 2, from: 0 }, 'long'), { type: 'kind', kind: 'liq', dir: 'any' });
  assert.equal(asKindPick({ type: 'one', kind: 'draw', lo: 1, hi: 2, from: 0 }, 'long'), null);
  assert.equal(asKindPick({ type: 'one', kind: 'vp', lo: 1, hi: 2, from: 0 }, 'long'), null);
});

test('una versión como regla del probador lleva su documento, su salida, sus ajustes y quién es', () => {
  const doc = strategy();
  const rule = kitchenRule({ doc, id: 'kx', version: 3, name: 'Volumen', tf: '4h', settings: { session: { sr: { bars: 3 } } } });
  assert.equal(rule.tf, 240);
  assert.deepEqual(rule.kitchenRef, { id: 'kx', v: 3, name: 'Volumen' });
  assert.deepEqual(rule.kitchen.exit, normalizeDoc(doc).exit);
  assert.deepEqual(rule.kitchen.settings, { session: { sr: { bars: 3 } } });
  assert.equal(rule.kitchen.doc.gat[0].blocks[0].id, 'VH');
});

test('una estrategia pasada a la otra ventana la espera 10 minutos, una sola vez y solo para esa ventana', () => {
  const storage = memory();
  const item = handoffOf({ to: 'global', from: 'sim', id: 'kx', version: 2, name: 'X', doc: strategy(), symbol: 'BTCUSDT', tf: '4h', at: 1000 });
  assert.ok(writeHandoff(item, storage));
  assert.ok(handoffFor(readHandoff(storage), 'global', 2000));
  assert.equal(handoffFor(readHandoff(storage), 'sim', 2000), null);
  assert.equal(handoffFor(readHandoff(storage), 'global', 1000 + HANDOFF_MS + 1), null);
  takeHandoff(item, storage);
  assert.equal(handoffFor(readHandoff(storage), 'global', 2000), null);
  assert.equal(handoffFor({ ...item, doc: null }, 'global', 2000), null);
});

test('un cambio de la otra ventana se toma solo en la misma estrategia guardada y si es distinto', () => {
  const doc = normalizeDoc(strategy());
  const json = docJson(doc, 'X');
  const message = { type: 'doc', id: 'kx', version: 1, name: 'X', doc, json, from: 'w2' };
  assert.ok(takesChange(message, { id: 'kx', json: docJson(normalizeDoc(blankDoc()), 'X'), synced: 1 }, 'w1'));
  assert.ok(!takesChange(message, { id: 'kx', json, synced: 1 }, 'w1'));          // Igual a lo que ya tiene: no rebota
  assert.ok(takesChange({ ...message, version: 2 }, { id: 'kx', json, synced: 1 }, 'w1'));   // Guardada allá como versión nueva
  assert.ok(!takesChange(message, { id: 'ky', json: '', synced: 1 }, 'w1'));      // Otra estrategia
  assert.ok(!takesChange(message, { id: null, json: '' }, 'w1'));                 // Un borrador sin guardar
  assert.ok(!takesChange(message, { id: 'kx', json: '', synced: 1 }, 'w2'));      // Lo suyo no vuelve a la ventana que lo mandó
  assert.equal(globalUrl('BTCUSDT', '/'), '/?probador=1&symbol=BTCUSDT');
});

test('las horas de la fase entera llegan en tramos y vuelven a ser una lista', () => {
  const data = expandTimes({ success: true, timesRle: [[0, 10, 3], [100, 10, 2]], signals: [] });
  assert.deepEqual(data.times, [0, 10, 20, 100, 110]);
  assert.equal(data.timesRle, undefined);
});

test('las filas para el gráfico van en orden de hora, para saltar a lo que se ve', () => {
  const result = {
    success: true, times: [0, H, 2 * H, 3 * H, 4 * H], blocks: {}, context: { has: false }, zone: { has: false }, near: [],
    steps: [{ alone: [4, 1], chained: [3, 0], doneAt: [] }], signals: [{ i: 3, side: 1 }], lines: {}, doc: { zone: { picks: [] } }
  };
  const ticks = kitchenBands(result, { tf: '1h' }).filter(band => band.kind === 'ticks');
  assert.ok(ticks.length >= 2);
  for (const band of ticks) {
    assert.ok(band.sorted);
    const order = band.items.map(item => item[0]);
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  }
});

test('una estrategia de la cocina en el informe del probador: su texto, sus bloques, sus indicadores y sus filas', () => {
  const doc = normalizeDoc({ ...strategy(), side: 'long' });
  doc.ctx = [{ uid: 'c0', id: 'side', p: { line: 'e50', dir: 'favor' }, conv: null, cn: 5 }];
  doc.gat[0].blocks[0].uid = 'g0b0';
  const saved = { tf: 240, kitchen: { doc, exit: doc.exit, settings: {} }, kitchenRef: { id: 'kx', v: 2, name: 'Volumen' }, recipe: { slots: [] } };
  assert.match(describeRule(saved), /^4h · Cocina: «Volumen» v2 · Solo largos. /);
  const blocks = kitchenBlocks(saved);
  assert.deepEqual(blocks.map(b => b.uid), ['c0', 'g0b0']);
  assert.match(blocks[0].text, /^Contexto: /);
  assert.match(blocks[1].text, /^Paso 1: /);
  assert.ok(Array.isArray(ruleIndicators(saved)));
  const context = kitchenContext({ success: true, side: 1, kitchen: { doc, exit: doc.exit }, rows: [
    { key: 'kb:g0b0', label: 'g0b0', items: [], kitchen: true }, { key: 'kctx', label: 'Capa 1 · Contexto', items: [], kitchen: true }
  ] });
  assert.notEqual(context.rows[0].label, 'g0b0');
  assert.equal(context.rows[1].label, 'Capa 1 · Contexto');
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FALLA ${name}\n      ${error.message}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} correctas`);
process.exit(failed ? 1 : 0);
