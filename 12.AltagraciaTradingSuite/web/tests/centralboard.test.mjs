// Las cuentas del tablero de los Semáforos (src/centralBoard.js): etapas, mapa de proximidad, grupos, luces, «cómo va»,
// lo que se hizo con cada señal, las de hoy, los próximos cierres, las tarjetas de las estrategias y lo que va a pasar
// al armar. Uso: node tests/centralboard.test.mjs
import assert from 'node:assert/strict';
import {
  BUCKETS, armPlan, boardBuckets, closeText, coinsText, filterRows, howText, nextCloses, orderText, proximityMap, rowLights, signalAction, signalsToday,
  stageLabel, stageOf, strategyCards, watcherText, whenText, whyText, zoneShort
} from '../src/centralBoard.js';
import { savedWithArmed } from '../src/central.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const near = (a, b, tol = 0.001) => assert.ok(Math.abs(a - b) <= tol, `${a} no es ${b}`);
const MIN = 60000;
const DAY = 86400000;
// Domingo 29/11/2026, 18:06 en Colombia (23:06 UTC)
const NOW = Date.UTC(2026, 10, 29, 23, 6);

// Una fila como las de /api/central/state: una estrategia armada en una moneda y un lado
const row = (more = {}) => ({
  ready: true, arm: 'a-v1-15m', strategy: 'a', name: 'Rechazo VAL', v: 1, tf: '15m', symbol: 'BTCUSDT', side: 1, rank: 1,
  context: { has: true, ok: true, bars: 4 }, zone: { has: true, ok: false, touch: false, near: false, distAtr: 2.3 },
  stepsTotal: 2, stepsLive: 0, steps: [{ live: false, left: null, have: 0, need: 2 }, { live: false, left: null, have: 0, need: 1 }],
  signal: false, near: false, t: 0, unavailable: [], ...more,
});
const touching = { has: true, ok: true, touch: true, near: true, distAtr: 0 };

test('la etapa más avanzada de cada fila', () => {
  assert.equal(stageOf(row({ signal: true })), 'signal');
  assert.equal(stageOf(row({ near: true, stepsLive: 1 })), 'near');
  assert.equal(stageOf(row({ stepsLive: 1 })), 'trigger');
  assert.equal(stageOf(row({ zone: touching })), 'zone');
  assert.equal(stageOf(row({ zone: { has: true, ok: false, near: true, distAtr: 0.4 } })), 'close');
  assert.equal(stageOf(row({ zone: { has: true, ok: true, near: true, distAtr: 0.4 } })), 'zone');   // Cerca y la capa ya se cumple
  assert.equal(stageOf(row()), 'context');
  assert.equal(stageOf(row({ context: { has: true, ok: false } })), 'far');
  assert.equal(stageOf(row({ unavailable: [{ why: 'page' }] })), 'nodata');
  assert.equal(stageOf(row({ unavailable: [{ why: 'loading' }] })), 'loading');   // El order flow todavía se lee
  assert.equal(stageOf(row({ unavailable: [{ why: 'loading' }, { why: 'flow' }] })), 'nodata');
  assert.equal(stageOf(row({ ready: false, error: 'sin velas' })), 'nodata');
  assert.equal(stageOf(row({ ready: false })), 'wait');
  // Una estrategia sin contexto ni zona: lejos hasta que empieza el gatillo
  assert.equal(stageOf(row({ context: { has: false }, zone: { has: false } })), 'far');
});

test('el texto corto de cada etapa', () => {
  assert.equal(stageLabel('signal', { side: 1 }), 'señal ▲');
  assert.equal(stageLabel('near', { side: -1 }), 'a punto ▼');
  assert.equal(stageLabel('trigger', { stepsLive: 1, stepsTotal: 2 }), 'paso 1/2');
  assert.equal(stageLabel('close'), 'cerca');
  assert.equal(stageLabel('nodata'), 'sin datos');
  assert.equal(stageLabel('loading'), 'leyendo…');
});

