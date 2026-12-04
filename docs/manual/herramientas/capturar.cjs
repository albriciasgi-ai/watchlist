/**
 * Toma las capturas del manual (03/12/2026, docs/PLAN_MANUALES.md §6) y el lugar de cada número.
 *
 *   node docs/manual/herramientas/capturar.cjs [archivo.png ...]
 *
 * Lee docs/manual/img/LISTA.json. Por captura: la dirección, los pasos (esperar, clic, escribir, JS) y qué elemento de la
 * página lleva cada número. Guarda img/<archivo>.png y img/<archivo>.marks.json. Corre con Electron, en una ventana oculta
 * de 1366×768 con una sesión en memoria (sin el perfil de nadie). Las direcciones son las de las copias aisladas de las
 * apps: nunca la cuenta ni el bot del usuario.
 *
 * Electron: ELECTRON_EXE, o el de 12.AltagraciaTradingSuite/desktop de esta carpeta o de la carpeta principal del repositorio.
 */
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '../../..');
// Las guías de indicadores (04/12/2026) usan esta misma herramienta con su propia carpeta: CAPTURAS_DIR=<carpeta img>
const IMG = process.env.CAPTURAS_DIR ? path.resolve(process.env.CAPTURAS_DIR) : path.join(ROOT, 'docs', 'manual', 'img');

function findElectron() {
  if (process.env.ELECTRON_EXE) return process.env.ELECTRON_EXE;
  const rel = path.join('12.AltagraciaTradingSuite', 'desktop', 'node_modules', 'electron', 'dist', 'electron.exe');
  const here = path.join(ROOT, rel);
  if (fs.existsSync(here)) return here;
  // Un worktree vive en <repo>/.claude/worktrees/<nombre>: se busca el de la carpeta principal
  const main = ROOT.includes(`${path.sep}.claude${path.sep}worktrees${path.sep}`) ? ROOT.split(`${path.sep}.claude${path.sep}worktrees${path.sep}`)[0] : null;
  if (main && fs.existsSync(path.join(main, rel))) return path.join(main, rel);
  throw new Error('No encuentro Electron: pon su ruta en ELECTRON_EXE');
}

