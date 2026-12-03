/**
 * El panel del backtesting global (03/12/2026, el prototipo D que eligió el usuario en el lienzo
 * https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL): cuatro lugares a la izquierda, la estrategia en la mesa con sus
 * tres fases arriba y una barra de corrida abajo, que dice en palabras qué se corre. Aquí, la lógica sin pantalla.
 */

/** Los cuatro lugares y sus vistas, en el orden en que se muestran. La clave de cada vista es la pestaña de antes */
export const PLACES = [
  { key: 'armar', label: 'Armar', views: ['armar', 'regla'] },
  { key: 'informe', label: 'Informe', views: ['resumen', 'trades', 'patrones', 'todas'] },
  { key: 'explorar', label: 'Explorar', views: ['barrido', 'busqueda', 'regimen', 'revision'] },
  { key: 'archivo', label: 'Archivo', views: ['estrategias', 'historial', 'ordenes'] }
];

export const VIEW_LABEL = {
  armar: 'Con la cocina', regla: 'Avanzado (formulario)',
  resumen: 'Respuesta', trades: 'Trades', patrones: 'Patrones', todas: 'Todas las monedas',
  barrido: 'Barrido', busqueda: 'Búsqueda', regimen: 'Régimen', revision: 'Revisión a mano',
  estrategias: 'Estrategias', historial: 'Historial', ordenes: 'Mis órdenes'
};

/** El lugar de una vista */
export const placeOf = (view) => (PLACES.find(place => place.views.includes(view)) || PLACES[0]).key;

/** El nombre corto de lo que está en la mesa: «T02 FVG… v5», o la regla de «Avanzado» */
export function mesaTitle(mesa) {
  if (!mesa) return { name: 'Nada en la mesa', sub: 'Arma una estrategia o abre una del archivo' };
  if (mesa.kind === 'kitchen') {
    const name = mesa.name || 'Estrategia sin nombre';
    if (mesa.blank) return { name: 'Estrategia nueva', sub: 'Sin bloques todavía' };
    if (!mesa.id) return { name, sub: 'Estrategia nueva, sin guardar', dirty: true };
    if (mesa.newName) return { name, sub: 'Con otro nombre: se guardará como estrategia nueva', dirty: true };
    if (mesa.dirty) return { name, sub: mesa.version ? `Cambios sin guardar respecto de la versión ${mesa.version}` : 'Sin guardar', dirty: true };
    return { name, sub: `Versión ${mesa.version}` };
  }
  if (mesa.kind === 'run' && mesa.rule?.kitchen) {
    const ref = mesa.rule.kitchenRef || {};
    return { name: ref.name || 'Estrategia de la cocina', sub: ref.v ? `Versión ${ref.v}` : 'De la cocina' };
  }
  const rule = mesa.rule || {};
  return { name: rule.name || 'Regla sin nombre', sub: 'Regla de «Avanzado»' };
}

/** Lo que dice la barra en palabras: «T02 FVG… · v5» */
export function mesaShort(mesa) {
  const title = mesaTitle(mesa);
  if (!mesa) return title.name;
  if (mesa.kind === 'kitchen' && mesa.version && !mesa.dirty) return `${title.name} · v${mesa.version}`;
  if (mesa.kind === 'run' && mesa.rule?.kitchenRef?.v) return `${title.name} · v${mesa.rule.kitchenRef.v}`;
  return title.name;
}

/**
 * La respuesta de una corrida en una frase y su tono: good (le gana al azar con margen), warn (gana sin margen),
 * none (no gana o hay muy pocos trades)
 */
export function verdictOf(result) {
  const s = result?.summary || {};
  const edge = result?.edge;
  if (!s.n) return { kind: 'none', title: 'No dejó trades cerrados' };
  if (s.n < 30) return { kind: 'none', title: `Muy pocos trades (${s.n}) para decir algo` };
  if (!(s.avgR > 0)) return { kind: 'none', title: 'No gana' };
  if (edge?.clear) return { kind: 'good', title: result.phase > 1 ? 'Gana y pasa la comprobación' : 'Gana y le gana al azar' };
  return { kind: 'warn', title: 'Gana, pero todavía puede ser suerte' };
}

/** La mayor caída de una curva de R acumulado ([hora, R] por trade): desde qué punto, hasta cuál y cuánto */
export function drawdown(points) {
  let peak = 0, peakAt = -1, best = { from: -1, to: -1, depth: 0 };
  (points || []).forEach(([, value], i) => {
    if (value > peak) { peak = value; peakAt = i; }
    if (peak - value > best.depth) best = { from: peakAt, to: i, depth: peak - value };
  });
  return best;
}

/** La etiqueta de una fase en su tarjeta: ya corrida (con su R y sus trades), sin correr, o pide la anterior */
export function phaseLabel(phaseNumber, runs, free = false) {
  const run = runs?.[String(phaseNumber)];
  if (run) return { state: 'done', text: `${run.avgR > 0 ? '+' : ''}${Number(run.avgR ?? 0).toFixed(2)} R · ${run.n ?? 0}`, run };
  if (phaseNumber === 3 && !free && !runs?.['2']) return { state: 'locked', text: 'pide la 2' };
  return { state: 'open', text: 'sin correr' };
}
