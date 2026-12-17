// Los bloques de la cocina de estrategias (26/11/2026): nombre, texto según el lado del trade, ayuda y lo que se puede
// cambiar en cada uno. El cálculo está en backend/kitchen.py, sobre los detectores del probador de reglas;
// backend/tests/test_kitchen.py vigila que las dos listas conozcan los mismos bloques.
import { elementLabel } from '../backtesting/elementLabels.js';

export const STATE = 'estado';   // Se cumple o no en cada vela
export const EVENT = 'evento';   // Ocurre en una vela

export const BLOCK_FAMILIES = [
  { id: 'lineas', name: 'Líneas: EMA, VWAP y Alligator' },
  { id: 'grafico', name: 'Lo que calcula tu gráfico, con tus ajustes' },
  { id: 'tramo', name: 'Lo que venía pasando' },
  { id: 'velas', name: 'Velas y volumen' },
  { id: 'vpa', name: 'Lector VPA' },
  { id: 'estructura', name: 'Estructura' },
  { id: 'williams', name: 'Williams' },
  { id: 'zonas', name: 'Zonas: lo que hace el precio en la capa de zona' },
  { id: 'oictx', name: 'Contexto OI: respaldo y liquidaciones' },
  { id: 'of', name: 'Order flow, con trades reales' },
  { id: 'perfil', name: 'Perfil de la sesión anterior, con trades reales' },
  { id: 'formula', name: 'Fórmula escrita a mano' }
];

// El bloque por fórmula (04/12, backend/kitchen_formula.py): una condición escrita a mano sobre las velas. Lo que se
// puede usar en ella, para la ayuda y el kit
export const FORMULA_SERIES = [
  ['apertura', 'precio de apertura de la vela'], ['alto', 'máximo de la vela'], ['bajo', 'mínimo de la vela'], ['cierre', 'cierre de la vela'],
  ['volumen', 'volumen de la vela'], ['atr', 'ATR de 14 velas'], ['hora', 'hora UTC en que abre la vela, 0 a 23'],
  ['dia', 'día de la semana UTC: 0 lunes … 6 domingo'], ['lado', '1 en un largo, −1 en un corto'],
  ['delta', 'delta real de la vela (compra menos venta agresiva); solo en monedas con almacén de trades']
];
export const FORMULA_FUNCS = [
  ['ema(x, n)', 'media exponencial de n velas'], ['media(x, n)', 'media simple de n velas (también sma)'], ['rsi(x, n)', 'RSI de Wilder'],
  ['maximo(x, n)', 'el mayor de las últimas n velas, con la actual'], ['minimo(x, n)', 'el menor de las últimas n velas, con la actual'],
  ['suma(x, n)', 'suma de las últimas n velas'], ['mediana(x, n)', 'mediana de las últimas n velas (hasta 300)'], ['desv(x, n)', 'desviación estándar de n velas'],
  ['ant(x, n)', 'el valor de hace n velas (ant(cierre, 1) es el cierre anterior)'],
  ['cruza_arriba(a, b)', 'a pasa de estar en o bajo b a estar sobre b en esta vela'], ['cruza_abajo(a, b)', 'a pasa de estar en o sobre b a estar bajo b'],
  ['mayor(a, b)', 'el mayor de los dos, vela a vela'], ['menor(a, b)', 'el menor de los dos'], ['abs(x)', 'valor absoluto'], ['signo(x)', '1, 0 o −1']
];
export const FORMULA_MAX = 400;
const shortFormula = (text) => { const value = String(text || '').trim(); return value.length > 70 ? `${value.slice(0, 67)}…` : value || '(vacía)'; };

// Zonas que el motor detecta (kitchen.py, ZONE_KINDS): soportes y resistencias, FVG abiertos, order blocks y zonas de
// liquidaciones
export const ZONE_KINDS = ['sr', 'fvg', 'ob', 'liq', 'sva', 'spoc'];
// Sin lado propio: las liquidaciones y el valor de la sesión anterior (03/12)
export const SIDELESS_ZONES = ['liq', 'sva', 'spoc'];
// Lo que el usuario pone en el gráfico y solo conoce la página (kitchen.py, USER_KINDS): un dibujo o un nivel de un
// perfil de volumen de rango fijo. Entran siempre como zona fija
// 'ind' (27/11): un nivel de cualquier indicador del gráfico, con los ajustes de la sesión, elegido con un clic
export const USER_ZONE_KINDS = ['draw', 'vp', 'ind'];
// Lo que ofrece un perfil de rango fijo (VP Fixed Range): sus tres niveles y su área de valor, del VAL al VAH
export const VP_PARTS = { poc: 'POC', vah: 'VAH', val: 'VAL', va: 'Área de valor', node: 'Cluster de volumen' };
// Estados que salen del almacén de trades (kitchen.py, FLOW_STATE_IDS)
export const FLOW_STATES = ['delta', 'cvd'];
// Elementos OF (of_elements.py): eventos con trades reales, solo en las monedas con almacén. Sin el ratio de extremos,
// que salió de las listas con el motor 8
const OF_ELEMENTS = [
  'VA', 'OG', 'AP', 'SL', 'RL', 'EX', 'ZP', 'DT', 'RS', 'DD', 'PD', 'IV', 'AD', 'SW', 'VL', 'SQ', 'DB', 'PW', 'DV',
  'ST', 'VI', 'IR', 'RD', 'VD', 'TP', 'OP', 'XD', 'SM', 'BR', 'GR'
];
// Lo que se le puede cambiar a cada uno (27/11), como en of_elements.detect: los relativos marcan una parte de las
// velas (su umbral sale de los 30 días anteriores); otros solo cuentan en velas de mucho volumen
const OF_RELATIVE = ['OG', 'EX', 'RS', 'PD', 'AD', 'SW', 'VL', 'SQ', 'DB', 'DV', 'XD', 'SM', 'BR', 'GR'];
// Mínimo propio de cada elemento (of_elements.OWN_FIELDS, 28/11): [de fábrica, texto]
const OF_MIN = {
  ST: [3, 'Desequilibrios apilados, como mínimo'],
  VI: [3, 'Desequilibrios a favor en la vela, como mínimo'],
  SQ: [4, 'Niveles seguidos con el agresor creciendo, como mínimo'],
  SW: [3, 'Niveles seguidos sin contrapartida, como mínimo'],
  VL: [3, 'Niveles seguidos con mucho agresor, como mínimo'],
  IV: [2, 'Desequilibrios contrarios seguidos, como mínimo']
};
const OF_VOLUME = ['ST', 'VI', 'IR', 'RD', 'VD', 'TP', 'OP'];

