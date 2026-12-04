// Prueba de integracion sin Electron: arma las dos paginas y levanta la suite y App 1 reales en puertos de prueba,
// con un bot falso. No toca los procesos del usuario: todo en otros puertos y la suite con datos temporales.
// Uso: node tests/integracion.cjs [--quedarse]   (con --quedarse siguen corriendo para mirarlos en el navegador)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'uni-integ-'));
const PORTS = { suite: 13500, app1: 9450, web: 9452, bot: 5450 };
const MAIN_REPO = process.env.UNI_TEST_MAIN_REPO || 'C:\\Users\\inven\\OneDrive\\Documentos\\GitHub\\watchlist';
fs.writeFileSync(path.join(TMP, 'suite.json'), JSON.stringify({
  host: '127.0.0.1', port: PORTS.suite, bot_url: `http://127.0.0.1:${PORTS.bot}`, orderflow_data: 'C:\\Users\\inven\\OrderFlowData',
}));
Object.assign(process.env, {
  UNI_CONFIG: path.join(TMP, 'no.json'),
  UNI_DATA_DIR: path.join(TMP, 'uni'),
  SUITE_CONFIG: path.join(TMP, 'suite.json'),
  SUITE_PORT: String(PORTS.suite),
  SUITE_DATA_DIR: path.join(TMP, 'suite-data'),
  UNI_APP1_PORT: String(PORTS.app1),
  UNI_APP1_WEB_PORT: String(PORTS.web),
  UNI_APP1_RELOAD: '0',
  UNI_APP1_PYTHON: path.join(MAIN_REPO, '1.Altagracia_Crypto_Backtester', 'Backtester', 'backend', '.venv', 'Scripts', 'python.exe'),
  UNI_BOT_LAUNCH: '0',
});
// Todo lo de fondo de la suite apagado: solo mira
for (const k of ['RECORD', 'SWING', 'SCANNER', 'RULES', 'DX', 'HL', 'HL_CLOUD', 'KITCHEN', 'FOLLOW', 'STOCKS', 'STOCK_SCANNER', 'MOBILE', 'WSMC', 'OFFICIAL', 'COIN_HISTORY', 'BOOK', 'BOOK_CLOUD']) process.env[`SUITE_${k}`] = '0';

const { loadConfig } = require('../lib/config.cjs');
const { makeServices } = require('../lib/services.cjs');
const { ensureSuitePage, ensureApp1Page } = require('../lib/build.cjs');
const { startApp1Web } = require('../lib/app1web.cjs');
const { getJson } = require('../lib/procs.cjs');

(async () => {
  const cfg = loadConfig();
  const say = (m) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
  const quiet = () => {};
  const bot = spawn(process.execPath, [path.join(__dirname, 'fake_server.cjs'), String(PORTS.bot), 'bot'], { stdio: 'ignore' });

  const [sp, ap] = await Promise.all([ensureSuitePage(cfg, quiet, say), ensureApp1Page(cfg, quiet, say)]);
  say(`pagina suite: ${JSON.stringify(sp)} · pagina App 1: ${JSON.stringify(ap)}`);
  const svc = makeServices(cfg);
  for (const p of Object.values(svc)) p.on('state', (i) => say(`${i.label}: ${i.state} (${i.detail})`));
  const t0 = Date.now();
  const res = await Promise.all([svc.suite.ensure(), svc.app1.ensure(), svc.bot.ensure()]);
  say(`procesos ${JSON.stringify(res)} en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const web = await startApp1Web({ port: cfg.app1.webPort, dist: cfg.app1.dist, backend: cfg.app1.origin });

  const status = await getJson(`${cfg.app1.webOrigin}/api/status`, 20000);
  say(`App 1 por la pagina: ${status.status} ${JSON.stringify(status.json).slice(0, 120)}`);
  const page = await getJson(`${cfg.suite.origin}/`, 10000);
  say(`pagina de la suite: ${page.status}`);
  const botView = await getJson(`${cfg.suite.origin}/api/suite/status`, 10000);
  say(`estado de la suite: ${JSON.stringify(botView.json).slice(0, 200)}`);

  const ok = res[0] && res[1] && res[2] && status.status === 200 && page.status === 200;
  say(ok ? 'INTEGRACION OK' : 'INTEGRACION FALLO');
  if (process.argv.includes('--quedarse')) {
    say(`corriendo: suite ${cfg.suite.origin} · App 1 ${cfg.app1.webOrigin} · registros ${path.join(cfg.dataDir, 'registros')}`);
    fs.writeFileSync(path.join(__dirname, '..', 'data', 'integracion.pid'), String(process.pid));
    const end = async () => { web.close(); await Promise.all(Object.values(svc).map((p) => p.stop())); bot.kill(); process.exit(0); };
    process.on('SIGINT', end);
    process.on('SIGTERM', end);
    return;
  }
  web.close();
  await Promise.all(Object.values(svc).map((p) => p.stop()));
  bot.kill();
  process.exit(ok ? 0 : 1);
})();
