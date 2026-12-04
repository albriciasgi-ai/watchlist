/**
 * Semáforos (28/11/2026; rediseñado el 29/11, fase 4 del pedido del usuario: «rudimentarios y poco intuitivos»).
 * Tres pestañas:
 *  - Tablero en vivo: el vigilante, las señales de hoy, lo que está cerca y la semiautomática, y dos vistas:
 *    · Mapa (29/11, de fábrica): un cuadro por moneda (o por estrategia y moneda) en verde, fucsia o blanco según
 *      qué tan lista está para dar señal, con la tira de su estrategia (desde el 01/12; antes, la línea de 24 h de la
 *      moneda), y al lado el detalle del elegido con las velas de su marco, cada capa, «Si se da», su ticket y sus
 *      acciones (SemMap.jsx, semMap.js);
 *    · Lista por etapa: el mapa de proximidad (cada estrategia armada en cada moneda, con su etapa más avanzada), la
 *      lista por etapa con una luz por capa y nombre, las señales de hoy con lo que se hizo y los próximos cierres;
 *  - Estrategias: las guardadas como tarjetas, con armar, cambiar lo armado y desarmar (CentralStrategies.jsx);
 *  - Señales: todas, con lo que se hizo con cada una.
 * El servidor evalúa (kitchen_watch.py) y la semiautomática (kitchen_auto.py) envía las órdenes de los tickets listos;
 * aquí solo se muestra y se elige.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { normalizeExit, signalPlan } from '@app1/components/kitchen/kitchenDoc.js';
import SuiteShell from './SuiteShell.jsx';
import SemMap, { SemDetail } from './SemMap.jsx';
import CentralStrategies from './CentralStrategies.jsx';
import {
  BotGapsNote, CONFIRM, CONFIRM_REAL, Light, RowMenu, STAGE_LEGEND, SideWord, SignalCard, StageCell, Steps, TicketDrawer, Triangle, saveTicket, confirmTicket
} from './CentralParts.jsx';
import { getJson, postJson } from './api.js';
import { TAB, openStrategyTab } from './tabs.js';
import { accountRule, automaticOf, botGaps, realLink, savedWithArmed, sideText, ticketOf, ticketText, unavailableText } from './central.js';
import {
  BUCKETS, boardBuckets, closeText, filterRows, howText, nextCloses, proximityMap, rowLights, signalAction, signalsToday, stageLabel, stageOf,
  strategyCards, watcherText
} from './centralBoard.js';
import { planInput, planText, semCloses, semCounts, semTiles, ticketAllows } from './semMap.js';
import { accountInfo, clockText, fixed, num, shortDate } from './ux.js';
import { usePulse } from './botPulse.js';
import { askText, confirmAction, notify } from './uxDialogs.jsx';
import { IconLights } from './uxIcons.jsx';
import { EmptyState, Pill } from './uxParts.jsx';

const TABS = [['tablero', 'Tablero en vivo'], ['estrategias', 'Estrategias'], ['senales', 'Señales']];
const TAB_KEY = `suite_central_tab_${TAB}`;
const FILTER_KEY = `suite_central_filters_${TAB}`;
// Las dos vistas del tablero (29/11): el mapa en verde, fucsia y blanco (de fábrica) y la lista por etapa
const VIEWS = [['mapa', 'Mapa', 'Un cuadro por moneda, en verde, fucsia o blanco según qué tan lista está para dar señal'],
  ['lista', 'Lista por etapa', 'El mapa de proximidad y las estrategias por etapa, con una luz por capa']];
const VIEW_KEY = `suite_central_view_${TAB}`;
const BY_KEY = `suite_central_by_${TAB}`;
const load = (key, fallback, check) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return check(value) ? value : fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
};
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const short = (symbol) => String(symbol || '').replace(/USDT$/, '');
const GROUP_CLASS = { signal: 'signal', near: 'near', trigger: 'trigger' };
// El color del enlace de Demo o Real en la tarjeta de la semiautomática (02/12)
const LINK_TONE = { down: 'var(--ux-down-text)', warn: 'var(--ux-warn-text)' };

/** Lo que el servidor no pudo contar o espera, en una línea (al pasar el mouse sobre «cómo va») */
function notesOf(row) {
  const page = Object.entries(row.page_errors || {}).map(([key, text]) => `${key}: ${text}`).join('; ');
  const flow = Number.isFinite(row.flowLiveDays) ? `order flow con ${row.flowLiveDays} días en vivo` : '';
  return [row.error, row.waiting && `esperando ${row.waiting}`, row.gap && 'falta alguna vela reciente', unavailableText(row), page, flow,
    row.t ? `vela de las ${clockText(row.t)}` : ''].filter(Boolean).join(' · ');
}

