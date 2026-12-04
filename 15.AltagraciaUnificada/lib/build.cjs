/**
 * Armar las paginas: la de la suite (npm run build en su web/, como su app de escritorio) y la de App 1
 * (build_app1.mjs). Cada una se arma si falta o si su codigo es mas nuevo que lo armado; si el armado de una
 * version nueva falla, sigue la anterior.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SKIP = new Set(['node_modules', '__pycache__', '.venv', 'venv', 'dist', 'cache', 'backtesting_cache', 'screenshots', 'drawings', 'data', 'logs']);

/** Hora del archivo mas nuevo bajo estas rutas (depth: carpetas que se recorren; Infinity = todas). */
function newest(roots, { depth = Infinity, ext = null } = {}) {
  let best = 0;
  const walk = (p, d) => {
    let st;
    try { st = fs.statSync(p); } catch { return; }
    if (st.isDirectory()) {
      if (d > depth) return;
      let names = [];
      try { names = fs.readdirSync(p); } catch { return; }
      for (const n of names) if (!SKIP.has(n)) walk(path.join(p, n), d + 1);
    } else if ((!ext || ext.test(p)) && st.mtimeMs > best) {
      best = st.mtimeMs;
    }
  };
  roots.forEach((r) => walk(r, 0));
  return best;
}

function mtime(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return 0; }
}

/** Corre un comando y pasa su salida a onOut. Resuelve true si termino bien. */
function run(cmd, args, { cwd, onOut = () => {}, timeoutMs = 15 * 60000, shell = false } = {}) {
  return new Promise((resolve) => {
    onOut(`\n> ${cmd} ${args.join(' ')}  (${cwd})\n`);
    let child;
    try {
      child = spawn(cmd, args, { cwd, shell, windowsHide: true, env: process.env });
    } catch (e) {
      onOut(`${e.message}\n`);
      resolve(false);
      return;
    }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => onOut(d.toString()));
    child.stderr.on('data', (d) => onOut(d.toString()));
    child.on('error', (e) => { clearTimeout(timer); onOut(`${e.message}\n`); resolve(false); });
    child.on('close', (code) => { clearTimeout(timer); resolve(code === 0); });
  });
}

const npm = (args, cwd, onOut) => run('npm', args, { cwd, onOut, shell: true }); // npm es un .cmd en Windows

function packagesChanged(dir) {
  const lock = path.join(dir, 'node_modules', '.package-lock.json');
  const installed = mtime(fs.existsSync(lock) ? lock : path.join(dir, 'node_modules'));
  return installed > 0 && mtime(path.join(dir, 'package.json')) > installed;
}

async function ensurePackages(dir, onOut, onMsg) {
  if (fs.existsSync(path.join(dir, 'node_modules')) && !packagesChanged(dir)) return true;
  onMsg(`Instalando los paquetes de ${path.basename(path.dirname(dir))}/${path.basename(dir)} (npm install)...`);
  return npm(['install', '--no-audit', '--no-fund'], dir, onOut);
}

function suiteSources(cfg) {
  const web = cfg.suite.webDir;
  return [path.join(web, 'src'), path.join(web, 'vite.config.js'), path.join(web, 'package.json'),
    path.join(web, 'index.html'), path.join(web, 'public'), path.join(cfg.app1.frontendDir, 'src')];
}

function app1Sources(cfg) {
  const fe = cfg.app1.frontendDir;
  return [path.join(fe, 'src'), path.join(fe, 'index.html'), path.join(fe, 'package.json'), path.join(fe, 'public'),
    path.join(cfg.appDir, 'build_app1.mjs'), path.join(cfg.appDir, 'app1Config.js')];
}

// Lo armado aparte va en los datos de la app 15 (data/armando), fuera de las carpetas de la suite y de App 1
function stagingDir(cfg, name) {
  const dir = path.join(cfg.dataDir, 'armando', name);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* vite la vacia igual */ }
  return dir;
}

const distOf = (cfg, name) => (name === 'suite' ? path.join(cfg.suite.webDir, 'dist') : cfg.app1.dist);

/**
 * Como esta la pagina armada: built (hay una que se puede mostrar) y stale (su codigo es mas nuevo que lo armado).
 * Rapido: solo mira horas de archivos.
 */
function pageState(cfg, name) {
  const built = mtime(path.join(distOf(cfg, name), 'index.html'));
  const src = newest(name === 'suite' ? suiteSources(cfg) : app1Sources(cfg));
  return { built: built > 0, stale: !built || src > built };
}

function listFiles(root) {
  const out = [];
  const walk = (rel) => {
    let names = [];
    try { names = fs.readdirSync(path.join(root, rel)); } catch { return; }
    for (const n of names) {
      const r = rel ? path.join(rel, n) : n;
      let st;
      try { st = fs.statSync(path.join(root, r)); } catch { continue; }
      if (st.isDirectory()) walk(r);
      else out.push(r);
    }
  };
  walk('');
  return out;
}

const MANIFEST = '.uni-publicado.json';

/**
 * Pasa lo armado en staging a dist sin dejarla vacia en ningun momento (04/12): la pagina anterior se sigue sirviendo
 * mientras se arma la nueva. Los archivos van primero y index.html al final, con la hora en que empezo el armado (si
 * el codigo cambio mientras se armaba, la proxima vez se vuelve a armar). Se conservan los archivos de la version
 * anterior, por si la pagina abierta pide uno tarde (las imagenes del manual, por ejemplo); los de antes se borran.
 */
