// La cabina del bot (29/11/2026): cada posición con su barra del stop al objetivo y lo urgente primero, las órdenes
// pendientes y la actividad (órdenes, cierres, alertas y avisos) en una sola lista con palabras. Sin React, para
// probarlo con node (tests/botcabin.test.mjs).
import { closeReason } from './journalStats.js';
import { alertResult, durationText, fixed, num, originInfo, priceText, rText, sideSign, sideWord, signed, toMs } from './ux.js';

export const baseOf = (symbol) => String(symbol || '').replace(/USDT$/, '');
const positive = (v) => (num(v) > 0 ? num(v) : null);

/** El trade abierto del journal de una posición (misma moneda y lado): su origen, su SL inicial y su hora */
export const tradeOf = (trades, p) => (trades || []).find(t => t.status === 'open' && t.symbol === p.symbol && t.side === p.side) || null;

/**
 * La barra del stop al objetivo: el stop siempre a la izquierda y el objetivo a la derecha, en largos y en cortos.
 * Posiciones en % del ancho: entryPct (la raya), nowPct (el punto), y cuánto le falta al precio para tocar cada uno
 * (toSl, toTp, en % del precio; negativo: ya lo pasó). near: el precio ya recorrió tres cuartos del camino al stop
 */
export function stopBar({ side, entry, mark, sl, tp }) {
  const dir = sideSign(side) || 1;
  const e = positive(entry);
  if (!e) return null;
  const m = positive(mark) || e;
  const s = positive(sl);
  const t = positive(tp);
  const q = (price) => dir * price;
  let lo = s !== null ? Math.min(q(s), q(e)) : null;
  let hi = t !== null ? Math.max(q(t), q(e)) : null;
  const fallback = e * 0.02;
  if (lo === null && hi === null) {
    lo = q(e) - fallback;
    hi = q(e) + fallback;
  } else if (lo === null) {
    lo = q(e) - Math.max(hi - q(e), fallback * 0.25);
  } else if (hi === null) {
    hi = q(e) + Math.max(2 * (q(e) - lo), fallback * 0.5);
  }
  const width = hi - lo || 1;
  const at = (price) => ((q(price) - lo) / width) * 100;
  const clamp = (v) => Math.max(0, Math.min(100, v));
  const raw = at(m);
  const toSl = s !== null ? (dir * (m - s) / m) * 100 : null;
  const toTp = t !== null ? (dir * (t - m) / m) * 100 : null;
  const room = s !== null ? Math.abs(e - s) / m * 100 : null;
  return {
    hasSl: s !== null,
    hasTp: t !== null,
    entryPct: clamp(at(e)),
    nowPct: clamp(raw),
    beyond: raw < 0 ? 'sl' : raw > 100 ? 'tp' : null,
    toSl,
    toTp,
    winning: dir * (m - e) >= 0,
    near: toSl !== null && toSl < (room ? Math.max(0.15, room * 0.25) : 0.3),
  };
}

/** Una posición de Bybit lista para mostrar, con lo que dice el journal de ella */
export function positionView(p, trade = null) {
  const dir = sideSign(p.side) || 1;
  const size = num(p.size) || 0;
  const entry = positive(p.entryPrice);
  const mark = positive(p.markPrice);
  const sl = positive(p.stopLoss);
  const tp = positive(p.takeProfit);
  const lev = positive(p.leverage);
  const pnl = num(p.unrealizedPnl ?? p.unrealisedPnl) ?? (entry && mark ? (mark - entry) * size * dir : 0);
  const margin = entry && lev ? (size * entry) / lev : null;
  const riskStop = positive(trade?.initial_stop_loss) ?? sl;
  const risk = riskStop && entry ? Math.abs(entry - riskStop) * size : null;
  const opened = trade?.opened_at && !trade.pre_existing ? trade.opened_at : toMs(p.createdTime);
  return {
    key: `${p.symbol}:${p.side}:${p.positionIdx ?? 0}`,
    symbol: p.symbol,
    base: baseOf(p.symbol),
    side: p.side,
    size,
    entry,
    mark,
    sl,
    tp,
    lev,
    liq: positive(p.liqPrice),
    pnl,
    roi: margin ? (pnl / margin) * 100 : null,
    r: risk ? pnl / risk : null,
    atSl: sl && entry ? (sl - entry) * size * dir : null,
    atTp: tp && entry ? (tp - entry) * size * dir : null,
    openedAt: opened,
    origin: trade ? { origin: trade.origin, source: trade.source, pattern: trade.pattern } : null,
    tradeId: trade?.trade_id || null,
    bar: stopBar({ side: p.side, entry, mark, sl, tp }),
    noStop: !sl,
  };
}

