import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { orderPreview, priceAtPercent, AUTO_ENTRY_DISTANCE } from '@app1/components/backtesting/orderPlan.js';
import AnalysisLevels from '@app1/components/backtesting/AnalysisLevels.jsx';
import { chosenLabel, dropLevels, knownLevels } from '@app1/components/indicators/analysisLevels.js';
import { getJson, postJson } from './api.js';
import TapePanel from './TapePanel.jsx';
import { execInfo, runSimAction, simLinesFor, subscribeSim, simBook } from './simBook.js';

/**
 * El panel de trading de acciones (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 3): órdenes SIMULADAS en diferido, sin
 * dinero. Mismo formulario que el de cripto (caja TP/SL del gráfico, monto fijo o por riesgo, tipo automático), pero va
 * al simulador de la suite (/api/stocks/sim), que la llena con los trades reales que siguen al reloj. Nunca va al bot de
 * Bybit ni a Alpaca. Acciones enteras; costo de 0.02 % por lado; «cerrar antes del cierre» de fábrica.
 * Pestañas: Trading, Posición y Cinta (la del núcleo, como en la fase 2).
 */

const SIZE_KEY = 'suite_stock_order_size';
const EOD_KEY = 'suite_stock_order_eod';
const fmt = (value, digits = 2) => (value === null || value === undefined || !Number.isFinite(value) ? '—' : value.toFixed(digits));
const cents = (v) => Math.round(v * 100) / 100;
const boxKey = (b) => `${b.entryPrice}|${b.slPrice}|${b.tpPrice}`;
const REASONS = { target: 'objetivo', stop: 'stop', manual: 'a mano', eod: 'antes del cierre' };

function loadSize() {
  try {
    return { mode: 'risk', fixed: '1000', risk: '20', ...(JSON.parse(localStorage.getItem(SIZE_KEY)) || {}) };
  } catch {
    return { mode: 'risk', fixed: '1000', risk: '20' };
  }
}

function SimPositionCard({ line, order, price, onAction }) {
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');
  const last = Number.isFinite(price) && price > 0 ? price : null;
  const pnl = last ? (last - line.entry) * line.size * (line.side === 'Buy' ? 1 : -1) : null;
  const value = (text) => Number(String(text).replace(',', '.'));
  const move = (field, text) => onAction({ type: 'move', line, field, price: value(text), lastPrice: last });
  return (
    <div className="control-section">
      <div>
        <b className={line.side === 'Buy' ? 'pos' : 'neg'}>{line.side === 'Buy' ? 'LONG' : 'SHORT'}</b> · {line.size} acc. · entrada {fmt(line.entry)}
        {pnl !== null && <> · <b className={pnl >= 0 ? 'pos' : 'neg'}>{pnl >= 0 ? '+' : '−'}{Math.abs(pnl).toFixed(2)} USD</b></>}
      </div>
      <div className="price-hint">
        SL {fmt(line.stopLoss)} · TP {line.takeProfit ? fmt(line.takeProfit) : '—'}
        {order?.eod ? ' · cierra antes del cierre' : ' · pasa la noche'}
        {order?.fill_source === 'velas' ? ' · con velas de 1 minuto' : ''}
        {order?.pending_actions?.length ? ' · cambio en camino…' : ''}
      </div>
      <div className="suite-add-coin">
        <input className="suite-input" style={{ width: 80 }} placeholder="SL nuevo" value={sl} onChange={(e) => setSl(e.target.value)} />
        <button type="button" className="suite-btn" disabled={!(value(sl) > 0)} onClick={() => move('stopLoss', sl)}>Mover SL…</button>
        <input className="suite-input" style={{ width: 80 }} placeholder="TP nuevo" value={tp} onChange={(e) => setTp(e.target.value)} />
        <button type="button" className="suite-btn" disabled={!(value(tp) > 0)} onClick={() => move('takeProfit', tp)}>{line.takeProfit ? 'Mover TP…' : 'Poner TP…'}</button>
        {line.takeProfit && <button type="button" className="suite-btn" onClick={() => onAction({ type: 'remove', line, field: 'takeProfit' })}>Quitar TP…</button>}
        <button type="button" className="suite-btn" onClick={() => onAction({ type: 'close', line, lastPrice: last })}>Cerrar posición…</button>
      </div>
    </div>
  );
}

