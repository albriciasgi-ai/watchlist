// Las cuentas del mapa de la Watchlist (src/watchMap.js): colores con el estilo elegido y texto que se lee, escalones
// del cambio, tamaño de los cuadros, la línea de 24 h con su escala propia o común, el resumen, el orden y los textos.
// Uso: node tests/watchmap.test.mjs
import assert from 'node:assert/strict';
import {
  LIMITS, bestInk, changePct, changeText, commonRange, contrast, curvePoints, fundingText, mapPalette, mapSummary, mix,
  orderSymbols, priceShort, rangePos, scaleOf, stockCoin, tileCurve, tileLayout, toneOf, usdShort,
} from '../src/watchMap.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

const NITIDO = { up: '#089981', down: '#F23645', card: '#FFFFFF', text: '#1F2328', dark: false };
const OSCURO = { up: '#089981', down: '#F23645', card: '#1E222D', text: '#D1D4DC', dark: true };

test('la mezcla de colores', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080');
  assert.equal(mix('#FFFFFF', '#089981', 0), '#FFFFFF');
  assert.equal(mix('#FFFFFF', '#089981', 1), '#089981');
});

test('seis escalones por lado, cada uno más fuerte que el anterior', () => {
  for (const theme of [NITIDO, OSCURO]) {
    const p = mapPalette(theme);
    assert.equal(p.pos.length, 6);
    assert.equal(p.neg.length, 6);
    assert.deepEqual(p.pos.map(s => s.lim), LIMITS);
    // con fondo claro, cada escalón se aleja más del blanco; con fondo oscuro, del fondo
    const dist = (s) => 21 - contrast(s.bg, theme.card);
    for (let i = 1; i < 5; i += 1) assert.ok(contrast(p.pos[i].bg, theme.card) >= contrast(p.pos[i - 1].bg, theme.card) - 1e-9, `${theme.dark} ${i}`);
    assert.ok(dist(p.pos[0]) > 0);
  }
});

test('el texto de cada cuadro se lee sobre su fondo (contraste de 4.5 o más)', () => {
  for (const theme of [NITIDO, OSCURO]) {
    const p = mapPalette(theme);
    for (const s of [...p.pos, ...p.neg]) assert.ok(contrast(s.fg, s.bg) >= 4.5, `${s.bg} con ${s.fg}: ${contrast(s.fg, s.bg).toFixed(2)}`);
  }
  assert.equal(bestInk('#FFFFFF', ['#1F2328', '#FFFFFF']), '#1F2328');
  assert.equal(bestInk('#075E4F', ['#1F2328', '#FFFFFF']), '#FFFFFF');
});

test('el escalón de cada cambio, con su signo', () => {
  const p = mapPalette(NITIDO);
  assert.equal(toneOf(0.3, p).level, 1);
  assert.equal(toneOf(1.43, p).level, 2);
  assert.equal(toneOf(4.96, p).level, 4);
  assert.equal(toneOf(9.05, p).level, 5);
  assert.equal(toneOf(13.1, p).level, 6);
  assert.equal(toneOf(-13.1, p).level, -6);
  assert.equal(toneOf(-0.55, p).level, -2);
  assert.equal(toneOf(null, p).level, 0);
  assert.equal(scaleOf(p).length, 12);
  assert.equal(scaleOf(p)[0], p.neg[5].bg);
  assert.equal(scaleOf(p)[11], p.pos[5].bg);
});

test('el tamaño de los cuadros: todos caben y parecen tarjetas', () => {
  const l = tileLayout(30, 944, 579);
  assert.equal(l.cols, 6);
  assert.equal(l.rows, 5);
  assert.ok(l.tileW >= 140 && l.tileH >= 100, JSON.stringify(l));
  assert.equal(l.scroll, false);
  const many = tileLayout(80, 944, 579);
  assert.ok(many.scroll || many.tileH >= 84, JSON.stringify(many));
  assert.ok(many.tileW >= 112);
  const few = tileLayout(4, 944, 579);
  assert.ok(few.cols >= 2 && few.cols <= 4, JSON.stringify(few));
  assert.deepEqual(tileLayout(0, 944, 579).rows, 0);
});

const coin = (closes, price, open24 = 100) => ({ open24, closes, price, chg24: (price / open24) - 1, high24: 112, low24: 95 });

test('los puntos de 24 h: desde la apertura, con el precio de ahora al final', () => {
  const pts = curvePoints(coin([101, 102, 99], 103));
  assert.deepEqual(pts.map(v => +v.toFixed(6)), [0, 1, 2, -1, 3]);
  assert.equal(curvePoints({ open24: 0, closes: [1, 2] }), null);
  assert.equal(curvePoints({ open24: 100, closes: [] }), null);
});

test('la línea con escala propia: al menos ±1 %, y la franja llena el cuadro si casi no se movió', () => {
  const calm = tileCurve(coin([100.1, 99.9, 100.2], 100.1), 134, 50);
  assert.ok(Number(calm.bandH) >= 40, calm.bandH);          // casi todo el alto: la moneda no se movió
  const wild = tileCurve(coin([105, 110, 108], 112), 134, 50);
  assert.ok(Number(wild.bandH) < 10, wild.bandH);           // la franja es una tira: se movió mucho
  assert.equal(wild.line.split(' ').length, 5);
  assert.equal(Number(wild.lastY) <= 4, true);              // el último punto, arriba (el máximo)
  assert.equal(tileCurve(null, 134, 50), null);
});

