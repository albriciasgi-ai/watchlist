// journalMoments.js - Las cuentas de las fases 3 y 4 de «medir todo en cada trade» (02/12/2026), sin React para
// probarlas con node:
// - las medidas de cada momento del trade (al decidir, al abrirse y al cerrarse) que da /api/journal/measures;
// - el dibujo y las palabras de la trayectoria del trade vela a vela, en R del SL inicial;
// - la hoja «Medidas» del Excel del informe: una fila por trade, una columna por medida y momento.
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export const MOMENTS = [['decision', 'Al decidir'], ['open', 'Al abrirse'], ['close', 'Al cerrarse']];
export const MOMENT_SHORT = { decision: 'Decidir', open: 'Abrir', close: 'Cerrar' };

/** Las medidas de un momento, o null. Una apertura en la misma vela que la decisión usa las de la decisión */
export function momentValues(data, moment) {
  if (!data?.available) return null;
  if (moment === 'decision') return data.decision || null;
  const got = data.moments?.[moment];
  if (!got) return null;
  return got.same === 'decision' ? data.decision || null : got.values || null;
}

/** Por qué quedó vacía cada medida en un momento (03/12): «ningún FVG», «nada en tu entrada»… Solo lo que el servidor
 * sabe que no había; lo demás sigue «—» */
export function momentEmpty(data, moment) {
  if (!data?.available) return {};
  if (moment === 'decision') return data.empty || {};
  const got = data.moments?.[moment];
  if (!got) return {};
  return (got.same === 'decision' ? data.empty : got.empty) || {};
}

/** Los momentos que tiene el trade, con la vela de cada uno ({ id, label, candle, same }) */
export function momentsOf(data) {
  if (!data?.available) return [];
  const out = [{ id: 'decision', label: 'Al decidir', candle: data.decision_candle, same: false }];
  for (const [id, label] of MOMENTS.slice(1)) {
    const got = data.moments?.[id];
    if (got) out.push({ id, label, candle: got.candle, same: got.same === 'decision' });
  }
  return out;
}

const minutesText = (m) => {
  if (m === null || m === undefined) return null;
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h < 48 ? `${h} h${rest ? ` ${rest} min` : ''}` : `${Math.round(h / 24)} días`;
};

/** La trayectoria en palabras */
export function trajectoryWords(summary) {
  if (!summary) return '';
  const parts = [];
  parts.push(summary.to_1r_min === null || summary.to_1r_min === undefined ? 'nunca tocó +1R' : `tocó +1R a los ${minutesText(summary.to_1r_min)}`);
  if (summary.to_2r_min !== null && summary.to_2r_min !== undefined) parts.push(`+2R a los ${minutesText(summary.to_2r_min)}`);
  if (summary.best_min !== null && summary.best_min !== undefined) parts.push(`lo mejor a los ${minutesText(summary.best_min)}`);
  if (num(summary.worst_before_best) !== null) parts.push(`antes de eso llegó a ${summary.worst_before_best >= 0 ? '+' : ''}${summary.worst_before_best.toFixed(2)}R`);
  if (summary.to_minus_half_min !== null && summary.to_minus_half_min !== undefined) parts.push(`−0.5R a los ${minutesText(summary.to_minus_half_min)}`);
  return parts.join(' · ');
}

/**
 * El dibujo de la trayectoria en un rectángulo de `width` × `height`: la banda de lo mejor y lo peor de cada vela, la
 * línea de los cierres y las líneas de 0, +1R y −1R. Devuelve null sin trayectoria.
 */
export function trajectoryShape(path, width, height, pad = 4) {
  const r = path?.r || [];
  if (!r.length) return null;
  const hi = path.hi || r;
  const lo = path.lo || r;
  const top = Math.max(1.2, ...hi);
  const bottom = Math.min(-1.2, ...lo);
  const n = r.length;
  const x = (i) => pad + (n === 1 ? (width - 2 * pad) / 2 : (i / (n - 1)) * (width - 2 * pad));
  const y = (v) => pad + ((top - v) / (top - bottom)) * (height - 2 * pad);
  const fmt = (v) => Math.round(v * 10) / 10;
  const band = [...hi.map((v, i) => `${fmt(x(i))},${fmt(y(v))}`), ...lo.map((v, i) => `${fmt(x(i))},${fmt(y(v))}`).reverse()].join(' ');
  const line = r.map((v, i) => `${fmt(x(i))},${fmt(y(v))}`).join(' ');
  return { band, line, zero: fmt(y(0)), plus1: fmt(y(1)), minus1: fmt(y(-1)), top, bottom, last: r[n - 1] };
}

/**
 * La hoja «Medidas» del Excel del informe: las columnas fijas del trade y, por cada medida, una columna por momento.
 * rows: los de /api/journal/measures-table; catalog: su catálogo. Devuelve { header, groups, rows } con números o null.
 */
export function measuresSheet(rows, catalog, moments = MOMENTS.map(([id]) => id)) {
  const fixed = [['Trade', 'trade_id'], ['Grupo', 'group'], ['Moneda', 'symbol'], ['Lado', 'side'], ['Origen', 'origin'],
    ['Estrategia', 'pattern'], ['Apertura', 'opened_at'], ['Cierre', 'closed_at'], ['Entrada', 'entry'], ['Salida', 'exit'],
    ['P&L neto', 'pnl'], ['R', 'r'], ['Mejor R', 'best_r'], ['Peor R', 'worst_r']];
  const traj = [['Min. a +1R', 'to_1r_min'], ['Min. a +2R', 'to_2r_min'], ['Min. a −0.5R', 'to_minus_half_min'],
    ['Min. a lo mejor', 'best_min'], ['Lo peor antes de lo mejor (R)', 'worst_before_best']];
  const header = [...fixed.map(([t]) => t), ...traj.map(([t]) => t)];
  const groups = [];
  for (const item of catalog || []) {
    for (const m of moments) {
      header.push(`${item.label} · ${MOMENT_SHORT[m]}`);
      groups.push(item.group);
    }
  }
  const out = (rows || []).map(row => {
    const cells = fixed.map(([, k]) => (k === 'side' ? (row.side === 'Buy' ? 'Largo' : 'Corto') : row[k] ?? null));
    cells.push(...traj.map(([, k]) => num(row.trajectory?.[k])));
    for (const item of catalog || []) {
      for (const m of moments) cells.push(num(row[m]?.[item.key]));
    }
    return cells;
  });
  return { header, groups, rows: out, fixed: fixed.length + traj.length };
}
