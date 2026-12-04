/**
 * Lanzador intermedio: lanza un proceso desprendido y termina enseguida, para que el proceso quede sin padre vivo.
 * Asi no forma parte del arbol de la app: «Finalizar tarea» o «Finalizar arbol de procesos» sobre la app no lo
 * cierra, ni la caida de la app. Lo usan el servidor de la suite, el bot y el backend de App 1 (lib/procs.cjs).
 *
 * Uso interno: node lanzador.cjs <JSON en base64 con { cmd, args, cwd, log }>. Escribe { pid } o { error } y sale.
 * El entorno es el de este proceso (lo pone quien lo lanza).
 */
const { spawn } = require('child_process');
const fs = require('fs');

let o;
try {
  o = JSON.parse(Buffer.from(process.argv[2] || '', 'base64').toString('utf-8'));
} catch (e) {
  process.stdout.write(JSON.stringify({ error: `argumentos ilegibles: ${e.message}` }));
  process.exit(2);
}
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE; // solo para este lanzador
const fd = fs.openSync(o.log, 'a');
const child = spawn(o.cmd, o.args, { cwd: o.cwd, env, detached: true, windowsHide: true, stdio: ['ignore', fd, fd] });
child.on('error', (e) => {
  process.stdout.write(JSON.stringify({ error: e.message }));
  process.exit(1);
});
child.on('spawn', () => {
  process.stdout.write(JSON.stringify({ pid: child.pid }));
  child.unref();
  process.exit(0);
});
