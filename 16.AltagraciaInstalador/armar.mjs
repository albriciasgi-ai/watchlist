/**
 * Armador del instalador de Altagracia (la app 15 con la suite, App 1 y el bot) para otro PC.
 *
 *   node armar.mjs [--sin-python] [--sin-paginas] [--sin-setup]
 *
 * Junta en build/stage:
 *   app/   el codigo de 15.AltagraciaUnificada y la pagina de App 1 ya armada (app1-web/dist)
 *   res/   lo que va a resources/ del programa, con la misma forma que el repositorio (asi la app 15 encuentra todo
 *          igual que aqui): App 1 (backend), la suite (server, config de ejemplo y web/dist), el bot (backend y su
 *          configuracion de fabrica), python/ (Python 3.14 con todos los paquetes), instalador/ (instalar.py) y
 *          semillas/ (las velas del backtester de App 1 y OrderFlowData/tools)
 * y produce build/dist/Altagracia-Setup-<version>.exe con electron-builder (NSIS, con desinstalador).
 *
 * Python: una copia de C:\Python314 (la instalacion de este PC; es relocalizable) sin sus paquetes, y los paquetes de
 * requirements.txt instalados con pip --target. Las pruebas no van.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const BUILD = path.join(HERE, 'build');
const STAGE = path.join(BUILD, 'stage');
const APP = path.join(STAGE, 'app');
const RES = path.join(STAGE, 'res');
const PY_SRC = process.env.ALTA_PYTHON_DIR || 'C:\\Python314';
const ORDERFLOW_DATA = process.env.ORDERFLOW_DATA || 'C:\\Users\\inven\\OrderFlowData';
const args = new Set(process.argv.slice(2));
const UNI = path.join(REPO, '15.AltagraciaUnificada');
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf-8')).version;

const t0 = Date.now();
const say = (m) => console.log(`[armar ${((Date.now() - t0) / 1000).toFixed(0)}s] ${m}`);

const SKIP_DIRS = new Set(['node_modules', '__pycache__', '.venv', 'venv', 'tests', 'test', '.pytest_cache', 'cache',
  'backtesting_cache', 'screenshots', 'drawings', 'orderflow_archive', 'logs', 'data', 'journal', 'dist', '.claude']);
const SKIP_FILES = /(\.pyc|\.log|\.tmp|credentials\.json|accounts\.json|suite\.json|unificada\.json|\.bak)$/i;

/** Copia un arbol con exclusiones. extraSkip: nombres de carpetas a saltar ademas de SKIP_DIRS. */
function copyTree(src, dst, { skipDirs = SKIP_DIRS, skipFiles = SKIP_FILES, only = null } = {}) {
  let n = 0;
  const walk = (s, d) => {
    for (const e of fs.readdirSync(s, { withFileTypes: true })) {
      const sp = path.join(s, e.name);
      const dp = path.join(d, e.name);
      if (e.isDirectory()) {
        if (skipDirs.has(e.name)) continue;
        walk(sp, dp);
      } else if (e.isFile()) {
        if (skipFiles && skipFiles.test(e.name)) continue;
        if (only && !only.test(e.name)) continue;
        fs.mkdirSync(d, { recursive: true });
        fs.copyFileSync(sp, dp);
        n += 1;
      }
    }
  };
  walk(src, dst);
  return n;
}

function run(cmd, argv, cwd, opts = {}) {
  say(`> ${cmd} ${argv.join(' ')}  (${path.relative(REPO, cwd) || '.'})`);
  const r = spawnSync(cmd, argv, { cwd, stdio: 'inherit', shell: cmd === 'npm' || cmd === 'npx', ...opts });
  if (r.status !== 0) throw new Error(`fallo: ${cmd} ${argv.join(' ')} (${r.status})`);
}

function ensureNodeModules(dir) {
  if (!fs.existsSync(path.join(dir, 'node_modules'))) run('npm', ['ci', '--no-audit', '--no-fund'], dir);
}

// ---------- 1. paginas ----------
function paginas() {
  const app1Front = path.join(REPO, '1.Altagracia_Crypto_Backtester', 'Backtester', 'frontend');
  const suiteWeb = path.join(REPO, '12.AltagraciaTradingSuite', 'web');
  ensureNodeModules(app1Front);
  run('node', [path.join(UNI, 'build_app1.mjs'), path.join(BUILD, 'paginas', 'app1')], UNI);
  ensureNodeModules(suiteWeb);
  run('npm', ['run', 'build'], suiteWeb);
  fs.rmSync(path.join(BUILD, 'paginas', 'suite'), { recursive: true, force: true });
  fs.cpSync(path.join(suiteWeb, 'dist'), path.join(BUILD, 'paginas', 'suite'), { recursive: true });
}