/** Una fila del tablero: una estrategia armada en una moneda y un lado, con una luz por capa */
function BoardRow({ row, ticket, automatic = false, onView, onChart, onTicket, onTicketOn, onTicketOff, onTicketDrop }) {
  const lights = rowLights(row);
  const stage = stageOf(row);
  const signalState = row.signal ? 'on' : row.near ? 'near' : 'off';
  return (
    <div className="ux-brow">
      <span className="ux-ellipsis">
        <button type="button" className="ux-link" style={{ padding: 0, color: 'var(--ux-text)', fontWeight: 600 }} onClick={onView}
          title="Ver su gráfico: esta estrategia en esta moneda, con la cocina en otra pestaña">{row.symbol}</button>{' '}
        <span className="ux-small ux-muted">{row.tf}</span>
      </span>
      <span className="ux-ellipsis" title={`${row.name} v${row.v}`}>{row.name} v{row.v}</span>
      <SideWord side={row.side} />
      <span><Light kind="ctx" state={lights.context.state} title={lights.context.text} /></span>
      <span className="ux-row ux-gap-4" title={lights.zone.text}>
        <Light kind="zone" state={lights.zone.state} title={lights.zone.text} />
        {lights.zone.short && <span className="ux-small ux-zone-text ux-ellipsis">{lights.zone.short}</span>}
      </span>
      <span title={lights.steps.map(s => s.text).join('\n')}><Steps steps={lights.steps} text={lights.stepText} /></span>
      <span title={lights.signal.text}><Triangle side={row.side} state={signalState} title={lights.signal.text} /></span>
      <span className={`ux-small ux-ellipsis ${stage === 'nodata' ? 'ux-warn-text' : ''}`} title={[howText(row), notesOf(row)].filter(Boolean).join('\n')}>{howText(row)}</span>
      <span className="ux-ellipsis">
        {ticket ? (
          <button type="button" className="ux-link" style={{ padding: 0 }} onClick={onTicket} title={ticketText(ticket)}>
            <span className={`ux-dot ${ticket.on ? 'ux-dot-ok' : ''}`} style={{ marginRight: 5 }} />
            <span className={ticket.on ? 'ux-up ux-strong' : 'ux-muted'}>{ticket.on ? 'listo' : 'apagado'}</span>
          </button>
        ) : automatic ? (
          <span className="ux-small" title="Sin ticket: cada señal sale con la salida de la estrategia (automática). Un ticket en esta moneda manda sobre ella">
            <span className="ux-dot ux-dot-ok" style={{ marginRight: 5 }} /><span className="ux-up ux-strong">automática</span>
          </span>
        ) : (
          <span className="ux-small ux-muted">sin ticket · <button type="button" className="ux-link" style={{ padding: 0 }} onClick={onTicket}>poner</button></span>
        )}
      </span>
      <RowMenu items={[
        { label: 'Ver su gráfico ↗', text: 'En otra pestaña, con la cocina en esta estrategia y sus indicadores', onClick: onView },
        { label: 'Abrir en el gráfico', text: `${row.symbol} en ${row.tf}, en otra pestaña`, onClick: onChart },
        { sep: true },
        { label: ticket ? 'Editar el ticket…' : 'Poner un ticket…', text: ticket ? ticketText(ticket)
          : automatic ? 'En esta moneda, el ticket manda sobre la automática' : 'La orden que sale con una señal, si la semiautomática está encendida', onClick: onTicket },
        ticket && (ticket.on ? { label: 'Apagar el ticket', text: 'Queda escrito: sus señales solo avisan', onClick: onTicketOff }
          : { label: 'Encender el ticket…', text: 'Vuelve a quedar listo', onClick: onTicketOn }),
        ticket && { label: 'Quitar el ticket', danger: true, onClick: onTicketDrop },
      ]} />
    </div>
  );
}

