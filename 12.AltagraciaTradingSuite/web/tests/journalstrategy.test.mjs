// La pestaña «Estrategia» de la ficha del trade (src/journalStrategy.js, 02/12/2026): las capas en la vela de la señal
// con su valor, cada bloque con hace cuántas velas se cumplió, la tira capa por capa, lo que hizo la semiautomática y
// la fila corta de cada estrategia armada al decidir. Con las piezas reales de la cocina de App 1.
// Uso: node tests/journalstrategy.test.mjs
import assert from 'node:assert/strict';
import { actionText, agoText, blockRows, docOf, layerRows, sideName, stepWords, trailRows, watchSummary } from '../src/journalStrategy.js';
import { normalizeDoc, stepText, TONES } from '../../../1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenDoc.js';
import { blockText } from '../../../1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenCatalog.js';

const KIT = { TONES, normalizeDoc, stepText, blockText };
const tests = [];
const test = (name, run) => tests.push([name, run]);

const DOC = {
  side: 'long',
  ctx: [{ uid: 'c1', id: 'pgrande', p: { s: 'vol', k: 2 } }],
  zone: { picks: [], rel: 'near', atr: 0.5, when: 'first' },
  gat: [{ mode: 'all', win: 3, blocks: [{ uid: 'g1', id: 'pgrande', p: { s: 'vol', k: 3 } }, { uid: 'g2', id: 'pgrande', p: { s: 'vol', k: 4 } }] }],
  links: [],
};
const STATE = {
  side: 1, signal: true, near: false, stepsLive: 1, stepsTotal: 1,
  context: { has: true, ok: true, bars: 4 },
  zone: { has: true, ok: false, touch: false, near: true, left: false, distAtr: 0.8 },
  steps: [{ step: 0, done: true, reachedAgo: 0, live: true, left: null, have: 2, need: 2, of: 2, win: 3 }],
  blocks: { c1: 2, g1: 0, g2: null },
  trail: { t: 0, n: 3, ctx: '011', zone: '045', dist: [2, 0.4, 0.8], steps: [{ need: 2, of: 2, live: '001', have: '012' }], sig: '001', near: '010' },
};

test('el lado del trade como lo nombra la cocina', () => {
  assert.equal(sideName('Buy'), 'long');
  assert.equal(sideName(-1), 'short');
});

test('el documento de la version exacta', () => {
  const doc = docOf({ 'kx|2': { doc: DOC } }, 'kx', 2, KIT);
  assert.equal(doc.gat[0].blocks.length, 2);
  assert.equal(docOf({}, 'kx', 2, KIT), null);
});

test('las capas con su valor en numeros', () => {
  const rows = layerRows(STATE, KIT);
  assert.deepEqual(rows.map(r => r.label), ['Contexto', 'Zona', 'Paso 1', 'Señal']);
  assert.equal(rows[0].ok, true);
  assert.match(rows[0].detail, /4 velas seguidas/);
  assert.equal(rows[1].ok, false);
  assert.match(rows[1].detail, /0.8 ATR/);
  assert.match(rows[1].detail, /cerca/);
  assert.match(rows[2].detail, /2 de 2 bloques juntos/);
  assert.match(rows[2].detail, /cumplido en esta vela/);
  assert.equal(rows[3].ok, true);
  assert.equal(rows[2].tone, TONES.step);
});

test('cada bloque con su capa y hace cuantas velas se cumplio', () => {
  const rows = blockRows(STATE, normalizeDoc(DOC), 'long', KIT);
  assert.deepEqual(rows.map(r => r.where), ['Contexto', 'Paso 1', 'Paso 1']);
  assert.deepEqual(rows.map(r => r.ago), [2, 0, null]);
  assert.ok(rows.every(r => r.known && r.text));
  assert.equal(agoText(0), 'en esta vela');
  assert.equal(agoText(1), 'hace 1 vela');
  assert.equal(agoText(null), 'no en las últimas 200 velas');
  // Una lectura sin bloques (anterior al 02/12) no inventa nada
  assert.ok(blockRows({}, normalizeDoc(DOC), 'long', KIT).every(r => !r.known));
});

test('el texto del paso sale de la cocina', () => {
  assert.ok(stepWords(normalizeDoc(DOC), 0, 'long', KIT).startsWith('se juntan '));
  assert.equal(stepWords(normalizeDoc(DOC), 5, 'long', KIT), '');
});

test('la tira: lleno donde se cumple, a medias cerca de la zona o con algun bloque del paso', () => {
  const rows = trailRows(STATE.trail, KIT);
  assert.deepEqual(rows.map(r => r.label), ['C', 'Z', '1', '▲']);
  assert.deepEqual(rows[0].cells, [0, 2, 2]);
  assert.deepEqual(rows[1].cells, [0, 1, 2]);   // 4 = cerca; 5 = se cumple y cerca
  assert.deepEqual(rows[2].cells, [0, 1, 2]);
  assert.deepEqual(rows[3].cells, [0, 0, 2]);
  assert.deepEqual(trailRows(null, KIT), []);
});

test('lo que hizo la semiautomatica, en palabras', () => {
  const text = actionText({ status: 'sent', price: 100, stop: 98, target: 104, quantity: 0.5, stop_from: 'swing' });
  assert.match(text, /Orden enviada al bot/);
  assert.match(text, /en el swing anterior/);
  assert.match(actionText(null), /Sin lo que hizo/);
});

test('la fila corta de cada estrategia armada al decidir', () => {
  assert.equal(watchSummary({ state: { signal: true } }), 'en señal');
  assert.equal(watchSummary({ state: { near: true } }), 'a punto');
  assert.equal(watchSummary({ state: { ...STATE, signal: false, near: false, stepsLive: 0 } }), 'con su contexto · zona a 0.8 ATR · 0 de 1 pasos');
  assert.match(watchSummary({ missing: 'no habia una vela' }), /no habia/);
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
