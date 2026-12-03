// La cocina de estrategias: el catálogo de bloques, dónde va cada bloque elegido, la frase, las velas que se mandan al
// motor, lo que se pinta en el gráfico y las versiones. Uso: node tests/kitchen.test.mjs
import assert from 'node:assert/strict';
import { volumeNodes } from '../src/components/volumeNodes.js';
import { pageIndicators, strategyIndicators, draftKey as draftKey_ } from '../src/components/kitchen/kitchenDoc.js';
import { docForEngine as engineDoc_, normalizeDoc as normalizeDoc_ } from '../src/components/kitchen/kitchenDoc.js';
import {
  EVENT, FLOW_STATES, STATE, USER_ZONE_KINDS, VP_PARTS, ZONE_KINDS, ZONE_TYPES, allBlocks, blockDef, blockText, kindIn, lineName, pickText, protoOf,
  zoneName, lineLabel, pageSource, changedFields
} from '../src/components/kitchen/kitchenCatalog.js';
import {
  LEAD_BARS, MAX_PICKS, MAX_STEPS, addBlock, addPick, addStep, allBlocksOf, blankDoc, candleVerdict, closedWindow, docForEngine, drawnZones, isBlank,
  kitchenBands, linkFor, mirrored, normalizeDoc, offersForEngine, phrase, pickFromZone, pickRange, placeFor, profileZones, relativeDir, removeBlock,
  removePick, removeStep, samePick, saveTarget, setParam, setZone, withSide, withVersion, withoutStrategy, mergeStores, zoneText, levelLines, levelZones, lineOfLevel,
  MIN_STOP_ATR, SIGNAL_LATE_MAX, blankExit, exitText, freshSignal, kitchenTag, normalizeExit, setExit, signalPlan,
  AHEAD, aheadBars, aheadWithoutData, asOf, dropAhead, nextSignalClose
} from '../src/components/kitchen/kitchenDoc.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const H = 3600000; // Velas de 1 hora
const T0 = Date.UTC(2023, 4, 10, 12);
const at = (n) => T0 + n * H;

test('cada bloque del catálogo se lee en los tres lados y trae sus valores de fábrica', () => {
  const blocks = allBlocks();
  assert.ok(blocks.length >= 40);
  for (const def of blocks) {
    assert.ok([STATE, EVENT].includes(def.kind), def.id);
    const proto = protoOf(def.id);
    const texts = ['long', 'short', 'both'].map(side => blockText(proto, side));
    texts.forEach(text => assert.ok(text && !/undefined|NaN/.test(text), `${def.id}: ${text}`));
    if (def.sided) {
      assert.notEqual(texts[0], texts[1], `${def.id} dice lo mismo en largo y en corto`);
      assert.ok(['favor', 'contra'].includes(proto.p.dir), def.id);
    } else assert.equal(proto.p.dir, undefined, def.id);
  }
  assert.equal(blockDef('nada'), null);
  assert.equal(lineName('e50'), 'la EMA 50');
  assert.equal(lineName('teeth'), 'los dientes');
});

test('un bloque dice lo mismo en el gráfico desde un corto o desde un largo', () => {
  const short = blockText(protoOf('side', { line: 'e20', dir: 'contra' }), 'short');
  const long = blockText(protoOf('side', { line: 'e20', dir: 'favor' }), 'long');
  assert.equal(short, 'Cierra por encima de la EMA 20');
  assert.equal(long, short);
  assert.equal(blockText(protoOf('HM'), 'short'), 'Estrella fugaz');
  assert.equal(blockText(protoOf('HM'), 'long'), 'Martillo');
  assert.equal(blockText(protoOf('xline', { a: 'lips', b: 'teeth' }), 'both'), 'Los labios cruzan los dientes, a favor');
  assert.equal(relativeDir(1, 'short'), 'contra');
  assert.equal(relativeDir(-1, 'short'), 'favor');
  assert.equal(relativeDir(1, 'both', 'long'), 'favor');
});

test('la cocina abre en blanco y la frase lo dice', () => {
  const doc = blankDoc();
  assert.ok(isBlank(doc));
  assert.match(phrase(doc), /Todavía está en blanco/);
  assert.deepEqual(docForEngine(doc), {
    side: 'short', ctx: [], ctxWhen: 'first', links: [], zone: { rel: 'near', atr: 0.5, when: 'first', picks: [] },
    gat: [{ mode: 'all', min: 1, win: 5, blocks: [] }]
  });
});

test('lo de una misma vela va al mismo paso; un estado de esa vela, al contexto', () => {
  let doc = addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H);
  assert.equal(doc.gat[0].blocks.length, 1);
  assert.equal(doc.gat[0].src, at(0));
  doc = addBlock(doc, 'auto', protoOf('lejos', { line: 'e50', atr: 1.5, dir: 'contra' }), at(0), H);
  assert.equal(doc.ctx.length, 1);
  assert.equal(doc.ctx[0].conv, null);
  doc = addBlock(doc, 'auto', protoOf('VH'), at(2), H);        // Dos velas después: sigue siendo el mismo momento
  assert.equal(doc.gat.length, 1);
  assert.equal(doc.gat[0].blocks.length, 2);
  assert.equal(placeFor(doc, blockDef('lejos'), at(0), H, true).kind, 'step');  // El otro lugar posible de un estado
});

test('lo de una vela posterior va a un paso después, con un plazo que cubre la distancia', () => {
  let doc = addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H);
  doc = addBlock(doc, 'auto', protoOf('QB'), at(9), H);
  assert.equal(doc.gat.length, 2);
  assert.deepEqual(doc.links, [{ type: 'after', max: 12 }]);
  assert.deepEqual(linkFor(at(0), at(9), H), { type: 'after', max: 12 });
  doc = addBlock(doc, 'auto', protoOf('pausa'), at(9), H);     // Un estado de la vela del paso 2 va con ese paso
  assert.equal(doc.gat[1].blocks.length, 2);
  assert.equal(doc.gat[1].blocks[1].conv, 'during');
  assert.equal(doc.ctx.length, 0);
  doc = addBlock(doc, 'auto', protoOf('VH'), at(4), H);        // Entre los dos pasos: un paso nuevo en medio
  assert.equal(doc.gat.length, 3);
  assert.deepEqual(doc.gat.map(step => step.src), [at(0), at(4), at(9)]);
  assert.deepEqual(doc.links, [{ type: 'after', max: 7 }, { type: 'after', max: 8 }]);
});

test('un evento que se lleva al contexto cuenta si ocurrió hace poco', () => {
  const doc = addBlock(blankDoc(), 'ctx', protoOf('VH'), at(0), H);
  assert.equal(doc.ctx[0].conv, 'recent');
  assert.equal(kindIn(doc.ctx[0]), STATE);
  assert.match(blockText(doc.ctx[0], 'short'), /en las últimas 5 velas$/);
});

test('no pasa de cuatro pasos, y quitar un paso deja los enlaces en su sitio', () => {
  let doc = blankDoc();
  for (let k = 0; k < 6; k += 1) doc = addBlock(doc, 'auto', protoOf('HM'), at(k * 10), H);
  assert.equal(doc.gat.length, MAX_STEPS);
  assert.equal(doc.links.length, MAX_STEPS - 1);
  assert.equal(allBlocksOf(doc).length, 6);
  const less = removeStep(doc, 1);
  assert.equal(less.gat.length, 3);
  assert.equal(less.links.length, 2);
  const none = removeStep(removeStep(removeStep(removeStep(doc, 0), 0), 0), 0);
  assert.ok(isBlank(none));
  assert.equal(none.gat.length, 1);
  assert.equal(addStep(blankDoc()).gat.length, 1);              // Un paso vacío no pide otro
  assert.equal(addStep(addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H)).gat.length, 2);
});

test('quitar y cambiar un bloque', () => {
  let doc = addBlock(blankDoc(), 'auto', protoOf('IM'), at(0), H);
  const uid = doc.gat[0].blocks[0].uid;
  doc = setParam(doc, uid, 'atr', 3.5);
  assert.equal(doc.gat[0].blocks[0].p.atr, 3.5);
  assert.ok(isBlank(removeBlock(doc, uid)));
});

test('al cambiar de lado cada bloque sigue diciendo lo mismo; espejar lo da vuelta', () => {
  let doc = addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H);
  doc = addBlock(doc, 'ctx', protoOf('lejos', { line: 'e50', atr: 2, dir: 'contra' }), at(0), H);
  const before = allBlocksOf(doc).map(block => blockText(block, 'short'));
  const long = withSide(doc, 'long');
  assert.deepEqual(allBlocksOf(long).map(block => blockText(block, 'long')), before);
  const flipped = mirrored(doc);
  assert.equal(blockText(flipped.gat[0].blocks[0], 'short'), 'Martillo');
  assert.equal(withSide(doc, 'both').gat[0].blocks[0].p.dir, 'favor');
});

test('la estrategia en una frase', () => {
  let doc = addBlock(blankDoc(), 'ctx', protoOf('lejos', { line: 'e50', atr: 2, dir: 'contra' }), at(0), H);
  doc = addBlock(doc, 'auto', protoOf('HM'), at(0), H);
  doc = addBlock(doc, 'auto', protoOf('VH'), at(1), H);
  doc = addBlock(doc, 'auto', protoOf('QB'), at(8), H);
  assert.equal(phrase(doc), 'Solo cortos. Contexto: está a más de 2 ATR por encima de la EMA 50. '
    + 'Gatillo: se juntan estrella fugaz y vela bajista con volumen alto, en 5 velas; después, hasta 11 velas, ruptura con volumen, bajista. '
    + 'Salida: stop a 1.5 ATR de la entrada, objetivo a 2R, arriesgando 10 USDT.');
  assert.match(phrase({ ...doc, side: 'both' }), /^Largos y cortos, en espejo\. /);
});

