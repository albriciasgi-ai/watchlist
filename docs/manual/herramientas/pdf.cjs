/**
 * Los PDF del manual (fase 4 de docs/PLAN_MANUALES.md, 04/12/2026).
 *
 *   node docs/manual/herramientas/pdf.cjs            (o, en 12.AltagraciaTradingSuite/desktop, npm run manual:pdf)
 *
 * Lee docs/manual con el mismo lector de la app (helpMarkdown.js y helpIndex.js de App 1) y arma, con Electron
 * (printToPDF, A4), en docs/manual/pdf/:
 *   Manual_App1.pdf y Manual_Suite.pdf: portada, índice y todas las páginas en orden de capítulo, con sus capturas
 *     numeradas y los tutoriales;
 *   Ficha_App1.pdf y Ficha_Suite.pdf: los bloques [ficha] de cada página, en una hoja;
 *   Diagnostico.pdf: cada síntoma como una tabla de pregunta, respuesta que da la causa, causa y qué hacer.
 * Sin internet ni servidores: las capturas se leen del disco.
 */
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '../../..');
const MANUAL = path.join(ROOT, 'docs', 'manual');
const OUT = path.join(MANUAL, 'pdf');
const HELP = path.join(ROOT, '1.Altagracia_Crypto_Backtester', 'Backtester', 'frontend', 'src', 'components', 'help');

function findElectron() {
  if (process.env.ELECTRON_EXE) return process.env.ELECTRON_EXE;
  const rel = path.join('12.AltagraciaTradingSuite', 'desktop', 'node_modules', 'electron', 'dist', 'electron.exe');
  if (fs.existsSync(path.join(ROOT, rel))) return path.join(ROOT, rel);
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

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});

