/**
 * Lanzar un proceso suelto: sin padre vivo y fuera del grupo de la app. Ni «Finalizar tarea» sobre la app ni su caida
 * lo cierran. Lo usan el servidor de la suite, el bot y el backend de App 1 (lib/procs.cjs, orphan).
 *
 * En Windows lo crea WMI (Win32_Process.Create), con una consola OCULTA: un `cmd /c` que fija el entorno, lanza el
 * proceso y pasa su salida al registro. Los programas que lance ese proceso (la suite lanza la bajada de la nube cada
 * minuto, el grabador...) heredan esa consola oculta.
 * 03/12: la primera version lo lanzaba desprendido (DETACHED_PROCESS), sin consola; cada auxiliar de la suite abria
 * entonces una consola nueva y visible: ventanas negras cada minuto.
 *
 * El entorno de un proceso creado por WMI es el del usuario, no el de la app: se pasan con `set` las variables que hacen
 * falta (las del proceso, las PYTHON* y las SUITE_* de la app, que usan las pruebas).
 */
const { execFile, spawn } = require('child_process');
const fs = require('fs');

const UNSAFE = /["%&|<>^\r\n]/;

const q = (s) => `"${String(s)}"`;

/** La linea de cmd: fija el entorno y lanza, con la salida al registro. Devuelve { line, skipped }. */
function cmdLine({ cmd, args, log, env }) {
  const sets = [];
  const skipped = [];
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined || v === null) continue;
    if (UNSAFE.test(k) || UNSAFE.test(String(v)) || /[=\s]/.test(k)) { skipped.push(k); continue; }
    sets.push(`set "${k}=${v}"`);
  }
  for (const a of [cmd, ...args, log]) if (String(a).includes('"')) throw new Error(`argumento con comillas: ${a}`);
  const run = `${[cmd, ...args].map(q).join(' ')} >> ${q(log)} 2>&1`;
  return { line: `cmd.exe /d /s /c "${[...sets, run].join(' & ')}"`, skipped };
}

/** El entorno que se pasa: el del proceso, mas PYTHON* y SUITE_* de la app. */
function launchEnv(extra) {
  const env = { PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' };
  for (const [k, v] of Object.entries(process.env)) if (/^SUITE_/.test(k)) env[k] = v;
  return { ...env, ...extra };
}

const PS = `
$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $env:UNI_WMI_CMD; CurrentDirectory = $env:UNI_WMI_CWD; ProcessStartupInformation = $si }
"$($r.ReturnValue) $($r.ProcessId)"
`;

/**
 * Lanza y devuelve { pid } (el del cmd que lo envuelve, que vive mientras viva el proceso) o lanza un error.
 * @param {{cmd:string, args:string[], cwd:string, log:string, env:object}} o
 */
function launchOrphan(o) {
  const env = launchEnv(o.env || {});
  if (process.platform !== 'win32') {
    const fd = fs.openSync(o.log, 'a');
    const c = spawn(o.cmd, o.args, { cwd: o.cwd, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', fd, fd] });
    c.unref();
    return Promise.resolve({ pid: c.pid, skipped: [] });
  }
  const { line, skipped } = cmdLine({ ...o, env });
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS], {
      windowsHide: true, timeout: 30000, env: { ...process.env, UNI_WMI_CMD: line, UNI_WMI_CWD: o.cwd },
    }, (err, stdout) => {
      if (err) return reject(new Error(`WMI no respondio: ${err.message}`));
      const [code, pid] = String(stdout).trim().split(/\s+/).map(Number);
      if (code !== 0 || !pid) return reject(new Error(`WMI no pudo crear el proceso (codigo ${code})`));
      resolve({ pid, skipped });
    });
  });
}

module.exports = { launchOrphan, cmdLine, launchEnv };
