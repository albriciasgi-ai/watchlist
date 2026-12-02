// Las cuentas del mapa de la Watchlist (29/11/2026, pedido del usuario: el mapa de calor con la curva de cada moneda
// dentro de su cuadro), sin React, para probarlas con node (tests/watchmap.test.mjs):
//  - el color de cada cuadro dice cuánto se movió en 24 h, con la misma escala para todas las monedas, y sale de los
//    colores del estilo elegido (subida y bajada de App 1);
//  - la línea dice cómo se movió: con la escala propia de cada cuadro (de fábrica) o con una común. Una franja marca el
//    ±1 % y una raya, el precio de hace 24 h: si la franja llena el cuadro, la moneda casi no se movió;
//  - el tamaño de los cuadros se elige para que todos quepan y se parezcan a una tarjeta.

const HEX = /^#[0-9a-f]{6}$/i;
const rgbOf = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex2 = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** a mezclado con b: t = 0 da a, t = 1 da b */
export function mix(a, b, t) {
  if (!HEX.test(a) || !HEX.test(b)) return a;
  const x = rgbOf(a);
  const y = rgbOf(b);
  return `#${x.map((v, i) => hex2(v + (y[i] - v) * t)).join('')}`.toUpperCase();
}

function luminance(hex) {
  const [r, g, b] = rgbOf(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** El contraste entre dos colores, como lo mide la WCAG (1 a 21) */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** De los colores dados, el que mejor se lee sobre el fondo */
export const bestInk = (bg, inks) => inks.filter(c => HEX.test(c)).reduce((best, c) => (contrast(c, bg) > contrast(best, bg) ? c : best));

/** Un fondo y su texto con contraste de 4.5 o más: si no alcanza, el fondo se aleja un poco de su texto */
export function legible(bg, inks) {
  let b = bg;
  for (let k = 0; k < 16; k += 1) {
    const fg = bestInk(b, inks);
    if (contrast(fg, b) >= 4.5) return { bg: b, fg };
    b = luminance(fg) > 0.5 ? mix(b, '#000000', 0.06) : mix(b, '#FFFFFF', 0.06);
  }
  return { bg: b, fg: bestInk(b, inks) };
}

// Los escalones del cambio de 24 h, en %: hasta 0.5, 1.5, 3, 6, 10 y más
export const LIMITS = [0.5, 1.5, 3, 6, 10, Infinity];

/**
 * Los colores del mapa con el estilo de ahora: seis escalones de subida y seis de bajada, cada uno con su texto.
 * theme: { up, down, card, text, dark }
 */
export function mapPalette({ up = '#089981', down = '#F23645', card = '#FFFFFF', text = '#1F2328', dark = false } = {}) {
  const steps = dark ? [0.16, 0.28, 0.44, 0.64, 0.84, 1] : [0.07, 0.18, 0.36, 0.62, 0.9, 1];
  const side = (color) => LIMITS.map((lim, i) => {
    let bg = mix(card, color, steps[i]);
    if (i === LIMITS.length - 1) bg = dark ? mix(color, '#FFFFFF', 0.14) : mix(color, '#000000', 0.28);
    return { lim, ...legible(bg, [text, '#FFFFFF', '#111418']) };
  });
  return { pos: side(up), neg: side(down), card, text, dark };
}

/** El escalón de un cambio en %: su fondo y su texto */
export function toneOf(chgPct, palette) {
  if (!isNum(chgPct)) return { bg: palette.card, fg: palette.text, level: 0 };
  const list = chgPct >= 0 ? palette.pos : palette.neg;
  const i = list.findIndex(s => Math.abs(chgPct) <= s.lim);
  return { ...list[i], level: (i + 1) * (chgPct >= 0 ? 1 : -1) };
}

/** Los doce colores de la escala, de la bajada más fuerte a la subida más fuerte (para la leyenda) */
export const scaleOf = (palette) => [...palette.neg].reverse().map(s => s.bg).concat(palette.pos.map(s => s.bg));

/**
 * Cuántas columnas y de qué tamaño, para que entren n cuadros en width × height. Busca el tamaño más parecido a una
 * tarjeta (ancho ≈ 1.45 × alto) sin bajar de un mínimo; si no caben, el mapa se desplaza. Con maxW y maxH (los
 * Semáforos, 01/12), ningún cuadro pasa de ese tamaño: con pocos cuadros no llenan el mapa.
 */
export function tileLayout(n, width, height, { gap = 6, minW = 112, minH = 84, aspect = 1.45, maxCols = 10, maxW = Infinity, maxH = Infinity } = {}) {
  const out = fitTiles(n, width, height, { gap, minW, minH, aspect, maxCols });
  return { ...out, tileW: Math.min(out.tileW, Math.max(minW, maxW)), tileH: Math.min(out.tileH, Math.max(minH, maxH)) };
}

function fitTiles(n, width, height, { gap, minW, minH, aspect, maxCols }) {
  if (!(n > 0) || !(width > 0) || !(height > 0)) return { cols: 1, rows: 0, tileW: 0, tileH: 0, scroll: false };
  let best = null;
  for (let cols = 1; cols <= maxCols; cols += 1) {
    const tileW = Math.floor((width - (cols - 1) * gap) / cols);
    if (tileW < minW) break;
    const rows = Math.ceil(n / cols);
    const tileH = Math.floor((height - (rows - 1) * gap) / rows);
    const fits = tileH >= minH;
    const score = fits ? Math.abs(Math.log((tileW / tileH) / aspect)) : 100 + (minH - tileH);
    if (!best || score < best.score) best = { cols, rows, tileW, tileH: fits ? tileH : minH, scroll: !fits, score };
  }
  if (!best) best = { cols: 1, rows: n, tileW: Math.max(0, Math.floor(width)), tileH: minH, scroll: true, score: 0 };
  const { score, ...out } = best;
  return out;
}

/** Los puntos de 24 h de una moneda, en % desde la apertura de hace 24 h; el último es el precio de ahora */
export function curvePoints(coin) {
  if (!coin || !isNum(coin.open24) || !(coin.open24 > 0) || !Array.isArray(coin.closes)) return null;
  const pts = coin.closes.filter(isNum).map(c => (c / coin.open24 - 1) * 100);
  if (isNum(coin.price)) pts.push((coin.price / coin.open24 - 1) * 100);
  return pts.length >= 2 ? [0, ...pts] : null;
}

const quantile = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))] : 0);

