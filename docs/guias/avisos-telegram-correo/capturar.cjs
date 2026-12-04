// Capturas de la guía de avisos por Telegram y correo (04/12/2026). Abre Bot › Configuración › Avisos de una suite
// aislada (puerto 13700, datos de ejemplo, bot falso; ver LEEME.md) en una ventana oculta con sesión en memoria, y los
// ejemplos de ejemplos/*.html (de ejemplos.py), y recorta cada pieza a 2x en img/.
// Correr con el Electron de la suite: <electron.exe> docs/guias/avisos-telegram-correo/capturar.cjs
const path = require('node:path'); const fs = require('node:fs');
const { app, BrowserWindow, session } = require('electron');
app.commandLine.appendSwitch('force-device-scale-factor', '2');
const OUT = path.join(__dirname, 'img');
const URL = 'http://localhost:13700/';
const wait = (ms) => new Promise(r => setTimeout(r, ms));

process.on('unhandledRejection', (e) => { console.log('ERROR', e && e.message); app.quit(); });
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ show: false, width: 980, height: 1900, useContentSize: true, enableLargerThanScreen: true,
    webPreferences: { session: session.fromPartition('guia-avisos') } });
  win.setContentSize(980, 1900);
  const js = (code) => win.webContents.executeJavaScript(code);
  const shot = async (name, expr) => {
    const rect = await js(`(() => { const a = ${expr}; if (!a) return null; a.scrollIntoView({ block: 'start' });
      const r = a.getBoundingClientRect(); const pad = 6;
      return { x: Math.max(0, Math.floor(r.left - pad)), y: Math.max(0, Math.floor(r.top - pad)), width: Math.ceil(r.width + 2 * pad), height: Math.ceil(r.height + 2 * pad) }; })()`);
    if (!rect) { console.log('FALTA', name); return; }
    await wait(600);
    const img = await win.webContents.capturePage(rect);
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('ok', name, rect.width, rect.height);
  };

  // La suite: Bot › Configuración › Avisos
  await win.loadURL(URL);
  await wait(2500);
  await js(`localStorage.setItem('help_tour_off', '1'); true`);
  await win.loadURL(URL);
  await wait(5000);
  const click = (sel, text) => js(`(() => { const b = [...document.querySelectorAll('${sel}')].find(x => x.textContent.includes(${JSON.stringify(text)})); if (b) b.click(); return !!b; })()`);
  console.log('bot', await click('button', 'Bot')); await wait(1500);
  console.log('config', await click('[role=tab]', 'Configuración')); await wait(2500);
  console.log('avisos', await click('.ux-config-nav button', 'Avisos')); await wait(3000);
  const card = (title) => `[...document.querySelectorAll('.ux-config-body section')].find(s => (s.querySelector('h2')?.textContent || '') === ${JSON.stringify(title)})`;
  await shot('nav', `document.querySelector('.ux-config-nav button[aria-current]')`);
  await shot('telegram', card('Telegram'));
  await shot('correo', card('Correo electrónico'));
  await shot('que-se-avisa', card('Qué se avisa'));
  await shot('ultimos', card('Últimos avisos'));

  // Los ejemplos del mensaje y del correo
  for (const name of ['tg-apertura', 'tg-cierre', 'correo-apertura', 'correo-cierre']) {
    await win.loadFile(path.join(__dirname, 'ejemplos', name + '.html'));
    await wait(800);
    await shot(name, `document.getElementById('cap')`);
  }
  app.quit();
});
