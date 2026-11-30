// Semáforos › Estrategias (29/11/2026, fase 4 del rediseño): las estrategias guardadas como tarjetas, con lo armado,
// sus tickets y sus señales de 7 días, y el panel para armar, cambiar lo armado o desarmar en un solo lugar. Guardar
// se hace en la pestaña «Cocina» del gráfico; armar no envía órdenes (las envía la semiautomática con un ticket listo).
import React, { useMemo, useState } from 'react';
import { allBlocksOf, normalizeDoc, phrase } from '@app1/components/kitchen/kitchenDoc.js';
import { pageSource } from '@app1/components/kitchen/kitchenCatalog.js';
import CoinPicker, { MAX_COINS } from './CoinPicker.jsx';
import { postJson } from './api.js';
import { LIVE_TFS, ticketText } from './central.js';
import { armPlan, coinsText } from './centralBoard.js';
import { DayBars, TicketForm, blankTicket, confirmTicket, saveTicket, ticketProblem } from './CentralParts.jsx';
import { accountInfo, clockText, dayMonth, priceText, shortDate } from './ux.js';
import { bookAccount } from './botBook.js';
import { confirmAction, notify } from './uxDialogs.jsx';
import { IconExternal, IconLights, IconPlus, IconX } from './uxIcons.jsx';
import { EmptyState, Pill, Segmented } from './uxParts.jsx';

const versionOf = (item, v) => item.versions.find(x => x.v === v) || item.versions[item.versions.length - 1];
const docOf = (item, v) => {
  try {
    return normalizeDoc(versionOf(item, v)?.doc || {});
  } catch {
    return null;
  }
};
const phraseOf = (doc) => {
  try {
    return doc ? phrase(doc, v => priceText(v)) : '';
  } catch {
    return '';
  }
};
/** Lo que la estrategia lee del gráfico (VWAP, interés abierto, CVD…): sus ajustes son los del gráfico al armar */
const readsOf = (doc) => {
  try {
    return [...new Set(allBlocksOf(doc).map(pageSource).filter(Boolean))];
  } catch {
    return [];
  }
};
const armWord = (arm, suiteCount) => `v${arm.v} · ${arm.tf} · ${coinsText(arm.symbols, suiteCount)} · desde el ${dayMonth(arm.armed_at)}`;

