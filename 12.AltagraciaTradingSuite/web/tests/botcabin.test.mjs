// La cabina del bot (src/botCabin.js): la barra del stop al objetivo, las posiciones, lo urgente primero y la
// actividad. Uso: node tests/botcabin.test.mjs
import assert from 'node:assert/strict';
import {
  ACTIVITY_WINDOWS, activityFeed, activityQuery, dailyRisk, levelPreview, originsSummary, patternWords, pendingView, positionView, sortPositions, stopBar, tradeOf, urgency
} from '../src/botCabin.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} no es ${b}`);
const MIN = 60000;
const NOW = Date.UTC(2026, 10, 29, 16, 6);

const ETH = { symbol: 'ETHUSDT', side: 'Buy', size: 0.12, entryPrice: '2431.80', markPrice: '2448.35', unrealizedPnl: '1.99', leverage: '10', stopLoss: 2398, takeProfit: 2499.4, positionIdx: 0 };
const BTC = { symbol: 'BTCUSDT', side: 'Sell', size: 0.004, entryPrice: '69412.5', markPrice: '68935.0', unrealizedPnl: '1.91', leverage: '10', stopLoss: 70180, takeProfit: 67180, positionIdx: 0 };
const SOL = { symbol: 'SOLUSDT', side: 'Buy', size: 3.5, entryPrice: '142.36', markPrice: '141.12', unrealizedPnl: '-4.34', leverage: '5', stopLoss: null, takeProfit: 148.5, positionIdx: 0, createdTime: String(NOW - 5 * MIN) };

test('la barra de un largo: el stop a la izquierda, la entrada y el precio entre medio', () => {
  const bar = stopBar({ side: 'Buy', entry: 2431.8, mark: 2448.35, sl: 2398, tp: 2499.4 });
  near(bar.entryPct, 33.33);
  near(bar.nowPct, 49.65);
  near(bar.toSl, 2.06, 0.01);
  near(bar.toTp, 2.09, 0.01);
  assert.equal(bar.winning, true);
  assert.equal(bar.near, false);
});

test('la barra de un corto también va del stop (izquierda) al objetivo (derecha)', () => {
  const bar = stopBar({ side: 'Sell', entry: 69412.5, mark: 68935, sl: 70180, tp: 67180 });
  near(bar.entryPct, 25.58);
  near(bar.nowPct, 41.5);
  near(bar.toSl, 1.81, 0.01);
  near(bar.toTp, 2.55, 0.01);
  assert.equal(bar.winning, true);
});

test('sin stop la barra sigue, y un precio pasado del stop queda en el borde', () => {
  const noStop = stopBar({ side: 'Buy', entry: 142.36, mark: 141.12, sl: null, tp: 148.5 });
  assert.equal(noStop.hasSl, false);
  near(noStop.entryPct, 50);
  assert.ok(noStop.nowPct > 35 && noStop.nowPct < 45);
  const past = stopBar({ side: 'Sell', entry: 100, mark: 103, sl: 102, tp: 95 });
  assert.equal(past.beyond, 'sl');
  assert.equal(past.nowPct, 0);
  assert.ok(past.toSl < 0);
  const close = stopBar({ side: 'Sell', entry: 69412.5, mark: 69990, sl: 70180, tp: 67180 });
  assert.equal(close.near, true);
  assert.equal(stopBar({ side: 'Buy', entry: 0 }), null);
});

test('una posición con su P&L, su % como en Bybit, su R y lo que pasaría en el stop y en el objetivo', () => {
  const trade = { status: 'open', symbol: 'BTCUSDT', side: 'Sell', initial_stop_loss: 70180, opened_at: NOW - 14 * MIN, origin: 'MANUAL', source: 'MANUAL_TRADE' };
  const v = positionView(BTC, trade);
  near(v.roi, 6.88, 0.01);
  near(v.r, 0.62, 0.01);
  near(v.atSl, -3.07, 0.01);
  near(v.atTp, 8.93, 0.01);
  assert.equal(v.base, 'BTC');
  assert.equal(v.openedAt, NOW - 14 * MIN);
  assert.equal(v.origin.origin, 'MANUAL');
  const eth = positionView(ETH, null);
  near(eth.r, 0.49, 0.01);           // Sin journal: el R con el SL actual
  near(eth.atTp, 8.11, 0.01);
  const sol = positionView(SOL, null);
  assert.equal(sol.noStop, true);
  assert.equal(sol.r, null);
  assert.equal(sol.openedAt, NOW - 5 * MIN);  // Sin journal: la hora de Bybit
});

