// Las cuentas del Journal (29/11/2026, fase 3 del rediseño): el periodo, las cifras del resumen, los días, el
// calendario, por origen y por moneda, la distribución de R y la línea de tiempo de cada trade. Sin React, para
// probarlo con node (tests/journalview.test.mjs). Los días son de Colombia.
import { closeReason } from './journalStats.js';
import { COLOMBIA_OFFSET, DAY_MS, MONTH_NAMES, colombiaDay, num, originInfo, toMs } from './ux.js';

// ---------- Periodo ----------
export const PERIODS = [
  ['m0', 'Este mes'], ['m1', 'Mes anterior'], ['d7', 'Últimos 7 días'], ['d30', 'Últimos 30 días'], ['d90', 'Últimos 90 días'], ['d365', 'Últimos 365 días'],
];

/** El comienzo (en ms) del mes de Colombia que está k meses antes del de esa hora */
export function monthStart(now, back = 0) {
  const d = new Date(now - COLOMBIA_OFFSET);
  const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1);
  return first + COLOMBIA_OFFSET;
}

/** Un periodo: { from, to, days (los que se piden al bot), label, month: { y, m } | null } */
export function periodRange(id, now = Date.now()) {
  if (id === 'm0' || id === 'm1') {
    const back = id === 'm1' ? 1 : 0;
    const from = monthStart(now, back);
    const to = back ? monthStart(now, 0) : now + 60000;
    const d = new Date(from - COLOMBIA_OFFSET + 12 * 3600000);
    const name = MONTH_NAMES[d.getUTCMonth()];
    return {
      id, from, to, days: Math.ceil((now - from) / DAY_MS) + 1,
      label: `${name[0].toUpperCase()}${name.slice(1)} ${d.getUTCFullYear()}`,
      month: { y: d.getUTCFullYear(), m: d.getUTCMonth() },
    };
  }
  const n = Number(String(id).slice(1)) || 30;
  return { id: `d${n}`, from: now - n * DAY_MS, to: now + 60000, days: n, label: `Últimos ${n} días`, month: null };
}

/** Un mes elegido (03/12/2026): el informe y el Excel de medidas piden solo sus cierres, no «los últimos N días» */
export const monthWindow = (period) => (period?.month ? `&since=${period.from}&until=${period.to}` : '');

/** El periodo más corto de la lista que incluye a un trade (al volver del gráfico con él) */
export function periodFor(trade, now = Date.now()) {
  const at = trade?.closed_at || trade?.opened_at;
  if (!at || trade?.status === 'open') return 'm0';
  for (const [id] of PERIODS) {
    const p = periodRange(id, now);
    if (at >= p.from && at < p.to) return id;
  }
  return 'd365';
}

// ---------- Filtros ----------
export const originKey = (t) => originInfo(t.origin, t.source, t.origin === 'CENTRAL' ? t.pattern : null).label;

/** Las opciones de los filtros con los trades que hay */
export function filterChoices(trades) {
  const sorted = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  return {
    symbols: sorted((trades || []).map(t => t.symbol)),
    origins: sorted((trades || []).map(originKey)),
    accounts: sorted((trades || []).map(t => t.account)),
  };
}

export const applyFilters = (trades, f = {}) => (trades || []).filter(t => (!f.symbol || t.symbol === f.symbol)
  && (!f.origin || originKey(t) === f.origin) && (!f.account || t.account === f.account));

/** Los cerrados del periodo, del más viejo al más nuevo */
export const closedIn = (trades, period) => (trades || [])
  .filter(t => t.status === 'closed' && num(t.closed_at) !== null && t.closed_at >= period.from && t.closed_at < period.to)
  .sort((a, b) => a.closed_at - b.closed_at);

// ---------- Resumen ----------
/**
 * Las cifras del resumen de unos trades cerrados (del más viejo al más nuevo): P&L neto, ganadores y perdedores,
 * factor de beneficio, ganancia y pérdida media, R por trade, la mayor caída (con sus días y su R) y las curvas
 */
