// Contexto OI (04/12/2026): respaldo y liquidaciones con el interés abierto, el delta y el volumen.
// El cálculo está en oiContext.js. Aquí: los datos de cada vela, el panel (barra de confluencia e histograma del
// cambio del OI, cada parte con su interruptor) y, sobre el precio, la tarjeta «Contexto ahora» y los números de las
// liquidaciones. Prototipo elegido por el usuario: el «E» del lienzo de prototipos.
import IndicatorBase from './IndicatorBase.js';
import { candleItemId } from './analysisLevels.js';
import { OI_CONTEXT_DEFAULTS, cleanOIContextConfig, computeOIContext } from './oiContext.js';
import { TF_MS } from '../backtesting/replayClock.js';
import { volumeText } from '../backtesting/blindClock.js';
import { alignY, crispWidth } from '../chartPixels.js';
import { THEME, isNewTheme } from '../uiTheme.js';

export const OI_CONTEXT_NAME = 'Contexto OI';
const SETTINGS_KEY = 'oi_context_settings_';
const LIQ_COLOR = '#F59E0B';
const OI_STEP_MS = 300000; // El OI local viene cada 5 minutos
const STRIP_H = 12;
const TITLE_H = 18;
const MIN_MARK_WIDTH = 2;
// Cambiar estos ajustes obliga a calcular de nuevo; los demás solo cambian el dibujo
const CALC_KEYS = ['window', 'oiRisePct', 'volBars', 'volRise', 'requireVolume', 'liqRef', 'liqOiX', 'liqDeltaX', 'liqVolX',
  'swingBars', 'swingLookback', 'swingTolPct', 'onlyAtSwing'];

export function loadOIContextSettings(symbol) {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY + symbol)) || {};
  } catch {
    return {};
  }
}

