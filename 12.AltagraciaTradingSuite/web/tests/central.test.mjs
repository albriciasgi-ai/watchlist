// Los textos y las cuentas de la central de estrategias en vivo (src/central.js). Uso: node tests/central.test.mjs
import assert from 'node:assert/strict';
import {
  actionText, armedOf, armedText, closedCandles, contextLight, freshSignals, groupRows, parseSymbols, rowSummary, savedWithArmed, semaphoreCells, sortRows, ticketFromExit, ticketOf,
  ticketText, triggerLight, unavailableText, zoneLight
} from '../src/central.js';
import { coinGroups, toggleCoin } from '../src/central.js';
import { stepPart, semaphoreCells as cells_, triggerLight as trigger_ } from '../src/central.js';
import { automaticOf, exitTicket } from '../src/central.js';
import { accountRule, accountShort, botGap, botGaps, chosenGaps, gapsText, realLink } from '../src/central.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const M15 = 900000;

test('a la cocina van solo las velas cerradas: la que está en curso no', () => {
  const candles = [0, 1, 2, 3].map(i => ({ timestamp: i * M15 }));
  assert.equal(closedCandles(candles, '15m', 3 * M15 + 5000).length, 3);
  assert.equal(closedCandles(candles, '15m', 4 * M15), candles);          // Todas cerradas: la misma lista, sin copiar
  assert.deepEqual(closedCandles(candles, '1D', 0), []);                  // Un marco que la cocina no tiene
  assert.deepEqual(closedCandles(null, '15m'), []);
});

test('una lista de monedas escrita a mano', () => {
  assert.deepEqual(parseSymbols('btc, ETHUSDT sol;btc'), { symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], bad: [] });
  assert.deepEqual(parseSymbols('btc, x/y').bad, ['X/Y']);
  assert.deepEqual(parseSymbols(''), { symbols: [], bad: [] });
});

test('lo armado se dice en una línea', () => {
  const armed = [{ id: 'a-v2-15m', strategy: 'a', v: 2, tf: '15m', symbols: 'all' }, { id: 'b-v1-1h', strategy: 'b', v: 1, tf: '1h', symbols: ['BTCUSDT', 'ETHUSDT'] }];
  assert.equal(armedOf(armed, 'a').length, 1);
  assert.equal(armedText(armed[0]), 'versión 2 · 15m · todas las monedas de la suite');
  assert.equal(armedText(armed[1]), 'versión 1 · 1h · BTCUSDT, ETHUSDT');
  assert.match(armedText({ v: 1, tf: '4h', symbols: ['A', 'B', 'C', 'D', 'E', 'F'] }), /A, B, C y 3 más/);
});

const row = (more) => ({ side: 1, context: { has: true, ok: true, bars: 4 }, zone: { has: true, ok: false, touch: false, near: false, distAtr: 2.3 },
  steps: [{ step: 0, live: false, left: null }, { step: 1, live: false, left: null }], stepsLive: 0, stepsTotal: 2, near: false, signal: false, rank: 1, ...more });