async function loadManual() {
  // El Node de Electron no lee como módulo un .js sin "type": "module": se copian como .mjs a una carpeta temporal
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'manual-lector-'));
  for (const name of ['helpMarkdown', 'helpIndex']) {
    const src = fs.readFileSync(path.join(HELP, `${name}.js`), 'utf8').replace(/from '\.\/helpMarkdown\.js'/g, "from './helpMarkdown.mjs'");
    fs.writeFileSync(path.join(dir, `${name}.mjs`), src, 'utf8');
  }
  const { buildIndex, chapters } = await import(pathToFileURL(path.join(dir, 'helpIndex.mjs')).href);
  const md = await import(pathToFileURL(path.join(dir, 'helpMarkdown.mjs')).href);
  fs.rmSync(dir, { recursive: true, force: true });
  const all = walk(MANUAL).map(file => path.relative(ROOT, file).split(path.sep).join('/'));
  const pages = all.filter(file => file.endsWith('.md') && !file.endsWith('/LEEME.md') && !file.includes('/img/') && !file.includes('/pdf/'))
    .map(file => ({ path: file, src: fs.readFileSync(path.join(ROOT, file), 'utf8') }));
  const diagnoses = all.filter(file => /\/diagnostico\/[^/]+\.json$/.test(file))
    .map(file => ({ path: file, data: JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')) }));
  const marks = Object.fromEntries(all.filter(file => file.endsWith('.marks.json'))
    .map(file => [path.basename(file).replace(/\.marks\.json$/, '.png'), JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'))]));
  const images = Object.fromEntries(all.filter(file => file.endsWith('.png') && file.includes('/img/'))
    .map(file => [path.basename(file), pathToFileURL(path.join(ROOT, file)).href]));
  return { index: buildIndex({ pages, diagnoses, marks, images }), chapters, md };
}

// El índice y los enlaces entre páginas van como hipervínculos dentro del PDF (04/12/2026)
const anchor = (id) => `p-${String(id).replace(/[^\w-]/g, '-')}`;
const esc = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const COLORS = { text: '#1F2328', muted: '#5F6670', line: '#E4E7EC', accent: '#2962FF', down: '#D92D3A', warn: '#B7791F' };
const CALLOUT = { dinero: ['Dinero real', COLORS.down], cuidado: ['Cuidado', COLORS.warn], nota: ['Nota', COLORS.accent] };

const CSS = `
@page { size: A4; margin: 16mm 14mm 16mm 14mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", system-ui, sans-serif; color: ${COLORS.text}; font-size: 10.5pt; line-height: 1.5; margin: 0; }
h1 { font-size: 26pt; margin: 0 0 6mm; }
h2 { font-size: 17pt; margin: 0 0 3mm; line-height: 1.25; }
h3 { font-size: 12.5pt; margin: 5mm 0 2mm; }
h4 { font-size: 11pt; margin: 4mm 0 1.5mm; }
p { margin: 0 0 2.5mm; }
ul, ol { margin: 0 0 2.5mm; padding-left: 6mm; }
li { margin: 0 0 1mm; }
code { font-family: Consolas, monospace; font-size: 9.5pt; background: #F3F4F6; padding: 0 3px; border-radius: 3px; }
.page { break-before: page; }
.meta { font-size: 8.5pt; color: ${COLORS.muted}; margin-bottom: 1.5mm; }
.callout { border-radius: 6px; padding: 2.5mm 3.5mm; margin: 0 0 3mm; break-inside: avoid; }
.callout b.t { display: block; font-size: 8.5pt; margin-bottom: 0.5mm; }
.shot { position: relative; width: 100%; margin: 1mm 0 2.5mm; break-inside: avoid; }
.shot img { display: block; width: 100%; border: 1px solid ${COLORS.line}; border-radius: 5px; }
.num { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; border-radius: 9px;
  background: ${COLORS.accent}; color: #FFF; font-size: 9px; font-weight: 700; flex-shrink: 0; }
.shot .num { position: absolute; transform: translate(-50%, -50%); box-shadow: 0 0 0 1.5px #FFF; }
.shot .box { position: absolute; border: 2px solid ${COLORS.accent}; border-radius: 4px; }
.marks { margin: 0 0 3mm; }
.mark { display: flex; gap: 2.5mm; align-items: flex-start; margin: 0 0 1.5mm; break-inside: avoid; }
.ficha { border: 1px solid ${COLORS.line}; border-radius: 6px; padding: 2.5mm 3.5mm; break-inside: avoid; }
.ficha b.t { font-size: 8.5pt; color: ${COLORS.muted}; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; }
.cover .sub { font-size: 13pt; color: ${COLORS.muted}; }
.toc h3 { margin-top: 4mm; }
.toc li { list-style: none; margin: 0 0 0.6mm; }
a { color: ${COLORS.accent}; text-decoration: none; }
.toc { columns: 2; column-gap: 8mm; }
.toc .ch { break-inside: avoid; }
table { border-collapse: collapse; width: 100%; margin: 0 0 5mm; font-size: 9.5pt; break-inside: auto; }
th, td { border: 1px solid ${COLORS.line}; padding: 1.5mm 2mm; vertical-align: top; text-align: left; }
th { background: #F3F4F6; }
tr { break-inside: avoid; }
.sheet { columns: 2; column-gap: 7mm; font-size: 8.6pt; line-height: 1.35; }
.sheet .item { break-inside: avoid; margin: 0 0 2.5mm; }
.sheet .item b { font-size: 9pt; }
.sheet ul { margin: 0.5mm 0 0; padding-left: 4mm; }
`;

function renderer(index, md) {
  const inline = (text) => md.parseInline(text).map(piece => {
    if (piece.t === 'b') return `<b>${esc(piece.v)}</b>`;
    if (piece.t === 'code') return `<code>${esc(piece.v)}</code>`;
    if (piece.t === 'link') {
      const href = piece.href || '';
      if (href.startsWith('pagina:') && index.byId[href.slice(7)]) return `<a href="#${anchor(href.slice(7))}">${esc(piece.v)}</a> <span style="color:${COLORS.muted}">(«${esc(index.byId[href.slice(7)].titulo)}»)</span>`;
      if (href.startsWith('diagnostico:')) return `<u>${esc(piece.v)}</u> <span style="color:${COLORS.muted}">(diagnóstico)</span>`;
      return `<u>${esc(piece.v)}</u>`;
    }
    return esc(piece.v);
  }).join('');
  const shot = (file, alt) => {
    const src = index.images[file];
    if (!src) return `<p style="color:${COLORS.muted}">Captura pendiente: ${esc(file)}</p>`;
    const placed = index.marks[file] || {};
    const w = placed.ancho || 1366;
    const h = placed.alto || 768;
    const nums = (placed.marcas || []).map(m => [
      m.caja ? `<span class="box" style="left:${(m.caja[0] / w) * 100}%;top:${(m.caja[1] / h) * 100}%;width:${(m.caja[2] / w) * 100}%;height:${(m.caja[3] / h) * 100}%"></span>` : '',
      `<span class="num" style="left:${(m.x / w) * 100}%;top:${(m.y / h) * 100}%">${m.n}</span>`
    ].join('')).join('');
    return `<div class="shot"><img src="${src}" alt="${esc(alt)}">${nums}</div>`;
  };
  const page = (p) => {
    const out = [`<section class="page" id="${anchor(p.id)}"><div class="meta">${esc(p.capitulo)} · ${p.tipo === 'tutorial' ? `Tutorial${p.duracion ? ` · ${esc(p.duracion)}` : ''}` : 'Referencia'} · al día el ${esc(p.actualizado.split('-').reverse().join('/'))}</div>`,
      `<h2>${esc(p.titulo)}</h2>`];
    for (const b of p.blocks) {
      if (b.type === 'h') out.push(b.level <= 2 ? `<h3>${inline(b.text)}</h3>` : `<h4>${inline(b.text)}</h4>`);
      else if (b.type === 'p') out.push(`<p>${inline(b.text)}</p>`);
      else if (b.type === 'ul' || b.type === 'ol') out.push(`<${b.type}>${b.items.map(i => `<li>${inline(i)}</li>`).join('')}</${b.type}>`);
      else if (b.type === 'img') out.push(shot(b.src, b.alt));
      else if (b.type === 'table') out.push(`<table>${b.head ? `<tr>${b.head.map(c => `<th>${inline(c)}</th>`).join('')}</tr>` : ''}${b.rows.map(row => `<tr>${row.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table>`);
      else if (b.type === 'callout') {
        const [title, color] = CALLOUT[b.kind] || CALLOUT.nota;
        out.push(`<div class="callout" style="background:${color}14;border:1px solid ${color}55"><b class="t" style="color:${color}">${title}</b>${inline(b.text)}</div>`);
      } else if (b.type === 'marks') {
        const file = b.captura || p.captura;
        out.push(file ? shot(file, p.titulo) : '');
        out.push(`<div class="marks">${b.items.map(i => `<div class="mark"><span class="num">${i.n}</span><span>${inline(i.text)}</span></div>`).join('')}</div>`);
      } else if (b.type === 'ficha') {
        out.push(`<div class="ficha"><b class="t">En la ficha rápida</b><ul>${b.items.map(i => `<li>${inline(i)}</li>`).join('')}</ul></div>`);
      }
    }
    out.push('</section>');
    return out.join('\n');
  };
  return { inline, page };
}

const doc = (title, body) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
const today = () => new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
const NAMES = { app1: ['App 1 · Backtester', 'Manual_App1.pdf', 'Ficha_App1.pdf'], suite: ['Altagracia Trading Suite', 'Manual_Suite.pdf', 'Ficha_Suite.pdf'] };

function manualHtml(index, chapters, r, app) {
  const groups = chapters(index, app).filter(g => g.pages.some(p => (p.app === app || p.app === 'comun')));
  const toc = groups.map(g => `<div class="ch"><h3>${esc(g.name)}</h3><ul>${g.pages.filter(p => (p.app === app || p.app === 'comun'))
    .map(p => `<li><a href="#${anchor(p.id)}">${esc(p.titulo)}</a>${p.tipo === 'tutorial' ? ' <span style="color:#5F6670">(tutorial)</span>' : ''}</li>`).join('')}</ul></div>`).join('');
  const pages = groups.flatMap(g => g.pages.filter(p => (p.app === app || p.app === 'comun'))).map(r.page).join('\n');
  const total = groups.reduce((n, g) => n + g.pages.filter(p => (p.app === app || p.app === 'comun')).length, 0);
  return doc(`Manual · ${NAMES[app][0]}`, `
<section class="cover"><div class="sub">Manual de uso interno</div><h1>${esc(NAMES[app][0])}</h1>
<div class="sub">${total} páginas · versión del ${esc(today())}</div>
<p style="margin-top:10mm;color:#5F6670">Lo mismo que el botón «Ayuda» de la app. Los números de cada captura señalan lo que explica la lista de debajo.
Lo marcado «Dinero real» toca la cuenta de Bybit.</p></section>
<section class="page"><h2>Índice</h2><div class="toc">${toc}</div></section>
${pages}`);
}

function fichaHtml(index, chapters, r, app) {
  const items = chapters(index, app).flatMap(g => g.pages.filter(p => (p.app === app || p.app === 'comun'))).map(p => {
    const ficha = p.blocks.find(b => b.type === 'ficha');
    return ficha ? `<div class="item"><b>${esc(p.titulo)}</b><ul>${ficha.items.map(i => `<li>${r.inline(i)}</li>`).join('')}</ul></div>` : '';
  }).join('');
  return doc(`Ficha · ${NAMES[app][0]}`, `<h2>${esc(NAMES[app][0])} · ficha rápida</h2><div class="meta">Versión del ${esc(today())}</div><div class="sheet">${items}</div>`);
}

function diagHtml(index, r) {
  const yes = { si: 'Sí', no: 'No' };
  const block = (app) => index.diagnoses.filter(d => d.app === app).map(d => `
<h3>${esc(d.sintoma)}</h3>
<table><tr><th style="width:34%">Pregunta</th><th style="width:9%">Si es</th><th style="width:27%">La causa</th><th>Qué hacer</th></tr>
${(d.preguntas || []).map(q => `<tr><td>${r.inline(q.pregunta)}${q.pista ? `<div style="color:#5F6670;font-size:8.5pt">${r.inline(q.pista)}</div>` : ''}</td><td>${yes[q.malo] || ''}</td><td>${r.inline(q.causa)}</td><td>${r.inline(q.hacer)}</td></tr>`).join('')}
</table>`).join('');
  return doc('Diagnóstico', `
<section class="cover"><div class="sub">Manual de uso interno</div><h1>Algo no funciona</h1>
<div class="sub">Los síntomas de App 1 y de la Suite · versión del ${esc(today())}</div>
<p style="margin-top:10mm;color:#5F6670">Cada síntoma: recorre las preguntas en orden. La primera respuesta igual a «Si es» da la causa y qué hacer.
Si ninguna lo es, junta la captura de la pantalla, el registro del servidor y qué hiciste justo antes, y pide ayuda. Nunca envíes tus claves.</p></section>
<section class="page"><h2>App 1 · Backtester</h2>${block('app1')}</section>
<section class="page"><h2>Altagracia Trading Suite</h2>${block('suite')}</section>`);
}

async function print(html, file) {
  const tmp = path.join(os.tmpdir(), `manual-pdf-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const win = new BrowserWindow({ show: false, width: 1100, height: 1400, webPreferences: { partition: `pdf-${Date.now()}` } });
  for (let attempt = 1; ; attempt++) {
    try { await win.loadFile(tmp); break; } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise(done => setTimeout(done, 1500));
    }
  }
  // Las capturas tienen que estar cargadas antes de imprimir
  await win.webContents.executeJavaScript('Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(ok => { i.onload = i.onerror = ok; })))');
  const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
  fs.writeFileSync(path.join(OUT, file), pdf);
  win.destroy();
  fs.unlinkSync(tmp);
  console.log(`ok ${file} (${Math.round(pdf.length / 1024)} KB)`);
}

app.disableHardwareAcceleration();
// Cada PDF abre y cierra su ventana: sin esto, Electron se cierra con la primera
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    fs.mkdirSync(OUT, { recursive: true });
    const { index, chapters, md } = await loadManual();
    const r = renderer(index, md);
    for (const key of ['app1', 'suite']) {
      await print(manualHtml(index, chapters, r, key), NAMES[key][1]);
      await print(fichaHtml(index, chapters, r, key), NAMES[key][2]);
    }
    await print(diagHtml(index, r), 'Diagnostico.pdf');
    app.exit(0);
  } catch (error) {
    console.error(`FALLÓ: ${error.stack || error.message}`);
    app.exit(1);
  }
});
