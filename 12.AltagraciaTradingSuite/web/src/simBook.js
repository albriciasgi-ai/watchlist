/**
 * Las órdenes simuladas de acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 3): lo mismo que botBook.js para el
 * bot de Bybit, pero del simulador de la suite (server/stock_sim.py), que llena con los trades reales que siguen al
 * reloj en diferido. Nunca va al bot ni a Alpaca.
 *
 * - Una lectura cada 2 s para toda la página mientras alguien escucha (/api/stocks/exec/state: el ejecutor de las
 *   acciones, que de fábrica es el simulador y con "stocks_executor": "bot" es el bot con Alpaca, con la misma forma).
 * - Líneas para el gráfico con la forma de positionLines.js de App 1 (simLinesFor) y acciones con confirmación
 *   (runSimAction): cerrar, cancelar, mover el SL o el TP y quitar el TP. Lo valida otra vez el servidor.
 */
import { getJson, postJson } from './api.js';
import { pnlAt, validLevel } from '@app1/components/positionLines.js';

const POLL_MS = 2000;
const PENDING_MS = 8000;

const book = { orders: [], recent: [], at: 0, error: null, clock: null, feedUntil: null, fee: 0.0002, eodBefore: 5,
  executor: 'simulador', account: null, note: null };
const pending = new Map();
const listeners = new Set();
let timer = null;

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const notify = () => {
  for (const fn of [...listeners]) fn(book);
};

async function read() {
  try {
    const d = await getJson('/api/stocks/exec/state');
    book.orders = d.orders || [];
    book.recent = d.recent || [];
    book.clock = d.clock ?? null;
    book.feedUntil = d.feed_until ?? null;
    book.fee = d.fee ?? book.fee;
    book.eodBefore = d.eod_before_min ?? book.eodBefore;
    book.error = d.error || null;
    book.executor = d.executor || 'simulador';
    book.account = d.account || null;
    book.note = d.note || null;
    book.at = Date.now();
  } catch (e) {
    book.error = e.message;
  }
  notify();
}

