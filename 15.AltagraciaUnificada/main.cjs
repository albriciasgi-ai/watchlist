/**
 * Altagracia unificada (carpeta 15): la suite en tiempo real (12), el Backtester (App 1) y el bot (3) en una sola
 * app de Electron, sin copiar ni cambiar ninguna de las tres.
 *
 *  - Una ventana con una barra arriba: «Tiempo real» muestra la pagina de la suite (la de su servidor) y
 *    «Backtester» la de App 1 (armada por build_app1.mjs y servida por lib/app1web.cjs, que pasa /api a su
 *    backend). Cada una en su propio proceso de pagina y su propio origen: sus ajustes guardados no se mezclan.
 *  - La barra dice como esta cada proceso: el servidor de la suite, el backend de App 1 y el bot. Cada uno se
 *    usa si ya corre o se lanza sin ventana y desprendido (lib/services.cjs). Un clic en su punto abre su menu:
 *    lanzar, detener, reiniciar (con confirmacion; la del bot dice sus posiciones), su registro y que hacer con el
 *    al salir (lib/control.cjs). Tambien los que lanzo otra app: se encuentran por su puerto (lib/sysproc.cjs).
 *  - Sin el freno de las pestanas en segundo plano, con bandeja: cerrar la ventana la oculta.
 *
 * Configuracion: config/unificada.json (ver unificada.example.json) y variables UNI_*; la suite usa la suya.
 */
const { nativeTheme, app, BaseWindow, BrowserWindow, WebContentsView, Menu, Tray, nativeImage, powerSaveBlocker, shell, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const { loadConfig } = require('./lib/config.cjs');
const { makeServices } = require('./lib/services.cjs');
const { ensureSuitePage, ensureApp1Page, newest, pageState } = require('./lib/build.cjs');
const { startApp1Web } = require('./lib/app1web.cjs');
const { Control } = require('./lib/control.cjs');
const { confirmText } = require('./lib/confirm.cjs');

// ---------- sin freno en segundo plano (antes de app.whenReady) ----------
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Perfil propio para pruebas: su candado de una sola instancia no toca el de la app real
if (process.env.UNI_PROFILE) app.setPath('userData', process.env.UNI_PROFILE);

const CFG = loadConfig();
const APP_NAME = 'Altagracia';
const ICON = fs.existsSync(path.join(__dirname, 'icon.ico')) ? path.join(__dirname, 'icon.ico') : path.join(CFG.suite.dir, 'desktop', 'icon.ico');
const BAR_HEIGHT = 32; // 04/12: la barra es tambien la barra de titulo (titleBarOverlay)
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

// Sin la barra de titulo de Windows (04/12): la barra de la app ocupa su lugar y Windows pone encima sus botones de
// minimizar, maximizar y cerrar. La barra se arrastra para mover la ventana (shell/barra.html)
function titleBar() {
  const dark = nativeTheme.shouldUseDarkColors;
  return {
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: dark ? '#1e222d' : '#ffffff', symbolColor: dark ? '#d1d4dc' : '#1f2328', height: BAR_HEIGHT - 1 },
  };
}

// ---------- estado ----------
const svc = makeServices(CFG);
const control = new Control({ svc, settingsFile: path.join(CFG.dataDir, 'ajustes.json'), confirm: askConfirm, log: dlog });
const pages = { suite: 'pendiente', app1: 'pendiente' }; // armado de cada pagina: pendiente, armando, lista, error
const pageMsg = { suite: '', app1: '' };
let buildLog = '';
let active = process.env.UNI_START_MODULE === 'app1' ? 'app1' : 'suite';
let win = null;
let views = null;    // { bar, suite, app1, status }
const loaded = { suite: false, app1: false };
const codeOld = { suite: false, app1: false, bot: false }; // el proceso que corre arranco antes que su codigo
let app1Web = null;
let app1WebError = '';
let tray = null;
let quitting = false;
let trayHintShown = false;
let codeAtStart = 0;
let pollTimer = null;
let app1Touched = false; // el usuario ya entro al Backtester: su pagina no se recarga sola (perderia lo que hace)

const origins = () => [CFG.suite.origin, CFG.app1.webOrigin];
const originOf = (url) => { try { return new URL(url).origin; } catch { return ''; } };

function ready(name) {
  if (name === 'suite') return pages.suite === 'lista' && svc.suite.state === 'en linea';
  return pages.app1 === 'lista' && !!app1Web && svc.app1.state === 'en linea';
}

