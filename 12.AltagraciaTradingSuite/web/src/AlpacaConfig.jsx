// Bot › Configuración › Acciones (Alpaca) (02/12/2026, docs/PLAN_ACCIONES_SUITE.md, «paso a real»): lo que hace falta
// para practicar en vivo con una cuenta paper de Alpaca, en tres pasos, y los ajustes de las acciones del bot.
//   1. la cuenta de Alpaca del bot: agregarla (también con las claves de datos de la suite, sin escribirlas), activarla y
//      apagar Alpaca;
//   2. los datos en vivo de la suite (stocks_live): apagado (diferido 17.5 min), IEX (gratis, un exchange) o SIP (pago);
//   3. el ejecutor de las órdenes de acciones (stocks_executor): el simulador o el bot.
// Los pasos 2 y 3 quedan en config/suite.json y valen al reiniciar la suite. Cada cambio se confirma aquí y el servidor
// pide su palabra (CAMBIAR_CLAVES, CAMBIAR_CUENTA, CAMBIAR_CONFIG; el ejecutor «bot», además ENVIAR_ORDEN_REAL, y una
// cuenta Live, PERMITIR_LIVE). Las claves nunca se muestran.
import React, { useCallback, useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import { fixed } from './ux.js';
import { confirmAction, notify } from './uxDialogs.jsx';
import { Pill } from './uxParts.jsx';

const fmt = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : fixed(v, d));
const LIVE_OPTIONS = [
  ['', 'Apagado: diferido 17.5 minutos', 'El SIP completo con su atraso del plan gratis. Para entrenar con el simulador.'],
  ['iex', 'IEX: en vivo, gratis', 'Precio en vivo, de un solo exchange (cerca del 2 al 4 % del volumen): el volumen, los footprints y el order flow del día quedan cortos hasta que el repaso de la noche baja el día completo. Sirve para practicar en paper.'],
  ['sip', 'SIP: en vivo, plan de pago', 'Todos los exchanges sin atraso (Algo Trader Plus, 99 USD al mes). Sin la suscripción, Alpaca lo rechaza.'],
];
const FIELDS = [
  ['default_risk_amount', 'Riesgo de fábrica por orden (USD)', 0.01, 100000],
  ['max_auto_orders_per_day', 'Órdenes automáticas por día (0 sin tope)', 0, 1000],
  ['max_order_value', 'Valor máximo de una orden (USD, 0 sin tope)', 0, 10000000],
  ['eod_minutes', 'Cerrar antes del cierre: minutos', 1, 120],
  ['max_spread_r', 'Spread máximo a mercado (R)', 0, 1],
  ['max_drift_r', 'Cuánto puede alejarse el precio de la señal (R)', 0, 5],
];

function Step({ n, title, ok, children }) {
  return (
    <section className="ux-card ux-section ux-legacy-in">
      <h2 className="ux-h2">{n}. {title} {ok === true ? <Pill tone="up">LISTO</Pill> : ok === false ? <Pill tone="warn">FALTA</Pill> : null}</h2>
      {children}
    </section>
  );
}

