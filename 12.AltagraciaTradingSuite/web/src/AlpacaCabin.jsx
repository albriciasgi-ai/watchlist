// La cuenta de Alpaca del bot en la Cabina (02/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 8): las posiciones de acciones
// y sus entradas pendientes, con cerrar, mover el stop o el objetivo y cancelar. Lo lee /api/stocks/exec/alpaca, aunque
// el ejecutor de la suite sea el simulador: lo que haya en la cuenta se ve y se maneja igual. Cada acción pide confirmar
// con la cuenta a la vista y va al bot con su palabra (stock_exec.py). Sin cuenta de Alpaca activa en el bot, no se ve.
import React, { useState } from 'react';
import { postJson } from './api.js';
import { usePoll } from './botPulse.js';
import { signed, timeAgo, tone } from './ux.js';
import { askText, confirmAction, notify } from './uxDialogs.jsx';
import { Figure, Pill, SidePill } from './uxParts.jsx';

const usd = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(2));

export default function AlpacaCabin({ active = true, now = Date.now() }) {
  const [state, refresh] = usePoll(active ? '/api/stocks/exec/alpaca' : null, 5000, active);
  const [busy, setBusy] = useState(null);
  const d = state.data;
  const account = d?.account || {};
  const orders = d?.orders || [];
  if (!d || (!account.active && orders.length === 0)) return null;   // sin cuenta de Alpaca en el bot: nada que mostrar
  const live = String(account.mode || '').toLowerCase() === 'live';
  const where = `Alpaca ${live ? 'LIVE (dinero real)' : 'paper'}${account.name ? ` · ${account.name}` : ''}`;
  const positions = orders.filter(o => o.status === 'open');
  const pending = orders.filter(o => o.status === 'pending');

  const act = async (o, action, extra = {}, done = '') => {
    setBusy(o.id);
    try {
      await postJson(`/api/stocks/exec/alpaca/${encodeURIComponent(o.id)}/${action}`, extra);
      notify({ tone: 'ok', title: done });
    } catch (e) {
      notify({ tone: 'bad', title: 'No se pudo.', text: e.message });
    } finally {
      setBusy(null);
      refresh();
    }
  };
  const subject = (o) => `${o.symbol} · ${o.side === 'long' ? 'largo' : 'corto'} de ${o.qty}`;
  const close = async (o) => {
    if (!(await confirmAction({ title: 'Cerrar la posición a mercado', subject: subject(o), tone: 'danger', danger: true, account: false,
      lines: [`Cuenta: ${where}.`, 'Antes se cancelan su stop y su objetivo.', o.pnl !== null && o.pnl !== undefined ? `P&L ahora: ${signed(o.pnl)} USD.` : null],
      confirmLabel: 'Cerrar' }))) return;
    act(o, 'close', {}, `${o.symbol} cerrada.`);
  };
  const cancel = async (o) => {
    if (!(await confirmAction({ title: 'Cancelar la orden de entrada', subject: subject(o), tone: 'warn', account: false,
      lines: [`Cuenta: ${where}.`, `Limit a ${usd(o.entry_req)} con su stop y su objetivo.`], confirmLabel: 'Cancelar la orden' }))) return;
    act(o, 'cancel', {}, `Orden de ${o.symbol} cancelada.`);
  };
  const move = async (o, field) => {
    const isStop = field === 'stop';
    const current = isStop ? o.stop : o.target;
    const dir = o.side === 'long' ? 1 : -1;
    const value = await askText({
      title: isStop ? 'Mover el stop' : current ? 'Mover el objetivo' : 'Poner el objetivo', subject: subject(o), tone: 'warn', account: false,
      lines: [`Cuenta: ${where}.`, current ? `Ahora: ${usd(current)}.` : 'Ahora no tiene objetivo.', 'Va al centavo. Se reemplaza su pata en Alpaca.'],
      input: {
        label: `${isStop ? 'Stop' : 'Objetivo'} (precio)${!isStop && current ? ' · vacío lo quita' : ''}`, value: current ? String(current) : '',
        numeric: true, suffix: 'USD', allowEmpty: !isStop && !!current,
        validate: (text) => {
          if (!text) return !isStop && current ? null : 'Escribe un precio';
          const n = Number(String(text).replace(',', '.'));
          if (!(n > 0)) return 'Escribe el precio con punto decimal';
          const last = o.last_price;
          if (last && (isStop ? (n - last) * dir >= 0 : (n - last) * dir <= 0)) {
            return isStop ? `El stop de un ${dir > 0 ? 'largo' : 'corto'} va ${dir > 0 ? 'por debajo' : 'por encima'} del precio ahora (${usd(last)})`
              : `El objetivo de un ${dir > 0 ? 'largo' : 'corto'} va ${dir > 0 ? 'por encima' : 'por debajo'} del precio ahora (${usd(last)})`;
          }
          return null;
        },
      },
      confirmLabel: (text) => (!isStop && !text ? 'Quitar el objetivo' : 'Guardar'),
    });
    if (value === null) return;
    const price = value === '' ? 0 : Number(String(value).replace(',', '.'));
    act(o, 'move', { field, price }, `${o.symbol}: ${isStop ? 'stop' : 'objetivo'} ${price ? `en ${usd(price)}` : 'quitado'}.`);
  };

  return (
    <div className="ux-col ux-gap-6">
      <div className="ux-row ux-gap-8">
        <span className="ux-strong">Acciones · Alpaca</span>
        <Pill tone={live ? 'down' : 'warn'}>{live ? 'LIVE' : 'PAPER'}</Pill>
        <span className="ux-small ux-muted">
          {account.name || ''} · {positions.length === 1 ? '1 posición' : `${positions.length} posiciones`} · {pending.length === 1 ? '1 orden pendiente' : `${pending.length} órdenes pendientes`}
          {d.suite_executor !== 'bot' ? ' · el panel de acciones de la suite manda al simulador' : ''}
        </span>
      </div>
      {d.error && <div className="ux-banner ux-banner-warn">El bot no dio la cuenta de Alpaca: {d.error}</div>}
      {positions.map(o => (
        <div key={o.id} className="ux-pending">
          <b>{o.symbol}</b><SidePill side={o.side === 'long' ? 'Buy' : 'Sell'} />
          <span>{o.qty} acciones · entrada <b>{usd(o.fill_price)}</b> · ahora {usd(o.last_price)}</span>
          <span className="ux-muted">SL {o.stop ? usd(o.stop) : <span className="ux-down">sin SL</span>} · TP {o.target ? usd(o.target) : '—'}</span>
          <Figure value={o.pnl === null || o.pnl === undefined ? '—' : signed(o.pnl)} unit="USD" toneOf={tone(o.pnl)} size="md" />
          <span className="ux-grow" />
          <button type="button" className="ux-btn ux-btn-xs" disabled={busy === o.id} onClick={() => move(o, 'stop')}>Mover SL</button>
          <button type="button" className="ux-btn ux-btn-xs" disabled={busy === o.id} onClick={() => move(o, 'target')}>{o.target ? 'TP' : 'Poner TP'}</button>
          <button type="button" className="ux-btn ux-btn-xs ux-btn-danger" disabled={busy === o.id} onClick={() => close(o)}>Cerrar…</button>
        </div>
      ))}
      {pending.map(o => (
        <div key={o.id} className="ux-pending">
          <b>{o.symbol}</b>
          <Pill tone={o.side === 'long' ? 'up' : 'down'}>{o.side === 'long' ? 'Limit compra' : 'Limit venta'}</Pill>
          <span>{o.qty} acciones a <b>{usd(o.entry_req)}</b></span>
          <span className="ux-muted">SL {usd(o.stop)} · TP {usd(o.target)}</span>
          {o.placed_at && <span className="ux-small ux-muted">{timeAgo(Number(o.placed_at) || Date.parse(o.placed_at), now)}</span>}
          <span className="ux-grow" />
          <button type="button" className="ux-btn ux-btn-xs ux-btn-danger" disabled={busy === o.id} onClick={() => cancel(o)}>Cancelar…</button>
        </div>
      ))}
      {positions.length === 0 && pending.length === 0 && <span className="ux-small ux-muted">Sin posiciones ni órdenes de acciones en {where}.</span>}
    </div>
  );
}
