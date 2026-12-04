/**
 * Los tres procesos de la app unificada, armados desde la configuracion.
 *
 *  - suite: servidor de 12.AltagraciaTradingSuite (python -B server/main.py), propio si lo lanza esta app.
 *  - app1:  backend de App 1 (uvicorn main:app), como su 1.start_backtester.bat, propio si lo lanza esta app.
 *  - bot:   3.TradingBot_Python (python main.py). Se lanza aparte del todo (detached) y nunca se cierra al salir:
 *           el bot vigila las posiciones y sus stops aunque la app este cerrada.
 */
const path = require('path');
const { Proc } = require('./procs.cjs');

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
    stopOnQuit: true,
    relaunchForeign: true, // otra app que lo tenia (la de escritorio de la suite) se cerro: se toma el relevo
    logDir,
  });
  const app1 = new Proc({
    name: 'app1',
    label: 'Backend de App 1',
    url: `${cfg.app1.origin}/api/status`,
    isOk: (r) => r.status === 200 && r.json !== null && typeof r.json === 'object',
    cmd: cfg.app1.python,
    args: ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', String(cfg.app1.port), ...(cfg.app1.reload ? ['--reload'] : [])],
    cwd: cfg.app1.backendDir,
    launch: cfg.app1.launch,
    stopOnQuit: true,
    relaunchForeign: true,
    logDir,
  });
  const bot = new Proc({
    name: 'bot',
    label: 'Bot',
    url: `${cfg.bot.url}/api/status`,
    isOk: (r) => r.status === 200 && r.json !== null && typeof r.json === 'object',
    cmd: cfg.bot.python,
    args: ['main.py'],
    cwd: path.dirname(cfg.bot.script),
    launch: cfg.bot.launch,
    stopOnQuit: false,
    detached: true,
    startTimeoutMs: 90000,
    logDir,
  });
  return { suite, app1, bot };
}

module.exports = { makeServices };
