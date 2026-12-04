// Capturas de la guía «Reglas nuevas con Sonnet» (04/12/2026). Abre la cocina del backtesting global de una copia
// aislada de App 1 en una ventana oculta (sesión en memoria, sin el perfil de nadie), pega dos estrategias de ejemplo y
// recorta cada pieza a 2x en img/. Antes: una copia del backend de App 1 en el 9100 con ORDERFLOW_STRATEGIES en una
// carpeta temporal, y la página en el 5180 apuntando a él (ver LEEME.md).
// Correr con el Electron de la suite: <electron.exe> docs/guias/reglas-con-sonnet/capturar.cjs
const path = require('node:path'); const fs = require('node:fs');
const { app, BrowserWindow, session } = require('electron');
app.commandLine.appendSwitch('force-device-scale-factor', '2');
const OUT = path.join(__dirname, 'img');
const URL = 'http://localhost:5180/?probador=1&symbol=BTCUSDT';
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// La respuesta de ejemplo de la IA: explicación y la estrategia (la de la guía)
const GOOD = `La armé con un contexto bajo la EMA 200, la zona en resistencias que la vela toca y un solo paso de 1 vela: rechazo, volumen alto con una fórmula y delta vendedor. Stop en el swing anterior, 2R.
\`\`\`json
${JSON.stringify({
  side: 'short', ctxWhen: 'last',
  ctx: [{ id: 'side', p: { line: 'e200', dir: 'favor' } }],
  zone: { picks: [{ type: 'kind', kind: 'sr', dir: 'favor' }], rel: 'in', atr: 0.5, when: 'last' },
  gat: [{ mode: 'all', min: 1, win: 1, blocks: [{ id: 'zrech', p: {} }, { id: 'fx', p: { f: 'volumen > 2 * media(ant(volumen, 1), 20)', dir: 'favor' } }, { id: 'delta', p: { min: 0, dir: 'favor' } }] }],
  links: [], exit: { stop: 'swing', atr: 1.5, buf: 0.1, rr: 2, maxAtr: 5, sizeMode: 'risk', amount: 10 }
}, null, 2)}
\`\`\``;
// Una con fallas, para los avisos: un bloque que no existe, una fórmula que no vale y sin salida
const BAD = `\`\`\`json
${JSON.stringify({ side: 'short', ctx: [{ id: 'rsi_bajo', p: {} }], gat: [{ blocks: [{ id: 'fx', p: { f: 'precio > ema(cierre, 50)' } }] }], links: [] })}
\`\`\``;