/** Cuán urgente es mirarla: 3 sin stop o con el precio pasado del stop, 2 cerca del stop, 0 las demás */
export const urgency = (v) => (v.noStop || v.bar?.beyond === 'sl' ? 3 : v.bar?.near ? 2 : 0);

/** Lo urgente primero (y la que más pierde), por moneda o por P&L */
export function sortPositions(list, mode = 'urgent') {
  const items = [...(list || [])];
  if (mode === 'symbol') return items.sort((a, b) => a.symbol.localeCompare(b.symbol) || a.side.localeCompare(b.side));
  if (mode === 'pnl') return items.sort((a, b) => b.pnl - a.pnl);
  return items.sort((a, b) => urgency(b) - urgency(a) || a.pnl - b.pnl || a.symbol.localeCompare(b.symbol));
}

/** El orden que abrió una orden pendiente, en el historial del bot (por su número en Bybit) */
const historyOf = (history, o) => (history || []).find(h => (o.orderId && h.order_id === o.orderId) || (o.orderLinkId && h.order_link_id === o.orderLinkId)) || null;

/** Una orden de entrada pendiente lista para mostrar. last: el último precio de su moneda (o null) */
export function pendingView(o, history = [], last = null) {
  const price = positive(o.price) ?? positive(o.triggerPrice);
  const h = historyOf(history, o);
  const type = String(o.orderType || 'orden');
  return {
    key: o.orderId,
    orderId: o.orderId,
    symbol: o.symbol,
    base: baseOf(o.symbol),
    side: o.side,
    label: `${type === 'Limit' ? 'LIMIT' : type.toUpperCase()} ${o.side === 'Buy' ? 'COMPRA' : 'VENTA'}`,
    qty: positive(o.leavesQty) ?? positive(o.qty),
    price,
    sl: positive(o.stopLoss),
    tp: positive(o.takeProfit),
    createdAt: toMs(o.createdTime),
    origin: h ? { origin: h.origin, source: h.source, pattern: h.pattern } : null,
    distPct: price && positive(last) ? (Math.abs(price - last) / last) * 100 : null,
  };
}

// ---------- Actividad ----------

export const CRITICAL_TITLES = {
  POSITION_WITHOUT_SL: 'sin stop',
  SL_FAILED: 'el stop no se pudo poner',
  SL_FAILED_CLOSED: 'cerrada: el stop no se pudo poner',
  TP_SKIPPED: 'sin objetivo: el TP no se puso',
  ORDER_UNKNOWN: 'orden sin confirmar: revisa Bybit antes de reintentar',
  PARTIAL_EXECUTION: 'ejecución parcial',
};

/** Un patrón de alerta en palabras: SWING_HIGH (SHORT) → «Swing bajista» */
export function patternWords(pattern) {
  const p = String(pattern || '');
  if (/^SWING_HIGH/.test(p)) return 'Swing bajista';
  if (/^SWING_LOW/.test(p)) return 'Swing alcista';
  if (p === 'MANUAL') return 'a mano';
  return p;
}

const CLOSE_WORDS = { take_profit: 'por TP', stop_loss: 'por SL', Liquidación: 'por liquidación', manual: 'a mano' };
const sideLower = (side) => sideWord(side).toLowerCase();

