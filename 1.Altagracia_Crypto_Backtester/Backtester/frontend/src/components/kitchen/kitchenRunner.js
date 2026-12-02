// Corredor de una estrategia armada en la simulación manual (28/11/2026, etapa 2 de «varias estrategias a la vez»).
// Es la cocina sin pantalla: pide al motor como la pestaña (con lo de los próximos segundos de reproducción), recorta a
// la hora simulada, ve la señal de cada vela que cierra y, en automático, abre la orden en la cuenta de su estrategia.
// Lo que hace la pestaña con una estrategia, sin la pestaña abierta: varios corredores a la vez, cada uno con lo suyo.
// No mira el futuro: lo adelantado nunca se usa más allá de la última vela cerrada (`asOf`, `freshSignal`).
import { TF_MS, lastClosedIndex } from '../backtesting/replayClock.js';
import { pageSource } from './kitchenCatalog.js';
import {
  TF_MINUTES, VIEW_BARS, aheadBars, aheadWithoutData, allBlocksOf, asOf, closedWindow, docForEngine, dropAhead, freshSignal, kitchenTag,
  nextSignalClose, normalizeDoc, normalizeExit, signalPlan
} from './kitchenDoc.js';

export const MAX_ARMED = 4;              // Estrategias armadas a la vez en una simulación (decisión del 28/11)
export const RUN_MODES = { auto: 'Automática', alert: 'Solo avisa' };
const PLAYING_GAP_MS = 250;
const PENDING_GAP_MS = 900;
const LOG_SIZE = 6;
// Solo para mirar (el 2.º gráfico de una estrategia, 02/12): si el pedido salió sin una serie del gráfico que la estrategia
// lee (el gráfico todavía no la calculaba), se vuelve a pedir, hasta estas veces
export const LACK_GAP_MS = 2000;
export const LACK_TRIES = 10;

/** Las claves de la página que lee la estrategia: [grupo, clave] */
function pageKeysOf(doc) {
  const keys = [];
  for (const block of allBlocksOf(doc)) {
    if (!pageSource(block)) continue;
    if (block.id === 'pmark') keys.push(['marks', block.p.s]);
    else if (['psube', 'ppos', 'pumbral', 'pgrande', 'pcruza', 'pgiro'].includes(block.id)) keys.push(['nums', block.p.s]);
    else ['line', 'a', 'b'].filter(key => String(block.p[key] || '').startsWith('p:')).forEach(key => keys.push(['lines', block.p[key].slice(2)]));
  }
  return keys;
}

/**
 * arm: { id, name, version, doc, tf, mode, from, watch }. deps: { symbol, candles(tf), page(tf, velas, conocidas), evaluate(símbolo,
 * cuerpo, señal), order(plan), busy(idEstrategia), changed(), price(hora) }. `price` (02/12): el precio a una hora del reloj;
 * con él, una señal vista tarde entra al precio de ese momento y no al cierre de su vela. `from` es la última vela cerrada al armarla: lo anterior no avisa.
 * `watch` (02/12): solo mira. Calcula y recorta igual, pero no atiende señales ni abre órdenes: lo usa el 2.º gráfico de una
 * estrategia para pintar sus filas. Ahí también vuelve a pedir si faltó una serie del gráfico, y `invalidate()` pide de nuevo
 */
export class KitchenRunner {
  constructor(arm, deps) {
    this.arm = { ...arm, mode: arm.mode === 'alert' ? 'alert' : 'auto' };
    this.watch = arm.watch === true;
    this.stale = false;          // Lo calculado ya no vale (cambiaron los indicadores del gráfico): se pide aunque alcance
    this.lackTries = 0;
    this.lackTimer = 0;
    this.doc = normalizeDoc(arm.doc);
    this.engine = docForEngine(this.doc);
    this.exit = normalizeExit(this.doc.exit);
    this.keys = pageKeysOf(this.doc);
    this.tf = TF_MINUTES[arm.tf] ? arm.tf : '15m';
    this.tfMs = TF_MS[this.tf];
    this.deps = deps;
    this.result = null;          // La última respuesta entera, con lo adelantado: nunca se usa sin recortar
    this.seenUntil = Number.isFinite(arm.from) ? arm.from : null;
    this.flight = null;
    this.lastAt = 0;
    this.again = 0;
    this.error = null;
    this.log = [];               // Lo último que hizo: { time, side, status, why, order }
    this.signals = 0;
    this.counts = { opened: 0, busy: 0, missed: 0, alert: 0, error: 0 };   // Qué pasó con cada señal (para «Comparar»)
    this.stopped = false;
  }

  get id() { return this.arm.id; }

  stop() {
    this.stopped = true;
    this.flight?.abort?.();
    clearTimeout(this.again);
    clearTimeout(this.lackTimer);
  }

  /** Lo calculado deja de valer (se encendió o se cambió un indicador del gráfico): el próximo `update` pide otra vez */
  invalidate() {
    this.stale = true;
    this.lackTries = 0;
    // Una armada también reintenta si la serie todavía no llega (02/12, tanda 4): al encender el indicador, el gráfico
    // la calcula un momento después. Sin esto quedaba sin ella hasta agotar lo adelantado (T16: sus 8 primeras señales)
    this.retryLack = true;
  }

