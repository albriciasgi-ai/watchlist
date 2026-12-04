// Pestañas de la suite (en Electron, ventanas): la 1 es la principal y de la 2 a la 5 se abren desde el menú
// "Pestañas", cada una con el módulo que se elija (gráfico, Watchlist, journal o bot). Como el 2.o gráfico de App 1,
// cada una tiene sus marcos, indicadores y ajustes de indicadores; los dibujos son por moneda (los guarda el servidor)
// y viajan al instante a las demás por BroadcastChannel, igual que las monedas agregadas.
// Solo la pestaña 1 toma las imágenes del journal y da los avisos de Windows.
import { installOwnSettings } from '@app1/components/backtesting/secondaryStorage.js';
import { scannerTabNumber } from './tabChoice.js';

export const MAX_TABS = 5;
export const MODULES = ['chart', 'watchlist', 'journal', 'bot', 'mapa', 'monedas', 'seguimiento', 'central', 'ayuda'];

const params = (() => {
  try {
    return new URLSearchParams(window.location.search);
  } catch {
    return new URLSearchParams();
  }
})();

export const TAB = (() => {
  const n = parseInt(params.get('pestana'), 10);
  return n >= 2 && n <= MAX_TABS ? n : 1;
})();

/** El módulo con que se abrió esta pestaña desde el menú (?modulo=...), o null */
export const MODULE_PARAM = MODULES.includes(params.get('modulo')) ? params.get('modulo') : null;

/**
 * La moneda y el marco con que se abrió (13/11, el mapa los trae del gráfico principal; 23/11, el scanner), o null.
 * Las del scanner llegan hasta 24 letras antes de USDT
 */
export const URL_SYMBOL = /^[A-Z0-9]{2,28}$/.test(params.get('moneda') || '') ? params.get('moneda') : null;
export const URL_TIMEFRAME = ['1m', '5m', '15m', '1h', '4h'].includes(params.get('marco')) ? params.get('marco') : null;
/** La estrategia guardada con que se abrió el gráfico (28/11): { id, v }, o null */
export const URL_STRATEGY = (() => {
  const id = params.get('estrategia') || '';
  const v = parseInt(params.get('version'), 10);
  return /^[A-Za-z0-9_-]{1,60}$/.test(id) && v >= 1 ? { id, v } : null;
})();
/** El marco para el gráfico (23/11): también 1D, 1W y 1M, que el mapa no tiene */
export const URL_CHART_TIMEFRAME = ['1m', '5m', '15m', '1h', '4h', '1D', '1W', '1M'].includes(params.get('marco')) ? params.get('marco') : null;

// La pestaña que abre el scanner (23/11) lo anota en su ventana: lo sigue siendo al recargarla, y deja de serlo si se abre
// desde el menú "Pestañas". Así el scanner reusa su pestaña y nunca reemplaza un gráfico abierto a mano
const ROLE_KEY = 'suite_tab_role';
// Desde el 03/12 también el Bot y los Semáforos abren sus monedas en una pestaña suya, como el scanner
export const TAB_ROLES = ['scanner', 'bot', 'semaforos'];
const ROLE_NAME = { scanner: 'Watchlist', bot: 'Bot', semaforos: 'Semáforos' };
export const TAB_ROLE = (() => {
  if (TAB === 1) return null;
  const fromUrl = TAB_ROLES.includes(params.get('origen')) ? params.get('origen') : null;
  try {
    if (MODULE_PARAM) {
      if (fromUrl) sessionStorage.setItem(ROLE_KEY, fromUrl);
      else sessionStorage.removeItem(ROLE_KEY);
    }
    const kept = sessionStorage.getItem(ROLE_KEY);
    return TAB_ROLES.includes(kept) ? kept : null;
  } catch {
    return fromUrl;
  }
})();

// En la barra de tareas (y en las pestañas del navegador) cada ventana dice cuál es. Desde el 29/11 la pestaña del
// scanner es la de todas las monedas que se abren desde la Watchlist (un clic en el mapa): su papel sigue siendo
// 'scanner', pero se llama «Watchlist»
if (TAB > 1 && typeof document !== 'undefined') document.title = `Pestaña ${TAB}${TAB_ROLE ? ` · ${ROLE_NAME[TAB_ROLE]}` : ''} · ${document.title}`;

