// Las fases 3 y 4 de «medir todo en cada trade» (src/journalMoments.js y src/journalMeasuresExcel.js, 02/12/2026): las
// medidas de cada momento, la trayectoria en dibujo y en palabras, y la hoja «Medidas» del Excel del informe, también
// armada con exceljs.
// Uso: node tests/journalmoments.test.mjs
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { measuresSheet, momentEmpty, momentsOf, momentValues, trajectoryShape, trajectoryWords } from '../src/journalMoments.js';
import { measuresWorkbook } from '../src/journalMeasuresExcel.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

const DATA = {
  available: true, decision_candle: 1000, decision: { a: 1, b: 2 },
  moments: { open: { same: 'decision', candle: 1000, at: 1100 }, close: { candle: 5000, at: 5100, values: { a: -1, b: 3 } } },
};

test('las medidas de cada momento; la apertura en la vela de la decision repite sus valores', () => {
  assert.deepEqual(momentValues(DATA, 'decision'), { a: 1, b: 2 });
  assert.deepEqual(momentValues(DATA, 'open'), { a: 1, b: 2 });
  assert.deepEqual(momentValues(DATA, 'close'), { a: -1, b: 3 });
  assert.equal(momentValues({ ...DATA, moments: {} }, 'close'), null);
  assert.equal(momentValues({ available: false }, 'decision'), null);
});

test('por que quedo vacia una medida: de la decision, de otro momento o la misma vela', () => {
  const d = { available: true, empty: { fvg_ahead_15m: 'ningún FVG' },
    moments: { open: { same: 'decision' }, close: { values: {}, empty: { smc_ob_atr_4h: 'ningún order block' } } } };
  assert.equal(momentEmpty(d, 'decision').fvg_ahead_15m, 'ningún FVG');
  assert.equal(momentEmpty(d, 'open').fvg_ahead_15m, 'ningún FVG', 'la apertura en la vela de la decision repite');
  assert.equal(momentEmpty(d, 'close').smc_ob_atr_4h, 'ningún order block');
  assert.deepEqual(momentEmpty({ available: true, decision: {} }, 'decision'), {}, 'sin motivos, nada');
  assert.deepEqual(momentEmpty(null, 'decision'), {});
});

test('los momentos que tiene el trade, con su vela', () => {
  const list = momentsOf(DATA);
  assert.deepEqual(list.map(m => m.id), ['decision', 'open', 'close']);
  assert.equal(list[1].same, true);
  assert.equal(list[2].candle, 5000);
  assert.deepEqual(momentsOf({ available: true, decision: {} }).map(m => m.id), ['decision']);
});

test('la trayectoria en dibujo: la banda, la linea y las lineas de 0 y ±1R', () => {
  const shape = trajectoryShape({ r: [0, 0.5, 1.5, 2], hi: [0.2, 0.8, 1.8, 2.5], lo: [-0.3, 0.1, 1.0, 1.6] }, 100, 50, 0);
  assert.equal(shape.top, 2.5);
  assert.equal(shape.bottom, -1.2);
  assert.ok(shape.plus1 < shape.zero && shape.zero < shape.minus1);
  assert.equal(shape.line.split(' ').length, 4);
  assert.equal(shape.band.split(' ').length, 8);
  assert.equal(trajectoryShape({ r: [] }, 100, 50), null);
});

test('la trayectoria en palabras', () => {
  const text = trajectoryWords({ to_1r_min: 20, to_2r_min: 150, best_min: 150, worst_before_best: -0.55, to_minus_half_min: 15 });
  assert.match(text, /tocó \+1R a los 20 min/);
  assert.match(text, /\+2R a los 2 h 30 min/);
  assert.match(text, /antes de eso llegó a -0.55R/);
  assert.match(trajectoryWords({ to_1r_min: null }), /nunca tocó \+1R/);
});

const TABLE = {
  catalog: [{ key: 'a', label: 'Medida A', group: 'G1' }, { key: 'b', label: 'Medida B', group: 'Testigos · EMA' }],
  rows: [
    { trade_id: 't1', group: 'Manuales (panel)', symbol: 'BTCUSDT', side: 'Buy', opened_at: Date.UTC(2026, 11, 1, 15), closed_at: Date.UTC(2026, 11, 1, 17),
      pnl: 5, r: 1.5, decision: { a: 1, b: 2 }, open: { a: 1, b: 2 }, close: { a: -1, b: null }, trajectory: { to_1r_min: 20 } },
    { trade_id: 't2', group: 'Central · X', symbol: 'ETHUSDT', side: 'Sell', pnl: -2, r: -1, decision: null, open: null, close: null },
  ],
};

test('la hoja «Medidas»: una columna por medida y momento, despues de las del trade y su trayectoria', () => {
  const sheet = measuresSheet(TABLE.rows, TABLE.catalog);
  assert.equal(sheet.header.length, sheet.fixed + 2 * 3);
  assert.equal(sheet.header[sheet.fixed], 'Medida A · Decidir');
  assert.equal(sheet.header[sheet.fixed + 5], 'Medida B · Cerrar');
  assert.deepEqual(sheet.rows[0].slice(sheet.fixed), [1, 1, -1, 2, 2, null]);
  assert.equal(sheet.rows[0][3], 'Largo');
  assert.equal(sheet.rows[0][14], 20);                         // minutos a +1R
  assert.deepEqual(sheet.rows[1].slice(sheet.fixed), [null, null, null, null, null, null]);
  assert.deepEqual(sheet.groups, ['G1', 'G1', 'G1', 'Testigos · EMA', 'Testigos · EMA', 'Testigos · EMA']);
});

test('el libro de Excel: Medidas, Por estrategia y el catalogo', async () => {
  const { workbook, trades, columns } = measuresWorkbook(ExcelJS, TABLE, [{ label: 'Manuales (panel)', n: 1, wins: 1, win_rate: 1, pnl: 5, avg_r: 1.5 }]);
  assert.equal(trades, 2);
  assert.deepEqual(workbook.worksheets.map(w => w.name), ['Medidas', 'Por estrategia', 'Medidas (catálogo)']);
  const ws = workbook.getWorksheet('Medidas');
  assert.equal(ws.getRow(1).getCell(columns).value, 'Medida B · Cerrar');
  assert.ok(ws.getRow(2).getCell(7).value instanceof Date);   // la apertura como fecha de Excel
  const buffer = await workbook.xlsx.writeBuffer();
  assert.ok(buffer.byteLength > 1000);
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    console.log(`PASA  ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FALLA ${name}\n      ${e.message}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} pasan`);
process.exit(failed ? 1 : 0);