function snapshot() {
  return {
    active,
    procs: Object.fromEntries(Object.entries(svc).map(([k, p]) => [k, {
      ...p.info(), canLaunch: p.launchable, held: p.held, onExit: control.settings.onExit[k], codeOld: codeOld[k],
    }])),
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
  if (name === 'app1' && loaded.app1) app1Touched = true;
  dlog(`modulo: ${name}`);
  push();
  const v = views && views[loaded[name] || ready(name) ? name : 'status'];
  if (v) v.webContents.focus();
}

function createWindow(visible = true) {
  win = new BaseWindow({
    width: 1400, height: 900, minWidth: 900, minHeight: 600, title: APP_NAME, icon: ICON,
    backgroundColor: '#ffffff', show: false, autoHideMenuBar: true, ...titleBar(),
  });
  // Sin la fila de menus de Windows: «Altagracia» y «Ver» van en la barra de la app (Alt la muestra)
  win.setMenuBarVisibility(false);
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
  // Lo que el usuario hace en el Backtester: su pagina nueva, armada por detras, ya no se recarga sola
  views.app1.webContents.on('before-input-event', () => { if (loaded.app1) app1Touched = true; });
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
    icon: ICON, show: false, backgroundColor: '#ffffff', autoHideMenuBar: true, ...titleBar(), ...testPos(),
  });
  w.setMenuBarVisibility(false);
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
  // Los errores de la pagina van al registro de la app (04/12): una pantalla en blanco es un error de JavaScript al
  // dibujar, y sin esto no quedaba rastro. A lo sumo 200 por pagina, para no llenar el registro
  let pageErrors = 0;
  contents.on('console-message', (ev, level, message, line, source) => {
    const lvl = typeof level === 'number' ? level : ev && ev.level;   // Electron 33: numero (3 = error); mas nuevo: texto
    if (!(lvl === 3 || lvl === 'error') || pageErrors >= 200) return;
    pageErrors += 1;
    const text = typeof message === 'string' ? message : (ev && ev.message) || '';
    dlog(`error de la pagina ${contents.getURL()}: ${String(text).slice(0, 2000)}${source ? ` (${source}:${line})` : ''}`);
  });
  // Y su pila (función, línea y columna): el mensaje solo no dice dónde. La página la escribe en la consola
  contents.on('dom-ready', () => {
    contents.executeJavaScript(`if (!window.__uniPila) { window.__uniPila = true;
      window.addEventListener('error', (e) => { if (e && e.error && e.error.stack) console.error('[pila] ' + e.error.stack); });
      window.addEventListener('unhandledrejection', (e) => { const r = e && e.reason; console.error('[pila de promesa] ' + ((r && r.stack) || r)); }); }`).catch(() => {});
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
ipcMain.on('uni:log', (_e, name) => openLogViewer(name));
ipcMain.on('uni:menu', (_e, name) => procMenu(name));
ipcMain.handle('uni:readLog', (_e, name) => readLog(name));
ipcMain.on('uni:openLogFile', (_e, name) => openLog(name));
ipcMain.on('uni:reload', (_e, name) => reloadModule(name));
ipcMain.on('uni:extra', () => openSuiteExtra());
ipcMain.on('uni:mainmenu', (e, x, y) => {
  const fromTab = views && e.sender !== views.bar.webContents;
  const owner = BaseWindow.getAllWindows().find((w) => w.contentView.children.some((v) => v.webContents === e.sender));
  Menu.buildFromTemplate(mainMenuItems(fromTab)).popup({ window: owner, x: Math.round(x), y: Math.round(y) });
});
// Los menus «Altagracia» y «Ver», abiertos desde sus botones en la barra
ipcMain.on('uni:appmenu', (e, label, x, y) => {
  const item = Menu.getApplicationMenu() && Menu.getApplicationMenu().items.find((i) => i.label === label);
  if (!item || !item.submenu) return;
  const owner = BaseWindow.getAllWindows().find((w) => w.contentView.children.some((v) => v.webContents === e.sender));
  item.submenu.popup({ window: owner, x: Math.round(x), y: Math.round(y) });
});
// Solo en pruebas (perfil propio): salir como con «Salir» de la bandeja
if (process.env.UNI_PROFILE) {
  ipcMain.on('uni:quit-test', () => quitForReal());
  ipcMain.handle('uni:action-test', async (_e, name, action) => { await runAction(name, action); return svc[name].info(); });
}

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
  if (p && !['en linea', 'arrancando', 'buscando', 'deteniendo'].includes(p.state)) await control.launch(name);
}

// ---------- control de los procesos ----------
const busy = new Set();
const NAMES = { suite: 'el servidor de la suite', app1: 'el backend de App 1', bot: 'el bot' };

async function askConfirm(name, action) {
  const t = await confirmText(name, action, { botUrl: CFG.bot.url });
  // Solo en pruebas (perfil propio): la respuesta viene de UNI_TEST_CONFIRM y el texto queda en el registro
  if (process.env.UNI_PROFILE && process.env.UNI_TEST_CONFIRM) {
    dlog(`[prueba] confirmacion «${t.title}»: ${t.detail.split(String.fromCharCode(10)).join(' | ')}`);
    return process.env.UNI_TEST_CONFIRM === 'si';
  }
  const parent = win && !win.isDestroyed() ? win : undefined;
  const r = await dialog.showMessageBox(parent, {
    type: t.type, title: t.title, message: t.message, detail: t.detail,
    buttons: [t.cancel, t.ok], defaultId: 0, cancelId: 0, noLink: true,
  });
  if (r.response !== 1) return false;
  // Bot con posiciones sin stop (o sin poder leerlas): una segunda confirmacion
  if (t.risky && action !== 'cerrar al salir') {
    const r2 = await dialog.showMessageBox(parent, {
      type: 'warning', title: t.title, message: 'Hay posiciones sin stop, o no se pudieron leer.',
      detail: 'Sin el bot nadie las vigila. ¿Seguro?', buttons: ['Cancelar', `Sí, ${action} el bot`], defaultId: 0, cancelId: 0, noLink: true,
    });
    if (r2.response !== 1) return false;
  }
  return true;
}

async function runAction(name, action) {
  if (busy.has(name)) return;
  busy.add(name);
  try {
    dlog(`${action} ${name} (pedido desde la app)`);
    let r;
    if (action === 'lanzar') r = { ok: await control.launch(name) };
    else if (action === 'detener') r = await control.stop(name);
    else r = await control.restart(name, { ask: action !== 'reiniciar-sin-preguntar' });
    if (r.ok && action !== 'detener') await refreshCodeOld(name);
    if (r.ok && action !== 'detener' && action !== 'lanzar') codeOld[name] = false;
    if (!r.ok && r.why && r.why !== 'cancelado' && process.env.UNI_TEST_CONFIRM) dlog(`[prueba] no se pudo: ${r.why}`);
    else if (!r.ok && r.why && r.why !== 'cancelado') {
      dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type: 'error', title: APP_NAME, message: `No se pudo ${action.split('-')[0]} ${NAMES[name]}.`, detail: r.why }).catch(() => {});
    }
    if (r.ok && name === 'suite' && action !== 'detener') reloadModule('suite');
  } finally {
    busy.delete(name);
    push();
  }
}