if (!process.versions.electron) {
  const { spawnSync } = require('node:child_process');
  const run = spawnSync(findElectron(), [__filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(run.status ?? 1);
}

const { app, BrowserWindow } = require('electron');

// Lo que corre en la página: encontrar un elemento visible por selector o por su texto
const FINDER = `
// El tour de la ayuda no se abre solo en las capturas
try { localStorage.setItem('help_tour_off', '1'); } catch (e) {}
window.__manualFind = (spec, anywhere) => {
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && (anywhere || (r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth)); };
  let list = [];
  if (spec.selector) list = [...document.querySelectorAll(spec.selector)];
  else if (spec.texto) {
    const tags = spec.etiqueta || 'button,a,label,select,span,div,h1,h2,h3,h4,b,strong,input';
    list = [...document.querySelectorAll(tags)].filter(el => (el.textContent || el.value || '').trim().startsWith(spec.texto));
    list.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
  }
  list = list.filter(visible);
  const el = list[spec.indice || 0];
  if (!el) return null;
  if (anywhere) el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
window.__manualClick = (spec) => {
  const box = window.__manualFind(spec, true);
  if (!box) return false;
  const el = document.elementFromPoint(box.x + box.w / 2, box.y + box.h / 2);
  if (!el) return false;
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: box.x + box.w / 2, clientY: box.y + box.h / 2 }));
  return true;
};
window.__manualType = (spec, value) => {
  const box = window.__manualFind(spec, true);
  if (!box) return false;
  const el = document.elementFromPoint(box.x + box.w / 2, box.y + box.h / 2);
  const input = el && (el.matches('input,textarea,select') ? el : el.querySelector('input,textarea,select'));
  if (!input) return false;
  const proto = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
};
true;`;

const sleep = (ms) => new Promise(done => setTimeout(done, ms));

async function waitFor(win, spec, max) {
  const until = Date.now() + (max || 60000);
  while (Date.now() < until) {
    const box = await win.webContents.executeJavaScript(`window.__manualFind(${JSON.stringify(spec)})`);
    if (box) return box;
    await sleep(500);
  }
  throw new Error(`No apareció: ${JSON.stringify(spec)}`);
}

/** El lugar del número junto a su elemento */
function place(box, where = 'abajo') {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const gap = 13;
  if (where === 'arriba') return { x: cx, y: box.y - gap };
  if (where === 'izquierda') return { x: box.x - gap, y: cy };
  if (where === 'derecha') return { x: box.x + box.w + gap, y: cy };
  if (where === 'centro') return { x: cx, y: cy };
  if (where === 'esquina') return { x: box.x + box.w - 4, y: box.y + 4 };
  return { x: cx, y: box.y + box.h + gap };
}

async function runSteps(win, item) {
  for (const step of item.pasos || []) {
    if (step.esperar) await sleep(step.esperar);
    if (step.hasta) await waitFor(win, step.hasta, step.max);
    if (step.clic) {
      await waitFor(win, step.clic, step.max);
      const ok = await win.webContents.executeJavaScript(`window.__manualClick(${JSON.stringify(step.clic)})`);
      if (!ok) throw new Error(`No pude pulsar ${JSON.stringify(step.clic)}`);
    }
    if (step.escribir) {
      await waitFor(win, step.escribir, step.max);
      const ok = await win.webContents.executeJavaScript(`window.__manualType(${JSON.stringify(step.escribir)}, ${JSON.stringify(step.valor)})`);
      if (!ok) throw new Error(`No pude escribir en ${JSON.stringify(step.escribir)}`);
    }
    if (step.js) await win.webContents.executeJavaScript(step.js);
    if (step.recargar) { await win.webContents.reload(); await sleep(1500); await win.webContents.executeJavaScript(FINDER); }
  }
}

async function shoot(item, base) {
  const width = item.ancho || 1366;
  const height = item.alto || 768;
  const win = new BrowserWindow({
    show: false, width, height, useContentSize: true, enableLargerThanScreen: true,
    // Fuera de pantalla: la ventana oculta no pasa del tamaño de la pantalla, y así mide justo ancho × alto
    webPreferences: { partition: `manual-${Date.now()}`, backgroundThrottling: false, offscreen: true }
  });
  win.setContentSize(width, height);
  win.webContents.setFrameRate(30);
  const url = item.url.replace(/^(app1|suite):/, (m, key) => base[key]);
  for (let attempt = 1; ; attempt++) {
    try {
      await win.loadURL(url);
      break;
    } catch (error) {
      if (attempt >= 3) throw error;
      await sleep(3000);
    }
  }
  await win.webContents.executeJavaScript(FINDER);
  try {
    await runSteps(win, item);
  } catch (error) {
    // Lo que se veía al fallar, para saber qué paso no anduvo
    const shot = path.join(require('node:os').tmpdir(), `manual-fallo-${item.archivo}`);
    fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
    win.destroy();
    throw new Error(`${error.message} (lo que se veía: ${shot})`);
  }
  await sleep(item.calma ?? 1200);
  const marks = [];
  for (const mark of item.marcas || []) {
    // Un número en un punto fijo (04/12/2026): para lo que se dibuja en el lienzo del gráfico y no es un elemento
    if (mark.punto) { marks.push({ n: mark.n, x: mark.punto[0], y: mark.punto[1] }); continue; }
    const box = await win.webContents.executeJavaScript(`window.__manualFind(${JSON.stringify(mark)})`);
    // Una marca que no se encuentra se salta (04/12/2026): la imagen sale igual y la prueba del manual avisa
    if (!box) { console.warn(`aviso ${item.archivo}: la marca ${mark.n} no encuentra ${JSON.stringify(mark)}`); continue; }
    const at = place(box, mark.donde);
    marks.push({
      n: mark.n,
      x: Math.round(Math.max(12, Math.min(width - 12, at.x))),
      y: Math.round(Math.max(12, Math.min(height - 12, at.y))),
      ...(mark.caja ? { caja: [Math.round(box.x), Math.round(box.y), Math.round(box.w), Math.round(box.h)] } : {})
    });
  }
  await win.webContents.executeJavaScript('window.scrollTo(0, 0); document.querySelectorAll("*").forEach(el => { if (el.scrollTop) el.scrollTop = 0; }); true');
  const image = await win.webContents.capturePage();
  const size = image.getSize();
  if (size.width !== width || size.height !== height) console.warn(`aviso ${item.archivo}: salió de ${size.width}×${size.height}`);
  fs.writeFileSync(path.join(IMG, item.archivo), image.toPNG());
  fs.writeFileSync(path.join(IMG, item.archivo.replace(/\.png$/, '.marks.json')),
    `${JSON.stringify({ ancho: size.width, alto: size.height, tomada: new Date().toLocaleDateString('sv-SE'), marcas: marks }, null, 2)}\n`);
  win.destroy();
  console.log(`ok ${item.archivo} (${marks.length} marcas)`);
}

app.disableHardwareAcceleration();
// Cada captura abre y cierra su ventana: sin esto, Electron se cerraba tras la primera (04/12/2026)
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const list = JSON.parse(fs.readFileSync(path.join(IMG, 'LISTA.json'), 'utf8'));
  const only = process.argv.slice(2).filter(arg => arg.endsWith('.png'));
  let failed = 0;
  for (const item of list.capturas) {
    if (only.length && !only.includes(item.archivo)) continue;
    try {
      await shoot(item, list.base);
    } catch (error) {
      failed++;
      console.error(`FALLÓ ${item.archivo}: ${error.message}`);
    }
  }
  app.exit(failed ? 1 : 0);
});