/** Escucha los cambios; la lectura corre mientras haya alguien escuchando. */
export function subscribeSim(fn) {
  listeners.add(fn);
  if (!timer) {
    read();
    timer = setInterval(read, POLL_MS);
  } else {
    fn(book);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export const refreshSim = () => read();
export const simBook = () => book;

/** Quién ejecuta las órdenes de acciones: { real, label, tag }. Con el bot, la cuenta de Alpaca (paper o live). */
export function execInfo() {
  if (book.executor !== 'bot') return { real: false, label: 'SIMULADO', tag: 'SIMULADA (entrenamiento, sin dinero)' };
  const mode = String(book.account?.mode || 'paper').toUpperCase();
  return { real: true, live: mode === 'LIVE', label: `ALPACA ${mode}`, tag: `en ALPACA ${mode}${mode === 'LIVE' ? ' (DINERO REAL)' : ' (papel)'}` };
}

/** Las órdenes activas (por llenarse o abiertas) de una acción. */
export const simOrdersFor = (symbol) => book.orders.filter(o => o.symbol === symbol);

/** Líneas para el gráfico de una acción (forma de positionLines.js de App 1). */
export function simLinesFor(symbol) {
  const now = Date.now();
  const lines = [];
  for (const o of book.orders) {
    if (o.symbol !== symbol) continue;
    const side = o.side === 'long' ? 'Buy' : 'Sell';
    const id = o.status === 'open' ? `simpos:${o.id}` : `simord:${o.id}`;
    const line = o.status === 'open'
      ? { kind: 'position', id, simId: o.id, symbol, side, size: o.qty, entry: Number(o.fill_price), stopLoss: num(o.stop),
          takeProfit: num(o.target), liqPrice: null, leverage: 1 }
      : { kind: 'order', id, simId: o.id, orderId: o.id, symbol, side, qty: o.qty, price: num(o.entry_req) ?? num(o.price_at_placing),
          orderType: o.type === 'limit' ? 'Limit' : o.type === 'stop' ? 'Stop' : 'Market', stopLoss: num(o.stop),
          takeProfit: num(o.target), createdAt: o.placed_at };
    const p = pending.get(id);
    if (p) {
      if (now > p.until || (p.field && line[p.field] !== p.before)) pending.delete(id);
      else line.pending = p;
    }
    if (line.kind === 'position' || line.price) lines.push(line);
  }
  return lines;
}

const money = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} USD`;
const sideText = (line) => (line.side === 'Buy' ? 'LONG' : 'SHORT');

async function send(line, pend, path, body, okText) {
  if (pend) pending.set(line.id, { until: Date.now() + PENDING_MS, ...pend });
  notify();
  try {
    await postJson(path, body);
    read();
    return { ok: true, message: okText };
  } catch (e) {
    pending.delete(line.id);
    notify();
    return { ok: false, message: e.message };
  }
}

/**
 * Acción pedida desde el gráfico o el panel: { type, line, field, price, lastPrice }. Pide confirmación y la envía.
 * Devuelve { ok, message } o null si se canceló. Vale desde la hora del reloj en diferido.
 */
export async function runSimAction(action, options = {}) {
  const { type, line, lastPrice } = action;
  if (!line?.simId) return null;
  const ask = async (text) => (options.confirm ? options.confirm(text) : window.confirm(text));
  const base = `/api/stocks/exec/${encodeURIComponent(line.simId)}`;
  const tag = execInfo().tag;
  if (type === 'close') {
    const pnl = Number.isFinite(lastPrice) ? `\n\nP&L ahora ≈ ${money(pnlAt(line, lastPrice))} (sin el costo).` : '';
    if (!await ask(`¿Cerrar a mercado el ${sideText(line)} de ${line.size} ${line.symbol}? ${tag}.\n\nSale con el siguiente trade después del reloj.${pnl}`)) return null;
    return send(line, {}, `${base}/close`, {}, `${sideText(line)} ${line.symbol} se cierra con el siguiente trade`);
  }
  if (type === 'cancel') {
    if (!await ask(`¿Cancelar la orden ${line.orderType} de ${line.side === 'Buy' ? 'compra' : 'venta'} de ${line.qty} ${line.symbol} a ${line.price}? ${tag}.`)) return null;
    return send(line, {}, `${base}/cancel`, {}, `Orden de ${line.symbol} cancelada`);
  }
  if (type === 'remove' && action.field === 'takeProfit') {
    if (!await ask(`¿Quitar el objetivo (TP) del ${sideText(line)} ${line.symbol}? El stop se mantiene. ${tag}.`)) return null;
    return send(line, { field: 'takeProfit', before: line.takeProfit }, `${base}/move`, { field: 'target', price: 0 }, `TP de ${line.symbol} quitado`);
  }
  if (type === 'move' && (action.field === 'stopLoss' || action.field === 'takeProfit') && Number.isFinite(action.price)) {
    const isSL = action.field === 'stopLoss';
    const long = line.side === 'Buy';
    const price = Math.round(action.price * 100) / 100;           // al centavo, el tick de las acciones
    if (line.kind === 'position' && !validLevel(line, action.field, price, lastPrice)) {
      return {
        ok: false,
        message: isSL ? `El stop de un ${long ? 'long' : 'short'} va ${long ? 'por debajo' : 'por encima'} del precio`
          : `El objetivo de un ${long ? 'long' : 'short'} va ${long ? 'por encima' : 'por debajo'} del precio`,
      };
    }
    const result = line.kind === 'position' ? `\n\nSi el precio llega ahí, sale con ≈ ${money(pnlAt(line, price))} (sin el costo).` : '';
    if (!await ask(`¿${isSL ? 'Mover el stop' : 'Mover el objetivo'} del ${sideText(line)} ${line.symbol} a ${price.toFixed(2)}? ${tag}.${result}`)) return null;
    return send(line, { field: action.field, before: line[action.field] }, `${base}/move`,
      { field: isSL ? 'stop' : 'target', price }, `${isSL ? 'SL' : 'TP'} de ${line.symbol} en ${price.toFixed(2)}`);
  }
  return null;
}

/** El P&L sin realizar y el «precio marca» de las posiciones simuladas, para el Journal: { 'AAPL:Buy': {...} } */
export function simLiveMap() {
  const map = {};
  if (book.executor === 'bot') return map;     // las de Alpaca no son trades de entrenamiento
  for (const o of book.orders) {
    if (o.status !== 'open') continue;
    const side = o.side === 'long' ? 'Buy' : 'Sell';
    const last = num(o.last_price);
    const dir = o.side === 'long' ? 1 : -1;
    map[`${o.symbol}:${side}`] = {
      symbol: o.symbol, side, markPrice: last, stopLoss: num(o.stop), takeProfit: num(o.target),
      unrealizedPnl: last ? dir * (last - o.fill_price) * o.qty : null,
    };
  }
  return map;
}
