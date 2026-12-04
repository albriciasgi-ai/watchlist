/**
 * Altagracia unificada (carpeta 15): la suite en tiempo real (12), el Backtester (App 1) y el bot (3) en una sola
 * app de Electron, sin copiar ni cambiar ninguna de las tres.
 *
 *  - Una ventana con una barra arriba: «Tiempo real» muestra la pagina de la suite (la de su servidor) y
 *    «Backtester» la de App 1 (armada por build_app1.mjs y servida por lib/app1web.cjs, que pasa /api a su
 *    backend). Cada una en su propio proceso de pagina y su propio origen: sus ajustes guardados no se mezclan.
 *  - La barra dice como esta cada proceso: el servidor de la suite, el backend de App 1 y el bot. Cada uno se
 *    usa si ya corre o se lanza sin ventana (lib/services.cjs). Al salir se cierran los que lanzo esta app,
 *    salvo el bot, que sigue protegiendo las posiciones.
 *  - Sin el freno de las pestanas en segundo plano, con bandeja: cerrar la ventana la oculta.
 *
 * Configuracion: config/unificada.json (ver unificada.example.json) y variables UNI_*; la suite usa la suya.
 */
const { app, BaseWindow, BrowserWindow, WebContentsView, Menu, Tray, nativeImage, powerSaveBlocker, shell, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const { loadConfig } = require('./lib/config.cjs');
const { makeServices } = require('./lib/services.cjs');
const { ensureSuitePage, ensureApp1Page, newest } = require('./lib/build.cjs');
const { startApp1Web } = require('./lib/app1web.cjs');

// ---------- sin freno en segundo plano (antes de app.whenReady) ----------
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Perfil propio para pruebas: su candado de una sola instancia no toca el de la app real
if (process.env.UNI_PROFILE) app.setPath('userData', process.env.UNI_PROFILE);

const CFG = loadConfig();
const APP_NAME = 'Altagracia';
const ICON = fs.existsSync(path.join(__dirname, 'icon.ico')) ? path.join(__dirname, 'icon.ico') : path.join(CFG.suite.dir, 'desktop', 'icon.ico');
const BAR_HEIGHT = 40;
const LOG_DIR = path.join(CFG.dataDir, 'registros');
const APP_LOG = path.join(LOG_DIR, 'app.log');
const WEB_PREFS = { backgroundThrottling: false, contextIsolation: true, nodeIntegration: false, sandbox: true };

function dlog(msg) {
  console.log(`[UNI] ${msg}`);
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(APP_LOG, `[${new Date().toISOString()}] ${msg}\n`);
  } catch { /* sin registro */ }
}

if (process.platform === 'win32') app.setAppUserModelId('Altagracia.Unificada');

// Pruebas: las ventanas fuera de la pantalla del usuario (UNI_WINDOW_POS=x,y)
function testPos() {
  const pos = (process.env.UNI_WINDOW_POS || '').split(',').map(Number);
  return pos.length === 2 && pos.every(Number.isFinite) ? { x: pos[0], y: pos[1] } : {};
}

// ---------- estado ----------
const svc = makeServices(CFG);
const pages = { suite: 'pendiente', app1: 'pendiente' }; // armado de cada pagina: pendiente, armando, lista, error
const pageMsg = { suite: '', app1: '' };
let buildLog = '';
let active = process.env.UNI_START_MODULE === 'app1' ? 'app1' : 'suite';
let win = null;
let views = null;    // { bar, suite, app1, status }
const loaded = { suite: false, app1: false };
let app1Web = null;
let app1WebError = '';
let tray = null;
let quitting = false;
let trayHintShown = false;
let codeAtStart = 0;
let pollTimer = null;

const origins = () => [CFG.suite.origin, CFG.app1.webOrigin];
const originOf = (url) => { try { return new URL(url).origin; } catch { return ''; } };

function ready(name) {
  if (name === 'suite') return pages.suite === 'lista' && svc.suite.state === 'en linea';
  return pages.app1 === 'lista' && !!app1Web && svc.app1.state === 'en linea';
}

function snapshot() {
  return {
    active,
    procs: Object.fromEntries(Object.entries(svc).map(([k, p]) => [k, { ...p.info(), canLaunch: p.launch }])),
    pages: { ...pages },
    pageMsg: { ...pageMsg },
    web: { up: !!app1Web, error: app1WebError, origin: CFG.app1.webOrigin },
    ready: { suite: ready('suite'), app1: ready('app1') },
    log: buildLog.slice(-20000),
  };
}

