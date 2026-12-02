// El mapa de los Semáforos (29/11/2026, pedido del usuario: el mapa de calor de la Watchlist, pero con qué tan lista
// está cada estrategia para dar señal). Un cuadro por moneda (o por estrategia y moneda), «como un semáforo real donde
// el rojo lo reemplaza el blanco»: verde con señal, a punto o con una señal en sus últimas 10 velas; amarillo a medio
// camino; blanco quieta. Dentro, la línea de 24 h de la moneda con la franja de la zona de su estrategia y una luz por capa. Al lado,
// el detalle del cuadro elegido: cada capa, lo que saldría si diera señal ya («Si se da»), su ticket y sus acciones.
// Los colores son variables --sem-* (uxTheme.js, del estilo elegido); las cuentas, de semMap.js; las líneas, de
// /api/watch/map (server/watch_map.py), cada 20 s mientras se ve.
import React, { useEffect, useRef, useState } from 'react';
import { getJson } from './api.js';
import { RowMenu, Triangle } from './CentralParts.jsx';
import { sideText, ticketText } from './central.js';
import { howText, signalAction } from './centralBoard.js';
import {
  SEM_LEGEND, pctShort, semCurve, semHint, semLabel, semMarks, sideArrow, signalMark, ticketAllows, tileTitle,
} from './semMap.js';
import { clockText } from './ux.js';
import { stockCoin, tileLayout } from './watchMap.js';

const REFRESH_MS = 20000;
const PENDING_MS = 4000;
const GAP = 6;
const TILE_PAD_X = 8;
const TILE_CHROME = 12 + 17 + 14 + 14 + 8;   // relleno, cabecera, nombre, pie y separaciones: lo que queda es la línea
const GRID_PAD = 4;                           // el relleno de la cuadrícula (para que el borde del elegido se vea entero)
const short = (symbol) => String(symbol || '').replace(/USDT$/, '');

/** Las líneas de 24 h de las monedas (precio, apertura y cierres cada 30 min), mientras se ve el mapa */
export function useCoinLines(active, symbols) {
  const [coins, setCoins] = useState({});
  const key = [...new Set(symbols || [])].sort().join(',');
  useEffect(() => {
    if (!active || !key) return undefined;
    let alive = true;
    let timer = null;
    // Las acciones (fase 5, 01/12/2026): de /api/stocks/map, en diferido; su línea es la de la sesión
    const all = key.split(',');
    const crypto = all.filter(s => /USDT$/.test(s));
    const stocks = all.filter(s => !/USDT$/.test(s));
    const read = async () => {
      try {
        const d = crypto.length ? await getJson(`/api/watch/map?symbols=${encodeURIComponent(crypto.join(','))}`) : { coins: {} };
        let more = {};
        if (stocks.length) {
          const r = await getJson(`/api/stocks/map?extra=${encodeURIComponent(stocks.join(','))}`).catch(() => ({ rows: [] }));
          more = Object.fromEntries((r.rows || []).filter(row => stocks.includes(row.symbol)).map(row => [row.symbol, stockCoin(row)]));
        }
        if (!alive) return;
        setCoins(prev => ({ ...prev, ...(d.coins || {}), ...more }));
        timer = setTimeout(read, Object.values(d.coins || {}).some(c => c.pending) ? PENDING_MS : REFRESH_MS);
      } catch {
        if (alive) timer = setTimeout(read, REFRESH_MS);
      }
    };
    const start = setTimeout(read, 120);
    return () => { alive = false; clearTimeout(start); clearTimeout(timer); };
  }, [active, key]);
  return coins;
}

/** Una luz por capa: la letra y su círculo, lleno si se cumple, a medias o vacío. Van en el color del texto del cuadro */
function Lights({ marks }) {
  if (!marks.length) return null;
  return (
    <span className="sem-lights">
      {marks.map(m => <span key={m.key} className={`sem-light ${m.state}`} title={`${m.name}: ${m.text}`}>{m.label}<i /></span>)}
    </span>
  );
}

/** La línea de 24 h con la franja de la zona, la marca de la señal y, si la zona queda lejos, hacia dónde está */
function Curve({ curve, w, h }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {curve.band && (
        <>
          <rect x="0" y={curve.band.y} width={w} height={curve.band.h} fill="currentColor" fillOpacity="0.14" />
          <path d={`M0 ${curve.band.y}H${w}M0 ${curve.band.y + curve.band.h}H${w}`} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 2" fill="none" />
        </>
      )}
      <polyline points={curve.line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={curve.lastX} cy={curve.lastY} r="2.2" fill="currentColor" />
      {curve.mark && (
        <polygon fill="currentColor" stroke="none"
          points={curve.mark.up
            ? `${curve.mark.x - 4},${curve.mark.y + 9} ${curve.mark.x + 4},${curve.mark.y + 9} ${curve.mark.x},${curve.mark.y + 3}`
            : `${curve.mark.x - 4},${curve.mark.y - 9} ${curve.mark.x + 4},${curve.mark.y - 9} ${curve.mark.x},${curve.mark.y - 3}`} />
      )}
      {curve.edge && (
        <text x={w - 2} y={curve.edge.up ? 9 : h - 2} textAnchor="end" fontSize="9.5" fill="currentColor" fillOpacity="0.85">
          {curve.edge.up ? '▲' : '▼'} zona a {pctShort(curve.edge.pct)}
        </text>
      )}
    </svg>
  );
}

