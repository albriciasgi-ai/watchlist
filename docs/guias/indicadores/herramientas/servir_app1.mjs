/**
 * La página de App 1 para las capturas de las guías de indicadores (04/12/2026), sin cambiar App 1.
 *
 *   node docs/guias/indicadores/herramientas/servir_app1.mjs [puerto de la página] [puerto del backend]
 *
 * Arranca el servidor de desarrollo de Vite con el código de App 1 (de fábrica en 9351) y le pasa /api a un backend
 * aislado (de fábrica en 9350). Como build_app1.mjs de la app 15: su config.js (API_BASE_URL = "http://localhost:9000")
 * se reemplaza al vuelo por uno con API_BASE_URL = "", así nunca llama al backend del usuario.
 * El backend aislado se arranca aparte (ver ../LEEME.md).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..', '..');
const FRONTEND = path.join(ROOT, '1.Altagracia_Crypto_Backtester', 'Backtester', 'frontend');
const APP1_CONFIG = path.join(FRONTEND, 'src', 'config.js');
const OUR_CONFIG = path.join(ROOT, '15.AltagraciaUnificada', 'app1Config.js');
const PAGE_PORT = Number(process.argv[2] || 9351);
const API_PORT = Number(process.argv[3] || 9350);

if (!existsSync(path.join(FRONTEND, 'node_modules', 'vite'))) {
  throw new Error(`Faltan los paquetes de App 1 en ${FRONTEND}\node_modules (en un worktree: un enlace a los de la carpeta principal)`);
}

const norm = (p) => path.normalize(p).toLowerCase();
const isApp1Config = (p) => norm(p) === norm(APP1_CONFIG) || norm(`${p}.js`) === norm(APP1_CONFIG);
const esmEntry = (name) => {
  const dir = path.join(FRONTEND, 'node_modules', ...name.split('/'));
  const exp = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf-8')).exports['.'].import;
  return pathToFileURL(path.join(dir, typeof exp === 'string' ? exp : exp.default)).href;
};
const vite = await import(esmEntry('vite'));
const reactMod = await import(esmEntry('@vitejs/plugin-react'));
const react = reactMod.default || reactMod;

const swapConfig = () => ({
  name: 'guias-app1-config',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer || !source.startsWith('.')) return null;
    const target = path.resolve(path.dirname(importer.split('?')[0]), source);
    return isApp1Config(target) ? OUR_CONFIG : null;
  },
});

const server = await vite.createServer({
  root: FRONTEND,
  configFile: false,
  logLevel: 'warn',
  plugins: [swapConfig(), react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    host: '127.0.0.1',
    port: PAGE_PORT,
    strictPort: true,
    fs: { allow: [ROOT] },
    proxy: { '/api': { target: `http://127.0.0.1:${API_PORT}`, changeOrigin: true } },
  },
});
await server.listen();
console.log(`[guias] App 1 en http://127.0.0.1:${PAGE_PORT} con el backend de ${API_PORT}`);