function procMenu(name) {
  const items = procMenuItems(name);
  if (items) Menu.buildFromTemplate(items).popup();
}

function procMenuItems(name) {
  const p = svc[name];
  if (!p) return null;
  const on = p.state === 'en linea';
  const working = busy.has(name) || ['arrancando', 'buscando', 'deteniendo'].includes(p.state);
  const exit = control.settings.onExit[name];
  const who = on ? (p.owned ? 'lanzado por esta app' : 'lo lanzó otro (se maneja igual)') : p.detail;
  const items = [
    { label: `${p.label}: ${p.state === 'en linea' ? 'en línea' : p.state}`, enabled: false },
    ...(who ? [{ label: who.length > 90 ? `${who.slice(0, 87)}…` : who, enabled: false }] : []),
    ...(p.legacy ? [{ label: 'Lanzado sin consola (versión anterior): sus auxiliares abren ventanas negras. Reinícialo', enabled: false }] : []),
    ...(codeOld[name] && !p.legacy ? [{ label: name === 'bot' ? 'Tiene código nuevo: reinícialo cuando convenga' : 'Tiene código nuevo: reinícialo', enabled: false }] : []),
    { type: 'separator' },
    { label: 'Lanzar', enabled: !on && !working && p.launchable, click: () => runAction(name, 'lanzar') },
    { label: 'Reiniciar…', enabled: on && !working && p.launchable, click: () => runAction(name, 'reiniciar') },
    { label: 'Detener…', enabled: on && !working, click: () => runAction(name, 'detener') },
    { type: 'separator' },
    { label: 'Ver el registro', click: () => openLogViewer(name) },
    { type: 'separator' },
    { label: 'Al salir de la app', enabled: false },
    { label: '   Dejarlo corriendo', type: 'radio', checked: exit !== 'cerrar', click: () => { control.setOnExit(name, 'dejar'); push(); } },
    { label: name === 'bot' ? '   Cerrarlo si lo lanzó esta app (preguntará antes)' : '   Cerrarlo si lo lanzó esta app', type: 'radio', checked: exit === 'cerrar', click: () => { control.setOnExit(name, 'cerrar'); push(); } },
  ];
  return items;
}

