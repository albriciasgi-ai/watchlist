// Clusters de volumen de un perfil (28/11/2026, pedido del usuario para la cocina de estrategias): las zonas de precio
// donde se negoció mucho más que en el resto del perfil, estén dentro o fuera del área de valor. Lógica pura.

export const NODE_FACTOR = 1.5;   // Una franja cuenta si su volumen, suavizado, pasa tantas veces el promedio del perfil
export const NODE_MAX = 5;        // Clusters que se ofrecen por perfil: los de más volumen
export const NODE_MIN_SHARE = 0.02;   // Un montón con menos de esta parte del volumen del perfil no es un cluster

/**
 * Los clusters de un perfil: tramos seguidos de franjas con mucho volumen.
 * levels: las franjas del perfil, de abajo hacia arriba ({ price, volume, levelLow, levelHigh, isValueArea }).
 * Devuelve, de arriba hacia abajo, { lo, hi, peak (el precio de su franja de más volumen), share (su parte del volumen
 * del perfil, de 0 a 1), inValue (si su pico está dentro del área de valor) }.
 * El volumen se suaviza con las franjas vecinas (un perfil de 400 franjas es muy dentado): sin eso, un cluster saldría
 * partido en pedazos de una franja.
 */
export function volumeNodes(levels, { factor = NODE_FACTOR, max = NODE_MAX, minShare = NODE_MIN_SHARE } = {}) {
  const rows = Array.isArray(levels) ? levels : [];
  const n = rows.length;
  if (n < 5) return [];
  const total = rows.reduce((sum, row) => sum + (row.volume || 0), 0);
  if (!(total > 0)) return [];
  const radius = Math.max(1, Math.round(n / 100));
  const smooth = rows.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (let k = Math.max(0, i - radius); k <= Math.min(n - 1, i + radius); k += 1) { sum += rows[k].volume || 0; count += 1; }
    return sum / count;
  });
  const limit = (total / n) * factor;
  const found = [];
  let start = -1;
  for (let i = 0; i <= n; i += 1) {
    const high = i < n && smooth[i] >= limit;
    if (high && start < 0) start = i;
    if (!high && start >= 0) {
      // El suavizado ensancha los bordes: se recortan las franjas de las puntas que solas no llegan
      let last = i - 1;
      while (start < last && (rows[start].volume || 0) < limit) start += 1;
      while (last > start && (rows[last].volume || 0) < limit) last -= 1;
      const stop = last + 1;
      let peak = start;
      let volume = 0;
      for (let k = start; k < stop; k += 1) {
        volume += rows[k].volume || 0;
        if ((rows[k].volume || 0) > (rows[peak].volume || 0)) peak = k;
      }
      const half = (rows[1].price - rows[0].price) / 2;
      found.push({
        lo: rows[start].levelLow ?? rows[start].price - half, hi: rows[stop - 1].levelHigh ?? rows[stop - 1].price + half,
        peak: rows[peak].price, share: volume / total, inValue: !!rows[peak].isValueArea
      });
      start = -1;
    }
  }
  return found.filter(node => node.share >= minShare).sort((a, b) => b.share - a.share).slice(0, Math.max(0, max)).sort((a, b) => b.peak - a.peak);
}