function Board({ loaded, rows, visible, status, round, log, auto, armed, settings, filters, now, onView, onChart, ticketActions, onAuto, onAutoOff, onMaxPerDay, onSeeSignals, onGoStrategies,
  view, by, onBy, selected, onSelect, planFor, mapSignals, stockLag = 0, real = false, account = null, gaps = [], onReal, onBotChanged }) {
  const [waitingChoice, setWaitingOpen] = useState(null);
  // El mapa (29/11): los cuadros de lo que se ve, y el elegido (de fábrica el más listo; «none»: el usuario lo quitó)
  const tiles = useMemo(() => (view === 'mapa' ? semTiles(visible, mapSignals, { by, now }) : []), [view, visible, mapSignals, by, now]);
  const tileCounts = semCounts(tiles);
  const mapCloses = useMemo(() => (view === 'mapa' ? semCloses(visible, now) : []), [view, visible, now]);
  const has = (key) => tiles.some(tile => tile.items.some(i => i.key === key));
  const pickKey = selected === 'none' ? null : selected && has(selected) ? selected : tiles[0]?.best.key || null;
  const pickTile = pickKey ? tiles.find(tile => tile.items.some(i => i.key === pickKey)) : null;
  const pickItem = pickTile?.items.find(i => i.key === pickKey) || null;
  const map = useMemo(() => proximityMap(visible), [visible]);
  const { groups, counts } = useMemo(() => boardBuckets(visible), [visible]);
  const all = useMemo(() => boardBuckets(rows).counts, [rows]);
  const today = signalsToday(log, now);
  const closes = nextCloses(armed.map(a => a.tf), now);
  const watcher = watcherText(status, round, closes, now, new Set(rows.map(r => r.symbol)).size || null);
  // «Esperando» va plegado, salvo que no haya nada más que ver (lo elige el usuario con un clic)
  const waitingOpen = waitingChoice ?? !(counts.signal + counts.near + counts.trigger);
  const cfg = auto?.config;
  const autoCount = (auto?.automatic || []).filter(a => a.on).length;
  const central = settings?.allowed_origins?.CENTRAL;
  // Demo o Real (02/12): el enlace dice el permiso y la cuenta activa del bot, y un clic lo cambia
  const realState = realLink(real, account);
  const nothing = loaded && !armed.length;
  const notif = typeof Notification === 'undefined' ? 'este navegador no da avisos' : TAB !== 1 ? 'los da la pestaña 1'
    : Notification.permission === 'granted' ? 'encendidos' : Notification.permission === 'denied' ? 'bloqueados en el navegador' : 'sin permiso todavía';
  const groupList = BUCKETS.filter(([id]) => id !== 'waiting');
  const todaySection = (
    <section className="ux-card ux-section" style={{ flex: 1, gap: 9 }}>
      <div className="ux-row ux-gap-8">
        <h2 className="ux-h2">Señales de hoy</h2>
        <span className="ux-small ux-muted">{today.list.length} · con lo que se hizo</span>
        <span className="ux-grow" />
        <button type="button" className="ux-link ux-small" onClick={onSeeSignals}>Ver todas</button>
      </div>
      {today.list.length ? (
        <div className="ux-sig-list">
          {today.list.map(signal => <SignalCard key={signal.key} signal={signal} onClick={() => onChart(signal.symbol, signal.tf)} />)}
        </div>
      ) : <EmptyState compact icon={IconLights} title="Ninguna señal hoy" text="Cuando una estrategia armada dé señal, aparece aquí con lo que se hizo con ella." />}
    </section>
  );

  return (
    <div className="ux-scroll ux-board">
      <div className="ux-kpis ux-kpis-4">
        <div className="ux-card ux-kpi">
          <span className="ux-kpi-head">Vigilante{watcher.round && <span className="ux-small" title="La última revisión del servidor y la próxima vela que cierra">{watcher.round}</span>}</span>
          <span className="ux-row ux-gap-6"><span className={`ux-dot ${watcher.value === 'vigilando' ? 'ux-dot-ok' : watcher.value === '—' ? '' : 'ux-dot-warn'}`} />
            <span className="ux-big" style={{ fontSize: 16 }}>{watcher.value}</span></span>
          <span className="ux-small ux-muted ux-ellipsis" title={watcher.sub}>{watcher.sub}</span>
        </div>
        <button type="button" className="ux-card ux-kpi ux-kpi-button" onClick={onSeeSignals} title="Ver todas las señales">
          <span className="ux-kpi-head">Señales de hoy<span className="ux-small">día de Colombia</span></span>
          <span className="ux-big" style={{ fontSize: 16 }}>{today.list.length === 1 ? '1 señal' : `${today.list.length} señales`}</span>
          <span className="ux-small ux-muted ux-ellipsis">
            <span className={today.counts.sent ? 'ux-up ux-strong' : ''}>{today.counts.sent} {today.counts.sent === 1 ? 'enviada' : 'enviadas'}</span>
            {' · '}{today.counts.warned} solo {today.counts.warned === 1 ? 'avisó' : 'avisaron'} · {today.counts.braked} {today.counts.braked === 1 ? 'frenada' : 'frenadas'}
            {today.counts.unknown + today.counts.failed ? <span className="ux-down"> · {today.counts.unknown + today.counts.failed} con problema</span> : null}
          </span>
        </button>
        <div className="ux-card ux-kpi">
          <span className="ux-kpi-head">Ahora mismo</span>
          <span className="ux-big" style={{ fontSize: 16 }}>{all.signal === 1 ? '1 señal' : `${all.signal} señales`} · {all.near} a punto</span>
          <span className="ux-small ux-muted">{all.trigger} en marcha · {all.waiting} esperando</span>
        </div>
        <div className="ux-card ux-kpi">
          <span className="ux-kpi-head">Semiautomática
            {cfg && (
              <span className="ux-row ux-gap-8">
                <button type="button" className="ux-link ux-small" style={{ padding: 0, color: LINK_TONE[realState.tone] }} onClick={onReal} title={realState.title}>{realState.text}</button>
                <button type="button" className="ux-link ux-small" style={{ padding: 0 }} onClick={onMaxPerDay} title="Cuántas órdenes puede enviar en un día">tope {cfg.max_per_day}/día</button>
              </span>
            )}
          </span>
          <span className="ux-row ux-gap-8">
            <button type="button" className={`ux-switch ${cfg?.enabled ? 'on' : ''}`} role="switch" aria-checked={!!cfg?.enabled} disabled={!cfg}
              aria-label="Semiautomática" onClick={() => onAuto(!cfg?.enabled)}><span /></button>
            <span className="ux-big" style={{ fontSize: 16 }}>{!cfg ? '—' : cfg.enabled ? 'Encendida' : 'Apagada'}</span>
            <span className="ux-grow" />
            {cfg && (cfg.enabled || cfg.real || (auto?.tickets || []).some(t => t.on) || autoCount > 0) && (
              <button type="button" className="ux-btn ux-btn-xs ux-btn-danger" onClick={onAutoOff} title="Apaga el interruptor general, cada ticket, cada automática y el permiso de Real. Los tickets quedan escritos, apagados">Apagar todo</button>
            )}
          </span>
          <span className="ux-small ux-muted ux-ellipsis">
            {cfg ? `${auto.sent_today} de ${cfg.max_per_day} órdenes hoy · ` : ''}
            {autoCount ? `${autoCount === 1 ? '1 estrategia' : `${autoCount} estrategias`} en automática · ` : ''}
            {central === undefined ? 'el bot no dice sus orígenes' : central ? <>el bot permite CENTRAL <span className="ux-up">✓</span></> : <span className="ux-down">el bot bloquea CENTRAL</span>}
          </span>
        </div>
      </div>

      {gaps.length > 0 && <div className="ux-banner ux-banner-warn"><BotGapsNote gaps={gaps} onDone={onBotChanged} /></div>}

      {!loaded ? <EmptyState icon={IconLights} title="Leyendo los semáforos…" /> : nothing ? (
        <EmptyState icon={IconLights} title="Nada armado todavía"
          text="Los semáforos muestran solo lo armado. Guardar una estrategia no la arma: ármala en «Estrategias» o desde la pestaña «Cocina» del gráfico."
          action={{ label: 'Ir a Estrategias', onClick: onGoStrategies }} />
      ) : view === 'mapa' ? (
        <div className="ux-board-main">
          <div className="ux-board-left">
            <SemMap tiles={tiles} counts={tileCounts} closes={mapCloses} by={by} onBy={onBy} selected={pickKey}
              onSelect={onSelect} onOpen={(item) => ticketActions(item.row).onView()}
              empty={<div className="wl2-empty"><EmptyState compact icon={IconLights} title="Nada con estos filtros"
                text={filters.near ? 'Nada está cerca de su zona ahora. Quita «Solo lo cercano» para ver todo.' : 'Cambia el marco o la moneda, arriba.'} /></div>} />
          </div>
          <aside className="ux-board-side" aria-label="La estrategia elegida y las señales de hoy">
            {pickItem && (
              <SemDetail key={pickItem.key} tile={pickTile} item={pickItem}
                ticket={ticketOf(auto?.tickets, pickItem.row.arm, pickItem.row.symbol)} automatic={!!automaticOf(auto?.automatic, pickItem.row.arm)}
                autoOn={!!cfg?.enabled} real={real} plan={planFor(pickItem.row)}
                closeIn={(pickItem.row.market === 'stocks'
                  // Una acción (fase 5): con su reloj en diferido; sus velas de 1 h van desde las 09:30 (en la media hora)
                  ? nextCloses([pickItem.row.tf], now - stockLag - (pickItem.row.tf === '1h' ? 30 * 60_000 : 0))
                  : nextCloses([pickItem.row.tf], now))[0]?.inMin ?? '—'} onSelect={onSelect} onClose={() => onSelect('none')}
                actions={ticketActions(pickItem.row)} />
            )}
            {todaySection}
          </aside>
        </div>
      ) : (
        <div className="ux-board-main">
          <div className="ux-board-left">
            <section className="ux-card ux-section" aria-label="Mapa de proximidad" style={{ gap: 7 }}>
              <div className="ux-row ux-gap-10 ux-wrap">
                <h2 className="ux-h2">Mapa de proximidad</h2>
                <span className="ux-small ux-muted">la etapa más avanzada de cada estrategia en cada moneda</span>
                <span className="ux-grow" />
                <span className="ux-stage-legend">
                  {STAGE_LEGEND.map(([id, text]) => <span key={id} className={`ux-stage ux-stage-${id}`}>{text}</span>)}
                </span>
              </div>
              {map.symbols.length ? (
                <div className="ux-map-body">
                  <div className="ux-map" style={{ gridTemplateColumns: `180px repeat(${map.symbols.length}, minmax(54px, 1fr))` }}>
                    <span />
                    {map.symbols.map(symbol => <b key={symbol} title={symbol}>{short(symbol)}</b>)}
                    {map.arms.map(arm => (
                      <React.Fragment key={arm.arm}>
                        <span className="ux-map-name"><b title={arm.name}>{arm.name} · v{arm.v}</b>
                          <span className="ux-small ux-muted">{arm.tf} · {arm.count === 1 ? '1 moneda' : `${arm.count} monedas`}</span></span>
                        {map.symbols.map(symbol => {
                          const cell = map.cell(arm.arm, symbol);
                          return (
                            <StageCell key={symbol} cell={cell}
                              title={cell ? `${arm.name} v${arm.v} en ${symbol} (${arm.tf}): ${stageLabel(cell.stage, cell.row)}. ${howText(cell.row)}. Clic: ver su gráfico` : ''}
                              onClick={() => onView({ strategy: arm.strategy, name: arm.name, v: arm.v, tf: arm.tf, symbol })} />
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ) : <span className="ux-small ux-muted">Nada con estos filtros.</span>}
              <span className="ux-small ux-muted">Un clic en una celda abre esa estrategia en esa moneda · «—»: no está armada ahí · «sin datos»: le faltan datos en vivo para contar</span>
            </section>

            <section className="ux-card ux-board-list" aria-label="Lo más cerca de una señal">
              <div className="ux-row ux-gap-10" style={{ padding: '10px 14px 8px' }}>
                <h2 className="ux-h2">Lo más cerca de una señal</h2>
                <span className="ux-small ux-muted">por etapa · se evalúa al cierre de cada vela</span>
              </div>
              <div className="ux-brow ux-brow-head">
                <span>Moneda</span><span>Estrategia</span><span>Lado</span><span className="ux-ctx-text">Contexto</span><span className="ux-zone-text">Zona</span>
                <span className="ux-step-text">Gatillo</span><span>Señal</span><span>Cómo va</span><span>Ticket</span><span />
              </div>
              <div className="ux-brow-body">
                {!visible.length && <div style={{ padding: 14 }}><EmptyState compact icon={IconLights} title="Nada con estos filtros" text={filters.near ? 'Nada está cerca de su zona ahora. Quita «Solo lo cercano» para ver todo.' : ''} /></div>}
                {groupList.map(([id, label]) => (counts[id] ? (
                  <React.Fragment key={id}>
                    <div className={`ux-bgroup ${GROUP_CLASS[id]}`}>{label} · {counts[id]}</div>
                    {groups[id].map(row => <BoardRow key={`${row.arm}|${row.symbol}|${row.side}`} row={row} ticket={ticketOf(auto?.tickets, row.arm, row.symbol)}
                      automatic={!!automaticOf(auto?.automatic, row.arm)} {...ticketActions(row)} />)}
                  </React.Fragment>
                ) : null))}
                {counts.waiting > 0 && (
                  <>
                    <button type="button" className="ux-bgroup waiting" aria-expanded={waitingOpen} onClick={() => setWaitingOpen(!waitingOpen)}>
                      <span>{waitingOpen ? '▾' : '▸'}</span><b>Esperando · {counts.waiting}</b>
                      <span className="ux-muted">lejos de su zona o sin su contexto · {waitingOpen ? 'ocultar' : 'mostrar'}</span>
                    </button>
                    {waitingOpen && groups.waiting.map(row => <BoardRow key={`${row.arm}|${row.symbol}|${row.side}`} row={row} ticket={ticketOf(auto?.tickets, row.arm, row.symbol)}
                      automatic={!!automaticOf(auto?.automatic, row.arm)} {...ticketActions(row)} />)}
                  </>
                )}
              </div>
            </section>
          </div>

          <aside className="ux-board-side" aria-label="Señales de hoy">
            {todaySection}
            <section className="ux-card ux-section" style={{ gap: 7 }}>
              <div className="ux-row ux-gap-8"><h2 className="ux-h2">Próximos cierres</h2><span className="ux-small ux-muted">cuándo se vuelve a evaluar</span></div>
              <div className="ux-col ux-gap-6">
                {closes.map(close => (
                  <div key={close.tf} className="ux-close-row">
                    <b>{close.tf}</b>
                    <span className="ux-meter"><span className="ux-meter-fill" style={{ display: 'block', width: `${Math.round(close.progress * 100)}%` }} /></span>
                    <span>{clockText(close.at)} · en {close.inMin} min</span>
                  </div>
                ))}
              </div>
              <span className="ux-small ux-muted">Avisos de Windows: {notif}{round?.seconds ? ` · la última vuelta tardó ${round.seconds} s` : ''}</span>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

/** Todas las señales, con lo que se hizo con cada una */
function SignalsTab({ signals, onChart }) {
  const [symbol, setSymbol] = useState('all');
  const [strategy, setStrategy] = useState('all');
  const [kind, setKind] = useState('all');
  const symbols = useMemo(() => [...new Set(signals.map(s => s.symbol))].sort(), [signals]);
  const names = useMemo(() => [...new Map(signals.map(s => [s.strategy, s.name])).entries()], [signals]);
  const list = signals.filter(s => (symbol === 'all' || s.symbol === symbol) && (strategy === 'all' || s.strategy === strategy)
    && (kind === 'all' || (kind === 'problem' ? ['unknown', 'failed'].includes(signalAction(s).kind) : signalAction(s).kind === kind)));
  return (
    <div className="ux-scroll ux-sigs">
      <section className="ux-card ux-section">
        <div className="ux-row ux-gap-8 ux-wrap">
          <h2 className="ux-h2">Señales</h2>
          <span className="ux-small ux-muted">{list.length === signals.length ? `${signals.length} de los últimos 8 días` : `${list.length} de ${signals.length}`}</span>
          <span className="ux-grow" />
          <select className="ux-input ux-select-sm" value={symbol} onChange={e => setSymbol(e.target.value)} aria-label="Moneda">
            <option value="all">Moneda: todas</option>{symbols.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="ux-input ux-select-sm" value={strategy} onChange={e => setStrategy(e.target.value)} aria-label="Estrategia">
            <option value="all">Estrategia: todas</option>{names.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select className="ux-input ux-select-sm" value={kind} onChange={e => setKind(e.target.value)} aria-label="Qué se hizo">
            <option value="all">Qué se hizo: todo</option><option value="sent">Orden enviada</option><option value="warned">Solo avisó</option>
            <option value="braked">Frenada</option><option value="problem">Sin confirmar o rechazada</option>
          </select>
        </div>
        {!list.length ? <EmptyState compact icon={IconLights} title={signals.length ? 'Nada con estos filtros' : 'Ninguna señal todavía'}
          text={signals.length ? '' : 'Cuando una estrategia armada dé señal, aparece aquí con lo que se hizo con ella.'} /> : (
          <table className="ux-grid-table ux-clickable ux-sig-table">
            <thead><tr><th>Se supo</th><th>Moneda</th><th>Estrategia</th><th>Lado</th><th className="ux-right">Cierre</th><th>Qué se hizo</th><th>Notas</th></tr></thead>
            <tbody>
              {list.map(s => {
                const action = signalAction(s);
                const notes = [s.late > 0 && `${s.late} vela(s) tarde`, s.gap && 'hueco en las velas', s.flow_late && 'order flow atrasado', s.unavailable > 0 && 'bloques sin contar',
                  action.phone && 'avisó al celular'].filter(Boolean).join(' · ');
                return (
                  <tr key={s.key} onClick={() => onChart(s.symbol, s.tf)} title="Abrir en el gráfico, en su marco, en otra pestaña">
                    <td>{shortDate(s.known_at)}</td>
                    <td><b>{s.symbol}</b> <span className="ux-small ux-muted">{s.tf}</span></td>
                    <td>{s.name} v{s.v}</td>
                    <td><span className="ux-row ux-gap-4"><Triangle side={s.side} size={12} />{sideText(s.side)}</span></td>
                    <td className="ux-right">{closeText(s.close)}</td>
                    <td className="ux-wrapcell"><span className="ux-row ux-gap-6"><Pill tone={action.tone}>{action.pill}</Pill><span className="ux-small ux-muted">{action.text}</span></span></td>
                    <td className="ux-small ux-muted">{notes || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

const explain = () => confirmAction({
  title: '¿Qué es armar, ticket, automática y semiautomática?', tone: 'info', single: true, wide: true, account: false,
  lines: [
    'Guardar (en la pestaña «Cocina» del gráfico) solo deja escrita la estrategia: nadie la mira.',
    'Armar es pedirle al servidor que la vigile: al cierre de cada vela evalúa esa versión exacta, en el marco y las monedas que elijas, pinta su semáforo aquí y anota y avisa cada señal. Armar no envía órdenes.',
    'Desarmar es dejar de vigilarla: sale del tablero y ya no da señales. La estrategia sigue guardada.',
    'Ticket es la orden que quieres que salga si esa estrategia da señal en esa moneda: qué lados opera, el tamaño, el stop y el objetivo. Sin ticket ni automática, una señal solo avisa.',
    'Automática es un interruptor por estrategia armada (en «Estrategias»): cada señal, en cualquiera de sus monedas, sale con la salida que guardaste en la cocina. Una moneda con ticket sigue con su ticket.',
    'Semiautomática es el interruptor general: encendida, una señal con su ticket listo, o de una estrategia en automática, que pase los frenos envía sola esa orden al bot. Apagada (como viene), nada se envía.',
    'Demo o Real: la central solo envía con una cuenta Demo activa en el bot. Para operar en Real, activa tu cuenta Real en Bot › Configuración › Cuentas y permite Real en la tarjeta de la semiautomática («solo Demo»). Para volver, activa la Demo: las estrategias, los tickets y la automática no se tocan.',
    'Los frenos: una señal tarde, con un hueco en las velas o el order flow atrasado, con el precio lejos del cierre, con una posición u orden ya en la moneda, con el bot en pausa o pasado el tope del día, solo avisa. Largo y corto en la misma vela no abren ninguno, como en el backtesting global.',
  ],
});

export default function CentralView({ active = true, onOpenChart, onNavigate, onOpenTheme, onNewInKitchen }) {
  const [tab, setTab] = useState(() => load(TAB_KEY, 'tablero', v => TABS.some(([id]) => id === v)));
  const [filters, setFilters] = useState(() => ({ tf: 'all', symbol: 'all', near: false, ...load(FILTER_KEY, {}, v => v && typeof v === 'object') }));
  const [state, setState] = useState(null);
  const [log, setLog] = useState([]);
  const [week, setWeek] = useState([]);
  const [armed, setArmed] = useState([]);
  const [auto, setAuto] = useState(null);
  const [full, setFull] = useState(null);
  const [strategies, setStrategies] = useState(null);
  const [settings, setSettings] = useState(null);
  const [suiteSymbols, setSuiteSymbols] = useState([]);
  const [error, setError] = useState(null);
  const [ticketFor, setTicketFor] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [boardView, setBoardView] = useState(() => load(VIEW_KEY, 'mapa', v => VIEWS.some(([id]) => id === v)));
  const [by, setBy] = useState(() => load(BY_KEY, 'moneda', v => v === 'moneda' || v === 'estrategia'));
  const [semSelected, setSemSelected] = useState(null);
  const [mapLog, setMapLog] = useState([]);
  const [bot, setBot] = useState(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;   // React en modo estricto monta, desmonta y vuelve a montar: se enciende en cada montaje
    return () => { alive.current = false; };
  }, []);

  const chooseTab = (id) => { setTab(id); save(TAB_KEY, id); };
  const chooseView = (id) => { setBoardView(id); save(VIEW_KEY, id); };
  const chooseBy = (id) => { setBy(id); save(BY_KEY, id); setSemSelected(null); };
  const setFilter = (patch) => setFilters(current => { const next = { ...current, ...patch }; save(FILTER_KEY, next); return next; });

  const read = useCallback(async () => {
    // Las guardadas, aparte y en cada lectura: una recién guardada en la cocina aparece aquí sin recargar
    getJson('/api/kitchen/strategies').then(d => { if (alive.current) setStrategies(d.list || []); }).catch(() => {});
    try {
      const [st, lg, arm, au] = await Promise.all([
        getJson('/api/central/state'), getJson('/api/central/log?limit=150'), getJson('/api/central/armed'), getJson('/api/central/auto')
      ]);
      if (!alive.current) return;
      setState(st); setLog(lg.signals || []); setArmed(arm.armed || []); setAuto(au); setError(arm.error || au.error || null); setNow(Date.now());
    } catch (problem) {
      if (alive.current) setError(`El servidor no respondió: ${problem.message}`);
    }
  }, []);
  // Las monedas que opera el bot (02/12): para avisar las que, con ticket o en automática, el bot rechazaría
  const readBot = useCallback(() => {
    Promise.all([getJson('/api/bot/config'), getJson('/api/bot/directions')])
      .then(([c, d]) => { if (alive.current) setBot({ coins: (c.coins || []).map(x => x.symbol), directions: d.directions || {} }); })
      .catch(() => { if (alive.current) setBot(null); });
  }, []);
  const readSlow = useCallback(() => {
    getJson('/api/central/status').then(d => { if (alive.current) setFull(d); }).catch(() => {});
    getJson('/api/bot/settings').then(d => { if (alive.current) setSettings(d); }).catch(() => { if (alive.current) setSettings(null); });
    getJson('/api/suite/symbols').then(d => { if (alive.current) setSuiteSymbols(d.symbols || []); }).catch(() => {});
    readBot();
  }, [readBot]);
  // Las señales de 8 días (los archivos por día del servidor), para las tarjetas y la pestaña «Señales»
  const readWeek = useCallback(async () => {
    const days = Array.from({ length: 8 }, (_, i) => utcDay(Date.now() - i * 86400000));
    const found = await Promise.all(days.map(day => getJson(`/api/central/log?day=${day}&limit=5000`).then(d => d.signals || []).catch(() => [])));
    if (alive.current) setWeek(found.flat());
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    read();
    readSlow();
    const fast = setInterval(read, 5000);
    const slow = setInterval(readSlow, 15000);
    return () => { clearInterval(fast); clearInterval(slow); };
  }, [active, read, readSlow]);
  useEffect(() => {
    if (!active || tab === 'tablero') return undefined;
    readWeek();
    const timer = setInterval(readWeek, 120000);
    return () => clearInterval(timer);
  }, [active, tab, readWeek]);

  // Lo reciente manda sobre lo leído por día: trae lo que se hizo al momento
  const allSignals = useMemo(() => {
    const byKey = new Map(week.map(s => [s.key, s]));
    for (const s of log) byKey.set(s.key, s);
    return [...byKey.values()].sort((a, b) => (b.known_at || 0) - (a.known_at || 0));
  }, [week, log]);
  const rows = state?.rows || [];
  const armedTfs = [...new Set(armed.map(a => a.tf))];
  const symbolsArmed = [...new Set(rows.map(r => r.symbol))].sort();
  // Un filtro guardado que ya no aplica (ese marco o esa moneda dejaron de estar armados) no esconde nada
  const shown = { ...filters, tf: armedTfs.includes(filters.tf) ? filters.tf : 'all', symbol: symbolsArmed.includes(filters.symbol) ? filters.symbol : 'all' };
  const visible = useMemo(() => filterRows(rows, shown), [rows, shown.tf, shown.symbol, shown.near]);
  const cards = useMemo(() => strategyCards(savedWithArmed(strategies || [], armed), armed, auto?.tickets, allSignals, now), [strategies, armed, auto, allSignals, now]);
  const autoOn = !!auto?.config?.enabled;
  // Demo o Real (02/12): el permiso de la central y la cuenta activa del bot (la misma de la barra común)
  const real = !!auto?.config?.real;
  const pulse = usePulse(active);
  const account = accountInfo(pulse.overview?.status?.account || pulse.book.account, pulse.overview?.status?.mode);
  const gaps = useMemo(() => botGaps(rows.map(r => ({ arm: r.arm, symbol: r.symbol })), auto?.tickets, auto?.automatic, bot?.coins, bot?.directions),
    [rows, auto, bot]);
  // Las señales del mapa: una señal sigue en verde 10 velas (40 horas en 4h), más atrás de lo que trae el registro de
  // cada 5 s (las 150 más nuevas de todas las estrategias). Mientras se ve el mapa, las 1,000 más nuevas cada 30 s, y
  // encima las de cada 5 s, que traen lo último al momento
  useEffect(() => {
    if (!active || tab !== 'tablero' || boardView !== 'mapa') return undefined;
    let on = true;
    const readMapLog = () => getJson('/api/central/log?limit=1000').then(d => { if (on && alive.current) setMapLog(d.signals || []); }).catch(() => {});
    readMapLog();
    const timer = setInterval(readMapLog, 30000);
    return () => { on = false; clearInterval(timer); };
  }, [active, tab, boardView]);
  const mapSignals = useMemo(() => {
    const byKey = new Map(mapLog.map(s => [s.key, s]));
    for (const s of log) byKey.set(s.key, s);
    return [...byKey.values()];
  }, [mapLog, log]);

  // ---------- acciones ----------
  const act = async (fn, done, failTitle = 'No se pudo') => {
    try {
      await fn();
      if (done) notify({ tone: 'ok', title: done });
      read();
      return true;
    } catch (problem) {
      notify({ tone: 'bad', title: failTitle, text: problem.message });
      return false;
    }
  };
  const view = ({ strategy, name, v, tf, symbol }) => {
    const n = openStrategyTab(symbol, tf, strategy, v);
    if (n) notify({ tone: 'info', title: `«${name}» en ${symbol} ${tf}`, text: `Abierta en la pestaña ${n}, con su cocina y sus indicadores.` });
    else onOpenChart?.(symbol, tf, { id: strategy, v });
  };
  const toggleAuto = async (on) => {
    if (!on) {
      act(() => postJson('/api/central/auto/config', { enabled: false }), 'Semiautomática apagada: las señales solo avisan.');
      return;
    }
    const ready = (auto?.tickets || []).filter(t => t.on).length;
    const autos = (auto?.automatic || []).filter(a => a.on).length;
    const ok = await confirmAction({
      title: 'Encender la semiautomática', tone: 'warn', withAccount: true, before: 'Apagada', after: 'Encendida', confirmLabel: 'Encender',
      lines: [
        `${ready === 1 ? 'Hay 1 ticket listo' : `Hay ${ready} tickets listos`}${autos ? ` y ${autos === 1 ? '1 estrategia' : `${autos} estrategias`} en automática` : ''}: cada señal de ellos que pase los frenos enviará sola una orden al bot, en la cuenta activa.`,
        accountRule(real, account),
        settings?.allowed_origins?.CENTRAL === false ? 'El bot bloquea el origen CENTRAL: hasta permitirlo en Bot › Configuración › Orígenes, el bot rechazará esas órdenes.' : '',
        `Tope: ${auto?.config?.max_per_day ?? 5} órdenes por día. Una señal con el precio a más de ${auto?.config?.max_move_atr ?? 0.5} ATR del cierre solo avisa.`,
      ],
    });
    if (ok) act(() => postJson('/api/central/auto/config', { enabled: true, confirm: CONFIRM }), 'Semiautomática encendida.');
  };
  const autoOff = async () => {
    const ok = await confirmAction({ title: 'Apagar todo', tone: 'warn', confirmLabel: 'Apagar todo',
      lines: [`Apaga el interruptor general, cada ticket y cada automática${real ? ', y quita el permiso de operar en Real' : ''}. Los tickets quedan escritos, apagados.`,
        'Las señales seguirán avisando.'] });
    if (ok) act(() => postJson('/api/central/auto/off', {}), 'Todo apagado: las señales solo avisan.');
  };
  // Demo o Real (02/12): permitirlo pide su palabra en el servidor; quitarlo, no
  const toggleReal = async () => {
    const cfg = auto?.config;
    if (!cfg) return;
    if (cfg.real) {
      act(() => postJson('/api/central/auto/config', { real: false }), 'Solo Demo: con la cuenta Real activa en el bot, las señales solo avisan.');
      return;
    }
    const limit = num(settings?.daily_risk_limit);
    // La cuenta, la del pulso (la de la barra común, que viene del estado del bot): la confirmación la dice bajo el título
    const ok = await confirmAction({
      title: 'Permitir que la central opere en Real', tone: 'danger', danger: true, withAccount: true, account: account.known ? account : undefined, wide: true,
      before: 'Solo Demo', after: 'Demo o Real', confirmLabel: 'Permitir Real',
      lines: [
        'Los tickets y las estrategias en automática enviarán sus órdenes a la cuenta activa del bot, sea Demo o Real. Con una cuenta Real es dinero real.',
        account.known && !account.real
          ? 'Mientras la Demo siga activa, nada cambia. Para pasar a Real, activa tu cuenta Real en Bot › Configuración › Cuentas («Usar esta…»); para volver, activa la Demo.'
          : 'Para volver a Demo, activa la Demo en Bot › Configuración › Cuentas, o quita este permiso con un clic.',
        `Siguen los frenos y los topes: ${cfg.max_per_day} órdenes por día de la central, una posición por moneda${limit > 0
          ? ` y ${fixed(limit)} USDT de riesgo por día en el bot (se cambia en Bot › Configuración › Riesgo)`
          : ', y el bot sin límite de riesgo por día (se pone en Bot › Configuración › Riesgo)'}.`,
        settings?.allowed_origins?.CENTRAL === false ? 'El bot bloquea el origen CENTRAL: hasta permitirlo en Bot › Configuración › Orígenes, el bot rechazará esas órdenes.' : '',
        cfg.enabled ? '' : 'La semiautomática está apagada: nada se envía hasta encenderla.',
        'Ninguna estrategia ha pasado las tres fases del backtesting global.',
      ],
    });
    if (ok) act(() => postJson('/api/central/auto/config', { real: true, confirm: CONFIRM_REAL }), 'Real permitido: la central envía a la cuenta activa del bot, sea Demo o Real.');
  };
  const maxPerDay = async () => {
    const text = await askText({
      title: 'Tope de órdenes por día', tone: 'info', account: false, confirmLabel: 'Guardar',
      lines: ['Pasado el tope, las señales del día solo avisan. Cuentan las órdenes que salieron o que pudieron salir.'],
      input: { label: 'Órdenes por día (1 a 50)', value: String(auto?.config?.max_per_day ?? 5), numeric: true,
        validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 50 ? null : 'Un número entero de 1 a 50') },
    });
    if (text !== null) act(() => postJson('/api/central/auto/config', { max_per_day: Number(text) }), `Tope: ${Number(text)} órdenes por día.`);
  };
  const docOfRow = (row) => (strategies || []).find(s => s.id === row.strategy)?.versions?.find(v => v.v === row.v)?.doc || null;
  /**
   * «Si se da»: la orden que saldría con una señal en la vela de ahora, con su ticket o con la salida de la estrategia:
   * { text, order } (order: lo que da signalPlan, con sus precios para las líneas del detalle), o null
   */
  const planFor = (row) => {
    const input = planInput(row);
    if (!input) return null;
    const ticket = ticketOf(auto?.tickets, row.arm, row.symbol);
    const own = !!ticket && ticketAllows(ticket, row.side);
    const exit = normalizeExit(own ? ticket : docOfRow(row)?.exit);
    const order = signalPlan(exit, input);
    const text = planText(order, exit, row.symbol);
    const how = own ? 'con su ticket' : !ticket && automaticOf(auto?.automatic, row.arm) ? 'con la salida de la estrategia (automática)' : 'con la salida de la estrategia';
    return { text: text ? `${text} · ${how}` : '', order: order?.ok ? order : null };
  };
  const ticketActions = (row) => {
    const ticket = ticketOf(auto?.tickets, row.arm, row.symbol);
    const subject = `«${row.name}» v${row.v} · ${row.symbol} · ${row.tf}`;
    return {
      onView: () => view({ strategy: row.strategy, name: row.name, v: row.v, tf: row.tf, symbol: row.symbol }),
      onChart: () => onOpenChart?.(row.symbol, row.tf),
      onTicket: () => setTicketFor({ arm: row.arm, symbol: row.symbol, name: row.name, v: row.v, tf: row.tf, strategy: row.strategy }),
      onTicketOff: () => act(() => saveTicket(row.arm, row.symbol, ticket, false), `Ticket apagado: ${row.symbol}`),
      onTicketOn: async () => { if (await confirmTicket('Encender el ticket', subject, ticket, 1, real)) act(() => saveTicket(row.arm, row.symbol, ticket, true), `Ticket listo: ${row.symbol}`); },
      onTicketDrop: async () => {
        const ok = await confirmAction({ title: 'Quitar el ticket', subject, tone: 'warn', confirmLabel: 'Quitar', lines: ['Sus señales solo avisarán.', 'La estrategia sigue armada.'] });
        if (ok) act(() => postJson('/api/central/auto/ticket/off', { arm: row.arm, symbol: row.symbol }), `Ticket quitado: ${row.symbol}`);
      },
    };
  };

  const info = tab === 'tablero'
    ? <button type="button" className="ux-link" style={{ padding: 0 }} onClick={explain}>¿Qué es armar, ticket, automática y semiautomática?</button>
    : tab === 'estrategias' ? 'Guardar, armar, ticket y desarmar en un solo lugar' : 'Cada señal con lo que se hizo con ella: orden, aviso o freno';
  const tools = tab === 'tablero' ? (
    <div className="ux-segmented ux-segmented-sm" role="group" aria-label="Cómo se ve el tablero">
      {VIEWS.map(([id, text, title]) => (
        <button key={id} type="button" className={boardView === id ? 'on' : ''} onClick={() => chooseView(id)} title={title} aria-pressed={boardView === id}>{text}</button>
      ))}
    </div>
  ) : null;
  const aside = tab === 'tablero' ? (
    <span className="ux-row ux-gap-8">
      <select className="ux-input ux-select-sm" value={shown.tf} onChange={e => setFilter({ tf: e.target.value })} aria-label="Marco">
        <option value="all">Marco: todos</option>{armedTfs.map(tf => <option key={tf} value={tf}>{tf}</option>)}
      </select>
      <select className="ux-input ux-select-sm" value={shown.symbol} onChange={e => setFilter({ symbol: e.target.value })} aria-label="Moneda">
        <option value="all">Moneda: todas</option>{symbolsArmed.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      <button type="button" className={`ux-chip-btn ${filters.near ? 'on' : ''}`} aria-pressed={filters.near} onClick={() => setFilter({ near: !filters.near })}
        title="Solo lo que está cerca de su zona, en ella, en marcha, a punto o con señal">Solo lo cercano</button>
    </span>
  ) : tab === 'estrategias' ? (
    <button type="button" className="ux-btn ux-btn-sm" onClick={onNewInKitchen} title="Abre el gráfico con la pestaña «Cocina»: ahí se arma una estrategia con clics y se guarda">Nueva en la Cocina</button>
  ) : null;

  return (
    <SuiteShell module="central" active={active} onNavigate={onNavigate} onOpenTheme={onOpenTheme} tabs={TABS} tab={tab} onTab={chooseTab} info={info} aside={aside} tools={tools}>
      {error && <div className="ux-banner ux-banner-warn" role="alert" style={{ position: 'absolute', top: 0, left: 16, right: 16, zIndex: 2 }}>{error}</div>}
      {tab === 'tablero' && (
        <Board loaded={state !== null} rows={rows} visible={visible} status={state?.status} round={full?.round} log={log} auto={auto} armed={armed} settings={settings}
          stockLag={state?.stock_clock && state?.now ? state.now - state.stock_clock : 0}
          filters={shown} now={now} onView={view} onChart={(symbol, tf) => onOpenChart?.(symbol, tf)} ticketActions={ticketActions}
          onAuto={toggleAuto} onAutoOff={autoOff} onMaxPerDay={maxPerDay} onSeeSignals={() => chooseTab('senales')} onGoStrategies={() => chooseTab('estrategias')}
          view={boardView} by={by} onBy={chooseBy} selected={semSelected} onSelect={setSemSelected} planFor={planFor} mapSignals={mapSignals}
          real={real} account={account} gaps={gaps} onReal={toggleReal} onBotChanged={readBot} />
      )}
      {tab === 'estrategias' && (
        <CentralStrategies loaded={strategies !== null} cards={cards} tickets={auto?.tickets || []} automatic={auto?.automatic || []} suiteSymbols={suiteSymbols} autoOn={autoOn} onChanged={read} onView={view}
          real={real} bot={bot} onBotChanged={readBot} onNewInKitchen={onNewInKitchen} />
      )}
      {tab === 'senales' && <SignalsTab signals={allSignals} onChart={(symbol, tf) => onOpenChart?.(symbol, tf)} />}
      {ticketFor && (
        <TicketDrawer key={`${ticketFor.arm}|${ticketFor.symbol}`} target={ticketFor} ticket={ticketOf(auto?.tickets, ticketFor.arm, ticketFor.symbol)}
          exit={docOfRow(ticketFor)?.exit} side={docOfRow(ticketFor)?.side} autoOn={autoOn} real={real} onClose={() => setTicketFor(null)} onSaved={() => { setTicketFor(null); read(); }} />
      )}
    </SuiteShell>
  );
}