process.on('unhandledRejection', (e) => { console.log('ERROR', e && e.message); app.quit(); });
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1366, height: 2600, useContentSize: true, enableLargerThanScreen: true,
    webPreferences: { session: session.fromPartition('guia-sonnet') } });
  win.setContentSize(1366, 2600);
  const js = (code) => win.webContents.executeJavaScript(code);
  await win.loadURL(URL);
  await wait(3000);
  await js(`localStorage.setItem('help_tour_off', '1')`);
  await win.loadURL(URL);
  await wait(8000);
  await js(`window.confirm = () => true; window.__btn = (text) => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === text);
    window.__layer = (text) => [...document.querySelectorAll('.kt-layer')].find(l => (l.querySelector('.kt-layer-head')?.textContent || '').includes(text));
    window.__fill = (el, value) => { const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); };
    true`);
  const shot = async (name, expr, untilExpr, block = 'start') => {
    const rect = await js(`(() => { const a = ${expr}; if (!a) return null; a.scrollIntoView({ block: '${block}' });
      const r = a.getBoundingClientRect(); let b = r; ${untilExpr ? `const u = ${untilExpr}; if (u) b = u.getBoundingClientRect();` : ''}
      const pad = 6; return { x: Math.max(0, Math.floor(r.left - pad)), y: Math.max(0, Math.floor(r.top - pad)), width: Math.ceil(Math.max(r.right, b.right) - r.left + 2 * pad), height: Math.ceil(Math.max(r.bottom, b.bottom) - r.top + 2 * pad) }; })()`);
    if (!rect) { console.log('FALTA', name); return; }
    // Que la página quede quieta: la cocina sigue escribiendo su resumen y lo de arriba cambia de alto
    let again = rect;
    for (let k = 0; k < 20; k += 1) {
      await wait(700);
      const now = await js(`(() => { const a = ${expr}; a.scrollIntoView({ block: '${block}' }); const r = a.getBoundingClientRect(); let b = r; ${untilExpr ? `const u = ${untilExpr}; if (u) b = u.getBoundingClientRect();` : ''}
        const pad = 6; return { x: Math.max(0, Math.floor(r.left - pad)), y: Math.max(0, Math.floor(r.top - pad)), width: Math.ceil(Math.max(r.right, b.right) - r.left + 2 * pad), height: Math.ceil(Math.max(r.bottom, b.bottom) - r.top + 2 * pad) }; })()`);
      const same = JSON.stringify(now) === JSON.stringify(again);
      again = now;
      if (same && k > 0) break;
    }
    await wait(500);   // Que la vista ya movida esté pintada
    const img = await win.webContents.capturePage(again);
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('ok', name, again.width, again.height);
  };

  // 1. La sección Guardar con los botones nuevos
  await shot('guardar', `__layer('Guardar')`);
  // 2. La caja para pegar, con la respuesta de la IA
  await js(`__btn('Pegar estrategia (JSON)').click(); true`); await wait(500);
  await js(`__fill(document.querySelector('.kt-paste'), ${JSON.stringify(GOOD)}); true`); await wait(1500);
  await shot('pegar-caja', `__layer('Guardar')`);
  // 3. Abrir en la cocina: el aviso y las capas
  await js(`__btn('Abrir en la cocina').click(); true`); await wait(20000);
  await shot('pegada-aviso', `__layer('Guardar')`, null, 'end');
  await shot('pegada-capas', `__layer('Capa 1')`, `__layer('Capa 3')`);
  await shot('pegada-salida', `__layer('Capa 4')`, null, 'end');
  // 4. La fórmula: sus opciones, y con un error
  await js(`(() => { const chip = [...document.querySelectorAll('.kt-chip-box')].find(c => c.textContent.includes('órmula:')); chip.querySelector('button[aria-label="Opciones de este bloque"]').click(); return true; })()`);
  await wait(1500);
  await shot('formula-opciones', `document.querySelector('.kt-formula').closest('.kt-chip-box')`);
  await js(`document.querySelector('.kt-formula-box details').open = false; true`);
  await js(`__fill(document.querySelector('.kt-formula'), 'volumen > 2 * media(volumen)'); true`); await wait(300);
  await js(`__btn('Aplicar').click(); true`);
  for (let k = 0; k < 180 && await js(`!!__btn('Revisando…')`); k += 1) await wait(500);
  await wait(500);
  await shot('formula-error', `document.querySelector('.kt-formula').closest('.kt-chip-box')`);
  // 5. La familia en «Buscar un bloque»
  await js(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Abrir' && x.closest('.kt-layer')?.textContent.includes('Buscar un bloque')); b && b.click(); return true; })()`);
  await wait(1000);
  await js(`(() => { const i = document.querySelector('input[placeholder^="Buscar"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'Fórmula'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await wait(800);
  await shot('paleta-formula', `__layer('Buscar un bloque')`);
  // 6. Una respuesta con fallas: los avisos al pegar
  await js(`__btn('Pegar estrategia (JSON)').click(); true`); await wait(500);
  await js(`__fill(document.querySelector('.kt-paste'), ${JSON.stringify(BAD)}); true`); await wait(300);
  await js(`__btn('Abrir en la cocina').click(); true`);
  for (let k = 0; k < 180 && !(await js(`__layer('Guardar').textContent.includes('Ojo')`)); k += 1) await wait(500);
  await shot('pegada-fallas', `__layer('Guardar')`, null, 'end');
  app.quit();
});
