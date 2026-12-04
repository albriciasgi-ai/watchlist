// Capturas de la guía «La regla del laboratorio y las medidas» (04/12/2026): abre la página de muestra de la ficha en
// una ventana oculta (sesión en memoria, sin el perfil de nadie) y recorta cada pieza a 2x en img/.
// Antes: copiar muestra/muestra-ficha.html a 12.AltagraciaTradingSuite/web/ y muestra/muestraFicha.jsx a web/src/, armar
// web/src/muestraDatos.json (ver LEEME.md) y arrancar Vite en el 13051. Después, borrar esas tres copias.
// Correr con el Electron de la suite: <electron.exe> docs/guias/regla-y-medidas/capturar.cjs
const path = require('node:path'); const fs = require('node:fs');
const { app, BrowserWindow, session } = require('electron');
app.commandLine.appendSwitch('force-device-scale-factor', '2');
const OUT = path.join(__dirname, 'img');
const C = (cap, n) => `[data-cap=${cap}] .jv > :nth-child(${n})`;
const LIST = [
  ['regla-completa', '[data-cap=regla-lpt]'],
  ['regla-puntaje', C('regla-lpt', 1)], ['regla-marcos', C('regla-lpt', 2)], ['regla-donde', C('regla-lpt', 3)],
  ['regla-oi-volumen', C('regla-lpt', 4)], ['regla-vpa', C('regla-lpt', 5)],
  ['regla-inj-puntaje', C('regla-inj', 1)], ['regla-inj-marcos', C('regla-inj', 2)], ['regla-inj-donde', C('regla-inj', 3)], ['regla-inj-vpa', C('regla-inj', 5)],
  ['medidas-arriba', '[data-cap=medidas-lpt] > div > .ux-row', C('medidas-lpt', 2)],
  ['medidas-balance', C('medidas-lpt', 1)], ['medidas-leyenda', C('medidas-lpt', 2)],
  ...['contexto', 'tramo', 'volumen', 'respuesta', 'volatilidad', 'fvg', 'perfil', 'oi', 'orderflow', 'momento', 'libro', 'williams-smc',
    'ema', 'vwap', 'vpa', 'elementos-of', 'liquidaciones', 'hyperliquid', 'funding', 'btc', 'regimen'].map((g, i) => [`grupo-${g}`, C('medidas-lpt', i + 3)]),
  ['comparar-ema', C('comparar-lpt', 15)], ['comparar-contexto', C('comparar-lpt', 3)],
];
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 2000, height: 4200, useContentSize: true, enableLargerThanScreen: true,
    webPreferences: { offscreen: false, session: session.fromPartition('guia-temporal') } });
  win.setContentSize(2000, 4200);
  await win.loadURL('http://localhost:13051/muestra-ficha.html');
  await new Promise(r => setTimeout(r, 5000));
  for (const [name, sel, until] of LIST) {
    const rect = await win.webContents.executeJavaScript(`(() => { const a = document.querySelector(${JSON.stringify(sel)}); if (!a) return null;
      const r = a.getBoundingClientRect(); let b = r; ${until ? `const u = document.querySelector(${JSON.stringify(until)}); if (u) b = u.getBoundingClientRect();` : ''}
      const pad = 6; return { x: Math.floor(r.left - pad), y: Math.floor(r.top - pad), width: Math.ceil(Math.max(r.right, b.right) - r.left + 2 * pad), height: Math.ceil(Math.max(r.bottom, b.bottom) - r.top + 2 * pad) }; })()`);
    if (!rect) { console.log('FALTA', name, sel); continue; }
    const img = await win.webContents.capturePage(rect);
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('ok', name, rect.width, rect.height);
  }
  app.quit();
});
