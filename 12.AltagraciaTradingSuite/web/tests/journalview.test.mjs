// Las cuentas del Journal (src/journalView.js): periodo, resumen, días, calendario, grupos, R y línea de tiempo.
// Uso: node tests/journalview.test.mjs
import assert from 'node:assert/strict';
import {
  applyFilters, closedIn, dailySeries, dayTotals, excursion, filterChoices, groupTotals, listGroups, matchesQuery, monthCalendar, periodFor,
  periodRange, rHistogram, summaryStats, tradeTimeline, clampSheet, SHEET_DEFAULT, SHEET_MIN, LIST_MIN
} from '../src/journalView.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) <= tol, `${a} no es ${b}`);
const HOUR = 3600000;
const DAY = 24 * HOUR;
// Domingo 29/11/2026, 18:06 en Colombia (23:06 UTC)
const NOW = Date.UTC(2026, 10, 29, 23, 6);

test('el periodo: este mes, el anterior y los últimos días, con días de Colombia', () => {
  const m0 = periodRange('m0', NOW);
  assert.equal(m0.from, Date.UTC(2026, 10, 1, 5, 0));
  assert.equal(m0.label, 'Noviembre 2026');
  assert.deepEqual(m0.month, { y: 2026, m: 10 });
  assert.equal(m0.days, 30);   // Del 1 a las 00:00 hasta hoy, y uno de más
  const m1 = periodRange('m1', NOW);
  assert.equal(m1.from, Date.UTC(2026, 9, 1, 5, 0));
  assert.equal(m1.to, Date.UTC(2026, 10, 1, 5, 0));
  assert.equal(m1.label, 'Octubre 2026');
  const d7 = periodRange('d7', NOW);
  assert.equal(d7.days, 7);
  assert.equal(d7.month, null);
  // En enero, el mes anterior es diciembre del año anterior
  assert.equal(periodRange('m1', Date.UTC(2027, 0, 10, 15)).label, 'Diciembre 2026');
});

test('al volver del gráfico, el periodo que incluye al trade', () => {
  assert.equal(periodFor({ status: 'closed', closed_at: NOW - 5 * DAY }, NOW), 'm0');
  assert.equal(periodFor({ status: 'closed', closed_at: Date.UTC(2026, 9, 15) }, NOW), 'm1');
  assert.equal(periodFor({ status: 'closed', closed_at: NOW - 100 * DAY }, NOW), 'd365');
  assert.equal(periodFor({ status: 'open', opened_at: NOW - 400 * DAY }, NOW), 'm0');
});

const T = (i, pnl, r, extra = {}) => ({ trade_id: `t${i}`, status: 'closed', symbol: 'BTCUSDT', side: 'Buy', origin: 'MANUAL', source: 'MANUAL_TRADE', closed_at: NOW - (10 - i) * DAY, pnl, r, ...extra });

test('las cifras del resumen: acierto, factor de beneficio, medias, R y la mayor caída con sus días', () => {
  const s = summaryStats([T(1, 10, 2), T(2, -5, -1), T(3, 3, 0.6), T(4, 0, null)]);
  assert.equal(s.n, 4);
  near(s.net, 8);
  assert.deepEqual([s.wins, s.losses], [2, 1]);
  near(s.winRate, 0.5);
  near(s.profitFactor, 2.6);
  near(s.avgWin, 6.5);
  near(s.avgLoss, -5);
  near(s.ratio, 1.3);
  near(s.avgR, 1.6 / 3);
  assert.equal(s.noR, 1);
  near(s.drawdown.amount, 5);
  assert.equal(s.drawdown.from, NOW - 9 * DAY);
  assert.equal(s.drawdown.to, NOW - 8 * DAY);
  near(s.drawdown.r, -1);
  assert.deepEqual(s.equity, [0, 10, 5, 8, 8]);
  assert.equal(summaryStats([]).winRate, null);
  assert.equal(summaryStats([T(1, -2, -1)]).drawdown.from, null);   // Cae desde el comienzo
});

test('los días, la serie de la gráfica y la lista agrupada', () => {
  const closed = [T(1, 10, 2), { ...T(2, -5, -1), closed_at: NOW - 9 * DAY + HOUR }, T(3, 3, 0.6)];
  const days = dayTotals(closed);
  assert.equal(days.length, 2);
  assert.equal(days[0].n, 2);
  near(days[0].pnl, 5);
  assert.deepEqual(dailySeries(days).map(d => d.cum), [5, 8]);
  const groups = listGroups([...closed, { trade_id: 'o', status: 'open', opened_at: NOW - HOUR }, { ...T(9, 1, 0.5), closed_at: NOW - 2 * HOUR }], NOW);
  assert.deepEqual(groups.map(g => g.words || g.label), ['Abiertos ahora', 'Hoy', '2026-11-22', '2026-11-20']);
  assert.equal(groups[1].trades[0].trade_id, 't9');
});

