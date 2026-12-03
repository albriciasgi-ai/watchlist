// Probador de reglas del Observador: la regla de la ventana, su forma para el backend y las reglas guardadas.
// Uso: node tests/ruletester.test.mjs
import { TONES } from '../src/components/kitchen/kitchenDoc.js';
import assert from 'node:assert/strict';
import {
  defaultRule, deleteRule, describeRule, fromBackendRule, isRuleTester, loadSavedRules, ruleTesterUrl, saveRule,
  accountStats, sortTrades, testerSymbol, toBackendRule, tradeBoxes, contextBands, skippedSignals, signalChecklist, checklistBand, tradeBands,
  targetInR, chartTfOf, ruleIndicators, ruleWilliamsConfig, ruleSmcConfig, listText, ruleOrderFlowConfig, ruleOFElementsConfig, isRunOf
} from '../src/components/backtesting/ruleTester.js';
import { defaultWilliamsConfig } from '../src/components/indicators/williams.js';
import { defaultSmcConfig } from '../src/components/indicators/smcStructure.js';
import { defaultOFElementsConfig } from '../src/components/indicators/ofElements.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);

function fakeStorage() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
}

test('la regla de fábrica es el ejemplo del pedido: VA, stop en el swing y 2R', () => {
  const rule = toBackendRule(defaultRule());
  assert.deepEqual(rule.recipe.slots, [{ codes: ['VA'], group: 0 }]);
  assert.equal(rule.stop.type, 'swing');
  assert.equal(rule.exit.targetR, 2);
  assert.equal(rule.entry.type, 'market');
  assert.equal(rule.tf, 15);
});

test('sin objetivo viaja como null, y cada elemento elegido es una casilla', () => {
  const rule = toBackendRule({ ...defaultRule(), codes: ['VA', 'EX', 'EX', 'ST'], useTarget: false, mode: 'atLeast', min: 2, window: 3 });
  assert.equal(rule.exit.targetR, null);
  assert.equal(rule.recipe.slots.length, 3, 'un código repetido no hace otra casilla');
  assert.equal(rule.recipe.mode, 'threshold');
  assert.equal(rule.recipe.min, 2);
  assert.equal(rule.recipe.window, 3);
  const all = toBackendRule({ ...defaultRule(), codes: ['VA', 'EX'], mode: 'all', min: 1 });
  assert.equal(all.recipe.mode, 'strict');
});

test('un campo vacío o un marco raro no llegan al backend', () => {
  const rule = toBackendRule({ ...defaultRule(), tf: 7, targetR: '', stopBars: '', filters: [{ key: 'x', op: '>=', value: '' }, { key: 'y', op: '<=', value: 1 }] });
  assert.equal(rule.tf, 15);
  assert.equal(rule.exit.targetR, 2);
  assert.equal(rule.stop.bars, 5);
  assert.deepEqual(rule.filters, [{ key: 'y', op: '<=', value: 1 }]);
});

test('una regla del historial vuelve al editor igual', () => {
  const original = { ...defaultRule(), name: 'Mia', tf: 30, codes: ['EX', 'ST'], window: 2, invert: true, entryType: 'limit', entryAt: 'mid',
    stopType: 'zone', useTarget: false, trail: true, useHorizon: false, opposite: true, oneAtATime: false, filters: [{ key: 'k', op: '<=', value: 2 }] };
  const back = fromBackendRule(toBackendRule(original));
  assert.deepEqual(toBackendRule(back), toBackendRule(original));
  assert.match(describeRule(toBackendRule(original)), /30m · Agotamiento en el extremo \+ Desequilibrios apilados @2 · invertida · limit · stop borde de la zona · stop arrastrado, señal contraria/);
});

test('guardar reemplaza la del mismo nombre y borrar la quita', () => {
  const storage = fakeStorage();
  saveRule({ ...defaultRule(), name: 'A', targetR: 2 }, storage);
  saveRule({ ...defaultRule(), name: 'B' }, storage);
  const list = saveRule({ ...defaultRule(), name: 'A', targetR: 3 }, storage);
  assert.deepEqual(list.map(r => r.name), ['A', 'B']);
  assert.equal(loadSavedRules(storage)[0].targetR, 3);
  assert.deepEqual(deleteRule('A', storage).map(r => r.name), ['B']);
  storage.setItem('tester_rules_v1', 'no es json');
  assert.deepEqual(loadSavedRules(storage), []);
});

test('la dirección de la ventana y su símbolo', () => {
  const location = { origin: 'http://localhost:5173', pathname: '/', search: '?probador=1&symbol=ethusdt' };
  assert.equal(ruleTesterUrl('ETHUSDT', location), 'http://localhost:5173/?probador=1&symbol=ETHUSDT');
  assert.equal(isRuleTester(location), true);
  assert.equal(isRuleTester({ search: '?grafico=2' }), false);
  assert.equal(testerSymbol(location), 'ETHUSDT');
  assert.equal(testerSymbol({ search: '?probador=1&symbol=../x' }), 'BTCUSDT');
});

test('cajas para el gráfico: sin objetivo no hay zona TP y la salida va aparte, y nunca miden menos de una vela', () => {
  const boxes = tradeBoxes([
    { dir: 1, entry: 100, stop: 99, target: 102, exit: 102, entry_t: 0, exit_t: 3600000 },
    { dir: -1, entry: 100, stop: 101, target: null, exit: 98.5, entry_t: 0, exit_t: 0 }
  ], 15);
  assert.deepEqual(boxes[0], { side: 'long', entry: 100, stop: 99, target: 102, noTarget: false, exit: 102, start: 0, end: 3600000 });
  assert.deepEqual(boxes[1], { side: 'short', entry: 100, stop: 101, target: null, noTarget: true, exit: 98.5, start: 0, end: 900000 },
    'su salida ya no se pinta como un TP');
});

