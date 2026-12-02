// El foco del gráfico con varias estrategias (28/11/2026, etapa 3). El gráfico muestra completa solo la cuenta en foco
// (sus filas, sus trades, sus resaltados) y, bajo las velas, una tira con una línea por estrategia armada: dónde dio
// señal y cuándo estuvo en posición. Así se ve cuándo coinciden sin llenar el gráfico. Lógica pura
import { accountOf } from './accounts.js';

// Un color por estrategia armada, en el orden en que se armó (rgb, como los tonos de las filas de la cocina)
export const STRIP_TONES = ['33, 150, 243', '255, 152, 0', '156, 39, 176', '0, 150, 136'];

/** El inicio de la vela de ese marco que contiene la hora */
const floorTo = (time, tfMs) => Math.floor(time / tfMs) * tfMs;

/** Los tramos en posición de una cuenta: [desde, hasta] de cada orden ejecutada (hasta ahora si sigue abierta) */
export function positionSpans(orders, account, now) {
  return (orders || [])
    .filter(order => accountOf(order) === account && Number.isFinite(order.executedAt) && order.status !== 'cancelled')
    .map(order => [order.executedAt, Number.isFinite(order.exitTime) ? Math.min(order.exitTime, Number.isFinite(now) ? now : Infinity) : now])   // Nada después de la hora simulada
    .filter(([from, to]) => Number.isFinite(to) && to >= from && (!Number.isFinite(now) || from <= now));
}

/**
 * Una línea de la tira: { label, tone, tf, items } con [inicio de vela, estado]: 1 donde dio señal, 2 donde estuvo en
 * posición. signals: horas de las velas con señal, ya cerradas
 */
export function stripRow({ label, tone, tfMs, signals = [], spans = [] }) {
  const items = new Map();
  for (const [from, to] of spans) {
    for (let t = floorTo(from, tfMs); t <= to; t += tfMs) if (!items.has(t)) items.set(t, 2);
  }
  for (const time of signals) if (Number.isFinite(time)) items.set(floorTo(time, tfMs), 1);
  return { label, tone, tf: tfMs, items: [...items.entries()].sort((a, b) => a[0] - b[0]) };
}

/**
 * Las franjas del foco más la tira, debajo: las filas de la tira van al final, y todo lo que se ubica por el número de
 * filas (las señales, la vela elegida) se mueve con ellas
 */
export function withStrip(bands, strip) {
  const own = (bands || []).filter(band => band.kind === 'ticks');
  const total = own.length + strip.length;
  if (!strip.length) return bands || [];
  const moved = (bands || []).map(band => (Number.isFinite(band.rows) ? { ...band, rows: total } : band));
  const rows = strip.map((row, index) => ({ kind: 'ticks', tf: row.tf, rows: total, row: own.length + index, label: row.label, tone: row.tone, items: row.items }));
  return [...moved, ...rows];
}

/** Las cajas TP/SL dibujadas de las órdenes que no son de la cuenta en foco: se ocultan mientras dure el foco */
export function hiddenBoxIds(orders, account) {
  return new Set((orders || []).filter(order => order.tpslBoxId && accountOf(order) !== account).map(order => order.tpslBoxId));
}

/**
 * Las líneas y las cajas de los trades que manda la principal, con el foco en una cuenta (el 2.º gráfico de una
 * estrategia, 02/12): con más de una cuenta, solo las de esa, como en el gráfico principal. Sin foco, o con una sola
 * cuenta, todas. Cada una trae `account` (la principal la pone); sin ella es «Manual»
 */
export function focusTrades(trades, boxes, account) {
  const lines = trades || [];
  const shapes = boxes || [];
  if (!account) return { trades: lines, boxes: shapes };
  const accounts = new Set([...lines, ...shapes].map(accountOf));
  if (accounts.size <= 1) return { trades: lines, boxes: shapes };
  const mine = (item) => accountOf(item) === account;
  return { trades: lines.filter(mine), boxes: shapes.filter(mine) };
}

/** Las mismas líneas o cajas, cada una con la cuenta de su orden: para el 2.º gráfico (02/12) */
export const withAccounts = (orders, make) => (orders || []).flatMap(order => make([order]).map(item => ({ ...item, account: accountOf(order) })));
