import React, { useCallback, useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import { notify } from './uxDialogs.jsx';
import { Pill } from './uxParts.jsx';

/**
 * Avisos de cada posición abierta por Telegram y por correo (04/12/2026). Lo hace el servidor de la suite
 * (trade_notify.py): mira el journal del bot, espera la imagen de apertura y manda los avisos. Aquí solo se configura.
 * El token de Telegram y la clave del correo se escriben aquí, quedan en este PC y la página nunca los vuelve a leer.
 */
const SAVE_WORD = 'GUARDAR_AVISOS';
const TEST_WORD = 'ENVIAR_AVISO_PRUEBA';
const GROUPS = [
  ['manual', 'Manual', 'El panel de trading y el ladder'],
  ['semi', 'Semiautomática', 'Un ticket de la central de estrategias'],
  ['auto', 'Automática', 'La automática de la central'],
  ['other', 'Otras alertas', 'Watchlist, Analizador, Order Flow o una posición abierta fuera del bot'],
];
const EVENTS = [
  ['open', 'Aperturas', 'La orden con la imagen de apertura del journal'],
  ['close', 'Cierres', 'El resultado (USDT y R), la salida y la duración, con la imagen de cierre'],
];
const signed = (v, digits = 2) => `${v >= 0 ? '+' : ''}${Number(v).toFixed(digits)}`;
const when = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—');

function Switch({ on, label, onClick, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label} disabled={disabled} className={`ux-switch ${on ? 'on' : ''}`} onClick={onClick}>
      <span />
    </button>
  );
}

