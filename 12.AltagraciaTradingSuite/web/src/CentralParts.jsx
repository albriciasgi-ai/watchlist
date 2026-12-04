// Piezas de los Semáforos (29/11/2026, fase 4 del rediseño): las luces de cada capa, la celda del mapa, el menú de una
// fila, el cajón lateral, el formulario del ticket de la semiautomática y lo que pasa al dejarlo listo. Los colores
// salen del estilo elegido (variables --ux-* de uxTheme.js); las cuentas, de central.js y centralBoard.js.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { EXIT_LIMITS } from '@app1/components/kitchen/kitchenDoc.js';
import { postJson } from './api.js';
import { TICKET_DEFAULT, accountRule, gapsText, sideText, ticketFromExit, ticketText } from './central.js';
import { closeText, signalAction } from './centralBoard.js';
import { accountInfo, clockText } from './ux.js';
import { bookAccount } from './botBook.js';
import { confirmAction, notify } from './uxDialogs.jsx';
import { IconX } from './uxIcons.jsx';
import { Pill, Segmented } from './uxParts.jsx';

export const CONFIRM = 'ARMAR_SEMIAUTOMATICA';

// ---------- Luces ----------
/** Un círculo de contexto o de zona: 'on' lleno, 'near' claro, 'off' vacío; 'none' (la capa no está) dice «no tiene» */
export function Light({ kind, state, title }) {
  if (state === 'none') return <span className="ux-faint ux-small" title={title}>no tiene</span>;
  if (state === 'wait') return <span className="ux-faint ux-small" title={title}>…</span>;
  return <span className={`ux-light ${kind} ${state}`} title={title} aria-label={title} />;
}

/** Los cuadros de los pasos del gatillo, con «k/n» */
export function Steps({ steps, text }) {
  if (!steps.length) return <span className="ux-faint ux-small">—</span>;
  return (
    <span className="ux-row ux-gap-4" style={{ gap: 3 }}>
      {steps.map((step, i) => <span key={i} className={`ux-sq ${step.state}`} title={step.text} aria-label={step.text} />)}
      <span className="ux-small ux-step-text" style={{ marginLeft: 2 }}>{text}</span>
    </span>
  );
}

/** El triángulo de la señal: hacia arriba un largo y hacia abajo un corto, como en el gráfico */
export function Triangle({ side, state = 'on', size = 15, title }) {
  const down = side < 0;
  return (
    <svg width={size} height={size - 2} viewBox="0 0 16 14" role="img" aria-label={title || (down ? 'corto' : 'largo')}>
      {title && <title>{title}</title>}
      <polygon points={down ? '2,1.5 14,1.5 8,12.5' : '2,12.5 14,12.5 8,1.5'} className={`ux-tri-${state}`} strokeLinejoin="round" />
    </svg>
  );
}

export const SideWord = ({ side }) => (
  <span className={side > 0 ? 'ux-up ux-strong' : 'ux-down ux-strong'}>{side > 0 ? '▲ largo' : '▼ corto'}</span>
);

// ---------- Mapa ----------
export const STAGE_LEGEND = [['signal', 'señal'], ['near', 'a punto'], ['trigger', 'gatillo'], ['zone', 'en la zona'], ['close', 'cerca'],
  ['context', 'contexto'], ['far', 'lejos']];

/** Una celda del mapa: la etapa más avanzada de esa estrategia en esa moneda. Sin armar ahí, «—» */
export function StageCell({ cell, title, onClick }) {
  if (!cell) return <span className="ux-stage ux-stage-none" title="No está armada en esta moneda">—</span>;
  return (
    <button type="button" className={`ux-stage ux-stage-${cell.stage}`} title={title} onClick={onClick}>{cell.label}</button>
  );
}

// ---------- Menú de una fila ----------
/**
 * Un menú que se abre junto a su botón, por encima de todo (la lista se desplaza): items [{ label, text?, onClick,
 * danger?, sep? }]. Se cierra con un clic afuera, Escape o al desplazar
 */
