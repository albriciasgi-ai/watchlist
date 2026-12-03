// El seguimiento del journal (src/journalInsights.js, 03/12/2026): la barra de cada señal, los tonos y lo que cambió de
// un momento a otro, el dibujo de lo mejor contra lo peor, la franja del backtest, los carriles de lo amontonado, la
// casilla del régimen, las curvas y las palabras de una lección, y la estrategia de un trade.
// Uso: node tests/journalinsights.test.mjs
import assert from 'node:assert/strict';
import {
  crowdLanes, excursionWords, fanShape, lessonCurves, lessonWords, liveWords, regimeCell, rWord, scatterLayout, scoreBar,
  strategyOfTrade, toneChanges, toneCount,
} from '../src/journalInsights.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('la barra de un puntaje sale del centro hacia su lado', () => {
  assert.deepEqual(scoreBar(0.5), { left: 50, width: 25 });
  assert.deepEqual(scoreBar(-1), { left: 0, width: 50 });
  assert.deepEqual(scoreBar(3), { left: 50, width: 50 });
  assert.equal(scoreBar(null), null);
});

test('los tonos se cuentan y lo que empeoró se marca', () => {
  const a = [{ key: 'trend', name: 'Tendencia', tone: 'fav' }, { key: 'vol', name: 'Volumen', tone: 'neu' }, { key: 'btc', name: 'BTC', tone: 'nod' }];
  const b = [{ key: 'trend', name: 'Tendencia', tone: 'con' }, { key: 'vol', name: 'Volumen', tone: 'fav' }, { key: 'btc', name: 'BTC', tone: 'con' }];
  assert.deepEqual(toneCount(b), { fav: 1, con: 2, neu: 0, nod: 0 });
  const c = toneChanges(a, b);
  assert.equal(c.length, 2, 'lo que no tenía dato no cuenta');
  assert.ok(c.find(x => x.key === 'trend').worse);
  assert.ok(!c.find(x => x.key === 'vol').worse);
});

test('lo mejor contra lo peor: el 0 a la derecha, +1R arriba del 0, ganadoras marcadas', () => {
  const L = scatterLayout([{ trade_id: 'a', best_r: 2, worst_r: -0.4, r: 1.8 }, { trade_id: 'b', best_r: 0.2, worst_r: -1, r: -1 },
    { trade_id: 'c', best_r: null, worst_r: -1, r: -1 }], 400, 200);
  assert.equal(L.points.length, 2);
  assert.ok(L.xm1 < L.x0 && L.y1 < L.y0 && L.y2 < L.y1);
  assert.ok(L.points[0].won && !L.points[1].won);
  assert.ok(L.points[0].cy < L.points[1].cy, 'la que fue más lejos a favor queda más arriba');
  assert.equal(scatterLayout([]), null);
});

test('la franja del backtest: un área cerrada, con el vivo desde 0', () => {
  const F = fanShape({ p5: [0, -1, -2], p50: [0, 0.5, 1], p95: [0, 2, 4] }, [1, 3], 200, 100);
  assert.ok(F.area.startsWith('M') && F.area.endsWith('Z'));
  assert.equal((F.area.match(/L/g) || []).length, 5, 'tres puntos arriba y tres abajo');
  assert.ok(F.live.startsWith('M0.0 '));
  assert.ok(F.zero > 0 && F.zero < 100);
  assert.equal(fanShape(null, []), null);
});

test('lo amontonado: los que se pisan van en otro carril, cada lado aparte', () => {
  const spans = [
    { trade_id: '1', side: 'Buy', opened_at: 0, closed_at: 50 }, { trade_id: '2', side: 'Buy', opened_at: 10, closed_at: 30 },
    { trade_id: '3', side: 'Buy', opened_at: 60, closed_at: 80 }, { trade_id: '4', side: 'Sell', opened_at: 20, closed_at: null },
  ];
  const L = crowdLanes(spans, 0, 100, 100);
  assert.deepEqual(L.Buy.map(x => x.lane), [0, 1, 0]);
  assert.equal(L.BuyLanes, 2);
  assert.equal(L.Sell[0].w, 80, 'la abierta llega a ahora');
});

test('la casilla del régimen: verde si gana, más fuerte con 10 o más', () => {
  assert.equal(regimeCell({ n: 12, sum_r: 6, avg_r: 0.5 }).color, 'var(--ux-up)');
  assert.ok(regimeCell({ n: 12, sum_r: 6, avg_r: 0.5 }).strong);
  assert.equal(regimeCell({ n: 2, sum_r: -2, avg_r: -1 }).color, 'var(--ux-down)');
  assert.equal(regimeCell(null).text, '—');
});

test('una lección: sus curvas y sus palabras', () => {
  const C = lessonCurves([1, 0, 2], [1, 1, 3]);
  assert.ok(C.real.startsWith('M') && C.shadow.startsWith('M'));
  assert.equal(lessonCurves([1], [1]), null);
  assert.match(lessonWords({ n: 40, skipped_n: 10, skipped_wins: 2, gain_r: 3.5, decided: true }), /\+3\.50 R mejor/);
  assert.match(lessonWords({ n: 8, skipped_n: 3, skipped_wins: 2, gain_r: -1, decided: false }), /peor.*Muestra pequeña/);
  assert.match(lessonWords({ n: 5, skipped_n: 0 }), /ninguna/);
});

test('las palabras de una posición en vivo y del recorrido', () => {
  const p = { con_now: 4, con_open: 1, at_open: [{ key: 'trend', name: 'Tendencia', tone: 'fav' }], now: [{ key: 'trend', name: 'Tendencia', tone: 'con' }] };
  assert.match(liveWords(p), /4 de 7 en contra ahora \(al abrir, 1\): tendencia se dio vuelta/);
  assert.match(liveWords({ ...p, now: null }), /calculando/);
  const w = excursionWords({ n: 10, wins: 4, losers: 6, never_half: 3, lost_after_1r: 1, win_mae_median: 0.4, left_on_table: 2.1 });
  assert.equal(w.length, 4);
  assert.deepEqual(excursionWords({ n: 0 }), []);
});

test('R con signo y la estrategia de un trade', () => {
  assert.equal(rWord(1.234), '+1.23 R');
  assert.equal(rWord(-0.5), '−0.50 R');
  assert.equal(rWord(null), '—');
  assert.equal(strategyOfTrade({ origin: 'CENTRAL', pattern: 'T08 VPA v3' }), 'central:T08 VPA');
  assert.equal(strategyOfTrade({ origin: 'MANUAL', pattern: 'MANUAL_LIMIT' }), '');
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
