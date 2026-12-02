// El mapa de los Semáforos (29/11/2026, pedido del usuario): el mapa de calor de la Watchlist, pero con qué tan lista
// está cada estrategia para dar señal, «como un semáforo real donde el rojo lo reemplaza el blanco»:
//  - verde: con señal ahora, a punto (le falta el último paso) o con una señal en sus últimas 10 velas;
//  - fucsia (hasta el 01/12, amarillo): a medio camino (con su contexto, cerca de la zona, en ella o con pasos del
//    gatillo cumplidos);
//  - blanco: quietas (lejos de su zona, sin su contexto o sin datos para contar).
// Los colores (01/12, elegidos por el usuario entre dos temas de un mock): el «verde semáforo» y el fucsia, iguales en
// todos los estilos, mezclados con el fondo de las tarjetas del estilo elegido. Sin React, para probarlo con node
// (tests/semmap.test.mjs). Las etapas
// salen de centralBoard.js y las luces de cada capa, de central.js: el servidor evalúa (kitchen_watch.py). Desde el
// 01/12, cada cuadro lleva la tira de su estrategia (sus últimas velas, capa por capa) en lugar de la línea de 24 h de
// la moneda, y el detalle, las velas de su marco con su zona y «Si se da».
import { TF_MS, semaphoreCells } from './central.js';
import { nextCloses, signalAction, stageOf, zoneShort } from './centralBoard.js';
import { clockText } from './ux.js';
import { legible, mix, priceShort } from './watchMap.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const arrow = (side) => (side > 0 ? '▲' : side < 0 ? '▼' : '');
const bars = (n) => (n === 1 ? '1 vela' : `${n} velas`);

/** El grupo (blanco, fucsia o verde) y el escalón de cada estado: con más escalón, el color es más fuerte */
export const SEM_LIGHT = {
  signal: ['green', 3], near: ['green', 2], fired: ['green', 1],
  trigger: ['middle', 4], zone: ['middle', 3], close: ['middle', 2], context: ['middle', 1],
  far: ['white', 0], loading: ['white', 0], nodata: ['white', 0], wait: ['white', 0],
};
/**
 * De lo más listo a lo menos: el orden de los cuadros. En verde, en el orden del usuario: con alerta, muy cerca de una y
 * con la alerta ya activada (una señal reciente no tapa a lo que está a punto)
 */
export const SEM_RANK = { signal: 10, near: 9, fired: 8, trigger: 7, zone: 6, close: 5, context: 4, far: 3, loading: 2, nodata: 1, wait: 0 };
export const SEM_GROUPS = [
  ['green', 'En verde', 'con señal, a punto o con una señal en sus últimas velas'],
  ['middle', 'En fucsia', 'a medio camino: con su contexto, cerca de su zona, en ella o con pasos del gatillo'],
  ['white', 'En blanco', 'quietas: lejos de su zona, sin su contexto o sin datos'],
];
/** Las etapas de la leyenda, de quieta a señal (una por color) */
export const SEM_LEGEND = [['far', 'quieta'], ['context', 'contexto'], ['close', 'cerca'], ['zone', 'en la zona'], ['trigger', 'gatillo'],
  ['fired', 'señal reciente'], ['near', 'a punto'], ['signal', 'señal']];
/** Cuántas velas sigue en verde una estrategia tras dar señal (29/11, lo eligió el usuario: 10) */
export const RECENT_BARS = 10;

// ---------- Colores ----------
// El tema 2 del mock que eligió el usuario el 01/12/2026: el «verde semáforo» para lo que está listo (señal, a punto y
// señal reciente) y el fucsia para lo que va a medio camino. Hasta ese día eran el verde de subida del estilo y un
// amarillo sacado de la divergencia. Son los mismos en todos los estilos: solo cambia el fondo con que se mezclan.
export const SEM_GREEN = '#22A447';
export const SEM_MIDDLE = '#D9309A';

/**
 * Los colores del semáforo con el estilo de ahora: cuatro fucsias, tres verdes y el blanco (el fondo de las tarjetas),
 * cada uno con un texto que se lee encima (contraste de 4.5 o más). theme: { card, text, line, dark } (los demás campos
 * del estilo no cuentan)
 */