/** Dirección de la pestaña n, abierta en `module` (extra: moneda y marco) */
export function tabUrl(n, module = null, extra = null) {
  const query = new URLSearchParams();
  if (n > 1) query.set('pestana', String(n));
  if (module) query.set('modulo', module);
  for (const [key, value] of Object.entries(extra || {})) if (value) query.set(key, String(value));
  const text = query.toString();
  return text ? `/?${text}` : '/';
}

/**
 * Abre la pestaña n (o la trae al frente si ya está abierta: cada una tiene su nombre de ventana). En Electron la
 * crea la app como ventana propia, con su propio hilo (desktop/main.cjs); en el navegador comparte el de esta
 */
export function openTab(n, module = null, extra = null) {
  return window.open(tabUrl(n, module, extra), `suite_pestana_${n}`);
}

// Qué pestañas están abiertas y con qué módulo (13/11): cada una lo anota cada 4 s. 90 s sin anotar cuenta como
// cerrada: en el navegador una pestaña oculta puede quedar en un aviso por minuto
const ALIVE_PREFIX = 'suite_tab_alive_';
const ALIVE_MS = 90000;

export function startTabHeartbeat(getModule) {
  const beat = () => {
    try {
      localStorage.setItem(`${ALIVE_PREFIX}${TAB}`, JSON.stringify({ at: Date.now(), module: getModule(), ...(TAB_ROLE ? { role: TAB_ROLE } : {}) }));
    } catch { /* sin almacenamiento */ }
  };
  const bye = () => {
    try { localStorage.removeItem(`${ALIVE_PREFIX}${TAB}`); } catch { /* sin almacenamiento */ }
  };
  beat();
  const timer = setInterval(beat, 4000);
  window.addEventListener('pagehide', bye);
  return () => {
    clearInterval(timer);
    window.removeEventListener('pagehide', bye);
  };
}

export function openTabsNow(now = Date.now(), storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  return Array.from({ length: MAX_TABS }, (_, i) => i + 1).map(n => {
    let note = null;
    try { note = JSON.parse(storage?.getItem(`${ALIVE_PREFIX}${n}`) || 'null'); } catch { note = null; }
    const alive = !!note && Number.isFinite(note.at) && now - note.at < ALIVE_MS;
    return { n, alive, module: alive ? note.module : null, role: alive ? note.role || null : null };
  });
}

/** Dónde abrir el mapa: la pestaña que ya lo muestra, o la primera libre de la 2 a la 5 (null: todas ocupadas) */
export function mapTabNumber(tabs = openTabsNow(), current = TAB) {
  const others = tabs.filter(t => t.n >= 2 && t.n !== current);
  return (others.find(t => t.alive && t.module === 'mapa') || others.find(t => !t.alive))?.n ?? null;
}

/** El mapa de liquidez en otra pestaña, con esa moneda y ese marco. Devuelve el número de pestaña, o null */
export function openMapTab(symbol, timeframe) {
  const n = mapTabNumber();
  if (!n) return null;
  openTab(n, 'mapa', { moneda: symbol, marco: timeframe });
  return n;
}

/**
 * El gráfico de una estrategia guardada en otra pestaña (28/11): la primera libre de la 2 a la 5, con esa moneda, ese
 * marco, la cocina abierta en esa versión y los indicadores que usa. Devuelve el número de pestaña, o null si no hay libre
 */
export function openStrategyTab(symbol, timeframe, id, v) {
  const n = openTabsNow().find(t => t.n >= 2 && t.n !== TAB && !t.alive)?.n ?? null;
  if (!n) return null;
  openTab(n, 'chart', { moneda: symbol, marco: timeframe, estrategia: id, version: v });
  return n;
}

/**
 * Una moneda del scanner (23/11) en otra pestaña, con el gráfico en ese marco: la que ya abrió el scanner o la primera
 * libre (tabChoice.js). El gráfico de esta pestaña no cambia. Devuelve el número de pestaña, o null si no hay libre
 */
export function openScannerTab(symbol, timeframe) {
  const n = scannerTabNumber(openTabsNow(), TAB);
  if (!n) return null;
  openTab(n, 'chart', { moneda: symbol, marco: timeframe, origen: 'scanner' });
  return n;
}

