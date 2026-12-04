// El kit para armar estrategias de la cocina con otra IA (04/12/2026, pedido del usuario): Sonnet en el plan gratuito de
// claude.ai, o cualquier chat. Se arma con el mismo catálogo de la página, así nunca queda viejo: el botón «Copiar kit»
// de la cocina lo copia y `node tests/kitchen_kit.mjs` lo escribe en docs/KIT_COCINA_SONNET.md.
// También lee lo que esa IA devuelve: pasteDoc saca el JSON de la respuesta y lo deja como un borrador de la cocina.
import { BLOCK_FAMILIES, FORMULA_FUNCS, FORMULA_SERIES, LINE_OPTIONS, STATE, ZONE_KINDS, ZONE_TYPES, allBlocks, blockDef } from './kitchenCatalog.js';
import { EXIT_CAP, EXIT_LIMITS, EXIT_STOPS, MAX_BLOCKS, MAX_PICKS, MAX_STEPS, ZONE_NEAR, ZONE_OUT, ZONE_OUT_DIRS, docForEngine, normalizeDoc } from './kitchenDoc.js';

const json = (value) => JSON.stringify(value);

/** Una estrategia de ejemplo, ya en la forma que se pega */
const EXAMPLES = [
  {
    title: 'Corto en una resistencia, con rechazo y delta vendedor (usa bloques de la lista)',
    doc: {
      side: 'short',
      ctx: [{ id: 'side', p: { line: 'e200', dir: 'favor' } }],
      ctxWhen: 'first',
      zone: { picks: [{ type: 'kind', kind: 'sr', dir: 'favor' }], rel: 'near', atr: 0.5, when: 'first' },
      gat: [
        { mode: 'all', min: 1, win: 5, blocks: [{ id: 'zrech', p: {} }] },
        { mode: 'all', min: 1, win: 3, blocks: [{ id: 'delta', p: { min: 10, dir: 'favor' } }] }
      ],
      links: [{ type: 'after', max: 3 }],
      exit: { stop: 'swing', atr: 1.5, buf: 0.1, rr: 2, maxAtr: 5, sizeMode: 'risk', amount: 10 }
    }
  },
  {
    title: 'Largos y cortos en espejo con fórmulas: tendencia con volatilidad alta y un empuje de 2 ATR en 10 velas',
    doc: {
      side: 'both',
      ctx: [{ id: 'fx', p: { f: '(cierre - ema(cierre, 50)) * lado > 0 y atr > media(atr, 100)', dir: 'favor' } }],
      ctxWhen: 'first',
      zone: { picks: [], rel: 'near', atr: 0.5, when: 'first' },
      gat: [{ mode: 'all', min: 1, win: 5, blocks: [{ id: 'fxe', p: { f: '(cierre - ant(cierre, 10)) * lado > 2 * atr', dir: 'favor' } }] }],
      links: [],
      exit: { stop: 'atr', atr: 1.5, buf: 0.1, rr: 2, maxAtr: 5, sizeMode: 'risk', amount: 10 }
    }
  }
];

function fieldLines(def) {
  const out = [];
  if (def.sided) out.push('`dir`: `favor` (a favor del trade, de fábrica) o `contra`' + (def.series && def.id !== 'pmark' ? '; en series también `up`, `down` o `any` (sentido fijo)' : ''));
  for (const [key, label] of def.lines || []) out.push(`\`${key}\` (${label}): una línea, ver «Líneas»`);
  if (def.series) out.push(`\`s\` (serie): ${def.series.map(([value]) => `\`${value}\``).join(', ')}`);
  for (const [key, label, options] of [...(def.selects || []), ...(def.selectsAfter || [])]) out.push(`\`${key}\` (${label}): ${options.map(([value, name]) => `\`${value}\` = ${name}`).join('; ')}`);
  for (const [key, label, min, max] of def.fields || []) out.push(`\`${key}\` (${label}): de ${min} a ${max}`);
  for (const [key, label] of def.texts || []) out.push(`\`${key}\` (${label}): texto, ver «Fórmulas»`);
  return out;
}

