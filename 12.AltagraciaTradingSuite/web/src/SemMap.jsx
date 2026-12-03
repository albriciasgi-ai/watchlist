// El mapa de los Semáforos (29/11/2026, pedido del usuario: el mapa de calor de la Watchlist, pero con qué tan lista
// está cada estrategia para dar señal). Un cuadro por moneda (o por estrategia y moneda), «como un semáforo real donde
// el rojo lo reemplaza el blanco»: verde con señal, a punto o con una señal en sus últimas 10 velas; fucsia (hasta el
// 01/12, amarillo) a medio camino; blanco quieta. Al lado, el detalle del cuadro elegido: cada capa, lo que saldría si diera señal ya («Si se
// da»), su ticket y sus acciones.
// Desde el 01/12 (pedido del usuario: la línea de 24 h de la moneda se veía igual en todas sus estrategias y no se
// podía usar), cada cuadro lleva la tira de SU estrategia: sus últimas velas en su marco, una fila por capa, con la vela
// de ahora enmarcada y lo que decía cada capa al pasar el mouse. El detalle trae las velas de su marco con la franja de
// su zona, sus señales y las líneas de «Si se da»; un clic en ellas abre su gráfico. Los cuadros tienen un tamaño
// máximo: con pocas estrategias no llenan el mapa.
// Los colores son variables --sem-* (uxTheme.js, del estilo elegido); las cuentas, de semMap.js; la tira, del estado
// del servidor (`trail`), y las velas del detalle, de /api/central/candles (las que ya guarda el vigilante).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getJson } from './api.js';
import { RowMenu, Triangle } from './CentralParts.jsx';
import { sideText, ticketText } from './central.js';
import { howText, signalAction } from './centralBoard.js';
import {
  SEM_LEGEND, candleTip, detailChart, semHint, semLabel, semMarks, semTrail, sideArrow, ticketAllows, tileTitle, trailCols, trailTip,
} from './semMap.js';
import { accountInfo, clockText } from './ux.js';
import { bookAccount } from './botBook.js';
import { priceShort, tileLayout } from './watchMap.js';
import { rWord } from './journalInsights.js';

const GAP = 6;
const TILE_PAD_X = 8;
const TILE_CHROME = 12 + 17 + 14 + 14 + 8;   // relleno, cabecera, nombre, pie y separaciones: lo que queda es la tira
const GRID_PAD = 4;                           // el relleno de la cuadrícula (para que el borde del elegido se vea entero)
const TILE_MAX_W = 330;                       // el tamaño máximo de un cuadro (01/12)
const TILE_MAX_H = 200;
const LABEL_W = 13;                           // la columna de las letras de la tira (C, Z, 1, 2…)
const MARK_H = 10;                            // la fila de las señales, arriba de la tira
const FOOT_H = 13;                            // «30 velas de 5m · ahora ↑»
const OPACITY = [0.1, 0.36, 0.84];            // celda vacía, a medias y llena, sobre el color del texto del cuadro
const CHART_W = 326;
const CHART_H = 132;
const CANDLES = 40;
const PLAN_NAMES = { stop: 'stop', entry: 'entrada', target: 'objetivo' };
const short = (symbol) => String(symbol || '').replace(/USDT$/, '');
const signalTri = (cx, side) => (side > 0 ? `${cx - 3.5},9 ${cx + 3.5},9 ${cx},2.5` : `${cx - 3.5},1.5 ${cx + 3.5},1.5 ${cx},8`);

/**
 * La tira de un cuadro: sus últimas velas, una fila por capa (C, Z y 1, 2…), en el color del texto del cuadro: llena si
 * se cumple, clara a medias y casi vacía si no. Arriba, ▲ o ▼ donde dio señal; la vela de ahora va enmarcada. Al pasar el
 * mouse se marca la columna y onTip recibe lo que decía cada capa en esa vela (null al salir).
 */
