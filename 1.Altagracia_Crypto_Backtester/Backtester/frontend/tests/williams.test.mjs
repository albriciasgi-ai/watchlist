// Indicadores de Bill Williams: fórmulas, fractales, los tres sabios y que lo conocido no cambie con velas posteriores.
// Uso: node tests/williams.test.mjs
import assert from 'node:assert/strict';
import {
  alligatorState, barsOf, cleanWilliamsSettings, computeWilliams, defaultWilliamsConfig, directions, formingValues, fractals,
  shifted, sma, smma, trendBars, wiseMen
} from '../src/components/indicators/williams.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

// Paseo al azar con semilla: velas de 4 horas
export function randomCandles(n, seed = 7, start = 100) {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const out = [];
  let price = start;
  for (let i = 0; i < n; i += 1) {
    const open = price;
    const close = open * (1 + (rand() - 0.5) * 0.04);
    const high = Math.max(open, close) * (1 + rand() * 0.015);
    const low = Math.min(open, close) * (1 - rand() * 0.015);
    out.push({ timestamp: 1600000000000 + i * 14400000, open, high, low, close, volume: 100 + rand() * 900 });
    price = close;
  }
  return out;
}

const fromHL = (pairs) => pairs.map(([h, l], i) => ({ timestamp: i * 60000, open: (h + l) / 2, high: h, low: l, close: (h + l) / 2, volume: 10 }));

test('medias: la simple con suma corrida y la suavizada de Wilder sembrada con la simple', () => {
  const values = Float64Array.from([1, 2, 3, 4, 5, 6]);
  assert.deepEqual([...sma(values, 3)].map(v => (Number.isNaN(v) ? null : v)), [null, null, 2, 3, 4, 5]);
  const s = smma(values, 3);
  assert.equal(s[2], 2);
  assert.equal(s[3], (2 * 2 + 4) / 3);
  assert.equal(s[4], (s[3] * 2 + 5) / 3);
  assert.ok(Number.isNaN(s[1]));
  // Con NaN al principio (el AO antes de 34 velas) arranca en el primer valor
  const withGap = Float64Array.from([NaN, NaN, 4, 6, 8]);
  assert.deepEqual([...sma(withGap, 2)].map(v => (Number.isNaN(v) ? null : v)), [null, null, null, 5, 7]);
});

