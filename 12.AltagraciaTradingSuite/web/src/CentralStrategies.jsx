// Semáforos › Estrategias (29/11/2026, fase 4 del rediseño): las estrategias guardadas como tarjetas, con lo armado,
// sus tickets y sus señales de 7 días, y el panel para armar, cambiar lo armado o desarmar en un solo lugar. Guardar
// se hace en la pestaña «Cocina» del gráfico; armar no envía órdenes (las envía la semiautomática con un ticket listo,
// o la automática de la estrategia, desde el 02/12, con la salida de su versión).
import React, { useEffect, useMemo, useState } from 'react';
import { allBlocksOf, normalizeDoc, phrase } from '@app1/components/kitchen/kitchenDoc.js';
import { pageSource } from '@app1/components/kitchen/kitchenCatalog.js';
import CoinPicker, { MAX_COINS } from './CoinPicker.jsx';
import { getJson, postJson } from './api.js';
import { useInsight } from './JournalInsights.jsx';
import { LIGHT, RegimeStrip } from './JournalStory.jsx';
import { decideWord, plural, realGroups, strategyCards, workRank } from './journalStory.js';
import { rWord } from './journalInsights.js';
import { LIVE_TFS, accountShort, automaticOf, chosenGaps, exitTicket, ticketText } from './central.js';
import { armPlan, coinsText } from './centralBoard.js';
import { BotGapsNote, DayBars, TestChoice, TicketForm, blankTicket, confirmAutomatic, confirmTicket, saveAutomatic, saveTicket, ticketProblem } from './CentralParts.jsx';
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
/** La salida de una versión en palabras, como la dice un ticket (los lados son los de la estrategia) */
const exitWords = (doc) => ticketText(exitTicket(doc?.exit, doc?.side));

/** Los dias que mira la columna de cada estrategia (03/12, pedido del usuario: decidir si dejarla trabajando) */
const HEALTH_DAYS = 30;

/**
 * Como le va a una estrategia en los ultimos 30 dias (03/12/2026, pedido del usuario: «el grafico [...] donde dice lo que
 * se ha ganado cada estrategia (y otra info importante) para que sea facil decidir desactivarlas o dejarlas trabajando»).
 * La misma cuenta que las tarjetas del informe nuevo del journal: sus señales en vivo simuladas con su salida, sus
 * trades reales, el mercado de 4h donde gana o pierde y la luz
 */
