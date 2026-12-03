// El tablero de los Semáforos (29/11/2026, fase 4 del rediseño): la etapa de cada estrategia en cada moneda, el mapa de
// proximidad, los grupos (señal, a punto, en marcha, esperando), las luces con su nombre, lo que se hizo con cada señal
// y los próximos cierres. Sin React, para probarlo con node (tests/centralboard.test.mjs). Las luces y los textos de
// cada capa siguen saliendo de central.js; el servidor evalúa (kitchen_watch.py).
import { TF_MS, accountRule, armedOf, contextLight, semaphoreCells, triggerLight, zoneLight } from './central.js';
import { clockText, colombiaDay, dayMonth, fixed, num } from './ux.js';

// De lo más avanzado a lo menos: la etapa de una fila y su lugar
export const STAGE_RANK = { signal: 7, near: 6, trigger: 5, zone: 4, close: 3, context: 2, far: 1, nodata: 0, loading: 0, wait: -1 };

/** Bloques que no cuentan solo porque el servidor todavía lee sus trades (order flow «detectando…») */
const loadingOnly = (row) => (row.unavailable || []).length > 0 && row.unavailable.every(u => u?.why === 'loading');

/** La etapa más avanzada de una fila (una estrategia, una moneda y un lado) */
export function stageOf(row) {
  if (!row?.ready) return row?.error ? 'nodata' : 'wait';
  if ((row.unavailable || []).length && !row.signal) return loadingOnly(row) ? 'loading' : 'nodata';
  if (row.signal) return 'signal';
  if (row.near) return 'near';
  if ((row.stepsLive || 0) > 0) return 'trigger';
  const zone = zoneLight(row).light;
  if (zone === 'on') return 'zone';
  if (zone === 'near') return 'close';
  if (contextLight(row).light === 'on') return 'context';
  return 'far';
}

const arrow = (side) => (side > 0 ? '▲' : side < 0 ? '▼' : '');

/** El texto corto de una etapa, para la celda del mapa */
export function stageLabel(stage, row) {
  if (stage === 'signal') return `señal ${arrow(row?.side)}`.trim();
  if (stage === 'near') return `a punto ${arrow(row?.side)}`.trim();
  if (stage === 'trigger') return `paso ${row?.stepsLive || 0}/${row?.stepsTotal || 0}`;
  return { zone: 'zona', close: 'cerca', context: 'contexto', far: 'lejos', nodata: 'sin datos', loading: 'leyendo…', wait: '…' }[stage] || '—';
}

/**
 * El mapa de proximidad: una fila por estrategia armada (arm) y una columna por moneda, con la etapa más avanzada de
 * sus dos lados. Las monedas, de la más avanzada a la menos. cell(arm, symbol) → { stage, label, row } o null
 */
export function proximityMap(rows) {
  const arms = new Map();
  const cells = new Map();
  const best = new Map();
  for (const row of rows || []) {
    if (!arms.has(row.arm)) arms.set(row.arm, { arm: row.arm, name: row.name, v: row.v, tf: row.tf, strategy: row.strategy, symbols: new Set() });
    arms.get(row.arm).symbols.add(row.symbol);
    const stage = stageOf(row);
    const key = `${row.arm}|${row.symbol}`;
    const have = cells.get(key);
    if (!have || STAGE_RANK[stage] > STAGE_RANK[have.stage]) cells.set(key, { stage, label: stageLabel(stage, row), row });
    best.set(row.symbol, Math.max(best.get(row.symbol) ?? -2, STAGE_RANK[stage]));
  }
  const symbols = [...best.keys()].sort((a, b) => best.get(b) - best.get(a) || a.localeCompare(b));
  return {
    arms: [...arms.values()].map(a => ({ ...a, count: a.symbols.size })),
    symbols,
    cell: (arm, symbol) => cells.get(`${arm}|${symbol}`) || null,
  };
}

export const BUCKETS = [['signal', 'Señal'], ['near', 'A punto'], ['trigger', 'En marcha'], ['waiting', 'Esperando']];
const bucketOf = (stage) => (stage === 'signal' || stage === 'near' || stage === 'trigger' ? stage : 'waiting');

