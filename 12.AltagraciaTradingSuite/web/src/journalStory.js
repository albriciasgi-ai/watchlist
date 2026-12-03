// El informe nuevo del journal (03/12/2026, el prototipo D que pidió el usuario en el lienzo
// https://claude.ai/artifact/Q2JTKMtWUmwNVdxUnYCjZM: «me gustan los 3 unidos [...] más bonito e inspirador»).
// Une tres formas de contar el periodo: la respuesta en una frase (A), las estrategias como un semáforo (C) y el viaje
// de los trades en cuatro momentos (B), con «Qué hacer ahora» al final. Cada dato, una vez. Aquí va todo lo que se
// calcula (lógica pura, se prueba en Node: tests/journalstory.test.mjs); JournalStory.jsx solo dibuja. Los datos son los
// de siempre: el informe de ganadoras (/api/journal/report) y las rutas del seguimiento (/api/journal/insights/*).
import { rWord, strategyOfTrade } from './journalInsights.js';

const fin = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const num1 = (v, d = 1) => Number(v).toFixed(d).replace('.', ',');
const pctWord = (a, b) => (b ? `${Math.round((100 * a) / b)} %` : '—');
/** «1 trade», «3 trades» */
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** La primera letra en minúscula, salvo una sigla (OI, VPA, BTC) */
const lowerFirst = (s) => (/^[A-ZÁÉÍÓÚ]{2}/.test(s) ? s : `${s.charAt(0).toLowerCase()}${s.slice(1)}`);

/** Debajo de esta muestra, una estrategia no se juzga: «falta muestra» */
export const FEW = 10;
/** R por señal (o por trade) desde el que una estrategia va «bien» */
export const GOOD_R = 0.2;

// ---------- nombres ----------
/** El nombre corto de una estrategia o un grupo del informe */
export function shortName(label) {
  let s = String(label || '').replace(/^Central · /, '').replace(/ v\d+$/, '');
  if (s === 'Manuales (panel)') return 'Manuales';
  const colon = s.indexOf(':');
  if (colon > 0 && /^T\d/.test(s)) s = s.slice(0, colon);
  return s.trim();
}

/** La clave del grupo de una estrategia de la central, como la da el informe (`central:<nombre>`) */
export const centralKey = (name) => `central:${name}`;

/** El régimen de 4h en corto: «A favor · vol. alta» */
export function regimeShort(name) {
  return String(name || '').replace(/^Tendencia /, '').replace(/^a favor/, 'A favor').replace(/^en contra/, 'En contra')
    .replace('volatilidad', 'vol.');
}

/** El régimen en palabras para una frase: «rango con volatilidad baja» */
export function regimeWords(name) {
  const [trend, vol] = String(name || '').split(' · ');
  const t = trend === 'Rango' ? 'rango' : String(trend || '').replace(/^Tendencia/, 'tendencia');
  return vol ? `${t} con ${vol}` : t;
}

const BRAKES = [
  [/posici/i, 'Ya había posición'], [/tope/i, 'Tope de órdenes del día'], [/alej/i, 'El precio se alejó'],
  [/tarde/i, 'Llegó tarde'], [/pausa/i, 'Bot en pausa'], [/hueco|faltante/i, 'Vela faltante'], [/order flow|atrasad/i, 'Order flow atrasado'],
];
/** El nombre corto de un grupo de señales de la central */
export function brakeName(group) {
  if (group?.kind === 'sent') return 'Enviadas al bot';
  if (group?.kind === 'none') return 'Solo avisó (sin ticket)';
  const why = String(group?.label || '').replace(/^No abrió: /, '');
  for (const [re, name] of BRAKES) if (re.test(why)) return name;
  return why.charAt(0).toUpperCase() + why.slice(1);
}

