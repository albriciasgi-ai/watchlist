/**
 * Arma la pagina de App 1 para la app unificada, sin copiarla ni cambiarla.
 *
 * Usa el codigo de 1.Altagracia_Crypto_Backtester/Backtester/frontend y sus paquetes (node_modules de esa carpeta),
 * con un solo cambio al armar: su config.js (API_BASE_URL = "http://localhost:9000") se reemplaza por
 * app1Config.js (API_BASE_URL = ""), asi la pagina llama a /api en su mismo origen y el servidor de la app
 * unificada (lib/app1web.cjs) lo pasa al backend de App 1. La salida queda en app1-web/dist.
 *
 * Uso: node build_app1.mjs [carpeta de salida]
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, '..', '1.Altagracia_Crypto_Backtester', 'Backtester', 'frontend');
const SRC = path.join(FRONTEND, 'src');
const APP1_CONFIG = path.join(SRC, 'config.js');
const OUR_CONFIG = path.join(HERE, 'app1Config.js');
const OUT = path.resolve(process.argv[2] || path.join(HERE, 'app1-web', 'dist'));

const norm = (p) => path.normalize(p).toLowerCase();
const isApp1Config = (p) => norm(p) === norm(APP1_CONFIG) || norm(`${p}.js`) === norm(APP1_CONFIG);

// Los paquetes de App 1, en su version para import (la de require de vite esta en desuso)
const esmEntry = (name) => {
  const dir = path.join(FRONTEND, 'node_modules', ...name.split('/'));
  const exp = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf-8')).exports['.'].import;
  return pathToFileURL(path.join(dir, typeof exp === 'string' ? exp : exp.default)).href;
};
const vite = await import(esmEntry('vite'));
const reactMod = await import(esmEntry('@vitejs/plugin-react'));
const react = reactMod.default || reactMod;

function swapConfig() {
  return {
    name: 'uni-app1-config',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return null;
      const target = path.resolve(path.dirname(importer.split('?')[0]), source);
      return isApp1Config(target) ? OUR_CONFIG : null;
    },
  };
}

await vite.build({
  root: FRONTEND,
  configFile: false,
  base: '/',
  logLevel: 'warn',
  plugins: [swapConfig(), react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: { outDir: OUT, emptyOutDir: true, chunkSizeWarningLimit: 8000 },
});
console.log(`[UNI] pagina de App 1 armada en ${OUT}`);