  /** La última vela cerrada del marco de la estrategia en esa hora simulada */
  lastTime(now) {
    const main = this.deps.candles(this.tf) || [];
    const index = Number.isFinite(now) ? lastClosedIndex(main, this.tf, now) : -1;
    return index >= 0 ? main[index].timestamp : null;
  }

  /** Lo calculado, recortado a la última vela cerrada en esa hora simulada: lo único que se muestra (etapa 3) */
  fresh(now) {
    const last = this.lastTime(now);
    if (last === null || !this.result || this.result.symbol !== this.deps.symbol) return null;
    return asOf(this.result, last, VIEW_BARS);
  }

  /** Las horas de sus señales ya cerradas, para la tira del gráfico */
  signalTimes(now) {
    const fresh = this.fresh(now);
    return fresh ? (fresh.signals || []).map(signal => fresh.times?.[signal.i]).filter(Number.isFinite) : [];
  }

  /**
   * Si todavía no tiene lo calculado para la vela de ahora (02/12): la primera respuesta, o el order flow que se está
   * leyendo, o la simulación pasó lo adelantado. Mientras tanto el reloj se retiene en el cierre de la vela en curso:
   * antes seguía, y una señal de esas velas se veía tarde o se perdía sin anotarse (tanda 3 de las pruebas). Con un
   * error no retiene: la reproducción no se queda colgada
   */
  waiting(now) {
    if (this.watch || this.stopped || this.error) return false;
    const last = this.lastTime(now);
    if (last === null) return false;
    const have = this.result;
    return !have || have.symbol !== this.deps.symbol || !!have.pending || last < have.baseTime || last > have.endTime;
  }

  /** La hora en que el reloj se detiene por esta estrategia: el cierre de la vela de su próxima señal, o null. Si todavía
   *  no tiene lo calculado, el cierre de la vela en curso */
  nextStop(now) {
    const last = this.lastTime(now);
    if (last !== null && this.waiting(now)) return last + 2 * this.tfMs;
    if (last === null || !this.result || this.result.pending || this.result.symbol !== this.deps.symbol) return null;
    // Lo calculado no llega a la vela en curso (02/12, tanda 7: una estrategia que lee marcas del gráfico no se adelanta):
    // el reloj se detiene en su cierre, para pedirla antes de seguir. Si no, pasaba de largo y la señal se veía tarde
    if (this.result.endTime < last + this.tfMs) return last + 2 * this.tfMs;
    return nextSignalClose(this.result, last, this.tfMs);
  }

  /** Cada cambio de hora: si cerró una vela con señal, la atiende; si lo calculado no alcanza, pide más */
  update({ now, playing = false, speed = 1, price = null }) {
    if (this.stopped) return;
    const last = this.lastTime(now);
    if (last === null) return;
    // Si la simulación retrocede, las velas que vuelven a cerrar avisan otra vez
    if (this.seenUntil === null || last < this.seenUntil) this.seenUntil = last;
    if (!this.watch) this.attend(last, price, now);
    this.request(now, last, playing, speed);
  }

  attend(last, price, now) {
    const have = this.result;
    if (!have || have.pending || have.symbol !== this.deps.symbol) return;
    const fresh = asOf(have, last, VIEW_BARS);
    const evalTime = fresh?.times?.length ? Math.min(fresh.times[fresh.times.length - 1], last) : null;
    if (evalTime === null) return;
    const signal = freshSignal(fresh, { seenUntil: this.seenUntil, lastTime: last, tfMs: this.tfMs });
    this.seenUntil = Math.max(this.seenUntil ?? evalTime, evalTime);
    if (!signal) return;
    this.signals += 1;
    const entry = { time: signal.time, side: signal.side > 0 ? 'long' : 'short' };
    if (signal.missed) return this.note({ ...entry, status: 'missed' });
    if (signal.both) return this.note({ ...entry, status: 'both' });   // Largo y corto en la misma vela: no entra
    if (this.arm.mode === 'alert') return this.note({ ...entry, status: 'alert' });
    if (this.deps.busy(this.arm.id)) return this.note({ ...entry, status: 'busy' });
    const main = this.deps.candles(this.tf) || [];
    const index = lastClosedIndex(main, this.tf, signal.time + this.tfMs);
    const bar = index >= 0 && main[index].timestamp === signal.time ? main[index] : null;
    // La entrada es el precio de la hora del reloj (02/12). Antes, sin él, el cierre de la vela de la señal: una señal vista
    // tarde (hasta 3 velas) quedaba como una limit a ese cierre, lejos del precio, y la cuenta ocupada hasta llenarse (en la
    // tanda 3 de las pruebas, 18 días). Sin `deps.price`, el precio que llegue y si no, el cierre
    const live = Number.isFinite(now) ? Number(this.deps.price?.(now)) : NaN;
    const entryPrice = live > 0 ? live : Number.isFinite(price) && price > 0 ? price : bar?.close;
    const plan = signalPlan(this.exit, { signal, candle: bar, entry: entryPrice });
    if (!plan.ok) return this.note({ ...entry, status: 'error', why: plan.why });
    const out = this.deps.order({
      ...plan, time: last + this.tfMs, sizeMode: this.exit.sizeMode, amount: this.exit.amount, boxId: null,
      tag: kitchenTag({ name: this.arm.name, id: this.arm.id, version: this.arm.version, signal, mode: 'auto', from: plan.from })
    }) || { ok: false, why: 'Sin gestor de órdenes.' };
    return this.note(out.ok ? { ...entry, status: 'opened', order: out.order?.tradeNumber ?? out.order?.id } : { ...entry, status: 'error', why: out.why });
  }

