// Pruebas de la app unificada sin Electron: configuracion, procesos y la pagina de App 1.
// Uso: node tests/run_checks.cjs   (usa los puertos 15901 a 15909, solo en 127.0.0.1)
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { loadConfig } = require('../lib/config.cjs');
const { Proc, getJson, wait } = require('../lib/procs.cjs');
const { startApp1Web } = require('../lib/app1web.cjs');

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