/**
 * La actividad del bot en una sola lista, de lo más nuevo a lo más viejo: avisos críticos, órdenes del historial,
 * cierres del journal y alertas. hours: la ventana (null: todo). Cada elemento: { key, kind: 'aviso'|'orden'|'cierre'|
 * 'alerta', icon, tone, title, detail, at, symbol, dup (una alerta ejecutada: ya está su orden) }
 */
/**
 * Las ventanas de la pestaña «Actividad» (29/11, pedido del usuario: 7 días era muy poco; hasta 6 meses y todo el
 * historial). En horas; 0 es todo
 */
export const ACTIVITY_WINDOWS = [[4, 'Últimas 4 horas'], [24, 'Últimas 24 horas'], [168, 'Últimos 7 días'], [360, 'Últimos 15 días'],
  [720, 'Último mes'], [2160, 'Últimos 3 meses'], [4320, 'Últimos 6 meses'], [0, 'Todo el historial']];

/**
 * Lo que la «Actividad» pide al servidor para una ventana de `hours` horas (0: todo): las alertas, las órdenes y los
 * cierres del journal, y cada cuánto se vuelve a leer. Las ventanas de más de 7 días se leen cada 2 minutos: traen miles
 * de alertas
 */
export function activityQuery(hours) {
  const all = !(hours > 0);
  const days = all ? 0 : Math.max(1, Math.ceil(hours / 24));
  return {
    alerts: `/api/bot/alerts?minutes=${all ? 0 : Math.round(hours * 60)}`,
    orders: `/api/bot/orders/history?days=${days}`,
    journal: `/api/bot/journal?days=${all ? 3650 : days}`,
    every: all || hours > 168 ? 120000 : 30000,
  };
}

export function activityFeed({ orders = [], alerts = [], critical = [], trades = [], now = Date.now(), hours = 4, ticks = {} }) {
  const since = hours ? now - hours * 3600000 : -Infinity;
  const items = [];
  const price = (symbol, v) => priceText(v, ticks[symbol]);
  for (const a of critical || []) {
    const at = toMs(a.timestamp ?? a.time);
    if (!at || at < since) continue;
    items.push({
      key: `c:${a.type}:${a.symbol}:${at}`, kind: 'aviso', icon: 'warn', tone: 'down', at, symbol: a.symbol,
      title: `${a.symbol || 'Bot'} ${CRITICAL_TITLES[a.type] || String(a.type || 'aviso').toLowerCase().replace(/_/g, ' ')}`,
      detail: a.message || '',
    });
  }
  for (const o of orders || []) {
    const at = toMs(o.timestamp);
    if (!at || at < since) continue;
    const origin = originInfo(o.origin, o.source, o.pattern);
    const qty = o.quantity_coin ?? '—';
    const levels = `SL ${num(o.stop_loss) ? price(o.symbol, o.stop_loss) : 'sin SL'} · TP ${num(o.take_profit) ? price(o.symbol, o.take_profit) : '—'}`;
    const base = { key: `o:${o.order_id || ''}:${o.symbol}:${at}`, kind: 'orden', at, symbol: o.symbol };
    if (o.status && o.status !== 'success') {
      const unknown = o.status === 'unknown';
      items.push({
        ...base, icon: unknown ? 'warn' : 'x', tone: unknown ? 'warn' : 'down',
        title: `${unknown ? 'Orden sin confirmar' : 'Orden rechazada'} · ${o.symbol} ${sideLower(o.side)}`,
        detail: `${origin.label}${o.error ? ` · ${o.error}` : ''}`,
      });
    } else if (String(o.origin).toUpperCase() === 'CENTRAL') {
      items.push({
        ...base, icon: 'bolt', tone: 'zone', title: `Semiautomática · ${o.symbol} ${sideLower(o.side)}`,
        detail: `${o.pattern || 'estrategia'} · ${qty} a mercado en ${price(o.symbol, o.entry_price)}`,
      });
    } else if (String(o.order_type).toLowerCase() === 'limit') {
      items.push({
        ...base, icon: 'target', tone: 'accent', title: `Limit colocada · ${o.symbol} ${o.side === 'Buy' ? 'compra' : 'venta'}`,
        detail: `${origin.label} · ${qty} a ${price(o.symbol, o.entry_price)} · ${levels}`,
      });
    } else {
      items.push({
        ...base, icon: 'arrow', tone: 'accent', title: `Orden a mercado · ${o.symbol} ${sideLower(o.side)}`,
        detail: `${origin.label} · ${qty} · ${levels}`,
      });
    }
  }
  for (const t of trades || []) {
    if (t.status !== 'closed' || !t.closed_at || t.closed_at < since) continue;
    const win = (num(t.pnl) ?? 0) > 0;
    items.push({
      key: `t:${t.trade_id}`, kind: 'cierre', at: t.closed_at, symbol: t.symbol, icon: win ? 'check' : 'x', tone: win ? 'up' : 'down',
      title: `Cierre ${CLOSE_WORDS[closeReason(t)] || 'a mano'} · ${t.symbol} ${sideLower(t.side)}`,
      detail: `${signed(t.pnl)} USDT${t.pnl_estimated ? ' (≈)' : ''} · ${rText(t.r)}${t.duration_min !== null && t.duration_min !== undefined ? ` · ${durationText(t.duration_min)}` : ''}`,
      pnl: num(t.pnl), tradeId: t.trade_id,
    });
  }
  for (const a of alerts || []) {
    const at = toMs(a.timestamp);
    if (!at || at < since) continue;
    const result = alertResult(a.result);
    const who = originInfo(a.origin || a.source).label;
    const reason = result.text.includes(': ') ? result.text.split(': ').slice(1).join(': ') : result.text.toLowerCase();
    items.push({
      key: `a:${a.timestamp}:${a.symbol}:${a.result}`, kind: 'alerta', at, symbol: a.symbol, dup: result.kind === 'ok',
      icon: result.kind === 'ok' ? 'check' : 'ban', tone: result.kind === 'ok' ? 'up' : 'muted',
      title: result.kind === 'ok' ? `Alerta ejecutada · ${who}` : `Alerta ${result.kind === 'blocked' ? 'bloqueada' : result.kind === 'rejected' ? 'rechazada' : 'omitida'} · ${who}`,
      detail: [a.symbol, patternWords(a.pattern), result.kind === 'ok' ? `a ${a.price}` : reason].filter(Boolean).join(' · '),
    });
  }
  return items.sort((x, y) => y.at - x.at);
}

