// stockStream.js - El vivo de las acciones en diferido (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 2).
//
// Las acciones no están en el WebSocket de Bybit. Esta fuente se registra en el WebSocketManager de App 1 (setSource):
// las acciones que miran los gráficos se piden al servidor (/api/stocks/stream) cada pocos segundos, por marco, y se
// entregan como mensajes con la forma de los de Bybit (kline.<marco>.<acción> y tickers.<acción>). Así el gráfico de App 1
// y la cuadrícula de la Watchlist las reciben sin cambios. El servidor nunca da nada posterior al reloj en diferido.
// Sin React, para probarlo con node (tests/stockstream.test.mjs).
export const POLL_MS = 3000;
export const HIDDEN_POLL_MS = 15000;      // con la página oculta (Electron sigue trabajando en la bandeja)
export const MAX_PER_REQUEST = 60;

const STOCK_RE = /^[A-Z]{1,5}(\.[A-Z]{1,2})?$/;

/** Una acción de EE. UU.: letras, sin USDT (las monedas de la suite son perpetuos USDT) */
export const isStock = (symbol) => STOCK_RE.test(String(symbol || '')) && !String(symbol).endsWith('USDT');

/** Los mensajes de una acción del vivo del servidor: cada vela (la anterior y la actual) y el precio con su cambio */
export function streamMessages(item, interval) {
  if (!item || item.error || !item.symbol) return [];
  const out = (item.klines || []).map(k => ({ topic: `kline.${interval}.${item.symbol}`, data: [k] }));
  if (item.price != null) {
    const data = { lastPrice: String(item.price) };
    if (item.change_pct != null) data.price24hPcnt = String(item.change_pct / 100);
    out.push({ topic: `tickers.${item.symbol}`, data });
  }
  return out;
}

/**
 * La fuente: { handles, watch, unwatch, poll, stop, watched }.
 * fetchJson(ruta) -> respuesta; deliver(mensaje) -> al WebSocketManager; hidden() -> si la página no se ve.
 */
export function createStockSource({ fetchJson, deliver, hidden = () => false, setTimer = setTimeout,
                                    clearTimer = clearTimeout } = {}) {
  const watched = new Map();           // marco -> Map(acción -> cuántos)
  const sent = new Map();              // "marco|acción" -> la última vela entregada (para no repetir)
  let timer = null;
  let busy = false;
  let stopped = false;

  const schedule = (ms) => {
    if (stopped) return;
    clearTimer(timer);
    timer = setTimer(() => { timer = null; poll(); }, ms);
  };

  async function poll() {
    if (busy || stopped) return;
    if (!watched.size) return;
    busy = true;
    try {
      for (const [interval, symbols] of [...watched.entries()]) {
        const names = [...symbols.keys()];
        for (let i = 0; i < names.length; i += MAX_PER_REQUEST) {
          const part = names.slice(i, i + MAX_PER_REQUEST);
          let res;
          try {
            res = await fetchJson(`/api/stocks/stream?symbols=${part.join(',')}&interval=${interval}`);
          } catch {
            continue;                  // el servidor sin claves o caído: se vuelve a pedir en la vuelta siguiente
          }
          Object.values(res?.items || {}).forEach(item => {
            if (!watched.get(interval)?.has(item.symbol)) return;
            streamMessages(item, interval).forEach(msg => {
              if (msg.topic.startsWith('kline.')) {
                const key = `${msg.topic}|${msg.data[0].start}`;
                const text = JSON.stringify(msg.data[0]);
                if (sent.get(key) === text) return;          // la vela no cambió
                sent.set(key, text);
              }
              deliver(msg);
            });
          });
        }
      }
    } finally {
      busy = false;
      if (sent.size > 2000) sent.clear();
      if (watched.size) schedule(hidden() ? HIDDEN_POLL_MS : POLL_MS);
    }
  }

  return {
    handles: isStock,
    watch(symbol, interval) {
      const iv = String(interval);
      if (!watched.has(iv)) watched.set(iv, new Map());
      const m = watched.get(iv);
      m.set(symbol, (m.get(symbol) || 0) + 1);
      schedule(80);                    // la primera vuelta enseguida (juntando los gráficos que se arman a la vez)
    },
    unwatch(symbol, interval) {
      const iv = String(interval);
      const m = watched.get(iv);
      if (!m || !m.has(symbol)) return;
      const left = m.get(symbol) - 1;
      if (left > 0) m.set(symbol, left);
      else m.delete(symbol);
      if (!m.size) watched.delete(iv);
      [...sent.keys()].forEach(k => { if (k.startsWith(`kline.${iv}.${symbol}|`)) sent.delete(k); });
      if (!watched.size) { clearTimer(timer); timer = null; }
    },
    poll,
    stop() { stopped = true; clearTimer(timer); timer = null; },
    watched: () => [...watched.entries()].map(([iv, m]) => [iv, [...m.keys()]]),
  };
}

let installed = null;

/** Registra la fuente en el WebSocketManager de App 1 (una vez por página) */
export function installStockSource(wsManager, fetchJson) {
  if (installed) return installed;
  installed = createStockSource({
    fetchJson,
    deliver: (msg) => wsManager.deliver(msg),
    hidden: () => typeof document !== 'undefined' && document.hidden,
  });
  wsManager.setSource(installed);
  return installed;
}