test('el mapa: una fila por estrategia armada, una columna por moneda, con lo más avanzado de sus dos lados', () => {
  const rows = [
    row({ symbol: 'BTCUSDT', side: 1 }),                                   // contexto
    row({ symbol: 'BTCUSDT', side: -1, stepsLive: 1 }),                   // paso 1/2: manda en la celda
    row({ symbol: 'ETHUSDT', side: 1, signal: true }),
    row({ arm: 'b-v2-5m', strategy: 'b', name: 'Barrido', v: 2, tf: '5m', symbol: 'BTCUSDT', side: -1, context: { has: true, ok: false } }),
  ];
  const map = proximityMap(rows);
  assert.deepEqual(map.symbols, ['ETHUSDT', 'BTCUSDT']);                   // La moneda más avanzada primero
  assert.equal(map.arms.length, 2);
  assert.equal(map.arms[0].count, 2);
  assert.equal(map.cell('a-v1-15m', 'BTCUSDT').stage, 'trigger');
  assert.equal(map.cell('a-v1-15m', 'BTCUSDT').label, 'paso 1/2');
  assert.equal(map.cell('a-v1-15m', 'ETHUSDT').label, 'señal ▲');
  assert.equal(map.cell('b-v2-5m', 'BTCUSDT').stage, 'far');
  assert.equal(map.cell('b-v2-5m', 'ETHUSDT'), null);                     // No está armada ahí
});

test('los grupos del tablero: señal, a punto, en marcha y esperando', () => {
  const rows = [row({ signal: true }), row({ near: true, stepsLive: 1 }), row({ stepsLive: 1, symbol: 'SOLUSDT' }), row({ stepsLive: 1, symbol: 'ADAUSDT' }),
    row({ zone: touching }), row(), row({ ready: false })];
  const { groups, counts } = boardBuckets(rows);
  assert.deepEqual(BUCKETS.map(([id]) => id), ['signal', 'near', 'trigger', 'waiting']);
  assert.deepEqual(counts, { signal: 1, near: 1, trigger: 2, waiting: 3 });
  assert.deepEqual(groups.trigger.map(r => r.symbol), ['ADAUSDT', 'SOLUSDT']);
  assert.equal(stageOf(groups.waiting[0]), 'zone');                       // En la zona va primero entre los que esperan
});

test('las luces de una fila con su nombre: contexto, zona con su distancia, pasos y señal', () => {
  assert.equal(zoneShort(row({ zone: touching })), 'tocando');
  assert.equal(zoneShort(row({ zone: { has: true, ok: false, near: true, distAtr: 0.4 } })), '0.4 ATR');
  assert.equal(zoneShort(row()), '2.3 ATR');
  assert.equal(zoneShort(row({ zone: { has: true, rel: 'out', left: true } })), 'salió');
  assert.equal(zoneShort(row({ zone: { has: true, rel: 'out', touch: true } })), 'en la zona');
  assert.equal(zoneShort(row({ zone: { has: true, ok: false, distAtr: null } })), 'sin zona');
  assert.equal(zoneShort(row({ zone: { has: false } })), '');
  assert.equal(zoneShort(row({ zone: { has: true, ok: false, distAtr: 12.4 } })), '12 ATR');
  assert.equal(zoneShort(row({ zone: { has: true, ok: false, distAtr: 8287.82 } })), '>99 ATR');   // Una zona fija de otra moneda
  const lights = rowLights(row({ stepsLive: 1, steps: [{ live: true, left: 3 }, { live: false, have: 0, need: 1 }] }));
  assert.equal(lights.context.state, 'on');
  assert.equal(lights.zone.state, 'off');
  assert.deepEqual(lights.steps.map(s => s.state), ['on', 'near']);       // El paso que se espera va claro
  assert.equal(lights.stepText, '1/2');
  assert.equal(rowLights(row({ context: { has: false } })).context.state, 'none');
  assert.equal(rowLights(row({ ready: false })).context.state, 'wait');           // Sin revisar: ni «no tiene» ni vacío
});

