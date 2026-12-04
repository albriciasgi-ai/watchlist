/**
 * Configuracion de la app unificada: de donde sale cada proceso y en que puerto escucha.
 *
 * Orden de cada valor: variable de entorno > config/unificada.json (o UNI_CONFIG) > lo de cada app > fabrica.
 * La suite conserva sus propias variables (SUITE_PORT, SUITE_PYTHON, SUITE_CONFIG...) y su config/suite.json:
 * la app unificada no cambia nada de la suite, solo la lanza igual que su app de escritorio.
 */
const fs = require('fs');
const path = require('path');

const APP_DIR = path.resolve(__dirname, '..');
const REPO = path.resolve(APP_DIR, '..');
const SUITE_DIR = path.join(REPO, '12.AltagraciaTradingSuite');
const APP1_DIR = path.join(REPO, '1.Altagracia_Crypto_Backtester', 'Backtester');
const BOT_DIR = path.join(REPO, '3.TradingBot_Python');

// Instalada con Setup.exe (16.AltagraciaInstalador, 04/12/2026): REPO es la carpeta resources del programa y el
// instalador deja ahi instalacion.json con la carpeta de datos (ALTAGRACIA_HOME). Con ella, la configuracion, los
// registros y los datos van en esa carpeta, y los tres procesos usan el Python que trae el programa. La variable
// pasa a los procesos que se lanzan: App 1, la suite y el bot leen de ahi lo suyo. Sin ella (este PC), nada cambia.
const INSTALL_FILE = path.join(REPO, 'instalacion.json');
function installHome(env = process.env) {
  if (env.ALTAGRACIA_HOME) return env.ALTAGRACIA_HOME;
  try { return JSON.parse(fs.readFileSync(INSTALL_FILE, 'utf-8').replace(BOM, '')).home || ''; } catch { return ''; }
}
const BOM = /^\uFEFF/;
const BUNDLED_PY = path.join(REPO, 'python', 'python.exe');

function readJson(file) {
  try {
    if (file && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (e) {
    console.error(`[UNI] config ilegible (${file}): ${e.message}; se usan los valores de fabrica`);
  }
  return {};
}

const int = (v) => (v === undefined || v === null || v === '' ? undefined : parseInt(v, 10));
const flag = (v, dflt) => (v === undefined || v === null || v === '' ? dflt : !['0', 'false', 'no', 'off'].includes(String(v).toLowerCase()));
const first = (...vals) => vals.find((v) => v !== undefined && v !== null && v !== '');
// Una ruta del archivo de configuracion puede ser relativa a esta carpeta (15.AltagraciaUnificada)
const fromCfg = (p) => (p ? (path.isAbsolute(p) ? p : path.resolve(APP_DIR, p)) : undefined);

function loadConfig(env = process.env) {
  const home = installHome(env);
  if (home && !env.ALTAGRACIA_HOME) env.ALTAGRACIA_HOME = home; // la heredan los procesos que se lanzan
  const py = home && fs.existsSync(BUNDLED_PY) ? BUNDLED_PY : undefined;
  const cfg = readJson(env.UNI_CONFIG || (home ? path.join(home, 'config', 'unificada.json') : path.join(APP_DIR, 'config', 'unificada.json')));
  const suiteCfg = readJson(env.SUITE_CONFIG || (home ? path.join(home, 'config', 'suite.json') : path.join(SUITE_DIR, 'config', 'suite.json')));
  const c = { suite: cfg.suite || {}, app1: cfg.app1 || {}, bot: cfg.bot || {} };

  const suitePort = first(int(env.SUITE_PORT), int(c.suite.port), int(suiteCfg.port), 13000);
  const app1Port = first(int(env.UNI_APP1_PORT), int(c.app1.port), 9000);
  const app1WebPort = first(int(env.UNI_APP1_WEB_PORT), int(c.app1.web_port), 9002);
  const botUrl = String(first(env.UNI_BOT_URL, c.bot.url, suiteCfg.bot_url, 'http://127.0.0.1:5000')).replace(/\/+$/, '');

  return {
    appDir: APP_DIR,
    repo: REPO,
    home: home || null,
    // Instalada: las paginas vienen armadas y el codigo no cambia (no hay npm ni --reload)
    installed: !!home,
    // Donde estan los registros que se exportan e importan (lib/registros.py): las mismas reglas de cada app
    registros: {
      orderflowData: first(env.ORDERFLOW_DATA, home ? path.join(home, 'OrderFlowData') : undefined, suiteCfg.orderflow_data, 'C:\\Users\\inven\\OrderFlowData'),
      suiteData: first(env.SUITE_DATA_DIR, suiteCfg.data_dir, home ? path.join(home, 'suite') : path.join(SUITE_DIR, 'data')),
      botJournal: first(env.BOT_JOURNAL_DIR, home ? path.join(home, 'bot', 'journal') : path.join(BOT_DIR, 'journal')),
      app1Dir: home ? path.join(home, 'app1') : path.join(APP1_DIR, 'backend'),
    },
    dataDir: first(env.UNI_DATA_DIR, cfg.data_dir, home ? path.join(home, 'unificada') : path.join(APP_DIR, 'data')),
    suite: {
      dir: SUITE_DIR,
      webDir: path.join(SUITE_DIR, 'web'),
      port: suitePort,
      origin: `http://127.0.0.1:${suitePort}`,
      python: first(env.SUITE_PYTHON, c.suite.python, suiteCfg.python, py, 'C:\\Python314\\python.exe'),
      script: path.join(SUITE_DIR, 'server', 'main.py'),
      launch: flag(first(env.UNI_SUITE_LAUNCH, c.suite.launch), true),
    },
    app1: {
      dir: APP1_DIR,
      backendDir: path.join(APP1_DIR, 'backend'),
      frontendDir: path.join(APP1_DIR, 'frontend'),
      port: app1Port,
      origin: `http://127.0.0.1:${app1Port}`,
      python: first(env.UNI_APP1_PYTHON, fromCfg(c.app1.python), py, path.join(APP1_DIR, 'backend', '.venv', 'Scripts', 'python.exe')),
      // Como lo arranca su .bat: con --reload, asi el backend toma solo el codigo nuevo
      reload: flag(first(env.UNI_APP1_RELOAD, c.app1.reload), !home),
      launch: flag(first(env.UNI_APP1_LAUNCH, c.app1.launch), true),
      webPort: app1WebPort,
      webOrigin: `http://127.0.0.1:${app1WebPort}`,
      dist: first(env.UNI_APP1_DIST, path.join(APP_DIR, 'app1-web', 'dist')),
    },
    bot: {
      dir: BOT_DIR,
      url: botUrl,
      python: first(env.UNI_BOT_PYTHON, fromCfg(c.bot.python), py, path.join(BOT_DIR, 'backend', '.venv', 'Scripts', 'python.exe')),
      script: path.join(BOT_DIR, 'backend', 'main.py'),
      // El bot escucha siempre en 127.0.0.1:5000: solo se puede lanzar si su direccion es esa
      launchable: /^http:\/\/(127\.0\.0\.1|localhost):5000$/.test(botUrl),
      launch: flag(first(env.UNI_BOT_LAUNCH, c.bot.launch), true) && /^http:\/\/(127\.0\.0\.1|localhost):5000$/.test(botUrl),
    },
  };
}

module.exports = { loadConfig, APP_DIR, REPO, SUITE_DIR, APP1_DIR, BOT_DIR };