export function RowMenu({ items, label = 'Más acciones' }) {
  const [pos, setPos] = useState(null);   // { rect, top, placed }: abajo del botón, o arriba si no cabe
  const button = useRef(null);
  const menu = useRef(null);
  useLayoutEffect(() => {
    if (!pos || pos.placed || !menu.current) return;
    const h = menu.current.offsetHeight;
    const below = pos.rect.bottom + 4;
    setPos({ ...pos, top: below + h > window.innerHeight - 8 ? Math.max(8, pos.rect.top - 4 - h) : below, placed: true });
  }, [pos]);
  useEffect(() => {
    if (!pos) return undefined;
    const close = (e) => { if (!menu.current?.contains(e.target) && !button.current?.contains(e.target)) setPos(null); };
    const key = (e) => { if (e.key === 'Escape') setPos(null); };
    const scroll = (e) => { if (!menu.current?.contains(e.target)) setPos(null); };
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [pos]);
  const toggle = () => {
    if (pos) { setPos(null); return; }
    const r = button.current.getBoundingClientRect();
    setPos({ rect: { top: r.top, bottom: r.bottom, right: r.right }, top: r.bottom + 4, placed: false });
  };
  return (
    <>
      <button ref={button} type="button" className="ux-dots-btn" aria-label={label} title={label} aria-expanded={!!pos} onClick={toggle}>⋯</button>
      {pos && (
        <div ref={menu} className="ux-menu ux-menu-fixed" role="menu"
          style={{ top: pos.top, right: Math.max(8, window.innerWidth - pos.rect.right), visibility: pos.placed ? 'visible' : 'hidden' }}>
          {items.filter(Boolean).map((item, i) => (item.sep ? <div key={`s${i}`} className="ux-menu-sep" /> : (
            <button key={item.label} type="button" role="menuitem" className={`ux-menu-item ${item.danger ? 'danger' : ''}`}
              onClick={() => { setPos(null); item.onClick(); }}>
              <b>{item.label}</b>{item.text && <span className="ux-muted ux-small">{item.text}</span>}
            </button>
          )))}
        </div>
      )}
    </>
  );
}

// ---------- Cajón lateral ----------
export function Drawer({ title, sub, onClose, footer, children }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="ux-drawer-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="ux-card ux-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ux-editor-head">
          <div className="ux-col ux-grow ux-gap-2"><b className="ux-h3">{title}</b>{sub && <span className="ux-small ux-muted">{sub}</span>}</div>
          <button type="button" className="ux-icon-btn" aria-label="Cerrar" onClick={onClose}><IconX size={14} /></button>
        </div>
        <div className="ux-editor-body">{children}</div>
        {footer && <div className="ux-editor-foot">{footer}</div>}
      </aside>
    </div>
  );
}

// ---------- Ticket ----------
const LIMIT = { amount: EXIT_LIMITS.amount, atr: EXIT_LIMITS.atr, buf: EXIT_LIMITS.buf, rr: EXIT_LIMITS.rr };
const FIELD_NAMES = { amount: 'El monto', atr: 'El ATR del stop', buf: 'El aire', rr: 'El objetivo' };

/** Lo que no deja guardar un ticket, o null */
export function ticketProblem(form) {
  for (const key of Object.keys(LIMIT)) {
    const [, lo, hi] = LIMIT[key];
    const v = form[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) return `${FIELD_NAMES[key]} va de ${lo} a ${hi.toLocaleString('en-US')}`;
  }
  return null;
}

/** Un ticket nuevo: la salida guardada en la cocina y, de lados, los de la estrategia (una de solo cortos, solo cortos) */
export const blankTicket = (exit, side = 'both') => ({ ...TICKET_DEFAULT, ...ticketFromExit(exit), sides: ['long', 'short'].includes(side) ? side : 'both' });

const STOPS = [['atr', 'A N ATR de la entrada'], ['candle', 'Detrás de la vela de la señal'], ['zone', 'En el borde lejano de la zona'], ['swing', 'En el swing anterior']];

/**
 * En firme o de prueba (04/12/2026, pedido del usuario): los trades de prueba salen marcados en el journal, no cuentan
 * en los análisis y se eligen todos juntos con el filtro «De prueba» para borrarlos
 */