test('«cómo va» en una línea', () => {
  assert.equal(howText(row({ signal: true, t: Date.UTC(2026, 10, 29, 15, 45) })), 'Señal en la vela de las 10:45');
  assert.equal(howText(row({ near: true, stepsLive: 1, steps: [{ live: true, left: 4 }, { live: false }] })), 'Falta el paso 2 de 2 · le quedan 4 velas');
  assert.equal(howText(row({ stepsTotal: 3, stepsLive: 1, steps: [{ live: true, left: 1 }, { live: false }, { live: false }] })), 'Paso 1 de 3 · le queda 1 vela');
  assert.equal(howText(row({ context: { has: true, ok: false } })), 'Falta el contexto');
  assert.equal(howText(row()), 'Lejos de la zona: a 2.3 ATR');
  assert.equal(howText(row({ zone: { has: true, ok: false, near: true, distAtr: 0.4 } })), 'Cerca de la zona: a 0.4 ATR');
  assert.equal(howText(row({ zone: touching, steps: [{ live: false, have: 1, need: 2 }, { live: false }] })), 'Esperando el paso 1 (1 de 2 bloques juntos)');
  assert.equal(howText(row({ zone: touching })), 'Esperando el paso 1');
  assert.equal(howText(row({ unavailable: [{ why: 'flow' }] })), 'Hay bloques sin datos en vivo: no puede dar señal');
  assert.equal(howText(row({ unavailable: [{ why: 'loading' }] })), 'Leyendo los trades de sus bloques de order flow…');
  assert.equal(howText(row({ zone: { has: true, ok: false, distAtr: 203242 } })), 'Lejos de la zona: a más de 99 ATR');
  assert.equal(howText(row({ ready: false, waiting: 'velas de Bybit' })), 'Esperando velas de Bybit');
  assert.equal(howText(row({ ready: false, error: 'sin velas' })), 'Error: sin velas');
});

test('lo que se hizo con cada señal, con los textos del servidor escritos con tilde', () => {
  assert.equal(whyText('la senal llego tarde'), 'la señal llegó tarde');
  assert.equal(whyText('el precio se alejo mas de 0.5 ATR del cierre de la senal'), 'el precio se alejó más de 0.5 ATR del cierre de la señal');
  assert.equal(whyText('tope de 5 ordenes por dia'), 'tope de 5 órdenes por día');
  assert.equal(whyText('ya hay una posicion en esa moneda'), 'ya hay una posición en esa moneda');
  assert.equal(whyText('el order flow de la vela no habia llegado'), 'el order flow de la vela no había llegado');
  const of = (action) => signalAction({ actions: action ? [{ kind: 'auto', ...action }] : [] });
  assert.deepEqual(of(null), { kind: 'warned', pill: 'SOLO AVISÓ', tone: 'neutral', text: 'no tiene ticket', phone: false });
  const sent = of({ status: 'sent', quantity: 0.12, stop: 2398, target: 2499.4, order_id: 'x' });
  assert.equal(sent.kind, 'sent');
  assert.equal(sent.text, '0.12 a mercado · SL 2,398 · TP 2,499.4');
  assert.equal(of({ status: 'skipped', why: 'el ticket esta apagado' }).kind, 'warned');
  assert.equal(of({ status: 'skipped', why: 'la semiautomatica esta apagada' }).text, 'la semiautomática está apagada');
  assert.equal(of({ status: 'skipped', why: 'el ticket solo opera largos' }).kind, 'warned');
  const braked = of({ status: 'skipped', why: 'la senal llego tarde' });
  assert.deepEqual([braked.kind, braked.pill, braked.text], ['braked', 'FRENADA', 'la señal llegó tarde']);
  assert.equal(of({ status: 'unknown', why: '504: sin respuesta' }).pill, 'SIN CONFIRMAR');
  assert.equal(of({ status: 'failed', why: '400: cantidad' }).kind, 'failed');
  // Un error sin dueño (de un aviso, no de la orden) no cambia lo que se hizo; el aviso al celular se dice aparte
  assert.equal(signalAction({ actions: [{ status: 'error', why: 'KeyError' }] }).kind, 'warned');
  assert.equal(signalAction({ actions: [{ kind: 'mobile', status: 'pushed' }] }).phone, true);
  assert.equal(orderText({ quantity: 3 }), '3 a mercado');
  assert.equal(closeText(2984.35), '2,984.35');                            // Con sus decimales: ni de más ni de menos
  assert.equal(closeText(2.1834), '2.1834');
  assert.equal(closeText(0.00001234), '0.00001234');
  assert.equal(closeText(null), '—');
});

