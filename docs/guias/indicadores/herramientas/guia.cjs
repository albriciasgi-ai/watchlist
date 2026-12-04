/**
 * Arma una guía de indicadores en PDF (04/12/2026), con Electron (printToPDF, A4), como los PDF del manual.
 *
 *   node docs/guias/indicadores/herramientas/guia.cjs <carpeta de la guía> [más carpetas]
 *   p. ej.: node docs/guias/indicadores/herramientas/guia.cjs interes-abierto
 *
 * Cada guía vive en docs/guias/indicadores/<carpeta>/:
 *   guia.md        el texto (ver ../LEEME.md: encabezado, capítulos con «# », capturas, esquemas, avisos y tablas);
 *   img/           las capturas (.png) y el lugar de sus números (.marks.json, como en el manual);
 *   esquemas/      los dibujos en SVG, que van dentro del PDF tal cual (nítidos a cualquier zoom).
 * El PDF queda en docs/guias/indicadores/pdf/<archivo del encabezado>.
 * Sin internet ni servidores: todo se lee del disco.
 */
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '../../../..');
const GUIAS = path.join(ROOT, 'docs', 'guias', 'indicadores');
const OUT = path.join(GUIAS, 'pdf');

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

const esc = (text) => String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const C = { text: '#1F2328', muted: '#5F6670', line: '#E4E7EC', accent: '#2962FF', down: '#D92D3A', warn: '#B7791F', ok: '#1E8E3E', soft: '#F5F7FA' };
const CALLOUT = { nota: ['Nota', C.accent], cuidado: ['Cuidado', C.warn], clave: ['La idea clave', C.ok], medido: ['Lo medido', '#6E40C9'], trampa: ['Trampa', C.down] };

/** Negrita, código y cursiva, en una línea */
function inline(text) {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  out = out.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<i>$2</i>');
  return out;
}

function parseFront(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(src);
  if (!m) return [{}, src];
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return [meta, src.slice(m[0].length)];
}

/** Una captura con sus números; `recorte` = x,y,w,h en píxeles de la captura para mostrar solo esa parte */
function shot(dir, file, opts = {}) {
  const img = path.join(dir, 'img', file);
  if (!fs.existsSync(img)) return `<p class="pending">Captura pendiente: ${esc(file)}</p>`;
  const marksFile = img.replace(/\.png$/, '.marks.json');
  const placed = fs.existsSync(marksFile) ? JSON.parse(fs.readFileSync(marksFile, 'utf8')) : {};
  const W = placed.ancho || 1366;
  const H = placed.alto || 768;
  const [cx, cy, cw, ch] = opts.recorte ? opts.recorte.split(',').map(Number) : [0, 0, W, H];
  const nums = (opts.numeros === 'no' ? [] : placed.marcas || []).filter(m => m.x >= cx && m.x <= cx + cw && m.y >= cy && m.y <= cy + ch).map(m => [
    m.caja ? `<span class="box" style="left:${((m.caja[0] - cx) / cw) * 100}%;top:${((m.caja[1] - cy) / ch) * 100}%;width:${(m.caja[2] / cw) * 100}%;height:${(m.caja[3] / ch) * 100}%"></span>` : '',
    `<span class="num" style="left:${((m.x - cx) / cw) * 100}%;top:${((m.y - cy) / ch) * 100}%">${m.n}</span>`
  ].join('')).join('');
  const src = pathToFileURL(img).href;
  // El recorte: la imagen entera escalada dentro de una caja con la proporción de la parte que se muestra
  const style = `aspect-ratio:${cw}/${ch}`;
  const imgStyle = `width:${(W / cw) * 100}%;left:${(-cx / cw) * 100}%;top:${(-cy / ch) * 100}%`;
  const caption = opts.pie ? `<div class="cap">${inline(opts.pie)}</div>` : '';
  const width = opts.ancho ? ` style="width:${esc(opts.ancho)};margin-left:auto;margin-right:auto"` : '';
  return `<figure class="shot"${width}><div class="frame" style="${style}"><img src="${src}" style="${imgStyle}">${nums}</div>${caption}</figure>`;
}

function scheme(dir, file, pie) {
  const svg = path.join(dir, 'esquemas', file);
  if (!fs.existsSync(svg)) return `<p class="pending">Esquema pendiente: ${esc(file)}</p>`;
  return `<figure class="scheme">${fs.readFileSync(svg, 'utf8')}${pie ? `<div class="cap">${inline(pie)}</div>` : ''}</figure>`;
}

/** Las opciones de una línea «[captura archivo.png recorte=… pie=«…»]» */
function opts(rest) {
  const o = {};
  const re = /(\w+)=(?:«([^»]*)»|(\S+))/g;
  let m;
  while ((m = re.exec(rest))) o[m[1]] = m[2] ?? m[3];
  return o;
}

