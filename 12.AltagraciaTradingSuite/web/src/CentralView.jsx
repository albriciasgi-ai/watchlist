/**
 * Central de estrategias en vivo (28/11/2026): los semáforos de lo armado, sus señales y la semiautomática.
 * El servidor evalúa (kitchen_watch.py) y aquí solo se muestra. Cada fila es una estrategia armada en una moneda y un
 * lado, con tres luces por etapas: contexto, zona (lejos, cerca, tocando) y gatillo (paso k de n y su plazo). Lo más
 * avanzado va primero. El ticket de la semiautomática se deja listo aquí y vale hasta que se quita.
 */
import React, { useCallback, useEffect, useState } from 'react';
import TabsMenu from './TabsMenu.jsx';
import CoinPicker from './CoinPicker.jsx';
import { getJson, postJson } from './api.js';
import { TAB, openStrategyTab } from './tabs.js';
import { TONES } from '@app1/components/kitchen/kitchenDoc.js';
import {
  LIVE_TFS, TICKET_DEFAULT, actionText, armedText, groupRows, rowSummary, savedWithArmed, semaphoreCells, sideText, ticketFromExit, ticketOf,
  ticketText, unavailableText
} from './central.js';

const CONFIRM = 'ARMAR_SEMIAUTOMATICA';
const COLORS = { on: '#089981', near: '#E69500', off: '#9AA0A6', none: '#D0D3D8' };
const when = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { timeZone: 'America/Bogota', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

// El semáforo de una fila: los cuadros de cada capa, uno encima de otro, con los colores de las filas que la cocina pinta
// bajo las velas. Lleno: se cumple; claro: cerca, a medias o lo que se espera; vacío: no. Arriba, el triángulo de la señal
const SQUARE = 16;
function Semaphore({ row }) {
  const cells = semaphoreCells(row);
  if (!cells.length) return <span>—</span>;
  const paint = (cell) => {
    const tone = TONES[cell.tone] || TONES.block;
    return { fill: cell.state === 'on' ? `rgb(${tone})` : cell.state === 'near' ? `rgba(${tone}, 0.35)` : 'transparent', edge: `rgba(${tone}, ${cell.state === 'off' ? 0.45 : 1})` };
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}
      title={`${sideText(row.side)}\n${cells.map(cell => cell.text).join('\n')}`}>
      {cells.map(cell => {
        const { fill, edge } = paint(cell);
        if (cell.shape === 'triangle') {
          const down = row.side < 0;   // Como en el gráfico: hacia abajo un corto, hacia arriba un largo
          return (
            <svg key={cell.key} width={SQUARE} height={SQUARE - 4} viewBox="0 0 16 12" aria-label={cell.text}>
              <polygon points={down ? '2,1 14,1 8,11' : '2,11 14,11 8,1'} fill={fill} stroke={edge} strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
          );
        }
        return <div key={cell.key} aria-label={cell.text} style={{ width: SQUARE, height: SQUARE, background: fill, border: `1.5px solid ${edge}`, boxSizing: 'border-box' }} />;
      })}
      <div style={{ fontSize: 10, opacity: 0.75 }}>{sideText(row.side)}</div>
    </div>
  );
}