test('los semáforos van por etapas: contexto, zona (lejos, cerca, tocando) y gatillo (paso k de n y su plazo)', () => {
  assert.deepEqual(contextLight(row()), { light: 'on', text: 'se cumple hace 4 velas' });
  assert.equal(contextLight(row({ context: { has: true, ok: false, bars: 0 } })).light, 'off');
  assert.equal(contextLight(row({ context: { has: false } })).light, 'none');
  assert.deepEqual(zoneLight(row()), { light: 'off', text: 'lejos · a 2.3 ATR' });
  assert.deepEqual(zoneLight(row({ zone: { has: true, ok: true, touch: false, near: true, distAtr: 0.3 } })), { light: 'on', text: 'cerca · a 0.3 ATR' });
  // La capa pide tocarla y solo está cerca: a medias
  assert.equal(zoneLight(row({ zone: { has: true, ok: false, touch: false, near: true, distAtr: 0.3 } })).light, 'near');
  assert.deepEqual(zoneLight(row({ zone: { has: true, ok: true, touch: true, near: true, distAtr: 0 } })), { light: 'on', text: 'tocando la zona' });
  assert.equal(zoneLight(row({ zone: { has: true, ok: false, touch: false, near: false, distAtr: null } })).text, 'lejos · sin zona vigente');
  assert.deepEqual(triggerLight(row()), { light: 'off', text: 'paso 0 de 2' });
  const mid = row({ stepsLive: 1, near: true, steps: [{ step: 0, live: true, left: 3 }, { step: 1, live: false, left: null }] });
  assert.deepEqual(triggerLight(mid), { light: 'near', text: 'paso 1 de 2 · le quedan 3 velas · a punto' });
  assert.match(triggerLight({ ...mid, steps: [{ live: true, left: 1 }] }).text, /le queda 1 vela/);
  assert.deepEqual(triggerLight(row({ signal: true, side: -1 })), { light: 'on', text: 'señal de corto' });
  assert.equal(triggerLight(row({ stepsTotal: 0 })).light, 'none');
});

test('lo más avanzado va primero y los lados de una moneda van juntos', () => {
  const rows = [
    { arm: 'a', symbol: 'ETHUSDT', name: 'A', side: 1, rank: 1 }, { arm: 'a', symbol: 'BTCUSDT', name: 'A', side: -1, rank: 11 },
    { arm: 'a', symbol: 'BTCUSDT', name: 'A', side: 1, rank: 0 }, { arm: 'b', symbol: 'SOLUSDT', name: 'B', side: 1, rank: 1010 }
  ];
  assert.deepEqual(sortRows(rows).map(r => r.rank), [1010, 11, 1, 0]);
  const groups = groupRows(rows);
  assert.deepEqual(groups.map(g => g.key), ['b|SOLUSDT', 'a|BTCUSDT', 'a|ETHUSDT']);
  assert.deepEqual(groups[1].rows.map(r => r.side), [-1, 1]);
});

test('lo que no cuenta en vivo se dice', () => {
  assert.equal(unavailableText(row()), '');
  assert.match(unavailableText(row({ unavailable: [{ why: 'page' }] })), /1 bloque lee una serie del gráfico que el servidor no pudo armar: no cuenta\./);
  assert.match(unavailableText(row({ unavailable: [{ why: 'page' }, { why: 'none' }, { why: 'loading' }] })), /2 bloques de order flow sin datos: no cuentan\./);
});

test('lo que se hizo con una señal', () => {
  assert.equal(actionText({ actions: [] }), 'solo se registró');
  assert.equal(actionText({ actions: [{ kind: 'mobile', status: 'pushed' }] }), 'solo se registró');
  assert.equal(actionText({ actions: [{ kind: 'auto', status: 'sent', order_id: 'o1' }] }), 'orden enviada al bot (o1)');
  assert.match(actionText({ actions: [{ kind: 'auto', status: 'skipped', why: 'la senal llego tarde' }] }), /solo avisó: la senal llego tarde/);
  assert.match(actionText({ actions: [{ kind: 'auto', status: 'unknown', why: '504' }] }), /revisa Bybit antes de reintentar/);
  assert.match(actionText({ actions: [{ kind: 'auto', status: 'failed', why: '403: bloqueado' }] }), /el bot no la aceptó: 403/);
});

test('los avisos: la primera lectura no avisa nada y después solo lo nuevo, en orden', () => {
  const log = [{ key: 'c', detected_at: 30 }, { key: 'b', detected_at: 20 }, { key: 'a', detected_at: 10 }];   // Las más nuevas primero
  const first = freshSignals(log, null);
  assert.deepEqual(first, { fresh: [], lastSeen: 30 });
  assert.deepEqual(freshSignals(log, 30).fresh, []);
  const next = freshSignals([{ key: 'e', detected_at: 50 }, { key: 'd', detected_at: 40 }, ...log], 30);
  assert.deepEqual(next.fresh.map(s => s.key), ['d', 'e']);
  assert.equal(next.lastSeen, 50);
  assert.deepEqual(freshSignals([], null), { fresh: [], lastSeen: 0 });
});