export function semPalette({ card = '#FFFFFF', text = '#1F2328', line = '#E4E5E5', dark = false } = {}) {
  const inks = [text, '#FFFFFF', '#111418'];
  const middles = (dark ? [0.2, 0.32, 0.48, 0.66] : [0.14, 0.28, 0.45, 0.66]).map(t => legible(mix(card, SEM_MIDDLE, t), inks));
  const greens = (dark ? [0.34, 0.56] : [0.34, 0.6]).map(t => legible(mix(card, SEM_GREEN, t), inks));
  greens.push(legible(dark ? mix(SEM_GREEN, '#FFFFFF', 0.12) : mix(SEM_GREEN, '#000000', 0.22), inks));
  const white = { bg: card, fg: text };
  const stages = {};
  for (const [stage, [group, step]] of Object.entries(SEM_LIGHT)) stages[stage] = group === 'white' ? white : (group === 'middle' ? middles : greens)[step - 1];
  // Las luces de cada capa: verde si se cumple, fucsia a medias y blanco (con su borde) si todavía no
  return { stages, middles, greens, white, middle: SEM_MIDDLE, green: SEM_GREEN, card, text, line, dark, go: greens[1].bg, half: middles[2].bg, idle: card };
}

/** La paleta como variables de CSS (--sem-*), para los cuadros, el detalle y las celdas de la lista */
export function semVars(p) {
  const out = { '--sem-go': p.go, '--sem-half': p.half, '--sem-idle': p.idle, '--sem-edge': p.line };
  for (const [stage, tone] of Object.entries(p.stages)) {
    out[`--sem-${stage}-bg`] = tone.bg;
    out[`--sem-${stage}-fg`] = tone.fg;
  }
  return out;
}

/** Los colores de la leyenda, de quieta a señal */
export const semScale = (p) => SEM_LEGEND.map(([stage]) => p.stages[stage].bg);

// ---------- Etapas ----------
/**
 * La señal reciente de una fila (una estrategia, una moneda y un lado): la más nueva de las anotadas en sus últimas
 * RECENT_BARS velas, con `ago` (velas desde la suya: 0 es la vela recién cerrada). signals: las del registro (/api/central/log)
 */
export function recentSignal(row, signals, now = Date.now()) {
  const step = TF_MS[row?.tf];
  if (!step || !row) return null;
  const last = isNum(row.t) ? row.t : Math.floor(now / step) * step - step;   // la última vela cerrada
  let best = null;
  for (const s of signals || []) {
    if (s?.arm !== row.arm || s.symbol !== row.symbol || s.side !== row.side || !isNum(s.t)) continue;
    const ago = Math.round((last - s.t) / step);
    if (ago < 0 || ago > RECENT_BARS) continue;
    if (!best || ago < best.ago) best = { signal: s, ago };
  }
  return best;
}

/**
 * El estado de una fila en el semáforo: el de su etapa, o «señal reciente» si dio señal en sus últimas velas. La señal
 * de ahora y «a punto» mandan sobre una señal reciente
 */
export function semStage(row, recent = null) {
  const stage = stageOf(row);
  if (stage === 'signal' || stage === 'near') return stage;
  return recent ? 'fired' : stage;
}

/** Dentro de un mismo estado, primero lo más avanzado: más pasos cumplidos y la zona más cerca */
function progress(row) {
  const total = row?.stepsTotal || 0;
  const dist = isNum(row?.zone?.distAtr) ? Math.min(row.zone.distAtr, 99) : 99;
  return (total ? (row.stepsLive || 0) / total : 0) * 100 - dist;
}

const minutesToClose = (tf, now) => nextCloses([tf], now)[0]?.inMin ?? 9999;
const byItem = (a, b) => b.rank - a.rank || b.score - a.score || String(a.row.name).localeCompare(String(b.row.name)) || (b.row.side || 0) - (a.row.side || 0);

/** La clave de una fila: estrategia armada, moneda y lado */
export const itemKey = (row) => `${row.arm}|${row.symbol}|${row.side ?? ''}`;

/**
 * Los cuadros del mapa: uno por moneda (con su estrategia más lista) o uno por estrategia y moneda (con su lado más
 * listo). Lo más listo primero; con el mismo estado, lo más avanzado y lo que cierra antes. Cada cuadro: { key, symbol,
 * items (de la más lista a la menos), best, stage, group, more (las otras estrategias en esa moneda), closeIn (minutos) }
 */
