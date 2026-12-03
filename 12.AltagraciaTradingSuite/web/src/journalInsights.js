// Las cuentas del seguimiento del journal (03/12/2026), sin React para probarlas con node: los colores de la radiografía,
// el dibujo de lo mejor contra lo peor de cada trade, la franja del backtest, la línea de tiempo de lo amontonado, el
// mapa del régimen y las curvas de las lecciones. Lo que se dibuja sale del servidor (server/journal_insights.py).

export const TONE_COLOR = { fav: 'var(--ux-up)', con: 'var(--ux-down)', neu: 'var(--ux-warn)', nod: 'var(--ux-faint)' };
export const TONE_PILL = { fav: 'up', con: 'down', neu: 'warn', nod: 'muted' };
export const MOMENTS = [['decision', 'Al decidir'], ['open', 'Al abrirse'], ['close', 'Al cerrarse']];

const fin = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));
export const rWord = (v, d = 2) => (!fin(v) ? '—' : `${Number(v) >= 0 ? '+' : '−'}${Math.abs(Number(v)).toFixed(d)} R`);
export const pct = (a, b) => (!b ? '—' : `${Math.round((100 * a) / b)} %`);

/** Dónde cae un puntaje de −1 a 1 en una barra centrada: { left, width } en %, para la barra de cada señal */
export function scoreBar(score) {
  if (!fin(score)) return null;
  const s = Math.max(-1, Math.min(1, Number(score)));
  return s >= 0 ? { left: 50, width: 50 * s } : { left: 50 + 50 * s, width: -50 * s };
}

/** Los tonos de las 7 señales de un momento, en una fila de puntos: cuántas a favor, en contra y neutrales */
export function toneCount(groups) {
  const out = { fav: 0, con: 0, neu: 0, nod: 0 };
  for (const g of groups || []) out[g.tone] = (out[g.tone] || 0) + 1;
  return out;
}

/** Qué cambió de un momento a otro: las señales que pasaron de a favor o neutral a en contra, y al revés */
export function toneChanges(before, after) {
  const was = Object.fromEntries((before || []).map(g => [g.key, g]));
  const out = [];
  for (const g of after || []) {
    const b = was[g.key];
    if (!b || b.tone === g.tone || b.tone === 'nod' || g.tone === 'nod') continue;
    out.push({ key: g.key, name: g.name, from: b.tone, to: g.tone, worse: g.tone === 'con' || (b.tone === 'fav' && g.tone === 'neu') });
  }
  return out;
}

/**
 * Lo mejor contra lo peor de cada trade cerrado: x es lo peor (en R, ≤ 0), y lo mejor (≥ 0). Devuelve los puntos en
 * píxeles, las líneas de −1R, +1R y +2R, y la escala.
 */
export function scatterLayout(rows, width = 420, height = 260, pad = 28) {
  const pts = (rows || []).filter(r => fin(r.best_r) && fin(r.worst_r) && fin(r.r));
  if (!pts.length) return null;
  const xLo = Math.min(-1.5, ...pts.map(p => Math.min(0, p.worst_r)));
  const yHi = Math.max(2.5, ...pts.map(p => Math.max(0, p.best_r)));
  const x = (v) => pad + ((v - xLo) / (0 - xLo)) * (width - pad - 44);   // 44 px a la derecha del 0 para las etiquetas
  const y = (v) => height - pad - (v / yHi) * (height - pad - 8);
  return {
    width, height, xLo, yHi,
    x0: x(0), y0: y(0), xm1: x(-1), y1: y(1), y2: y(2),
    points: pts.map(p => ({ ...p, cx: x(Math.min(0, p.worst_r)), cy: y(Math.max(0, p.best_r)), won: p.r > 0 })),
  };
}

/** Un camino de una serie (sin huecos) entre `lo` y `hi`, en un recuadro de `width` × `height` */
export function linePath(values, width, height, lo, hi, steps = null) {
  const list = (values || []).filter(fin).map(Number);
  if (!list.length) return '';
  const n = Math.max(steps || list.length - 1, 1);
  const span = hi - lo || 1;
  return list.map((v, i) => `${i ? 'L' : 'M'}${((width * i) / n).toFixed(1)} ${(height - ((v - lo) / span) * height).toFixed(1)}`).join(' ');
}

/** La franja del backtest (del 5 % al 95 %) y su mediana, con la curva del vivo encima: los caminos y la escala */
export function fanShape(band, live, width = 360, height = 120) {
  const p5 = band?.p5 || [];
  const p95 = band?.p95 || [];
  const p50 = band?.p50 || [];
  const all = [...p5, ...p95, ...(live || []), 0].filter(fin);
  if (all.length < 2) return null;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const steps = Math.max(p5.length - 1, (live || []).length, 1);
  const span = hi - lo || 1;
  const px = (i) => ((width * i) / steps).toFixed(1);
  const py = (v) => (height - ((v - lo) / span) * height).toFixed(1);
  const n = Math.min(p5.length, p95.length);
  const upper = Array.from({ length: n }, (_, i) => `${px(i)} ${py(p95[i])}`);
  const lower = Array.from({ length: n }, (_, i) => `${px(n - 1 - i)} ${py(p5[n - 1 - i])}`);
  return {
    width, height, lo, hi,
    zero: height - ((0 - lo) / span) * height,
    area: n ? `M${upper.join(' L')} L${lower.join(' L')} Z` : '',
    median: linePath(p50, width, height, lo, hi, steps),
    live: linePath([0, ...(live || [])], width, height, lo, hi, steps),
  };
}

