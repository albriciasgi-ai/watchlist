// El informe nuevo del journal (src/journalStory.js, 03/12/2026): la curva del periodo, las tarjetas de las estrategias
// con su luz y sus palabras, la frase del periodo, las condiciones, las medidas, el reparto de las señales y los pasos.
// Uso: node tests/journalstory.test.mjs
import assert from 'node:assert/strict';
import {
  brakeName, brakeWords, decideWord, realGroups, workRank, conditionRows, conditionWords, costDots, crowdWords, dumbbells, equityCurve, funnelSegments, lightOf,
  nextSteps, regimeShort, regimeWords, separationRows, shortName, sparkPath, stopSquares, stopWords, strategyCards, verdictParts,
} from '../src/journalStory.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

const REGIMES = ['Tendencia a favor · volatilidad alta', 'Tendencia a favor · volatilidad baja', 'Rango · volatilidad alta',
  'Rango · volatilidad baja', 'Tendencia en contra · volatilidad alta', 'Tendencia en contra · volatilidad baja'];

const fixture = () => ({
  report: {
    groups: [
      { key: 'central:T08 VPA: medidor a favor', label: 'Central · T08 VPA: medidor a favor', n: 11, wins: 7, pnl: 82.7, avg_r: 0.77 },
      { key: 'manual', label: 'Manuales (panel)', n: 7, wins: 3, pnl: -29, avg_r: -0.38 },
      { key: 'central:Shorts', label: 'Central · Shorts', n: 3, wins: 0, pnl: -40, avg_r: -1.3 },
      { key: 'origen:ANTERIOR', label: 'Origen anterior', n: 4, wins: 4, pnl: 66, avg_r: 2.5 },
    ],
  },
  backtest: { strategies: [
    { name: 'T08 VPA: medidor a favor', v: 1, live_n: 13, live_avg: 0.79, live_cum: [1, 2, 1.5, 3], backtest_n: 0, state: 'sin backtest' },
    { name: 'Shorts', v: 1, live_n: 30, live_avg: -0.41, live_cum: [-1, -2, -12], backtest_n: 0, state: 'sin backtest' },
    { name: 'Shorts', v: 2, live_n: 4, live_avg: 1, live_cum: [1, 2, 3, 4], backtest_n: 0, state: 'sin backtest' },
  ] },
  regime: { regimes: REGIMES, rows: [
    { name: 'T08 VPA v1', group_key: 'central:T08 VPA: medidor a favor', cells: { [REGIMES[3]]: { n: 9, wins: 6, sum_r: 8.5, avg_r: 0.95 } } },
    { name: 'Shorts v1', group_key: 'central:Shorts', cells: { [REGIMES[2]]: { n: 15, wins: 2, sum_r: -14, avg_r: -0.93 } } },
    { name: 'Shorts v2', group_key: 'central:Shorts', cells: { [REGIMES[2]]: { n: 1, wins: 0, sum_r: -1, avg_r: -1 } } },
  ] },
  blocks: { strategies: [
    { name: 'T08 VPA: medidor a favor', v: 1, n: 11, blocks: [
      { uid: 'a', fresh_n: 7, fresh_w: 5, stale_n: 4, stale_w: 1, diff: 0.46 },
      { uid: 'b', fresh_n: 11, fresh_w: 6, stale_n: 0, stale_w: 0, diff: null },
    ] },
  ] },
  stops: { rows: [
    { trade_id: '1', group_key: 'central:Shorts', result: 'objetivo', symbol: 'BTCUSDT', r: -1 },
    { trade_id: '2', group_key: 'central:Shorts', result: 'en contra', symbol: 'ETHUSDT', r: -1 },
    { trade_id: '3', group_key: 'manual', result: 'de lado', symbol: 'SOLUSDT', r: -1 },
  ], summary: { n: 16, swept: 5, worked: 10, sideways: 1, far: 3 } },
});

