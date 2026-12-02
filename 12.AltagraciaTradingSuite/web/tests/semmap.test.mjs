// Las cuentas del mapa de los Semáforos (src/semMap.js): los colores del semáforo (verde, fucsia y blanco) con el
// estilo elegido y un texto que se lee, el estado de cada estrategia (con la señal reciente), los cuadros por moneda o
// por estrategia, sus textos, la tira de cada cuadro (01/12: sus últimas velas capa por capa, en lugar de la línea de
// 24 h de la moneda), el gráfico del detalle con su zona y «Si se da», y el tamaño máximo de los cuadros.
// Uso: node tests/semmap.test.mjs
import assert from 'node:assert/strict';
import {
  RECENT_BARS, SEM_GREEN, SEM_LEGEND, SEM_LIGHT, SEM_MIDDLE, candleTip, detailChart, planInput, planText, quantityText, recentSignal, semCloses, semCounts, semHint,
  semLabel, semMarks, semPalette, semScale, semStage, semTiles, semTrail, semVars, ticketAllows, trailCols, trailTip,
} from '../src/semMap.js';
import { contrast, tileLayout } from '../src/watchMap.js';
import { signalPlan } from '../../../1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenDoc.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const M15 = 900000;
// Domingo 29/11/2026, 18:06 en Colombia (23:06 UTC); la última vela de 15m cerrada empezó a las 22:45 UTC
const NOW = Date.UTC(2026, 10, 29, 23, 6);
const LAST = Date.UTC(2026, 10, 29, 22, 45);

const NITIDO = { up: '#089981', warn: '#F59E0B', card: '#FFFFFF', text: '#1F2328', line: '#E4E5E5', dark: false };
const OSCURO = { up: '#089981', warn: '#F5B70B', card: '#1E222D', text: '#D1D4DC', line: '#363A45', dark: true };
const MUHAMMAD = { up: '#0E8794', warn: '#A6850C', card: '#FBF9F4', text: '#1F1C18', line: '#E6E1D6', dark: false };

// Una fila como las de /api/central/state
const row = (more = {}) => ({
  ready: true, arm: 'a-v1-15m', strategy: 'a', name: 'Rechazo VAL', v: 1, tf: '15m', symbol: 'BTCUSDT', side: 1, rank: 1,
  context: { has: true, ok: true, bars: 4 }, zone: { has: true, ok: false, touch: false, near: false, distAtr: 2.3, lo: 90200, hi: 90400 },
  stepsTotal: 2, stepsLive: 0, steps: [{ live: false, left: null, have: 0, need: 2 }, { live: false, left: null, have: 0, need: 1 }],
  signal: false, near: false, t: LAST, close: 91000, high: 91100, low: 90900, atr: 300, swing: [90100, 92000], unavailable: [], ...more,
});
const touching = { has: true, ok: true, touch: true, near: true, distAtr: 0, lo: 90950, hi: 91050 };
const sig = (more = {}) => ({ arm: 'a-v1-15m', symbol: 'BTCUSDT', side: 1, t: LAST - M15, known_at: LAST, close: 90800, actions: [], ...more });

test('cuatro fucsias, tres verdes y el blanco del fondo, cada uno más fuerte que el anterior', () => {
  for (const theme of [NITIDO, OSCURO, MUHAMMAD]) {
    const p = semPalette(theme);
    assert.equal(p.middles.length, 4);
    assert.equal(p.greens.length, 3);
    assert.equal(p.stages.far.bg, theme.card);
    assert.equal(p.stages.wait.bg, theme.card);
    const away = (bg) => contrast(bg, theme.card);
    for (let i = 1; i < 4; i += 1) assert.ok(away(p.middles[i].bg) > away(p.middles[i - 1].bg), `${theme.dark} fucsia ${i}`);
    for (let i = 1; i < 3; i += 1) assert.ok(away(p.greens[i].bg) > away(p.greens[i - 1].bg), `${theme.dark} verde ${i}`);
    assert.equal(p.stages.signal.bg, p.greens[2].bg);
    assert.equal(p.stages.near.bg, p.greens[1].bg);
    assert.equal(p.stages.fired.bg, p.greens[0].bg);
    assert.equal(p.stages.trigger.bg, p.middles[3].bg);
    assert.equal(p.stages.context.bg, p.middles[0].bg);
  }
});

