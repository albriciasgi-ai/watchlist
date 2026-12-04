// Contexto OI (04/12/2026): respaldo y liquidaciones con el interés abierto, el delta y el volumen.
// El cálculo está en oiContext.js. Aquí: los datos de cada vela, el panel (barra de confluencia e histograma del
// cambio del OI, cada parte con su interruptor) y, sobre el precio, la tarjeta «Contexto ahora» y los números de las
// liquidaciones. Prototipo elegido por el usuario: el «E» del lienzo de prototipos.
import IndicatorBase from './IndicatorBase.js';
import { candleItemId } from './analysisLevels.js';
import { OI_CONTEXT_DEFAULTS, cleanOIContextConfig, computeOIContext, equalSweeps, liqChecks, liqQualifies, zonesTouched } from './oiContext.js';
import { legPivots, loadSmcSettings, mergeSmcConfig } from './smcStructure.js';
import { atrOf } from './williams.js';
import { DAY_MS, activeSource, binWidthFor, buildZones, money, pickZones, windowRange } from './liquidationZones.js';
import { pickBands } from '../hlLiquidations.js';
import { TF_MS } from '../backtesting/replayClock.js';
import { isBlind, maskDate, priceText, volumeText } from '../backtesting/blindClock.js';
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
  'swingBars', 'swingLookback', 'swingTolPct', 'liqAtZone', 'liqAtSmc', 'liqAtSwing', 'liqCombine', 'useLiqZones', 'useHyperliquid', 'zoneTolPct'];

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
    this.liquidationsIndicator = null; // Sus zonas y las franjas de Hyperliquid deciden la señal ámbar (04/12)
    this.hyperliquidIndicator = null;
    this.zoneStatus = null; // Por qué no hay zonas, para la tarjeta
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

  setZoneSources(liquidationsIndicator, hyperliquidIndicator) {
    this.liquidationsIndicator = liquidationsIndicator;
    this.hyperliquidIndicator = hyperliquidIndicator;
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
  _update(known, visibleCandles, knownUntil, live = false) {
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
      this._calcVersion, this._zoneStamp(live), this.config.liqAtSmc ? JSON.stringify(mergeSmcConfig(loadSmcSettings(this.symbol)).equal) : ''].join('|');
    if (key === this._cacheKey) return;
    this._cacheKey = key;
    const candles = known.slice(from, to + 1);
    const rows = this._rows(candles, knownUntil);
    const out = computeOIContext(rows, c);
    this._placeLiqs(rows, out, knownUntil, live);
    this.readings = new Map();
    this.order = [];
    this.rows = rows;
    this.rowIndex = new Map();
    rows.forEach((row, i) => {
      this.readings.set(row.timestamp, { ...out[i], inProgress: row.inProgress, high: row.high, low: row.low });
      this.order.push(row.timestamp);
      this.rowIndex.set(row.timestamp, i);
    });
    this.hasOI = rows.some(row => Number.isFinite(row.oi));
  }

  // ---------- zonas de liquidación (04/12) ----------

  _needsZones() {
    return this.config.liqAtZone && (this.config.useLiqZones || this.config.useHyperliquid);
  }

  /** Lo que cambia las zonas: al llegar datos nuevos se vuelve a decidir cada señal */
  _zoneStamp(live) {
    if (!this._needsZones()) return '';
    const L = this.liquidationsIndicator;
    const H = this.hyperliquidIndicator;
    let cells = 0;
    if (L) for (const list of L.bySource.values()) cells += list.length;
    return [L?.loadedTo, cells, L?.sources?.length, L?.config?.lookbackDays, L?.config?.binPct, live && H?.enabled ? H.data?.t : 0].join(':');
  }

  /** Zonas que dibujaría Liquidaciones en esa hora y a ese precio, solo con lo conocido entonces */
  _liqZonesAt(time, price) {
    const L = this.liquidationsIndicator;
    if (!L?.sources?.length || L.loadedTo === null || time > L.loadedTo) return [];
    const lookback = L.config.lookbackDays * DAY_MS;
    const source = activeSource(L.sources, time, lookback, L.config.source);
    if (!source) return [];
    const cells = L.bySource.get(source.id) || [];
    const [from, to] = windowRange(cells, time, lookback);
    const width = binWidthFor(price, L.config.binPct, source.cell_width || 0);
    const zones = buildZones(cells, from, to, width, L.config);
    return pickZones(zones, price, L.config).zones.map(zone => ({
      kind: 'liq', low: zone.low, high: zone.high, usd: zone.total, side: zone.side, source: source.label || source.id, birth: zone.birth,
      lookbackDays: L.config.lookbackDays
    }));
  }

  /** Franjas de Hyperliquid del lado que se liquidó: solo en vivo y si el mapa es de la hora de la vela */
  _hlBandsAt(time, price, side) {
    const H = this.hyperliquidIndicator;
    if (!H?.enabled || !H.data?.buckets?.length || !H.data.t) return [];
    const near = Math.max(TF_MS[this.interval] || 0, 15 * 60000);
    if (Math.abs(time - H.data.t) > near) return [];
    const bands = pickBands(H.data.buckets, price, H.config);
    const list = side === 'largos' ? bands.below : bands.above;
    return list.map(band => ({ kind: 'hl', low: band.lo, high: band.hi, usd: band.usd, side: band.side, wallets: band.wallets }));
  }

  /** Cada candidata del modo 2: busca su zona y su barrido del SMC, y se queda solo si cumple lo marcado */
  _placeLiqs(rows, out, knownUntil, live) {
    const c = this.config;
    const step = TF_MS[this.interval] || 0;
    // Los iguales con los ajustes del indicador SMC de la moneda (los que dibuja), aunque esté apagado
    const sweeps = c.liqAtSmc && out.some(r => r.liq)
      ? equalSweeps(rows, mergeSmcConfig(loadSmcSettings(this.symbol)).equal, legPivots, atrOf) : null;
    rows.forEach((row, i) => {
      const liq = out[i].liq;
      if (!liq) return;
      if (sweeps) {
        // El barrido en esta vela o en la anterior, del lado que se liquidó: cortos arriba (EQH), largos abajo (EQL)
        const dir = liq.side === 'cortos' ? 1 : -1;
        const hit = [i, i - 1].map(k => sweeps.get(k)).find(s => s && s.dir === dir);
        liq.smc = hit || null;
      }
      if (this._needsZones()) {
        const time = Math.min(row.timestamp + step, knownUntil);
        const zones = [];
        if (c.useLiqZones) zones.push(...this._liqZonesAt(time, row.close));
        if (c.useHyperliquid && live) zones.push(...this._hlBandsAt(time, row.close, liq.side));
        liq.zone = zonesTouched(row.low, row.high, zones, c.zoneTolPct)[0] || null;
      }
      if (!liqQualifies(liq, c)) out[i].liq = null;
      else liq.hits = liqChecks(liq, c).filter(k => k.ok).length;
    });
    // Para la tarjeta: si no hay de dónde sacar zonas, decirlo
    const L = this.liquidationsIndicator;
    this.zoneStatus = null;
    if (this._needsZones()) {
      const hlOn = c.useHyperliquid && live && this.hyperliquidIndicator?.enabled && this.hyperliquidIndicator.data;
      if (c.useLiqZones && L?.error && !hlOn) this.zoneStatus = 'Zonas de liquidaciones: sin respuesta';
      else if (c.useLiqZones && L && L.loadedTo !== null && !L.sources?.length && !hlOn) this.zoneStatus = 'Sin zonas de liquidaciones para esta moneda';
      else if (!c.useLiqZones && !hlOn) this.zoneStatus = 'Sin Hyperliquid en vivo: no hay zonas';
    }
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

  /** De qué indicador viene la zona: «Liquidaciones (Coinalyze)» o «Hyperliquid»; con fecha oculta, sin la fuente */
  zoneSource(zone) {
    if (zone.kind === 'hl') return 'Liquidaciones Hyperliquid';
    return isBlind() || !zone.source ? 'Liquidaciones' : `Liquidaciones (${zone.source})`;
  }

  zoneText(zone) {
    if (zone.kind === 'hl') return `en franja de ${zone.side === 'long' ? 'largos' : 'cortos'} ${money(zone.usd)} de ${this.zoneSource(zone)}`;
    return `en zona ${money(zone.usd)} de ${this.zoneSource(zone)}`;
  }

  /** La zona que mandó, en una línea: para la etiqueta junto a su franja */
  zoneLabel(n, zone) {
    if (zone.kind === 'hl') return `${n} · ${this.zoneSource(zone)} · ${zone.side === 'long' ? 'largos' : 'cortos'} ${money(zone.usd)}`;
    return `${n} · ${this.zoneSource(zone)} · ${money(zone.usd)} en ${zone.lookbackDays} d`;
  }

  liqText(liq) {
    const parts = [];
    if (liq.zone) parts.push(this.zoneText(liq.zone));
    if (liq.smc) parts.push(`barrió ${liq.smc.dir > 0 ? 'EQH' : 'EQL'} del SMC${liq.smc.reclaimed ? ' ↩' : ''}`);
    if (liq.swing) parts.push(`${liq.swing.swept ? 'barrió' : 'tocó'} el swing ${liq.swing.kind}`);
    if (!parts.length) parts.push('sin zona, barrido ni swing');
    return `Liq. de ${liq.side} · ${parts.join(' · ')}`;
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
    this.badges = []; // Círculos dibujados en este cuadro, para abrir su detalle con un clic
    if (!visibleCandles?.length) return;
    this.oiIndicator?._loadVisibleRange?.(visibleCandles);
    const knownUntil = priceContext?.knownUntil ?? Date.now();
    // Las zonas de Liquidaciones se piden aunque ese indicador esté apagado: la señal ámbar las necesita
    const L = this.liquidationsIndicator;
    if (this._needsZones() && this.config.useLiqZones && L && !L.enabled) {
      if (priceContext?.requestRedraw) L.requestRedraw = priceContext.requestRedraw;
      L._sync(knownUntil);
    }
    const live = !priceContext?.knownCandles;
    this._update(priceContext?.knownCandles || allCandles, visibleCandles, knownUntil, live);
    if (!priceContext?.priceToY || !priceContext.timeToX) return;
    const colors = this._colors();

    // Liquidaciones a la vista, numeradas en orden
    this.visibleLiqs = visibleCandles.filter(c => this.readings.get(c.timestamp)?.liq).map(c => c.timestamp);
    const barWidth = bounds.width / visibleCandles.length;
    if (this.config.showZones) this._drawSources(ctx, bounds, barWidth, priceContext, colors);
    if (this.config.showMarks && barWidth >= MIN_MARK_WIDTH) {
      const r = Math.max(6, Math.min(9, barWidth * 0.6));
      this.visibleLiqs.forEach((timestamp, k) => {
        const reading = this.readings.get(timestamp);
        const x = priceContext.timeToX(timestamp);
        if (x === null || x === undefined) return;
        const above = reading.liq.side === 'cortos';
        const y = priceContext.priceToY(above ? reading.high : reading.low) + (above ? -r - 5 : r + 5);
        this._badge(ctx, x, y, r, String(k + 1), colors, reading.liq.zone || reading.liq.smc || reading.liq.swing ? 1 : 0.55, reading.liq.hits >= 2);
        this.badges.push({ x, y, r: r + 4, timestamp, n: k + 1 });
        const id = candleItemId(this.name, `Liquidación de ${reading.liq.side}`, timestamp, null, this.interval);
        this.marks.push({ id, source: this.name, kind: `Liquidación de ${reading.liq.side}`, price: above ? reading.high : reading.low, time: timestamp, mark: true, x, y, r: r + 2 });
      });
    }

    if (this.config.showCard) this._card(ctx, bounds, visibleCandles, colors);
  }

  /**
   * Lo que hizo salir cada señal ámbar a la vista: la zona de Liquidaciones (desde que nació) o la franja de Hyperliquid,
   * hasta unas velas después de la señal, y el nivel de los iguales del SMC que barrió, desde su primer pivote
   */
  _drawSources(ctx, bounds, barWidth, { priceToY, timeToX }, colors) {
    const top = bounds.y;
    const bottom = bounds.y + bounds.height;
    const right = bounds.x + bounds.width;
    ctx.save();
    ctx.font = '10px Inter, sans-serif';
    ctx.textBaseline = 'bottom';
    const label = (text, x, y) => {
      const w = ctx.measureText(text).width + 6;
      const lx = Math.min(right - w - 2, Math.max(bounds.x + 2, x - w));
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(lx, y - 13, w, 13);
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.liq;
      ctx.textAlign = 'left';
      ctx.fillText(text, lx + 3, y - 1);
    };
    // Varias señales en la misma zona (o los mismos iguales) se dibujan una vez, con sus números juntos
    const zones = new Map();
    const levels = new Map();
    this.visibleLiqs.forEach((timestamp, k) => {
      const liq = this.readings.get(timestamp)?.liq;
      const x = timeToX(timestamp);
      if (!liq || x === null || x === undefined) return;
      if (liq.zone) {
        const key = `${liq.zone.kind}|${liq.zone.low}|${liq.zone.high}`;
        const item = zones.get(key) || { zone: liq.zone, numbers: [], first: x, last: x };
        item.numbers.push(k + 1);
        item.last = x;
        zones.set(key, item);
      }
      if (liq.smc) {
        const key = `${liq.smc.dir}|${liq.smc.level}`;
        const item = levels.get(key) || { smc: liq.smc, numbers: [], first: x, last: x };
        item.numbers.push(k + 1);
        item.last = x;
        levels.set(key, item);
      }
    });
    for (const { zone, numbers, first, last } of zones.values()) {
      const yHigh = priceToY(zone.high);
      const yLow = priceToY(zone.low);
      if (yLow < top || yHigh > bottom) continue;
      const end = Math.min(right, last + barWidth * 12);
      const born = zone.birth ? timeToX(zone.birth) : null;
      const start = Math.max(bounds.x, born ?? first - barWidth * 12, first - barWidth * 300);
      const y = Math.max(top, yHigh);
      const h = Math.max(2, Math.min(bottom, yLow) - y);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = colors.liq;
      ctx.fillRect(start, y, end - start, h);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = colors.liq;
      ctx.lineWidth = crispWidth(1);
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(start, alignY(y), end - start, h);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      label(this.zoneLabel(numbers.join(', '), zone), end, y - 1);
    }
    for (const { smc, numbers, first, last } of levels.values()) {
      const y = alignY(priceToY(smc.level));
      if (y < top || y > bottom) continue;
      const from = Math.max(bounds.x, timeToX(smc.first) ?? first - barWidth * 20);
      const smcEnd = Math.min(right, last + barWidth * 6);
      ctx.strokeStyle = colors.liq;
      ctx.lineWidth = crispWidth(1.5);
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(from, y);
      ctx.lineTo(smcEnd, y);
      ctx.stroke();
      ctx.setLineDash([]);
      label(`${numbers.join(', ')} · ${smc.dir > 0 ? 'EQH' : 'EQL'} del SMC`, smcEnd, smc.dir > 0 ? y - 2 : y + 14);
    }
    ctx.restore();
  }

  // ---------- detalle de una señal al hacer clic en su círculo (04/12) ----------

  /** El detalle de la señal bajo el clic, o null. Lo pide el gráfico antes de abrir el menú de niveles */
  detailAt(x, y) {
    if (!this.enabled || !this.badges?.length) return null;
    const hit = this.badges.find(b => Math.hypot(b.x - x, b.y - y) <= b.r);
    return hit ? this.signalDetail(hit.timestamp, hit.n) : null;
  }

  _timeText(timestamp) {
    if (isBlind()) return maskDate(timestamp);
    const d = new Date(timestamp - 5 * 3600000); // Hora de Colombia, como el resto de la app
    const two = (v) => String(v).padStart(2, '0');
    return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
  }

  _stateShort(reading) {
    if (!reading) return '–';
    if (reading.liq) return `Liq. ${reading.liq.side}`;
    if (reading.state) return reading.state > 0 ? 'Respaldo ↑' : 'Respaldo ↓';
    if (reading.weak) return reading.weak > 0 ? 'Tenue ↑' : 'Tenue ↓';
    return 'Sin respaldo';
  }

  /** Título, renglones y la tabla de las velas alrededor (5 antes y hasta 5 después, solo las ya conocidas) */
  signalDetail(timestamp, n) {
    const reading = this.readings.get(timestamp);
    const i = this.rowIndex?.get(timestamp);
    const liq = reading?.liq;
    if (!liq || i === undefined) return null;
    const rows = this.rows;
    const c = this.config;
    const lines = [];
    lines.push(`${this._timeText(timestamp)} · se liquidaron ${liq.side} · lectura ${liq.bias > 0 ? 'alcista' : 'bajista'}`);
    lines.push(this.liqDetail(liq));
    if (liq.zone) {
      const z = liq.zone;
      const where = `de ${priceText(z.low, 1)} a ${priceText(z.high, 1)}`;
      lines.push(z.kind === 'hl'
        ? `Zona: franja de ${z.side === 'long' ? 'largos' : 'cortos'} ${money(z.usd)} de ${this.zoneSource(z)}, ${where}${z.wallets ? ` · ${z.wallets} cuentas` : ''}`
        : `Zona: ${money(z.usd)} liquidados en ${z.lookbackDays} d según ${this.zoneSource(z)}, ${where}`);
    } else if (c.liqAtZone) lines.push('Zona: la mecha no tocó ninguna zona de liquidaciones');
    if (liq.smc) lines.push(`SMC: barrió ${liq.smc.dir > 0 ? 'EQH' : 'EQL'} en ${priceText(liq.smc.level, 1)}${liq.smc.reclaimed ? ' y cerró de vuelta' : ''} (iguales del ${this._timeText(liq.smc.first)} y el ${this._timeText(liq.smc.second)})`);
    else if (c.liqAtSmc) lines.push('SMC: no barrió unos iguales en esta vela ni en la anterior');
    if (liq.swing) lines.push(`Swing ${liq.swing.kind} en ${priceText(liq.swing.price, 1)} (${this._timeText(liq.swing.timestamp)}): ${liq.swing.swept ? 'la mecha lo pasó' : 'la mecha llegó'}`);
    const checks = liqChecks(liq, c).map(k => `${{ zone: 'zona', smc: 'SMC', swing: 'swing' }[k.key]} ${k.ok ? '✓' : '✗'}`);
    if (checks.length) lines.push(`Condiciones (${c.liqCombine === 'all' ? 'todas' : 'cualquiera'}): ${checks.join(' · ')}`);

    // Velas alrededor: cambio, volumen contra la media de las 20 antes de la señal, delta, cambio del OI y estado
    const ref = rows.slice(Math.max(0, i - 20), i).map(r => r.volume);
    const refVol = ref.length ? ref.reduce((a, b) => a + b, 0) / ref.length : 0;
    const from = Math.max(0, i - 5);
    const to = Math.min(rows.length - 1, i + 5);
    const table = [];
    let real = true;
    for (let k = from; k <= to; k++) {
      const row = rows[k];
      const r = this.readings.get(row.timestamp);
      const delta = Number.isFinite(row.realDelta) ? row.realDelta : row.estDelta;
      if (!Number.isFinite(row.realDelta)) real = false;
      const prev = k > 0 ? rows[k - 1].oi : null;
      const doi = Number.isFinite(row.oi) && Number.isFinite(prev) && prev ? (row.oi - prev) / prev * 100 : null;
      table.push({
        current: k === i,
        cells: [
          k === i ? `${n}` : (k < i ? `−${i - k}` : `+${k - i}`),
          this._timeText(row.timestamp),
          `${row.close >= row.open ? '+' : ''}${((row.close - row.open) / row.open * 100).toFixed(2)}%`,
          refVol > 0 ? `${(row.volume / refVol).toFixed(1)}×` : '–',
          volumeText(delta, true),
          doi === null ? '–' : `${doi >= 0 ? '+' : ''}${doi.toFixed(2)}%`,
          this._stateShort(r) + (row.inProgress ? ' (abierta)' : '')
        ]
      });
    }
    const after = to - i;
    return {
      title: `${n}. Liquidación de ${liq.side}`,
      color: LIQ_COLOR,
      lines,
      columns: ['Vela', 'Hora', 'Cambio', 'Vol.', `Delta${real ? '' : '*'}`, 'OI', 'Estado'],
      rows: table,
      note: `${after < 5 ? `Solo ${after} vela${after === 1 ? '' : 's'} después: las demás todavía no se conocen o no están a la vista. ` : ''}Vol.: veces la media de las 20 velas antes de la señal.${real ? '' : ' *Delta estimado (volumen con el signo del color de la vela): enciende Order Flow para el real.'}`
    };
  }

  /** Círculo ámbar con su número; con dos condiciones o más (zona y barrido del SMC, por ejemplo), un aro marcado */
  _badge(ctx, x, y, r, label, colors, alpha = 1, strong = false) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colors.liq;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (strong) {
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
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
    if (this.zoneStatus) lines.push({ text: this.zoneStatus, color: colors.faint, font: '10px' });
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
            this._badge(ctx, x + i * barWidth + barWidth / 2 + Math.max(r + 3, barWidth), cy, r, String(k + 1), colors, 1, reading.liq?.hits >= 2);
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
