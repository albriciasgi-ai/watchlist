// stockClock.js - El reloj de las acciones en diferido, en palabras (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 2).
// El servidor da el reloj (/api/stocks/clock: 17.5 minutos atrás), la diferencia de Nueva York con UTC y el mercado a esa
// hora; la página lo hace avanzar con el reloj del PC entre una lectura y otra. Sin React, para probarlo con node.
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const pad = (n) => String(n).padStart(2, '0');

/** Hora de Nueva York de un instante (HH:MM), con su diferencia con UTC en minutos (-300 o -240) */
export function nyTime(t, offsetMin) {
  const d = new Date(t + offsetMin * 60000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "23 min", "5 h 49 min" */
export function duration(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

const nyDay = (t, offsetMin) => Math.floor((t + offsetMin * 60000) / 86400000);

/** El estado del mercado en palabras, a la hora del reloj: abierta y cuándo cierra, o cuándo abre */
export function marketText(market, clock, offsetMin) {
  if (!market) return '';
  if (market.state === 'open') {
    return market.half ? `abierta · cierra a las ${nyTime(market.close, offsetMin)} (medio día)`
      : `abierta · cierra en ${duration(market.close - clock)}`;
  }
  if (!market.open) return 'cerrada';
  if (market.state === 'pre') return `antes de abrir · abre a las ${nyTime(market.open, offsetMin)}`;
  const days = nyDay(market.open, offsetMin) - nyDay(clock, offsetMin);
  const when = days === 1 ? 'mañana' : `el ${DAYS[new Date(market.open + offsetMin * 60000).getUTCDay()]}`;
  return `cerrada · abre ${when} ${nyTime(market.open, offsetMin)}`;
}

/**
 * La etiqueta del encabezado, junto al selector «Acciones»: «Diferido 17.5 min · 10:42 NY · abierta · cierra en 5 h 18 min».
 * `info` es la
 * respuesta de /api/stocks/clock y `readAt`, la hora del PC en que llegó: el reloj avanza con ella.
 */
export function clockLabel(info, readAt, now = Date.now()) {
  if (!info || !info.clock) return { text: 'Diferido · sin reloj', title: 'El servidor no dio el reloj de las acciones' };
  const clock = info.clock + Math.max(0, now - readAt);
  const off = info.ny_offset_min ?? -300;
  const lag = Math.round((info.lag_ms || 0) / 6000) / 10;   // 17.5; 0 con el vivo encendido (fase 7)
  const state = marketText(info.market, clock, off);
  if (lag === 0) {
    return {
      clock,
      text: `En vivo · ${nyTime(clock, off)} NY${state ? ` · ${state}` : ''}`,
      title: 'Las acciones van en vivo: el grabador por WebSocket de Alpaca arma cada minuto al terminar (fase 7).',
    };
  }
  return {
    clock,
    text: `Diferido ${lag} min · ${nyTime(clock, off)} NY${state ? ` · ${state}` : ''}`,
    title: `Las acciones van en diferido: el plan gratis de Alpaca da el SIP completo con 15 minutos de atraso, y el minuto `
      + `tiene que estar completo. Todo lo que se ve (velas, footprints, Elementos OF y cinta) llega hasta esta hora.`,
  };
}
