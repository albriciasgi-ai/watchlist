// El mapa de los Semáforos (29/11/2026, pedido del usuario): el mapa de calor de la Watchlist, pero con qué tan lista
// está cada estrategia para dar señal, «como un semáforo real donde el rojo lo reemplaza el blanco»:
//  - verde: con señal ahora, a punto (le falta el último paso) o con una señal en sus últimas 10 velas;
//  - amarillo: a medio camino (con su contexto, cerca de la zona, en ella o con pasos del gatillo cumplidos);
//  - blanco: quietas (lejos de su zona, sin su contexto o sin datos para contar).
// Los colores salen del estilo elegido: el verde es el de subida de App 1 (el de la Watchlist) y el amarillo, el de la
// divergencia llevado al amarillo de un semáforo. Sin React, para probarlo con node (tests/semmap.test.mjs). Las etapas
// salen de centralBoard.js y las luces de cada capa, de central.js: el servidor evalúa (kitchen_watch.py).
import { TF_MS, semaphoreCells } from './central.js';
import { nextCloses, signalAction, stageOf, zoneShort } from './centralBoard.js';
import { curvePoints, legible, mix, priceShort } from './watchMap.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const arrow = (side) => (side > 0 ? '▲' : side < 0 ? '▼' : '');
const bars = (n) => (n === 1 ? '1 vela' : `${n} velas`);

/** El grupo (blanco, amarillo o verde) y el escalón de cada estado: con más escalón, el color es más fuerte */
export const SEM_LIGHT = {
  signal: ['green', 3], near: ['green', 2], fired: ['green', 1],
  trigger: ['yellow', 4], zone: ['yellow', 3], close: ['yellow', 2], context: ['yellow', 1],
  far: ['white', 0], loading: ['white', 0], nodata: ['white', 0], wait: ['white', 0],
};
/**
 * De lo más listo a lo menos: el orden de los cuadros. En verde, en el orden del usuario: con alerta, muy cerca de una y
 * con la alerta ya activada (una señal reciente no tapa a lo que está a punto)
 */
export const SEM_RANK = { signal: 10, near: 9, fired: 8, trigger: 7, zone: 6, close: 5, context: 4, far: 3, loading: 2, nodata: 1, wait: 0 };
export const SEM_GROUPS = [
  ['green', 'En verde', 'con señal, a punto o con una señal en sus últimas velas'],
  ['yellow', 'En amarillo', 'a medio camino: con su contexto, cerca de su zona, en ella o con pasos del gatillo'],
  ['white', 'En blanco', 'quietas: lejos de su zona, sin su contexto o sin datos'],
];
/** Las etapas de la leyenda, de quieta a señal (una por color) */
export const SEM_LEGEND = [['far', 'quieta'], ['context', 'contexto'], ['close', 'cerca'], ['zone', 'en la zona'], ['trigger', 'gatillo'],
  ['fired', 'señal reciente'], ['near', 'a punto'], ['signal', 'señal']];
/** Cuántas velas sigue en verde una estrategia tras dar señal (29/11, lo eligió el usuario: 10) */
export const RECENT_BARS = 10;

// ---------- Colores ----------
/**
 * Los colores del semáforo con el estilo de ahora: cuatro amarillos, tres verdes y el blanco (el fondo de las tarjetas),
 * cada uno con un texto que se lee encima (contraste de 4.5 o más). theme: { up, warn, card, text, line, dark }
 */