test('la escala común: la misma para todas', () => {
  const a = coin([101, 102], 103);
  const b = coin([95, 90], 88);
  const range = commonRange([a, b]);
  assert.ok(range.lo <= -12 && range.hi >= 3, JSON.stringify(range));
  const ca = tileCurve(a, 134, 50, range);
  const cb = tileCurve(b, 134, 50, range);
  assert.equal(ca.zeroY, cb.zeroY);                         // la raya de hace 24 h, a la misma altura
  assert.deepEqual(commonRange([]), { lo: -1, hi: 1 });
});

test('la escala común no la aplasta un pump: usa el rango de la mayoría', () => {
  const calm = Array.from({ length: 19 }, (_, i) => coin([100 + (i % 5) * 0.4, 101, 102], 101 + (i % 3)));
  const pump = coin([150, 300, 450], 476);                  // +376 %
  const range = commonRange([...calm, pump]);
  assert.ok(range.hi < 10, JSON.stringify(range));          // sin el pump, la escala queda en unos pocos %
  const c = tileCurve(pump, 134, 50, range);
  assert.ok(Number(c.lastY) < 0);                           // el pump se sale por arriba (el cuadro lo corta)
});

test('cuántas suben y bajan, y el cambio mediano', () => {
  const s = mapSummary([{ chg24: 0.0143 }, { chg24: -0.0277 }, { chg24: 0.0905 }, { chg24: 0 }, {}]);
  assert.equal(s.n, 4);
  assert.equal(s.up, 2);
  assert.equal(s.down, 1);
  assert.equal(s.flat, 1);
  assert.ok(Math.abs(s.median - 0.715) < 1e-9, s.median);
});

test('el orden: por el cambio o el de la lista', () => {
  const data = { A: { chg24: 0.01 }, B: { chg24: 0.05 }, C: { chg24: -0.02 }, D: {} };
  assert.deepEqual(orderSymbols(['A', 'B', 'C', 'D'], data, 'cambio'), ['B', 'A', 'C', 'D']);
  assert.deepEqual(orderSymbols(['A', 'B', 'C', 'D'], data, 'tuyo'), ['A', 'B', 'C', 'D']);
});

test('dónde está el precio en su rango de 24 h', () => {
  assert.ok(Math.abs(rangePos({ price: 60033, high24: 60978.3, low24: 58188.7 }) - 0.661) < 0.001);
  assert.equal(rangePos({ price: 120, high24: 110, low24: 100 }), 1);   // un máximo nuevo
  assert.equal(rangePos({}), null);
});

test('los textos: montos, cambios, funding y precios', () => {
  assert.equal(usdShort(4909300000), '4.91 B');
  assert.equal(usdShort(419200000), '419 M');
  assert.equal(usdShort(8200000), '8.2 M');
  assert.equal(usdShort(640000), '640 mil');
  assert.equal(changeText(1.4321), '▲ 1.43%');
  assert.equal(changeText(-13.1), '▼ 13.10%');
  assert.equal(changeText(0.001), '— 0.00%');
  assert.equal(changePct({ chg24: 0.0143 }), 1.43);
  assert.equal(fundingText(0.0001), '+0.0100%');
  assert.equal(fundingText(-0.000272), '−0.0272%');
  assert.equal(priceShort(60033), '60,033.0');
  assert.equal(priceShort(0.003516), '0.003516');
  assert.equal(priceShort(71.39), '71.390');
});

test('una acción en el mapa (30/11): cambio contra el cierre anterior, la sesión desde el cierre y el hueco', () => {
  const row = { symbol: 'AAPL', price: 102, prev_close: 100, change_pct: 2, gap_pct: 1.5, open: 101.5, volume: 1000,
    high: 103, low: 101, line: [101.6, 101.9, 102], t0: 1, last_t: 2, step_ms: 300000, day: '2026-11-24', live: true, nucleo: true };
  const coin = stockCoin(row);
  assert.equal(changePct(coin), 2);
  assert.equal(coin.turnover24h, 102000);
  assert.deepEqual(coin.closes, [101.6, 101.9]);           // el último punto es el precio de ahora
  const pts = curvePoints(coin);
  assert.equal(pts[0], 0);                                // la raya: el cierre anterior
  assert.ok(Math.abs(pts[1] - 1.6) < 1e-9 && Math.abs(pts.at(-1) - 2) < 1e-9);
  assert.equal(coin.gap, 1.5);
  assert.equal(rangePos(coin), 0.5);
  assert.ok(coin.stock && coin.nucleo && coin.live);
  assert.equal(coin.funding, undefined);
  assert.deepEqual(stockCoin({ symbol: 'KO', error: 'sin datos' }), { error: 'sin datos', stock: true });
  // Sin cierre anterior no hay línea ni cambio
  const bare = stockCoin({ symbol: 'X', price: 5, prev_close: null, change_pct: null, line: [5] });
  assert.equal(curvePoints(bare), null);
  assert.equal(changePct(bare), null);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`PASA  ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FALLA ${name}\n      ${e.message}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} pasan`);
process.exit(failed ? 1 : 0);