test('las señales de hoy, con el día de Colombia', () => {
  const signals = [
    { known_at: Date.UTC(2026, 10, 29, 15, 0), actions: [{ kind: 'auto', status: 'sent' }] },
    { known_at: Date.UTC(2026, 10, 29, 5, 30), actions: [] },                                      // 00:30 de hoy en Colombia
    { known_at: Date.UTC(2026, 10, 29, 4, 59), actions: [] },                                      // 23:59 de ayer
    { known_at: Date.UTC(2026, 10, 29, 12, 0), actions: [{ kind: 'auto', status: 'skipped', why: 'tope de 5 ordenes por dia' }] },
  ];
  const { list, counts } = signalsToday(signals, NOW);
  assert.equal(list.length, 3);
  assert.deepEqual(counts, { sent: 1, warned: 1, braked: 1, unknown: 0, failed: 0 });
});

test('los próximos cierres: cuándo se vuelve a evaluar cada marco armado', () => {
  const closes = nextCloses(['15m', '5m', '15m', '1h', '1D'], NOW);
  assert.deepEqual(closes.map(c => c.tf), ['5m', '15m', '1h']);           // Sin repetir, del más corto al más largo
  assert.equal(closes[0].at, Date.UTC(2026, 10, 29, 23, 10));
  assert.deepEqual(closes.map(c => c.inMin), [4, 9, 54]);
  near(closes[0].progress, 0.2);
  near(closes[1].progress, 0.4);
  near(closes[2].progress, 0.1);
});

test('los filtros: marco, moneda y solo lo cercano', () => {
  const rows = [row(), row({ tf: '5m', symbol: 'ETHUSDT', zone: touching }), row({ symbol: 'SOLUSDT', zone: { has: true, ok: false, near: true, distAtr: 0.3 } })];
  assert.equal(filterRows(rows, { tf: '5m' }).length, 1);
  assert.equal(filterRows(rows, { symbol: 'SOLUSDT' }).length, 1);
  assert.deepEqual(filterRows(rows, { near: true }).map(r => r.symbol), ['ETHUSDT', 'SOLUSDT']);   // De «cerca» hacia arriba
  assert.equal(filterRows(rows).length, 3);
});