function Trail({ row, w, h, onTip }) {
  const [hover, setHover] = useState(null);
  const trail = useMemo(() => semTrail(row, trailCols(w, LABEL_W)), [row, w]);
  if (!trail) {
    return <span className="sem-tile-wait" style={{ height: h }}>{row?.ready ? 'su tira llega con la próxima vuelta' : 'esperando la primera revisión'}</span>;
  }
  const n = trail.n;
  const rows = Math.max(1, trail.rows.length);
  const pitch = Math.max(4, Math.floor((w - LABEL_W) / n));
  const cw = pitch - 1;
  const ch = Math.max(4, Math.min(11, Math.floor((h - MARK_H - FOOT_H) / rows) - 2));
  const gridH = rows * (ch + 2);
  const width = LABEL_W + n * pitch;
  const height = MARK_H + gridH;
  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const i = Math.floor((event.clientX - box.left - LABEL_W) / pitch);
    if (i < 0 || i >= n) {
      setHover(null);
      onTip?.(null);
      return;
    }
    setHover(i);
    onTip?.({ x: event.clientX, y: event.clientY, lines: trailTip(trail.snaps[i], trail.times[i]) });
  };
  const leave = () => {
    setHover(null);
    onTip?.(null);
  };
  return (
    <span className="sem-trail" style={{ height: h }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} onMouseMove={move} onMouseLeave={leave} role="img"
        aria-label={`Sus últimas ${n} velas de ${row.tf}, capa por capa`}>
        {hover !== null && <rect x={LABEL_W + hover * pitch - 1} y={0} width={cw + 2} height={height} rx="1.5" fill="currentColor" fillOpacity="0.14" />}
        {trail.signals.map((side, i) => (side ? <polygon key={`s${i}`} fill="currentColor" points={signalTri(LABEL_W + i * pitch + cw / 2, side)} /> : null))}
        {trail.rows.map((layer, r) => {
          const y = MARK_H + r * (ch + 2);
          return (
            <g key={layer.key}>
              <text x={0} y={y + ch - 1} fontSize={Math.min(10, ch + 1)} fontWeight="700" fill="currentColor">{layer.label}</text>
              {layer.cells.map((v, i) => (
                <rect key={i} x={LABEL_W + i * pitch} y={y} width={cw} height={ch} rx="1.2" fill="currentColor" fillOpacity={OPACITY[v] ?? OPACITY[0]} />
              ))}
            </g>
          );
        })}
        <rect x={LABEL_W + (n - 1) * pitch - 1} y={MARK_H - 1} width={cw + 2} height={gridH} rx="1.5" fill="none" stroke="currentColor" strokeOpacity="0.62" />
      </svg>
      <span className="sem-trail-foot" style={{ width }}><span>{n} velas de {row.tf}</span><span>ahora ↑</span></span>
    </span>
  );
}

const Tile = React.memo(function Tile({ tile, w, h, selected, onSelect, onOpen, onTip }) {
  const item = tile.best;
  const r = item.row;
  return (
    <button type="button" className={`sem-tile ${item.stage} ${selected ? 'on' : ''}`} onClick={() => onSelect(item.key)} onDoubleClick={() => onOpen(item)}>
      <span className="sem-tile-head" title={tileTitle(item, howText(r))}>
        <b className="ux-ellipsis">{short(r.symbol)}</b>
        {tile.more > 0 && <span className="sem-more" title={tile.more === 1 ? 'Otra estrategia armada en esta moneda' : `${tile.more} estrategias más armadas en esta moneda`}>+{tile.more}</span>}
        <span className="ux-grow" />
        <span className="sem-badge">{semLabel(item)}</span>
      </span>
      <span className="sem-tile-name">
        <span className="ux-ellipsis">{sideArrow(r.side)} {r.name} · v{r.v}</span>
        <span className="ux-grow" />
        <span className="sem-tf">{r.tf}</span>
      </span>
      <Trail row={r} w={w} h={h} onTip={onTip} />
      <span className="sem-tile-foot">
        <span className="ux-ellipsis sem-hint">{semHint(item)}</span>
      </span>
    </button>
  );
});

/**
 * El mapa: los cuadros de lo armado, lo más listo primero, con los próximos cierres arriba y la leyenda abajo.
 * tiles: de semTiles; by: 'moneda' | 'estrategia'
 */
