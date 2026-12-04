/**
 * Contexto OI (04/12/2026): el cálculo del indicador, sin dibujo, para poder probarlo aparte.
 *
 * Modo 1, respaldo: en las últimas `window` velas el OI sube (pendiente positiva y el cierre supera al de hace
 * `window` velas por `oiRisePct`) y la suma del delta va hacia el mismo lado que el precio. El volumen vertical es el
 * filtro: el promedio de las últimas `volBars` velas supera en `volRise` veces al de las `volBars` anteriores.
 *
 * Modo 2, liquidación: en una vela el OI cae más de `liqOiX` veces su cambio medio de las `liqRef` anteriores, el
 * delta pasa de `liqDeltaX` veces su media y el volumen de `liqVolX` veces la suya. Delta positivo = se liquidan
 * cortos (lectura bajista); negativo = se liquidan largos (lectura alcista). Se busca el swing que barrió: un máximo
 * (o mínimo) confirmado antes de la vela, sin haber sido superado después, al que la mecha llega o pasa.
 * Desde el 04/12 (pedido del usuario: «el de liquidaciones no es tan efectivo») la señal ámbar se muestra solo donde
 * las condiciones marcadas lo piden: la mecha en una zona del indicador Liquidaciones o en una franja de Hyperliquid
 * (eso lo decide OIContextIndicator, que tiene esos datos), y desde el mismo día un barrido de iguales del SMC (EQH/EQL)
 * o un swing. Se combinan con «cualquiera» o «todas». Aquí se calcula la candidata con su swing y su barrido.
 *
 * Nada mira al futuro: cada vela usa el OI a su cierre (o el último conocido si sigue abierta), y un swing solo cuenta
 * desde que cierra la última vela de su derecha.
 */

export const OI_CONTEXT_DEFAULTS = {
  // Respaldo
  window: 6,
  oiRisePct: 0.1,
  volBars: 3,
  volRise: 1.05,
  requireVolume: true,
  // Liquidación
  liqRef: 20,
  liqOiX: 3,
  liqDeltaX: 2,
  liqVolX: 2.5,
  swingBars: 5,
  swingLookback: 150,
  swingTolPct: 0.15,
  // Dónde vale la señal ámbar: las condiciones marcadas, combinadas con 'any' (cualquiera) o 'all' (todas).
  // Sin ninguna marcada sale siempre
  liqAtZone: true,      // En una zona de liquidaciones (Liquidaciones o Hyperliquid)
  liqAtSmc: true,       // Barriendo unos iguales del SMC (EQH para cortos, EQL para largos) en esa vela o la anterior
  liqAtSwing: false,    // Barriendo un swing intacto
  liqCombine: 'any',
  useLiqZones: true,    // Zonas del indicador Liquidaciones (las ya ocurridas, conocidas antes de la vela)
  useHyperliquid: true, // Franjas de Liquidaciones Hyperliquid (solo en vivo, en la suite, con ese indicador encendido)
  zoneTolPct: 0.1,      // Margen para que la mecha toque la zona
  // Dibujo
  showStrip: true,
  showHisto: true,
  showCard: true,
  showMarks: true,
  showZones: true        // La zona, la franja o el nivel del SMC que hizo salir cada señal ámbar
};

export const OI_CONTEXT_LIMITS = {
  window: [3, 30],
  oiRisePct: [0, 5],
  volBars: [2, 10],
  volRise: [1, 3],
  liqRef: [10, 100],
  liqOiX: [1.5, 10],
  liqDeltaX: [1, 10],
  liqVolX: [1, 10],
  swingBars: [2, 15],
  swingLookback: [20, 500],
  swingTolPct: [0, 2],
  zoneTolPct: [0, 1]
};

const BOOL_KEYS = ['requireVolume', 'liqAtZone', 'liqAtSmc', 'liqAtSwing', 'useLiqZones', 'useHyperliquid', 'showStrip', 'showHisto', 'showCard', 'showMarks', 'showZones'];
const INT_KEYS = ['window', 'volBars', 'liqRef', 'swingBars', 'swingLookback'];