export function TestChoice({ value, onChange, what = 'Sus trades' }) {
  return (
    <label className="ux-field">{what}
      <Segmented items={[['firm', 'En firme'], ['test', 'De prueba']]} value={value ? 'test' : 'firm'} onChange={v => onChange(v === 'test')} label={what} />
      {value && <span className="ux-small ux-muted">Salen marcados «PRUEBA» en el journal y no cuentan en los análisis. Siguen siendo órdenes de verdad en la cuenta activa.</span>}
    </label>
  );
}

/** Los campos del ticket: qué lados opera, el tamaño, el stop y el objetivo */
export function TicketForm({ form, onChange }) {
  const set = (key, value) => onChange({ ...form, [key]: value });
  const number = (key, suffix, step = 0.1) => (
    <span className="ux-input-wrap">
      <input type="number" className="ux-input" step={step} value={Number.isFinite(form[key]) ? form[key] : ''}
        onChange={e => set(key, e.target.value === '' ? NaN : Number(e.target.value))} />
      {suffix && <span className="ux-input-suffix">{suffix}</span>}
    </span>
  );
  const usesBuf = form.stop !== 'atr';
  return (
    <div className="ux-col ux-gap-10">
      <label className="ux-field">Opera
        <Segmented items={[['both', 'Largos y cortos'], ['long', 'Solo largos'], ['short', 'Solo cortos']]} value={form.sides} onChange={v => set('sides', v)} label="Lados que opera" />
      </label>
      <TestChoice value={!!form.test} onChange={v => set('test', v)} />
      <div className="ux-ticket-grid">
        <label className="ux-field">Tamaño
          <select className="ux-input" value={form.sizeMode} onChange={e => set('sizeMode', e.target.value)}>
            <option value="risk">Por riesgo</option>
            <option value="fixed">Monto fijo</option>
          </select>
        </label>
        <label className="ux-field">{form.sizeMode === 'risk' ? 'Arriesga (en el stop, con comisiones)' : 'Posición de'}{number('amount', 'USDT', 1)}</label>
        <label className="ux-field">Stop
          <select className="ux-input" value={form.stop} onChange={e => set('stop', e.target.value)}>
            {STOPS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
        </label>
        <label className="ux-field">{form.stop === 'atr' ? 'Distancia del stop' : 'Si no se puede: a'}{number('atr', 'ATR')}</label>
        <label className="ux-field" style={{ opacity: usesBuf ? 1 : 0.55 }}>Aire detrás del stop{number('buf', 'ATR', 0.05)}</label>
        <label className="ux-field">Objetivo{number('rr', 'R')}</label>
      </div>
      <span className="ux-small ux-muted ux-note">
        El stop en la zona, en el swing o detrás de la vela vuelve al de ATR si no hay zona o swing, o si queda del lado equivocado, y nunca queda a
        menos de 0.25 ATR de la entrada. La entrada es a mercado, al precio del momento. En las monedas, lo que se arriesga incluye
        la comisión de entrada y la de salida (0.055% cada una); el deslizamiento no se puede saber antes.
      </span>
    </div>
  );
}

/** Lo que pasa con un ticket listo, para leerlo antes de guardarlo. real: el permiso de operar en Real (02/12) */
export function TicketPlan({ form, autoOn, coins = 1, real = false }) {
  const account = accountInfo(bookAccount());
  return (
    <div className="ux-plan">
      <b>Lo que va a pasar</b>
      <span>• {ticketText(form)}.</span>
      <span>• Con la semiautomática encendida, cada señal {form.sides === 'long' ? 'de largo ' : form.sides === 'short' ? 'de corto ' : ''}
        que pase los frenos envía sola una orden a mercado{coins > 1 ? ` (en cualquiera de sus ${coins} monedas)` : ''} a{' '}
        {account.known ? <b className={account.real ? 'ux-text-real' : 'ux-text-demo'}>{account.label}{account.name ? ` · ${account.name}` : ''}</b> : 'la cuenta activa del bot'},
        con este stop y este objetivo.</span>
      <span>• {accountRule(real, account)}</span>
      {!autoOn && <span>• La semiautomática está apagada: nada se envía hasta encenderla en el tablero.</span>}
      <span>• Vale hasta que lo quites. Ninguna estrategia ha pasado las tres fases del backtesting global.</span>
    </div>
  );
}

/** Pide confirmar un ticket listo (puede mover dinero). real: el permiso de operar en Real (02/12) */
export const confirmTicket = (title, subject, form, coins = 1, real = false) => confirmAction({
  title, subject, tone: 'warn', withAccount: true, confirmLabel: coins > 1 ? `Dejar listos ${coins} tickets` : 'Dejar listo',
  lines: [
    `${ticketText(form)}.`,
    `Con la semiautomática encendida, cada señal que pase los frenos envía SOLA una orden a mercado al bot${coins > 1 ? `, en cualquiera de sus ${coins} monedas` : ''}, en la cuenta activa.`,
    accountRule(real, accountInfo(bookAccount())),
    'Vale hasta que lo quites. Ninguna estrategia ha pasado las tres fases del backtesting global.',
  ],
});

/** Guarda un ticket: listo (con la palabra) o apagado (sin ella: no opera) */
export async function saveTicket(arm, symbol, form, on = true) {
  return postJson('/api/central/auto/ticket', { ...TICKET_DEFAULT, ...form, arm, symbol, on, ...(on ? { confirm: CONFIRM } : {}) });
}

// ---------- La automática (02/12) ----------
export const CONFIRM_AUTO = 'ARMAR_AUTOMATICA';

/**
 * Pide confirmar la automática de una estrategia armada (mueve dinero en todas sus monedas). exitText: su salida en
 * palabras; keep: las monedas que tienen ticket y siguen con él; autoOn: el interruptor general; real: el permiso de
 * operar en Real
 */
export const confirmAutomatic = ({ title = 'Encender la automática', subject, v, exitText, coins = 1, keep = 0, autoOn = true, real = false }) => confirmAction({
  title, subject, tone: 'warn', withAccount: true, confirmLabel: 'Encender la automática',
  lines: [
    `Con la salida de la versión ${v}: ${exitText}.`,
    `Cada señal que pase los frenos envía SOLA una orden a mercado al bot${coins > 1 ? `, en cualquiera de sus ${coins} monedas` : ''}, en la cuenta activa.`,
    accountRule(real, accountInfo(bookAccount())),
    keep > 0 ? `${keep === 1 ? 'La moneda con ticket sigue con su ticket' : `Las ${keep} monedas con ticket siguen con su ticket`}: quítalo para que use la salida de la estrategia.` : '',
    autoOn ? '' : 'El interruptor general (la semiautomática) está apagado: nada se envía hasta encenderlo en el tablero.',
    'Vale hasta que la apagues. Ninguna estrategia ha pasado las tres fases del backtesting global.',
  ],
});

/** Enciende (con la palabra) o apaga la automática de una estrategia armada */
export async function saveAutomatic(arm, on = true, test = false) {
  return postJson('/api/central/auto/strategy', { arm, on, ...(on ? { confirm: CONFIRM_AUTO, test: !!test } : {}) });
}

// ---------- Demo o Real y las monedas del bot (02/12) ----------
export const CONFIRM_REAL = 'OPERAR_EN_REAL';
const CONFIG_WORD = 'CAMBIAR_CONFIG';
// Lo que se pone al agregar una moneda al bot desde aquí. Las órdenes de la central llevan su cantidad, su stop y su
// objetivo: del bot solo cuentan el apalancamiento (lo fija en Bybit con la primera orden) y los lados permitidos
export const BOT_COIN = { risk: 10, slPct: 1, tpPct: 2, lev: 10 };

/**
 * Agrega al bot las monedas que le faltan (sin configurar, con «Ambos lados») y deja con «Ambos lados» las desactivadas
 * o de un solo lado, con su confirmación. gaps: los de central.botGaps o chosenGaps. Devuelve true si cambió algo
 */
export async function addCoinsToBot(gaps) {
  const list = (gaps || []).filter(g => g?.symbol);
  if (!list.length) return false;
  const missing = list.filter(g => g.why === 'missing');
  const sided = list.filter(g => g.why !== 'missing');
  const names = (list_) => list_.map(g => g.symbol.replace(/USDT$/, '')).join(', ');
  const ok = await confirmAction({
    title: missing.length ? 'Agregar las monedas al bot' : 'Operar las monedas en el bot', tone: 'warn', account: false,
    confirmLabel: missing.length && !sided.length ? `Agregar ${missing.length === 1 ? 'la moneda' : `las ${missing.length}`}` : 'Guardar en el bot',
    lines: [
      missing.length ? `Agrega ${names(missing)} con apalancamiento ${BOT_COIN.lev}x y «Ambos lados».` : '',
      sided.length ? `${gapsText(sided, 12)} ${sided.length === 1 ? 'pasa' : 'pasan'} a «Ambos lados».` : '',
      `Las órdenes de la central llevan su cantidad, su stop y su objetivo: el riesgo, el stop y el objetivo de la moneda en el bot (${BOT_COIN.risk} USDT, ${BOT_COIN.slPct}% y ${BOT_COIN.tpPct}%) son para las alertas de otras apps. Se cambian en Bot › Configuración › Monedas.`,
      'El apalancamiento lo fija el bot en Bybit con la primera orden de cada moneda, en la cuenta activa.',
    ],
  });
  if (!ok) return false;
  const failed = [];
  let done = 0;
  for (const gap of list) {
    try {
      if (gap.why === 'missing') {
        await postJson('/api/bot/config/add', {
          symbol: gap.symbol, risk_amount: BOT_COIN.risk, stop_loss_percent: BOT_COIN.slPct / 100, take_profit_percent: BOT_COIN.tpPct / 100,
          leverage: BOT_COIN.lev, confirm: CONFIG_WORD,
        });
      }
      await postJson('/api/bot/directions/update', { symbol: gap.symbol, direction: 'BOTH', confirm: CONFIG_WORD });
      done += 1;
    } catch (error) {
      failed.push(`${gap.symbol}: ${error.message}`);
    }
  }
  notify({ tone: failed.length ? 'bad' : 'ok', title: failed.length ? `En el bot: ${done} de ${list.length}` : `${done === 1 ? 'La moneda queda' : `Las ${done} monedas quedan`} en el bot con «Ambos lados»`,
    text: failed.length ? `No se pudo: ${failed[0]}${failed.length > 1 ? ` (y ${failed.length - 1} más)` : ''}.` : '', ms: failed.length ? 12000 : 6000 });
  return done > 0;
}

/** El aviso de las monedas que el bot no opera, con el botón para agregarlas. Nada si no falta ninguna */
export function BotGapsNote({ gaps, what = 'Con ticket o en automática', onDone, style }) {
  const [busy, setBusy] = useState(false);
  if (!gaps?.length) return null;
  const add = async () => {
    setBusy(true);
    try {
      if (await addCoinsToBot(gaps)) onDone?.();
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="ux-row ux-gap-8 ux-wrap ux-small" role="status" style={style}>
      <span className="ux-warn-text" style={{ whiteSpace: 'normal' }}>
        ⚠ {what}, el bot no opera {gapsText(gaps)}: {gaps.length === 1 ? 'sus órdenes' : 'las órdenes de esas monedas'} se rechazarían.
      </span>
      <button type="button" className="ux-btn ux-btn-xs" disabled={busy} onClick={add}
        title="Las agrega al bot con «Ambos lados» (o les da «Ambos lados»), con su confirmación">Agregarlas al bot…</button>
    </span>
  );
}

/** El cajón del ticket de una estrategia armada en una moneda (desde el tablero). real: el permiso de operar en Real */
export function TicketDrawer({ target, ticket, exit, side, autoOn, real = false, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({ ...(ticket ? { ...ticket } : blankTicket(exit, side)) }));
  const [busy, setBusy] = useState(false);
  const problem = ticketProblem(form);
  const subject = `«${target.name}» v${target.v} · ${target.symbol} · ${target.tf}`;
  const run = async (fn, done) => {
    setBusy(true);
    try {
      await fn();
      notify({ tone: 'ok', title: done });
      onSaved();
    } catch (error) {
      notify({ tone: 'bad', title: 'No se pudo', text: error.message });
    } finally {
      setBusy(false);
    }
  };
  const ready = async () => {
    if (!(await confirmTicket(ticket?.on ? 'Cambiar el ticket' : 'Dejar listo el ticket', subject, form, 1, real))) return;
    run(() => saveTicket(target.arm, target.symbol, form, true), `Ticket listo: ${target.symbol}`);
  };
  const off = () => run(() => saveTicket(target.arm, target.symbol, form, false), `Ticket guardado apagado: ${target.symbol}`);
  const drop = async () => {
    const ok = await confirmAction({ title: 'Quitar el ticket', subject, tone: 'warn', confirmLabel: 'Quitar',
      lines: ['Sus señales solo avisarán: no se envía ninguna orden.', 'La estrategia sigue armada.'] });
    if (ok) run(() => postJson('/api/central/auto/ticket/off', { arm: target.arm, symbol: target.symbol }), `Ticket quitado: ${target.symbol}`);
  };
  return (
    <Drawer title={ticket ? 'Ticket de la semiautomática' : 'Poner un ticket'} sub={subject} onClose={onClose}
      footer={(
        <>
          {ticket && <button type="button" className="ux-btn ux-btn-danger" disabled={busy} onClick={drop}>Quitar</button>}
          <span className="ux-grow" />
          <button type="button" className="ux-btn" disabled={busy || !!problem} onClick={off}
            title="Queda escrito pero no opera: las señales solo avisan">Guardar apagado</button>
          <button type="button" className="ux-btn ux-btn-primary" disabled={busy || !!problem} onClick={ready}>Dejar listo…</button>
        </>
      )}>
      <span className="ux-small ux-muted ux-note">
        El ticket es la orden que sale si esta estrategia da señal en esta moneda. Sin ticket, o apagado, una señal solo avisa.
        {ticket ? ` Ahora está ${ticket.on ? 'listo' : 'apagado'}.` : ' Parte de la salida que guardaste en la cocina.'}
      </span>
      <TicketForm form={form} onChange={setForm} />
      {problem ? <span className="ux-small ux-down">{problem}</span> : <TicketPlan form={form} autoOn={autoOn} real={real} />}
    </Drawer>
  );
}

// ---------- Señales ----------
/** Una señal de hoy como tarjeta: moneda, marco y lado, la estrategia con el cierre, y lo que se hizo con ella */
export function SignalCard({ signal, onClick }) {
  const action = signalAction(signal);
  return (
    <button type="button" className="ux-sig-card" onClick={onClick} title="Abrir en el gráfico, en su marco">
      <span className="ux-row ux-gap-6">
        <Triangle side={signal.side} size={13} />
        <b>{signal.symbol}</b><span className="ux-muted">{signal.tf} · {sideText(signal.side)}</span>
        <span className="ux-grow" /><span className="ux-small ux-muted">{clockText(signal.known_at)}</span>
      </span>
      <span className="ux-small ux-muted ux-ellipsis">{signal.name} v{signal.v} · cierre {closeText(signal.close)}</span>
      <span className="ux-row ux-gap-6" style={{ flexWrap: 'wrap' }}>
        <Pill tone={action.tone}>{action.pill}</Pill>
        <span className="ux-small ux-muted ux-ellipsis" style={{ whiteSpace: 'normal' }}>{action.text}{action.phone ? ' · avisó al celular' : ''}</span>
      </span>
    </button>
  );
}

/** Las señales por día, de la más vieja a la de hoy, como barras */
export function DayBars({ values, label }) {
  const max = Math.max(1, ...values);
  return (
    <span className="ux-daybars" role="img" aria-label={label} title={label}>
      {values.map((v, i) => <span key={i} className={v ? '' : 'zero'} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />)}
    </span>
  );
}