test('el ticket parte de la salida de la estrategia y se lee en una línea', () => {
  assert.deepEqual(ticketFromExit(null), { sides: 'both', sizeMode: 'risk', amount: 10, stop: 'atr', atr: 1.5, buf: 0.1, rr: 2 });
  const ticket = ticketFromExit({ stop: 'zone', atr: 2, buf: 0, rr: 3, sizeMode: 'fixed', amount: 500 });
  assert.deepEqual(ticket, { sides: 'both', sizeMode: 'fixed', amount: 500, stop: 'zone', atr: 2, buf: 0, rr: 3 });
  assert.equal(ticketText(ticket), 'largos y cortos · 500 USDT de posición · stop en el borde lejano de la zona (0 ATR de aire) · objetivo 3R');
  assert.equal(ticketText({ ...ticketFromExit(null), sides: 'short' }), 'solo cortos · arriesga 10 USDT · stop a 1.5 ATR de la entrada · objetivo 2R');
  const tickets = [{ arm: 'a', symbol: 'BTCUSDT', on: true }];
  assert.equal(ticketOf(tickets, 'a', 'BTCUSDT').on, true);
  assert.equal(ticketOf(tickets, 'a', 'ETHUSDT'), null);
});

test('una estrategia guardada sin armar se ve aparte, con lo que tiene armado, y va primero', () => {
  const version = (v) => ({ v, at: v, doc: {} });
  const strategies = [
    { id: 'a', name: 'Zeta', symbol: 'BTCUSDT', tf: '15m', versions: [version(1), version(2)] },
    { id: 'b', name: 'Alfa', symbol: 'ETHUSDT', tf: '1h', versions: [version(1)] },
    { id: 'c', name: 'Beta', symbol: 'SOLUSDT', tf: '4h', versions: [version(3)] },
    { id: 'roto', name: 'Sin versiones', symbol: 'XRPUSDT', tf: '1h', versions: [] }
  ];
  const armed = [{ id: 'b-v1-1h', strategy: 'b', v: 1, tf: '1h', symbols: ['ETHUSDT'] }];
  const out = savedWithArmed(strategies, armed);
  assert.deepEqual(out.map(entry => [entry.item.id, entry.last, entry.armed.length]), [['c', 3, 0], ['a', 2, 0], ['b', 1, 1]]);
  assert.deepEqual(savedWithArmed(null, null), []);
  // El ticket también admite el stop en el swing anterior
  assert.match(ticketText({ ...ticketFromExit({ stop: 'swing', buf: 0.2 }) }), /stop en el swing anterior \(0\.2 ATR de aire\)/);
});

test('el semáforo de cuadros: la señal arriba y un cuadro por capa, lleno, claro o vacío', () => {
  const base = { ready: true, side: -1, context: { has: true, ok: true, bars: 11 }, zone: { has: true, ok: false, touch: false, near: false, distAtr: 1.15 },
    steps: [{ live: false, left: null }], stepsLive: 0, stepsTotal: 1, near: false, signal: false };
  // El caso de la pantalla del usuario: contexto cumplido, zona lejos y el gatillo sin empezar
  assert.deepEqual(semaphoreCells(base).map(c => [c.tone, c.state]), [['signal', 'off'], ['context', 'on'], ['zone', 'off'], ['step', 'off']]);
  assert.equal(rowSummary(base), 'contexto: se cumple hace 11 velas · zona: lejos · a 1.15 ATR · gatillo: paso 0 de 1');
  // Dos pasos: el primero cumplido y a tiempo va lleno, y el que se espera, claro; la señal, «a punto»
  const mid = { ...base, steps: [{ live: true, left: 4 }, { live: false, left: null }], stepsLive: 1, stepsTotal: 2, near: true,
    zone: { has: true, ok: false, touch: false, near: true, distAtr: 0.3 } };
  const cells = semaphoreCells(mid);
  assert.deepEqual(cells.map(c => [c.tone, c.state]), [['signal', 'near'], ['context', 'on'], ['zone', 'near'], ['step', 'on'], ['step', 'near']]);
  assert.match(cells[3].text, /Paso 1 de 2: cumplido · al siguiente le quedan 4 velas/);
  assert.equal(cells[4].text, 'Paso 2 de 2: se espera');
  // Con señal: el triángulo lleno; sin contexto ni zona, esos cuadros no van
  const hit = { ...base, context: { has: false }, zone: { has: false }, steps: [{ live: true, left: null }], stepsLive: 1, signal: true };
  assert.deepEqual(semaphoreCells(hit).map(c => [c.tone, c.state, c.shape || 'square']), [['signal', 'on', 'triangle'], ['step', 'on', 'square']]);
  assert.equal(semaphoreCells(hit)[0].text, 'Señal de corto');
  assert.deepEqual(semaphoreCells({ ready: false }), []);
  assert.equal(rowSummary({ ready: false }), '');
});

