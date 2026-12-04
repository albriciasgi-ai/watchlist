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

/** Pagina de la suite: web/dist, con la fuente de la suite y la de App 1 que importa. */
async function ensureSuitePage(cfg, onOut, onMsg) {
  const web = cfg.suite.webDir;
  const index = path.join(web, 'dist', 'index.html');
  const src = newest([path.join(web, 'src'), path.join(web, 'vite.config.js'), path.join(web, 'package.json'),
    path.join(web, 'index.html'), path.join(web, 'public'), path.join(cfg.app1.frontendDir, 'src')]);
  const built = mtime(index);
  if (built && src <= built) return { ok: true, built: false };
  if (!(await ensurePackages(web, onOut, onMsg))) {
    if (built) return { ok: true, built: false, warn: 'no se pudieron instalar los paquetes; sigue la pagina anterior' };
    return { ok: false, error: 'No se pudieron instalar los paquetes de la suite (npm install en 12.AltagraciaTradingSuite/web).' };
  }
  onMsg(built ? 'Armando la pagina de la suite con los cambios nuevos...' : 'Armando la pagina de la suite por primera vez...');
  if (await npm(['run', 'build'], web, onOut) && fs.existsSync(index)) return { ok: true, built: true };
  if (built) return { ok: true, built: false, warn: 'no se pudo armar la pagina nueva de la suite; sigue la anterior' };
  return { ok: false, error: 'No se pudo armar la pagina de la suite (npm run build en 12.AltagraciaTradingSuite/web).' };
}

/** Pagina de App 1: app1-web/dist con build_app1.mjs. */
async function ensureApp1Page(cfg, onOut, onMsg) {
  const index = path.join(cfg.app1.dist, 'index.html');
  const fe = cfg.app1.frontendDir;
  const src = newest([path.join(fe, 'src'), path.join(fe, 'index.html'), path.join(fe, 'package.json'), path.join(fe, 'public'),
    path.join(cfg.appDir, 'build_app1.mjs'), path.join(cfg.appDir, 'app1Config.js')]);
  const built = mtime(index);
  if (built && src <= built) return { ok: true, built: false };
  if (!(await ensurePackages(fe, onOut, onMsg))) {
    if (built) return { ok: true, built: false, warn: 'no se pudieron instalar los paquetes de App 1; sigue la pagina anterior' };
    return { ok: false, error: 'No se pudieron instalar los paquetes de App 1 (npm install en su frontend).' };
  }
  onMsg(built ? 'Armando la pagina de App 1 con los cambios nuevos...' : 'Armando la pagina de App 1 por primera vez...');
  const ok = await run(process.env.UNI_NODE || 'node', [path.join(cfg.appDir, 'build_app1.mjs'), cfg.app1.dist], { cwd: cfg.appDir, onOut });
  if (ok && fs.existsSync(index)) return { ok: true, built: true };
  if (built) return { ok: true, built: false, warn: 'no se pudo armar la pagina nueva de App 1; sigue la anterior' };
  return { ok: false, error: 'No se pudo armar la pagina de App 1 (node build_app1.mjs).' };
}

module.exports = { newest, ensureSuitePage, ensureApp1Page, run };