function publish(staging, dist, startedAt) {
  const files = listFiles(staging);
  if (!files.includes('index.html')) throw new Error('el armado no dejo index.html');
  fs.mkdirSync(dist, { recursive: true });
  let prev = [];
  try { prev = JSON.parse(fs.readFileSync(path.join(dist, MANIFEST), 'utf-8')); } catch { prev = listFiles(dist); }
  const order = files.filter((f) => f !== 'index.html').concat('index.html');
  for (const f of order) {
    fs.mkdirSync(path.dirname(path.join(dist, f)), { recursive: true });
    fs.copyFileSync(path.join(staging, f), path.join(dist, f));
  }
  try { fs.utimesSync(path.join(dist, 'index.html'), new Date(startedAt), new Date(startedAt)); } catch { /* queda la de ahora */ }
  const keep = new Set([...files, ...prev, MANIFEST].map((f) => path.normalize(f).toLowerCase()));
  for (const f of listFiles(dist)) {
    if (!keep.has(path.normalize(f).toLowerCase())) { try { fs.rmSync(path.join(dist, f)); } catch { /* en uso: la proxima vez */ } }
  }
  fs.writeFileSync(path.join(dist, MANIFEST), JSON.stringify(files));
  try { fs.rmSync(staging, { recursive: true, force: true }); } catch { /* se reemplaza la proxima vez */ }
}

/**
 * Pagina de la suite: web/dist, con la fuente de la suite y la de App 1 que importa.
 * staged: se arma aparte (data/armando/suite) y se pasa a dist al terminar, para seguir sirviendo la anterior mientras tanto.
 */
async function ensureSuitePage(cfg, onOut, onMsg, { staged = false } = {}) {
  const web = cfg.suite.webDir;
  const dist = path.join(web, 'dist');
  const index = path.join(dist, 'index.html');
  const st = pageState(cfg, 'suite');
  const built = st.built;
  if (built && !st.stale) return { ok: true, built: false };
  if (!(await ensurePackages(web, onOut, onMsg))) {
    if (built) return { ok: true, built: false, warn: 'no se pudieron instalar los paquetes; sigue la pagina anterior' };
    return { ok: false, error: 'No se pudieron instalar los paquetes de la suite (npm install en 12.AltagraciaTradingSuite/web).' };
  }
  onMsg(built ? 'Armando la pagina de la suite con los cambios nuevos...' : 'Armando la pagina de la suite por primera vez...');
  const startedAt = Date.now();
  if (staged && built) {
    const staging = stagingDir(cfg, 'suite');
    if (await npm(['run', 'build', '--', '--outDir', `"${staging}"`, '--emptyOutDir'], web, onOut) && fs.existsSync(path.join(staging, 'index.html'))) {
      try {
        publish(staging, dist, startedAt);
        return { ok: true, built: true };
      } catch (e) {
        onOut(`\n${e.message}\n`);
      }
    }
    return { ok: true, built: false, warn: 'no se pudo armar la pagina nueva de la suite; sigue la anterior' };
  }
  if (await npm(['run', 'build'], web, onOut) && fs.existsSync(index)) return { ok: true, built: true };
  if (built) return { ok: true, built: false, warn: 'no se pudo armar la pagina nueva de la suite; sigue la anterior' };
  return { ok: false, error: 'No se pudo armar la pagina de la suite (npm run build en 12.AltagraciaTradingSuite/web).' };
}

/** Pagina de App 1: app1-web/dist con build_app1.mjs. staged: como en la de la suite. */
async function ensureApp1Page(cfg, onOut, onMsg, { staged = false } = {}) {
  const index = path.join(cfg.app1.dist, 'index.html');
  const fe = cfg.app1.frontendDir;
  const st = pageState(cfg, 'app1');
  const built = st.built;
  if (built && !st.stale) return { ok: true, built: false };
  if (!(await ensurePackages(fe, onOut, onMsg))) {
    if (built) return { ok: true, built: false, warn: 'no se pudieron instalar los paquetes de App 1; sigue la pagina anterior' };
    return { ok: false, error: 'No se pudieron instalar los paquetes de App 1 (npm install en su frontend).' };
  }
  onMsg(built ? 'Armando la pagina de App 1 con los cambios nuevos...' : 'Armando la pagina de App 1 por primera vez...');
  const startedAt = Date.now();
  const node = process.env.UNI_NODE || 'node';
  const script = path.join(cfg.appDir, 'build_app1.mjs');
  if (staged && built) {
    const staging = stagingDir(cfg, 'app1');
    if (await run(node, [script, staging], { cwd: cfg.appDir, onOut }) && fs.existsSync(path.join(staging, 'index.html'))) {
      try {
        publish(staging, cfg.app1.dist, startedAt);
        return { ok: true, built: true };
      } catch (e) {
        onOut(`\n${e.message}\n`);
      }
    }
    return { ok: true, built: false, warn: 'no se pudo armar la pagina nueva de App 1; sigue la anterior' };
  }
  const ok = await run(node, [script, cfg.app1.dist], { cwd: cfg.appDir, onOut });
  if (ok && fs.existsSync(index)) return { ok: true, built: true };
  if (built) return { ok: true, built: false, warn: 'no se pudo armar la pagina nueva de App 1; sigue la anterior' };
  return { ok: false, error: 'No se pudo armar la pagina de App 1 (node build_app1.mjs).' };
}

module.exports = { newest, pageState, publish, ensureSuitePage, ensureApp1Page, run };