let pushPending = false;
function push() {
  if (pushPending) return;
  pushPending = true;
  setTimeout(() => {
    pushPending = false;
    if (!views) return;
    const s = snapshot();
    for (const v of [views.bar, views.status, ...[...tabWindows.values()].map((t) => t.bar)]) {
      if (!v.webContents.isDestroyed()) v.webContents.send('uni:state', s);
    }
    syncViews();
  }, 50);
}

function addLog(t) {
  buildLog += t;
  if (buildLog.length > 200000) buildLog = buildLog.slice(-150000);
  push();
}

// ---------- vistas ----------
function layout() {
  if (!win || !views) return;
  const { width, height } = win.getContentBounds();
  const body = { x: 0, y: BAR_HEIGHT, width, height: Math.max(0, height - BAR_HEIGHT) };
  views.bar.setBounds({ x: 0, y: 0, width, height: BAR_HEIGHT });
  for (const k of ['suite', 'app1', 'status']) views[k].setBounds(body);
}

/** Muestra el modulo activo si su pagina y su proceso estan listos; si no, la pagina de estado. */
function syncViews() {
  if (!views) return;
  for (const name of ['suite', 'app1']) {
    if (ready(name) && !loaded[name]) {
      loaded[name] = true;
      const url = name === 'suite' ? `${CFG.suite.origin}/` : `${CFG.app1.webOrigin}/`;
      dlog(`cargando ${name}: ${url}`);
      views[name].webContents.loadURL(url).catch((e) => dlog(`no cargo ${name}: ${e.message}`));
    }
  }
  // Un modulo ya cargado sigue a la vista aunque su proceso se caiga un momento: la barra lo dice y la pagina
  // conserva lo que se estaba haciendo (una simulacion de App 1, por ejemplo). La pagina de estado es para el arranque
  const show = loaded[active] || ready(active) ? active : 'status';
  for (const k of ['suite', 'app1', 'status']) views[k].setVisible(k === show);
  if (win) win.setTitle(`${APP_NAME} · ${active === 'suite' ? 'Tiempo real' : 'Backtester'}`);
}

function setActive(name) {
  if (name !== 'suite' && name !== 'app1') return;
  active = name;
  dlog(`modulo: ${name}`);
  push();
  const v = views && views[loaded[name] || ready(name) ? name : 'status'];
  if (v) v.webContents.focus();
}

function createWindow(visible = true) {
  win = new BaseWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600, title: APP_NAME, icon: ICON,
    backgroundColor: '#ffffff', show: false,
  });
  const preload = path.join(__dirname, 'preload.cjs');
  views = {
    bar: new WebContentsView({ webPreferences: { ...WEB_PREFS, preload } }),
    status: new WebContentsView({ webPreferences: { ...WEB_PREFS, preload } }),
    suite: new WebContentsView({ webPreferences: { ...WEB_PREFS } }),
    app1: new WebContentsView({ webPreferences: { ...WEB_PREFS } }),
  };
  for (const k of ['suite', 'app1', 'status', 'bar']) win.contentView.addChildView(views[k]);
  views.bar.webContents.loadFile(path.join(__dirname, 'shell', 'barra.html'));
  views.status.webContents.loadFile(path.join(__dirname, 'shell', 'estado.html'));
  for (const v of [views.bar, views.status]) v.webContents.on('did-finish-load', push);
  // Pruebas: la ventana fuera de la pantalla del usuario (UNI_WINDOW_POS=x,y)
  const tp = testPos();
  if ('x' in tp) win.setBounds({ ...tp, width: 1366, height: 768 });
  layout();
  win.on('resize', layout);
  if (visible) win.show();
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    dlog('ventana oculta en la bandeja');
    if (!trayHintShown) {
      trayHintShown = true;
      trayBalloon('Altagracia sigue en la bandeja. «Salir» la cierra de verdad.');
    }
  });
  win.on('closed', () => { win = null; views = null; });
  syncViews();
}

function showMain() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function reloadModule(name) {
  if (views && loaded[name] && !views[name].webContents.isDestroyed()) views[name].webContents.reload();
}

// ---------- pestanas de la suite (2 a 5): una ventana propia por numero, como su app de escritorio ----------
const MAX_TABS = 5;
const tabWindows = new Map();