/** Qué orígenes acepta el bot y cuántas alertas de cada uno se bloquearon */
export function originsSummary(allowed, alerts) {
  const blocked = {};
  for (const a of alerts || []) {
    const r = String(a.result || '');
    if (r.startsWith('BLOCKED_ORIGIN:')) blocked[r.slice(15)] = (blocked[r.slice(15)] || 0) + 1;
  }
  return [['WATCHLIST', 'Watchlist'], ['CENTRAL', 'Central'], ['ANALIZADOR', 'Analizador'], ['ORDERFLOW', 'Order Flow']]
    .map(([id, label]) => ({ id, label, on: !!allowed?.[id], blocked: blocked[id] || 0 }));
}

/** El riesgo del día del bot: usado, límite, parte usada (0 a 1, null sin límite) y lo que queda */
export function dailyRisk(settings) {
  const used = num(settings?.daily_risk_used) ?? 0;
  const limit = num(settings?.daily_risk_limit) ?? 0;
  return {
    used, limit, trades: num(settings?.daily_risk_trades) ?? 0,
    share: limit > 0 ? used / limit : null,
    left: limit > 0 ? Math.max(0, limit - used) : null,
  };
}

/** Un precio nuevo para el SL o el TP, como texto para la confirmación: lo que pasaría si el precio llega ahí */
export function levelPreview(view, field, value) {
  const price = num(value);
  if (!(price > 0) || !view?.entry) return null;
  const dir = sideSign(view.side) || 1;
  const pnl = (price - view.entry) * view.size * dir;
  const mark = view.mark || view.entry;
  const away = (Math.abs(price - mark) / mark) * 100;
  return `Si el precio llega ahí: ${signed(pnl)} USDT (sin comisiones) · a ${fixed(away)}% del precio ahora`;
}