test('el calendario de noviembre de 2026: empieza el lunes 26 de octubre, con el total de cada semana', () => {
  const days = dayTotals([{ ...T(1, 12.4, 1), closed_at: Date.UTC(2026, 10, 2, 15) }, { ...T(2, -8.2, -1), closed_at: Date.UTC(2026, 10, 3, 15) }]);
  const cal = monthCalendar(2026, 10, days);
  assert.equal(cal.weeks.length, 6);
  assert.equal(cal.weeks[0].days[0].day, '2026-10-26');
  assert.equal(cal.weeks[0].days[0].inMonth, false);
  assert.equal(cal.weeks[0].days[6].day, '2026-11-01');
  near(cal.weeks[1].pnl, 4.2);
  assert.equal(cal.weeks[1].n, 2);
  assert.deepEqual([cal.winners, cal.losers], [1, 1]);
});

test('filtros, por origen y por moneda, la distribución de R y la búsqueda', () => {
  const list = [T(1, 10, 2), T(2, -5, -1, { symbol: 'ETHUSDT', origin: 'CENTRAL', source: 'CENTRAL', pattern: 'Rechazo VAL', notes: [{ text: 'Entré tarde' }] }), T(3, 3, null, { origin: 'externa', source: null })];
  const choices = filterChoices(list);
  assert.deepEqual(choices.symbols, ['BTCUSDT', 'ETHUSDT']);
  assert.deepEqual(choices.origins, ['Central · Rechazo VAL', 'Externa', 'Panel']);
  assert.equal(applyFilters(list, { origin: 'Panel' }).length, 1);
  assert.equal(applyFilters(list, { symbol: 'ETHUSDT' })[0].trade_id, 't2');
  const byOrigin = groupTotals(list, t => t.origin);
  assert.deepEqual(byOrigin.map(g => [g.key, g.n]), [['MANUAL', 1], ['externa', 1], ['CENTRAL', 1]]);
  const hist = rHistogram(list);
  assert.equal(hist.none, 1);
  assert.equal(hist.counts.reduce((a, b) => a + b, 0), 2);
  assert.equal(hist.counts[2], 1);   // −1 cae en el tramo de −1 a −0.5
  assert.equal(matchesQuery(list[1], 'tarde'), true);
  assert.equal(matchesQuery(list[1], 'rechazo'), true);
  assert.equal(matchesQuery(list[0], 'tarde'), false);
  assert.equal(closedIn(list, periodRange('d7', NOW)).length, 1);   // El de hace justo 7 días entra
  assert.equal(closedIn(list, periodRange('m0', NOW)).length, 3);
});

test('el recorrido en R y la línea de tiempo del trade', () => {
  const ex = excursion({ r: 2.05 }, { best_r: 2.34, worst_r: -0.16 });
  near(ex.zero, (1 / 3.34) * 100, 0.01);
  assert.ok(ex.exit > ex.zero && ex.best > ex.exit);
  assert.equal(excursion({ r: 1 }, {}), null);
  const t = {
    status: 'closed', symbol: 'BTCUSDT', side: 'Buy', size: 0.02, entry: 68210, initial_stop_loss: 67832, initial_take_profit: 69062,
    opened_at: NOW - 3 * HOUR, closed_at: NOW - HOUR, exit: 69062, take_profit: 69062, pnl: 15.5, r: 2.05,
    decision: { at: NOW - 3 * HOUR - 7 * 60000, note: 'Rechazo en el VAL', order: { type: 'Limit', qty: 0.02, entry: 68210 }, levels: [{ label: 'VAL' }] },
    changes: [{ at: NOW - 2 * HOUR, stop_loss: 68210 }],
    closes: [{ closed_at: NOW - HOUR, qty: 0.02, exit: 69062, pnl: 15.5 }],
    images: [{ kind: 'decision', at: NOW - 3 * HOUR - 7 * 60000 }, { kind: 'after', at: NOW - HOUR, until: NOW - 10 * 60000 }],
  };
  const line = tradeTimeline(t);
  assert.deepEqual(line.map(x => x.title), ['Decisión', 'Apertura', 'SL a la entrada', 'Cierre por TP', '10 velas después']);
  assert.equal(line[0].detail, 'Limit 0.02 a 68210');
  assert.ok(line[0].image);
  assert.equal(line[2].detail, '67832 → 68210');
});

test('el ancho de la ficha queda entre su mínimo y lo que deja a la lista', () => {
  assert.equal(clampSheet(undefined), SHEET_DEFAULT);
  assert.equal(clampSheet('basura', 1300), SHEET_DEFAULT);
  assert.equal(clampSheet(100, 1300), SHEET_MIN);
  assert.equal(clampSheet(560, 1300), 560);
  assert.equal(clampSheet(1200, 1300), 1300 - LIST_MIN);
  assert.equal(clampSheet(600, 500), SHEET_MIN, 'en una ventana angosta, al menos el mínimo');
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
