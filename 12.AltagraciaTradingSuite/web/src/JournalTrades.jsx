// La pestaña «Trades» del Journal (29/11/2026, fase 3 del rediseño): la lista agrupada por día, con sus filtros y la
// búsqueda en notas y estrategias, y la ficha del trade a la derecha (antes, el detalle iba debajo de una tabla de 14
// columnas). La ficha trae su recorrido en R, su línea de tiempo con las imágenes, la lectura de la regla, las medidas y
// las notas. «Ver en el gráfico» y el análisis post-trade siguen como antes.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { roleLabel } from '@app1/components/indicators/analysisLevels.js';
import { closeReason } from './journalStats.js';
import { SHEET_DEFAULT, SHEET_KEY, clampSheet, excursion, listGroups, matchesQuery, tradeTimeline } from './journalView.js';
import { MeasuresTable, ReadingTable, TrajectoryChart, levelPrice } from './JournalParts.jsx';
import JournalStrategy from './JournalStrategy.jsx';
import JournalXray from './JournalXray.jsx';
import { tickFor } from './botBook.js';
import { accountInfo, clockText, durationText, fixed, num, priceText, rText, sideSign, signed, tone, weekdayOf } from './ux.js';
import { EmptyState, OriginTag, Pill, SidePill } from './uxParts.jsx';
import { IconExternal, IconImage, IconSearch, IconX } from './uxIcons.jsx';

export const imageUrl = (path) => `/api/screenshots/session/${path}`;
export const IMAGE_NAMES = { decision: 'Decisión', open: 'Apertura', close: 'Cierre', after: '10 velas después', analysis: 'Análisis post-trade' };
const price = (symbol, v) => priceText(v, tickFor(symbol));
const CLOSE_WORDS = { take_profit: 'cerró por TP', stop_loss: 'cerró por SL', Liquidación: 'liquidación', manual: 'cerró a mano' };

/**
 * Cuánto le falta a un trade abierto para tocar su TP y su SL (12/11/2026): lo que debe moverse el precio marca de
 * Bybit, en % del precio. Negativo: ya lo pasó
 */
export function distances(t, position) {
  const mark = num(position?.markPrice);
  if (!(mark > 0)) return null;
  const level = (v) => (num(v) > 0 ? num(v) : null);
  const tp = level(position?.takeProfit) ?? level(t.take_profit);
  const sl = level(position?.stopLoss) ?? level(t.stop_loss);
  const dir = sideSign(t.side) || 1;
  return { mark, tp: tp === null ? null : (dir * (tp - mark) / mark) * 100, sl: sl === null ? null : (dir * (mark - sl) / mark) * 100 };
}

/** El P&L y el R de un trade, con el de Bybit si está abierto */
export function liveOf(t, position) {
  if (t.status !== 'open') return { pnl: num(t.pnl), r: num(t.r), open: false };
  const pnl = num(position?.unrealizedPnl ?? position?.unrealisedPnl);
  const sl = num(t.initial_stop_loss);
  const risk = sl && num(t.entry) && num(t.size) ? Math.abs(t.entry - sl) * t.size : null;
  return { pnl, r: pnl !== null && risk ? pnl / risk : null, open: true, mark: num(position?.markPrice) };
}

/** La barrita de R de una fila: el cero a 13 px y 9 px por R, como en el concepto */
function RBar({ r }) {
  if (r === null || r === undefined) return null;
  const width = Math.min(26, Math.abs(r) * 9);
  return (
    <span className="ux-rbar">
      <span className="ux-rbar-zero" />
      <span className={`ux-rbar-fill ${r >= 0 ? 'up' : 'down'}`} style={r >= 0 ? { left: 13, width } : { left: 13 - Math.min(13, width), width: Math.min(13, width) }} />
    </span>
  );
}

// Trades apartados (04/12/2026): la marca de cada uno en la lista y en la ficha
const MARK_PILL = { excluded: 'FUERA', archived: 'ARCHIVADO' };
const MARK_TITLE = { excluded: 'Excluido: no cuenta en las cifras, los informes ni el seguimiento', archived: 'Archivado: no cuenta en nada y solo sale con el filtro «Archivados»' };
// Trade de prueba (04/12/2026): elegido al enviar la orden, en el panel o en el ticket o la automática de la central
const TEST_TITLE = 'De prueba: se eligió así al enviar la orden. No cuenta en los análisis salvo que lo devuelvas';