/** El color de una casilla del régimen: verde si ganó en R por trade, rojo si perdió, más fuerte con más trades */
export function regimeCell(cell) {
  if (!cell || !cell.n) return { bg: 'transparent', text: '—', strong: false };
  const avg = cell.avg_r ?? cell.sum_r / cell.n;
  const alpha = Math.min(0.55, 0.12 + Math.min(Math.abs(avg), 1) * 0.3 + Math.min(cell.n, 30) / 150);
  const color = avg >= 0 ? 'var(--ux-up)' : 'var(--ux-down)';
  return { color, alpha, text: rWord(avg), strong: cell.n >= 10 };
}

/**
 * La línea de tiempo de lo amontonado: cada trade una barra de su apertura a su cierre (o a ahora), en carriles para
 * que no se pisen, los largos arriba y los cortos abajo.
 */
export function crowdLanes(spans, from, to, width = 640) {
  const span = Math.max(to - from, 1);
  const out = { Buy: [], Sell: [] };
  for (const side of ['Buy', 'Sell']) {
    const lanes = [];
    for (const s of (spans || []).filter(x => x.side === side).sort((a, b) => a.opened_at - b.opened_at)) {
      const end = s.closed_at || to;
      if (end < from || s.opened_at > to) continue;
      let lane = lanes.findIndex(e => e <= s.opened_at);
      if (lane < 0) { lanes.push(end); lane = lanes.length - 1; } else lanes[lane] = end;
      const x0 = (Math.max(s.opened_at, from) - from) / span * width;
      const x1 = (Math.min(end, to) - from) / span * width;
      out[side].push({ ...s, lane, x: x0, w: Math.max(2, x1 - x0) });
    }
    out[`${side}Lanes`] = lanes.length;
  }
  return out;
}

/** Las dos curvas de una lección (lo real y la sombra: sin las señales que la lección deja pasar), con la escala común */
export function lessonCurves(real, shadow, width = 260, height = 60) {
  const all = [0, ...(real || []), ...(shadow || [])].filter(fin);
  if ((real || []).length < 2) return null;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const n = real.length;
  return { width, height, real: linePath([0, ...real], width, height, lo, hi, n), shadow: linePath([0, ...shadow], width, height, lo, hi, n),
    zero: height - ((0 - lo) / (hi - lo || 1)) * height };
}

/** El estado de una lección en palabras, con lo que llevaría ganado o perdido si se hubiera aplicado */
export function lessonWords(l) {
  if (!l || !l.n) return 'Todavía sin señales cerradas que juzgar.';
  if (!l.skipped_n) return `En ${l.n} señales cerradas, ninguna cumplió la condición: la lección no habría cambiado nada.`;
  const gain = l.gain_r;
  const head = `Habría dejado pasar ${l.skipped_n} de ${l.n} señales (${l.skipped_wins} ganaban): `;
  const tail = gain > 0 ? `${rWord(gain)} mejor que sin ella.` : gain < 0 ? `${rWord(-gain).replace('+', '')} peor que sin ella.` : 'lo mismo.';
  return head + tail + (l.decided ? '' : ` Muestra pequeña: se juzga con 30 señales o más.`);
}

/** La alerta de una posición abierta cuyas señales se dieron vuelta desde que se abrió */
export function liveWords(p) {
  if (!p.now) return 'calculando la radiografía de ahora…';
  const changes = toneChanges(p.at_open, p.now).filter(c => c.worse);
  const head = `${p.con_now} de 7 en contra ahora (al abrir, ${p.con_open})`;
  const low = (name) => name.charAt(0).toLowerCase() + name.slice(1);   // sin bajar las siglas (VPA, SMC, BTC)
  return changes.length ? `${head}: ${changes.map(c => low(c.name)).join(', ')} ${changes.length === 1 ? 'se dio' : 'se dieron'} vuelta` : head;
}

/** Los textos del resumen de lo mejor contra lo peor */
export function excursionWords(s) {
  if (!s || !s.n) return [];
  const out = [];
  if (s.losers) out.push(`${s.never_half} de ${s.losers} perdedoras nunca pasaron de +0.5 R: el problema fue la entrada.`);
  if (s.lost_after_1r) out.push(`${s.lost_after_1r} perdedoras llegaron a +1 R antes de volverse: un stop al punto de entrada las habría dejado en cero.`);
  if (fin(s.win_mae_median)) out.push(`La ganadora típica se fue ${Number(s.win_mae_median).toFixed(2)} R en contra antes de ganar: un stop más corto la habría sacado.`);
  if (s.wins) out.push(`Las ganadoras dejaron ${Number(s.left_on_table).toFixed(2)} R sobre la mesa (lo mejor menos la salida).`);
  return out;
}

/** La estrategia de la central de un trade, como la agrupa el servidor (sin la versión); un trade del panel, ninguna */
export function strategyOfTrade(t) {
  if (String(t?.origin || '').toUpperCase() !== 'CENTRAL') return '';
  const name = String(t.pattern || '').trim().replace(/\s+v\d+$/, '');
  return name ? `central:${name}` : '';
}
