// El foco del gráfico y la tira de señales (28/11/2026, etapa 3). Uso: node tests/focus.test.mjs
import assert from 'node:assert/strict';

const log = console.log;
console.log = () => {};
const { hiddenBoxIds, positionSpans, stripRow, withStrip } = await import('../src/components/backtesting/focus.js');

const tests = [];
const test = (name, run) => tests.push([name, run]);
const M15 = 15 * 60000;
const T = Date.UTC(2026, 0, 5);

test('la tira marca la señal en su vela y la posición en las suyas, sin repetir velas', () => {
  const row = stripRow({ label: 'A', tone: '1, 2, 3', tfMs: M15, signals: [T + 2 * M15], spans: [[T + 2 * M15 + 60000, T + 5 * M15 + 1]] });
  assert.deepEqual(row.items, [[T + 2 * M15, 1], [T + 3 * M15, 2], [T + 4 * M15, 2], [T + 5 * M15, 2]]);
  assert.equal(row.tf, M15);
});

test('las posiciones: solo las de la cuenta, ejecutadas; abierta hasta ahora; nada después de ahora', () => {
  const orders = [
    { account: 'k:a', executedAt: T, exitTime: T + M15, status: 'closed' },
    { account: 'k:a', executedAt: T + 4 * M15, status: 'open' },
    { account: 'k:b', executedAt: T, exitTime: T + M15, status: 'closed' },
    { executedAt: T, status: 'open' },                          // «Manual»
    { account: 'k:a', status: 'pending' },                      // Sin ejecutar
    { account: 'k:a', executedAt: T + 20 * M15, status: 'open' } // Después de ahora (tras retroceder)
  ];
  assert.deepEqual(positionSpans(orders, 'k:a', T + 6 * M15), [[T, T + M15], [T + 4 * M15, T + 6 * M15]]);
  assert.deepEqual(positionSpans(orders, 'manual', T + 6 * M15), [[T, T + 6 * M15]]);
});

test('la tira va debajo de las filas del foco, y lo que se ubica por filas se mueve con ella', () => {
  const focus = [
    { kind: 'ticks', tf: M15, rows: 2, row: 0, label: 'Contexto', items: [] },
    { kind: 'ticks', tf: M15, rows: 2, row: 1, label: 'Señal', items: [] },
    { kind: 'signal', tf: M15, time: T, rows: 2, dir: -1 },
    { kind: 'line', tf: M15, points: [] }
  ];
  const strip = [stripRow({ label: 'A', tone: '1, 2, 3', tfMs: M15 }), stripRow({ label: 'B', tone: '4, 5, 6', tfMs: M15 })];
  const out = withStrip(focus, strip);
  const rows = out.filter(band => band.kind === 'ticks');
  assert.deepEqual(rows.map(band => [band.label, band.row, band.rows]), [['Contexto', 0, 4], ['Señal', 1, 4], ['A', 2, 4], ['B', 3, 4]]);
  assert.equal(out.find(band => band.kind === 'signal').rows, 4);
  assert.equal(out.find(band => band.kind === 'line').rows, undefined);
  assert.equal(withStrip(focus, []), focus, 'sin tira, las franjas del foco como estaban');
  assert.deepEqual(withStrip([], strip).map(band => band.row), [0, 1], 'sin foco, solo la tira');
});

test('se ocultan las cajas de las otras cuentas', () => {
  const orders = [{ tpslBoxId: 'b1' }, { account: 'k:a', tpslBoxId: 'b2' }, { account: 'k:b', tpslBoxId: 'b3' }, { account: 'k:a' }];
  assert.deepEqual([...hiddenBoxIds(orders, 'k:a')].sort(), ['b1', 'b3']);
  assert.deepEqual([...hiddenBoxIds(orders, 'manual')].sort(), ['b2', 'b3']);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    log(`FALLA ${name}: ${error.message}`);
  }
}
log(`${tests.length - failed} de ${tests.length} pruebas correctas`);
process.exit(failed ? 1 : 0);