test('los nombres cortos de las estrategias y del régimen', () => {
  assert.equal(shortName('Central · T08 VPA: medidor a favor'), 'T08 VPA');
  assert.equal(shortName('Manuales (panel)'), 'Manuales');
  assert.equal(shortName('prueba 2_bajista v1'), 'prueba 2_bajista');
  assert.equal(regimeShort(REGIMES[0]), 'A favor · vol. alta');
  assert.equal(regimeWords(REGIMES[3]), 'rango con volatilidad baja');
  assert.equal(regimeWords(REGIMES[5]), 'tendencia en contra con volatilidad baja');
});

test('la curva del periodo suma el R en el orden de los cierres y mide la peor caída', () => {
  const c = equityCurve([
    { status: 'closed', r: 2, pnl: 10, closed_at: 3 }, { status: 'closed', r: -1, pnl: -5, closed_at: 1 },
    { status: 'closed', r: -3, pnl: -12, closed_at: 4 }, { status: 'open', r: 5, pnl: 1, closed_at: 2 },
    { status: 'closed', r: null, pnl: 3, closed_at: 5 },
  ]);
  assert.equal(c.n, 3);
  assert.equal(c.wins, 1);
  assert.equal(c.total, -2);
  assert.equal(c.drawdown, 3, 'de +1 a −2');
  assert.equal(c.pnl, -4, 'el P&L cuenta también el trade sin R');
  assert.match(c.path.line, /^M0.0,/);
});

test('una curva sin datos no se dibuja y una plana no divide por cero', () => {
  assert.equal(sparkPath([], 100, 40), null);
  const p = sparkPath([0, 0], 100, 40);
  assert.ok(Number.isFinite(p.zero));
});

test('una tarjeta por estrategia y por los manuales; los orígenes sueltos aparte', () => {
  const { cards, others } = strategyCards(fixture());
  assert.equal(others, 4);
  assert.deepEqual(cards.map(c => c.key).sort(), ['central:Shorts', 'central:T08 VPA: medidor a favor', 'manual']);
  const t08 = cards.find(c => c.name === 'T08 VPA');
  assert.equal(t08.light, 'go');
  assert.equal(t08.big, 0.79, 'la cifra grande es por señal en vivo');
  assert.equal(t08.blocks[0].verdict, 'decides');
  assert.equal(t08.blocks[1].verdict, 'nocompare');
  const shorts = cards.find(c => c.key === 'central:Shorts');
  assert.equal(shorts.liveN, 30, 'manda la versión con más señales');
  assert.equal(shorts.light, 'check');
  assert.equal(shorts.regime[2].n, 16, 'las versiones juntas en el régimen');
  assert.deepEqual(shorts.stops, { n: 2, swept: 1 });
  assert.equal(cards.find(c => c.key === 'manual').light, 'few', 'con menos de 10 trades falta muestra');
  assert.equal(cards[0].light, 'go', 'primero lo que va bien');
});

test('las palabras de una estrategia dicen dónde gana y dónde pierde', () => {
  const { cards } = strategyCards(fixture());
  const shorts = cards.find(c => c.key === 'central:Shorts');
  assert.ok(shorts.words.some(w => w.includes('Pierde en rango con volatilidad alta')));
  assert.ok(shorts.words.some(w => w.includes('1 de sus 2 stops fue barrido')));
  const t08 = cards.find(c => c.name === 'T08 VPA');
  assert.ok(t08.words.some(w => w.startsWith('11 trades reales')));
  assert.ok(t08.words.some(w => w.includes('deciden la entrada')));
});

test('la luz: falta muestra, va bien o revisar', () => {
  assert.equal(lightOf({ liveN: 5, realN: 9, liveAvg: 2 }), 'few');
  assert.equal(lightOf({ liveN: 10, realN: 0, liveAvg: 0.21 }), 'go');
  assert.equal(lightOf({ liveN: 10, realN: 0, liveAvg: 0.2 }), 'check');
  assert.equal(lightOf({ liveN: 0, realN: 12, liveAvg: null, realAvg: 0.5 }), 'go', 'sin vivo manda lo real');
});