export function semTiles(rows, signals = [], { by = 'moneda', now = Date.now() } = {}) {
  const groups = new Map();
  for (const row of rows || []) {
    const recent = recentSignal(row, signals, now);
    const stage = semStage(row, recent);
    const item = { key: itemKey(row), row, stage, recent, rank: SEM_RANK[stage] ?? 0, score: progress(row), group: SEM_LIGHT[stage]?.[0] || 'white' };
    const key = by === 'estrategia' ? `${row.arm}|${row.symbol}` : row.symbol;
    if (!groups.has(key)) groups.set(key, { key, symbol: row.symbol, items: [] });
    groups.get(key).items.push(item);
  }
  const tiles = [...groups.values()].map((tile) => {
    tile.items.sort(byItem);
    const best = tile.items[0];
    const arms = new Set(tile.items.map(i => i.row.arm));
    return { ...tile, best, stage: best.stage, group: best.group, more: by === 'estrategia' ? 0 : arms.size - 1, closeIn: minutesToClose(best.row.tf, now) };
  });
  tiles.sort((a, b) => b.best.rank - a.best.rank || b.best.score - a.best.score || a.closeIn - b.closeIn || a.symbol.localeCompare(b.symbol)
    || String(a.best.row.name).localeCompare(String(b.best.row.name)));
  return tiles;
}

/** Cuántos cuadros hay de cada color */
export function semCounts(tiles) {
  const out = { green: 0, middle: 0, white: 0 };
  for (const tile of tiles || []) out[tile.group] = (out[tile.group] || 0) + 1;
  return out;
}

// ---------- Textos ----------
/** El estado en pocas palabras, para el cuadro: «señal ahora», «a punto», «paso 1 de 2», «quieta»… */
export function semLabel(item) {
  const { stage, row, recent } = item;
  if (stage === 'signal') return 'señal ahora';
  if (stage === 'fired') return `señal hace ${bars(recent?.ago || 1)}`;
  if (stage === 'near') return 'a punto';
  if (stage === 'trigger') return `paso ${row?.stepsLive || 0} de ${row?.stepsTotal || 0}`;
  return { zone: 'en la zona', close: 'cerca de la zona', context: 'con su contexto', far: 'quieta', loading: 'leyendo…', nodata: 'sin datos', wait: 'esperando' }[stage] || '—';
}

/** Lo que el cuadro dice junto a sus luces: lo que se hizo con la señal, lo que falta o a qué distancia está la zona */
export function semHint(item) {
  const { stage, row, recent } = item;
  if (stage === 'signal' || stage === 'fired') return recent ? signalAction(recent.signal).pill.toLowerCase() : 'recién anotada';
  const live = row?.stepsLive || 0;
  const step = row?.steps?.[live - 1];
  if (stage === 'near') return `falta el paso ${live + 1}`;
  if (stage === 'trigger') return isNum(step?.left) ? `quedan ${bars(step.left)}` : '';
  if (stage === 'loading') return 'sus trades';
  if (stage === 'nodata') return row?.error ? 'error' : (row?.unavailable || []).some(u => u?.why === 'page') ? 'falta una serie' : 'falta order flow';
  if (stage === 'wait') return row?.error ? 'error' : 'primera revisión';
  if (row?.context?.has && !row.context.ok) return 'sin su contexto';
  const z = zoneShort(row);
  return z ? (z.endsWith('ATR') ? `zona a ${z}` : z) : '';
}

// Una zona fija de otra moneda queda a miles de ATR: «a más de 99 ATR», como en «cómo va»
const capAtr = (text) => text.replace(/a (\d+(?:\.\d+)?) ATR/, (m, d) => `a ${Number(d) >= 100 ? 'más de 99' : d} ATR`);

/** Las luces de cada capa (contexto, zona y pasos), sin la de la señal: { key, label, name, state, text } */
export function semMarks(row) {
  return semaphoreCells(row).filter(c => c.key !== 'signal').map((c) => {
    const step = c.key.startsWith('step') ? Number(c.key.slice(4)) + 1 : null;
    const split = c.text.indexOf(': ');
    const text = capAtr(split > 0 ? c.text.slice(split + 2) : '');
    return {
      key: c.key, state: c.state, label: c.key === 'context' ? 'C' : c.key === 'zone' ? 'Z' : String(step),
      name: split > 0 ? c.text.slice(0, split) : c.text, text,
    };
  });
}

