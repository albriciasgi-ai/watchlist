// El seguimiento del journal en los Informes (03/12/2026, pedido del usuario: «me gustan todas, hazlas completas»):
// lo mejor contra lo peor de cada trade, los stops barridos, el imán de las liquidaciones, el costo de entrar, las señales
// de la central que no se abrieron, lo amontonado, cada estrategia en vivo contra su backtest, qué bloque sobra, el
// régimen de 4h y las lecciones que se prueban solas. Todo lo calcula server/journal_insights.py; aquí se dibuja.
import React, { useEffect, useRef, useState } from 'react';
import { normalizeDoc, stepText, TONES } from '@app1/components/kitchen/kitchenDoc.js';
import { blockText } from '@app1/components/kitchen/kitchenCatalog.js';
import { getJson, postJson } from './api.js';
import { blockRows, sideName } from './journalStrategy.js';
import {
  crowdLanes, excursionWords, fanShape, lessonCurves, lessonWords, pct, regimeCell, rWord, scatterLayout,
} from './journalInsights.js';
import { clockText, shortDate } from './ux.js';
import { Pill, Segmented } from './uxParts.jsx';

export const INSIGHT_TABS = [
  ['recorrido', 'Recorrido'], ['stops', 'Stops'], ['liquidaciones', 'Liquidaciones'], ['entrada', 'Costo de entrar'],
  ['senales', 'Señales sin abrir'], ['amontonado', 'Amontonado'], ['backtest', 'Vivo vs backtest'], ['bloques', 'Bloques'],
  ['regimen', 'Régimen'], ['lecciones', 'Lecciones'],
];
const TAB_KEY = 'suite_journal_insight_tab';

/** Pide una ruta del seguimiento; mientras el servidor diga que le falta calcular (`pending`), vuelve a pedir */
export function useInsight(path, every = 3000, most = 60) {
  const [state, setState] = useState({ data: null, error: null });
  const [tick, setTick] = useState(0);
  const tries = useRef(0);
  useEffect(() => { tries.current = 0; setState({ data: null, error: null }); }, [path]);
  useEffect(() => {
    if (!path) return undefined;
    let alive = true;
    let timer = null;
    getJson(path).then(d => {
      if (!alive) return;
      setState({ data: d, error: null });
      if (d.pending > 0 && tries.current < most) {
        tries.current += 1;
        timer = setTimeout(() => setTick(x => x + 1), every);
      }
    }).catch(e => { if (alive) setState(s => ({ ...s, error: e.message })); });
    return () => { alive = false; clearTimeout(timer); };
  }, [path, tick, every, most]);
  return [state, () => { tries.current = 0; setTick(x => x + 1); }];
}

function Wait({ state, what }) {
  if (state.error && !state.data) return <div className="ux-banner ux-banner-down">No llegó: {state.error}</div>;
  if (!state.data) return <div className="ux-small ux-muted">Calculando {what}…</div>;
  return null;
}

const Pending = ({ n, what = 'trades' }) => (n > 0 ? <span className="ux-small ux-muted">Faltan {n} {what} por calcular: se completa solo.</span> : null);
const Small = ({ n, min = 30 }) => (n < min ? <Pill tone="warn" title={`Con menos de ${min}, lo que se ve puede ser suerte`}>muestra pequeña ({n})</Pill> : null);