// El menu «Altagracia ▾» de la barra (04/12: la fila se pliega en el): el modulo, los procesos y los menus de la app
function mainMenuItems(fromTab) {
  const app = Menu.getApplicationMenu();
  const sub = (label) => { const it = app && app.items.find((i) => i.label === label); return it ? it.submenu : null; };
  const stateTxt = (p) => (p.state === 'en linea' ? 'en línea' : p.state);
  return [
    { label: fromTab ? 'Tiempo real (esta pestaña)' : 'Tiempo real', type: 'radio', checked: fromTab || active === 'suite', accelerator: 'CmdOrCtrl+1', click: () => { if (!fromTab) setActive('suite'); } },
    { label: 'Backtester', type: 'radio', checked: !fromTab && active === 'app1', accelerator: 'CmdOrCtrl+2', click: () => { setActive('app1'); showMain(); } },
    { type: 'separator' },
    { label: 'Procesos', submenu: ['suite', 'app1', 'bot'].map((n) => ({ label: `${svc[n].label}: ${stateTxt(svc[n])}`, submenu: procMenuItems(n) })) },
    { type: 'separator' },
    ...(sub('Altagracia') ? [{ label: 'Altagracia', submenu: sub('Altagracia') }] : []),
    ...(sub('Ver') ? [{ label: 'Ver', submenu: sub('Ver') }] : []),
  ];
}

// Codigo que usa cada proceso: si el que corre arranco antes, tiene codigo viejo
function codeOf(name) {
  const repo = CFG.repo;
  if (name === 'suite') {
    return Math.max(
      newest([path.join(CFG.suite.dir, 'server'), CFG.app1.backendDir], { depth: 1, ext: /\.py$/ }),
      newest([path.join(repo, '5.Order_flow', 'backend', 'local_tape.py'), path.join(repo, '5.Order_flow', 'cloud_collector'),
        path.join(repo, 'PanelOrderFlow', 'sync_nube.py')], { depth: 1, ext: /\.py$/ }),
    );
  }
  if (name === 'bot') return newest([path.join(CFG.bot.dir, 'backend')], { depth: 2, ext: /\.py$/ });
  return 0; // App 1 corre con --reload: toma solo el codigo nuevo
}

async function refreshCodeOld(name) {
  const code = codeOf(name);
  if (!code || svc[name].state !== 'en linea') { codeOld[name] = false; return false; }
  const started = await control.startedAt(name);
  codeOld[name] = started > 0 && started < code;
  push();
  return codeOld[name];
}

// ---------- registro dentro de la app ----------
const logWindows = new Map();

function logFileOf(name) {
  return name === 'app' ? APP_LOG : svc[name] ? svc[name].logFile : null;
}

function readLog(name) {
  const file = logFileOf(name);
  if (!file) return { file: '', text: '' };
  try {
    const st = fs.statSync(file);
    const max = 400 * 1024;
    const fd = fs.openSync(file, 'r');
    const len = Math.min(st.size, max);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, st.size - len);
    fs.closeSync(fd);
    return { file, text: buf.toString('utf-8'), size: st.size, cut: st.size > max };
  } catch {
    return { file, text: '', missing: true };
  }
}

function openLogViewer(name) {
  const open = logWindows.get(name);
  if (open && !open.isDestroyed()) {
    open.show();
    open.focus();
    return;
  }
  const w = new BrowserWindow({
    width: 1000, height: 640, title: `${APP_NAME} · registro`, icon: ICON, autoHideMenuBar: true, backgroundColor: '#ffffff', ...testPos(),
    webPreferences: { ...WEB_PREFS, preload: path.join(__dirname, 'preload.cjs') },
  });
  w.loadFile(path.join(__dirname, 'shell', 'registro.html'), { query: { proceso: name } });
  logWindows.set(name, w);
  w.on('closed', () => { if (logWindows.get(name) === w) logWindows.delete(name); });
}

