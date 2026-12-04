/**
 * Los procesos que usa la app unificada: el servidor de la suite, el backend de App 1 y el bot.
 *
 * Cada uno se busca primero en su puerto: si ya responde, se usa sin tocarlo (no es "propio"). Si no responde y
 * se permite lanzarlo, se lanza sin ventana, con su salida en data/<nombre>.log. Un proceso propio que se cae se
 * vuelve a lanzar (hasta 5 veces en 10 minutos). Al salir se cierran solo los propios que lo piden (stopOnQuit):
 * el bot nunca, porque protege las posiciones abiertas aunque la app este cerrada.
 *
 * No depende de Electron: las pruebas lo corren con node.
 */
const { spawn, execFile } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { launchOrphan } = require('./lanzador.cjs');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET a una direccion local. Devuelve { up, status, json } sin lanzar nunca. */
function getJson(url, timeoutMs = 5000) {
  return new Promise((resolve) => {
    let req;
    try {
      req = http.get(url, { timeout: timeoutMs }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { if (body.length < 1e6) body += c; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(body); } catch { json = null; }
          resolve({ up: true, status: res.statusCode, json });
        });
      });
    } catch {
      resolve({ up: false, status: 0, json: null });
      return;
    }
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', () => resolve({ up: false, status: 0, json: null }));
  });
}

const MAX_LOG = 20 * 1024 * 1024;

function rotate(file) {
  try {
    if (fs.statSync(file).size > MAX_LOG) fs.renameSync(file, `${file}.1`);
  } catch { /* sin registro todavia */ }
}

/** Cierra un proceso con sus hijos (uvicorn --reload lanza otro proceso). */
function killTree(pid) {
  return new Promise((resolve) => {
    if (!pid) return resolve();
    if (process.platform === 'win32') {
      execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, () => resolve());
    } else {
      try { process.kill(-pid, 'SIGTERM'); } catch { try { process.kill(pid, 'SIGTERM'); } catch { /* ya cerrado */ } }
      resolve();
    }
  });
}

class Proc extends EventEmitter {
  /**
   * @param {object} o
   * @param {string} o.name        clave corta (suite, app1, bot): nombre del registro
   * @param {string} o.label       nombre para mostrar
   * @param {string} o.url         direccion de su prueba de salud
   * @param {(r:{status:number,json:any})=>boolean} o.isOk  la respuesta es la de este proceso
   * @param {string} o.cmd, o.cwd; @param {string[]} o.args; @param {object} o.env
   * @param {boolean} o.launch     se puede lanzar si no responde
   * @param {boolean} o.stopOnQuit se cierra al salir si lo lanzo esta app
   * @param {boolean} o.detached   sigue vivo aunque la app se cierre
   * @param {boolean} [o.relaunchForeign] tambien relanza uno que no lanzo esta app si deja de responder
   * @param {string} o.logDir
   * @param {number} [o.startTimeoutMs]
   * @param {(logFile:string)=>Promise<{pid:number,created:number}[]>} [o.findHolders] quien tiene abierto su registro
   * @param {boolean} [o.deafRestart] uno propio vivo que no responde al arrancar la app se cierra y se relanza solo
   * @param {number} [o.deafAfterMs]  desde cuando un arranque en curso ya no lo es (de fabrica, 90 s)
   */
  constructor(o) {
    super();
    Object.assign(this, { startTimeoutMs: 120000, detached: false, stopOnQuit: true, relaunchForeign: false, launchable: true, held: false, legacy: false, orphan: false, orphanPid: null, port: 0, match: () => false, env: {}, findHolders: null, deafRestart: false, deafAfterMs: 90000, deafCheckMs: 3000 }, o);
    this.logFile = path.join(this.logDir, `${this.name}.log`);
    this.state = 'desconocido';
    this.detail = '';
    this.child = null;
    this.owned = false;
    this.quitting = false;
    this.restarts = [];
    this.busy = false;
  }

  set(state, detail = '') {
    if (state === this.state && detail === this.detail) return;
    this.state = state;
    this.detail = detail;
    this.emit('state', this.info());
  }

