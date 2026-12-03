// journalStrategy.js - Las cuentas de la pestaña «Estrategia» de la ficha del trade (02/12/2026), sin React para
// probarlas con node. Leen lo que el servidor anotó en su momento (/api/journal/strategy/{id}): el estado de la
// estrategia en la vela de la señal (kitchen.status de App 1: contexto, zona, cada paso, cada bloque y la tira) y la
// versión exacta que estaba armada. Nada de esto se calcula después: solo se pone en palabras.
// `kit` son las piezas de la cocina de App 1 ({ TONES, normalizeDoc, stepText, blockText }): la página las importa
// con @app1 y las pruebas con su ruta, así este archivo se prueba con node sin copiar nada de App 1.

const lower = (text) => (text ? text.charAt(0).toLowerCase() + text.slice(1) : '');
const bars = (n) => `${n} vela${n === 1 ? '' : 's'}`;

/** El lado del trade como lo nombra la cocina */
export const sideName = (side) => (side === 1 || side === 'long' || side === 'Buy' ? 'long' : 'short');

/** El documento de esa versión, o null */
export function docOf(docs, strategy, v, kit) {
  const item = docs?.[`${strategy}|${v}`];
  return item?.doc ? kit.normalizeDoc(item.doc) : null;
}

/** Hace cuántas velas, en palabras */
export function agoText(ago) {
  if (ago === null || ago === undefined) return 'no en las últimas 200 velas';
  return ago === 0 ? 'en esta vela' : `hace ${bars(ago)}`;
}

/** Las capas en la vela leída: si se cumplía cada una y su valor en números */
export function layerRows(state, kit) {
  const { TONES } = kit;
  if (!state || !state.zone) return [];
  const rows = [];
  const ctx = state.context || {};
  if (ctx.has) rows.push({ id: 'ctx', label: 'Contexto', ok: !!ctx.ok, tone: TONES.context,
    detail: ctx.ok ? `se cumple desde hace ${bars(ctx.bars || 0)} seguidas` : 'no se cumplía' });
  const zone = state.zone;
  if (zone.has) {
    const where = zone.distAtr === null || zone.distAtr === undefined ? 'sin zona vigente cerca' : zone.distAtr === 0 ? 'el precio la toca' : `la más cercana a ${zone.distAtr} ATR`;
    const extra = [zone.touch ? 'la toca' : null, zone.near ? 'cerca' : null, zone.left ? 'salió de ella' : null].filter(Boolean).join(', ');
    rows.push({ id: 'zone', label: 'Zona', ok: !!zone.ok, tone: TONES.zone,
      detail: `${zone.ok ? 'se cumple' : 'no se cumplía'} · ${where}${extra ? ` (${extra})` : ''}` });
  }
  (state.steps || []).forEach((step, k) => {
    const parts = [`${step.have ?? 0} de ${step.need ?? 1} bloques juntos (tiene ${step.of ?? 0}, en ${bars(step.win || 1)})`];
    if (step.reachedAgo !== null && step.reachedAgo !== undefined) parts.push(`cumplido ${agoText(step.reachedAgo)}`);
    if (step.left !== null && step.left !== undefined && step.live) parts.push(`le quedaban ${bars(step.left)} de plazo`);
    rows.push({ id: `step${k}`, label: `Paso ${k + 1}`, ok: !!step.live, tone: TONES.step, step: step.step, detail: parts.join(' · ') });
  });
  rows.push({ id: 'sig', label: 'Señal', ok: !!state.signal, tone: TONES.signal,
    detail: state.signal ? 'dio señal en esta vela' : state.near ? 'a punto' : 'sin señal en esta vela' });
  return rows;
}

/** Cada bloque de la estrategia, con su capa y hace cuántas velas se cumplió por última vez */
export function blockRows(state, doc, side, kit) {
  const { TONES, blockText } = kit;
  if (!doc) return [];
  const ago = state?.blocks || {};
  const out = doc.ctx.map(block => ({ uid: block.uid, where: 'Contexto', tone: TONES.context, text: blockText(block, side), ago: ago[block.uid] }));
  doc.gat.forEach((step, k) => step.blocks.forEach(block => out.push({
    uid: block.uid, where: `Paso ${k + 1}`, tone: TONES.step, text: blockText(block, side), ago: ago[block.uid],
  })));
  return out.map(row => ({ ...row, known: Object.prototype.hasOwnProperty.call(ago, row.uid) }));
}

/** El texto de un paso, por su índice en el documento */
export const stepWords = (doc, index, side, kit) => (doc && doc.gat[index] ? lower(kit.stepText(doc.gat[index], side)) : '');

/**
 * La tira de la estrategia: sus últimas velas, capa por capa (la de la derecha es la vela leída). Cada celda vale 2
 * (se cumple), 1 (a medias: cerca de la zona, o un paso con alguno de sus bloques) o 0.
 */
export function trailRows(trail, kit) {
  const { TONES } = kit;
  if (!trail || !trail.n) return [];
  const rows = [];
  const digits = (text, fn) => [...(text || '')].map(fn);
  if (trail.ctx) rows.push({ label: 'C', title: 'Contexto', tone: TONES.context, cells: digits(trail.ctx, c => (c === '1' ? 2 : 0)) });
  if (trail.zone) rows.push({ label: 'Z', title: 'Zona', tone: TONES.zone, cells: digits(trail.zone, c => {
    const bitsOf = parseInt(c, 16) || 0;
    return bitsOf & 1 ? 2 : bitsOf & 6 ? 1 : 0;
  }) });
  (trail.steps || []).forEach((step, k) => rows.push({
    label: String(k + 1), title: `Paso ${k + 1}`, tone: TONES.step,
    cells: [...(step.live || '')].map((c, i) => (c === '1' ? 2 : Number(step.have?.[i] || 0) > 0 ? 1 : 0)),
  }));
  rows.push({ label: '▲', title: 'Señal', tone: TONES.signal, cells: digits(trail.sig, c => (c === '1' ? 2 : 0)) });
  return rows;
}

const sig = (v, d = 8) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : String(Number(Number(v).toPrecision(d))));

/** Lo que se hizo con la señal (la semiautomática), en palabras */
export function actionText(action) {
  if (!action) return 'Sin lo que hizo la semiautomática.';
  const from = { atr: 'en ATR', candle: 'detrás de la vela', zone: 'en la zona', swing: 'en el swing anterior' }[action.stop_from] || action.stop_from;
  const sent = action.status === 'sent' ? 'Orden enviada al bot' : action.status === 'unknown' ? 'Orden de resultado desconocido' : action.status;
  return `${sent} · a mercado cerca de ${sig(action.price)} · stop ${sig(action.stop)} (${from}) · objetivo ${sig(action.target)} · cantidad ${sig(action.quantity, 6)}`;
}

/** Una fila corta de una estrategia armada al decidir (orden manual) */
export function watchSummary(item) {
  if (item.missing) return item.missing;
  const s = item.state || {};
  if (s.signal) return 'en señal';
  if (s.near) return 'a punto';
  const total = s.stepsTotal || 0;
  const parts = [];
  if (s.context?.has) parts.push(s.context.ok ? 'con su contexto' : 'sin su contexto');
  if (s.zone?.has) parts.push(s.zone.ok ? 'en su zona' : s.zone.distAtr !== null && s.zone.distAtr !== undefined ? `zona a ${s.zone.distAtr} ATR` : 'sin zona cerca');
  if (total) parts.push(`${s.stepsLive || 0} de ${total} pasos`);
  return parts.join(' · ') || 'quieta';
}