/** Una distancia en % del precio, corta: «0.4%», «12%», «>99%» (una zona fija de otra moneda queda a miles) */
export const pctShort = (pct) => (!isNum(pct) ? '—' : pct >= 100 ? '>99%' : `${pct.toFixed(pct >= 10 ? 0 : 1)}%`);

/** Los próximos cierres de los marcos armados, con cuántas estrategias y monedas se miran en cada uno */
export function semCloses(rows, now = Date.now()) {
  const pairs = new Map();
  for (const row of rows || []) {
    if (!pairs.has(row.tf)) pairs.set(row.tf, new Set());
    pairs.get(row.tf).add(`${row.arm}|${row.symbol}`);
  }
  return nextCloses([...pairs.keys()], now).map(c => ({ ...c, pairs: pairs.get(c.tf)?.size || 0 }));
}

// ---------- La tira de cada cuadro (01/12) ----------
// Pedido del usuario (01/12/2026): la línea de 24 h de la moneda era la misma para todas sus estrategias y no tenía que
// ver con su marco. La tira es la historia de las luces de la estrategia en su propio marco: el servidor dice cada capa
// vela a vela (kitchen.side_trail de App 1, `trail` de cada fila de /api/central/state) y aquí se pinta con la misma
// regla de las luces (semaphoreCells), así la última columna es lo que dicen las luces de ahora.

const LEVEL = { on: 2, near: 1, off: 0 };
const layerLabel = (key) => (key === 'context' ? 'C' : key === 'zone' ? 'Z' : String(Number(key.slice(4)) + 1));

/** Una vela de la tira como una fila del estado, para pasarla por las mismas luces */
function trailSnap(row, tr, k) {
  const flags = tr.zone ? parseInt(tr.zone[k], 16) || 0 : 0;
  return {
    ready: true, side: row.side,
    context: { has: !!tr.ctx, ok: tr.ctx ? tr.ctx[k] === '1' : null, bars: null },
    zone: {
      has: !!tr.zone, ok: !!(flags & 1), touch: !!(flags & 2), near: !!(flags & 4), left: !!(flags & 8),
      rel: row.zone?.rel ?? null, distAtr: Array.isArray(tr.dist) && isNum(tr.dist[k]) ? tr.dist[k] : null,
    },
    steps: (tr.steps || []).map(s => ({ live: s.live?.[k] === '1', have: Number(s.have?.[k]) || 0, need: s.need, left: null })),
    stepsTotal: (tr.steps || []).length,
    signal: tr.sig?.[k] === '1', near: tr.near?.[k] === '1',
  };
}

/**
 * La tira de un cuadro: sus últimas `cols` velas (como mucho, las que trajo el servidor), una fila por capa de la
 * estrategia (C el contexto, Z la zona y 1, 2… los pasos), cada celda 2 (llena: se cumple), 1 (a medias: cerca de la zona,
 * un paso con parte de sus bloques o el que se espera) o 0. La última columna es la vela de ahora.
 * Devuelve { n, times, rows: [{ key, label, cells }], signals (1 largo, -1 corto, 0), near, snaps } o null sin tira
 */
export function semTrail(row, cols = 30) {
  const tr = row?.trail;
  if (!row?.ready || !tr || !(tr.n > 0) || typeof tr.sig !== 'string' || tr.sig.length < tr.n) return null;
  const n = Math.max(1, Math.min(tr.n, Math.floor(cols) || 1));
  const start = tr.n - n;
  const step = TF_MS[row.tf] || 0;
  const snaps = [];
  const times = [];
  for (let k = start; k < tr.n; k += 1) {
    snaps.push(trailSnap(row, tr, k));
    times.push(Array.isArray(tr.times) && isNum(tr.times[k]) ? tr.times[k] : tr.t + k * step);
  }
  const levels = snaps.map(s => Object.fromEntries(semaphoreCells(s).map(c => [c.key, LEVEL[c.state] ?? 0])));
  const keys = semaphoreCells(snaps[n - 1]).map(c => c.key).filter(key => key !== 'signal');
  return {
    n, times, snaps,
    rows: keys.map(key => ({ key, label: layerLabel(key), cells: levels.map(l => l[key] ?? 0) })),
    signals: snaps.map(s => (s.signal ? (row.side < 0 ? -1 : 1) : 0)),
    near: snaps.map(s => s.near),
  };
}