/** El kit entero, en Markdown */
export function kitText() {
  const lines = [];
  const add = (...rows) => lines.push(...rows);
  add('# Kit para armar estrategias de la cocina de App 1',
    '',
    'Eres un asistente que traduce ideas de trading a estrategias de la «cocina» de App 1 (un backtester de criptomonedas con velas de Bybit).',
    'Te paso abajo el formato exacto y la lista cerrada de bloques. Cuando te describa una idea:',
    '',
    '1. Explícame en 3 a 6 líneas, en español, cómo la armaste y qué parte de la idea no se pudo expresar.',
    '2. Después entrega UNA sola estrategia en un bloque ```json, con la forma de «Formato».',
    '3. Usa solo los `id` y los valores de este kit. No inventes bloques, campos ni opciones: lo desconocido se descarta al pegarla.',
    '4. Si una parte de la idea no está en la lista, escríbela con un bloque de fórmula (`fx` o `fxe`), con las series y funciones de «Fórmulas».',
    '5. Nada puede mirar velas futuras: la cocina solo ve velas ya cerradas.',
    '',
    '## Formato',
    '',
    'Una estrategia es un objeto JSON:',
    '',
    '- `side`: `long` (solo largos), `short` (solo cortos) o `both` (los dos, en espejo: «a favor» se invierte en cada lado).',
    `- \`ctx\`: el **contexto**, hasta ${MAX_BLOCKS} bloques que se cumplen TODOS. Lo que ya venía pasando. Un estado cuenta si se cumple; un evento, si ocurrió en las últimas \`cn\` velas (\`cn\` de 1 a 50, de fábrica 5).`,
    '- `ctxWhen`: `first` (el contexto se mira al empezar el gatillo) o `last` (en la vela de la señal).',
    `- \`zone\`: la **capa de zona** (opcional: \`picks\` vacío no pide nada). \`picks\`: hasta ${MAX_PICKS} tipos de zona, cualquiera sirve: \`{"type": "kind", "kind": <tipo>, "dir": "favor"|"contra"|"any"}\`. Tipos: ${ZONE_KINDS.map(kind => `\`${kind}\` = ${ZONE_TYPES[kind].all}`).join('; ')}. En \`sr\`, \`fvg\` y \`ob\`, \`dir\` \`favor\` es la zona que juega a favor del trade (en un largo: soportes, FVG y order blocks alcistas; en un corto: resistencias, FVG y order blocks bajistas) y \`contra\` la del otro lado; \`liq\`, \`sva\` y \`spoc\` no tienen lado (\`any\`). \`rel\`: \`near\` (a menos de \`atr\` ATR, de ${ZONE_NEAR.min} a ${ZONE_NEAR.max}, de fábrica ${ZONE_NEAR.default}), \`in\` (la vela toca la zona) u \`out\` (estuvo en ella en las \`outBars\` velas anteriores, de ${ZONE_OUT.min} a ${ZONE_OUT.max}, y cierra fuera por \`outDir\`: ${ZONE_OUT_DIRS.map(d => `\`${d}\``).join(', ')}). \`when\`: \`first\` (al empezar el gatillo) o \`last\` (en la señal).`,
    `- \`gat\`: el **gatillo**, de 1 a ${MAX_STEPS} pasos en orden. Cada paso: \`{"mode": "all"|"min"|"any", "min": n, "win": velas, "blocks": [...]}\`: con \`all\` se cumplen todos sus bloques, con \`min\` al menos \`min\`, con \`any\` cualquiera, dentro de una ventana de \`win\` velas (1 a 20). Hasta ${MAX_BLOCKS} bloques por paso. La señal sale en la vela en que se completa el último paso.`,
    '- `links`: uno menos que los pasos: cómo sigue cada paso al anterior. `{"type": "after"|"same"|"any", "max": velas}`: `after` en una vela posterior, a lo más `max` velas (1 a 60); `same` en la misma vela; `any` antes o después dentro de `max`.',
    `- \`exit\`: la salida. \`stop\`: ${EXIT_STOPS.map(s => `\`${s}\``).join(', ')} (ATR desde la entrada, la vela de la señal, el borde de la zona o el swing anterior). \`atr\` (${EXIT_LIMITS.atr[1]} a ${EXIT_LIMITS.atr[2]}, stop en ATR), \`buf\` (${EXIT_LIMITS.buf[1]} a ${EXIT_LIMITS.buf[2]}, margen en ATR más allá del stop), \`rr\` (${EXIT_LIMITS.rr[1]} a ${EXIT_LIMITS.rr[2]}, objetivo en R), \`maxAtr\` (${EXIT_CAP[1]} a ${EXIT_CAP[2]}, tope del stop en zona o swing; 0 sin tope), \`sizeMode\` \`risk\` y \`amount\` (USDT de riesgo por trade).`,
    '- Cada bloque: `{"id": <id>, "p": {<campos>}}`. Los campos que no pongas quedan en su valor de fábrica. Un **estado** se cumple o no en cada vela; un **evento** ocurre en una vela. En un paso, un estado cuenta si se cumple dentro de la ventana.',
    '',
    '## Líneas',
    '',
    `Donde un bloque pide una línea: ${LINE_OPTIONS.map(([value, name]) => `\`${value}\` = ${name}`).join('; ')}. Una EMA de otro periodo se escribe \`e<periodo>\` (2 a 400), por ejemplo \`e34\`.`,
    '',
    '## Bloques',
    '');
  for (const family of BLOCK_FAMILIES) {
    const defs = allBlocks().filter(def => def.fam === family.id);
    if (!defs.length) continue;
    add(`### ${family.name}`, '');
    for (const def of defs) {
      add(`- **\`${def.id}\`** · ${def.kind === STATE ? 'estado' : 'evento'} · ${def.name}${def.flow ? ' · con trades reales: solo en monedas con almacén de trades' : ''}${def.page ? ' · lee un indicador del gráfico: tiene que estar encendido' : ''}`);
      // La ayuda genérica de los elementos del probador se repite en todos: no aporta y alarga el kit
      if (def.help && !def.help.startsWith('Elemento ')) add(`  ${def.help}`);
      const fields = fieldLines(def);
      if (fields.length) add(`  Campos: ${fields.join(' · ')}. De fábrica: \`${json(def.p)}\`.`);
    }
    add('');
  }
  add('## Fórmulas',
    '',
    'Los bloques `fx` (estado: se cumple mientras la fórmula dice sí) y `fxe` (evento: la vela en que pasa de no a sí) llevan la condición en `p.f` (hasta 400 caracteres). Se calcula vela a vela, solo con esa vela y las anteriores.',
    '',
    `- Series: ${FORMULA_SERIES.map(([key, what]) => `\`${key}\` (${what})`).join('; ')}. También en inglés: open, high, low, close, volume, hour, weekday, side.`,
    `- Funciones: ${FORMULA_FUNCS.map(([key, what]) => `\`${key}\`: ${what}`).join('; ')}. El número de velas \`n\` es un entero fijo (1 a 1000; 0 en ant), nunca una expresión.`,
    '- Operadores: `+ - * /`, `> < >= <= = !=`, `y`, `o`, `no` (o and, or, not) y paréntesis. Una comparación vale 1 o 0, así que se puede multiplicar (ver ejemplo 2).',
    '- La fórmula entera tiene que terminar en un sí o no: una comparación, un cruce o varias unidas con y/o.',
    '- `lado` vale 1 en un largo y −1 en un corto: multiplicar por `lado` hace que una sola fórmula sirva en espejo con side `both`.',
    '- No existen: velas futuras, otros marcos de tiempo, otras monedas, el interés abierto, el libro de órdenes ni variables propias. Si la idea los necesita, dilo en la explicación.',
    '',
    '## Ejemplos',
    '');
  EXAMPLES.forEach((example, index) => add(`${index + 1}. ${example.title}:`, '', '```json', JSON.stringify(example.doc, null, 2), '```', ''));
  add('## Cómo se usa',
    '',
    'En la cocina de App 1 (o de la app 15): sección «Guardar» → «Pegar estrategia (JSON)» → pegar tu respuesta entera (el texto se ignora, se toma el bloque JSON) → «Abrir en la cocina». Ahí se revisa en el gráfico, se ajusta y se guarda como versión.');
  return lines.join('\n');
}

