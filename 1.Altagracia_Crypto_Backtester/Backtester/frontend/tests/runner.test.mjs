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

function runner({ at = [], mode = 'auto', armedAt = 1300, busy = false, price = undefined } = {}) {
  const fake = engine(at);
  const orders = [];
  const doc = { ...blankDoc(), side: 'short' };
  const r = new KitchenRunner(
    { id: 'k_a', name: 'Prueba A', version: 2, doc, tf: '15m', mode, from: candles[armedAt].timestamp },
    { symbol: 'BTCUSDT', candles: () => candles, page: () => null, evaluate: fake.evaluate, busy: () => busy, price, order: (plan) => { orders.push(plan); return { ok: true, order: { tradeNumber: orders.length } }; } }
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

test('sin lo calculado para la vela de ahora, el reloj se retiene en el cierre de la vela en curso', async () => {
  // 02/12, tanda 3: la primera señal caía antes de la primera respuesta y se perdía sin anotarse
  const { r } = runner({ at: [1305] });
  assert.equal(r.waiting(closeOf(1300)), true);
  assert.equal(r.nextStop(closeOf(1300)), closeOf(1301), 'antes de su primera respuesta, el cierre de la vela en curso');
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  assert.equal(r.waiting(closeOf(1300)), false);
  assert.equal(r.nextStop(closeOf(1300)), closeOf(1305), 'con ella, el de su próxima señal');
  // Lo calculado sin adelanto (marcas del gráfico): se detiene en el cierre de la vela en curso, para pedirla
  r.result = { ...r.result, endTime: candles[1300].timestamp };
  assert.equal(r.nextStop(closeOf(1300)), closeOf(1301));
  const failing = new KitchenRunner({ id: 'k_b', name: 'B', version: 1, doc: blankDoc(), tf: '15m', mode: 'auto', from: candles[1300].timestamp },
    { symbol: 'BTCUSDT', candles: () => candles, page: () => null, evaluate: async () => { throw new Error('caído'); }, busy: () => false, order: () => ({ ok: true }) });
  failing.update({ now: closeOf(1300), price: 100 });
  await settle();
  assert.equal(failing.waiting(closeOf(1300)), false, 'con un error no retiene: la reproducción no se cuelga');
});

test('una señal vista tarde entra al precio de la hora del reloj, no al cierre de su vela', async () => {
  // 02/12, tanda 3: con el cierre de la vela, la orden quedaba limit lejos del precio y la cuenta ocupada 18 días
  const { r, orders } = runner({ at: [1305], price: (time) => (time === closeOf(1307) ? 104 : 100) });
  r.update({ now: closeOf(1300), price: null });
  await settle();
  r.update({ now: closeOf(1307), price: null });
  assert.equal(orders.length, 1);
  assert.equal(orders[0].entry, 104);
  assert.equal(orders[0].tag.late, 2);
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

// El 2.º gráfico de una estrategia (02/12): el mismo corredor, solo para mirar
function watcher({ at = [], page = () => null, doc = { ...blankDoc(), side: 'short' } } = {}) {
  const fake = engine(at);
  const orders = [];
  const r = new KitchenRunner(
    { id: 'k_b', name: 'Prueba B', version: 1, doc, tf: '15m', mode: 'auto', watch: true },
    { symbol: 'BTCUSDT', candles: () => candles, page, evaluate: fake.evaluate, busy: () => false, order: (plan) => { orders.push(plan); return { ok: true }; } }
  );
  return { r, orders, fake };
}

test('solo para mirar: pinta sus señales hasta la hora, pero no avisa ni abre órdenes', async () => {
  const { r, orders } = watcher({ at: [1305, 1320] });
  r.update({ now: closeOf(1300), price: 100, speed: 3000, playing: true });
  await settle();
  r.update({ now: closeOf(1306), price: 100 });
  r.update({ now: closeOf(1310), price: 100 });
  assert.equal(orders.length, 0);
  assert.equal(r.log.length, 0);
  assert.equal(r.signals, 0);
  assert.deepEqual(r.signalTimes(closeOf(1310)), [candles[1305].timestamp], 'la señal de la vela 1320 todavía no cerró');
  assert.equal(r.fresh(closeOf(1310)).times.at(-1), candles[1310].timestamp, 'nada después de la última vela cerrada');
});

test('solo para mirar: invalidate() vuelve a pedir aunque lo calculado alcance', async () => {
  const { r, fake } = watcher({ at: [1305] });
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  r.update({ now: closeOf(1301), price: 100 });
  assert.equal(fake.calls.length, 1, 'lo adelantado alcanza');
  r.invalidate();
  r.update({ now: closeOf(1301), price: 100 });
  await settle();
  assert.equal(fake.calls.length, 2);
  r.update({ now: closeOf(1302), price: 100 });
  assert.equal(fake.calls.length, 2, 'y después alcanza otra vez');
});

test('solo para mirar: si faltó una serie del gráfico que lee, la vuelve a pedir un rato después, hasta un tope', async () => {
  const doc = { ...blankDoc(), side: 'short', ctx: [{ uid: 'u1', id: 'side', p: { line: 'p:vwap', dir: 'favor' } }] };
  let ready = false;
  const page = (tf, rows) => (ready ? { lines: { vwap: rows.map(() => 100) }, nums: {}, marks: {} } : { lines: {}, nums: {}, marks: {} });
  const fake = engine([]);
  const now = closeOf(1300);
  const r = new KitchenRunner(
    { id: 'k_b', name: 'Prueba B', version: 1, doc, tf: '15m', mode: 'auto', watch: true },
    { symbol: 'BTCUSDT', candles: () => candles, page, evaluate: fake.evaluate, lackGapMs: 0, poke: () => r.update({ now, price: 100 }) }
  );
  r.update({ now, price: 100 });
  await settle();
  assert.equal(r.result.lacking, true);
  assert.equal(r.stale, false, 'no pide enseguida: le da tiempo al gráfico de calcularla');
  for (let k = 0; k < 40; k += 1) await settle();
  assert.equal(fake.calls.length, 1 + 10, 'sin la serie, a lo sumo 10 veces más');
  ready = true;
  r.invalidate();
  r.update({ now, price: 100 });
  await settle();
  assert.equal(fake.calls.length, 12);
  assert.equal(r.result.lacking, false);
  assert.ok(fake.calls[11].page.lines.vwap, 'el último pedido ya lleva el VWAP');
  for (let k = 0; k < 5; k += 1) await settle();
  r.update({ now: closeOf(1301), price: 100 });
  assert.equal(fake.calls.length, 12, 'con la serie, no vuelve a pedir');
  r.stop();
});

test('una armada (no solo para mirar) no repite por una serie que faltó', async () => {
  const doc = { ...blankDoc(), side: 'short', ctx: [{ uid: 'u1', id: 'side', p: { line: 'p:vwap', dir: 'favor' } }] };
  const fake = engine([]);
  const r = new KitchenRunner(
    { id: 'k_c', name: 'Prueba C', version: 1, doc, tf: '15m', mode: 'auto', from: candles[1300].timestamp },
    { symbol: 'BTCUSDT', candles: () => candles, page: () => null, evaluate: fake.evaluate, busy: () => false, order: () => ({ ok: true }) }
  );
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  r.update({ now: closeOf(1301), price: 100 });
  await settle();
  assert.equal(fake.calls.length, 1, 'como antes del 02/12');
  r.stop();
});

test('una armada vuelve a pedir al cambiar los indicadores, hasta que llega la serie que lee', async () => {
  // 02/12, tanda 4: armada con el VWAP apagado, al encenderlo seguía sin él hasta agotar lo adelantado
  const doc = { ...blankDoc(), side: 'short', ctx: [{ uid: 'u1', id: 'side', p: { line: 'p:vwap', dir: 'favor' } }] };
  const fake = engine([]);
  let page = null;
  let pokes = 0;
  const r = new KitchenRunner(
    { id: 'k_d', name: 'Prueba D', version: 1, doc, tf: '15m', mode: 'auto', from: candles[1300].timestamp },
    { symbol: 'BTCUSDT', candles: () => candles, page: () => page, evaluate: fake.evaluate, busy: () => false, order: () => ({ ok: true }),
      poke: () => { pokes += 1; }, lackGapMs: 5 }
  );
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  r.invalidate();                                   // Se encendió el VWAP: el gráfico todavía no lo calculó
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  assert.equal(fake.calls.length, 2);
  await new Promise(done => setTimeout(done, 20));
  assert.ok(pokes >= 1, 'reintenta un momento después');
  page = { lines: { vwap: Array(2000).fill(100) }, nums: {}, marks: {} };
  r.update({ now: closeOf(1300), price: 100 });
  await settle();
  assert.equal(fake.calls.length, 3);
  assert.ok(fake.calls[2].page?.lines?.vwap, 'con la serie');
  assert.equal(r.result.lacking, false);
  r.stop();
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