/** Ajustes dentro de sus límites; lo que no es número vuelve al de fábrica */
export function cleanOIContextConfig(values = {}) {
  const out = { ...OI_CONTEXT_DEFAULTS };
  for (const [key, [lo, hi]] of Object.entries(OI_CONTEXT_LIMITS)) {
    const value = Number(values[key]);
    if (!Number.isFinite(value)) continue;
    const bounded = Math.min(hi, Math.max(lo, value));
    out[key] = INT_KEYS.includes(key) ? Math.round(bounded) : bounded;
  }
  for (const key of BOOL_KEYS) if (key in values) out[key] = !!values[key];
  if (['any', 'all'].includes(values.liqCombine)) out.liqCombine = values.liqCombine;
  return out;
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;

function slope(ys) {
  const n = ys.length;
  const mx = (n - 1) / 2;
  const my = mean(ys);
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - mx) * (ys[i] - my);
    den += (i - mx) ** 2;
  }
  return den ? num / den : 0;
}

/**
 * Delta de las velas [from, to]: el real si todas lo tienen, si no el estimado de todas (no se mezclan escalas)
 */
function deltasOf(rows, from, to) {
  const part = rows.slice(from, to + 1);
  const real = part.every(row => Number.isFinite(row.realDelta));
  return { real, values: part.map(row => (real ? row.realDelta : row.estDelta)) };
}

/** Swings confirmados antes de la vela `i`: el más cercano al extremo de la vela, sin superar después */
function sweptSwing(rows, i, side, config) {
  const k = config.swingBars;
  const tol = config.swingTolPct / 100;
  const extreme = side === 'high' ? rows[i].high : rows[i].low;
  let best = null;
  const first = Math.max(k, i - config.swingLookback);
  // Pivote j confirmado al cerrar j + k, antes de la vela i
  for (let j = i - k - 1; j >= first; j--) {
    const price = side === 'high' ? rows[j].high : rows[j].low;
    let pivot = true;
    for (let t = j - k; t <= j + k && pivot; t++) {
      if (t === j) continue;
      const other = side === 'high' ? rows[t].high : rows[t].low;
      if (side === 'high' ? other > price : other < price) pivot = false;
    }
    if (!pivot) continue;
    // Sigue en pie: ninguna vela entre el swing y esta lo pasó
    let intact = true;
    for (let t = j + 1; t < i && intact; t++) {
      if (side === 'high' ? rows[t].high > price : rows[t].low < price) intact = false;
    }
    if (!intact) continue;
    const reaches = side === 'high' ? extreme >= price * (1 - tol) : extreme <= price * (1 + tol);
    if (!reaches) continue;
    const gap = Math.abs(extreme - price);
    if (!best || gap < best.gap) best = { index: j, price, timestamp: rows[j].timestamp, kind: side === 'high' ? 'alto' : 'bajo', gap, swept: side === 'high' ? extreme > price : extreme < price };
  }
  return best;
}

/**
 * rows: [{timestamp, open, high, low, close, volume, oi, realDelta, estDelta, inProgress}], en orden.
 * Devuelve una lectura por fila: {state, weak, points, oiUp, deltaOk, volOk, oiPct, deltaSum, realDelta, doi, liq}
 */
export function computeOIContext(rows, config = OI_CONTEXT_DEFAULTS) {
  const out = new Array(rows.length);
  const W = config.window;
  const VB = config.volBars;
  const R = config.liqRef;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const prevOi = i > 0 ? rows[i - 1].oi : null;
    const doi = Number.isFinite(row.oi) && Number.isFinite(prevOi) ? row.oi - prevOi : null;
    const reading = { state: 0, weak: false, points: 0, oiUp: false, deltaOk: false, volOk: false, oiPct: null, deltaSum: null, realDelta: false, doi, liq: null };
    out[i] = reading;

    // Modo 1
    if (i >= Math.max(W, 2 * VB - 1)) {
      const ois = rows.slice(i - W, i + 1).map(r => r.oi);
      if (ois.every(Number.isFinite)) {
        reading.oiPct = (ois[W] - ois[0]) / ois[0] * 100;
        reading.oiUp = slope(ois.slice(1)) > 0 && reading.oiPct > config.oiRisePct;
      }
      const { real, values } = deltasOf(rows, i - W + 1, i);
      reading.realDelta = real;
      reading.deltaSum = values.reduce((s, x) => s + x, 0);
      const move = row.close - rows[i - W].close;
      reading.deltaOk = reading.deltaSum !== 0 && move !== 0 && Math.sign(reading.deltaSum) === Math.sign(move);
      const recent = rows.slice(i - VB + 1, i + 1).map(r => r.volume);
      const before = rows.slice(i - 2 * VB + 1, i - VB + 1).map(r => r.volume);
      reading.volOk = mean(before) > 0 && mean(recent) > mean(before) * config.volRise;
      reading.points = Number(reading.oiUp) + Number(reading.deltaOk) + Number(reading.volOk);
      if (reading.oiUp && reading.deltaOk) {
        const side = Math.sign(reading.deltaSum);
        if (reading.volOk || !config.requireVolume) reading.state = side;
        else reading.weak = side; // OI y delta sin el volumen: se dibuja tenue
      }
    }

    // Modo 2
    if (i >= R + 1 && doi !== null && doi < 0) {
      const dois = [];
      for (let t = i - R; t < i; t++) {
        if (Number.isFinite(rows[t].oi) && Number.isFinite(rows[t - 1].oi)) dois.push(Math.abs(rows[t].oi - rows[t - 1].oi));
      }
      const { real, values } = deltasOf(rows, i - R, i);
      const delta = values[values.length - 1];
      const refDelta = mean(values.slice(0, -1).map(Math.abs));
      const refVol = mean(rows.slice(i - R, i).map(r => r.volume));
      const refDoi = dois.length >= R / 2 ? mean(dois) : 0;
      if (refDoi > 0 && -doi >= config.liqOiX * refDoi && row.volume >= config.liqVolX * refVol
        && refDelta > 0 && Math.abs(delta) >= config.liqDeltaX * refDelta) {
        const shorts = delta > 0;
        const swing = sweptSwing(rows, i, shorts ? 'high' : 'low', config);
        {
          reading.liq = {
            side: shorts ? 'cortos' : 'largos',
            bias: shorts ? -1 : 1,
            swing,
            oiPct: doi / prevOi * 100,
            delta,
            realDelta: real,
            volX: row.volume / refVol
          };
        }
      }
    }
  }
  return out;
}