function StrategyCard({ card, tickets, suiteCount, open, onView, onArm, onEdit, onDisarm }) {
  const { item, arms } = card;
  const armedV = arms[0]?.v;
  const doc = docOf(item, armedV ?? card.last);
  const text = phraseOf(doc);
  const ticketsOf = (arm) => (tickets || []).filter(t => t.arm === arm.id);
  const last = card.lastSignal;
  return (
    <div className={`ux-card ux-strat ${open ? 'on' : ''}`}>
      <div className="ux-col ux-grow ux-gap-6">
        <span className="ux-row ux-gap-8">
          <span className="ux-h3 ux-ellipsis">{item.name}</span>
          <Pill tone="neutral">{item.versions.length === 1 ? '1 versión' : `${item.versions.length} versiones`}</Pill>
          {arms.length ? <Pill tone="up"><span className="ux-dot ux-dot-ok" />ARMADA</Pill> : <Pill tone="muted">SIN ARMAR</Pill>}
        </span>
        <span className="ux-strat-phrase" title={text}>{text || 'Sin frase: ábrela en la Cocina.'}</span>
        {arms.length ? arms.map(arm => {
          const own = ticketsOf(arm);
          const on = own.filter(t => t.on).length;
          const off = own.length - on;
          return (
            <span key={arm.id} className="ux-row ux-gap-6 ux-wrap">
              <span className="ux-chip-box" title={`Armada el ${shortDate(arm.armed_at)}`}>
                {armWord(arm, suiteCount)}
                {arms.length > 1 && <button type="button" className="ux-chip-x" aria-label="Desarmar esta" title="Desarmar esta" onClick={() => onDisarm([arm])}>×</button>}
              </span>
              {own.length === 0 && <span className="ux-chip-box warn">sin tickets: solo avisa</span>}
              {on > 0 && <span className="ux-chip-box up" title={own.filter(t => t.on).map(t => `${t.symbol}: ${ticketText(t)}`).join('\n')}>{on === 1 ? '1 ticket listo' : `${on} tickets listos`}</span>}
              {off > 0 && <span className="ux-chip-box">{off === 1 ? '1 ticket apagado' : `${off} tickets apagados`}</span>}
            </span>
          );
        }) : <span className="ux-small ux-muted">Guardada para {item.symbol} · {item.tf} · nadie la vigila</span>}
      </div>
      <div className="ux-strat-stats">
        {arms.length ? (
          <>
            <span>Señales, 7 días: <b>{card.signals7}</b></span>
            <DayBars values={card.perDay} label={`Señales por día, de hace 6 días a hoy: ${card.perDay.join(', ')}`} />
            <span className="ux-ellipsis" title={last ? `${last.symbol} ${last.tf} · ${last.side > 0 ? 'largo' : 'corto'}` : ''}>
              {last ? `última: ${card.lastWhen} · ${last.symbol.replace(/USDT$/, '')} ${last.side > 0 ? '▲' : '▼'}` : 'ninguna todavía'}
            </span>
          </>
        ) : <span>Sin señales: no está armada</span>}
      </div>
      <div className="ux-strat-actions">
        <button type="button" className="ux-btn ux-btn-sm" onClick={() => onView(card)}
          title="Abre el gráfico de su moneda en otra pestaña, con la cocina en esta estrategia: sus capas bajo las velas y los indicadores que usa">
          Ver en la Cocina<IconExternal size={11} />
        </button>
        {arms.length ? (
          <>
            <button type="button" className="ux-btn ux-btn-sm" onClick={() => onEdit(card, arms[0])}>Cambiar lo armado…</button>
            <button type="button" className="ux-btn ux-btn-sm ux-btn-danger" onClick={() => onDisarm(arms)}>Desarmar</button>
          </>
        ) : <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" onClick={() => onArm(card)}>Armar…</button>}
      </div>
    </div>
  );
}

/** El panel para armar o cambiar lo armado: versión, marco, monedas, ajustes y el ticket opcional */
function ArmPanel({ card, arm, tickets, suiteSymbols, autoOn, onClose, onDone, onOpenKitchen }) {
  const { item } = card;
  const [form, setForm] = useState(() => {
    const v = arm?.v ?? card.last;
    const tf = arm?.tf ?? (LIVE_TFS.includes(item.tf) ? item.tf : '15m');
    const scope = !arm ? 'one' : arm.symbols === 'all' ? 'all' : arm.symbols.length === 1 && arm.symbols[0] === item.symbol ? 'one' : 'pick';
    const doc = docOf(item, v);
    return { v, tf, scope, coins: arm && arm.symbols !== 'all' ? arm.symbols : [item.symbol], ticketOn: false, ticket: blankTicket(doc?.exit, doc?.side), replace: true };
  });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setForm(current => ({ ...current, ...patch }));
  const doc = docOf(item, form.v);
  const reads = readsOf(doc);
  const symbols = form.scope === 'all' ? 'all' : form.scope === 'pick' ? form.coins : [item.symbol];
  const coins = symbols === 'all' ? suiteSymbols.slice(0, MAX_COINS) : symbols;
  const changed = arm && (arm.v !== Number(form.v) || arm.tf !== form.tf);
  const own = arm ? (tickets || []).filter(t => t.arm === arm.id) : [];
  const keep = arm && !changed ? own.filter(t => coins.includes(t.symbol)).length : 0;
  const replaced = changed && form.replace ? { v: arm.v, tf: arm.tf, tickets: own.length } : null;
  const problem = form.scope === 'pick' && !form.coins.length ? 'Elige al menos una moneda.'
    : form.ticketOn ? ticketProblem(form.ticket) : null;
  const plan = armPlan({ v: form.v, tf: form.tf, symbols, suiteCount: suiteSymbols.length, ticket: form.ticketOn ? form.ticket : null,
    tickets: own.length, keep, autoOn, replaced });
  const account = accountInfo(bookAccount());
  const versionText = (version) => `v${version.v}${version.at ? ` · guardada el ${dayMonth(version.at)} a las ${clockText(version.at)}` : ''}`;

  const submit = async () => {
    if (problem) return;
    if (form.ticketOn) {
      if (!(await confirmTicket('Armar y dejar el ticket listo', `«${item.name}» v${form.v} · ${form.tf}`, form.ticket, coins.length))) return;
    } else if (replaced) {
      const ok = await confirmAction({ title: 'Cambiar lo armado', subject: `«${item.name}»`, tone: 'warn', confirmLabel: 'Cambiar',
        before: `v${arm.v} · ${arm.tf}`, after: `v${form.v} · ${form.tf}`, lines: plan.map(l => l.text) });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await postJson('/api/central/arm', { strategy: item.id, v: Number(form.v), tf: form.tf, symbols });
      const id = res.armed?.id || `${item.id}-v${form.v}-${form.tf}`;
      if (replaced) await postJson('/api/central/disarm', { id: arm.id });
      let ready = 0;
      const failed = [];
      if (form.ticketOn) {
        for (const symbol of coins) {
          try {
            await saveTicket(id, symbol, form.ticket, true);
            ready += 1;
          } catch (error) {
            failed.push(`${symbol}: ${error.message}`);
          }
        }
      }
      notify({ tone: failed.length ? 'bad' : 'ok', title: `${arm ? 'Cambiada' : 'Armada'} «${item.name}» v${form.v} en ${form.tf}`,
        text: [`${coinsText(symbols, suiteSymbols.length)}. Cuenta desde la próxima vela que cierre.`,
          form.ticketOn ? `${ready === 1 ? '1 ticket listo' : `${ready} tickets listos`}${failed.length ? `; no se pudieron ${failed.length}: ${failed[0]}` : ''}.` : ''].filter(Boolean).join(' '),
        ms: failed.length ? 12000 : 6000 });
      onDone();
    } catch (error) {
      notify({ tone: 'bad', title: 'No se pudo armar', text: error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="ux-card ux-arm" aria-label="Armar la estrategia">
      <div className="ux-editor-head">
        <div className="ux-col ux-grow ux-gap-2">
          <b className="ux-h3">{arm ? `Cambiar lo armado de «${item.name}»` : `Armar «${item.name}»`}</b>
          <span className="ux-small ux-muted">El servidor la evalúa al cierre de cada vela. Armar no envía órdenes.</span>
        </div>
        <button type="button" className="ux-icon-btn" aria-label="Cerrar el panel" onClick={onClose}><IconX size={14} /></button>
      </div>
      <div className="ux-editor-body">
        <div className="ux-arm-step"><span className="ux-step-no">1</span>
          <div className="ux-col"><b>Versión</b>
            <select className="ux-input" value={form.v} onChange={e => set({ v: Number(e.target.value) })} aria-label="Versión que se arma">
              {[...item.versions].reverse().map(version => <option key={version.v} value={version.v}>{versionText(version)}</option>)}
            </select>
          </div>
        </div>
        <div className="ux-arm-step"><span className="ux-step-no">2</span>
          <div className="ux-col"><b>Marco</b>
            <div className="ux-segmented ux-segmented-full ux-segmented-sm">
              {LIVE_TFS.map(tf => <button key={tf} type="button" className={form.tf === tf ? 'on' : ''} onClick={() => set({ tf })}>{tf}</button>)}
            </div>
          </div>
        </div>
        <div className="ux-arm-step"><span className="ux-step-no">3</span>
          <div className="ux-col"><b>Monedas</b>
            <span className="ux-row ux-gap-12 ux-wrap">
              {[['one', `Solo ${item.symbol}`], ['pick', 'Elegir'], ['all', `Todas las de la suite (${suiteSymbols.length})`]].map(([id, text]) => (
                <button key={id} type="button" className={`ux-choice ${form.scope === id ? 'on' : ''}`} onClick={() => set({ scope: id })}>
                  <span className={`ux-radio ${form.scope === id ? 'on' : ''}`} />{text}
                </button>
              ))}
            </span>
            {form.scope === 'pick' && (
              <>
                <span className="ux-row ux-gap-6 ux-wrap">
                  {form.coins.map(symbol => (
                    <button key={symbol} type="button" className="ux-coin-chip" title="Quitar" onClick={() => set({ coins: form.coins.filter(s => s !== symbol) })}>{symbol} ×</button>
                  ))}
                  <button type="button" className="ux-coin-chip add" onClick={() => setPicking(v => !v)}>{picking ? 'Listo' : '+ de la suite o del scanner'}</button>
                </span>
                {picking && <div className="ux-legacy-in ux-picker"><CoinPicker value={form.coins} onChange={value => set({ coins: value })} /></div>}
              </>
            )}
            {form.scope === 'all' && <span className="ux-small ux-muted">Una moneda que se agregue después a la suite entra sola.</span>}
          </div>
        </div>
        <div className="ux-arm-step"><span className="ux-step-no">4</span>
          <div className="ux-col"><b>Ajustes de los indicadores</b>
            {reads.length ? (
              <span className="ux-small ux-muted ux-note">
                Lee del gráfico: <b className="ux-normal">{reads.join(', ')}</b>. Desde aquí se arma con sus ajustes de fábrica{arm ? ' (o con los que ya tenía)' : ''}.
                Para que tome los del gráfico, ármala desde la pestaña «Cocina».
              </span>
            ) : (
              <span className="ux-small ux-muted ux-note">No lee series del gráfico. Los modales de SMC, Williams o VPA van con sus valores de fábrica{arm ? ' o los que ya tenía' : ''}; para usar los del gráfico, ármala desde la pestaña «Cocina».</span>
            )}
            <button type="button" className="ux-link ux-self-start" onClick={() => onOpenKitchen(card, form)}>Abrir la Cocina con esta versión ↗</button>
          </div>
        </div>
        {changed && (
          <div className="ux-arm-step"><span className="ux-step-no">↺</span>
            <div className="ux-col"><b>Lo armado antes</b>
              <span className="ux-row ux-gap-12 ux-wrap">
                <button type="button" className={`ux-choice ${form.replace ? 'on' : ''}`} onClick={() => set({ replace: true })}>
                  <span className={`ux-radio ${form.replace ? 'on' : ''}`} />Reemplazar v{arm.v} · {arm.tf}
                </button>
                <button type="button" className={`ux-choice ${!form.replace ? 'on' : ''}`} onClick={() => set({ replace: false })}>
                  <span className={`ux-radio ${!form.replace ? 'on' : ''}`} />Armarla además, aparte
                </button>
              </span>
            </div>
          </div>
        )}
        <div className="ux-arm-step"><span className="ux-step-no">5</span>
          <div className="ux-col">
            <span className="ux-row ux-gap-8">
              <b>Ticket para la semiautomática</b><span className="ux-small ux-muted">opcional</span><span className="ux-grow" />
              <button type="button" className={`ux-switch ${form.ticketOn ? 'on' : ''}`} role="switch" aria-checked={form.ticketOn}
                aria-label="Dejar un ticket listo" onClick={() => set({ ticketOn: !form.ticketOn })}><span /></button>
            </span>
            {form.ticketOn ? <TicketForm form={form.ticket} onChange={ticket => set({ ticket })} />
              : <span className="ux-small ux-muted">{own.length ? `Tiene ${own.length === 1 ? '1 ticket' : `${own.length} tickets`}: ${keep ? 'se conservan en las monedas que siguen' : changed && form.replace ? 'se quitan con lo armado antes' : 'quedan como están'}. Enciéndelo para poner el mismo en todas sus monedas.` : 'Sin ticket, sus señales solo avisan. Se puede poner después, moneda por moneda, desde el tablero.'}</span>}
          </div>
        </div>
        <div className="ux-plan">
          <b>Lo que va a pasar</b>
          {plan.map((line, i) => (
            <span key={i}>• {line.text}{line.account && (<>{' '}{account.known ? <b className={account.real ? 'ux-text-real' : 'ux-text-demo'}>{account.label}{account.name ? ` · ${account.name}` : ''}</b> : 'la cuenta activa del bot'}.</>)}</span>
          ))}
        </div>
        {problem && <span className="ux-small ux-down">{problem}</span>}
      </div>
      <div className="ux-editor-foot">
        <button type="button" className="ux-btn" onClick={onClose}>Cancelar</button>
        <button type="button" className="ux-btn ux-btn-primary" disabled={busy || !!problem} onClick={submit}>
          {form.ticketOn ? 'Armar y dejar el ticket listo…' : arm ? (replaced ? 'Cambiar…' : 'Guardar los cambios') : 'Armar'}
        </button>
      </div>
    </aside>
  );
}

/** Qué es cada cosa, cuando no hay nada abierto en el panel */
export function ExplainCard({ onNewInKitchen }) {
  return (
    <aside className="ux-card ux-section ux-arm-help" aria-label="Qué es cada cosa">
      <h2 className="ux-h2">Guardar, armar, ticket y semiautomática</h2>
      <div className="ux-explain ux-muted">
        <span><b>Guardar</b> (en la pestaña «Cocina» del gráfico) solo deja escrita la estrategia: nadie la mira.</span>
        <span><b>Armar</b> es pedirle al servidor que la vigile: al cierre de cada vela evalúa esa versión exacta, en el marco y las monedas que elijas, pinta su semáforo en el tablero y anota y avisa cada señal. Armar no envía órdenes.</span>
        <span><b>Desarmar</b> es dejar de vigilarla: sale del tablero y ya no da señales. La estrategia sigue guardada.</span>
        <span><b>Ticket</b> es la orden que quieres que salga si esa estrategia da señal en esa moneda: qué lados opera, el tamaño, el stop y el objetivo. Sin ticket, una señal solo avisa.</span>
        <span><b>Semiautomática</b> es el interruptor general, en el tablero. Encendida, una señal con su ticket listo que pase los frenos envía sola esa orden al bot. Apagada (como viene), nada se envía aunque haya tickets.</span>
      </div>
      <button type="button" className="ux-btn ux-btn-sm ux-self-start" onClick={onNewInKitchen}><IconPlus size={12} />Nueva en la Cocina</button>
    </aside>
  );
}

export default function CentralStrategies({ loaded = true, cards, tickets, suiteSymbols, autoOn, onChanged, onView, onNewInKitchen }) {
  const [show, setShow] = useState('all');
  const [panel, setPanel] = useState(null);   // { id, armId }: la estrategia del panel y lo armado que se cambia
  const armedCount = cards.filter(c => c.arms.length).length;
  const list = useMemo(() => cards.filter(c => show === 'all' || (show === 'armed' ? c.arms.length : !c.arms.length))
    .sort((a, b) => (b.arms.length ? 1 : 0) - (a.arms.length ? 1 : 0) || String(a.item.name).localeCompare(String(b.item.name))), [cards, show]);
  const panelCard = panel && cards.find(c => c.item.id === panel.id);
  const panelArm = panelCard && panel.armId ? panelCard.arms.find(a => a.id === panel.armId) : null;

  const disarm = async (card, arms) => {
    const own = (tickets || []).filter(t => arms.some(a => a.id === t.arm)).length;
    const ok = await confirmAction({
      title: arms.length === 1 ? 'Desarmar' : `Desarmar las ${arms.length}`, subject: `«${card.item.name}»`, tone: 'danger', danger: true, confirmLabel: 'Desarmar',
      lines: [...arms.map(a => `Deja de vigilar ${armWord(a, suiteSymbols.length)}.`), own ? `${own === 1 ? 'Su ticket se quita' : `Sus ${own} tickets se quitan`}.` : '',
        'La estrategia sigue guardada: se vuelve a armar cuando quieras.'],
    });
    if (!ok) return;
    try {
      for (const arm of arms) await postJson('/api/central/disarm', { id: arm.id });
      notify({ tone: 'ok', title: `Desarmada «${card.item.name}»` });
      if (panel?.id === card.item.id) setPanel(null);
      onChanged();
    } catch (error) {
      notify({ tone: 'bad', title: 'No se pudo desarmar', text: error.message });
    }
  };
  const view = (card, form = null) => {
    const arm = card.arms[0];
    const v = form?.v ?? arm?.v ?? card.last;
    const tf = form?.tf ?? arm?.tf ?? card.item.tf;
    const symbol = form?.scope === 'pick' && form.coins[0] ? form.coins[0] : arm && arm.symbols !== 'all' ? arm.symbols[0] : card.item.symbol;
    onView({ strategy: card.item.id, name: card.item.name, v, tf: LIVE_TFS.includes(tf) ? tf : '15m', symbol });
  };

  return (
    <div className="ux-scroll ux-strats">
      <section className="ux-strat-list" aria-label="Estrategias guardadas">
        <div className="ux-row ux-gap-10">
          <h2 className="ux-h2">Estrategias guardadas</h2>
          <Segmented items={[['all', `Todas ${cards.length}`], ['armed', `Armadas ${armedCount}`], ['off', `Sin armar ${cards.length - armedCount}`]]}
            value={show} onChange={setShow} label="Qué estrategias se ven" />
          <span className="ux-grow" />
          <span className="ux-small ux-muted">Ninguna ha pasado las tres fases del backtesting global</span>
        </div>
        {!loaded ? <EmptyState icon={IconLights} title="Leyendo las estrategias guardadas…" /> : !cards.length ? (
          <EmptyState icon={IconLights} title="Ninguna estrategia guardada"
            text="Se arman en la pestaña «Cocina» del gráfico (en App 1 o aquí) y se guardan con «Guardar versión». Después se arman aquí."
            action={{ label: 'Nueva en la Cocina', onClick: onNewInKitchen }} />
        ) : !list.length ? (
          <EmptyState compact icon={IconLights} title={show === 'armed' ? 'Nada armado' : 'Todas están armadas'} />
        ) : list.map(card => (
          <StrategyCard key={card.item.id} card={card} tickets={tickets} suiteCount={suiteSymbols.length} open={panel?.id === card.item.id}
            onView={view} onArm={c => setPanel({ id: c.item.id, armId: null })} onEdit={(c, arm) => setPanel({ id: c.item.id, armId: arm.id })}
            onDisarm={arms => disarm(card, arms)} />
        ))}
      </section>
      {panelCard ? (
        <ArmPanel key={`${panel.id}|${panel.armId || ''}`} card={panelCard} arm={panelArm} tickets={tickets} suiteSymbols={suiteSymbols} autoOn={autoOn}
          onClose={() => setPanel(null)} onDone={() => { setPanel(null); onChanged(); }} onOpenKitchen={view} />
      ) : <ExplainCard onNewInKitchen={onNewInKitchen} />}
    </div>
  );
}