test('las monedas para armar: las de la suite y las del scanner que no están en ella, cada una una vez', () => {
  const groups = coinGroups(['BTCUSDT', 'ETHUSDT'], [
    { id: 'enjuego', name: 'En juego', symbols: ['ETHUSDT', 'PIEVERSEUSDT', 'HUSDT', 'ACEUSDT'] },   // ETH ya está en la suite; H no es válida
    { id: 'tendencia', name: 'Tendencia con fuerza', symbols: ['ACEUSDT'] },                          // Ya salió en la lista anterior
    { id: 'rapidos', name: 'Rápidos', symbols: null }                                                 // El scanner no respondió
  ], ['BTCUSDT', 'VIEJAUSDT']);
  assert.deepEqual(groups.map(group => [group.id, group.symbols]), [
    ['suite', ['BTCUSDT', 'ETHUSDT']], ['enjuego', ['PIEVERSEUSDT', 'ACEUSDT']], ['tendencia', []], ['rapidos', []], ['otras', ['VIEJAUSDT']]]);
  assert.match(groups[1].note, /no se graban/);
  assert.equal(groups[2].note, 'ninguna fuera de la suite ahora');
  assert.equal(groups[3].note, 'el scanner no respondió');
  assert.equal(coinGroups(['BTCUSDT'], [], ['BTCUSDT']).length, 1);          // Sin «Otras elegidas» si todo está en los grupos
  assert.deepEqual(toggleCoin(['BTCUSDT'], 'ETHUSDT'), ['BTCUSDT', 'ETHUSDT']);
  assert.deepEqual(toggleCoin(['BTCUSDT', 'ETHUSDT'], 'BTCUSDT'), ['ETHUSDT']);
  assert.deepEqual(toggleCoin(['BTCUSDT'], 'ETHUSDT', 1), ['BTCUSDT']);      // Con el tope lleno no entra otra
});

test('el semáforo de una zona que pide salir de ella: lleno al salir, claro mientras sigue dentro', () => {
  const zone = (more) => zoneLight({ zone: { has: true, rel: 'out', ok: false, touch: false, near: false, left: false, distAtr: 1.2, ...more } });
  assert.deepEqual(zone({ left: true, ok: true }), { light: 'on', text: 'salió de la zona' });
  assert.deepEqual(zone({ touch: true }), { light: 'near', text: 'en la zona: falta que salga' });
  assert.deepEqual(zone({}), { light: 'off', text: 'fuera, sin haber estado · a 1.2 ATR' });
});