// ---------- geometría ----------
/** Una curva (los valores acumulados, desde 0) como trazo SVG de width × height, con su línea del cero */
export function sparkPath(values, width, height, pad = 4) {
  const vals = (values || []).filter(fin).map(Number);
  if (!vals.length) return null;
  const lo = Math.min(0, ...vals);
  const hi0 = Math.max(0, ...vals);
  const hi = hi0 === lo ? lo + 1 : hi0;
  const n = vals.length;
  const y = (v) => pad + ((hi - v) / (hi - lo)) * (height - 2 * pad);
  const pts = [[0, 0], ...vals.map((v, i) => [((i + 1) / n) * width, v])];
  const line = `M${pts.map(([x, v]) => `${x.toFixed(1)},${y(v).toFixed(1)}`).join(' L')}`;
  return { line, area: `${line} L${width},${y(0).toFixed(1)} L0,${y(0).toFixed(1)} Z`, zero: y(0), endX: width, endY: y(vals[n - 1]), last: vals[n - 1], min: Math.min(...vals) };
}

/** Una barra que sale del centro (half px a cada lado) hacia su signo, con la escala de max */
export function centerBar(v, max, half) {
  if (!fin(v) || !max) return { left: half, width: 0 };
  const w = Math.min(1, Math.abs(v) / max) * half;
  return { left: v >= 0 ? half : half - w, width: Math.max(2, w) };
}

/** La curva de R acumulado de los trades cerrados del periodo, en el orden en que cerraron */
export function equityCurve(trades, width = 560, height = 190) {
  const rows = (trades || []).filter(t => t.status === 'closed' && fin(t.r) && fin(t.closed_at)).sort((a, b) => a.closed_at - b.closed_at);
  const cum = [];
  let c = 0;
  let peak = 0;
  let drawdown = 0;
  for (const t of rows) {
    c += Number(t.r);
    cum.push(c);
    peak = Math.max(peak, c);
    drawdown = Math.max(drawdown, peak - c);
  }
  return {
    n: rows.length, wins: rows.filter(t => t.r > 0).length, total: c, drawdown,
    pnl: sum((trades || []).filter(t => t.status === 'closed' && fin(t.pnl)).map(t => Number(t.pnl))),
    path: sparkPath(cum, width, height, 10),
  };
}

/** El anillo del acierto: cuánto del círculo (de radio r) va lleno */
export function ringDash(wins, n, r = 30) {
  const circ = 2 * Math.PI * r;
  return { on: n ? (circ * wins) / n : 0, circ };
}

// ---------- las estrategias ----------
const regimeOf = (regime, key) => (regime?.rows || []).filter(r => r.group_key === key);

/** Las seis casillas del régimen de una estrategia (sus versiones juntas), en el orden del servidor */
function regimeCells(regime, key) {
  const rows = regimeOf(regime, key);
  return (regime?.regimes || []).map((name) => {
    const cells = rows.map(r => r.cells?.[name]).filter(Boolean);
    const n = sum(cells.map(c => c.n));
    const s = sum(cells.map(c => c.sum_r));
    return { name, n, wins: sum(cells.map(c => c.wins)), sum_r: s, avg: n ? s / n : null };
  });
}

/** El color de una casilla del régimen: el tono y su fuerza (0 a 1) */
export function cellTone(cell) {
  if (!cell || !cell.n) return { tone: 'none', alpha: 0 };
  return { tone: cell.avg >= 0 ? 'up' : 'down', alpha: Math.min(1, Math.abs(cell.avg) / 1.6) * 0.85 + 0.15 };
}

/** Cada bloque de una versión: cuándo gana reciente contra viejo, y si decide la entrada */
function blockVerdicts(list) {
  return (list || []).map(b => ({
    ...b,
    freshRate: b.fresh_n ? b.fresh_w / b.fresh_n : null,
    staleRate: b.stale_n ? b.stale_w / b.stale_n : null,
    verdict: b.diff === null || b.diff === undefined ? 'nocompare' : b.diff >= 0.05 ? 'decides' : 'idle',
  }));
}

/** La luz de una estrategia: verde va bien, fucsia revisar, gris falta muestra */
export function lightOf(card) {
  const n = Math.max(card.liveN || 0, card.realN || 0);
  if (n < FEW) return 'few';
  const ref = fin(card.liveAvg) ? card.liveAvg : card.realAvg;
  return fin(ref) && ref > GOOD_R ? 'go' : 'check';
}

