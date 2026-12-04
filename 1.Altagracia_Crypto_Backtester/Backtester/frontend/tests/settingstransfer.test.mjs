// Pasar los ajustes de App 1 de un origen a otro (04/12/2026): exportar, leer e importar
import assert from 'node:assert';
import { exportSettings, parseSettings, importSettings } from '../src/components/backtesting/settingsTransfer.js';

class Store {
  constructor(o = {}) { this.m = new Map(Object.entries(o)); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
}
let ok = 0;
const check = (name, fn) => { fn(); ok += 1; };

check('exporta todo lo del origen', () => {
  const d = exportSettings(new Store({ ui_theme: 'nitido', 'backtesting_drawings_BTCUSDT_15m': '[1,2]', zoom_presets: '{"a":1}' }));
  assert.strictEqual(d.format, 'app1-ajustes');
  assert.deepStrictEqual(Object.keys(d.items).sort(), ['backtesting_drawings_BTCUSDT_15m', 'ui_theme', 'zoom_presets']);
});

check('ida y vuelta: lo importado queda igual, y lo demas no se toca', () => {
  const src = new Store({ ui_theme: 'oscuro', priceChartRatio_BTCUSDT: '0.6' });
  const text = JSON.stringify(exportSettings(src));
  const dst = new Store({ ui_theme: 'nitido', propio: 'x' });
  const n = importSettings(parseSettings(text).items, dst);
  assert.strictEqual(n, 2);
  assert.strictEqual(dst.getItem('ui_theme'), 'oscuro');
  assert.strictEqual(dst.getItem('priceChartRatio_BTCUSDT'), '0.6');
  assert.strictEqual(dst.getItem('propio'), 'x');
});

check('rechaza un archivo que no es de App 1', () => {
  assert.throws(() => parseSettings('no es json'), /JSON/);
  assert.throws(() => parseSettings('{"format":"otra","items":{}}'), /App 1/);
});

check('solo pasan textos', () => {
  const { items } = parseSettings(JSON.stringify({ format: 'app1-ajustes', items: { a: 'x', b: 3, c: null } }));
  assert.deepStrictEqual(items, { a: 'x' });
});
console.log(`${ok} de 4 correctas`);
