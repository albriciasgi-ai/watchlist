// Pruebas de la app unificada sin Electron: configuracion, procesos y la pagina de App 1.
// Uso: node tests/run_checks.cjs   (usa los puertos 15901 a 15920, solo en 127.0.0.1)
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');
const { Proc, getJson, wait } = require('../lib/procs.cjs');
const { startApp1Web } = require('../lib/app1web.cjs');
const { Control } = require('../lib/control.cjs');
const { confirmText } = require('../lib/confirm.cjs');

const FAKE = path.join(__dirname, 'fake_server.cjs');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'uni-checks-'));
let passed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL ${name}\n     ${e.stack || e}`);
  }
}

function req(port, p, { method = 'GET', host, headers = {}, body } = {}) {
  return new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { host: host || `127.0.0.1:${port}`, ...headers } }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    });
    r.on('error', (e) => resolve({ status: 0, error: e.message }));
    if (body) r.write(body);
    r.end();
  });
}

function fakeProc(port, kind = 'app1', extra = {}) {
  return new Proc({
    name: `fake${port}`,
    label: `Falso ${port}`,
    url: kind === 'suite' ? `http://127.0.0.1:${port}/api/suite/status` : `http://127.0.0.1:${port}/api/status`,
    isOk: (r) => r.status === 200 && r.json && (kind !== 'suite' || r.json.success === true),
    cmd: process.execPath,
    args: [FAKE, String(port), kind, ...(extra.delay ? [String(extra.delay)] : [])],
    cwd: __dirname,
    launch: true,
    stopOnQuit: true,
    port,
    // Se reconoce por su linea de comando, como un Python con su script en la app
    match: (p) => /node/i.test(p.name || '') && String(p.cmd || '').includes('fake_server.cjs') && String(p.cmd || '').includes(String(port)),
    logDir: TMP,
    startTimeoutMs: 15000,
    ...extra,
  });
}