test('las monedas de lo armado en palabras y el vigilante en su tarjeta', () => {
  assert.equal(coinsText('all', 21), 'todas las de la suite (21)');
  assert.equal(coinsText(['BTCUSDT']), 'BTC');
  assert.equal(coinsText(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']), 'BTC, ETH y SOL');
  assert.equal(coinsText(['A', 'B', 'C', 'D', 'E', 'F'].map(s => `${s}USDT`)), 'A, B, C y 3 más');
  const status = { watching: true, armed: 2, pairs: 7, other_process: false };
  const w = watcherText(status, { at: Date.UTC(2026, 10, 29, 23, 5, 4) }, nextCloses(['5m'], NOW), NOW, 5);
  assert.equal(w.value, 'vigilando');
  assert.equal(w.sub, '2 estrategias en 5 monedas');                        // Las monedas distintas, no los pares
  assert.equal(w.round, 'vuelta 18:05 · próxima 18:10');
  assert.equal(watcherText(status).sub, '2 estrategias en 7 monedas');
  assert.equal(watcherText({ ...status, armed: 0 }).value, 'nada armado');
  assert.equal(watcherText({ ...status, other_process: true }).value, 'otro proceso');
  assert.equal(watcherText(null).value, '—');
});

test('las tarjetas de las estrategias guardadas: lo armado, sus tickets y sus señales de 7 días', () => {
  const strategies = [
    { id: 'a', name: 'Rechazo VAL', symbol: 'BTCUSDT', tf: '15m', versions: [{ v: 1 }, { v: 2 }] },
    { id: 'b', name: 'Absorción', symbol: 'ETHUSDT', tf: '15m', versions: [{ v: 1 }] },
  ];
  const armed = [{ id: 'a-v2-15m', strategy: 'a', v: 2, tf: '15m', symbols: 'all' }];
  const tickets = [{ arm: 'a-v2-15m', symbol: 'BTCUSDT', on: true }, { arm: 'a-v2-15m', symbol: 'ETHUSDT', on: true }, { arm: 'a-v2-15m', symbol: 'SOLUSDT', on: false }];
  const signals = [
    { strategy: 'a', arm: 'a-v2-15m', known_at: NOW - 2 * MIN, symbol: 'ETHUSDT', side: 1 },
    { strategy: 'a', arm: 'a-v2-15m', known_at: NOW - 2 * DAY, symbol: 'BTCUSDT', side: -1 },
    { strategy: 'a', arm: 'a-v2-15m', known_at: NOW - 9 * DAY, symbol: 'BTCUSDT', side: -1 },   // Más de 7 días: no cuenta
  ];
  const cards = strategyCards(savedWithArmed(strategies, armed), armed, tickets, signals, NOW);
  const a = cards.find(c => c.item.id === 'a');
  const b = cards.find(c => c.item.id === 'b');
  assert.equal(a.arms.length, 1);
  assert.equal(a.ticketsOn, 2);
  assert.equal(a.ticketsOff, 1);
  assert.equal(a.signals7, 2);
  assert.equal(a.perDay.length, 7);
  assert.equal(a.perDay[6], 1);                                            // Hoy, al final
  assert.equal(a.lastSignal.symbol, 'ETHUSDT');
  assert.equal(a.lastWhen, 'hoy 18:04');
  assert.equal(whenText(NOW - DAY, NOW), 'ayer 18:06');
  assert.equal(whenText(NOW - 3 * DAY, NOW), '26 nov 18:06');
  assert.equal(b.arms.length, 0);
  assert.equal(b.signals7, 0);
  assert.equal(cards[0].item.id, 'b');                                     // Las que no tienen nada armado, primero
});

test('lo que va a pasar al armar', () => {
  const plain = armPlan({ v: 2, tf: '15m', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], now: NOW });
  assert.equal(plain[0].text, 'El servidor evaluará la versión 2 en 15m, en BTC, ETH y SOL, desde la vela que cierra a las 18:15. Lo de antes no cuenta.');
  assert.match(plain[plain.length - 1].text, /Sin ticket, las señales solo avisan/);
  const withTicket = armPlan({ v: 2, tf: '15m', symbols: 'all', suiteCount: 21, ticket: { sides: 'short' }, now: NOW });
  const line = withTicket.find(l => l.account);
  assert.match(line.text, /un ticket en cada una de sus 21 monedas/);
  assert.match(line.text, /una señal de corto que pase los frenos/);
  assert.match(withTicket[withTicket.length - 1].text, /La semiautomática está apagada/);
  const replaced = armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT'], replaced: { v: 2, tf: '15m', tickets: 2 }, keep: 0, tickets: 0, now: NOW });
  assert.ok(replaced.some(l => l.text === 'Se desarma lo armado antes (versión 2 en 15m) y se quitan sus 2 tickets.'));
  const kept = armPlan({ v: 2, tf: '15m', symbols: ['BTCUSDT'], keep: 1, tickets: 1, now: NOW });
  assert.match(kept[kept.length - 1].text, /Su ticket se conserva/);
  // La automática (02/12): con la salida de la versión, solo en una cuenta Demo sin el permiso de Real, y las monedas con
  // ticket siguen con él
  const auto = armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], keep: 2, tickets: 2, automatic: 'arriesga 10 USDT · objetivo 2R', now: NOW });
  const autoLine = auto.find(l => l.account);
  assert.match(autoLine.text, /^En automática, cada señal que pase los frenos envía sola una orden a mercado con la salida de la versión 3 \(arriesga 10 USDT · objetivo 2R\), en cualquiera de sus 3 monedas, a$/);
  assert.ok(auto.some(l => /^Solo con una cuenta Demo de Bybit \(o paper de Alpaca\): con la cuenta Real activa, las señales solo avisan, salvo que permitas Real en el tablero\.$/.test(l.text)));
  // Con el permiso de Real, a la cuenta activa; sin él y con la Real activa, lo dice
  const autoReal = armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT'], automatic: 'x', real: true, now: NOW });
  assert.ok(autoReal.some(l => /^Real permitido en el tablero: las órdenes van a la cuenta activa del bot, sea Demo o Real\.$/.test(l.text)));
  const onReal = armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT'], automatic: 'x', account: { known: true, real: true }, now: NOW });
  assert.ok(onReal.some(l => /Hoy la cuenta activa es Real: sus señales solo avisarán\./.test(l.text)));
  assert.ok(auto.some(l => l.text === 'Las 2 monedas con ticket siguen con su ticket.'));
  assert.match(auto[auto.length - 1].text, /El interruptor general \(la semiautomática\) está apagado/);
  assert.ok(!auto.some(l => /Sin ticket, las señales solo avisan/.test(l.text)));
  const autoOn = armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT'], automatic: 'x', autoOn: true, now: NOW });
  assert.ok(!autoOn.some(l => /apagado/.test(l.text)) && !autoOn.some(l => /monedas con ticket/.test(l.text)));
  // Con un ticket en todas sus monedas, manda el ticket: no se habla de la automática. El ticket también va solo en Demo
  // sin el permiso de Real (02/12)
  const both = armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT'], ticket: { sides: 'both' }, automatic: 'x', now: NOW });
  assert.ok(!both.some(l => /En automática/.test(l.text)) && both.some(l => /Con el ticket/.test(l.text)));
  assert.ok(both.some(l => /^Solo con una cuenta Demo de Bybit/.test(l.text)));
  assert.ok(armPlan({ v: 3, tf: '1h', symbols: ['BTCUSDT'], ticket: { sides: 'both' }, real: true, now: NOW }).some(l => /^Real permitido/.test(l.text)));
});