  info() {
    return { name: this.name, label: this.label, state: this.state, detail: this.detail, owned: this.owned, url: this.url, log: this.logFile };
  }

  async check(timeoutMs = 5000) {
    const r = await getJson(this.url, timeoutMs);
    return { ...r, ok: r.up && this.isOk(r) };
  }

  spawnChild() {
    if (path.isAbsolute(this.cmd) && !fs.existsSync(this.cmd)) {
      throw new Error(`No existe ${this.cmd}. Ponlo en config/unificada.json.`);
    }
    fs.mkdirSync(this.logDir, { recursive: true });
    rotate(this.logFile);
    const fd = fs.openSync(this.logFile, 'a');
    fs.writeSync(fd, `\n===== ${new Date().toISOString()} lanzado por la app unificada: ${this.cmd} ${this.args.join(' ')} =====\n`);
    const child = spawn(this.cmd, this.args, {
      cwd: this.cwd,
      windowsHide: true,
      detached: this.detached,
      env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8', ...this.env },
      stdio: ['ignore', fd, fd],
    });
    fs.closeSync(fd);
    if (this.detached) child.unref();
    child.on('error', (e) => this.emit('log', `${this.label}: error al lanzar: ${e.message}`));
    child.on('exit', (code) => {
      if (this.child !== child) return;
      this.child = null;
      if (this.quitting) return;
      this.emit('log', `${this.label} se cerró (código ${code})`);
      this.set('caido', `se cerró (código ${code})`);
      this.relaunch(`se cerró (código ${code})`);
    });
    this.child = child;
    this.owned = true;
    return child;
  }

  /**
   * Lanzado por lib/lanzador.cjs: el proceso queda sin padre vivo, fuera del arbol de la app («Finalizar tarea» sobre
   * la app no lo cierra), con una consola oculta. No hay objeto del hijo: se sigue por su pid (el del cmd que lo
   * envuelve) y por su puerto.
   */
  async spawnOrphan() {
    if (path.isAbsolute(this.cmd) && !fs.existsSync(this.cmd)) {
      throw new Error(`No existe ${this.cmd}. Ponlo en config/unificada.json.`);
    }
    fs.mkdirSync(this.logDir, { recursive: true });
    // Registro ocupado: otro arranque de este proceso lo tiene abierto (03/12: la ventana se reinicio mientras la
    // suite arrancaba y la nueva intento lanzar otra). start() lo espera en lugar de lanzar otro
    try {
      fs.closeSync(fs.openSync(this.logFile, 'a'));
    } catch (e) {
      if (e.code === 'EBUSY' || e.code === 'EPERM') {
        const err = new Error('su registro esta ocupado: otro arranque en curso');
        err.code = 'LOG_BUSY';
        throw err;
      }
      throw e;
    }
    rotate(this.logFile);
    fs.appendFileSync(this.logFile, `
===== ${new Date().toISOString()} lanzado por la app unificada: ${this.cmd} ${this.args.join(' ')} =====
`);
    let out;
    try {
      out = await launchOrphan({ cmd: this.cmd, args: this.args, cwd: this.cwd, log: this.logFile, env: this.env });
    } catch (e) {
      throw new Error(`No se pudo lanzar: ${e.message}`);
    }
    if (out.skipped && out.skipped.length) this.emit('log', `${this.label}: variables no pasadas (caracteres especiales): ${out.skipped.join(', ')}`);
    this.orphanPid = out.pid;
    this.owned = true;
    this.legacy = false;
    this.emit('spawned'); // el pid se guarda ya: un reinicio de la ventana mientras arranca lo reconoce como propio
    return { pid: out.pid };
  }