test('el trade elegido lleva su salida con el motivo, y el stop de cada vela con su fase', () => {
  const H = 3600000;
  const trade = { dir: -1, entry: 64319, stop: 64589, target: null, exit: 58074, exit_t: 30 * H, entry_t: 2 * H, r: 22.87, reason: 'tiempo', marks: [] };
  const exit = tradeBands(trade, 240).find(b => b.kind === 'exit');
  assert.deepEqual([exit.time, exit.price, exit.good, exit.atEdge], [30 * H, 58074, true, true], 'por tiempo sale al cierre de la vela');
  assert.equal(exit.label, 'Salida por tiempo · +22.87 R');
  const stopped = tradeBands({ ...trade, reason: 'stop en la entrada', exit: 64319, r: -0.03 }, 240).find(b => b.kind === 'exit');
  assert.deepEqual([stopped.good, stopped.atEdge, stopped.label], [false, false, 'Salida en el stop a la entrada · -0.03 R']);
  const byVpa = tradeBands({ ...trade, reason: 'VPA: esfuerzo en contra', r: 1.4 }, 240).find(b => b.kind === 'exit');
  assert.deepEqual([byVpa.atEdge, byVpa.label], [true, 'Salida por el VPA (esfuerzo en contra) · +1.40 R'], 'la salida VPA, en la apertura siguiente');
  const path = [[2 * H, 64589, 'inicial'], [6 * H, 64319, 'entrada'], [10 * H, 63000, 'arrastrado']];
  const steps = contextBands({ success: true, tf: 240, stopPath: path, rows: [], lines: [], elements: [], signals: [] }).find(b => b.kind === 'steps');
  assert.deepEqual([steps.tf, steps.points], [4 * H, path]);
  assert.equal(contextBands({ success: true, tf: 240, rows: [] }).some(b => b.kind === 'steps'), false, 'sin recorrido, nada');
});

test('orden de la tabla: por R, con los vacíos al final', () => {
  const trades = [{ n: 1, r: 0.5, reach: null, votes: ['B'] }, { n: 2, r: -1, reach: 2, votes: ['A'] }, { n: 3, r: 2, reach: 1, votes: ['A'] }];
  assert.deepEqual(sortTrades(trades, 'r', true).map(t => t.n), [3, 1, 2]);
  assert.deepEqual(sortTrades(trades, 'reach', false).map(t => t.n), [3, 2, 1]);
  assert.deepEqual(sortTrades(trades, 'votes', false).map(t => t.n), [2, 3, 1]);
});

test('como cuenta: cada trade arriesga un % del capital al entrar, con posiciones a la vez y retornos diarios', () => {
  const DAY = 86400000;
  // Dos trades abiertos a la vez el día 0 (los dos miden su tamaño con el capital inicial), y uno el día 2
  const trades = [
    { entry_t: 0, exit_t: DAY / 2, r: 2 },
    { entry_t: 1000, exit_t: DAY / 2 + 1000, r: -1 },
    [2 * DAY, 2 * DAY + 3600000, -1]
  ];
  const stats = accountStats(trades, 1);
  assert.equal(stats.trades, 3);
  assert.equal(stats.maxOpen, 2);
  assert.equal(stats.maxOpenRisk, 2);
  assert.equal(stats.days, 3, 'del día 0 al 2, con un día sin cierres');
  // 1 + 0.02 - 0.01 = 1.01, y el tercero pierde 1% de 1.01
  assert.equal(stats.totalReturn, -0.0);
  assert.ok(Math.abs(stats.equity[2][1] - (1.01 * 0.99 - 1) * 100) < 0.01);
  assert.equal(stats.maxDrawdown, 2, 'del máximo de 1.02 a 0.9999: las dos pérdidas seguidas');
  assert.equal(stats.bestDay, 1);
  assert.equal(stats.worstDay, -1);
  assert.equal(stats.annualReturn, null, 'con menos de 3 meses no se anualiza');
  assert.ok(stats.sharpe === null || Number.isFinite(stats.sharpe));
  // El doble de riesgo, el doble de resultado en cada trade
  assert.equal(accountStats(trades, 2).bestDay, 2);
  // Sortino mayor que Sharpe cuando se pierde poco muchas veces y se gana mucho pocas
  const many = Array.from({ length: 300 }, (_, i) => ({ entry_t: i * DAY, exit_t: i * DAY + 3600000, r: i % 5 < 2 ? 2 : -1 }));
  const long = accountStats(many, 1);
  assert.ok(long.sharpe > 0 && long.sortino > long.sharpe);
  assert.ok(long.annualReturn > 0 && long.positiveMonths <= long.months && long.months >= 9);
  assert.equal(accountStats([], 1), null);
  assert.equal(accountStats(trades, 0), null);
});

test('lo que usó la regla en el trade elegido pasa al gráfico: líneas, elementos, régimen, filas y señales', () => {
  const H = 3600000;
  const context = {
    success: true, tf: 240, from: 0, to: 40 * H, side: 1, signal: 8 * H,
    lines: [{ label: 'EMA 50', type: 'ema', points: [[0, 100], [4 * H, 101]] },
      { label: 'VWAP 200', type: 'vwap', points: [[0, 99]], limit: [[0, 103]], limitLabel: 'VWAP 200 +2 desv.' }],
    channel: { mid: [[0, 100]], high: [[0, 104]], low: [[0, 96]] },
    elements: [{ code: 'FV', dir: 1, t: 4 * H, known: 8 * H, lo: 98, hi: 99 }, { code: 'FV', dir: -1, t: 12 * H, known: 16 * H, lo: null, hi: 100 }],
    regime: { label: 'Régimen', boxes: [{ start: 0, known: 8 * H, end: 20 * H, low: 95, high: 105, major: true }] },
    rows: [{ key: 'oi', label: 'OI sube', items: [[0, 1], [4 * H, 0], [8 * H, null]], note: 'OI +3%' }, { key: 'cvd', label: 'CVD', items: [], note: '' }],
    signals: [{ t: 8 * H, dir: 1, what: 'trade', n: 3 }, { t: 12 * H, dir: -1, what: 'filtro de CVD u OI' }]
  };
  const bands = contextBands(context, { FV: 'FVG nuevo' });
  const kinds = (kind) => bands.filter(b => b.kind === kind);
  assert.equal(kinds('outline').length, 2, 'la caja del régimen: punteada antes de saberse y continua después');
  assert.ok(kinds('outline').every(b => b.tone === 'major'));
  assert.equal(kinds('event').length, 1, 'un elemento sin zona no se dibuja');
  assert.equal(kinds('event')[0].label, '▲ FVG nuevo');
  assert.equal(kinds('event')[0].end, 12 * H, 'llega una vela más allá de cuando se supo');
  assert.deepEqual(kinds('line').map(b => b.label), ['EMA 50', 'VWAP 200', 'VWAP 200 +2 desv.', 'Línea central', 'Banda superior', 'Banda inferior']);
  assert.ok(kinds('line').every(b => b.tf === 4 * H), 'cada punto en su vela de la regla');
  assert.deepEqual(kinds('ticks').map(b => [b.row, b.rows, b.label]), [[0, 2, 'OI sube'], [1, 2, 'CVD']]);
  assert.deepEqual(kinds('signal').map(b => [b.taken, b.label, b.dir]), [[true, 'T3', 1], [false, '', -1]]);
  assert.deepEqual(skippedSignals(context).map(s => s.what), ['filtro de CVD u OI']);
  assert.deepEqual(contextBands({ success: false }), []);
  assert.deepEqual(contextBands(null), []);
});