export default function StockTradingPanel({ symbol, shapes, active, onClose, onDecision, tapeMin, onTapeMin }) {
  const [tab, setTab] = useState('trading');
  const [price, setPrice] = useState(null);
  const [delayedNote, setDelayedNote] = useState(null);
  const [, setVersion] = useState(0);
  const [orderType, setOrderType] = useState('auto');
  const [manualSide, setManualSide] = useState('long');
  const [useBox, setUseBox] = useState(true);
  const [size, setSize] = useState(loadSize);
  const [eod, setEod] = useState(() => localStorage.getItem(EOD_KEY) !== '0');
  const [slPct, setSlPct] = useState('');
  const [tpPct, setTpPct] = useState('');
  const [entryText, setEntryText] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [posNotice, setPosNotice] = useState(null);
  const touched = useRef(new Map());

  useEffect(() => {
    try { localStorage.setItem(SIZE_KEY, JSON.stringify(size)); } catch { /* sin almacenamiento */ }
  }, [size]);
  useEffect(() => {
    try { localStorage.setItem(EOD_KEY, eod ? '1' : '0'); } catch { /* sin almacenamiento */ }
  }, [eod]);
  useEffect(() => subscribeSim(() => setVersion(v => v + 1)), []);
  useEffect(() => {
    let alive = true;
    setPrice(null);
    setResult(null);
    setPosNotice(null);
    const readPrice = () => getJson(`/api/ticker/${symbol}`)
      .then(d => { if (alive) { setPrice(d.price); setDelayedNote(d.delayed ? 'precio al reloj en diferido' : null); } })
      .catch(() => {});
    readPrice();
    const timer = setInterval(readPrice, 2000);
    return () => { alive = false; clearInterval(timer); };
  }, [symbol]);

  const box = useMemo(() => {
    const now = Date.now();
    const boxes = (shapes || []).filter(s => s && s.type === 'tpsl' && s.entryPrice > 0 && s.slPrice > 0 && s.tpPrice > 0);
    boxes.forEach((b, i) => {
      const seen = touched.current.get(b.id);
      if (!seen) touched.current.set(b.id, { key: boxKey(b), at: now - (boxes.length - i) });
      else if (seen.key !== boxKey(b)) touched.current.set(b.id, { key: boxKey(b), at: now });
    });
    const latest = boxes.sort((a, b) => touched.current.get(a.id).at - touched.current.get(b.id).at).pop();
    if (!latest) return null;
    return { id: latest.id, entryPrice: latest.entryPrice, slPrice: latest.slPrice, tpPrice: latest.tpPrice, side: latest.tpPrice < latest.entryPrice ? 'short' : 'long' };
  }, [shapes]);

  const usingBox = !!box && useBox;
  const side = usingBox ? box.side : manualSide;
  let entry = null;
  if (usingBox) entry = box.entryPrice;
  else if (orderType === 'limit' || orderType === 'stop') entry = parseFloat(entryText);
  else entry = price;
  let finalType = null;
  if (entry > 0 && price > 0) {
    if (orderType !== 'auto') finalType = orderType;
    else if (Math.abs(entry - price) <= price * AUTO_ENTRY_DISTANCE) finalType = 'market';
    else finalType = (side === 'long' ? entry < price : entry > price) ? 'limit' : 'stop';
  }
  const refPrice = finalType === 'market' ? price : entry;
  const stop = usingBox ? box.slPrice : priceAtPercent(refPrice, side, slPct, false);
  const target = usingBox ? box.tpPrice : priceAtPercent(refPrice, side, tpPct, true);
  const amount = parseFloat(size.mode === 'risk' ? size.risk : size.fixed);
  const perShare = refPrice > 0 && stop > 0 ? Math.abs(refPrice - stop) : 0;
  const quantity = refPrice > 0
    ? Math.floor(size.mode === 'risk' ? (perShare > 0 ? amount / perShare : 0) : amount / refPrice)
    : 0;
  const preview = orderPreview({ quantity, entry: refPrice || 0, stopLoss: stop, takeProfit: target });
  const fee = simBook().fee || 0.0002;
  const cost = quantity > 0 && refPrice > 0 ? quantity * refPrice * fee * 2 : 0;
  const busy = simLinesFor(symbol).length > 0;

  const blocked = (() => {
    if (!(price > 0)) return 'Sin precio de la acción al reloj (el minuto a minuto o las claves de Alpaca)';
    if (busy) return `${symbol} ya tiene una orden o una posición simulada: una a la vez`;
    if (!(entry > 0)) return 'Escribe el precio de entrada';
    if (finalType === 'limit' && (side === 'long' ? entry >= price : entry <= price)) return 'Una Limit así cruza el precio y se llenaría a mercado';
    if (finalType === 'stop' && (side === 'long' ? entry <= price : entry >= price)) return 'Un stop de entrada va del otro lado del precio';
    if (finalType === 'stop' && execInfo().real) return 'Con Alpaca la entrada es a mercado o Limit: el bracket no lleva una orden stop de entrada';
    if (!(stop > 0) || !(target > 0)) return 'Falta el stop o el objetivo';
    if ((side === 'long' && !(stop < refPrice && refPrice < target)) || (side === 'short' && !(target < refPrice && refPrice < stop))) return 'El stop o el objetivo están del lado equivocado';
    if (!(quantity >= 1)) return size.mode === 'risk' ? 'Con ese riesgo no alcanza para una acción' : 'Con ese monto no alcanza para una acción';
    return null;
  })();

  const prepare = () => {
    if (blocked) return;
    setResult(null);
    setConfirm({
      symbol, side, type: finalType, qty: quantity, entry: finalType === 'market' ? null : cents(entry),
      stop: cents(stop), target: cents(target), eod, preview, cost, price,
    });
  };

  const send = async () => {
    if (!confirm || sending || confirm.symbol !== symbol) return;
    setSending(true);
    const levels = knownLevels(confirm.symbol, Infinity);
    let shot = { image: null, frame: null };
    try {
      shot = (await onDecision?.({ symbol: confirm.symbol, levels })) || shot;
    } catch { /* la orden sale igual sin imagen */ }
    try {
      const r = await postJson('/api/stocks/exec/order', {
        symbol: confirm.symbol, side: confirm.side, type: confirm.type, qty: confirm.qty, entry: confirm.entry,
        stop: confirm.stop, target: confirm.target, eod: confirm.eod,
        decision: { note: note.trim(), levels, image: shot.image, frame: shot.frame },
      });
      dropLevels(confirm.symbol, levels);          // como en App 1: lo elegido pasa a este trade
      setNote('');
      setResult({ ok: true, message: r.executor === 'bot'
        ? `Orden enviada al bot ${execInfo().tag}: ${r.order.bot_status === 'pending' ? 'espera su precio' : 'quedó puesta con su stop y su objetivo'}.`
        : r.order.type === 'market'
        ? 'Orden simulada: se llena con el siguiente trade después del reloj.'
        : `Orden ${r.order.type === 'limit' ? 'Limit' : 'Stop'} simulada: espera su precio en los trades que siguen (orden del día).` });
    } catch (e) {
      setResult({ ok: false, message: `No se puso: ${e.message}` }); // lo elegido y la nota siguen para la corregida
    } finally {
      setSending(false);
      setConfirm(null);
    }
  };

  const act = async (action) => {
    const outcome = await runSimAction(action);
    if (outcome) setPosNotice(outcome);
  };

  const exec = execInfo();
  const lines = simLinesFor(symbol);
  const orders = simBook().orders.filter(o => o.symbol === symbol);
  const recent = simBook().recent.filter(o => o.symbol === symbol).slice(-6).reverse();
  const chosenNow = confirm ? knownLevels(confirm.symbol, Infinity) : [];

  return (
    <>
      <div className="sidebar-header">
        <span className="sidebar-title" title={exec.real ? 'Las órdenes van al bot con Alpaca, en su cuenta activa' : 'Órdenes simuladas con los trades reales que siguen al reloj en diferido: sin dinero'}>
          Panel de Trading · {exec.label}
        </span>
        <button className="btn-collapse" onClick={onClose} title="Ocultar panel">✕</button>
      </div>
      <div className="sidebar-tabs">
        <button className={`tab-btn ${tab === 'trading' ? 'active' : ''}`} onClick={() => setTab('trading')}>📊 Trading</button>
        <button className={`tab-btn ${tab === 'position' ? 'active' : ''}`} onClick={() => setTab('position')}>📌 Posición{lines.length ? ` (${lines.length})` : ''}</button>
        <button className={`tab-btn ${tab === 'tape' ? 'active' : ''}`} onClick={() => setTab('tape')} title="Las órdenes grandes de la acción, en diferido (solo el núcleo)">Cinta</button>
      </div>
      {tab === 'tape' ? (
        <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
          <TapePanel symbol={symbol} source="stocks" active={active} minUsd={tapeMin} onMinUsd={onTapeMin} />
        </div>
      ) : (
      <div className="sidebar-content">
        {tab === 'trading' && (
          <div className="trading-controls">
            <h3>{symbol} {price > 0 && <span style={{ fontWeight: 400, fontSize: 13 }}>· {fmt(price)}</span>}</h3>
            <div className="price-hint" style={{ marginBottom: 8 }}>
              {exec.real ? `La orden va al bot con Alpaca ${exec.tag}: bracket con su stop y su objetivo, con los frenos del bot.`
                : <>Entrenamiento en diferido: la orden se llena con los trades reales que siguen al reloj, sin dinero{delayedNote ? ` (${delayedNote})` : ''}.</>}
            </div>

            <div className="control-section">
              <label>Tipo de Orden</label>
              <select value={orderType} onChange={(e) => setOrderType(e.target.value)}>
                <option value="auto">Automática</option>
                <option value="market">Market</option>
                <option value="limit">Limit</option>
                <option value="stop">Stop</option>
              </select>
              {orderType === 'auto' && finalType && (
                <div className="price-hint">Va como {finalType.toUpperCase()}. A más de 0.1% del precio espera ese precio.</div>
              )}
            </div>

            {box && (
              <div className="control-section">
                <label>
                  Caja TP/SL del gráfico
                  <input type="checkbox" checked={useBox} onChange={(e) => setUseBox(e.target.checked)} style={{ marginLeft: 10 }} />
                  <span style={{ fontSize: 12, marginLeft: 5 }}>Usarla</span>
                </label>
                <div className="price-hint">{box.side.toUpperCase()} · Entrada {fmt(box.entryPrice)} · SL {fmt(box.slPrice)} · TP {fmt(box.tpPrice)}</div>
              </div>
            )}

            <div className="control-section">
              <label>Lado</label>
              <div className="side-buttons">
                <button className={`btn-side btn-long ${side === 'long' ? 'active' : ''}`} onClick={() => setManualSide('long')} disabled={usingBox}>LONG 📈</button>
                <button className={`btn-side btn-short ${side === 'short' ? 'active' : ''}`} onClick={() => setManualSide('short')} disabled={usingBox}>SHORT 📉</button>
              </div>
            </div>

            <div className="control-section">
              <label>Tamaño de la orden</label>
              <div className="quick-sltp">
                {[['fixed', 'Monto fijo'], ['risk', 'Por riesgo']].map(([m, label]) => (
                  <button key={m} className="btn-quick" onClick={() => setSize(s => ({ ...s, mode: m }))} style={size.mode === m ? { background: '#2962ff', color: 'white' } : undefined}>
                    {label}
                  </button>
                ))}
              </div>
              <input type="number" step={size.mode === 'risk' ? '1' : '100'} value={size.mode === 'risk' ? size.risk : size.fixed}
                onChange={(e) => setSize(s => ({ ...s, [s.mode === 'risk' ? 'risk' : 'fixed']: e.target.value }))}
                placeholder={size.mode === 'risk' ? 'USD a arriesgar' : 'Monto en USD'} />
              <div className="price-hint">
                {quantity >= 1 ? `${quantity} acciones · Inversión $${preview.investment.toFixed(2)}` : 'Sin cantidad todavía'}
                {preview.loss !== null && quantity >= 1 && ` · Pierde $${preview.loss.toFixed(2)}`}
                {preview.profit !== null && quantity >= 1 && ` · Gana $${preview.profit.toFixed(2)}`}
                {preview.ratio !== null && quantity >= 1 && ` · R/R 1:${preview.ratio.toFixed(2)}`}
                {cost > 0 && <><br />Costo simulado ida y vuelta ≈ ${cost.toFixed(2)} (0.02% por lado)</>}
              </div>
            </div>

            {!usingBox && (
              <>
                {(orderType === 'limit' || orderType === 'stop') && (
                  <div className="control-section">
                    <label>Precio de entrada ({orderType === 'limit' ? 'Limit' : 'Stop'})</label>
                    <input type="number" step="0.01" value={entryText} onChange={(e) => setEntryText(e.target.value)} placeholder="Precio" />
                  </div>
                )}
                <div className="control-section">
                  <label>Stop Loss %</label>
                  <input type="number" step="0.1" min="0" value={slPct} onChange={(e) => setSlPct(e.target.value)} placeholder="Ej: 0.5 (= 0.5%)" />
                  {stop > 0 && <div className="price-hint">{fmt(stop)}</div>}
                </div>
                <div className="control-section">
                  <label>Take Profit %</label>
                  <input type="number" step="0.1" min="0" value={tpPct} onChange={(e) => setTpPct(e.target.value)} placeholder="Ej: 1 (= 1%)" />
                  {target > 0 && <div className="price-hint">{fmt(target)}</div>}
                </div>
                <div className="control-section">
                  <label>SL/TP Rápido</label>
                  <div className="quick-sltp">
                    {[[0.3, 0.6], [0.5, 1], [1, 2]].map(([s, t]) => (
                      <button key={s} className="btn-quick" onClick={() => { setSlPct(String(s)); setTpPct(String(t)); }}>SL {s}% / TP {t}%</button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="control-section">
              <label>
                <input type="checkbox" checked={eod} onChange={(e) => setEod(e.target.checked)} style={{ marginRight: 6 }} />
                Cerrar antes del cierre (15:55 de Nueva York)
              </label>
              <div className="price-hint">{eod ? 'La posición se cierra 5 minutos antes del cierre; la entrada que no se llene vence ahí.' : 'Pasa la noche: abre al día siguiente, y en un salto el stop puede salir peor. La entrada que no se llene vence al cierre.'}</div>
            </div>

            <AnalysisLevels symbol={symbol} time={Infinity} numbered />

            <div className="control-actions">
              <button className={`btn-create-order ${side === 'long' ? 'btn-long' : 'btn-short'}`} onClick={prepare} disabled={!!blocked} title={blocked || ''}>
                {side === 'long' ? `🟢 COMPRAR (LONG) · ${exec.real ? exec.label : 'simulada'}` : `🔴 VENDER (SHORT) · ${exec.real ? exec.label : 'simulada'}`}
              </button>
            </div>
            {blocked && <div className="price-hint" style={{ color: '#c62828' }}>{blocked}</div>}
            {result && <div className={`suite-result ${result.ok ? 'ok' : 'bad'}`}>{result.message}</div>}
          </div>
        )}

        {tab === 'position' && (
          <div className="trading-controls">
            <h3>Posición simulada en {symbol}</h3>
            {!lines.length && <div className="price-hint">Sin posición ni órdenes simuladas.</div>}
            {lines.filter(l => l.kind === 'position').map(line => (
              <SimPositionCard key={line.id} line={line} order={orders.find(o => o.id === line.simId)} price={Number(price)} onAction={act} />
            ))}
            {lines.filter(l => l.kind === 'order').map(line => {
              const o = orders.find(x => x.id === line.simId);
              return (
                <div key={line.id} className="control-section">
                  <div>{line.orderType} {line.side === 'Buy' ? 'compra' : 'venta'} · {line.qty} acc. · {o?.type === 'market' ? 'al siguiente trade' : `a ${fmt(line.price)}`}</div>
                  <div className="price-hint">SL {fmt(line.stopLoss)} · TP {fmt(line.takeProfit)}{o?.pending_actions?.length ? ' · cambio en camino…' : ''}</div>
                  <button type="button" className="suite-btn" onClick={() => act({ type: 'cancel', line })}>Cancelar orden…</button>
                </div>
              );
            })}
            {posNotice && <div className={`suite-result ${posNotice.ok ? 'ok' : 'bad'}`}>{posNotice.message}</div>}
            {recent.length > 0 && (
              <div className="control-section">
                <label>Últimas de {symbol} (24 h)</label>
                {recent.map(o => (
                  <div key={o.id} className="price-hint">
                    {o.status === 'closed'
                      ? <>{o.side === 'long' ? 'LONG' : 'SHORT'} {o.qty} · {fmt(o.fill_price)} → {fmt(o.exit_price)} ({REASONS[o.exit_reason] || o.exit_reason}) · <b className={o.pnl >= 0 ? 'pos' : 'neg'}>{o.pnl >= 0 ? '+' : '−'}{Math.abs(o.pnl).toFixed(2)} USD</b>{o.r !== null && o.r !== undefined ? ` · ${o.r.toFixed(2)} R` : ''}</>
                      : <>{o.type} {o.side === 'long' ? 'compra' : 'venta'} · cancelada ({o.cancel_reason})</>}
                  </div>
                ))}
              </div>
            )}
            <div className="price-hint">
              También en el gráfico: × cierra o cancela, y las etiquetas SL y TP se arrastran. Un cambio vale desde el reloj en diferido. Todo queda en el Journal, fuente «Entrenamiento».
            </div>
          </div>
        )}
      </div>
      )}

      {/* En el body (04/12): la barra lateral tiene transform y encerraba el cuadro fijo en sus 340 px */}
      {confirm && createPortal((
        <div onClick={() => setConfirm(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 4000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} className="suite-confirm">
            <h3 style={{ marginTop: 0 }}>{exec.real ? `Confirmar orden ${exec.tag}` : 'Confirmar orden SIMULADA (entrenamiento)'}</h3>
            <table className="bot-table">
              <tbody>
                <tr><td>Acción</td><td><b>{confirm.symbol}</b></td></tr>
                <tr><td>Lado</td><td><b className={confirm.side === 'long' ? 'pos' : 'neg'}>{confirm.side === 'long' ? 'LONG (compra)' : 'SHORT (venta)'}</b></td></tr>
                <tr><td>Tipo</td><td>{confirm.type === 'market' ? 'Market (siguiente trade después del reloj)' : `${confirm.type === 'limit' ? 'Limit' : 'Stop'} a ${confirm.entry}`}</td></tr>
                <tr><td>Cantidad</td><td>{confirm.qty} acciones</td></tr>
                <tr><td>Stop</td><td>{confirm.stop}</td></tr>
                <tr><td>Objetivo</td><td>{confirm.target}</td></tr>
                <tr><td>Pierde / gana</td><td>${fmt(confirm.preview.loss)} / ${fmt(confirm.preview.profit)} (sin el costo de ≈ ${fmt(confirm.cost)})</td></tr>
                <tr><td>Al cierre</td><td>{confirm.eod ? 'se cierra a las 15:55 de Nueva York' : 'pasa la noche'}</td></tr>
                <tr>
                  <td>Para el análisis</td>
                  <td>{chosenNow.length === 0 ? 'nada elegido en el gráfico' : chosenNow.map((item, i) => <div key={item.id}>{i + 1}. {chosenLabel(item)}</div>)}</td>
                </tr>
              </tbody>
            </table>
            <textarea className="suite-input" style={{ width: '100%', minHeight: 48, marginTop: 10, boxSizing: 'border-box' }} maxLength={4000}
              placeholder="Por qué entro (opcional, queda en el journal de entrenamiento con la imagen y los niveles)"
              value={note} onChange={(e) => setNote(e.target.value)} />
            <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
              <button className="btn-quick" onClick={() => setConfirm(null)}>Cancelar</button>
              <button className={`btn-create-order ${confirm.side === 'long' ? 'btn-long' : 'btn-short'}`} style={{ width: 'auto', padding: '6px 14px' }} onClick={send} disabled={sending}>
                {sending ? 'Poniendo…' : exec.real ? `Enviar al bot (${exec.label})` : 'Poner la orden simulada'}
              </button>
            </div>
          </div>
        </div>
      ), document.body)}
    </>
  );
}