test('lo urgente primero: sin stop, cerca del stop, y después la que más pierde', () => {
  const views = [positionView(ETH), positionView(BTC), positionView(SOL)];
  assert.deepEqual(sortPositions(views).map(v => v.symbol), ['SOLUSDT', 'BTCUSDT', 'ETHUSDT']);
  assert.deepEqual(sortPositions(views, 'symbol').map(v => v.symbol), ['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);
  assert.deepEqual(sortPositions(views, 'pnl').map(v => v.symbol), ['ETHUSDT', 'BTCUSDT', 'SOLUSDT']);
  assert.equal(urgency(views[2]), 3);
  assert.equal(tradeOf([{ status: 'closed', symbol: 'ETHUSDT', side: 'Buy' }, { status: 'open', symbol: 'ETHUSDT', side: 'Buy', trade_id: 'x' }], ETH).trade_id, 'x');
});

test('una orden pendiente: su origen del historial y a cuánto está el precio', () => {
  const o = { orderId: 'f00d-xrp-1', symbol: 'XRPUSDT', side: 'Buy', orderType: 'Limit', price: 0.962, qty: 40, leavesQty: 40, stopLoss: 0.941, takeProfit: 1.005, createdTime: String(NOW - 54 * MIN) };
  const v = pendingView(o, [{ order_id: 'f00d-xrp-1', origin: 'MANUAL', source: 'MANUAL_TRADE' }], 0.9756);
  assert.equal(v.label, 'LIMIT COMPRA');
  near(v.distPct, 1.39, 0.01);
  assert.equal(v.origin.origin, 'MANUAL');
  assert.equal(pendingView(o, [], null).distPct, null);
});

test('la actividad: avisos, órdenes, cierres y alertas, de lo más nuevo a lo más viejo', () => {
  const feed = activityFeed({
    now: NOW,
    critical: [{ type: 'POSITION_WITHOUT_SL', symbol: 'SOLUSDT', message: 'sin stop loss', timestamp: (NOW - MIN) / 1000 }],
    orders: [
      { timestamp: new Date(NOW - 6 * MIN).toISOString(), symbol: 'ETHUSDT', side: 'Buy', origin: 'CENTRAL', source: 'CENTRAL', pattern: 'Rechazo VAL 15m v3', quantity_coin: 0.12, entry_price: 2431.8, status: 'success', order_type: 'Market' },
      { timestamp: new Date(NOW - 54 * MIN).toISOString(), symbol: 'XRPUSDT', side: 'Buy', origin: 'MANUAL', source: 'MANUAL_TRADE', quantity_coin: 40, entry_price: 0.962, stop_loss: 0.941, take_profit: 1.005, status: 'success', order_type: 'Limit' },
      { timestamp: new Date(NOW - 320 * MIN).toISOString(), symbol: 'LINKUSDT', side: 'Buy', origin: 'CENTRAL', status: 'failed', error: 'ya hay una orden' },
    ],
    trades: [{ status: 'closed', trade_id: 't1', symbol: 'ARBUSDT', side: 'Buy', closed_at: NOW - 35 * MIN, pnl: 6.84, r: 1.42, duration_min: 72, exit: 0.3352, entry: 0.319, take_profit: 0.3352, initial_stop_loss: 0.3078 }],
    alerts: [
      { timestamp: new Date(NOW - 8 * MIN).toISOString(), result: 'BLOCKED_ORIGIN:ORDERFLOW', source: 'SWING_DETECTOR', origin: 'ORDERFLOW', symbol: 'BTCUSDT', side: 'Sell', pattern: 'SWING_HIGH (SHORT)', price: '68990.0' },
      { timestamp: new Date(NOW - 6 * MIN).toISOString(), result: 'SUCCESS', origin: 'CENTRAL', symbol: 'ETHUSDT', pattern: 'Rechazo VAL 15m v3', price: '2431.80' },
    ],
  });
  assert.equal(feed[0].kind, 'aviso');
  assert.equal(feed[0].title, 'SOLUSDT sin stop');
  assert.ok(feed.every((x, i) => i === 0 || feed[i - 1].at >= x.at));
  assert.equal(feed.find(x => x.icon === 'bolt').title, 'Semiautomática · ETHUSDT largo');
  assert.equal(feed.find(x => x.icon === 'target').title, 'Limit colocada · XRPUSDT compra');
  assert.equal(feed.find(x => x.kind === 'cierre').title, 'Cierre por TP · ARBUSDT largo');
  assert.equal(feed.find(x => x.kind === 'cierre').detail, '+6.84 USDT · +1.42 R · 1 h 12 min');
  const blocked = feed.find(x => x.kind === 'alerta' && !x.dup);
  assert.equal(blocked.title, 'Alerta bloqueada · Order Flow');
  assert.equal(blocked.detail, 'BTCUSDT · Swing bajista · el origen Order Flow no está permitido');
  assert.equal(feed.filter(x => x.dup).length, 1);
  // La orden rechazada de hace 320 minutos queda fuera de las 4 horas
  assert.equal(feed.some(x => x.symbol === 'LINKUSDT'), false);
  assert.equal(activityFeed({ orders: [{ timestamp: new Date(NOW - 320 * MIN).toISOString(), symbol: 'LINKUSDT', side: 'Buy', origin: 'CENTRAL', status: 'failed', error: 'ya hay una orden' }], now: NOW, hours: 24 })[0].title, 'Orden rechazada · LINKUSDT largo');
});

test('los orígenes que acepta el bot y lo que se bloqueó de cada uno', () => {
  const list = originsSummary({ WATCHLIST: true, CENTRAL: true }, [{ result: 'BLOCKED_ORIGIN:ORDERFLOW' }, { result: 'BLOCKED_ORIGIN:ORDERFLOW' }, { result: 'SUCCESS' }]);
  assert.deepEqual(list.map(o => [o.id, o.on, o.blocked]), [['WATCHLIST', true, 0], ['CENTRAL', true, 0], ['ANALIZADOR', false, 0], ['ORDERFLOW', false, 2]]);
  assert.equal(patternWords('SWING_LOW (LONG)'), 'Swing alcista');
});

test('el riesgo del día y lo que pasaría en un precio nuevo', () => {
  const risk = dailyRisk({ daily_risk_used: 23.43, daily_risk_limit: 30, daily_risk_trades: 5 });
  near(risk.share, 0.781, 0.001);
  near(risk.left, 6.57, 0.001);
  assert.equal(dailyRisk({ daily_risk_used: 5, daily_risk_limit: 0 }).share, null);
  const v = positionView(BTC);
  assert.equal(levelPreview(v, 'stopLoss', 70180), 'Si el precio llega ahí: −3.07 USDT (sin comisiones) · a 1.81% del precio ahora');
  assert.equal(levelPreview(v, 'stopLoss', 'x'), null);
});

test('la actividad, de 4 horas a 6 meses y todo el historial: lo que se pide al servidor', () => {
  assert.deepEqual(ACTIVITY_WINDOWS.map(([h]) => h), [4, 24, 168, 360, 720, 2160, 4320, 0]);
  assert.deepEqual(activityQuery(4), { alerts: '/api/bot/alerts?minutes=240', orders: '/api/bot/orders/history?days=1', journal: '/api/bot/journal?days=1', every: 30000 });
  assert.deepEqual(activityQuery(168), { alerts: '/api/bot/alerts?minutes=10080', orders: '/api/bot/orders/history?days=7', journal: '/api/bot/journal?days=7', every: 30000 });
  assert.deepEqual(activityQuery(4320), { alerts: '/api/bot/alerts?minutes=259200', orders: '/api/bot/orders/history?days=180', journal: '/api/bot/journal?days=180', every: 120000 });
  assert.deepEqual(activityQuery(0), { alerts: '/api/bot/alerts?minutes=0', orders: '/api/bot/orders/history?days=0', journal: '/api/bot/journal?days=3650', every: 120000 });
  // Todo el historial: también lo de hace un año
  const old = activityFeed({ orders: [{ timestamp: new Date(NOW - 400 * 86400000).toISOString(), symbol: 'BTCUSDT', side: 'Buy', status: 'success', order_type: 'Market' }], now: NOW, hours: 0 });
  assert.equal(old.length, 1);
  assert.equal(activityFeed({ orders: [{ timestamp: new Date(NOW - 400 * 86400000).toISOString(), symbol: 'BTCUSDT', side: 'Buy', status: 'success' }], now: NOW, hours: 4320 }).length, 0);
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
