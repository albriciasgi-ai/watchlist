import IndicatorBase from './IndicatorBase.js';
import { candleItemId } from './analysisLevels.js';
import { VpaReader, VPA_CODES, VPA_GLYPHS, VPA_NAME, describeVpa, loadVpaSettings, volumeWidthFactor, vpaBar } from './vpa.js';
import { alignY, crispWidth } from '../chartPixels.js';
import { THEME, isNewTheme } from '../uiTheme.js';

const STRONG = '#26A69A'; // Fuerza (alcista)
const WEAK = '#EF5350'; // Debilidad (bajista)
const METER_LIMIT = 3; // El panel llega a ±3
const GLYPH = VPA_GLYPHS;

/**
 * Las dos formas de detección (07/12/2026), para compararlas en el mismo gráfico. Cada una tiene su casilla en
 * `config.show` (flag), su nombre en el cuadro de la marca (label) y sus colores: fuerza (strong) y debilidad (weak).
 * recent: contra las velas anteriores (verde y rojo, el signo solo, como siempre). hour: contra la misma hora de los días
 * anteriores (celeste y naranja, el signo dentro de un círculo de borde negro y relleno transparente). Para cambiar
 * los colores o quitar el círculo (ring), se cambia aquí.
 */
const REFS = {
  recent: { flag: 'refRecent', label: 'velas', strong: '#26A69A', weak: '#EF5350', ring: false },
  hour: { flag: 'refHour', label: 'hora', strong: '#00B8D4', weak: '#FF9800', ring: true }
};
const RING_COLOR = '#000000'; // Borde del círculo de las marcas por hora (relleno transparente)
const REF_ORDER = ['recent', 'hour'];

/**
 * Lector VPA (21/11/2026): panel con el medidor de fuerza y debilidad (la evidencia que suman las velas y se desvanece)
 * y, sobre el precio, los elementos del lector con su grado. Todo con velas cerradas (vpa.js): la vela en formación
 * no tiene barra ni marca. Al pasar el mouse por la columna de una vela del panel, "Incluir en el análisis" ofrece lo
 * que leyó en ella.
 *
 * 07/12/2026: hay un lector por cada forma de detección (`params.volRef`: 'recent' o 'hour'). El panel del medidor y el
 * ancho de las velas usan el de `params.volRef`; las marcas sobre el precio se dibujan con los dos a la vez, cada uno
 * con sus colores, y se activan por separado con show.refRecent y show.refHour. Solo se calcula el que se necesita.
 */
class VPAIndicator extends IndicatorBase {
  constructor(symbol, interval, days) {
    super(symbol, interval, days);
    this.name = VPA_NAME;
    this.height = 90;
    this.enabled = false;
    this.config = loadVpaSettings(symbol);
    this.slots = {}; // ref -> { reader, index }: un lector por forma de detección y su mapa timestamp -> vela
    this.known = 0;
    this.marks = [];
  }

  /** La forma de detección del panel y del ancho de las velas */
  primaryRef() {
    return this.config.params.volRef === 'recent' ? 'recent' : 'hour';
  }

  /** El lector del panel (como antes: this.reader), o null */
  get reader() {
    return this.slots[this.primaryRef()]?.reader || null;
  }

  set reader(value) {
    if (!value) this.slots = {};
  }

  /** Las formas que hay que calcular: la del panel y las que se dibujan sobre el precio */
  _neededRefs() {
    const refs = new Set([this.primaryRef()]);
    const { show } = this.config;
    if (show.marks) for (const ref of REF_ORDER) if (show[REFS[ref].flag] !== false) refs.add(ref);
    return refs;
  }

  /** Sin el histograma (04/12) no ocupa panel: las marcas y el ancho de las velas siguen */
  getHeight() {
    return this.enabled && this.config.show.panel !== false ? this.height : 0;
  }

  async fetchData() {
    return true;
  }