/** Zonas que toca la vela: su rango [low, high] se monta en la zona con `tolPct` de margen. La más cargada primero */
export function zonesTouched(low, high, zones, tolPct = 0) {
  const tol = (low + high) / 2 * tolPct / 100;
  return (zones || [])
    .filter(zone => high >= zone.low - tol && low <= zone.high + tol)
    .sort((a, b) => (b.usd || 0) - (a.usd || 0));
}

/** Condiciones que cumple la candidata, de las marcadas: [{key, ok}] */
export function liqChecks(liq, config) {
  const out = [];
  if (config.liqAtZone) out.push({ key: 'zone', ok: !!liq?.zone });
  if (config.liqAtSmc) out.push({ key: 'smc', ok: !!liq?.smc });
  if (config.liqAtSwing) out.push({ key: 'swing', ok: !!liq?.swing });
  return out;
}

/** Si la liquidación candidata cuenta: cualquiera o todas las condiciones marcadas (sin ninguna, siempre) */
export function liqQualifies(liq, config) {
  if (!liq) return false;
  const checks = liqChecks(liq, config);
  if (!checks.length) return true;
  return config.liqCombine === 'all' ? checks.every(c => c.ok) : checks.some(c => c.ok);
}

/**
 * Barridos de iguales del SMC, con su regla (smcStructure.js): dos pivotes de `length` velas seguidos del mismo lado a
 * menos de `threshold` ATR de 200 velas; el barrido es la primera vela que pasa el nivel, después de saberse el segundo.
 * Devuelve un Map índice de la vela del barrido → {dir, level, reclaimed, first, second}. `legPivots` y `atrOf` se
 * pasan para no atar este archivo a los del SMC y Williams.
 */
export function equalSweeps(rows, equalCfg, legPivots, atrOf) {
  const n = rows.length;
  const h = rows.map(r => r.high), l = rows.map(r => r.low), c = rows.map(r => r.close);
  const atr = atrOf(h, l, c, 200);
  const out = new Map();
  let lastHigh = null, lastLow = null;
  for (const p of legPivots(h, l, equalCfg.length)) {
    const previous = p.type > 0 ? lastHigh : lastLow;
    if (previous && atr[p.known] > 0 && Math.abs(p.price - previous.price) < equalCfg.threshold * atr[p.known]) {
      const level = p.type > 0 ? Math.max(p.price, previous.price) : Math.min(p.price, previous.price);
      for (let u = p.known + 1; u < n; u++) {
        if (p.type > 0 ? h[u] > level : l[u] < level) {
          if (!out.has(u)) out.set(u, { dir: p.type, level, reclaimed: p.type > 0 ? c[u] < level : c[u] > level, first: rows[previous.index].timestamp, second: rows[p.index].timestamp });
          break;
        }
      }
    }
    if (p.type > 0) lastHigh = p; else lastLow = p;
  }
  return out;
}
