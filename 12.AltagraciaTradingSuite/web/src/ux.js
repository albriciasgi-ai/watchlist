// Textos y cuentas de la interfaz nueva del Bot, el Journal y los Semáforos (29/11/2026), sin React, para probarlos
// con node. Palabras en lugar de códigos (Buy → «Largo», BLOCKED_ORIGIN:ORDERFLOW → «Bloqueada: el origen Order Flow
// no está permitido»), cifras con su signo y horas de Colombia.

export const COLOMBIA_OFFSET = 5 * 3600000; // Colombia no cambia de hora: UTC−5 todo el año
export const DAY_MS = 86400000;
const MINUS = '−';

export const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Una cifra con separador de miles (coma) y punto decimal, como Bybit: 10,482.17 */
export function fixed(v, digits = 2) {
  const n = num(v);
  if (n === null) return '—';
  const text = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return n < 0 && Number(text.replace(/,/g, '')) !== 0 ? `${MINUS}${text}` : text;
}

/** Con su signo siempre: +1.91, −4.34 (0.00 sin signo) */
export function signed(v, digits = 2) {
  const n = num(v);
  if (n === null) return '—';
  const text = fixed(Math.abs(n), digits);
  if (Number(text.replace(/,/g, '')) === 0) return text;
  return `${n > 0 ? '+' : MINUS}${text}`;
}

/** Signo de una cifra para su color: 1 gana, −1 pierde, 0 nada */
export const tone = (v) => {
  const n = num(v);
  return n === null || n === 0 ? 0 : n > 0 ? 1 : -1;
};