/**
 * Lo que devolvió la IA (o un JSON copiado de la cocina), como borrador: { doc, dropped, notes } o { error }.
 * Acepta el texto entero de la respuesta: toma el bloque ```json, o si no hay, del primer «{» al último «}». También
 * acepta una estrategia guardada ({versions: [...]}: su última versión) o { doc }.
 */
export function pasteDoc(text) {
  const raw = String(text || '');
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  let body = fenced ? fenced[1] : raw;
  const first = body.indexOf('{');
  const last = body.lastIndexOf('}');
  if (first < 0 || last <= first) return { error: 'No encontré un JSON en lo pegado: tiene que haber un objeto entre llaves { … }.' };
  body = body.slice(first, last + 1);
  let value;
  try {
    value = JSON.parse(body);
  } catch (problem) {
    return { error: `El JSON no se puede leer (${problem.message}). Pídele a la IA que lo revise, o corrígelo a mano.` };
  }
  if (value && Array.isArray(value.versions) && value.versions.length) value = value.versions[value.versions.length - 1].doc;
  else if (value && value.doc && typeof value.doc === 'object') value = value.doc;
  if (!value || typeof value !== 'object' || (!Array.isArray(value.gat) && !Array.isArray(value.ctx))) {
    return { error: 'Lo pegado no parece una estrategia de la cocina: le faltan «ctx» y «gat».' };
  }
  const given = [...(Array.isArray(value.ctx) ? value.ctx : []), ...(Array.isArray(value.gat) ? value.gat : []).flatMap(step => (Array.isArray(step?.blocks) ? step.blocks : []))];
  const dropped = given.filter(block => !blockDef(block?.id)).map(block => String(block?.id ?? '?'));
  const doc = normalizeDoc(value);
  const notes = [];
  if (Array.isArray(value.gat) && value.gat.length > MAX_STEPS) notes.push(`Traía ${value.gat.length} pasos: quedan los primeros ${MAX_STEPS}.`);
  if (Array.isArray(value.zone?.picks) && value.zone.picks.length > doc.zone.picks.length) notes.push(`De sus ${value.zone.picks.length} zonas quedaron ${doc.zone.picks.length}: las demás no se entendieron.`);
  if (!value.exit) notes.push('No traía salida: queda la de fábrica (1.5 ATR, 2R, 10 USDT de riesgo).');
  return { doc, dropped, notes, formulas: [...doc.ctx, ...doc.gat.flatMap(step => step.blocks)].filter(block => blockDef(block.id)?.formula).map(block => block.p.f) };
}

/** La estrategia de la cocina como JSON para copiar: lo que lee el motor, con su salida */
export const copyDoc = (doc) => JSON.stringify({ ...docForEngine(doc), exit: doc.exit }, null, 2);