  updateConfig(config) {
    // volRef solo elige cuál lector usa el panel: cambiarlo no obliga a recalcular
    const strip = ({ volRef, ...rest }) => JSON.stringify(rest);
    const paramsChanged = strip(config.params || this.config.params) !== strip(this.config.params);
    this.config = { ...this.config, ...config, show: { ...this.config.show, ...(config.show || {}) } };
    if (paramsChanged) this.slots = {};
  }

  /** Lleva los lectores a las velas cerradas de candles (la última puede estar en formación) */
  update(candles) {
    if (!candles?.length) {
      this.known = 0;
      return;
    }
    const closed = candles[candles.length - 1].in_progress ? candles.length - 1 : candles.length;
    if (closed < 2) {
      this.known = 0;
      return;
    }
    const step = candles[1].timestamp - candles[0].timestamp;
    // Si el paso cambió o la ventana de velas se movió, se rehacen todos
    for (const { reader } of Object.values(this.slots)) {
      const last = Math.min(closed, reader.length) - 1;
      if (reader.tfMs !== step || (last >= 0 && reader.t[last] !== candles[last].timestamp)) {
        this.slots = {};
        break;
      }
    }
    for (const ref of this._neededRefs()) {
      let slot = this.slots[ref];
      if (!slot) {
        slot = { reader: new VpaReader(step / 60000, { ...this.config.params, volRef: ref }), index: new Map() };
        this.slots[ref] = slot;
      }
      for (let i = slot.reader.length; i < closed; i += 1) {
        slot.index.set(candles[i].timestamp, i);
        slot.reader.push(vpaBar(candles[i]));
      }
    }
    this.known = closed;
  }

  /**
   * Ancho de cada vela a la vista según su volumen (opción «Velas con ancho por volumen»): una parte de su lugar, o null
   * para el ancho de siempre (la vela en formación, o sin volumen normal todavía). Solo velas cerradas. Usa la forma
   * de detección del panel (params.volRef)
   */
  candleWidths(visibleCandles, knownCandles) {
    if (!this.enabled || !this.config.show.widthByVolume || !visibleCandles?.length) return null;
    this.update(knownCandles);
    const reader = this.reader;
    if (!reader) return null;
    return visibleCandles.map(candle => {
      const i = this.indexOf(candle.timestamp);
      return i >= 0 ? volumeWidthFactor(reader.s.rv[i], this.config.widthFrom, this.config.widthTo, this.config.widthMax) : null;
    });
  }

  /** La posición de la vela en el lector de esa forma de detección (la del panel si no se dice), o -1 */
  indexOf(timestamp, ref = this.primaryRef()) {
    const slot = this.slots[ref];
    const i = slot?.index.get(timestamp);
    return i !== undefined && i < this.known && i < slot.reader.length ? i : -1;
  }

  selectableLevels() {
    return this.marks;
  }