/** Las filas por grupo, lo más avanzado primero; y cuántas hay en cada uno */
export function boardBuckets(rows) {
  const groups = Object.fromEntries(BUCKETS.map(([id]) => [id, []]));
  for (const row of rows || []) groups[bucketOf(stageOf(row))].push(row);
  for (const list of Object.values(groups)) list.sort((a, b) => STAGE_RANK[stageOf(b)] - STAGE_RANK[stageOf(a)] || String(a.symbol).localeCompare(String(b.symbol)));
  return { groups, counts: Object.fromEntries(Object.entries(groups).map(([id, list]) => [id, list.length])) };
}

/** Una distancia en ATR, corta: «0.4 ATR», «12 ATR», «>99 ATR» (una zona fija de otra moneda queda a miles) */
const atrShort = (d) => `${d >= 100 ? '>99' : d >= 10 ? Math.round(d) : d} ATR`;
const atrWords = (d) => (d >= 100 ? 'más de 99 ATR' : atrShort(d));
const hasDist = (z) => z?.distAtr !== null && z?.distAtr !== undefined;

/** El texto corto de la zona junto a su luz: «tocando», «0.2 ATR», «salió» */
export function zoneShort(row) {
  const z = row?.zone;
  if (!z?.has) return '';
  if (z.rel === 'out') return z.left ? 'salió' : z.touch ? 'en la zona' : hasDist(z) ? atrShort(z.distAtr) : 'sin zona';
  if (z.touch) return 'tocando';
  return hasDist(z) ? atrShort(z.distAtr) : 'sin zona';
}

/** Las luces de una fila por columna (contexto, zona, pasos y señal), cada una 'on' | 'near' | 'off' | 'none' y su texto */
export function rowLights(row) {
  // Sin la primera revisión todavía no se sabe nada: ni «no tiene» ni vacío
  if (!row?.ready) {
    const wait = { state: 'wait', text: 'Esperando la primera revisión' };
    return { context: wait, zone: { ...wait, short: '' }, steps: [], stepText: '', signal: { state: 'off', text: wait.text } };
  }
  const cells = semaphoreCells(row);
  const find = (key) => cells.find(c => c.key === key) || null;
  const steps = cells.filter(c => c.key.startsWith('step'));
  return {
    context: find('context') ? { state: find('context').state, text: find('context').text } : { state: 'none', text: 'La estrategia no tiene contexto' },
    zone: find('zone') ? { state: find('zone').state, text: find('zone').text, short: zoneShort(row) } : { state: 'none', text: 'La estrategia no tiene zona', short: '' },
    steps: steps.map(c => ({ state: c.state, text: c.text })),
    stepText: `${row.stepsLive || 0}/${row.stepsTotal || steps.length}`,
    signal: find('signal') ? { state: find('signal').state, text: find('signal').text } : { state: 'off', text: '' },
  };
}

/** «Cómo va» en una línea: lo que falta o lo que pasó */
export function howText(row) {
  if (!row?.ready) return row?.error ? `Error: ${row.error}` : `Esperando ${row?.waiting || 'la primera revisión'}`;
  if ((row.unavailable || []).length && !row.signal) {
    return loadingOnly(row) ? 'Leyendo los trades de sus bloques de order flow…' : 'Hay bloques sin datos en vivo: no puede dar señal';
  }
  if (row.signal) return `Señal en la vela de las ${clockText(row.t)}`;
  const total = row.stepsTotal || 0;
  const live = row.stepsLive || 0;
  const step = row.steps?.[live - 1];
  const left = step?.left === null || step?.left === undefined ? '' : ` · le ${step.left === 1 ? 'queda 1 vela' : `quedan ${step.left} velas`}`;
  if (row.near) return `Falta el paso ${live + 1} de ${total}${left}`;
  if (live > 0) return `Paso ${live} de ${total}${left}`;
  const z = zoneLight(row);
  const c = contextLight(row);
  if (c.light === 'off') return 'Falta el contexto';
  const dist = row.zone?.rel !== 'out' && hasDist(row.zone) ? `: a ${atrWords(row.zone.distAtr)}` : '';
  if (z.light === 'off') return `Lejos de la zona${dist}`;
  if (z.light === 'near') return `Cerca de la zona${dist}`;
  const t = triggerLight(row).text;
  return t.startsWith('paso 0') ? 'Esperando el paso 1' + (t.includes('lleva') ? ` (${t.split('lleva ')[1]})` : '') : t;
}

