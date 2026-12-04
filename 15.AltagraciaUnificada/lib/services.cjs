/**
 * Los tres procesos de la app unificada, armados desde la configuracion.
 *
 *  - suite: servidor de 12.AltagraciaTradingSuite (python -B server/main.py).
 *  - app1:  backend de App 1 (uvicorn main:app), como su 1.start_backtester.bat.
 *  - bot:   3.TradingBot_Python (python main.py).
 *
 * Los tres se lanzan desprendidos (detached): si la app se cae o se cierra a la fuerza, siguen. Al salir, cada uno se
 * cierra o sigue segun «Al salir» (lib/control.cjs): de fabrica, la suite y el bot siguen y App 1 se cierra.
 */
const path = require('path');
const { Proc } = require('./procs.cjs');
const { matchers, logHolders } = require('./sysproc.cjs');

function makeServices(cfg) {
  const logDir = path.join(cfg.dataDir, 'registros');
  const suite = new Proc({
    name: 'suite',
    label: 'Servidor de la suite',
    url: `${cfg.suite.origin}/api/suite/status`,
    isOk: (r) => r.status === 200 && r.json && r.json.success === true,
    cmd: cfg.suite.python,
    args: ['-B', cfg.suite.script],
    cwd: cfg.suite.dir,
    env: { SUITE_PORT: String(cfg.suite.port) },
    launch: cfg.suite.launch,
    port: cfg.suite.port,
    match: matchers.suite,
    detached: true,
    orphan: true, // por lib/lanzador.cjs: fuera del arbol de la app
    relaunchForeign: true, // otra app que lo tenia (la de escritorio de la suite) se cerro: se toma el relevo
    findHolders: logHolders,
    deafRestart: true, // vivo pero sin responder al abrir la app: se cierra y se lanza (04/12)
    logDir,
  });
  const app1 = new Proc({
    name: 'app1',
    label: 'Backend de App 1',
    url: `${cfg.app1.origin}/api/status`,
    isOk: (r) => r.status === 200 && r.json !== null && r.json.status === 'ok',
    cmd: cfg.app1.python,
    args: ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', String(cfg.app1.port), ...(cfg.app1.reload ? ['--reload'] : [])],
    cwd: cfg.app1.backendDir,
    launch: cfg.app1.launch,
    port: cfg.app1.port,
    match: matchers.app1,
    detached: true,
    orphan: true, // por lib/lanzador.cjs: fuera del arbol de la app
    relaunchForeign: true,
    findHolders: logHolders,
    deafRestart: true,
    logDir,
  });
  const bot = new Proc({
    name: 'bot',
    label: 'Bot',
    url: `${cfg.bot.url}/api/status`,
    isOk: (r) => r.status === 200 && r.json !== null && r.json.status === 'online',
    cmd: cfg.bot.python,
    args: ['main.py'],
    cwd: path.dirname(cfg.bot.script),
    launch: cfg.bot.launch,
    launchable: cfg.bot.launchable,
    port: parseInt(new URL(cfg.bot.url).port || '80', 10),
    match: matchers.bot,
    detached: true,
    orphan: true, // por lib/lanzador.cjs: fuera del arbol de la app
    startTimeoutMs: 90000,
    findHolders: logHolders, // el bot vivo que no responde se dice enseguida, pero no se cierra solo
    logDir,
  });
  return { suite, app1, bot };
}

module.exports = { makeServices };