function TradeRow({ t, position, selected, picking, picked, now, onRow }) {
  const onClick = () => onRow(t.trade_id);
  const live = liveOf(t, position);
  const at = t.opened_at && !t.pre_existing ? t.opened_at : t.closed_at;
  const images = (t.images || []).length;
  const on = picking ? picked : selected;
  return (
    <div role="row" className={`ux-trow ${on ? 'on' : ''}`} onClick={onClick} tabIndex={0} aria-selected={picking ? picked : undefined}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }} style={t.mark ? { opacity: 0.55 } : undefined} title={(t.test && t.mark !== 'archived' ? TEST_TITLE : MARK_TITLE[t.mark]) || undefined}>
      <span className="ux-muted" title={t.pre_existing ? 'Ya estaba abierta cuando el bot empezó el journal' : ''}>{picking ? (picked ? '☑ ' : '☐ ') : ''}{at ? clockText(at) : 'antes'}</span>
      <b>{t.symbol}</b>
      <span><SidePill side={t.side} /></span>
      <span className="ux-ellipsis">{(t.mark || t.test) && <><Pill tone={t.test && t.mark !== 'archived' ? 'warn' : 'muted'}>{t.mark === 'archived' ? MARK_PILL.archived : t.test ? 'PRUEBA' : MARK_PILL[t.mark]}</Pill>{' '}</>}<OriginTag origin={t.origin} source={t.source} pattern={t.pattern} /></span>
      <span className="ux-ellipsis">
        {price(t.symbol, t.entry)} → {live.open ? <span className="ux-muted">{live.mark ? `ahora ${price(t.symbol, live.mark)}` : position ? '—' : 'sin posición'}</span> : price(t.symbol, t.exit)}
      </span>
      <b className={`ux-right ux-tone-${tone(live.pnl)}`}>
        {live.pnl === null ? '—' : signed(live.pnl)}{live.open && live.pnl !== null ? '*' : ''}{!live.open && t.pnl_estimated ? ' ≈' : ''}
      </b>
      <span className="ux-row ux-gap-4">
        {live.open && !num(t.stop_loss) && !num(position?.stopLoss) ? <Pill tone="alarm">SIN STOP</Pill>
          : live.r === null ? <span className="ux-faint">sin R</span> : <><RBar r={live.r} /><span className={`ux-small ux-tone-${tone(live.r)}`}>{signed(live.r)}</span></>}
      </span>
      <span className="ux-muted">{live.open ? durationText(((now - (t.opened_at || now)) / 60000)) : durationText(t.duration_min)}</span>
      <span className={`ux-small ${selected ? 'ux-accent-text ux-strong' : 'ux-faint'}`} title={`${images} imagen(es)`}>{images || ''}</span>
    </div>
  );
}

// Al elegir trades (04/12/2026, «muy lento»): una fila o la ficha solo se vuelven a dibujar si cambió lo suyo; antes,
// cada clic redibujaba la lista entera y la ficha abierta (50 a 80 ms con 300 trades)
const TradeRowMemo = React.memo(TradeRow);

const LIST_FILTERS = [['all', 'Todos'], ['open', 'Abiertos'], ['win', 'Ganadores'], ['loss', 'Perdedores']];
// Los apartados (04/12/2026): «Excluidos» y «Archivados» salen solo si hay alguno
const MARK_FILTERS = [['test', 'De prueba'], ['excluded', 'Excluidos'], ['archived', 'Archivados']];

