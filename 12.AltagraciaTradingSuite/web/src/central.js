// Textos y cuentas de la central de estrategias en vivo (sin React, para probarlos con node): lo armado, los semáforos
// y las señales. El servidor evalúa (kitchen_watch.py) y la página solo muestra.

export const TF_MS = { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000 };
export const LIVE_TFS = Object.keys(TF_MS);
const SYMBOL_RE = /^[A-Z0-9]{2,20}USDT$/;

export const sideText = (side) => (side > 0 ? 'largo' : side < 0 ? 'corto' : '');
const bars = (n) => (n === 1 ? '1 vela' : `${n} velas`);

/** Las velas cerradas de un marco a esa hora: la que está en curso no va al motor */
export function closedCandles(candles, tf, now = Date.now()) {
  const step = TF_MS[tf];
  if (!Array.isArray(candles) || !step) return [];
  let end = candles.length;
  while (end > 0 && candles[end - 1].timestamp + step > now) end -= 1;
  return end === candles.length ? candles : candles.slice(0, end);
}

/** Una lista escrita a mano ("btc, ETHUSDT sol") como monedas de Bybit: { symbols, bad } */
export function parseSymbols(text) {
  const symbols = [];
  const bad = [];
  for (const raw of String(text || '').toUpperCase().split(/[\s,;]+/).filter(Boolean)) {
    const symbol = raw.endsWith('USDT') ? raw : `${raw}USDT`;
    if (!SYMBOL_RE.test(symbol)) bad.push(raw);
    else if (!symbols.includes(symbol)) symbols.push(symbol);
  }
  return { symbols, bad };
}

/**
 * Las monedas que se ofrecen para armar, por grupo (28/11): primero las de la suite (las de la Watchlist) y después las
 * de cada lista del scanner que no están en la suite. Una moneda sale una sola vez. Una ya elegida que no está en
 * ningún grupo (salió del scanner) queda en «Otras elegidas», para poder quitarla.
 * lists: [{ id, name, symbols: [...] o null si el scanner no respondió }].
 */
export function coinGroups(suite, lists, chosen = []) {
  const seen = new Set();
  const take = (symbols) => (symbols || []).filter(symbol => typeof symbol === 'string' && SYMBOL_RE.test(symbol) && !seen.has(symbol) && seen.add(symbol));
  const groups = [{ id: 'suite', name: 'De la suite (Watchlist)', symbols: take(suite), note: '' }];
  for (const list of lists || []) {
    const symbols = take(list.symbols);
    groups.push({
      id: list.id, name: `Scanner · ${list.name}`, symbols,
      note: list.symbols === null ? 'el scanner no respondió' : !symbols.length ? 'ninguna fuera de la suite ahora' : 'no se graban: sus bloques de order flow no cuentan'
    });
  }
  const rest = take(chosen);
  if (rest.length) groups.push({ id: 'otras', name: 'Otras elegidas', symbols: rest, note: 'ya no están en las listas' });
  return groups;
}

/** La lista con esa moneda puesta o quitada, sin pasar del tope */
export function toggleCoin(chosen, symbol, max = 60) {
  const list = Array.isArray(chosen) ? chosen : [];
  if (list.includes(symbol)) return list.filter(item => item !== symbol);
  return list.length >= max ? list : [...list, symbol];
}

/** Lo armado de una estrategia guardada */
export const armedOf = (armed, strategyId) => (armed || []).filter(item => item.strategy === strategyId);

export function armedText(item) {
  const coins = item.symbols === 'all' ? 'todas las monedas de la suite'
    : item.symbols.length <= 4 ? item.symbols.join(', ') : `${item.symbols.slice(0, 3).join(', ')} y ${item.symbols.length - 3} más`;
  return `versión ${item.v} · ${item.tf} · ${coins}`;
}

// ---------- Semáforos: por etapas, no con un porcentaje ----------
// Cada luz: 'on' (se cumple), 'near' (cerca o a medias), 'off' (no) o 'none' (la estrategia no tiene esa capa)

export function contextLight(row) {
  const c = row.context;
  if (!c?.has) return { light: 'none', text: 'sin contexto' };
  return c.ok ? { light: 'on', text: `se cumple hace ${bars(c.bars)}` } : { light: 'off', text: 'no se cumple' };
}

export function zoneLight(row) {
  const z = row.zone;
  if (!z?.has) return { light: 'none', text: 'sin zona' };
  const far = z.distAtr === null || z.distAtr === undefined ? 'sin zona vigente' : `a ${z.distAtr} ATR`;
  // «Sale de la zona» (28/11): lleno si ya salió; claro mientras sigue en ella, que es lo que se espera
  if (z.rel === 'out') {
    if (z.left) return { light: 'on', text: 'salió de la zona' };
    return z.touch ? { light: 'near', text: 'en la zona: falta que salga' } : { light: 'off', text: `fuera, sin haber estado · ${far}` };
  }
  if (z.touch) return { light: 'on', text: 'tocando la zona' };
  if (z.near) return { light: z.ok ? 'on' : 'near', text: `cerca · ${far}` };
  return { light: 'off', text: `lejos · ${far}` };
}