test('las filas de una estrategia de la cocina en el trade elegido van como en la cocina: una por capa, su color y solo donde se cumple', () => {
  const H = 3600000;
  const rows = [
    { key: 'kctx', label: 'Capa 1 · Contexto', items: [[0, 1], [H, 0], [2 * H, 1]], kitchen: true },
    { key: 'kzone', label: 'Capa 2 · Zona', items: [[0, 0]], kitchen: true },
    { key: 'kstep0', label: 'Paso 1 (encadenado con lo anterior)', items: [[H, 1]], kitchen: true },
    { key: 'kb:g0b0', label: 'Barra divergente', items: [[2 * H, 1], [3 * H, 0]], kitchen: true }
  ];
  const signals = [{ t: 2 * H, dir: 1, what: 'trade', n: 1 }, { t: 3 * H, dir: 1, what: 'posición abierta' }];
  const ticks = contextBands({ success: true, tf: 60, rows, signals }).filter(b => b.kind === 'ticks');
  assert.deepEqual(ticks.map(b => b.label), ['Contexto', 'Zona', 'Paso 1', 'Señal'], 'cada bloque va en el cuadro de la señal, no en una fila');
  assert.deepEqual(ticks.map(b => b.tone), [TONES.context, TONES.zone, TONES.step, TONES.signal]);
  assert.deepEqual(ticks[0].items, [[0, 1], [2 * H, 1]], 'donde no se cumple no se pinta');
  assert.deepEqual(ticks[1].items, []);
  assert.deepEqual(ticks[3].items, [[2 * H, 1], [3 * H, 2]], 'la señal del trade fuerte y las demás claras');
  const rule = contextBands({ success: true, tf: 60, rows: [{ key: 'oi', label: 'OI sube', items: [[0, 1], [H, 0]] }], signals: [] }).filter(b => b.kind === 'ticks');
  assert.deepEqual(rule.map(b => [b.label, b.tone, b.items]), [['OI sube', undefined, [[0, 1], [H, 0]]]], 'los filtros de una regla siguen en verde y rojo');
});

test('cada condición de la regla al cerrar la vela de la señal: elementos que dispararon y filtros con su valor', () => {
  const H = 3600000;
  const context = {
    success: true, tf: 240, signal: 8 * H,
    rows: [
      { key: 'line1', label: 'EMA 50 a favor', items: [[4 * H, 0], [8 * H, 1]], note: 'EMA 50 en 11698.7, cierre en 11305.5' },
      { key: 'oi', label: 'OI sube más de 2% en 6 velas', items: [[8 * H, 1]], note: 'OI +6.89% en 6 velas' }
    ]
  };
  const recipe = { mode: 'threshold', min: 1, window: 1, slots: [{ codes: ['FV'] }, { codes: ['DJ'] }] };
  const trade = { votes: ['FV'], entry_t: 12 * H, dir: -1 };
  const check = signalChecklist(context, trade, recipe, { FV: 'FVG nuevo', DJ: 'Doji' });
  assert.equal(check.all, true, 'un trade que se repite igual tiene todo en ✓');
  assert.deepEqual(check.items.map(i => [i.ok, i.label]), [
    [true, 'Elementos (al menos 1 de 2)'], [true, 'EMA 50 a favor'], [true, 'OI sube más de 2% en 6 velas']
  ]);
  assert.equal(check.items[0].note, '✓ FVG nuevo  ✗ Doji', 'qué elementos dispararon');
  assert.equal(check.items[2].note, 'OI +6.89% en 6 velas');
  // Un filtro que no pasa o sin dato en la señal se ve: algo no cuadra
  const broken = signalChecklist({ ...context, signal: 4 * H }, trade, recipe);
  assert.equal(broken.all, false);
  assert.deepEqual(broken.items.slice(1).map(i => i.ok), [false, null]);
  const band = checklistBand(check, context, 'Señal');
  assert.deepEqual([band.kind, band.tf, band.rows, band.time, band.items.length], ['checklist', 4 * H, 2, 8 * H, 3]);
  assert.equal(signalChecklist({ success: false }, trade, recipe), null);
  assert.equal(checklistBand(null, context, 'x'), null);
  const strict = signalChecklist(context, { votes: ['FV', 'DJ'] }, { mode: 'strict', min: 2, window: 3, slots: [{ codes: ['FV'] }, { codes: ['DJ'] }] });
  assert.equal(strict.items[0].label, 'Elementos (todos, en 3 velas)');
});

