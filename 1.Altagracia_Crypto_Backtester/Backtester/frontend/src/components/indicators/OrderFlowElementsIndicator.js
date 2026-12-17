import IndicatorBase from './IndicatorBase.js';
import { API_BASE_URL } from '../../config.js';
import { candleItemId } from './analysisLevels.js';
import { alignY, crispWidth } from '../chartPixels.js';
import { THEME, isNewTheme } from '../uiTheme.js';
import {
  OF_ELEMENTS, bandEnd, cleanOFElementsConfig, defaultOFElementsConfig, eventKey, firstFrom,
  knownEvents, loadOFElementsSettings
} from './ofElements.js';
import { activeRecipes, allRecipes, cleanEmaPeriod, loadSetupsConfig, recipeLabel, MAX_SETUP_WINDOW, MAX_ENTRY_BARS } from './ofSetups.js';

import { maskVolume } from '../backtesting/blindClock.js';
// 1D, 1W y 1M (la suite, 16/11): el servidor da elementos del día y ninguno de la semana ni del mes
const MINUTES_BY_INTERVAL = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '4h': 240, '1D': 1440, '1W': 10080, '1M': 43200 };
const DAY_MS = 86400000;
const MAX_VIEW_DAYS = 60; // Con más días a la vista no se piden elementos
const MAX_PAD_MS = 3 * DAY_MS;
// Velas que se retroceden al pedir setups: ventana máxima + confirmación de entrada máxima + margen
const SETUP_LOOKBACK_CANDLES = MAX_SETUP_WINDOW + MAX_ENTRY_BARS + 10;
const BAND_DAYS = 3; // Franjas nacidas antes de la vista que pueden seguir vivas
const REQUEST_GAP_MS = 500;
const ERROR_WAIT_MS = 5000;
const MAX_EVENTS = 30000;
const TABLE_HEIGHT = 92;
const TABLE_ROWS = [['delta', 'Delta'], ['maxd', 'Máx Δ'], ['mind', 'Mín Δ'], ['dv', 'Δ/Vol'], ['cum', 'Δ acum.']];
const SMALL_RGB = '245, 158, 11'; // Máx o Mín Δ casi en cero: ámbar, distinto de compra y venta
const MIN_GLYPH_PX = 4; // Con velas más angostas no caben los triángulos
const MIN_CODE_PX = 16; // Desde este ancho van los códigos bajo el triángulo
const MIN_SETUP_CODE_PX = 20; // Desde este ancho van los códigos de los elementos dentro de la caja del setup
const SETUP_FILL_ALPHA = 0;   // Relleno de la caja del setup: 0 = solo el contorno (0.06 era el tenue de antes)

/** EMA del periodo pedido y su pendiente (en ATR 14 por 3 velas): las mismas cuentas que el backend usa en el momentum */
function emaSeriesPeriod(candles, period) {
  const k = 2 / (period + 1);
  const ema = [];
  const slope = [];
  const trs = [];
  candles.forEach((candle, i) => {
    const close = candle.close ?? candle.c;
    ema.push(i === 0 ? close : close * k + ema[i - 1] * (1 - k));
    const prev = i ? (candles[i - 1].close ?? candles[i - 1].c) : close;
    trs.push(Math.max(candle.high - candle.low, Math.abs(candle.high - prev), Math.abs(candle.low - prev)));
    const recent = trs.slice(-14);
    const atr = recent.reduce((sum, value) => sum + value, 0) / recent.length;
    slope.push(i >= 3 && atr > 0 ? (ema[i] - ema[i - 3]) / atr : 0);
  });
  return { ema, slope };
}
const MIN_TABLE_TEXT_PX = 30;
const SLOPE_ATR = 0.25; // Pendiente de la EMA, en ATR por 3 velas, para contar como impulso
// Por adelantado, solo en reproducción (27/11): los elementos y los setups de las velas que vienen se piden antes.
// Cada evento trae la hora en que se conoce (`known`) y el dibujo ya filtra por ella, así que nada se adelanta a la vista
const AHEAD_CANDLES = 400;
const AHEAD_MAX_CANDLES = 1600; // Si la reproducción se las come antes del pedido siguiente, se pide más
const AHEAD_MAX_MS = 30 * DAY_MS;

function shortNumber(value, decimals = 1) {
  value = maskVolume(value);
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  if (abs >= 100) return Math.round(value).toString();
  return value.toFixed(decimals);
}

/**
 * Elementos de Orderflows Unlocked sobre las velas: franjas de zonas, celdas marcadas, contornos de
 * patrones de varias velas, un glifo por vela y la tabla de la vela en un panel. Los detecta el backend
 * con los trades reales y umbrales de los 30 días anteriores; aquí se cortan las franjas con las velas conocidas.
 */