test('el verde semáforo y el fucsia que eligió el usuario: los mismos en todos los estilos, mezclados con su fondo', () => {
  for (const theme of [NITIDO, OSCURO, MUHAMMAD]) {
    const p = semPalette(theme);
    assert.equal(p.green, SEM_GREEN);
    assert.equal(p.middle, SEM_MIDDLE);
  }
  // Con el papel marfil de Muhammad (el estilo del usuario), los colores del tema 2 del mock del 01/12
  const m = semPalette(MUHAMMAD).stages;
  assert.deepEqual(['fired', 'near', 'signal'].map(s => m[s].bg), ['#B1DCB9', '#79C68C', '#1B8037']);
  assert.deepEqual(['context', 'close', 'zone', 'trigger'].map(s => m[s].bg), ['#F6DDE7', '#F1C1DB', '#EC9FCC', '#E574B9']);
  assert.equal(m.signal.fg, '#FFFFFF');
});

test('el texto de cada estado se lee sobre su color (contraste de 4.5 o más)', () => {
  for (const theme of [NITIDO, OSCURO, MUHAMMAD]) {
    const p = semPalette(theme);
    for (const [stage, tone] of Object.entries(p.stages)) assert.ok(contrast(tone.fg, tone.bg) >= 4.5, `${stage} ${tone.bg}/${tone.fg}`);
  }
});

test('las variables de CSS de cada estado y la escala de la leyenda', () => {
  const p = semPalette(NITIDO);
  const vars = semVars(p);
  assert.equal(vars['--sem-signal-bg'], p.greens[2].bg);
  assert.equal(vars['--sem-far-bg'], '#FFFFFF');
  for (const stage of Object.keys(SEM_LIGHT)) assert.ok(vars[`--sem-${stage}-fg`], stage);
  assert.equal(semScale(p).length, SEM_LEGEND.length);
  assert.equal(semScale(p)[0], '#FFFFFF');
  assert.equal(semScale(p).at(-1), p.greens[2].bg);
});

test('la señal reciente: la más nueva de esa estrategia, moneda y lado en sus últimas 10 velas', () => {
  const r = row();
  assert.equal(RECENT_BARS, 10);                                                // Lo eligió el usuario (29/11)
  assert.equal(recentSignal(r, [sig({ t: LAST - 2 * M15 }), sig({ t: LAST - M15 })]).ago, 1);
  assert.equal(recentSignal(r, [sig({ t: LAST })]).ago, 0);
  assert.equal(recentSignal(r, [sig({ t: LAST - 4 * M15 })]).ago, 4);
  assert.equal(recentSignal(r, [sig({ t: LAST - 10 * M15 })]).ago, 10);
  assert.equal(recentSignal(r, [sig({ t: LAST - 11 * M15 })]), null);          // Más vieja: ya no cuenta
  assert.equal(recentSignal(r, [sig({ side: -1 })]), null);                     // El otro lado
  assert.equal(recentSignal(r, [sig({ symbol: 'ETHUSDT' })]), null);            // Otra moneda
  assert.equal(recentSignal(r, [sig({ arm: 'b-v1-15m' })]), null);              // Otra estrategia
  // Sin la vela de la fila (todavía no se revisó), cuenta desde la última vela cerrada a esta hora
  assert.equal(recentSignal(row({ t: undefined }), [sig()], NOW).ago, 1);
});

