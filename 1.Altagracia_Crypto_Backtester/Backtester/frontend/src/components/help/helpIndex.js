/**
 * El índice del manual (03/12/2026, fase 1 de docs/PLAN_MANUALES.md): las páginas de docs/manual, el diagnóstico y las
 * marcas de las capturas, con el buscador y la página de cada pantalla. Sin React ni Vite: lo prueban las pruebas de
 * Node con los archivos leídos del disco, y la app con los que arma Vite (helpContent.js).
 */
import { blocksLinks, blocksText, parsePage } from './helpMarkdown.js';

export const APPS = { app1: 'App 1 · Backtester', suite: 'Suite', comun: 'Las dos' };
export const KINDS = { referencia: 'Referencia', tutorial: 'Tutorial' };

/** Minúsculas y sin tildes, para buscar */
export const fold = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const fileName = (path) => String(path).split(/[\\/]/).pop();

/**
 * files: { pages: [{ path, src }], diagnoses: [{ path, data }], marks: { 'captura.png': {...} }, images: { 'captura.png': url },
 *          lista: [las capturas de img/LISTA.json] }
 */
export function buildIndex(files = {}) {
  const pages = [];
  for (const { path, src } of files.pages || []) {
    const { meta, blocks } = parsePage(src);
    const app = meta.app || '';
    pages.push({
      path,
      id: meta.id || '',
      app,
      pantalla: meta.pantalla || '',
      tipo: meta.tipo || 'referencia',
      titulo: meta.titulo || meta.id || fileName(path),
      capitulo: meta.capitulo || '',
      orden: Number(meta.orden) || 0,
      inicio: meta.inicio === 'si',
      actualizado: meta.actualizado || '',
      duracion: meta.duracion || '',
      captura: meta.captura || '',
      capturas: [meta.captura, ...blocks.map(block => block.captura)].filter(Boolean),
      archivos: Array.isArray(meta.archivos) ? meta.archivos : [],
      blocks,
      text: `${meta.titulo || ''} ${blocksText(blocks)}`
    });
  }
  pages.sort((a, b) => (a.app.localeCompare(b.app)) || String(a.capitulo).localeCompare(String(b.capitulo)) || (a.orden - b.orden) || a.titulo.localeCompare(b.titulo));
  const diagnoses = [];
  for (const { path, data } of files.diagnoses || []) {
    for (const item of (Array.isArray(data) ? data : [])) diagnoses.push({ ...item, path });
  }
  const byId = Object.fromEntries(pages.map(page => [page.id, page]));
  const diagById = Object.fromEntries(diagnoses.map(item => [item.id, item]));
  return { pages, byId, diagnoses, diagById, marks: files.marks || {}, images: files.images || {}, lista: files.lista || [] };
}

/** ¿La página sirve en esta app? Las de «comun» sirven en las dos */
export const inApp = (page, app) => !app || page.app === app || page.app === 'comun';

/**
 * Las páginas de una pantalla, la más precisa primero: las de esa pantalla exacta, las de sus partes
 * («suite:central» trae también «suite:central/tablero») y las de la pantalla que la contiene. Sin ninguna, las de inicio
 * de la app.
 */
export function pagesFor(index, app, screen) {
  const list = index.pages.filter(page => inApp(page, app));
  const key = String(screen || '');
  const exact = list.filter(page => page.pantalla === key);
  const inner = list.filter(page => page.pantalla !== key && key && page.pantalla.startsWith(`${key}/`));
  const outer = list.filter(page => page.pantalla !== key && page.pantalla && key.startsWith(`${page.pantalla}/`));
  const found = [...exact, ...inner, ...outer];
  if (found.length) return { pages: found, exact: exact.length > 0 || outer.length > 0 || inner.length > 0 };
  return { pages: list.filter(page => page.inicio), exact: false };
}

/** El buscador: las páginas y los síntomas que dicen todas las palabras, los del título primero */
export function search(index, query, app = null) {
  const words = fold(query).split(/\s+/).filter(word => word.length > 1);
  if (!words.length) return [];
  const results = [];
  for (const page of index.pages) {
    if (!inApp(page, app)) continue;
    const title = fold(page.titulo);
    const body = fold(page.text);
    if (!words.every(word => body.includes(word) || title.includes(word))) continue;
    const score = words.reduce((sum, word) => sum + (title.includes(word) ? 3 : 0) + (body.split(word).length - 1), 0);
    results.push({ kind: 'page', id: page.id, titulo: page.titulo, app: page.app, score });
  }
  for (const item of index.diagnoses) {
    if (app && item.app !== app && item.app !== 'comun') continue;
    const text = fold([item.sintoma, ...(item.preguntas || []).flatMap(q => [q.pregunta, q.causa, q.hacer])].join(' '));
    if (!words.every(word => text.includes(word))) continue;
    const score = words.reduce((sum, word) => sum + (fold(item.sintoma).includes(word) ? 3 : 1), 0);
    results.push({ kind: 'diag', id: item.id, titulo: item.sintoma, app: item.app, score });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 30);
}

