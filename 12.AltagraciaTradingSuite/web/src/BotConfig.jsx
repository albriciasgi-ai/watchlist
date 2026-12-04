// Configuración del bot (29/11/2026, fase 2 del rediseño; antes una sola página larga, como App 10). Por secciones:
// riesgo, orígenes de alertas, monedas (con su editor al lado), cuentas de Bybit, acciones con Alpaca (02/12, AlpacaConfig.jsx),
// celulares y método de ejecución.
// Cada cambio pide la confirmación propia con el antes → después, y el servidor sigue pidiendo su palabra:
// CAMBIAR_CONFIG y, el apalancamiento (que el bot fija ya en Bybit, desde el 13/11), CAMBIAR_APALANCAMIENTO.
import React, { useCallback, useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import AlpacaConfig from './AlpacaConfig.jsx';
import BotAccounts from './BotAccounts.jsx';
import MobileDevices from './MobileDevices.jsx';
import NotifyConfig from './NotifyConfig.jsx';
import { usePoll, usePulse } from './botPulse.js';
import { dailyRisk, originsSummary } from './botCabin.js';
import { DIRECTION_WORDS, ORIGIN_LIST, accountInfo, directionWord, fixed, num } from './ux.js';
import { askText, confirmAction, notify } from './uxDialogs.jsx';
import { EmptyState, Pill } from './uxParts.jsx';
import { IconBell, IconCoins, IconGear, IconNote, IconPhone, IconPlus, IconSearch, IconShield, IconWallet, IconWarn, IconX } from './uxIcons.jsx';

const CONFIG_WORD = 'CAMBIAR_CONFIG';
const LEVERAGE_WORD = 'CAMBIAR_APALANCAMIENTO';
const pctOf = (fraction) => (num(fraction) === null ? '' : String(+(Number(fraction) * 100).toFixed(4)));
const SYMBOL_RE = /^[A-Z0-9]{2,20}USDT$/;
const DIRECTIONS = [['DISABLED', 'Nada'], ['LONG', 'Largos'], ['SHORT', 'Cortos'], ['BOTH', 'Ambos']];
const DIRECTION_TONES = { BOTH: 'accent', LONG: 'up', SHORT: 'down', DISABLED: 'neutral' };

export const SECTIONS = [
  ['riesgo', 'Riesgo', IconShield],
  ['origenes', 'Orígenes de alertas', IconBell],
  ['monedas', 'Monedas', IconCoins],
  ['cuentas', 'Cuentas de Bybit', IconWallet],
  ['alpaca', 'Acciones (Alpaca)', IconWallet],
  ['celulares', 'Celulares', IconPhone],
  ['avisos', 'Avisos (Telegram y correo)', IconNote],
  ['ejecucion', 'Ejecución', IconGear],
];

/** Un cambio al bot con la confirmación propia; devuelve true si se hizo */
async function change(spec, path, body, done) {
  if (!(await confirmAction(spec))) return false;
  try {
    await postJson(path, body);
    notify({ tone: 'ok', title: done });
    return true;
  } catch (e) {
    notify({ tone: 'bad', title: 'El bot no lo aceptó.', text: e.message });
    return false;
  }
}

// ---------- Riesgo ----------
function RiskSection({ settings, coins, onChanged }) {
  const risk = dailyRisk(settings);
  const [limit, setLimit] = useState(String(settings.daily_risk_limit ?? ''));
  const [all, setAll] = useState('');
  useEffect(() => setLimit(String(settings.daily_risk_limit ?? '')), [settings.daily_risk_limit]);
  const values = [...new Set(coins.map(c => fixed(c.risk_amount)))];
  return (
    <div className="ux-col ux-gap-12">
      <div className="ux-config-grid">
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head"><span>Arriesgado hoy</span>{risk.share !== null && <b className={risk.share >= 1 ? 'ux-down' : risk.share >= 0.7 ? 'ux-warn-text' : 'ux-muted'}>{Math.round(risk.share * 100)}%</b>}</div>
          <span><span className="ux-big">{fixed(risk.used)}</span> <span className="ux-unit">{risk.limit > 0 ? `de ${fixed(risk.limit)} USDT` : 'USDT · sin límite'}</span></span>
          {risk.share !== null && <div className="ux-meter"><div className={`ux-meter-fill ${risk.share >= 1 ? 'down' : risk.share >= 0.7 ? 'warn' : ''}`} style={{ width: `${Math.min(100, risk.share * 100)}%` }} /></div>}
          <span className="ux-small ux-muted">{risk.trades} operaciones · día {settings.daily_risk_date || '—'} · vuelve a 0 a medianoche</span>
          <button type="button" className="ux-btn ux-btn-sm ux-self-start" disabled={!(risk.used > 0)}
            onClick={async () => (await change({
              title: 'Volver a cero lo arriesgado hoy', tone: 'warn', account: false, before: `${fixed(risk.used)} USDT`, after: '0.00 USDT', confirmLabel: 'Volver a cero',
              lines: ['El límite del día vuelve a quedar entero: el bot puede abrir más operaciones hoy.'],
            }, '/api/bot/settings/daily-risk-reset', { confirm: CONFIG_WORD }, 'Riesgo del día en cero.')) && onChanged()}>
            Volver a cero…
          </button>
        </div>
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head"><span>Límite diario</span></div>
          <span className="ux-small ux-muted">Al llegar a él, el bot no abre más operaciones hoy. 0 = sin límite.</span>
          <span className="ux-row ux-gap-6">
            <span className="ux-input-wrap"><input className="ux-input" type="number" min="0" step="1" value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="Límite diario en USDT" /><span className="ux-input-suffix">USDT</span></span>
            <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={limit === String(settings.daily_risk_limit ?? '') || !(Number(limit) >= 0) || limit === ''}
              onClick={async () => (await change({
                title: 'Cambiar el límite diario', tone: 'warn', account: false, confirmLabel: 'Guardar el límite',
                before: num(settings.daily_risk_limit) > 0 ? `${fixed(settings.daily_risk_limit)} USDT` : 'sin límite', after: Number(limit) > 0 ? `${fixed(limit)} USDT` : 'sin límite',
                lines: ['Cuenta lo que cada operación pierde en su stop (con comisiones).'],
              }, '/api/bot/settings/daily-risk-limit', { daily_risk_limit: Number(limit), confirm: CONFIG_WORD }, 'Límite diario guardado.')) && onChanged()}>
              Guardar…
            </button>
          </span>
        </div>
        <div className="ux-card ux-kpi">
          <div className="ux-kpi-head"><span>Riesgo por trade, para todas</span></div>
          <span className="ux-small ux-muted">Lo que pierde cada operación en su stop, en las {coins.length} monedas del bot. Hoy: {values.length > 3 ? `${values.length} valores distintos` : values.join(' · ')} USDT.</span>
          <span className="ux-row ux-gap-6">
            <span className="ux-input-wrap"><input className="ux-input" type="number" min="0" step="0.5" value={all} placeholder="USDT" onChange={(e) => setAll(e.target.value)} aria-label="Riesgo por trade para todas" /><span className="ux-input-suffix">USDT</span></span>
            <button type="button" className="ux-btn ux-btn-sm" disabled={!(Number(all) > 0)}
              onClick={async () => {
                if (await change({
                  title: 'Poner el mismo riesgo en todas las monedas', tone: 'warn', account: false, confirmLabel: `Aplicar a ${coins.length}`,
                  before: values.length === 1 ? `${values[0]} USDT` : `${values.length} valores`, after: `${fixed(all)} USDT`,
                  lines: [`Las ${coins.length} monedas del bot quedan con ${fixed(all)} USDT de riesgo por trade.`],
                }, '/api/bot/config/update-risk-all', { risk_amount: Number(all), confirm: CONFIG_WORD }, `Riesgo de ${fixed(all)} USDT en las ${coins.length} monedas.`)) {
                  setAll('');
                  onChanged();
                }
              }}>
              Aplicar a las {coins.length}…
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------- Orígenes ----------
function OriginsSection({ settings, alerts, onChanged }) {
  const summary = originsSummary(settings.allowed_origins, alerts);
  return (
    <div className="ux-col ux-gap-8">
      <span className="ux-small ux-muted">Qué aplicaciones pueden mandar alertas que el bot opere. Una alerta de un origen bloqueado queda anotada, sin operar.</span>
      {ORIGIN_LIST.map(([id, label, text]) => {
        const s = summary.find(o => o.id === id) || {};
        return (
          <div key={id} className="ux-card ux-option">
            <button type="button" role="switch" aria-checked={!!s.on} aria-label={`${label}: ${s.on ? 'permitido' : 'bloqueado'}`} className={`ux-switch ${s.on ? 'on' : ''}`}
              onClick={async () => (await change({
                title: `${s.on ? 'Bloquear' : 'Permitir'} las alertas de ${label}`, tone: s.on ? 'info' : 'warn', withAccount: !s.on,
                before: s.on ? 'Permitido' : 'Bloqueado', after: s.on ? 'Bloqueado' : 'Permitido', confirmLabel: s.on ? 'Bloquear' : 'Permitir',
                lines: [s.on ? 'Sus alertas quedan anotadas como bloqueadas, sin operar.' : 'Sus alertas abrirán operaciones en la cuenta activa, con el riesgo de cada moneda.'],
              }, '/api/bot/settings/allowed-origins', { origin: id, enabled: !s.on, confirm: CONFIG_WORD }, `${label}: ${s.on ? 'bloqueado' : 'permitido'}.`)) && onChanged()}>
              <span />
            </button>
            <div className="ux-col ux-grow">
              <b>{label}</b>
              <span className="ux-small ux-muted">{text}</span>
            </div>
            <span className="ux-small ux-muted">{s.blocked ? `${s.blocked} bloqueada${s.blocked === 1 ? '' : 's'} en 24 h` : ''}</span>
            <Pill tone={s.on ? 'up' : 'neutral'}>{s.on ? 'PERMITIDO' : 'BLOQUEADO'}</Pill>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Monedas ----------
const formOf = (coin, direction) => ({
  direction: direction || 'DISABLED',
  risk: String(coin?.risk_amount ?? '3'),
  sl: coin ? pctOf(coin.stop_loss_percent) : '2.2',
  tp: coin ? pctOf(coin.take_profit_percent) : '4.5',
  lev: String(coin?.leverage ?? '10'),
  symbol: coin?.symbol || '',
});

function problemsOf(form, adding) {
  const out = {};
  if (adding && !SYMBOL_RE.test(form.symbol)) out.symbol = 'Una moneda de Bybit terminada en USDT, como LINKUSDT';
  if (!(Number(form.risk) > 0)) out.risk = 'Mayor que 0';
  if (!(Number(form.sl) > 0 && Number(form.sl) <= 50)) out.sl = 'De 0 a 50%';
  if (!(Number(form.tp) > 0 && Number(form.tp) <= 500)) out.tp = 'De 0 a 500%';
  const lev = Number(form.lev);
  if (!(Number.isInteger(lev) && lev >= 1 && lev <= 100)) out.lev = 'Un entero de 1 a 100';
  return out;
}

function CoinEditor({ coin, direction, adding, positions, onClose, onSaved }) {
  const [form, setForm] = useState(() => formOf(coin, direction));
  useEffect(() => setForm(formOf(coin, direction)), [coin, direction]);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: key === 'symbol' ? e.target.value.toUpperCase().trim() : e.target.value }));
  const problems = problemsOf(form, adding);
  const before = formOf(coin, direction);
  const changes = adding ? [] : [
    form.direction !== before.direction && { kind: 'direction', label: 'Qué puede operar', from: directionWord(before.direction), to: directionWord(form.direction) },
    form.risk !== before.risk && { kind: 'config', label: 'Riesgo por trade', from: `${fixed(before.risk)} USDT`, to: `${fixed(form.risk)} USDT` },
    form.sl !== before.sl && { kind: 'config', label: 'Stop', from: `${before.sl}%`, to: `${form.sl}%` },
    form.tp !== before.tp && { kind: 'config', label: 'Objetivo', from: `${before.tp}%`, to: `${form.tp}%` },
    form.lev !== before.lev && { kind: 'leverage', label: 'Apalancamiento · en Bybit, ya', from: `${before.lev}x`, to: `${form.lev}x` },
  ].filter(Boolean);
  const openHere = positions.filter(p => p.symbol === (coin?.symbol || form.symbol) && num(p.size) > 0);
  const valid = !Object.keys(problems).length;
  const field = (key, label, suffix, step) => (
    <label className="ux-field">
      <span>{label}</span>
      <span className="ux-input-wrap"><input className={`ux-input ${problems[key] ? 'bad' : ''}`} type="number" step={step} value={form[key]} onChange={set(key)} /><span className="ux-input-suffix">{suffix}</span></span>
      {problems[key] ? <span className="ux-down ux-small">{problems[key]}</span> : !adding && form[key] !== before[key] ? <span className="ux-accent-text ux-small">antes {before[key]}{suffix === '%' ? '%' : suffix === 'x' ? 'x' : ''}</span> : null}
    </label>
  );

  const save = async () => {
    if (!valid) return;
    if (adding) {
      const ok = await change({
        title: 'Agregar la moneda al bot', subject: form.symbol, tone: 'info', account: false, confirmLabel: 'Agregar',
        lines: [`Riesgo ${fixed(form.risk)} USDT · stop ${form.sl}% · objetivo ${form.tp}% · apalancamiento ${form.lev}x.`, 'Queda «Desactivada» hasta que elijas qué puede operar.'],
      }, '/api/bot/config/add', {
        symbol: form.symbol, risk_amount: Number(form.risk), stop_loss_percent: Number(form.sl) / 100, take_profit_percent: Number(form.tp) / 100,
        leverage: Number(form.lev), confirm: CONFIG_WORD,
      }, `${form.symbol} agregada: queda desactivada hasta que elijas qué opera.`);
      if (ok) onSaved(form.symbol);
      return;
    }
    if (!changes.length) return;
    const lev = changes.some(c => c.kind === 'leverage');
    const ok = await confirmAction({
      title: `Guardar ${coin.symbol} en el bot`, tone: 'warn', withAccount: lev, confirmLabel: 'Guardar en el bot',
      lines: [
        ...changes.map(c => `${c.label}: ${c.from} → ${c.to}`),
        lev ? (openHere.length ? `La posición abierta de ${coin.symbol} cambia su margen y su precio de liquidación (o Bybit lo rechaza y el apalancamiento no cambia).` : 'El apalancamiento se fija ya en Bybit para la cuenta activa.') : null,
      ],
    });
    if (!ok) return;
    const done = [];
    try {
      if (changes.some(c => c.kind === 'config')) {
        await postJson('/api/bot/config/update', {
          symbol: coin.symbol, risk_amount: Number(form.risk), stop_loss_percent: Number(form.sl) / 100, take_profit_percent: Number(form.tp) / 100, confirm: CONFIG_WORD,
        });
        done.push('riesgo y salida');
      }
      if (changes.some(c => c.kind === 'direction')) {
        await postJson('/api/bot/directions/update', { symbol: coin.symbol, direction: form.direction, confirm: CONFIG_WORD });
        done.push('qué opera');
      }
      if (lev) {
        await postJson('/api/bot/config/leverage', { symbol: coin.symbol, leverage: Number(form.lev), confirm: LEVERAGE_WORD });
        done.push('apalancamiento');
      }
      notify({ tone: 'ok', title: `${coin.symbol} guardada.`, text: `Cambió ${done.join(', ')}.` });
    } catch (e) {
      notify({ tone: 'bad', title: `${coin.symbol}: el bot no aceptó todo.`, text: `${done.length ? `Se guardó ${done.join(', ')}. ` : ''}${e.message}` });
    }
    onSaved(coin.symbol);
  };

  const readPrecision = async () => {
    try {
      await postJson(`/api/bot/config/sync-precision/${coin.symbol}`, { confirm: CONFIG_WORD });
      notify({ tone: 'ok', title: `Precisión de ${coin.symbol} leída de Bybit.` });
      onSaved(coin.symbol);
    } catch (e) {
      notify({ tone: 'bad', title: 'No se pudo leer la precisión.', text: e.message });
    }
  };

  return (
    <aside className="ux-card ux-editor" aria-label={adding ? 'Agregar una moneda' : `Editar ${coin.symbol}`}>
      <div className="ux-editor-head">
        <div className="ux-col ux-grow">
          <b className="ux-h3">{adding ? 'Agregar una moneda' : `Editar ${coin.symbol}`}</b>
          <span className="ux-small ux-muted">
            {adding ? 'Bybit, perpetuo USDT' : openHere.length ? `${openHere.length === 1 ? '1 posición abierta' : `${openHere.length} posiciones abiertas`} en esta moneda` : 'Sin posiciones abiertas en esta moneda'}
          </span>
        </div>
        <button type="button" className="ux-icon-btn" aria-label="Cerrar el panel" onClick={onClose}><IconX size={14} /></button>
      </div>
      <div className="ux-editor-body">
        {adding && (
          <label className="ux-field">
            <span>Moneda</span>
            <input className={`ux-input ${form.symbol && problems.symbol ? 'bad' : ''}`} placeholder="LINKUSDT" value={form.symbol} onChange={set('symbol')} />
            {form.symbol && problems.symbol && <span className="ux-down ux-small">{problems.symbol}</span>}
          </label>
        )}
        {!adding && (
          <div className="ux-col ux-gap-4">
            <span className="ux-label ux-strong">Qué puede operar</span>
            <div className="ux-segmented ux-segmented-full" role="radiogroup" aria-label="Qué puede operar">
              {DIRECTIONS.map(([id, text]) => (
                <button key={id} type="button" role="radio" aria-checked={form.direction === id} className={form.direction === id ? 'on' : ''}
                  onClick={() => setForm(f => ({ ...f, direction: id }))}>{text}</button>
              ))}
            </div>
          </div>
        )}
        <div className="ux-field-row">
          {field('risk', 'Riesgo por trade', 'USDT', '0.5')}
          {field('sl', 'Stop', '%', '0.1')}
          {field('tp', 'Objetivo', '%', '0.1')}
        </div>
        <div className="ux-col ux-gap-4">
          <div className="ux-field-row ux-field-row-2">{field('lev', 'Apalancamiento', 'x', '1')}</div>
          {!adding && form.lev !== before.lev && (
            <div className="ux-banner ux-banner-warn ux-small">
              <IconWarn size={14} />
              <span>Se fija ya en Bybit para la cuenta activa.{openHere.length ? ` La posición abierta de ${coin.symbol} cambia su margen y su precio de liquidación.` : ''}</span>
            </div>
          )}
        </div>
        {!adding && (
          <div className="ux-well ux-row ux-between ux-small">
            <span className="ux-muted">Precisión de Bybit: tick {coin.tick_size} · paso {coin.step_size} · mínimo {coin.min_qty}</span>
            <button type="button" className="ux-link" onClick={readPrecision}>Leer otra vez</button>
          </div>
        )}
        {changes.length > 0 && (
          <div className="ux-summary">
            <span className="ux-accent-text ux-strong ux-small">Vas a cambiar</span>
            {changes.map(c => (
              <div key={c.label} className="ux-row ux-between"><span>{c.label}</span><span><span className="ux-muted ux-strike">{c.from}</span> → <b>{c.to}</b></span></div>
            ))}
          </div>
        )}
      </div>
      <div className="ux-editor-foot">
        <button type="button" className="ux-btn" onClick={onClose}>{changes.length ? 'Descartar' : 'Cerrar'}</button>
        <button type="button" className="ux-btn ux-btn-primary" disabled={!valid || (!adding && !changes.length)} onClick={save}
          title={!valid ? 'Revisa los campos en rojo' : !adding && !changes.length ? 'Sin cambios' : ''}>
          {adding ? 'Agregar al bot…' : 'Guardar en el bot…'}
        </button>
      </div>
    </aside>
  );
}

function CoinsSection({ coins, directions, positions, onChanged }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);   // la moneda que se edita, o '+' para agregar una
  const operating = coins.filter(c => (directions[c.symbol] || 'DISABLED') !== 'DISABLED');
  const q = query.trim().toUpperCase();
  const shown = coins.filter(c => (!q || c.symbol.includes(q))
    && (filter === 'all' || (filter === 'on' ? (directions[c.symbol] || 'DISABLED') !== 'DISABLED' : (directions[c.symbol] || 'DISABLED') === 'DISABLED')));
  const coin = editing && editing !== '+' ? coins.find(c => c.symbol === editing) : null;
  const riskAll = async () => {
    const value = await askText({
      title: 'Riesgo por trade para todas', tone: 'warn', account: false, confirmLabel: (t) => `Aplicar a las ${coins.length}`,
      lines: [`Las ${coins.length} monedas del bot quedan con ese riesgo por trade.`],
      input: { label: 'Riesgo por trade', numeric: true, suffix: 'USDT', validate: (t) => (Number(t) > 0 ? null : 'Mayor que 0') },
    });
    if (!value) return;
    try {
      await postJson('/api/bot/config/update-risk-all', { risk_amount: Number(value), confirm: CONFIG_WORD });
      notify({ tone: 'ok', title: `Riesgo de ${fixed(value)} USDT en las ${coins.length} monedas.` });
      onChanged();
    } catch (e) {
      notify({ tone: 'bad', title: 'El bot no lo aceptó.', text: e.message });
    }
  };
  return (
    <div className="ux-coins">
      <section className="ux-card ux-section ux-grow">
        <div className="ux-row ux-gap-10">
          <h2 className="ux-h2">Monedas del bot</h2>
          <span className="ux-small ux-muted">{coins.length} · lo que puede operar y con cuánto riesgo</span>
          <span className="ux-grow" />
          <button type="button" className="ux-btn ux-btn-primary ux-btn-sm" onClick={() => setEditing('+')}><IconPlus size={12} />Agregar moneda</button>
        </div>
        <div className="ux-row ux-gap-8">
          <span className="ux-search"><IconSearch size={13} /><input placeholder="Buscar moneda" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar moneda" /></span>
          <div className="ux-segmented ux-segmented-sm">
            {[['all', `Todas ${coins.length}`], ['on', `Operan ${operating.length}`], ['off', `Desactivadas ${coins.length - operating.length}`]].map(([id, text]) => (
              <button key={id} type="button" className={filter === id ? 'on' : ''} onClick={() => setFilter(id)}>{text}</button>
            ))}
          </div>
          <span className="ux-grow" />
          <button type="button" className="ux-btn ux-btn-sm" onClick={riskAll}>Riesgo para todas…</button>
        </div>
        <div className="ux-table ux-coin-table" role="table">
          <div className="ux-tr ux-th" role="row">
            <span>Moneda</span><span>Opera</span><span>Riesgo / trade</span><span>Stop</span><span>Objetivo</span><span>Apalanc.</span><span>Precisión de Bybit</span><span />
          </div>
          {shown.map(c => {
            const d = directions[c.symbol] || 'DISABLED';
            return (
              <div key={c.symbol} role="row" className={`ux-tr ${editing === c.symbol ? 'on' : ''} ${d === 'DISABLED' ? 'off' : ''}`} onClick={() => setEditing(c.symbol)}>
                <b>{c.symbol}</b>
                <span><Pill tone={DIRECTION_TONES[d]}>{DIRECTION_WORDS[d] || d}</Pill></span>
                <span>{fixed(c.risk_amount)} USDT</span>
                <span>{pctOf(c.stop_loss_percent)}%</span>
                <span>{pctOf(c.take_profit_percent)}%</span>
                <span>{c.leverage ?? '—'}x</span>
                <span className="ux-small ux-muted">{c.tick_size} · {c.step_size} · mín {c.min_qty}</span>
                <span className="ux-accent-text ux-small ux-strong">{editing === c.symbol ? 'Editando' : 'Editar'}</span>
              </div>
            );
          })}
          {!shown.length && <EmptyState icon={IconSearch} compact title="Ninguna moneda con ese filtro" />}
        </div>
        <span className="ux-small ux-muted">«Opera» es la dirección de cada moneda: desactivada, solo largos, solo cortos o ambos lados. La precisión es tick · paso · mínimo.</span>
      </section>
      {editing && (editing === '+' || coin) && (
        <CoinEditor key={editing} coin={coin} direction={coin ? directions[coin.symbol] : 'DISABLED'} adding={editing === '+'} positions={positions}
          onClose={() => setEditing(null)} onSaved={(symbol) => { setEditing(symbol); onChanged(); }} />
      )}
    </div>
  );
}

// ---------- Ejecución ----------
function ExecutionSection({ settings, onChanged }) {
  const integrated = !!settings.use_integrated_tpsl;
  const methods = [
    [true, 'Integrado', 'Una sola llamada: la orden (a mercado o Limit) sale con su TP y su SL. Si la orden entra, ya tiene su protección.'],
    [false, 'Secuencial', 'Primero la orden y después el TP y el SL sobre la posición. Si el SL no se puede poner, el bot cierra la posición y avisa.'],
  ];
  return (
    <div className="ux-col ux-gap-8">
      <span className="ux-small ux-muted">Cómo manda el bot cada operación a Bybit. Vale para las alertas, la semiautomática y el panel de trading.</span>
      {methods.map(([value, label, text]) => (
        <div key={label} className={`ux-card ux-option ${integrated === value ? 'on' : ''}`}>
          <span className={`ux-radio ${integrated === value ? 'on' : ''}`} />
          <div className="ux-col ux-grow"><b>{label}</b><span className="ux-small ux-muted">{text}</span></div>
          {integrated === value ? <Pill tone="accent">EN USO</Pill> : (
            <button type="button" className="ux-btn ux-btn-sm"
              onClick={async () => (await change({
                title: 'Cambiar el método de ejecución', tone: 'warn', account: false, before: integrated ? 'Integrado' : 'Secuencial', after: label,
                confirmLabel: `Usar el ${label.toLowerCase()}`, lines: [text],
              }, '/api/bot/settings/execution-method', { use_integrated: value, confirm: CONFIG_WORD }, `Método ${label.toLowerCase()}.`)) && onChanged()}>
              Usar este…
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** section: la sección a la vista; onSection la cambia (la barra común abre «Cuentas» desde la cuenta) */
export default function BotConfig({ active = true, section = 'monedas', onSection }) {
  const pulse = usePulse(active);
  const [coins, setCoins] = useState(null);
  const [settings, setSettings] = useState(null);
  const [directions, setDirections] = useState({});
  const [error, setError] = useState(null);
  const [accounts] = usePoll('/api/bot/accounts', 60000, active);
  const [mobile] = usePoll('/api/mobile/status', 60000, active);
  const [alerts] = usePoll('/api/bot/alerts?minutes=1440', 60000, active);

  const read = useCallback(async () => {
    try {
      const [c, s, d] = await Promise.all([getJson('/api/bot/config'), getJson('/api/bot/settings'), getJson('/api/bot/directions')]);
      setCoins(c.coins || []);
      setSettings(s);
      setDirections(d.directions || {});
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    read();
    const timer = setInterval(read, 30000);
    return () => clearInterval(timer);
  }, [active, read]);

  const list = accounts.data?.accounts || [];
  const activeAccount = list.find(a => a.active);
  const devices = mobile.data?.devices || [];
  const risk = dailyRisk(settings);
  const origins = originsSummary(settings?.allowed_origins, alerts.data?.alerts);
  const operating = (coins || []).filter(c => (directions[c.symbol] || 'DISABLED') !== 'DISABLED').length;
  const notes = {
    riesgo: !settings ? '…' : risk.limit > 0 ? `${fixed(risk.limit)} USDT por día · usado ${Math.round((risk.share || 0) * 100)}%` : 'Sin límite diario',
    origenes: !settings ? '…' : `${origins.filter(o => o.on).length} de ${origins.length} permitidos`,
    monedas: !coins ? '…' : `${coins.length} · ${operating} operan`,
    cuentas: accounts.error ? 'sin respuesta' : `${list.length} · activa: ${activeAccount?.name || '—'}`,
    alpaca: 'Cuenta paper o live, datos en vivo y ejecutor',
    celulares: mobile.error ? 'sin respuesta' : `${devices.length === 1 ? '1 emparejado' : `${devices.length} emparejados`} · puerta ${mobile.data?.gate?.enabled ? 'encendida' : 'apagada'}`,
    avisos: 'Cada posición abierta, con su imagen',
    ejecucion: !settings ? '…' : settings.use_integrated_tpsl ? 'Integrado: TP y SL con la orden' : 'Secuencial: orden y luego TP y SL',
  };
  const account = accountInfo(pulse.overview?.status?.account, pulse.overview?.status?.mode);
  const body = () => {
    if (error && !coins) return <EmptyState icon={IconWarn} title="El bot no responde" text={error} action={{ label: 'Intentar otra vez', onClick: read }} />;
    if (!coins || !settings) return <div className="ux-muted">Leyendo la configuración del bot…</div>;
    if (section === 'riesgo') return <RiskSection settings={settings} coins={coins} onChanged={read} />;
    if (section === 'origenes') return <OriginsSection settings={settings} alerts={alerts.data?.alerts} onChanged={read} />;
    if (section === 'cuentas') {
      return (
        <section className="ux-card ux-section ux-legacy-in">
          <h2 className="ux-h2">Cuentas de Bybit</h2>
          <BotAccounts active={active} onError={(m) => notify({ tone: 'bad', title: 'No se pudo.', text: m })} onNotice={(m) => notify({ tone: 'ok', title: `${m}.` })} />
        </section>
      );
    }
    if (section === 'alpaca') return <AlpacaConfig active={active} />;
    if (section === 'celulares') {
      return (
        <section className="ux-card ux-section ux-legacy-in">
          <h2 className="ux-h2">Celulares (app Android)</h2>
          <MobileDevices active={active} onError={(m) => notify({ tone: 'bad', title: 'No se pudo.', text: m })} onNotice={(m) => notify({ tone: 'ok', title: `${m}.` })} />
        </section>
      );
    }
    if (section === 'avisos') return <NotifyConfig active={active} />;
    if (section === 'ejecucion') return <ExecutionSection settings={settings} onChanged={read} />;
    return <CoinsSection coins={coins} directions={directions} positions={pulse.book.positions || []} onChanged={read} />;
  };
  return (
    <div className="ux-scroll ux-config">
      <nav className="ux-card ux-config-nav" aria-label="Secciones de la configuración">
        {SECTIONS.map(([id, label, Icon]) => (
          <button key={id} type="button" aria-current={section === id ? 'true' : undefined} className={section === id ? 'on' : ''} onClick={() => onSection?.(id)}>
            <Icon size={16} />
            <span className="ux-col"><b>{label}</b><span className="ux-small">{notes[id]}</span></span>
          </button>
        ))}
        <span className="ux-grow" />
        <div className="ux-well ux-small ux-muted">
          Lo que cambies vale para la cuenta activa{account.known ? <> (<b className={account.real ? 'ux-text-real' : 'ux-text-demo'}>{account.label}</b>)</> : ''}.
          Cada cambio se confirma aquí y el servidor sigue pidiendo su palabra. Las claves de Bybit nunca se muestran.
        </div>
      </nav>
      <div className="ux-config-body">{body()}</div>
    </div>
  );
}