/** Las palabras del diagnóstico de una estrategia: lo que pasó, dónde gana o pierde y qué bloque sobra */
export function cardWords(card) {
  const out = [];
  if (card.liveN && card.realN) {
    out.push(`${plural(card.realN, 'trade real', 'trades reales')} con ${rWord(card.realAvg)} cada uno y ${plural(card.liveN, 'señal en vivo', 'señales en vivo')} con ${rWord(card.liveAvg)} cada una.`);
  } else if (card.realN) {
    out.push(`${plural(card.realN, 'trade real', 'trades reales')} con ${rWord(card.realAvg)} cada uno; acierta el ${pctWord(card.realWins, card.realN)}.`);
  } else if (card.liveN) {
    out.push(`${plural(card.liveN, 'señal en vivo', 'señales en vivo')} con ${rWord(card.liveAvg)} cada una; todavía sin trades reales.`);
  }
  const p = card.curve;
  if (p && p.min < -3 && p.last - p.min > 3) out.push(`Su curva cayó hasta ${rWord(p.min, 1)} y se recuperó.`);
  const seen = card.regime.filter(c => c.n >= 3);
  const best = seen.filter(c => c.avg > 0).sort((a, b) => b.sum_r - a.sum_r)[0];
  const worst = seen.filter(c => c.avg < 0).sort((a, b) => a.sum_r - b.sum_r)[0];
  if (best) out.push(`Gana en ${regimeWords(best.name)}: ${rWord(best.avg)} por señal en ${best.n}.`);
  if (worst) out.push(`Pierde en ${regimeWords(worst.name)}: ${rWord(worst.avg)} por señal en ${worst.n}.`);
  const idle = card.blocks.filter(b => b.verdict === 'idle').length;
  const comparable = card.blocks.filter(b => b.verdict !== 'nocompare').length;
  if (idle) out.push(`${idle} de sus ${card.blocks.length} bloques ${idle === 1 ? 'gana' : 'ganan'} igual o más cuando se cumplió antes: ${idle === 1 ? 'puede' : 'pueden'} sobrar.`);
  else if (comparable) out.push('Sus bloques deciden la entrada: ganan más cuando se cumplen en la vela de la señal.');
  if (card.stops.n >= 2 && card.stops.swept) out.push(`${card.stops.swept} de sus ${card.stops.n} stops ${card.stops.swept === 1 ? 'fue barrido' : 'fueron barridos'}.`);
  return out;
}

/**
 * Una tarjeta por estrategia de la central y otra por los manuales: lo real (el informe), lo en vivo (sus señales
 * simuladas), el régimen, los bloques y los stops. Los orígenes sueltos (anterior, externa…) no llevan tarjeta: se cuentan
 * aparte (`others`)
 */
export function strategyCards({ report, backtest, regime, blocks, stops }) {
  const byKey = new Map();
  const card = (key, name) => {
    if (!byKey.has(key)) {
      byKey.set(key, { key, name: shortName(name), realN: 0, realWins: 0, realAvg: null, pnl: 0, liveN: 0, liveAvg: null,
        liveCum: [], backtest: null, versions: 0 });
    }
    return byKey.get(key);
  };
  let others = 0;
  for (const g of report?.groups || []) {
    if (String(g.key).startsWith('origen:')) { others += g.n; continue; }
    const c = card(g.key, g.label);
    Object.assign(c, { realN: g.n, realWins: g.wins, realAvg: fin(g.avg_r) ? g.avg_r : null, pnl: g.pnl });
  }
  // Si una estrategia tiene varias versiones en vivo, manda la de más señales
  for (const s of backtest?.strategies || []) {
    const c = card(centralKey(s.name), s.name);
    c.versions += 1;
    if ((s.live_n || 0) >= c.liveN) {
      Object.assign(c, { liveN: s.live_n || 0, liveAvg: fin(s.live_avg) ? s.live_avg : null, liveCum: s.live_cum || [], v: s.v,
        backtest: { has: !!s.backtest_n, state: s.state, n: s.backtest_n || 0, percentile: s.percentile } });
    }
  }
  const stopRows = stops?.rows || [];
  const out = [...byKey.values()].map((c) => {
    const bl = (blocks?.strategies || []).filter(b => centralKey(b.name) === c.key).sort((a, b) => b.n - a.n)[0];
    const st = stopRows.filter(x => x.group_key === c.key);
    const full = {
      ...c,
      regime: regimeCells(regime, c.key),
      blocks: blockVerdicts(bl?.blocks),
      blockDoc: bl?.doc || null,
      stops: { n: st.length, swept: st.filter(x => x.result === 'objetivo').length },
      curve: sparkPath(c.liveCum, 240, 46),
      central: c.key.startsWith('central:'),
    };
    full.light = lightOf(full);
    full.big = fin(full.liveAvg) ? full.liveAvg : full.realAvg;
    full.bigWord = fin(full.liveAvg) ? 'por señal en vivo' : 'por trade real';
    full.words = cardWords(full);
    return full;
  });
  const order = { go: 0, check: 1, few: 2 };
  out.sort((a, b) => order[a.light] - order[b.light] || (b.big ?? -9) - (a.big ?? -9));
  return { cards: out, others };
}

