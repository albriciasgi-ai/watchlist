// Cuentas de la simulación manual (28/11/2026): una por estrategia y «Manual». Uso: node tests/accounts.test.mjs
import assert from 'node:assert/strict';

const log = console.log;
console.log = () => {};
console.warn = () => {};

const { default: OrderManager } = await import('../src/components/backtesting/OrderManager.js');
const accounts = await import('../src/components/backtesting/accounts.js');
const { compareAccounts, tradeR } = accounts;
const { MANUAL, accountBook, accountBusy, accountForTag, accountOf, accountSummary, accountView, listAccounts, strategyAccount } = accounts;

const tests = [];
const test = (name, run) => tests.push([name, run]);
const T = Date.UTC(2026, 0, 5, 12);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg || ''} ${a} contra ${b}`);
const pnlOf = (list) => list.reduce((sum, o) => sum + o.pnl, 0);

// Una orden a mercado que se cierra con ese resultado (largo de 1 unidad desde 100)
function trade(manager, exit, account = null, tag = null) {
  const order = manager.createOrder({ type: 'market', side: 'long', quantity: 1, entryPrice: 100, currentPrice: 100, currentTime: T, stopLoss: 90, takeProfit: 130 });
  if (account) order.account = account;
  if (tag) order.kitchen = tag;
  if (exit !== null) manager.closeOrder(order.id, exit, T + 60000, 'manual');
  return order;
}

test('sin cuentas todo es «Manual» y su vista da lo mismo que el gestor', () => {
  const manager = new OrderManager(10000);
  trade(manager, 110);
  trade(manager, 95);
  trade(manager, null);
  const view = accountView(manager, MANUAL);
  assert.deepEqual(view.getMetrics(), manager.getMetrics());
  near(view.getBalance().current, manager.getBalance().current);
  near(view.getBalance().total, manager.getBalance().total);
  assert.equal(view.getClosedOrders().length, 2);
  assert.equal(view.getOpenOrders().length, 1);
  assert.deepEqual(listAccounts(manager.orders).map(a => a.id), [MANUAL]);
});

test('cada cuenta ve solo lo suyo, con el mismo saldo de inicio', () => {
  const manager = new OrderManager(10000);
  const a = strategyAccount('k_a');
  trade(manager, 110);                                   // Manual: +10
  trade(manager, 120, a, { id: 'k_a', name: 'Prueba A' }); // A: +20
  trade(manager, 95, a, { id: 'k_a', name: 'Prueba A' });  // A: −5
  const manual = accountBook(manager, MANUAL);
  const book = accountBook(manager, a);
  assert.equal(manual.closedOrders.length, 1);
  assert.equal(book.closedOrders.length, 2);
  near(manual.getBalance().current, 10000 + pnlOf(manual.closedOrders));
  near(book.getBalance().current, 10000 + pnlOf(book.closedOrders));
  assert.ok(book.getBalance().current > 10014 && manual.getBalance().current > 10009, 'con comisiones, cerca de +15 y +10');
  assert.equal(book.getBalance().initial, 10000);
  assert.equal(book.getMetrics().winningTrades, 1);
  // Lo de las dos cuentas suma lo del gestor
  near(manual.realizedPnL + book.realizedPnL, manager.realizedPnL);
  assert.deepEqual(listAccounts(manager.orders).map(x => [x.id, x.name]), [[MANUAL, 'Manual'], [a, 'Prueba A']]);
});

test('la vista cierra en el gestor de verdad, y lee de nuevo en cada llamada', () => {
  const manager = new OrderManager(10000);
  const a = strategyAccount('k_a');
  const order = trade(manager, null, a);
  const view = accountView(manager, a);
  assert.equal(view.getOpenOrders().length, 1);
  view.closeOrder(order.id, 110, T + 60000, 'manual');
  assert.equal(manager.getClosedOrders().length, 1);
  assert.equal(view.getClosedOrders().length, 1);
  near(view.getBalance().current, 10000 + order.pnl);
  assert.equal(accountView(manager, MANUAL).getClosedOrders().length, 0);
});

test('una posición a la vez, por cuenta: lo de «Manual» no frena a una estrategia', () => {
  const manager = new OrderManager(10000);
  const a = strategyAccount('k_a');
  trade(manager, null);   // Manual abierta
  assert.equal(accountBusy(manager, MANUAL), true);
  assert.equal(accountBusy(manager, a), false);
  trade(manager, null, a);
  assert.equal(accountBusy(manager, a), true);
  assert.equal(accountBusy(manager, strategyAccount('k_b')), false);
});

test('la cuenta de la cocina sale de la marca de la orden; sin guardar, la del borrador', () => {
  assert.equal(accountForTag({ id: 'k_a', name: 'A' }), 'k:k_a');
  assert.equal(accountForTag({ id: null, name: 'sin guardar' }), 'k:borrador');
  assert.equal(accountOf({}), MANUAL);
  assert.equal(accountOf({ account: 'k:k_a' }), 'k:k_a');
});

test('la estrategia abierta tiene su cuenta aunque no tenga órdenes; la sesión de antes, todo «Manual»', () => {
  const list = listAccounts([], { id: 'k:k_b', name: 'Prueba B' });
  assert.deepEqual(list.map(x => x.name), ['Manual', 'Prueba B']);
  // Lo exportado lleva la cuenta en cada orden, y al importarlo vuelve igual
  const manager = new OrderManager(10000);
  trade(manager, 120, 'k:k_a', { id: 'k_a', name: 'Prueba A' });
  const again = new OrderManager(10000);
  again.importFromJSON(JSON.parse(JSON.stringify(manager.exportToJSON())));
  assert.equal(accountSummary(again, 'k:k_a').trades, 1);
  assert.equal(accountSummary(again, MANUAL).trades, 0);
  // Una orden guardada sin cuenta es «Manual»
  const old = JSON.parse(JSON.stringify(manager.exportToJSON()));
  delete old.orders[0].account;
  const before = new OrderManager(10000);
  before.importFromJSON(old);
  assert.equal(accountSummary(before, MANUAL).trades, 1);
});

test('el resumen: trades, P&L, acierto y abiertas', () => {
  const manager = new OrderManager(10000);
  const a = 'k:k_a';
  trade(manager, 110, a);
  trade(manager, 90, a);
  trade(manager, null, a);
  const summary = accountSummary(manager, a);
  assert.equal(summary.trades, 2);
  near(summary.pnl, pnlOf(accountBook(manager, a).closedOrders));
  assert.equal(summary.winRate, 50);
  assert.equal(summary.open, 1);
  assert.equal(accountSummary(manager, MANUAL).winRate, null);
});

test('comparar: una fila por cuenta, con su R por trade, su peor racha, su curva y las señales de su corredor', () => {
  const manager = new OrderManager(10000);
  const a = 'k:k_a';
  trade(manager, 110);            // Manual: gana
  trade(manager, 95, a);          // A: pierde
  trade(manager, 95, a);          // A: pierde
  trade(manager, 120, a);         // A: gana
  const rows = compareAccounts(manager, listAccounts(manager.orders), { [a]: { signals: 5, busy: 2 } });
  assert.deepEqual(rows.map(row => row.id), [MANUAL, a]);
  const [manual, mine] = rows;
  assert.equal(manual.trades, 1);
  assert.equal(mine.trades, 3);
  assert.equal(mine.worstStreak, 2);
  assert.equal(Math.round(mine.winRate), 33);
  // El R de cada trade: su resultado sobre lo que arriesgaba hasta el stop (100 → 90, 1 unidad: 10)
  const book = accountBook(manager, a);
  near(mine.avgR, book.closedOrders.map(tradeR).reduce((s, r) => s + r, 0) / 3);
  assert.ok(Math.abs(tradeR(book.closedOrders[2]) - 2) < 0.05, 'ganar 20 con 10 de riesgo es cerca de +2 R');
  assert.equal(mine.curve.length, 3);
  near(mine.curve[2][1], mine.pnl);
  assert.equal(mine.signals, 5);
  assert.equal(mine.busy, 2);
  assert.equal(manual.signals, undefined, 'la cuenta Manual no tiene corredor');
});

test('una orden sin stop no tiene R', () => {
  assert.equal(tradeR({ entryPrice: 100, quantity: 1, pnl: 5 }), null);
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
