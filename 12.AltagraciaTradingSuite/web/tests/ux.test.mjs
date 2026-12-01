// Los textos y las cuentas de la interfaz nueva del Bot, el Journal y los Semáforos (src/ux.js). Uso: node tests/ux.test.mjs
import assert from 'node:assert/strict';
import {
  accountInfo, alertResult, clockText, colombiaDay, dayStart, decimalsOfTick, directionWord, durationText, fixed, healthOf, longDate,
  openPnl, originInfo, pauseBlocker, priceText, rText, sideSign, sideWord, signed, timeAgo, toMs, todayStats, tone
} from '../src/ux.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const MIN = 60000;
// Domingo 29/11/2026, 18:06 en Colombia (23:06 UTC)
const NOW = Date.UTC(2026, 10, 29, 23, 6);

test('cifras con miles, signo y el menos tipográfico', () => {
  assert.equal(fixed(10482.17), '10,482.17');
  assert.equal(fixed(-4.344), '−4.34');
  assert.equal(fixed(-0.001), '0.00');           // Un cero redondeado no lleva signo
  assert.equal(signed(1.905), '+1.91');
  assert.equal(signed(-4.34), '−4.34');
  assert.equal(signed(0), '0.00');
  assert.equal(signed(null), '—');
  assert.equal(rText(0.62), '+0.62 R');
  assert.equal(rText(null), 'sin R');
  assert.deepEqual([tone(2), tone(-1), tone(0), tone('x')], [1, -1, 0, 0]);
});

test('un precio lleva los decimales del tick de su moneda', () => {
  assert.equal(decimalsOfTick(0.1), 1);
  assert.equal(decimalsOfTick(0.0001), 4);
  assert.equal(decimalsOfTick(1e-7), 7);
  assert.equal(decimalsOfTick(1), 0);
  assert.equal(priceText(69412.5, 0.1), '69,412.5');
  assert.equal(priceText(2431.8, 0.01), '2,431.80');
  assert.equal(priceText(0.962, 0.0001), '0.9620');
  assert.equal(priceText(70180), '70,180.0');      // Sin tick: según el tamaño
  assert.equal(priceText(0.16737), '0.1674');
  assert.equal(priceText(undefined), '—');
});

test('horas y días de Colombia (UTC−5)', () => {
  assert.equal(clockText(NOW), '18:06');
  assert.equal(colombiaDay(NOW), '2026-11-29');
  assert.equal(colombiaDay(Date.UTC(2026, 10, 30, 3, 0)), '2026-11-29');   // 22:00 del 29 en Colombia
  assert.equal(dayStart(NOW), Date.UTC(2026, 10, 29, 5, 0));
  assert.equal(longDate(NOW), 'domingo 29 nov · 18:06');
  assert.equal(timeAgo(NOW - 30000, NOW), 'hace 30 s');
  assert.equal(timeAgo(NOW - 5 * MIN, NOW), 'hace 5 min');
  assert.equal(timeAgo(NOW - 3 * 60 * MIN, NOW), 'hace 3 h');
  assert.equal(timeAgo(NOW - 3 * 1440 * MIN, NOW), 'hace 3 d');
  assert.equal(durationText(38), '38 min');
  assert.equal(durationText(72), '1 h 12 min');
  assert.equal(durationText(120), '2 h');
  assert.equal(durationText(3060), '2 d 3 h');
  assert.equal(toMs('1795993445064'), 1795993445064);
  assert.equal(toMs('2026-11-29T18:06:00Z'), Date.UTC(2026, 10, 29, 18, 6));
  assert.equal(toMs('nada'), null);
});

test('palabras en lugar de códigos', () => {
  assert.deepEqual([sideSign('Buy'), sideSign('Sell'), sideSign('long'), sideSign(-1), sideSign('')], [1, -1, 1, -1, 0]);
  assert.equal(sideWord('Sell'), 'Corto');
  assert.equal(alertResult('BLOCKED_ORIGIN:ORDERFLOW').text, 'Bloqueada: el origen Order Flow no está permitido');
  assert.equal(alertResult('SUCCESS').kind, 'ok');
  assert.equal(alertResult('SKIPPED_POSITION_EXISTS').kind, 'skipped');
  assert.equal(alertResult('REJECTED_DIRECTION').text, 'Rechazada: esa dirección está desactivada para la moneda');
  assert.equal(alertResult('REJECTED_PAUSED').kind, 'blocked');
  assert.equal(alertResult('ALGO_RARO').text, 'algo raro');
  assert.equal(directionWord('BOTH'), 'Ambos lados');
  assert.equal(directionWord('DISABLED'), 'Desactivada');
  assert.equal(directionWord(undefined), 'Desactivada');
});