// ---------- arranque ----------
async function buildPage(name, { staged = false } = {}) {
  if (!staged) pages[name] = 'armando';
  pageMsg[name] = '';
  push();
  const fn = name === 'suite' ? ensureSuitePage : ensureApp1Page;
  const r = await fn(CFG, addLog, (m) => { pageMsg[name] = m; dlog(m); push(); }, { staged });
  pages[name] = r.ok ? 'lista' : 'error';
  pageMsg[name] = r.ok ? (r.warn || (r.built ? 'armada ahora' : 'al día')) : r.error;
  dlog(`pagina ${name}: ${pages[name]} (${pageMsg[name]})`);
  push();
  return r.ok;
}

/**
 * La pagina de cada modulo al abrir la app (04/12). Si ya hay una armada, se muestra enseguida y, si su codigo es mas
 * nuevo, la nueva se arma por detras (las dos en fila, para no quitarle la maquina al arranque de los procesos). Antes
 * se esperaba el armado (de 15 a 40 s) cada vez que llegaba codigo nuevo a main. Solo la primera vez se espera.
 */
const pendingBuilds = [];
function preparePage(name) {
  const st = pageState(CFG, name);
  if (!st.built) return buildPage(name);
  pages[name] = 'lista';
  pageMsg[name] = st.stale ? 'la anterior; la nueva se arma por detrás' : 'al día';
  dlog(`pagina ${name}: lista (${pageMsg[name]})`);
  if (st.stale) pendingBuilds.push(name);
  push();
  return Promise.resolve(true);
}