// Cada tipo de zona: cómo se llama una (según su lado: 1 alcista, −1 bajista), cómo se llaman todas y qué indicador de
// App 1 las dibuja
export const ZONE_TYPES = {
  sr: { one: (way) => (way > 0 ? 'Soporte' : 'Resistencia'), all: 'Soportes y resistencias', up: 'Soportes', down: 'Resistencias', shown: 'S&R v2',
    help: 'Los swings que el precio no ha superado, cada uno como la línea que dibuja el indicador: el promedio de sus toques. Un nivel termina cuando una vela cierra más allá de todos sus toques.' },
  fvg: { one: (way) => `FVG ${way > 0 ? 'alcista' : 'bajista'}`, all: 'FVG abiertos', up: 'FVG abiertos alcistas', down: 'FVG abiertos bajistas', shown: 'FVG',
    help: 'Huecos de tres velas que el precio todavía no llenó. Cada vela que entra en uno lo recorta; lleno, termina.' },
  ob: { one: (way) => `Order block ${way > 0 ? 'alcista' : 'bajista'}`, all: 'Order blocks', up: 'Order blocks alcistas', down: 'Order blocks bajistas', shown: 'Estructura SMC',
    help: 'La vela que deja cada ruptura de estructura. Termina cuando una vela cierra más allá de su borde lejano.' },
  liq: { one: () => 'Zona de liquidaciones', all: 'Zonas de liquidaciones', up: 'Zonas de liquidaciones', down: 'Zonas de liquidaciones', shown: 'Liquidaciones',
    help: 'Precios donde se liquidó mucho dinero en los últimos 30 días, cerca del precio. Cuenta mientras el indicador la muestra.' },
  sva: { one: () => 'Área de valor de la sesión anterior', all: 'Área de valor de la sesión anterior', up: 'Área de valor de la sesión anterior', down: 'Área de valor de la sesión anterior', shown: 'VP Periodic',
    help: 'Del VAL al VAH del perfil de volumen de la sesión anterior (el día UTC), con el volumen real del almacén de trades. Cuenta en toda la sesión siguiente. Solo en las monedas con almacén.' },
  spoc: { one: () => 'POC de la sesión anterior', all: 'POC de la sesión anterior', up: 'POC de la sesión anterior', down: 'POC de la sesión anterior', shown: 'VP Periodic',
    help: 'El precio con más volumen de la sesión anterior (el día UTC), con el volumen real del almacén de trades. Cuenta en toda la sesión siguiente. Solo en las monedas con almacén.' },
  draw: { one: () => 'Zona dibujada', all: 'Zonas dibujadas', up: 'Zonas dibujadas', down: 'Zonas dibujadas', shown: null,
    help: 'Un rectángulo o una línea horizontal que dibujaste. Cuenta desde que lo sumaste a la estrategia: no se mira hacia atrás.' },
  ind: { one: (way, zone) => zone?.label || 'Nivel de un indicador', all: 'Niveles de indicadores', up: 'Niveles de indicadores', down: 'Niveles de indicadores', shown: null,
    help: 'Un nivel de un indicador del gráfico, como lo dibuja con tus ajustes, elegido con un clic: una zona de liquidaciones, un POC, un borde de un FVG, un soporte. Cuenta desde que lo sumaste a la estrategia, con el precio que tenía entonces: no se mira hacia atrás.' },
  vp: { one: (way, zone) => `${VP_PARTS[zone?.shape] || 'Nivel'} del VP fijo`, all: 'Niveles de VP fijo', up: 'Niveles de VP fijo', down: 'Niveles de VP fijo', shown: null,
    help: 'Un nivel de un perfil de volumen de rango fijo (VP Fixed Range) del gráfico: su POC, su VAH, su VAL, su área de valor (del VAL al VAH) o uno de sus clusters de volumen (una zona de mucho volumen, dentro o fuera del área de valor). Cuenta desde que lo sumaste a la estrategia, con el precio que tenía entonces: no se mira hacia atrás.' }
};

/** "Resistencia", "FVG alcista", "POC del VP fijo": una zona por su nombre */
export const zoneName = (zone) => (ZONE_TYPES[zone?.kind] || ZONE_TYPES.draw).one(zone?.way || 0, zone);

// Una sigla (FVG, POC) se queda como está
const lowerFirst = (text) => (/^[A-ZÁÉÍÓÚÑ]{2}/.test(text) ? text : `${text.charAt(0).toLowerCase()}${text.slice(1)}`);

/**
 * Una zona elegida en palabras, para una estrategia de ese lado. «Todas las de este tipo» dice el tipo con su sentido
 * (con un lado fijo, alcistas o bajistas; con los dos en espejo, a favor o en contra). «Solo esta» dice cuál: `range` es
 * su precio ya escrito (con fecha oculta va como índice).
 */
export function pickText(pick, side, range = '') {
  const type = ZONE_TYPES[pick?.kind];
  if (!type) return '';
  if (pick.type === 'one') {
    const name = pick.kind === 'draw' ? (pick.lo === pick.hi ? 'Línea dibujada' : 'Zona dibujada') : zoneName(pick);
    return `Solo esta: ${lowerFirst(name)}${range ? ` ${range}` : ''}`;
  }
  if (SIDELESS_ZONES.includes(pick.kind) || (pick.dir !== 'favor' && pick.dir !== 'contra')) return type.all;
  if (side === 'both') return `${type.all}, ${pick.dir === 'contra' ? 'en contra' : 'a favor'}`;
  return ((side === 'long') === (pick.dir !== 'contra')) ? type.up : type.down;
}

// Las líneas que un bloque puede mirar. Una EMA de otro periodo se escribe "e<periodo>"
export const LINE_OPTIONS = [
  ['e9', 'EMA 9'], ['e20', 'EMA 20'], ['e50', 'EMA 50'], ['e100', 'EMA 100'], ['e200', 'EMA 200'],
  ['lips', 'Labios del Alligator'], ['teeth', 'Dientes del Alligator'], ['jaw', 'Mandíbula del Alligator'],
  ['p:vwap', 'VWAP del gráfico'],
  ['p:vwap_u1', 'VWAP, banda superior 1'], ['p:vwap_l1', 'VWAP, banda inferior 1'],
  ['p:vwap_u2', 'VWAP, banda superior 2'], ['p:vwap_l2', 'VWAP, banda inferior 2'],
  ['p:vwap_u3', 'VWAP, banda superior 3'], ['p:vwap_l3', 'VWAP, banda inferior 3']
];
const ALLIGATOR = { lips: 'los labios', teeth: 'los dientes', jaw: 'la mandíbula' };
// Líneas que calcula el gráfico con los ajustes de la sesión y manda la página (kitchen.py, PAGE_LINE): "p:<clave>".
// [dentro de una frase, como rótulo, indicador que la dibuja]
export const PAGE_LINES = {
  vwap: ['el VWAP', 'VWAP', 'VWAP'],
  ...Object.fromEntries([1, 2, 3].flatMap(n => [
    [`vwap_u${n}`, [`la banda superior ${n} del VWAP`, `VWAP +${n}`, 'VWAP']],
    [`vwap_l${n}`, [`la banda inferior ${n} del VWAP`, `VWAP −${n}`, 'VWAP']]
  ]))
};
// Series de un panel del gráfico: [dentro de una frase, indicador que la dibuja]
export const PAGE_NUMS = {
  oi_hist: ['el histograma del interés abierto', 'Open Interest'],
  oi: ['el interés abierto acumulado', 'Open Interest'],
  oi_flow: ['el flow del interés abierto', 'Open Interest'],
  delta: ['el delta de volumen', 'Volume Delta'],
  cvd: ['el CVD', 'CVD'],
  // El volumen de las velas lo tiene el motor: no depende de ningún indicador encendido
  vol: ['el volumen', null],
  // La tabla de la vela de Elementos OF: sale del almacén de trades, también sin el indicador encendido
  of_delta: ['el delta de la vela (tabla)', null],
  of_dvol: ['el Δ/Vol de la vela, en %', null],
  of_maxd: ['el Máx Δ de la vela', null],
  of_mind: ['el Mín Δ de la vela', null],
  of_cum: ['el delta acumulado del día', null]
};
/** Las casillas de la tabla de la vela: con trades reales, solo en las monedas con almacén */
export const isTableSeries = (key) => String(key || '').startsWith('of_');
/** Un sentido que no depende del lado del trade: el volumen o el interés abierto suben o bajan igual en un largo y en un corto */
export const ABS_DIRS = ['up', 'down', 'any'];
export const isAbsDir = (dir) => ABS_DIRS.includes(dir);
/** Los sentidos que se pueden elegir en un bloque de una serie del gráfico */
export const dirOptions = (id) => [
  ['favor', 'a favor del trade'], ['contra', 'en contra del trade'],
  ['up', id === 'pgrande' ? 'positivo o vela alcista, en largos y en cortos' : 'hacia arriba, en largos y en cortos'],
  ['down', id === 'pgrande' ? 'negativo o vela bajista, en largos y en cortos' : 'hacia abajo, en largos y en cortos'],
  ...(id === 'psube' || id === 'ppos' ? [] : [['any', 'cualquiera de los dos']])
];
/** El sentido con que arranca un bloque al pasar a una serie: el volumen no tiene lado frente al trade */
export const dirForSeries = (id, series, dir) => (series === 'vol'
  ? (isAbsDir(dir) && !(dir === 'any' && (id === 'psube' || id === 'ppos')) ? dir : id === 'pgrande' ? 'any' : 'up')
  : dir);
