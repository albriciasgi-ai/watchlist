// El reloj de las acciones en palabras (stockClock.js, 30/11/2026, fase 2).
// Uso, desde 12.AltagraciaTradingSuite\web:  node tests/stockclock.test.mjs
import assert from 'node:assert/strict';
import { clockLabel, duration, marketText, nyTime } from '../src/stockClock.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const ms = (iso) => Date.parse(iso);

test('la hora de Nueva York, en invierno y en verano', () => {
  assert.equal(nyTime(ms('2026-11-24T15:10:30Z'), -300), '10:10');
  assert.equal(nyTime(ms('2026-07-15T13:30:00Z'), -240), '09:30');
});

test('duraciones', () => {
  assert.equal(duration(23 * 60000), '23 min');
  assert.equal(duration((5 * 60 + 49) * 60000), '5 h 49 min');
  assert.equal(duration(2 * 3600000), '2 h');
  assert.equal(duration(-5), '0 min');
});

test('el mercado en palabras: abierta, medio día, antes de abrir, mañana y el lunes', () => {
  const clock = ms('2026-11-24T15:10:30Z');
  assert.equal(marketText({ state: 'open', close: ms('2026-11-24T21:00:00Z'), half: false }, clock, -300),
    'abierta · cierra en 5 h 50 min');
  assert.equal(marketText({ state: 'open', close: ms('2026-11-27T18:00:00Z'), half: true }, ms('2026-11-27T15:00:00Z'), -300),
    'abierta · cierra a las 13:00 (medio día)');
  assert.equal(marketText({ state: 'pre', open: ms('2026-11-24T14:30:00Z') }, ms('2026-11-24T13:00:00Z'), -300),
    'antes de abrir · abre a las 09:30');
  assert.equal(marketText({ state: 'closed', open: ms('2026-11-25T14:30:00Z') }, ms('2026-11-24T21:30:00Z'), -300),
    'cerrada · abre mañana 09:30');
  assert.equal(marketText({ state: 'closed', open: ms('2026-11-30T14:30:00Z') }, ms('2026-11-28T15:00:00Z'), -300),
    'cerrada · abre el lunes 09:30');
  assert.equal(marketText({ state: 'closed', open: null }, 0, -300), 'cerrada');
});

test('con el vivo encendido (lag 0) dice «En vivo» (fase 7)', () => {
  const info = { clock: ms('2026-11-24T15:10:30Z'), lag_ms: 0, ny_offset_min: -300,
    market: { state: 'open', close: ms('2026-11-24T21:00:00Z'), half: false } };
  const a = clockLabel(info, 1000, 1000);
  assert.ok(a.text.startsWith('En vivo · 10:10 NY'), a.text);
});

test('la etiqueta avanza con el reloj del PC entre lecturas', () => {
  const info = { clock: ms('2026-11-24T15:10:30Z'), lag_ms: 17.5 * 60000, ny_offset_min: -300,
    market: { state: 'open', close: ms('2026-11-24T21:00:00Z'), half: false } };
  const a = clockLabel(info, 1000, 1000);
  assert.equal(a.text, 'Diferido 17.5 min · 10:10 NY · abierta · cierra en 5 h 50 min');
  const b = clockLabel(info, 1000, 1000 + 120000);
  assert.equal(b.clock, info.clock + 120000);
  assert.ok(b.text.includes('10:12 NY') && b.text.includes('cierra en 5 h 48 min'));
  assert.equal(clockLabel(null, 0).text, 'Diferido · sin reloj');
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    console.log(`PASA  ${name}`);
  } catch (e) {
    failed++;
    console.log(`FALLA ${name}\n      ${e.message}`);
  }
}
console.log(`\n${tests.length - failed} de ${tests.length} pasan`);
process.exit(failed ? 1 : 0);