async function buildPendingPages() {
  for (const name of pendingBuilds.splice(0)) {
    if (quitting) return;
    const t0 = Date.now();
    const okBefore = pages[name] === 'lista';
    const built = await buildPage(name, { staged: true }) && pageMsg[name] === 'armada ahora';
    if (!built || !okBefore || quitting) continue;
    dlog(`pagina ${name}: la nueva quedo en ${Math.round((Date.now() - t0) / 1000)} s`);
    if (name === 'suite') {
      // Como cuando vuelve su servidor: la suite se recarga sola (sus pestanas tambien)
      reloadModule('suite');
      for (const t of tabWindows.values()) { try { if (t.page && !t.page.webContents.isDestroyed()) t.page.webContents.reload(); } catch { /* cerrada */ } }
    } else if (loaded.app1 && !app1Touched) {
      reloadModule('app1');
    } else if (loaded.app1) {
      trayBalloon('La página nueva del Backtester está lista: se verá al recargarlo (Ver › Recargar o Ctrl+R).');
    }
  }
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
  // Abierta al iniciar Windows (--oculta): arranca en la bandeja, sin mostrar la ventana
  createWindow(!process.argv.includes('--oculta'));
  for (const [name, p] of Object.entries(svc)) {
    p.on('state', (i) => { dlog(`${i.label}: ${i.state} (${i.detail})`); push(); });
    p.on('log', (m) => dlog(m));
    // El servidor de la suite que vuelve: su pagina se recarga para retomar sus conexiones, como en su app de
    // escritorio. La de App 1 no: perderia la simulacion en curso, y sus pedidos siguientes ya llegan al backend
    if (name === 'suite') p.on('back', () => reloadModule('suite'));
  }
  // Las dos paginas y los tres procesos a la vez; cada modulo aparece cuando lo suyo esta listo. La pagina que ya
  // estaba armada se usa enseguida y la nueva se arma por detras (buildPendingPages)
  await Promise.all([
    (async () => {
      if (!(await preparePage('suite'))) return;
      // Como la app de escritorio de la suite: un servidor que corre con codigo viejo se reinicia al abrir la app
      if (await svc.suite.ensure() && !svc.suite.owned) {
        await control.adopt('suite');
        const old = await refreshCodeOld('suite');
        if (old || svc.suite.legacy) {
          trayBalloon(old ? 'El servidor de la suite tenía código viejo: se reinicia.' : 'El servidor de la suite se reinicia con su consola oculta (sin ventanas negras).');
          await runAction('suite', 'reiniciar-sin-preguntar');
        }
      }
    })(),
    (async () => {
      // El backend de App 1 no necesita su pagina: se lanza mientras se prepara
      const [ok] = await Promise.all([
        preparePage('app1'),
        svc.app1.ensure().then(async (up) => {
          if (!up) return;
          await control.adopt('app1');
          if (svc.app1.legacy) {
            trayBalloon('El backend de App 1 se reinicia con su consola oculta (sin ventanas negras).');
            await runAction('app1', 'reiniciar-sin-preguntar');
          }
        }),
      ]);
      if (ok) await startWeb();
    })(),
    svc.bot.ensure().then(async (ok) => {
      if (!ok) return;
      await control.adopt('bot');
      await refreshCodeOld('bot');
      if (svc.bot.legacy) codeOld.bot = true; // el bot no se reinicia solo: se marca (↻) y su menu lo dice
    }),
  ]);
  buildPendingPages().catch((e) => dlog(`armado por detras: ${e.message}`));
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

// ---------- acceso directo y arranque con Windows (04/12) ----------
const ELECTRON_EXE = process.execPath;
// Instalada (Setup.exe), el programa es Altagracia.exe y no lleva la carpeta de la app como argumento
const LOGIN_ARGS = app.isPackaged ? ['--oculta'] : [path.resolve(__dirname), '--oculta'];

function startsWithWindows() {
  try { return app.getLoginItemSettings({ path: ELECTRON_EXE, args: LOGIN_ARGS }).openAtLogin; } catch { return false; }
}

function setStartWithWindows(on) {
  app.setLoginItemSettings({ openAtLogin: !!on, path: ELECTRON_EXE, args: LOGIN_ARGS, name: 'Altagracia' });
  dlog(`abrir al iniciar Windows: ${on ? 'sí' : 'no'}`);
  createMenu();
  rebuildTray();
}

function createDesktopShortcut() {
  const lnk = path.join(app.getPath('desktop'), 'Altagracia.lnk');
  const ok = shell.writeShortcutLink(lnk, 'create', {
    target: ELECTRON_EXE, args: app.isPackaged ? '' : `"${path.resolve(__dirname)}"`, cwd: app.isPackaged ? path.dirname(ELECTRON_EXE) : path.resolve(__dirname),
    icon: ICON, iconIndex: 0, description: 'Altagracia: la suite en tiempo real, el Backtester y el bot',
  });
  dlog(ok ? `acceso directo creado: ${lnk}` : `no se pudo crear el acceso directo ${lnk}`);
  trayBalloon(ok ? 'Acceso directo «Altagracia» creado en el escritorio.' : 'No se pudo crear el acceso directo.');
}

// ---------- registros: exportar e importar (04/12, para tener los de otro PC) ----------
// Los archivos los maneja lib/registros.py (con el Python de App 1); las sesiones de App 1 viven en el IndexedDB de su
// pagina, asi que se leen y se suman desde ella.
const IDB_JS = (body) => `(async () => {
  const db = await new Promise((ok, ko) => { const r = indexedDB.open('backtestingSessions', 1);
    r.onupgradeneeded = (e) => { const d = e.target.result; if (!d.objectStoreNames.contains('sessions')) {
      const s = d.createObjectStore('sessions', { keyPath: 'sessionId' }); s.createIndex('symbol', 'symbol', { unique: false });
      s.createIndex('timeframe', 'timeframe', { unique: false }); s.createIndex('createdAt', 'createdAt', { unique: false });
      s.createIndex('lastModified', 'lastModified', { unique: false }); s.createIndex('symbolTimeframe', ['symbol', 'timeframe'], { unique: false }); } };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const all = () => new Promise((ok, ko) => { const q = db.transaction('sessions').objectStore('sessions').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  const put = (s) => new Promise((ok, ko) => { const t = db.transaction('sessions', 'readwrite'); t.objectStore('sessions').put(s); t.oncomplete = ok; t.onerror = () => ko(t.error); });
  try { ${body} } finally { db.close(); }
})()`;

function app1Contents() {
  return views && views.app1 && loaded.app1 ? views.app1.webContents : null;
}

function runRegistros(args) {
  return new Promise((resolve) => {
    const { spawn } = require('child_process');
    const R = CFG.registros;
    const argv = ['-I', '-B', path.join(__dirname, 'lib', 'registros.py'), ...args, '--datos', R.orderflowData,
      '--suite', R.suiteData, '--bot', R.botJournal, '--app1', R.app1Dir, '--app1-backend', CFG.app1.backendDir];
    let out = '';
    let child;
    try { child = spawn(CFG.app1.python, argv, { windowsHide: true, env: process.env }); } catch (e) { resolve({ ok: false, error: e.message }); return; }
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => dlog(`registros: ${String(d).trim()}`));
    child.on('error', (e) => resolve({ ok: false, error: e.message }));
    child.on('close', () => {
      const last = out.trim().split(/\r?\n/).pop() || '';
      try { resolve(JSON.parse(last)); } catch { resolve({ ok: false, error: last || 'sin respuesta' }); }
    });
  });
}