export default function SemMap({ tiles, counts, closes, by, onBy, selected, onSelect, onOpen, empty = null }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tip, setTip] = useState(null);
  const gridRef = useRef(null);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setSize(s => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: Math.floor(r.width), h: Math.floor(r.height) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onTip = useCallback((next) => setTip(next), []);
  const layout = tileLayout(tiles.length, size.w - GRID_PAD, size.h - GRID_PAD, { gap: GAP, minW: 170, minH: 132, aspect: 1.6, maxW: TILE_MAX_W, maxH: TILE_MAX_H });
  const lineW = Math.max(0, layout.tileW - 2 * TILE_PAD_X);
  const lineH = Math.max(0, layout.tileH - TILE_CHROME);
  const selectedTile = selected ? tiles.find(t => t.items.some(i => i.key === selected))?.key : null;

  return (
    <section className="ux-card sem-map" aria-label="Mapa de los semáforos">
      <div className="sem-map-head">
        <h2 className="ux-h2">Qué tan lista está cada {by === 'estrategia' ? 'estrategia' : 'moneda'}</h2>
        <span className="ux-small ux-muted">lo más cerca de una señal primero</span>
        <span className="ux-grow" />
        <span className="sem-counts" aria-label="Cuántos cuadros de cada color">
          <span title="Con señal, a punto o con una señal en sus últimas 10 velas"><i className="sem-swatch signal" />{counts.green} en verde</span>
          <span title="A medio camino: con su contexto, cerca de su zona, en ella o con pasos del gatillo"><i className="sem-swatch zone" />{counts.middle} en fucsia</span>
          <span title="Quietas: lejos de su zona, sin su contexto o sin datos"><i className="sem-swatch far" />{counts.white} en blanco</span>
        </span>
        <select className="ux-input ux-select-sm" value={by} onChange={e => onBy(e.target.value)} aria-label="Un cuadro por">
          <option value="moneda">Un cuadro por moneda</option>
          <option value="estrategia">Uno por estrategia y moneda</option>
        </select>
      </div>
      {closes.length > 0 && (
        <div className="sem-map-sub ux-small ux-muted">
          <span>Próximos cierres:</span>
          {closes.map(c => (
            <span key={c.tf}><b className="ux-strong">{c.tf}</b> a las {clockText(c.at)} · en {c.inMin} min · {c.pairs === 1 ? '1 por mirar' : `${c.pairs} por mirar`}</span>
          ))}
          <span>· una señal solo llega al cerrar una vela</span>
        </div>
      )}
      <div className="sem-map-grid" ref={gridRef}>
        {!tiles.length ? empty : layout.tileW > 0 && (
          <div className="sem-tiles" style={{ gridTemplateColumns: `repeat(${layout.cols}, ${layout.tileW}px)`, gridAutoRows: `${layout.tileH}px`, gap: GAP }}>
            {tiles.map(tile => (
              <Tile key={tile.key} tile={tile} w={lineW} h={lineH} selected={selectedTile === tile.key} onSelect={onSelect} onOpen={onOpen} onTip={onTip} />
            ))}
          </div>
        )}
      </div>
      <div className="sem-legend">
        <span className="sem-scale" aria-label="Los colores, de quieta a señal">
          {SEM_LEGEND.map(([stage, text]) => <span key={stage} className={`sem-chip ${stage}`}>{text}</span>)}
        </span>
        <span className="ux-small ux-muted sem-legend-lights"
          title="La tira de cada cuadro: sus últimas velas en su marco, una fila por capa de la estrategia (C el contexto, Z la zona y 1, 2… los pasos del gatillo). La vela de ahora va enmarcada a la derecha; al pasar el mouse dice cada capa en esa vela">
          La tira: C contexto · Z zona · 1, 2 pasos: <i className="sem-cell on" />sí <i className="sem-cell near" />a medias <i className="sem-cell off" />no · ▲▼ señal
        </span>
        <span className="ux-grow" />
        <span className="ux-small ux-muted">Clic: al lado · doble clic: su gráfico</span>
      </div>
      {tip && (
        <div className="sem-tip" role="tooltip" style={{ left: Math.max(4, Math.min(tip.x + 14, window.innerWidth - 268)), top: Math.min(tip.y + 18, window.innerHeight - 140) }}>
          {tip.lines.map((line, i) => <span key={i} className={i ? '' : 'sem-tip-head'}>{line}</span>)}
        </div>
      )}
    </section>
  );
}

/** Lo que se hizo con una señal: la pastilla y su texto */
function SignalDone({ recent }) {
  const action = signalAction(recent.signal);
  return (
    <div className="sem-plan"><b>{recent.ago === 0 ? 'Señal de esta vela' : `Señal hace ${recent.ago === 1 ? '1 vela' : `${recent.ago} velas`}`}:</b>{' '}
      <span className="sem-done">{action.pill.toLowerCase()}</span> · {action.text}{action.phone ? ' · avisó al celular' : ''}</div>
  );
}

