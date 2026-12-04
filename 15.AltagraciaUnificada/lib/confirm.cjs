/**
 * Lo que dice cada confirmacion de detener, reiniciar o cerrar al salir. La del bot lee antes sus posiciones y sus
 * ordenes abiertas (solo lectura): cuantas hay y cuantas posiciones no tienen stop.
 * Devuelve { title, message, detail, ok, cancel, type }; main.cjs la muestra.
 */
const { getJson } = require('./procs.cjs');

async function botSummary(botUrl) {
  const [pos, ord] = await Promise.all([
    getJson(`${botUrl}/api/positions?all=true`, 8000),
    getJson(`${botUrl}/api/orders/open`, 8000),
  ]);
  if (!pos.up || !pos.json || pos.json.success === false) return { known: false };
  const positions = (pos.json.positions || []).filter((p) => Number(p.size) > 0);
  const noStop = positions.filter((p) => !(Number(p.stopLoss) > 0));
  const orders = ord.json && Array.isArray(ord.json.orders) ? ord.json.orders.length : null;
  return { known: true, positions: positions.length, noStop: noStop.map((p) => `${p.symbol} ${p.side === 'Sell' ? 'corto' : 'largo'}`), orders, account: pos.json.account };
}

function botLines(s) {
  if (!s.known) return ['⚠ No se pudieron leer sus posiciones: no se sabe si hay abiertas.'];
  const lines = [];
  const acc = s.account && (s.account.name || s.account.label);
  lines.push(`Cuenta activa: ${acc || 'sin nombre'}.`);
  lines.push(s.positions ? `Posiciones abiertas: ${s.positions}.` : 'Sin posiciones abiertas.');
  if (s.orders !== null) lines.push(s.orders ? `Órdenes abiertas: ${s.orders}.` : 'Sin órdenes abiertas.');
  if (s.noStop.length) lines.push(`⚠ SIN STOP: ${s.noStop.join(', ')}. Sin el bot, nadie las vigila.`);
  else if (s.positions) lines.push('Todas tienen su stop en Bybit: se ejecuta aunque el bot este detenido.');
  return lines;
}

/** @param {'suite'|'app1'|'bot'} name  @param {'detener'|'reiniciar'|'cerrar al salir'} action */
async function confirmText(name, action, { botUrl } = {}) {
  if (name === 'bot') {
    const s = await botSummary(botUrl);
    const what = action === 'reiniciar'
      ? 'Mientras se reinicia (unos segundos), el bot no vigila las posiciones ni recibe señales.'
      : 'Mientras esté detenido, el bot no vigila las posiciones, no mueve stops ni recibe las señales de la central. Los stops y objetivos ya puestos en Bybit siguen.';
    const risky = !s.known || s.noStop.length > 0;
    if (action === 'cerrar al salir') {
      return {
        type: 'warning', title: 'Cerrar el bot al salir',
        message: 'En «Al salir» elegiste cerrar el bot. ¿Lo cierras ahora?',
        detail: [what, '', ...botLines(s)].join('\n'),
        ok: 'Cerrarlo', cancel: 'Dejarlo corriendo', risky,
      };
    }
    return {
      type: 'warning', title: action === 'reiniciar' ? 'Reiniciar el bot' : 'Detener el bot',
      message: action === 'reiniciar' ? '¿Reiniciar el bot?' : '¿Detener el bot?',
      detail: [what, '', ...botLines(s)].join('\n'),
      ok: action === 'reiniciar' ? 'Reiniciar el bot' : 'Detener el bot', cancel: 'Cancelar', risky,
    };
  }
  if (name === 'suite') {
    return {
      type: 'question', title: action === 'reiniciar' ? 'Reiniciar la suite' : 'Detener la suite',
      message: action === 'reiniciar' ? '¿Reiniciar el servidor de la suite?' : '¿Detener el servidor de la suite?',
      detail: action === 'reiniciar'
        ? 'Unos segundos sin la central de estrategias ni la grabación de trades. La página se recarga sola al volver.'
        : 'Mientras esté detenido, la central de estrategias, la semiautomática y la automática no envían órdenes, y se pausa la grabación de trades y del libro. Las posiciones siguen protegidas por el bot y por Bybit.',
      ok: action === 'reiniciar' ? 'Reiniciar' : 'Detener', cancel: 'Cancelar',
    };
  }
  return {
    type: 'question', title: action === 'reiniciar' ? 'Reiniciar App 1' : 'Detener App 1',
    message: action === 'reiniciar' ? '¿Reiniciar el backend de App 1?' : '¿Detener el backend de App 1?',
    detail: 'Una corrida o una búsqueda del backtesting global en curso se corta. La página de App 1 sigue abierta y vuelve a conectarse cuando el backend responda.',
    ok: action === 'reiniciar' ? 'Reiniciar' : 'Detener', cancel: 'Cancelar',
  };
}

module.exports = { confirmText, botSummary, botLines };