/** Cuánto lleva un paso sin cumplir: "1 de 3 bloques juntos", o '' si no lleva ninguno (o el servidor no lo dice) */
export function stepPart(step) {
  if (!step || step.live || !(step.have > 0) || !(step.need > 0)) return '';
  // Con todos los que pide y aun así sin cumplir: lo que falta es lo de antes (el contexto, la zona o el paso anterior)
  if (step.have >= step.need) return 'sus bloques ya están juntos: falta lo anterior (contexto, zona o el paso de antes)';
  return `${step.have} de ${step.need} ${step.need === 1 ? 'bloque' : 'bloques'} juntos`;
}

export function triggerLight(row) {
  const total = row.stepsTotal || 0;
  if (!total) return { light: 'none', text: 'sin gatillo' };
  if (row.signal) return { light: 'on', text: `señal de ${sideText(row.side)}` };
  const live = row.stepsLive || 0;
  if (!live) {
    const part = stepPart(row.steps?.[0]);
    return part ? { light: 'near', text: `paso 0 de ${total} · el paso 1 lleva ${part}` } : { light: 'off', text: `paso 0 de ${total}` };
  }
  const step = row.steps?.[live - 1];
  const left = step?.left;
  const plazo = left === null || left === undefined ? '' : ` · le ${left === 1 ? 'queda 1 vela' : `quedan ${left} velas`}`;
  return { light: 'near', text: `paso ${live} de ${total}${plazo}${row.near ? ' · a punto' : ''}` };
}

/** Lo que el servidor no pudo contar en una fila, en palabras */
export function unavailableText(row) {
  const list = row.unavailable || [];
  if (!list.length) return '';
  const page = list.filter(item => item.why === 'page').length;
  const flow = list.length - page;
  const parts = [];
  if (page) parts.push(`${page === 1 ? '1 bloque lee' : `${page} bloques leen`} una serie del gráfico que el servidor no pudo armar`);
  if (flow) parts.push(`${flow === 1 ? '1 bloque' : `${flow} bloques`} de order flow sin datos`);
  return `${parts.join(' y ')}: no ${list.length === 1 ? 'cuenta' : 'cuentan'}.`;
}

/** Lo más avanzado primero: la señal, después los pasos cumplidos y vigentes, después el escenario armado */
export const sortRows = (rows) => [...(rows || [])].sort((a, b) => (b.rank ?? -1) - (a.rank ?? -1)
  || String(a.symbol).localeCompare(String(b.symbol)) || String(a.name).localeCompare(String(b.name)) || (b.side || 0) - (a.side || 0));

/** Lo que se hizo con una señal, en palabras (la semiautomática del paso 4; sin ella, solo se registró) */
export function actionText(signal) {
  const action = (signal.actions || []).find(item => item.kind === 'auto') || null;
  if (!action) return 'solo se registró';
  if (action.status === 'sent') return `orden enviada al bot${action.order_id ? ` (${action.order_id})` : ''}`;
  if (action.status === 'unknown') return `orden sin confirmar: revisa Bybit antes de reintentar (${action.why || 'sin respuesta'})`;
  if (action.status === 'failed') return `el bot no la aceptó: ${action.why || 'sin motivo'}`;
  return `solo avisó: ${action.why || 'sin ticket'}`;
}

/** Las señales que todavía no se avisaron: posteriores a la última vista. La primera lectura no avisa nada */
export function freshSignals(signals, lastSeen) {
  const newest = (signals || []).reduce((m, s) => Math.max(m, s.detected_at || 0), 0);
  if (lastSeen === null || lastSeen === undefined) return { fresh: [], lastSeen: newest };
  return { fresh: (signals || []).filter(s => (s.detected_at || 0) > lastSeen).reverse(), lastSeen: Math.max(lastSeen, newest) };
}

// ---------- El ticket de la semiautomática ----------
export const TICKET_DEFAULT = { sides: 'both', sizeMode: 'risk', amount: 10, stop: 'atr', atr: 1.5, buf: 0.1, rr: 2 };
const STOP_TEXT = { swing: (t) => `stop en el swing anterior (${t.buf} ATR de aire)`, atr: (t) => `stop a ${t.atr} ATR de la entrada`, candle: (t) => `stop detrás de la vela de la señal (${t.buf} ATR de aire)`, zone: (t) => `stop en el borde lejano de la zona (${t.buf} ATR de aire)` };

/** El ticket en una línea: qué opera, cuánto y con qué salida */
export function ticketText(ticket) {
  const sides = ticket.sides === 'long' ? 'solo largos' : ticket.sides === 'short' ? 'solo cortos' : 'largos y cortos';
  const size = ticket.sizeMode === 'risk' ? `arriesga ${ticket.amount} USDT` : `${ticket.amount} USDT de posición`;
  return `${sides} · ${size} · ${(STOP_TEXT[ticket.stop] || STOP_TEXT.atr)(ticket)} · objetivo ${ticket.rr}R`;
}

