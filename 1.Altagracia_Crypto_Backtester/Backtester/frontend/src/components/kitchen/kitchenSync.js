// La cocina en las dos ventanas de App 1 (29/11/2026, etapa 1 de la cocina en el backtesting global): la simulación
// manual y el backtesting global. Cada una con su moneda y sus fechas; la estrategia, la misma.
// - Abierta en las dos, la misma estrategia guardada sigue igual en las dos: lo que se cambia en una llega a la otra
//   (BroadcastChannel, solo entre pestañas de App 1).
// - «Probar en el backtesting global ↗» y «Verla en la simulación manual ↗» le pasan una estrategia a la otra ventana.
//   Va también en el almacenamiento del navegador, por si esa ventana todavía no está abierta: la toma al abrir su cocina.
// Lógica pura salvo el canal y el almacenamiento: se prueba con node tests/kitchensync.test.mjs.

export const CHANNEL = 'app1-kitchen-sync';
export const HANDOFF_KEY = 'kitchen_handoff_v1';
export const HANDOFF_MS = 10 * 60 * 1000;   // Una estrategia pasada a la otra ventana la espera 10 minutos
export const MODES = { sim: 'la simulación manual', global: 'el backtesting global', run: 'una corrida del probador' };

/** Un id por ventana: lo que manda una no vuelve a ella */
export const windowId = () => `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e9).toString(36)}`;

/** La estrategia que se pasa a la otra ventana: lo que hace falta para abrirla ahí */
export function handoffOf({ to, from, id = null, version = 0, name = '', doc, symbol, tf, focus = null, at = Date.now() }) {
  return { type: 'open', to, from, id, version, name, doc, symbol, tf, focus, at };
}

/** Si una estrategia pasada sirve todavía para esta ventana (`mode`): la suya, reciente y no tomada ya */
export function handoffFor(raw, mode, now = Date.now(), taken = null) {
  if (!raw || raw.type !== 'open' || raw.to !== mode || raw.taken || !raw.doc || typeof raw.doc !== 'object') return null;
  if (!Number.isFinite(raw.at) || now - raw.at > HANDOFF_MS || now < raw.at - 60000) return null;
  if (taken && taken === raw.at) return null;
  return raw;
}

export function readHandoff(storage = globalThis.localStorage) {
  try { return JSON.parse(storage?.getItem(HANDOFF_KEY) || 'null'); } catch { return null; }
}

export function writeHandoff(item, storage = globalThis.localStorage) {
  try { storage?.setItem(HANDOFF_KEY, JSON.stringify(item)); return true; } catch { return false; }
}

/** Ya tomada: no se vuelve a ofrecer al recargar */
export function takeHandoff(item, storage = globalThis.localStorage) {
  const current = readHandoff(storage);
  if (current && current.at === item?.at) {
    try { storage?.setItem(HANDOFF_KEY, JSON.stringify({ ...current, taken: true })); } catch { /* sin almacenamiento */ }
  }
}

/**
 * Lo que una ventana hace con un cambio de la otra en la misma estrategia guardada: lo toma si es de esa estrategia, de
 * otra ventana y distinto de lo que ya tiene. `mine`: { id, json, synced } de lo que tiene abierto (json: el documento y
 * su nombre, como texto; synced: la versión que tiene).
 */
export function takesChange(message, mine, me) {
  if (!message || message.type !== 'doc' || !message.id || message.from === me) return false;
  if (!mine?.id || message.id !== mine.id) return false;
  // También una versión nueva con el mismo documento (se guardó allá): aquí hay que saber que existe
  return message.json !== mine.json || (message.version || 0) !== (mine.synced || 0);
}

/** El documento y el nombre como texto, para comparar lo de las dos ventanas */
export const docJson = (doc, name) => JSON.stringify([doc, String(name || '')]);

/** La dirección del backtesting global de una moneda (TESTER_PARAM de ruleTester.js) */
export const globalUrl = (symbol, base = globalThis.location?.pathname || '/') => `${base}?probador=1&symbol=${encodeURIComponent(symbol)}`;

/** Un canal que no falla donde no hay BroadcastChannel (node, navegadores viejos): no hace nada */
export function openChannel(onMessage) {
  if (typeof BroadcastChannel === 'undefined') return { post() {}, close() {} };
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (event) => onMessage?.(event.data);
  return { post: (data) => { try { channel.postMessage(data); } catch { /* cerrada */ } }, close: () => channel.close() };
}

/** Las estrategias guardadas cambiaron fuera de la pestaña «Armar» (03/12: una candidata de la búsqueda guardada):
 * avisa a esta ventana y a la otra de App 1, que vuelven a leer la lista del disco */
export const STORE_EVENT = 'app1-kitchen-store';
export function notifyStoreChanged() {
  try { globalThis.dispatchEvent?.(new Event(STORE_EVENT)); } catch { /* sin ventana */ }
  const channel = openChannel();
  channel.post({ type: 'store' });
  channel.close();
}