function TicketEditor({ group, ticket, exit, onDone, onCancel }) {
  const [form, setForm] = useState(() => ({ ...(ticket || ticketFromExit(exit)) }));
  const [error, setError] = useState(null);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const number = (key, step = 0.1) => (
    <input type="number" className="suite-input" style={{ width: 70 }} step={step} value={form[key]}
      onChange={e => set(key, e.target.value === '' ? '' : Number(e.target.value))} />
  );
  const save = async () => {
    const body = { ...TICKET_DEFAULT, ...form, arm: group.arm, symbol: group.symbol };
    const text = `Ticket de «${group.name}» v${group.v} en ${group.symbol} ${group.tf}:\n${ticketText(body)}.\n\n`
      + 'Con la semiautomática encendida, cada señal que pase los frenos envía SOLA una orden a mercado al bot, en la cuenta activa, con este stop y este objetivo. '
      + 'Vale hasta que quites el ticket. Ninguna estrategia ha pasado las tres fases del backtesting global.\n\n¿Dejar listo el ticket?';
    if (!window.confirm(text)) return;
    try {
      await postJson('/api/central/auto/ticket', { ...body, confirm: CONFIRM });
      onDone();
    } catch (problem) {
      setError(problem.message);
    }
  };
  return (
    <div className="bot-section">
      <div className="suite-add-coin" style={{ flexWrap: 'wrap', gap: 8 }}>
        <b>Ticket · {group.name} v{group.v} · {group.symbol} {group.tf}</b>
        <label>Opera{' '}
          <select className="suite-input" value={form.sides} onChange={e => set('sides', e.target.value)}>
            <option value="both">largos y cortos</option><option value="long">solo largos</option><option value="short">solo cortos</option>
          </select>
        </label>
        <label>Tamaño{' '}
          <select className="suite-input" value={form.sizeMode} onChange={e => set('sizeMode', e.target.value)}>
            <option value="risk">por riesgo (USDT que se pierden en el stop)</option><option value="fixed">monto fijo (USDT de posición)</option>
          </select>{' '}{number('amount', 1)}
        </label>
        <label>Stop{' '}
          <select className="suite-input" value={form.stop} onChange={e => set('stop', e.target.value)}>
            <option value="atr">a N ATR de la entrada</option><option value="candle">detrás de la vela de la señal</option><option value="zone">en el borde lejano de la zona</option><option value="swing">en el swing anterior (mínimo o máximo)</option>
          </select>
        </label>
        <label>ATR del stop {number('atr')}</label>
        <label>Aire (ATR) {number('buf', 0.05)}</label>
        <label>Objetivo (R) {number('rr')}</label>
        <button type="button" className="suite-btn" onClick={save}>Guardar y dejar listo…</button>
        <button type="button" className="suite-btn" onClick={onCancel}>Cancelar</button>
      </div>
      <div className="bot-empty">
        El stop en la zona, en el swing anterior o detrás de la vela vuelve al de ATR si no hay zona o swing, o si queda del lado equivocado, y nunca queda a menos de 0.25 ATR de la entrada.
        La entrada es a mercado, al precio del momento.
      </div>
      {error && <div className="bot-warning">{error}</div>}
    </div>
  );
}