// ---------- lo de cada estrategia en los Semáforos (03/12) ----------
/**
 * Los trades reales por estrategia, con la forma de los grupos del informe de ganadoras (key, label, n, wins, pnl,
 * avg_r), sacados del journal del bot: los Semáforos no esperan al informe (calcula medidas). Los manuales y los
 * orígenes sueltos no cuentan: en los Semáforos solo hay estrategias de la central
 */
export function realGroups(trades) {
  const by = new Map();
  for (const t of trades || []) {
    if (t.status !== 'closed') continue;
    const key = strategyOfTrade(t);
    if (!key) continue;
    const g = by.get(key) || { key, label: key.replace(/^central:/, ''), n: 0, wins: 0, pnl: 0, rs: [] };
    g.n += 1;
    if (Number(t.pnl) > 0) g.wins += 1;
    g.pnl += Number(t.pnl) || 0;
    if (fin(t.r)) g.rs.push(Number(t.r));
    by.set(key, g);
  }
  return [...by.values()].map(({ rs, ...g }) => ({ ...g, with_r: rs.length, avg_r: rs.length ? sum(rs) / rs.length : null }));
}

/** La línea que más ayuda a decidir: dónde pierde (si pierde con 5 señales o más en un mercado), o dónde gana */
/**
 * Cuánto ha trabajado una estrategia en el periodo (03/12, pedido del usuario: en Semáforos › Estrategias, primero las que
 * ya hicieron trades): 2 con trades reales, 1 solo con señales en vivo, 0 sin nada o sin datos todavía
 */
export function workRank(health) {
  if (!health) return 0;
  if (health.realN) return 2;
  return health.liveN ? 1 : 0;
}

export function decideWord(card) {
  const seen = card.regime.filter(c => c.n >= 5);
  const worst = seen.filter(c => c.avg <= -0.3).sort((a, b) => a.sum_r - b.sum_r)[0];
  if (worst) return { tone: 'down', text: `Pierde en ${regimeWords(worst.name)}: ${rWord(worst.avg)} por señal en ${worst.n}` };
  const best = seen.filter(c => c.avg > 0).sort((a, b) => b.sum_r - a.sum_r)[0];
  if (best) return { tone: 'up', text: `Gana en ${regimeWords(best.name)}: ${rWord(best.avg)} por señal en ${best.n}` };
  return null;
}

// ---------- la respuesta en una frase ----------
/** El régimen de 4h donde más se ganó, sumando todas las estrategias (con 5 señales o más) */
export function bestRegime(regime) {
  const all = new Map();
  for (const row of regime?.rows || []) {
    for (const [name, c] of Object.entries(row.cells || {})) {
      const a = all.get(name) || { name, n: 0, sum_r: 0 };
      a.n += c.n;
      a.sum_r += c.sum_r;
      all.set(name, a);
    }
  }
  return [...all.values()].filter(a => a.n >= 5 && a.sum_r > 0).sort((a, b) => b.sum_r - a.sum_r)[0] || null;
}