test('el estado en el semáforo: verde, fucsia o blanco', () => {
  const light = (r, signals = []) => {
    const stage = semStage(r, recentSignal(r, signals));
    return `${stage}:${SEM_LIGHT[stage][0]}`;
  };
  assert.equal(light(row({ signal: true })), 'signal:green');
  assert.equal(light(row({ context: { has: true, ok: false } }), [sig()]), 'fired:green');   // Dio señal hace 1 vela: sigue en verde
  assert.equal(light(row({ near: true, stepsLive: 1 })), 'near:green');
  assert.equal(light(row({ stepsLive: 1 })), 'trigger:middle');
  assert.equal(light(row({ zone: touching })), 'zone:middle');
  assert.equal(light(row({ zone: { has: true, ok: false, near: true, distAtr: 0.4 } })), 'close:middle');
  assert.equal(light(row()), 'context:middle');
  assert.equal(light(row({ context: { has: true, ok: false } })), 'far:white');
  assert.equal(light(row({ unavailable: [{ why: 'page' }] })), 'nodata:white');
  assert.equal(light(row({ unavailable: [{ why: 'loading' }] })), 'loading:white');
  assert.equal(light(row({ ready: false, side: null })), 'wait:white');
  // Con señal ahora manda la de ahora, aunque haya otra reciente; y a punto también: lo que viene antes que lo que pasó
  assert.equal(light(row({ signal: true }), [sig()]), 'signal:green');
  assert.equal(light(row({ near: true, stepsLive: 1 }), [sig()]), 'near:green');
  assert.equal(light(row({ stepsLive: 1 }), [sig({ t: LAST - 9 * M15 })]), 'fired:green');
});

test('un cuadro por moneda: su estrategia más lista, las demás como «+N», y lo más listo primero', () => {
  const rows = [
    row({ symbol: 'BTCUSDT', side: 1 }),                                                     // contexto
    row({ symbol: 'BTCUSDT', side: -1, stepsLive: 1 }),                                     // paso 1 de 2: manda en BTC
    row({ arm: 'b-v2-5m', name: 'Barrido', tf: '5m', symbol: 'BTCUSDT', side: -1, context: { has: true, ok: false } }),
    row({ symbol: 'ETHUSDT', side: 1, near: true, stepsLive: 1 }),
    row({ symbol: 'SOLUSDT', side: 1, context: { has: true, ok: false } }),
    row({ symbol: 'ADAUSDT', side: 1, zone: { has: true, ok: false, near: true, distAtr: 0.4 } }),
    row({ symbol: 'XRPUSDT', side: 1, zone: { has: true, ok: false, near: true, distAtr: 0.2 } }),   // más cerca: antes que ADA
  ];
  const tiles = semTiles(rows, [], { now: NOW });
  assert.deepEqual(tiles.map(t => t.symbol), ['ETHUSDT', 'BTCUSDT', 'XRPUSDT', 'ADAUSDT', 'SOLUSDT']);
  const btc = tiles.find(t => t.symbol === 'BTCUSDT');
  assert.equal(btc.stage, 'trigger');
  assert.equal(btc.best.row.side, -1);
  assert.equal(btc.more, 1);                                                                 // Barrido también está armada en BTC
  assert.equal(btc.items.length, 3);
  assert.deepEqual(semCounts(tiles), { green: 1, middle: 3, white: 1 });
  // Uno por estrategia: BTC sale dos veces
  const each = semTiles(rows, [], { by: 'estrategia', now: NOW });
  assert.equal(each.filter(t => t.symbol === 'BTCUSDT').length, 2);
  assert.ok(each.every(t => t.more === 0));
});

test('una señal reciente pone el cuadro en verde, después de lo que está a punto', () => {
  const rows = [row({ symbol: 'ETHUSDT', near: true, stepsLive: 1 }), row({ symbol: 'BTCUSDT', context: { has: true, ok: false } })];
  const tiles = semTiles(rows, [sig({ symbol: 'BTCUSDT', t: LAST - 7 * M15 })], { now: NOW });
  assert.deepEqual(tiles.map(t => `${t.symbol}:${t.stage}`), ['ETHUSDT:near', 'BTCUSDT:fired']);
  assert.equal(semLabel(tiles[1].best), 'señal hace 7 velas');
  assert.equal(semHint(tiles[1].best), 'solo avisó');
  // En la misma moneda, la estrategia a punto va al frente y la de la señal reciente queda como «+1»
  const same = semTiles([row({ near: true, stepsLive: 1 }), row({ arm: 'b-v1-15m', name: 'Barrido', context: { has: true, ok: false } })],
    [sig({ arm: 'b-v1-15m', t: LAST - 3 * M15 })], { now: NOW });
  assert.equal(same.length, 1);
  assert.equal(same[0].stage, 'near');
  assert.equal(same[0].more, 1);
  assert.equal(same[0].items[1].stage, 'fired');
});