// ---------- Señales ----------

/** Los textos del servidor llegan sin tildes: aquí se escriben con ellas */
const ACCENTS = [
  [/\besta\b/g, 'está'], [/\bsemiautomatica\b/g, 'semiautomática'], [/\bsenal\b/g, 'señal'], [/\bllego\b/g, 'llegó'],
  [/\bhabia\b/g, 'había'], [/\bordenes\b/g, 'órdenes'], [/\balejo\b/g, 'alejó'], [/\bacepto\b/g, 'aceptó'], [/\bposicion\b/g, 'posición'],
  [/\bmas\b/g, 'más'], [/\bdia\b/g, 'día'], [/\bautomatica\b/g, 'automática'], [/\babrio\b/g, 'abrió'], [/\bversion\b/g, 'versión'],
  [/\bcual\b/g, 'cuál'],
];
export const whyText = (why) => ACCENTS.reduce((text, [re, to]) => text.replace(re, to), String(why || ''));

// Lo que no es un freno sino la regla: el ticket o el interruptor apagados, el lado del ticket, la central solo en una
// cuenta Demo (o paper) sin el permiso de Real, y largo y corto en la misma vela (02/12: ninguno abre, como el
// backtesting global)
const WARN_ONLY = /ticket est[aá] apagado|semiautom[aá]tica est[aá] apagada|ticket solo opera|central solo opera|misma vela/;

/**
 * Lo que se hizo con una señal: { kind: 'sent' | 'unknown' | 'failed' | 'warned' | 'braked', pill, tone, text }.
 * Sin ticket, o con el ticket o la semiautomática apagados, solo avisó; los frenos (tarde, hueco, tope, precio lejos,
 * posición abierta…) la frenaron
 */
export function signalAction(signal) {
  const actions = signal?.actions || [];
  // La de la semiautomática (kitchen_auto.py) dice qué pasó con la orden; la del celular solo si se avisó allá
  const action = actions.find(a => a.kind === 'auto') || null;
  const phone = actions.some(a => a.kind === 'mobile' && a.status === 'pushed');
  const out = (kind, pill, tone, text) => ({ kind, pill, tone, text, phone });
  if (!action) return out('warned', 'SOLO AVISÓ', 'neutral', 'no tiene ticket');
  const why = whyText(action.why);
  if (action.status === 'sent') {
    return out('sent', 'ORDEN ENVIADA', 'up', [orderText(action) || 'el bot la aceptó', action.via === 'auto' && 'automática'].filter(Boolean).join(' · '));
  }
  if (action.status === 'unknown') return out('unknown', 'SIN CONFIRMAR', 'warn', `revisa Bybit antes de reintentar · ${why || 'sin respuesta'}`);
  if (action.status === 'failed') return out('failed', 'RECHAZADA', 'down', why || 'el bot no la aceptó');
  if (WARN_ONLY.test(action.why || '') || WARN_ONLY.test(why)) return out('warned', 'SOLO AVISÓ', 'neutral', why);
  return out('braked', 'FRENADA', 'warn', why || 'un freno la detuvo');
}

/** Un precio con los decimales que trae (el cierre de la vela, el stop y el objetivo ya van al tick de la moneda) */
export function naturalPrice(v) {
  const n = num(v);
  if (n === null) return '—';
  const text = String(Math.abs(n));
  const decimals = /e-/i.test(text) ? Number(text.split(/e-/i)[1]) : (text.split('.')[1] || '').length;
  return fixed(n, Math.min(8, decimals));
}

/** La orden que salió, en una línea: «0.12 a mercado · SL 2,398 · TP 2,499.4» */
export function orderText(action) {
  const parts = [];
  // La cantidad, con 6 cifras significativas (02/12, como en App 1): la anotada es la de la cuenta, con todos sus decimales
  if (num(action?.quantity) !== null) parts.push(`${Number(num(action.quantity).toPrecision(6))} a mercado`);
  if (num(action?.stop) !== null) parts.push(`SL ${naturalPrice(action.stop)}`);
  if (num(action?.target) !== null) parts.push(`TP ${naturalPrice(action.target)}`);
  return parts.join(' · ');
}

