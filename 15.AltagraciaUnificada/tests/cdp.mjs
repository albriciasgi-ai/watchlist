// Maneja la app de prueba por su puerto de depuracion (9560), sin instalar nada.
// Uso:
//   node tests/cdp.mjs lista
//   node tests/cdp.mjs eval <parte de la url> "<expresion>"
//   node tests/cdp.mjs foto <parte de la url> <archivo.png>
const PORT = process.env.UNI_CDP_PORT || 9560;
const [cmd, match, arg] = process.argv.slice(2);

const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
if (cmd === 'lista') {
  for (const t of targets) console.log(`${t.type.padEnd(8)} ${t.url}`);
  process.exit(0);
}
const t = targets.find((x) => x.type === 'page' && x.url.includes(match));
if (!t) {
  console.error(`sin pagina con «${match}»`);
  process.exit(1);
}
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
await new Promise((r) => { ws.onopen = r; });
const send = (method, params = {}) => new Promise((resolve) => { id += 1; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });

if (cmd === 'eval') {
  const r = await send('Runtime.evaluate', { expression: arg, awaitPromise: true, returnByValue: true });
  console.log(JSON.stringify(r.result.result.value ?? r.result.result.description ?? r.result, null, 1));
} else if (cmd === 'foto') {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(arg, Buffer.from(r.result.data, 'base64'));
  console.log(`foto: ${arg}`);
}
ws.close();