test('los textos de cada cuadro: el estado y lo que falta', () => {
  const item = (r, recent = null) => ({ row: r, recent, stage: semStage(r, recent) });
  assert.equal(semLabel(item(row({ signal: true }))), 'señal ahora');
  assert.equal(semLabel(item(row({ stepsLive: 1 }))), 'paso 1 de 2');
  assert.equal(semLabel(item(row({ context: { has: true, ok: false } }))), 'quieta');
  const steps = [{ live: true, left: 3 }, { live: false, left: null }];
  assert.equal(semHint(item(row({ near: true, stepsLive: 1, steps }))), 'falta el paso 2');
  assert.equal(semHint(item(row({ stepsLive: 1, steps }))), 'quedan 3 velas');
  assert.equal(semHint(item(row({ unavailable: [{ why: 'page' }] }))), 'falta una serie');
  assert.equal(semHint(item(row({ unavailable: [{ why: 'none' }] }))), 'falta order flow');
  assert.equal(semHint(item(row())), 'zona a 2.3 ATR');
  assert.equal(semHint(item(row({ context: { has: true, ok: false } }))), 'sin su contexto');
  assert.equal(semHint(item(row({ zone: touching }))), 'tocando');
  const sent = { signal: sig({ actions: [{ kind: 'auto', status: 'sent', quantity: 0.01 }] }), ago: 0 };
  assert.equal(semHint(item(row({ signal: true }), sent)), 'orden enviada');
});

test('las luces de cada capa, sin la de la señal', () => {
  const marks = semMarks(row({ stepsLive: 1, steps: [{ live: true, left: 2 }, { live: false, left: null, have: 1, need: 2 }] }));
  assert.deepEqual(marks.map(m => `${m.label}:${m.state}`), ['C:on', 'Z:off', '1:on', '2:near']);
  assert.equal(marks[0].name, 'Contexto');
  assert.ok(marks[0].text.startsWith('se cumple'));
  assert.equal(marks[2].name, 'Paso 1 de 2');
  assert.deepEqual(semMarks(row({ ready: false })), []);
});

test('los próximos cierres con cuántas estrategias y monedas se miran en cada marco', () => {
  const closes = semCloses([row(), row({ side: -1 }), row({ symbol: 'ETHUSDT' }), row({ arm: 'c', tf: '1h' })], NOW);
  assert.deepEqual(closes.map(c => `${c.tf}:${c.pairs}`), ['15m:2', '1h:1']);
  assert.equal(closes[0].inMin, 9);                                                          // 23:15 UTC
});

// La tira de una fila, como la da /api/central/state desde el 01/12 (kitchen.side_trail): 6 velas de 15m hasta LAST.
// Contexto desde la 2; la zona lejos, cerca (sin cumplirse: la pide tocada) y tocada al final; el paso 1 a medias en la 2 y
// cumplido desde la 3; el 2 se espera desde ahí
const trailed = (more = {}) => row({
  context: { has: true, ok: true, bars: 4 }, zone: { has: true, ok: true, touch: true, near: true, distAtr: 0, lo: 90950, hi: 91050, rel: 'in' },
  stepsLive: 1, steps: [{ live: true, left: 3, have: 2, need: 2 }, { live: false, left: null, have: 0, need: 1 }],
  trail: {
    t: LAST - 5 * M15, n: 6, ctx: '001111', zone: '000477', dist: [3.1, 2.4, 1.2, 0.4, 0, 0],
    steps: [{ need: 2, of: 2, live: '000111', have: '001222' }, { need: 1, of: 1, live: '000000', have: '000000' }],
    sig: '000000', near: '000011',
  },
  ...more,
});

