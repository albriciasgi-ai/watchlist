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