test('el objetivo arrastrado: viaja solo si se pide y con el objetivo en R, y vuelve igual del historial', () => {
  const plain = toBackendRule({ ...defaultRule(), targetR: 3 });
  assert.equal('tpTrail' in plain.exit, false, 'sin pedirlo no cambia la identidad de la regla');
  const rule = { ...defaultRule(), codes: ['FV'], targetR: 3, tpTrailOn: true, tpTrailStart: 2.5, tpTrailDist: 0.5, tpTrailUnit: 'r' };
  const sent = toBackendRule(rule);
  assert.deepEqual(sent.exit.tpTrail, { start: 2.5, dist: 0.5, unit: 'r' });
  assert.equal(toBackendRule({ ...rule, tpTrailStart: 4 }).exit.tpTrail.start, 3, 'el arranque no pasa del objetivo');
  assert.equal('tpTrail' in toBackendRule({ ...rule, useTarget: false }).exit, false, 'sin objetivo no hay qué arrastrar');
  const profile = { ...rule, codes: ['VE'], targetAt: 'poc' };
  assert.equal(targetInR(profile), false);
  assert.equal('tpTrail' in toBackendRule(profile).exit, false, 'un objetivo en el perfil no se arrastra');
  assert.equal(targetInR({ ...profile, targetAt: 'r' }), true);
  const back = fromBackendRule(sent);
  assert.deepEqual([back.tpTrailOn, back.tpTrailStart, back.tpTrailDist, back.tpTrailUnit], [true, 2.5, 0.5, 'r']);
  assert.deepEqual(toBackendRule(back).exit, sent.exit);
  assert.equal(fromBackendRule(plain).tpTrailOn, false);
  assert.match(describeRule(sent), /3R arrastrado desde 2\.5R a 0\.5R/);
  assert.match(describeRule(toBackendRule({ ...rule, tpTrailUnit: 'pct', tpTrailDist: 1 })), /a 1%/);
});

test('el trade elegido dibuja dónde se activa el trailing del objetivo y el objetivo arrastrado', () => {
  const H = 3600000;
  const context = {
    success: true, tf: 240, side: 1, stopPath: [[0, 98, 'inicial'], [4 * H, 98, 'inicial'], [8 * H, 98, 'inicial']],
    tpStart: { price: 105, r: 2.5, t: 4 * H + 2 }, tpPath: [[4 * H, 104.5], [8 * H, 106]]
  };
  const bands = contextBands(context);
  const level = bands.find(b => b.kind === 'level');
  assert.deepEqual([level.price, level.start, level.end], [105, 0, 4 * H + 2]);
  assert.match(level.label, /Se activa el trailing · 2\.5R$/);
  assert.equal(level.labelBelow, false, 'en un largo, arriba: ahí no hay velas mientras no se activa');
  const steps = bands.filter(b => b.kind === 'steps');
  assert.equal(steps.length, 2, 'el stop y el objetivo arrastrado');
  assert.deepEqual(steps[1].points, [[4 * H, 104.5, 'objetivo'], [8 * H, 106, 'objetivo']]);
  assert.equal(steps[1].label, 'objetivo arrastrado');
  // Si el precio nunca llegó al arranque, la línea va hasta la salida y lo dice
  const never = contextBands({ ...context, tpStart: { price: 105, r: 2.5, t: null }, tpPath: [] });
  const line = never.find(b => b.kind === 'level');
  assert.equal(line.end, 12 * H);
  assert.match(line.label, /no llegó/);
  assert.equal(never.filter(b => b.kind === 'steps').length, 1);
  // Si se activa y sale en la misma vela, los escalones van sin rótulo: la salida ya lo dice
  const quick = contextBands({ ...context, side: -1, tpPath: [[4 * H, 104.5]] });
  assert.equal(quick.find(b => b.kind === 'level').labelBelow, true, 'en un corto, abajo');
  assert.equal(quick.filter(b => b.kind === 'steps')[1].label, '');
  // La salida dice su motivo
  const trade = { dir: 1, entry_t: 0, exit_t: 12 * H, exit: 107, r: 3.44, reason: 'objetivo arrastrado', target: 106, signal: -4 * H };
  const exit = tradeBands(trade, 240).find(b => b.kind === 'exit');
  assert.equal(exit.label, 'Salida en el objetivo arrastrado · +3.44 R');
  assert.equal(exit.atEdge, false, 'sale dentro de la vela, en su precio');
  assert.equal(tradeBoxes([trade], 240)[0].noTarget, false, 'la caja lleva su objetivo fijo');
  // El cuadro de la vela de la señal va abajo en un largo (el trade sube por donde iría) y arriba en un corto
  const check = { time: 0, items: [] };
  assert.equal(checklistBand(check, { tf: 240, rows: [], side: 1 }, 'x').below, true);
  assert.equal(checklistBand(check, { tf: 240, rows: [], side: -1 }, 'x').below, false);
});

test('la corrida de la dirección (&run=): los ids de antes y los del motor 6, con 4 cifras hexadecimales al final (O-41)', () => {
  assert.equal(isRunOf('BTCUSDT_240_f1_8d3448fe08d8f268_1763600000', 'BTCUSDT'), true, 'los de antes del motor 6');
  assert.equal(isRunOf('BTCUSDT_15_f1_d26d67c4fbf75243_179540489726964fe', 'BTCUSDT'), true, 'los de hoy');
  assert.equal(isRunOf('ETHUSDT_15_f1_d26d67c4fbf75243_179540489726964fe', 'BTCUSDT'), false, 'de otra moneda, no');
  assert.equal(isRunOf('BTCUSDT_15_f1_d26d67c4fbf75243_../x', 'BTCUSDT'), false);
  assert.equal(isRunOf(null, 'BTCUSDT'), false);
});