/* ---------- 1. lo mejor contra lo peor ---------- */
function Excursions({ days, group }) {
  const [state] = useInsight(`/api/journal/insights/excursions?days=${days}&group=${encodeURIComponent(group)}`);
  const [hover, setHover] = useState(null);
  const wait = Wait({ state, what: 'lo mejor y lo peor de cada trade' });
  if (wait) return wait;
  const d = state.data;
  const L = scatterLayout(d.rows, 460, 280);
  return (
    <div className="ux-col ux-gap-8">
      <div className="ux-row ux-gap-8 ux-wrap"><span className="ux-small ux-muted">{d.summary.n} trades cerrados con su recorrido · {d.summary.wins} ganadores</span><Small n={d.summary.n} /><Pending n={d.pending} /></div>
      {L ? (
        <div className="ux-row ux-gap-12 ux-wrap" style={{ alignItems: 'flex-start' }}>
          <svg width={L.width} height={L.height} role="img" aria-label="Cada trade: lo peor en contra (abajo) y lo mejor a favor (arriba)">
            <line x1={L.x0} x2={L.x0} y1={0} y2={L.height} stroke="var(--ux-control)" />
            <line x1={0} x2={L.width} y1={L.y0} y2={L.y0} stroke="var(--ux-control)" />
            <line x1={L.xm1} x2={L.xm1} y1={0} y2={L.y0} stroke="var(--ux-down)" strokeDasharray="3 3" opacity="0.6" />
            <line x1={L.xm1} x2={L.x0} y1={L.y1} y2={L.y1} stroke="var(--ux-up)" strokeDasharray="3 3" opacity="0.6" />
            <line x1={L.xm1} x2={L.x0} y1={L.y2} y2={L.y2} stroke="var(--ux-up)" strokeDasharray="3 3" opacity="0.35" />
            <text x={L.xm1 + 3} y={L.height - 6} fontSize="10" fill="var(--ux-muted)">−1R</text>
            <text x={L.x0 + 3} y={L.y1 + 3} fontSize="10" fill="var(--ux-muted)">+1R</text>
            <text x={L.x0 + 3} y={L.y2 + 3} fontSize="10" fill="var(--ux-muted)">+2R</text>
            <text x={4} y={L.height - 6} fontSize="10" fill="var(--ux-muted)">en contra ←</text>
            <text x={L.x0 + 3} y={12} fontSize="10" fill="var(--ux-muted)">↑ a favor</text>
            {L.points.map(p => (
              <circle key={p.trade_id} cx={p.cx} cy={p.cy} r={hover?.trade_id === p.trade_id ? 6 : 4.5} fill={p.won ? 'var(--ux-up)' : 'var(--ux-down)'} fillOpacity="0.75"
                stroke="var(--ux-card)" onMouseEnter={() => setHover(p)} onMouseLeave={() => setHover(null)} />
            ))}
          </svg>
          <div className="ux-col ux-gap-6" style={{ maxWidth: 360 }}>
            {hover ? (
              <div className="ux-well ux-small">
                <b>{hover.symbol}</b> · {hover.side === 'Buy' ? 'largo' : 'corto'} · {hover.group} · {shortDate(hover.opened_at)}<br />
                salió en <b className={hover.r > 0 ? 'ux-up' : 'ux-down'}>{rWord(hover.r)}</b> · lo mejor {rWord(hover.best_r)} · lo peor {rWord(hover.worst_r)}
              </div>
            ) : <span className="ux-small ux-muted">Pasa el mouse sobre un punto. Verde: ganó. Rojo: perdió. Arriba a la izquierda, los que fueron lejos en las dos direcciones.</span>}
            {excursionWords(d.summary).map((w, i) => <span key={i} className="ux-small">• {w}</span>)}
          </div>
        </div>
      ) : <span className="ux-small ux-muted">Sin trades cerrados con su recorrido en este periodo.</span>}
    </div>
  );
}