const nfo = (title, message, type = 'info') => dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type, title: APP_NAME, message: title, detail: message });

async function exportRegistros() {
  const stamp = new Date().toISOString().slice(0, 10);
  const pc = process.env.COMPUTERNAME || 'PC';
  const r0 = await dialog.showSaveDialog(win, { title: 'Exportar mis registros', defaultPath: path.join(app.getPath('documents'), `Altagracia_registros_${pc}_${stamp}.zip`), filters: [{ name: 'Registros de Altagracia', extensions: ['zip'] }] });
  if (r0.canceled || !r0.filePath) return;
  const tmp = path.join(app.getPath('temp'), `altagracia_sesiones_${Date.now()}.json`);
  let sesiones = null;
  const wc = app1Contents();
  if (wc) {
    try { sesiones = await wc.executeJavaScript(IDB_JS('return await all();')); } catch (e) { dlog(`sesiones de App 1: ${e.message}`); }
  }
  if (sesiones) fs.writeFileSync(tmp, JSON.stringify(sesiones));
  trayBalloon('Exportando los registros...');
  const r = await runRegistros(['exportar', r0.filePath, '--pc', pc, ...(sesiones ? ['--sesiones', tmp] : [])]);
  try { fs.unlinkSync(tmp); } catch { /* no estaba */ }
  dlog(`exportar registros: ${JSON.stringify(r)}`);
  if (!r.ok) { nfo('No se pudieron exportar los registros', r.error, 'error'); return; }
  const c = r.cuenta || {};
  nfo('Registros exportados', `${r.zip} (${r.mb} MB)\n\nObservador: ${c.observer || 0} archivos\nEstrategias de la cocina: ${c.estrategias || 0}\n`
    + `Sesiones de App 1: ${sesiones ? sesiones.length : 'no se leyeron (abre el Backtester y vuelve a exportar)'}\n`
    + `Journal de la suite: ${c.journal_suite || 0} archivos · central: ${c.central_suite || 0} · bot: ${c.bot || 0}`);
}

async function importRegistros() {
  const r0 = await dialog.showOpenDialog(win, { title: 'Importar registros de otro PC', properties: ['openFile'], filters: [{ name: 'Registros de Altagracia', extensions: ['zip'] }] });
  if (r0.canceled || !r0.filePaths.length) return;
  const zip = r0.filePaths[0];
  const wc = app1Contents();
  // Las sesiones: se leen del .zip con el mismo Python (sin paquetes de Node para zip)
  const leer = await new Promise((resolve) => {
    const { execFile } = require('child_process');
    execFile(CFG.app1.python, ['-I', '-c', 'import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);n=z.namelist();m=json.loads(z.read("registros.json"));s=json.loads(z.read("app1/sesiones.json")) if "app1/sesiones.json" in n else [];sys.stdout.write(json.dumps({"pc":m.get("pc"),"s":s}))', zip],
      { windowsHide: true, maxBuffer: 1024 * 1024 * 512 }, (err, stdout) => {
        if (err) resolve({ error: err.message }); else { try { resolve(JSON.parse(stdout)); } catch (e) { resolve({ error: e.message }); } }
      });
  });
  if (leer.error) { nfo('No se pudo leer el archivo', leer.error, 'error'); return; }
  const pc = leer.pc || 'otro PC';
  const sesiones = Array.isArray(leer.s) ? leer.s : [];
  if (sesiones.length && !wc) {
    const b = await dialog.showMessageBox(win, { type: 'question', buttons: ['Importar sin las sesiones', 'Cancelar'], defaultId: 1, cancelId: 1, title: APP_NAME,
      message: 'La página del Backtester no está abierta', detail: `Trae ${sesiones.length} sesiones de App 1 que se suman desde esa página. Abre «Backtester» y vuelve a importar, o sigue sin ellas.` });
    if (b.response !== 0) return;
  }
  const tag = String(pc).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 30) || 'otro_pc';
  const mapa = {};
  let nuevas = 0;
  let repetidas = 0;
  if (sesiones.length && wc) {
    const payload = sesiones.filter((s) => s && s.sessionId && s.symbol && s.timeframe).map((s) => {
      const id = `${s.sessionId}_${tag}`;
      mapa[s.sessionId] = id;
      return { ...s, sessionId: id, sessionName: `${s.sessionName || 'Sesión'} (del otro PC: ${pc})`, importadoDe: s.sessionId, origenPC: pc };
    });
    try {
      const r = await wc.executeJavaScript(IDB_JS(`const have = new Set((await all()).map((s) => s.sessionId)); let n = 0, r = 0;
        for (const s of ${JSON.stringify(payload)}) { if (have.has(s.sessionId)) { r++; continue; } await put(s); n++; } return [n, r];`));
      [nuevas, repetidas] = r;
    } catch (e) { dlog(`importar sesiones: ${e.message}`); nfo('No se pudieron sumar las sesiones de App 1', e.message, 'error'); }
  }
  const tmp = path.join(app.getPath('temp'), `altagracia_mapa_${Date.now()}.json`);
  fs.writeFileSync(tmp, JSON.stringify(mapa));
  const r = await runRegistros(['importar', zip, '--mapa', tmp]);
  try { fs.unlinkSync(tmp); } catch { /* no estaba */ }
  dlog(`importar registros: ${JSON.stringify(r)}`);
  if (!r.ok) { nfo('No se pudieron importar los registros', r.error, 'error'); return; }
  const e = r.estrategias || {};
  const c = r.cuenta || {};
  nfo(`Registros de ${pc} importados`, `Estrategias de la cocina: ${e.nuevas || 0} nuevas${e.versiones_nuevas ? `, ${e.versiones_nuevas} versiones nuevas` : ''} (de ${e.recibidas || 0}; las que ya estaban no se repiten)\n`
    + `Sesiones de App 1: ${nuevas} nuevas${repetidas ? `, ${repetidas} ya estaban` : ''}, con «(del otro PC: ${pc})» en el nombre\n\n`
    + `Aparte, sin tocar los de este PC (${r.aparte}):\nObservador: ${c.observer} archivos · journal de la suite: ${c.journal_suite} · central: ${c.central_suite} · bot: ${c.bot}`);
  if (nuevas && wc) wc.reload();
}