const listWords = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/**
 * La respuesta del periodo en una frase, en partes con su tono para pintarlas: con qué se gana (y en qué mercado) y
 * con qué se pierde. Solo cuenta lo que tiene muestra (FEW)
 */
export function verdictParts(cards, regime) {
  const judged = cards.filter(c => c.light !== 'few');
  const good = judged.filter(c => c.light === 'go').slice(0, 2).map(c => c.name);
  const weight = (c) => c.big * Math.max(c.liveN, c.realN);
  const bad = cards.filter(c => fin(c.big) && c.big < 0 && Math.max(c.liveN, c.realN) >= 5)
    .sort((a, b) => weight(a) - weight(b)).slice(0, 2).map(c => (c.key === 'manual' ? 'los manuales' : c.name));
  const where = bestRegime(regime);
  const parts = [];
  if (good.length) {
    parts.push({ t: 'Ganas con ' }, { t: listWords(good), tone: 'up' });
    if (where) parts.push({ t: ', sobre todo en ' }, { t: regimeWords(where.name), tone: 'up' });
  } else {
    parts.push({ t: 'Todavía ninguna estrategia gana con claridad' });
  }
  if (bad.length) parts.push({ t: good.length ? '; pierdes con ' : '; pierdes con ' }, { t: listWords(bad), tone: 'down' });
  parts.push({ t: '.' });
  return parts;
}