/* ---------- 2. los stops barridos ---------- */
function Stops({ days, group }) {
  const [state] = useInsight(`/api/journal/insights/stops?days=${days}&group=${encodeURIComponent(group)}`);
  const wait = Wait({ state, what: 'lo que hizo el precio tras cada stop' });
  if (wait) return wait;
  const { rows, summary: s, pending } = state.data;
  const WORD = { objetivo: ['barrido: después fue al objetivo', 'warn'], 'en contra': ['bien cortado: siguió en contra', 'up'], 'de lado': ['de lado', 'muted'] };
  return (
    <div className="ux-col ux-gap-8">
      <span className="ux-small">
        De {s.n} stops (trades que perdieron 0.7 R o más), <b className="ux-warn-text">{s.swept}</b> fueron barridos (en las 12 horas siguientes el precio fue a su objetivo),{' '}
        <b className="ux-up">{s.worked}</b> cortaron bien ({s.far} siguieron 1 R o más en contra) y {s.sideways} quedaron de lado.
        {s.n > 0 && s.swept / s.n >= 0.35 ? ' Más de un tercio barridos: el stop puede estar donde lo busca el mercado.' : ''}
      </span>
      <Pending n={pending} />
      <table className="ux-grid-table">
        <thead><tr><th>Cerró</th><th>Moneda</th><th>Estrategia</th><th className="ux-right">R</th><th>Después</th><th className="ux-right">Más allá del stop</th></tr></thead>
        <tbody>
          {rows.map(x => (
            <tr key={x.trade_id}>
              <td>{shortDate(x.closed_at)}</td><td>{x.symbol} {x.side === 'Buy' ? '▲' : '▼'}</td><td>{x.group}</td>
              <td className="ux-right ux-down">{rWord(x.r)}</td>
              <td>{x.final ? <Pill tone={WORD[x.result]?.[1] || 'muted'}>{WORD[x.result]?.[0] || x.result}</Pill> : <span className="ux-muted">todavía sin 12 h</span>}</td>
              <td className="ux-right">{x.beyond_r === null || x.beyond_r === undefined ? '—' : rWord(-x.beyond_r)}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={6} className="ux-muted">Sin stops en este periodo.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 3. el imán de las liquidaciones ---------- */
function Liquidations({ days, group }) {
  const [state] = useInsight(`/api/journal/insights/liquidations?days=${days}&group=${encodeURIComponent(group)}`);
  const wait = Wait({ state, what: 'las liquidaciones de cada trade' });
  if (wait) return wait;
  const { rows, summary: s, pending } = state.data;
  return (
    <div className="ux-col ux-gap-8">
      <div className="ux-row ux-gap-8 ux-wrap">
        <span className="ux-small">
          Con más liquidado por delante que por detrás (a menos de 3 %, en 30 días): {s.ahead_n} trades, ganaron {pct(s.ahead_wins, s.ahead_n)}.
          Con más por detrás: {s.behind_n}, ganaron {pct(s.behind_wins, s.behind_n)}.
        </span>
        <Small n={s.n} /><Pending n={pending} />
      </div>
      <div className="ux-col ux-gap-4">
        {rows.map(x => {
          const lean = x.lean ?? 0;
          return (
            <div key={x.trade_id} className="ux-group-row" title={`Delante ${x.ahead?.toFixed?.(0)} · detrás ${x.behind?.toFixed?.(0)} (USD)`}>
              <span className="ux-ellipsis" title={`${x.symbol} · ${x.group}`}>{x.symbol.replace(/USDT$/, '')} {x.side === 'Buy' ? '▲' : '▼'} {shortDate(x.opened_at)}</span>
              <div className="ux-group-bar">
                <div className="ux-group-zero" style={{ left: '50%' }} />
                <div className={`ux-group-fill ${lean >= 0 ? 'up' : 'down'}`} style={{ left: `${lean >= 0 ? 50 : 50 + 50 * lean}%`, width: `${Math.max(1, Math.abs(lean) * 50)}%`, opacity: 0.6 }} />
              </div>
              <b className={x.r > 0 ? 'ux-up' : 'ux-down'} style={{ textAlign: 'right' }}>{rWord(x.r, 1)}</b>
            </div>
          );
        })}
        {!rows.length && <span className="ux-small ux-muted">Sin trades con su dato de liquidaciones (empezó el 02/12).</span>}
      </div>
      <span className="ux-small ux-muted">La barra va a la derecha con más liquidado por delante del trade (el «imán»), y a la izquierda con más por detrás. Al lado, cómo salió.</span>
    </div>
  );
}

/* ---------- 4. el costo de entrar ---------- */
function EntryCosts({ days }) {
  const [state] = useInsight(`/api/journal/insights/entry-costs?days=${days}`);
  const wait = Wait({ state, what: 'el costo de cada entrada' });
  if (wait) return wait;
  const { rows, summary: s } = state.data;
  return (
    <div className="ux-col ux-gap-8">
      <span className="ux-small">
        {s.n ? <>En {s.n} órdenes de la central, entrar costó en promedio <b>{rWord(s.avg)}</b> contra el cierre de la vela de la señal
          (positivo: entró a mejor precio). Las que tardaron más de 30 s ({s.slow_n}): {rWord(s.slow_avg)}; las rápidas ({s.fast_n}): {rWord(s.fast_avg)}.</>
          : 'Sin órdenes de la central unidas a su trade en este periodo.'}
      </span>
      {rows.length > 0 && (
        <table className="ux-grid-table">
          <thead><tr><th>Señal</th><th>Moneda</th><th>Estrategia</th><th className="ux-right">Cierre de la vela</th><th className="ux-right">Entrada</th><th className="ux-right">Tardó</th><th className="ux-right">Costo</th></tr></thead>
          <tbody>
            {rows.map(x => (
              <tr key={x.trade_id}>
                <td>{clockText(x.t)}</td><td>{x.symbol} · {x.tf}</td><td>{x.name}</td>
                <td className="ux-right">{x.signal_close}</td><td className="ux-right">{x.entry}</td>
                <td className="ux-right">{x.seconds} s</td>
                <td className={`ux-right ${x.cost_r >= 0 ? 'ux-up' : 'ux-down'}`}>{rWord(x.cost_r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ---------- 5. las señales que no se abrieron ---------- */
function Signals({ days, group }) {
  const [state] = useInsight(`/api/journal/insights/signals?days=${days}&group=${encodeURIComponent(group)}`);
  const [open, setOpen] = useState(null);
  const wait = Wait({ state, what: 'las señales de la central' });
  if (wait) return wait;
  const d = state.data;
  if (!d.available) return <span className="ux-small ux-muted">La central no está en este servidor.</span>;
  return (
    <div className="ux-col ux-gap-8">
      <span className="ux-small ux-muted">
        Cada señal de la central, simulada con la salida de su ticket o de su versión (velas de 5 minutos, 2 días como mucho, el stop gana si toca los dos en la misma vela, con la comisión).
        Así se ve cuánto ganó o perdió cada freno.
      </span>
      <Pending n={d.pending} what="señales" />
      <table className="ux-grid-table">
        <thead><tr><th>Qué pasó con la señal</th><th className="ux-right">Señales</th><th className="ux-right">Cerradas</th><th className="ux-right">Ganaban</th><th className="ux-right">R en total</th></tr></thead>
        <tbody>
          {d.groups.map(g => (
            <tr key={g.label} className={open === g.label ? 'on' : ''}>
              <td><button type="button" className="ux-link" onClick={() => setOpen(open === g.label ? null : g.label)}>{g.label}</button></td>
              <td className="ux-right">{g.n}</td><td className="ux-right">{g.done}</td><td className="ux-right">{pct(g.wins, g.done)}</td>
              <td className={`ux-right ux-strong ${g.sum_r >= 0 ? 'ux-up' : 'ux-down'}`}>{rWord(g.sum_r)}</td>
            </tr>
          ))}
          {!d.groups.length && <tr><td colSpan={5} className="ux-muted">Sin señales en este periodo.</td></tr>}
        </tbody>
      </table>
      {open && (
        <table className="ux-grid-table">
          <thead><tr><th>Señal</th><th>Moneda</th><th>Estrategia</th><th>Resultado</th><th className="ux-right">R</th></tr></thead>
          <tbody>
            {d.signals.filter(x => (x.kind === 'sent' ? 'Enviadas al bot' : x.kind === 'none' ? 'Sin ticket ni automática: solo avisó' : `No abrió: ${x.why}`) === open).slice(0, 200).map(x => (
              <tr key={x.key}>
                <td>{clockText(x.known_at)}</td><td>{x.symbol} · {x.tf} {x.side > 0 ? '▲' : '▼'}</td><td>{x.name} v{x.v}</td>
                <td>{x.result || 'calculando…'}{x.result && !x.final ? ' (sigue)' : ''}</td>
                <td className={`ux-right ${(x.r ?? 0) >= 0 ? 'ux-up' : 'ux-down'}`}>{rWord(x.r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ---------- 6. lo amontonado ---------- */
function Crowding({ days }) {
  const [state] = useInsight(`/api/journal/insights/crowding?days=${Math.min(days, 30)}`);
  const wait = Wait({ state, what: 'las posiciones a la vez' });
  if (wait) return wait;
  const d = state.data;
  const now = Date.now();
  // Los últimos 4 días: un trade viejo que sigue abierto no aplasta lo demás
  const from = Math.max(now - 4 * 86400000, d.spans.length ? Math.min(...d.spans.map(s => s.opened_at)) : now - 86400000);
  const W = 760;
  const L = crowdLanes(d.spans, from, now, W);
  const lanesH = 9;
  const buyH = Math.max(1, L.BuyLanes) * lanesH;
  const sellH = Math.max(1, L.SellLanes) * lanesH;
  const ex = d.exposure;
  return (
    <div className="ux-col ux-gap-8">
      {d.alerts.map((a, i) => <div key={i} className="ux-banner ux-banner-warn">{a}</div>)}
      <span className="ux-small">
        Ahora: {ex.Buy.n} largas ({ex.Buy.linked} muy ligadas a BTC, arriesgan {ex.Buy.risk.toFixed(2)} USDT al stop) y {ex.Sell.n} cortas ({ex.Sell.linked} ligadas, {ex.Sell.risk.toFixed(2)} USDT).
        «Ligada» es una correlación de 0.6 o más con BTC en 1 hora, 14 días: varias ligadas del mismo lado son casi una sola apuesta.
      </span>
      <svg width="100%" viewBox={`0 0 ${W} ${buyH + sellH + 24}`} style={{ maxWidth: W }} role="img" aria-label="Las posiciones en el tiempo: largas arriba, cortas abajo">
        <text x={0} y={9} fontSize="10" fill="var(--ux-muted)">largas</text>
        {L.Buy.map(s => <rect key={s.trade_id} x={s.x} y={12 + s.lane * lanesH} width={s.w} height={lanesH - 2} rx="2"
          fill={s.r === null ? 'var(--ux-accent)' : s.r > 0 ? 'var(--ux-up)' : 'var(--ux-down)'} opacity="0.7"><title>{`${s.symbol} · ${s.group} · ${s.r === null ? 'abierta' : rWord(s.r)}`}</title></rect>)}
        <line x1={0} x2={W} y1={buyH + 14} y2={buyH + 14} stroke="var(--ux-line)" />
        {L.Sell.map(s => <rect key={s.trade_id} x={s.x} y={buyH + 18 + s.lane * lanesH} width={s.w} height={lanesH - 2} rx="2"
          fill={s.r === null ? 'var(--ux-accent)' : s.r > 0 ? 'var(--ux-up)' : 'var(--ux-down)'} opacity="0.7"><title>{`${s.symbol} · ${s.group} · ${s.r === null ? 'abierta' : rWord(s.r)}`}</title></rect>)}
        <text x={0} y={buyH + sellH + 22} fontSize="10" fill="var(--ux-muted)">cortas · desde {shortDate(from)}</text>
      </svg>
      {d.clusters.length > 0 ? (
        <table className="ux-grid-table">
          <thead><tr><th>Racimo</th><th>Lado</th><th className="ux-right">Posiciones</th><th>Monedas</th><th className="ux-right">Perdieron</th><th className="ux-right">P&L</th></tr></thead>
          <tbody>
            {d.clusters.map((c, i) => (
              <tr key={i}><td>{shortDate(c.from)}</td><td>{c.side === 'Buy' ? 'largas' : 'cortas'}</td><td className="ux-right">{c.n}</td>
                <td className="ux-ellipsis">{c.symbols.map(x => x.replace(/USDT$/, '')).join(', ')}</td><td className="ux-right">{c.losers}</td>
                <td className={`ux-right ${c.pnl >= 0 ? 'ux-up' : 'ux-down'}`}>{c.pnl.toFixed(2)}</td></tr>
            ))}
          </tbody>
        </table>
      ) : <span className="ux-small ux-muted">Sin racimos de 3 o más posiciones del mismo lado a la vez.</span>}
    </div>
  );
}

/* ---------- 7. vivo contra backtest ---------- */
function Backtest({ days }) {
  const [state] = useInsight(`/api/journal/insights/backtest?days=${days}`);
  const wait = Wait({ state, what: 'cada estrategia contra su backtest' });
  if (wait) return wait;
  const { strategies, pending } = state.data;
  return (
    <div className="ux-col ux-gap-10">
      <span className="ux-small ux-muted">
        Las señales en vivo de cada estrategia (simuladas con su salida, para no depender de los frenos) contra 2,000 caminos sacados de los trades de su backtesting global.
        Si la curva sale por debajo de la franja (el 5 % peor), la estrategia en vivo no se parece a su backtest.
      </span>
      <Pending n={pending} what="señales" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 10 }}>
        {strategies.map(s => {
          const F = fanShape(s.band, s.live_cum, 320, 110);
          const tone = s.state.startsWith('por debajo') ? 'down' : s.state.startsWith('por encima') ? 'up' : s.state === 'sin backtest' ? 'muted' : 'accent';
          return (
            <div key={`${s.strategy}${s.v}`} className="ux-well ux-col ux-gap-4">
              <div className="ux-row ux-gap-6"><b className="ux-ellipsis">{s.name} v{s.v}</b><span className="ux-grow" /><Pill tone={tone}>{s.state}</Pill></div>
              {F && (
                <svg width="100%" viewBox={`0 0 ${F.width} ${F.height}`} style={{ height: F.height }} role="img" aria-label="Curva en vivo sobre la franja del backtest">
                  <line x1={0} x2={F.width} y1={F.zero} y2={F.zero} stroke="var(--ux-control)" strokeDasharray="3 3" />
                  {F.area && <path d={F.area} fill="var(--ux-accent)" opacity="0.14" />}
                  {F.median && <path d={F.median} fill="none" stroke="var(--ux-accent)" strokeDasharray="4 3" strokeWidth="1" />}
                  <path d={F.live} fill="none" stroke={s.live_cum.at(-1) >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="2" />
                </svg>
              )}
              <span className="ux-small">
                En vivo: {s.live_n} señales, {rWord(s.live_avg)} por señal ({rWord(s.live_cum.at(-1))} en total){s.percentile !== null && s.percentile !== undefined ? `, en el percentil ${s.percentile}` : ''}.
                {' '}{s.backtest_n ? `Backtest: ${s.backtest_n} trades, ${rWord(s.backtest_avg)} por trade (fases ${s.backtest_phases.join(', ') || '—'}).` : 'Esta versión no tiene corridas en el backtesting global: «Probar» en «Armar».'}
                {s.real_n ? ` Trades reales: ${s.real_n}, ${rWord(s.real_avg)}.` : ''}
              </span>
              {s.small && <span className="ux-small ux-warn-text">Menos de 20 señales cerradas: todavía no dice mucho.</span>}
            </div>
          );
        })}
      </div>
      {!strategies.length && <span className="ux-small ux-muted">Sin señales cerradas de la central en este periodo.</span>}
    </div>
  );
}

/* ---------- 8. qué bloque sobra ---------- */
const KIT = { TONES, normalizeDoc, stepText, blockText };

/** El nombre de cada bloque de una versión (su uid → «Contexto: …» o «Paso N: …»), con el catálogo de la cocina */
export function blockNames(doc) {
  if (!doc) return {};
  try {
    const norm = normalizeDoc(doc);
    return Object.fromEntries(blockRows(null, norm, sideName(doc.side === 'short' ? -1 : 1), KIT).map(r => [r.uid, `${r.where}: ${r.text}`]));
  } catch {
    return {};
  }
}

function Blocks({ days, group }) {
  const [state] = useInsight(`/api/journal/insights/blocks?days=${days}&group=${encodeURIComponent(group)}`);
  const wait = Wait({ state, what: 'los bloques de cada estrategia' });
  if (wait) return wait;
  const { strategies, pending } = state.data;
  return (
    <div className="ux-col ux-gap-10">
      <span className="ux-small ux-muted">
        En cada señal cerrada, cada bloque se cumplió en la vela de la señal o la anterior («reciente») o antes («viejo»). Si un bloque gana igual reciente que viejo, no está decidiendo la entrada: puede sobrar.
      </span>
      <Pending n={pending} what="señales" />
      {strategies.map(s => { const names = blockNames(s.doc); return (
        <div key={`${s.strategy}${s.v}`} className="ux-col ux-gap-4">
          <div className="ux-row ux-gap-6"><b>{s.name} v{s.v}</b><span className="ux-small ux-muted">{s.n} señales cerradas</span>{s.small && <Small n={s.n} />}</div>
          <table className="ux-grid-table">
            <thead><tr><th>Bloque</th><th className="ux-right">Reciente</th><th className="ux-right">Gana</th><th className="ux-right">Viejo</th><th className="ux-right">Gana</th><th className="ux-right">Diferencia</th></tr></thead>
            <tbody>
              {s.blocks.map(b => (
                <tr key={b.uid}>
                  <td className="ux-ellipsis" style={{ maxWidth: 420 }} title={names[b.uid] || b.label}>{names[b.uid] || b.label}</td>
                  <td className="ux-right">{b.fresh_n}</td><td className="ux-right">{pct(b.fresh_w, b.fresh_n)}</td>
                  <td className="ux-right">{b.stale_n}</td><td className="ux-right">{pct(b.stale_w, b.stale_n)}</td>
                  <td className={`ux-right ${b.diff === null ? 'ux-muted' : Math.abs(b.diff) < 0.05 ? 'ux-warn-text' : b.diff > 0 ? 'ux-up' : 'ux-down'}`}>
                    {b.diff === null ? '—' : `${b.diff > 0 ? '+' : ''}${Math.round(b.diff * 100)} pts`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ); })}
      {!strategies.length && <span className="ux-small ux-muted">Sin señales con su lectura (se anota desde el 02/12).</span>}
    </div>
  );
}

/* ---------- 9. el régimen de 4h ---------- */
function Regime({ days }) {
  const [state] = useInsight(`/api/journal/insights/regime?days=${days}`);
  const wait = Wait({ state, what: 'el régimen de cada señal' });
  if (wait) return wait;
  const { regimes, rows, pending } = state.data;
  return (
    <div className="ux-col ux-gap-8">
      <span className="ux-small ux-muted">Cada señal cerrada de la central según el régimen de 4h de su moneda en ese momento, visto desde su lado (la tendencia a favor o en contra del trade). En cada casilla, R por señal y cuántas.</span>
      <Pending n={pending} what="señales" />
      <div style={{ overflowX: 'auto' }}>
        <table className="ux-grid-table">
          <thead><tr><th>Estrategia</th>{regimes.map(x => <th key={x} className="ux-right" style={{ whiteSpace: 'normal', minWidth: 86 }}>{x}</th>)}</tr></thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.name}>
                <td className="ux-ellipsis">{row.name}</td>
                {regimes.map(x => {
                  const c = row.cells[x];
                  const look = regimeCell(c);
                  return (
                    <td key={x} className="ux-right" style={{ position: 'relative' }} title={c ? `${c.n} señales, ${c.wins} ganaban, ${rWord(c.sum_r)} en total` : 'Sin señales'}>
                      {c && <span style={{ position: 'absolute', inset: 2, borderRadius: 4, background: look.color, opacity: look.alpha }} />}
                      <span style={{ position: 'relative', fontWeight: look.strong ? 600 : 400 }}>{c ? `${look.text} · ${c.n}` : '—'}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={regimes.length + 1} className="ux-muted">Sin señales cerradas en este periodo.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- 10. las lecciones ---------- */
function Lessons({ days, prefill = null }) {
  // La radiografía de cada señal se calcula en segundo plano (unos 10 s cada una, la primera vez): se pregunta cada 10 s
  const [state, again] = useInsight(`/api/journal/lessons/report?days=${days}`, 10000, 180);
  const [groups, setGroups] = useState([]);
  const [form, setForm] = useState({ text: '', group: 'trend', when: 'con', strategy: '' });
  // Desde «Qué hacer ahora» del informe (03/12): la lección ya escrita para esa estrategia, sin crearla
  useEffect(() => {
    if (prefill) setForm(f => ({ ...f, text: prefill.text || f.text, strategy: prefill.strategy || '' }));
  }, [prefill]);
  const [msg, setMsg] = useState(null);
  useEffect(() => { getJson('/api/journal/lessons').then(d => setGroups(d.groups || [])).catch(() => {}); }, []);
  const add = async () => {
    try {
      await postJson('/api/journal/lessons', form);
      setForm(f => ({ ...f, text: '' }));
      setMsg(null);
      again();
    } catch (e) { setMsg(e.message); }
  };
  const change = async (id, body) => {
    try { await postJson(`/api/journal/lessons/${id}`, body); again(); } catch (e) { setMsg(e.message); }
  };
  const wait = Wait({ state, what: 'las lecciones' });
  const WHEN = { con: 'en contra', fav: 'a favor', neu: 'neutral' };
  const STATUS = { prueba: ['a prueba', 'accent'], adoptada: ['adoptada', 'up'], descartada: ['descartada', 'muted'] };
  return (
    <div className="ux-col ux-gap-10">
      <span className="ux-small ux-muted">
        Una lección es una regla que no opera: «no entrar cuando X está en contra». Cada señal cerrada de la central se juzga con su radiografía, y se compara lo real con su sombra, sin las señales que la lección deja pasar. Con 30 señales o más, se decide.
      </span>
      <div className="ux-well ux-row ux-gap-6 ux-wrap">
        <input className="ux-input" style={{ flex: '1 1 220px' }} maxLength={300} placeholder="Ej.: no cortos con la tendencia de 4h en contra"
          value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} aria-label="Texto de la lección" />
        <span className="ux-small">no entrar cuando</span>
        <select className="ux-input ux-select-sm" value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} aria-label="Señal">
          {groups.map(g => <option key={g.key} value={g.key}>{g.name}</option>)}
        </select>
        <span className="ux-small">está</span>
        <select className="ux-input ux-select-sm" value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} aria-label="Cuándo">
          {Object.entries(WHEN).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <input className="ux-input ux-input-sm" style={{ width: 170 }} placeholder="estrategia (vacío: todas)" value={form.strategy.replace(/^central:/, '')}
          onChange={(e) => setForm({ ...form, strategy: e.target.value.trim() ? `central:${e.target.value.trim()}` : '' })} aria-label="Estrategia" />
        <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={form.text.trim().length < 3} onClick={add}>Probar</button>
      </div>
      {msg && <span className="ux-small ux-down">{msg}</span>}
      {wait || (
        <>
          <Pending n={state.data.pending} what="señales (su radiografía, en segundo plano: unos 10 s cada una la primera vez)" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 10 }}>
            {state.data.lessons.map(l => {
              const C = lessonCurves(l.cum_real, l.cum_shadow, 290, 64);
              return (
                <div key={l.id} className="ux-well ux-col ux-gap-4">
                  <div className="ux-row ux-gap-6"><b className="ux-grow">{l.text}</b><Pill tone={STATUS[l.status]?.[1]}>{STATUS[l.status]?.[0]}</Pill></div>
                  <span className="ux-small ux-muted">no entrar con {(l.group_name.charAt(0).toLowerCase() + l.group_name.slice(1))} {WHEN[l.when]} · {l.strategy ? l.strategy.replace(/^central:/, '') : 'todas las estrategias'} · desde {shortDate(l.created_at)}</span>
                  {C && (
                    <svg width="100%" viewBox={`0 0 ${C.width} ${C.height}`} style={{ height: C.height }} role="img" aria-label="Lo real contra la sombra de la lección">
                      <line x1={0} x2={C.width} y1={C.zero} y2={C.zero} stroke="var(--ux-control)" strokeDasharray="3 3" />
                      <path d={C.real} fill="none" stroke="var(--ux-muted)" strokeWidth="1.5" />
                      <path d={C.shadow} fill="none" stroke="var(--ux-accent)" strokeWidth="2" />
                    </svg>
                  )}
                  {C && <span className="ux-small ux-muted">gris: lo real · color: con la lección</span>}
                  <span className="ux-small">{lessonWords(l)}</span>
                  <div className="ux-row ux-gap-8">
                    {l.status !== 'adoptada' && <button type="button" className="ux-link ux-small" onClick={() => change(l.id, { status: 'adoptada' })}>Adoptar</button>}
                    {l.status !== 'descartada' && <button type="button" className="ux-link ux-small" onClick={() => change(l.id, { status: 'descartada' })}>Descartar</button>}
                    {l.status !== 'prueba' && <button type="button" className="ux-link ux-small" onClick={() => change(l.id, { status: 'prueba' })}>Volver a prueba</button>}
                    <span className="ux-grow" />
                    <button type="button" className="ux-link ux-small ux-down" onClick={() => { if (window.confirm('¿Borrar la lección?')) change(l.id, { delete: true }); }}>Borrar…</button>
                  </div>
                </div>
              );
            })}
          </div>
          {!state.data.lessons.length && <span className="ux-small ux-muted">Sin lecciones todavía. También se crean desde la radiografía de un trade, en una señal en contra.</span>}
        </>
      )}
    </div>
  );
}

const PANELS = {
  recorrido: Excursions, stops: Stops, liquidaciones: Liquidations, entrada: EntryCosts, senales: Signals,
  amontonado: Crowding, backtest: Backtest, bloques: Blocks, regimen: Regime, lecciones: Lessons,
};

/** want (03/12): la parte que pide el informe nuevo ({ tab, prefill, n }); n cambia con cada pedido */
export default function JournalInsights({ days, group = '', want = null }) {
  const [tab, setTab] = useState(() => {
    try { const v = sessionStorage.getItem(TAB_KEY); return PANELS[v] ? v : 'recorrido'; } catch { return 'recorrido'; }
  });
  const choose = (id) => { setTab(id); try { sessionStorage.setItem(TAB_KEY, id); } catch { /* sin guardar */ } };
  useEffect(() => {
    if (want?.tab && PANELS[want.tab]) choose(want.tab);
  }, [want]);
  const Panel = PANELS[tab];
  return (
    <div className="ux-col ux-gap-10">
      <div className="ux-row ux-gap-10 ux-wrap">
        <h2 className="ux-h2">Seguimiento</h2>
        <span className="ux-small ux-muted">qué mejorar, con tus trades y las señales de la central · últimos {days} días{group ? ' · solo la estrategia elegida' : ''}</span>
      </div>
      <div style={{ overflowX: 'auto' }}><Segmented items={INSIGHT_TABS} value={tab} onChange={choose} label="Partes del seguimiento" /></div>
      <Panel days={days} group={group} prefill={tab === 'lecciones' ? want?.prefill || null : null} />
    </div>
  );
}