export function decimalsOfTick(tick) {
  const n = num(tick);
  if (!(n > 0)) return null;
  const text = String(n);
  if (/e-/i.test(text)) return Number(text.split(/e-/i)[1]);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** Un precio con los decimales del tick de la moneda; sin tick, con 6 cifras significativas */
export function priceText(v, tick = null) {
  const n = num(v);
  if (n === null) return '—';
  const decimals = decimalsOfTick(tick);
  if (decimals !== null) return fixed(n, decimals);
  const abs = Math.abs(n);
  const guess = abs >= 1000 ? 1 : abs >= 100 ? 2 : abs >= 1 ? 3 : Math.min(8, Math.max(4, 3 - Math.floor(Math.log10(abs || 1))));
  return fixed(n, guess);
}

export const pctText = (v, digits = 2, withSign = false) => {
  const n = num(v);
  if (n === null) return '—';
  return `${withSign ? signed(n, digits) : fixed(n, digits)}%`;
};

export const rText = (v, digits = 2) => (num(v) === null ? 'sin R' : `${signed(v, digits)} R`);

const parts = (ms) => {
  const d = new Date(ms - COLOMBIA_OFFSET);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
};
const two = (n) => String(n).padStart(2, '0');
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** El día de Colombia de una hora: 'AAAA-MM-DD' */
export function colombiaDay(ms) {
  const p = parts(ms);
  return `${p.y}-${two(p.mo + 1)}-${two(p.d)}`;
}

/** Desde qué hora empieza el día de Colombia de esa hora */
export const dayStart = (ms) => Math.floor((ms - COLOMBIA_OFFSET) / DAY_MS) * DAY_MS + COLOMBIA_OFFSET;

export const clockText = (ms) => {
  if (!num(ms)) return '—';
  const p = parts(ms);
  return `${two(p.h)}:${two(p.mi)}`;
};

export const shortDate = (ms) => {
  if (!num(ms)) return '—';
  const p = parts(ms);
  return `${two(p.d)}/${two(p.mo + 1)} ${two(p.h)}:${two(p.mi)}`;
};

/** «sábado 29 nov · 11:06» */
export const longDate = (ms) => {
  const p = parts(ms);
  return `${WEEKDAYS[p.wd]} ${p.d} ${MONTHS[p.mo]} · ${two(p.h)}:${two(p.mi)}`;
};

/** «29 nov» */
export const dayMonth = (ms) => {
  const p = parts(ms);
  return `${p.d} ${MONTHS[p.mo]}`;
};

export const weekdayOf = (ms) => WEEKDAYS[parts(ms).wd];

/** «hace 5 min», «hace 2 h», «hace 3 d» */
export function timeAgo(ms, now = Date.now()) {
  const t = num(ms);
  if (!t) return '—';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.floor(h / 24)} d`;
}

/** «38 min», «1 h 12 min», «2 d 3 h» */
export function durationText(minutes) {
  const m = num(minutes);
  if (m === null) return '—';
  if (m < 60) return `${Math.max(0, Math.round(m))} min`;
  if (m < 1440) {
    const h = Math.floor(m / 60);
    const rest = Math.round(m - h * 60);
    return rest ? `${h} h ${two(rest)} min` : `${h} h`;
  }
  const d = Math.floor(m / 1440);
  const h = Math.round((m - d * 1440) / 60);
  return h ? `${d} d ${h} h` : `${d} d`;
}

/**
 * Una hora de Bybit o del bot en ms: ms, segundos (los avisos críticos del bot usan time.time()), texto ISO o número
 * en texto. null si no se entiende
 */
export function toMs(value) {
  if (value === null || value === undefined || value === '') return null;
  const fromNumber = (n) => (Number.isFinite(n) ? (n < 1e11 ? Math.round(n * 1000) : n) : null);
  if (typeof value === 'number') return fromNumber(value);
  if (/^\d+(\.\d+)?$/.test(String(value))) return fromNumber(Number(value));
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

// ---------- Palabras en lugar de códigos ----------

/** 1 largo, −1 corto, 0 sin lado: acepta Buy/Sell, long/short, LONG/SHORT y 1/−1 */
export function sideSign(side) {
  if (side === 1 || side === -1) return side;
  const s = String(side || '').toLowerCase();
  if (s === 'buy' || s === 'long' || s === 'largo') return 1;
  if (s === 'sell' || s === 'short' || s === 'corto') return -1;
  return 0;
}
export const sideWord = (side) => (sideSign(side) > 0 ? 'Largo' : sideSign(side) < 0 ? 'Corto' : '—');

const ORIGIN_NAMES = { MANUAL: 'Panel', CENTRAL: 'Central', WATCHLIST: 'Watchlist', ORDERFLOW: 'Order Flow', ANALIZADOR: 'Analizador', ENTRENAMIENTO: 'Entrenamiento' };
export const ORIGIN_DOTS = { MANUAL: 'accent', CENTRAL: 'zone', WATCHLIST: 'block', ORDERFLOW: 'step', ANALIZADOR: 'ctx', ENTRENAMIENTO: 'accent' };
// cinta y velas: de dónde salió el llenado de una orden simulada de acciones (01/12/2026)
const SOURCE_NAMES = { SWING_DETECTOR: 'Swing', backend_realtime: 'patrones', MANUAL_TRADE: '', cinta: 'con la cinta', velas: 'con velas de 1 min' };

/** El origen de una orden o un trade en palabras, con el color de su punto: { label, dot } */
export function originInfo(origin, source = null, pattern = null) {
  const o = String(origin || '');
  if (o === 'externa') return { label: 'Externa', dot: 'faint', title: 'No la abrió el bot: Bybit a mano u otra app' };
  if (o === 'anterior') return { label: 'Anterior', dot: 'faint', title: 'Ya estaba abierta cuando el bot empezó el journal' };
  if (o === 'sin apertura') return { label: 'Sin apertura', dot: 'faint', title: 'El journal tiene su cierre pero no su apertura' };
  const name = ORIGIN_NAMES[o.toUpperCase()] || (o || 'Sin origen');
  let detail = '';
  if (o.toUpperCase() === 'CENTRAL' && pattern) detail = pattern;
  else if (source && SOURCE_NAMES[source] !== undefined) detail = SOURCE_NAMES[source];
  else if (source && source !== o) detail = String(source).toLowerCase();
  return { label: detail ? `${name} · ${detail}` : name, dot: ORIGIN_DOTS[o.toUpperCase()] || 'faint', title: [origin, source, pattern].filter(Boolean).join(' · ') };
}

export const ORIGIN_LIST = [
  ['WATCHLIST', 'Watchlist', 'El Swing de la Watchlist (App 2/7)'],
  ['CENTRAL', 'Central', 'La semiautomática de los Semáforos de la suite'],
  ['ANALIZADOR', 'Analizador', 'El Analizador (App 4/8)'],
  ['ORDERFLOW', 'Order Flow', 'Order Flow (App 5/9)'],
];

/** Lo que pasó con una alerta, en palabras: { kind: 'ok'|'blocked'|'skipped'|'rejected'|'error', text } */
export function alertResult(result) {
  const r = String(result || '');
  if (r === 'SUCCESS') return { kind: 'ok', text: 'Ejecutada' };
  if (r.startsWith('BLOCKED_ORIGIN')) {
    const origin = r.split(':')[1] || '';
    return { kind: 'blocked', text: `Bloqueada: el origen ${ORIGIN_NAMES[origin] || origin || 'de la alerta'} no está permitido` };
  }
  if (r === 'BLOCKED_PAUSED' || r === 'PAUSED') return { kind: 'blocked', text: 'Bloqueada: el bot está en pausa' };
  if (r.startsWith('BLOCKED')) return { kind: 'blocked', text: `Bloqueada (${r.slice(8).toLowerCase().replace(/_/g, ' ') || 'sin motivo'})` };
  if (r === 'SKIPPED_POSITION_EXISTS') return { kind: 'skipped', text: 'Omitida: ya había una posición en la moneda' };
  if (r === 'SKIPPED_PENDING_ORDER') return { kind: 'skipped', text: 'Omitida: ya había una orden esperando' };
  if (r.startsWith('SKIPPED')) return { kind: 'skipped', text: `Omitida (${r.slice(8).toLowerCase().replace(/_/g, ' ')})` };
  if (r === 'REJECTED_DIRECTION') return { kind: 'rejected', text: 'Rechazada: esa dirección está desactivada para la moneda' };
  if (r === 'REJECTED_PAUSED') return { kind: 'blocked', text: 'Rechazada: el bot estaba en pausa' };
  if (r.startsWith('REJECTED')) return { kind: 'rejected', text: `Rechazada (${r.slice(9).toLowerCase().replace(/_/g, ' ')})` };
  if (r === 'DUPLICATE' || r === 'STALE') return { kind: 'skipped', text: r === 'DUPLICATE' ? 'Omitida: repetida' : 'Omitida: llegó tarde' };
  return { kind: r.includes('ERROR') || r.includes('FAIL') ? 'error' : 'skipped', text: r ? r.toLowerCase().replace(/_/g, ' ') : '—' };
}

export const DIRECTION_WORDS = { DISABLED: 'Desactivada', LONG: 'Solo largos', SHORT: 'Solo cortos', BOTH: 'Ambos lados' };
export const directionWord = (d) => DIRECTION_WORDS[d] || 'Desactivada';

/** La cuenta del bot: { label: 'DEMO'|'REAL'|'TESTNET', name, real } */
export function accountInfo(account, mode = null) {
  const m = String(account?.mode || mode || '').toLowerCase();
  const real = m === 'live' || m === 'real';
  if (!m) return { label: 'Sin cuenta', name: '', real: false, known: false };
  return { label: real ? 'REAL' : m === 'testnet' ? 'TESTNET' : m === 'sim' ? 'SIMULADA' : 'DEMO', name: account?.name || '', real, known: true };
}

// ---------- Cuentas ----------

/** P&L abierto de las posiciones (el de Bybit, precio marca): total, cuántas, sin stop y por moneda */
export function openPnl(positions) {
  const list = (positions || []).filter(p => num(p.size) > 0);
  let total = 0;
  const bySymbol = [];
  for (const p of list) {
    const pnl = num(p.unrealizedPnl ?? p.unrealisedPnl) ?? 0;
    total += pnl;
    bySymbol.push({ symbol: p.symbol, side: p.side, pnl });
  }
  return { total, count: list.length, noStop: list.filter(p => !(num(p.stopLoss) > 0)).length, bySymbol };
}

/** Lo realizado hoy (día de Colombia) con los trades del journal: P&L, cuántos, ganadores, R y la curva del día */
export function todayStats(trades, now = Date.now()) {
  const start = dayStart(now);
  const closed = (trades || [])
    .filter(t => t.status === 'closed' && num(t.closed_at) >= start && num(t.closed_at) <= now + 60000)
    .sort((a, b) => a.closed_at - b.closed_at);
  let pnl = 0;
  let r = 0;
  let withR = 0;
  const series = [0];
  for (const t of closed) {
    pnl += num(t.pnl) ?? 0;
    if (num(t.r) !== null) { r += t.r; withR += 1; }
    series.push(pnl);
  }
  return { pnl, n: closed.length, wins: closed.filter(t => (num(t.pnl) ?? 0) > 0).length, r, withR, series, trades: closed };
}

/**
 * La salud de lo que mueve la cuenta, para los puntos de la barra: { bot, bybit, data }, cada uno { state: 'ok'|'warn'|'bad'|'unknown', text }.
 * overview: /api/bot/overview (null si no respondió); stream: /api/bot/stream; suite: /api/suite/status
 */
export function healthOf({ overview, overviewError, overviewAt, stream, suite, now = Date.now() }) {
  const out = {};
  if (overviewError && !overview) out.bot = { state: 'bad', text: `El bot no responde: ${overviewError}` };
  else if (!overview) out.bot = { state: 'unknown', text: 'Leyendo el bot…' };
  else if (overviewError) out.bot = { state: 'bad', text: `Sin respuesta del bot desde ${clockText(overviewAt)}: ${overviewError}` };
  else if (overview.status?.trading_paused) out.bot = { state: 'warn', text: 'El bot responde, con el trading en pausa' };
  else out.bot = { state: 'ok', text: 'El bot responde y opera' };

  if (!stream) out.bybit = { state: 'unknown', text: 'Cuenta en Bybit: sin dato del WebSocket privado del bot' };
  else if (stream.running === false) out.bybit = { state: 'warn', text: 'El WebSocket privado del bot no corre: las posiciones se leen por REST' };
  else if (stream.connected && stream.ready !== false) {
    // El bot da la hora en segundos (time.time()): sin pasarla a milisegundos salía «hace 20769 d» (03/12)
    const raw = num(stream.last_message_at);
    const last = raw && raw < 1e11 ? raw * 1000 : raw;
    out.bybit = { state: 'ok', text: `Cuenta en Bybit al día por el WebSocket privado${last ? ` · último dato ${timeAgo(last, now)}` : ''}` };
  } else out.bybit = { state: 'bad', text: `El WebSocket privado del bot no está conectado${stream.last_error ? `: ${stream.last_error}` : ''}` };

  if (!suite) out.data = { state: 'unknown', text: 'Datos: el servidor de la suite no respondió' };
  else {
    const rec = suite.recorder || {};
    const recording = rec.records || rec.other_process_records || suite.local_tape?.running;
    out.data = recording
      ? { state: 'ok', text: `Grabando trades: ${rec.records ? `esta app (${rec.symbols} monedas)` : 'el backend 11000'}` }
      : { state: 'bad', text: 'La grabación de trades está apagada: los footprints y el order flow en vivo no avanzan' };
  }
  return out;
}

/** Un botón desactivado siempre dice por qué: el motivo, o null si se puede usar */
export function pauseBlocker(overview) {
  if (!overview) return 'El bot no responde';
  if (typeof overview.status?.trading_paused !== 'boolean') return 'El bot no dice si está en pausa';
  return null;
}
