// Las cuentas del mapa de los Semáforos (src/semMap.js): los colores del semáforo (verde, amarillo y blanco) con el
// estilo elegido y un texto que se lee, el estado de cada estrategia (con la señal reciente), los cuadros por moneda o
// por estrategia, sus textos, la línea de 24 h con la zona y «Si se da».
// Uso: node tests/semmap.test.mjs
import assert from 'node:assert/strict';
import {
  RECENT_BARS, SEM_LEGEND, SEM_LIGHT, planInput, planText, quantityText, recentSignal, semCloses, semCounts, semCurve, semHint, semLabel,
  semMarks, semPalette, semScale, semStage, semTiles, semVars, signalMark, ticketAllows, zonePct,
} from '../src/semMap.js';
import { contrast } from '../src/watchMap.js';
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

test('cuatro amarillos, tres verdes y el blanco del fondo, cada uno más fuerte que el anterior', () => {
  for (const theme of [NITIDO, OSCURO, MUHAMMAD]) {
    const p = semPalette(theme);
    assert.equal(p.yellows.length, 4);
    assert.equal(p.greens.length, 3);
    assert.equal(p.stages.far.bg, theme.card);
    assert.equal(p.stages.wait.bg, theme.card);
    const away = (bg) => contrast(bg, theme.card);
    for (let i = 1; i < 4; i += 1) assert.ok(away(p.yellows[i].bg) > away(p.yellows[i - 1].bg), `${theme.dark} amarillo ${i}`);
    for (let i = 1; i < 3; i += 1) assert.ok(away(p.greens[i].bg) > away(p.greens[i - 1].bg), `${theme.dark} verde ${i}`);
    assert.equal(p.stages.signal.bg, p.greens[2].bg);
    assert.equal(p.stages.near.bg, p.greens[1].bg);
    assert.equal(p.stages.fired.bg, p.greens[0].bg);
    assert.equal(p.stages.trigger.bg, p.yellows[3].bg);
    assert.equal(p.stages.context.bg, p.yellows[0].bg);
  }
});

test('el amarillo es el de un semáforo, sacado del estilo', () => {
  assert.equal(semPalette(NITIDO).yellow, '#FBBD04');
  const [r, g, b] = [1, 3, 5].map(i => parseInt(semPalette(OSCURO).yellow.slice(i, i + 2), 16));
  assert.ok(r > 200 && g > 160 && b < 40, `${r} ${g} ${b}`);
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

test('el estado en el semáforo: verde, amarillo o blanco', () => {
  const light = (r, signals = []) => {
    const stage = semStage(r, recentSignal(r, signals));
    return `${stage}:${SEM_LIGHT[stage][0]}`;
  };
  assert.equal(light(row({ signal: true })), 'signal:green');
  assert.equal(light(row({ context: { has: true, ok: false } }), [sig()]), 'fired:green');   // Dio señal hace 1 vela: sigue en verde
  assert.equal(light(row({ near: true, stepsLive: 1 })), 'near:green');
  assert.equal(light(row({ stepsLive: 1 })), 'trigger:yellow');
  assert.equal(light(row({ zone: touching })), 'zone:yellow');
  assert.equal(light(row({ zone: { has: true, ok: false, near: true, distAtr: 0.4 } })), 'close:yellow');
  assert.equal(light(row()), 'context:yellow');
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
  assert.deepEqual(semCounts(tiles), { green: 1, yellow: 3, white: 1 });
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

// La línea de 24 h de una moneda, como la da /api/watch/map: cerrada cada 30 min desde t0, y el precio de ahora
const T0 = LAST + M15 - 86400000;
const coin = (closes, price, more = {}) => ({ open24: 90000, closes, price, t0: T0, step_ms: 2 * M15, ...more });

test('la línea con la zona: como franja si cabe, o una flecha con su distancia', () => {
  const c = coin([90500, 91200, 90800, 91000], 91000);
  assert.deepEqual(zonePct(row(), c).lo.toFixed(3), '0.222');
  const inside = semCurve(c, row(), 160, 40);
  assert.ok(inside.band && inside.band.h >= 1.5, JSON.stringify(inside.band));
  assert.equal(inside.edge, null);
  assert.ok(inside.band.y > inside.lastY);                                                  // La zona queda debajo del precio
  // Una zona 10 % arriba no se dibuja: aplastaría la línea. Queda la flecha con su distancia
  const far = semCurve(c, row({ zone: { has: true, ok: false, distAtr: 30, lo: 100100, hi: 100300 } }), 160, 40);
  assert.equal(far.band, null);
  assert.equal(far.edge.up, true);
  assert.ok(Math.abs(far.edge.pct - 10) < 0.01, far.edge.pct);
  // Sin zona, solo la línea
  assert.equal(semCurve(c, row({ zone: { has: false } }), 160, 40).band, null);
  assert.equal(semCurve(null, row(), 160, 40), null);
});

test('la marca de la señal en la línea: en la vela que la dio', () => {
  const c = coin(Array.from({ length: 48 }, () => 90500), 91000);
  const item = { row: row({ signal: true, close: 91000 }), stage: 'signal', recent: null };
  const mark = signalMark(item);
  assert.equal(mark.at, LAST + M15);
  const curve = semCurve(c, item.row, 160, 40, mark);
  assert.ok(curve.mark && curve.mark.up);
  assert.ok(Math.abs(curve.mark.x - 156) < 3.2, curve.mark.x);                                 // Al final de la línea
  // La reciente: en la vela de la señal anotada
  const fired = { row: row(), stage: 'fired', recent: { signal: sig({ t: LAST - 2 * M15, known_at: LAST - M15, close: 90800 }), ago: 2 } };
  assert.equal(signalMark(fired).at, LAST - M15);
  // A punto otra vez: la marca de su señal reciente sigue en la línea
  assert.equal(signalMark({ ...fired, stage: 'near' }).at, LAST - M15);
  assert.equal(signalMark({ row: row(), stage: 'far', recent: null }), null);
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