/** Las señales de hoy (día de Colombia) y cuántas de cada clase */
export function signalsToday(signals, now = Date.now()) {
  const today = colombiaDay(now);
  const list = (signals || []).filter(s => num(s.known_at) && colombiaDay(s.known_at) === today);
  const counts = { sent: 0, warned: 0, braked: 0, unknown: 0, failed: 0 };
  for (const s of list) counts[signalAction(s).kind] += 1;
  return { list, counts };
}

/** Cuándo cierra la próxima vela de cada marco armado, y cuánto de la vela ya pasó (0 a 1) */
export function nextCloses(tfs, now = Date.now()) {
  return [...new Set(tfs || [])].filter(tf => TF_MS[tf]).sort((a, b) => TF_MS[a] - TF_MS[b]).map(tf => {
    const step = TF_MS[tf];
    const at = Math.floor(now / step) * step + step;
    return { tf, at, inMin: Math.max(0, Math.round((at - now) / 60000)), progress: 1 - (at - now) / step };
  });
}

// ---------- Estrategias ----------

/** Cuándo, corto: «hoy 17:30», «ayer 09:15» o «26 nov 10:00» (días de Colombia) */
export function whenText(ms, now = Date.now()) {
  if (!num(ms)) return '—';
  const day = colombiaDay(ms);
  if (day === colombiaDay(now)) return `hoy ${clockText(ms)}`;
  if (day === colombiaDay(now - 86400000)) return `ayer ${clockText(ms)}`;
  return `${dayMonth(ms)} ${clockText(ms)}`;
}

/**
 * Una tarjeta por estrategia guardada: lo armado, sus tickets (listos y apagados), sus señales de los últimos 7 días
 * (por día, del más viejo al más nuevo) y la última
 */
export function strategyCards(saved, armed, tickets, signals, now = Date.now()) {
  const days = Array.from({ length: 7 }, (_, i) => colombiaDay(now - (6 - i) * 86400000));
  return (saved || []).map(entry => {
    const arms = armedOf(armed, entry.item.id);
    const armIds = new Set(arms.map(a => a.id));
    const own = (tickets || []).filter(t => armIds.has(t.arm));
    const mine = (signals || []).filter(s => s.strategy === entry.item.id || armIds.has(s.arm));
    const perDay = days.map(day => mine.filter(s => num(s.known_at) && colombiaDay(s.known_at) === day).length);
    const last = mine.reduce((a, s) => (!a || (s.known_at || 0) > (a.known_at || 0) ? s : a), null);
    return { ...entry, arms, ticketsOn: own.filter(t => t.on).length, ticketsOff: own.filter(t => !t.on).length, signals7: perDay.reduce((a, b) => a + b, 0), perDay,
      lastSignal: last, lastWhen: last ? whenText(last.known_at, now) : '' };
  });
}

/** Lo que se ve según los filtros: marco, moneda y «solo lo cercano» (de «cerca de la zona» hacia arriba) */
export function filterRows(rows, { tf = 'all', symbol = 'all', near = false } = {}) {
  return (rows || []).filter(row => (tf === 'all' || row.tf === tf) && (symbol === 'all' || row.symbol === symbol)
    && (!near || STAGE_RANK[stageOf(row)] >= STAGE_RANK.close));
}

const short = (symbol) => String(symbol || '').replace(/USDT$/, '');