/** El ticket de una estrategia armada en una moneda, si lo hay */
export const ticketOf = (tickets, arm, symbol) => (tickets || []).find(ticket => ticket.arm === arm && ticket.symbol === symbol) || null;

/** Un ticket nuevo parte de la capa «Salida» de la estrategia guardada, si la trae */
export function ticketFromExit(exit) {
  const out = { ...TICKET_DEFAULT };
  if (!exit || typeof exit !== 'object') return out;
  if (['atr', 'candle', 'zone', 'swing'].includes(exit.stop)) out.stop = exit.stop;
  if (exit.sizeMode === 'fixed' || exit.sizeMode === 'risk') out.sizeMode = exit.sizeMode;
  for (const key of ['atr', 'buf', 'rr', 'amount']) if (Number.isFinite(exit[key]) && exit[key] > 0) out[key] = exit[key];
  if (exit.buf === 0) out.buf = 0;
  return out;
}

/** Una fila por estrategia armada y moneda (los lados van juntos): para poner el ticket una sola vez */
export function groupRows(rows) {
  const groups = new Map();
  for (const row of sortRows(rows)) {
    const key = `${row.arm}|${row.symbol}`;
    if (!groups.has(key)) groups.set(key, { key, arm: row.arm, symbol: row.symbol, name: row.name, v: row.v, tf: row.tf, strategy: row.strategy, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.values()];
}

// ---------- Guardadas y armadas ----------
/**
 * Las estrategias guardadas con lo que tienen armado: los semáforos solo muestran lo armado, así que una guardada sin
 * armar tiene que verse en algún lado, con cómo armarla. Las que no tienen nada armado van primero.
 */
export function savedWithArmed(strategies, armed) {
  return (strategies || [])
    .filter(item => Array.isArray(item.versions) && item.versions.length)
    .map(item => ({ item, last: item.versions[item.versions.length - 1].v, armed: armedOf(armed, item.id) }))
    .sort((a, b) => (a.armed.length ? 1 : 0) - (b.armed.length ? 1 : 0) || String(a.item.name).localeCompare(String(b.item.name)));
}

// ---------- El semáforo de cuadros ----------
/**
 * Los cuadros del semáforo de una fila (una estrategia, una moneda y un lado), de arriba abajo, como las filas que la
 * cocina pinta bajo las velas: la señal, el contexto, la zona y un cuadro por paso del gatillo. Cada uno: `tone` (de
 * qué capa es: su color), `state` ('on' lleno, 'near' claro, 'off' vacío) y `text` (lo que dice al pasar el mouse).
 * Una capa que la estrategia no tiene no lleva cuadro.
 */
export function semaphoreCells(row) {
  if (!row?.ready) return [];
  const cells = [];
  const state = (light) => (light === 'on' ? 'on' : light === 'near' ? 'near' : 'off');
  cells.push({ key: 'signal', tone: 'signal', shape: 'triangle', state: row.signal ? 'on' : row.near ? 'near' : 'off',
    text: row.signal ? `Señal de ${sideText(row.side)}` : row.near ? 'A punto: falta el último paso' : 'Sin señal' });
  const context = contextLight(row);
  if (context.light !== 'none') cells.push({ key: 'context', tone: 'context', state: state(context.light), text: `Contexto: ${context.text}` });
  const zone = zoneLight(row);
  if (zone.light !== 'none') cells.push({ key: 'zone', tone: 'zone', state: state(zone.light), text: `Zona: ${zone.text}` });
  const total = row.stepsTotal || 0;
  (row.steps || []).forEach((step, index) => {
    // Un paso cumplido y a tiempo va lleno; el que sigue a uno cumplido va claro: es el que se está esperando
    const waiting = !step.live && index > 0 && row.steps[index - 1].live;
    const left = step.live && step.left !== null && step.left !== undefined && index < total - 1
      ? ` · al siguiente le ${step.left === 1 ? 'queda 1 vela' : `quedan ${step.left} velas`}` : '';
    // Un paso a medias (ya se juntaron algunos de sus bloques) también va claro, y dice cuántos lleva
    const part = stepPart(step);
    cells.push({ key: `step${index}`, tone: 'step', state: step.live ? 'on' : waiting || part ? 'near' : 'off',
      text: `Paso ${index + 1} de ${total}: ${step.live ? `cumplido${left}` : `${waiting ? 'se espera' : 'sin cumplir'}${part ? ` · ${part}` : ''}`}` });
  });
  return cells;
}

/** Una fila en una línea, para leerla junto a su semáforo: el lado y cada capa */
export function rowSummary(row) {
  if (!row?.ready) return '';
  const parts = [];
  const context = contextLight(row);
  if (context.light !== 'none') parts.push(`contexto: ${context.text}`);
  const zone = zoneLight(row);
  if (zone.light !== 'none') parts.push(`zona: ${zone.text}`);
  parts.push(`gatillo: ${triggerLight(row).text}`);
  return parts.join(' · ');
}
