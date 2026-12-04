// La cabina del bot (29/11/2026, fase 2 del rediseño): lo que importa ahora, en una pantalla. Arriba la cuenta, el
// P&L abierto y el de hoy, el riesgo del día y el estado del bot. Debajo, cada posición con su barra del stop al
// objetivo, lo urgente primero, sus órdenes pendientes y, a la derecha, la actividad. Cerrar, mover el SL o el TP y
// cancelar van al bot con la confirmación propia y la palabra de siempre (botBook.js).
import React, { useEffect, useMemo, useState } from 'react';
import { validLevel } from '@app1/components/positionLines.js';
import { getJson } from './api.js';
import { linesFor, roundForBot, runPositionAction, tickFor } from './botBook.js';
import LiveXray from './LiveXray.jsx';
import { refreshPulse, usePoll, usePulse } from './botPulse.js';
import { askPause } from './SuiteShell.jsx';
import { ActivityList } from './BotActivity.jsx';
import AlpacaCabin from './AlpacaCabin.jsx';
import {
  activityFeed, dailyRisk, levelPreview, originsSummary, pendingView, positionView, sortPositions, tradeOf
} from './botCabin.js';
import { accountInfo, fixed, healthOf, num, openPnl, priceText, rText, signed, sideWord, timeAgo, todayStats, tone } from './ux.js';
import { askText, confirmAction, notify } from './uxDialogs.jsx';
import { Dot, EmptyState, Figure, OriginTag, Pill, SidePill, Sparkline } from './uxParts.jsx';
import { IconPause, IconPlay, IconTarget, IconWarn } from './uxIcons.jsx';

const price = (symbol, v) => priceText(v, tickFor(symbol));

/** La barra del stop al objetivo de una posición, con sus precios y lo que pasaría en cada punta */
function StopBar({ v }) {
  const bar = v.bar;
  if (!bar) return null;
  const middle = !bar.hasSl ? (bar.hasTp ? `al TP ${fixed(bar.toTp)}%` : 'sin SL ni TP')
    : bar.near ? `cerca del stop: a ${fixed(Math.max(0, bar.toSl))}%`
      : `al SL ${fixed(bar.toSl)}%${bar.hasTp ? ` · al TP ${fixed(bar.toTp)}%` : ''}`;
  return (
    <div className="ux-col ux-gap-4">
      <div className="ux-bar-labels">
        {bar.hasSl ? <span>SL <b>{price(v.symbol, v.sl)}</b></span> : <span className="ux-down"><b>Sin SL</b></span>}
        <span className={bar.near ? 'ux-warn-text ux-strong' : ''}>{middle}</span>
        {bar.hasTp ? <span>TP <b>{price(v.symbol, v.tp)}</b></span> : <span>sin TP</span>}
      </div>
      <div className={`ux-stopbar ${bar.near ? 'near' : ''}`} aria-label={`Precio entre el stop y el objetivo: ${middle}`}>
        <div className={`ux-stopbar-loss ${bar.hasSl ? '' : 'open'}`} style={{ width: `${bar.entryPct}%` }} />
        <div className="ux-stopbar-gain" style={{ left: `${bar.entryPct}%` }} />
        <div className="ux-stopbar-entry" style={{ left: `${bar.entryPct}%` }} title={`Entrada ${price(v.symbol, v.entry)}`} />
        <div className={`ux-stopbar-now ${bar.winning ? 'up' : 'down'}`} style={{ left: `${bar.nowPct}%` }} title={`Ahora ${price(v.symbol, v.mark)}`} />
      </div>
      <div className="ux-bar-labels">
        <span className="ux-down">{bar.hasSl ? `${signed(v.atSl)} si toca` : 'pérdida sin límite'}</span>
        <span>ahora <b>{price(v.symbol, v.mark)}</b></span>
        <span className="ux-up">{bar.hasTp ? `${signed(v.atTp)} si toca` : ''}</span>
      </div>
    </div>
  );
}

