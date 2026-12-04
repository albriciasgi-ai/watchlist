// El manual (docs/manual, 03/12/2026): el lector, el índice, el buscador, el diagnóstico y que el contenido esté sano
// (enlaces, marcas, capturas, síntomas y pantallas que existen en las apps).
// Uso: node tests/help.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseBlocks, parseFrontmatter, parseInline, parsePage } from '../src/components/help/helpMarkdown.js';
import { buildIndex, diagnose, fold, linkTarget, pagesFor, problems, search, tourFor } from '../src/components/help/helpIndex.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const MANUAL = path.join(ROOT, 'docs', 'manual');

let count = 0;
const t = (name, fn) => { fn(); count++; console.log('ok', name); };

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(full) : [full];
});

/** El manual tal como lo arma Vite en helpContent.js */
function loadManual() {
  const all = walk(MANUAL).map(file => path.relative(ROOT, file).split(path.sep).join('/'));
  const pages = all.filter(file => file.endsWith('.md') && !file.endsWith('/LEEME.md') && !file.includes('/img/'))
    .map(file => ({ path: file, src: fs.readFileSync(path.join(ROOT, file), 'utf8') }));
  const diagnoses = all.filter(file => /\/diagnostico\/[^/]+\.json$/.test(file))
    .map(file => ({ path: file, data: JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')) }));
  const marks = Object.fromEntries(all.filter(file => file.endsWith('.marks.json'))
    .map(file => [path.basename(file).replace(/\.marks\.json$/, '.png'), JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'))]));
  const images = Object.fromEntries(all.filter(file => file.endsWith('.png') && file.includes('/img/')).map(file => [path.basename(file), file]));
  const lista = JSON.parse(fs.readFileSync(path.join(MANUAL, 'img', 'LISTA.json'), 'utf8')).capturas;
  return buildIndex({ pages, diagnoses, marks, images, lista });
}

t('el encabezado: claves, valores entre comillas y listas', () => {
  const { meta, body } = parseFrontmatter('---\nid: a.b\ntitulo: "Hola: mundo"\narchivos:\n  - x.js\n  - y.py\nactualizado: 2026-12-03\n---\nTexto');
  assert.equal(meta.id, 'a.b');
  assert.equal(meta.titulo, 'Hola: mundo');
  assert.deepEqual(meta.archivos, ['x.js', 'y.py']);
  assert.equal(meta.actualizado, '2026-12-03');
  assert.equal(body, 'Texto');
});

t('sin encabezado, todo es cuerpo', () => {
  assert.deepEqual(parseFrontmatter('Solo texto').meta, {});
});

t('el texto en piezas: negrita, código y enlaces; el HTML queda como texto', () => {
  const pieces = parseInline('Uno **dos** `tres` [cuatro](pagina:x) <b>cinco</b>');
  assert.deepEqual(pieces.map(p => p.t), ['text', 'b', 'text', 'code', 'text', 'link', 'text']);
  assert.equal(pieces[5].href, 'pagina:x');
  assert.equal(pieces[6].v, ' <b>cinco</b>');
});

t('los bloques: títulos, párrafos, listas, avisos, marcas, ficha e imágenes', () => {
  const blocks = parseBlocks([
    '## Título', '', 'Una línea', 'que sigue.', '', '- a', '- b', '', '1. uno', '2. dos', '',
    '> [dinero] Ojo', '> con esto.', '', '[marcas]', '1. **Uno.** algo', '2. **Dos.** otro', '',
    '[ficha]', '- corto', '', '![alt](foto.png)', '> sin clase'
  ].join('\n'));
  assert.deepEqual(blocks.map(b => b.type), ['h', 'p', 'ul', 'ol', 'callout', 'marks', 'ficha', 'img', 'callout']);
  assert.equal(blocks[1].text, 'Una línea que sigue.');
  assert.equal(blocks[4].kind, 'dinero');
  assert.equal(blocks[4].text, 'Ojo con esto.');
  assert.deepEqual(blocks[5].items.map(i => i.n), [1, 2]);
  assert.equal(blocks[7].src, 'foto.png');
  assert.equal(blocks[8].kind, 'nota');
});

t('varias capturas numeradas en una página: [marcas otra.png]', () => {
  const blocks = parseBlocks(['[marcas]', '1. uno', '', 'Texto', '[marcas b-2.png]', '1. dos', '2. tres'].join('\n'));
  assert.deepEqual(blocks.map(b => b.type), ['marks', 'p', 'marks']);
  assert.equal(blocks[0].captura, undefined);
  assert.equal(blocks[2].captura, 'b-2.png');
  assert.deepEqual(blocks[2].items.map(i => i.n), [1, 2]);
  const page = (extra) => buildIndex({
    pages: [{ path: 'y.md', src: `---
id: y
app: suite
pantalla: suite:bot
tipo: referencia
titulo: Y
actualizado: 2026-12-04
captura: a.png
---
[marcas]
1. uno

[marcas b.png]
1. dos
2. tres
${extra}` }],
    images: { 'a.png': 'a', 'b.png': 'b' },
    marks: { 'a.png': { marcas: [{ n: 1 }] }, 'b.png': { marcas: [{ n: 1 }] } }
  });
  const found = problems(page('')).join('\n');
  assert.ok(found.includes('la marca 2 no tiene lugar en b.marks.json'), found);
  assert.ok(!found.includes('la marca 1'), found);
  assert.deepEqual(page('').pages[0].capturas, ['a.png', 'b.png']);
  assert.ok(problems(page('\n[marcas c.png]\n1. x')).join('\n').includes('«c.png» no está'));
  assert.ok(problems(page('\n[marcas b.png]\n1. x')).join('\n').includes('b.png tiene dos [marcas]'));
  assert.ok(problems(page('\n![foto](d.png)')).join('\n').includes('«d.png» no está'));
});

t('el tour: los números de las capturas sin clics, con su texto, sin repetir elementos', () => {
  const index = buildIndex({
    pages: [{ path: 'z.md', src: '---\nid: z\napp: suite\npantalla: suite:bot/cabina\ntipo: referencia\ntitulo: Z\nactualizado: 2026-12-04\ncaptura: a.png\n---\n[marcas]\n1. **Uno.** a\n2. **Dos.** b\n\n[marcas b.png]\n1. con clic' }],
    lista: [
      { archivo: 'a.png', pasos: [{ hasta: { selector: '.x' } }], marcas: [{ n: 1, selector: '.uno' }, { n: 2, texto: 'Dos', etiqueta: 'button' }] },
      { archivo: 'b.png', pasos: [{ clic: { selector: '.y' } }], marcas: [{ n: 1, selector: '.tres' }] }
    ]
  });
  const steps = tourFor(index, 'suite', 'suite:bot/cabina');
  assert.deepEqual(steps.map(s => s.n), [1, 2]);
  assert.equal(steps[0].spec.selector, '.uno');
  assert.equal(steps[1].spec.texto, 'Dos');
  assert.equal(steps[1].text, '**Dos.** b');
  assert.deepEqual(tourFor(index, 'suite', 'suite:bot'), []);
});

t('las tablas: cabecera, filas y su texto para el buscador', () => {
  const blocks = parseBlocks(['Antes', '| A | **B** |', '|---|---|', '| 1 | [x](pagina:y) |', '| 3 | 4 |', 'Después'].join('\n'));
  assert.deepEqual(blocks.map(b => b.type), ['p', 'table', 'p']);
  assert.deepEqual(blocks[1].head, ['A', '**B**']);
  assert.deepEqual(blocks[1].rows, [['1', '[x](pagina:y)'], ['3', '4']]);
  const index = buildIndex({ pages: [{ path: 't.md', src: '---\nid: t\napp: suite\npantalla: suite:bot\ntipo: referencia\ntitulo: T\nactualizado: 2026-12-04\n---\n| a | [b](pagina:no) |\n|---|---|\n| celda única | 2 |' }] });
  assert.ok(index.pages[0].text.includes('celda única'));
  assert.ok(problems(index).join('\n').includes('«no», que no existe'));
});

t('los destinos de los enlaces', () => {
  assert.deepEqual(linkTarget('pagina:suite.trading'), { kind: 'page', id: 'suite.trading' });
  assert.deepEqual(linkTarget('diagnostico:app1.x'), { kind: 'diag', id: 'app1.x' });
  assert.deepEqual(linkTarget('centro'), { kind: 'center' });
  assert.equal(linkTarget('http://inseguro').kind, 'unknown');
});

const sample = () => buildIndex({
  pages: [
    { path: 'a.md', src: '---\nid: s.inicio\napp: suite\npantalla: suite:inicio\ntipo: referencia\ntitulo: Inicio\ninicio: si\nactualizado: 2026-12-03\n---\nTexto' },
    { path: 'b.md', src: '---\nid: s.central\napp: suite\npantalla: suite:central\ntipo: referencia\ntitulo: Semáforos\nactualizado: 2026-12-03\n---\nLos colores del mapa' },
    { path: 'c.md', src: '---\nid: s.tablero\napp: suite\npantalla: suite:central/tablero\ntipo: referencia\ntitulo: Tablero\nactualizado: 2026-12-03\n---\nEl tablero' },
    { path: 'd.md', src: '---\nid: c.cocina\napp: comun\npantalla: suite:chart\ntipo: referencia\ntitulo: La cocina\nactualizado: 2026-12-03\n---\nCocina' },
    { path: 'e.md', src: '---\nid: a.inicio\napp: app1\npantalla: app1:inicio\ntipo: referencia\ntitulo: App 1\ninicio: si\nactualizado: 2026-12-03\n---\nTexto' }
  ],
  diagnoses: [{ path: 'd.json', data: [{ id: 's.bot', app: 'suite', sintoma: 'El bot no responde', preguntas: [{ pregunta: '¿Abierto?', malo: 'no', causa: 'Cerrado', hacer: 'Ábrelo' }] }] }]
});

t('la página de una pantalla: la exacta, sus partes y la que la contiene', () => {
  const index = sample();
  assert.deepEqual(pagesFor(index, 'suite', 'suite:central/tablero').pages.map(p => p.id), ['s.tablero', 's.central']);
  assert.deepEqual(pagesFor(index, 'suite', 'suite:central').pages.map(p => p.id), ['s.central', 's.tablero']);
  assert.deepEqual(pagesFor(index, 'suite', 'suite:chart').pages.map(p => p.id), ['c.cocina']);
});

t('sin página para la pantalla: las de inicio de esa app', () => {
  const found = pagesFor(sample(), 'suite', 'suite:journal/dias');
  assert.equal(found.exact, false);
  assert.deepEqual(found.pages.map(p => p.id), ['s.inicio']);
});

t('el buscador: sin tildes, todas las palabras, el título primero, y los síntomas', () => {
  const index = sample();
  assert.equal(fold('Semáforos'), 'semaforos');
  assert.equal(search(index, 'semaforos', 'suite')[0].id, 's.central');
  assert.deepEqual(search(index, 'mapa colores', 'suite').map(r => r.id), ['s.central']);
  assert.equal(search(index, 'bot responde', 'suite')[0].kind, 'diag');
  assert.deepEqual(search(index, 'semaforos', 'app1'), []);
});

t('el diagnóstico: la primera respuesta mala da la causa; sin ninguna, termina sin causa', () => {
  const item = { preguntas: [{ malo: 'no', causa: 'A' }, { malo: 'si', causa: 'B' }] };
  assert.deepEqual(diagnose(item, []), { done: false, found: null, step: 0 });
  assert.equal(diagnose(item, ['no']).found.causa, 'A');
  assert.equal(diagnose(item, ['si', 'si']).found.causa, 'B');
  assert.deepEqual(diagnose(item, ['si', 'no']), { done: true, found: null, step: 2 });
});

t('los problemas que ve la prueba del manual', () => {
  const index = buildIndex({ pages: [
    { path: 'x.md', src: '---\nid: x\napp: otra\npantalla: nada\ntipo: referencia\ntitulo: X\nactualizado: 3/12\n---\n[a](pagina:no) [b](diagnostico:no)\n\n[marcas]\n1. uno' }
  ] });
  const found = problems(index).join('\n');
  for (const text of ['app «otra»', 'AAAA-MM-DD', 'pantalla «nada»', 'página «no»', 'síntoma «no»', '[marcas] sin «captura»']) assert.ok(found.includes(text), text);
});

const index = loadManual();

t('el manual real está sano: enlaces, marcas, capturas y síntomas', () => {
  assert.ok(index.pages.length >= 5, 'hay páginas');
  assert.ok(index.diagnoses.length >= 20, 'hay síntomas');
  assert.deepEqual(problems(index), []);
});

t('cada app tiene su página de inicio', () => {
  for (const app of ['app1', 'suite']) assert.ok(index.pages.some(p => p.app === app && p.inicio), app);
});

t('las pantallas del manual existen en las apps', () => {
  const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
  const suiteApp = read('12.AltagraciaTradingSuite/web/src/SuiteApp.jsx') + read('12.AltagraciaTradingSuite/web/src/CentralView.jsx')
    + read('12.AltagraciaTradingSuite/web/src/JournalView.jsx') + read('12.AltagraciaTradingSuite/web/src/WatchlistView.jsx');
  const places = read('1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/mesa.js');
  for (const page of index.pages) {
    const [app, rest] = page.pantalla.split(':');
    const [module, tab] = rest.split('/');
    if (app === 'app1') {
      if (module === 'global') assert.ok(places.includes(`key: '${tab}'`), page.pantalla);
      else assert.ok(['inicio', 'manual'].includes(module), page.pantalla);
    } else if (module !== 'inicio') {
      assert.ok(suiteApp.includes(`'${module}'`), page.pantalla);
      if (tab) assert.ok(suiteApp.includes(`['${tab}',`), page.pantalla);
    }
  }
});

t('los archivos de código de cada página existen (revisar.py los usa)', () => {
  for (const page of index.pages) for (const file of page.archivos) assert.ok(fs.existsSync(path.join(ROOT, file)), `${page.id}: ${file}`);
});

t('las capturas de la lista tienen su página, y sus marcas su número', () => {
  const list = JSON.parse(fs.readFileSync(path.join(MANUAL, 'img', 'LISTA.json'), 'utf8'));
  for (const item of list.capturas) {
    // Una página (la de referencia) explica todos sus números; un tutorial puede usar solo algunos
    const blocks = index.pages.flatMap(p => p.blocks.filter(b => b.type === 'marks' && (b.captura || p.captura) === item.archivo));
    assert.ok(blocks.length, `${item.archivo}: ninguna página la usa`);
    const all = (item.marcas || []).map(m => m.n).sort((a, b) => a - b);
    assert.ok(blocks.some(b => JSON.stringify(b.items.map(m => m.n)) === JSON.stringify(all)), `${item.archivo}: ninguna página explica sus números ${all.join(', ')}`);
  }
  // Y cada captura con números de una página está en la lista, para poder repetirla
  for (const page of index.pages) for (const shot of page.capturas) {
    if (page.blocks.some(b => b.type === 'marks' && (b.captura || page.captura) === shot)) assert.ok(list.capturas.some(c => c.archivo === shot), `${page.id}: ${shot} no está en LISTA.json`);
  }
});

console.log(`\n${count} pruebas del manual pasan`);