/** La ficha de un trade, a la derecha de la lista */
function TradeSheet({ t, position, measures, reading, catalog, busy, onClose, onShowTrade, onRemoveImage, onSaveNote, onMark, width }) {
  const [tab, setTab] = useState('radiografia');
  const [note, setNote] = useState('');
  useEffect(() => setTab('radiografia'), [t.trade_id]);
  const live = liveOf(t, position);
  const account = accountInfo({ name: t.account, mode: t.mode });
  const gap = live.open ? distances(t, position) : null;
  const images = t.images || [];
  const timeline = useMemo(() => tradeTimeline(t), [t]);
  const ex = excursion(t, measures);
  const tabs = [
    ['radiografia', 'Radiografía'], ['resumen', 'Resumen'], ['imagenes', `Imágenes ${images.length}`], ['estrategia', 'Estrategia'], ['regla', 'Regla del laboratorio'],
    ['medidas', 'Medidas'], ['notas', `Notas ${(t.notes || []).length}`],
  ];
  return (
    <aside className="ux-card ux-sheet" aria-label="Ficha del trade" style={{ width }}>
      <div className="ux-sheet-head">
        <div className="ux-row ux-gap-6">
          <span className="ux-sheet-symbol">{t.symbol}</span><SidePill side={t.side} />
          <OriginTag origin={t.origin} source={t.source} pattern={t.pattern} />
          <span className="ux-grow" />
          {onShowTrade && (t.opened_at || t.closed_at) && (
            <button type="button" className="ux-btn ux-btn-xs" onClick={() => onShowTrade(t)}
              title="El trade en su moneda, desde su apertura y con su caja. Ahí, con «Análisis post-trade», puedes dibujar sobre él y guardar una imagen aquí">
              Ver en el gráfico<IconExternal size={11} />
            </button>
          )}
          <button type="button" className="ux-icon-btn" aria-label="Cerrar la ficha" onClick={onClose}><IconX size={13} /></button>
        </div>
        <div className="ux-row ux-gap-10 ux-wrap">
          <span className={`ux-sheet-pnl ux-tone-${tone(live.pnl)}`}>{live.pnl === null ? '—' : signed(live.pnl)}</span>
          <span className="ux-muted">{live.open ? 'USDT sin realizar' : `USDT neto${t.pnl_estimated ? ' (≈ estimado)' : ''}`}</span>
          {live.r !== null && <Pill tone={live.r >= 0 ? 'up' : 'down'}>{rText(live.r)}</Pill>}
          <span className="ux-muted">
            {live.open ? (position ? `abierto ${durationText((Date.now() - (t.opened_at || Date.now())) / 60000)}` : 'el journal lo tiene abierto, pero Bybit ya no')
              : `${durationText(t.duration_min)} · ${CLOSE_WORDS[closeReason(t)] || 'cerró'}`}
          </span>
        </div>
        <div className="ux-small ux-muted ux-note">
          {t.account || '—'}{account.known ? <> · <b className={account.real ? 'ux-text-real' : 'ux-text-demo'}>{account.label}</b></> : ''} · {t.leverage ?? '—'}x
          {' '}· {t.size} {t.symbol.replace(/USDT$/, '')} · entrada {price(t.symbol, t.entry)}{!live.open ? ` → salida ${price(t.symbol, t.exit)}` : ''}<br />
          SL inicial {t.initial_stop_loss ? price(t.symbol, t.initial_stop_loss) : <span className="ux-down">sin SL</span>} · TP {t.initial_take_profit ? price(t.symbol, t.initial_take_profit) : '—'}
          {(t.stop_loss !== t.initial_stop_loss || t.take_profit !== t.initial_take_profit) ? ` · ahora SL ${t.stop_loss ? price(t.symbol, t.stop_loss) : '—'} · TP ${t.take_profit ? price(t.symbol, t.take_profit) : '—'}` : ''}
          {t.risk ? ` · arriesgaba ${fixed(t.risk)}` : ''}
          {t.mark && onMark && (
            <><br /><b>{t.mark === 'archived' ? 'Archivado' : t.test ? 'De prueba' : 'Excluido'}:</b> no cuenta en las cifras, los informes ni el seguimiento.{' '}
              <button type="button" className="ux-btn ux-btn-xs" disabled={busy} onClick={() => onMark([t.trade_id], '')}>Devolver a los análisis</button></>
          )}
          {!t.mark && t.test && onMark && (
            <><br /><b>De prueba</b>, devuelto a los análisis: cuenta como uno en firme.{' '}
              <button type="button" className="ux-btn ux-btn-xs" disabled={busy} onClick={() => onMark([t.trade_id], 'excluded')}>Sacarlo otra vez</button></>
          )}
          {gap ? <><br />Al TP {gap.tp === null ? 'sin TP' : `${fixed(gap.tp)}%`} · al SL {gap.sl === null ? <span className="ux-down">sin SL</span> : `${fixed(gap.sl)}%`} · precio marca {price(t.symbol, gap.mark)}</> : null}
        </div>
      </div>
      <div className="ux-sheet-tabs" role="tablist" aria-label="Partes de la ficha" style={{ flexWrap: 'wrap' }}>
        {tabs.map(([id, text]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{text}</button>)}
      </div>
      <div className="ux-sheet-body">
        {tab === 'resumen' && (
          <>
            {ex ? (
              <div className="ux-col ux-gap-4">
                <div className="ux-row ux-between ux-small">
                  <span className="ux-strong">Recorrido del trade</span>
                  <span className="ux-muted">
                    {ex.values.out !== null ? <>salió en <b className={`ux-tone-${tone(ex.values.out)}`}>{rText(ex.values.out)}</b> · </> : null}
                    lo máximo a favor <b className="ux-up">{rText(ex.values.best)}</b>
                  </span>
                </div>
                <div className="ux-excursion">
                  <div className="ux-excursion-track" />
                  {ex.worst !== null && <div className="ux-excursion-bad" style={{ left: `${Math.min(ex.worst, ex.zero)}%`, width: `${Math.abs(ex.zero - ex.worst)}%` }} />}
                  {ex.best !== null && <div className="ux-excursion-good" style={{ left: `${ex.zero}%`, width: `${Math.max(0, ex.best - ex.zero)}%` }} />}
                  <div className="ux-excursion-zero" style={{ left: `${ex.zero}%` }} />
                  {ex.exit !== null && <div className="ux-excursion-exit" style={{ left: `${ex.exit}%` }} title="Donde salió" />}
                </div>
                <div className="ux-row ux-between ux-small ux-muted">
                  <span>{rText(ex.lo, 1)}</span><span>en contra {rText(ex.values.worst)}</span><span>{rText(ex.hi, 1)}</span>
                </div>
              </div>
            ) : <div className="ux-small ux-muted">{measures ? 'Sin el recorrido: las medidas no lo trajeron.' : 'Calculando el recorrido (lo máximo a favor y en contra)…'}</div>}
            {measures?.trajectory?.path && <TrajectoryChart trajectory={measures.trajectory} />}
            <div className="ux-col">
              <span className="ux-small ux-strong ux-mb-4">Línea de tiempo</span>
              {timeline.map((item, i) => (
                <div key={`${item.kind}${i}`} className="ux-tl">
                  <span className="ux-tl-time">{clockText(item.at)}</span>
                  <span className="ux-tl-rail"><span className={`ux-tl-dot ${item.kind} ${item.tone || ''}`} />{i < timeline.length - 1 && <span className="ux-tl-line" />}</span>
                  <div className="ux-col ux-grow ux-gap-2">
                    <span className="ux-strong">{item.title}{item.detail ? <span className="ux-normal ux-muted"> · {item.detail}</span> : null}
                      {item.pnl !== undefined && item.pnl !== null ? <> · <b className={`ux-tone-${tone(item.pnl)}`}>{signed(item.pnl)}</b>{item.estimated ? ' ≈' : ''}</> : null}
                    </span>
                    {item.note && <span className="ux-small">«{item.note}»</span>}
                    {item.levels?.length > 0 && (
                      <span className="ux-row ux-gap-4 ux-wrap">
                        {item.levels.map((lv, k) => (
                          <span key={lv.id || k} className="ux-level-chip" title={lv.note || ''}>
                            {String.fromCharCode(9312 + Math.min(k, 19))} {lv.label || lv.kind || 'nivel'}{lv.price && !lv.mark ? ` ${levelPrice(lv.price)}` : ''}
                            {lv.role !== undefined && lv.role !== null ? ` · ${roleLabel(lv.role).toLowerCase()}` : ''}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                  {item.image && (
                    <a href={imageUrl(item.image.image)} target="_blank" rel="noreferrer" className="ux-tl-thumb" title="Abrir a tamaño real">
                      <img src={imageUrl(item.image.image)} alt={IMAGE_NAMES[item.image.kind] || 'imagen'} />
                    </a>
                  )}
                </div>
              ))}
              {!timeline.length && <span className="ux-small ux-muted">Sin hechos anotados.</span>}
            </div>
            {(t.closes || []).length > 1 && (
              <table className="ux-grid-table">
                <thead><tr><th>Cierre</th><th>Cantidad</th><th>Salida</th><th className="ux-right">P&L neto</th></tr></thead>
                <tbody>
                  {t.closes.map(c => (
                    <tr key={c.close_id}><td>{clockText(c.closed_at)}</td><td>{c.qty}</td><td>{price(t.symbol, c.exit)}</td>
                      <td className={`ux-right ux-tone-${tone(c.pnl)}`}>{signed(c.pnl)}{c.estimated ? ' ≈' : ''}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
        {tab === 'imagenes' && (
          images.length ? (
            <div className="ux-gallery">
              {images.map(img => (
                <figure key={`${img.kind}:${img.image}`} className="ux-figure-img">
                  <a href={imageUrl(img.image)} target="_blank" rel="noreferrer" title="Abrir a tamaño real"><img src={imageUrl(img.image)} alt={IMAGE_NAMES[img.kind] || img.kind} /></a>
                  <figcaption>
                    <b>{IMAGE_NAMES[img.kind] || img.kind}</b> · {clockText(img.until || img.at)}{img.frame ? ` · ${img.frame}` : ''}
                    {img.note && <span className="ux-small"> «{img.note}»</span>}
                    {img.kind === 'analysis' && (
                      <button type="button" className="ux-link ux-down" disabled={busy} onClick={() => onRemoveImage(img)} title="No se puede deshacer">Borrar…</button>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : <EmptyState icon={IconImage} compact title="Sin imágenes" text="La pestaña 1 toma las de la decisión, la apertura, el cierre y 10 velas después. Las del análisis post-trade se guardan desde el gráfico." />
        )}
        {tab === 'radiografia' && <JournalXray trade={t} />}
        {tab === 'estrategia' && <JournalStrategy trade={t} />}
        {tab === 'regla' && <ReadingTable data={reading} trade={t} />}
        {tab === 'medidas' && <MeasuresTable data={measures} catalog={catalog} />}
        {tab === 'notas' && (
          <div className="ux-col ux-gap-8">
            {(t.notes || []).map((n, i) => <div key={i} className="ux-well"><span className="ux-small ux-muted">{clockText(n.at)} · {weekdayOf(n.at)}</span><div>{n.text}</div></div>)}
            {!(t.notes || []).length && <span className="ux-small ux-muted">Sin notas todavía.</span>}
            <textarea className="ux-input ux-textarea" maxLength={4000} placeholder="Nota: por qué entraste, qué viste, qué harías distinto…"
              value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="ux-btn ux-btn-primary ux-self-start" disabled={busy || !note.trim()}
              onClick={async () => { if (await onSaveNote(note.trim())) setNote(''); }}>Guardar nota</button>
          </div>
        )}
      </div>
    </aside>
  );
}

const TradeSheetMemo = React.memo(TradeSheet);

export default function JournalTrades({
  trades, live, now, selectedId, onSelect, dayFilter, onClearDay, onShowTrade, measures, readings, catalog, busy, onRemoveImage, onSaveNote, focusScroll,
  onMark = null,
}) {
  const [filter, setFilter] = useState('all');
  // Elegir varios trades para apartarlos (04/12/2026, pedido del usuario: los trades abiertos solo para probar la app)
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [side, setSide] = useState('');
  const [withImages, setWithImages] = useState(false);
  const [noSl, setNoSl] = useState(false);
  const [query, setQuery] = useState('');
  const listRef = useRef(null);
  // Ancho de la ficha, arrastrando su borde
  const boxRef = useRef(null);
  const [boxWidth, setBoxWidth] = useState(0);
  const [wanted, setWanted] = useState(() => { try { return Number(localStorage.getItem(SHEET_KEY)) || SHEET_DEFAULT; } catch { return SHEET_DEFAULT; } });
  const [hot, setHot] = useState(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(() => setBoxWidth(box.clientWidth));
    watch.observe(box);
    setBoxWidth(box.clientWidth);
    return () => watch.disconnect();
  }, []);
  // El ancho de la lista y la ficha: el del contenedor sin su relleno (16 px por lado) ni el espacio entre ellas
  const width = clampSheet(wanted, boxWidth ? boxWidth - 32 - 12 : Infinity);
  const saveWidth = (w) => {
    setWanted(w);
    try { localStorage.setItem(SHEET_KEY, String(Math.round(w))); } catch { /* sin almacenamiento, vale hasta recargar */ }
  };
  const startDrag = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    // Con el puntero capturado, el arrastre sigue aunque el mouse salga de la ventana
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* sin captura, valen los avisos de la ventana */ }
    const startX = event.clientX;
    const startW = width;
    const total = boxWidth ? boxWidth - 32 - 12 : Infinity;
    let last = startW;
    setDragging(true);
    const move = (e) => { last = clampSheet(startW - (e.clientX - startX), total); setWanted(last); };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setDragging(false);
      saveWidth(last);
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const positionOf = (t) => live[`${t.symbol}:${t.side}`];
  // Los archivados solo salen con su filtro; los excluidos, en todos (atenuados y con su marca)
  const counts = useMemo(() => {
    const kept = trades.filter(t => t.mark !== 'archived');
    return {
      all: kept.length,
      open: kept.filter(t => t.status === 'open').length,
      win: kept.filter(t => t.status === 'closed' && (t.pnl || 0) > 0).length,
      loss: kept.filter(t => t.status === 'closed' && (t.pnl || 0) < 0).length,
      excluded: trades.filter(t => t.mark === 'excluded').length,
      test: trades.filter(t => t.test && t.mark !== 'archived').length,
      archived: trades.filter(t => t.mark === 'archived').length,
    };
  }, [trades]);
  const listFilters = [...LIST_FILTERS, ...MARK_FILTERS.filter(([id]) => counts[id] > 0 || filter === id)];
  const shown = trades.filter(t => (filter === 'archived' ? t.mark === 'archived' : filter === 'excluded' ? t.mark === 'excluded'
    : filter === 'test' ? t.test && t.mark !== 'archived'
    : t.mark !== 'archived' && (filter === 'all' || (filter === 'open' ? t.status === 'open'
    : filter === 'win' ? t.status === 'closed' && (t.pnl || 0) > 0 : t.status === 'closed' && (t.pnl || 0) < 0)))
    && (!side || t.side === side) && (!withImages || (t.images || []).length > 0) && (!noSl || !num(t.initial_stop_loss))
    && matchesQuery(t, query));
  const groups = listGroups(shown, now).filter(g => !dayFilter || g.day === dayFilter || (g.kind === 'open' && !dayFilter));
  const selected = trades.find(t => t.trade_id === selectedId) || null;
  // Lo elegido que sigue a la vista (al cambiar un filtro, lo oculto no se aparta sin verlo)
  const visibleIds = groups.flatMap(g => g.trades.map(t => t.trade_id));
  const pickedShown = visibleIds.filter(id => picked.has(id));
  const pickedTrades = pickedShown.length ? (() => { const ids = new Set(pickedShown); return trades.filter(t => ids.has(t.trade_id)); })() : [];
  const togglePick = useCallback((id) => setPicked((s) => { const next = new Set(s); if (next.has(id)) next.delete(id); else next.add(id); return next; }), []);
  // Lo último de cada prop, para que las funciones que reciben las filas y la ficha no cambien en cada dibujo
  const latest = useRef({});
  latest.current = { picking, selectedId, selected, onSelect, onRemoveImage, onSaveNote, onMark, onShowTrade };
  const onRow = useCallback((id) => {
    const l = latest.current;
    if (l.picking) togglePick(id);
    else l.onSelect(id === l.selectedId ? null : id);
  }, [togglePick]);
  const sheetClose = useCallback(() => latest.current.onSelect(null), []);
  const sheetShow = useCallback((t) => latest.current.onShowTrade?.(t), []);
  const sheetRemove = useCallback((img) => latest.current.onRemoveImage(latest.current.selected, img), []);
  const sheetNote = useCallback((text) => latest.current.onSaveNote(latest.current.selected, text), []);
  const sheetMark = useCallback((ids, state) => latest.current.onMark?.(ids, state), []);
  const stopPicking = () => { setPicking(false); setPicked(new Set()); };
  const mark = async (state) => {
    if (!onMark || !pickedShown.length) return;
    if (await onMark(pickedShown, state)) setPicked(new Set());
  };
  // De vuelta del gráfico: la lista baja una vez hasta el trade elegido
  useEffect(() => {
    if (!focusScroll || !selectedId) return;
    const row = listRef.current?.querySelector('.ux-trow.on');
    row?.scrollIntoView({ block: 'center' });
  }, [focusScroll, selectedId, groups.length]);
  return (
    <div className="ux-scroll ux-trades" ref={boxRef}>
      <section className="ux-card ux-trades-list" aria-label="Lista de trades">
        <div className="ux-trades-tools">
          <div className="ux-segmented ux-segmented-sm">
            {listFilters.map(([id, text]) => <button key={id} type="button" className={filter === id ? 'on' : ''} onClick={() => setFilter(id)}>{text} {counts[id]}</button>)}
          </div>
          <select className="ux-input ux-select-sm" value={side} onChange={(e) => setSide(e.target.value)} aria-label="Lado">
            <option value="">Los dos lados</option><option value="Buy">Solo largos</option><option value="Sell">Solo cortos</option>
          </select>
          <button type="button" className={`ux-chip-btn ${withImages ? 'on' : ''}`} onClick={() => setWithImages(v => !v)}>Con imágenes</button>
          <button type="button" className={`ux-chip-btn ${noSl ? 'on' : ''}`} onClick={() => setNoSl(v => !v)}>Sin SL</button>
          <span className="ux-search ux-search-sm"><IconSearch size={12} /><input placeholder="Buscar en notas y estrategias" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar en notas y estrategias" /></span>
          {dayFilter && <button type="button" className="ux-chip-btn on" onClick={onClearDay} title="Ver todos los días">Día {Number(dayFilter.slice(8, 10))}/{dayFilter.slice(5, 7)} ×</button>}
          {onMark && (
            <button type="button" className={`ux-chip-btn ${picking ? 'on' : ''}`} onClick={() => (picking ? stopPicking() : setPicking(true))}
              title="Elegir trades de prueba para sacarlos de los análisis, archivarlos o borrarlos del journal">
              {picking ? 'Terminar de elegir' : 'Seleccionar'}
            </button>
          )}
        </div>
        {picking && (
          <div className="ux-trades-tools" role="toolbar" aria-label="Apartar los trades elegidos">
            <span className="ux-small"><b>{pickedShown.length}</b> elegido{pickedShown.length === 1 ? '' : 's'}</span>
            <button type="button" className="ux-btn ux-btn-xs" onClick={() => setPicked(new Set(visibleIds))} disabled={!visibleIds.length}>Todos los de la lista</button>
            {pickedShown.length > 0 && <button type="button" className="ux-btn ux-btn-xs ux-btn-ghost" onClick={() => setPicked(new Set())}>Ninguno</button>}
            <span className="ux-grow" />
            <button type="button" className="ux-btn ux-btn-xs" disabled={busy || !pickedShown.length || pickedTrades.every(t => t.mark === 'excluded')} onClick={() => mark('excluded')}
              title="Siguen en la lista, atenuados, pero no cuentan en las cifras, el calendario, los informes, la cabina ni los semáforos">Excluir de los análisis</button>
            <button type="button" className="ux-btn ux-btn-xs" disabled={busy || !pickedShown.length || pickedTrades.every(t => t.mark === 'archived')} onClick={() => mark('archived')}
              title="Salen de la lista (se ven con el filtro «Archivados») y no cuentan en nada. Se pueden devolver">Archivar</button>
            <button type="button" className="ux-btn ux-btn-xs" disabled={busy || !pickedTrades.some(t => t.mark)} onClick={() => mark('')}
              title="Los excluidos o archivados vuelven a contar en los análisis">Devolver</button>
            <button type="button" className="ux-btn ux-btn-xs ux-btn-danger" disabled={busy || !pickedShown.length} onClick={() => mark('deleted')}
              title="Salen del journal para siempre. El registro del bot y Bybit no cambian">Borrar…</button>
          </div>
        )}
        <div className="ux-trow ux-trow-head" role="row">
          <span>Hora</span><span>Moneda</span><span>Lado</span><span>Origen</span><span>Entrada → salida</span><span className="ux-right">P&L</span><span>R</span><span>Duración</span><span />
        </div>
        <div className="ux-trades-body" ref={listRef}>
          {groups.map(g => (
            <React.Fragment key={g.key}>
              <div className="ux-tgroup">
                <span className="ux-strong">{g.kind === 'open' ? 'Abiertos ahora' : `${g.words ? `${g.words} · ` : ''}${g.words ? weekdayOf(g.total.at) : `${weekdayOf(g.total.at)[0].toUpperCase()}${weekdayOf(g.total.at).slice(1)}`} ${Number(g.day.slice(8, 10))}`}</span>
                {g.kind === 'open' ? (
                  <span className="ux-muted">{g.trades.length} · <b className={`ux-tone-${tone(g.trades.reduce((s, t) => s + (liveOf(t, positionOf(t)).pnl || 0), 0))}`}>
                    {signed(g.trades.reduce((s, t) => s + (liveOf(t, positionOf(t)).pnl || 0), 0))}</b> sin realizar</span>
                ) : (
                  <span className="ux-muted"><b className={`ux-tone-${tone(g.total.pnl)}`}>{signed(g.total.pnl)}</b> · {g.total.n} trade{g.total.n === 1 ? '' : 's'} · {g.total.wins} gana{g.total.wins === 1 ? '' : 'n'}{g.total.withR ? ` · ${rText(g.total.r)}` : ''}{g.total.apart ? ` · ${g.total.apart} apartado${g.total.apart === 1 ? '' : 's'}, sin contar` : ''}</span>
                )}
              </div>
              {g.trades.map(t => (
                <TradeRowMemo key={t.trade_id} t={t} position={positionOf(t)} now={now} selected={t.trade_id === selectedId}
                  picking={picking} picked={picked.has(t.trade_id)} onRow={onRow} />
              ))}
            </React.Fragment>
          ))}
          {!groups.length && <EmptyState icon={IconSearch} compact title="Ningún trade con estos filtros" text="Cambia el periodo, los filtros o la búsqueda." />}
        </div>
        <div className="ux-small ux-muted ux-trades-foot">
          P&L neto de comisiones, de Bybit · * sin realizar, al precio marca · ≈ cierre armado con las ejecuciones · R sobre el riesgo del SL inicial.
          «Anterior»: ya estaba abierta cuando empezó el journal. «Externa»: no la abrió el bot.
        </div>
      </section>
      <div role="separator" aria-orientation="vertical" aria-label="Ancho de la ficha" title="Arrastra para cambiar el ancho de la ficha · doble clic: el de siempre"
        onPointerDown={startDrag} onDoubleClick={() => saveWidth(SHEET_DEFAULT)}
        onPointerEnter={() => setHot(true)} onPointerLeave={() => setHot(false)}
        style={{ flex: '0 0 8px', margin: '0 -10px', cursor: 'col-resize', display: 'flex', justifyContent: 'center', touchAction: 'none', zIndex: 1 }}>
        <span style={{ width: 2, borderRadius: 1, background: dragging || hot ? 'var(--ux-accent)' : 'transparent' }} />
      </div>
      {selected ? (
        <TradeSheetMemo t={selected} position={positionOf(selected)} measures={measures[selected.trade_id]} reading={readings[selected.trade_id]} catalog={catalog}
          busy={busy} onClose={sheetClose} onShowTrade={onShowTrade ? sheetShow : null} onRemoveImage={sheetRemove} onSaveNote={sheetNote}
          onMark={onMark ? sheetMark : null} width={width} />
      ) : (
        <aside className="ux-card ux-sheet ux-sheet-empty" style={{ width }}>
          <EmptyState icon={IconImage} title="Elige un trade" text="Su ficha sale aquí, empezando por su radiografía: las 7 señales a favor o en contra, el veredicto y la salida. También el recorrido, las imágenes, la estrategia, las medidas y las notas. El seguimiento de todos los trades está en Informes." />
        </aside>
      )}
    </div>
  );
}