// Marcas de un indicador del gráfico: [nombre, indicador que la dibuja]
export const PAGE_MARKS = {
  swing: ['Swing del detector', 'Swing Detector']
};
const seriesOf = (keys) => keys.map(key => [key, PAGE_NUMS[key][0]]);
const pageKey = (line) => (String(line || '').startsWith('p:') ? String(line).slice(2) : null);
/** El indicador del gráfico que tiene que estar encendido para que un bloque cuente, o null */
export function pageSource(block) {
  const p = block?.p || {};
  if (block?.id === 'pmark') return PAGE_MARKS[p.s]?.[1] || null;
  if (['psube', 'ppos', 'pumbral', 'pgrande', 'pcruza', 'pgiro'].includes(block?.id)) return PAGE_NUMS[p.s]?.[1] || null;
  for (const key of ['line', 'a', 'b']) {
    const found = PAGE_LINES[pageKey(p[key])];
    if (found) return found[2];
  }
  return null;
}

/** "la EMA 50", "los dientes": una línea dentro de una frase */
export const lineName = (line) => ALLIGATOR[line] || (pageKey(line) ? PAGE_LINES[pageKey(line)]?.[0] || 'una línea del gráfico' : `la EMA ${String(line || '').slice(1)}`);
/** "EMA 50", "Dientes": una línea como rótulo del gráfico */
export const lineLabel = (line) => (ALLIGATOR[line] ? { lips: 'Labios', teeth: 'Dientes', jaw: 'Mandíbula' }[line]
  : pageKey(line) ? PAGE_LINES[pageKey(line)]?.[1] || 'Línea' : `EMA ${String(line || '').slice(1)}`);

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '–';
};

/** La palabra según el lado: con un lado fijo se dice alcista o bajista; con los dos en espejo, a favor o en contra */
function word(p, side, up, down, favor, against, any = '') {
  if (p.dir === 'up') return up;
  if (p.dir === 'down') return down;
  if (p.dir === 'any') return any;
  const withTrade = p.dir !== 'contra';
  if (side === 'both') return withTrade ? favor : against;
  return ((side === 'long') === withTrade) ? up : down;
}

// Un sí o no, con el de fábrica primero (antes de BLOCKS: los bloques del Contexto OI los usan)
const YES_NO = [['si', 'sí'], ['no', 'no']];
const NO_YES = [['no', 'no'], ['si', 'sí']];
// Contexto OI (04/12): los ajustes del respaldo, comunes a sus tres bloques, y de dónde sale el delta
const OIC_SRC = ['src', 'Delta', [['est', 'estimado, como el panel de volumen'], ['real', 'real, del almacén de trades']]];
const OIC_BACK_FIELDS = [['n', 'Velas que se miran', 3, 30, 1], ['rise', 'Subida mínima del OI (%)', 0, 5, 0.05],
  ['vb', 'Velas del filtro de volumen', 2, 10, 1], ['vr', 'Volumen creciendo desde (veces)', 1, 3, 0.05]];
const OIC_BACK_SELECTS = [['vol', 'Pide el volumen creciendo', [['si', 'sí'], ['no', 'no']]], OIC_SRC];
const oicBackText = (p) => (Number(p.n) !== 6 ? ` en ${num(p.n)} velas` : '') + (p.vol === 'no' ? ', sin pedir el volumen' : '') + (p.src === 'real' ? ', delta real' : '');

