// La barra común del Bot, el Journal y los Semáforos (29/11/2026, pedido del usuario: «rudimentarios y poco
// intuitivos»). Arriba, siempre a la vista: los módulos, la cuenta DEMO o REAL, el P&L abierto y el de hoy, la salud
// del bot, de su cuenta en Bybit y de los datos, y «Pausar». Debajo, las pestañas del módulo y su estado.
// Desde el 29/11 también la Watchlist. El gráfico, el mapa de liquidez, Monedas y Seguimiento siguen con su propia barra.
import React, { useEffect, useRef, useState } from 'react';
import useUiTheme from '@app1/components/useUiTheme.js';
import TabsMenu from './TabsMenu.jsx';
import { HelpButton } from '@app1/components/help/HelpUI.jsx'; // Ayuda dentro de la app (03/12/2026, docs/PLAN_MANUALES.md)
import { TAB } from './tabs.js';
import { postJson } from './api.js';
import { refreshPulse, usePulse } from './botPulse.js';
import { accountInfo, healthOf, longDate, openPnl, pauseBlocker, signed, todayStats, tone } from './ux.js';
import { uxVars } from './uxTheme.js';
import { confirmAction, notify } from './uxDialogs.jsx';
import { Dot, Segmented } from './uxParts.jsx';
import { IconBook, IconBot, IconChart, IconDown, IconGrid, IconLights, IconPause, IconPlay, IconTabs, IconTheme, Logo } from './uxIcons.jsx';

const NAV = [
  ['chart', 'Gráfico', IconChart],
  ['watchlist', 'Watchlist', IconGrid],
  ['central', 'Semáforos', IconLights],
  ['journal', 'Journal', IconBook],
  ['bot', 'Bot', IconBot],
];
const MORE = [
  ['mapa', 'Mapa de liquidez', 'El libro grabado: la liquidez por precio, los niveles sostenidos y el ladder'],
  ['monedas', 'Activos', 'Cripto y acciones: qué se graba de cada una, su historia y lo que ocupa'],
  ['seguimiento', 'Seguimiento del scanner', 'Qué pasó después de cada hallazgo del scanner'],
];

/** El trading en pausa o activo: pide confirmar con lo que cambia y manda la palabra al servidor */
export async function askPause(paused) {
  const next = !paused;
  const ok = await confirmAction(next ? {
    title: 'Pausar todo el trading', tone: 'warn', withAccount: true, before: 'Operando', after: 'En pausa', confirmLabel: 'Pausar',
    lines: [
      'No se abren operaciones nuevas: ni las alertas, ni la semiautomática, ni el panel de trading.',
      'Las posiciones abiertas siguen en Bybit con su stop y su objetivo.',
      'Cerrar una posición, mover su SL o su TP y cancelar una orden siguen funcionando.',
    ],
  } : {
    title: 'Reanudar el trading', tone: 'info', withAccount: true, before: 'En pausa', after: 'Operando', confirmLabel: 'Reanudar',
    lines: ['El bot vuelve a operar las alertas de los orígenes permitidos y las órdenes del panel.'],
  });
  if (!ok) return;
  try {
    const result = await postJson('/api/bot/pause', { paused: next, confirm: 'CAMBIAR_PAUSA' });
    notify({ tone: 'ok', title: result.trading_paused ? 'Trading en pausa.' : 'Trading reanudado.' });
  } catch (error) {
    notify({ tone: 'bad', title: 'No se pudo cambiar la pausa.', text: error.message });
  }
  refreshPulse();
}

/**
 * module: 'bot' | 'journal' | 'central' | 'watchlist' (el que está a la vista). onNavigate(module, opts) cambia de módulo
 * en esta pestaña. tabs: [[id, texto, insignia?]] del módulo; info (un texto, o una función del pulso y la hora) y aside
 * van en la franja de las pestañas. tools (29/11, la Watchlist): sus controles, junto a las pestañas; clock = false
 * quita la fecha de la franja cuando no cabe. active (01/12): el módulo está a la vista; los módulos quedan armados al
 * salir de ellos, y uno oculto no pide el pulso.
 */