export default function CentralView({ active = true, onBack, onWatchlist, onOpenTheme, onModule, onOpenChart }) {
  const [state, setState] = useState(null);
  const [signals, setSignals] = useState([]);
  const [armed, setArmed] = useState([]);
  const [auto, setAuto] = useState(null);
  const [strategies, setStrategies] = useState([]);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [editing, setEditing] = useState(null);   // La estrategia armada y la moneda cuyo ticket se edita
  const [armForms, setArmForms] = useState({});   // Por estrategia guardada: versión, marco y monedas con que se arma desde aquí

  const read = useCallback(async () => {
    try {
      const [st, log, arm, au] = await Promise.all([
        getJson('/api/central/state'), getJson('/api/central/log?limit=60'), getJson('/api/central/armed'), getJson('/api/central/auto')
      ]);
      setState(st); setSignals(log.signals || []); setArmed(arm.armed || []); setAuto(au); setError(arm.error || au.error || null);
      // Las guardadas, también en cada lectura: una recién guardada en la cocina aparece aquí sin recargar
      getJson('/api/kitchen/strategies').then(d => setStrategies(d.list || [])).catch(() => {});
    } catch (problem) {
      setError(`El servidor no respondió: ${problem.message}`);
    }
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    read();
    const timer = setInterval(read, 5000);
    return () => clearInterval(timer);
  }, [active, read]);

  const act = async (path, body, done) => {
    try {
      await postJson(path, body);
      setNote(done);
      read();
    } catch (problem) {
      setNote(`No se pudo: ${problem.message}`);
    }
  };
  const turnOn = () => {
    if (!window.confirm('Encender la semiautomática: cada señal con ticket listo que pase los frenos enviará sola una orden al bot, en la cuenta activa. '
      + 'El origen CENTRAL tiene que estar permitido en Bot > Configuración y riesgo. ¿Encender?')) return;
    act('/api/central/auto/config', { enabled: true, confirm: CONFIRM }, 'Semiautomática encendida.');
  };
  const exitOf = (group) => {
    const item = strategies.find(s => s.id === group.strategy);
    return item?.versions?.find(v => v.v === group.v)?.doc?.exit || null;
  };

  const saved = savedWithArmed(strategies, armed);
  const armFormOf = (entry) => ({ v: entry.last, tf: LIVE_TFS.includes(entry.item.tf) ? entry.item.tf : '15m', scope: 'one', ...(armForms[entry.item.id] || {}) });
  const setArmForm = (entry, patch) => setArmForms(current => ({ ...current, [entry.item.id]: { ...armFormOf(entry), ...patch } }));
  const armSaved = (entry) => {
    const form = armFormOf(entry);
    const coins = form.coins || [entry.item.symbol];
    if (form.scope === 'pick' && !coins.length) { setNote('Elige al menos una moneda para armar.'); return; }
    const symbols = form.scope === 'all' ? 'all' : form.scope === 'pick' ? coins : [entry.item.symbol];
    act('/api/central/arm', { strategy: entry.item.id, v: Number(form.v), tf: form.tf, symbols },
      `Armada «${entry.item.name}» versión ${form.v} en ${form.tf}${form.scope === 'pick' ? `, en ${coins.length === 1 ? '1 moneda' : `${coins.length} monedas`}` : ''}. Cuenta desde la próxima vela que cierre.`);
  };
  // El gráfico de una estrategia en otra pestaña, con la cocina en esa versión y sus indicadores; sin pestaña libre, aquí
  const viewStrategy = (group) => {
    const n = openStrategyTab(group.symbol, group.tf, group.strategy, group.v);
    if (n) setNote(`«${group.name}» en ${group.symbol} ${group.tf}: abierta en la pestaña ${n}, con su cocina y sus indicadores.`);
    else onOpenChart?.(group.symbol, group.tf, { id: group.strategy, v: group.v });
  };
  const groups = groupRows(state?.rows || []);
  const status = state?.status;
  const cfg = auto?.config;

  return (
    <div className="suite-root">
      <div className="suite-bar">
        <button type="button" className="suite-btn" onClick={onBack}>← Gráfico</button>
        <button type="button" className="suite-btn" onClick={onWatchlist}>Watchlist</button>
        <span className="suite-title">Central de estrategias · semáforos{TAB > 1 ? ` · pestaña ${TAB}` : ''}</span>
        <div className="suite-spacer" />
        <TabsMenu onModule={onModule} />
        <button type="button" className="suite-btn" onClick={onOpenTheme}>Estilo</button>
      </div>
      <div className="suite-main">
        <div className="bot-view">
          {error && <div className="bot-warning">{error}</div>}
          {note && <div className="bot-empty" onClick={() => setNote(null)}>{note}</div>}
          <div className="bot-cards">
            <div className="bot-card"><div className="label">Vigilante</div>
              <div className="value">{!status ? '—' : status.other_process ? 'otro proceso' : status.watching ? 'vigilando' : status.armed ? 'detenido' : 'nada armado'}</div></div>
            <div className="bot-card"><div className="label">Armadas · monedas</div><div className="value">{status ? `${status.armed} · ${status.pairs}` : '—'}</div></div>
            <div className="bot-card"><div className="label">Señales de hoy (UTC)</div><div className="value">{status?.today ?? '—'}</div></div>
            <div className="bot-card"><div className="label">Semiautomática</div>
              <div className="value">{!cfg ? '—' : cfg.enabled ? `encendida · ${auto.sent_today} de ${cfg.max_per_day} hoy` : 'apagada'}</div></div>
          </div>

          <div className="bot-section">
            <h3>Qué significa cada cosa</h3>
            <div className="bot-empty">
              <b>Guardar</b> una estrategia (en la pestaña «Cocina») solo la deja escrita: nadie la mira.<br />
              <b>Armar</b> es pedirle al servidor que la vigile: al cierre de cada vela evalúa esa versión exacta, en el marco y las monedas que elijas, pinta su semáforo aquí y anota y avisa cada señal. Armar no envía órdenes.<br />
              <b>Desarmar</b> es dejar de vigilarla: su semáforo sale de la lista y ya no da señales. La estrategia sigue guardada.<br />
              <b>Ticket</b> es la orden que quieres que salga si esa estrategia da señal en esa moneda: qué lados opera, el tamaño, el stop y el objetivo. Sin ticket, una señal solo avisa.<br />
              <b>Semiautomática</b> es el interruptor general: encendida, una señal de una estrategia armada que tenga su ticket listo envía sola esa orden al bot, si pasa los frenos. Apagada (como viene), nada se envía aunque haya tickets.
            </div>
          </div>

          <div className="bot-section">
            <h3>Semiautomática</h3>
            <div className="suite-add-coin" style={{ flexWrap: 'wrap', gap: 8 }}>
              {cfg?.enabled
                ? <button type="button" className="suite-btn" onClick={() => act('/api/central/auto/config', { enabled: false }, 'Semiautomática apagada: las señales solo avisan.')}>Apagar</button>
                : <button type="button" className="suite-btn" onClick={turnOn}>Encender…</button>}
              <label>Tope de órdenes por día{' '}
                <input type="number" className="suite-input" style={{ width: 60 }} min={1} max={50} value={cfg?.max_per_day ?? ''}
                  onChange={e => { const value = Number(e.target.value); if (value >= 1 && value <= 50) act('/api/central/auto/config', { max_per_day: Math.round(value) }, `Tope: ${Math.round(value)} órdenes por día.`); }} />
              </label>
              <button type="button" className="suite-btn" onClick={() => act('/api/central/auto/off', {}, 'Todo apagado: el interruptor general y cada ticket.')}
                title="Apaga el interruptor general y cada ticket. Los tickets quedan escritos, apagados">Desarmar todo</button>
            </div>
            <div className="bot-empty">
              Solo con ticket listo y la semiautomática encendida. Una señal tarde, con un hueco en las velas, con el precio a más de {cfg?.max_move_atr ?? 0.5} ATR
              del cierre, con una posición u orden ya en la moneda, o pasado el tope del día, solo avisa. Siempre con stop y objetivo. Vale hasta que la quites.
            </div>
          </div>

          <div className="bot-section">
            <h3>Semáforos</h3>
            {groups.length === 0 ? <div className="bot-empty">{state ? 'Nada armado: los semáforos muestran solo las estrategias armadas. Guardar una estrategia no la arma; se arma abajo, en «Estrategias guardadas», o desde la pestaña «Cocina» del gráfico.' : 'Leyendo…'}</div> : (
              <table className="bot-table">
                <thead><tr><th>Moneda</th><th>Estrategia</th><th>Semáforo</th><th>Cómo va</th><th>Nota</th><th>Ticket</th></tr></thead>
                <tbody>
                  {groups.map(group => {
                    const ticket = ticketOf(auto?.tickets, group.arm, group.symbol);
                    const first = group.rows[0];
                    const pageErrors = Object.entries(first.page_errors || {}).map(([key, text]) => `${key}: ${text}`).join('; ');
                    const liveFlow = Number.isFinite(first.flowLiveDays) ? `order flow con ${first.flowLiveDays} días en vivo` : '';
                    const notes = [first.error, first.waiting && `esperando ${first.waiting}`, first.gap && 'falta alguna vela reciente', unavailableText(first), pageErrors, liveFlow].filter(Boolean).join(' · ');
                    return (
                      <tr key={group.key}>
                        <td>
                          <button type="button" className="suite-btn" onClick={() => onOpenChart?.(group.symbol, group.tf)} title="Abrir en el gráfico, en su marco">{group.symbol}</button>{' '}
                          <button type="button" className="suite-btn" onClick={() => viewStrategy(group)}
                            title="Abre en otra pestaña el gráfico de esta moneda con la cocina en esta estrategia: sus capas bajo las velas y los indicadores que usa. Si no hay pestaña libre, aquí">Ver su gráfico ↗</button>
                        </td>
                        <td>{group.name} v{group.v} · {group.tf}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 14 }}>
                            {group.rows.map(row => <Semaphore key={row.side ?? 'x'} row={row} />)}
                          </div>
                        </td>
                        <td>
                          {group.rows.map(row => (
                            <div key={row.side ?? 'x'}>{row.ready ? <><b>{sideText(row.side)}</b> · {rowSummary(row)}</> : '—'}</div>
                          ))}
                        </td>
                        <td className={first.error ? 'neg' : ''}>{notes || (first.ready ? `vela de ${when(first.t)}` : '')}</td>
                        <td>
                          {ticket ? <span title={ticketText(ticket)}><span style={{ color: COLORS[ticket.on ? 'on' : 'off'] }}>●</span> {ticket.on ? 'listo' : 'apagado'} </span> : 'sin ticket '}
                          <button type="button" className="suite-btn" onClick={() => setEditing(group)}>{ticket ? 'Editar…' : 'Ticket…'}</button>
                          {ticket && <>{' '}<button type="button" className="suite-btn"
                            onClick={() => act('/api/central/auto/ticket/off', { arm: group.arm, symbol: group.symbol }, `Ticket quitado: ${group.symbol}.`)}>Quitar</button></>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {editing && (
              <TicketEditor key={editing.key} group={editing} ticket={ticketOf(auto?.tickets, editing.arm, editing.symbol)} exit={exitOf(editing)}
                onCancel={() => setEditing(null)} onDone={() => { setEditing(null); setNote('Ticket listo.'); read(); }} />
            )}
            <div className="bot-empty">
              Un semáforo por estrategia, moneda y lado, con los colores de las filas de la cocina: arriba la señal (triángulo), después el contexto (azul), la zona (verde) y un cuadro por paso del gatillo (naranja).
              Lleno: se cumple. Claro: cerca, a medias, o el paso que se espera. Vacío: no. Va por etapas, no con un porcentaje; el servidor evalúa al cierre de cada vela.
            </div>
          </div>

          <div className="bot-section">
            <h3>Estrategias guardadas</h3>
            {saved.length === 0 ? <div className="bot-empty">Ninguna guardada. Se guardan desde la pestaña «Cocina», en App 1 o aquí.</div> : (
              <table className="bot-table">
                <thead><tr><th>Estrategia</th><th>Guardada para</th><th>En vivo</th><th>Armar</th></tr></thead>
                <tbody>
                  {saved.map(entry => {
                    const form = armFormOf(entry);
                    return (
                      <tr key={entry.item.id}>
                        <td>{entry.item.name}</td>
                        <td>{entry.item.symbol} · {entry.item.tf} · {entry.item.versions.length === 1 ? '1 versión' : `${entry.item.versions.length} versiones`}</td>
                        <td>{entry.armed.length ? entry.armed.map(a => <div key={a.id}><span style={{ color: COLORS.on }}>●</span> {armedText(a)}</div>) : <span><span style={{ color: COLORS.off }}>●</span> sin armar: no se vigila</span>}</td>
                        <td>
                          <select className="suite-input" value={form.v} onChange={e => setArmForm(entry, { v: Number(e.target.value) })} aria-label="Versión que se arma">
                            {[...entry.item.versions].reverse().map(version => <option key={version.v} value={version.v}>versión {version.v}</option>)}
                          </select>{' '}
                          <select className="suite-input" value={form.tf} onChange={e => setArmForm(entry, { tf: e.target.value })} aria-label="Marco en que se vigila">
                            {LIVE_TFS.map(tf => <option key={tf} value={tf}>{tf}</option>)}
                          </select>{' '}
                          <select className="suite-input" value={form.scope} onChange={e => setArmForm(entry, { scope: e.target.value })} aria-label="Monedas en que se vigila">
                            <option value="one">solo {entry.item.symbol}</option>
                            <option value="pick">elegir monedas…</option>
                            <option value="all">todas las de la suite</option>
                          </select>{' '}
                          <button type="button" className="suite-btn" onClick={() => armSaved(entry)}
                            title="El servidor evalúa esa versión al cierre de cada vela y anota sus señales. No envía órdenes">Armar</button>
                          {form.scope === 'pick' && <CoinPicker value={form.coins || [entry.item.symbol]} onChange={coins => setArmForm(entry, { coins })} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <div className="bot-empty">
              Armada desde aquí, una estrategia usa los ajustes de fábrica del VWAP, del interés abierto y del CVD (o los que ya tenía, si se armó antes).
              Para que tome los del gráfico, ármala desde la pestaña «Cocina». «Elegir monedas…» abre las de la suite (la Watchlist) y las que el scanner tiene ahora en sus listas.
            </div>
          </div>

          <div className="bot-section">
            <h3>Señales recientes</h3>
            {signals.length === 0 ? <div className="bot-empty">Ninguna todavía.</div> : (
              <table className="bot-table">
                <thead><tr><th>Se supo</th><th>Moneda</th><th>Estrategia</th><th>Lado</th><th>Cierre</th><th>Notas</th><th>Qué se hizo</th></tr></thead>
                <tbody>
                  {signals.map(s => (
                    <tr key={s.key} onClick={() => onOpenChart?.(s.symbol, s.tf)} style={{ cursor: 'pointer' }}>
                      <td>{when(s.known_at)}</td><td>{s.symbol}</td><td>{s.name} v{s.v} · {s.tf}</td><td>{sideText(s.side)}</td><td>{s.close}</td>
                      <td>{[s.late > 0 && `${s.late} vela(s) tarde`, s.gap && 'hueco', s.flow_late && 'order flow atrasado', s.unavailable > 0 && 'bloques sin contar'].filter(Boolean).join(' · ') || '—'}</td>
                      <td>{actionText(s)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bot-section">
            <h3>Armadas</h3>
            {armed.length === 0 ? <div className="bot-empty">Ninguna.</div> : (
              <table className="bot-table">
                <thead><tr><th>Estrategia</th><th>Qué</th><th>Desde</th><th></th></tr></thead>
                <tbody>
                  {armed.map(entry => (
                    <tr key={entry.id}>
                      <td>{entry.name}</td><td>{armedText(entry)}</td><td>{when(entry.armed_at)}</td>
                      <td><button type="button" className="suite-btn" onClick={() => act('/api/central/disarm', { id: entry.id }, `Desarmada: ${entry.name}.`)}>Desarmar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="bot-empty">Carpeta de las estrategias: se guardan desde la pestaña «Cocina», en App 1 o aquí.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