test('al motor solo van velas ya cerradas, con las anteriores que calientan los indicadores', () => {
  const main = Array.from({ length: 3000 }, (_, i) => ({ timestamp: at(i), open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }));
  const now = at(2500) + 20 * 60000;                            // La vela 2500 se está formando
  const win = closedWindow(main, '1h', now, 1000);
  assert.equal(win.lastTime, at(2499));
  assert.equal(win.rows.length, 1000 + LEAD_BARS['1h']);
  assert.equal(win.rows[win.rows.length - 1][0], at(2499));
  assert.equal(win.view, 1000);
  assert.deepEqual(win.rows[0], [at(2500 - 1840), 1, 2, 0.5, 1.5, 10]);
  assert.equal(closedWindow(main, '1h', at(0) + 1000), null);    // Todavía no cerró ninguna
  assert.equal(closedWindow(main, '1h', at(300), 1000).rows.length, 300);
  assert.equal(closedWindow([], '1h', now), null);
});

test('en el gráfico: una fila por capa, un triángulo por señal, las líneas y la vela elegida', () => {
  const times = Array.from({ length: 10 }, (_, i) => at(i));
  const result = {
    success: true, times, blocks: { u1: { runs: [[1, 2]], count: 2 } }, context: { has: true, runs: [[0, 3]], count: 4 },
    steps: [{ step: 0, alone: [4], chained: [2], done: 2, reached: 1 }, { step: 1, alone: [], chained: [6], done: 1, reached: 1 }],
    signals: [{ i: 6, side: -1 }], near: [[3, 5]], lines: { e50: [null, 100, 101, 102, 103, 104, 105, 106, 107, 108], teeth: [] }
  };
  const bands = kitchenBands(result, { tf: '1h', pick: at(6), focus: 'u1', focusText: 'Estrella fugaz' });
  const rows = bands.filter(band => band.kind === 'ticks');
  assert.deepEqual(rows.map(band => band.label), ['Estrella fugaz', 'Contexto', 'Paso 1', 'Paso 2', 'Señal']);
  assert.ok(rows.every(band => band.rows === 5 && band.tf === H));
  assert.deepEqual(rows[1].items, [[at(0), 1], [at(1), 1], [at(2), 1], [at(3), 1]]);
  assert.deepEqual(rows[2].items, [[at(2), 1], [at(4), 2]]);       // Solo: tono claro. Encadenado: tono fuerte. En orden de hora (29/11)
  assert.deepEqual(rows[4].items, [[at(3), 2], [at(4), 2], [at(5), 2], [at(6), 1]]);
  assert.deepEqual(bands.filter(band => band.kind === 'signal').map(band => [band.time, band.dir, band.rows]), [[at(6), -1, 5]]);
  const line = bands.find(band => band.kind === 'line');
  assert.equal(line.label, 'EMA 50');
  assert.equal(line.points.length, 9);
  assert.deepEqual(bands.find(band => band.kind === 'column'), { kind: 'column', tf: H, time: at(6), rows: 5 });
  assert.deepEqual(kitchenBands(null, { tf: '1h' }), []);
  assert.deepEqual(kitchenBands({ success: true, times, steps: [], signals: [], context: { has: false } }, { tf: '1h' }), []);
});

test('lo que la estrategia hace en la vela elegida, en palabras', () => {
  let doc = addBlock(blankDoc(), 'ctx', protoOf('lejos'), at(0), H);
  doc = addBlock(doc, 'auto', protoOf('HM'), at(0), H);
  doc = addBlock(doc, 'auto', protoOf('QB'), at(9), H);
  const candle = (diag) => ({ t: at(9), diag: [{ side: -1, ...diag }] });
  const enters = candleVerdict(candle({ context: false, signal: true, near: false, steps: [{ done: false, reached: false }, { done: true, reached: true }] }), doc)[0];
  assert.equal(enters.title, 'Aquí entra (corto): da señal en esta vela');
  // En la vela de la entrada, lo anterior ya se cumplió antes: no sale como una falla
  assert.deepEqual(enters.lines.map(line => line.ok), [true, true, true]);
  assert.match(enters.lines[0].text, /mientras se juntaba el paso 1/);
  assert.match(enters.lines[1].text, /se cumplió antes/);
  const near = candleVerdict(candle({ context: true, signal: false, near: true, steps: [{ done: true, reached: true }, { done: false, reached: false }] }), doc)[0];
  assert.match(near.title, /está a punto/);
  assert.deepEqual(near.lines.map(line => line.ok), [true, true, false]);
  const waiting = candleVerdict(candle({ context: false, signal: false, near: true, steps: [{ done: false, reached: false }, { done: false, reached: false }] }), doc)[0];
  assert.deepEqual(waiting.lines.map(line => line.ok), [true, true, false]);   // A punto, velas después del paso 1
  const noTrigger = candleVerdict(candle({ context: true, signal: false, near: false, steps: [] }), addBlock(blankDoc(), 'ctx', protoOf('lejos'), at(0), H))[0];
  assert.match(noTrigger.title, /Todavía no hay gatillo/);
  const loose = candleVerdict(candle({ context: false, signal: false, near: false, steps: [{ done: false, reached: false }, { done: true, reached: false }] }), doc)[0];
  assert.equal(loose.title, 'Aquí no entra (corto)');
  assert.match(loose.lines[2].text, /suelto/);
  assert.deepEqual(candleVerdict(candle({ context: true, signal: false, near: false, steps: [] }), blankDoc()), []);
});

test('cada guardado suma una versión; una igual a la vigente no', () => {
  const doc = addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H);
  const first = withVersion({ list: [] }, { id: null, name: ' Giro arriba ', symbol: 'BTCUSDT', tf: '1h' }, doc, 1000);
  assert.ok(first.saved);
  assert.equal(first.version, 1);
  assert.equal(first.store.list[0].name, 'Giro arriba');
  const same = withVersion(first.store, { id: first.id, name: 'Giro arriba', symbol: 'BTCUSDT', tf: '1h' }, doc, 2000);
  assert.ok(!same.saved);
  assert.equal(same.store.list[0].versions.length, 1);
  const changed = withVersion(first.store, { id: first.id, name: 'Giro arriba', symbol: 'BTCUSDT', tf: '1h' }, addBlock(doc, 'auto', protoOf('VH'), at(1), H), 3000);
  assert.equal(changed.version, 2);
  assert.equal(changed.store.list[0].versions[1].at, 3000);
  assert.deepEqual(withoutStrategy(changed.store, first.id), { list: [] });
});

test('un documento guardado se abre aunque le falten cosas o traiga bloques que ya no existen', () => {
  const doc = normalizeDoc({ side: 'long', ctx: [{ id: 'nada' }, { id: 'vpam' }], gat: [{ blocks: [{ id: 'HM', p: { dir: 'contra' } }], win: 99 }, { blocks: [] }], links: [] });
  assert.equal(doc.ctx.length, 1);
  assert.equal(doc.ctx[0].p.u, 0.3);
  assert.equal(doc.gat[0].win, 20);
  assert.equal(doc.gat[0].blocks[0].p.dir, 'contra');
  assert.deepEqual(doc.links, [{ type: 'after', max: 5 }]);
  assert.ok(isBlank(normalizeDoc(null)));
});

// ==================== La capa de zona y el order flow (paso 1.2) ====================

const RESISTANCE = { kind: 'sr', way: -1, lo: 65480, hi: 65520, from: at(3), touch: true, gapAtr: 0, under: true };
const GAP = { kind: 'fvg', way: 1, lo: 64000, hi: 64200, from: at(5), touch: false, gapAtr: 1.2, under: false };

test('una zona del gráfico se suma de dos maneras: todas las de su tipo o solo esa', () => {
  const all = pickFromZone(RESISTANCE, 'kind', 'short');
  assert.deepEqual(all, { type: 'kind', kind: 'sr', dir: 'favor' });            // Una resistencia va a favor de un corto
  assert.deepEqual(pickFromZone(RESISTANCE, 'kind', 'long'), { type: 'kind', kind: 'sr', dir: 'contra' });
  assert.deepEqual(pickFromZone(RESISTANCE, 'kind', 'both', 'long'), { type: 'kind', kind: 'sr', dir: 'contra' });
  assert.deepEqual(pickFromZone({ kind: 'liq', way: 0, lo: 1, hi: 2, from: at(0) }, 'kind', 'short'), { type: 'kind', kind: 'liq', dir: 'any' });
  const one = pickFromZone(RESISTANCE, 'one', 'short');
  assert.deepEqual(one, { type: 'one', kind: 'sr', lo: 65480, hi: 65520, from: at(3), way: -1 });
  let doc = addPick(blankDoc(), all);
  assert.equal(doc.zone.picks.length, 1);
  assert.ok(doc.zone.picks[0].uid && !isBlank(doc));
  assert.equal(addPick(doc, all), doc);                                          // La misma no entra dos veces
  doc = addPick(doc, one);
  doc = addPick(doc, pickFromZone(GAP, 'kind', 'short'));
  assert.deepEqual(doc.zone.picks.map(pick => pickText(pick, 'short', pick.type === 'one' ? pickRange(pick) : '')),
    ['Resistencias', 'Solo esta: resistencia 65480 a 65520', 'FVG abiertos alcistas']);
  assert.ok(samePick(doc.zone.picks[1], one) && !samePick(doc.zone.picks[0], one));
  assert.equal(removePick(doc, doc.zone.picks[0].uid).zone.picks.length, 2);
  for (let k = 0; k < 10; k += 1) doc = addPick(doc, { type: 'one', kind: 'draw', lo: 100 + k, hi: 101 + k, from: at(k), way: 0 });
  assert.equal(doc.zone.picks.length, MAX_PICKS);
  assert.equal(setZone(doc, { rel: 'in', atr: 99, when: 'last' }).zone.rel, 'in');
  assert.equal(setZone(doc, { atr: 99 }).zone.atr, 3);
  assert.equal(setZone(doc, { atr: 'x' }).zone.atr, 0.5);
  // Al motor va la zona sin lo que solo le sirve a la pantalla
  const sent = docForEngine(addPick(blankDoc(), { ...one, shape: 'rect' })).zone.picks[0];
  assert.deepEqual(Object.keys(sent).sort(), ['from', 'hi', 'kind', 'lo', 'type', 'uid', 'way']);
  // Un nivel de S&R es una línea; va con su toque más lejano, que es el que un cierre tiene que pasar para romperlo
  const level = { kind: 'sr', way: -1, lo: 65500, hi: 65500, edge: 65530, from: at(3) };
  const line = pickFromZone(level, 'one', 'short');
  assert.equal(line.edge, 65530);
  assert.equal(docForEngine(addPick(blankDoc(), line)).zone.picks[0].edge, 65530);
  assert.equal(pickFromZone(level, 'kind', 'short').edge, undefined);
  assert.equal(normalizeDoc({ zone: { picks: [{ type: 'one', kind: 'draw', lo: 1, hi: 2, from: at(0), edge: 3 }] } }).zone.picks[0].edge, undefined);
});