export default function SuiteShell({ module, active = true, onNavigate, onOpenTheme, tabs = null, tab = null, onTab = null, info = null, aside = null, tools = null, clock = true, children }) {
  useUiTheme();
  const pulse = usePulse(active);
  const [more, setMore] = useState(false);
  const [now, setNow] = useState(Date.now());
  const moreRef = useRef(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!more) return undefined;
    const close = (e) => { if (moreRef.current && !moreRef.current.contains(e.target)) setMore(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [more]);

  const status = pulse.overview?.status;
  const account = accountInfo(status?.account || pulse.book.account, status?.mode);
  const open = openPnl(pulse.book.positions);
  const today = todayStats(pulse.trades, now);
  const health = healthOf({ ...pulse, now });
  const paused = status?.trading_paused;
  const blocker = pauseBlocker(pulse.overview);
  const accountText = account.known ? `${account.label}${account.name ? ` · ${account.name}` : ''}`
    : pulse.overview ? 'Sin cuenta' : pulse.overviewError ? 'Bot sin respuesta' : 'Leyendo la cuenta…';
  const go = (name, opts) => {
    setMore(false);
    if (name !== module || opts) onNavigate?.(name, opts);
  };

  return (
    <div className="ux-root" style={uxVars()}>
      <header className="ux-top">
        <span className="ux-brand"><Logo /><span>Altagracia</span>{TAB > 1 && <span className="ux-tab-no" title={`Pestaña ${TAB}`}>{TAB}</span>}</span>
        <nav className="ux-nav" aria-label="Módulos">
          {NAV.map(([id, label, Icon]) => (
            <button key={id} type="button" className="ux-nav-btn" aria-current={module === id ? 'page' : undefined} onClick={() => go(id)}>
              <Icon />{label}
            </button>
          ))}
          <div className="ux-anchor" ref={moreRef}>
            <button type="button" className="ux-nav-btn" aria-expanded={more} onClick={() => setMore(v => !v)}>Más<IconDown size={12} /></button>
            {more && (
              <div className="ux-menu" role="menu">
                {MORE.map(([id, label, text]) => (
                  <button key={id} type="button" role="menuitem" className="ux-menu-item" onClick={() => go(id)}>
                    <b>{label}</b><span className="ux-muted ux-small">{text}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>
        <span className="ux-grow" />
        <button type="button" className={`ux-account ${account.real ? 'real' : account.known ? 'demo' : ''}`}
          title={account.known ? `El bot opera con esta cuenta (${account.label}). Clic: sus cuentas de Bybit` : 'El bot no dice con qué cuenta opera'}
          onClick={() => go('bot', { tab: 'config', section: 'cuentas' })}>
          <span className="ux-account-dot" />
          <span className="ux-ellipsis">{accountText}</span>
          <IconDown size={12} />
        </button>
        <span className="ux-sep" />
        <span className="ux-stat" title={open.count ? open.bySymbol.map(p => `${p.symbol} ${signed(p.pnl)}`).join('\n') : 'Sin posiciones abiertas'}>
          Abierto <b className={`ux-tone-${tone(open.total)}`}>{pulse.book.at ? (open.count ? signed(open.total) : '0.00') : '—'}</b>
        </span>
        <span className="ux-stat" title={`Lo realizado hoy (día de Colombia): ${today.n} trade(s), ${today.wins} ganador(es)`}>
          Hoy <b className={`ux-tone-${tone(today.pnl)}`}>{pulse.trades ? signed(today.pnl) : '—'}</b>
        </span>
        <span className="ux-sep" />
        <span className="ux-health">
          <span title={health.bot.text}><Dot state={health.bot.state} />Bot</span>
          <span title={health.bybit.text}><Dot state={health.bybit.state} />Bybit</span>
          <span title={health.data.text}><Dot state={health.data.state} />Datos</span>
        </span>
        <button type="button" className={`ux-btn ux-btn-sm ${paused ? 'ux-btn-primary' : 'ux-btn-danger'} ux-pause`} disabled={!!blocker}
          title={blocker || (paused ? 'Reanudar el trading del bot' : 'Pausar todo el trading del bot: no abre operaciones nuevas')}
          onClick={() => askPause(paused)}>
          {paused ? <><IconPlay size={12} />Reanudar</> : <><IconPause size={12} />Pausar</>}
        </button>
        <TabsMenu onModule={(name) => go(name)} buttonClass="ux-icon-btn"><IconTabs /></TabsMenu>
        <button type="button" className="ux-icon-btn" onClick={onOpenTheme} aria-label="Estilo" title="Estilo y colores"><IconTheme /></button>
        {/* Ayuda de esta pantalla, arriba a la derecha (03/12/2026): la página del módulo y su pestaña a la vista */}
        <HelpButton app="suite" screen={`suite:${module}${tab ? `/${tab}` : ''}`} className="ux-icon-btn" />
      </header>
      {tabs && (
        <div className="ux-sub">
          <Segmented items={tabs} value={tab} onChange={onTab} label={NAV.find(([id]) => id === module)?.[1] || ''} />
          {tools}
          {info && <span className="ux-sub-info">{typeof info === 'function' ? info(pulse, now) : info}</span>}
          <span className="ux-grow" />
          {aside}
          {clock && <span className="ux-sub-clock">{longDate(now)}</span>}
        </div>
      )}
      <main className="ux-main">{children}</main>
    </div>
  );
}
