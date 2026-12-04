// ZoneDefenseIndicator.js - Defensa de zona (14/11/2026), para la pestaña "Mapa" de la suite.
// Pedido del usuario: saber si sus zonas se sostienen hasta que el precio vuelve. Usa sus líneas horizontales y
// rectángulos de la moneda, y la regla de book_study de la suite (book_defense.py, /api/book/defense).
// - En cada llegada del precio a una zona, un círculo con la letra del patrón en el borde por donde llegó:
//   D defensa, A absorción (verde: aguantó con la liquidez); B barrido, R retiro y rebote (ámbar: aguantó, pero
//   la perforó o se retiró la liquidez); X retiro y cruce, C consumida (rojo: la cruzó); … en curso.
// - Al pasar el mouse por una letra, su detalle: cuánto quedó al llegar, lo negociado y la antigüedad.
// - Las zonas a 2 ATR o menos del precio, antes de que llegue, llevan una marca chica en el borde derecho; al pasar el
//   mouse, lo que hay de su lado, contra hace 30 minutos, y su antigüedad.
// - 04/12/2026: antes las etiquetas estaban siempre a la vista y tapaban el gráfico (ver overlayHover.js).
// App 1 no lo ofrece: no tiene libro grabado de sus fechas.
import IndicatorBase from './IndicatorBase.js';
import { API_BASE_URL } from '../../config.js';
import { THEME } from '../uiTheme.js';
import { visitStyle, visitLabel, statusLabel, lastVisits, summary } from '../zoneDefense.js';
import { needsFetch } from '../sustainedLevels.js';
import { legendChip, addTip, mouseIn } from './overlayHover.js';

const FRAME_MS = { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000 };
const REFRESH_MS = 60000;
const RETRY_MS = 15000;
const MAX_SPAN_MS = 24 * 3600000;   // lo que acepta el servidor
const TONES = { good: '#16A34A', mid: '#D97706', bad: '#DC2626', none: '#6B7280' };

export default class ZoneDefenseIndicator extends IndicatorBase {
  constructor(symbol, interval, days = 30) {
    super(symbol, interval, days);
    this.name = 'Defensa de zona';
    this.height = 0;
    this.enabled = false;
    this.data = null;
    this.loaded = null;
    this.loading = false;
    this.error = null;
    this.lastError = 0;
    this.generation = 0;
    this.requestRedraw = null;
    this.drawingsVersion = 0;
  }

  async fetchData() { return true; }

  hasData() { return !!this.data?.visits?.length; }

  // Los dibujos cambiaron: volver a pedir
  refresh() {
    this.loaded = null;
    this.requestRedraw?.();
  }

  dispose() {
    this.generation++;
    this.data = null;
  }

  frameMs() { return FRAME_MS[this.interval] || FRAME_MS['15m']; }

  async _request(view) {
    const generation = this.generation;
    this.loading = true;
    const p = new URLSearchParams({ from_ms: String(Math.floor(view.from)), to_ms: String(Math.ceil(view.to)) });
    try {
      const r = await fetch(`${API_BASE_URL}/api/book/defense/${encodeURIComponent(this.symbol)}?${p}`);
      const d = await r.json();
      if (generation !== this.generation) return;
      if (!r.ok || !d.success) {
        this.error = d?.detail || `error ${r.status}`;
        this.lastError = Date.now();
        return;
      }
      this.error = null;
      this.data = d;
      this.loaded = { from: view.from, to: view.to, at: Date.now() };
    } catch {
      if (generation === this.generation) {
        this.error = 'sin respuesta del servidor';
        this.lastError = Date.now();
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
        this.requestRedraw?.();
      }
    }
  }

  _sync(visibleCandles) {
    if (this.loading) return;
    const now = Date.now();
    if (this.error && now - this.lastError < RETRY_MS) return;
    const first = visibleCandles[0]?.timestamp;
    const last = visibleCandles[visibleCandles.length - 1]?.timestamp;
    if (!Number.isFinite(first) || !Number.isFinite(last)) return;
    const to = last + this.frameMs();
    const view = { from: Math.max(first, to - MAX_SPAN_MS), to };
    const want = needsFetch(this.loaded, view, now, REFRESH_MS);
    if (want) this._request(want);
  }