// ---------- el viaje: momento 1, antes de entrar ----------
/** Las condiciones de la regla que más cambiaron el resultado: con contra sin, en R por trade */
export function conditionRows(rule, n = 4, half = 120) {
  const list = (rule?.conditions || []).filter(c => c.with?.n >= 2 && c.without?.n >= 2 && fin(c.with.avg_r) && fin(c.without.avg_r))
    .map(c => ({ ...c, diff: c.with.avg_r - c.without.avg_r }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, n);
  const max = Math.max(0.01, ...list.flatMap(c => [Math.abs(c.with.avg_r), Math.abs(c.without.avg_r)]));
  return list.map(c => ({
    id: c.id, label: c.label, diff: c.diff,
    with: { ...centerBar(c.with.avg_r, max, half), v: c.with.avg_r, n: c.with.n },
    without: { ...centerBar(c.without.avg_r, max, half), v: c.without.avg_r, n: c.without.n },
  }));
}

export function conditionWords(rows) {
  if (!rows.length) return 'Sin condiciones con trades a los dos lados todavía.';
  const [a, b] = rows;
  const one = (c) => `con «${lowerFirst(c.label)}» ${c.with.v >= 0 ? 'ganaste' : 'perdiste'} ${rWord(c.with.v)} por trade, y sin ella ${rWord(c.without.v)}`;
  const s = one(a);
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}${b ? `; ${one(b)}` : ''}.`;
}

/** Las medidas que más separan ganadoras de perdedoras: dónde cae cada una (0 a width) y la franja del azar */
export function separationRows(rows, threshold, n = 5, width = 200) {
  const th = fin(threshold) ? Number(threshold) : null;
  return {
    band: th === null ? null : { left: Math.max(0, (0.5 - th) * width), width: Math.min(width, 2 * th * width) },
    rows: (rows || []).slice(0, n).map(r => ({
      label: String(r.label).split(' (')[0], x: Math.max(0, Math.min(width, r.share * width)), share: r.share, clear: !!r.clear,
      tone: r.share >= 0.5 ? 'up' : 'down', winners: r.first_median, losers: r.second_median,
    })),
  };
}

// ---------- momento 2, al entrar ----------
/** El reparto de las señales de la central: un tramo por grupo, con su ancho en px */
export function funnelSegments(groups, width = 548) {
  const total = sum((groups || []).map(g => g.n));
  return {
    total,
    sent: sum((groups || []).filter(g => g.kind === 'sent').map(g => g.n)),
    skipped: sum((groups || []).filter(g => g.kind === 'skipped').map(g => g.n)),
    alone: sum((groups || []).filter(g => g.kind === 'none').map(g => g.n)),
    segs: (groups || []).filter(g => g.n > 0).map(g => ({
      name: brakeName(g), kind: g.kind, n: g.n, done: g.done, wins: g.wins, sum_r: g.sum_r,
      w: total ? (g.n / total) * width : 0,
    })),
  };
}

/** Lo que dijeron los frenos: el que más ahorró y el que más costó (las señales frenadas, simuladas con su salida) */
export function brakeWords(groups) {
  const skipped = (groups || []).filter(g => g.kind === 'skipped' && g.done >= 2);
  const saved = skipped.filter(g => g.sum_r < 0).sort((a, b) => a.sum_r - b.sum_r)[0];
  const cost = skipped.filter(g => g.sum_r > 0).sort((a, b) => b.sum_r - a.sum_r)[0];
  const parts = [];
  if (saved) parts.push(`«${brakeName(saved).toLowerCase()}» te ahorró ${rWord(saved.sum_r, 1)}`);
  if (cost) parts.push(`«${brakeName(cost).toLowerCase()}» dejó fuera ${cost.wins} de ${cost.done} que ganaban (${rWord(cost.sum_r, 1)})`);
  if (!parts.length) return 'Sin señales frenadas y cerradas en este periodo.';
  return `Simuladas con su salida: ${parts.join('; ')}.`;
}

/** Cada orden como un punto según lo que costó entrar (en R), con la escala de los datos */
export function costDots(rows, width = 460) {
  const vals = (rows || []).map(r => r.cost_r).filter(fin).map(Number).sort((a, b) => a - b);
  if (!vals.length) return null;
  const lo = Math.min(-0.1, vals[0]);
  const hi = Math.max(0.1, vals[vals.length - 1]);
  const x = (v) => ((v - lo) / (hi - lo)) * width;
  return { dots: vals.map((v, i) => ({ x: x(v), row: i % 3, tone: v >= 0 ? 'up' : 'down' })), zero: x(0), x };
}

// ---------- momento 3, mientras está abierto ----------
/** Cada trade de lo peor a lo mejor, y dónde salió: columnas ordenadas por cómo salió */
export function dumbbells(rows, width = 480, height = 150) {
  const list = (rows || []).filter(x => fin(x.best_r) && fin(x.worst_r) && fin(x.r)).sort((a, b) => a.r - b.r);
  if (!list.length) return null;
  const lo = Math.min(-1.5, ...list.map(x => x.worst_r)) - 0.2;
  const hi = Math.max(2, ...list.map(x => x.best_r)) + 0.2;
  const y = (v) => height - ((v - lo) / (hi - lo)) * height;
  const step = width / list.length;
  return {
    bars: list.map((x, i) => ({ id: x.trade_id, x: i * step + step / 2, top: y(x.best_r), bottom: y(x.worst_r), exit: y(x.r),
      tone: x.r > 0 ? 'up' : 'down', symbol: x.symbol, r: x.r, best: x.best_r, worst: x.worst_r })),
    refs: [-1, 0, 1, 2, 3].filter(v => v > lo && v < hi).map(v => ({ v, y: y(v) })),
  };
}

export function crowdWords(crowd) {
  const big = [...(crowd?.clusters || [])].sort((a, b) => b.n - a.n)[0];
  const ex = crowd?.exposure;
  const linked = ex ? ex.Buy.linked + ex.Sell.linked : 0;
  const now = ex ? `Ahora: ${plural(ex.Buy.n, 'larga', 'largas')} y ${plural(ex.Sell.n, 'corta', 'cortas')}${linked ? `, ${linked} muy ${linked === 1 ? 'ligada' : 'ligadas'} a BTC` : ''}.` : '';
  if (!big) return `Sin racimos de 3 o más posiciones del mismo lado a la vez. ${now}`.trim();
  return `Tu racimo más grande: ${big.n} ${big.side === 'Buy' ? 'largas' : 'cortas'} a la vez (${big.losers} perdieron). ${now}`.trim();
}

// ---------- momento 4, al salir ----------
const STOP_ORDER = ['en contra', 'objetivo', 'de lado'];
/** Los stops como cuadros: primero los bien cortados, luego los barridos y los de lado */
export function stopSquares(rows) {
  return (rows || []).filter(x => STOP_ORDER.includes(x.result))
    .sort((a, b) => STOP_ORDER.indexOf(a.result) - STOP_ORDER.indexOf(b.result))
    .map(x => ({ id: x.trade_id, result: x.result, symbol: x.symbol, r: x.r }));
}

export function stopWords(s) {
  if (!s?.n) return 'Sin stops en este periodo.';
  const share = s.swept / s.n;
  return `${s.worked} cortaron bien: el precio siguió en contra. ${s.swept} fueron barridos${share >= 0.35
    ? ': más de un tercio, el stop puede estar donde lo busca el mercado.' : '; menos de un tercio: el stop no está donde lo busca el mercado.'}`;
}

export function liquidationWords(s) {
  if (!s?.ahead_n || !s?.behind_n) return 'Todavía pocos trades con su dato de liquidaciones.';
  const a = s.ahead_wins / s.ahead_n;
  const b = s.behind_wins / s.behind_n;
  if (Math.abs(a - b) < 0.1) return 'Con más liquidado por delante o por detrás ganaron parecido: el imán no se nota.';
  return a > b ? 'Con más liquidado por delante ganaron más: el imán ayudó.' : 'Con más liquidado por delante ganaron menos: el imán no ayudó.';
}

// ---------- qué hacer ahora ----------
/**
 * Hasta tres pasos, sacados de los datos: un freno que dejó fuera ganadoras, una lección para el peor mercado de una
 * estrategia y las versiones sin backtest (o una que no se parece al suyo). Cada uno con la parte del detalle que abre
 */
export function nextSteps({ signals, cards }) {
  const out = [];
  const costly = (signals?.groups || []).filter(g => g.kind === 'skipped' && g.done >= 3 && g.sum_r > 0 && g.wins / g.done >= 0.6)
    .sort((a, b) => b.sum_r - a.sum_r)[0];
  if (costly) {
    out.push({ kind: 'brake', title: 'Revisa un freno', tab: 'senales', button: 'Ver las señales',
      text: `«${brakeName(costly)}» detuvo ${costly.n} señales y ${costly.wins} de ${costly.done} habrían ganado (${rWord(costly.sum_r, 1)}).` });
  }
  let worst = null;
  for (const c of cards || []) {
    for (const cell of c.regime) {
      if (cell.n >= 8 && cell.avg <= -0.5 && (!worst || cell.sum_r < worst.cell.sum_r)) worst = { card: c, cell };
    }
  }
  if (worst) {
    out.push({ kind: 'lesson', title: 'Prueba una lección', tab: 'lecciones', button: 'Escribir la lección', strategy: worst.card.key,
      prefill: { text: `${worst.card.name}: no entrar en ${regimeWords(worst.cell.name)}`, strategy: worst.card.central ? worst.card.key : '' },
      text: `${worst.card.name} en ${regimeWords(worst.cell.name)}: ${rWord(worst.cell.avg)} por señal en ${worst.cell.n}.` });
  }
  const live = (cards || []).filter(c => c.backtest);
  const below = live.find(c => String(c.backtest.state).startsWith('por debajo'));
  const without = live.filter(c => !c.backtest.has).length;
  if (below) {
    out.push({ kind: 'backtest', title: 'Una no se parece a su backtest', tab: 'backtest', button: 'Ver vivo contra backtest',
      text: `${below.name} en vivo sale por debajo del 5 % peor de su backtest.` });
  } else if (without) {
    out.push({ kind: 'backtest', title: 'Dale un backtest', tab: 'backtest', button: 'Ver vivo contra backtest',
      text: `${without === live.length ? `Ninguna de las ${live.length}` : `${without} de ${live.length}`} estrategias en vivo ${without === live.length ? 'tiene' : 'no tienen'} backtest para saber si el vivo se le parece. Se prueban en App 1 › Backtesting global › «Armar».` });
  }
  if (!out.length) {
    out.push({ kind: 'wait', title: 'Sigue juntando muestra', tab: 'recorrido', button: 'Ver el detalle',
      text: 'Nada se separa todavía con claridad: con más trades y señales, el informe dirá qué cambiar.' });
  }
  return out.slice(0, 3);
}

export const pctText = pctWord;
export const numText = num1;