/**
 * El rango de una escala común, con al menos ±1 %: el de la mayoría (del 10 % más bajista al 10 % más alcista de los
 * extremos de cada una). Con 5 monedas o menos, el de todas. Una moneda que se sale (un pump de +300 %) queda cortada en
 * el borde de su cuadro: su color y su cifra dicen cuánto.
 */
export function commonRange(coins) {
  const lows = [];
  const highs = [];
  for (const coin of coins || []) {
    const pts = curvePoints(coin);
    if (!pts) continue;
    lows.push(Math.min(...pts));
    highs.push(Math.max(...pts));
  }
  lows.sort((a, b) => a - b);
  highs.sort((a, b) => a - b);
  const few = lows.length <= 5;
  const lo = few ? (lows[0] ?? 0) : quantile(lows, 0.1);
  const hi = few ? (highs[highs.length - 1] ?? 0) : quantile(highs, 0.9);
  return { lo: Math.min(lo, -1), hi: Math.max(hi, 1) };
}

const f1 = (v) => v.toFixed(1);

/**
 * La línea de un cuadro de w × h px: sus puntos, la raya del precio de hace 24 h, la franja del ±1 % y el último
 * punto. Con escala propia, el rango es el de la moneda (al menos ±1 %); con range (común), el mismo para todas.
 */
export function tileCurve(coin, w, h, range = null, pad = 3) {
  const pts = curvePoints(coin);
  if (!pts || !(w > 4) || !(h > 4)) return null;
  let lo;
  let hi;
  if (range) {
    ({ lo, hi } = range);
  } else {
    lo = Math.min(0, ...pts);
    hi = Math.max(0, ...pts);
    if (hi - lo < 2) {
      const mid = (hi + lo) / 2;
      lo = mid - 1;
      hi = mid + 1;
    }
  }
  const y = (v) => pad + (h - 2 * pad) * (1 - (v - lo) / (hi - lo));
  const x = (i) => 1 + i * (w - 4) / (pts.length - 1);
  const clampY = (v) => Math.min(h, Math.max(0, y(v)));
  const band = [clampY(1), clampY(-1)];
  const last = pts.length - 1;
  return {
    line: pts.map((v, i) => `${f1(x(i))},${f1(y(v))}`).join(' '),
    zeroY: f1(y(0)), bandY: f1(band[0]), bandH: f1(Math.max(0, band[1] - band[0])),
    lastX: f1(x(last)), lastY: f1(y(pts[last])), lastPct: pts[last],
  };
}

