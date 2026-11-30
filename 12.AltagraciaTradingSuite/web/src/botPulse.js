// El pulso del bot para la barra común y las pantallas del Bot, el Journal y los Semáforos (29/11/2026): una sola
// lectura para toda la página, mientras alguien la escucha. Estado y avisos del bot cada 5 s, su WebSocket privado
// cada 15 s, el estado de la suite cada 30 s y los trades de hoy cada 30 s. Las posiciones y las órdenes salen del
// libro del bot (botBook.js, cada 2 s), el mismo del gráfico.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getJson } from './api.js';
import { subscribeBook } from './botBook.js';

const pulse = {
  overview: null, overviewAt: 0, overviewError: null,
  stream: null, suite: null, trades: null, tradesAt: 0, book: { positions: [], orders: [], at: 0, error: null, account: null },
};
const listeners = new Set();
let timers = [];
let stopBook = null;

const snapshot = () => ({ ...pulse, book: { ...pulse.book } });
const notify = () => {
  const snap = snapshot();
  for (const fn of [...listeners]) fn(snap);
};

async function readOverview() {
  try {
    pulse.overview = await getJson('/api/bot/overview');
    pulse.overviewError = null;
  } catch (e) {
    pulse.overviewError = e.message;
  }
  pulse.overviewAt = Date.now();
  notify();
}

async function readStream() {
  try {
    const s = await getJson('/api/bot/stream');
    pulse.stream = s.success === false ? null : s;
  } catch {
    pulse.stream = null;
  }
  notify();
}

async function readSuite() {
  try {
    pulse.suite = await getJson('/api/suite/status');
  } catch {
    pulse.suite = null;
  }
  notify();
}

async function readTrades() {
  try {
    const d = await getJson('/api/bot/journal?days=2');
    pulse.trades = d.trades || [];
    pulse.tradesAt = Date.now();
  } catch {
    // Sin el journal, «Hoy» queda sin dato
  }
  notify();
}

function start() {
  readOverview();
  readStream();
  readSuite();
  readTrades();
  timers = [setInterval(readOverview, 5000), setInterval(readStream, 15000), setInterval(readSuite, 30000), setInterval(readTrades, 30000)];
  stopBook = subscribeBook((book) => {
    pulse.book = { positions: book.positions, orders: book.orders, at: book.at, error: book.error, account: book.account };
    notify();
  });
}

function stop() {
  timers.forEach(clearInterval);
  timers = [];
  stopBook?.();
  stopBook = null;
}

/** Escucha el pulso; la lectura corre mientras haya alguien escuchando. Devuelve cómo dejar de escuchar */
export function subscribePulse(fn) {
  listeners.add(fn);
  if (listeners.size === 1) start();
  else fn(snapshot());
  return () => {
    listeners.delete(fn);
    if (!listeners.size) stop();
  };
}

/** Vuelve a leer ya el estado del bot y los trades (tras pausar, cerrar o mover algo) */
export function refreshPulse() {
  readOverview();
  readTrades();
}

export function usePulse(active = true) {
  const [state, setState] = useState(snapshot);
  useEffect(() => (active ? subscribePulse(setState) : undefined), [active]);
  return state;
}

/** Una ruta leída cada tanto mientras la pantalla está a la vista: [{ data, error }, leer ya]. Sin ruta, nada */
export function usePoll(path, everyMs, enabled = true) {
  // `path`: de qué pedido es lo que hay. Una respuesta que llega después de cambiar el pedido (otra ventana de tiempo)
  // se descarta, así nunca se muestra lo de otra ventana con el nombre de esta (29/11)
  const [state, setState] = useState({ data: null, error: null, path: null });
  const current = useRef(path);
  current.current = path;
  const read = useCallback(() => {
    if (!path) return;
    getJson(path)
      .then(data => { if (current.current === path) setState({ data, error: null, path }); })
      .catch(error => { if (current.current === path) setState(s => ({ ...s, error: error.message })); });
  }, [path]);
  useEffect(() => {
    if (!enabled || !path) return undefined;
    read();
    const timer = setInterval(read, everyMs);
    return () => clearInterval(timer);
  }, [read, everyMs, enabled, path]);
  return [state, read];
}