// Cada pestana lleva la misma barra arriba: «Backtester» trae la ventana principal con App 1 (03/12: el usuario abrio
// pestanas desde el menu «Pestanas» de la suite y no tenia como volver al Backtester)
function extraWindow(n, url) {
  const w = new BaseWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600, title: `${APP_NAME} · Tiempo real · pestaña ${n}`,
    icon: ICON, show: false, backgroundColor: '#ffffff', ...testPos(),
  });
  const bar = new WebContentsView({ webPreferences: { ...WEB_PREFS, preload: path.join(__dirname, 'preload.cjs') } });
  const page = new WebContentsView({ webPreferences: { ...WEB_PREFS } });
  w.contentView.addChildView(page);
  w.contentView.addChildView(bar);
  const lay = () => {
    if (w.isDestroyed()) return;
    const { width, height } = w.getContentBounds();
    bar.setBounds({ x: 0, y: 0, width, height: BAR_HEIGHT });
    page.setBounds({ x: 0, y: BAR_HEIGHT, width, height: Math.max(0, height - BAR_HEIGHT) });
  };
  lay();
  w.on('resize', lay);
  bar.webContents.loadFile(path.join(__dirname, 'shell', 'barra.html'), { query: { pestana: String(n) } });
  bar.webContents.on('did-finish-load', push);
  page.webContents.loadURL(url);
  page.webContents.once('did-finish-load', () => { if (!w.isDestroyed()) w.show(); });
  w.on('closed', () => {
    for (const v of [bar, page]) { try { v.webContents.close(); } catch { /* ya cerrada */ } }
  });
  return { win: w, bar, page };
}

function tabOf(url) {
  try {
    const u = new URL(url);
    const n = parseInt(u.searchParams.get('pestana'), 10);
    return u.origin === CFG.suite.origin && n >= 2 && n <= MAX_TABS ? n : null;
  } catch {
    return null;
  }
}

function openTabWindow(n, url) {
  const open = tabWindows.get(n);
  if (open && !open.win.isDestroyed()) {
    open.page.webContents.loadURL(url);
    if (open.win.isMinimized()) open.win.restore();
    open.win.show();
    open.win.focus();
    return;
  }
  const t = extraWindow(n, url);
  tabWindows.set(n, t);
  t.win.on('closed', () => { if (tabWindows.get(n) === t) tabWindows.delete(n); });
  dlog(`pestana ${n} de la suite abierta`);
}

function openSuiteExtra() {
  if (!ready('suite')) return;
  for (let n = 2; n <= MAX_TABS; n += 1) {
    const open = tabWindows.get(n);
    if (!open || open.win.isDestroyed()) {
      openTabWindow(n, `${CFG.suite.origin}/?pestana=${n}`);
      return;
    }
  }
}

// Ventanas que abren las paginas: las pestanas de la suite en su ventana propia; el 2.º grafico, el probador y el
// Observador aparte de App 1 (y las de la suite que la pagina llena con un portal) como ventanas de Electron;
// lo externo, al navegador del sistema
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    const tab = tabOf(url);
    if (tab) {
      openTabWindow(tab, url);
      return { action: 'deny' };
    }
    if (!url || url === 'about:blank' || origins().includes(originOf(url))) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1300, height: 850, icon: ICON, backgroundColor: '#ffffff', autoHideMenuBar: true, ...testPos(),
          webPreferences: { ...WEB_PREFS },
        },
      };
    }
    if (/^https?:/i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e, url) => {
    if (url.startsWith('file:') || url.startsWith('data:') || origins().includes(originOf(url))) return;
    e.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url).catch(() => {});
  });
  // Si el proceso de una pagina se cae, se recarga
  contents.on('render-process-gone', (_ev, d) => {
    dlog(`pagina caida (${d.reason}, codigo ${d.exitCode}): ${contents.getURL()}`);
    if (quitting || d.reason === 'clean-exit') return;
    setTimeout(() => { if (!contents.isDestroyed()) contents.reload(); }, 1500);
  });
});

// ---------- barra y estado ----------
ipcMain.handle('uni:get', () => snapshot());
ipcMain.on('uni:show', (e, name) => {
  // Desde la barra de una pestana: «Tiempo real» se queda en ella; «Backtester» trae la ventana principal con App 1
  const fromTab = views && e.sender !== views.bar.webContents;
  if (fromTab && name === 'suite') return;
  setActive(name);
  if (fromTab) showMain();
});
ipcMain.on('uni:retry', (_e, name) => retry(name));
ipcMain.on('uni:log', (_e, name) => openLog(name));
ipcMain.on('uni:reload', (_e, name) => reloadModule(name));
ipcMain.on('uni:extra', () => openSuiteExtra());
// Solo en pruebas (perfil propio): salir como con «Salir» de la bandeja
if (process.env.UNI_PROFILE) ipcMain.on('uni:quit-test', () => quitForReal());