/** El destino de un enlace del manual */
export function linkTarget(href) {
  const text = String(href || '');
  if (text === 'centro') return { kind: 'center' };
  if (text.startsWith('pagina:')) return { kind: 'page', id: text.slice(7) };
  if (text.startsWith('diagnostico:')) return { kind: 'diag', id: text.slice(12) };
  if (/^https:\/\//.test(text)) return { kind: 'url', url: text };
  return { kind: 'unknown' };
}

/** Lo que está mal en el manual: cada problema en una línea. Lo usan las pruebas */
export function problems(index) {
  const out = [];
  const seen = new Set();
  const required = ['id', 'app', 'pantalla', 'tipo', 'titulo', 'actualizado'];
  for (const page of index.pages) {
    for (const key of required) if (!page[key]) out.push(`${page.path}: falta «${key}»`);
    if (page.id && seen.has(page.id)) out.push(`${page.path}: el id «${page.id}» se repite`);
    seen.add(page.id);
    if (page.app && !APPS[page.app]) out.push(`${page.path}: app «${page.app}» no es app1, suite ni comun`);
    if (page.tipo && !KINDS[page.tipo]) out.push(`${page.path}: tipo «${page.tipo}» no es referencia ni tutorial`);
    if (page.actualizado && !/^\d{4}-\d{2}-\d{2}$/.test(page.actualizado)) out.push(`${page.path}: «actualizado» va como AAAA-MM-DD`);
    if (page.pantalla && !/^(app1|suite):[a-z0-9/_-]+$/.test(page.pantalla)) out.push(`${page.path}: pantalla «${page.pantalla}» no es app1:… ni suite:…`);
    for (const { href } of blocksLinks(page.blocks)) {
      const target = linkTarget(href);
      if (target.kind === 'unknown') out.push(`${page.path}: enlace «${href}» sin destino conocido`);
      if (target.kind === 'page' && !index.byId[target.id]) out.push(`${page.path}: enlace a la página «${target.id}», que no existe`);
      if (target.kind === 'diag' && !index.diagById[target.id]) out.push(`${page.path}: enlace al síntoma «${target.id}», que no existe`);
    }
    if (page.captura && !(page.captura in index.images)) out.push(`${page.path}: la captura «${page.captura}» no está en docs/manual/img`);
    const shots = new Set();
    for (const marks of page.blocks.filter(block => block.type === 'marks')) {
      const shot = marks.captura || page.captura;
      if (!shot) { out.push(`${page.path}: tiene [marcas] sin «captura»`); continue; }
      if (shots.has(shot)) out.push(`${page.path}: la captura ${shot} tiene dos [marcas]`);
      shots.add(shot);
      if (marks.captura && !(shot in index.images)) out.push(`${page.path}: la captura «${shot}» no está en docs/manual/img`);
      const placed = index.marks[shot];
      if (!placed) { out.push(`${page.path}: falta ${shot.replace(/\.png$/, '.marks.json')}`); continue; }
      const numbers = new Set((placed.marcas || []).map(mark => mark.n));
      for (const item of marks.items) if (!numbers.has(item.n)) out.push(`${page.path}: la marca ${item.n} no tiene lugar en ${shot.replace(/\.png$/, '.marks.json')}`);
    }
    for (const image of page.blocks.filter(block => block.type === 'img')) {
      if (!(image.src in index.images)) out.push(`${page.path}: la imagen «${image.src}» no está en docs/manual/img`);
    }
  }
  const diagSeen = new Set();
  for (const item of index.diagnoses) {
    const where = `${item.path} (${item.id || '¿sin id?'})`;
    if (!item.id || !item.sintoma || !APPS[item.app]) out.push(`${where}: falta id, sintoma o app`);
    if (item.id && diagSeen.has(item.id)) out.push(`${where}: el id se repite`);
    diagSeen.add(item.id);
    if (!Array.isArray(item.preguntas) || !item.preguntas.length) out.push(`${where}: sin preguntas`);
    for (const q of item.preguntas || []) {
      if (!q.pregunta || !q.causa || !q.hacer) out.push(`${where}: una pregunta sin pregunta, causa o hacer`);
      if (q.malo !== 'si' && q.malo !== 'no') out.push(`${where}: «malo» va como si o no`);
    }
  }
  return out;
}

/** El recorrido de un síntoma: la causa en la primera respuesta mala, o null si todavía falta o ninguna lo fue */
export function diagnose(item, answers) {
  const preguntas = item?.preguntas || [];
  for (let k = 0; k < answers.length && k < preguntas.length; k++) {
    if (answers[k] === preguntas[k].malo) return { done: true, found: preguntas[k], step: k };
  }
  if (answers.length >= preguntas.length) return { done: true, found: null, step: preguntas.length };
  return { done: false, found: null, step: answers.length };
}

/** Los capítulos de una app, en orden, con sus páginas */
export function chapters(index, app) {
  const groups = new Map();
  for (const page of index.pages) {
    if (!inApp(page, app)) continue;
    const key = page.capitulo || 'Otras';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(page);
  }
  return [...groups.entries()].map(([name, list]) => ({ name, pages: list }));
}

/**
 * El tour de una pantalla (fase 5, 04/12/2026): los números de sus capturas, en orden, cada uno con su texto de la
 * página y el elemento que lo lleva (el mismo que usa capturar.cjs para poner el número). Solo las capturas de lo que se
 * ve al abrir la pantalla: las que no piden clics antes. Un paso cuyo elemento no esté a la vista se salta al mostrarlo.
 */
export function tourFor(index, app, screen) {
  const steps = [];
  const seen = new Set();
  for (const page of index.pages) {
    if (!inApp(page, app) || page.pantalla !== screen) continue;
    for (const block of page.blocks) {
      if (block.type !== 'marks') continue;
      const shot = block.captura || page.captura;
      const entry = (index.lista || []).find(item => item.archivo === shot);
      if (!entry || (entry.pasos || []).some(step => step.clic || step.escribir || step.js || step.recargar)) continue;
      for (const item of block.items) {
        const mark = (entry.marcas || []).find(m => m.n === item.n);
        if (!mark) continue;
        const spec = { selector: mark.selector, texto: mark.texto, etiqueta: mark.etiqueta, indice: mark.indice };
        const key = JSON.stringify(spec);
        if (seen.has(key)) continue;
        seen.add(key);
        steps.push({ page: page.id, titulo: page.titulo, n: item.n, text: item.text, spec });
      }
    }
  }
  return steps;
}