test('al elegir un trade de order flow, el footprint con las celdas del elemento y los Elementos OF de la regla (O-39)', () => {
  const back = (change) => toBackendRule({ ...defaultRule(), tf: 15, ...change });
  const zp = back({ codes: ['ZP'] });
  assert.deepEqual(ruleIndicators(zp), ['Order Flow', 'Elementos OF']);
  assert.deepEqual(ruleIndicators(back({ codes: ['XD'], cvdOn: true })), ['CVD', 'Order Flow', 'Elementos OF']);
  assert.deepEqual(ruleIndicators(back({ codes: ['FV'] })), [], 'el FVG no es un elemento de order flow');
  // El footprint: el step de análisis del día de la señal, en el marco de la regla; sin él, nada que cambiar
  const mine = { fontSize: 11, stepByMinutes: { 60: 25 }, imbalanceRatio: 3, imbalanceMode: 'level', stackedMinLevels: 4 };
  assert.equal(ruleOrderFlowConfig(zp, mine, null), null, 'el contexto del trade todavía no llegó');
  const flow = ruleOrderFlowConfig(zp, mine, 2);
  assert.deepEqual(flow.stepByMinutes, { 60: 25, 15: 2 });
  assert.equal(flow.fontSize, 11, 'lo que muestra el gráfico queda');
  assert.deepEqual([flow.imbalanceRatio, flow.imbalanceMode], [3, 'level'], 'sin elementos de desequilibrios, los del gráfico');
  const st = ruleOrderFlowConfig(back({ codes: ['ST'] }), mine, 5);
  assert.deepEqual([st.imbalanceRatio, st.imbalanceMode, st.stackedMinLevels], [4, 'diagonal', 3], 'los del elemento');
  // Los Elementos OF: solo los de la regla, con sus umbrales; lo que muestra el gráfico queda
  const current = { ...defaultOFElementsConfig(), showBands: false, showTable: false, bandOpacity: 0.3 };
  const el = ruleOFElementsConfig(back({ codes: ['ZP'], volFilter: 3, target: 0.08 }), current);
  assert.deepEqual(Object.keys(el.codes).filter(code => el.codes[code]), ['ZP']);
  assert.deepEqual([el.target, el.volFilter], [8, 3], 'el backend da la parte de las velas; el indicador, el %');
  assert.deepEqual([el.showBands, el.showTable, el.bandOpacity], [false, false, 0.3]);
  assert.equal(ruleOFElementsConfig(back({ codes: ['XD', 'ZP'] }), current).showTable, true, 'con un elemento de la tabla, la tabla');
  // Motor 8: las velas de la absorción viajan solo con el elemento y si no son las de fábrica; el gráfico usa las de la regla
  assert.equal(back({ codes: ['RL'], absorbBars: 25 }).absorbBars, 25);
  assert.equal(back({ codes: ['RL'], absorbBars: 10 }).absorbBars, undefined, 'las de fábrica no cambian la identidad');
  assert.equal(back({ codes: ['ZP'], absorbBars: 25 }).absorbBars, undefined, 'sin la absorción no cuentan');
  assert.equal(back({ codes: ['RL'], absorbBars: 90 }).absorbBars, 50);
  assert.equal(ruleOFElementsConfig(back({ codes: ['RL'], absorbBars: 25 }), current).absorbBars, 25);
  assert.equal(ruleOFElementsConfig(back({ codes: ['ZP'] }), { ...current, absorbBars: 30 }).absorbBars, 10, 'la regla manda: sin ellas, las de fábrica');
  assert.equal(fromBackendRule(back({ codes: ['RL'], absorbBars: 25 })).absorbBars, 25, 'ida y vuelta por el formulario');
});