test('la frase del periodo: con qué gana, dónde, y con qué pierde', () => {
  const { cards } = strategyCards(fixture());
  const text = verdictParts(cards, fixture().regime).map(p => p.t).join('');
  assert.equal(text, 'Ganas con T08 VPA, sobre todo en rango con volatilidad baja; pierdes con Shorts y los manuales.');
  const none = verdictParts([], { rows: [] }).map(p => p.t).join('');
  assert.equal(none, 'Todavía ninguna estrategia gana con claridad.');
});

test('las condiciones que más cambiaron el resultado, con contra sin', () => {
  const rule = { conditions: [
    { id: 'a', label: 'OI cayendo', with: { n: 8, avg_r: -0.97 }, without: { n: 13, avg_r: 0.9 } },
    { id: 'b', label: '4 horas a favor', with: { n: 1, avg_r: 2 }, without: { n: 20, avg_r: 0.1 } },
    { id: 'c', label: 'Lector VPA a favor', with: { n: 6, avg_r: 1 }, without: { n: 12, avg_r: -0.37 } },
  ] };
  const rows = conditionRows(rule, 4, 120);
  assert.deepEqual(rows.map(r => r.id), ['a', 'c'], 'sin las que tienen un solo trade de un lado; la de más diferencia primero');
  assert.equal(rows[0].with.left + rows[0].with.width, 120, 'la negativa llega al centro');
  assert.equal(rows[0].without.left, 120);
  assert.match(conditionWords(rows), /^Con «OI cayendo» perdiste −0\.97 R por trade/);
  assert.match(conditionWords(rows), /con «lector VPA a favor» ganaste/);
});

test('las medidas y la franja del azar', () => {
  const s = separationRows([{ label: 'Hora UTC (h)', share: 0.2, clear: false }, { label: 'Libro', share: 0.9, clear: true }], 0.3, 5, 100);
  assert.deepEqual(s.band, { left: 20, width: 60 });
  assert.equal(s.rows[0].label, 'Hora UTC');
  assert.equal(s.rows[0].tone, 'down');
  assert.equal(s.rows[1].x, 90);
  assert.equal(separationRows([], null).band, null);
});

test('el reparto de las señales y lo que dijeron los frenos', () => {
  const groups = [
    { label: 'Enviadas al bot', kind: 'sent', n: 25, done: 23, wins: 12, sum_r: 11.8 },
    { label: 'No abrió: tope de 5 ordenes por dia', kind: 'skipped', n: 12, done: 12, wins: 3, sum_r: -7.5 },
    { label: 'No abrió: el precio se alejo mas de 0.5 ATR del cierre de la senal', kind: 'skipped', n: 5, done: 5, wins: 5, sum_r: 8.6 },
    { label: 'Sin ticket ni automática: solo avisó', kind: 'none', n: 46, done: 46, wins: 21, sum_r: 8.8 },
  ];
  const f = funnelSegments(groups, 100);
  assert.equal(f.total, 88);
  assert.deepEqual([f.sent, f.skipped, f.alone], [25, 17, 46]);
  assert.equal(f.segs[2].name, 'El precio se alejó');
  assert.ok(Math.abs(f.segs.reduce((s, x) => s + x.w, 0) - 100) < 1e-9);
  assert.equal(brakeName({ kind: 'skipped', label: 'No abrió: algo nuevo' }), 'Algo nuevo');
  const w = brakeWords(groups);
  assert.match(w, /«tope de órdenes del día» te ahorró −7\.5 R/);
  assert.match(w, /dejó fuera 5 de 5 que ganaban \(\+8\.6 R\)/);
});