  /**
   * Otro arranque de este proceso esta en curso: se espera a que responda, sin lanzar otro.
   *
   * 04/12: el registro tambien lo tiene abierto uno lanzado por esta app que sigue vivo pero ya no escucha (el servidor
   * de la suite tras un WinError 64): la app esperaba sus 2 minutos y terminaba en error. Ahora se mira quien lo tiene
   * (findHolders): si arranco hace mas de deafAfterMs y no responde, no es un arranque en curso. Con deafRestart (la
   * suite y App 1) se cierra y se lanza de nuevo; sin el (el bot) se dice enseguida y «Reiniciar» lo resuelve.
   */
  async waitOther({ deafChecked = false } = {}) {
    this.set('arrancando', 'otro arranque en curso: se espera');
    const deadline = Date.now() + this.startTimeoutMs;
    let nextLook = deafChecked || !this.findHolders ? Infinity : Date.now() + this.deafCheckMs;
    while (Date.now() < deadline && !this.quitting) {
      if ((await this.check(5000)).ok) {
        this.set('en linea', 'ya corría: se usa sin tocarlo');
        this.emit('adopt');
        return true;
      }
      if (Date.now() >= nextLook) {
        nextLook = Date.now() + 10000;
        const deaf = await this.deafHolder();
        if (deaf) return this.onDeaf(deaf);
      }
      await wait(1000);
    }
    if (!this.quitting) this.set('error', `no respondió el arranque en curso; mira ${this.logFile}`);
    return false;
  }

  /** El proceso lanzado por esta app que tiene el registro abierto desde hace mas de deafAfterMs, o null. */
  async deafHolder() {
    let hs = [];
    try { hs = (await this.findHolders(this.logFile)) || []; } catch { hs = []; }
    const now = Date.now();
    const old = hs.filter((h) => h.created && now - h.created > this.deafAfterMs);
    if (!old.length || old.length !== hs.length) return null; // alguno es reciente: es un arranque en curso
    return old.sort((a, b) => a.created - b.created)[0];
  }

  async onDeaf(h) {
    const since = new Date(h.created).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    const what = `sigue vivo desde las ${since} (pid ${h.pid}) pero no responde`;
    // Es de esta app (su cmd escribe en este registro): se reconoce como propio, asi kill() y «Reiniciar» lo cierran
    this.orphanPid = h.pid;
    this.owned = true;
    this.emit('spawned');
    if (!this.deafRestart) {
      this.set('error', `${what}: «Reiniciar» lo cierra y lo lanza de nuevo`);
      return false;
    }
    this.emit('log', `${this.label}: ${what}: se cierra y se lanza de nuevo`);
    this.set('arrancando', `${what}: se cierra y se lanza de nuevo`);
    await this.kill();
    // El registro queda libre al cerrarse el cmd
    for (let i = 0; i < 20; i += 1) {
      try { fs.closeSync(fs.openSync(this.logFile, 'a')); break; } catch { await wait(500); }
    }
    return this.start({ deafChecked: true });
  }

  alive(pid) {
    try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
  }

  async waitUp(child) {
    const deadline = Date.now() + this.startTimeoutMs;
    let exited = false;
    if (typeof child.once === 'function') child.once('exit', () => { exited = true; });
    while (Date.now() < deadline) {
      if (typeof child.once !== 'function' && !this.alive(child.pid)) exited = true;
      if (exited || this.quitting) return false;
      if ((await this.check(5000)).ok) return true;
      await wait(700);
    }
    return false;
  }

  /**
   * Lo deja corriendo: lo usa si ya responde o lo lanza. Devuelve true si quedo en linea.
   * Uno detenido a mano (held) no se lanza solo: solo con force (el boton «Lanzar»).
   */
  async ensure({ force = false } = {}) {
    this.set('buscando', this.url);
    const r = await this.check(20000);
    if (r.ok) {
      this.owned = false;
      this.set('en linea', 'ya corría: se usa sin tocarlo');
      return true;
    }
    if (r.up) {
      this.set('error', `el puerto responde ${r.status}, pero no responde como «${this.label}»`);
      return false;
    }
    if (this.held && !force) {
      this.set('detenido', 'detenido a mano: no se relanza hasta «Lanzar»');
      return false;
    }
    if (!this.launchable || (!this.launch && !force)) {
      this.set('apagado', this.launchable ? 'no responde y esta app no lo lanza sola' : 'no responde y esta app no puede lanzarlo');
      return false;
    }
    return this.start();
  }