test('cada zona elegida se lee según el lado del trade', () => {
  const pick = (kind, dir) => ({ type: 'kind', kind, dir });
  assert.equal(pickText(pick('sr', 'favor'), 'short'), 'Resistencias');
  assert.equal(pickText(pick('sr', 'favor'), 'long'), 'Soportes');
  assert.equal(pickText(pick('sr', 'contra'), 'long'), 'Resistencias');
  assert.equal(pickText(pick('sr', 'favor'), 'both'), 'Soportes y resistencias, a favor');
  assert.equal(pickText(pick('sr', 'any'), 'short'), 'Soportes y resistencias');
  assert.equal(pickText(pick('ob', 'contra'), 'short'), 'Order blocks alcistas');
  assert.equal(pickText(pick('fvg', 'contra'), 'both'), 'FVG abiertos, en contra');
  assert.equal(pickText(pick('liq', 'favor'), 'short'), 'Zonas de liquidaciones');
  assert.equal(pickText({ type: 'one', kind: 'draw', lo: 5, hi: 5, way: 0 }, 'short', '5'), 'Solo esta: línea dibujada 5');
  assert.equal(pickText({ type: 'one', kind: 'ob', lo: 5, hi: 6, way: 1 }, 'short', '5 a 6'), 'Solo esta: order block alcista 5 a 6');
  assert.equal(pickText({ type: 'one', kind: 'fvg', lo: 5, hi: 6, way: 1 }, 'short', '5 a 6'), 'Solo esta: FVG alcista 5 a 6');   // La sigla, como es
  assert.equal(zoneName({ kind: 'sr', way: 1 }), 'Soporte');
  assert.equal(zoneName({ kind: 'liq', way: 0 }), 'Zona de liquidaciones');
  assert.deepEqual(ZONE_KINDS, ['sr', 'fvg', 'ob', 'liq', 'sva', 'spoc']);
  assert.deepEqual(USER_ZONE_KINDS, ['draw', 'vp', 'ind']);
  for (const kind of [...ZONE_KINDS, ...USER_ZONE_KINDS]) assert.ok(ZONE_TYPES[kind].help && ZONE_TYPES[kind].all);
});

test('al cambiar de lado las zonas siguen siendo las mismas; espejar las da vuelta', () => {
  let doc = addPick(blankDoc(), pickFromZone(RESISTANCE, 'kind', 'short'));
  doc = addPick(doc, pickFromZone(RESISTANCE, 'one', 'short'));
  const texts = (d) => d.zone.picks.map(pick => pickText(pick, d.side, ''));
  assert.deepEqual(texts(withSide(doc, 'long')), texts(doc));                   // Siguen siendo resistencias
  assert.deepEqual(texts(mirrored(doc)), ['Soportes', 'Solo esta: resistencia']);  // Espejada: soportes; la fija es la que es
});

test('los dibujos del usuario que pueden ser una zona, y desde cuándo cuentan', () => {
  const shapes = [
    { id: 'r1', type: 'rectangle', price1: 107, price2: 105, time1: at(1), time2: at(4), createdAt: at(4) },
    { id: 'h1', type: 'horizontal', price: 110, time: at(2), createdAt: null },
    { id: 't1', type: 'trendline', price1: 1, price2: 2, time1: at(0), time2: at(1), createdAt: at(1) },
    { id: 'b1', type: 'tpsl', entry: 100 },
    { id: 'r2', type: 'rectangle', price1: 120, price2: 121, time1: at(1), time2: at(2), createdAt: at(30) }
  ];
  // Cuenta desde que se suma (la hora simulada de ese momento), no desde que se dibujó: se trazó viendo lo que ya pasó.
  // Y nunca antes de la hora en que se dibujó, si la simulación retrocedió después
  const found = drawnZones(shapes, at(10));
  assert.deepEqual(found.map(zone => [zone.id, zone.shape, zone.lo, zone.hi, zone.from]),
    [['r1', 'rect', 105, 107, at(10)], ['h1', 'line', 110, 110, at(10)], ['r2', 'rect', 120, 121, at(30)]]);
  assert.ok(found.every(zone => zone.type === 'one' && zone.kind === 'draw' && zone.way === 0));
  const doc = addPick(blankDoc(), found[0]);
  assert.equal(pickText(doc.zone.picks[0], 'short', pickRange(doc.zone.picks[0])), 'Solo esta: zona dibujada 105 a 107');
  assert.ok(samePick(doc.zone.picks[0], drawnZones(shapes, at(50))[0]));         // El mismo dibujo, más tarde: ya está
  assert.deepEqual(drawnZones(null, at(1)), []);
  assert.deepEqual(drawnZones(shapes, null).map(zone => zone.id), ['r1', 'r2']);  // Sin hora simulada, solo los que traen la suya
});

test('los perfiles de rango fijo del gráfico: sus niveles como zona, y desde cuándo cuentan', () => {
  const charted = [
    { id: 'range_1', label: 'A', start: at(1), end: at(6), poc: 105.5, vah: 107, val: 104, real: true },
    { id: 'range_2', label: '', start: at(2), end: at(40), poc: 200, vah: 200, val: 200, real: false },   // Un perfil de un solo precio
    { id: 'range_3', start: at(2), end: at(5), poc: null, vah: 1, val: 1 },                               // Sin calcular todavía
    null
  ];
  // Cada nivel cuenta desde que se suma (la hora simulada de ese momento), no desde el rango: se eligió viendo lo que ya pasó
  const groups = profileZones(charted, at(10));
  assert.deepEqual(groups.map(group => [group.id, group.label, group.start, group.end, group.real]),
    [['range_1', 'A', at(1), at(6), true], ['range_2', '', at(2), at(40), false]]);
  assert.deepEqual(groups[0].zones.map(zone => [zone.id, zone.shape, zone.lo, zone.hi]),
    [['range_1|poc', 'poc', 105.5, 105.5], ['range_1|vah', 'vah', 107, 107], ['range_1|val', 'val', 104, 104], ['range_1|va', 'va', 104, 107]]);
  assert.deepEqual(groups[1].zones.map(zone => zone.shape), ['poc', 'vah', 'val']);    // Sin área de valor: no tiene alto
  assert.ok(groups.flatMap(group => group.zones).every(zone => zone.type === 'one' && zone.kind === 'vp' && zone.way === 0 && zone.from === at(10)));
  assert.deepEqual(profileZones(charted, null), []);        // Sin hora simulada no hay desde cuándo
  assert.deepEqual(profileZones(null, at(1)), []);
  // Lo que va al motor para ordenarlos en la vela elegida: la franja y cómo reconocerla a la vuelta
  assert.deepEqual(offersForEngine(groups)[3], { ref: 'range_1|va', kind: 'vp', lo: 104, hi: 107 });
  assert.equal(offersForEngine(groups).length, 7);

  // Entran como zona fija, cada una con su nombre
  const [poc, vah, val, area] = groups[0].zones;
  let doc = addPick(addPick(blankDoc(), poc), area);
  assert.deepEqual(doc.zone.picks.map(pick => [pick.type, pick.kind, pick.shape, pick.lo, pick.hi, pick.from, 'id' in pick]),
    [['one', 'vp', 'poc', 105.5, 105.5, at(10), false], ['one', 'vp', 'va', 104, 107, at(10), false]]);
  assert.deepEqual(doc.zone.picks.map(pick => pickText(pick, 'short', pickRange(pick))),
    ['Solo esta: POC del VP fijo 105.5', 'Solo esta: área de valor del VP fijo 104 a 107']);
  assert.deepEqual([vah, val].map(zoneName), ['VAH del VP fijo', 'VAL del VP fijo']);
  assert.deepEqual(Object.keys(VP_PARTS), ['poc', 'vah', 'val', 'va', 'node']);
  assert.equal(zoneText(doc), 'Zona: el precio queda a 0.5 ATR o menos de este POC del VP fijo (105.5) o esta área de valor del VP fijo (104 a 107).');
  // El mismo nivel más tarde ya está; si el perfil cambió (otro precio), es otra zona
  assert.ok(samePick(doc.zone.picks[0], profileZones(charted, at(50))[0].zones[0]));
  assert.ok(!samePick(doc.zone.picks[0], profileZones([{ ...charted[0], poc: 106 }], at(50))[0].zones[0]));
  assert.equal(addPick(doc, profileZones(charted, at(50))[0].zones[0]), doc);
  // Al motor va como una franja fija más; se guarda y se abre igual
  assert.deepEqual(docForEngine(doc).zone.picks[0], { uid: doc.zone.picks[0].uid, type: 'one', kind: 'vp', lo: 105.5, hi: 105.5, from: at(10), way: 0 });
  assert.deepEqual(normalizeDoc(JSON.parse(JSON.stringify(doc))).zone.picks, doc.zone.picks);
});