class OrderFlowElementsIndicator extends IndicatorBase {
  constructor(symbol, interval, days) {
    super(symbol, interval, days);
    this.name = 'Elementos OF';
    this.enabled = false;
    this.height = TABLE_HEIGHT; // Solo con la tabla activa
    this.tfMinutes = MINUTES_BY_INTERVAL[interval] || parseInt(interval, 10) || 15;
    this.tfMs = this.tfMinutes * 60000;
    this.config = cleanOFElementsConfig({ ...defaultOFElementsConfig(), ...loadOFElementsSettings(symbol) });

    this.events = new Map(); // clave → evento
    this.bars = new Map(); // inicio de vela → delta, volumen, Δ/Vol y delta acumulado del día
    this.dvMarks = new Map(); // inicio de vela → lado del Delta/Volume extremo
    this.xdMarks = new Map(); // inicio de vela → lado del Extreme Delta
    this.smMarks = new Map(); // inicio de vela → color de la vela con Small Min/Max Delta
    this.loaded = null; // { start, end }: lo pedido y conocido
    this.memos = new Map(); // clave de franja → hasta dónde se revisó
    this.clock = null;
    this.generation = 0;
    this.isLoading = false;
    this.nextRequestAt = 0;
    this.retryTimer = null;
    this.error = null;
    this.warming = false;
    this.tooWide = false;
    this.targets = [];
    this.ahead = { on: true, size: AHEAD_CANDLES }; // Vale solo en reproducción (priceContext.knownCandles)

    // Setups: recetas activas y sus coincidencias, pedidas aparte al backend
    this.setupsConfig = loadSetupsConfig(symbol);
    this.matches = new Map(); // receta|lado|vela → coincidencia
    this.setupsLoaded = null;
    this.setupsGeneration = 0;
    this.setupsLoading = false;
    this.setupsNextAt = 0;
    this.setupsError = null;
  }

  /** Recetas activas o su configuración cambiaron: lo cargado ya no sirve */
  setSetupsConfig(config) {
    this.setupsConfig = config;
    this.matches.clear();
    this.setupsLoaded = null;
    this.setupsGeneration += 1;
  }

  async fetchData() {
    return null; // Pide sola la ventana visible al dibujarse
  }

  getHeight() {
    return this.enabled && this.config.showTable ? this.height : 0;
  }

  updateConfig(config) {
    const before = [this.config.target, this.config.volFilter, this.config.absorbBars].join();
    this.config = cleanOFElementsConfig({ ...this.config, ...config, codes: { ...this.config.codes, ...(config.codes || {}) } });
    if ([this.config.target, this.config.volFilter, this.config.absorbBars].join() !== before) {
      this._reset();
      this.setSetupsConfig(this.setupsConfig); // Los setups usan los mismos umbrales
    }
  }

  selectableLevels() {
    return this.targets;
  }

  destroy() {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.generation += 1;
  }

  _reset() {
    this.events.clear();
    this.bars.clear();
    this.dvMarks.clear();
    this.xdMarks.clear();
    this.smMarks.clear();
    this.memos.clear();
    this.loaded = null;
    this.generation += 1;
  }

  // ==================== DATOS ====================

  _load(visibleCandles, priceContext) {
    const { knownUntil, requestRedraw } = priceContext;
    if (!knownUntil) return;
    if (this.clock !== null && knownUntil < this.clock) this.memos.clear(); // Al retroceder se revisan de nuevo
    this.clock = knownUntil;

    const first = visibleCandles[0].timestamp;
    const last = visibleCandles[visibleCandles.length - 1].timestamp + this.tfMs;
    this.tooWide = last - first > MAX_VIEW_DAYS * DAY_MS;
    if (this.tooWide) return;

    const closedEnd = Math.floor(knownUntil / this.tfMs) * this.tfMs; // Fin de la última vela cerrada
    const wantedEnd = Math.min(last, closedEnd);
    const pad = Math.min(MAX_PAD_MS, Math.ceil(visibleCandles.length / 2) * this.tfMs);
    const loaded = this.loaded;

    const aheadEnd = this._aheadEnd(priceContext, last, closedEnd, loaded?.end, wantedEnd, this.isLoading);
    if (!loaded || first < loaded.start || first > loaded.end) {
      this._request(first - pad, last + pad, knownUntil, BAND_DAYS, true, requestRedraw);
    } else if (aheadEnd !== undefined) {
      // Reproduciendo: lo que viene se pide antes, completo hasta su propio final. Nada de eso se dibuja hasta su hora
      if (aheadEnd !== null) this._request(loaded.end - 4 * this.tfMs, aheadEnd, aheadEnd, 0, false, requestRedraw);
    } else if (loaded.end < wantedEnd) {
      // Avanzó la hora o la vista: solo lo nuevo. Cuatro velas atrás para la VA abandonada de la anterior
      this._request(loaded.end - 4 * this.tfMs, last + pad, knownUntil, 0, false, requestRedraw);
    }
  }