function PositionRow({ v, now, busy, onSl, onTp, onClose, onChart }) {
  return (
    <div className={`ux-pos ${v.noStop ? 'alarm' : ''}`}>
      <div className="ux-col ux-gap-4">
        <div className="ux-row ux-gap-6">
          <span className="ux-pos-symbol">{v.symbol}</span><SidePill side={v.side} />
          {v.lev && <Pill className="ux-pill-flat">{fixed(v.lev, 0)}x</Pill>}
          {v.noStop && <Pill tone="alarm">SIN STOP</Pill>}
        </div>
        <span className="ux-small ux-muted">{v.size} {v.base} · entrada {price(v.symbol, v.entry)}</span>
        <span className="ux-row ux-gap-6 ux-small ux-muted">
          {v.origin && <OriginTag origin={v.origin.origin} source={v.origin.source} pattern={v.origin.pattern} />}
          {v.openedAt ? timeAgo(v.openedAt, now) : ''}
        </span>
      </div>
      <StopBar v={v} />
      <div className="ux-col ux-pos-right">
        <div className="ux-right">
          <Figure value={signed(v.pnl)} unit="USDT" toneOf={tone(v.pnl)} size="md" />
          <div className="ux-small ux-muted">{v.roi === null ? '' : `${signed(v.roi, 1)}% · `}{rText(v.r)}</div>
        </div>
        <div className="ux-row ux-gap-4">
          {v.noStop && <button type="button" className="ux-btn ux-btn-xs ux-btn-danger-solid" disabled={busy} onClick={onSl}>Poner SL…</button>}
          <button type="button" className="ux-btn ux-btn-xs" onClick={onChart} title="Abrir la moneda en el gráfico, en otra pestaña, con la posición y sus líneas">Gráfico</button>
          {!v.noStop && <button type="button" className="ux-btn ux-btn-xs" disabled={busy} onClick={onSl}>Mover SL</button>}
          {!v.noStop && <button type="button" className="ux-btn ux-btn-xs" disabled={busy} onClick={onTp}>{v.tp ? 'TP' : 'Poner TP'}</button>}
          <button type="button" className="ux-btn ux-btn-xs ux-btn-danger" disabled={busy} onClick={onClose}>Cerrar…</button>
        </div>
      </div>
    </div>
  );
}

const SORTS = [['urgent', 'lo urgente primero'], ['pnl', 'por P&L'], ['symbol', 'por moneda']];