export function summaryStats(closed) {
  const list = closed || [];
  let net = 0;
  let gains = 0;
  let losses = 0;
  let wins = 0;
  let lose = 0;
  let sumR = 0;
  let nR = 0;
  let peak = 0;
  let peakAt = null;
  let peakR = 0;
  let cumR = 0;
  let dd = { amount: 0, from: null, to: null, r: 0 };
  const equity = [0];
  const equityR = [0];
  for (const t of list) {
    const pnl = num(t.pnl) ?? 0;
    net += pnl;
    if (pnl > 0) { wins += 1; gains += pnl; } else if (pnl < 0) { lose += 1; losses += pnl; }
    if (num(t.r) !== null) { sumR += t.r; nR += 1; cumR += t.r; }
    equity.push(net);
    equityR.push(cumR);
    // El pico arranca en 0 (antes del primer trade, peakAt null): una caída desde el comienzo no tiene día de pico
    if (net > peak) { peak = net; peakAt = t.closed_at; peakR = cumR; }
    if (peak - net > dd.amount) dd = { amount: peak - net, from: peakAt, to: t.closed_at, r: cumR - peakR };
  }
  const n = list.length;
  return {
    n, net, wins, losses: lose, winRate: n ? wins / n : null,
    gains, lossSum: losses,
    profitFactor: losses < 0 ? gains / -losses : gains > 0 ? Infinity : null,
    avgWin: wins ? gains / wins : null,
    avgLoss: lose ? losses / lose : null,
    ratio: wins && lose ? (gains / wins) / (-losses / lose) : null,
    avgR: nR ? sumR / nR : null, sumR, nR, noR: n - nR,
    drawdown: dd.amount > 0 ? dd : null,
    equity, equityR,
  };
}