function Tile({ tile, coin, w, h, selected, onSelect, onOpen }) {
  const item = tile.best;
  const r = item.row;
  const curve = coin && w > 8 && h > 8 ? semCurve(coin, r, w, h, signalMark(item)) : null;
  return (
    <button type="button" className={`sem-tile ${item.stage} ${selected ? 'on' : ''}`} onClick={() => onSelect(item.key)} onDoubleClick={() => onOpen(item)}
      title={tileTitle(item, howText(r))}>
      <span className="sem-tile-head">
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
      {curve ? <Curve curve={curve} w={w} h={h} /> : (
        <span className="sem-tile-wait" style={{ height: h }}>{coin?.error ? 'sin sus velas' : 'leyendo su línea…'}</span>
      )}
      <span className="sem-tile-foot">
        <Lights marks={semMarks(r)} />
        <span className="ux-ellipsis sem-hint">{semHint(item)}</span>
      </span>
    </button>
  );
}

/**
 * El mapa: los cuadros de lo armado, lo más listo primero, con los próximos cierres arriba y la leyenda abajo.
 * tiles: de semTiles; coins: las líneas de 24 h; by: 'moneda' | 'estrategia'
 */
export default function SemMap({ tiles, coins, counts, closes, by, onBy, selected, onSelect, onOpen, empty = null }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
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
  const layout = tileLayout(tiles.length, size.w - GRID_PAD, size.h - GRID_PAD, { gap: GAP, minW: 150, minH: 100, aspect: 1.6 });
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
          <span title="A medio camino: con su contexto, cerca de su zona, en ella o con pasos del gatillo"><i className="sem-swatch zone" />{counts.yellow} en amarillo</span>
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
              <Tile key={tile.key} tile={tile} coin={coins[tile.symbol] || null} w={lineW} h={lineH} selected={selectedTile === tile.key}
                onSelect={onSelect} onOpen={onOpen} />
            ))}
          </div>
        )}
      </div>
      <div className="sem-legend">
        <span className="sem-scale" aria-label="Los colores, de quieta a señal">
          {SEM_LEGEND.map(([stage, text]) => <span key={stage} className={`sem-chip ${stage}`}>{text}</span>)}
        </span>
        <span className="ux-small ux-muted sem-legend-lights" title="Cada capa de la estrategia: C el contexto, Z la zona y 1, 2… los pasos del gatillo. La franja de la línea es su zona">
          C contexto · Z zona · 1, 2 pasos: <span className="sem-light on"><i /></span>sí <span className="sem-light near"><i /></span>a medias
          <span className="sem-light off"><i /></span>no
        </span>
        <span className="ux-grow" />
        <span className="ux-small ux-muted">Clic: al lado · doble clic: su gráfico</span>
      </div>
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

/**
 * El detalle del cuadro elegido: la estrategia, cada capa con su luz, la línea grande con la zona, «Si se da» (o lo que
 * se hizo con su señal), el ticket y las acciones, y las demás estrategias de esa moneda.
 */
export function SemDetail({ tile, item, coin, ticket, autoOn, plan, closeIn, onSelect, onClose, actions }) {
  const r = item.row;
  const marks = semMarks(r);
  const curve = coin ? semCurve(coin, r, 326, 74, signalMark(item), 5) : null;
  const others = tile.items.filter(i => i.key !== item.key);
  const sideOk = ticketAllows(ticket, r.side);
  const ticketLine = !ticket ? 'Sin ticket: si llega la señal, solo avisa.'
    : !sideOk ? `El ticket solo opera ${ticket.sides === 'long' ? 'largos' : 'cortos'}: una señal de ${sideText(r.side)} solo avisa.`
      : ticket.on ? `Ticket listo: ${ticketText(ticket)}.${autoOn ? '' : ' La semiautomática está apagada: solo avisa.'}`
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
        {curve ? (
          <div className={`sem-detail-curve ${item.stage}`}>
            <Curve curve={curve} w={326} h={74} />
          </div>
        ) : <div className="sem-detail-curve wait ux-small ux-muted">{coin?.error ? 'Bybit no dio sus velas' : 'leyendo su línea de 24 h…'}</div>}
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
        {item.stage !== 'signal' && plan && <div className="sem-plan"><b>Si se da:</b> {plan}</div>}
        <div className="sem-ticket">
          <span className={`ux-dot ${ticket?.on && sideOk ? 'ux-dot-ok' : ''}`} />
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
            { label: ticket ? 'Editar el ticket…' : 'Poner un ticket…', text: ticket ? ticketText(ticket) : 'La orden que sale con una señal, si la semiautomática está encendida', onClick: actions.onTicket },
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