test('la frase dice la zona, con el precio como lo escriba la pantalla', () => {
  let doc = addPick(blankDoc(), pickFromZone(RESISTANCE, 'kind', 'short'));
  doc = addBlock(doc, 'auto', protoOf('zrech'), at(0), H);
  assert.equal(phrase(doc), 'Solo cortos. Zona: el precio queda a 0.5 ATR o menos de resistencias. Gatillo: rechazo en la zona. '
    + 'Salida: stop a 1.5 ATR de la entrada, objetivo a 2R, arriesgando 10 USDT.');
  doc = addPick(setZone(doc, { rel: 'in', when: 'last' }), pickFromZone(RESISTANCE, 'one', 'short'));
  doc = addPick(doc, { type: 'one', kind: 'draw', lo: 105, hi: 105, from: at(1), way: 0 });
  assert.equal(zoneText(doc), 'Zona, en la señal: el precio toca resistencias, esta resistencia (65480 a 65520) o tu línea dibujada (105).');
  // Con fecha oculta la pantalla escribe el índice: la frase no trae precios reales
  assert.match(phrase(doc, () => '#'), /esta resistencia \(# a #\) o tu línea dibujada \(#\)/);
  assert.equal(zoneText(blankDoc()), '');
  // Una sigla no pierde su mayúscula dentro de la frase
  const fvg = addBlock(addPick(blankDoc(), pickFromZone(GAP, 'kind', 'long')), 'auto', protoOf('FV'), at(0), H);
  assert.match(phrase({ ...fvg, side: 'long' }), /menos de FVG abiertos alcistas\. Gatillo: FVG nuevo alcista\. Salida: /);
});

test('en el gráfico: la fila de la zona, la zona fija siempre y las de un tipo solo con su elección abierta', () => {
  const times = Array.from({ length: 10 }, (_, i) => at(i));
  const result = {
    success: true, times, blocks: {}, context: { has: false }, steps: [{ step: 0, alone: [], chained: [5], done: 1, reached: 1 }],
    signals: [{ i: 5, side: -1 }], near: [], lines: {},
    doc: { zone: { picks: [{ uid: 'k', type: 'kind', kind: 'sr', dir: 'favor' }, { uid: 'f', type: 'one', kind: 'draw', lo: 105, hi: 107 }] } },
    zone: {
      has: true, runs: [[4, 6]], count: 3, arrivals: 1,
      picks: {
        k: { count: 2, open: true, bands: [[at(0), at(3), 110, 110, -1], [at(2), at(10), 112, 112.5, -1]] },
        f: { count: 1, open: true, bands: [[at(4), at(10), 105, 107, 0]] }
      }
    }
  };
  const closed = kitchenBands(result, { tf: '1h' });
  assert.deepEqual(closed.filter(band => band.kind === 'ticks').map(band => band.label), ['Zona', 'Paso 1', 'Señal']);
  assert.deepEqual(closed.find(band => band.label === 'Zona').items, [[at(4), 1], [at(5), 1], [at(6), 1]]);
  assert.deepEqual(closed.filter(band => band.kind === 'kzone'), [{ kind: 'kzone', start: at(4), end: at(10), low: 105, high: 107, strong: false, label: 'Zona fija' }]);
  const open = kitchenBands(result, { tf: '1h', focusZone: 'k' }).filter(band => band.kind === 'kzone');
  assert.equal(open.length, 3);
  assert.deepEqual(open[0], { kind: 'kzone', start: at(0), end: at(3), low: 110, high: 110, strong: true, label: '' });
  assert.ok(open.every(band => typeof band.label === 'string'));                 // El gráfico escribe la etiqueta tal cual
  assert.equal(kitchenBands(result, { tf: '1h', focusZone: 'f' }).filter(band => band.kind === 'kzone')[0].strong, true);
});

test('la zona en «¿entra aquí?»', () => {
  let doc = addPick(blankDoc(), pickFromZone(RESISTANCE, 'kind', 'short'));
  const lonely = candleVerdict({ t: at(1), diag: [{ side: -1, context: true, zone: true, signal: false, near: false, steps: [] }] }, doc)[0];
  assert.match(lonely.title, /la zona sola no da entradas/);
  doc = addBlock(doc, 'auto', protoOf('HM'), at(0), H);
  doc = addBlock(doc, 'auto', protoOf('QB'), at(9), H);
  const candle = (diag) => ({ t: at(9), diag: [{ side: -1, context: true, ...diag }] });
  const enters = candleVerdict(candle({ zone: false, signal: true, near: false, steps: [{ done: false, reached: false }, { done: true, reached: true }] }), doc)[0];
  assert.deepEqual(enters.lines.map(line => line.ok), [true, true, true]);
  assert.match(enters.lines[0].text, /La zona se cumplió mientras se juntaba el paso 1/);
  const here = candleVerdict(candle({ zone: true, signal: false, near: false, steps: [{ done: true, reached: true }, { done: false, reached: false }] }), doc)[0];
  assert.equal(here.lines[0].text, 'El precio está cerca de la zona en esta vela');
  const away = candleVerdict(candle({ zone: false, signal: false, near: false, steps: [{ done: true, reached: false }, { done: false, reached: false }] }), setZone(doc, { rel: 'in' }))[0];
  assert.deepEqual([away.lines[0].ok, away.lines[0].text], [false, 'El precio no toca la zona en esta vela']);
});

test('los bloques nuevos: con trades reales y de la capa de zona', () => {
  assert.deepEqual(FLOW_STATES, ['delta', 'cvd']);
  for (const id of FLOW_STATES) assert.ok(blockDef(id).flow && blockDef(id).kind === STATE && blockDef(id).fam === 'of', id);
  const flow = allBlocks().filter(def => def.flow && def.kind === EVENT);
  assert.equal(flow.length, 30);  // sin el ratio de extremos (motor 8)
  assert.ok(!flow.some(def => def.id === 'RX'));
  assert.ok(flow.every(def => def.fam === 'of' && def.shown === 'Elementos OF' && /almacén de trades/.test(def.help)));
  assert.equal(blockText(protoOf('ST'), 'short'), 'Desequilibrios apilados, bajista');
  assert.equal(blockText(protoOf('delta'), 'long'), 'Delta de la vela comprador');
  assert.equal(blockText(protoOf('cvd', { n: 12, dir: 'contra' }), 'long'), 'CVD de 12 velas a la baja');
  assert.ok(blockDef('ztoca').zone && blockDef('zrech').zone && !blockDef('zrech').sided);
  // Un evento de zona va a un paso como cualquier otro, y en el contexto cuenta «si ocurrió hace poco»
  const doc = addBlock(addBlock(blankDoc(), 'auto', protoOf('ztoca'), at(0), H), 'ctx', protoOf('zrech'), null, H);
  assert.equal(doc.gat[0].blocks[0].id, 'ztoca');
  assert.equal(doc.ctx[0].conv, 'recent');
  assert.equal(blockText(doc.ctx[0], 'short'), 'Rechazo en la zona, en las últimas 5 velas');
});

test('un documento guardado antes de las zonas, o con zonas rotas, se abre igual', () => {
  const old = normalizeDoc({ side: 'long', ctx: [{ id: 'vpam' }], gat: [{ blocks: [{ id: 'HM' }] }] });
  assert.deepEqual(old.zone, { picks: [], rel: 'near', atr: 0.5, when: 'first' });
  const doc = normalizeDoc({
    zone: {
      rel: 'in', atr: 0.01, when: 'last',
      picks: [
        { type: 'kind', kind: 'sr', dir: 'favor' }, { type: 'kind', kind: 'nube' }, { type: 'kind', kind: 'liq', dir: 'favor' },
        { type: 'one', kind: 'draw', lo: 9, hi: 7, from: at(1) }, { type: 'one', kind: 'sr', lo: 'x', hi: 7, from: at(1) }, { type: 'one', kind: 'ob', lo: 5, hi: 6 }
      ]
    }
  });
  assert.deepEqual(doc.zone.picks.map(pick => [pick.type, pick.kind, pick.dir ?? pick.way]), [['kind', 'sr', 'favor'], ['kind', 'liq', 'any'], ['one', 'draw', 0]]);
  assert.deepEqual([doc.zone.picks[2].lo, doc.zone.picks[2].hi, doc.zone.rel, doc.zone.atr, doc.zone.when], [7, 9, 'in', 0.1, 'last']);
  // Dos versiones que solo difieren en la zona son distintas
  const base = addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H);
  const first = withVersion({ list: [] }, { id: null, name: 'a', symbol: 'BTCUSDT', tf: '1h' }, base, 1000);
  const second = withVersion(first.store, { id: first.id, name: 'a', symbol: 'BTCUSDT', tf: '1h' }, addPick(base, pickFromZone(RESISTANCE, 'kind', 'short')), 2000);
  assert.ok(second.saved && second.version === 2);
});

// ==================== Lo que calcula el gráfico, con los ajustes de la sesión (27/11) ====================

test('una línea del gráfico bajo el clic se reconoce: el VWAP, sus bandas, una EMA y el Alligator', () => {
  assert.equal(lineOfLevel({ source: 'VWAP', kind: 'VWAP', price: 100 }), 'p:vwap');
  assert.equal(lineOfLevel({ source: 'VWAP', kind: 'Banda superior 2', price: 101 }), 'p:vwap_u2');
  assert.equal(lineOfLevel({ source: 'VWAP', kind: 'Banda inferior 1', price: 99 }), 'p:vwap_l1');
  assert.equal(lineOfLevel({ source: 'EMA', kind: 'EMA 34', price: 100, line: 'e34' }), 'e34');
  assert.equal(lineOfLevel({ source: 'Alligator', kind: 'Alligator, Dientes (8/5)', price: 100 }), 'teeth');
  assert.equal(lineOfLevel({ source: 'FVG', kind: 'FVG alcista, 50%', price: 100 }), null);
  assert.deepEqual(levelLines([{ source: 'VWAP', kind: 'VWAP' }, { source: 'VWAP', kind: 'VWAP' }, { source: 'S&R v2', kind: 'Soporte', price: 1 }]), ['p:vwap']);
  assert.equal(lineName('p:vwap'), 'el VWAP');
  assert.equal(lineLabel('p:vwap_u1'), 'VWAP +1');
  assert.equal(blockText(protoOf('cross', { line: 'p:vwap' }), 'long'), 'El precio cruza el VWAP hacia arriba');
});

test('un nivel de un indicador bajo el clic es una zona fija que cuenta desde ahora; una línea o una marca, no', () => {
  const levels = [
    { id: 'a', source: 'Liquidaciones', kind: 'Liquidaciones de largos', price: 16540, low: 16500, high: 16570 },
    { id: 'b', source: 'VP Periodic', kind: 'POC', price: 16600 },
    { id: 'c', source: 'VWAP', kind: 'VWAP', price: 16610 },
    { id: 'd', source: 'Swing Detector', kind: 'Swing alto', price: 16650, mark: true },
    { id: 'e', source: 'CVD', kind: 'CVD +12', price: 16600, mark: true, panel: true }
  ];
  const zones = levelZones(levels, at(10));
  assert.equal(zones.length, 2);
  assert.deepEqual(zones.map(zone => [zone.kind, zone.lo, zone.hi, zone.from, zone.label]), [
    ['ind', 16500, 16570, at(10), 'Liquidaciones de largos · Liquidaciones'], ['ind', 16600, 16600, at(10), 'POC · VP Periodic']
  ]);
  assert.deepEqual(levelZones(levels, null), []);
  // Entra a la estrategia con su nombre, que se conserva al guardar y se dice en la frase
  const doc = normalizeDoc(addPick(blankDoc(), zones[0]));
  assert.equal(doc.zone.picks[0].label, 'Liquidaciones de largos · Liquidaciones');
  assert.ok(pickText(doc.zone.picks[0], 'short').includes('liquidaciones de largos · Liquidaciones'));
  assert.equal(docForEngine(doc).zone.picks[0].kind, 'ind');
});

test('los bloques de lo que calcula el gráfico dicen su serie y qué indicador hay que encender', () => {
  assert.equal(blockText(protoOf('psube', { s: 'oi', n: 6 }), 'long'), 'El interés abierto acumulado sube en 6 velas');
  // Los tres modos del interés abierto, cada uno con su manera: histograma con umbral, acumulado en N velas y flow
  assert.equal(blockText(protoOf('pgrande'), 'long'), 'El histograma del interés abierto marca una subida de 3 veces lo típico');
  assert.equal(blockText(protoOf('pcruza'), 'short'), 'El flow del interés abierto cruza el cero hacia abajo');
  assert.equal(blockText(protoOf('pgiro'), 'short'), 'El flow del interés abierto pasa un máximo y empieza a bajar');
  assert.ok(!blockDef('pgiro').series.some(([key]) => key === 'oi_hist') && blockDef('pgrande').series.some(([key]) => key === 'oi_hist'));
  assert.equal(blockText(protoOf('ppos', { s: 'cvd' }), 'short'), 'El CVD bajo cero');
  assert.equal(blockText(protoOf('pmark'), 'long'), 'Swing del detector, alcista');
  assert.equal(pageSource(protoOf('psube', { s: 'oi' })), 'Open Interest');
  assert.equal(pageSource(protoOf('side', { line: 'p:vwap_l2' })), 'VWAP');
  assert.equal(pageSource(protoOf('side', { line: 'e50' })), null);
  for (const id of ['psube', 'ppos', 'pmark', 'pgrande', 'pcruza', 'pgiro']) assert.ok(blockDef(id).series.length && blockDef(id).page);
  // El volumen (27/11): del motor, sin indicador; con su sentido fijo y sus maneras de medir
  assert.equal(pageSource(protoOf('psube', { s: 'vol' })), null);
  assert.equal(blockText(protoOf('psube', { s: 'vol', how: 'avg', dir: 'up' }), 'short'), 'El volumen sube: el promedio de 5 velas contra las 5 anteriores');
  assert.equal(blockText(protoOf('psube', { s: 'oi', n: 6, min: 2, unit: 'pct', dir: 'up' }), 'short'), 'El interés abierto acumulado sube en 6 velas, al menos 2 %');
  assert.equal(blockText(protoOf('pgrande', { s: 'vol', k: 2, dir: 'any' }), 'long'), 'El volumen marca 2 veces lo típico');
  assert.equal(blockText(protoOf('pgrande', { s: 'vol', k: 2, dir: 'down' }), 'long'), 'El volumen marca 2 veces lo típico, en una vela bajista');
  // La tabla de la vela de Elementos OF, con umbral
  assert.equal(blockText(protoOf('pumbral', { s: 'of_maxd', u: 30, unit: 'vol', dir: 'up' }), 'short'), 'El Máx Δ de la vela: al menos 30 % del volumen, positivo');
  assert.equal(blockText(protoOf('pumbral', { s: 'of_mind', op: 'le', u: 2, unit: 'vol' }), 'long'), 'El Mín Δ de la vela: no más de 2 % del volumen');
  assert.equal(blockText(protoOf('pumbral'), 'long'), 'El Δ/Vol de la vela, en %: al menos 20 %, positivo');
  // Un sentido fijo no se da vuelta al espejar la estrategia
  const fixed = mirrored({ ...blankDoc(), ctx: [{ uid: 'v', ...protoOf('psube', { s: 'vol', dir: 'up' }) }, { uid: 'e', ...protoOf('side') }] });
  assert.equal(fixed.ctx[0].p.dir, 'up');
  assert.equal(fixed.ctx[1].p.dir, 'contra');
});

// ==================== La salida, el aviso y la orden de una señal (paso 1.3) ====================

test('la salida trae sus valores de fábrica, queda dentro de rango y un documento de antes se abre con ella', () => {
  assert.deepEqual(blankDoc().exit, { stop: 'atr', atr: 1.5, buf: 0.1, rr: 2, maxAtr: 5, sizeMode: 'risk', amount: 10 });
  // Guardado antes del paso 1.3: sin salida
  const old = normalizeDoc({ side: 'long', ctx: [], gat: [{ blocks: [{ id: 'HM' }] }], links: [] });
  assert.deepEqual(old.exit, blankExit());
  assert.deepEqual(normalizeExit({ stop: 'nada', atr: 99, buf: -1, rr: '', sizeMode: 'fixed', amount: 'x' }),
    { stop: 'atr', atr: 10, buf: 0, rr: 2, maxAtr: 5, sizeMode: 'fixed', amount: 10 });
  const doc = setExit(blankDoc(), { stop: 'candle', rr: 3 });
  assert.equal(doc.exit.stop, 'candle');
  assert.equal(doc.exit.rr, 3);
  assert.equal(doc.exit.atr, 1.5);
  // La salida sigue ahí al cambiar de lado o espejar
  assert.deepEqual(mirrored(withSide(doc, 'long')).exit, doc.exit);
  // Y no va al motor: cambiarla no vuelve a pedir el cálculo
  assert.equal(docForEngine(doc).exit, undefined);
});

test('la salida entra en la frase y cambiarla es otra versión', () => {
  const doc = addBlock(blankDoc(), 'auto', protoOf('HM'), at(0), H);
  assert.equal(exitText(doc), 'Salida: stop a 1.5 ATR de la entrada, objetivo a 2R, arriesgando 10 USDT.');
  assert.equal(exitText(setExit(doc, { stop: 'candle', rr: 3, sizeMode: 'fixed', amount: 100 })),
    'Salida: stop detrás de la vela de la señal, con 0.1 ATR de aire, objetivo a 3R, con 100 USDT.');
  assert.equal(exitText(setExit(doc, { stop: 'zone', buf: 0 })), 'Salida: stop en el borde lejano de la zona (a lo sumo 5 ATR), objetivo a 2R, arriesgando 10 USDT.');
  assert.match(phrase(setExit(doc, { rr: 4 })), /Gatillo: estrella fugaz\. Salida: .* objetivo a 4R/);
  // Sin gatillo no hay señales: la frase no habla de la salida
  assert.doesNotMatch(phrase(addBlock(blankDoc(), 'ctx', protoOf('lejos'), at(0), H)), /Salida/);
  const first = withVersion({ list: [] }, { id: null, name: 'Giro', symbol: 'BTCUSDT', tf: '1h' }, doc, 1000);
  const same = withVersion(first.store, { id: first.id, name: 'Giro', symbol: 'BTCUSDT', tf: '1h' }, doc, 2000);
  assert.ok(!same.saved);
  const changed = withVersion(first.store, { id: first.id, name: 'Giro', symbol: 'BTCUSDT', tf: '1h' }, setExit(doc, { rr: 3 }), 3000);
  assert.ok(changed.saved);
  assert.equal(changed.store.list[0].versions[1].doc.exit.rr, 3);
  // Una versión guardada antes, sin salida, es igual a la misma estrategia con la salida de fábrica
  const legacy = { list: [{ ...first.store.list[0], versions: [{ v: 1, at: 1000, doc: { ...doc, exit: undefined } }] }] };
  assert.ok(!withVersion(legacy, { id: first.id, name: 'Giro', symbol: 'BTCUSDT', tf: '1h' }, doc, 4000).saved);
});

test('la orden de una señal: stop en ATR, detrás de la vela o en el borde lejano de la zona, objetivo en R y tamaño', () => {
  const candle = { high: 101, low: 99 };
  const short = { side: -1, atr: 2, zone: [102, 103] };
  // En ATR, desde la entrada: 1.5 ATR arriba en un corto, y el objetivo a 2R abajo
  const plain = signalPlan(blankExit(), { signal: short, candle, entry: 100 });
  assert.deepEqual([plain.ok, plain.side, plain.stop, plain.target, plain.from], [true, 'short', 103, 94, 'atr']);
  assert.equal(plain.quantity, 10 / (3 + 100 * 0.00055 + 103 * 0.00055));   // Por riesgo: llegar al stop cuesta 10 USDT, con las comisiones
  assert.equal(plain.riskAtr, 1.5);
  // Detrás de la vela de la señal, con 0.1 ATR de aire: sobre el máximo en un corto, bajo el mínimo en un largo
  const behind = signalPlan({ ...blankExit(), stop: 'candle' }, { signal: short, candle, entry: 100 });
  assert.equal(behind.stop, 101.2);
  assert.equal(behind.from, 'candle');
  const long = signalPlan({ ...blankExit(), stop: 'candle', rr: 3 }, { signal: { side: 1, atr: 2 }, candle, entry: 100 });
  assert.deepEqual([long.side, long.stop, long.target], ['long', 98.8, 100 + 3 * (100 - 98.8)]);
  // En el borde lejano de la zona: el de arriba en un corto, el de abajo en un largo
  const zoned = signalPlan({ ...blankExit(), stop: 'zone' }, { signal: short, candle, entry: 100 });
  assert.equal(zoned.stop, 103.2);
  assert.equal(zoned.from, 'zone');
  assert.equal(signalPlan({ ...blankExit(), stop: 'zone', buf: 0 }, { signal: { side: 1, atr: 2, zone: [97, 98] }, candle, entry: 100 }).stop, 97);
  // Sin zona en la señal, o con la zona del lado equivocado de la entrada, el stop vuelve al de ATR y lo dice
  const none = signalPlan({ ...blankExit(), stop: 'zone' }, { signal: { side: -1, atr: 2, zone: null }, candle, entry: 100 });
  assert.deepEqual([none.stop, none.from], [103, 'atr']);
  assert.match(none.note, /no tiene una zona/);
  const wrong = signalPlan({ ...blankExit(), stop: 'zone' }, { signal: { side: -1, atr: 2, zone: [90, 91] }, candle, entry: 100 });
  assert.deepEqual([wrong.stop, wrong.from], [103, 'atr']);
  assert.match(wrong.note, /no queda detrás/);
  // Tope (02/12): el swing o la zona a más de maxAtr ATR (5 de fábrica) de la entrada vuelven al de ATR; 0 = sin tope
  const far = { side: -1, atr: 2, zone: [110, 116], swing: [95, 116] };
  for (const stop of ['swing', 'zone']) {
    const capped = signalPlan({ ...blankExit(), stop, buf: 0 }, { signal: far, candle, entry: 100 });
    assert.deepEqual([capped.stop, capped.from], [103, 'atr']);
    assert.match(capped.note, /más de 5 ATR/);
    assert.equal(signalPlan({ ...blankExit(), stop, buf: 0, maxAtr: 0 }, { signal: far, candle, entry: 100 }).stop, 116);
  }
  assert.match(exitText({ exit: { ...blankExit(), stop: 'swing' } }), /a lo sumo 5 ATR/);
  // Un stop pegado a la entrada se lleva al mínimo, para que el tamaño por riesgo no se dispare
  const tight = signalPlan({ ...blankExit(), stop: 'candle', buf: 0 }, { signal: { side: -1, atr: 2 }, candle: { high: 100.1, low: 99 }, entry: 100 });
  assert.equal(tight.stop, 100 + MIN_STOP_ATR * 2);
  assert.match(tight.note, /menos de 0.25 ATR/);
  // Monto fijo: la cantidad no depende del stop
  assert.equal(signalPlan({ ...blankExit(), sizeMode: 'fixed', amount: 200 }, { signal: short, candle, entry: 100 }).quantity, 2);
  // Sin ATR no hay orden
  assert.equal(signalPlan(blankExit(), { signal: { side: 1, atr: null }, candle, entry: 100 }).ok, false);
  assert.equal(signalPlan(blankExit(), { signal: { side: 1, atr: 80 }, candle, entry: 100 }).ok, false);   // El stop quedaría bajo cero
});

test('la señal que toca avisar: la de la última vela cerrada, una sola vez y nunca una vela del futuro', () => {
  const times = [at(0), at(1), at(2), at(3), at(4), at(5), at(6), at(7), at(8), at(9)];
  const result = { success: true, times, signals: [{ i: 2, side: -1, atr: 2, zone: null }, { i: 6, side: 1, atr: 3, zone: null }] };
  // Al armar la estrategia, lo que ya pasó no avisa
  assert.equal(freshSignal(result, { seenUntil: at(6), lastTime: at(6), tfMs: H }), null);
  // Cierra la vela 6 con señal: avisa, a tiempo
  const now = freshSignal(result, { seenUntil: at(5), lastTime: at(6), tfMs: H });
  assert.deepEqual([now.time, now.side, now.late, now.missed, now.atr], [at(6), 1, 0, false, 3]);
  // El cálculo llegó dos velas tarde: todavía vale, y lo dice
  const late = freshSignal(result, { seenUntil: at(5), lastTime: at(8), tfMs: H });
  assert.deepEqual([late.late, late.missed], [2, false]);
  // Más tarde que eso, se perdió: solo se avisa
  const gone = freshSignal(result, { seenUntil: at(1), lastTime: at(6 + SIGNAL_LATE_MAX + 1), tfMs: H });
  assert.deepEqual([gone.time, gone.missed], [at(6), true]);
  // La simulación retrocedió a la vela 4: la señal de la vela 6 todavía no existe
  assert.equal(freshSignal(result, { seenUntil: at(3), lastTime: at(4), tfMs: H }), null);
  // Largos y cortos en la misma vela: una sola, marcada `both` para no entrar (02/12, como el probador, H19)
  const both = { success: true, times, signals: [{ i: 6, side: -1, atr: 1 }, { i: 6, side: 1, atr: 1 }] };
  assert.deepEqual([freshSignal(both, { seenUntil: at(5), lastTime: at(6), tfMs: H }).side, freshSignal(both, { seenUntil: at(5), lastTime: at(6), tfMs: H }).both], [1, true]);
  assert.equal(freshSignal(result, { seenUntil: at(5), lastTime: at(6), tfMs: H }).both, false);
  assert.equal(freshSignal(null, { seenUntil: 0, lastTime: at(6), tfMs: H }), null);
  assert.equal(freshSignal({ success: true, times, signals: [] }, { seenUntil: 0, lastTime: at(6), tfMs: H }), null);
});

test('una orden nacida de la cocina lleva el nombre y la versión de su estrategia', () => {
  const signal = { time: at(6), side: -1, late: 1 };
  const tag = kitchenTag({ name: ' Giro arriba ', id: 'k1', version: 3, signal, mode: 'auto', from: 'zone' });
  assert.deepEqual([tag.name, tag.id, tag.version, tag.signalTime, tag.side, tag.late, tag.mode, tag.stopFrom], ['Giro arriba', 'k1', 3, at(6), 'short', 1, 'auto', 'zone']);
  assert.equal(tag.note, 'Cocina: «Giro arriba» v3 · señal de corto · automática');
  const draft = kitchenTag({ name: '', signal: { time: at(1), side: 1 }, mode: 'ask', from: 'atr' });
  assert.equal(draft.note, 'Cocina: «Estrategia sin nombre» (sin guardar) · señal de largo · confirmada a mano');
});

// ==================== Variables de VPA, Williams, SMC y order flow (27/11) ====================

test('los elementos de VPA, Williams, SMC y order flow traen sus variables, con su valor de fábrica', () => {
  const fields = (id) => [...(blockDef(id).fields || []), ...(blockDef(id).selects || []), ...(blockDef(id).selectsAfter || [])].map(field => field[0]);
  assert.deepEqual(fields('QB'), ['fire', 'rangeBars', 'maxRangeAtr']);
  assert.deepEqual(fields('QE'), ['meter', 'decay']);
  assert.deepEqual(fields('WD'), ['lookback', 'angBars', 'minGapAtr', 'requireAo']);
  assert.deepEqual(fields('WA'), []);                           // El AO de tres barras no tiene nada que cambiar
  assert.deepEqual(fields('OB'), ['internal', 'swing', 'scope', 'pick', 'area', 'mitigation']);
  assert.deepEqual(fields('EQ'), ['eqLength', 'eqThreshold', 'reclaim']);
  assert.deepEqual(fields('EX'), ['target']);                   // Un elemento relativo: qué parte de las velas marca
  assert.deepEqual(fields('ST'), ['vol', 'min']);               // Uno que pide una vela de mucho volumen, con su mínimo de niveles
  assert.deepEqual(fields('RL'), ['absorb', 'cell']);           // La absorción: sus velas y qué celdas son «mucho volumen»
  assert.deepEqual(fields('OP'), ['vol', 'margin', 'bars']);
  assert.deepEqual(fields('GR'), ['target', 'usd']);
  assert.deepEqual(fields('VA'), []);
  // Patrones, cambio de carácter, cajas, Volumen de Respuesta y canal gaussiano (28/11)
  assert.deepEqual(fields('HM'), ['trendBars', 'minPart', 'swingBefore', 'swingAfter', 'minZ', 'wick', 'trend']);
  assert.deepEqual(fields('EN'), ['trendBars', 'minPart', 'swingBefore', 'swingAfter', 'minZ', 'trend']);
  assert.deepEqual(fields('CC'), ['swing', 'legs', 'ref', 'closes']);
  assert.deepEqual(fields('BX'), ['maxHeight']);
  assert.deepEqual(fields('BE'), ['share', 'maxBody', 'rejection', 'pattern']);
  assert.deepEqual(fields('RF'), ['spike', 'leg', 'arrow']);
  assert.deepEqual(fields('RB'), ['leg', 'rombo']);
  assert.deepEqual(fields('GC'), ['period', 'poles', 'mult', 'trend']);
  // Cada campo tiene su valor de fábrica en el bloque nuevo, dentro de su rango, y cada opción, una de las suyas
  for (const def of allBlocks().filter(item => item.code)) {
    for (const [key, , min, max] of def.fields || []) assert.ok(def.p[key] >= min && def.p[key] <= max, `${def.id}.${key}`);
    for (const [key, , options] of [...(def.selects || []), ...(def.selectsAfter || [])]) assert.ok(options.some(([value]) => value === def.p[key]), `${def.id}.${key}`);
  }
  assert.deepEqual(protoOf('QE').p, { meter: 1, decay: 0.75, dir: 'favor' });
  // Un documento guardado antes, sin esos campos, se abre con los de fábrica
  const old = normalizeDoc({ side: 'long', gat: [{ blocks: [{ id: 'QB', p: { dir: 'contra' } }, { id: 'ST' }] }] });
  assert.deepEqual(old.gat[0].blocks[0].p, { fire: 0.5, rangeBars: 20, maxRangeAtr: 6, dir: 'contra' });
  assert.deepEqual(old.gat[0].blocks[1].p, { vol: 2, min: 3, dir: 'favor' });
});

test('un bloque con una variable cambiada lo dice en su texto y en la frase', () => {
  const plain = protoOf('QB');
  assert.deepEqual(changedFields(blockDef('QB'), plain.p), []);
  assert.equal(blockText(plain, 'long'), 'Ruptura con volumen, alcista');
  const tuned = protoOf('QB', { rangeBars: 40 });
  assert.deepEqual(changedFields(blockDef('QB'), tuned.p), ['rangeBars']);
  assert.equal(blockText(tuned, 'long'), 'Ruptura con volumen, alcista (con ajustes propios)');
  assert.equal(blockText(protoOf('BS', { break: 'choch' }), 'short'), `${blockText(protoOf('BS'), 'short')} (con ajustes propios)`);
  // Dar vuelta el sentido no es un ajuste propio
  assert.doesNotMatch(blockText(protoOf('QB', { dir: 'contra' }), 'long'), /ajustes/);
  const doc = addBlock(blankDoc(), 'auto', protoOf('ST', { vol: 3 }), at(0), H);
  assert.match(phrase(doc), /Gatillo: .*\(con ajustes propios\)\. Salida:/);
});

// ==================== Pedido por adelantado (27/11) ====================

test('el pedido por adelantado manda velas que la simulación todavía no vivió, sin cambiar las de antes', () => {
  const main = Array.from({ length: 3000 }, (_, i) => ({ timestamp: at(i), open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }));
  const now = at(2500) + 20 * 60000;
  const plain = closedWindow(main, '1h', now, 1000);
  const ahead = closedWindow(main, '1h', now, 1000, 300);
  assert.deepEqual([plain.ahead, plain.endTime, plain.atEnd], [0, at(2499), false]);
  assert.equal(ahead.lastTime, at(2499));                       // La última cerrada es la misma
  assert.equal(ahead.endTime, at(2799));
  assert.equal(ahead.ahead, 300);
  assert.equal(ahead.view, 1300);                               // Lo recorrido más lo adelantado
  assert.deepEqual(ahead.rows.slice(0, plain.rows.length), plain.rows);   // Empieza en la misma vela: mismo calentamiento
  // Cerca del final del histórico se adelanta lo que hay
  const end = closedWindow(main, '1h', at(2900), 1000, 300);
  assert.deepEqual([end.ahead, end.atEnd, end.endTime], [100, true, at(2999)]);
  // Cuántas velas: las de unos 30 segundos de reproducción, entre el mínimo y el tope
  assert.equal(aheadBars(1, H), AHEAD.min);
  assert.equal(aheadBars(3000, 900000), AHEAD.min);            // 3000x en 15m: 100 velas en 30 s
  assert.equal(aheadBars(50000, 900000), 1667);
  assert.equal(aheadBars(50000, 60000), AHEAD.max);
});

test('las series del gráfico que no llegan tan lejos acortan lo adelantado', () => {
  const main = Array.from({ length: 400 }, (_, i) => ({ timestamp: at(i), open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }));
  const win = closedWindow(main, '1h', at(100), 50, 20);        // Velas 50 a 99 conocidas, 100 a 119 adelantadas
  const series = (filled) => Array.from({ length: 70 }, (_, i) => (i < filled ? i : null));
  const page = { lines: { vwap: series(70) }, nums: { oi: series(60), delta: series(50) }, marks: {} };
  assert.equal(aheadWithoutData(win, page, [['lines', 'vwap']]), 0);
  assert.equal(aheadWithoutData(win, page, [['lines', 'vwap'], ['nums', 'oi']]), 10);   // El OI cargado llega 10 velas más allá
  assert.equal(aheadWithoutData(win, page, [['nums', 'delta']]), 20);                  // El delta real no se adelanta
  assert.equal(aheadWithoutData(win, page, [['nums', 'nada']]), 0);
  const cut = dropAhead(win, page, 10);
  assert.deepEqual([cut.window.ahead, cut.window.view, cut.window.endTime, cut.window.rows.length], [10, 60, at(109), win.rows.length - 10]);
  assert.equal(cut.page.nums.oi.length, 60);
  assert.equal(cut.page.lines.vwap[59], 59);
  assert.equal(dropAhead(win, page, 0).window, win);
  assert.equal(dropAhead(win, page, 99).window.ahead, 0);       // Nunca suelta velas ya ocurridas
});

test('una respuesta pedida por adelantado se muestra recortada a la hora simulada: nada del futuro sale', () => {
  // 12 velas en la respuesta: las 8 primeras ya ocurrieron al pedir y 4 van adelantadas
  const times = Array.from({ length: 12 }, (_, i) => at(i));
  const full = {
    success: true, bars: 100, seen: 12, times, docKey: 'd', tfName: '1h', doc: { zone: { picks: [{ uid: 'z', type: 'kind', kind: 'sr' }] } },
    blocks: { a: { runs: [[1, 2], [6, 10]], count: 7 } },
    context: { has: true, runs: [[0, 9]], count: 10 }, near: [[5, 5], [9, 10]],
    steps: [{ step: 0, alone: [1, 9], chained: [3, 7, 11], doneAt: [1, 3, 7, 9, 11], done: 5, reached: 3 }],
    signals: [{ i: 3, side: 1, atr: 2, zone: null }, { i: 7, side: -1, atr: 2, zone: null }, { i: 11, side: 1, atr: 2, zone: null }],
    lines: { e50: times.map((_, i) => 100 + i) },
    zone: {
      has: true, runs: [[2, 8]], count: 7, arrivals: 3, arriveAt: [2, 6, 10],
      picks: { z: { count: 3, open: true, spans: [[0, 4], [5, 11], [9, 11]], bands: [[at(0), at(5), 90, 91, 1], [at(5), at(12), 95, 96, -1], [at(9), at(12), 99, 99, 1]] } }
    }
  };
  // A la hora de la vela 7 (la última cerrada): la señal de la vela 11 no existe todavía
  const now = asOf(full, at(7), 1000);
  assert.deepEqual(now.times, times.slice(0, 8));
  assert.equal(now.seen, 8);
  assert.deepEqual(now.signals.map(signal => signal.i), [3, 7]);
  assert.deepEqual(now.blocks.a, { runs: [[1, 2], [6, 7]], count: 4 });
  assert.deepEqual(now.context, { has: true, runs: [[0, 7]], count: 8 });
  assert.deepEqual(now.near, [[5, 5]]);
  assert.deepEqual(now.steps[0], { step: 0, alone: [1], chained: [3, 7], doneAt: [1, 3, 7], done: 3, reached: 2 });
  assert.deepEqual(now.lines.e50, [100, 101, 102, 103, 104, 105, 106, 107]);
  assert.deepEqual([now.zone.runs, now.zone.count, now.zone.arrivals], [[[2, 7]], 6, 2]);
  // La zona que nace en la vela 9 no está; la que sigue viva se dibuja hasta ahora, no hasta su final
  assert.deepEqual(now.zone.picks.z, { count: 2, open: true, spans: [[0, 4], [5, 7]], bands: [[at(0), at(5), 90, 91, 1], [at(5), at(8), 95, 96, -1]] });
  assert.equal(now.bars, 96);
  assert.equal(now.docKey, 'd');
  // Con la vela en formación: la hora cae entre dos velas y vale la última cerrada
  assert.deepEqual(asOf(full, at(7) + 1000, 1000).signals.map(signal => signal.i), [3, 7]);
  // Al avanzar entra lo siguiente; al final es la respuesta entera
  assert.deepEqual(asOf(full, at(11), 1000).signals.map(signal => signal.i), [3, 7, 11]);
  assert.equal(asOf(full, at(11), 1000).zone.picks.z.count, 3);
  assert.equal(asOf(full, at(99), 1000).seen, 12);
  // Lo recorrido son las últimas `view` velas: lo anterior sale y las posiciones se corren
  const slid = asOf(full, at(9), 6);
  assert.deepEqual(slid.times, times.slice(4, 10));
  assert.deepEqual(slid.signals.map(signal => signal.i), [3]);            // La de la vela 7; la de la vela 3 quedó fuera
  assert.deepEqual(slid.blocks.a, { runs: [[2, 5]], count: 4 });
  assert.deepEqual(slid.zone.picks.z.spans, [[-4, 0], [1, 5], [5, 5]]);   // Como el motor: una zona nacida antes empieza en negativo
  assert.equal(slid.zone.picks.z.bands[0][1], at(5));
  // Antes de la primera vela de la respuesta, o sin respuesta, nada
  assert.equal(asOf(full, at(0) - 1, 1000), null);
  assert.equal(asOf(null, at(5), 1000), null);
  // Y lo que arma el gráfico con el recorte no trae nada posterior
  const bands = kitchenBands(now, { tf: '1h' });
  assert.ok(bands.filter(band => band.kind === 'signal').every(band => band.time <= at(7)));
  assert.ok(bands.filter(band => band.kind === 'ticks').every(band => band.items.every(([time]) => time <= at(7))));
  assert.ok(bands.filter(band => band.kind === 'kzone').every(band => band.end <= at(8)));
  assert.ok(bands.filter(band => band.kind === 'line').every(band => band.points.every(([time]) => time <= at(7))));
});

test('el reloj se detiene en el cierre de la vela de la próxima señal', () => {
  const times = Array.from({ length: 12 }, (_, i) => at(i));
  const full = { success: true, times, signals: [{ i: 3, side: 1 }, { i: 7, side: -1 }, { i: 11, side: 1 }] };
  assert.equal(nextSignalClose(full, at(2), H), at(4));
  assert.equal(nextSignalClose(full, at(3), H), at(8));         // La de la vela 3 ya cerró: sigue la de la 7
  assert.equal(nextSignalClose(full, at(7) + 1000, H), at(12));
  assert.equal(nextSignalClose(full, at(11), H), null);
  assert.equal(nextSignalClose(null, at(2), H), null);
});

test('las estrategias del navegador se unen con las del disco: el disco manda y lo que solo está aquí se sube', () => {
  const version = (v, tag) => ({ v, at: 1000 + v, doc: { tag } });
  const local = { list: [
    { id: 'a', name: 'A local', symbol: 'BTCUSDT', tf: '1h', versions: [version(1, 'local'), version(2, 'local'), version(3, 'local')] },
    { id: 'b', name: 'Solo aquí', symbol: 'BTCUSDT', tf: '15m', versions: [version(1, 'local')] },
    { id: 'c', name: 'Igual', symbol: 'BTCUSDT', tf: '15m', versions: [version(1, 'local')] }
  ] };
  const remote = { list: [
    { id: 'a', name: 'A disco', symbol: 'BTCUSDT', tf: '1h', versions: [version(1, 'disco'), version(2, 'disco')] },
    { id: 'c', name: 'Igual', symbol: 'BTCUSDT', tf: '15m', versions: [version(1, 'disco')] },
    { id: 'd', name: 'Solo en el disco', symbol: 'ETHUSDT', tf: '4h', versions: [version(1, 'disco')] }
  ] };
  const { store, pending } = mergeStores(local, remote);
  assert.deepEqual(store.list.map(item => item.id), ['a', 'c', 'd', 'b']);
  const a = store.list[0];
  assert.equal(a.name, 'A disco');
  assert.deepEqual(a.versions.map(v => [v.v, v.doc.tag]), [[1, 'disco'], [2, 'disco'], [3, 'local']]);   // Una versión guardada no cambia
  assert.deepEqual(pending.map(item => item.id), ['a', 'b']);            // Lo que el disco no tenía
  assert.deepEqual(mergeStores({ list: [] }, remote), { store: remote, pending: [] });
  assert.deepEqual(mergeStores(local, { list: [] }).pending.length, 3);  // Sin nada en el disco, todo lo del navegador se sube
});

test('el buscador suma un bloque al paso que se eligió, no solo al último', () => {
  let doc = addBlock(blankDoc(), 'step', protoOf('ST'), null, H);
  doc = addStep(doc);
  doc = addBlock(doc, { step: 0 }, protoOf('VH'), null, H);            // Desde «+ Agregar un bloque a este paso» del paso 1
  doc = addBlock(doc, { step: 1 }, protoOf('pgrande'), null, H);
  assert.deepEqual(doc.gat.map(step => step.blocks.map(block => block.id)), [['ST', 'VH'], ['pgrande']]);
  assert.deepEqual(addBlock(doc, { step: 9 }, protoOf('EN'), null, H).gat.map(step => step.blocks.length), [2, 2]);   // Un paso que no existe: el último
  const names = new Set(allBlocks().map(def => def.id));
  for (const id of ['ST', 'VI', 'RL', 'VH', 'pgrande', 'delta', 'cvd']) assert.ok(names.has(id), id);   // Lo que el buscador ofrece para el gatillo
});

test('el stop en el swing anterior: el mínimo en un largo, el máximo en un corto, y sin swing vuelve al de ATR', () => {
  const signal = { side: 1, atr: 2, zone: null, swing: [95, 108] };
  const long = signalPlan({ stop: 'swing', buf: 0.1, rr: 2, sizeMode: 'risk', amount: 10 }, { signal, candle: null, entry: 100 });
  assert.equal(long.from, 'swing');
  assert.ok(Math.abs(long.stop - 94.8) < 1e-9 && Math.abs(long.target - 110.4) < 1e-9);
  const short = signalPlan({ stop: 'swing', buf: 0 }, { signal: { ...signal, side: -1 }, candle: null, entry: 100 });
  assert.equal(short.stop, 108);
  const none = signalPlan({ stop: 'swing' }, { signal: { ...signal, swing: [null, 108] }, candle: null, entry: 100 });
  assert.equal(none.from, 'atr');
  assert.match(none.note, /swing anterior/);
  const wrong = signalPlan({ stop: 'swing' }, { signal: { ...signal, swing: [101, 108] }, candle: null, entry: 100 });
  assert.equal(wrong.from, 'atr');
  assert.match(wrong.note, /El swing anterior no queda detrás/);
  assert.match(exitText({ exit: { stop: 'swing', buf: 0.1, rr: 2 } }), /stop en el swing anterior, con 0\.1 ATR de aire/);
  assert.equal(normalizeExit({ stop: 'swing' }).stop, 'swing');
});

test('otra estrategia sobre la misma moneda se guarda aparte: con otro nombre no es una versión de la abierta', () => {
  const doc = addBlock(blankDoc(), 'auto', protoOf('VH'), null, 3600000);
  const first = withVersion({ list: [] }, { id: null, name: 'Shorts', symbol: 'BTCUSDT', tf: '5m' }, doc, 1000);
  // Con el mismo nombre sigue siendo la abierta: suma una versión
  assert.equal(saveTarget(first.store, first.id, ' Shorts '), first.id);
  // Con otro nombre, sin ninguna abierta o con una que ya se borró, es nueva
  assert.equal(saveTarget(first.store, first.id, 'Largos'), null);
  assert.equal(saveTarget(first.store, null, 'Shorts'), null);
  assert.equal(saveTarget(first.store, 'kborrada', 'Shorts'), null);
  const other = withVersion(first.store, { id: saveTarget(first.store, first.id, 'Largos'), name: 'Largos', symbol: 'BTCUSDT', tf: '5m' }, doc, 2000);
  assert.ok(other.saved && other.id !== first.id && other.version === 1);
  assert.deepEqual(other.store.list.map(item => [item.name, item.versions.length]), [['Shorts', 1], ['Largos', 1]]);
});

test('los clusters de volumen de un VP fijo sirven de zona, dentro o fuera del área de valor', () => {
  // Un perfil de 40 franjas con dos montones de volumen: uno grande abajo (en el área de valor) y uno chico arriba
  const levels = Array.from({ length: 40 }, (_, i) => ({
    price: 100.5 + i, levelLow: 100 + i, levelHigh: 101 + i, isValueArea: i >= 8 && i <= 14,
    volume: i >= 9 && i <= 12 ? 50 : i >= 30 && i <= 31 ? 30 : 1
  }));
  const nodes = volumeNodes(levels);
  assert.deepEqual(nodes.map(node => [node.lo, node.hi, node.inValue]), [[130, 132, false], [109, 113, true]]);   // De arriba hacia abajo
  assert.ok(nodes[1].share > nodes[0].share && Math.abs(nodes[1].share - 200 / 294) < 1e-9);
  assert.deepEqual(volumeNodes(levels, { max: 1 }).map(node => node.lo), [109]);    // Solo el de más volumen
  assert.deepEqual(volumeNodes([]), []);
  assert.deepEqual(volumeNodes(levels.map(level => ({ ...level, volume: 0 }))), []);
  // En la cocina: cada cluster es una zona fija más del perfil, con su nombre
  const groups = profileZones([{ id: 'r', start: at(1), end: at(6), poc: 110.5, vah: 115, val: 108, nodes }], at(10));
  const zones = groups[0].zones.filter(zone => zone.shape === 'node');
  assert.deepEqual(zones.map(zone => [zone.kind, zone.lo, zone.hi, zone.from, zone.inValue]), [['vp', 130, 132, at(10), false], ['vp', 109, 113, at(10), true]]);
  const doc = addPick(addPick(blankDoc(), zones[0]), zones[1]);
  assert.equal(doc.zone.picks.length, 2);                                            // Dos clusters del mismo perfil son dos zonas
  assert.equal(pickText(doc.zone.picks[0], 'short', pickRange(doc.zone.picks[0])), 'Solo esta: cluster de volumen del VP fijo 130 a 132');
  assert.equal(offersForEngine(groups).length, 6);
});

test('la zona puede pedir que el precio salga de ella: por dónde y hasta cuántas velas después', () => {
  let doc = addPick(blankDoc(), pickFromZone(RESISTANCE, 'one', 'short'));
  // Una zona guardada antes no trae nada nuevo: queda igual
  assert.deepEqual(Object.keys(doc.zone).sort(), ['atr', 'picks', 'rel', 'when']);
  doc = setZone(doc, { rel: 'out' });
  assert.deepEqual([doc.zone.rel, doc.zone.outDir, doc.zone.outBars], ['out', 'any', 5]);
  assert.match(zoneText(doc), /^Zona: el precio sale \(hasta 5 velas después de estar en ella\) de esta resistencia/);
  doc = setZone(doc, { outDir: 'favor', outBars: 999 });
  assert.equal(doc.zone.outBars, 50);
  assert.match(zoneText(doc), /el precio sale hacia abajo \(hasta 50 velas/);       // A favor de un corto: hacia abajo
  assert.match(zoneText({ ...doc, side: 'both' }), /sale a favor del trade/);
  assert.deepEqual([engineDoc_(doc).zone.outDir, engineDoc_(doc).zone.outBars], ['favor', 50]);
  assert.equal(setZone(doc, { outDir: 'raro' }).zone.outDir, 'any');
  // Al volver a «se acerca», los campos de la salida no viajan
  const back = setZone(doc, { rel: 'near' });
  assert.ok(!('outDir' in back.zone) && !('outDir' in engineDoc_(back).zone));
  assert.equal(normalizeDoc_(JSON.parse(JSON.stringify(doc))).zone.outDir, 'favor');
});

test('los indicadores del gráfico que usa una estrategia, y su borrador aparte', () => {
  // La segunda estrategia que armó el usuario: bajo la mandíbula, cerca del POC de un VP fijo y 3 de 4 elementos
  const doc = normalizeDoc_({
    side: 'short', ctx: [{ id: 'side', p: { line: 'jaw', dir: 'favor' } }],
    zone: { picks: [{ type: 'one', kind: 'vp', shape: 'poc', lo: 59302, hi: 59302, from: at(1), way: 0 }, { type: 'kind', kind: 'sr', dir: 'favor' }] },
    gat: [{ mode: 'min', min: 3, win: 15, blocks: [{ id: 'ST' }, { id: 'VH' }, { id: 'FV' }, { id: 'QV' }, { id: 'side', p: { line: 'e50' } }, { id: 'ppos', p: { s: 'delta' } }, { id: 'cross', p: { line: 'p:vwap' } }] }]
  });
  assert.deepEqual(strategyIndicators(doc), ['Alligator', 'Elementos OF', 'FVG', 'Lector VPA', 'S&R v2', 'VWAP', 'Volume Delta']);
  assert.deepEqual(strategyIndicators(blankDoc()), []);
  assert.deepEqual(strategyIndicators(null), []);
  // De esos, los que calculan una serie que la estrategia lee: sin ellos encendidos, sus bloques no cuentan (02/12)
  assert.deepEqual(pageIndicators(doc), ['VWAP', 'Volume Delta']);
  assert.deepEqual(pageIndicators(blankDoc()), []);
  assert.deepEqual(pageIndicators(null), []);
  // Un gráfico abierto para una estrategia guarda su borrador aparte del de la moneda
  assert.equal(draftKey_('BTCUSDT'), 'kitchen_draft_v1_BTCUSDT');
  assert.equal(draftKey_('BTCUSDT', 'kabcv2'), 'kitchen_draft_v1_BTCUSDT|kabcv2');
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