function openLog(name) {
  const file = name === 'app' ? APP_LOG : svc[name] ? svc[name].logFile : null;
  if (!file) return;
  if (!fs.existsSync(file)) {
    trayBalloon(`Todavia no hay registro: ${file}`);
    return;
  }
  shell.openPath(file);
}

async function retry(name) {
  if (name === 'suite' || name === 'app1') {
    if (pages[name] === 'error') await buildPage(name);
    if (name === 'app1' && !app1Web) await startWeb();
  }
  const p = svc[name];
  if (p && p.state !== 'en linea' && p.state !== 'arrancando' && p.state !== 'buscando') {
    p.quitting = false;
    if (name === 'bot' && !p.launch) p.launch = CFG.bot.launch;
    await p.ensure();
  }
}

// ---------- arranque ----------
async function buildPage(name) {
  pages[name] = 'armando';
  pageMsg[name] = '';
  push();
  const fn = name === 'suite' ? ensureSuitePage : ensureApp1Page;
  const r = await fn(CFG, addLog, (m) => { pageMsg[name] = m; dlog(m); push(); });
  pages[name] = r.ok ? 'lista' : 'error';
  pageMsg[name] = r.ok ? (r.warn || (r.built ? 'armada ahora' : 'al día')) : r.error;
  dlog(`pagina ${name}: ${pages[name]} (${pageMsg[name]})`);
  push();
  return r.ok;
}

async function startWeb() {
  try {
    app1Web = await startApp1Web({ port: CFG.app1.webPort, dist: CFG.app1.dist, backend: CFG.app1.origin });
    app1WebError = '';
    dlog(`pagina de App 1 en ${CFG.app1.webOrigin}`);
  } catch (e) {
    app1Web = null;
    app1WebError = `No se pudo abrir ${CFG.app1.webOrigin} (${e.code || e.message}). Cambia "app1.web_port" en config/unificada.json.`;
    dlog(app1WebError);
  }
  push();
}

function codeNow() {
  const s = CFG.suite.dir;
  const a = CFG.app1;
  return Math.max(
    newest([path.join(__dirname, 'main.cjs'), path.join(__dirname, 'preload.cjs'), path.join(__dirname, 'lib'), path.join(__dirname, 'shell')]),
    newest([path.join(s, 'server')], { depth: 1, ext: /\.py$/ }),
    newest([path.join(s, 'web', 'src'), path.join(a.frontendDir, 'src')]),
  );
}

function restartApp(reason) {
  dlog(`reiniciando: ${reason}`);
  app.relaunch({ args: process.argv.slice(1) });
  quitForReal();
}

async function start() {
  codeAtStart = codeNow();
  powerSaveBlocker.start('prevent-app-suspension');
  createMenu();
  createTray();
  createWindow();
  for (const [name, p] of Object.entries(svc)) {
    p.on('state', (i) => { dlog(`${i.label}: ${i.state} (${i.detail})`); push(); });
    p.on('log', (m) => dlog(m));
    // El servidor de la suite que vuelve: su pagina se recarga para retomar sus conexiones, como en su app de
    // escritorio. La de App 1 no: perderia la simulacion en curso, y sus pedidos siguientes ya llegan al backend
    if (name === 'suite') p.on('back', () => reloadModule('suite'));
  }
  // Las dos paginas y los tres procesos a la vez; cada modulo aparece cuando lo suyo esta listo
  await Promise.all([
    (async () => { if (await buildPage('suite')) await svc.suite.ensure(); })(),
    (async () => {
      const ok = await buildPage('app1');
      await svc.app1.ensure();
      if (ok) await startWeb();
    })(),
    svc.bot.ensure(),
  ]);
  pollTimer = setInterval(() => { for (const p of Object.values(svc)) p.poll().catch(() => {}); }, 10000);
}

// ---------- bandeja y menu ----------
function trayBalloon(content) {
  dlog(content);
  if (tray && process.platform === 'win32') {
    try { tray.displayBalloon({ title: APP_NAME, content, iconType: 'info' }); } catch { /* sin globo */ }
  }
}

function quitForReal() {
  quitting = true;
  app.quit();
}

const logsMenu = () => [
  { label: 'Servidor de la suite', click: () => openLog('suite') },
  { label: 'Backend de App 1', click: () => openLog('app1') },
  { label: 'Bot (si lo lanzo esta app)', click: () => openLog('bot') },
  { label: 'Esta app', click: () => openLog('app') },
];