/** Las columnas de la tira que caben en `width` px: una cada 8 px después de la columna de las letras, de 12 a 60 */
export const trailCols = (width, label = 13, pitch = 8) => Math.max(12, Math.min(60, Math.floor((width - label) / pitch)));

/** Lo que dice la tira al pasar el mouse por una vela: su hora y cada capa en palabras, como las luces */
export function trailTip(snap, at) {
  if (!snap) return [];
  const lines = [isNum(at) ? `Vela de las ${clockText(at)}` : 'Vela'];
  for (const c of semaphoreCells(snap)) {
    if (c.key === 'signal') continue;
    const text = c.key === 'context' ? `Contexto: ${snap.context.ok ? 'se cumple' : 'no se cumple'}` : c.text;
    lines.push(`${layerLabel(c.key)} · ${capAtr(text)}`);
  }
  if (snap.signal) lines.push(`${arrow(snap.side)} Señal de ${snap.side < 0 ? 'corto' : 'largo'}`);
  else if (snap.near) lines.push('A punto: falta el último paso');
  return lines;
}

// ---------- El gráfico del detalle (01/12) ----------
/**
 * El gráfico del detalle en w × h px: las velas de su marco ([hora, apertura, máximo, mínimo, cierre], de
 * /api/central/candles), la franja de su zona más cercana si cabe sin aplastar las velas (si no, `zoneEdge`: hacia dónde
 * queda), sus señales de la tira y, en los `right` px de la derecha, las líneas de «Si se da» (plan: lo que da signalPlan)
 * que caben en la escala.
 */
