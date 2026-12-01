// Corredor de una estrategia armada (28/11/2026, etapa 2). Uso: node tests/runner.test.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./resolver.mjs', import.meta.url);
const log = console.log;
console.log = () => {};
console.warn = () => {};

const { KitchenRunner, runnerText } = await import('../src/components/kitchen/kitchenRunner.js');
const { blankDoc } = await import('../src/components/kitchen/kitchenDoc.js');

const tests = [];
const test = (name, run) => tests.push([name, run]);
const M15 = 15 * 60000;
const T0 = Date.UTC(2025, 0, 1);
const candles = Array.from({ length: 1600 }, (_, i) => ({ timestamp: T0 + i * M15, open: 100, high: 101, low: 99, close: 100, volume: 10 }));
const closeOf = (i) => T0 + (i + 1) * M15;   // La hora en que la vela i ya cerró

// Un motor de mentira: da señal en las velas de `at` (índices de `candles`), cortas, con su ATR
function engine(at) {
  const calls = [];
  const evaluate = async (symbol, body) => {
    calls.push(body);
    const times = body.candles.slice(-body.view).map(row => row[0]);
    const signals = times.flatMap((time, i) => (at.includes((time - T0) / M15) ? [{ i, side: -1, atr: 2, zone: null, swing: null }] : []));
    return { success: true, times, signals, steps: [], blocks: {}, context: {}, bars: times.length };
  };
  return { evaluate, calls };
}

function runner({ at = [], mode = 'auto', armedAt = 1300, busy = false } = {}) {
  const fake = engine(at);
  const orders = [];
  const doc = { ...blankDoc(), side: 'short' };
  const r = new KitchenRunner(
    { id: 'k_a', name: 'Prueba A', version: 2, doc, tf: '15m', mode, from: candles[armedAt].timestamp },
    { symbol: 'BTCUSDT', candles: () => candles, page: () => null, evaluate: fake.evaluate, busy: () => busy, order: (plan) => { orders.push(plan); return { ok: true, order: { tradeNumber: orders.length } }; } }
  );
  return { r, orders, fake };
}
const settle = () => new Promise(done => setTimeout(done, 0));

test('abre la orden en la vela de su señal, una sola vez, con su estrategia', async () => {
  const { r, orders } = runner({ at: [1305] });
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  assert.equal(r.nextStop(closeOf(1300)), closeOf(1305), 'el reloj se detiene al cerrar la vela de la señal');
  r.update({ now: closeOf(1305), price: 100 });
  r.update({ now: closeOf(1305), price: 100 });
  assert.equal(orders.length, 1);
  assert.equal(orders[0].side, 'short');
  assert.equal(orders[0].tag.id, 'k_a');
  assert.equal(orders[0].tag.version, 2);
  assert.ok(orders[0].stop > 100 && orders[0].target < 100);
  assert.match(runnerText(r.log[0]), /abrió el trade #1/);
});

test('lo anterior a armar no avisa', async () => {
  const { r, orders } = runner({ at: [1290, 1299], armedAt: 1300 });
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  r.update({ now: closeOf(1302), price: 100 });
  assert.equal(orders.length, 0);
  assert.equal(r.signals, 0);
});

test('nada del futuro: lo adelantado no avisa antes de que cierre su vela', async () => {
  const { r, orders, fake } = runner({ at: [1310] });
  r.update({ now: closeOf(1300), price: 100, speed: 3000, playing: true });
  await settle();
  assert.ok(fake.calls[0].candles.length > fake.calls[0].view - 1, 'el pedido lleva velas adelantadas');
  r.update({ now: closeOf(1309), price: 100 });
  assert.equal(orders.length, 0);
  r.update({ now: closeOf(1310), price: 100 });
  assert.equal(orders.length, 1);
});

test('con su cuenta ocupada, o en «solo avisa», no abre', async () => {
  const busy = runner({ at: [1305], busy: true });
  busy.r.update({ now: closeOf(1300), price: 100 });
  await settle();
  busy.r.update({ now: closeOf(1305), price: 100 });
  assert.equal(busy.orders.length, 0);
  assert.equal(busy.r.log[0].status, 'busy');
  const alert = runner({ at: [1305], mode: 'alert' });
  alert.r.update({ now: closeOf(1300), price: 100 });
  await settle();
  alert.r.update({ now: closeOf(1305), price: 100 });
  assert.equal(alert.orders.length, 0);
  assert.equal(alert.r.log[0].status, 'alert');
});

test('una señal que se ve tarde (más de 3 velas) solo avisa', async () => {
  const { r, orders } = runner({ at: [1305] });
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  r.update({ now: closeOf(1310), price: 100 });
  assert.equal(orders.length, 0);
  assert.equal(r.log[0].status, 'missed');
});

test('al retroceder, la vela que vuelve a cerrar avisa otra vez', async () => {
  const { r, orders } = runner({ at: [1305] });
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  r.update({ now: closeOf(1305), price: 100 });
  r.update({ now: closeOf(1302), price: 100 });
  r.update({ now: closeOf(1305), price: 100 });
  assert.equal(orders.length, 2);
});

test('detenido, no pide ni abre', async () => {
  const { r, orders, fake } = runner({ at: [1305] });
  r.stop();
  r.update({ now: closeOf(1305), price: 100 });
  await settle();
  assert.equal(fake.calls.length, 0);
  assert.equal(orders.length, 0);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    log(`FALLA ${name}: ${error.message}`);
  }
}
log(`${tests.length - failed} de ${tests.length} pruebas correctas`);
process.exit(failed ? 1 : 0);