/** El cambio de 24 h en %: el del ticker de Bybit (fracción) */
export const changePct = (coin) => (isNum(coin?.chg24) ? coin.chg24 * 100 : null);

/** Cuántas suben y cuántas bajan, y el cambio mediano */
export function mapSummary(coins) {
  const list = (coins || []).map(changePct).filter(isNum).sort((a, b) => a - b);
  const up = list.filter(v => v > 0).length;
  const down = list.filter(v => v < 0).length;
  const n = list.length;
  const median = n ? (n % 2 ? list[(n - 1) / 2] : (list[n / 2 - 1] + list[n / 2]) / 2) : null;
  return { n, up, down, flat: n - up - down, median };
}

/** El orden de los cuadros: por el cambio (de la que más sube a la que más baja) o el de la lista */
export function orderSymbols(symbols, data, mode = 'cambio') {
  if (mode !== 'cambio') return [...symbols];
  const value = (s) => {
    const v = changePct(data?.[s]);
    return isNum(v) ? v : -Infinity;
  };
  return [...symbols].sort((a, b) => value(b) - value(a));
}

/** Dónde está el precio en su rango de 24 h, de 0 a 1 (con el precio de ahora dentro del rango) */
export function rangePos(coin) {
  if (!coin || !isNum(coin.price)) return null;
  const hi = Math.max(coin.high24 ?? coin.price, coin.price);
  const lo = Math.min(coin.low24 ?? coin.price, coin.price);
  return hi > lo ? (coin.price - lo) / (hi - lo) : 0.5;
}

/** Un monto en USD, corto: 4.91 B, 419 M, 8.2 M, 640 mil */
export function usdShort(v) {
  if (!isNum(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)} B`;
  if (a >= 1e7) return `${Math.round(v / 1e6)} M`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(1)} M`;
  return `${Math.round(v / 1e3)} mil`;
}

const MINUS = '−';
/** Un cambio en % con su flecha y sin signo (la flecha lo dice): «▲ 1.43%», «▼ 2.77%», «— 0.00%» */
export function changeText(pct, digits = 2) {
  if (!isNum(pct)) return '—';
  const text = `${Math.abs(pct).toFixed(digits)}%`;
  if (Number(Math.abs(pct).toFixed(digits)) === 0) return `— ${text}`;
  return `${pct > 0 ? '▲' : '▼'} ${text}`;
}

/** El funding por 8 h, con su signo: «+0.0100%» */
export function fundingText(f) {
  if (!isNum(f)) return '—';
  const v = f * 100;
  return `${v > 0 ? '+' : v < 0 ? MINUS : ''}${Math.abs(v).toFixed(4)}%`;
}

/** Un precio con las cifras que tiene la moneda (el ticker de Bybit ya las trae) */
export function priceShort(p) {
  if (!isNum(p)) return '—';
  const a = Math.abs(p);
  const digits = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : Math.min(8, Math.max(4, 3 - Math.floor(Math.log10(a || 1))));
  return p.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * Una acción del mapa (/api/stocks/map, 30/11/2026, fase 2) con la forma de una moneda: el cambio es contra el cierre de
 * la sesión anterior y la línea, la de la sesión, un cierre cada 5 minutos. La línea parte del cierre anterior (la raya),
 * así se ve el hueco de la apertura. Sin funding ni interés abierto. Con el mercado cerrado, la última sesión.
 */
export function stockCoin(row) {
  if (!row || row.error) return { error: row?.error || 'sin datos', stock: true };
  const line = Array.isArray(row.line) ? row.line.filter(isNum) : [];
  return {
    stock: true, nucleo: !!row.nucleo, fromScanner: !!row.from_scanner, day: row.day || null, live: !!row.live,
    price: isNum(row.price) ? row.price : null,
    chg24: isNum(row.change_pct) ? row.change_pct / 100 : null,
    turnover24h: isNum(row.volume) && isNum(row.price) ? row.volume * row.price : null,
    volume: isNum(row.volume) ? row.volume : null,
    open24: isNum(row.prev_close) ? row.prev_close : null,
    closes: line.length ? line.slice(0, -1) : [],
    open: isNum(row.open) ? row.open : null, gap: isNum(row.gap_pct) ? row.gap_pct : null,
    high24: isNum(row.high) ? row.high : null, low24: isNum(row.low) ? row.low : null,
    t0: row.t0 ?? null, last_t: row.last_t ?? null, step_ms: row.step_ms ?? null,
  };
}