test('un paso a medias se ve: cuántos de sus bloques están juntos', () => {
  assert.equal(stepPart({ live: false, have: 1, need: 3, of: 4 }), '1 de 3 bloques juntos');
  assert.equal(stepPart({ live: false, have: 0, need: 3, of: 4 }), '');
  assert.match(stepPart({ live: false, have: 3, need: 1, of: 4 }), /ya están juntos: falta lo anterior/);   // Nunca «3 de 1»
  assert.equal(stepPart({ live: true, have: 3, need: 3, of: 4 }), '');
  assert.equal(stepPart({ live: false }), '');                                   // Un servidor de antes no lo dice
  const row = { ready: true, side: -1, signal: false, near: false, stepsTotal: 1, stepsLive: 0, context: { has: false }, zone: { has: false },
    steps: [{ step: 0, done: false, live: false, left: null, have: 2, need: 3, of: 4 }] };
  assert.deepEqual(trigger_(row), { light: 'near', text: 'paso 0 de 1 · el paso 1 lleva 2 de 3 bloques juntos' });
  const step = cells_(row).find(cell => cell.key === 'step0');
  assert.deepEqual([step.state, step.text], ['near', 'Paso 1 de 1: sin cumplir · 2 de 3 bloques juntos']);
  row.steps[0].have = 0;
  assert.equal(cells_(row).find(cell => cell.key === 'step0').state, 'off');
});

test('la automática (02/12): la de una estrategia armada, su salida en palabras y lo que se hizo con la señal', () => {
  const list = [{ arm: 'a-v1-1h', on: true }, { arm: 'b-v2-5m', on: false }];
  assert.deepEqual(automaticOf(list, 'a-v1-1h'), list[0]);
  assert.equal(automaticOf(list, 'b-v2-5m'), null);                        // Apagada es como si no estuviera
  assert.equal(automaticOf(null, 'a-v1-1h'), null);
  // La salida de la versión, con los lados de la estrategia: T08 (stop en el swing con 0.2 ATR de aire, 2R)
  const exit = { stop: 'swing', atr: 1.5, buf: 0.2, rr: 2, sizeMode: 'risk', amount: 10, maxAtr: 5 };
  assert.equal(ticketText(exitTicket(exit, 'both')), 'largos y cortos · arriesga 10 USDT · stop en el swing anterior (0.2 ATR de aire) · objetivo 2R');
  assert.equal(exitTicket({ ...exit, sizeMode: 'fixed', amount: 500 }, 'short').sides, 'short');
  assert.match(ticketText(exitTicket({ sizeMode: 'fixed', amount: 500 }, 'short')), /^solo cortos · 500 USDT de posición · stop a 1.5 ATR/);
  assert.equal(exitTicket(null, 'raro').sides, 'both');                     // Sin salida: la de fábrica
  assert.equal(actionText({ actions: [{ kind: 'auto', status: 'sent', via: 'auto', order_id: 'o1' }] }), 'orden enviada al bot por la automática (o1)');
  assert.equal(actionText({ actions: [{ kind: 'auto', status: 'sent', via: 'ticket', order_id: 'o1' }] }), 'orden enviada al bot (o1)');
});

test('Demo o Real (02/12): la regla de la cuenta y el enlace de la tarjeta de la semiautomática', () => {
  assert.match(accountRule(false), /^Solo con una cuenta Demo de Bybit \(o paper de Alpaca\)/);
  assert.ok(!/Hoy la cuenta activa/.test(accountRule(false, { known: true, real: false })));
  assert.match(accountRule(false, { known: true, real: true }), /Hoy la cuenta activa es Real: sus señales solo avisarán\.$/);
  assert.equal(accountRule(true, { known: true, real: true }), 'Real permitido en el tablero: las órdenes van a la cuenta activa del bot, sea Demo o Real.');
  assert.match(accountShort(false), /^Solo con una cuenta Demo/);
  assert.match(accountShort(true), /Demo o Real/);
  const demo = { known: true, real: false, label: 'DEMO' };
  const realAcc = { known: true, real: true, label: 'REAL' };
  assert.deepEqual([realLink(false, demo).text, realLink(false, demo).tone], ['solo Demo', '']);
  assert.deepEqual([realLink(false, realAcc).text, realLink(false, realAcc).tone], ['cuenta Real: solo avisa', 'warn']);
  assert.deepEqual([realLink(true, demo).text, realLink(true, demo).tone], ['Real permitido', 'warn']);
  assert.match(realLink(true, demo).title, /\(ahora, Demo\)/);
  assert.deepEqual([realLink(true, realAcc).text, realLink(true, realAcc).tone], ['operando en Real', 'down']);
  assert.equal(realLink(false, null).text, 'solo Demo');                       // Sin saber la cuenta
  assert.match(realLink(true, { known: true, real: false, label: 'TESTNET' }).title, /\(ahora, Testnet\)/);
});

