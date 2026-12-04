// Abre la app unificada en modo de prueba: perfil propio, puertos de prueba (suite 13500, App 1 9450, pagina 9452,
// bot falso 5450), todo lo de fondo de la suite apagado y la ventana fuera de la pantalla. Depuracion en 9560.
// Uso: node tests/prueba_electron.cjs     (queda corriendo; tests/cdp.mjs la maneja)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'uni-electron-prueba');
fs.mkdirSync(TMP, { recursive: true });
const MAIN_REPO = process.env.UNI_TEST_MAIN_REPO || 'C:\\Users\\inven\\OneDrive\\Documentos\\GitHub\\watchlist';
const PORTS = { suite: 13500, app1: 9450, web: 9452, bot: 5450 };
fs.writeFileSync(path.join(TMP, 'suite.json'), JSON.stringify({
  host: '127.0.0.1', port: PORTS.suite, bot_url: `http://127.0.0.1:${PORTS.bot}`, orderflow_data: 'C:\\Users\\inven\\OrderFlowData',
}));
const env = {
  ...process.env,
  UNI_PROFILE: path.join(TMP, 'perfil'),
  UNI_CONFIG: path.join(TMP, 'no.json'),
  UNI_DATA_DIR: path.join(TMP, 'uni'),
  UNI_WINDOW_POS: process.env.UNI_WINDOW_POS || '-2000,0',
  SUITE_CONFIG: path.join(TMP, 'suite.json'),
  SUITE_PORT: String(PORTS.suite),
  SUITE_DATA_DIR: path.join(TMP, 'suite-data'),
  UNI_APP1_PORT: String(PORTS.app1),
  UNI_APP1_WEB_PORT: process.env.UNI_APP1_WEB_PORT || String(PORTS.web),
  UNI_APP1_RELOAD: '0',
  UNI_APP1_PYTHON: process.env.UNI_APP1_PYTHON || path.join(MAIN_REPO, '1.Altagracia_Crypto_Backtester', 'Backtester', 'backend', '.venv', 'Scripts', 'python.exe'),
  UNI_BOT_LAUNCH: '0',
};
for (const k of ['RECORD', 'SWING', 'SCANNER', 'RULES', 'DX', 'HL', 'HL_CLOUD', 'KITCHEN', 'FOLLOW', 'STOCKS', 'STOCK_SCANNER', 'MOBILE', 'WSMC', 'OFFICIAL', 'COIN_HISTORY', 'BOOK', 'BOOK_CLOUD']) env[`SUITE_${k}`] = '0';

const withBot = !process.argv.includes('--sin-bot');
const bot = withBot ? spawn(process.execPath, [path.join(__dirname, 'fake_server.cjs'), String(PORTS.bot), 'bot'], { stdio: 'ignore' }) : null;
const electron = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const child = spawn(electron, [`--remote-debugging-port=${process.env.UNI_CDP_PORT || 9560}`, ROOT], { env, stdio: 'inherit' });
child.on('exit', (code) => {
  if (bot) bot.kill();
  console.log(`[prueba] electron termino (${code})`);
  process.exit(0);
});
process.on('SIGTERM', () => child.kill());