const registrosItems = () => [
  { label: 'Exportar mis registros…', click: () => exportRegistros().catch((e) => dlog(`exportar: ${e.stack || e}`)) },
  { label: 'Importar registros de otro PC…', click: () => importRegistros().catch((e) => dlog(`importar: ${e.stack || e}`)) },
];

const startupItems = () => [
  { label: 'Abrir al iniciar Windows (en la bandeja)', type: 'checkbox', checked: startsWithWindows(), click: (i) => setStartWithWindows(i.checked) },
  { label: 'Crear acceso directo en el escritorio', click: createDesktopShortcut },
];

const logsMenu = () => [
  { label: 'Servidor de la suite', click: () => openLogViewer('suite') },
  { label: 'Backend de App 1', click: () => openLogViewer('app1') },
  { label: 'Bot (si lo lanzó esta app)', click: () => openLogViewer('bot') },
  { label: 'Esta app', click: () => openLogViewer('app') },
];

function createTray() {
  let icon = nativeImage.createFromPath(ICON);
  if (icon.isEmpty()) icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip(APP_NAME);
  rebuildTray();
  tray.on('click', showMain);
}

function rebuildTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Mostrar', click: showMain },
    { label: 'Tiempo real', click: () => { setActive('suite'); showMain(); } },
    { label: 'Backtester', click: () => { setActive('app1'); showMain(); } },
    { label: 'Nueva ventana de la suite', click: openSuiteExtra },
    { label: 'Registros', submenu: logsMenu() },
    { type: 'separator' },
    ...startupItems(),
    { type: 'separator' },
    { label: 'Reiniciar la ventana (los servidores siguen)', click: () => restartApp('pedido desde la bandeja') },
    { type: 'separator' },
    { label: 'Salir', click: quitForReal },
  ]));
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
        ...startupItems(),
        { type: 'separator' },
        ...registrosItems(),
        { type: 'separator' },
        { label: 'Ocultar en la bandeja', click: () => win && win.hide() },
        { label: 'Reiniciar la ventana (los servidores siguen)', click: () => restartApp('pedido desde el menu') },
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
  // Antes de salir, cada proceso segun «Al salir»
  e.preventDefault();
  stopping = true;
  dlog(`saliendo${process.env.UNI_DEBUG ? ` ${new Error().stack}` : ''}`);
  if (pollTimer) clearInterval(pollTimer);
  if (app1Web) app1Web.close();
  // Cada proceso segun «Al salir»: de fabrica, la suite y el bot siguen y App 1 se cierra
  Promise.race([
    control.onQuit().catch((err) => dlog(`al salir: ${err.message}`)),
    new Promise((r) => setTimeout(r, 120000)),
  ]).then(() => app.quit());
});