  note(item) {
    this.counts[item.status] = (this.counts[item.status] || 0) + 1;
    this.log = [item, ...this.log].slice(0, LOG_SIZE);
    this.deps.changed?.();
  }

  request(now, last, playing, speed) {
    const have = this.result;
    const covered = have && have.symbol === this.deps.symbol && last >= have.baseTime && last <= have.refillAt && !have.pending && !this.stale;
    if (covered || this.flight) return;
    const wait = (have?.pending ? PENDING_GAP_MS : playing ? PLAYING_GAP_MS : 0) - (Date.now() - this.lastAt);
    if (wait > 0) {
      clearTimeout(this.again);
      this.again = setTimeout(() => this.deps.poke?.(), wait);
      return;
    }
    let window_ = closedWindow(this.deps.candles(this.tf) || [], this.tf, now, VIEW_BARS, aheadBars(speed, this.tfMs));
    if (!window_) return;
    const tail = window_.rows.slice(-window_.view).map(row => ({ timestamp: row[0], open: row[1], high: row[2], low: row[3], close: row[4], volume: row[5] }));
    let page = this.deps.page?.(this.tf, tail, window_.view - window_.ahead) || null;
    const drop = this.keys.some(([group]) => group === 'marks') ? window_.ahead : aheadWithoutData(window_, page, this.keys);
    if (drop > 0) ({ window: window_, page } = dropAhead(window_, page, drop));
    const hasPage = page && ['lines', 'nums', 'marks'].some(group => Object.keys(page[group] || {}).length);
    // Una serie del gráfico que la estrategia lee y que todavía no llegó: sin ella esos bloques no cuentan en esta respuesta
    const lacking = this.keys.some(([group, key]) => !page?.[group]?.[key]);
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    this.flight = controller || {};
    this.lastAt = Date.now();
    this.stale = false;
    const symbol = this.deps.symbol;
    Promise.resolve(this.deps.evaluate(symbol, {
      tf: TF_MINUTES[this.tf], candles: window_.rows, view: window_.view, doc: this.engine, pick: null,
      ...(hasPage ? { page: { lines: page.lines, nums: page.nums, marks: page.marks } } : {}),
      ...(page?.settings && Object.keys(page.settings).length ? { settings: page.settings } : {})
    }, controller?.signal)).then(data => {
      if (this.stopped) return;
      this.result = {
        ...data, symbol, baseTime: window_.lastTime, endTime: window_.endTime, lacking,
        refillAt: window_.atEnd ? Infinity : window_.lastTime + Math.floor(window_.ahead / 2) * this.tfMs
      };
      this.error = null;
      // Solo para mirar: con la reproducción en pausa nadie más vuelve a pedir, así que la serie que faltó se pide aquí,
      // un rato después (el gráfico la está calculando)
      if ((this.watch || this.retryLack) && lacking && this.lackTries < LACK_TRIES) {
        this.lackTries += 1;
        clearTimeout(this.lackTimer);
        this.lackTimer = setTimeout(() => {
          if (this.stopped) return;
          this.stale = true;
          this.deps.poke?.();
        }, this.deps.lackGapMs ?? LACK_GAP_MS);
      } else if (!lacking) {
        this.lackTries = 0;
        this.retryLack = false;
      }
    }).catch(problem => {
      if (problem?.name !== 'AbortError') this.error = problem?.message || 'No se pudo consultar el backend';
    }).finally(() => {
      this.flight = null;
      if (!this.stopped) this.deps.changed?.();
    });
  }
}

/** Lo que dice el registro de un corredor, en palabras */
export function runnerText(item) {
  const side = item.side === 'long' ? 'largo' : 'corto';
  switch (item.status) {
    case 'opened': return `señal de ${side}: abrió el trade #${item.order}`;
    case 'busy': return `señal de ${side}: ya tenía una posición en su cuenta, solo avisó`;
    case 'missed': return `señal de ${side} que llegó tarde: solo avisó`;
    case 'alert': return `señal de ${side} (solo avisa)`;
    case 'both': return 'señales de largo y de corto en la misma vela: no abrió, como en el backtesting global';
    default: return `señal de ${side}: no abrió (${item.why || 'error'})`;
  }
}