  renderOverlay(ctx, bounds, visibleCandles, allCandles, priceContext) {
    if (!this.enabled || !visibleCandles?.length || !priceContext) return;
    if (priceContext.requestRedraw) this.requestRedraw = priceContext.requestRedraw;
    this._sync(visibleCandles);
    const font = THEME.font || 'Segoe UI, sans-serif';
    const { priceToY, timeToX } = priceContext;
    const d = this.data;
    // Ficha corta en la fila de arriba; la explicación de las letras, al pasar el mouse (04/12/2026)
    const sum = summary(d?.visits);
    let text = sum.visits ? `Defensa ${sum.held}/${sum.visits}` : 'Defensa';
    if (this.error) text += ` · ${this.error}`;
    else if (this.loading && !this.loaded) text += ' · cargando…';
    const lines = [
      'Defensa de zona',
      'D defensa · A absorción: aguantó',
      'B barrido · R retiro y rebote: aguantó a medias',
      'X retiro y cruce · C consumida: la cruzó',
      'Pasa el mouse por una letra o una zona para ver su detalle',
    ];
    if (sum.visits) lines.push(`Aguantaron ${sum.held} de ${sum.visits}`);
    if (!this.error && d?.note) lines.push(d.note);
    legendChip(ctx, bounds, priceContext, { text, full: lines });
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (!d || !timeToX || !priceToY) { ctx.restore(); return; }

    ctx.beginPath();
    ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.clip();
    const halo = THEME.chartBg || '#FFFFFF';
    const first = visibleCandles[0].timestamp;
    const lastTs = visibleCandles[visibleCandles.length - 1].timestamp + this.frameMs();
    const n = visibleCandles.length;
    const x0 = timeToX(visibleCandles[0].timestamp);
    const x1 = timeToX(visibleCandles[n - 1].timestamp);
    const bar = n > 1 ? (x1 - x0) / (n - 1) : bounds.width / Math.max(1, n);
    const right = Math.min(x1 + bar / 2, bounds.x + bounds.width);
    // Cada visita: su círculo con la letra; el detalle (cuánto quedó, lo negociado, la antigüedad), al pasar el mouse.
    // Si dos quedan bajo el mouse, la más cercana.
    let near = null;
    for (const v of d.visits || []) {
      if (v.at < first || v.at > lastTs) continue;
      const x = timeToX(v.at);   // ya ubica la hora dentro de su vela
      if (x == null) continue;
      const xx = x - bar / 2;
      const y = priceToY(v.side === 'b' ? v.hi : v.lo);
      if (y < bounds.y - 8 || y > bounds.y + bounds.height + 8) continue;
      const s = visitStyle(v);
      const color = TONES[s.tone];
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(xx, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(xx, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 9px ${font}`;
      ctx.textAlign = 'center';
      ctx.fillText(s.letter, xx, y + 0.5);
      const m = priceContext.mouse;
      if (m) {
        const dist = Math.hypot(m.x - xx, m.y - y);
        if (dist <= 10 && (!near || dist < near.dist)) near = { dist, v, x: xx, y, color };
      }
    }
    if (near) {
      ctx.strokeStyle = near.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(near.x, near.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      const [name, ...rest] = visitLabel(near.v).split(' · ');
      const last = lastVisits(d.visits).has(near.v) ? [] : ['(visita anterior de esta zona)'];
      addTip(priceContext, { x: near.x, y: near.y, color: near.color, lines: [name.charAt(0).toUpperCase() + name.slice(1), ...rest, ...last] });
    }
    // Zonas cerca del precio, antes de que llegue: una marca chica en el borde derecho, a su precio; lo que hay de su
    // lado, contra hace 30 minutos, y su antigüedad, al pasar el mouse
    ctx.font = `600 10px ${font}`;
    ctx.textAlign = 'left';
    let lastY = -Infinity;
    const sts = [...(d.status || [])].map(st => ({ st, y: priceToY((st.lo + st.hi) / 2) })).sort((a, b) => a.y - b.y);
    for (const { st, y: y0 } of sts) {
      if (y0 < bounds.y || y0 > bounds.y + bounds.height) continue;
      const y = Math.max(y0, lastY + 13);
      lastY = y;
      const short = `${String(st.label || 'zona').split(' ')[0]} ◂`;
      const w = ctx.measureText(short).width + 8;
      const x = right - w - 2;
      const over = mouseIn(priceContext, x, y - 6, w, 12);
      ctx.globalAlpha = over ? 1 : 0.8;
      ctx.fillStyle = halo;
      ctx.fillRect(x, y - 6, w, 12);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = THEME.accent || '#2962FF';
      ctx.lineWidth = over ? 1.5 : 1;
      ctx.strokeRect(x + 0.5, y - 5.5, w - 1, 11);
      ctx.fillStyle = THEME.accent || '#2962FF';
      ctx.fillText(short, x + 4, y);
      if (over) addTip(priceContext, { x: x + w, y, color: THEME.accent || '#2962FF', lines: [`Zona ${st.label}`, ...statusLabel(st).split(' · ')] });
    }
    ctx.restore();
  }
}