test('el AO de una subida en línea recta es la pendiente por 14.5 velas, y el Alligator va desplazado', () => {
  const candles = Array.from({ length: 80 }, (_, i) => ({ timestamp: i * 60000, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));
  const r = computeWilliams(barsOf(candles));
  assert.ok(Number.isNaN(r.ao[32]));
  assert.ok(Math.abs(r.ao[33] - 14.5) < 1e-9, `AO ${r.ao[33]}`);
  assert.ok(Math.abs(r.ao[79] - 14.5) < 1e-9);
  // La mandíbula de la vela 30 es la SMMA de 13 de la vela 22
  assert.equal(r.jaw[30], r.jawRaw[22]);
  assert.equal(r.teeth[30], r.teethRaw[25]);
  assert.equal(r.lips[30], r.lipsRaw[27]);
  // Subida pareja: despierto al alza (labios sobre dientes sobre mandíbula) cuando la abertura pasa de media ATR
  assert.equal(r.state[60], 1);
  // AO constante: el color se conserva; el AC es 0 y su color también
  assert.equal(r.aoDir[79], r.aoDir[78]);
  assert.ok(Math.abs(r.ac[79]) < 1e-9);
});

test('los colores de una serie: un empate conserva el anterior', () => {
  assert.deepEqual([...directions(Float64Array.from([NaN, 1, 2, 2, 1, 1, 3]))], [0, 0, 1, 1, -1, -1, 1]);
  const flat = Float64Array.from([5, 5, 5]);
  assert.deepEqual([...shifted(Float64Array.from([1, 2, 3, 4]), 2)].map(v => (Number.isNaN(v) ? null : v)), [null, null, 1, 2]);
  const state = alligatorState(Float64Array.from([10, 10]), Float64Array.from([11, 10]), Float64Array.from([12, 10]), flat, 0.1);
  assert.deepEqual([...state], [1, 0], 'abiertas en orden: al alza; juntas: duerme');
});

test('fractales: dos máximos menores a cada lado, los iguales de la derecha se saltan y se sabe al segundo menor', () => {
  // Patrón A: 1 2 5 3 2 → fractal en la vela 2, se sabe en la 4
  const a = fractals(Float64Array.from([1, 2, 5, 3, 2]), Float64Array.from([0, 1, 4, 2, 1]));
  assert.deepEqual(a.filter(f => f.dir > 0).map(f => [f.index, f.price, f.known]), [[2, 5, 4]]);
  // Patrón D: un igual a la derecha pide una vela más (6 velas)
  const d = fractals(Float64Array.from([1, 2, 5, 3, 5, 2]), Float64Array.from([0, 1, 4, 2, 4, 1]));
  assert.deepEqual(d.filter(f => f.dir > 0).map(f => [f.index, f.known]), [[2, 5]], 'la vela 4 iguala y no es otro fractal');
  // Uno mayor a la derecha lo descarta
  const none = fractals(Float64Array.from([1, 2, 5, 6, 2, 1]), Float64Array.from([0, 1, 4, 5, 1, 0]));
  assert.deepEqual(none.filter(f => f.dir > 0).map(f => f.index), [3]);
  // Mínimos al revés
  const low = fractals(Float64Array.from([9, 8, 7, 8, 9]), Float64Array.from([5, 4, 1, 3, 4]));
  assert.deepEqual(low.filter(f => f.dir < 0).map(f => [f.index, f.price, f.known]), [[2, 1, 4]]);
});

test('MFI: verde, fade, fake y squat, y las zonas con el AO y el AC', () => {
  const candles = [
    { timestamp: 0, open: 10, high: 11, low: 9, close: 10, volume: 100 },   // MFI 0.02
    { timestamp: 1, open: 10, high: 13, low: 9, close: 12, volume: 120 },   // MFI 0.033 sube, volumen sube: verde
    { timestamp: 2, open: 12, high: 13, low: 12, close: 12.5, volume: 80 }, // MFI 0.0125 baja, volumen baja: fade
    { timestamp: 3, open: 12, high: 14, low: 11, close: 13, volume: 60 },   // MFI 0.05 sube, volumen baja: fake
    { timestamp: 4, open: 13, high: 13.5, low: 13, close: 13.2, volume: 90 } // MFI 0.0056 baja, volumen sube: squat
  ];
  const r = computeWilliams(barsOf(candles));
  assert.deepEqual([...r.mfiType], [0, 1, 2, 3, 4]);
});

test('primer sabio: barra divergente alcista lejos de la boca, con angulación y el AO rojo; se llena al pasar su máximo', () => {
  // 60 velas de bajada pareja y después una vela que hace un mínimo más bajo y cierra arriba
  const candles = [];
  for (let i = 0; i < 70; i += 1) {
    const mid = i < 50 ? 200 - i : 150 - (i - 50) * 2.5; // La caída se acelera: el precio se aleja de la mandíbula
    candles.push({ timestamp: i * 60000, open: mid + 0.4, high: mid + 1, low: mid - 1, close: mid - 0.4, volume: 10 });
  }
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  // La barra divergente: mínimo más bajo y cierre en la mitad de arriba
  candles.push({ timestamp: 70 * 60000, open: prev.close - 1, high: prev.close - 0.5, low: last.low - 3, close: prev.close - 0.8, volume: 10 });
  candles.push({ timestamp: 71 * 60000, open: prev.close - 0.8, high: prev.close + 1, low: prev.close - 1.2, close: prev.close + 0.8, volume: 10 });
  const bars = barsOf(candles);
  // La forma de la barra, sin la angulación del motor 10: la bajada empieza con las líneas sin calcular, así que no hay
  // contacto con el Alligator (la angulación, en tests/williamssmc.parity.test.mjs y backend/tests/test_motor10.py). Y sin
  // el swing del motor 14: con una sola vela después, su fractal no se sabe todavía (el swing, en la prueba del motor 14)
  assert.equal(computeWilliams(bars).signals.filter(s => s.wise === 1).length, 0, 'sin contacto no hay angulación');
  const before = { wise: { ...defaultWilliamsConfig().wise, minAngle: 0, firstSwing: false } };
  const r = computeWilliams(bars, before);
  const w1 = r.signals.filter(s => s.wise === 1);
  assert.equal(w1.length, 1, JSON.stringify(w1));
  assert.deepEqual([w1[0].dir, w1[0].index, w1[0].entry, w1[0].stop], [1, 70, candles[70].high, candles[70].low]);
  assert.equal(w1[0].end, 'filled');
  assert.equal(w1[0].filledAt, 71);
  // Sin el AO en contra exigido sale igual; con un hueco mínimo enorme no sale
  const cfg = defaultWilliamsConfig();
  const strict = computeWilliams(bars, { ...cfg, wise: { ...cfg.wise, minAngle: 0, minGapAtr: 50 } });
  assert.equal(strict.signals.filter(s => s.wise === 1).length, 0);
});

test('segundo sabio: la tercera barra seguida del mismo color del AO tras una del otro', () => {
  const bars = barsOf(randomCandles(400, 3));
  // La forma, sin pedir el 1.er sabio antes (motor 10): con él quedan menos
  const r = computeWilliams(bars, { wise: { ...defaultWilliamsConfig().wise, secondAfterFirst: false } });
  const w2 = r.signals.filter(s => s.wise === 2);
  assert.ok(w2.length > 5);
  assert.ok(computeWilliams(bars).signals.filter(s => s.wise === 2).length < w2.length);
  for (const s of w2) {
    const i = s.index;
    assert.equal(r.aoDir[i], s.dir);
    assert.equal(r.aoDir[i - 1], s.dir);
    assert.equal(r.aoDir[i - 2], s.dir);
    assert.equal(r.aoDir[i - 3], -s.dir);
    assert.equal(s.entry, s.dir > 0 ? bars.h[i] : bars.l[i]);
  }
});

test('tercer sabio: pasa el último fractal de su lado del lado correcto de los dientes', () => {
  const bars = barsOf(randomCandles(600, 11));
  // Con las reglas de antes del motor 10 (basta la mecha y no pide el 1.º ni el 2.º), que siguen como opción
  const r = computeWilliams(bars, { wise: { ...defaultWilliamsConfig().wise, thirdClose: false, thirdAfterSecond: false } });
  const w3 = r.signals.filter(s => s.wise === 3);
  assert.ok(w3.length > 5);
  for (const s of w3) {
    const f = r.fractals.find(x => x.index === s.fractal && x.dir === s.dir);
    assert.ok(f && f.known < s.index, 'se toca después de saberse');
    assert.ok(s.dir > 0 ? bars.h[s.index] > s.entry && s.entry > r.teeth[s.index] : bars.l[s.index] < s.entry && s.entry < r.teeth[s.index]);
    // Entre que se supo y que se tocó, ninguna vela lo pasó y ningún fractal nuevo de su lado lo reemplazó
    for (let j = f.known + 1; j < s.index; j += 1) assert.ok(s.dir > 0 ? bars.h[j] <= s.entry : bars.l[j] >= s.entry);
    assert.ok(!r.fractals.some(x => x.dir === s.dir && x.known > f.known && x.known < s.index));
  }
});

test('lo conocido no cambia con velas posteriores', () => {
  const candles = randomCandles(900, 5);
  const full = computeWilliams(barsOf(candles));
  for (const m of [150, 437, 701]) {
    const part = computeWilliams(barsOf(candles.slice(0, m)));
    for (const key of ['jaw', 'teeth', 'lips', 'ao', 'ac', 'zone', 'gUp', 'gDown', 'mfi']) {
      for (let i = 0; i < m; i += 1) {
        const a = part[key][i];
        const b = full[key][i];
        assert.ok(Object.is(a, b) || a === b, `${key}[${i}] ${a} ≠ ${b}`);
      }
    }
    for (const key of ['aoDir', 'acDir', 'mfiType', 'state']) assert.deepEqual([...part[key]], [...full[key].slice(0, m)], key);
    assert.deepEqual(part.fractals, full.fractals.filter(f => f.known < m));
    const core = (s) => [s.wise, s.dir, s.index, s.entry, s.stop];
    assert.deepEqual(part.signals.map(core), full.signals.filter(s => s.known < m).map(core), `señales hasta ${m}`);
    // Lo que se resolvió antes de m se resolvió igual
    for (const s of part.signals) {
      const twin = full.signals.find(x => core(x).join() === core(s).join());
      if (twin.endAt !== null && twin.endAt < m) assert.deepEqual([s.end, s.endAt], [twin.end, twin.endAt]);
    }
  }
});

test('la vela en formación: AO, AC y zona provisionales, sin cambiar lo calculado', () => {
  const candles = randomCandles(200, 9);
  const closed = candles.slice(0, 199);
  const bars = barsOf(closed);
  const r = computeWilliams(bars);
  const forming = formingValues(r, bars, candles[199]);
  const all = computeWilliams(barsOf(candles));
  assert.ok(Math.abs(forming.ao - all.ao[199]) < 1e-9);
  assert.ok(Math.abs(forming.ac - all.ac[199]) < 1e-9);
  assert.equal(forming.aoDir, all.aoDir[199]);
  assert.equal(forming.zone, all.zone[199]);
  assert.equal(forming.jaw, all.jaw[199]);
  assert.ok(Math.abs(forming.gUp - all.gUp[199]) < 1e-12);
});

test('ajustes: números en su rango y la rápida del AO más corta que la lenta', () => {
  const clean = cleanWilliamsSettings({ alligator: { jawLen: '500', lipsShift: 'x' }, ao: { fast: 40, slow: 34 }, zones: { mode: 'raro' } });
  assert.equal(clean.alligator.jawLen, 200);
  assert.equal(clean.alligator.lipsShift, 3);
  assert.deepEqual([clean.ao.fast, clean.ao.slow], [5, 34]);
  assert.equal(clean.zones.mode, 'candles');
  assert.equal(clean.wise.pendingBars, 5);
});

test('rendimiento: 3,000 velas en pocos milisegundos', () => {
  const bars = barsOf(randomCandles(3000, 2));
  const t0 = performance.now();
  for (let k = 0; k < 10; k += 1) computeWilliams(bars);
  const ms = (performance.now() - t0) / 10;
  assert.ok(ms < 30, `${ms.toFixed(1)} ms`);
  assert.equal(typeof wiseMen, 'function');
});

test('sabio breakout (motor 12): rompe el fractal con el Alligator dormido y volumen, y solo se dibuja si se pide', () => {
  // Velas quietas que alternan (no hacen fractales), un fractal en 101.5 y una ruptura con 10 veces el volumen
  const candles = [];
  const flat = (i, up) => ({ timestamp: i * 14400000, open: 100, close: up ? 100.05 : 99.95, high: up ? 100.25 : 100.15, low: up ? 99.85 : 99.75, volume: 100 });
  for (let i = 0; i < 100; i += 1) candles.push(flat(i, i % 2 === 0));
  candles.push({ ...flat(100, true), high: 101.5 });
  for (let i = 101; i < 110; i += 1) candles.push(flat(i, i % 2 === 0));
  candles.push({ timestamp: 110 * 14400000, open: 100, close: 102, high: 102.2, low: 99.9, volume: 1000 });
  for (let i = 111; i < 116; i += 1) candles.push({ ...flat(i, i % 2 === 0), open: 102, close: 102.05, high: 102.3, low: 101.9 });
  const bars = barsOf(candles);
  const pick = (wise) => computeWilliams(bars, { wise: { ...defaultWilliamsConfig().wise, ...wise } }).signals.filter(s => s.wise === 'B');
  assert.equal(pick({}).length, 0, 'apagado de fábrica en el gráfico');
  const found = pick({ breakout: true });
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.deepEqual([found[0].dir, found[0].index, found[0].entry, found[0].fractal, found[0].fractalKnown], [1, 110, 101.5, 100, 102]);
  assert.ok(Math.abs(found[0].volume - 10) < 1e-9, 'diez veces la mediana de las 20 anteriores');
  assert.equal(pick({ breakout: true, breakoutVol: 12 }).length, 0, 'con más volumen pedido, no');
  assert.equal(pick({ breakout: true, breakoutBars: 9 }).length, 1, 'dormido las 9 velas de antes');
  // Un cierre más allá sin volumen gasta el fractal: la vela de después, con volumen, ya no lo rompe
  const quiet = barsOf(candles.map((k, i) => (i === 110 ? { ...k, volume: 100 } : i === 111 ? { ...k, close: 102.5, volume: 2000 } : k)));
  assert.equal(computeWilliams(quiet, { wise: { ...defaultWilliamsConfig().wise, breakout: true } }).signals.filter(s => s.wise === 'B').length, 0);
  const clean = cleanWilliamsSettings({ wise: { breakoutBars: 0, breakoutVol: 99, minDistAtr: -1, minWick: 2 } }).wise;
  assert.deepEqual([clean.breakoutBars, clean.breakoutVol, clean.minDistAtr, clean.minWick], [1, 20, 0, 0.95], 'los números en su rango');
});

test('motor 14: la barra divergente como swing y tras una tendencia, y los labios por fuera del breakout', () => {
  // La tendencia: las velas desde el máximo (en una alcista; el mínimo en una bajista) de las 100 anteriores, con la barra;
  // con extremos iguales, el más reciente
  const h = Float64Array.from([5, 9, 7, 9, 6, 5, 4]);
  const l = Float64Array.from([4, 8, 6, 8, 5, 4, 3]);
  assert.equal(trendBars(h, l, 6, 1), 3, 'el máximo de 9 más reciente es la vela 3');
  assert.equal(trendBars(h, l, 6, -1), 0, 'la barra misma es el mínimo');
  assert.equal(trendBars(h, l, 2, -1), 2, 'el mínimo de 4 es la vela 0');
  const tall = new Float64Array(150).fill(1);
  tall[10] = 50; // Hace 139 velas: fuera de las 100
  assert.equal(trendBars(tall, new Float64Array(150), 149, 1), 0, 'más allá de 100 velas no cuenta');
  // La barra divergente con la cauchera más corta (para que haya varias en velas al azar): cada una es un fractal de su
  // lado, se sabe cuando se sabe él (2 velas después o más) y su entrada espera desde ahí
  const bars = barsOf(randomCandles(3000, 17));
  const loose = { ...defaultWilliamsConfig().wise, minDistAtr: 0.5, minTrendBars: 0 };
  const result = computeWilliams(bars, { wise: loose });
  const firsts = result.signals.filter(s => s.wise === 1);
  assert.ok(firsts.length > 2, `barras divergentes: ${firsts.length}`);
  for (const s of firsts) {
    const f = result.fractals.find(x => x.index === s.index && x.dir === -s.dir);
    assert.ok(f && f.known === s.known && s.known >= s.index + 2, `la barra ${s.index} es un fractal sabido en ${s.known}`);
    if (s.filledAt !== undefined) assert.ok(s.filledAt > s.known, `la ${s.index} se llena después de saberse`);
    if (s.endAt !== null && s.end !== 'replaced') assert.ok(s.endAt > s.known, `la ${s.index} espera desde que se sabe`);
  }
  const without = computeWilliams(bars, { wise: { ...loose, firstSwing: false } }).signals.filter(s => s.wise === 1);
  assert.ok(without.length > firsts.length && without.every(s => s.known === s.index), `sin el swing: ${without.length}, en su vela`);
  assert.ok(firsts.every(s => without.some(x => x.index === s.index)), 'el swing solo quita barras');
  // Con 30 velas de tendencia quedan las que vienen de 30 o más
  const trend30 = computeWilliams(bars, { wise: { ...loose, minTrendBars: 30 } }).signals.filter(s => s.wise === 1);
  assert.deepEqual(trend30.map(s => s.index), firsts.filter(s => s.trend >= 30).map(s => s.index));
  assert.ok(trend30.length < firsts.length, 'la tendencia quita alguna');
  // De fábrica: el swing y 20 velas; los labios del breakout, apagados. Los números, en su rango
  const wise = defaultWilliamsConfig().wise;
  assert.deepEqual([wise.firstSwing, wise.minTrendBars, wise.breakoutLipsOut], [true, 20, false]);
  assert.deepEqual([cleanWilliamsSettings({ wise: { minTrendBars: 500 } }).wise.minTrendBars,
    cleanWilliamsSettings({ wise: { minTrendBars: -3 } }).wise.minTrendBars], [100, 0]);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`ok  ${name}`);
  } catch (error) {
    failed++;
    console.error(`FALLA  ${name}\n${error.stack}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} pruebas pasaron`);
process.exit(failed ? 1 : 0);