test('el costo de entrar, cada trade de lo peor a lo mejor, lo amontonado y los stops', () => {
  const c = costDots([{ cost_r: -0.05 }, { cost_r: 0.2 }, { cost_r: null }], 100);
  assert.equal(c.dots.length, 2);
  assert.ok(c.zero > 0 && c.zero < 100);
  const d = dumbbells([{ trade_id: 'x', best_r: 2, worst_r: -0.5, r: 1.8 }, { trade_id: 'y', best_r: 0.2, worst_r: -1.1, r: -1 }], 100, 150);
  assert.equal(d.bars[0].id, 'y', 'ordenados por cómo salieron');
  assert.ok(d.bars[0].top < d.bars[0].bottom);
  assert.match(crowdWords({ clusters: [{ side: 'Sell', n: 19, losers: 6 }], exposure: { Buy: { n: 0, linked: 0 }, Sell: { n: 2, linked: 1 } } }),
    /19 cortas a la vez \(6 perdieron\)\. Ahora: 0 largas y 2 cortas, 1 muy ligada a BTC\./);
  assert.deepEqual(stopSquares(fixture().stops.rows).map(x => x.result), ['en contra', 'objetivo', 'de lado']);
  assert.match(stopWords({ n: 16, swept: 6, worked: 9 }), /más de un tercio/);
  assert.equal(stopWords({ n: 0 }), 'Sin stops en este periodo.');
});

test('qué hacer ahora: un freno, una lección y el backtest', () => {
  const { cards } = strategyCards(fixture());
  const signals = { groups: [{ label: 'No abrió: el precio se alejo', kind: 'skipped', n: 5, done: 5, wins: 5, sum_r: 8.6 }] };
  const steps = nextSteps({ signals, cards });
  assert.deepEqual(steps.map(s => s.kind), ['brake', 'lesson', 'backtest']);
  assert.equal(steps[1].strategy, 'central:Shorts');
  assert.equal(steps[1].prefill.text, 'Shorts: no entrar en rango con volatilidad alta');
  assert.match(steps[2].text, /^Ninguna de las 2/);
  const calm = nextSteps({ signals: { groups: [] }, cards: [] });
  assert.equal(calm[0].kind, 'wait');
});

test('los trades reales por estrategia, del journal del bot, y la línea para decidir', () => {
  const g = realGroups([
    { status: 'closed', origin: 'CENTRAL', pattern: 'Shorts v1', pnl: -10, r: -1 },
    { status: 'closed', origin: 'CENTRAL', pattern: 'Shorts v2', pnl: 5, r: 0.5 },
    { status: 'closed', origin: 'CENTRAL', pattern: 'Shorts v2', pnl: 2, r: null },
    { status: 'open', origin: 'CENTRAL', pattern: 'Shorts v1', pnl: 9, r: 1 },
    { status: 'closed', origin: 'MANUAL', pattern: '', pnl: 3, r: 1 },
  ]);
  assert.equal(g.length, 1, 'los manuales no cuentan');
  assert.deepEqual(g[0], { key: 'central:Shorts', label: 'Shorts', n: 3, wins: 2, pnl: -3, with_r: 2, avg_r: -0.25 });
  const { cards } = strategyCards({ ...fixture(), report: { groups: g } });
  const shorts = cards.find(c => c.key === 'central:Shorts');
  assert.equal(shorts.realN, 3);
  assert.deepEqual(decideWord(shorts), { tone: 'down', text: 'Pierde en rango con volatilidad alta: −0.94 R por señal en 16' });
  const t08 = cards.find(c => c.name === 'T08 VPA');
  assert.match(decideWord(t08).text, /^Gana en rango con volatilidad baja/);
  assert.equal(decideWord({ regime: [] }), null);
});

let failed = 0;
test('primero las que ya hicieron trades, después las que solo dieron señales', () => {
  assert.equal(workRank({ realN: 3, liveN: 40 }), 2);
  assert.equal(workRank({ realN: 0, liveN: 14 }), 1);
  assert.equal(workRank({ realN: 0, liveN: 0 }), 0);
  assert.equal(workRank(null), 0);
  assert.equal(workRank(undefined), 0);
});

for (const [name, run] of tests) {
  try { run(); console.log(`ok   ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}\n     ${e.message}`); }
}
console.log(`\n${tests.length - failed} de ${tests.length}`);
if (failed) process.exit(1);