/** Las monedas de lo armado en palabras: «BTC, ETH y SOL», «BTC, ETH, SOL y 3 más» o «todas las de la suite (21)» */
export function coinsText(symbols, suiteCount = null) {
  if (symbols === 'all') return `todas las de la suite${Number.isFinite(suiteCount) ? ` (${suiteCount})` : ''}`;
  const list = (symbols || []).map(short);
  if (!list.length) return 'ninguna moneda';
  if (list.length === 1) return list[0];
  if (list.length <= 4) return `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
  return `${list.slice(0, 3).join(', ')} y ${list.length - 3} más`;
}

/** El vigilante en una tarjeta: { value, sub, round }. coins: las monedas distintas que se vigilan */
export function watcherText(status, round = null, closes = [], now = Date.now(), coins = null) {
  if (!status) return { value: '—', sub: 'Leyendo…', round: '' };
  const n = Number.isFinite(coins) ? coins : status.pairs;
  const what = `${status.armed === 1 ? '1 estrategia' : `${status.armed} estrategias`} en ${n === 1 ? '1 moneda' : `${n} monedas`}`;
  if (status.other_process) return { value: 'otro proceso', sub: 'otra copia de la suite vigila esta carpeta', round: '' };
  if (!status.armed) return { value: 'nada armado', sub: 'arma una estrategia en «Estrategias»', round: '' };
  if (!status.watching) return { value: 'detenido', sub: what, round: '' };
  const next = closes[0];
  const last = round?.at ? `vuelta ${clockText(round.at)}` : 'sin vuelta todavía';
  return { value: 'vigilando', sub: what, round: `${last}${next ? ` · próxima ${clockText(next.at)}` : ''}`, ago: round?.at ? now - round.at : null };
}

/**
 * Lo que va a pasar al armar, en líneas: [{ text, account }]. Con account, la página pone después la cuenta activa en
 * negrita. replaced: lo armado antes que se desarma (otra versión u otro marco), con sus tickets. automatic (02/12): la
 * salida de la versión en palabras, si se arma en automática (keep: los tickets que siguen mandando en sus monedas).
 * real: el permiso de operar en Real; account: la cuenta activa del bot (accountInfo)
 */
export function armPlan({ v, tf, symbols, suiteCount = null, ticket = null, tickets = 0, keep = 0, autoOn = false, replaced = null, automatic = null,
  real = false, account = null, now = Date.now() }) {
  const close = nextCloses([tf], now)[0];
  const count = symbols === 'all' ? suiteCount : (symbols || []).length;
  const lines = [
    { text: `El servidor evaluará la versión ${v} en ${tf}, en ${coinsText(symbols, suiteCount)}, desde la vela que cierra a las ${close ? clockText(close.at) : '—'}. Lo de antes no cuenta.` },
    { text: 'Cada señal aparece en el tablero, queda anotada y avisa en Windows.' },
  ];
  if (replaced) lines.push({ text: `Se desarma lo armado antes (versión ${replaced.v} en ${replaced.tf})${replaced.tickets ? ` y se quitan sus ${replaced.tickets === 1 ? 'ticket' : `${replaced.tickets} tickets`}` : ''}.` });
  if (automatic && !ticket) {
    const many = Number.isFinite(count) && count > 1 ? `, en cualquiera de sus ${count} monedas` : '';
    lines.push({ text: `En automática, cada señal que pase los frenos envía sola una orden a mercado con la salida de la versión ${v} (${automatic})${many}, a`, account: true });
    lines.push({ text: accountRule(real, account) });
    if (keep > 0) lines.push({ text: `${keep === 1 ? 'La moneda con ticket sigue con su ticket' : `Las ${keep} monedas con ticket siguen con su ticket`}.` });
    if (!autoOn) lines.push({ text: 'El interruptor general (la semiautomática) está apagado: nada se envía hasta encenderlo en el tablero.' });
    return lines;
  }
  if (ticket) {
    const sides = ticket.sides === 'long' ? 'de largo ' : ticket.sides === 'short' ? 'de corto ' : '';
    const many = Number.isFinite(count) && count > 1 ? ` (un ticket en cada una de sus ${count} monedas)` : '';
    lines.push({ text: `Con el ticket${many} y la semiautomática encendida, una señal ${sides}que pase los frenos envía sola una orden a mercado, con su stop y su objetivo, a`, account: true });
    lines.push({ text: accountRule(real, account) });
    if (!autoOn) lines.push({ text: 'La semiautomática está apagada: nada se envía hasta encenderla en el tablero.' });
  } else if (keep > 0) {
    lines.push({ text: `${keep === 1 ? 'Su ticket se conserva' : `Sus ${keep} tickets se conservan`} en las monedas que siguen armadas.` });
  } else if (!tickets) {
    lines.push({ text: 'Sin ticket, las señales solo avisan: no se envía ninguna orden.' });
  }
  return lines;
}

/** Un precio de cierre sin decimales de más */
export const closeText = naturalPrice;
