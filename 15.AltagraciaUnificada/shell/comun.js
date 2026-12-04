// Lo que comparten la barra y la pagina de estado: como se dice el estado de cada proceso
const STATE_TXT = { 'en linea': 'en línea', caido: 'caído', apagado: 'apagado', detenido: 'detenido', deteniendo: 'deteniendo…', arrancando: 'arrancando…', buscando: 'buscando…', error: 'error', desconocido: '…' };
window.uniText = {
  state: (s) => STATE_TXT[s] || s,
  dotClass(state) {
    if (state === 'en linea') return 'ok';
    if (state === 'arrancando' || state === 'buscando' || state === 'deteniendo' || state === 'desconocido') return 'warn';
    if (state === 'apagado' || state === 'detenido') return '';
    return 'bad';
  },
  procTitle(p) {
    if (!p) return '';
    const who = p.state === 'en linea' ? (p.owned ? 'lanzado por esta app' : 'ya corría') : p.detail;
    return `${p.label}: ${STATE_TXT[p.state] || p.state}${who ? ` · ${who}` : ''}`;
  },
};
