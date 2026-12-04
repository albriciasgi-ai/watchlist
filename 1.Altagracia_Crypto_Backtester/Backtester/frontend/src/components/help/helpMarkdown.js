/**
 * El lector del manual (03/12/2026, fase 1 de docs/PLAN_MANUALES.md). Solo lo que usa el manual: el encabezado de la
 * página, títulos, párrafos, listas, imágenes, los tres avisos, tablas y los bloques [marcas] (o [marcas otra.png], una captura
 * más con sus números) y [ficha]. No suelta HTML: lo que
 * no reconoce sale como texto. Sin React ni navegador, así lo prueban las pruebas de Node.
 */

/** Las tres clases de aviso, con lo que dicen arriba */
export const CALLOUTS = { dinero: 'Dinero real', cuidado: 'Cuidado', nota: 'Nota' };

/** El encabezado entre --- y ---: «clave: valor» y listas con «- valor» bajo una clave vacía */
export function parseFrontmatter(src) {
  const text = String(src || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { meta: {}, body: text };
  const meta = {};
  let listKey = null;
  for (const raw of match[1].split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) continue;
    const item = line.match(/^\s+-\s+(.*)$/) || (listKey && line.match(/^-\s+(.*)$/));
    if (item && listKey) {
      meta[listKey].push(unquote(item[1]));
      continue;
    }
    const pair = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!pair) continue;
    const [, key, value] = pair;
    if (value === '') {
      meta[key] = [];
      listKey = key;
    } else {
      meta[key] = unquote(value);
      listKey = null;
    }
  }
  return { meta, body: text.slice(match[0].length) };
}

const unquote = (value) => {
  const v = String(value).trim();
  return (v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")) ? v.slice(1, -1) : v;
};

/**
 * El texto de una línea en piezas: texto, **negrita**, `código` y [enlace](destino). Un destino es
 * «pagina:<id>», «diagnostico:<id>», «centro» o una dirección https.
 */
export function parseInline(text) {
  const out = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m;
  const src = String(text || '');
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ t: 'text', v: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: 'b', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'code', v: m[2] });
    else out.push({ t: 'link', v: m[3], href: m[4] });
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ t: 'text', v: src.slice(last) });
  return out;
}

/** El texto plano de una línea, para el buscador */
export const plainInline = (text) => parseInline(text).map(piece => piece.v).join('');

const LIST_ITEM = /^\s*(?:[-*]|(\d+)\.)\s+(.*)$/;
const TABLE_ROW = /^\|.*\|$/;
const SECTION = /^\[(marcas|ficha)(?:\s+([\w.-]+\.png))?\]$/;

/** El cuerpo en bloques */
export function parseBlocks(body) {
  const lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  const readList = () => {
    const items = [];
    while (i < lines.length) {
      const m = lines[i].match(LIST_ITEM);
      if (m) {
        items.push({ n: m[1] ? Number(m[1]) : null, text: m[2].trim() });
        i++;
      } else if (items.length && /^\s{2,}\S/.test(lines[i])) {
        items[items.length - 1].text += ` ${lines[i].trim()}`; // Una línea que sigue al punto
        i++;
      } else break;
    }
    return items;
  };
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { i++; continue; }
    const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      blocks.push({ type: 'h', level: heading[1].length, text: heading[2].trim() });
      i++;
      continue;
    }
    // «[marcas otra.png]» (04/12/2026): una captura numerada más dentro de la página, cada una con su lista
    const section = trimmed.match(SECTION);
    if (section) {
      i++;
      while (i < lines.length && !lines[i].trim()) i++;
      const items = readList();
      blocks.push(section[1] === 'marcas'
        ? { type: 'marks', ...(section[2] ? { captura: section[2] } : {}), items: items.map((item, k) => ({ n: item.n || k + 1, text: item.text })) }
        : { type: 'ficha', items: items.map(item => item.text) });
      continue;
    }
    if (trimmed.startsWith('>')) {
      const parts = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        parts.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const joined = parts.join(' ').trim();
      const kind = joined.match(/^\[(dinero|cuidado|nota)\]\s*/);
      blocks.push({ type: 'callout', kind: kind ? kind[1] : 'nota', text: kind ? joined.slice(kind[0].length) : joined });
      continue;
    }
    // Una tabla (04/12/2026): filas «| a | b |»; la segunda, «|---|---|», separa la cabecera
    if (TABLE_ROW.test(trimmed)) {
      const rows = [];
      while (i < lines.length && TABLE_ROW.test(lines[i].trim())) {
        rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim()));
        i++;
      }
      const sep = rows.length > 1 && rows[1].every(cell => /^:?-{2,}:?$/.test(cell));
      blocks.push({ type: 'table', head: sep ? rows[0] : null, rows: sep ? rows.slice(2) : rows });
      continue;
    }
    const image = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (image) {
      blocks.push({ type: 'img', alt: image[1], src: image[2] });
      i++;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const first = line.match(LIST_ITEM);
      const items = readList();
      blocks.push({ type: first[1] ? 'ol' : 'ul', items: items.map(item => item.text) });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|>|!\[)/.test(lines[i].trim()) && !SECTION.test(lines[i].trim()) && !TABLE_ROW.test(lines[i].trim()) && !LIST_ITEM.test(lines[i])) {
      para.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'p', text: para.join(' ') });
  }
  return blocks;
}

/** Todo el texto de los bloques, para el buscador */
export function blocksText(blocks) {
  const out = [];
  for (const block of blocks || []) {
    if (block.text) out.push(plainInline(block.text));
    if (block.alt) out.push(block.alt);
    for (const item of block.items || []) out.push(plainInline(typeof item === 'string' ? item : item.text));
    for (const row of [block.head, ...(block.rows || [])]) if (row) for (const cell of row) out.push(plainInline(cell));
  }
  return out.join(' ');
}

/** Los enlaces de los bloques: [{ text, href }] */
export function blocksLinks(blocks) {
  const out = [];
  const take = (text) => parseInline(text).forEach(piece => { if (piece.t === 'link') out.push({ text: piece.v, href: piece.href }); });
  for (const block of blocks || []) {
    if (block.text) take(block.text);
    for (const item of block.items || []) take(typeof item === 'string' ? item : item.text);
    for (const row of [block.head, ...(block.rows || [])]) if (row) for (const cell of row) take(cell);
  }
  return out;
}

/** Una página: su encabezado y sus bloques */
export function parsePage(src) {
  const { meta, body } = parseFrontmatter(src);
  return { meta, blocks: parseBlocks(body) };
}