export function detailChart(candles, row, plan, w, h, { right = 78, pad = 7 } = {}) {
  const list = (candles || []).filter(c => Array.isArray(c) && c.length >= 5 && c.slice(0, 5).every(isNum));
  if (!list.length || !(w > right + 40) || !(h > 30)) return null;
  let lo = Math.min(...list.map(c => c[3]));
  let hi = Math.max(...list.map(c => c[2]));
  const range = hi - lo || Math.abs(hi) * 0.002 || 1;
  // La orden entra en la escala si queda cerca (a 3 rangos o menos): una muy lejos aplastaría las velas
  const levels = plan?.ok ? [['stop', plan.stop], ['entry', plan.entry], ['target', plan.target]].filter(([, v]) => isNum(v)) : [];
  for (const [, v] of levels) {
    if (v >= lo - range * 3 && v <= hi + range * 3) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  const z = row?.zone;
  const zone = z?.has && isNum(z.lo) && isNum(z.hi) ? [Math.min(z.lo, z.hi), Math.max(z.lo, z.hi)] : null;
  let zoneEdge = null;
  if (zone) {
    if (zone[0] <= hi + range * 1.5 && zone[1] >= lo - range * 1.5) {
      lo = Math.min(lo, zone[0]);
      hi = Math.max(hi, zone[1]);
    } else {
      zoneEdge = zone[0] > hi ? 'up' : 'down';
    }
  }
  const margin = (hi - lo) * 0.06 || 1;
  lo -= margin;
  hi += margin;
  const f1 = (v) => Number(v.toFixed(1));
  const y = (p) => f1(pad + (h - 2 * pad) * (hi - p) / (hi - lo));
  const plotW = w - right;
  const step = plotW / list.length;
  const body = Math.max(1, Math.min(7, step * 0.64));
  const bars = list.map((c, i) => {
    const x = i * step + (step - body) / 2;
    return {
      t: c[0], i, x: f1(x), cx: f1(x + body / 2), w: f1(body), open: c[1], high: c[2], low: c[3], close: c[4], up: c[4] >= c[1],
      top: y(Math.max(c[1], c[4])), bottom: y(Math.min(c[1], c[4])), yHigh: y(c[2]), yLow: y(c[3]),
    };
  });
  const trail = semTrail(row, row?.trail?.n || 0);
  const marks = [];
  if (trail) {
    trail.times.forEach((t, k) => {
      if (!trail.signals[k]) return;
      const b = bars.find(bar => bar.t === t);
      if (b) marks.push({ x: b.cx, y: trail.signals[k] > 0 ? f1(b.yLow + 8) : f1(b.yHigh - 8), up: trail.signals[k] > 0 });
    });
  }
  return {
    w, h, plotW, step, lo, hi, bars, marks, zoneEdge, trail,
    zone: zone && !zoneEdge ? { top: y(zone[1]), bottom: y(zone[0]) } : null,
    lines: levels.filter(([, v]) => v >= lo && v <= hi).map(([kind, v]) => ({ kind, price: v, y: y(v) })),
  };
}

/** Lo que dice el detalle al pasar el mouse por una vela: su hora, su cierre y, si cae en la tira, cada capa */
export function candleTip(chart, index) {
  const b = chart?.bars?.[index];
  if (!b) return [];
  const k = chart.trail ? chart.trail.times.indexOf(b.t) : -1;
  const layers = k >= 0 ? trailTip(chart.trail.snaps[k], b.t).slice(1) : [];
  return [`Vela de las ${clockText(b.t)} · cierre ${priceShort(b.close)}`, ...layers];
}

// ---------- «Si se da» ----------
/**
 * Lo que la cuenta de la orden de una señal (signalPlan de la cocina) necesita para una señal en la vela de ahora: el
 * lado, el ATR, la zona más cercana, el swing anterior, la vela y la entrada en su cierre. null si la fila no lo tiene
 */
export function planInput(row) {
  if (!row?.ready || !(row.side === 1 || row.side === -1) || !(row.atr > 0) || !(row.close > 0)) return null;
  const zone = isNum(row.zone?.lo) && isNum(row.zone?.hi) ? [row.zone.lo, row.zone.hi] : null;
  const swing = Array.isArray(row.swing) && row.swing.length === 2 ? row.swing : null;
  const candle = isNum(row.high) && isNum(row.low) ? { high: row.high, low: row.low } : null;
  return { signal: { side: row.side, atr: row.atr, zone, swing }, candle, entry: row.close };
}

/** Si un ticket opera ese lado (sus lados: los dos, solo largos o solo cortos). Sin lado todavía (sin revisar), sí */
export const ticketAllows = (ticket, side) => !ticket || ticket.sides === 'both' || !(side === 1 || side === -1) || (ticket.sides === 'long' ? side > 0 : side < 0);

const STOP_FROM = { atr: 'en ATR', zone: 'tras la zona', candle: 'tras la vela', swing: 'tras el swing anterior' };

/** La cantidad, con las cifras justas: 1.39, 0.012, 2,400 */
export function quantityText(q) {
  if (!isNum(q)) return '—';
  const a = Math.abs(q);
  const digits = a >= 100 ? 0 : a >= 1 ? 2 : Math.min(6, Math.max(3, 2 - Math.floor(Math.log10(a || 1))));
  return q.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

/**
 * La orden de «Si se da», en una línea: «corto en ≈ 1,657.2 · stop 1,664.4 (tras la zona) · objetivo 1,642.8 (2 R) ·
 * 1.39 ETH con 10 USDT de riesgo». plan: lo que da signalPlan; exit: la salida usada (el ticket o la de la estrategia)
 */
export function planText(plan, exit, symbol) {
  if (!plan?.ok) return plan?.why || '';
  const coin = String(symbol || '').replace(/USDT$/, '');
  // Una acción (fase 5, 01/12/2026): va al simulador en acciones enteras y en USD
  const stock = !/USDT$/.test(String(symbol || ''));
  const unit = stock ? 'USD' : 'USDT';
  const size = exit?.sizeMode === 'fixed' ? `${exit.amount} ${unit} de posición` : `con ${exit?.amount ?? 10} ${unit} de riesgo`;
  const qty = stock ? `${Math.floor((plan.quantity || 0) + 1e-9)} acciones de` : quantityText(plan.quantity);
  return [`${plan.side === 'long' ? 'largo' : 'corto'} en ≈ ${priceShort(plan.entry)}`, `stop ${priceShort(plan.stop)} (${STOP_FROM[plan.from] || 'en ATR'})`,
    `objetivo ${priceShort(plan.target)} (${plan.rr} R)`, `${qty} ${coin} ${size}${stock ? ' (simulada)' : ''}`].join(' · ');
}

/** El título de un cuadro (al pasar el mouse) */
export function tileTitle(item, how = '') {
  const { row } = item;
  const head = `${row.symbol} · ${row.name} v${row.v} (${row.tf})${row.side ? ` · ${row.side > 0 ? 'largo' : 'corto'}` : ''}: ${semLabel(item)}`;
  return [head, how, 'Un clic lo muestra al lado · doble clic abre su gráfico'].filter(Boolean).join('\n');
}

export { arrow as sideArrow };