export default function BotCabin({ active = true, onOpenChart, onGoConfig }) {
  const pulse = usePulse(active);
  const [now, setNow] = useState(Date.now());
  const [sort, setSort] = useState('urgent');
  const [busy, setBusy] = useState(null);
  const status = pulse.overview?.status;
  const accountId = status?.account?.id || pulse.book.account?.id || null;
  const [summary] = usePoll(accountId ? `/api/bot/accounts/${accountId}/summary` : null, 60000, active);
  const [settings] = usePoll('/api/bot/settings', 30000, active);
  const [alerts] = usePoll('/api/bot/alerts?minutes=240', 30000, active);
  const [config] = usePoll('/api/bot/config', 120000, active);
  const [prices, setPrices] = useState({});
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const trades = pulse.trades || [];
  const views = useMemo(() => sortPositions((pulse.book.positions || []).filter(p => num(p.size) > 0)
    .map(p => positionView(p, tradeOf(trades, p))), sort), [pulse.book.positions, trades, sort]);
  const orders = (pulse.book.orders || []).filter(o => o.entry);
  // El último precio de las monedas con una orden pendiente y sin posición (la de la posición ya trae su precio marca)
  const orderSymbols = useMemo(() => [...new Set(orders.map(o => o.symbol))].join(','), [orders]);
  useEffect(() => {
    if (!active || !orderSymbols) return undefined;
    const read = () => orderSymbols.split(',').forEach(symbol => getJson(`/api/ticker/${symbol}`)
      .then(t => setPrices(p => ({ ...p, [symbol]: num(t.price ?? t.last_price ?? t.lastPrice) })))
      .catch(() => {}));
    read();
    const timer = setInterval(read, 10000);
    return () => clearInterval(timer);
  }, [active, orderSymbols]);
  const pending = orders.map(o => pendingView(o, pulse.overview?.orders || [], prices[o.symbol] ?? num(pulse.book.positions.find(p => p.symbol === o.symbol)?.markPrice)));

  const account = accountInfo(status?.account || pulse.book.account, status?.mode);
  const open = openPnl(pulse.book.positions);
  const today = todayStats(trades, now);
  const risk = dailyRisk(settings.data);
  const health = healthOf({ ...pulse, now });
  const om = status?.order_manager || {};
  const balance = summary.data?.balance;
  const ticks = useMemo(() => Object.fromEntries((config.data?.coins || []).map(c => [c.symbol, c.tick_size])), [config.data]);
  const feed = activityFeed({
    orders: pulse.overview?.orders, alerts: alerts.data?.alerts, critical: pulse.overview?.critical, trades, now, hours: 4, ticks,
  });
  const origins = originsSummary(settings.data?.allowed_origins, alerts.data?.alerts);
  const coinOf = (symbol) => (config.data?.coins || []).find(c => c.symbol === symbol) || null;

  const lineOf = (v) => linesFor(v.symbol).find(l => l.kind === 'position' && l.side === v.side) || null;
  const run = async (key, action, options) => {
    if (!action.line) {
      notify({ tone: 'bad', title: 'No se encontró en el libro del bot.', text: 'Espera un momento: se lee cada 2 s.' });
      return;
    }
    setBusy(key);
    const result = await runPositionAction(action, options);
    setBusy(null);
    if (result) notify(result.ok ? { tone: 'ok', title: `${result.message}.` } : { tone: 'bad', title: 'No se pudo.', text: result.message });
    refreshPulse();
  };
  const closePosition = (v) => run(v.key, { type: 'close', line: lineOf(v), lastPrice: v.mark }, { confirm: confirmAction });
  const cancelOrder = (o) => run(o.key, { type: 'cancel', line: linesFor(o.symbol).find(l => l.kind === 'order' && l.orderId === o.orderId) || null },
    { confirm: confirmAction });
  // Poner o mover el SL o el TP: el precio se escribe en la confirmación, que ya dice cómo quedará y qué pasaría ahí
  const editLevel = async (v, field) => {
    const line = lineOf(v);
    const isSL = field === 'stopLoss';
    const current = isSL ? v.sl : v.tp;
    const coin = coinOf(v.symbol);
    const pct = num(isSL ? coin?.stop_loss_percent : coin?.take_profit_percent) || (isSL ? 0.02 : 0.04);
    const dir = v.side === 'Buy' ? 1 : -1;
    const base = isSL ? (v.mark || v.entry) : v.entry;
    const suggestion = current ?? roundForBot(v.symbol, field, v.side, base * (1 + (isSL ? -dir : dir) * pct)).price;
    const parse = (text) => Number(String(text).replace(',', '.'));
    const value = await askText({
      title: isSL ? (current ? 'Mover el stop loss' : 'Poner el stop loss') : (current ? 'Mover el objetivo (TP)' : 'Poner el objetivo (TP)'),
      subject: `${v.symbol} · ${sideWord(v.side).toLowerCase()} de ${v.size}`, tone: isSL && !current ? 'danger' : 'warn', withAccount: true,
      lines: [
        current ? `Ahora: ${price(v.symbol, current)}.` : isSL ? 'Ahora no tiene stop: su pérdida no tiene límite.' : 'Ahora no tiene objetivo.',
        !current ? `Sugerido con el ${fixed(pct * 100, 1)}% de la configuración de la moneda.` : null,
      ],
      input: {
        label: `${isSL ? 'Stop loss' : 'Objetivo'} (precio)${!isSL && current ? ' · vacío lo quita' : ''}`, value: String(suggestion), numeric: true, suffix: 'USDT',
        allowEmpty: !isSL && !!current,
        validate: (text) => {
          if (!text) return !isSL && current ? null : 'Escribe un precio';
          const n = parse(text);
          if (!(n > 0)) return 'Escribe el precio con punto decimal, sin separador de miles';
          if (line && !validLevel(line, field, roundForBot(v.symbol, field, v.side, n).price, v.mark)) {
            return isSL ? `El stop de un ${dir > 0 ? 'largo' : 'corto'} va ${dir > 0 ? 'por debajo' : 'por encima'} del precio ahora`
              : `El objetivo de un ${dir > 0 ? 'largo' : 'corto'} va ${dir > 0 ? 'por encima' : 'por debajo'} del precio ahora`;
          }
          return null;
        },
        preview: (text) => {
          if (!text) return 'Sin TP: la posición queda solo con su stop.';
          const target = roundForBot(v.symbol, field, v.side, parse(text));
          return `Quedará en ${target.text} (al tick). ${levelPreview(v, field, target.price) || ''}`;
        },
      },
      confirmLabel: (text) => (!isSL && !text ? 'Quitar el TP' : isSL ? (current ? 'Mover el SL' : 'Poner el SL') : 'Guardar el TP'),
    });
    if (value === null) return;
    const confirmed = { confirm: async () => true }; // Ya se confirmó con el precio a la vista
    if (!isSL && value === '') run(v.key, { type: 'remove', line, field: 'takeProfit' }, confirmed);
    else run(v.key, { type: 'move', line, field, price: parse(value), lastPrice: v.mark }, confirmed);
  };

  const noStop = views.filter(v => v.noStop);
  const paused = status?.trading_paused;
  return (
    <div className="ux-scroll ux-cabin">
      <div className="ux-kpis">
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head"><span>Cuenta activa</span>{account.known && <Pill tone={account.real ? 'down' : 'warn'}>{account.label}</Pill>}</div>
          <b className="ux-ellipsis">{account.name || (pulse.overview ? 'Sin cuenta' : 'Leyendo…')}</b>
          <Figure value={balance ? fixed(balance.equity) : '—'} unit="USDT" />
          <span className="ux-small ux-muted">
            {balance ? `Disponible ${fixed(balance.available)} · margen ${fixed(Math.max(0, (balance.equity || 0) - (balance.available || 0)))}`
              : summary.error ? 'Saldo: Bybit no respondió' : 'Leyendo el saldo…'}
          </span>
        </div>
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head"><span>P&L abierto · {open.count === 1 ? '1 posición' : `${open.count} posiciones`}</span></div>
          <Figure value={!pulse.book.at ? '—' : open.count ? signed(open.total) : '0.00'} unit="USDT" toneOf={tone(open.total)} />
          <span className="ux-row ux-gap-8 ux-small">
            {open.bySymbol.slice(0, 3).map(p => <span key={`${p.symbol}${p.side}`}>{p.symbol.replace(/USDT$/, '')} <b className={`ux-tone-${tone(p.pnl)}`}>{signed(p.pnl)}</b></span>)}
            {open.bySymbol.length > 3 && <span className="ux-muted">+{open.bySymbol.length - 3}</span>}
          </span>
          {open.noStop > 0
            ? <span className="ux-row ux-gap-4 ux-small ux-down ux-strong"><IconWarn size={12} />{open.noStop === 1 ? '1 sin stop' : `${open.noStop} sin stop`}</span>
            : <span className="ux-small ux-muted">{!pulse.book.at ? 'Leyendo las posiciones…' : open.count ? 'Todas con stop' : 'Sin posiciones abiertas'}</span>}
        </div>
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head"><span>Hoy, realizado</span></div>
          <div className="ux-row ux-between">
            <Figure value={pulse.trades ? signed(today.pnl) : '—'} unit="USDT" toneOf={tone(today.pnl)} />
            <Sparkline values={today.series} steps tone={tone(today.pnl)} label="P&L de hoy, trade por trade" />
          </div>
          <span className="ux-small ux-muted">
            {today.n === 1 ? '1 trade' : `${today.n} trades`} · {today.wins === 1 ? '1 ganador' : `${today.wins} ganadores`}
            {today.withR ? <> · <b className={`ux-tone-${tone(today.r)}`}>{rText(today.r)}</b></> : null}
          </span>
        </div>
        <button type="button" className="ux-card ux-kpi ux-kpi-button" onClick={() => onGoConfig?.('riesgo')} title="Cambiar el límite del día">
          <div className="ux-kpi-head">
            <span>Riesgo del día</span>
            {risk.share !== null && <b className={risk.share >= 1 ? 'ux-down' : risk.share >= 0.7 ? 'ux-warn-text' : 'ux-muted'}>{Math.round(risk.share * 100)}%</b>}
          </div>
          <Figure value={settings.data ? fixed(risk.used) : '—'} unit={risk.limit > 0 ? `de ${fixed(risk.limit)} USDT` : 'USDT'} />
          {risk.share !== null && (
            <div className="ux-meter"><div className={`ux-meter-fill ${risk.share >= 1 ? 'down' : risk.share >= 0.7 ? 'warn' : ''}`} style={{ width: `${Math.min(100, risk.share * 100)}%` }} /></div>
          )}
          <span className="ux-small ux-muted" title={`${risk.trades} operaciones hoy`}>
            {!settings.data ? (settings.error ? 'El bot no dio su riesgo' : 'Leyendo…')
              : risk.limit > 0 ? `Quedan ${fixed(risk.left)} · vuelve a 0 a medianoche` : `Sin límite diario · ${risk.trades} operaciones`}
          </span>
        </button>
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head">
            <span>Bot</span>
            <Pill tone={!pulse.overview ? 'muted' : paused ? 'warn' : health.bot.state === 'bad' ? 'down' : 'up'}>
              <Dot state={!pulse.overview ? 'unknown' : paused ? 'warn' : health.bot.state} />
              {!pulse.overview ? (pulse.overviewError ? 'Sin respuesta' : 'Leyendo…') : paused ? 'En pausa' : 'Operando'}
            </Pill>
          </div>
          <span className="ux-row ux-gap-6 ux-small" title={health.bybit.text}><Dot state={pulse.overview ? health.bybit.state : 'unknown'} />
            {!pulse.overviewAt ? 'Leyendo el bot…' : pulse.overviewError ? `Sin respuesta · se intentó ${timeAgo(pulse.overviewAt, now)}`
              : `Respondió ${timeAgo(pulse.overviewAt, now)} · ${health.bybit.state === 'ok' ? 'WebSocket conectado' : health.bybit.state === 'unknown' ? 'WebSocket sin dato' : 'WebSocket sin conectar'}`}
          </span>
          {status && !status.credentials_configured
            ? <span className="ux-row ux-gap-6 ux-small ux-down"><Dot state="bad" />Faltan las claves de Bybit</span>
            : (
              <span className="ux-row ux-gap-6 ux-small" title="Desde que arrancó el bot">
                <Dot state={(om.failed_sl_count || 0) + (om.failed_tp_count || 0) > 0 ? 'bad' : 'ok'} />
                {!status ? '…' : om.total_executions !== undefined ? `${om.successful_executions} de ${om.total_executions} órdenes · ${(om.failed_sl_count || 0) + (om.failed_tp_count || 0)} SL o TP fallidos` : 'Sin ejecuciones desde que arrancó'}
              </span>
            )}
          <button type="button" className={`ux-btn ux-btn-xs ${paused ? 'ux-btn-primary' : 'ux-btn-danger'} ux-self-start`} disabled={typeof paused !== 'boolean'}
            onClick={() => askPause(paused)}>
            {paused ? <><IconPlay size={11} />Reanudar…</> : <><IconPause size={11} />Pausar todo…</>}
          </button>
        </div>
      </div>

      <LiveXray active={active} />

      <div className="ux-cabin-main">
        <section className="ux-card ux-section ux-grow" aria-label="Posiciones y órdenes">
          <div className="ux-row ux-gap-10">
            <h2 className="ux-h2">Posiciones y órdenes</h2>
            <span className="ux-small ux-muted">
              {views.length === 1 ? '1 abierta' : `${views.length} abiertas`} · {pending.length === 1 ? '1 orden pendiente' : `${pending.length} órdenes pendientes`}
            </span>
            <span className="ux-grow" />
            <label className="ux-row ux-gap-4 ux-small ux-muted">Ordenar
              <select className="ux-input ux-select-sm" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
              </select>
            </label>
          </div>
          {pulse.book.error && <div className="ux-banner ux-banner-warn">El bot no dio las posiciones: {pulse.book.error}</div>}
          {noStop.slice(0, 2).map(v => (
            <div key={`alarm-${v.key}`} role="alert" className="ux-banner ux-banner-down">
              <IconWarn size={16} />
              <span><b>{v.symbol} no tiene stop.</b> {v.origin?.origin === 'externa' ? 'Es una posición externa (no la abrió el bot) y su pérdida no tiene límite.' : 'Su pérdida no tiene límite.'}</span>
              <span className="ux-grow" />
              <button type="button" className="ux-btn ux-btn-sm ux-btn-danger-solid" disabled={busy === v.key} onClick={() => editLevel(v, 'stopLoss')}>Poner SL…</button>
              <button type="button" className="ux-btn ux-btn-sm ux-btn-danger" disabled={busy === v.key} onClick={() => closePosition(v)}>Cerrar…</button>
            </div>
          ))}
          {views.length === 0 && !pulse.book.error && (
            <EmptyState icon={IconTarget} compact title={pulse.book.at ? 'Sin posiciones abiertas' : 'Leyendo las posiciones del bot…'}
              text={pulse.book.at ? 'Cuando el bot o el panel abran una, aparece aquí con su stop, su objetivo y su P&L.' : null} />
          )}
          <div className="ux-col">
            {views.map(v => (
              <PositionRow key={v.key} v={v} now={now} busy={busy === v.key}
                onSl={() => editLevel(v, 'stopLoss')} onTp={() => editLevel(v, 'takeProfit')} onClose={() => closePosition(v)}
                onChart={() => onOpenChart?.(v.symbol)} />
            ))}
          </div>
          {pending.length > 0 && (
            <div className="ux-col ux-gap-6">
              <div className="ux-strong">Órdenes pendientes <span className="ux-muted ux-normal">· {pending.length}</span></div>
              {pending.map(o => (
                <div key={o.key} className="ux-pending">
                  <b>{o.symbol}</b>
                  <Pill tone={o.side === 'Buy' ? 'up' : 'down'}>{o.label}</Pill>
                  <span>{o.qty} {o.base} a <b>{price(o.symbol, o.price)}</b></span>
                  <span className="ux-muted">SL {o.sl ? price(o.symbol, o.sl) : <span className="ux-down">sin SL</span>} · TP {o.tp ? price(o.symbol, o.tp) : '—'}</span>
                  {o.distPct !== null && <span className="ux-muted">el precio está a {fixed(o.distPct, 1)}%</span>}
                  {o.origin && <OriginTag origin={o.origin.origin} source={o.origin.source} pattern={o.origin.pattern} />}
                  {o.createdAt && <span className="ux-small ux-muted">{timeAgo(o.createdAt, now)}</span>}
                  <span className="ux-grow" />
                  <button type="button" className="ux-btn ux-btn-xs ux-btn-danger" disabled={busy === o.key} onClick={() => cancelOrder(o)}>Cancelar…</button>
                </div>
              ))}
            </div>
          )}
          {/* Las acciones de la cuenta de Alpaca del bot (02/12/2026): solo si el bot tiene una activa */}
          <AlpacaCabin active={active} now={now} />
        </section>

        <section className="ux-card ux-section ux-activity" aria-label="Actividad">
          <ActivityList items={feed} title="Actividad" note="últimas 4 horas" compact now={now} />
          <div className="ux-origins">
            <span>El bot acepta:</span>
            {origins.map(o => (
              <Pill key={o.id} tone={o.on ? 'up' : 'neutral'} title={o.on ? 'Permitido' : 'Bloqueado'}>
                <span className={`ux-tag-dot ${o.on ? 'ux-c-up' : 'ux-c-off'}`} />{o.label}{o.blocked ? ` · ${o.blocked} bloqueada${o.blocked === 1 ? '' : 's'}` : ''}
              </Pill>
            ))}
            <button type="button" className="ux-link ux-push-right" onClick={() => onGoConfig?.('origenes')}>Cambiar</button>
          </div>
        </section>
      </div>
    </div>
  );
}