/** Las velas de su marco para el detalle: las pide al elegir el cuadro y otra vez en cada vela que cierra (`t`) */
function useCandles(symbol, tf, t) {
  const key = `${symbol}|${tf}`;
  const [state, setState] = useState({ key: null, candles: null, error: null });
  useEffect(() => {
    if (!symbol || !tf) return undefined;
    let alive = true;
    getJson(`/api/central/candles/${encodeURIComponent(symbol)}?tf=${encodeURIComponent(tf)}&n=${CANDLES}`)
      .then(d => { if (alive) setState({ key, candles: d.candles || [], error: null }); })
      .catch(problem => { if (alive) setState(s => ({ key, candles: s.key === key ? s.candles : null, error: problem.message || 'sin velas' })); });
    return () => { alive = false; };
  }, [key, symbol, tf, t]);
  return state.key === key ? state : { key, candles: null, error: null };
}

/**
 * Las velas de su marco en el detalle: la franja de su zona más cercana, sus señales de la tira y las líneas de «Si se
 * da» con sus precios. Al pasar el mouse, la hora, el cierre y lo que decía cada capa en esa vela; un clic abre su gráfico.
 */
function DetailChart({ row, order, onOpen }) {
  const { candles, error } = useCandles(row.symbol, row.tf, row.t);
  const [hover, setHover] = useState(null);
  const chart = useMemo(() => detailChart(candles, row, order, CHART_W, CHART_H), [candles, row, order]);
  if (!chart) {
    return <div className="sem-detail-curve wait ux-small ux-muted">{error ? 'Bybit no dio sus velas' : `leyendo sus velas de ${row.tf}…`}</div>;
  }
  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const i = Math.floor((event.clientX - box.left) / chart.step);
    setHover(i >= 0 && i < chart.bars.length ? i : null);
  };
  const bar = hover !== null ? chart.bars[hover] : null;
  const tip = bar ? candleTip(chart, hover) : null;
  return (
    <button type="button" className="sem-chart" onClick={onOpen} onMouseMove={move} onMouseLeave={() => setHover(null)}
      aria-label={`Ver su gráfico: ${row.symbol} en ${row.tf}, con la cocina en esta estrategia`}>
      <svg width={CHART_W} height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`} aria-hidden="true">
        {chart.zone && (
          <>
            <rect className="sem-chart-zone" x="0" y={chart.zone.top} width={chart.plotW} height={Math.max(1.5, chart.zone.bottom - chart.zone.top)} />
            <text className="sem-chart-label" x="4" y={chart.zone.top + 10}>su zona</text>
          </>
        )}
        {chart.zoneEdge && (
          <text className="sem-chart-label" x="4" y={chart.zoneEdge === 'up' ? 11 : CHART_H - 4}>{chart.zoneEdge === 'up' ? '▲' : '▼'} su zona, fuera de la vista</text>
        )}
        {chart.bars.map(b => (
          <g key={b.t} className={b.up ? 'sem-up' : 'sem-down'}>
            <line x1={b.cx} x2={b.cx} y1={b.yHigh} y2={b.yLow} />
            <rect x={b.x} y={b.top} width={b.w} height={Math.max(1, b.bottom - b.top)} />
          </g>
        ))}
        {chart.marks.map((m, i) => (
          <polygon key={i} className={m.up ? 'sem-up' : 'sem-down'}
            points={m.up ? `${m.x - 4},${m.y + 6} ${m.x + 4},${m.y + 6} ${m.x},${m.y}` : `${m.x - 4},${m.y - 6} ${m.x + 4},${m.y - 6} ${m.x},${m.y}`} />
        ))}
        {chart.lines.map(line => (
          <g key={line.kind} className={`sem-plan-line ${line.kind}`}>
            <line x1={chart.plotW + 2} x2={CHART_W} y1={line.y} y2={line.y} />
            <text x={CHART_W - 3} y={line.y - 3} textAnchor="end">{PLAN_NAMES[line.kind]} {priceShort(line.price)}</text>
          </g>
        ))}
        {bar && <line className="sem-cross" x1={bar.cx} x2={bar.cx} y1="0" y2={CHART_H} />}
      </svg>
      {tip && (
        <span className="sem-chart-tip" style={bar.cx > chart.plotW / 2 ? { right: CHART_W - bar.cx + 8 } : { left: bar.cx + 8 }}>
          {tip.map((line, i) => <span key={i} className={i ? '' : 'sem-tip-head'}>{line}</span>)}
        </span>
      )}
    </button>
  );
}

/** El régimen de 4h de ahora en la moneda, desde el lado de la estrategia, y cómo le fue a la estrategia ahí (03/12) */
function RegimeNow({ row }) {
  const [got, setGot] = useState(null);
  const side = row.side && row.side < 0 ? -1 : 1;
  useEffect(() => {
    let alive = true;
    setGot(null);
    if (row.market === 'stocks') return undefined;
    getJson(`/api/journal/insights/regime-now/${row.symbol}?side=${side}&name=${encodeURIComponent(`${row.name} v${row.v}`)}`)
      .then(d => { if (alive) setGot(d); }).catch(() => { if (alive) setGot({ regime: null }); });
    return () => { alive = false; };
  }, [row.symbol, side, row.name, row.v, row.market]);
  if (!got || !got.regime) return null;
  const s = got.stats;
  return (
    <span className="ux-small" title="El régimen de 4h de la moneda (tendencia y volatilidad, como el backtesting global), visto desde el lado de la estrategia; y sus señales en vivo de los últimos 90 días en ese régimen, simuladas con su salida">
      4h ahora: <b>{got.regime.toLowerCase()}</b>
      {s ? <> · ahí, {s.n} {s.n === 1 ? 'señal' : 'señales'}, <b className={s.avg_r >= 0 ? 'ux-up' : 'ux-down'}>{rWord(s.avg_r)}</b> por señal</> : ' · sin señales suyas en ese régimen todavía'}
    </span>
  );
}

/**
 * El detalle del cuadro elegido: la estrategia, sus velas con la zona y «Si se da», cada capa con su luz, el ticket y las
 * acciones, y las demás estrategias de esa moneda. plan: { text, order } de «Si se da» (order: lo que da signalPlan).
 * real: el permiso de operar en Real (02/12): sin él, con la cuenta Real activa en el bot, la señal solo avisa
 */
export function SemDetail({ tile, item, ticket, automatic = false, autoOn, real = false, plan, closeIn, onSelect, onClose, actions }) {
  const r = item.row;
  const marks = semMarks(r);
  const others = tile.items.filter(i => i.key !== item.key);
  const sideOk = ticketAllows(ticket, r.side);
  // La automática (02/12): sin ticket en esta moneda, la señal sale sola con la salida de la estrategia. Sin el permiso
  // de Real, con la cuenta Real activa en el bot, ni el ticket ni la automática envían
  const account = accountInfo(bookAccount());
  const held = !autoOn ? ' La semiautomática está apagada: solo avisa.'
    : !real && account.known && account.real ? ' La cuenta activa del bot es Real y Real no está permitido: solo avisa.' : '';
  const ticketLine = !ticket ? (automatic
    ? `Automática: si llega la señal, sale sola con la salida de la estrategia${real ? '' : ' (solo en una cuenta Demo)'}.${held}`
    : 'Sin ticket: si llega la señal, solo avisa.')
    : !sideOk ? `El ticket solo opera ${ticket.sides === 'long' ? 'largos' : 'cortos'}: una señal de ${sideText(r.side)} solo avisa.`
      : ticket.on ? `Ticket listo: ${ticketText(ticket)}.${held}`
        : 'Ticket apagado: si llega la señal, solo avisa.';
  const signalState = r.signal || item.stage === 'fired' ? 'on' : r.near ? 'near' : 'off';
  return (
    <section className="ux-card sem-detail" aria-label="La estrategia elegida">
      <div className={`sem-detail-head ${item.stage}`}>
        <b className="sem-detail-sym">{short(r.symbol)}</b>
        {r.market === 'stocks' && <span className="ux-small ux-muted" title="Una acción: en diferido, 17.5 minutos atrás; su semiautomática va al simulador">acción · diferido</span>}
        <span className="sem-badge">{semLabel(item)}</span>
        <span className="ux-grow" />
        <span className="ux-small" title="Ahí se vuelve a evaluar">{closeIn < 1 ? 'cierra en menos de 1 min' : `cierra en ${closeIn} min`}</span>
        <button type="button" className="sem-x" onClick={onClose} aria-label="Quitar la elegida" title="Quitar la elegida">×</button>
      </div>
      <div className="sem-detail-body">
        <div className="sem-detail-what">
          <b className="ux-ellipsis">{sideArrow(r.side)} {r.name}</b>
          <span className="ux-small ux-muted">versión {r.v} · {r.tf}{r.side ? ` · ${sideText(r.side)}` : ''}</span>
        </div>
        <span className="ux-small">{howText(r)}</span>
        <RegimeNow row={r} />
        {r.ready ? <DetailChart row={r} order={plan?.order || null} onOpen={actions.onView} />
          : <div className="sem-detail-curve wait ux-small ux-muted">sus velas llegan con la primera revisión</div>}
        {r.ready && <span className="ux-small ux-muted">{CANDLES} velas de {r.tf} · la franja es su zona · clic: su gráfico ↗</span>}
        <div className="sem-layers">
          {marks.map(m => (
            <div key={m.key} className="sem-layer">
              <span className={`sem-dot ${m.state}`} aria-hidden="true" />
              <b>{m.name}</b>
              <span className="ux-muted ux-ellipsis" title={m.text}>{m.text}</span>
            </div>
          ))}
          <div className="sem-layer">
            <span className="sem-dot-tri"><Triangle side={r.side || 1} state={signalState} size={13} /></span>
            <b>Señal</b>
            <span className="ux-muted ux-ellipsis">{r.signal ? `en la vela de las ${clockText(r.t)}` : item.stage === 'fired' ? 'reciente' : r.near ? 'a punto: falta el último paso' : 'todavía no'}</span>
          </div>
        </div>
        {item.recent && <SignalDone recent={item.recent} />}
        {item.stage !== 'signal' && plan?.text && <div className="sem-plan"><b>Si se da:</b> {plan.text}</div>}
        <div className="sem-ticket">
          <span className={`ux-dot ${(ticket?.on && sideOk) || (!ticket && automatic) ? 'ux-dot-ok' : ''}`} />
          <span className="ux-small ux-grow">{ticketLine}</span>
          {!ticket ? <button type="button" className="ux-link ux-small" onClick={actions.onTicket}>Poner un ticket…</button>
            : !ticket.on ? <button type="button" className="ux-link ux-small" onClick={actions.onTicketOn}>Encender el ticket…</button>
              : <button type="button" className="ux-link ux-small" onClick={actions.onTicket}>Editar…</button>}
        </div>
        <div className="ux-row ux-gap-6">
          <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" onClick={actions.onView} title="En otra pestaña, con la cocina en esta estrategia y sus indicadores">Ver su gráfico ↗</button>
          <button type="button" className="ux-btn ux-btn-sm" onClick={actions.onChart} title={`${r.symbol} en ${r.tf}, en esta pestaña`}>Abrir en el gráfico</button>
          <span className="ux-grow" />
          <RowMenu items={[
            { label: ticket ? 'Editar el ticket…' : 'Poner un ticket…', text: ticket ? ticketText(ticket)
              : automatic ? 'En esta moneda, el ticket manda sobre la automática' : 'La orden que sale con una señal, si la semiautomática está encendida', onClick: actions.onTicket },
            ticket && (ticket.on ? { label: 'Apagar el ticket', text: 'Queda escrito: sus señales solo avisan', onClick: actions.onTicketOff }
              : { label: 'Encender el ticket…', text: 'Vuelve a quedar listo', onClick: actions.onTicketOn }),
            ticket && { label: 'Quitar el ticket', danger: true, onClick: actions.onTicketDrop },
          ]} />
        </div>
        {others.length > 0 && (
          <div className="sem-others">
            <span className="ux-small ux-muted">También en {short(r.symbol)}:</span>
            {others.map(o => (
              <button key={o.key} type="button" className={`sem-chip ${o.stage}`} onClick={() => onSelect(o.key)}
                title={`${o.row.name} v${o.row.v} · ${o.row.tf}${o.row.side ? ` · ${sideText(o.row.side)}` : ''}: ${howText(o.row)}`}>
                {sideArrow(o.row.side)} {o.row.name} · {o.row.tf} · {semLabel(o)}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
