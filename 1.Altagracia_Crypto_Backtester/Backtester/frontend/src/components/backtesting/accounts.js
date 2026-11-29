// Cuentas de la simulación manual (28/11/2026, etapa 1 de «varias estrategias en una sola reproducción»).
// Hay un solo OrderManager, como siempre: el reloj, el precio y las órdenes no cambian. Cada orden dice de qué cuenta
// es (`order.account`): las de la cocina, la de su estrategia; las del panel de trading, «Manual». Métricas, historial
// y dashboard reciben la vista de una cuenta (`accountView`), que se comporta como un OrderManager con solo sus órdenes
// y el mismo saldo de inicio. Una sesión guardada antes no trae cuentas: todo es «Manual».
import OrderManager from './OrderManager.js';

export const MANUAL = 'manual';
const DRAFT = 'k:borrador';

/** La cuenta de una orden: la de su estrategia o «Manual» */
export const accountOf = (order) => (typeof order?.account === 'string' && order.account ? order.account : MANUAL);

/** La cuenta de una estrategia de la cocina: por su id (todas sus versiones juntas), o la del borrador sin guardar */
export const strategyAccount = (strategyId) => (strategyId ? `k:${strategyId}` : DRAFT);

/** La cuenta en que entra una orden que abre la cocina, por la marca que ya lleva (`kitchenTag`) */
export const accountForTag = (tag) => strategyAccount(tag?.id || null);

/**
 * Las cuentas que hay: «Manual» primero y después las de las estrategias, en el orden de su primera orden. extra suma
 * una cuenta todavía sin órdenes (la de la estrategia abierta en la cocina): { id, name }
 */
export function listAccounts(orders = [], extra = null) {
  const list = [{ id: MANUAL, name: 'Manual' }];
  const seen = new Set([MANUAL]);
  const add = (id, name) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    list.push({ id, name: name || 'Estrategia' });
  };
  for (const order of orders) {
    const id = accountOf(order);
    if (id === MANUAL) continue;
    add(id, id === DRAFT ? 'Borrador de la cocina' : order.kitchen?.name);
  }
  // extra: una cuenta o varias (la estrategia abierta en la cocina y las armadas, aunque todavía no tengan órdenes)
  for (const item of Array.isArray(extra) ? extra : [extra]) if (item?.id) add(item.id, item.name);
  return list;
}

/**
 * La cuenta como un OrderManager aparte, en este momento: sus órdenes, el mismo saldo de inicio y su saldo con solo lo
 * suyo. Comparte los objetos de las órdenes con el gestor: no copia nada
 */
export function accountBook(manager, id) {
  const book = Object.create(OrderManager.prototype);
  const mine = (list) => (list || []).filter(order => accountOf(order) === id);
  book.orders = mine(manager?.orders);
  book.openOrders = mine(manager?.openOrders);
  book.closedOrders = mine(manager?.closedOrders);
  book.pendingOrders = mine(manager?.pendingOrders);
  book.initialBalance = manager?.initialBalance ?? 10000;
  book.realizedPnL = book.closedOrders.reduce((sum, order) => sum + (Number(order.pnl) || 0), 0);
  book.unrealizedPnL = book.openOrders.reduce((sum, order) => sum + (Number(order.currentPnl) || 0), 0);
  book.currentBalance = book.initialBalance + book.realizedPnL;
  book.eventListeners = {};
  return book;
}

/**
 * Lo que reciben métricas, historial y dashboard: cada lectura sale de la cuenta en ese momento; cerrar, cancelar y
 * escuchar eventos van al gestor de verdad. «Manual» con todo «Manual» da lo mismo que el gestor sin cuentas
 */
export function accountView(manager, id) {
  const book = () => accountBook(manager, id);
  return {
    accountId: id,
    get orders() { return book().orders; },
    get initialBalance() { return manager?.initialBalance ?? 10000; },
    getAllOrders: () => book().getAllOrders(),
    getOpenOrders: () => book().getOpenOrders(),
    getClosedOrders: () => book().getClosedOrders(),
    getPendingOrders: () => book().getPendingOrders(),
    getBalance: () => book().getBalance(),
    getMetrics: () => book().getMetrics(),
    calculateMaxGrowth: () => book().calculateMaxGrowth(),
    exportToJSON: () => book().exportToJSON(),
    closeOrder: (...args) => manager.closeOrder(...args),
    cancelPendingOrder: (...args) => manager.cancelPendingOrder(...args),
    calculatePnL: (...args) => manager.calculatePnL(...args),
    on: (...args) => manager.on(...args),
    off: (...args) => manager.off(...args)
  };
}

/** Una posición a la vez, por cuenta: la cocina no espera a que cierre la orden de otra cuenta */
export const accountBusy = (manager, id) => {
  if (!manager) return true;
  const book = accountBook(manager, id);
  return book.openOrders.length + book.pendingOrders.length > 0;
};

/** El resumen de una cuenta para su botón: trades cerrados, P&L, acierto y abiertas */
export function accountSummary(manager, id) {
  const book = accountBook(manager, id);
  const closed = book.closedOrders;
  const wins = closed.filter(order => order.pnl > 0).length;
  return {
    trades: closed.length,
    pnl: book.realizedPnL,
    winRate: closed.length ? (wins / closed.length) * 100 : null,
    open: book.openOrders.length + book.pendingOrders.length
  };
}