export function semPalette({ up = '#089981', warn = '#F59E0B', card = '#FFFFFF', text = '#1F2328', line = '#E4E5E5', dark = false } = {}) {
  const inks = [text, '#FFFFFF', '#111418'];
  const yellow = mix(warn, '#FFD200', 0.6);
  const yellows = (dark ? [0.2, 0.32, 0.48, 0.66] : [0.17, 0.3, 0.46, 0.66]).map(t => legible(mix(card, yellow, t), inks));
  const greens = (dark ? [0.34, 0.56] : [0.34, 0.6]).map(t => legible(mix(card, up, t), inks));
  greens.push(legible(dark ? mix(up, '#FFFFFF', 0.12) : mix(up, '#000000', 0.22), inks));
  const white = { bg: card, fg: text };
  const stages = {};
  for (const [stage, [group, step]] of Object.entries(SEM_LIGHT)) stages[stage] = group === 'white' ? white : (group === 'yellow' ? yellows : greens)[step - 1];
  // Las luces de cada capa: verde si se cumple, amarillo a medias y blanco (con su borde) si todavía no
  return { stages, yellows, greens, white, yellow, green: up, card, text, line, dark, go: greens[1].bg, half: yellows[2].bg, idle: card };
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
  const out = { green: 0, yellow: 0, white: 0 };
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

/** Las luces de cada capa (contexto, zona y pasos), sin la de la señal: { key, label, name, state, text } */
export function semMarks(row) {
  return semaphoreCells(row).filter(c => c.key !== 'signal').map((c) => {
    const step = c.key.startsWith('step') ? Number(c.key.slice(4)) + 1 : null;
    const split = c.text.indexOf(': ');
    // Una zona fija de otra moneda queda a miles de ATR: «a más de 99 ATR», como en «cómo va»
    const text = (split > 0 ? c.text.slice(split + 2) : '').replace(/a (\d+(?:\.\d+)?) ATR/, (m, d) => `a ${Number(d) >= 100 ? 'más de 99' : d} ATR`);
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

// ---------- La línea de 24 h con la zona ----------
/** La zona más cercana de una fila, en % desde la apertura de hace 24 h de la moneda: { lo, hi } o null */
export function zonePct(row, coin) {
  const z = row?.zone;
  if (!z?.has || !isNum(z.lo) || !isNum(z.hi) || !(coin?.open24 > 0)) return null;
  return { lo: (Math.min(z.lo, z.hi) / coin.open24 - 1) * 100, hi: (Math.max(z.lo, z.hi) / coin.open24 - 1) * 100 };
}

// La zona se dibuja como una franja si cabe sin aplastar la línea: el rango con ella no pasa de este múltiplo del de la línea
const ZONE_FIT = 2.2;

/**
 * La línea de 24 h de un cuadro de w × h px con la zona más cercana de su estrategia: la franja de la zona si cabe
 * (si no, `edge`: hacia dónde queda y a qué % del precio) y, con una señal en las 24 h, su marca (mark: { at, price,
 * side }). Escala propia de la moneda, de al menos ±1 %.
 */
export function semCurve(coin, row, w, h, mark = null, pad = 3) {
  const pts = curvePoints(coin);
  if (!pts || !(w > 4) || !(h > 4)) return null;
  let lo = Math.min(0, ...pts);
  let hi = Math.max(0, ...pts);
  if (hi - lo < 2) {
    const mid = (hi + lo) / 2;
    lo = mid - 1;
    hi = mid + 1;
  }
  const zone = zonePct(row, coin);
  let edge = null;
  if (zone) {
    const top = Math.max(hi, zone.hi);
    const bottom = Math.min(lo, zone.lo);
    if (top - bottom <= (hi - lo) * ZONE_FIT) {
      lo = bottom;
      hi = top;
    } else {
      const price = isNum(coin.price) ? coin.price : coin.open24 * (1 + pts[pts.length - 1] / 100);
      const up = Math.min(row.zone.lo, row.zone.hi) > price;
      const gap = up ? Math.min(row.zone.lo, row.zone.hi) / price - 1 : 1 - Math.max(row.zone.lo, row.zone.hi) / price;
      edge = { up, pct: Math.max(0, gap * 100) };
    }
  }
  const margin = (hi - lo) * 0.05;
  lo -= margin;
  hi += margin;
  const f1 = (v) => Number(v.toFixed(1));
  const y = (v) => pad + (h - 2 * pad) * (1 - (v - lo) / (hi - lo));
  const n = pts.length;
  const x = (i) => 1 + Math.min(n - 1, Math.max(0, i)) * (w - 4) / (n - 1);
  const last = n - 1;
  const out = {
    line: pts.map((v, i) => `${f1(x(i))},${f1(y(v))}`).join(' '),
    zeroY: f1(y(0)), lastX: f1(x(last)), lastY: f1(y(pts[last])), edge, band: null, mark: null,
  };
  if (zone && !edge) {
    const top = y(zone.hi);
    out.band = { y: f1(top), h: f1(Math.max(1.5, y(zone.lo) - top)) };
  }
  if (mark && isNum(mark.at) && isNum(mark.price) && isNum(coin.t0) && coin.step_ms > 0 && mark.at >= coin.t0) {
    const at = (mark.at - coin.t0) / coin.step_ms;
    out.mark = { x: f1(x(at)), y: f1(y((mark.price / coin.open24 - 1) * 100)), up: mark.side > 0 };
  }
  return out;
}

/** La marca de la señal de un cuadro (la de ahora o la reciente, también si está a punto otra vez): { at, price, side } o null */
export function signalMark(item) {
  const step = TF_MS[item?.row?.tf];
  if (!step) return null;
  if (item.stage === 'signal' && isNum(item.row.t) && isNum(item.row.close)) return { at: item.row.t + step, price: item.row.close, side: item.row.side };
  const s = item.recent?.signal;
  if (s && isNum(s.t) && isNum(s.close)) return { at: isNum(s.known_at) ? s.known_at : s.t + step, price: s.close, side: s.side };
  return null;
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