// Estados y eventos de las líneas, con su texto. `sided`: tiene lado (a favor o en contra del trade).
// lines: selectores de línea [campo, rótulo]. fields: números [campo, rótulo, mínimo, máximo, paso]
const BLOCKS = [
  { id: 'side', kind: STATE, fam: 'lineas', name: 'El cierre, de un lado de una línea', p: { line: 'e50', dir: 'favor' }, sided: true,
    lines: [['line', 'Línea']],
    text: (p, side) => word(p, side, 'Cierra por encima de ', 'Cierra por debajo de ', 'Cierra del lado a favor de ', 'Cierra del lado en contra de ') + lineName(p.line),
    help: 'El cierre de la vela queda de ese lado de la línea.' },
  { id: 'lejos', kind: STATE, fam: 'lineas', name: 'El precio, lejos de una línea', p: { line: 'e50', atr: 2, dir: 'contra' }, sided: true,
    lines: [['line', 'Línea']], fields: [['atr', 'Distancia mínima (ATR)', 0.5, 8, 0.5]],
    text: (p, side) => `Está a más de ${num(p.atr)} ATR ${word(p, side, 'por encima de ', 'por debajo de ', 'del lado a favor de ', 'del lado en contra de ')}${lineName(p.line)}`,
    help: 'El cierre se estiró lejos de la línea, medido en ATR.' },
  { id: 'order', kind: STATE, fam: 'lineas', name: 'EMA ordenadas', p: { dir: 'favor' }, sided: true,
    text: (p, side) => `EMA 20, 50 y 200 ordenadas ${word(p, side, 'al alza', 'a la baja', 'a favor', 'en contra')}`,
    help: 'La EMA 20 sobre la 50 y la 50 sobre la 200, o al revés.' },
  { id: 'awake', kind: STATE, fam: 'lineas', name: 'Alligator despierto', p: { dir: 'favor' }, sided: true,
    text: (p, side) => `Alligator despierto ${word(p, side, 'al alza', 'a la baja', 'a favor', 'en contra')}`,
    help: 'Labios, dientes y mandíbula ordenados y separados.' },
  { id: 'sleep', kind: STATE, fam: 'lineas', name: 'Alligator dormido', p: {}, sided: false,
    text: () => 'Alligator dormido',
    help: 'Las tres líneas del Alligator están juntas o entrelazadas.' },
  { id: 'cross', kind: EVENT, fam: 'lineas', name: 'El precio cruza una línea', p: { line: 'e20', dir: 'favor' }, sided: true,
    lines: [['line', 'Línea']],
    text: (p, side) => `El precio cruza ${lineName(p.line)}${word(p, side, ' hacia arriba', ' hacia abajo', ', a favor', ', en contra')}`,
    help: 'El cierre pasa al otro lado de la línea.' },
  { id: 'bounce', kind: EVENT, fam: 'lineas', name: 'El precio rebota en una línea', p: { line: 'e50', dir: 'favor' }, sided: true,
    lines: [['line', 'Línea']],
    text: (p, side) => `El precio rebota en ${lineName(p.line)}${word(p, side, ' hacia arriba', ' hacia abajo', ', a favor', ', en contra')}`,
    help: 'La vela toca la línea y cierra de vuelta del lado en que venía.' },
  { id: 'xline', kind: EVENT, fam: 'lineas', name: 'Dos líneas se cruzan', p: { a: 'e20', b: 'e50', dir: 'favor' }, sided: true,
    lines: [['a', 'Línea que cruza'], ['b', 'Línea cruzada']],
    text: (p, side) => {
      const first = lineName(p.a);
      const plural = p.a === 'lips' || p.a === 'teeth';
      return `${first.charAt(0).toUpperCase()}${first.slice(1)}${plural ? ' cruzan ' : ' cruza '}${lineName(p.b)}${word(p, side, ' hacia arriba', ' hacia abajo', ', a favor', ', en contra')}`;
    },
    help: 'Una línea pasa al otro lado de la otra.' },
  { id: 'tramo', kind: STATE, fam: 'tramo', name: 'Viene de un tramo fuerte', p: { atr: 4, n: 24, dir: 'contra' }, sided: true,
    fields: [['atr', 'Avance mínimo (ATR)', 1, 12, 0.5], ['n', 'En cuántas velas', 3, 60, 1]],
    text: (p, side) => `${word(p, side, 'Viene de subir ', 'Viene de caer ', 'Viene de un tramo a favor de ', 'Viene de un tramo en contra de ')}${num(p.atr)} ATR en ${num(p.n)} velas`,
    help: 'El cierre avanzó mucho en pocas velas, medido en ATR.' },
  { id: 'mercado', kind: STATE, fam: 'tramo', name: 'El mercado de 4 horas', p: { trend: 'tendencia', vol: 'any', dir: 'favor' }, sided: true,
    selects: [['trend', 'El mercado está', [['tendencia', 'en tendencia'], ['rango', 'en rango'], ['any', 'como sea']]],
      ['vol', 'Con la volatilidad', [['any', 'como sea'], ['alta', 'alta'], ['baja', 'baja']]]],
    text: (p, side) => `Mercado de 4 h ${p.trend === 'rango' ? 'en rango' : p.trend === 'tendencia' ? `en tendencia${word(p, side, ' alcista', ' bajista', ' a favor', ' en contra')}` : 'como sea'}${p.vol === 'alta' ? ', con volatilidad alta' : p.vol === 'baja' ? ', con volatilidad baja' : ''}`,
    help: 'La tendencia y la volatilidad de la última vela de 4 horas ya cerrada, como el filtro de mercado del backtesting global: tendencia si el cierre está del lado de la EMA 50 y esta se movió más de 0.3 ATR en 10 velas; si no, rango. Volatilidad alta si el ATR pasa de su mediana de 30 días.' },
  { id: 'pausa', kind: STATE, fam: 'tramo', name: 'El precio se queda quieto', p: { n: 3, atr: 1 }, sided: false,
    fields: [['n', 'Velas', 2, 20, 1], ['atr', 'Rango máximo (ATR)', 0.2, 5, 0.1]],
    text: (p) => `El precio se queda quieto: ${num(p.n)} velas en ${num(p.atr)} ATR`,
    help: 'Varias velas seguidas caben en un rango chico.' },
  { id: 'vpam', kind: STATE, fam: 'vpa', name: 'Medidor VPA de un lado', p: { u: 0.3, dir: 'favor' }, sided: true,
    fields: [['u', 'Umbral del medidor', 0.1, 3, 0.1]],
    text: (p, side) => `Medidor VPA ${word(p, side, 'alcista', 'bajista', 'a favor', 'en contra')}`,
    help: 'El medidor del Lector VPA suma más fuerza que debilidad de ese lado.' },
  // Con trades reales (`flow`): solo en las monedas con almacén de trades
  { id: 'delta', kind: STATE, fam: 'of', name: 'Delta de la vela', p: { min: 0, dir: 'favor' }, sided: true, flow: true, shown: 'Delta de volumen',
    fields: [['min', 'Peso mínimo (% del volumen de la vela; 0 = cualquiera)', 0, 90, 1]],
    text: (p, side) => `Delta de la vela ${word(p, side, 'comprador', 'vendedor', 'a favor', 'en contra')}${p.min > 0 ? `, del ${num(p.min)} % del volumen o más` : ''}`,
    help: 'En la vela pesó más la compra agresiva o la venta agresiva. Con el peso mínimo, además, esa diferencia es al menos ese % de lo negociado en la vela. Con trades reales.' },
  { id: 'cvd', kind: STATE, fam: 'of', name: 'CVD de varias velas', p: { n: 20, min: 0, dir: 'favor' }, sided: true, flow: true, shown: 'CVD',
    fields: [['n', 'Velas', 2, 100, 1], ['min', 'Peso mínimo (% del volumen de esas velas; 0 = cualquiera)', 0, 90, 1]],
    text: (p, side) => `CVD de ${num(p.n)} velas ${word(p, side, 'al alza', 'a la baja', 'a favor', 'en contra')}${p.min > 0 ? `, del ${num(p.min)} % del volumen o más` : ''}`,
    help: 'El delta sumado de las últimas velas, con la de la señal, va de ese lado. Con el peso mínimo, además, es al menos ese % de lo negociado en esas velas. Es el filtro de CVD del backtesting global, con trades reales.' },
  // Lo que calcula el gráfico con los ajustes de la sesión (`page`): la página lo manda con cada pedido
  { id: 'psube', kind: STATE, fam: 'grafico', name: 'El volumen o una serie del gráfico sube o baja', p: { s: 'oi', n: 5, how: 'ends', min: 0, unit: 'x', dir: 'favor' }, sided: true, page: true,
    series: seriesOf(['vol', 'oi', 'oi_flow', 'delta', 'cvd', 'of_cum', 'of_dvol']),
    selects: [['how', 'Cómo se mide', [['ends', 'contra su valor de hace N velas'], ['avg', 'el promedio de N velas contra las N anteriores'], ['steps', 'N velas seguidas, cada una más que la anterior']]]],
    fields: [['n', 'Velas (N)', 1, 100, 1], ['min', 'Cuánto, como mínimo (0 = cualquier cambio)', 0, 1000, 0.5]],
    selectsAfter: [['unit', 'Ese mínimo se mide en', [['x', 'veces el cambio típico de las 100 velas anteriores'], ['pct', '% del valor de partida']]]],
    text: (p, side) => {
      const name = PAGE_NUMS[p.s]?.[0] || 'la serie';
      const verb = word(p, side, 'sube', 'baja', 'va a favor', 'va en contra');
      const how = p.how === 'avg' ? `: el promedio de ${num(p.n)} velas contra las ${num(p.n)} anteriores` : p.how === 'steps' ? ` ${num(p.n)} velas seguidas` : ` en ${num(p.n)} velas`;
      const least = p.min > 0 ? `, al menos ${num(p.min)} ${p.unit === 'pct' ? '%' : 'veces lo típico'}` : '';
      return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${verb}${how}${least}`;
    },
    help: 'La serie sube (o baja) en N velas: contra su valor de hace N velas, comparando el promedio de las últimas N con el de las N anteriores (lo mejor para el volumen, que salta mucho de una vela a otra), o N velas seguidas. Se le puede pedir un mínimo. El volumen es el de las velas; las demás series son las que calcula su indicador en el gráfico con tus ajustes, y ese indicador tiene que estar encendido.' },
  { id: 'ppos', kind: STATE, fam: 'grafico', name: 'Una serie del gráfico, sobre o bajo cero', p: { s: 'delta', dir: 'favor' }, sided: true, page: true,
    series: seriesOf(['oi_flow', 'oi_hist', 'delta', 'cvd', 'of_cum', 'of_delta']),
    text: (p, side) => { const name = PAGE_NUMS[p.s]?.[0] || 'la serie'; return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${word(p, side, 'sobre cero', 'bajo cero', 'a favor', 'en contra')}`; },
    help: 'El valor de la serie en la vela, como la calcula su indicador en el gráfico con tus ajustes, es positivo (o negativo). El indicador tiene que estar encendido.' },
  { id: 'pumbral', kind: STATE, fam: 'grafico', name: 'Un valor pasa un umbral: tabla de la vela, volumen o una serie', p: { s: 'of_dvol', op: 'ge', u: 20, unit: 'abs', dir: 'favor' }, sided: true, page: true,
    series: seriesOf(['of_dvol', 'of_maxd', 'of_mind', 'of_delta', 'of_cum', 'vol', 'delta', 'cvd', 'oi_hist', 'oi_flow', 'oi']),
    selects: [['op', 'Condición', [['ge', 'al menos el umbral'], ['le', 'no más que el umbral (un valor chico)']]]],
    fields: [['u', 'Umbral', 0, 1000000000000, 1]],
    selectsAfter: [['unit', 'El umbral se mide en', [['abs', 'el valor tal cual (el Δ/Vol ya va en %)'], ['vol', '% del volumen de la vela'], ['x', 'veces lo típico de las 100 velas anteriores']]]],
    text: (p, side) => {
      const name = PAGE_NUMS[p.s]?.[0] || 'la serie';
      const unit = p.unit === 'vol' ? ' % del volumen' : p.unit === 'x' ? ' veces lo típico' : p.s === 'of_dvol' ? ' %' : '';
      const way = p.op === 'le' ? '' : word(p, side, ', positivo', ', negativo', ', a favor', ', en contra');
      return `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${p.op === 'le' ? 'no más de' : 'al menos'} ${num(p.u)}${unit}${way}`;
    },
    help: 'El valor de la vela pasa el umbral que le pongas. Sirve para cada casilla de la tabla de la vela de Elementos OF (delta, Δ/Vol, Máx Δ, Mín Δ y delta acumulado, con trades reales), para el volumen y para las series de los paneles. «No más que el umbral» pide un valor chico: por ejemplo, un Mín Δ que casi no se movió.' },
  { id: 'pgrande', kind: EVENT, fam: 'grafico', name: 'Un valor muy grande: volumen, delta o interés abierto', p: { s: 'oi_hist', k: 3, w: 100, dir: 'favor' }, sided: true, page: true,
    series: seriesOf(['vol', 'oi_hist', 'delta', 'of_delta', 'of_maxd', 'of_mind']),
    fields: [['k', 'Umbral: veces lo típico', 1, 20, 0.5], ['w', 'Lo típico se mide en las últimas (velas)', 20, 500, 10]],
    text: (p, side) => {
      const name = PAGE_NUMS[p.s]?.[0] || 'la serie';
      const start = `${name.charAt(0).toUpperCase()}${name.slice(1)} marca `;
      if (p.s === 'vol') return `${start}${num(p.k)} veces lo típico${word(p, side, ', en una vela alcista', ', en una vela bajista', ', en una vela a favor', ', en una vela en contra')}`;
      return `${start}${word(p, side, 'una subida', 'una caída', 'un valor a favor', 'un valor en contra', 'un valor')} de ${num(p.k)} veces lo típico`;
    },
    help: 'El valor de la vela es varias veces la mediana de su tamaño en las velas anteriores (100 de fábrica). Con el volumen: una vela con mucho más volumen que lo normal, de cualquier color o del color que se elija. Con el histograma del interés abierto o el delta: entra (o sale) mucho más de lo normal.' },
  { id: 'pcruza', kind: EVENT, fam: 'grafico', name: 'Una serie del gráfico cruza el cero', p: { s: 'oi_flow', dir: 'favor' }, sided: true, page: true,
    series: seriesOf(['oi_flow', 'cvd', 'delta', 'of_cum']),
    text: (p, side) => { const name = PAGE_NUMS[p.s]?.[0] || 'la serie'; return `${name.charAt(0).toUpperCase()}${name.slice(1)} cruza el cero${word(p, side, ' hacia arriba', ' hacia abajo', ', a favor', ', en contra')}`; },
    help: 'La serie pasa de un lado del cero al otro en esta vela.' },
  { id: 'pgiro', kind: EVENT, fam: 'grafico', name: 'Una serie del gráfico gira', p: { s: 'oi_flow', dir: 'favor' }, sided: true, page: true,
    series: seriesOf(['oi_flow', 'cvd']),
    text: (p, side) => { const name = PAGE_NUMS[p.s]?.[0] || 'la serie'; return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${word(p, side, 'pasa un mínimo y empieza a subir', 'pasa un máximo y empieza a bajar', 'gira a favor', 'gira en contra')}`; },
    help: 'Como el AO de Williams: la serie venía subiendo y esta vela baja (pasó un máximo), o venía bajando y esta vela sube (pasó un mínimo).' },
  { id: 'pmark', kind: EVENT, fam: 'grafico', name: 'Una marca de un indicador del gráfico', p: { s: 'swing', dir: 'favor' }, sided: true, page: true,
    series: Object.entries(PAGE_MARKS).map(([key, value]) => [key, value[0]]),
    text: (p, side) => `${PAGE_MARKS[p.s]?.[0] || 'Marca del gráfico'}${word(p, side, ', alcista', ', bajista', ', a favor', ', en contra')}`,
    help: 'Una marca del indicador, con tus ajustes, en la vela con que se conoce. El indicador tiene que estar encendido.' },
  // Escritos a mano (04/12): la fórmula decide. `texts`: campos de texto [campo, rótulo]
  // El indicador Contexto OI (04/12, backend/oi_context.py): la misma regla que el gráfico, con el OI al cierre de cada vela
  { id: 'oir', kind: STATE, fam: 'oictx', name: 'Respaldo OI (verde o rojo del Contexto OI)', shown: 'Contexto OI',
    p: { n: 6, rise: 0.1, vb: 3, vr: 1.05, vol: 'si', src: 'est', weak: 'no', dir: 'favor' }, sided: true,
    fields: OIC_BACK_FIELDS, selectsAfter: [...OIC_BACK_SELECTS, ['weak', 'Cuenta también la vela tenue (OI y delta sin el volumen)', NO_YES]],
    text: (p, side) => `Respaldo OI ${word(p, side, 'alcista', 'bajista', 'a favor', 'en contra')}${oicBackText(p)}${p.weak === 'si' ? ', o tenue' : ''}`,
    help: 'La vela es verde (respaldo alcista) o roja (respaldo bajista) en el Contexto OI: en las últimas N velas el OI al cierre sube, la suma del delta va con el precio y el volumen de las últimas velas crece. Con «a favor», del lado del trade.' },
  { id: 'oin', kind: EVENT, fam: 'oictx', name: 'Nace el respaldo OI', shown: 'Contexto OI',
    p: { n: 6, rise: 0.1, vb: 3, vr: 1.05, vol: 'si', src: 'est', dir: 'favor' }, sided: true,
    fields: OIC_BACK_FIELDS, selectsAfter: OIC_BACK_SELECTS,
    text: (p, side) => `Nace el respaldo OI ${word(p, side, 'alcista', 'bajista', 'a favor', 'en contra')}${oicBackText(p)}`,
    help: 'La primera vela de un tramo con respaldo en el Contexto OI (la anterior no lo tenía de ese lado).' },
  { id: 'oil', kind: EVENT, fam: 'oictx', name: 'Liquidación OI (círculo ámbar del Contexto OI)', shown: 'Contexto OI',
    p: { ref: 20, oix: 3, dx: 2, vx: 2.5, zona: 'si', smc: 'si', swing: 'no', comb: 'any', tol: 0.1, sb: 5, sl: 150, stol: 0.15, src: 'est', dir: 'favor' }, sided: true,
    fields: [['ref', 'Velas de referencia', 10, 100, 1], ['oix', 'Caída del OI desde (veces su cambio medio)', 1.5, 10, 0.5],
      ['dx', 'Delta desde (veces su media)', 1, 10, 0.5], ['vx', 'Volumen desde (veces su media)', 1, 10, 0.5],
      ['tol', 'Margen para tocar la zona (%)', 0, 1, 0.05], ['sb', 'Velas a cada lado de un swing', 2, 15, 1],
      ['sl', 'Swings de hasta (velas atrás)', 20, 500, 10], ['stol', 'La mecha llega al swing desde (%)', 0, 2, 0.05]],
    selects: [['zona', 'En una zona de liquidaciones', YES_NO], ['smc', 'Barriendo iguales del SMC', YES_NO], ['swing', 'Barriendo un swing', NO_YES],
      ['comb', 'Combinar las marcadas', [['any', 'cualquiera'], ['all', 'todas a la vez']]]],
    selectsAfter: [OIC_SRC],
    text: (p, side) => {
      const where = [p.zona === 'si' && 'zona de liquidaciones', p.smc === 'si' && 'iguales del SMC', p.swing === 'si' && 'swing'].filter(Boolean);
      const how = where.length ? ` en ${where.join(p.comb === 'all' ? ' y ' : ' o ')}` : '';
      return `Liquidación OI ${word(p, side, 'de largos (lectura alcista)', 'de cortos (lectura bajista)', 'a favor', 'en contra')}${how}`;
    },
    help: 'El OI cae de golpe con un delta y un volumen grandes: se cerraron posiciones a la fuerza. Delta negativo: se liquidaron largos y la lectura es alcista; positivo, cortos y bajista. Con «a favor», la liquidación del lado contrario al trade. Cuenta donde lo piden las condiciones marcadas: la mecha en una zona del indicador Liquidaciones (las de esa vela), barriendo en esa vela o la anterior unos iguales del SMC del lado liquidado (con tus ajustes del SMC), o un swing que nadie había superado. En vivo no usa Hyperliquid.' },
  { id: 'fx', kind: STATE, fam: 'formula', name: 'Fórmula: se cumple mientras dice sí', p: { f: 'cierre > ema(cierre, 50)', dir: 'favor' }, sided: true, formula: true,
    texts: [['f', 'Fórmula']],
    text: (p, side) => `Fórmula: ${shortFormula(p.f)}${word(p, side, ' · lado 1', ' · lado −1', '', ' · lado al revés')}`,
    help: 'Una condición escrita a mano sobre las velas ya cerradas: se cumple en cada vela en que dice sí. Ejemplo: «cierre > ema(cierre, 50) y volumen > 2 * media(ant(volumen, 1), 20)». Con «lado» (1 en largos, −1 en cortos) una misma fórmula sirve en espejo: «(cierre − ema(cierre, 50)) * lado > 0». Nada mira velas futuras.' },
  { id: 'fxe', kind: EVENT, fam: 'formula', name: 'Fórmula: ocurre cuando pasa a decir sí', p: { f: 'cruza_arriba(cierre, ema(cierre, 20))', dir: 'favor' }, sided: true, formula: true,
    texts: [['f', 'Fórmula']],
    text: (p, side) => `Fórmula pasa a sí: ${shortFormula(p.f)}${word(p, side, ' · lado 1', ' · lado −1', '', ' · lado al revés')}`,
    help: 'Como la fórmula de estado, pero cuenta solo en la vela en que pasa de no a sí: un evento, para un paso del gatillo. En el contexto cuenta si ocurrió en las últimas velas que elijas.' },
  // De la capa de zona (`zone`): hablan de las zonas elegidas en ella. Sin lado propio: el rechazo mira el lado del trade
  { id: 'ztoca', kind: EVENT, fam: 'zonas', name: 'El precio llega a la zona', p: {}, sided: false, zone: true,
    text: () => 'El precio llega a la zona',
    help: 'La primera vela que toca una de las zonas de la capa de zona: la anterior, con la zona ya a la vista, no la tocaba.' },
  { id: 'zrech', kind: EVENT, fam: 'zonas', name: 'Rechazo en la zona', p: {}, sided: false, zone: true,
    text: () => 'Rechazo en la zona',
    help: 'Una vela toca una de las zonas de la capa de zona y cierra fuera de ella, del lado del trade: por debajo en un corto, por encima en un largo.' }
];

// Campos de los elementos de VPA, Williams y SMC (27/11, pedido del usuario): los de su regla en el probador, con los
// mismos rangos (kitchen.py, EVENT_PARAMS). Una prueba del motor compara las dos listas campo por campo
const Q_FIRE = ['fire', 'Grado mínimo del elemento (0.1 a 1)', 0.1, 1, 0.05];
const Q_LEG = ['legAtr', 'Tramo: con cuántos ATR gira', 0.5, 10, 0.5];
const Q_RANGE = ['rangeBars', 'Velas del rango que se rompe', 5, 200, 1];
const Q_HIGH = ['maxRangeAtr', 'Alto máximo de ese rango (ATR)', 1, 50, 0.5];
const Q_PULL = ['pullBars', 'Velas en que puede llegar el retroceso', 1, 50, 1];
const Q_METER = ['meter', 'Umbral del medidor', 0.2, 5, 0.1];
const Q_DECAY = ['decay', 'Memoria del medidor (0 a 0.98)', 0, 0.98, 0.01];
const Q_GRADE = { fire: 0.5, legAtr: 2 };
const Q_BREAK = { fire: 0.5, rangeBars: 20, maxRangeAtr: 6 };
const Q_GAUGE = { meter: 1, decay: 0.75 };
const S_SCOPE = ['scope', 'Estructura', [['swing', 'la mayor'], ['internal', 'la interna']]];
const S_IN = ['internal', 'Velas de la estructura interna', 2, 50, 1];
const S_SW = ['swing', 'Velas de la estructura mayor', 5, 300, 1];
const S_BLOCK = {
  p: { scope: 'swing', pick: 'extreme', area: 'full', mitigation: 'close', internal: 5, swing: 50 },
  selects: [S_SCOPE, ['pick', 'Vela del bloque', [['extreme', 'la del extremo del tramo'], ['opposite', 'la última en contra']]],
    ['area', 'Zona del bloque', [['full', 'la vela entera'], ['body', 'solo el cuerpo']]],
    ['mitigation', 'Se da por roto con', [['close', 'un cierre más allá'], ['wick', 'una mecha más allá']]]],
  fields: [S_IN, S_SW]
};

// Eventos del probador de reglas: familia, indicador de App 1 que lo dibuja y campos que la cocina deja cambiar.
// Su nombre es el del backtesting global (elementLabels.js) y se detectan con sus valores de fábrica
// Patrones de vela, cambio de carácter, cajas, Volumen de Respuesta y canal gaussiano (28/11, pedido del usuario)
const P_SHAPE = {
  p: { trend: 'si', trendBars: 5, minPart: 0.5, swingBefore: 5, swingAfter: 2, minZ: 0 },
  selects: [['trend', 'Pide un movimiento previo en contra', YES_NO]],
  fields: [['trendBars', 'Velas de ese movimiento previo', 1, 50, 1],
    ['minPart', 'Tamaño mínimo de lo que hace el patrón (ATR; 0 = cualquiera)', 0, 5, 0.1],
    ['swingBefore', 'Su extremo pasa el de tantas velas anteriores (0 = no se pide)', 0, 50, 1],
    ['swingAfter', 'Y tantas velas siguientes no lo alcanzan (0 = no se espera)', 0, 20, 1],
    ['minZ', 'Volumen mínimo de su vela (z-score contra las 20 anteriores; 0 = sin filtro)', 0, 20, 0.1]]
};
const R_LEG = ['leg', 'Tramo: con cuántos ATR gira', 0.5, 10, 0.5];
const BOX_HIGH = ['maxHeight', 'Alto máximo de la caja (ATR; 0 = cualquiera)', 0, 50, 0.5];
// El perfil de la sesión anterior (03/12, kitchen.py EVENT_PARAMS de VR, VF, VX y VE)
const VP_SESSION = {
  fam: 'perfil', shown: 'VP Periodic', p: { hours: '24', share: 70 },
  help: 'Elemento del backtesting global de App 1, contra el valor de la sesión anterior (VP Periodic), con el volumen real del almacén de trades: solo en las monedas con almacén. Sin almacén no se cumple nunca.',
  selects: [['hours', 'La sesión dura', [['24', '1 día (UTC)'], ['4', '4 horas'], ['8', '8 horas'], ['12', '12 horas'], ['168', '1 semana']]]],
  fields: [['share', 'Área de valor (% del volumen)', 40, 95, 1]]
};
const ELEMENTS = {
  VR: VP_SESSION,
  VF: VP_SESSION,
  VX: VP_SESSION,
  VE: VP_SESSION,
  HM: { fam: 'velas', shown: 'Rejection Patterns', ...P_SHAPE, p: { ...P_SHAPE.p, wick: 2 },
    fields: [...P_SHAPE.fields, ['wick', 'Mecha mínima (cuerpos)', 0.5, 10, 0.5]] },
  EN: { fam: 'velas', shown: 'Rejection Patterns', ...P_SHAPE },
  DJ: { fam: 'velas', shown: 'Rejection Patterns', ...P_SHAPE },
  VH: { fam: 'velas', shown: null },
  FV: { fam: 'velas', shown: 'FVG', p: { minAtr: 0.3 }, fields: [['minAtr', 'Hueco mínimo (ATR)', 0, 5, 0.1]] },
  IM: { fam: 'velas', shown: null, p: { bars: 3, atr: 2 }, fields: [['atr', 'Avance mínimo (ATR)', 0.2, 20, 0.1], ['bars', 'En cuántas velas', 1, 50, 1]] },
  SP: { fam: 'estructura', shown: 'Swing', p: { bars: 5 }, fields: [['bars', 'Velas a cada lado', 2, 20, 1]] },
  CC: { fam: 'estructura', shown: null, p: { swing: 3, legs: 2, ref: 'origin', closes: 'si' },
    fields: [['swing', 'Velas a cada lado de cada swing', 2, 20, 1], ['legs', 'Máximos y mínimos seguidos de la tendencia', 2, 5, 1]],
    selectsAfter: [['ref', 'Swing que se rompe', [['origin', 'el que originó el último tramo'], ['last', 'el último']]],
      ['closes', 'La tendencia se confirma con cierres', YES_NO]] },
  BX: { fam: 'estructura', shown: 'Rangos horizontales', p: { maxHeight: 0 }, fields: [BOX_HIGH] },
  BE: { fam: 'estructura', shown: 'Rangos horizontales', p: { share: 0.05, maxBody: 1, rejection: 0.6, pattern: 'no' },
    selectsAfter: [['pattern', 'Pide además un patrón de rechazo a favor en la vela', NO_YES]],
    fields: [['share', 'Parte de la caja que cuenta como borde (0.05 = 5 %)', 0.02, 0.5, 0.01],
      ['maxBody', 'Cuerpo máximo de la vela (ATR; 0 = sin límite)', 0, 10, 0.1],
      ['rejection', 'Dónde cierra la vela: 0 en el borde, 1 en su otro extremo', 0, 1, 0.05]] },
  CP: { fam: 'estructura', shown: 'Rangos horizontales', sided: false, p: { maxHeight: 0 }, fields: [BOX_HIGH] },
  RF: { fam: 'velas', shown: 'Volumen de Respuesta', p: { spike: 2, leg: 2, arrow: 'with' },
    fields: [['spike', 'Volumen de la vela (veces lo normal de su hora)', 1.2, 20, 0.1], R_LEG],
    selectsAfter: [['arrow', 'La vela va', [['with', 'a favor del tramo'], ['against', 'en contra del tramo'], ['any', 'como sea']]]] },
  RB: { fam: 'velas', shown: 'Volumen de Respuesta', p: { leg: 2, rombo: 'turn' }, fields: [R_LEG],
    selectsAfter: [['rombo', 'Se lee como', [['turn', 'giro: contra el tramo'], ['follow', 'continuación: a favor del tramo']]]] },
  GC: { fam: 'lineas', shown: null, p: { period: 144, poles: 4, mult: 1.414, trend: 'si' },
    fields: [['period', 'Periodo del filtro', 10, 1000, 1], ['poles', 'Polos', 1, 9, 1], ['mult', 'Ancho de las bandas', 0.2, 10, 0.1]],
    selectsAfter: [['trend', 'Pide el canal a favor', YES_NO]] },
  QA: { fam: 'vpa', shown: 'Lector VPA', p: Q_GRADE, fields: [Q_FIRE, Q_LEG] },
  QV: { fam: 'vpa', shown: 'Lector VPA', p: Q_GRADE, fields: [Q_FIRE, Q_LEG] },
  QB: { fam: 'vpa', shown: 'Lector VPA', p: Q_BREAK, fields: [Q_FIRE, Q_RANGE, Q_HIGH] },
  QF: { fam: 'vpa', shown: 'Lector VPA', p: Q_BREAK, fields: [Q_FIRE, Q_RANGE, Q_HIGH] },
  QR: { fam: 'vpa', shown: 'Lector VPA', p: { fire: 0.5, pullBars: 8, rangeBars: 20, maxRangeAtr: 6 }, fields: [Q_FIRE, Q_PULL, Q_RANGE, Q_HIGH] },
  QT: { fam: 'vpa', shown: 'Lector VPA', p: Q_GRADE, fields: [Q_FIRE, Q_LEG] },
  QS: { fam: 'vpa', shown: 'Lector VPA', p: Q_GRADE, fields: [Q_FIRE, Q_LEG] },
  QC: { fam: 'vpa', shown: 'Lector VPA', p: { legAtr: 2 }, fields: [Q_LEG] },
  QE: { fam: 'vpa', shown: 'Lector VPA', p: Q_GAUGE, fields: [Q_METER, Q_DECAY] },
  QG: { fam: 'vpa', shown: 'Lector VPA', p: Q_GAUGE, fields: [Q_METER, Q_DECAY] },
  WD: { fam: 'williams', shown: 'Tres sabios', p: { lookback: 1, angBars: 5, minGapAtr: 0, requireAo: 'si' },
    fields: [['lookback', 'Velas anteriores que la barra tiene que superar', 1, 20, 1], ['angBars', 'Angulación: velas en que se abrió del Alligator', 1, 50, 1],
      ['minGapAtr', 'Distancia mínima a la mandíbula (ATR)', 0, 10, 0.1]],
    selectsAfter: [['requireAo', 'Pide el AO en contra', YES_NO]] },
  WA: { fam: 'williams', shown: 'Tres sabios' },
  WF: { fam: 'williams', shown: 'Tres sabios', p: { teeth: 'si' }, selects: [['teeth', 'Solo del lado correcto de los dientes', YES_NO]] },
  WB: { fam: 'williams', shown: 'Tres sabios' },  // El sabio breakout (motor 12): en el indicador, con «Sabio breakout» encendido
  BS: { fam: 'estructura', shown: 'Estructura SMC', p: { scope: 'swing', break: 'any', internal: 5, swing: 50 },
    selects: [S_SCOPE, ['break', 'Ruptura', [['any', 'cualquiera'], ['bos', 'solo BOS (sigue la tendencia)'], ['choch', 'solo CHoCH (cambia el carácter)']]]],
    fields: [S_IN, S_SW] },
  OB: { fam: 'estructura', shown: 'Estructura SMC', ...S_BLOCK },
  BK: { fam: 'estructura', shown: 'Estructura SMC', ...S_BLOCK },
  EQ: { fam: 'estructura', shown: 'Estructura SMC', p: { eqLength: 3, eqThreshold: 0.1, reclaim: 'si' },
    fields: [['eqLength', 'Velas a cada lado de cada extremo', 2, 20, 1], ['eqThreshold', 'Qué tan iguales (ATR de diferencia, como mucho)', 0.01, 2, 0.01]],
    selectsAfter: [['reclaim', 'Pide que cierre de vuelta', YES_NO]] }
};
for (const code of OF_ELEMENTS) {
  const item = { fam: 'of', shown: 'Elementos OF', flow: true, p: {}, fields: [] };
  if (OF_RELATIVE.includes(code)) {
    item.p.target = 5;
    item.fields.push(['target', 'Parte de las velas que lo marcan (%, lo más marcado de 30 días)', 0.5, 30, 0.5]);
  }
  if (OF_VOLUME.includes(code)) {
    item.p.vol = 2;
    item.fields.push(['vol', 'Volumen mínimo de la vela (veces lo normal de las 20 anteriores; 0 = sin filtro)', 0, 10, 0.5]);
  }
  if (OF_MIN[code]) {
    item.p.min = OF_MIN[code][0];
    item.fields.push(['min', OF_MIN[code][1], 1, 50, 1]);
  }
  if (code === 'RL') {
    item.p.absorb = 10;
    item.fields.push(['absorb', 'Velas en que puede llegar el segundo intento', 1, 50, 1]);
    item.p.cell = 5;
    item.fields.push(['cell', 'Celdas que cuentan como mucho volumen (%, las mayores de 30 días)', 0.5, 30, 0.5]);
  }
  if (code === 'OP') {
    item.p.margin = 0.25;
    item.fields.push(['margin', 'Cuánto fuera del rango previo queda el POC (ATR)', 0, 5, 0.05]);
    item.p.bars = 5;
    item.fields.push(['bars', 'Velas previas de ese rango', 2, 50, 1]);
  }
  if (code === 'BR' || code === 'GR') {
    item.p.usd = 0;
    item.fields.push(['usd', 'Tamaño mínimo de la orden (USD; 0 = solo el umbral relativo)', 0, 1e12, 50000]);
  }
  // Filtro por el volumen de la vela del elemento (17/12): se aplica a lo ya detectado, sin releer los trades
  item.p.vr = 0;
  item.fields.push(['vr', 'Volumen de su vela, al menos (veces la mediana de las anteriores; 0 = sin filtro)', 0, 20, 0.1]);
  item.p.vn = 20;
  item.fields.push(['vn', 'Velas anteriores para esa mediana', 2, 200, 1]);
  ELEMENTS[code] = item;
}

/** Los campos de un bloque que ya no están en su valor de fábrica */
export function changedFields(def, p = {}) {
  const keys = [...(def.fields || []), ...(def.selects || []), ...(def.selectsAfter || [])].map(field => field[0]);
  return keys.filter(key => key in (def.p || {}) && p[key] !== undefined && p[key] !== def.p[key]);
}

// Los que se leen mejor con sus propias palabras
const SPECIAL = {
  HM: (p, side) => word(p, side, 'Martillo', 'Estrella fugaz', 'Martillo o estrella, a favor', 'Martillo o estrella, en contra'),
  EN: (p, side) => `Envolvente${word(p, side, ' alcista', ' bajista', ', a favor', ', en contra')}`,
  VH: (p, side) => word(p, side, 'Vela alcista con volumen alto', 'Vela bajista con volumen alto', 'Vela con volumen alto, a favor', 'Vela con volumen alto, en contra'),
  FV: (p, side) => `FVG nuevo${word(p, side, ' alcista', ' bajista', ', a favor', ', en contra')}`,
  IM: (p, side) => `Impulso${word(p, side, ' al alza', ' a la baja', ', a favor', ', en contra')}`,
  QE: (p, side) => `El medidor VPA cruza su umbral${word(p, side, ' hacia arriba', ' hacia abajo', ', a favor', ', en contra')}`,
  QG: (p, side) => `El medidor VPA gira${word(p, side, ' al alza', ' a la baja', ', a favor', ', en contra')}`,
  CP: () => 'Compresión: se forma una caja'
};

const VOLUME_FILTER_KEYS = ['vr', 'vn'];
// Las familias con modal propio en App 1: un campo que sigue en su valor de fábrica deja mandar al ajuste de ese modal
const MODAL_FAMILIES = ['vpa', 'williams'];
for (const [code, item] of Object.entries(ELEMENTS)) {
  const name = elementLabel(code);
  const sided = item.sided !== false;
  const plain = SPECIAL[code] || ((p, side) => (sided ? name + word(p, side, ', alcista', ', bajista', ', a favor', ', en contra') : name));
  const volumeKeys = item.flow ? VOLUME_FILTER_KEYS : [];   // No piden otra lectura de los trades
  const own = (item.fields || []).filter(field => !volumeKeys.includes(field[0])).length + (item.selects?.length || 0) + (item.selectsAfter?.length || 0) > 0;
  const fromModal = MODAL_FAMILIES.includes(item.fam) || item.shown === 'Estructura SMC';
  const def = {
    id: code, code, kind: EVENT, fam: item.fam, name, shown: item.shown, sided, flow: !!item.flow,
    p: { ...(item.p || {}), ...(sided ? { dir: 'favor' } : {}) },
    fields: item.fields?.length ? item.fields : undefined, selects: item.selects, selectsAfter: item.selectsAfter,
    help: item.help || (item.flow
      ? `Elemento de order flow del backtesting global, detectado en los trades reales. Solo en las monedas con almacén de trades.${own ? ' Con sus valores de fábrica comparte la lectura con los demás; al cambiarle un valor se leen los trades de nuevo para él, y mientras tanto dice «detectando…».' : ' No tiene nada más que cambiar.'} El filtro por el volumen de su vela no los vuelve a leer.`
      : `Elemento del backtesting global de App 1, detectado con las mismas reglas.${own && fromModal ? ' Un campo que dejes en su valor de fábrica usa el ajuste del modal del indicador, si lo cambiaste ahí; uno que cambies aquí manda.' : ''}`)
  };
  // El bloque dice que tiene valores propios: la frase de la estrategia no los calla
  def.text = (p, side) => `${plain(p, side)}${changedFields(def, p).some(key => !volumeKeys.includes(key)) ? ' (con ajustes propios)' : ''}`
    + (item.flow && Number(p.vr) > 0 ? `, en vela con volumen de al menos ${num(Number(p.vr))} veces la mediana de las ${num(Number(p.vn ?? 20))} anteriores` : '');
  BLOCKS.push(def);
}

const BY_ID = Object.fromEntries(BLOCKS.map(def => [def.id, def]));

export const allBlocks = () => BLOCKS;
export const blockDef = (id) => BY_ID[id] || null;
export const isState = (block) => blockDef(block?.id)?.kind === STATE;

/** Un bloque nuevo de esa clase, con sus valores de fábrica y lo que se le cambie */
export function protoOf(id, p = {}) {
  const def = blockDef(id);
  if (!def) return null;
  return { id, p: { ...def.p, ...p } };
}

/** El bloque en palabras, para una estrategia de ese lado ('long', 'short' o 'both') */
export function blockText(block, side) {
  const def = blockDef(block?.id);
  if (!def) return block?.id || '';
  const text = def.text(block.p || {}, side);
  if (block.conv === 'recent') return `${text}, en las últimas ${num(block.cn ?? 5)} velas`;
  if (block.conv === 'during') return `Se cumple: ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  return text;
}

/** La clase con que cuenta en su capa: un evento en el contexto cuenta como estado ("ocurrió hace poco") */
export const kindIn = (block) => (block?.conv === 'recent' ? STATE : blockDef(block?.id)?.kind || EVENT);