export default function NotifyConfig({ active }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tg, setTg] = useState({ token: '', chat_id: '' });
  const [mail, setMail] = useState({ host: '', port: '', security: 'starttls', user: '', password: '', sender: '', to: '' });
  const [busy, setBusy] = useState(false);

  const read = useCallback(async () => {
    try {
      const d = await getJson('/api/notify');
      setData(d);
      setError(null);
      return d;
    } catch (e) {
      setError(e.message);
      return null;
    }
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    read().then((d) => {
      if (!d) return;
      setTg({ token: '', chat_id: d.config.telegram.chat_id || '' });
      const m = d.config.email;
      setMail({ host: m.host || '', port: String(m.port || ''), security: m.security || 'starttls', user: m.user || '', password: '', sender: m.sender || '', to: m.to || '' });
    });
    const t = setInterval(read, 30000);
    return () => clearInterval(t);
  }, [active, read]);

  const save = async (body, done) => {
    setBusy(true);
    try {
      await postJson('/api/notify/config', { ...body, confirm: SAVE_WORD });
      notify({ tone: 'ok', title: done });
      await read();
      return true;
    } catch (e) {
      notify({ tone: 'bad', title: 'No se guardó.', text: e.message });
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!data) return <div className="ux-muted">{error ? `No se pudo leer los avisos: ${error}` : 'Leyendo los avisos…'}</div>;
  const { telegram, email, groups } = data.config;
  const events = data.config.events || { open: true, close: true };
  const status = data.status || {};
  const setT = (k) => (e) => setTg(f => ({ ...f, [k]: e.target.value }));
  const setM = (k) => (e) => setMail(f => ({ ...f, [k]: e.target.value }));
  const saveTelegram = async () => {
    if (await save({ telegram: { chat_id: tg.chat_id, token: tg.token } }, 'Telegram guardado.')) setTg(f => ({ ...f, token: '' }));
  };
  const saveMail = async () => {
    if (await save({ email: { ...mail, port: Number(mail.port) } }, 'Correo guardado.')) setMail(f => ({ ...f, password: '' }));
  };
  // Lo escrito y sin guardar (04/12/2026): «Enviar prueba» lo guarda antes, así la prueba usa lo que se ve
  const tgDirty = !!tg.token || tg.chat_id !== (telegram.chat_id || '');
  const mailDirty = !!mail.password || ['host', 'security', 'user', 'sender', 'to'].some(k => mail[k] !== (email[k] || ''))
    || Number(mail.port) !== Number(email.port);
  const test = async (channel) => {
    if (channel === 'telegram' && tgDirty && !(await save({ telegram: { chat_id: tg.chat_id, token: tg.token } }, 'Telegram guardado.'))) return;
    if (channel === 'telegram' && tg.token) setTg(f => ({ ...f, token: '' }));
    if (channel === 'email' && mailDirty && !(await save({ email: { ...mail, port: Number(mail.port) } }, 'Correo guardado.'))) return;
    if (channel === 'email' && mail.password) setMail(f => ({ ...f, password: '' }));
    setBusy(true);
    try {
      await postJson('/api/notify/test', { channel, confirm: TEST_WORD });
      notify({ tone: 'ok', title: channel === 'telegram' ? 'Mensaje de prueba enviado a Telegram.' : 'Correo de prueba enviado.' });
    } catch (e) {
      notify({ tone: 'bad', title: 'La prueba no salió.', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ux-col ux-gap-12">
      <span className="ux-small ux-muted">
        Cada vez que se abre o se cierra una posición, el servidor de la suite manda un aviso: a Telegram la orden (o su resultado)
        con la imagen del journal, y al correo todo lo que se sabe del trade (con la imagen adjunta). Espera la imagen hasta 75 s;
        con la app cerrada no hay imagen y el aviso sale igual, solo con el texto.
        {status.last_error ? <> · <span className="ux-down">el bot no responde: {status.last_error}</span></> : null}
      </span>

      <section className="ux-card ux-section">
        <div className="ux-row ux-gap-8">
          <Switch on={telegram.enabled} label={`Telegram: ${telegram.enabled ? 'encendido' : 'apagado'}`} disabled={busy}
            onClick={() => save({ telegram: { enabled: !telegram.enabled } }, `Telegram ${telegram.enabled ? 'apagado' : 'encendido'}.`)} />
          <h2 className="ux-h2 ux-grow">Telegram</h2>
          <Pill tone={telegram.enabled ? 'up' : 'neutral'}>{telegram.enabled ? 'ENCENDIDO' : 'APAGADO'}</Pill>
        </div>
        <span className="ux-small ux-muted">
          Crea un bot con @BotFather y copia su token. Escríbele cualquier cosa a tu bot y abre
          api.telegram.org/bot&lt;token&gt;/getUpdates para ver tu chat id (o usa @userinfobot).
        </span>
        <div className="ux-field-row">
          <label className="ux-field">Token del bot
            <input className="ux-input" type="password" autoComplete="off" value={tg.token} onChange={setT('token')}
              placeholder={telegram.token_set ? 'guardado · escribe otro para cambiarlo' : '123456789:AA…'} />
          </label>
          <label className="ux-field">Chat id
            <input className="ux-input" value={tg.chat_id} onChange={setT('chat_id')} placeholder="ej: 123456789" />
          </label>
        </div>
        <div className="ux-row ux-gap-6">
          <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={busy || (!tg.token && tg.chat_id === (telegram.chat_id || ''))} onClick={saveTelegram}>Guardar</button>
          <button type="button" className="ux-btn ux-btn-sm" disabled={busy || !(telegram.token_set || tg.token) || !tg.chat_id} onClick={() => test('telegram')}>Enviar prueba</button>
        </div>
      </section>

      <section className="ux-card ux-section">
        <div className="ux-row ux-gap-8">
          <Switch on={email.enabled} label={`Correo: ${email.enabled ? 'encendido' : 'apagado'}`} disabled={busy}
            onClick={() => save({ email: { enabled: !email.enabled } }, `Correo ${email.enabled ? 'apagado' : 'encendido'}.`)} />
          <h2 className="ux-h2 ux-grow">Correo electrónico</h2>
          <Pill tone={email.enabled ? 'up' : 'neutral'}>{email.enabled ? 'ENCENDIDO' : 'APAGADO'}</Pill>
        </div>
        <span className="ux-small ux-muted">
          Con Gmail: smtp.gmail.com, puerto 587, STARTTLS, tu correo como usuario y una «contraseña de aplicación»
          (Cuenta de Google › Seguridad › Verificación en dos pasos › Contraseñas de aplicaciones), no tu clave normal.
        </span>
        <div className="ux-field-row">
          <label className="ux-field">Servidor SMTP<input className="ux-input" value={mail.host} onChange={setM('host')} placeholder="smtp.gmail.com" /></label>
          <label className="ux-field">Puerto<input className="ux-input" type="number" value={mail.port} onChange={setM('port')} placeholder="587" /></label>
          <label className="ux-field">Seguridad
            <select className="ux-input" value={mail.security} onChange={setM('security')}>
              <option value="starttls">STARTTLS (587)</option>
              <option value="ssl">SSL (465)</option>
              <option value="none">Ninguna</option>
            </select>
          </label>
          <label className="ux-field">Usuario<input className="ux-input" autoComplete="off" value={mail.user} onChange={setM('user')} placeholder="tu@gmail.com" /></label>
          <label className="ux-field">Contraseña
            <input className="ux-input" type="password" autoComplete="new-password" value={mail.password} onChange={setM('password')}
              placeholder={email.password_set ? 'guardada · escribe otra para cambiarla' : 'contraseña de aplicación'} />
          </label>
          <label className="ux-field">Remitente (opcional)<input className="ux-input" value={mail.sender} onChange={setM('sender')} placeholder="Altagracia <tu@gmail.com>" /></label>
          <label className="ux-field">Enviar a<input className="ux-input" value={mail.to} onChange={setM('to')} placeholder="destino@correo.com" /></label>
        </div>
        <div className="ux-row ux-gap-6">
          <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={busy || !mail.host || !mail.to || !(Number(mail.port) > 0)} onClick={saveMail}>Guardar</button>
          <button type="button" className="ux-btn ux-btn-sm" disabled={busy || !mail.host || !mail.to || !(Number(mail.port) > 0)} onClick={() => test('email')}>Enviar prueba</button>
        </div>
      </section>

      <section className="ux-card ux-section">
        <h2 className="ux-h2">Qué se avisa</h2>
        {EVENTS.map(([id, label, text]) => (
          <div key={id} className="ux-row ux-gap-8">
            <Switch on={events[id]} label={`${label}: ${events[id] ? 'se avisan' : 'no se avisan'}`} disabled={busy}
              onClick={() => save({ events: { [id]: !events[id] } }, `${label}: ${events[id] ? 'sin aviso' : 'con aviso'}.`)} />
            <div className="ux-col ux-grow"><b>{label}</b><span className="ux-small ux-muted">{text}</span></div>
          </div>
        ))}
        <span className="ux-small ux-muted">De qué origen:</span>
        {GROUPS.map(([id, label, text]) => (
          <div key={id} className="ux-row ux-gap-8">
            <Switch on={groups[id]} label={`${label}: ${groups[id] ? 'se avisa' : 'no se avisa'}`} disabled={busy}
              onClick={() => save({ groups: { [id]: !groups[id] } }, `${label}: ${groups[id] ? 'sin aviso' : 'con aviso'}.`)} />
            <div className="ux-col ux-grow"><b>{label}</b><span className="ux-small ux-muted">{text}</span></div>
          </div>
        ))}
      </section>

      <section className="ux-card ux-section">
        <h2 className="ux-h2">Últimos avisos</h2>
        {!(status.sent || []).length && <span className="ux-small ux-muted">Todavía ninguno.</span>}
        {(status.sent || []).map((s) => (
          <div key={`${s.trade_id}-${s.at}`} className="ux-small">
            <b>{when(s.at)}</b> · {s.event === 'close' ? 'Cierre' : 'Apertura'} · {s.side === 'Buy' ? 'Long' : 'Short'} {s.symbol}
            {s.event === 'close' && typeof s.pnl === 'number' ? <> · <span className={s.pnl >= 0 ? 'ux-up' : 'ux-down'}>{signed(s.pnl)} USDT{typeof s.r === 'number' ? ` (${signed(s.r)} R)` : ''}</span></> : null}
            {' · '}{GROUPS.find(g => g[0] === s.group)?.[1] || s.group}
            {' · '}{s.image ? 'con imagen' : 'sin imagen'}
            {s.telegram ? <> · Telegram: <span className={s.telegram === 'enviado' ? 'ux-up' : 'ux-down'}>{s.telegram}</span></> : null}
            {s.email ? <> · Correo: <span className={s.email === 'enviado' ? 'ux-up' : 'ux-down'}>{s.email}</span></> : null}
          </div>
        ))}
      </section>
    </div>
  );
}