test('el origen de una orden, con el color de su punto', () => {
  assert.deepEqual([originInfo('MANUAL', 'MANUAL_TRADE').label, originInfo('MANUAL').dot], ['Panel', 'accent']);
  assert.equal(originInfo('CENTRAL', 'CENTRAL', 'Rechazo VAL 15m v3').label, 'Central · Rechazo VAL 15m v3');
  assert.equal(originInfo('WATCHLIST', 'SWING_DETECTOR').label, 'Watchlist · Swing');
  assert.equal(originInfo('externa').label, 'Externa');
  assert.equal(originInfo('externa').dot, 'faint');
  assert.equal(originInfo(null).label, 'Sin origen');
});

test('la cuenta: DEMO, REAL o sin cuenta', () => {
  assert.deepEqual(accountInfo({ name: 'Cuenta principal', mode: 'demo' }), { label: 'DEMO', name: 'Cuenta principal', real: false, known: true });
  assert.equal(accountInfo({ name: 'Real BTC', mode: 'live' }).real, true);
  assert.equal(accountInfo(null, 'live').label, 'REAL');
  assert.equal(accountInfo(null).known, false);
});

test('el P&L abierto suma lo de Bybit y cuenta las que no tienen stop', () => {
  const positions = [
    { symbol: 'SOLUSDT', side: 'Buy', size: 3.5, unrealizedPnl: '-4.34', stopLoss: null },
    { symbol: 'BTCUSDT', side: 'Sell', size: 0.004, unrealizedPnl: '1.91', stopLoss: 70180 },
    { symbol: 'ETHUSDT', side: 'Buy', size: 0.12, unrealizedPnl: '1.99', stopLoss: '2398' },
    { symbol: 'XRPUSDT', side: 'Buy', size: 0, unrealizedPnl: '9', stopLoss: null },
  ];
  const open = openPnl(positions);
  assert.equal(open.count, 3);
  assert.equal(open.noStop, 1);
  assert.equal(Number(open.total.toFixed(2)), -0.44);
  assert.deepEqual(openPnl([]), { total: 0, count: 0, noStop: 0, bySymbol: [] });
});

test('lo realizado hoy es lo cerrado desde la medianoche de Colombia', () => {
  const trades = [
    { status: 'closed', closed_at: NOW - 166 * MIN, pnl: -3.92, r: -1 },
    { status: 'closed', closed_at: NOW - 61 * MIN, pnl: 15.5, r: 2.05 },
    { status: 'closed', closed_at: NOW - 35 * MIN, pnl: 6.84, r: 1.42 },
    { status: 'closed', closed_at: dayStart(NOW) - MIN, pnl: 100, r: 3 },   // Ayer a las 23:59
    { status: 'open', opened_at: NOW - 6 * MIN },
  ];
  const today = todayStats(trades, NOW);
  assert.equal(today.n, 3);
  assert.equal(today.wins, 2);
  assert.equal(Number(today.pnl.toFixed(2)), 18.42);
  assert.equal(Number(today.r.toFixed(2)), 2.47);
  assert.deepEqual(today.series.map(v => Number(v.toFixed(2))), [0, -3.92, 11.58, 18.42]);
  assert.equal(todayStats(null, NOW).n, 0);
});

test('la salud del bot, de su cuenta en Bybit y de los datos', () => {
  const overview = { status: { trading_paused: false } };
  const stream = { running: true, connected: true, ready: true, last_message_at: NOW - 1000 };
  const suite = { recorder: { records: true, symbols: 20 } };
  let h = healthOf({ overview, stream, suite, now: NOW });
  assert.deepEqual([h.bot.state, h.bybit.state, h.data.state], ['ok', 'ok', 'ok']);
  h = healthOf({ overview: { status: { trading_paused: true } }, stream: { running: true, connected: false }, suite: { recorder: {} }, now: NOW });
  assert.deepEqual([h.bot.state, h.bybit.state, h.data.state], ['warn', 'bad', 'bad']);
  h = healthOf({ overview: null, overviewError: 'bot no disponible', stream: null, suite: null, now: NOW });
  assert.deepEqual([h.bot.state, h.bybit.state, h.data.state], ['bad', 'unknown', 'unknown']);
  assert.match(h.bot.text, /no responde/);
});

test('«Pausar» desactivado dice por qué', () => {
  assert.equal(pauseBlocker(null), 'El bot no responde');
  assert.equal(pauseBlocker({ status: {} }), 'El bot no dice si está en pausa');
  assert.equal(pauseBlocker({ status: { trading_paused: false } }), null);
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
