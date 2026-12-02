// El vivo de las acciones en diferido (stockStream.js) y su paso por el WebSocketManager de App 1 (30/11/2026, fase 2).
// Uso, desde 12.AltagraciaTradingSuite\web:  node tests/stockstream.test.mjs
import assert from 'node:assert/strict';
import { createStockSource, isStock, streamMessages, POLL_MS, HIDDEN_POLL_MS } from '../src/stockStream.js';
import wsManager from '../../../1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/WebSocketManager.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

const kline = (start, close, confirm) => ({ start, open: 10, high: 11, low: 9, close, volume: 5, confirm });
const item = (symbol, price, change) => ({ symbol, price, change_pct: change, prev_close: 100,
  klines: [kline(1000, 10.5, true), kline(2000, price, false)] });

function fakeTimers() {
  const list = [];
  return { list, setTimer: (fn, ms) => { list.push({ fn, ms }); return list.length; }, clearTimer: () => {} };
}

test('una acción se reconoce y una moneda no', () => {
  assert.ok(isStock('AAPL') && isStock('BRK.B') && isStock('F'));
  assert.ok(!isStock('BTCUSDT') && !isStock('1000PEPEUSDT') && !isStock('') && !isStock('aapl'));
});

test('los mensajes tienen la forma de los de Bybit: cada vela y el precio con su cambio', () => {
  const msgs = streamMessages(item('AAPL', 12.5, 1.25), '15');
  assert.deepEqual(msgs.map(m => m.topic), ['kline.15.AAPL', 'kline.15.AAPL', 'tickers.AAPL']);
  assert.deepEqual(msgs[1].data, [kline(2000, 12.5, false)]);
  assert.deepEqual(msgs[2].data, { lastPrice: '12.5', price24hPcnt: '0.0125' });
  assert.deepEqual(streamMessages({ symbol: 'X', error: 'sin datos' }, '15'), []);
});

test('pide por marco las acciones que se miran y entrega sus mensajes', async () => {
  const asked = [];
  const got = [];
  const t = fakeTimers();
  const src = createStockSource({
    fetchJson: async (path) => {
      asked.push(path);
      const iv = new URL(path, 'http://x').searchParams.get('interval');
      const names = new URL(path, 'http://x').searchParams.get('symbols').split(',');
      return { items: Object.fromEntries(names.map(s => [s, item(s, iv === '15' ? 12 : 13, 0.5)])) };
    },
    deliver: (m) => got.push(m), ...t,
  });
  src.watch('AAPL', '15');
  src.watch('KO', '15');
  src.watch('AAPL', '60');
  assert.equal(t.list.at(-1).ms, 80);            // la primera vuelta enseguida
  await src.poll();
  assert.deepEqual(asked.sort(), ['/api/stocks/stream?symbols=AAPL&interval=60',
                                  '/api/stocks/stream?symbols=AAPL,KO&interval=15']);
  assert.equal(got.filter(m => m.topic === 'kline.15.KO').length, 2);
  assert.equal(got.filter(m => m.topic === 'kline.60.AAPL').length, 2);
  assert.equal(t.list.at(-1).ms, POLL_MS);
  // La vuelta siguiente con las mismas velas solo entrega los precios
  got.length = 0;
  await src.poll();
  assert.deepEqual([...new Set(got.map(m => m.topic))].sort(), ['tickers.AAPL', 'tickers.KO']);
});

test('con la página oculta pide más despacio, y sin nada que mirar no pide', async () => {
  const t = fakeTimers();
  let calls = 0;
  const src = createStockSource({ fetchJson: async () => { calls++; return { items: {} }; }, deliver: () => {},
                                  hidden: () => true, ...t });
  src.watch('NVDA', '1');
  await src.poll();
  assert.equal(t.list.at(-1).ms, HIDDEN_POLL_MS);
  src.unwatch('NVDA', '1');
  const before = t.list.length;
  await src.poll();
  assert.equal(calls, 1);
  assert.equal(t.list.length, before);
  assert.deepEqual(src.watched(), []);
});

test('dos gráficos de la misma acción y marco: sigue hasta que se va el último', async () => {
  const t = fakeTimers();
  const src = createStockSource({ fetchJson: async () => ({ items: {} }), deliver: () => {}, ...t });
  src.watch('MU', '5');
  src.watch('MU', '5');
  src.unwatch('MU', '5');
  assert.deepEqual(src.watched(), [['5', ['MU']]]);
  src.unwatch('MU', '5');
  assert.deepEqual(src.watched(), []);
});

test('un error del servidor no corta la vuelta ni las siguientes', async () => {
  const t = fakeTimers();
  const got = [];
  let first = true;
  const src = createStockSource({
    fetchJson: async () => { if (first) { first = false; throw new Error('503'); } return { items: { AMD: item('AMD', 9, 0) } }; },
    deliver: (m) => got.push(m), ...t,
  });
  src.watch('AMD', '15');
  await src.poll();
  assert.equal(got.length, 0);
  assert.equal(t.list.at(-1).ms, POLL_MS);
  await src.poll();
  assert.equal(got.length, 3);
});

test('el WebSocketManager de App 1: una acción va a la fuente y no a Bybit', async () => {
  const t = fakeTimers();
  const src = createStockSource({
    fetchJson: async () => ({ items: { AAPL: item('AAPL', 12, 1) } }),
    deliver: (m) => wsManager.deliver(m), ...t,
  });
  wsManager.setSource(src);
  const seen = [];
  const cb = (m) => seen.push(m.topic);
  wsManager.subscribe('AAPL', cb, '15');
  assert.equal(wsManager.ws, null);               // no abre la conexión a Bybit
  assert.deepEqual(src.watched(), [['15', ['AAPL']]]);
  await src.poll();
  assert.deepEqual(seen, ['kline.15.AAPL', 'kline.15.AAPL', 'tickers.AAPL']);
  // Un kline de otro marco no le llega; el precio sí (como con Bybit)
  wsManager.deliver({ topic: 'kline.60.AAPL', data: [kline(1, 1, false)] });
  wsManager.deliver({ topic: 'tickers.AAPL', data: { lastPrice: '1' } });
  assert.deepEqual(seen.slice(3), ['tickers.AAPL']);
  wsManager.unsubscribe('AAPL', cb, '15');
  assert.deepEqual(src.watched(), []);
  assert.equal(wsManager.subscribers.size, 0);
  wsManager.setSource(null);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    console.log(`PASA  ${name}`);
  } catch (e) {
    failed++;
    console.log(`FALLA ${name}\n      ${e.message}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} pasan`);
process.exit(failed ? 1 : 0);
