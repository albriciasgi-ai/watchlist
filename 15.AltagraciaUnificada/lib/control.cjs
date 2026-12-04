/**
 * El control de los tres procesos desde la app unificada: lanzar, detener y reiniciar, y que hacer con cada uno al
 * salir. Funciona tambien con los que lanzo otra app o el usuario a mano: se encuentran por su puerto
 * (lib/sysproc.cjs) y solo se cierran si se reconocen.
 *
 * Seguridad:
 *  - detener o reiniciar pide confirmacion (confirm, que pone main.cjs); la del bot dice sus posiciones y si tienen stop;
 *  - un proceso detenido a mano queda asi (ajustes.json) hasta lanzarlo: ni la app ni su vigilancia lo relanzan;
 *  - lo que no se reconoce en el puerto no se toca, y se dice.
 *
 * No depende de Electron: las pruebas lo corren con node.
 */
const fs = require('fs');
const path = require('path');
const sysproc = require('./sysproc.cjs');
const { wait } = require('./procs.cjs');

const DEFAULT_EXIT = { suite: 'dejar', app1: 'cerrar', bot: 'dejar' };

class Control {
  /**
   * @param {object} o
   * @param {Record<string, import('./procs.cjs').Proc>} o.svc
   * @param {string} o.settingsFile
   * @param {(name:string, action:string)=>Promise<boolean>} [o.confirm]
   * @param {(msg:string)=>void} [o.log]
   * @param {object} [o.sys]  para las pruebas: { resolveTarget, killTree }
   */
  constructor({ svc, settingsFile, confirm = async () => true, log = () => {}, sys = sysproc }) {
    Object.assign(this, { svc, settingsFile, confirm, log, sys });
    this.settings = this.load();
    for (const [name, p] of Object.entries(svc)) {
      p.held = !!this.settings.held[name];
      p.on('held', () => this.setHeld(name, p.held));
      p.on('launched', () => this.rememberPid(name));
      p.on('spawned', () => this.rememberPid(name));
      p.on('adopt', () => { this.adopt(name).catch(() => {}); });
    }
  }