function StrategyHealth({ health }) {
  if (health === undefined) return <div style={{ width: 230, flexShrink: 0, fontSize: 11, color: 'var(--ux-muted)' }}>Calculando sus 30 días…</div>;
  if (!health || (!health.liveN && !health.realN)) {
    return <div style={{ width: 230, flexShrink: 0, fontSize: 11, color: 'var(--ux-muted)' }}>Sin señales ni trades en 30 días.</div>;
  }
  const light = LIGHT[health.light];
  const p = health.curve;
  const total = p ? p.last : null;
  const word = decideWord(health);
  return (
    <div style={{ width: 230, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--ux-muted)', minWidth: 0 }}>
      <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <span style={{ width: 9, height: 9, borderRadius: '50%', background: light.color, flex: 'none' }} />
        <b style={{ color: 'var(--ux-text)' }}>{light.word}</b>
        <span>· 30 días</span>
      </span>
      <span style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
        <b style={{ fontSize: 17, color: (health.big ?? 0) >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{rWord(health.big)}</b>
        <span>{health.bigWord}</span>
      </span>
      {p && (
        <svg viewBox="0 0 240 46" preserveAspectRatio="none" style={{ width: '100%', height: 36 }} role="img"
          aria-label={`Sus señales en vivo, una tras otra: ${rWord(total, 1)} en total`}>
          <line x1="0" x2="240" y1={p.zero} y2={p.zero} stroke="var(--ux-line)" strokeDasharray="3 3" />
          <path d={p.line} fill="none" stroke={p.last >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <span>
        {health.liveN ? <>{plural(health.liveN, 'señal', 'señales')} en vivo: <b style={{ color: total >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{rWord(total, 1)}</b></> : 'sin señales en vivo'}
      </span>
      <span>
        {health.realN ? <>{plural(health.realN, 'trade real', 'trades reales')}: <b style={{ color: (health.realAvg ?? 0) >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{rWord(health.realAvg)}</b> c/u · {health.pnl >= 0 ? '+' : '−'}{Math.abs(health.pnl).toFixed(2)} USDT</> : 'sin trades reales'}
      </span>
      <RegimeStrip cells={health.regime} height={7} />
      {word && <span style={{ color: word.tone === 'down' ? 'var(--ux-down-text)' : 'var(--ux-up-text)' }}>{word.text}</span>}
    </div>
  );
}

function StrategyCard({ card, health, tickets, automatic, suiteCount, real = false, open, onView, onArm, onEdit, onDisarm }) {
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
          const auto = automaticOf(automatic, arm.id);
          return (
            <span key={arm.id} className="ux-row ux-gap-6 ux-wrap">
              <span className="ux-chip-box" title={`Armada el ${shortDate(arm.armed_at)}`}>
                {armWord(arm, suiteCount)}
                {arms.length > 1 && <button type="button" className="ux-chip-x" aria-label="Desarmar esta" title="Desarmar esta" onClick={() => onDisarm([arm])}>×</button>}
              </span>
              {auto && (
                <span className="ux-chip-box up" title={`Cada señal sale sola con la salida de la versión ${arm.v}: ${exitWords(docOf(item, arm.v))}. ${accountShort(real)}${own.length ? ' Las monedas con ticket siguen con su ticket.' : ''}`}>
                  automática · su salida
                </span>
              )}
              {!auto && own.length === 0 && <span className="ux-chip-box warn">sin tickets: solo avisa</span>}
              {on > 0 && <span className="ux-chip-box up" title={own.filter(t => t.on).map(t => `${t.symbol}: ${ticketText(t)}`).join('\n')}>{on === 1 ? '1 ticket listo' : `${on} tickets listos`}</span>}
              {off > 0 && <span className="ux-chip-box">{off === 1 ? '1 ticket apagado' : `${off} tickets apagados`}</span>}
            </span>
          );
        }) : <span className="ux-small ux-muted">Guardada para {item.symbol} · {item.tf} · nadie la vigila</span>}
      </div>
      <StrategyHealth health={health} />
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

/**
 * El panel para armar o cambiar lo armado: versión, marco, monedas, ajustes, la automática y el ticket opcional. real: el
 * permiso de operar en Real; bot: { coins, directions } del bot, para avisar las monedas que no opera (02/12)
 */
function ArmPanel({ card, arm, tickets, automatic, suiteSymbols, autoOn, real = false, bot = null, onClose, onDone, onBotChanged, onOpenKitchen }) {
  const { item } = card;
  const wasAuto = !!(arm && automaticOf(automatic, arm.id));
  const wasAutoTest = !!(arm && automaticOf(automatic, arm.id)?.test);
  const [form, setForm] = useState(() => {
    const v = arm?.v ?? card.last;
    const tf = arm?.tf ?? (LIVE_TFS.includes(item.tf) ? item.tf : '15m');
    const scope = !arm ? 'one' : arm.symbols === 'all' ? 'all' : arm.symbols.length === 1 && arm.symbols[0] === item.symbol ? 'one' : 'pick';
    const doc = docOf(item, v);
    return { v, tf, scope, coins: arm && arm.symbols !== 'all' ? arm.symbols : [item.symbol], ticketOn: false, ticket: blankTicket(doc?.exit, doc?.side), replace: true,
      autoOn: wasAuto, autoTest: wasAutoTest };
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
  // La automática (02/12): un ticket en todas sus monedas la vuelve inútil, así que el panel deja una de las dos. Se
  // enciende (con su palabra) si es nueva para lo que queda armado; se apaga si estaba y ya no se quiere
  const sameArm = !!arm && !changed;
  const autoTurnOn = form.autoOn && !form.ticketOn && !(wasAuto && sameArm);
  const autoTurnOff = !form.autoOn && wasAuto && sameArm;
  // Solo cambió «en firme» o «de prueba» de la automática que ya estaba (04/12): se guarda sin volver a pedir la palabra
  const autoTestChanged = form.autoOn && !form.ticketOn && wasAuto && sameArm && wasAutoTest !== !!form.autoTest;
  const exitText = exitWords(doc);
  const problem = form.scope === 'pick' && !form.coins.length ? 'Elige al menos una moneda.'
    : form.ticketOn ? ticketProblem(form.ticket) : null;
  const account = accountInfo(bookAccount());
  const plan = armPlan({ v: form.v, tf: form.tf, symbols, suiteCount: suiteSymbols.length, ticket: form.ticketOn ? form.ticket : null,
    tickets: own.length, keep, autoOn, replaced, automatic: form.autoOn && !form.ticketOn ? exitText : null, real, account });
  // Las monedas que el bot no opera (02/12): con un ticket o en automática, sus órdenes se rechazarían
  const gapSides = form.ticketOn ? form.ticket.sides : ['long', 'short'].includes(doc?.side) ? doc.side : 'both';
  const gaps = form.ticketOn || form.autoOn ? chosenGaps(coins, gapSides, bot?.coins, bot?.directions) : [];
  const versionText = (version) => `v${version.v}${version.at ? ` · guardada el ${dayMonth(version.at)} a las ${clockText(version.at)}` : ''}`;

  const submit = async () => {
    if (problem) return;
    if (form.ticketOn) {
      if (!(await confirmTicket('Armar y dejar el ticket listo', `«${item.name}» v${form.v} · ${form.tf}`, form.ticket, coins.length, real))) return;
    } else if (autoTurnOn) {
      if (!(await confirmAutomatic({ title: arm ? 'Cambiar y encender la automática' : 'Armar en automática', subject: `«${item.name}» v${form.v} · ${form.tf}`,
        v: form.v, exitText, coins: coins.length, keep, autoOn, real }))) return;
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
      let autoText = '';
      if (autoTurnOn || autoTurnOff || autoTestChanged) {
        try {
          await saveAutomatic(id, autoTurnOn || autoTestChanged, form.autoTest);
          autoText = autoTestChanged ? `Automática: sus trades ahora son ${form.autoTest ? 'de prueba' : 'en firme'}.`
            : autoTurnOn ? `Automática encendida: sus señales salen solas con la salida de la versión${form.autoTest ? ', como trades de prueba' : ''}.` : 'Automática apagada.';
        } catch (error) {
          failed.push(`la automática: ${error.message}`);
        }
      }
      notify({ tone: failed.length ? 'bad' : 'ok', title: `${arm ? 'Cambiada' : 'Armada'} «${item.name}» v${form.v} en ${form.tf}`,
        text: [`${coinsText(symbols, suiteSymbols.length)}. Cuenta desde la próxima vela que cierre.`,
          form.ticketOn ? `${ready === 1 ? '1 ticket listo' : `${ready} tickets listos`}.` : '', autoText,
          failed.length ? `No se pudo: ${failed[0]}${failed.length > 1 ? ` (y ${failed.length - 1} más)` : ''}.` : ''].filter(Boolean).join(' '),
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
              <b>Automática</b><span className="ux-small ux-muted">con la salida de la estrategia</span><span className="ux-grow" />
              <button type="button" className={`ux-switch ${form.autoOn && !form.ticketOn ? 'on' : ''}`} role="switch" aria-checked={form.autoOn && !form.ticketOn}
                aria-label="Automática con la salida de la estrategia"
                onClick={() => set(form.autoOn && !form.ticketOn ? { autoOn: false } : { autoOn: true, ticketOn: false })}><span /></button>
            </span>
            <span className="ux-small ux-muted">
              {form.autoOn && !form.ticketOn
                ? `Cada señal, en cualquiera de sus monedas, envía sola una orden con la salida de la versión ${form.v}: ${exitText}. Una moneda con ticket sigue con su ticket. ${accountShort(real)}`
                : `Sin ticket por moneda: cada señal sale con la salida que guardaste en la cocina, la misma que juzga el backtesting global. ${accountShort(real)}`}
            </span>
            {form.autoOn && !form.ticketOn && <TestChoice value={!!form.autoTest} onChange={v => set({ autoTest: v })} />}
          </div>
        </div>
        <div className="ux-arm-step"><span className="ux-step-no">6</span>
          <div className="ux-col">
            <span className="ux-row ux-gap-8">
              <b>Ticket para la semiautomática</b><span className="ux-small ux-muted">opcional</span><span className="ux-grow" />
              <button type="button" className={`ux-switch ${form.ticketOn ? 'on' : ''}`} role="switch" aria-checked={form.ticketOn}
                aria-label="Dejar un ticket listo" onClick={() => set(form.ticketOn ? { ticketOn: false } : { ticketOn: true, autoOn: false })}><span /></button>
            </span>
            {form.ticketOn ? <TicketForm form={form.ticket} onChange={ticket => set({ ticket })} />
              : <span className="ux-small ux-muted">{own.length ? `Tiene ${own.length === 1 ? '1 ticket' : `${own.length} tickets`}: ${keep ? 'se conservan en las monedas que siguen' : changed && form.replace ? 'se quitan con lo armado antes' : 'quedan como están'}. Enciéndelo para poner el mismo en todas sus monedas.`
                : form.autoOn ? 'Con la automática no hace falta: un ticket solo cambia la orden de su moneda. Se pone después, moneda por moneda, desde el tablero.'
                  : 'Sin ticket, sus señales solo avisan. Se puede poner después, moneda por moneda, desde el tablero.'}</span>}
          </div>
        </div>
        <div className="ux-plan">
          <b>Lo que va a pasar</b>
          {plan.map((line, i) => (
            <span key={i}>• {line.text}{line.account && (<>{' '}{account.known ? <b className={account.real ? 'ux-text-real' : 'ux-text-demo'}>{account.label}{account.name ? ` · ${account.name}` : ''}</b> : 'la cuenta activa del bot'}.</>)}</span>
          ))}
        </div>
        <BotGapsNote gaps={gaps} what={form.ticketOn ? 'Con el ticket' : 'En automática'} onDone={onBotChanged} />
        {problem && <span className="ux-small ux-down">{problem}</span>}
      </div>
      <div className="ux-editor-foot">
        <button type="button" className="ux-btn" onClick={onClose}>Cancelar</button>
        <button type="button" className="ux-btn ux-btn-primary" disabled={busy || !!problem} onClick={submit}>
          {form.ticketOn ? 'Armar y dejar el ticket listo…' : autoTurnOn ? (arm ? 'Guardar y encender la automática…' : 'Armar en automática…')
            : arm ? (replaced ? 'Cambiar…' : 'Guardar los cambios') : 'Armar'}
        </button>
      </div>
    </aside>
  );
}

/** Qué es cada cosa, cuando no hay nada abierto en el panel */
export function ExplainCard({ onNewInKitchen }) {
  return (
    <aside className="ux-card ux-section ux-arm-help" aria-label="Qué es cada cosa">
      <h2 className="ux-h2">Guardar, armar, ticket, automática y semiautomática</h2>
      <div className="ux-explain ux-muted">
        <span><b>Guardar</b> (en la pestaña «Cocina» del gráfico) solo deja escrita la estrategia: nadie la mira.</span>
        <span><b>Armar</b> es pedirle al servidor que la vigile: al cierre de cada vela evalúa esa versión exacta, en el marco y las monedas que elijas, pinta su semáforo en el tablero y anota y avisa cada señal. Armar no envía órdenes.</span>
        <span><b>Desarmar</b> es dejar de vigilarla: sale del tablero y ya no da señales. La estrategia sigue guardada.</span>
        <span><b>Ticket</b> es la orden que quieres que salga si esa estrategia da señal en esa moneda: qué lados opera, el tamaño, el stop y el objetivo. Sin ticket ni automática, una señal solo avisa.</span>
        <span><b>Automática</b> es un interruptor por estrategia armada: cada señal, en cualquiera de sus monedas, sale con la salida que guardaste en la cocina (la que juzga el backtesting global). Una moneda con ticket sigue con su ticket.</span>
        <span><b>Semiautomática</b> es el interruptor general, en el tablero. Encendida, una señal con su ticket listo, o de una estrategia en automática, que pase los frenos envía sola esa orden al bot. Apagada (como viene), nada se envía.</span>
        <span><b>Demo o Real:</b> la central solo envía con una cuenta Demo activa en el bot. Para operar en Real, activa tu cuenta Real en Bot › Configuración › Cuentas y permite Real en el tablero, en la tarjeta de la semiautomática. Para volver, activa la Demo.</span>
      </div>
      <button type="button" className="ux-btn ux-btn-sm ux-self-start" onClick={onNewInKitchen}><IconPlus size={12} />Nueva en la Cocina</button>
    </aside>
  );
}

export default function CentralStrategies({ loaded = true, cards, tickets, automatic = [], suiteSymbols, autoOn, real = false, bot = null, onChanged, onBotChanged, onView, onNewInKitchen }) {
  const [show, setShow] = useState('all');
  const [panel, setPanel] = useState(null);
  // Como le va a cada una (03/12): sus señales en vivo y su régimen (las rutas del seguimiento del journal) y sus trades
  // reales del journal del bot, en los últimos 30 días
  const [backtest] = useInsight(`/api/journal/insights/backtest?days=${HEALTH_DAYS}`);
  const [regime] = useInsight(`/api/journal/insights/regime?days=${HEALTH_DAYS}`);
  const [trades, setTrades] = useState(null);
  useEffect(() => {
    let alive = true;
    const read = () => getJson(`/api/bot/journal?days=${HEALTH_DAYS}`).then(d => { if (alive) setTrades(d.trades || []); }).catch(() => { if (alive) setTrades(t => t || []); });
    read();
    const timer = setInterval(read, 120000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
  const health = useMemo(() => {
    if (!backtest.data || !regime.data || !trades) return null;
    const { cards: list } = strategyCards({ report: { groups: realGroups(trades) }, backtest: backtest.data, regime: regime.data, blocks: { strategies: [] }, stops: { rows: [] } });
    return new Map(list.map(c => [c.key, c]));
  }, [backtest.data, regime.data, trades]);   // { id, armId }: la estrategia del panel y lo armado que se cambia
  const armedCount = cards.filter(c => c.arms.length).length;
  const list = useMemo(() => cards.filter(c => show === 'all' || (show === 'armed' ? c.arms.length : !c.arms.length))
    // Armadas primero; dentro, las que ya hicieron trades reales, después las que solo dieron señales en vivo y al final las
    // que no hicieron nada en 30 días (03/12, pedido del usuario)
    .sort((a, b) => (b.arms.length ? 1 : 0) - (a.arms.length ? 1 : 0)
      || workRank(health?.get(`central:${b.item.name}`)) - workRank(health?.get(`central:${a.item.name}`))
      || String(a.item.name).localeCompare(String(b.item.name))), [cards, show, health]);
  const panelCard = panel && cards.find(c => c.item.id === panel.id);
  const panelArm = panelCard && panel.armId ? panelCard.arms.find(a => a.id === panel.armId) : null;

  const disarm = async (card, arms) => {
    const own = (tickets || []).filter(t => arms.some(a => a.id === t.arm)).length;
    const autos = arms.filter(a => automaticOf(automatic, a.id)).length;
    const ok = await confirmAction({
      title: arms.length === 1 ? 'Desarmar' : `Desarmar las ${arms.length}`, subject: `«${card.item.name}»`, tone: 'danger', danger: true, confirmLabel: 'Desarmar',
      lines: [...arms.map(a => `Deja de vigilar ${armWord(a, suiteSymbols.length)}.`), own ? `${own === 1 ? 'Su ticket se quita' : `Sus ${own} tickets se quitan`}.` : '',
        autos ? 'Su automática se apaga.' : '', 'La estrategia sigue guardada: se vuelve a armar cuando quieras.'],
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
          <StrategyCard key={card.item.id} card={card} health={health ? health.get(`central:${card.item.name}`) || null : undefined} tickets={tickets} automatic={automatic} suiteCount={suiteSymbols.length} real={real} open={panel?.id === card.item.id}
            onView={view} onArm={c => setPanel({ id: c.item.id, armId: null })} onEdit={(c, arm) => setPanel({ id: c.item.id, armId: arm.id })}
            onDisarm={arms => disarm(card, arms)} />
        ))}
      </section>
      {panelCard ? (
        <ArmPanel key={`${panel.id}|${panel.armId || ''}`} card={panelCard} arm={panelArm} tickets={tickets} automatic={automatic} suiteSymbols={suiteSymbols} autoOn={autoOn}
          real={real} bot={bot} onClose={() => setPanel(null)} onDone={() => { setPanel(null); onChanged(); }} onBotChanged={onBotChanged} onOpenKitchen={view} />
      ) : <ExplainCard onNewInKitchen={onNewInKitchen} />}
    </div>
  );
}