test('al elegir un trade, los indicadores de la regla: cuáles, en qué marco y con qué ajustes (21/11)', () => {
  const back = (change) => toBackendRule({ ...defaultRule(), tf: 240, ...change });
  // La regla del usuario: los tres sabios con el cierre del lado de los dientes
  const sabios = back({ codes: ['WD', 'WA', 'WF'], mode: 'atLeast', min: 1, bwAlligator: 'side' });
  assert.deepEqual(ruleIndicators(sabios), ['Alligator', 'Fractales', 'Tres sabios', 'AO']);
  // Motor 10 (O-45): el 2.º sigue a un 1.º y el 3.º a los dos: para juzgarlos se ven el Alligator y el AO
  assert.deepEqual(ruleIndicators(back({ codes: ['WA'], bwAo: 'zero', bwGator: 'open', bwMfi: 'volume', bwAc: 'color', bwZone: true })),
    ['Alligator', 'Tres sabios', 'Zonas de Williams', 'AO', 'AC', 'Gator', 'MFI']);
  assert.deepEqual(ruleIndicators(back({ codes: ['WF'], wiseTeeth: false })), ['Alligator', 'Fractales', 'Tres sabios', 'AO'], 'tras el 1.º y el 2.º');
  assert.deepEqual(ruleIndicators(back({ codes: ['WF'], wiseTeeth: false, wiseThirdAfterSecond: false })), ['Fractales', 'Tres sabios'],
    'sin mirar los dientes ni los sabios de antes, sin Alligator');
  assert.deepEqual(ruleIndicators(back({ codes: ['WD'], wiseRequireAo: false })), ['Alligator', 'Tres sabios']);
  assert.deepEqual(ruleIndicators(back({ codes: ['OB'] })), ['Estructura SMC']);
  assert.deepEqual(ruleIndicators(back({ codes: ['FV'], smcPd: true })), ['Estructura SMC']);
  assert.deepEqual(ruleIndicators(back({ codes: ['FV'], cvdOn: true, oiMode: 'rise' })), ['CVD', 'Open Interest']);
  assert.deepEqual(ruleIndicators(back({ codes: ['FV'], oiMode: 'conf' })), ['OI-Volume Confluence']);
  assert.deepEqual(ruleIndicators(back({ codes: ['FV'], emaMode: 'side' })), [], 'la EMA la dibuja el contexto del trade');
  assert.deepEqual(ruleIndicators(null), []);
  // El marco del gráfico de la regla: 30m y 1D no están en el gráfico
  assert.equal(chartTfOf(240), '4h');
  assert.equal(chartTfOf(15), '15m');
  assert.equal(chartTfOf(30), null);
  assert.equal(chartTfOf(1440), null);
  // Williams: el cálculo con los de fábrica (los de williams.py) y los sabios de la regla; el gráfico conserva lo suyo
  const mine = defaultWilliamsConfig();
  mine.alligator = { ...mine.alligator, jawLen: 21, jawColor: '#000000' };
  mine.ao = { ...mine.ao, slow: 55 };
  mine.wise = { ...mine.wise, angBars: 9 };
  const solo2 = back({ codes: ['WA'], entryType: 'stop', entryExpiry: 6, wiseAngBars: 7, wiseRequireAo: false });
  const cfg = ruleWilliamsConfig(solo2, mine);
  assert.equal(cfg.alligator.jawLen, 13);
  assert.equal(cfg.alligator.jawColor, '#000000', 'los colores siguen siendo los del gráfico');
  assert.equal(cfg.ao.slow, 34);
  // Motor 10 (O-45): el 2.º sigue a un 1.º, así que también se ve el 1.º; sin pedirlo, solo el 2.º
  assert.deepEqual([cfg.wise.first, cfg.wise.second, cfg.wise.third], [true, true, false], 'el 2.º sabio y el 1.º que lo precede');
  const alone = ruleWilliamsConfig(back({ codes: ['WA'], wiseSecondAfterFirst: false }), mine).wise;
  assert.deepEqual([alone.first, alone.second, alone.third], [false, true, false], 'solo el 2.º sabio');
  const third = ruleWilliamsConfig(back({ codes: ['WF'], wiseMinAngle: 25 }), mine).wise;
  assert.deepEqual([third.first, third.second, third.third, third.minAngle, third.thirdClose], [true, true, true, 25, true], 'el 3.º con los dos de antes');
  assert.equal(cfg.wise.angBars, 7);
  assert.equal(cfg.wise.requireAo, false);
  assert.equal(cfg.wise.pendingBars, 6, 'lo que espera la orden stop de la regla');
  assert.equal(ruleWilliamsConfig(back({ codes: ['WA'] }), mine).wise.pendingBars, defaultWilliamsConfig().wise.pendingBars, 'a mercado, lo de fábrica');
  assert.deepEqual(ruleWilliamsConfig(back({ codes: ['FV'], bwAo: 'color' }), mine).wise, mine.wise, 'sin sabios en la regla, los del gráfico quedan');
  // SMC: las longitudes y el order block de la regla, y el rango de sus filtros
  const smcRule = back({ codes: ['OB', 'EQ'], smcScope: 'internal', smcSwing: 20, smcInternal: 7, smcPick: 'opposite', smcArea: 'body', smcMitigation: 'wick',
    smcEqLength: 4, smcEqThreshold: 0.25, smcPd: true, useTarget: true, targetAt: 'weak' });
  const mineSmc = defaultSmcConfig();
  mineSmc.bullColor = '#123456';
  const smc = ruleSmcConfig(smcRule, mineSmc);
  assert.equal(smc.swing.length, 20);
  assert.equal(smc.internal.length, 7);
  assert.deepEqual([smc.ob.pick, smc.ob.area, smc.ob.mitigation], ['opposite', 'body', 'wick']);
  assert.deepEqual([smc.equal.length, smc.equal.threshold], [4, 0.25]);
  assert.equal(smc.zones.show, true, 'con premium y discount en la regla, sus zonas a la vista');
  assert.equal(smc.strongWeak.show, true);
  assert.equal(smc.bullColor, '#123456');
  assert.equal(listText(['Alligator', 'Fractales', 'AO']), 'Alligator, Fractales y AO');
  assert.equal(listText(['AO']), 'AO');
});

