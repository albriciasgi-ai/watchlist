// La cocina en el backtesting global (29/11): lo que la página de App 1 manda a la cocina (IndicatorManager.getKitchenSeries)
// sobre una fase entera, con el VWAP calculado por su indicador (VWAPIndicator, con sus bandas), el delta, el CVD y los
// tres modos del interés abierto. test_kitchen_tester.py lo compara con kitchen_page.full_series del backend.
// Uso: node kitchen_full_parity.mjs <entrada.json> <salida.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', '..', 'frontend', 'src');
const [input, output] = process.argv.slice(2);
// Vite acepta imports sin extensión y Node no: el mismo ajuste de las pruebas de la página
register(pathToFileURL(path.join(src, '..', 'tests', 'resolver.mjs')).href);
console.log = () => {};
console.warn = () => {};
const stored = new Map();
globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: (key) => stored.delete(key) };

const load = (rel) => import(pathToFileURL(path.join(src, rel)).href);
const { default: IndicatorManager } = await load('components/indicators/IndicatorManager.js');
const { default: VWAPIndicator } = await load('components/indicators/VWAPIndicator.js');
const { default: OpenInterestIndicator } = await load('components/indicators/OpenInterestIndicator.js');
const { default: CVDIndicator } = await load('components/indicators/CVDIndicator.js');
const { default: VolumeIndicator } = await load('components/indicators/VolumeIndicator.js');

const data = JSON.parse(readFileSync(input, 'utf8'));
const results = {};
for (const c of data.cases) {
  const candles = data.candles;
  const vwap = new VWAPIndicator(c.symbol, c.interval, 30);
  vwap.enabled = true;
  vwap.vwapType = c.vwap.type;
  vwap.resetHour = c.vwap.resetHour;
  vwap.rollingPeriod = c.vwap.rollingPeriod;
  vwap.bandMultipliers = c.vwap.bandMultipliers;
  vwap.anchorTimestamp = c.vwap.anchorTimestamp;
  vwap.applyCryptoAdjustment = c.vwap.applyCryptoAdjustment;
  vwap.showBands = true;
  vwap.showBandWidth = false;
  vwap.showBBWP = false;
  vwap.showTTMSqueeze = false;
  vwap._recalculateVWAP(candles);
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
  const fake = { indicators: [vwap, oi, volume, cvd], getKitchenSettings: () => ({}) };
  const page = IndicatorManager.prototype.getKitchenSeries.call(fake, candles);
  results[c.name] = { lines: page.lines, nums: page.nums };
}
writeFileSync(output, JSON.stringify(results));
