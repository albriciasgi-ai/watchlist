/**
 * Los procesos del sistema detras de un puerto: quien escucha, sus padres y cuando arranco. Sirve para manejar desde
 * la app unificada un proceso que no lanzo ella (la suite que dejo corriendo otra app, el bot lanzado a mano).
 *
 * Seguridad: solo se cierra un proceso que pasa su comprobacion (match): un Python con el script esperado. Nunca se
 * cierra lo que no se reconoce. Se cierra desde el ancestro mas alto que tambien pasa la comprobacion (el vigilante
 * de uvicorn --reload, por ejemplo), con todo su arbol.
 */
const { execFile } = require('child_process');

const PS_SCRIPT = (port) => `
$ErrorActionPreference = 'SilentlyContinue'
$c = Get-NetTCPConnection -State Listen -LocalPort ${Number(port)} | Select-Object -First 1
if (-not $c) { '[]'; exit }
$all = @{}; Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,ExecutablePath,CommandLine,CreationDate | ForEach-Object { $all[[int]$_.ProcessId] = $_ }
$out = @(); $id = [int]$c.OwningProcess; $seen = @{}
for ($i = 0; $i -lt 4 -and $id -gt 0 -and -not $seen[$id]; $i++) {
  $seen[$id] = $true
  $p = $all[$id]
  if (-not $p) { break }
  $out += [pscustomobject]@{ pid = [int]$p.ProcessId; ppid = [int]$p.ParentProcessId; name = $p.Name; exe = $p.ExecutablePath; cmd = $p.CommandLine; created = if ($p.CreationDate) { ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() } else { 0 } }
  $id = [int]$p.ParentProcessId
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 3
`;

function ps(script, timeoutMs = 20000) {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => resolve(err ? null : String(stdout || '').trim()));
  });
}

/** El proceso que escucha en el puerto y sus padres (hasta 3), del mas cercano al mas lejano. [] si nadie escucha. */
async function portChain(port) {
  if (process.platform !== 'win32') return [];
  const out = await ps(PS_SCRIPT(port));
  if (!out) return [];
  try {
    const j = JSON.parse(out);
    return Array.isArray(j) ? j : [j];
  } catch {
    return [];
  }
}

/**
 * Lo que se cerraria para liberar el puerto: el dueno reconocido y su ancestro reconocido mas alto.
 * @returns {{ root: object|null, owner: object|null, parent: object|null, why: string }}
 */
async function resolveTarget(port, match) {
  const chain = await portChain(port);
  if (!chain.length) return { root: null, owner: null, why: 'nadie escucha en el puerto' };
  const owner = chain[0];
  if (!match(owner)) {
    return { root: null, owner, why: `el puerto ${port} lo tiene ${owner.name || 'otro programa'} (pid ${owner.pid}), que no se reconoce: no se toca` };
  }
  let i = 0;
  while (i + 1 < chain.length && match(chain[i + 1])) i += 1;
  // parent: el padre vivo del proceso reconocido (el cmd del lanzador, la app que lo lanzo...) o null
  return { root: chain[i], owner, parent: chain[i + 1] || null, why: '' };
}

/**
 * Los cmd del lanzador (lib/lanzador.cjs) que tienen abierto este registro (`>> "registro"`): el proceso que escribe
 * en el. Sirve para reconocer uno lanzado por esta app que sigue vivo pero ya no responde (04/12: el servidor de la
 * suite dejo de escuchar y la app espero 2 minutos su «arranque en curso»). [] si no hay ninguno o no se sabe.
 * @returns {Promise<{pid:number, created:number, cmd:string}[]>}
 */
async function logHolders(logFile) {
  if (process.platform !== 'win32' || !logFile) return [];
  const needle = String(logFile).toLowerCase().replace(/'/g, "''");
  const out = await ps(`
$ErrorActionPreference = 'SilentlyContinue'
$r = @(Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" -Property ProcessId,CommandLine,CreationDate | Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains('${needle}') } | ForEach-Object { [pscustomobject]@{ pid = [int]$_.ProcessId; cmd = $_.CommandLine; created = if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { 0 } } })
ConvertTo-Json -InputObject $r -Compress -Depth 3
`);
  if (!out) return [];
  try {
    const j = JSON.parse(out);
    return (Array.isArray(j) ? j : [j]).filter((h) => h && h.pid && h.pid !== process.pid);
  } catch {
    return [];
  }
}

function killTree(pid) {
  return new Promise((resolve) => {
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, (err, stdout, stderr) => resolve({ ok: !err, out: String(stdout || stderr || '').trim() }));
  });
}

/** Comprobaciones: un Python (o el Node de las pruebas) con lo que se espera en su linea de comando. */
const isPython = (p) => /python(w)?(\d+(\.\d+)?)?\.exe$/i.test(p.name || '') || /python/i.test(p.exe || '');
const cmdHas = (p, ...parts) => parts.every((x) => String(p.cmd || '').toLowerCase().includes(x.toLowerCase()));

const matchers = {
  suite: (p) => isPython(p) && cmdHas(p, 'main.py'),
  app1: (p) => isPython(p) && (cmdHas(p, 'uvicorn', 'main:app') || cmdHas(p, 'multiprocessing') || cmdHas(p, 'spawn_main')),
  bot: (p) => isPython(p) && cmdHas(p, 'main.py'),
};

module.exports = { portChain, resolveTarget, logHolders, killTree, matchers, isPython };