/** Los trades cerrados por día de Colombia: { day, at, n, wins, pnl, r, trades } del más viejo al más nuevo */
export function dayTotals(closed) {
  const map = new Map();
  for (const t of closed || []) {
    const day = colombiaDay(t.closed_at);
    const d = map.get(day) || { day, at: t.closed_at, n: 0, wins: 0, pnl: 0, r: 0, withR: 0, trades: [] };
    d.n += 1;
    if ((num(t.pnl) ?? 0) > 0) d.wins += 1;
    d.pnl += num(t.pnl) ?? 0;
    if (num(t.r) !== null) { d.r += t.r; d.withR += 1; }
    d.trades.push(t);
    map.set(day, d);
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** La serie de cada día para la gráfica: el P&L del día, el acumulado al cerrar el día, y lo mismo en R */
export function dailySeries(days) {
  let cum = 0;
  let cumR = 0;
  return (days || []).map(d => {
    cum += d.pnl;
    cumR += d.r;
    return { day: d.day, pnl: d.pnl, r: d.r, cum, cumR, n: d.n };
  });
}

/**
 * El calendario de un mes (lunes primero) con el P&L de cada día y el total de cada semana: filas de 7 días
 * { day: 'AAAA-MM-DD', d, inMonth, total }, y la semana { pnl, n }
 */
export function monthCalendar(y, m, days) {
  const byDay = new Map((days || []).map(d => [d.day, d]));
  const first = new Date(Date.UTC(y, m, 1));
  const offset = (first.getUTCDay() + 6) % 7;   // lunes = 0
  const start = Date.UTC(y, m, 1 - offset);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells = Math.ceil((offset + last) / 7) * 7;
  const weeks = [];
  for (let i = 0; i < cells; i += 7) {
    const row = [];
    let pnl = 0;
    let n = 0;
    for (let k = 0; k < 7; k += 1) {
      const date = new Date(start + (i + k) * DAY_MS);
      const key = date.toISOString().slice(0, 10);
      const total = byDay.get(key) || null;
      if (total) { pnl += total.pnl; n += total.n; }
      row.push({ day: key, d: date.getUTCDate(), inMonth: date.getUTCMonth() === m, total });
    }
    weeks.push({ days: row, pnl, n });
  }
  const inMonth = (days || []).filter(d => d.day.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`));
  return { weeks, winners: inMonth.filter(d => d.pnl > 0).length, losers: inMonth.filter(d => d.pnl < 0).length, max: Math.max(1, ...inMonth.map(d => Math.abs(d.pnl))) };
}

/** P&L, trades y acierto por un grupo (origen o moneda), del que más gana al que más pierde */
export function groupTotals(closed, keyOf) {
  const map = new Map();
  for (const t of closed || []) {
    const key = keyOf(t);
    const g = map.get(key) || { key, n: 0, wins: 0, pnl: 0, sample: t };
    g.n += 1;
    if ((num(t.pnl) ?? 0) > 0) g.wins += 1;
    g.pnl += num(t.pnl) ?? 0;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.pnl - a.pnl);
}

/** Cuántos trades caen en cada tramo de R (los sin SL no tienen R y no entran) */
export const R_BINS = [[-Infinity, -1.5], [-1.5, -1], [-1, -0.5], [-0.5, 0], [0, 0.5], [0.5, 1], [1, 1.5], [1.5, 2], [2, 3], [3, Infinity]];
export function rHistogram(closed) {
  const counts = R_BINS.map(() => 0);
  let none = 0;
  for (const t of closed || []) {
    const r = num(t.r);
    if (r === null) { none += 1; continue; }
    const i = R_BINS.findIndex(([a, b]) => r >= a && r < b);
    counts[i === -1 ? R_BINS.length - 1 : i] += 1;
  }
  return { counts, none, labels: ['≤−1.5', '−1.5', '−1', '−0.5', '0', '0.5', '1', '1.5', '2', '≥3'] };
}

// ---------- Lista y ficha ----------
/** Agrupa la lista: «Abiertos ahora» y después un grupo por día de cierre, del más nuevo al más viejo */
export function listGroups(trades, now = Date.now()) {
  const open = (trades || []).filter(t => t.status === 'open').sort((a, b) => (b.opened_at || 0) - (a.opened_at || 0));
  const closed = (trades || []).filter(t => t.status === 'closed').sort((a, b) => (b.closed_at || 0) - (a.closed_at || 0));
  const today = colombiaDay(now);
  const yesterday = colombiaDay(now - DAY_MS);
  const groups = [];
  if (open.length) groups.push({ key: 'open', kind: 'open', label: 'Abiertos ahora', trades: open });
  // Las cifras del día sin los trades apartados (04/12/2026: excluidos o archivados, de prueba); `apart`, cuántos son
  const counted = new Map(dayTotals(closed.filter(t => !t.mark)).map(d => [d.day, d]));
  for (const d of dayTotals(closed).reverse()) {
    const words = d.day === today ? 'Hoy' : d.day === yesterday ? 'Ayer' : null;
    const c = counted.get(d.day) || { n: 0, wins: 0, pnl: 0, r: 0, withR: 0 };
    groups.push({ key: d.day, kind: 'day', day: d.day, words, label: d.day, trades: d.trades.slice().reverse(),
      total: { ...c, day: d.day, at: d.at, apart: d.n - c.n } });
  }
  return groups;
}

/** Busca en las notas, la decisión, el origen y la estrategia de un trade */
export function matchesQuery(t, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const text = [t.symbol, t.origin, t.source, t.pattern, t.decision?.note, ...(t.notes || []).map(n => n.text), ...(t.images || []).map(i => i.note)]
    .filter(Boolean).join(' ').toLowerCase();
  return text.includes(q);
}

/** El recorrido del trade en R: hasta dónde fue en contra y a favor, y dónde salió (con las medidas del servidor) */
export function excursion(trade, measures) {
  const best = num(measures?.best_r);
  const worst = num(measures?.worst_r);
  const out = num(trade?.r);
  if (best === null && worst === null) return null;
  const lo = Math.min(-1, worst ?? 0, out ?? 0);
  const hi = Math.max(1, best ?? 0, out ?? 0);
  const at = (v) => ((v - lo) / (hi - lo)) * 100;
  return { lo, hi, zero: at(0), worst: worst === null ? null : at(worst), best: best === null ? null : at(best), exit: out === null ? null : at(out), values: { best, worst, out } };
}

const CLOSE_REASONS = { take_profit: 'Cierre por TP', stop_loss: 'Cierre por SL', Liquidación: 'Liquidación', manual: 'Cierre a mano' };

/**
 * La línea de tiempo de un trade: decisión, apertura, cambios de SL o TP, cierres y «10 velas después», cada uno
 * { at, kind, title, detail, image } en orden
 */
export function tradeTimeline(t) {
  const items = [];
  const images = t.images || [];
  const imageOf = (kind) => images.find(i => i.kind === kind) || null;
  if (t.decision) {
    const o = t.decision.order || {};
    items.push({
      at: toMs(t.decision.at), kind: 'decision', title: 'Decisión',
      detail: o.type ? `${o.type} ${o.qty ?? ''} a ${o.entry ?? '—'}`.replace(/\s+/g, ' ') : '',
      note: t.decision.note || '', levels: t.decision.levels || [], image: imageOf('decision'),
    });
  }
  if (t.opened_at) {
    items.push({
      at: t.opened_at, kind: 'open', title: t.pre_existing ? 'El bot la vio abierta' : 'Apertura',
      detail: `${t.size} ${String(t.symbol || '').replace(/USDT$/, '')} a ${t.entry ?? '—'}`, image: imageOf('open'),
    });
  }
  let sl = t.initial_stop_loss;
  let tp = t.initial_take_profit;
  for (const ch of t.changes || []) {
    const parts = [];
    if ('stop_loss' in ch) {
      const toEntry = num(ch.stop_loss) && num(t.entry) && Math.abs(ch.stop_loss - t.entry) / t.entry < 0.0005;
      parts.push({ title: toEntry ? 'SL a la entrada' : num(ch.stop_loss) ? 'SL movido' : 'SL quitado', detail: `${sl ?? 'sin SL'} → ${ch.stop_loss || 'sin SL'}` });
      sl = ch.stop_loss;
    }
    if ('take_profit' in ch) {
      parts.push({ title: num(ch.take_profit) ? 'TP movido' : 'TP quitado', detail: `${tp ?? 'sin TP'} → ${ch.take_profit || 'sin TP'}` });
      tp = ch.take_profit;
    }
    if ('size' in ch) parts.push({ title: 'Tamaño', detail: `${ch.size}` });
    for (const p of parts) items.push({ at: toMs(ch.at), kind: 'change', ...p });
  }
  const closes = t.closes || [];
  closes.forEach((c, i) => {
    const last = i === closes.length - 1 && t.status === 'closed';
    const reason = last ? CLOSE_REASONS[closeReason(t)] || 'Cierre' : 'Cierre parcial';
    items.push({
      at: c.closed_at, kind: 'close', title: reason, tone: (num(c.pnl) ?? 0) >= 0 ? 'up' : 'down',
      detail: `${c.qty} a ${c.exit ?? '—'}`, pnl: num(c.pnl), estimated: !!c.estimated, image: last ? imageOf('close') : null,
    });
  });
  const after = imageOf('after');
  if (after) items.push({ at: toMs(after.until || after.at), kind: 'after', title: '10 velas después', detail: '', image: after });
  for (const a of images.filter(i => i.kind === 'analysis')) {
    items.push({ at: toMs(a.at), kind: 'analysis', title: 'Análisis post-trade', detail: a.note ? `«${a.note}»` : '', image: a });
  }
  return items.filter(x => x.at).sort((a, b) => a.at - b.at);
}

// Ancho de la ficha del trade (03/12/2026): se arrastra su borde izquierdo. Queda entre SHEET_MIN y lo que deja a la
// lista al menos LIST_MIN; doble clic vuelve a SHEET_DEFAULT (el de antes). Se guarda en el navegador.
export const SHEET_DEFAULT = 452;
export const SHEET_MIN = 320;
export const LIST_MIN = 680;
export const SHEET_KEY = 'suite_journal_sheet_w';
export function clampSheet(width, total = Infinity) {
  const w = Number.isFinite(Number(width)) && Number(width) > 0 ? Number(width) : SHEET_DEFAULT;
  const max = Math.max(SHEET_MIN, (Number(total) || Infinity) - LIST_MIN);
  return Math.round(Math.min(Math.max(w, SHEET_MIN), max));
}