  async start({ deafChecked = false } = {}) {
    this.set('arrancando', `${path.basename(this.cmd)} ${this.args.join(' ')}`);
    let child;
    try {
      child = this.orphan ? await this.spawnOrphan() : this.spawnChild();
    } catch (e) {
      if (e.code === 'LOG_BUSY') return this.waitOther({ deafChecked });
      this.set('error', e.message);
      return false;
    }
    if (await this.waitUp(child)) {
      this.set('en linea', 'lanzado por esta app');
      this.emit('launched');
      return true;
    }
    if (!this.quitting) {
      await this.kill();
      this.set('error', `no respondió; mira ${this.logFile}`);
    }
    return false;
  }

  async relaunch(why) {
    if (this.quitting || this.busy || this.held || !this.launchable) return;
    const now = Date.now();
    this.restarts = this.restarts.filter((t) => now - t < 10 * 60000);
    if (this.restarts.length >= 5) {
      this.set('error', `se cayó 5 veces en 10 minutos (${why}); no se relanza. Mira ${this.logFile}`);
      return;
    }
    this.restarts.push(now);
    this.busy = true;
    try {
      await wait(3000);
      if (this.quitting) return;
      if ((await this.check(5000)).ok) {
        this.set('en linea', 'otro lo levantó');
        return;
      }
      this.emit('log', `${this.label}: se vuelve a lanzar (${why})`);
      if (await this.start()) this.emit('back');
    } finally {
      this.busy = false;
    }
  }

  /** Revision periodica: un proceso que deja de responder se marca, y se relanza si es propio o se permite. */
  async poll() {
    if (this.quitting || this.busy || ['arrancando', 'buscando', 'deteniendo'].includes(this.state)) return;
    const r = await this.check(8000);
    if (this.held) {
      // Detenido a mano, pero alguien lo lanzo por fuera: se usa, y deja de estar detenido
      if (r.ok) {
        this.held = false;
        this.emit('held');
        this.owned = false;
        this.set('en linea', 'lo lanzó otro');
      }
      return;
    }
    if (r.ok) {
      this.silent = 0;
      if (this.state !== 'en linea') {
        this.set('en linea', this.owned ? 'lanzado por esta app' : 'ya corría: se usa sin tocarlo');
        this.emit('back');
      }
      return;
    }
    const living = this.child || (this.orphanPid && this.alive(this.orphanPid));
    if (living) {
      // Vive pero no responde: puede estar ocupado, asi que no se cierra solo. Tras 3 revisiones (unos 30 s) la barra
      // lo dice, y «Reiniciar» lo cierra y lo lanza (04/12: antes seguia en verde aunque ya no escuchara)
      this.silent = (this.silent || 0) + 1;
      if (this.silent >= 3 && this.state === 'en linea') this.set('caido', 'sigue vivo pero no responde: «Reiniciar» lo cierra y lo lanza de nuevo');
      return;
    }
    if (this.state === 'en linea') {
      // Uno propio se relanza; uno ajeno solo si lo permite (relaunchForeign): el bot ajeno pudo cerrarlo el
      // usuario a proposito, y entonces solo se marca y la barra ofrece lanzarlo
      if (this.owned || this.relaunchForeign) {
        this.set('caido', 'dejó de responder');
        this.relaunch('dejó de responder');
      } else {
        this.set('caido', 'dejó de responder (no lo lanzó esta app)');
      }
    }
  }

  async kill() {
    const child = this.child;
    this.child = null;
    if (child && child.exitCode === null) await killTree(child.pid);
    const pid = this.orphanPid;
    this.orphanPid = null;
    if (pid && this.alive(pid)) await killTree(pid);
  }

  async stop() {
    this.quitting = true;
    if (this.owned && this.stopOnQuit) await this.kill();
  }
}

module.exports = { Proc, getJson, killTree, wait };