function createTray() {
  let icon = nativeImage.createFromPath(ICON);
  if (icon.isEmpty()) icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip(APP_NAME);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mostrar', click: showMain },
    { label: 'Tiempo real', click: () => { setActive('suite'); showMain(); } },
    { label: 'Backtester', click: () => { setActive('app1'); showMain(); } },
    { label: 'Nueva ventana de la suite', click: openSuiteExtra },
    { label: 'Registros', submenu: logsMenu() },
    { label: 'Reiniciar', click: () => restartApp('pedido desde la bandeja') },
    { type: 'separator' },
    { label: 'Salir', click: quitForReal },
  ]));
  tray.on('click', showMain);
}

function activeContents() {
  if (!views) return null;
  const v = views[loaded[active] || ready(active) ? active : 'status'];
  return v ? v.webContents : null;
}

function createMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'Altagracia',
      submenu: [
        { label: 'Tiempo real', accelerator: 'CmdOrCtrl+1', click: () => { setActive('suite'); showMain(); } },
        { label: 'Backtester', accelerator: 'CmdOrCtrl+2', click: () => { setActive('app1'); showMain(); } },
        { label: 'Nueva ventana de la suite', accelerator: 'CmdOrCtrl+N', click: openSuiteExtra },
        { type: 'separator' },
        { label: 'Registros', submenu: logsMenu() },
        { label: 'Ocultar en la bandeja', click: () => win && win.hide() },
        { label: 'Reiniciar', click: () => restartApp('pedido desde el menu') },
        { type: 'separator' },
        { label: 'Salir', accelerator: 'CmdOrCtrl+Q', click: quitForReal },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { label: 'Recargar', accelerator: 'CmdOrCtrl+R', click: () => { const c = activeContents(); if (c) c.reload(); } },
        { label: 'Recargar sin cache', accelerator: 'CmdOrCtrl+Shift+R', click: () => { const c = activeContents(); if (c) c.reloadIgnoringCache(); } },
        { label: 'Herramientas de desarrollo', accelerator: 'CmdOrCtrl+Shift+I', click: () => { const c = activeContents(); if (c) c.toggleDevTools(); } },
        { type: 'separator' },
        { label: 'Tamano normal', accelerator: 'CmdOrCtrl+0', click: () => { const c = activeContents(); if (c) c.setZoomLevel(0); } },
        { label: 'Acercar', accelerator: 'CmdOrCtrl+=', click: () => { const c = activeContents(); if (c) c.setZoomLevel(c.getZoomLevel() + 0.5); } },
        { label: 'Alejar', accelerator: 'CmdOrCtrl+-', click: () => { const c = activeContents(); if (c) c.setZoomLevel(c.getZoomLevel() - 0.5); } },
        { label: 'Pantalla completa', accelerator: 'F11', click: () => win && win.setFullScreen(!win.isFullScreen()) },
      ],
    },
  ]));
}

// ---------- una sola instancia ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Abrirla otra vez: si el codigo cambio desde que arranco, se reinicia con la version nueva; si no, se muestra
  app.on('second-instance', () => {
    if (codeAtStart && codeNow() > codeAtStart) restartApp('codigo nuevo al volver a abrir');
    else showMain();
  });
  app.whenReady().then(start).catch((e) => {
    dlog(`error al arrancar: ${e.stack || e}`);
    dialog.showErrorBox(APP_NAME, `No se pudo arrancar: ${e.message}`);
  });
}

app.on('window-all-closed', () => {
  dlog(`todas las ventanas cerradas (saliendo: ${quitting})`);
  if (quitting || !tray) app.quit();
});
app.on('session-end', () => dlog('Windows cierra la sesion'));
process.on('SIGTERM', () => { dlog('SIGTERM'); quitForReal(); });

let stopping = false;
app.on('before-quit', (e) => {
  quitting = true;
  if (stopping) return;
  // Cerrar lo propio (la suite y App 1; el bot sigue) antes de salir
  e.preventDefault();
  stopping = true;
  dlog(`saliendo${process.env.UNI_DEBUG ? ` ${new Error().stack}` : ''}`);
  if (pollTimer) clearInterval(pollTimer);
  if (app1Web) app1Web.close();
  Promise.race([
    Promise.all(Object.values(svc).map((p) => p.stop().catch(() => {}))),
    new Promise((r) => setTimeout(r, 8000)),
  ]).then(() => app.quit());
});