test('la tira: una fila por capa con las mismas luces, vela a vela, y la última es la de ahora', () => {
  const tr = semTrail(trailed(), 30);
  assert.equal(tr.n, 6);
  assert.deepEqual(tr.rows.map(r => r.label), ['C', 'Z', '1', '2']);
  assert.deepEqual(tr.rows.map(r => r.cells.join('')), ['002222', '000122', '001222', '000111']);
  assert.deepEqual(tr.times, [0, 1, 2, 3, 4, 5].map(k => LAST - (5 - k) * M15));
  // La última columna dice lo mismo que las luces de ahora
  const now = Object.fromEntries(semMarks(trailed()).map(m => [m.label, m.state]));
  assert.deepEqual(tr.rows.map(r => ({ 2: 'on', 1: 'near', 0: 'off' })[r.cells[5]]), ['C', 'Z', '1', '2'].map(l => now[l]));
  assert.deepEqual(tr.near, [false, false, false, false, true, true]);
});

test('la tira cabe en su cuadro: las últimas velas, y la hora de cada una si falta alguna', () => {
  const last3 = semTrail(trailed(), 3);
  assert.equal(last3.n, 3);
  assert.deepEqual(last3.rows[0].cells, [2, 2, 2]);
  assert.equal(last3.times[2], LAST);
  const times = [0, 1, 2, 4, 5, 6].map(k => LAST - (6 - k) * M15);                    // Falta una vela entre medio
  assert.deepEqual(semTrail(trailed({ trail: { ...trailed().trail, times } }), 30).times, times);
  assert.equal(trailCols(272), 32);
  assert.equal(trailCols(60), 12);                                                    // Nunca menos de 12
  assert.equal(trailCols(2000), 60);                                                  // Ni más de 60
  assert.equal(semTrail(row(), 30), null);                                            // Sin tira (un servidor de antes)
  assert.equal(semTrail(trailed({ ready: false }), 30), null);
});

test('la tira sin contexto ni zona solo trae los pasos, y la señal con su lado', () => {
  const tr = semTrail(trailed({ side: -1, trail: { ...trailed().trail, ctx: null, zone: null, dist: null, sig: '000100' } }), 30);
  assert.deepEqual(tr.rows.map(r => r.label), ['1', '2']);
  assert.deepEqual(tr.signals, [0, 0, 0, -1, 0, 0]);
});

test('al pasar el mouse por la tira: la hora y cada capa en palabras', () => {
  const tr = semTrail(trailed(), 30);
  const lines = trailTip(tr.snaps[3], tr.times[3]);
  assert.match(lines[0], /^Vela de las /);
  assert.equal(lines[1], 'C · Contexto: se cumple');
  assert.equal(lines[2], 'Z · Zona: cerca · a 0.4 ATR');
  assert.equal(lines[3], '1 · Paso 1 de 2: cumplido');
  assert.equal(lines[4], '2 · Paso 2 de 2: se espera');
  assert.equal(lines.length, 5);
  assert.match(trailTip(tr.snaps[2], tr.times[2])[3], /1 de 2 bloques juntos/);           // Un paso a medias dice cuánto lleva
  assert.deepEqual(trailTip(null), []);
  // Una zona fija de otra moneda queda a millones de ATR: como en las luces, «a más de 99 ATR»
  const far = trailTip({ ...tr.snaps[0], zone: { ...tr.snaps[0].zone, distAtr: 626294732.4 } }, tr.times[0]);
  assert.equal(far[2], 'Z · Zona: lejos · a más de 99 ATR');
});

// Las velas del detalle, como las da /api/central/candles: [hora, apertura, máximo, mínimo, cierre], las 6 de la tira
const candles = [90700, 90760, 90820, 90900, 90960, 91000].map((c, k) => [LAST - (5 - k) * M15, c - 40, c + 50, c - 70, c]);

