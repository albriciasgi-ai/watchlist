// Ajustes del VWAP (02/12/2026): lo elegido en el modal se guarda por moneda, vale para los cinco marcos y al recargar,
// y el de fábrica es el rolling. Antes todo volvía al de sesión.
// Uso: node tests/vwapsettings.test.mjs
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./resolver.mjs', import.meta.url);
console.log = () => {};
console.warn = () => {};
console.error = () => {};

const data = new Map();
globalThis.localStorage = {
  getItem: (key) => (data.has(key) ? data.get(key) : null),
  setItem: (key, value) => data.set(key, String(value)),
  removeItem: (key) => data.delete(key)
};
const target = new EventTarget();
globalThis.window = {
  addEventListener: (...args) => target.addEventListener(...args),
  removeEventListener: (...args) => target.removeEventListener(...args),
  dispatchEvent: (event) => target.dispatchEvent(event)
};
globalThis.fetch = async () => ({ json: async () => ({ success: false }) });

const { default: VWAP, loadVWAPSettings, saveVWAPForAll } = await import('../src/components/indicators/VWAPIndicator.js');

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('sin nada guardado, el VWAP es rolling de 200 velas', () => {
  data.clear();
  const vwap = new VWAP('BTCUSDT', '15m', 7, { backtestingMode: true });
  assert.equal(vwap.vwapType, 'rolling');
  assert.equal(vwap.rollingPeriod, 200);
  vwap.dispose();
});

test('«aplicar a todas las monedas» vale en las que no tenían nada y en las que ya tenían lo suyo', () => {
  data.clear();
  const btc = new VWAP('BTCUSDT', '15m', 7, { backtestingMode: true });
  btc.applyConfig({ vwapType: 'rolling', rollingPeriod: 20 });
  const sol = new VWAP('SOLUSDT', '1h', 7, { backtestingMode: true });
  saveVWAPForAll({ vwapType: 'rolling', rollingPeriod: 150, minSessionCandles: 9 });
  assert.equal(btc.rollingPeriod, 150, 'llega al gráfico abierto de otra moneda');
  assert.equal(sol.rollingPeriod, 150);
  btc.dispose();
  sol.dispose();
  assert.equal(loadVWAPSettings('BTCUSDT', '15m').rollingPeriod, 150, 'gana sobre lo que BTC tenía de antes');
  assert.equal(loadVWAPSettings('ETHUSDT', '15m').rollingPeriod, 150, 'una moneda sin nada guardado');
  assert.equal(loadVWAPSettings('ETHUSDT', '15m').minSessionCandles, undefined, 'lo calibrado por marco no es de todas');
  const eth = new VWAP('ETHUSDT', '15m', 7, { backtestingMode: true });
  eth.applyConfig({ rollingPeriod: 50 });
  eth.dispose();
  assert.equal(loadVWAPSettings('ETHUSDT', '4h').rollingPeriod, 50, 'lo cambiado después en una moneda gana');
  assert.equal(loadVWAPSettings('BTCUSDT', '4h').rollingPeriod, 150);
});

test('lo elegido en el modal sigue al crear otra vez el gráfico (recargar, otro marco)', () => {
  data.clear();
  const first = new VWAP('BTCUSDT', '15m', 7, { backtestingMode: true });
  first.applyConfig({ vwapType: 'session', resetHour: 3, rollingPeriod: 50 });
  first.dispose();
  const again = new VWAP('BTCUSDT', '1h', 7, { backtestingMode: true });
  assert.equal(again.vwapType, 'session');
  assert.equal(again.resetHour, 3);
  assert.equal(again.rollingPeriod, 50);
  again.dispose();
  const other = new VWAP('ETHUSDT', '15m', 7, { backtestingMode: true });
  assert.equal(other.vwapType, 'rolling', 'cada moneda tiene lo suyo');
  other.dispose();
});

test('el cambio llega al instante a los otros marcos de la moneda, y se recalculan', () => {
  data.clear();
  const m15 = new VWAP('BTCUSDT', '15m', 7, { backtestingMode: true });
  const h1 = new VWAP('BTCUSDT', '1h', 7, { backtestingMode: true });
  const eth = new VWAP('ETHUSDT', '1h', 7, { backtestingMode: true });
  h1._calculationValid = true;
  h1._lastCalculatedLength = 500;
  m15.applyConfig({ vwapType: 'anchored', anchorTimestamp: 1000 });
  assert.equal(h1.vwapType, 'anchored');
  assert.equal(h1.anchorTimestamp, 1000);
  assert.equal(h1._calculationValid, false);
  assert.equal(h1._lastCalculatedLength, 0);
  assert.equal(eth.vwapType, 'rolling');
  h1.dispose();
  m15.applyConfig({ vwapType: 'session' });
  assert.equal(h1.vwapType, 'anchored', 'un gráfico destruido ya no escucha');
  m15.dispose();
  eth.dispose();
});

test('los umbrales de volatilidad quedan por marco', () => {
  data.clear();
  const m15 = new VWAP('BTCUSDT', '15m', 7, { backtestingMode: true });
  const h1 = new VWAP('BTCUSDT', '1h', 7, { backtestingMode: true });
  const before = h1.minSessionCandles;
  m15.applyConfig({ minSessionCandles: 77, vwapType: 'session' });
  assert.equal(h1.minSessionCandles, before);
  assert.equal(h1.vwapType, 'session');
  assert.equal(loadVWAPSettings('BTCUSDT', '15m').minSessionCandles, 77);
  assert.equal(loadVWAPSettings('BTCUSDT', '1h').minSessionCandles, undefined);
  m15.dispose();
  h1.dispose();
});

test('un tipo desconocido o un guardado ilegible dejan el rolling', () => {
  data.clear();
  data.set('vwap_settings_BTCUSDT', '{no es json');
  const broken = new VWAP('BTCUSDT', '15m', 7, { backtestingMode: true });
  assert.equal(broken.vwapType, 'rolling');
  broken.applyConfig({ vwapType: 'otro' });
  assert.equal(broken.vwapType, 'rolling');
  broken.dispose();
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    await run();
    process.stdout.write(`ok    ${name}\n`);
  } catch (error) {
    failed++;
    process.stdout.write(`FALLA ${name}\n  ${error.message}\n`);
  }
}
process.stdout.write(`${tests.length - failed} de ${tests.length} correctas\n`);
process.exit(failed ? 1 : 0);