test('las monedas del bot (02/12): las que no opera, con ticket o en automática', () => {
  const coins = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'];
  const directions = { BTCUSDT: 'BOTH', ETHUSDT: 'DISABLED', SOLUSDT: 'LONG', XRPUSDT: 'SHORT' };
  assert.equal(botGap('BTCUSDT', 'both', coins, directions), null);
  assert.deepEqual(botGap('ANIMEUSDT', 'both', coins, directions), { symbol: 'ANIMEUSDT', why: 'missing', dir: 'DISABLED' });
  assert.equal(botGap('ETHUSDT', 'long', coins, directions).why, 'off');
  assert.equal(botGap('SOLUSDT', 'long', coins, directions), null);           // Solo largos alcanza para un ticket de largos
  assert.equal(botGap('SOLUSDT', 'both', coins, directions).why, 'side');
  assert.equal(botGap('XRPUSDT', 'short', coins, directions), null);
  assert.equal(botGap('AAPL', 'both', coins, directions), null);              // Una acción no usa la configuración del bot
  assert.equal(botGap('ANIMEUSDT', 'both', null, directions), null);          // Sin leer el bot, nada que decir
  const tickets = [{ arm: 'a', symbol: 'ANIMEUSDT', on: true, sides: 'both' }, { arm: 'a', symbol: 'ETHUSDT', on: false, sides: 'both' },
    { arm: 'b', symbol: 'SOLUSDT', on: true, sides: 'long' }];
  const automatic = [{ arm: 'c', on: true }];
  const pairs = [{ arm: 'a', symbol: 'ANIMEUSDT' }, { arm: 'a', symbol: 'ETHUSDT' }, { arm: 'a', symbol: 'BARDUSDT' }, { arm: 'b', symbol: 'SOLUSDT' },
    { arm: 'c', symbol: 'ETHUSDT' }, { arm: 'c', symbol: 'BTCUSDT' }, { arm: 'c', symbol: 'AAPL' }, { arm: 'c', symbol: 'ETHUSDT' }];
  // ANIME: ticket listo sin configurar. ETH: su ticket de «a» está apagado (no envía), pero «c» está en automática y ETH está
  // desactivada. BARD: «a» sin ticket ni automática, solo avisa. SOL: ticket de largos y solo largos en el bot. BTC: bien
  assert.deepEqual(botGaps(pairs, tickets, automatic, coins, directions).map(g => [g.symbol, g.why]), [['ANIMEUSDT', 'missing'], ['ETHUSDT', 'off']]);
  assert.deepEqual(botGaps(pairs, tickets, automatic, null, directions), []);
  assert.deepEqual(chosenGaps(['XRPUSDT', 'BTCUSDT', 'NEWUSDT', 'NEWUSDT', 'MSFT'], 'both', coins, directions).map(g => [g.symbol, g.why]),
    [['NEWUSDT', 'missing'], ['XRPUSDT', 'side']]);
  assert.equal(gapsText([{ symbol: 'ANIMEUSDT', why: 'missing' }, { symbol: 'ETHUSDT', why: 'off' }, { symbol: 'SOLUSDT', why: 'side', dir: 'LONG' }]),
    'ANIME (sin configurar), ETH (desactivada), SOL (solo largos)');
  const many = Array.from({ length: 8 }, (_, i) => ({ symbol: `C${i}USDT`, why: 'missing' }));
  assert.match(gapsText(many), /C5 \(sin configurar\) y 2 más$/);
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