function render(dir, body) {
  const lines = body.split(/\r?\n/);
  const out = [];
  const toc = [];
  let i = 0;
  let chapter = 0;
  const para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para.length = 0; } };
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { flush(); i++; continue; }
    let m;
    if ((m = /^# (.+)$/.exec(t))) {
      flush(); chapter++;
      const id = `c${chapter}`;
      toc.push({ id, title: m[1] });
      out.push(`<section class="chapter" id="${id}"><div class="chnum">Capítulo ${chapter}</div><h1>${inline(m[1])}</h1></section>`);
      i++; continue;
    }
    if ((m = /^(#{2,4}) (.+)$/.exec(t))) { flush(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
    if (t === '[salto]') { flush(); out.push('<div class="break"></div>'); i++; continue; }
    if ((m = /^\[captura (\S+)(.*)\]$/.exec(t))) { flush(); out.push(shot(dir, m[1], opts(m[2]))); i++; continue; }
    if ((m = /^\[esquema (\S+)(.*)\]$/.exec(t))) { flush(); out.push(scheme(dir, m[1], opts(m[2]).pie)); i++; continue; }
    if (t === '[marcas]') {
      flush(); i++;
      const items = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
        const mm = /^(\d+)\.\s+(.*)$/.exec(lines[i].trim());
        items.push(`<div class="mark"><span class="num">${mm[1]}</span><span>${inline(mm[2])}</span></div>`);
        i++;
      }
      out.push(`<div class="marks">${items.join('')}</div>`);
      continue;
    }
    if ((m = /^> \[(\w+)\]\s*(.*)$/.exec(t))) {
      flush();
      const [title, color] = CALLOUT[m[1]] || CALLOUT.nota;
      const text = [m[2]];
      i++;
      while (i < lines.length && /^>\s?/.test(lines[i].trim()) && !/^> \[/.test(lines[i].trim())) { text.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
      const html = text.join('\n').split(/\n\s*\n/).map(p => `<p>${inline(p.replace(/\n/g, ' '))}</p>`).join('');
      out.push(`<div class="callout" style="background:${color}12;border-left:3px solid ${color}"><b class="t" style="color:${color}">${title}</b>${html}</div>`);
      continue;
    }
    if (t.startsWith('|')) {
      flush();
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(lines[i].trim()); i++; }
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(rows[0]);
      const bodyRows = rows.slice(2).map(cells);
      out.push(`<table><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr>${bodyRows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table>`);
      continue;
    }
    if (/^[-*] /.test(t) || /^\d+\. /.test(t)) {
      flush();
      const ordered = /^\d+\. /.test(t);
      const items = [];
      while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i].trim()) : /^[-*] /.test(lines[i].trim()) || /^\s{2,}\S/.test(lines[i]))) {
        const l = lines[i];
        if (/^\s{2,}\S/.test(l) && !/^\s*[-*] /.test(l.trim())) items[items.length - 1] += ` ${l.trim()}`;
        else if (/^\s{2,}[-*] /.test(l)) items[items.length - 1] += `<ul><li>${inline(l.trim().slice(2))}</li></ul>`;
        else items.push(inline(l.trim().replace(/^([-*]|\d+\.) /, '')));
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map(x => `<li>${x.replace(/<\/ul><ul>/g, '')}</li>`).join('')}</${tag}>`);
      continue;
    }
    para.push(t);
    i++;
  }
  flush();
  return { html: out.join('\n'), toc };
}

const CSS = `
@page { size: A4; margin: 15mm 14mm 16mm 14mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", system-ui, sans-serif; color: ${C.text}; font-size: 10.5pt; line-height: 1.52; margin: 0; }
h1 { font-size: 22pt; margin: 0 0 5mm; line-height: 1.15; }
h2 { font-size: 14.5pt; margin: 6mm 0 2.5mm; line-height: 1.25; break-after: avoid; }
h3 { font-size: 12pt; margin: 4.5mm 0 1.8mm; break-after: avoid; }
h4 { font-size: 10.8pt; margin: 3.5mm 0 1.5mm; break-after: avoid; color: ${C.muted}; }
p { margin: 0 0 2.4mm; }
ul, ol { margin: 0 0 2.6mm; padding-left: 6mm; }
li { margin: 0 0 1.1mm; }
code { font-family: Consolas, monospace; font-size: 9.3pt; background: #F1F3F6; padding: 0 3px; border-radius: 3px; }
.chapter { break-before: page; padding-top: 2mm; }
.chnum { font-size: 9pt; letter-spacing: .08em; text-transform: uppercase; color: ${C.accent}; font-weight: 700; margin-bottom: 1mm; }
.break { break-after: page; }
.callout { border-radius: 4px; padding: 2.4mm 3.6mm; margin: 1mm 0 3mm; break-inside: avoid; }
.callout p { margin: 0 0 1.4mm; } .callout p:last-child { margin: 0; }
.callout b.t { display: block; font-size: 8.4pt; text-transform: uppercase; letter-spacing: .05em; margin-bottom: 0.6mm; }
figure { margin: 1.5mm 0 3.5mm; break-inside: avoid; }
.shot .frame { position: relative; width: 100%; overflow: hidden; border: 1px solid ${C.line}; border-radius: 5px; }
.shot img { position: absolute; display: block; max-width: none; }
.cap { font-size: 8.6pt; color: ${C.muted}; margin-top: 1.2mm; line-height: 1.4; }
.scheme svg { display: block; width: 100%; height: auto; }
.num { display: inline-flex; align-items: center; justify-content: center; width: 17px; height: 17px; border-radius: 9px;
  background: ${C.accent}; color: #FFF; font-size: 9px; font-weight: 700; flex-shrink: 0; }
.shot .num { position: absolute; transform: translate(-50%, -50%); box-shadow: 0 0 0 1.5px #FFF; }
.shot .box { position: absolute; border: 2px solid ${C.accent}; border-radius: 4px; }
.marks { margin: 0 0 3mm; }
.mark { display: flex; gap: 2.5mm; align-items: flex-start; margin: 0 0 1.4mm; break-inside: avoid; }
table { border-collapse: collapse; width: 100%; margin: 1mm 0 4mm; font-size: 9.3pt; }
th, td { border: 1px solid ${C.line}; padding: 1.4mm 2mm; vertical-align: top; text-align: left; }
th { background: #F3F4F6; }
tr { break-inside: avoid; }
.pending { color: ${C.down}; font-weight: 600; }
.cover { height: 255mm; display: flex; flex-direction: column; justify-content: center; }
.cover .kicker { font-size: 10pt; letter-spacing: .1em; text-transform: uppercase; color: ${C.accent}; font-weight: 700; }
.cover h1 { font-size: 34pt; margin: 3mm 0 4mm; }
.cover .sub { font-size: 13pt; color: ${C.muted}; max-width: 150mm; }
.cover .meta { margin-top: 12mm; font-size: 9.5pt; color: ${C.muted}; line-height: 1.6; }
.toc { break-before: page; }
.toc ol { list-style: none; padding: 0; }
.toc li { display: flex; gap: 3mm; padding: 1.6mm 0; border-bottom: 1px solid ${C.line}; font-size: 11pt; }
.toc li span { color: ${C.accent}; font-weight: 700; width: 8mm; }
a { color: ${C.text}; text-decoration: none; }
`;

function guideHtml(name) {
  const dir = path.join(GUIAS, name);
  const [meta, body] = parseFront(fs.readFileSync(path.join(dir, 'guia.md'), 'utf8'));
  const { html, toc } = render(dir, body);
  const today = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const cover = `<section class="cover"><div class="kicker">${esc(meta.serie || 'Guía de indicadores · Altagracia')}</div>
<h1>${esc(meta.titulo)}</h1><div class="sub">${inline(meta.subtitulo || '')}</div>
<div class="meta">${inline(meta.cubre || '')}<br>Versión del ${esc(today)}. ${inline(meta.capturas || 'Capturas de App 1 (la misma página que la app 15 muestra en «Backtester» y la suite en «Tiempo real»), con datos reales de Bybit.')}</div></section>`;
  const index = `<section class="toc"><h1>Contenido</h1><ol>${toc.map((c, k) => `<li><span>${k + 1}</span><a href="#${c.id}">${inline(c.title)}</a></li>`).join('')}</ol></section>`;
  return { meta, html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(meta.titulo)}</title><style>${CSS}</style></head><body>${cover}${index}${html}</body></html>` };
}

async function print(html, file) {
  const tmp = path.join(os.tmpdir(), `guia-pdf-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const win = new BrowserWindow({ show: false, width: 1100, height: 1400, webPreferences: { partition: `guia-${Date.now()}` } });
  await win.loadFile(tmp);
  await win.webContents.executeJavaScript('Promise.all([...document.images].map(i => i.complete ? 1 : new Promise(ok => { i.onload = i.onerror = ok; })))');
  const pdf = await win.webContents.printToPDF({
    pageSize: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="font-size:7.5pt;color:#8A9099;width:100%;padding:0 14mm;display:flex;justify-content:space-between;font-family:Segoe UI"><span>${esc(file.replace(/\.pdf$/, '').replace(/_/g, ' '))}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
  fs.writeFileSync(path.join(OUT, file), pdf);
  win.destroy();
  fs.unlinkSync(tmp);
  console.log(`ok ${file} (${Math.round(pdf.length / 1024)} KB)`);
}

app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    fs.mkdirSync(OUT, { recursive: true });
    const names = process.argv.slice(2).filter(a => !a.startsWith('-') && fs.existsSync(path.join(GUIAS, a, 'guia.md')));
    if (!names.length) throw new Error('Indica la carpeta de una guía (p. ej. interes-abierto)');
    for (const name of names) {
      const { meta, html } = guideHtml(name);
      if (process.argv.includes('--html')) fs.writeFileSync(path.join(OUT, `${name}.html`), html, 'utf8');
      await print(html, meta.archivo || `GUIA_${name.toUpperCase()}.pdf`);
    }
    app.exit(0);
  } catch (error) {
    console.error(`FALLÓ: ${error.stack || error.message}`);
    app.exit(1);
  }
});