(async () => {
  await check('configuracion de fabrica', () => {
    const c = loadConfig({ UNI_CONFIG: path.join(TMP, 'no-existe.json'), SUITE_CONFIG: path.join(TMP, 'no-existe.json') });
    assert.strictEqual(c.suite.port, 13000);
    assert.strictEqual(c.app1.port, 9000);
    assert.strictEqual(c.app1.webPort, 9002);
    assert.strictEqual(c.bot.url, 'http://127.0.0.1:5000');
    assert.strictEqual(c.bot.launch, true);
    assert.ok(c.app1.python.endsWith(path.join('backend', '.venv', 'Scripts', 'python.exe')));
    assert.ok(fs.existsSync(c.suite.script), 'existe server/main.py de la suite');
  });

  await check('variables y archivo de configuracion', () => {
    const file = path.join(TMP, 'uni.json');
    fs.writeFileSync(file, JSON.stringify({ app1: { port: 9555, reload: false }, bot: { url: 'http://127.0.0.1:5999/' } }));
    const c = loadConfig({ UNI_CONFIG: file, SUITE_CONFIG: path.join(TMP, 'x.json'), SUITE_PORT: '13777', UNI_APP1_WEB_PORT: '9666' });
    assert.strictEqual(c.suite.port, 13777);
    assert.strictEqual(c.app1.port, 9555);
    assert.strictEqual(c.app1.reload, false);
    assert.strictEqual(c.app1.webPort, 9666);
    assert.strictEqual(c.bot.url, 'http://127.0.0.1:5999');
    assert.strictEqual(c.bot.launch, false, 'un bot en otra direccion no se lanza');
  });

  await check('el ejemplo de configuracion da los valores de fabrica', () => {
    const ex = path.join(__dirname, '..', 'config', 'unificada.example.json');
    const a = loadConfig({ UNI_CONFIG: ex, SUITE_CONFIG: path.join(TMP, 'x.json') });
    const b = loadConfig({ UNI_CONFIG: path.join(TMP, 'x.json'), SUITE_CONFIG: path.join(TMP, 'x.json') });
    assert.strictEqual(a.app1.python, b.app1.python);
    assert.strictEqual(a.bot.python, b.bot.python);
    assert.strictEqual(a.app1.webPort, b.app1.webPort);
    assert.strictEqual(a.bot.launch, b.bot.launch);
  });

  await check('el bot de la configuracion de la suite', () => {
    const file = path.join(TMP, 'suite.json');
    fs.writeFileSync(file, JSON.stringify({ port: 13123, bot_url: 'http://127.0.0.1:5000' }));
    const c = loadConfig({ UNI_CONFIG: path.join(TMP, 'x.json'), SUITE_CONFIG: file, UNI_BOT_LAUNCH: '0' });
    assert.strictEqual(c.suite.port, 13123);
    assert.strictEqual(c.bot.launch, false);
  });

  await check('lanza un proceso que no corre, y lo cierra al salir', async () => {
    const p = fakeProc(15901, 'suite');
    assert.strictEqual(await p.ensure(), true);
    assert.strictEqual(p.state, 'en linea');
    assert.strictEqual(p.owned, true);
    assert.ok(fs.readFileSync(p.logFile, 'utf-8').includes('lanzado por la app unificada'));
    await p.stop();
    await wait(500);
    assert.strictEqual((await getJson('http://127.0.0.1:15901/api/suite/status', 1500)).up, false);
  });

  await check('usa sin tocar uno que ya corre', async () => {
    const outside = fakeProc(15902);
    await outside.ensure();
    const p = fakeProc(15902);
    assert.strictEqual(await p.ensure(), true);
    assert.strictEqual(p.owned, false);
    assert.match(p.detail, /ya corría/);
    await p.stop();
    assert.strictEqual((await getJson('http://127.0.0.1:15902/api/status', 1500)).up, true, 'no lo cerro');
    await outside.stop();
  });

  await check('puerto ocupado por otra cosa', async () => {
    const other = fakeProc(15903, 'app1');
    await other.ensure();
    const p = fakeProc(15903, 'suite');
    assert.strictEqual(await p.ensure(), false);
    assert.strictEqual(p.state, 'error');
    assert.match(p.detail, /no responde como/);
    await other.stop();
  });

  await check('sin permiso para lanzar queda apagado', async () => {
    const p = fakeProc(15904, 'app1', { launch: false });
    assert.strictEqual(await p.ensure(), false);
    assert.strictEqual(p.state, 'apagado');
    assert.strictEqual(p.child, null);
  });

  await check('espera a uno que tarda en arrancar', async () => {
    const p = fakeProc(15905, 'app1', { delay: 2 });
    const t0 = Date.now();
    assert.strictEqual(await p.ensure(), true);
    assert.ok(Date.now() - t0 >= 1800);
    await p.stop();
  });

  await check('relanza uno propio que se cae', async () => {
    const p = fakeProc(15906, 'app1');
    await p.ensure();
    const firstPid = p.child.pid;
    const back = new Promise((resolve) => p.once('back', resolve));
    await getJson('http://127.0.0.1:15906/api/crash', 2000);
    await Promise.race([back, wait(15000).then(() => { throw new Error('no volvio'); })]);
    assert.strictEqual(p.state, 'en linea');
    assert.notStrictEqual(p.child.pid, firstPid);
    await p.stop();
  });

  await check('uno ajeno que deja de responder solo se marca', async () => {
    const outside = fakeProc(15907);
    await outside.ensure();
    const p = fakeProc(15907);
    await p.ensure();
    await outside.stop();
    await wait(400);
    await p.poll();
    assert.strictEqual(p.state, 'caido');
    assert.match(p.detail, /no lo lanzó/);
    assert.strictEqual(p.child, null, 'no lo relanza');
    await p.stop();
  });

  await check('uno ajeno que se cae se relanza si se permite', async () => {
    const outside = fakeProc(15911);
    await outside.ensure();
    const p = fakeProc(15911, 'app1', { relaunchForeign: true });
    await p.ensure();
    assert.strictEqual(p.owned, false);
    await outside.stop();
    await wait(400);
    const back = new Promise((resolve) => p.once('back', resolve));
    await p.poll();
    await Promise.race([back, wait(15000).then(() => { throw new Error('no volvio'); })]);
    assert.strictEqual(p.owned, true);
    assert.strictEqual(p.state, 'en linea');
    await p.stop();
  });

  await check('un proceso desprendido sigue vivo tras stop()', async () => {
    const p = fakeProc(15908, 'app1', { detached: true, stopOnQuit: false });
    await p.ensure();
    const pid = p.child.pid;
    await p.stop();
    await wait(300);
    assert.strictEqual((await getJson('http://127.0.0.1:15908/api/status', 1500)).up, true);
    process.kill(pid);
  });

  // ---- control: detener, lanzar, reiniciar y al salir ----
  const spawnOutside = (port, kind = 'app1', env = {}) => {
    const { spawn } = require('child_process');
    const c = spawn(process.execPath, [FAKE, String(port), kind], { stdio: 'ignore', detached: true, env: { ...process.env, ...env } });
    c.unref();
    return c;
  };
  const upAt = async (port) => (await getJson(`http://127.0.0.1:${port}/api/status`, 1500)).up;
  const untilUp = async (port) => { for (let i = 0; i < 40 && !(await upAt(port)); i += 1) await wait(250); };

  await check('detener a mano: cierra, queda detenido y no se relanza', async () => {
    const p = fakeProc(15912);
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj1.json') });
    await p.ensure();
    const r = await ctl.stop('a');
    assert.ok(r.ok, r.why);
    assert.strictEqual(p.state, 'detenido');
    assert.strictEqual(await upAt(15912), false);
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(TMP, 'aj1.json'), 'utf-8')).held.a, true);
    // Otra app (o un reinicio de esta) lo lee y no lo lanza
    const q = fakeProc(15912);
    const ctl2 = new Control({ svc: { a: q }, settingsFile: path.join(TMP, 'aj1.json') });
    assert.strictEqual(q.held, true);
    assert.strictEqual(await q.ensure(), false);
    assert.strictEqual(q.state, 'detenido');
    await q.poll();
    assert.strictEqual(await upAt(15912), false, 'la vigilancia no lo relanza');
    assert.strictEqual(await ctl2.launch('a'), true);
    assert.strictEqual(q.held, false);
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(TMP, 'aj1.json'), 'utf-8')).held.a, undefined);
    await ctl2.stop('a', { ask: false, hold: false });
  });

  await check('detener uno lanzado por otro (por su puerto)', async () => {
    spawnOutside(15913);
    await untilUp(15913);
    const p = fakeProc(15913);
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj2.json') });
    await p.ensure();
    assert.strictEqual(p.owned, false);
    const r = await ctl.stop('a', { ask: false });
    assert.ok(r.ok, r.why);
    assert.strictEqual(await upAt(15913), false);
  });

  await check('lo que no se reconoce en el puerto no se toca', async () => {
    const other = spawnOutside(15914);
    await untilUp(15914);
    const p = fakeProc(15914, 'app1', { match: () => false });
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj3.json') });
    await p.ensure();
    const r = await ctl.stop('a', { ask: false });
    assert.strictEqual(r.ok, false);
    assert.match(r.why, /no se reconoce/);
    assert.strictEqual(p.held, false, 'no queda detenido');
    assert.strictEqual(p.state, 'en linea', 'sigue en linea');
    assert.strictEqual(await upAt(15914), true, 'sigue vivo');
    process.kill(other.pid);
  });

  await check('reiniciar uno ajeno: queda lanzado por esta app', async () => {
    const other = spawnOutside(15915);
    await untilUp(15915);
    const p = fakeProc(15915, 'app1', { detached: true });
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj4.json') });
    await p.ensure();
    const r = await ctl.restart('a', { ask: false });
    assert.ok(r.ok, r.why);
    assert.strictEqual(p.owned, true);
    assert.notStrictEqual(p.child.pid, other.pid);
    assert.strictEqual(p.held, false);
    await ctl.stop('a', { ask: false, hold: false });
  });

  await check('la confirmacion se respeta: cancelar no cierra nada', async () => {
    const p = fakeProc(15916);
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj5.json'), confirm: async () => false });
    await p.ensure();
    assert.deepStrictEqual(await ctl.stop('a'), { ok: false, why: 'cancelado' });
    assert.deepStrictEqual(await ctl.restart('a'), { ok: false, why: 'cancelado' });
    assert.strictEqual(await upAt(15916), true);
    await ctl.stop('a', { ask: false, hold: false });
  });

  await check('al salir: cada uno segun «Al salir», y el bot pregunta', async () => {
    const a = fakeProc(15917, 'app1', { detached: true });
    const b = fakeProc(15918, 'app1', { detached: true });
    const bot = fakeProc(15919, 'bot', { detached: true });
    const asked = [];
    const ctl = new Control({ svc: { app1: a, suite: b, bot }, settingsFile: path.join(TMP, 'aj6.json'), confirm: async (n, act) => { asked.push(`${n}:${act}`); return false; } });
    ctl.setOnExit('bot', 'cerrar'); // pide cerrarse, pero el usuario dice que no al salir
    await Promise.all([a.ensure(), b.ensure(), bot.ensure()]);
    await ctl.onQuit();
    assert.deepStrictEqual(asked, ['bot:cerrar al salir']);
    assert.strictEqual(await upAt(15917), false, 'App 1 (de fabrica: se cierra)');
    assert.strictEqual(await upAt(15918), true, 'la suite (de fabrica: sigue)');
    assert.strictEqual(await upAt(15919), true, 'el bot (dijo que no)');
    await b.poll();
    assert.strictEqual(b.child.pid > 0, true);
    for (const p of [b, bot]) process.kill(p.child.pid);
  });

  await check('lanzado suelto: sin padre vivo, fuera del arbol de la app', async () => {
    const sysproc = require('../lib/sysproc.cjs');
    const p = fakeProc(15921, 'app1', { orphan: true, detached: true });
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj7.json') });
    assert.strictEqual(await p.ensure(), true);
    assert.strictEqual(p.owned, true);
    assert.ok(p.orphanPid > 0);
    const chain = await sysproc.portChain(15921);
    // El proceso cuelga del cmd que lo envuelve (su pid es el guardado), y ese cmd no cuelga de esta app
    assert.strictEqual(chain[0].ppid, p.orphanPid);
    assert.match(chain[1].name, /^cmd\.exe$/i);
    assert.ok(!chain[2] || chain[2].pid !== process.pid, 'no cuelga de esta app');
    assert.notStrictEqual(chain[1].ppid, process.pid);
    // Se cae: la vigilancia lo relanza
    process.kill(chain[0].pid);
    await wait(500);
    await p.poll();
    for (let i = 0; i < 40 && p.state !== 'en linea'; i += 1) await wait(250);
    assert.strictEqual(p.state, 'en linea');
    assert.ok(await upAt(15921));
    await ctl.stop('a', { ask: false, hold: false });
    assert.strictEqual(await upAt(15921), false);
  });

  await check('lo lanzado por la app se reconoce tras reiniciarla; lo ajeno no se cierra al salir', async () => {
    const p = fakeProc(15922, 'app1', { orphan: true, detached: true });
    const ctl = new Control({ svc: { app1: p }, settingsFile: path.join(TMP, 'aj8.json') });
    await p.ensure();
    const pid = p.orphanPid;
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(TMP, 'aj8.json'), 'utf-8')).pids.app1, pid);
    // La app se reinicia: otro Proc y otro Control con los mismos ajustes
    const q = fakeProc(15922, 'app1', { orphan: true, detached: true });
    const ctl2 = new Control({ svc: { app1: q }, settingsFile: path.join(TMP, 'aj8.json') });
    await q.ensure();
    assert.strictEqual(q.owned, false);
    await ctl2.adopt('app1');
    assert.strictEqual(q.owned, true);
    assert.strictEqual(q.orphanPid, pid);
    // Uno ajeno (lanzado aparte) con «cerrar al salir» de fabrica (App 1) no se cierra
    const other = spawnOutside(15923);
    await untilUp(15923);
    const r = fakeProc(15923, 'app1');
    const ctl3 = new Control({ svc: { app1: r }, settingsFile: path.join(TMP, 'aj9.json') });
    await r.ensure();
    await ctl3.adopt('app1');
    assert.strictEqual(r.owned, false);
    await ctl3.onQuit();
    assert.strictEqual(await upAt(15923), true, 'el ajeno sigue');
    process.kill(other.pid);
    await ctl2.onQuit();
    assert.strictEqual(await upAt(15922), false, 'el propio se cierra');
  });

  await check('sin ventanas negras: consola oculta, tambien para sus auxiliares', async () => {
    const py = 'C:/Python314/python.exe';
    if (process.platform !== 'win32' || !fs.existsSync(py)) return;
    const { launchOrphan } = require('../lib/lanzador.cjs');
    const out = path.join(TMP, 'consola.json');
    await launchOrphan({ cmd: py, args: [path.join(__dirname, 'consola.py'), out], cwd: TMP, log: path.join(TMP, 'consola.log'), env: {} });
    for (let i = 0; i < 60 && !(fs.existsSync(out) && fs.statSync(out).size); i += 1) await wait(250);
    await wait(200);
    const r = JSON.parse(fs.readFileSync(out, 'utf-8'));
    assert.deepStrictEqual(r.propio, { consola: true, visible: false });
    assert.deepStrictEqual(r.auxiliar, { consola: true, visible: false }, 'el auxiliar no abre ventana');
  });

  await check('la linea de cmd: entorno con set y variables peligrosas fuera', () => {
    const { cmdLine } = require('../lib/lanzador.cjs');
    const r = cmdLine({ cmd: 'C:/py/python.exe', args: ['-B', 'C:/a b/main.py'], log: 'C:/x/s.log', env: { SUITE_PORT: '13000', MALA: 'a&b', OTRA: '50%' } });
    assert.strictEqual(r.line, 'cmd.exe /d /s /c "set "SUITE_PORT=13000" & "C:/py/python.exe" "-B" "C:/a b/main.py" >> "C:/x/s.log" 2>&1"');
    assert.deepStrictEqual(r.skipped, ['MALA', 'OTRA']);
  });

  await check('lo lanzado sin consola por la version anterior se reconoce como tal', async () => {
    // Como la primera version: desprendido, sin el cmd del lanzador como padre, con su pid guardado
    const old = spawnOutside(15924);
    await untilUp(15924);
    fs.writeFileSync(path.join(TMP, 'aj10.json'), JSON.stringify({ pids: { app1: old.pid } }));
    const p = fakeProc(15924, 'app1', { orphan: true, detached: true });
    const ctl = new Control({ svc: { app1: p }, settingsFile: path.join(TMP, 'aj10.json') });
    await p.ensure();
    await ctl.adopt('app1');
    assert.strictEqual(p.owned, true);
    assert.strictEqual(p.legacy, true);
    const r = await ctl.restart('app1', { ask: false });
    assert.ok(r.ok, r.why);
    assert.strictEqual(p.legacy, false);
    // Ahora cuelga del cmd del lanzador: otra sesion ya no lo ve como de la version anterior
    const q = fakeProc(15924, 'app1', { orphan: true, detached: true });
    const ctl2 = new Control({ svc: { app1: q }, settingsFile: path.join(TMP, 'aj10.json') });
    await q.ensure();
    await ctl2.adopt('app1');
    assert.strictEqual(q.owned, true);
    assert.strictEqual(q.legacy, false);
    await ctl2.stop('app1', { ask: false, hold: false });
  });

  await check('un segundo arranque mientras el primero arranca: espera, no lanza otro', async () => {
    const sysproc = require('../lib/sysproc.cjs');
    const p = fakeProc(15925, 'app1', { orphan: true, detached: true, delay: 4 });
    const q = fakeProc(15925, 'app1', { orphan: true, detached: true, delay: 4 });
    const ctl = new Control({ svc: { a: p }, settingsFile: path.join(TMP, 'aj11.json') });
    const first = p.ensure();
    await wait(1500); // el primero arranca (escucha a los 4 s) y tiene su registro abierto
    const second = await q.ensure();
    assert.strictEqual(second, true);
    assert.match(q.detail, /ya corría/);
    assert.strictEqual(q.orphanPid, null, 'no lanzo otro');
    assert.strictEqual(await first, true);
    assert.ok(JSON.parse(fs.readFileSync(path.join(TMP, 'aj11.json'), 'utf-8')).pids.a > 0, 'el pid quedo guardado');
    const chain = await sysproc.portChain(15925);
    assert.strictEqual(chain[0].ppid, p.orphanPid);
    await ctl.stop('a', { ask: false, hold: false });
  });

  // 04/12: uno lanzado por esta app que sigue vivo pero no escucha (el falso con un retraso enorme) tiene el registro
  // abierto. Antes se esperaba su «arranque en curso» hasta el tope; ahora se reconoce por quien tiene el registro
  await check('vivo pero sin responder: la suite y App 1 lo cierran y lanzan otro enseguida', async () => {
    const sysproc = require('../lib/sysproc.cjs');
    const deaf = fakeProc(15926, 'app1', { orphan: true, detached: true, delay: 9999 });
    const firstRun = deaf.start();
    await wait(1500);
    const deafPid = deaf.orphanPid;
    assert.ok(deafPid > 0);
    const q = fakeProc(15926, 'app1', { orphan: true, detached: true, findHolders: sysproc.logHolders, deafRestart: true, deafAfterMs: 500, deafCheckMs: 500 });
    const t0 = Date.now();
    assert.strictEqual(await q.ensure(), true);
    assert.ok(Date.now() - t0 < 12000, `tardo ${Date.now() - t0} ms`);
    assert.notStrictEqual(q.orphanPid, deafPid, 'lanzo otro');
    assert.strictEqual(deaf.alive(deafPid), false, 'el sordo quedo cerrado');
    deaf.quitting = true;
    await firstRun;
    await q.kill();
  });

  await check('vivo pero sin responder: el bot no se cierra solo, se dice y «Reiniciar» lo resuelve', async () => {
    const sysproc = require('../lib/sysproc.cjs');
    const deaf = fakeProc(15927, 'bot', { orphan: true, detached: true, delay: 9999 });
    const firstRun = deaf.start();
    await wait(1500);
    const deafPid = deaf.orphanPid;
    const b = fakeProc(15927, 'bot', { orphan: true, detached: true, findHolders: sysproc.logHolders, deafAfterMs: 500, deafCheckMs: 500 });
    const t0 = Date.now();
    assert.strictEqual(await b.ensure(), false);
    assert.ok(Date.now() - t0 < 8000, `tardo ${Date.now() - t0} ms`);
    assert.strictEqual(b.state, 'error');
    assert.match(b.detail, /no responde: «Reiniciar»/);
    assert.strictEqual(b.alive(deafPid), true, 'el bot sordo sigue vivo');
    assert.strictEqual(b.orphanPid, deafPid, 'queda reconocido como propio');
    deaf.quitting = true;
    const ctl = new Control({ svc: { b }, settingsFile: path.join(TMP, 'aj12.json') });
    // «Reiniciar»: lo cierra por su pid (no escucha en el puerto) y lanza uno que responde. El falso de b no lleva
    // retraso: el relanzado escucha
    b.args = b.args.slice(0, 3);
    const r = await ctl.restart('b', { ask: false });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(b.alive(deafPid), false);
    await firstRun;
    await ctl.stop('b', { ask: false, hold: false });
  });

  await check('revision: uno propio vivo que no responde se marca tras 3 vueltas', async () => {
    const p = fakeProc(15928, 'app1', { orphan: true, detached: true, delay: 9999 });
    const run = p.start();
    await wait(1000);
    p.set('en linea', 'lanzado por esta app');
    await p.poll(); await p.poll();
    assert.strictEqual(p.state, 'en linea');
    await p.poll();
    assert.strictEqual(p.state, 'caido');
    assert.match(p.detail, /sigue vivo pero no responde/);
    p.quitting = true;
    await p.kill();
    await run;
  });

  await check('pagina armada aparte: pasa a dist sin vaciarla y guarda la version anterior', async () => {
    const { publish } = require('../lib/build.cjs');
    const d = path.join(TMP, 'pub', 'dist');
    const st = path.join(TMP, 'pub', 'nuevo');
    fs.mkdirSync(path.join(d, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(d, 'index.html'), 'v1');
    fs.writeFileSync(path.join(d, 'assets', 'a1.js'), '1');
    const put = (files) => {
      fs.mkdirSync(path.join(st, 'assets'), { recursive: true });
      for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(st, f), t);
    };
    put({ 'index.html': 'v2', 'assets/a2.js': '2' });
    const t0 = Date.now() - 5000;
    publish(st, d, t0);
    assert.strictEqual(fs.readFileSync(path.join(d, 'index.html'), 'utf-8'), 'v2');
    assert.ok(fs.existsSync(path.join(d, 'assets', 'a1.js')), 'la anterior sigue');
    assert.ok(fs.existsSync(path.join(d, 'assets', 'a2.js')));
    assert.ok(Math.abs(fs.statSync(path.join(d, 'index.html')).mtimeMs - t0) < 2000, 'index con la hora del inicio del armado');
    assert.strictEqual(fs.existsSync(st), false);
    put({ 'index.html': 'v3', 'assets/a3.js': '3' });
    publish(st, d, Date.now());
    assert.strictEqual(fs.existsSync(path.join(d, 'assets', 'a1.js')), false, 'la de hace dos versiones se borra');
    assert.ok(fs.existsSync(path.join(d, 'assets', 'a2.js')));
    assert.ok(fs.existsSync(path.join(d, 'assets', 'a3.js')));
    put({ 'assets/a4.js': '4' });
    assert.throws(() => publish(st, d, Date.now()), /index\.html/);
    assert.strictEqual(fs.readFileSync(path.join(d, 'index.html'), 'utf-8'), 'v3');
  });

  await check('confirmacion del bot: posiciones, sin stop y ordenes', async () => {
    const fb = { positions: [{ symbol: 'BTCUSDT', side: 'Sell', size: 0.01, stopLoss: 90000 }, { symbol: 'ETHUSDT', side: 'Buy', size: 1, stopLoss: null }], orders: [{}, {}] };
    const c = spawnOutside(15920, 'bot', { FAKE_BOT: JSON.stringify(fb) });
    await untilUp(15920);
    const t = await confirmText('bot', 'detener', { botUrl: 'http://127.0.0.1:15920' });
    assert.match(t.detail, /Posiciones abiertas: 2/);
    assert.match(t.detail, /Órdenes abiertas: 2/);
    assert.match(t.detail, /SIN STOP: ETHUSDT largo/);
    assert.strictEqual(t.risky, true);
    process.kill(c.pid);
    await wait(300);
    const t2 = await confirmText('bot', 'detener', { botUrl: 'http://127.0.0.1:15920' });
    assert.match(t2.detail, /No se pudieron leer/);
    assert.strictEqual(t2.risky, true);
    const t3 = await confirmText('suite', 'detener');
    assert.match(t3.detail, /central de estrategias/);
  });

  // ---- pagina de App 1 ----
  const dist = path.join(TMP, 'dist');
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>App1</title>');
  fs.writeFileSync(path.join(dist, 'assets', 'index-abc.js'), 'console.log(1)');
  fs.writeFileSync(path.join(TMP, 'secreto.txt'), 'no');
  const backend = fakeProc(15909, 'app1');
  await backend.ensure();
  const web = await startApp1Web({ port: 15910, dist, backend: 'http://127.0.0.1:15909' });

  await check('pagina: index y modos por consulta', async () => {
    const a = await req(15910, '/');
    assert.strictEqual(a.status, 200);
    assert.match(a.body, /App1/);
    assert.strictEqual(a.headers['cache-control'], 'no-cache');
    const b = await req(15910, '/?probador=1&symbol=BTCUSDT');
    assert.match(b.body, /App1/);
  });

  await check('pagina: archivos con su tipo y cache larga', async () => {
    const r = await req(15910, '/assets/index-abc.js');
    assert.strictEqual(r.status, 200);
    assert.match(r.headers['content-type'], /javascript/);
    assert.match(r.headers['cache-control'], /immutable/);
  });

  await check('pagina: /api pasa al backend, sin el origen', async () => {
    const r = await req(15910, '/api/backtesting/x?y=1', { method: 'POST', headers: { origin: 'http://127.0.0.1:15910', 'content-type': 'application/json' }, body: '{"a":1}' });
    assert.strictEqual(r.status, 200);
    const j = JSON.parse(r.body);
    assert.strictEqual(j.url, '/api/backtesting/x?y=1');
    assert.strictEqual(j.method, 'POST');
    assert.strictEqual(j.body, '{"a":1}');
    assert.strictEqual(j.origin, null);
    assert.strictEqual(j.host, '127.0.0.1:15909');
  });

  await check('pagina: rechaza otro Host y rutas fuera de dist', async () => {
    assert.strictEqual((await req(15910, '/', { host: 'evil.example:15910' })).status, 403);
    const r = await req(15910, '/..%2Fsecreto.txt');
    assert.ok(r.status === 403 || !r.body.includes('no'), `status ${r.status}`);
  });

  await backend.stop();
  await wait(400);
  await check('pagina: backend caido responde 502 con su motivo', async () => {
    const r = await req(15910, '/api/status');
    assert.strictEqual(r.status, 502);
    assert.match(JSON.parse(r.body).error, /App 1 no responde/);
  });

  await check('pagina: puerto ocupado falla al arrancar', async () => {
    await assert.rejects(startApp1Web({ port: 15910, dist, backend: 'http://127.0.0.1:15909' }));
  });
  web.close();

  console.log(`\n${passed} de ${passed + failures.length} pasan`);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* temporal */ }
  process.exit(failures.length ? 1 : 0);
})();