export function saveOIContextSettings(symbol, settings) {
  try {
    localStorage.setItem(SETTINGS_KEY + symbol, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento los ajustes siguen vigentes hasta recargar
  }
}

const pct = (value) => `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;

class OIContextIndicator extends IndicatorBase {
  constructor(symbol, interval, days) {
    super(symbol, interval, days);
    this.name = OI_CONTEXT_NAME;
    this.enabled = false;
    this.config = cleanOIContextConfig({ ...OI_CONTEXT_DEFAULTS, ...loadOIContextSettings(symbol) });
    this.height = this.panelHeight();
    this.volumeIndicator = null;
    this.oiIndicator = null;
    this.orderFlowIndicator = null;
    this.readings = new Map(); // Inicio de vela → lectura
    this.order = [];           // Inicios de vela calculados, en orden
    this._cacheKey = '';
    this._calcVersion = 0;
    this._oiSorted = null;
    this._oiSortedSize = -1;
    this.marks = [];
  }

  setSources(volumeIndicator, oiIndicator, orderFlowIndicator) {
    this.volumeIndicator = volumeIndicator;
    this.oiIndicator = oiIndicator;
    this.orderFlowIndicator = orderFlowIndicator;
  }

  async fetchData() {
    return true;
  }

  getConfig() {
    return { ...this.config };
  }

  updateConfig(config) {
    const next = cleanOIContextConfig({ ...this.config, ...config });
    if (CALC_KEYS.some(key => next[key] !== this.config[key])) this._calcVersion++;
    this.config = next;
    this.height = this.panelHeight();
  }

  /** Alto del panel según lo encendido: sin barra ni histograma el panel desaparece */
  panelHeight() {
    const { showStrip, showHisto } = this.config;
    if (showStrip && showHisto) return 120;
    if (showStrip) return TITLE_H + STRIP_H + 10;
    if (showHisto) return 95;
    return 0;
  }

  getHeight() {
    return this.enabled ? this.panelHeight() : 0;
  }

  // ---------- datos ----------

  /** OI al cierre de la vela (o al último momento conocido si sigue abierta); null si no hay un punto cercano */
  _oiAt(time) {
    const map = this.oiIndicator?.dataMap;
    if (!map || map.size === 0) return null;
    if (this._oiSortedSize !== map.size) {
      this._oiSorted = Array.from(map.keys()).sort((a, b) => a - b);
      this._oiSortedSize = map.size;
    }
    const arr = this._oiSorted;
    let lo = 0, hi = arr.length - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid] <= time) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (best < 0) return null;
    const tolerance = Math.max(2 * OI_STEP_MS, TF_MS[this.interval] || 0);
    return time - arr[best] <= tolerance ? map.get(arr[best]) : null;
  }

  _rows(candles, knownUntil) {
    const step = TF_MS[this.interval] || 0;
    const footprints = this.orderFlowIndicator?.enabled ? this.orderFlowIndicator.footprintMap : null;
    return candles.map(candle => {
      const close = candle.timestamp + step;
      const at = candle.in_progress || close > knownUntil ? knownUntil : close;
      const footprint = footprints?.get(candle.timestamp);
      return {
        timestamp: candle.timestamp,
        open: candle.open, high: candle.high, low: candle.low, close: candle.close, volume: candle.volume || 0,
        oi: this._oiAt(at),
        realDelta: footprint && Number.isFinite(footprint.total_delta) ? footprint.total_delta : null,
        // El mismo estimado del panel de volumen: el volumen con el signo del color de la vela
        estDelta: candle.close > candle.open ? candle.volume || 0 : candle.close < candle.open ? -(candle.volume || 0) : 0,
        inProgress: !!candle.in_progress
      };
    });
  }

  /** Calcula las velas a la vista con la historia que piden sus ventanas, solo si algo cambió */
  _update(known, visibleCandles, knownUntil) {
    if (!known?.length || !visibleCandles?.length) return;
    const first = visibleCandles[0].timestamp;
    const lastVisible = visibleCandles[visibleCandles.length - 1].timestamp;
    let lo = 0, hi = known.length - 1, start = known.length;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (known[mid].timestamp >= first) { start = mid; hi = mid - 1; } else lo = mid + 1;
    }
    const c = this.config;
    const history = Math.max(c.window + 2 * c.volBars, c.liqRef + 2) + c.swingLookback + c.swingBars + 2;
    const from = Math.max(0, start - history);
    let to = known.length - 1;
    while (to > from && known[to].timestamp > lastVisible) to--;
    const last = known[to];
    const key = [from, known[from]?.timestamp, last?.timestamp, last?.close, last?.volume, this.oiIndicator?.dataMap?.size || 0,
      this.orderFlowIndicator?.enabled ? this.orderFlowIndicator.footprintMap?.size || 0 : -1, last?.in_progress ? Math.floor(knownUntil / 60000) : 0,
      this._calcVersion].join('|');
    if (key === this._cacheKey) return;
    this._cacheKey = key;
    const candles = known.slice(from, to + 1);
    const rows = this._rows(candles, knownUntil);
    const out = computeOIContext(rows, c);
    this.readings = new Map();
    this.order = [];
    rows.forEach((row, i) => {
      this.readings.set(row.timestamp, { ...out[i], inProgress: row.inProgress, high: row.high, low: row.low });
      this.order.push(row.timestamp);
    });
    this.hasOI = rows.some(row => Number.isFinite(row.oi));
  }

  // ---------- colores ----------

  _colors() {
    const nuevo = isNewTheme();
    return {
      up: nuevo ? THEME.up : '#26A69A',
      down: nuevo ? THEME.down : '#EF5350',
      none: THEME.dark ? '#3A424E' : '#C5CCD4',
      liq: LIQ_COLOR,
      text: THEME.dark ? THEME.text : '#333',
      muted: THEME.dark ? THEME.textMuted : '#666',
      faint: THEME.dark ? THEME.textFaint : '#888',
      bg: isNewTheme() ? THEME.chartBg : '#FFFFFF',
      grid: THEME.dark ? THEME.grid : '#DDE2E7'
    };
  }

  /** Color de la vela en la barra y en el histograma: el mismo en los dos */
  _colorOf(reading, colors) {
    if (!reading) return { color: colors.none, alpha: 1 };
    if (reading.liq) return { color: colors.liq, alpha: 1 };
    if (reading.state) return { color: reading.state > 0 ? colors.up : colors.down, alpha: 1 };
    if (reading.weak) return { color: reading.weak > 0 ? colors.up : colors.down, alpha: 0.35 };
    return { color: colors.none, alpha: 1 };
  }

  // ---------- lectura en texto ----------

  stateText(reading) {
    if (!reading || reading.oiPct === null) return 'Sin datos de OI';
    if (reading.state) return `Respaldo ${reading.state > 0 ? 'alcista' : 'bajista'} · ${reading.points}/3`;
    if (reading.weak) return `OI y delta a favor, sin volumen · ${reading.points}/3`;
    return `Sin respaldo · ${reading.points}/3`;
  }

  liqText(liq) {
    const where = liq.swing ? ` · ${liq.swing.swept ? 'barrió' : 'tocó'} el swing ${liq.swing.kind}` : ' · sin swing cerca';
    return `Liq. de ${liq.side}${where}`;
  }

  liqDetail(liq) {
    return `OI ${pct(liq.oiPct)} · Δ ${volumeText(liq.delta, true)}${liq.realDelta ? '' : ' (estimado)'} · vol ${liq.volX.toFixed(1)}× · se espera tramo ${liq.bias > 0 ? 'alcista' : 'bajista'}`;
  }

  /** Lectura de cada vela del panel, para «Incluir en el análisis» */
  panelReadings(candles) {
    const out = new Map();
    for (const candle of candles) {
      const reading = this.readings.get(candle.timestamp);
      if (!reading || reading.oiPct === null) continue;
      let text = `Contexto OI: ${this.stateText(reading)} · OI ${pct(reading.oiPct)} en ${this.config.window} velas`;
      if (reading.liq) text += ` · ${this.liqText(reading.liq)} (${this.liqDetail(reading.liq)})`;
      out.set(candle.timestamp, text);
    }
    return out;
  }

  selectableLevels() {
    return this.marks;
  }

  // ---------- sobre el precio ----------

  renderOverlay(ctx, bounds, visibleCandles, allCandles, priceContext = null) {
    this.marks = [];
    if (!visibleCandles?.length) return;
    this.oiIndicator?._loadVisibleRange?.(visibleCandles);
    const knownUntil = priceContext?.knownUntil ?? Date.now();
    this._update(priceContext?.knownCandles || allCandles, visibleCandles, knownUntil);
    if (!priceContext?.priceToY || !priceContext.timeToX) return;
    const colors = this._colors();

    // Liquidaciones a la vista, numeradas en orden
    this.visibleLiqs = visibleCandles.filter(c => this.readings.get(c.timestamp)?.liq).map(c => c.timestamp);
    const barWidth = bounds.width / visibleCandles.length;
    if (this.config.showMarks && barWidth >= MIN_MARK_WIDTH) {
      const r = Math.max(6, Math.min(9, barWidth * 0.6));
      this.visibleLiqs.forEach((timestamp, k) => {
        const reading = this.readings.get(timestamp);
        const x = priceContext.timeToX(timestamp);
        if (x === null || x === undefined) return;
        const above = reading.liq.side === 'cortos';
        const y = priceContext.priceToY(above ? reading.high : reading.low) + (above ? -r - 5 : r + 5);
        this._badge(ctx, x, y, r, String(k + 1), colors, reading.liq.swing ? 1 : 0.55);
        const id = candleItemId(this.name, `Liquidación de ${reading.liq.side}`, timestamp, null, this.interval);
        this.marks.push({ id, source: this.name, kind: `Liquidación de ${reading.liq.side}`, price: above ? reading.high : reading.low, time: timestamp, mark: true, x, y, r: r + 2 });
      });
    }

    if (this.config.showCard) this._card(ctx, bounds, visibleCandles, colors);
  }

  _badge(ctx, x, y, r, label, colors, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colors.liq;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = `bold ${Math.round(r * 1.25)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
  }

  _card(ctx, bounds, visibleCandles, colors) {
    // La última vela cerrada a la vista: la que está en formación cambia hasta cerrar
    let current = null;
    for (let i = visibleCandles.length - 1; i >= 0 && !current; i--) {
      const reading = this.readings.get(visibleCandles[i].timestamp);
      if (reading && !reading.inProgress) current = reading;
    }
    const lines = [];
    const check = (ok) => (ok ? '✓' : '✗');
    if (!this.hasOI || !current || current.oiPct === null) {
      lines.push({ text: 'Sin datos de OI para estas velas', color: colors.muted, font: '11px' });
    } else {
      const stateColor = current.state ? (current.state > 0 ? colors.up : colors.down) : current.weak ? colors.muted : colors.muted;
      lines.push({ text: this.stateText(current), color: stateColor, font: 'bold 14px' });
      lines.push({ text: `${check(current.oiUp)} OI ${pct(current.oiPct)} en ${this.config.window} velas`, color: colors.text, font: '11px' });
      const move = current.deltaSum >= 0 ? 'sube' : 'baja';
      lines.push({ text: `${check(current.deltaOk)} Delta ${volumeText(current.deltaSum, true)}${current.realDelta ? '' : ' (estimado)'} · ${current.deltaOk ? `el precio ${move}` : 'contra el precio'}`, color: colors.text, font: '11px' });
      lines.push({ text: `${check(current.volOk)} Volumen creciendo (${this.config.volBars} contra ${this.config.volBars})`, color: colors.text, font: '11px' });
    }
    const liqs = (this.visibleLiqs || []).slice(-2);
    const lastIndex = visibleCandles.length - 1;
    const indexOf = new Map(visibleCandles.map((c, i) => [c.timestamp, i]));
    liqs.forEach((timestamp) => {
      const n = this.visibleLiqs.indexOf(timestamp) + 1;
      const liq = this.readings.get(timestamp).liq;
      const ago = lastIndex - indexOf.get(timestamp);
      lines.push({ text: `${n}. ${this.liqText(liq)} · hace ${ago} velas`, color: colors.liq, font: 'bold 11px' });
    });

    const pad = 9;
    const lineH = (font) => (font.includes('14px') ? 19 : 16);
    ctx.save();
    ctx.font = 'bold 10px Inter, sans-serif';
    let width = ctx.measureText(`CONTEXTO OI · ${this.interval}`).width;
    for (const line of lines) {
      ctx.font = `${line.font} Inter, sans-serif`;
      width = Math.max(width, ctx.measureText(line.text).width);
    }
    const w = Math.min(bounds.width - 16, width + pad * 2);
    const h = pad * 2 + 14 + lines.reduce((s, line) => s + lineH(line.font), 0);
    const x = bounds.x + 8;
    const y = bounds.y + 30; // Debajo de la leyenda de la vela
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = crispWidth(1);
    ctx.strokeRect(alignY(x), alignY(y), w, h);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 10px Inter, sans-serif';
    ctx.fillStyle = colors.muted;
    let ty = y + pad + 9;
    ctx.fillText(`CONTEXTO OI · ${this.interval}`, x + pad, ty);
    ty += 5;
    for (const line of lines) {
      ty += lineH(line.font);
      ctx.font = `${line.font} Inter, sans-serif`;
      ctx.fillStyle = line.color;
      ctx.fillText(line.text, x + pad, ty - 3);
    }
    ctx.restore();
  }

  // ---------- panel ----------

  render(ctx, bounds, visibleCandles) {
    if (!this.enabled || !visibleCandles?.length) return;
    const { showStrip, showHisto } = this.config;
    if (!showStrip && !showHisto) return;
    const { x, y, width, height } = bounds;
    const colors = this._colors();
    ctx.fillStyle = colors.bg;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = crispWidth(1);
    ctx.beginPath();
    ctx.moveTo(x, alignY(y));
    ctx.lineTo(x + width, alignY(y));
    ctx.stroke();

    const barWidth = width / visibleCandles.length;
    // Con muchos paneles en una pantalla baja el panel se encoge: la barra va abajo, el histograma usa el resto y el
    // título va encima de él, sobre su propio fondo
    const stripH = showHisto ? Math.min(STRIP_H, Math.max(5, Math.round(height * 0.18))) : Math.max(4, Math.min(STRIP_H, height - TITLE_H - 4));
    const stripTop = showHisto ? y + height - stripH - 2 : y + TITLE_H;

    if (showStrip) {
      visibleCandles.forEach((candle, i) => {
        const { color, alpha } = this._colorOf(this.readings.get(candle.timestamp), colors);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillRect(x + i * barWidth + (barWidth > 3 ? 0.5 : 0), stripTop, Math.max(barWidth - (barWidth > 3 ? 1 : 0), 0.5), stripH);
      });
      ctx.globalAlpha = 1;
    }

    if (showHisto) {
      const top = y + 4;
      const bottom = showStrip ? stripTop - 3 : y + height - 3;
      const half = Math.max(1, (bottom - top) / 2);
      const zero = top + half;
      let max = 0;
      for (const candle of visibleCandles) {
        const doi = this.readings.get(candle.timestamp)?.doi;
        if (Number.isFinite(doi)) max = Math.max(max, Math.abs(doi));
      }
      ctx.strokeStyle = THEME.dark ? THEME.crosshair : '#B0BEC5';
      ctx.lineWidth = crispWidth(1);
      ctx.beginPath();
      ctx.moveTo(x, alignY(zero));
      ctx.lineTo(x + width, alignY(zero));
      ctx.stroke();
      if (max > 0) {
        visibleCandles.forEach((candle, i) => {
          const reading = this.readings.get(candle.timestamp);
          if (!Number.isFinite(reading?.doi)) return;
          const h = reading.doi / max * half;
          const { color, alpha } = this._colorOf(reading, colors);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = color;
          ctx.fillRect(x + i * barWidth + barWidth * 0.15, h >= 0 ? zero - h : zero, Math.max(barWidth * 0.7, 0.5), Math.max(1, Math.abs(h)));
        });
        ctx.globalAlpha = 1;
        // El mismo número de la liquidación en el precio, al lado de su barra
        if (this.config.showMarks && barWidth >= MIN_MARK_WIDTH) {
          const r = Math.max(4, Math.min(6, half * 0.7));
          const index = new Map(visibleCandles.map((c, i) => [c.timestamp, i]));
          (this.visibleLiqs || []).forEach((timestamp, k) => {
            const i = index.get(timestamp);
            const reading = this.readings.get(timestamp);
            if (i === undefined || !reading || !Number.isFinite(reading.doi)) return;
            const end = zero + Math.abs(reading.doi) / max * half;
            const cy = Math.max(top + r, Math.min(bottom - r, end - r));
            this._badge(ctx, x + i * barWidth + barWidth / 2 + Math.max(r + 3, barWidth), cy, r, String(k + 1), colors);
          });
        }
      }
    }

    const title = showStrip && showHisto ? 'Contexto OI · confluencia y cambio del OI' : showStrip ? 'Contexto OI · confluencia' : 'Contexto OI · cambio del OI por vela';
    const note = this.hasOI ? '' : 'Sin datos de OI para estas velas';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 11px Inter, sans-serif';
    const titleW = ctx.measureText(title).width;
    ctx.font = '10px Inter, sans-serif';
    const noteW = note ? ctx.measureText(note).width + 12 : 0;
    if (showHisto) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(x + 2, y + 2, titleW + noteW + 8, 15);
      ctx.globalAlpha = 1;
    }
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillStyle = colors.muted;
    ctx.fillText(title, x + 5, y + 13);
    if (note) {
      ctx.font = '10px Inter, sans-serif';
      ctx.fillStyle = colors.faint;
      ctx.fillText(note, x + 5 + titleW + 12, y + 13);
    }
  }
}

export default OIContextIndicator;