// ---------- 2. codigo ----------
function codigo() {
  fs.rmSync(APP, { recursive: true, force: true });
  for (const d of ['lib', 'shell']) copyTree(path.join(UNI, d), path.join(APP, d));
  for (const f of ['main.cjs', 'preload.cjs']) fs.copyFileSync(path.join(UNI, f), path.join(APP, f));
  fs.mkdirSync(path.join(APP, 'config'), { recursive: true });
  fs.copyFileSync(path.join(UNI, 'config', 'unificada.example.json'), path.join(APP, 'config', 'unificada.example.json'));
  const icon = path.join(REPO, '12.AltagraciaTradingSuite', 'desktop', 'icon.ico');
  fs.copyFileSync(icon, path.join(APP, 'icon.ico'));
  fs.cpSync(path.join(BUILD, 'paginas', 'app1'), path.join(APP, 'app1-web', 'dist'), { recursive: true });
  fs.writeFileSync(path.join(APP, 'package.json'), JSON.stringify({
    name: 'altagracia', productName: 'Altagracia', version: VERSION, private: true, main: 'main.cjs',
    description: 'Altagracia: la suite en tiempo real, el Backtester y el bot', author: 'Altagracia',
  }, null, 2));

  for (const d of ['1.Altagracia_Crypto_Backtester', '12.AltagraciaTradingSuite', '3.TradingBot_Python', 'instalador', 'semillas']) {
    fs.rmSync(path.join(RES, d), { recursive: true, force: true });
  }
  const app1 = path.join('1.Altagracia_Crypto_Backtester', 'Backtester', 'backend');
  let n = copyTree(path.join(REPO, app1), path.join(RES, app1), { only: /\.(py|json|txt|ini)$/i });
  say(`App 1: ${n} archivos`);
  const suite = '12.AltagraciaTradingSuite';
  n = copyTree(path.join(REPO, suite, 'server'), path.join(RES, suite, 'server'), { only: /\.(py|json|txt)$/i });
  fs.mkdirSync(path.join(RES, suite, 'config'), { recursive: true });
  fs.copyFileSync(path.join(REPO, suite, 'config', 'suite.example.json'), path.join(RES, suite, 'config', 'suite.example.json'));
  fs.mkdirSync(path.join(RES, suite, 'desktop'), { recursive: true });
  fs.copyFileSync(path.join(REPO, suite, 'desktop', 'icon.ico'), path.join(RES, suite, 'desktop', 'icon.ico'));
  fs.cpSync(path.join(BUILD, 'paginas', 'suite'), path.join(RES, suite, 'web', 'dist'), { recursive: true });
  say(`suite: ${n} archivos del servidor y su pagina`);
  const bot = '3.TradingBot_Python';
  n = copyTree(path.join(REPO, bot, 'backend'), path.join(RES, bot, 'backend'), { only: /\.(py|json|txt)$/i });
  // Solo la configuracion de fabrica que esta en git (sin claves ni historial)
  for (const f of ['bot_settings.json', 'trading_config.json', 'trading_directions.json']) {
    fs.mkdirSync(path.join(RES, bot, 'config'), { recursive: true });
    fs.copyFileSync(path.join(REPO, bot, 'config', f), path.join(RES, bot, 'config', f));
  }
  say(`bot: ${n} archivos`);
  fs.cpSync(path.join(HERE, 'instalador'), path.join(RES, 'instalador'), { recursive: true, filter: (s) => !s.endsWith('.nsh') });
  n = copyTree(path.join(REPO, app1, 'backtesting_cache'), path.join(RES, 'semillas', 'backtesting_cache'), { skipDirs: new Set(), skipFiles: null });
  say(`semillas: ${n} archivos de velas del backtester`);
  const tools = path.join(ORDERFLOW_DATA, 'tools');
  n = fs.existsSync(tools) ? copyTree(tools, path.join(RES, 'semillas', 'tools'), { only: /\.py$/i }) : 0;
  say(`semillas: ${n} herramientas de OrderFlowData/tools`);
}

// ---------- 3. python ----------
function python() {
  const dst = path.join(RES, 'python');
  fs.rmSync(dst, { recursive: true, force: true });
  const pySkip = new Set(['Doc', 'include', 'libs', 'tcl', 'Scripts', 'site-packages', 'test', 'idlelib', 'tkinter',
    'turtledemo', '__pycache__', 'ensurepip']);
  const n = copyTree(PY_SRC, dst, { skipDirs: pySkip, skipFiles: /\.pyc$/i });
  fs.mkdirSync(path.join(dst, 'Lib', 'site-packages'), { recursive: true });
  say(`python: ${n} archivos de ${PY_SRC}`);
  run(path.join(PY_SRC, 'python.exe'), ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-warn-script-location',
    '--no-compile', '--retries', '10', '--timeout', '60', '--target', path.join(dst, 'Lib', 'site-packages'), '-r', path.join(HERE, 'requirements.txt')], HERE);
  const v = execFileSync(path.join(dst, 'python.exe'), ['-I', '-c', 'import sys, fastapi, uvicorn, numpy, httpx, slowapi, pydantic_settings, websockets; print(sys.version.split()[0], fastapi.__version__, numpy.__version__)'], { encoding: 'utf-8' });
  say(`python portatil listo: ${v.trim()}`);
}

// ---------- 4. setup ----------
function setup() {
  ensureNodeModules(HERE);
  run('npx', ['electron-builder', '--win', 'nsis', '--config', 'electron-builder.json', '--publish', 'never'], HERE);
  say(`listo: ${path.join(BUILD, 'dist', `Altagracia-Setup-${VERSION}.exe`)}`);
}

fs.mkdirSync(STAGE, { recursive: true });
if (!args.has('--sin-paginas')) paginas();
codigo();
if (!args.has('--sin-python')) python();
if (!args.has('--sin-setup')) setup();