test('motor 11 (galería 5): el perfil y el barrido de liquidaciones, de ida y vuelta, y el dibujo del trade (O-47 y O-48)', () => {
  const form = { ...defaultRule(), codes: ['VF', 'VX', 'VE', 'LIQ'] };
  assert.equal(form.liqVariant, 'reject', 'el rechazo es la variante de fábrica');
  const rule = toBackendRule(form);
  assert.deepEqual([rule.liq.variant, rule.liq.forget], ['reject', 2880]);
  assert.deepEqual([rule.vp.failSecond, rule.vp.failWindow, rule.vp.failReach, rule.vp.outsideMin, rule.vp.outsidePre, rule.vp.outsideBox,
    rule.vp.edgeCalm, rule.vp.edgeClose, rule.vp.edgePush, rule.vp.edgeTurn], [true, 24, 50, 480, true, 6, true, 0, 2, true],
    'desde el motor 16, el extremo cierra dentro del valor y hacia el POC');
  assert.equal(toBackendRule({ ...form, liqWhat: 'swing' }).liq.forget, undefined, 'el plazo es solo del barrido de la zona');
  // Una regla guardada no trae lo de fábrica (el backend no lo guarda) y sí su variante
  const saved = { ...rule, liq: { what: 'zone', variant: 'pierce', swingBars: 5, reclaimBars: 3 }, vp: { hours: 24, accept: 30, failBars: 3, shapes: [], veEntry: 'touch' } };
  const back = fromBackendRule(saved);
  assert.deepEqual([back.liqVariant, back.liqForget, back.vpFailSecond, back.vpOutsideMin, back.vpOutsidePre, back.vpEdgeCalm], ['pierce', 2880, true, 480, true, true]);
  const custom = fromBackendRule({ ...saved, vp: { ...saved.vp, failSecond: false, outsideMin: 360, outsideBox: 0, edgePush: 3 } });
  assert.deepEqual([custom.vpFailSecond, custom.vpOutsideMin, custom.vpOutsideBox, custom.vpEdgePush], [false, 360, 0, 3]);
  // Motor 16: la regla guardada sin lo del extremo es lo de fábrica; con lo del motor 11, vuelve igual
  assert.deepEqual([back.vpEdgeClose, back.vpEdgeTurn], [0, true]);
  const eleven = fromBackendRule({ ...saved, vp: { ...saved.vp, edgeClose: 0.5, edgeTurn: false } });
  assert.deepEqual([eleven.vpEdgeClose, eleven.vpEdgeTurn], [0.5, false]);
  assert.deepEqual([toBackendRule(eleven).vp.edgeClose, toBackendRule(eleven).vp.edgeTurn], [0.5, false]);
  assert.match(describeRule(rule), /zona, con rechazo/);
  assert.match(describeRule(saved), /zona, perfora/);
  // Cada zona desde la vela en que empieza a verse (el contexto trae liqSince), y la ya barrida con su barrido
  const t = 1_700_000_000_000;
  const tf = 15 * 60000;
  const trade = { n: 1, dir: 1, signal: t, entry_t: t + tf, exit_t: t + 20 * tf, entry: 100, stop: 99, exit: 101, r: 1,
    liq: { t, swing: 97.9, extreme: 97.5, what: 'zone', zones: [[97.9, 98, 5e6, 'long', true, null], [95.9, 96, 4e6, 'long', false, [t - 40 * tf, 95.9]]] } };
  const zones = (bands) => bands.filter(b => b.kind === 'liqLong');
  assert.deepEqual(zones(tradeBands(trade, 15)).map(b => b.start), [t - 30 * tf, t - 30 * tf], 'sin el contexto, como antes');
  const drawn = tradeBands(trade, 15, {}, { liqSince: [t - 12 * tf, t - 80 * tf] });
  assert.deepEqual(zones(drawn).map(b => b.start), [t - 12 * tf, t - 80 * tf]);
  assert.match(zones(drawn)[0].label, /^Barrida · / );
  assert.match(zones(drawn)[1].label, /^Ya barrida · /);
  assert.ok(drawn.some(b => b.kind === 'level' && b.label === 'Barrido anterior' && b.price === 95.9 && b.start === t - 40 * tf));
  assert.deepEqual(zones(tradeBands(trade, 15, {}, { liqSince: [t] })).map(b => b.start), [t - 30 * tf, t - 30 * tf], 'otra cantidad de zonas: no se usa');
  // El perfil: dónde abre la sesión, el primer intento del fallo y desde dónde cierra fuera la aceptación
  const vpTrade = { n: 2, dir: -1, signal: t, entry_t: t + tf, exit_t: t + 10 * tf, entry: 101, stop: 103, exit: 100, r: 0.5,
    vp: { session: t - 20 * tf, hours: 24, poc: 100, vah: 102, val: 98, openPrice: 100.4, first: { t: t - 8 * tf, ext: 103 }, from: [t - 40 * tf, 102.5] } };
  const levels = tradeBands(vpTrade, 15).filter(b => b.kind === 'level');
  const opens = levels.find(b => b.label === 'Abre la sesión');
  assert.deepEqual([opens.price, opens.start], [100.4, t - 20 * tf]);
  assert.equal(levels.find(b => b.label === '1.er intento').price, 103);
  assert.equal(levels.find(b => b.label === 'Cierra fuera desde aquí').start, t - 40 * tf);
  const old = tradeBands({ ...vpTrade, vp: { session: t - 20 * tf, hours: 24, poc: 100, vah: 102, val: 98 } }, 15).map(b => b.label);
  assert.ok(!old.includes('Abre la sesión') && !old.includes('1.er intento'), 'una corrida de antes no lo trae');
});

test('motor 12 (segunda revisión de la galería 3): la cauchera, el sabio breakout y el toque de impulso del OB, de ida y vuelta', () => {
  const form = { ...defaultRule(), tf: 240, codes: ['WD', 'WB', 'OB'] };
  // La distancia de fábrica es 1.3 desde el motor 13
  assert.deepEqual([form.wiseMinDist, form.wiseMinWick, form.wiseBreakoutBars, form.wiseBreakoutVol, form.smcObImpulse], [1.3, 0.33, 5, 2, 1.5]);
  const rule = toBackendRule(form);
  assert.deepEqual([rule.wise.minDistAtr, rule.wise.minWick, rule.wise.wbBars, rule.wise.wbVol, rule.smc.obImpulse], [1.3, 0.33, 5, 2, 1.5]);
  // Una regla guardada no trae lo de fábrica (el backend no lo guarda): vuelve con lo de fábrica, y con lo suyo si lo trae
  const saved = { ...rule, wise: { lookback: 1, angBars: 5, minGapAtr: 0, requireAo: true, teeth: true }, smc: { ...rule.smc } };
  delete saved.smc.obImpulse;
  const back = fromBackendRule(saved);
  assert.deepEqual([back.wiseMinDist, back.wiseMinWick, back.wiseBreakoutBars, back.wiseBreakoutVol, back.smcObImpulse], [1.3, 0.33, 5, 2, 1.5]);
  const custom = fromBackendRule({ ...saved, wise: { ...saved.wise, minDistAtr: 0, minWick: 0.5, wbBars: 8, wbVol: 0 }, smc: { ...saved.smc, obImpulse: 0 } });
  assert.deepEqual([custom.wiseMinDist, custom.wiseMinWick, custom.wiseBreakoutBars, custom.wiseBreakoutVol, custom.smcObImpulse], [0, 0.5, 8, 0, 0]);
  // En palabras
  const text = describeRule(saved);
  assert.match(text, /a 1.3 ATR o más de las líneas, mecha ≥ 0.33/);
  assert.match(text, /breakout tras 5 velas con el Alligator dormido y las líneas en 1 ATR en 12 velas, volumen ≥ 2x/);
  // Al elegir un trade: el sabio breakout enciende los sabios, el Alligator y los fractales, con sus ajustes
  const breakout = toBackendRule({ ...defaultRule(), tf: 240, codes: ['WB'], wiseBreakoutBars: 8, wiseBreakoutVol: 1.5 });
  const names = ruleIndicators(breakout);
  assert.ok(['Tres sabios', 'Alligator', 'Fractales'].every(name => names.includes(name)), names.join(', '));
  const w = ruleWilliamsConfig({ ...breakout, wise: { ...breakout.wise, wbBars: 8, wbVol: 1.5 } }, defaultWilliamsConfig()).wise;
  assert.deepEqual([w.first, w.second, w.third, w.breakout, w.breakoutBars, w.breakoutVol], [false, false, false, true, 8, 1.5]);
  const wd = ruleWilliamsConfig(toBackendRule({ ...defaultRule(), tf: 240, codes: ['WD'] }), defaultWilliamsConfig()).wise;
  assert.deepEqual([wd.first, wd.breakout, wd.minDistAtr, wd.minWick], [true, false, 1.3, 0.33], 'la barra divergente con su cauchera');
  assert.equal(defaultWilliamsConfig().wise.breakout, false, 'en el gráfico, el breakout viene apagado');
});