test('lo que se hizo con una señal de la automática, y los frenos que son la regla (02/12)', () => {
  const of = (action) => signalAction({ actions: [{ kind: 'auto', ...action }] });
  assert.equal(of({ status: 'sent', via: 'auto', quantity: 3, stop: 96, target: 112 }).text, '3 a mercado · SL 96 · TP 112 · automática');
  assert.equal(of({ status: 'sent', via: 'ticket', quantity: 3 }).text, '3 a mercado');
  // La cantidad con 6 cifras significativas: la anotada trae todos los decimales de la cuenta
  assert.equal(orderText({ quantity: 0.04658281759499622, stop: 59507.97142857143 }), '0.0465828 a mercado · SL 59,507.97142857');
  assert.equal(orderText({ quantity: 59.334805966708565 }), '59.3348 a mercado');
  // Sin el permiso de Real (02/12): los textos del servidor, con sus tildes, y es la regla, no un freno
  const demo = of({ status: 'skipped', via: 'auto', why: 'la cuenta activa del bot es Real y la central solo opera en Demo: Real se permite en el tablero' });
  assert.deepEqual([demo.kind, demo.pill, demo.text],
    ['warned', 'SOLO AVISÓ', 'la cuenta activa del bot es Real y la central solo opera en Demo: Real se permite en el tablero']);
  const ticketReal = of({ status: 'skipped', via: 'ticket', why: 'el bot no dice cual es su cuenta activa: la central solo opera en Demo' });
  assert.deepEqual([ticketReal.kind, ticketReal.text], ['warned', 'el bot no dice cuál es su cuenta activa: la central solo opera en Demo']);
  assert.equal(of({ status: 'skipped', why: 'la cuenta activa de Alpaca es live y la central solo opera en paper: live se permite en el tablero' }).kind, 'warned');
  assert.equal(of({ status: 'skipped', why: 'ya hay una posicion en esa moneda' }).kind, 'braked');   // Un freno sigue siendo un freno
  const pair = of({ status: 'skipped', why: 'senal de largo y de corto en la misma vela: no abrio ninguna' });
  assert.deepEqual([pair.kind, pair.pill, pair.text], ['warned', 'SOLO AVISÓ', 'señal de largo y de corto en la misma vela: no abrió ninguna']);
  assert.equal(whyText('la version armada ya no esta guardada: sin su salida'), 'la versión armada ya no está guardada: sin su salida');
  assert.equal(whyText('el bot no dice cual es la cuenta activa de Alpaca: la central solo opera en paper'),
    'el bot no dice cuál es la cuenta activa de Alpaca: la central solo opera en paper');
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