/**
 * Una moneda del Bot o de los Semáforos (03/12/2026, pedido del usuario) en otra pestaña, con el gráfico: la que ya
 * abrió ese módulo o la primera libre de la 2 a la 5, como el scanner. timeframe puede ir vacío (el gráfico usa el suyo).
 * Devuelve el número de pestaña, o null si no hay libre
 */
export function openCoinTab(symbol, timeframe, role) {
  if (!TAB_ROLES.includes(role)) return null;
  const n = scannerTabNumber(openTabsNow(), TAB, role);
  if (!n) return null;
  openTab(n, 'chart', { moneda: symbol, marco: timeframe, origen: role });
  return n;
}

/**
 * En las pestañas 2 a 5 los ajustes de los indicadores van con prefijo propio: mientras no se cambien, leen los de
 * la 1. La 2 conserva el de antes (el del 2.o gráfico de App 1); de la 3 a la 5, "suite_p<n>:"
 */
export function installTabSettings() {
  if (TAB === 1 || typeof Storage === 'undefined') return;
  try {
    installOwnSettings(window.localStorage, Storage.prototype, TAB === 2 ? undefined : `suite_p${TAB}:`);
  } catch {
    // Sin almacenamiento los ajustes duran hasta cerrar la pestaña
  }
}

const SOURCE = `${TAB}-${Math.random().toString(36).slice(2)}`;
const openChannel = (name) => {
  try {
    return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(name) : null;
  } catch {
    return null;
  }
};
const channel = openChannel('suite-drawings');
const symbolsChannel = openChannel('suite-symbols');

// Quien solo muestra los dibujos (la Watchlist) también se entera de los que cambia el gráfico de esta misma pestaña
const drawingViewers = new Set();

export function sendDrawings(symbol, shapes) {
  drawingViewers.forEach(listener => {
    try {
      listener(symbol, shapes);
    } catch {
      // un oyente con error no frena a los demás
    }
  });
  try {
    channel?.postMessage({ source: SOURCE, symbol, shapes });
  } catch {
    // La otra pestaña los lee del servidor al recargar
  }
}

/**
 * listener(symbol, shapes) con los dibujos que cambiaron en esta pestaña o en otra. Para quien solo los muestra: el
 * gráfico que los cambió no se entera de los suyos (usa onDrawings). Devuelve cómo dejar de escuchar
 */
export function onAnyDrawings(listener) {
  drawingViewers.add(listener);
  const stop = onDrawings(listener);
  return () => {
    drawingViewers.delete(listener);
    stop();
  };
}

/** listener(symbol, shapes) con los dibujos que cambió otra pestaña. Devuelve cómo dejar de escuchar */
export function onDrawings(listener) {
  if (!channel) return () => {};
  const handle = (e) => {
    const msg = e.data || {};
    if (msg.source !== SOURCE && typeof msg.symbol === 'string' && Array.isArray(msg.shapes)) listener(msg.symbol, msg.shapes);
  };
  channel.addEventListener('message', handle);
  return () => channel.removeEventListener('message', handle);
}

// Monedas de la suite: una agregada en el gráfico o en la Watchlist aparece al instante en los dos y en las otras pestañas
const symbolListeners = new Set();

export function symbolsChanged(symbols) {
  symbolListeners.forEach(listener => {
    try {
      listener(symbols);
    } catch {
      // un oyente con error no frena a los demás
    }
  });
  try {
    symbolsChannel?.postMessage({ source: SOURCE, symbols });
  } catch {
    // Las otras pestañas la leen del servidor al recargar
  }
}

/** listener(symbols) con la lista nueva de monedas. Devuelve cómo dejar de escuchar */
export function onSymbolsChanged(listener) {
  symbolListeners.add(listener);
  const handle = (e) => {
    const msg = e.data || {};
    if (msg.source !== SOURCE && Array.isArray(msg.symbols)) listener(msg.symbols);
  };
  symbolsChannel?.addEventListener('message', handle);
  return () => {
    symbolListeners.delete(listener);
    symbolsChannel?.removeEventListener('message', handle);
  };
}