  renderOverlay(ctx, bounds, visibleCandles, allCandles, priceContext = null) {
    this.update(priceContext?.knownCandles || allCandles);
    this.marks = [];
    const { show } = this.config;
    if (!show.marks || !visibleCandles?.length || !priceContext?.priceToY || !priceContext.timeToX) return;
    // Las formas activas, en orden fijo para que no cambien de lugar al apilarse
    const refs = REF_ORDER.filter(ref => show[REFS[ref].flag] !== false && this.slots[ref]);
    if (!refs.length) return;
    const barWidth = bounds.width / visibleCandles.length;
    if (barWidth < this.config.minPx) return;
    const lastVisible = visibleCandles[visibleCandles.length - 1].timestamp;
    const size = Math.max(8, Math.min(13, barWidth * 0.9));
    ctx.save();
    ctx.font = `bold ${size}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    // Las marcas de las dos formas en la misma vela se apilan una tras otra, sin taparse
    const stacked = new Map();
    for (const ref of refs) {
      const def = REFS[ref];
      const { reader } = this.slots[ref];
      const first = this.indexOf(visibleCandles[0].timestamp, ref);
      const events = reader.events;
      // Los elementos van en orden de vela: se empieza por el primero a la vista
      let lo = 0, hi = events.length;
      const from = Math.max(0, first);
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (events[mid].index < from) lo = mid + 1; else hi = mid;
      }
      for (let k = lo; k < events.length; k += 1) {
        const e = events[k];
        if (e.index >= this.known) break;
        if (!show[e.code]) continue;
        if (e.t > lastVisible) break;
        const x = priceContext.timeToX(e.t);
        if (x === null || x === undefined) continue;
        const candle = { timestamp: e.t, high: reader.h[e.index], low: reader.l[e.index] };
        const below = e.dir > 0;
        const key = `${e.index}:${below}`;
        const used = stacked.get(key) || 0; // Alto ya ocupado por las marcas de esta vela de ese lado
        const base = priceContext.priceToY(below ? candle.low : candle.high);
        ctx.globalAlpha = 0.35 + 0.65 * Math.min(1, e.grade);
        ctx.fillStyle = e.dir > 0 ? def.strong : def.weak;
        let y, cy, r;
        if (def.ring) {
          // El signo dentro de un círculo: el círculo ocupa 1.6 veces el tamaño del signo, más un respiro
          r = size * 0.8;
          cy = below ? base + 4 + used + r : base - 4 - used - r;
          y = below ? cy + size / 2 : cy + size * 0.35;
          stacked.set(key, used + size * 1.7);
          ctx.textBaseline = below ? 'bottom' : 'alphabetic';
          ctx.fillText(GLYPH[e.code] || e.code, x, y);
          ctx.beginPath();
          ctx.arc(x, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = RING_COLOR;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          const step = size + 1;
          y = below ? base + 4 + used + step : base - 4 - used;
          cy = y - size / 2;
          r = Math.max(7, size * 0.7);
          stacked.set(key, used + step);
          ctx.textBaseline = below ? 'bottom' : 'alphabetic';
          ctx.fillText(GLYPH[e.code] || e.code, x, y);
        }
        const kind = `${VPA_CODES[e.code]} ${e.dir > 0 ? 'alcista' : 'bajista'} (${Math.round(e.grade * 100)}%) · ref. ${def.label}`;
        // La forma por hora conserva el id de siempre (las marcas ya guardadas en un análisis); la de velas, el suyo
        const source = ref === 'hour' ? this.name : `${this.name} · ${def.label}`;
        this.marks.push({
          id: candleItemId(source, e.code, e.t, null, this.interval), source: this.name, kind,
          price: below ? candle.low : candle.high, time: e.t, mark: true, x, y: cy, r: Math.max(7, r)
        });
      }
    }
    // Con las dos formas a la vez, una leyenda corta de cuál es cuál
    if (refs.length > 1) {
      ctx.globalAlpha = 1;
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      let lx = (bounds.x ?? 0) + 8;
      const ly = (bounds.y ?? 0) + 15;
      for (const ref of refs) {
        const def = REFS[ref];
        const glyphWidth = ctx.measureText(GLYPH.QA).width;
        ctx.fillStyle = def.strong;
        ctx.fillText(GLYPH.QA, lx + 3, ly);
        if (def.ring) {
          ctx.beginPath();
          ctx.arc(lx + 3 + glyphWidth / 2, ly - 3.5, 7, 0, Math.PI * 2);
          ctx.strokeStyle = RING_COLOR;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        const labelX = lx + 3 + glyphWidth + 6;
        ctx.fillStyle = def.strong;
        ctx.fillText(def.label, labelX, ly);
        lx = labelX + ctx.measureText(def.label).width + 12;
      }
    }
    ctx.restore();
  }

  /**
   * Lo que leyó el lector en cada vela a la vista del panel, para "Incluir en el análisis". Con las dos formas
   * activas, la lectura de cada una, con su nombre
   */
  panelReadings(candles) {
    const readings = new Map();
    const needed = this._neededRefs();
    const refs = REF_ORDER.filter(ref => needed.has(ref) && this.slots[ref]);
    const primary = this.primaryRef();
    const use = refs.length > 1 ? refs : (this.slots[primary] ? [primary] : []);
    if (!use.length) return readings;
    for (const candle of candles) {
      const parts = [];
      for (const ref of use) {
        const i = this.indexOf(candle.timestamp, ref);
        if (i < 0) continue;
        const text = describeVpa(this.slots[ref].reader, i).join(' · ');
        parts.push(use.length > 1 ? `(${REFS[ref].label}) ${text}` : text);
      }
      if (parts.length) readings.set(candle.timestamp, `Lector VPA: ${parts.join(' | ')}`);
    }
    return readings;
  }

  render(ctx, bounds, visibleCandles) {
    if (!this.enabled || !visibleCandles?.length) return;
    const { x, y, width, height } = bounds;
    const reader = this.reader;
    ctx.fillStyle = isNewTheme() ? THEME.chartBg : '#FFFFFF';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = THEME.dark ? THEME.grid : '#DDE2E7';
    ctx.lineWidth = crispWidth(1);
    ctx.beginPath();
    ctx.moveTo(x, alignY(y));
    ctx.lineTo(x + width, alignY(y));
    ctx.stroke();

    const top = y + 20;
    const half = (height - 24) / 2;
    const zero = top + half;
    const scale = half / METER_LIMIT;
    const barWidth = width / visibleCandles.length;
    const thr = this.config.params.meter;

    ctx.strokeStyle = THEME.dark ? THEME.grid : '#E5E9ED';
    ctx.setLineDash([3, 3]);
    for (const level of [thr, -thr]) {
      const lineY = alignY(zero - Math.max(-METER_LIMIT, Math.min(METER_LIMIT, level)) * scale);
      ctx.beginPath();
      ctx.moveTo(x, lineY);
      ctx.lineTo(x + width, lineY);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = THEME.dark ? THEME.crosshair : '#B0BEC5';
    ctx.beginPath();
    ctx.moveTo(x, alignY(zero));
    ctx.lineTo(x + width, alignY(zero));
    ctx.stroke();

    let lastIndex = -1;
    if (reader && this.config.show.meter) {
      visibleCandles.forEach((candle, i) => {
        const index = this.indexOf(candle.timestamp);
        if (index < 0) return;
        lastIndex = index;
        const value = reader.s.meter[index];
        const shown = Math.max(-METER_LIMIT, Math.min(METER_LIMIT, value)) * scale;
        ctx.globalAlpha = Math.abs(value) >= thr ? 1 : 0.45;
        ctx.fillStyle = value >= 0 ? STRONG : WEAK;
        ctx.fillRect(x + i * barWidth + barWidth * 0.1, shown >= 0 ? zero - shown : zero, Math.max(barWidth * 0.8, 0.5), Math.abs(shown));
      });
      ctx.globalAlpha = 1;
    } else if (reader) {
      visibleCandles.forEach((candle) => {
        const index = this.indexOf(candle.timestamp);
        if (index >= 0) lastIndex = index;
      });
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = THEME.dark ? THEME.textMuted : '#666';
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillText('Lector VPA · fuerza y debilidad', x + 5, y + 15);
    if (lastIndex >= 0) {
      // Corto, para que quepa antes de los botones del panel: el detalle va en el cuadro de cada vela
      const value = reader.s.meter[lastIndex];
      const leg = reader.s.leg[lastIndex] > 0 ? 'alcista' : 'bajista';
      ctx.font = '10px Inter, sans-serif';
      ctx.fillStyle = THEME.dark ? THEME.textFaint : '#888';
      ctx.fillText(`medidor ${value >= 0 ? '+' : ''}${value.toFixed(2)} (${value >= 0 ? 'fuerza' : 'debilidad'}) · tramo ${leg}`, x + 190, y + 15);
    }
  }
}

export default VPAIndicator;