test('motor 13 (tercera revisión de la galería 3): la boca abierta, el AO del otro lado del cero, las líneas casi horizontales y la mitad de la zona, de ida y vuelta', () => {
  const form = { ...defaultRule(), tf: 240, codes: ['WD', 'WA', 'WB', 'OB'] };
  assert.deepEqual([form.wiseMinDist, form.wiseOpenMouth, form.wiseSecondAoSide, form.wiseBreakoutFlatBars, form.wiseBreakoutFlatAtr, form.smcObHalf],
    [1.3, true, true, 12, 1, false]);
  const rule = toBackendRule(form);
  assert.deepEqual([rule.wise.openMouth, rule.wise.secondAoSide, rule.wise.wbFlatBars, rule.wise.wbFlatAtr, rule.smc.obHalf], [true, true, 12, 1, false]);
  // Una regla guardada no trae lo de fábrica (el backend no lo guarda): vuelve con lo de fábrica, y con lo suyo si lo trae
  const saved = { ...rule, wise: { lookback: 1, angBars: 5, minGapAtr: 0, requireAo: true, teeth: true }, smc: { ...rule.smc } };
  delete saved.smc.obHalf;
  const back = fromBackendRule(saved);
  assert.deepEqual([back.wiseMinDist, back.wiseOpenMouth, back.wiseSecondAoSide, back.wiseBreakoutFlatBars, back.wiseBreakoutFlatAtr, back.smcObHalf],
    [1.3, true, true, 12, 1, false]);
  const custom = fromBackendRule({ ...saved, wise: { ...saved.wise, openMouth: false, secondAoSide: false, wbFlatBars: 20, wbFlatAtr: 0 }, smc: { ...saved.smc, obHalf: true } });
  assert.deepEqual([custom.wiseOpenMouth, custom.wiseSecondAoSide, custom.wiseBreakoutFlatBars, custom.wiseBreakoutFlatAtr, custom.smcObHalf], [false, false, 20, 0, true]);
  // En palabras
  const text = describeRule(saved);
  assert.match(text, /a 1.3 ATR o más de las líneas, mecha ≥ 0.33, boca abierta, AO en contra/);
  assert.match(text, /2\.º con el AO del otro lado del cero/);
  assert.match(text, /breakout tras 5 velas con el Alligator dormido y las líneas en 1 ATR en 12 velas, volumen ≥ 2x/);
  // Al elegir un trade, el indicador con lo de la regla
  const w = ruleWilliamsConfig({ ...rule, wise: { ...rule.wise, openMouth: false, secondAoSide: false, wbFlatBars: 20, wbFlatAtr: 0.5 } }, defaultWilliamsConfig()).wise;
  assert.deepEqual([w.openMouth, w.secondAoSide, w.breakoutFlatBars, w.breakoutFlatAtr], [false, false, 20, 0.5]);
  const plain = ruleWilliamsConfig(saved, defaultWilliamsConfig()).wise;
  assert.deepEqual([plain.minDistAtr, plain.openMouth, plain.secondAoSide, plain.breakoutFlatBars, plain.breakoutFlatAtr], [1.3, true, true, 12, 1]);
});

test('motor 14 (cuarta revisión de la galería 3): la barra divergente como swing y tras una tendencia, y los labios por fuera del breakout, de ida y vuelta', () => {
  const form = { ...defaultRule(), tf: 240, codes: ['WD', 'WA', 'WB'] };
  assert.deepEqual([form.wiseFirstSwing, form.wiseMinTrend, form.wiseBreakoutLipsOut], [true, 20, false]);
  const rule = toBackendRule(form);
  assert.deepEqual([rule.wise.firstSwing, rule.wise.minTrendBars, rule.wise.wbLipsOut], [true, 20, false]);
  // Una regla guardada no trae lo de fábrica (el backend no lo guarda): vuelve con lo de fábrica, y con lo suyo si lo trae
  const saved = { ...rule, wise: { lookback: 1, angBars: 5, minGapAtr: 0, requireAo: true, teeth: true } };
  const back = fromBackendRule(saved);
  assert.deepEqual([back.wiseFirstSwing, back.wiseMinTrend, back.wiseBreakoutLipsOut], [true, 20, false]);
  const own = { ...saved, wise: { ...saved.wise, firstSwing: false, minTrendBars: 0, wbLipsOut: true } };
  const custom = fromBackendRule(own);
  assert.deepEqual([custom.wiseFirstSwing, custom.wiseMinTrend, custom.wiseBreakoutLipsOut], [false, 0, true]);
  // En palabras
  const text = describeRule(saved);
  assert.match(text, /boca abierta, AO en contra, swing, tras 20 velas de tendencia/);
  assert.doesNotMatch(text, /labios por fuera/);
  const ownText = describeRule(own);
  assert.doesNotMatch(ownText, /, swing|velas de tendencia/);
  assert.match(ownText, /volumen ≥ 2x, labios por fuera/);
  // Al elegir un trade, el indicador con lo de la regla
  const w = ruleWilliamsConfig({ ...rule, wise: { ...rule.wise, firstSwing: false, minTrendBars: 35, wbLipsOut: true } }, defaultWilliamsConfig()).wise;
  assert.deepEqual([w.firstSwing, w.minTrendBars, w.breakoutLipsOut], [false, 35, true]);
  const plain = ruleWilliamsConfig(saved, defaultWilliamsConfig()).wise;
  assert.deepEqual([plain.firstSwing, plain.minTrendBars, plain.breakoutLipsOut], [true, 20, false]);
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