export default function AlpacaConfig({ active = true }) {
  const [accounts, setAccounts] = useState(null);
  const [summaries, setSummaries] = useState({});
  const [settings, setSettings] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', api_key: '', api_secret: '', mode: 'paper' });
  const [edit, setEdit] = useState({});

  const read = useCallback(async () => {
    const out = await Promise.allSettled([getJson('/api/bot/accounts?broker=alpaca'), getJson('/api/bot/stocks/settings'), getJson('/api/stocks/exec/config')]);
    const [a, s, c] = out;
    if (a.status === 'fulfilled') {
      setAccounts(a.value.accounts || []);
      for (const acc of a.value.accounts || []) {
        getJson(`/api/bot/accounts/${acc.id}/summary`)
          .then(r => setSummaries(m => ({ ...m, [acc.id]: r.success === false ? { error: r.error } : r })))
          .catch(e => setSummaries(m => ({ ...m, [acc.id]: { error: e.message } })));
      }
    }
    if (s.status === 'fulfilled') setSettings(s.value.settings || null);
    if (c.status === 'fulfilled') setCfg(c.value);
    const failed = out.find(x => x.status === 'rejected');
    setError(!failed ? null : /not found/i.test(failed.reason?.message || '')
      ? 'El bot que está corriendo es de antes de las acciones (fase 8): reinícialo (puerto 5000) para manejar Alpaca desde aquí.'
      : failed.reason?.message || 'sin respuesta');
  }, []);
  useEffect(() => { if (active) read(); }, [active, read]);

  const act = async (spec, path, body, done) => {
    if (!(await confirmAction({ account: false, ...spec }))) return null;
    setBusy(true);
    try {
      const r = await postJson(path, body);
      notify({ tone: 'ok', title: done });
      await read();
      return r;
    } catch (e) {
      notify({ tone: 'bad', title: 'No se pudo.', text: e.message });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const list = accounts || [];
  const current = list.find(a => a.active);
  const liveRun = cfg?.running?.live || '';
  const liveSaved = cfg?.saved?.live || '';
  const exRun = cfg?.running?.executor || 'simulador';
  const exSaved = cfg?.saved?.executor || 'simulador';
  const pending = cfg && (liveRun !== liveSaved || exRun !== exSaved);

  const addFromSuite = () => act({
    title: 'Agregar la cuenta paper de Alpaca al bot', subject: 'Alpaca paper', tone: 'info', confirmLabel: 'Agregar',
    lines: ['Con las claves de datos de la suite (config/suite.json): no se escriben otra vez y la página no las ve.',
      'Es una cuenta PAPER: dinero simulado de Alpaca, con precios reales.', 'No pasa a ser la activa hasta que la elijas.'],
  }, '/api/bot/accounts/alpaca-from-suite', { name: 'Alpaca paper', confirm: 'CAMBIAR_CLAVES' }, 'Cuenta paper agregada al bot.');

  const addAccount = async () => {
    const name = form.name.trim();
    const live = form.mode === 'live';
    const r = await act({
      title: 'Guardar la cuenta de Alpaca en el bot', subject: name, tone: live ? 'danger' : 'info', danger: live, confirmLabel: 'Guardar',
      lines: [live ? 'Cuenta LIVE: dinero real. El bot la activa solo con «Permitir cuentas Live» encendido.' : 'Cuenta PAPER: dinero simulado.',
        'No pasa a ser la activa hasta que la elijas.', 'Las claves van directo al bot: la suite no las guarda ni las muestra.'],
    }, '/api/bot/accounts', { name, api_key: form.api_key, api_secret: form.api_secret, broker: 'alpaca', mode: form.mode, confirm: 'CAMBIAR_CLAVES' }, `Cuenta "${name}" guardada.`);
    if (r) setForm({ name: '', api_key: '', api_secret: '', mode: 'paper' });
  };

  const activate = (acc) => act({
    title: 'Activar la cuenta de Alpaca del bot', tone: acc.mode === 'live' ? 'danger' : 'warn', danger: acc.mode === 'live',
    before: current ? current.name : 'Alpaca apagado', after: `${acc.name} · ${acc.mode === 'live' ? 'LIVE' : 'PAPER'}`, confirmLabel: `Usar ${acc.name}`,
    lines: [acc.mode === 'live' ? 'Cuenta LIVE: las órdenes de acciones moverán dinero real.' : 'Cuenta PAPER: dinero simulado, precios reales.',
      'Las órdenes de acciones del bot van a esta cuenta: el panel de acciones (con el ejecutor «bot») y los orígenes permitidos.',
      'Bybit no cambia.'],
  }, `/api/bot/accounts/${acc.id}/activate`, { confirm: 'CAMBIAR_CUENTA' }, `Cuenta de Alpaca activa: ${acc.name}.`);

  const deactivate = () => act({
    title: 'Apagar Alpaca en el bot', tone: 'warn', confirmLabel: 'Apagar',
    lines: ['Sin cuenta activa el bot no opera acciones.', 'Las posiciones siguen en Alpaca con sus órdenes, pero el bot deja de vigilarlas.'],
  }, '/api/bot/stocks/account/deactivate', { confirm: 'CAMBIAR_CUENTA' }, 'Alpaca apagado.');

  const setLive = (value) => {
    const opt = LIVE_OPTIONS.find(o => o[0] === value);
    return act({
      title: 'Cambiar los datos de las acciones', tone: 'warn', confirmLabel: 'Guardar',
      before: LIVE_OPTIONS.find(o => o[0] === liveSaved)?.[1], after: opt[1],
      lines: [opt[2], 'Se guarda en config/suite.json y vale al reiniciar la suite («Reiniciar» en la bandeja).'],
    }, '/api/stocks/exec/config', { live: value, confirm: 'CAMBIAR_CONFIG' }, 'Guardado: vale al reiniciar la suite.');
  };

  const setExecutor = (value) => act({
    title: 'Cambiar el ejecutor de las órdenes de acciones', tone: value === 'bot' ? 'danger' : 'info', danger: value === 'bot', confirmLabel: 'Guardar',
    before: exSaved === 'bot' ? 'El bot con Alpaca' : 'El simulador', after: value === 'bot' ? 'El bot con Alpaca' : 'El simulador',
    lines: value === 'bot'
      ? ['El panel de acciones, las posiciones del gráfico y la semiautomática mandarán sus órdenes al bot, a la cuenta de Alpaca activa.',
        current ? `Hoy esa cuenta es ${current.name} (${current.mode === 'live' ? 'LIVE, dinero real' : 'PAPER'}).` : 'Hoy el bot no tiene cuenta de Alpaca activa: las órdenes no saldrían.',
        'Solo con los datos en vivo: sin ellos las órdenes siguen yendo al simulador.', 'Vale al reiniciar la suite.']
      : ['Las órdenes de acciones vuelven al simulador: sin dinero, con los trades reales que siguen.', 'Vale al reiniciar la suite.'],
  }, '/api/stocks/exec/config', value === 'bot' ? { executor: 'bot', orders: 'ENVIAR_ORDEN_REAL', confirm: 'CAMBIAR_CONFIG' }
    : { executor: 'simulador', confirm: 'CAMBIAR_CONFIG' }, 'Guardado: vale al reiniciar la suite.');

  const saveSettings = () => {
    const changes = {};
    for (const [key, , low, high] of FIELDS) {
      if (edit[key] === undefined || edit[key] === '') continue;
      const n = Number(String(edit[key]).replace(',', '.'));
      if (!Number.isFinite(n) || n < low || n > high) { notify({ tone: 'bad', title: `${key} va de ${low} a ${high}.` }); return; }
      if (n !== settings[key]) changes[key] = n;
    }
    if (!Object.keys(changes).length) return;
    act({
      title: 'Cambiar los ajustes de las acciones del bot', tone: 'warn', confirmLabel: 'Guardar',
      lines: Object.entries(changes).map(([k, v]) => `${FIELDS.find(f => f[0] === k)[1]}: ${settings[k]} → ${v}`),
    }, '/api/bot/stocks/settings', { ...changes, confirm: 'CAMBIAR_CONFIG' }, 'Ajustes guardados.').then(r => r && setEdit({}));
  };

  const setOrigin = (origin, on) => act({
    title: on ? 'Permitir un origen automático de acciones' : 'Bloquear un origen de acciones', tone: on ? 'warn' : 'info', confirmLabel: on ? 'Permitir' : 'Bloquear',
    subject: origin,
    lines: on ? [`Las órdenes de acciones de ${origin} irán solas a la cuenta de Alpaca activa${current ? ` (${current.name})` : ''}, con los frenos del bot.`,
      origin === 'CENTRAL' ? 'La semiautomática de los Semáforos manda al bot solo con el ejecutor «bot»; con el simulador, sigue en el simulador.' : '']
      : [`El bot rechazará las órdenes automáticas de acciones de ${origin}.`],
  }, '/api/bot/stocks/settings', { allowed_origins: { [origin]: on }, confirm: 'CAMBIAR_CONFIG' }, on ? `${origin} permitido.` : `${origin} bloqueado.`);

  const setLiveAllowed = (on) => act({
    title: on ? 'Permitir cuentas LIVE de Alpaca' : 'Prohibir cuentas LIVE de Alpaca', tone: on ? 'danger' : 'info', danger: on,
    confirmLabel: on ? 'Permitir dinero real' : 'Prohibir',
    lines: on ? ['El bot podrá activar una cuenta LIVE de Alpaca: dinero real.', 'Hazlo después de la semana en paper.']
      : ['El bot no activará una cuenta LIVE. Una ya activa sigue hasta que actives otra.'],
  }, '/api/bot/stocks/settings', on ? { live_allowed: true, live: 'PERMITIR_LIVE', confirm: 'CAMBIAR_CONFIG' } : { live_allowed: false, confirm: 'CAMBIAR_CONFIG' },
  on ? 'Cuentas LIVE permitidas.' : 'Cuentas LIVE prohibidas.');

  const origins = Object.entries(settings?.allowed_origins || {});

  return (
    <div className="ux-col ux-gap-8">
      {error && <div className="bot-warning">{error}</div>}
      <div className="ux-well ux-small ux-muted">
        Para practicar en vivo con dinero simulado: una cuenta <b>paper</b> de Alpaca activa en el bot, los datos de las acciones
        en vivo (IEX es gratis) y el ejecutor «bot». Así el panel de acciones manda las órdenes a Alpaca paper, que las llena con
        los precios reales del momento. Después, con la cuenta real y el plan de pago (SIP), lo mismo con una cuenta LIVE.
        {pending && <><br /><b>Hay cambios guardados que valen al reiniciar la suite</b> («Reiniciar» en la bandeja).</>}
      </div>

      <Step n={1} title="La cuenta de Alpaca del bot" ok={accounts ? !!current : undefined}>
        {accounts && list.length === 0 && <div className="bot-empty">El bot no tiene cuentas de Alpaca.</div>}
        {list.length > 0 && (
          <table className="bot-table">
            <thead><tr><th>Cuenta</th><th>Modo</th><th>Clave</th><th>Patrimonio</th><th>Poder de compra</th><th>Posiciones</th><th /></tr></thead>
            <tbody>
              {list.map(acc => {
                const s = summaries[acc.id] || {};
                return (
                  <tr key={acc.id}>
                    <td><b>{acc.name}</b>{acc.active && <span className="suite-badge-active">activa</span>}</td>
                    <td className={acc.mode === 'live' ? 'neg' : ''}>{acc.mode === 'live' ? 'LIVE' : 'PAPER'}</td>
                    <td title={acc.validation_message || ''}>{acc.key_hint}{acc.validated === false ? ' ⚠' : ''}</td>
                    <td>{s.error ? <span className="neg" title={s.error}>sin respuesta</span> : s.balance ? `$${fmt(s.balance.equity)}` : '…'}</td>
                    <td>{s.balance ? `$${fmt(s.balance.available)}` : ''}</td>
                    <td>{s.positions ? s.positions.length : ''}</td>
                    <td>{!acc.active && <button type="button" className="suite-btn" disabled={busy} onClick={() => activate(acc)}>Usar esta…</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="suite-add-coin">
          {cfg?.alpaca_keys && !list.some(a => a.mode !== 'live') && (
            <button type="button" className="suite-btn" disabled={busy || !!error} onClick={addFromSuite}>Agregar la paper con las claves de la suite…</button>
          )}
          {current && <button type="button" className="suite-btn" disabled={busy} onClick={deactivate}>Apagar Alpaca…</button>}
          <button type="button" className="suite-btn" disabled={busy} onClick={read}>Actualizar</button>
        </div>
        <div className="suite-add-coin">
          <input className="suite-input" style={{ width: 140 }} placeholder="Nombre" maxLength={40} value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))} />
          <input className="suite-input" style={{ width: 190 }} placeholder="API key" autoComplete="off" value={form.api_key} onChange={(e) => setForm(f => ({ ...f, api_key: e.target.value }))} />
          <input className="suite-input" style={{ width: 190 }} placeholder="API secret" type="password" autoComplete="new-password" value={form.api_secret} onChange={(e) => setForm(f => ({ ...f, api_secret: e.target.value }))} />
          <select className="suite-input" style={{ width: 'auto' }} value={form.mode} onChange={(e) => setForm(f => ({ ...f, mode: e.target.value }))} aria-label="Modo">
            <option value="paper">Paper</option><option value="live">Live (dinero real)</option>
          </select>
          <button type="button" className="suite-btn" disabled={busy || !!error || !form.name.trim() || !form.api_key.trim() || !form.api_secret.trim()} onClick={addAccount}>Agregar cuenta…</button>
        </div>
      </Step>

      <Step n={2} title="Los datos de las acciones" ok={cfg ? !!liveRun : undefined}>
        {cfg && (
          <div className="ux-col ux-gap-6">
            {LIVE_OPTIONS.map(([value, label, text]) => (
              <div key={value || 'off'} className={`ux-card ux-option ${liveSaved === value ? 'on' : ''}`}>
                <span className={`ux-radio ${liveSaved === value ? 'on' : ''}`} />
                <div className="ux-col ux-grow"><b>{label}</b><span className="ux-small ux-muted">{text}</span></div>
                {liveRun === value && <Pill tone="accent">CORRIENDO</Pill>}
                {liveSaved === value && liveRun !== value && <Pill tone="warn">AL REINICIAR</Pill>}
                {liveSaved !== value && <button type="button" className="ux-btn ux-btn-sm" disabled={busy} onClick={() => setLive(value)}>Usar este…</button>}
              </div>
            ))}
            {cfg.env?.SUITE_STOCKS_LIVE !== undefined && <div className="bot-warning">La variable SUITE_STOCKS_LIVE tapa lo guardado.</div>}
          </div>
        )}
      </Step>

      <Step n={3} title="El ejecutor de las órdenes de acciones" ok={cfg ? exRun === 'bot' : undefined}>
        {cfg && (
          <div className="ux-col ux-gap-6">
            {[['simulador', 'El simulador', 'Sin dinero: llena con los trades reales que siguen al reloj (lo de las fases 3 a 5).'],
              ['bot', 'El bot con Alpaca', 'Las órdenes van a la cuenta de Alpaca activa del bot (paper o live). Solo con los datos en vivo.']].map(([value, label, text]) => (
              <div key={value} className={`ux-card ux-option ${exSaved === value ? 'on' : ''}`}>
                <span className={`ux-radio ${exSaved === value ? 'on' : ''}`} />
                <div className="ux-col ux-grow"><b>{label}</b><span className="ux-small ux-muted">{text}</span></div>
                {exRun === value && <Pill tone="accent">CORRIENDO</Pill>}
                {exSaved === value && exRun !== value && <Pill tone="warn">AL REINICIAR</Pill>}
                {exSaved !== value && <button type="button" className="ux-btn ux-btn-sm" disabled={busy} onClick={() => setExecutor(value)}>Usar este…</button>}
              </div>
            ))}
            {cfg.running?.note && <div className="bot-warning">{cfg.running.note}</div>}
          </div>
        )}
      </Step>

      {settings && (
        <section className="ux-card ux-section ux-legacy-in">
          <h2 className="ux-h2">Ajustes de las acciones del bot</h2>
          <table className="bot-table">
            <tbody>
              {FIELDS.map(([key, label]) => (
                <tr key={key}>
                  <td>{label}</td>
                  <td>
                    <input className="suite-input" style={{ width: 110 }} inputMode="decimal" value={edit[key] ?? String(settings[key] ?? '')}
                      onChange={(e) => setEdit(v => ({ ...v, [key]: e.target.value }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="suite-add-coin">
            <button type="button" className="suite-btn" disabled={busy || !Object.keys(edit).length} onClick={saveSettings}>Guardar…</button>
            {Object.keys(edit).length > 0 && <button type="button" className="suite-btn" disabled={busy} onClick={() => setEdit({})}>Deshacer</button>}
          </div>
          <h2 className="ux-h2">Orígenes automáticos de acciones</h2>
          <div className="bot-empty">Bloqueados de fábrica, aparte de los de Bybit. Las órdenes del panel (a mano) no dependen de esto.</div>
          <table className="bot-table">
            <tbody>
              {origins.map(([origin, on]) => (
                <tr key={origin}>
                  <td><b>{origin}</b></td>
                  <td>{on ? <Pill tone="up">PERMITIDO</Pill> : <Pill tone="neutral">BLOQUEADO</Pill>}</td>
                  <td><button type="button" className="suite-btn" disabled={busy} onClick={() => setOrigin(origin, !on)}>{on ? 'Bloquear…' : 'Permitir…'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2 className="ux-h2">Cuentas LIVE (dinero real)</h2>
          <div className="suite-add-coin">
            {settings.live_allowed ? <Pill tone="down">PERMITIDAS</Pill> : <Pill tone="neutral">PROHIBIDAS</Pill>}
            <button type="button" className="suite-btn" disabled={busy} onClick={() => setLiveAllowed(!settings.live_allowed)}>
              {settings.live_allowed ? 'Prohibir…' : 'Permitir…'}
            </button>
            <span className="wl-muted">Una cuenta LIVE de Alpaca se activa solo con esto encendido.</span>
          </div>
        </section>
      )}
    </div>
  );
}
