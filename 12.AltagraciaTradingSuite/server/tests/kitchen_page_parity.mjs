// Corre los indicadores de App 1 (delta de volumen, CVD e interés abierto en sus tres modos) y arma con ellos lo que la
// página manda a la cocina (IndicatorManager.getKitchenSeries), para compararlo con kitchen_page.py del servidor.
// Uso: node kitchen_page_parity.mjs <carpeta src del frontend de App 1> <entrada.json> <salida.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [src, input, output] = process.argv.slice(2);
// Vite acepta imports sin extensión y Node no: el mismo ajuste de las pruebas de App 1
register(pathToFileURL(path.join(src, '..', 'tests', 'resolver.mjs')).href);
console.log = () => {};
console.warn = () => {};
const stored = new Map();
globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: (key) => stored.delete(key) };

const load = (rel) => import(pathToFileURL(path.join(src, rel)).href);
const { default: IndicatorManager } = await load('components/indicators/IndicatorManager.js');
const { default: OpenInterestIndicator } = await load('components/indicators/OpenInterestIndicator.js');
const { default: CVDIndicator } = await load('components/indicators/CVDIndicator.js');
const { default: VolumeIndicator } = await load('components/indicators/VolumeIndicator.js');

const data = JSON.parse(readFileSync(input, 'utf8'));
const results = {};
for (const c of data.cases) {
  const candles = data.candles[c.candles];
  const oi = new OpenInterestIndicator(c.symbol, c.interval, 30);
  oi.enabled = true;
  oi.smoothing = c.smoothing;
  oi.data = c.oi;
  oi.dataMap = new Map(c.oi.map(item => [item.timestamp, item.openInterest]));
  const cvd = new CVDIndicator(c.symbol, c.interval, 30);
  cvd.enabled = true;
  cvd.resetPeriod = c.resetPeriod;
  const volume = new VolumeIndicator(c.symbol, c.interval, 30);
  volume.name = 'Volume Delta';
  volume.enabled = true;
  const swing = { name: 'Swing Detector', enabled: true, swingBars: c.swingBars, signals: c.swings };
  const vwap = { name: 'VWAP', enabled: true, dataMap: new Map(c.vwap.map(point => [point.timestamp, point])) };
  // La función de la página, con estos indicadores encendidos: lo mismo que haría el gráfico
  const fake = { indicators: [vwap, oi, volume, cvd, swing], getKitchenSettings: () => ({}) };
  const page = IndicatorManager.prototype.getKitchenSeries.call(fake, candles);
  results[c.name] = { lines: page.lines, nums: page.nums, marks: page.marks };
}
writeFileSync(output, JSON.stringify(results));