  /**
   * Hasta dónde pedir por adelantado. undefined: no aplica (en vivo, o mirando velas viejas): se pide como siempre.
   * null: lo adelantado todavía alcanza. Un número: el final del tramo que hay que pedir ya.
   */
  _aheadEnd(priceContext, last, closedEnd, loadedEnd, wantedEnd, busy) {
    if (!this.ahead.on || !priceContext.knownCandles || !Number.isFinite(loadedEnd) || last < closedEnd) return undefined;
    const ahead = this.ahead;
    if (loadedEnd < wantedEnd && !busy) ahead.size = Math.min(AHEAD_MAX_CANDLES, ahead.size * 2); // Se agotó
    const size = Math.min(ahead.size, Math.max(1, Math.floor(AHEAD_MAX_MS / this.tfMs)));
    if (loadedEnd - closedEnd >= (size / 2) * this.tfMs) return null;
    return closedEnd + size * this.tfMs;
  }

  _request(start, end, knownUntil, bandDays, replace, redraw) {
    if (this.isLoading) return; // Al terminar se redibuja y se vuelve a evaluar
    const wait = this.nextRequestAt - performance.now();
    if (wait > 0) {
      if (!this.retryTimer) {
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          redraw?.();
        }, wait);
      }
      return;
    }
    this.isLoading = true;
    this.nextRequestAt = performance.now() + REQUEST_GAP_MS;
    const generation = this.generation;
    const params = new URLSearchParams({
      interval: String(this.tfMinutes),
      start_timestamp: String(Math.round(start)),
      end_timestamp: String(Math.round(end)),
      known_until: String(Math.round(knownUntil)),
      target: String(this.config.target / 100),
      vol_filter: String(this.config.volFilter),
      absorb_bars: String(this.config.absorbBars ?? 10),
      band_days: String(bandDays)
    });

    fetch(`${API_BASE_URL}/api/orderflow/elements/${this.symbol}?${params}`)
      .then(response => {
        if (!response.ok) throw new Error(`Error ${response.status}`);
        return response.json();
      })
      .then(data => {
        if (!data.success) throw new Error(data.message || 'Sin respuesta del almacén');
        if (generation === this.generation) this._store(data, start, Math.min(end, data.known_until), replace);
        this.error = null;
        this.isLoading = false;
        redraw?.();
      })
      .catch(error => {
        if (this.error !== error.message) console.error(`[${this.symbol}] Error cargando Elementos OF:`, error);
        this.error = error.message;
        this.isLoading = false;
        this.nextRequestAt = performance.now() + ERROR_WAIT_MS;
      });
  }

  _loadSetups(visibleCandles, priceContext) {
    const recipes = activeRecipes(this.setupsConfig);
    const { knownUntil, requestRedraw } = priceContext;
    if (!recipes.length || !knownUntil || this.tooWide) return;
    const first = visibleCandles[0].timestamp;
    const last = visibleCandles[visibleCandles.length - 1].timestamp + this.tfMs;
    const closedEnd = Math.floor(knownUntil / this.tfMs) * this.tfMs;
    const pad = Math.min(MAX_PAD_MS, Math.max(SETUP_LOOKBACK_CANDLES, Math.ceil(visibleCandles.length / 2)) * this.tfMs);
    const loaded = this.setupsLoaded;
    const aheadEnd = this._aheadEnd(priceContext, last, closedEnd, loaded?.end, Math.min(last, closedEnd), true);
    if (!loaded || first < loaded.start || first > loaded.end) {
      this._requestSetups(first - pad, last + pad, knownUntil, recipes, true, requestRedraw);
    } else if (aheadEnd !== undefined) {
      if (aheadEnd !== null) this._requestSetups(loaded.end - SETUP_LOOKBACK_CANDLES * this.tfMs, aheadEnd, aheadEnd, recipes, false, requestRedraw);
    } else if (loaded.end < Math.min(last, closedEnd)) {
      // Ventana y confirmación de entrada pueden terminar varias velas después del primer voto
      this._requestSetups(loaded.end - SETUP_LOOKBACK_CANDLES * this.tfMs, last + pad, knownUntil, recipes, false, requestRedraw);
    }
  }

  _requestSetups(start, end, knownUntil, recipes, replace, redraw) {
    if (this.setupsLoading || performance.now() < this.setupsNextAt) {
      if (!this.setupsLoading && !this.retryTimer) {
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          redraw?.();
        }, Math.max(50, this.setupsNextAt - performance.now()));
      }
      return;
    }
    this.setupsLoading = true;
    this.setupsNextAt = performance.now() + REQUEST_GAP_MS;
    const generation = this.setupsGeneration;
    fetch(`${API_BASE_URL}/api/orderflow/setups/${this.symbol}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        interval: String(this.tfMinutes), start_timestamp: Math.round(start), end_timestamp: Math.round(end),
        known_until: Math.round(knownUntil), recipes, target: this.config.target / 100, vol_filter: this.config.volFilter
      })
    })
      .then(response => {
        if (!response.ok) throw new Error(`Error ${response.status}`);
        return response.json();
      })
      .then(data => {
        if (!data.success) throw new Error(data.message || 'Sin respuesta del almacén');
        if (generation === this.setupsGeneration) {
          if (replace) this.matches.clear();
          for (const match of data.matches) this.matches.set(`${match.id}|${match.dir}|${match.t}`, match);
          const until = Math.min(end, data.known_until);
          this.setupsLoaded = replace || !this.setupsLoaded ? { start, end: until }
            : { start: this.setupsLoaded.start, end: Math.max(this.setupsLoaded.end, until) };
        }
        this.setupsError = null;
        this.setupsLoading = false;
        redraw?.();
      })
      .catch(error => {
        if (this.setupsError !== error.message) console.error(`[${this.symbol}] Error cargando setups:`, error);
        this.setupsError = error.message;
        this.setupsLoading = false;
        this.setupsNextAt = performance.now() + ERROR_WAIT_MS;
      });
  }

  /** En qué vela votó cada casilla del setup: Map(vela → códigos). Usa la vela del voto si la trae; si no, busca el
   *  elemento en las velas del tramo (primero con la misma dirección del setup, y si no hay, en cualquiera) */
  _voteMarks(match, span, byTime) {
    const marks = new Map();
    const add = (t, code) => {
      if (!marks.has(t)) marks.set(t, []);
      if (!marks.get(t).includes(code)) marks.get(t).push(code);
    };
    const times = new Set(span.map(candle => candle.timestamp));
    for (const vote of match.votes || []) {
      const code = Array.isArray(vote) ? vote[0] : vote;
      const at = Array.isArray(vote) ? Number(vote[1]) : NaN;
      if (times.has(at)) { add(at, code); continue; }
      for (const strict of [true, false]) {
        let found = false;
        for (const candle of span) {
          const events = byTime.get(candle.timestamp) || [];
          if (events.some(event => event.code === code && (!strict || event.dir === match.dir))) {
            add(candle.timestamp, code);
            found = true;
          }
        }
        if (found) break;
      }
    }
    return marks;
  }

  /** Una caja discontinua sobre las velas del setup, de la primera a la que lo completa (borde derecho sólido).
   *  Dentro, en la vela donde votó cada elemento, su código. La etiqueta del setup queda en la esquina derecha */
  _renderSetups(ctx, visibleCandles, priceToY, timeToX, width, knownUntil, bounds) {
    if (!this.matches.size) return;
    const recipes = new Map(allRecipes(this.setupsConfig).map(recipe => [recipe.id, recipe]));
    const active = new Set(this.setupsConfig.active || []);
    const firstT = visibleCandles[0].timestamp;
    const lastT = visibleCandles[visibleCandles.length - 1].timestamp;
    // Elementos por vela, estén o no encendidos en la vista: de ahí sale en qué vela votó cada casilla
    const byTime = new Map();
    for (const event of this.events.values()) {
      if (event.t < firstT - SETUP_LOOKBACK_CANDLES * this.tfMs || event.t > lastT || event.known > knownUntil) continue;
      if (!byTime.has(event.t)) byTime.set(event.t, []);
      byTime.get(event.t).push(event);
    }
    const showChips = width >= MIN_GLYPH_PX;
    const showCodes = width >= MIN_SETUP_CODE_PX;
    const stack = new Map(); // Varias coincidencias que terminan en la misma vela se anidan
    ctx.font = this._font(10, isNewTheme() ? '600' : 'bold');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const match of this.matches.values()) {
      if (match.known > knownUntil || !active.has(match.id) || match.t < firstT || match.t > lastT) continue;
      const recipe = recipes.get(match.id);
      const span = visibleCandles.filter(candle => candle.timestamp >= match.t0 && candle.timestamp <= match.t);
      if (!span.length) continue;
      const xa = timeToX(Math.max(match.t0, firstT));
      const xb = timeToX(match.t);
      if (xa === null || xb === null) continue;
      const slot = `${match.t}|${match.dir}`;
      const level = stack.get(slot) || 0;
      stack.set(slot, level + 1);

      const high = Math.max(...span.map(c => c.high));
      const low = Math.min(...span.map(c => c.low));
      const marks = showChips ? this._voteMarks(match, span, byTime) : new Map();
      const rows = Math.max(0, ...Array.from(marks.values(), codes => codes.length));
      const strip = !marks.size ? 0 : showCodes ? rows * 13 + 2 : 6; // Franja de códigos, del lado contrario a los triángulos
      const grow = 3 + level * 3;
      const left = xa - width / 2 - level * 2;
      const right = xb + width / 2 + level * 2;
      const top = priceToY(high) - grow - (match.dir > 0 ? strip : 0);
      const bottom = priceToY(low) + grow + (match.dir > 0 ? 0 : strip);
      const rgb = this._rgb(match.dir);

      if (SETUP_FILL_ALPHA > 0) {
        ctx.fillStyle = `rgba(${rgb}, ${SETUP_FILL_ALPHA})`;
        ctx.fillRect(left, top, right - left, bottom - top);
      }
      ctx.strokeStyle = `rgba(${rgb}, 0.8)`;
      ctx.lineWidth = crispWidth(1);
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(left, top, right - left, bottom - top);
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgb(${rgb})`; // El borde sólido es la vela que completa el setup
      ctx.lineWidth = crispWidth(2);
      ctx.beginPath();
      ctx.moveTo(right, top);
      ctx.lineTo(right, bottom);
      ctx.stroke();

      // Códigos de los elementos, en su vela
      for (const [t, codes] of marks) {
        const x = timeToX(t);
        if (x === null) continue;
        codes.forEach((code, k) => {
          const y = match.dir > 0 ? top + 2 + k * 13 : bottom - 2 - 12 - k * 13;
          if (!showCodes) {
            ctx.fillStyle = `rgb(${rgb})`;
            ctx.fillRect(x - 1.5, y, 3, 4);
            return;
          }
          const w = ctx.measureText(code).width + 4;
          ctx.fillStyle = `rgba(${rgb}, 0.9)`;
          ctx.fillRect(x - w / 2, y, w, 12);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(code, x, y + 6.5);
        });
      }

      // Etiqueta del setup: en la esquina derecha, fuera de la caja y del lado contrario a los triángulos
      const label = recipeLabel(recipe);
      const labelWidth = ctx.measureText(label).width + 8;
      const labelY = match.dir > 0 ? Math.max(bounds.y + 8, top - 8) : Math.min(bounds.y + bounds.height - 8, bottom + 8);
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.fillRect(right - labelWidth, labelY - 7, labelWidth, 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, right - labelWidth / 2, labelY);
      const votes = (match.votes || []).map(([code]) => code).filter((code, k, all) => all.indexOf(code) === k).join(', ');
      const id = candleItemId('Elementos OF', `Setup ${label}`, match.t, null, this.interval);
      this.targets.push({
        id, source: 'Elementos OF', mark: true, time: match.t, price: match.dir > 0 ? low : high, x: right - labelWidth / 2, y: labelY, r: 9,
        kind: `Setup ${label}${recipe ? ` (${recipe.name})` : ''} ${match.dir > 0 ? 'alcista' : 'bajista'}: ${votes}`
      });
    }
  }

  _store(data, start, end, replace) {
    if (replace) {
      this.events.clear();
      this.bars.clear();
      this.dvMarks.clear();
      this.xdMarks.clear();
      this.smMarks.clear();
      this.memos.clear();
      this.loaded = { start, end };
    } else {
      this.loaded = { start: this.loaded?.start ?? start, end: Math.max(this.loaded?.end ?? end, end) };
    }
    this.warming = !!data.warming;
    for (const event of data.events) {
      if (event.code === 'DV') this.dvMarks.set(event.t, event.dir);
      else if (event.code === 'XD') this.xdMarks.set(event.t, event.dir);
      else if (event.code === 'SM') this.smMarks.set(event.t, event.dir);
      else this.events.set(eventKey(event), event);
    }
    for (const bar of data.bars) this.bars.set(bar.t, bar);
    if (this.events.size > MAX_EVENTS) this._reset();
  }

  // ==================== DIBUJO ====================

  _rgb(dir) {
    if (isNewTheme()) return dir > 0 ? THEME.upRgb : THEME.downRgb;
    return dir > 0 ? '38, 166, 154' : '239, 83, 80';
  }

  _font(size, weight = '') {
    return `${weight ? weight + ' ' : ''}${size}px ${isNewTheme() ? THEME.font : 'Inter, sans-serif'}`;
  }

  _target(event, geometry, extra = {}) {
    const info = OF_ELEMENTS[event.code];
    const side = event.dir > 0 ? 'alcista' : 'bajista';
    const kind = `${info.name} ${side}`;
    const id = candleItemId('Elementos OF', kind, event.t, event.lo, this.interval);
    const price = (event.lo + event.hi) / 2;
    this.targets.push({ id, source: 'Elementos OF', kind, price, time: event.t, low: event.lo, high: event.hi, ...geometry, ...extra });
  }

  renderOverlay(ctx, bounds, visibleCandles, allCandles, priceContext = null) {
    this.targets = [];
    if (!this.enabled || !visibleCandles?.length || !priceContext?.priceToY || !priceContext.timeToX) return;
    this._load(visibleCandles, priceContext);

    const { priceToY, timeToX } = priceContext;
    const knownUntil = priceContext.knownUntil ?? Infinity;
    const known = priceContext.knownCandles || allCandles || visibleCandles;
    const width = bounds.width / visibleCandles.length;
    const firstT = visibleCandles[0].timestamp;
    const lastT = visibleCandles[visibleCandles.length - 1].timestamp;
    const left = (t) => {
      const x = timeToX(t);
      return x === null ? null : x - width / 2;
    };
    const right = bounds.x + bounds.width;

    ctx.save();
    ctx.beginPath();
    ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.clip();

    if (this.config.showEMA) this._renderEMA(ctx, known, firstT, lastT, priceToY, timeToX);

    const events = knownEvents(Array.from(this.events.values()), knownUntil, this.config.codes);

    // Franjas: las más recientes que siguen vivas o terminan a la vista
    if (this.config.showBands) {
      const bands = [];
      for (const event of events) {
        if (OF_ELEMENTS[event.code].shape !== 'band' || event.t > lastT) continue;
        const key = eventKey(event);
        if (!this.memos.has(key)) this.memos.set(key, {});
        const end = bandEnd(event, known, this.memos.get(key));
        if (end !== null && end < firstT) continue;
        bands.push({ event, end });
      }
      bands.sort((a, b) => b.event.t - a.event.t);
      for (const { event, end } of bands.slice(0, this.config.maxBands)) {
        const x0 = left(event.t0) ?? bounds.x;
        const x1 = end === null ? right : (left(end) ?? right);
        if (x1 < bounds.x || x0 > right) continue;
        const top = priceToY(event.hi);
        const height = Math.max(2, priceToY(event.lo) - top);
        const rgb = this._rgb(event.dir);
        ctx.fillStyle = `rgba(${rgb}, ${this.config.bandOpacity})`;
        ctx.fillRect(x0, top, Math.max(1, x1 - x0), height);
        ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.9, this.config.bandOpacity * 3)})`;
        ctx.fillRect(x0, top, Math.max(1, Math.min(width, x1 - x0)), height); // La vela que la crea
        this._target(event, { left: x0, right: x1, top, bottom: top + height }, { live: end === null });
      }
    }

    const inView = events.filter(event => event.t >= firstT && event.t <= lastT);

    // Celdas marcadas y contornos
    for (const event of inView) {
      const shape = OF_ELEMENTS[event.code].shape;
      const rgb = this._rgb(event.dir);
      const top = priceToY(event.hi);
      const height = Math.max(2, priceToY(event.lo) - top);
      if (shape === 'mark') {
        const x0 = left(event.t);
        if (x0 === null) continue;
        ctx.fillStyle = `rgba(${rgb}, 0.35)`;
        ctx.fillRect(x0 + width * 0.08, top, width * 0.84, height);
        this._target(event, { left: x0, right: x0 + width, top, bottom: top + height });
      } else if (shape === 'box') {
        const x0 = left(event.t0);
        const x1 = left(event.t);
        if (x0 === null || x1 === null) continue;
        ctx.strokeStyle = `rgba(${rgb}, 0.85)`;
        ctx.lineWidth = crispWidth(1);
        ctx.strokeRect(x0 + 1, top - 2, x1 + width - x0 - 2, height + 4);
        this._target(event, { left: x0, right: x1 + width, top: top - 2, bottom: top + height + 2 });
      }
    }

    if (this.config.showGlyphs && width >= MIN_GLYPH_PX) this._renderGlyphs(ctx, inView, visibleCandles, priceToY, timeToX, width);
    this._loadSetups(visibleCandles, priceContext);
    this._renderSetups(ctx, visibleCandles, priceToY, timeToX, width, knownUntil, bounds);
    this._renderNotice(ctx, bounds);
    ctx.restore();
  }

  _renderGlyphs(ctx, events, visibleCandles, priceToY, timeToX, width) {
    const byCandle = new Map();
    for (const event of events) {
      if (OF_ELEMENTS[event.code].shape === 'table') continue;
      const key = `${event.t}|${event.dir}`;
      if (!byCandle.has(key)) byCandle.set(key, { t: event.t, dir: event.dir, codes: [] });
      const item = byCandle.get(key);
      if (!item.codes.includes(event.code)) item.codes.push(event.code);
    }
    const size = Math.max(3, Math.min(6, width * 0.35));
    const showCodes = width >= MIN_CODE_PX;
    ctx.font = this._font(10, isNewTheme() ? '600' : 'bold');
    ctx.textAlign = 'center';
    for (const { t, dir, codes } of byCandle.values()) {
      const index = firstFrom(visibleCandles, t);
      const candle = visibleCandles[index];
      if (!candle || candle.timestamp !== t) continue;
      const x = timeToX(t);
      if (x === null) continue;
      const rgb = this._rgb(dir);
      const baseY = dir > 0 ? priceToY(candle.low) + 4 : priceToY(candle.high) - 4;
      const tip = dir > 0 ? baseY : baseY;
      const far = dir > 0 ? baseY + size * 1.6 : baseY - size * 1.6;
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.beginPath();
      ctx.moveTo(x, tip);
      ctx.lineTo(x - size, far);
      ctx.lineTo(x + size, far);
      ctx.closePath();
      ctx.fill();
      if (showCodes) {
        ctx.textBaseline = dir > 0 ? 'top' : 'bottom';
        codes.forEach((code, k) => {
          const y = dir > 0 ? far + 2 + k * 11 : far - 2 - k * 11;
          ctx.fillText(code, x, y);
        });
      }
      const names = codes.map(code => OF_ELEMENTS[code].name).join(', ');
      const id = candleItemId('Elementos OF', `${names} ${dir > 0 ? 'alcista' : 'bajista'}`, t, null, this.interval);
      this.targets.push({
        id, source: 'Elementos OF', kind: `${names} ${dir > 0 ? '(alcista)' : '(bajista)'}`, mark: true,
        price: dir > 0 ? candle.low : candle.high, time: t, x, y: (tip + far) / 2, r: Math.max(6, size + 2)
      });
    }
  }

  _renderEMA(ctx, known, firstT, lastT, priceToY, timeToX) {
    if (!known?.length) return;
    const period = cleanEmaPeriod(this.setupsConfig?.emaPeriod);
    const from = Math.max(0, firstFrom(known, firstT) - Math.max(80, 2 * period)); // Con periodos largos, más velas para asentarse
    const to = Math.min(known.length, firstFrom(known, lastT + 1));
    const slice = known.slice(from, to);
    if (slice.length < 2) return;
    const { ema, slope } = emaSeriesPeriod(slice, period);
    ctx.lineWidth = crispWidth(1.5);
    for (let i = 1; i < slice.length; i++) {
      if (slice[i].timestamp < firstT) continue;
      const x0 = timeToX(slice[i - 1].timestamp);
      const x1 = timeToX(slice[i].timestamp);
      if (x0 === null || x1 === null) continue;
      const s = slope[i];
      ctx.strokeStyle = s >= SLOPE_ATR ? `rgb(${this._rgb(1)})` : s <= -SLOPE_ATR ? `rgb(${this._rgb(-1)})`
        : (isNewTheme() ? THEME.textMuted : '#9E9E9E');
      ctx.beginPath();
      ctx.moveTo(x0, priceToY(ema[i - 1]));
      ctx.lineTo(x1, priceToY(ema[i]));
      ctx.stroke();
    }
  }

  _renderNotice(ctx, bounds) {
    let text = null;
    if (this.error) text = 'Elementos OF: no se pudo leer el almacén de trades';
    else if (this.tooWide) text = `Elementos OF: acerca el zoom (hasta ${MAX_VIEW_DAYS} días a la vista)`;
    else if (this.warming) text = 'Elementos OF: menos de 30 días de historia, sin los elementos calibrados';
    if (!text) return;
    ctx.font = this._font(11);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isNewTheme() ? THEME.textMuted : '#9E9E9E';
    ctx.fillText(text, bounds.x + 8, bounds.y + 22);
  }

  /** Panel: la tabla de la vela, como la de las láminas */
  render(ctx, bounds, visibleCandles) {
    if (!this.enabled || !this.config.showTable || !visibleCandles?.length) return;
    const knownUntil = this.clock ?? Infinity;
    const width = bounds.width / visibleCandles.length;
    const titleH = 14;
    const rowH = (bounds.height - titleH) / TABLE_ROWS.length;
    const muted = isNewTheme() ? THEME.textMuted : '#9E9E9E';
    const text = isNewTheme() ? THEME.text : '#333333';

    ctx.save();
    ctx.beginPath();
    ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.clip();
    ctx.fillStyle = isNewTheme() ? THEME.chartBg : '#FFFFFF'; // Fondo propio del panel, también con Oscuro
    ctx.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.strokeStyle = isNewTheme() ? THEME.grid : 'rgba(0,0,0,0.08)';
    ctx.lineWidth = crispWidth(1);
    TABLE_ROWS.forEach((_, row) => {
      const y = alignY(bounds.y + titleH + row * rowH, 1);
      ctx.beginPath();
      ctx.moveTo(bounds.x, y);
      ctx.lineTo(bounds.x + bounds.width, y);
      ctx.stroke();
    });

    const showText = width >= MIN_TABLE_TEXT_PX;
    ctx.font = this._font(10);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    visibleCandles.forEach((candle, i) => {
      if (candle.timestamp + this.tfMs > knownUntil) return;
      const bar = this.bars.get(candle.timestamp);
      if (!bar) return;
      const x = bounds.x + i * width;
      const cell = (row, fill) => {
        ctx.fillStyle = fill;
        ctx.fillRect(x + 0.5, bounds.y + titleH + row * rowH + 1, width - 1, rowH - 2);
      };
      const rowOf = (key) => TABLE_ROWS.findIndex(([name]) => name === key);
      const strength = Math.min(1, Math.abs(bar.dv) / 0.5);
      // Tinte suave por la parte del volumen; color pleno donde hay un elemento de la tabla
      const xd = this.config.codes.XD ? this.xdMarks.get(candle.timestamp) : undefined;
      const dv = this.config.codes.DV ? this.dvMarks.get(candle.timestamp) : undefined;
      const sm = this.config.codes.SM ? this.smMarks.get(candle.timestamp) : undefined;
      const smRow = sm === undefined ? -1 : rowOf(sm > 0 ? 'mind' : 'maxd'); // El lado que no tuvo el control
      cell(rowOf('delta'), xd !== undefined ? `rgba(${this._rgb(xd)}, 0.75)` : `rgba(${this._rgb(bar.delta >= 0 ? 1 : -1)}, ${0.08 + 0.3 * strength})`);
      // Máx y Mín Δ: más intensos cuanto más se alejó el delta, como parte del volumen de la vela
      const reach = (value) => (bar.vol > 0 ? Math.min(1, Math.abs(value) / bar.vol / 0.5) : 0);
      if (bar.maxd != null) cell(rowOf('maxd'), `rgba(${this._rgb(1)}, ${0.06 + 0.5 * reach(bar.maxd)})`);
      if (bar.mind != null) cell(rowOf('mind'), `rgba(${this._rgb(-1)}, ${0.06 + 0.5 * reach(bar.mind)})`);
      if (smRow >= 0) cell(smRow, `rgba(${SMALL_RGB}, 0.75)`);
      if (dv !== undefined) cell(rowOf('dv'), `rgba(${this._rgb(dv)}, 0.75)`);
      cell(rowOf('cum'), `rgba(${this._rgb(bar.cum >= 0 ? 1 : -1)}, 0.12)`);
      if (!showText) return;
      const signed = (value) => (value >= 0 ? '+' : '') + shortNumber(value);
      const values = {
        delta: signed(bar.delta),
        maxd: bar.maxd != null ? signed(bar.maxd) : '·',
        mind: bar.mind != null ? signed(bar.mind) : '·',
        dv: `${Math.round(bar.dv * 100)}%`,
        cum: signed(bar.cum)
      };
      const strong = new Set([xd !== undefined && 'delta', dv !== undefined && 'dv', smRow >= 0 && TABLE_ROWS[smRow][0]]);
      TABLE_ROWS.forEach(([key], row) => {
        ctx.fillStyle = strong.has(key) ? '#FFFFFF' : text;
        ctx.fillText(values[key], x + width / 2, bounds.y + titleH + row * rowH + rowH / 2);
      });
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = muted;
    ctx.font = this._font(10);
    // Sin almacén de flujo no hay Máx ni Mín Δ exactos: se dice, en vez de dejar solo puntos
    const missingFlow = visibleCandles.some(candle => {
      const bar = this.bars.get(candle.timestamp);
      return bar && bar.maxd == null && candle.timestamp + this.tfMs <= knownUntil;
    });
    ctx.fillText(missingFlow ? `Tabla de la vela · Máx y Mín Δ: falta el almacén de flujo de ${this.symbol} para estas fechas`
      : 'Tabla de la vela', bounds.x + 6, bounds.y + 2);
    ctx.textBaseline = 'middle';
    TABLE_ROWS.forEach(([, label], row) => {
      ctx.fillText(label, bounds.x + 4, bounds.y + titleH + row * rowH + rowH / 2);
    });
    ctx.restore();
  }
}

export default OrderFlowElementsIndicator;
