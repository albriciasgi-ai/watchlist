// Pedidos de la cocina de estrategias al backend de App 1 (kitchen.py)
import { API_BASE_URL } from '../../config.js';

/**
 * La estrategia en borrador sobre las velas ya cerradas en la hora simulada. body: { tf (minutos), candles, doc, view, pick }.
 * Un backend de antes de la cocina responde 404: el error lo dice.
 */
export async function evaluateKitchen(symbol, body, signal) {
  const response = await fetch(`${API_BASE_URL}/api/kitchen/evaluate/${encodeURIComponent(symbol)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal
  });
  if (response.status === 404) throw new Error('El backend de App 1 que está corriendo no conoce la cocina: hay que reiniciarlo.');
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  const data = await response.json();
  if (!data.success) throw new Error(data.message || 'El backend no pudo evaluar la estrategia');
  return data;
}

// ==================== La cocina en el backtesting global (29/11) ====================

/**
 * Lo que cuenta la estrategia en la fase 1 entera de una moneda (kitchen_tester.evaluate_phase). body: { tf (minutos),
 * doc, settings, pick, pickPrice }. Las horas llegan en tramos seguidos (`timesRle`): aquí vuelven a ser `times`.
 */
export async function evaluateGlobal(symbol, body, signal) {
  const response = await fetch(`${API_BASE_URL}/api/kitchen/global/evaluate/${encodeURIComponent(symbol)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal
  });
  if (response.status === 404) throw new Error('El backend de App 1 que está corriendo no tiene la cocina del backtesting global: hay que reiniciarlo.');
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  const data = await response.json();
  if (!data.success) throw new Error(data.message || 'El backend no pudo contar la estrategia');
  return expandTimes(data);
}

/** Las horas de [primera, paso, cuántas] a una lista: la forma de `evaluate` de la simulación manual */
export function expandTimes(data) {
  if (!Array.isArray(data?.timesRle)) return data;
  const times = [];
  for (const [first, step, count] of data.timesRle) for (let k = 0; k < count; k += 1) times.push(first + k * step);
  const { timesRle, ...rest } = data;
  return { ...rest, times };
}

/** En qué fases y monedas se probó cada versión de una estrategia, y las fases que vio al cocinarse en la simulación */
export async function fetchSpent(id) {
  const response = await fetch(`${API_BASE_URL}/api/kitchen/global/spent/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  return response.json();
}

/** De los ajustes del gráfico, los que lee la estrategia: los que guarda cada versión (kitchen_page.settings_for) */
export async function settingsFor(doc, settings) {
  const response = await fetch(`${API_BASE_URL}/api/kitchen/settings-for`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ doc, settings })
  });
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  const data = await response.json();
  return data.settings || {};
}

// ==================== Estrategias guardadas, en disco (28/11) ====================
// El backend las guarda en una carpeta común (kitchen_store.py): las leen App 1 y la suite, que las vigila en vivo.

async function strategiesCall(path, options) {
  const response = await fetch(`${API_BASE_URL}/api/kitchen/strategies${path}`, options);
  if (response.status === 404 && !path) throw new Error('El backend que está corriendo no guarda estrategias: hay que reiniciarlo.');
  let data = null;
  try { data = await response.json(); } catch { /* sin cuerpo */ }
  if (!response.ok) throw new Error(data?.detail || `El backend respondió ${response.status}`);
  return data;
}
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Todas las estrategias guardadas: { list } */
export const fetchStrategies = () => strategiesCall('', undefined);
/** La mudanza desde el navegador: suma al disco las que no estaban y devuelve todas */
export const importStrategies = (list) => strategiesCall('/import', json('POST', { list }));
/** Guarda una estrategia con sus versiones (las que ya estaban en el disco no cambian) */
export const putStrategy = (item) => strategiesCall(`/${encodeURIComponent(item.id)}`, json('PUT', item));
export const deleteStrategy = (id) => strategiesCall(`/${encodeURIComponent(id)}`, { method: 'DELETE' });

// ==================== El bloque por fórmula (04/12) ====================

/** Si una fórmula vale: { ok, error, flow }. Un backend de antes la deja pasar sin revisar (y lo dice) */
export async function checkFormula(f) {
  const response = await fetch(`${API_BASE_URL}/api/kitchen/formula/check`, json('POST', { f }));
  if (response.status === 404) return { ok: false, error: 'El backend de App 1 que está corriendo no conoce las fórmulas: hay que reiniciarlo.', flow: false };
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  return response.json();
}