  load() {
    let s = {};
    try {
      if (fs.existsSync(this.settingsFile)) s = JSON.parse(fs.readFileSync(this.settingsFile, 'utf-8'));
    } catch (e) {
      this.log(`ajustes ilegibles (${e.message}): se usan los de fabrica`);
    }
    return { held: { ...(s.held || {}) }, onExit: { ...DEFAULT_EXIT, ...(s.onExit || {}) }, pids: { ...(s.pids || {}) } };
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.settingsFile), { recursive: true });
      const tmp = `${this.settingsFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.settings, null, 2));
      fs.renameSync(tmp, this.settingsFile);
    } catch (e) {
      this.log(`no se pudieron guardar los ajustes: ${e.message}`);
    }
  }

  setHeld(name, held) {
    if (!!this.settings.held[name] === !!held) return;
    if (held) this.settings.held[name] = true;
    else delete this.settings.held[name];
    this.save();
  }

  /** El pid de lo que lanzo esta app: asi lo reconoce como suyo aunque la app se reinicie. */
  rememberPid(name) {
    const p = this.svc[name];
    if (!p || !p.orphanPid) return;
    this.settings.pids[name] = p.orphanPid;
    this.save();
  }

  /**
   * Al arrancar: uno que ya corria y lo lanzo esta app en otra sesion (su pid guardado) vuelve a ser suyo.
   * Devuelve el proceso del puerto (o null).
   */
  async adopt(name) {
    const p = this.svc[name];
    if (!p || p.state !== 'en linea' || p.owned) return null;
    const t = await this.sys.resolveTarget(p.port, p.match);
    // Lo guardado es el pid del cmd que envuelve al proceso (lib/lanzador.cjs): el proceso es su hijo
    const saved = this.settings.pids[name];
    if (t.root && saved && (saved === t.root.pid || saved === t.root.ppid)) {
      p.owned = true;
      p.orphanPid = saved;
      // Lanzado por la primera version (03/12), sin consola: sin el cmd del lanzador como padre. Sus auxiliares
      // abren ventanas negras: main.cjs lo reinicia
      p.legacy = !(t.parent && /^cmd\.exe$/i.test(t.parent.name || ''));
      p.set('en linea', p.legacy ? 'lanzado por esta app sin consola (versión anterior): conviene reiniciarlo' : 'lanzado por esta app (en una sesión anterior)');
    }
    return t.root;
  }

  setOnExit(name, value) {
    if (!['dejar', 'cerrar'].includes(value) || !this.svc[name]) return;
    this.settings.onExit[name] = value;
    this.save();
    this.log(`${this.svc[name].label}: al salir, ${value === 'cerrar' ? 'se cierra' : 'sigue corriendo'}`);
  }

  /** Cierra lo que escucha en el puerto del proceso, si se reconoce. */
  async closePort(p) {
    await p.kill(); // el hijo propio, si lo hay
    const t = await this.sys.resolveTarget(p.port, p.match);
    if (t.owner && !t.root) return { ok: false, why: t.why };
    if (t.root) {
      this.log(`${p.label}: se cierra el pid ${t.root.pid} (${t.root.name}) con su arbol`);
      const k = await this.sys.killTree(t.root.pid);
      if (!k.ok) this.log(`${p.label}: taskkill: ${k.out}`);
    }
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (!(await p.check(2000)).up) return { ok: true };
      await wait(500);
    }
    return { ok: false, why: `sigue respondiendo en el puerto ${p.port} tras cerrarlo` };
  }

  async stop(name, { ask = true, hold = true } = {}) {
    const p = this.svc[name];
    if (!p) return { ok: false, why: 'proceso desconocido' };
    if (ask && !(await this.confirm(name, 'detener'))) return { ok: false, why: 'cancelado' };
    p.busy = true;
    if (hold) { p.held = true; this.setHeld(name, true); }
    try {
      p.set('deteniendo', '');
      const r = await this.closePort(p);
      if (!r.ok) {
        if (hold) { p.held = false; this.setHeld(name, false); }
        // Si sigue respondiendo (no se reconocio lo del puerto), sigue en linea: no es un error del proceso
        if ((await p.check(5000)).ok) p.set('en linea', `no se detuvo: ${r.why}`);
        else p.set('error', r.why);
        return r;
      }
      p.owned = false;
      p.set(hold ? 'detenido' : 'apagado', hold ? 'detenido a mano: no se relanza hasta «Lanzar»' : '');
      return { ok: true };
    } finally {
      p.busy = false;
    }
  }

  async launch(name) {
    const p = this.svc[name];
    if (!p) return false;
    p.held = false;
    this.setHeld(name, false);
    p.quitting = false;
    return p.ensure({ force: true });
  }

  async restart(name, { ask = true } = {}) {
    const p = this.svc[name];
    if (!p) return { ok: false, why: 'proceso desconocido' };
    if (ask && !(await this.confirm(name, 'reiniciar'))) return { ok: false, why: 'cancelado' };
    const r = await this.stop(name, { ask: false, hold: false });
    if (!r.ok) return r;
    return { ok: await this.launch(name) };
  }

  /** Cuando arranco el proceso que escucha en su puerto (ms), o 0 si no se sabe. */
  async startedAt(name) {
    const p = this.svc[name];
    const t = await this.sys.resolveTarget(p.port, p.match);
    return t.root ? t.root.created || 0 : 0;
  }

  /**
   * Al salir: se cierran los que piden cerrarse y los lanzo esta app (el bot, con su confirmacion). Uno lanzado por
   * otro (el App 1 de su .bat, por ejemplo) no se cierra al salir: se detiene a mano desde su menu. Los demas siguen
   * y no se relanzan.
   */
  async onQuit() {
    for (const p of Object.values(this.svc)) p.quitting = true;
    const jobs = [];
    for (const [name, p] of Object.entries(this.svc)) {
      if (this.settings.onExit[name] !== 'cerrar') continue;
      if (!p.owned || (p.state !== 'en linea' && !p.child && !p.orphanPid)) continue;
      if (name === 'bot' && !(await this.confirm(name, 'cerrar al salir'))) continue;
      jobs.push(this.closePort(p).then((r) => this.log(`${p.label}: al salir, ${r.ok ? 'cerrado' : `no se cerro (${r.why})`}`)));
    }
    await Promise.all(jobs);
  }
}

module.exports = { Control, DEFAULT_EXIT };
