// El panel del backtesting global (03/12, prototipo D): los lugares y sus vistas, lo que dice la mesa, la respuesta de
// una corrida, la mayor caída de su curva y la etiqueta de cada fase. Uso: node tests/mesa.test.mjs
import assert from 'node:assert/strict';
import { PLACES, VIEW_LABEL, cutSentence, drawdown, regimeSentence, mesaShort, mesaTitle, phaseLabel, placeOf, sepRows, verdictOf } from '../src/components/backtesting/mesa.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('cada pestaña de antes está en un solo lugar, con su nombre', () => {
  const all = PLACES.flatMap(place => place.views);
  assert.equal(new Set(all).size, all.length);
  for (const view of ['armar', 'regla', 'resumen', 'trades', 'patrones', 'todas', 'estrategias', 'historial', 'ordenes', 'revision', 'barrido', 'busqueda', 'regimen']) {
    assert.ok(all.includes(view), view);
    assert.ok(VIEW_LABEL[view], view);
  }
  assert.equal(placeOf('trades'), 'informe');
  assert.equal(placeOf('busqueda'), 'explorar');
  assert.equal(placeOf('regla'), 'armar');
});

test('la mesa dice la versión, los cambios sin guardar y de dónde viene', () => {
  assert.equal(mesaTitle({ kind: 'kitchen', id: 't02', version: 5, name: 'T02', dirty: false }).sub, 'Versión 5');
  assert.match(mesaTitle({ kind: 'kitchen', id: 't02', version: 5, name: 'T02', dirty: true }).sub, /sin guardar respecto de la versión 5/);
  assert.equal(mesaTitle({ kind: 'kitchen', id: null, name: 'Nueva', dirty: true }).sub, 'Estrategia nueva, sin guardar');
  assert.equal(mesaShort({ kind: 'kitchen', id: 't02', version: 5, name: 'T02', dirty: false }), 'T02 · v5');
  assert.equal(mesaShort({ kind: 'run', rule: { kitchen: {}, kitchenRef: { name: 'T02', v: 3 } } }), 'T02 · v3');
  assert.equal(mesaTitle({ kind: 'rule', rule: { name: 'nueva' } }).sub, 'Regla de «Avanzado»');
  assert.match(mesaTitle({ kind: 'kitchen', id: 't02', version: 1, name: 'T02 (barrido)', dirty: true, newName: true }).sub, /estrategia nueva/);
  assert.equal(mesaTitle(null).name, 'Nada en la mesa');
});

test('la respuesta: con margen, sin margen, no gana y pocos trades', () => {
  const run = (n, avgR, clear, phase = 1) => ({ phase, summary: { n, avgR }, edge: { r: 0.2, low: clear ? 0.05 : -0.01, high: 0.5, clear } });
  assert.equal(verdictOf(run(240, 0.22, false)).kind, 'warn');
  assert.equal(verdictOf(run(289, 0.29, true)).title, 'Gana y le gana al azar');
  assert.equal(verdictOf(run(117, 0.29, true, 2)).title, 'Gana y pasa la comprobación');
  assert.equal(verdictOf(run(70, -0.28, false)).title, 'No gana');
  assert.equal(verdictOf(run(12, 0.5, true)).kind, 'none');
  assert.equal(verdictOf({ summary: {} }).title, 'No dejó trades cerrados');
});

test('la mayor caída de la curva', () => {
  const points = [[1, 1], [2, 3], [3, 0], [4, -1], [5, 4], [6, 2]];
  assert.deepEqual(drawdown(points), { from: 1, to: 3, depth: 4 });
  assert.equal(drawdown([]).depth, 0);
});

test('cada fase: corrida, sin correr o pide la 2', () => {
  const runs = { 1: { avgR: 0.22, n: 240 } };
  assert.deepEqual(phaseLabel(1, runs).text, '+0.22 R · 240');
  assert.equal(phaseLabel(2, runs).state, 'open');
  assert.equal(phaseLabel(3, runs).state, 'locked');
  assert.equal(phaseLabel(3, runs, true).state, 'open');
  assert.equal(phaseLabel(3, { ...runs, 2: { avgR: -0.1, n: 30 } }).state, 'open');
});

test('patrones: la frase de cada corte y las medidas que más separan', () => {
  const years = [{ label: '2021', n: 65, avgR: 0.508 }, { label: '2023', n: 77, avgR: -0.073 }, { label: '2020', n: 12, avgR: -0.9 }];
  assert.match(cutSentence(years), /^2023 resta: -0.07 R en 77 trades/);
  assert.match(cutSentence([{ label: 'Largos', n: 125, avgR: 0.3 }, { label: 'Cortos', n: 115, avgR: 0.14 }]), /Gana en todos.*Largos/);
  assert.match(cutSentence([{ label: 'x', n: 5, avgR: 1 }]), /Con menos de 30/);
  assert.match(cutSentence([{ label: '20-24', n: 50, avgR: -0.1 }, { label: '00-04', n: 14, avgR: 0.6 }]), /Los demás tienen menos de 30/);
  assert.match(cutSentence([{ label: '2025', n: 45, avgR: -0.09 }, { label: '2026', n: 78, avgR: -0.03 }]), /El que menos pierde: 2026/);
  const wl = { rows: [{ key: 'a', share: 0.55 }, { key: 'b', share: 0.39 }, { key: 'c', share: 0.62 }] };
  assert.deepEqual(sepRows(wl, 2).map(r => r.key), ['c', 'b']);
});

test('régimen: dónde gana más y dónde menos, con muestra', () => {
  const names = { rango: 'Rango', subida: 'Subida', bajada: 'Bajada' };
  const rows = [{ label: 'rango', n: 111, avgR: 0.32 }, { label: 'subida', n: 72, avgR: 0.34 }, { label: 'bajada', n: 56, avgR: -0.11 }];
  assert.match(regimeSentence(rows, names), /^Gana más en subida \(\+0.34 R en 72 trades\); en bajada, pierde/);
  assert.match(regimeSentence([{ label: 'rango', n: 5, avgR: 1 }], names), /Con menos de 30/);
  assert.match(regimeSentence([{ label: 'rango', n: 46, avgR: -0.02 }, { label: 'bajada', n: 41, avgR: -0.27 }], names), /^Pierde en todos; lo que menos pierde: rango/);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FALLA ${name}\n      ${error.message}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} correctas`);
process.exit(failed ? 1 : 0);
