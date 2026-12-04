// overlayHover.js - Leyendas en una sola fila y detalle al pasar el mouse (04/12/2026, pedido para la app 15).
// El mapa de liquidez, los niveles sostenidos, la defensa de zona y las liquidaciones de Hyperliquid ponían cada uno
// una línea larga arriba y la defensa, etiquetas largas sobre las velas: tapaban el gráfico. Ahora cada indicador
// pone una ficha corta en la fila de arriba y lo demás sale en un globo al pasar el mouse.
// - legendChip: ficha en la fila de arriba (de izquierda a derecha en el orden en que se dibujan los indicadores).
// - addTip: deja un globo pendiente; drawTips los dibuja al final, encima de todo.
// El lugar de la fila y los globos pendientes viven en el priceContext, que es nuevo en cada cuadro.
import { THEME } from '../uiTheme.js';

const ROW_Y = 6;
const CHIP_H = 18;
const LINE_H = 15;

const font = () => THEME.font || 'Segoe UI, sans-serif';

/** El mouse está dentro del rectángulo */
export function mouseIn(pc, x, y, w, h) {
  const m = pc?.mouse;
  return !!m && m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h;
}

/** Deja un globo para dibujar al final. lines: textos (uno por renglón); color: borde y título */
export function addTip(pc, tip) {
  if (!pc) return;
  (pc._tips ||= []).push(tip);
}

/**
 * Ficha corta de la leyenda de un indicador. text: lo corto que queda a la vista; full: renglones del globo al pasar
 * el mouse; swatches: [[color, nombre]] para los cuadritos de color (los del mapa). Devuelve su rectángulo.
 */
export function legendChip(ctx, bounds, pc, { text, full = [], swatches = [], tone = null }) {
  const x0 = pc ? (pc._chipX ??= bounds.x + 6) : bounds.x + 6;
  ctx.save();
  ctx.font = `12px ${font()}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const hasMore = full.length > 0;
  const label = hasMore ? `${text} ⓘ` : text;
  let w = ctx.measureText(label).width + 12;
  const sw = swatches.map(([, name]) => 16 + ctx.measureText(name).width + 6);
  w += sw.reduce((a, b) => a + b, 0);
  w = Math.min(w, Math.max(40, bounds.x + bounds.width - x0 - 6));
  const y = bounds.y + ROW_Y;
  const over = hasMore && mouseIn(pc, x0, y, w, CHIP_H);
  ctx.fillStyle = THEME.labelBg || 'rgba(255,255,255,0.85)';
  ctx.globalAlpha = over ? 1 : 0.85;
  ctx.fillRect(x0, y, w, CHIP_H);
  ctx.globalAlpha = 1;
  if (over) {
    ctx.strokeStyle = THEME.accent || '#2962FF';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + 0.5, y + 0.5, w - 1, CHIP_H - 1);
  }
  ctx.fillStyle = tone || THEME.textMuted || '#555';
  ctx.fillText(label, x0 + 6, y + CHIP_H / 2);
  let sx = x0 + 6 + ctx.measureText(label).width + 6;
  swatches.forEach(([color, name], i) => {
    ctx.fillStyle = color;
    ctx.fillRect(sx, y + 4, 10, 10);
    ctx.fillStyle = THEME.textMuted || '#555';
    ctx.fillText(name, sx + 14, y + CHIP_H / 2);
    sx += sw[i];
  });
  ctx.restore();
  if (pc) pc._chipX = x0 + w + 4;
  if (over) addTip(pc, { x: x0, y: y + CHIP_H + 4, lines: full, below: true });
  return { x: x0, y, w, h: CHIP_H };
}

/** Dibuja los globos pendientes, encima de todo y dentro del gráfico */
export function drawTips(ctx, bounds, pc) {
  const tips = pc?._tips;
  if (!tips?.length) return;
  pc._tips = [];
  ctx.save();
  ctx.font = `12px ${font()}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const tip of tips) {
    const lines = tip.lines.filter(Boolean);
    if (!lines.length) continue;
    const w = Math.min(bounds.width - 8, Math.max(...lines.map(l => ctx.measureText(l).width)) + 14);
    const h = lines.length * LINE_H + 8;
    // abajo del punto si cabe; si no, arriba
    let y = tip.below ? tip.y : tip.y + 12;
    if (y + h > bounds.y + bounds.height - 2) y = tip.y - h - 12;
    y = Math.max(bounds.y + 2, Math.min(y, bounds.y + bounds.height - h - 2));
    const x = Math.max(bounds.x + 4, Math.min(tip.below ? tip.x : tip.x - w / 2, bounds.x + bounds.width - w - 4));
    ctx.fillStyle = THEME.chartBg || '#FFFFFF';
    ctx.globalAlpha = 0.97;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = tip.color || THEME.accent || '#2962FF';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    lines.forEach((l, i) => {
      ctx.font = i === 0 && tip.color ? `600 12px ${font()}` : `12px ${font()}`;
      ctx.fillStyle = i === 0 && tip.color ? tip.color : (THEME.text || '#1F2328');
      ctx.fillText(l, x + 7, y + 4 + LINE_H / 2 + i * LINE_H);
    });
  }
  ctx.restore();
}