test('el detalle: las velas de su marco, la franja de su zona, sus señales y las líneas de «Si se da»', () => {
  const order = { ok: true, side: 'long', entry: 91000, stop: 90700, target: 91600 };
  const sigRow = trailed({ trail: { ...trailed().trail, sig: '000100' } });
  const chart = detailChart(candles, sigRow, order, 326, 132);
  assert.equal(chart.bars.length, 6);
  assert.ok(chart.bars.every(b => b.yHigh <= b.top && b.top <= b.bottom && b.bottom <= b.yLow));
  assert.ok(chart.bars[5].x + chart.bars[5].w <= chart.plotW);                          // Las velas no se meten en la columna de la orden
  assert.ok(chart.zone && chart.zone.top < chart.zone.bottom);                          // La zona queda cerca: va como franja
  assert.deepEqual(chart.lines.map(l => l.kind), ['stop', 'entry', 'target']);
  assert.ok(chart.lines[2].y < chart.lines[1].y && chart.lines[1].y < chart.lines[0].y); // El objetivo arriba de la entrada, el stop abajo
  assert.equal(chart.marks.length, 1);                                                  // La señal de la tira, en su vela
  assert.equal(chart.marks[0].x, chart.bars[3].cx);
  // Una zona muy lejos no aplasta las velas: queda como «fuera de la vista»
  const far = detailChart(candles, trailed({ zone: { has: true, lo: 99000, hi: 99200 } }), null, 326, 132);
  assert.equal(far.zone, null);
  assert.equal(far.zoneEdge, 'up');
  assert.deepEqual(far.lines, []);
  assert.equal(detailChart([], trailed(), null, 326, 132), null);
});

test('al pasar el mouse por una vela del detalle: su hora, su cierre y cada capa', () => {
  const chart = detailChart(candles, trailed(), null, 326, 132);
  const tip = candleTip(chart, 4);
  assert.match(tip[0], /^Vela de las .* · cierre 90,960/);
  assert.equal(tip[1], 'C · Contexto: se cumple');
  assert.deepEqual(candleTip(chart, 99), []);
});

test('los cuadros de los Semáforos tienen un tamaño máximo: con pocos, no llenan el mapa', () => {
  const two = tileLayout(2, 1000, 600, { minW: 170, minH: 132, aspect: 1.6, maxW: 330, maxH: 200 });
  assert.ok(two.tileW <= 330 && two.tileH <= 200, JSON.stringify(two));
  const plain = tileLayout(2, 1000, 600, { minW: 170, minH: 132, aspect: 1.6 });
  assert.ok(plain.tileW > 330);                                                         // Sin máximo, crecen como antes
  const many = tileLayout(30, 1000, 600, { minW: 170, minH: 132, aspect: 1.6, maxW: 330, maxH: 200 });
  assert.ok(many.tileW >= 170 && many.tileH >= 132);
});

test('«Si se da»: la orden que saldría con una señal ahora, con la cuenta de la cocina', () => {
  const input = planInput(row({ side: -1, zone: { has: true, lo: 91200, hi: 91300 } }));
  assert.deepEqual(input.signal.zone, [91200, 91300]);
  assert.deepEqual(input.candle, { high: 91100, low: 90900 });
  assert.equal(input.entry, 91000);
  const exit = { stop: 'zone', buf: 0.1, rr: 2, sizeMode: 'risk', amount: 10, atr: 1.5 };
  const plan = signalPlan(exit, input);
  assert.equal(plan.ok, true);
  assert.equal(plan.stop, 91330);                                                            // El borde de arriba de la zona + 0.1 ATR
  assert.equal(planText(plan, exit, 'BTCUSDT'), 'corto en ≈ 91,000.0 · stop 91,330.0 (tras la zona) · objetivo 90,340.0 (2 R) · 0.0303 BTC con 10 USDT de riesgo');
  // Con el stop en el swing anterior: el máximo en un corto
  const swing = signalPlan({ ...exit, stop: 'swing' }, input);
  assert.equal(swing.stop, 92030);
  assert.equal(planInput(row({ ready: false })), null);
  assert.equal(planInput(row({ atr: null })), null);
  assert.equal(quantityText(1.394), '1.39');
  assert.equal(quantityText(2400), '2,400');
});

test('el ticket opera ese lado o no', () => {
  assert.equal(ticketAllows(null, 1), true);
  assert.equal(ticketAllows({ sides: 'both' }, -1), true);
  assert.equal(ticketAllows({ sides: 'long' }, -1), false);
  assert.equal(ticketAllows({ sides: 'short' }, -1), true);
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
