// El panel lateral de la Watchlist (29/11/2026, pedido del usuario: «más amigable», con las opciones de mercado, scanner y
// detectores a un lado). Tres pestañas en lugar de un solo listado largo:
//  - Mercado: la lectura del scanner y seis recuadros (BTC, volatilidad, amplitud, movimiento propio, dispersión y
//    funding con el interés abierto);
//  - Scanner: sus listas con el porqué de cada moneda (ScannerPanel.jsx);
//  - Detectores: lo que el servidor detecta solo (Swing, sabios y SMC, DX y las reglas en vivo), cada uno en su tarjeta
//    con su interruptor. Ninguno envía órdenes.
// Arriba, en la vista Mapa, la moneda elegida con su curva, sus cifras y sus botones.
import React, { useState } from 'react';
import { INTERVAL_CODE, frameName } from './swingServer.js';
import { Pill } from './uxParts.jsx';
import { IconExternal, IconX } from './uxIcons.jsx';
import { changePct, changeText, fundingText, priceShort, rangePos, tileCurve, usdShort } from './watchMap.js';

export const SIDE_TABS = [['mercado', 'Mercado'], ['scanner', 'Scanner'], ['detectores', 'Detectores']];
const SWING_TFS = ['1m', '5m', '15m', '1h', '4h'];          // marcos que el Swing del servidor puede vigilar en vivo
const WSMC_TFS = [['15', '15m'], ['60', '1h'], ['240', '4h'], ['D', '1D']];
const WSMC_NAME = Object.fromEntries(WSMC_TFS);
const short = (sym) => String(sym || '').replace(/USDT$/, '');
const ok = (x) => x != null && Number.isFinite(x);
const pct = (x, digits = 1) => (ok(x) ? `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(digits)}%` : '—');
const share = (x) => (ok(x) ? `${Math.round(x * 100)}%` : '—');
const num = (x, digits = 2) => (ok(x) ? x.toFixed(digits) : '—');
const toneClass = (x) => (!ok(x) || x === 0 ? '' : x > 0 ? 'ux-up' : 'ux-down');
const colombiaTime = (ms) => new Date(ms).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false });
const colombiaStamp = (ms) => {
  const d = new Date(ms);
  const day = d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit' });
  return `${day} ${colombiaTime(ms)}`;
};
const colombiaDay = (ms) => new Date(ms).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' });
const dxR = (x, digits = 3) => (!ok(x) ? '—' : `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(digits)}`);

/** Las pestañas del panel, con la cuenta de la lista «En juego» en la del scanner */
function SideTabs({ items, value, onChange }) {
  return (
    <div className="wl2-tabs" role="tablist" aria-label="Panel de la Watchlist">
      {items.map(([id, text, count]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>
          {text}{count != null ? <span className="wl2-count">{count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** La moneda elegida en el mapa: su curva de 24 h, sus cifras y lo que se hace con ella */
export function PinnedCoin({ symbol, coin, origin, scanRow, inSuite, pinned, onOpen, onTogglePin, onAdd, onClose }) {
  const p = changePct(coin);
  const curve = tileCurve(coin, 300, 52);
  const pos = rangePos(coin);
  const chips = (scanRow?.chips || []).filter(c => !/ R\*?$/.test(c.text)).slice(0, 3);
  const fromScanner = origin !== 'mias';
  return (
    <section className="wl2-pin" aria-label={`${short(symbol)}, elegida en el mapa`}>
      <div className="wl2-pin-head">
        <b className="wl2-pin-sym">{short(symbol)}</b><span className="ux-faint ux-small">USDT</span>
        <span className="wl2-origin"><span className="wl2-odot" style={{ background: fromScanner ? 'var(--ux-zone)' : 'var(--ux-accent)' }} />
          {fromScanner ? (scanRow?.listName || 'Del scanner') : 'Mis monedas'}</span>
        <span className="ux-grow" />
        <b className="wl2-pin-price">{priceShort(coin?.price)}</b>
        <Pill tone={p > 0 ? 'up' : p < 0 ? 'down' : 'muted'}>{changeText(p)}</Pill>
        <button type="button" className="wl2-x" onClick={onClose} aria-label="Quitar la elegida" title="Quitar la elegida"><IconX size={12} /></button>
      </div>
      {curve ? (
        <svg width="300" height="52" viewBox="0 0 300 52" role="img" aria-label={`${short(symbol)} en 24 horas`} className="wl2-pin-curve">
          <rect x="0" y={curve.bandY} width="300" height={curve.bandH} fill="var(--ux-text)" fillOpacity="0.05" />
          <path d={`M0 ${curve.zeroY}H300`} stroke="var(--ux-control)" strokeWidth="1" strokeDasharray="3 3" fill="none" />
          <polyline points={curve.line} fill="none" stroke={p >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx={curve.lastX} cy={curve.lastY} r="2.6" fill={p >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} />
        </svg>
      ) : <div className="wl2-pin-wait ux-muted ux-small">{coin?.error ? `Sin sus velas: ${coin.error}` : 'Leyendo sus velas de 24 h…'}</div>}
      <div className="wl2-pin-stats">
        <span><span className="ux-label">Vol 24 h</span><b>{usdShort(coin?.turnover24h)}</b></span>
        <span><span className="ux-label">Funding</span><b>{fundingText(coin?.funding)}</b></span>
        <span><span className="ux-label">Interés abierto</span><b>{usdShort(coin?.oi_usd)}</b></span>
      </div>
      {pos != null && (
        <div className="wl2-pin-range" title={`Rango de 24 h: ${priceShort(coin.low24)} a ${priceShort(coin.high24)}`}>
          <span className="ux-label">Rango 24 h · {priceShort(coin.low24)} a {priceShort(coin.high24)}</span>
          <span className="wl2-range"><span style={{ left: `${(pos * 100).toFixed(1)}%` }} /></span>
        </div>
      )}
      {(chips.length > 0 || scanRow?.cost_r_1h != null) && (
        <div className="wl2-chips">
          {chips.map(c => <span key={c.text} className="ux-pill ux-pill-flat" title={c.title}>{c.text}</span>)}
          {scanRow?.cost_r_1h != null && (
            <span className={`ux-pill ux-pill-flat ${scanRow.cost_r_1h <= 0.1 ? 'ux-pill-up' : scanRow.cost_r_1h > 0.2 ? 'ux-pill-down' : 'ux-pill-warn'}`}
                  title="Costo de entrar y salir, en R de un stop de 1 ATR de 1 h">costo {scanRow.cost_r_1h.toFixed(2)} R</span>
          )}
        </div>
      )}
      <div className="wl2-pin-actions">
        <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" onClick={onOpen}
                title={fromScanner && !inSuite ? 'En otra pestaña: el gráfico principal no cambia' : 'En el gráfico principal, con todos sus indicadores'}>
          {fromScanner && !inSuite ? <>Abrir en otra pestaña<IconExternal size={11} /></> : 'Abrir en el gráfico'}
        </button>
        {!inSuite && (
          <button type="button" className="ux-btn ux-btn-sm" onClick={onTogglePin}
                  title={pinned ? 'Deja de estar fija: sale de la Watchlist cuando salga de su lista' : 'Queda en la Watchlist aunque salga de la lista del scanner'}>
            {pinned ? 'Soltar' : 'Fijar en la Watchlist'}
          </button>
        )}
        {!inSuite && onAdd && <button type="button" className="ux-btn ux-btn-sm" onClick={onAdd} title="Abre «Monedas» con ella: eliges qué se graba y la agregas">Agregar a la suite…</button>}
      </div>
    </section>
  );
}

/** Mercado: la lectura del scanner y seis recuadros, con lo que mide cada vuelta */
function MarketTab({ market, status, btc, onScanner }) {
  if (!market) {
    return (
      <div className="wl2-empty">
        <b>{status && !status.enabled ? 'El scanner está apagado' : 'Todavía sin la primera vuelta del scanner'}</b>
        <span className="ux-muted ux-small">La lectura del mercado sale de sus medidas. {status && !status.enabled ? 'Se enciende en la pestaña Scanner.' : 'Llega en unos segundos.'}</span>
      </div>
    );
  }
  const b = market.btc || {};
  const t = market.thresholds || {};
  const btcCurve = btc ? tileCurve(btc, 70, 22) : null;
  const reading = market.reading ? market.reading.charAt(0).toUpperCase() + market.reading.slice(1) : '—';
  return (
    <>
      <div className="wl2-reading" title={`En bloque: correlación de 7 días de ${t.block_corr} o más y dispersión de ${t.block_disp} puntos o menos. Cada una por su lado: correlación bajo ${t.own_corr} o dispersión de ${t.own_disp} o más. Es una hipótesis del plan: el registro dirá si sirve.`}>
        <div className="ux-row"><span className="ux-small">Lectura del mercado</span><span className="ux-grow" />
          {status?.cycle?.at ? <span className="ux-small">medidas de las {colombiaTime(status.cycle.at)}</span> : null}</div>
        <div className="wl2-reading-main"><b>{reading}</b><span>{market.hint}</span></div>
      </div>
      <div className="wl2-kpis">
        <div className="wl2-kpi">
          <span className="ux-label">BTC</span>
          <div className="wl2-kpi-row"><b className={toneClass(b.ret_24h)}>{pct(b.ret_24h)}</b>
            {btcCurve && (
              <svg width="70" height="22" viewBox="0 0 70 22" aria-hidden="true">
                <polyline points={btcCurve.line} fill="none" stroke={b.ret_24h >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
            )}
          </div>
          <span className="ux-small ux-muted">24 h · en 7 días <b className={toneClass(b.ret_7d)}>{pct(b.ret_7d)}</b></span>
        </div>
        <div className="wl2-kpi" title="El ATR diario de BTC contra el de su último año">
          <span className="ux-label">Volatilidad de BTC</span>
          <b>ATR {ok(b.atr_d) ? `${(b.atr_d * 100).toFixed(1)}%` : '—'}</b>
          {ok(b.atr_d_pctile_1y) && <span className="ux-meter"><span className="ux-meter-fill warn" style={{ width: `${Math.round(b.atr_d_pctile_1y * 100)}%` }} /></span>}
          <span className="ux-small ux-muted">{ok(b.atr_d_pctile_1y) ? `más alta que el ${Math.round(b.atr_d_pctile_1y * 100)}% del año` : 'sin su año todavía'}</span>
        </div>
        <div className="wl2-kpi">
          <span className="ux-label">Amplitud</span>
          <b>{share(market.breadth_up24)} suben</b>
          {ok(market.breadth_up24) && (
            <span className="wl2-split"><span style={{ width: `${Math.round(market.breadth_up24 * 100)}%` }} /></span>
          )}
          <span className="ux-small ux-muted">{share(market.breadth_ma20)} sobre su promedio de 20 días</span>
        </div>
        <div className="wl2-kpi">
          <span className="ux-label">Movimiento propio</span>
          <b>{share(market.alts_vs_btc7)}</b>
          <span className="ux-small ux-muted">le ganan a BTC en 7 días</span>
        </div>
        <div className="wl2-kpi" title="Rango intercuartil de los retornos de 24 h entre las monedas, en puntos">
          <span className="ux-label">Dispersión</span>
          <b>{num(market.dispersion_iqr24, 1)} pts</b>
          <span className="ux-small ux-muted">correlación con BTC {num(market.corr_7d)}</span>
        </div>
        <div className="wl2-kpi" title="Funding ponderado por el interés abierto de cada moneda, llevado a 8 h; y el cambio del interés abierto en 24 h">
          <span className="ux-label">Funding · OI</span>
          <b>{pct(market.funding_8h, 3)}</b>
          <span className="ux-small ux-muted">por 8 h · OI 24 h <b className={toneClass(market.oi_24h)}>{pct(market.oi_24h)}</b></span>
        </div>
      </div>
      <div className="ux-small ux-muted">
        Volumen relativo mediano <b className="wl2-ink">{num(market.rvol_24h)}</b> · {market.session}{market.weekend ? ' · fin de semana' : ''} · {market.coins} monedas
      </div>
      <span className="ux-grow" />
      <div className="wl2-foot">
        <span className={`ux-dot ux-dot-${status?.running ? 'ok' : 'bad'}`} />
        <span className="ux-small ux-muted ux-ellipsis">{status?.running ? <>El scanner mira <b className="wl2-ink">{status.universe}</b> perpetuos · <b className="wl2-ink">{status.candidates}</b> candidatas</> : 'El scanner no está mirando'}</span>
        <span className="ux-grow" />
        <button type="button" className="ux-link" onClick={onScanner}>Ver el scanner</button>
      </div>
    </>
  );
}

/** Una tarjeta de un detector: su nombre, su estado, su interruptor, lo último que anotó y «Ver más» */
function DetectorCard({ color, title, sub = null, state, on, saving, onToggle, chips = null, children, more = null }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="wl2-det" aria-label={title}>
      <div className="wl2-det-head">
        <span className="wl2-det-dot" style={{ background: color }} />
        <b className="ux-nowrap">{title}</b>
        {sub ? <span className="ux-small ux-muted ux-ellipsis">{sub}</span> : null}
        <span className="ux-grow" />
        <Pill tone={state.tone} title={state.title}>{state.text}</Pill>
        {onToggle && (
          <button type="button" role="switch" aria-checked={!!on} aria-label={`${on ? 'Apagar' : 'Encender'}: ${title}`} disabled={saving}
                  className={`ux-switch ${on ? 'on' : ''}`} onClick={onToggle} title={on ? 'Apagar' : 'Encender'}><span /></button>
        )}
      </div>
      {chips ? <div className="wl2-chips">{chips}</div> : null}
      {children}
      {more ? (
        <>
          <button type="button" className="ux-link wl2-more" onClick={() => setOpen(v => !v)}>{open ? 'Ver menos' : 'Ver más'}</button>
          {open ? <div className="wl2-det-extra">{more}</div> : null}
        </>
      ) : null}
    </section>
  );
}

/** El estado de un detector en una pastilla corta, con el texto completo al pasar el mouse */
function detectorState(status, word, envVar) {
  if (!status) return { tone: 'muted', text: '…', title: 'Leyendo…' };
  if (status.detecting) return { tone: 'up', text: word, title: word === 'VIGILANDO' ? 'Detecta en vivo' : 'Registra en vivo' };
  if (!status.enabled) return { tone: 'muted', text: 'APAGADO', title: 'Apagado' };
  if (status.env_off) return { tone: 'muted', text: 'APAGADO AQUÍ', title: `Apagado en este servidor (${envVar}=0)` };
  if (status.other_process) return { tone: 'warn', text: 'OTRO PROCESO', title: 'Otro proceso lo hace con esta carpeta de datos' };
  return { tone: 'warn', text: 'EMPIEZA', title: 'Encendido; empieza en el próximo cierre' };
}

/** Una fila corta de lo último anotado: hora, moneda y qué fue */
const LogRow = ({ time, symbol, children, title, onClick }) => (
  <button type="button" className="wl2-logrow" onClick={onClick} title={title}>
    <span className="ux-faint">{time}</span><b>{short(symbol)}</b><span className="ux-ellipsis">{children}</span>
  </button>
);

function SwingCard({ swing, symbols, gridTf, onChange, onOpenChart, stocks = false }) {
  const status = swing.status;
  const unit = stocks ? 'acciones' : 'monedas';
  const watched = new Set(status?.symbols || []);
  const liveTf = status ? frameName(status.interval) : null;
  const toggleCoin = (sym) => {
    const next = watched.has(sym) ? (status.symbols || []).filter(s => s !== sym) : [...(status.symbols || []), sym];
    if (next.length) onChange({ symbols: next });
  };
  const signalRow = (e) => (
    <LogRow key={`${e.symbol}-${e.type}-${e.timestamp}`} time={colombiaTime(e.known_at)} symbol={e.symbol}
            onClick={() => onOpenChart(e.symbol, frameName(e.interval))}
            title={`Vela de las ${colombiaTime(e.timestamp)} en ${frameName(e.interval)}, anotada a ${((e.delay_ms || 0) / 1000).toFixed(1)} s de confirmarse${e.gap ? ' · con una vela faltante' : ''}`}>
      <span className={e.type === 'SWING_LOW' ? 'ux-up' : 'ux-down'}>{e.type === 'SWING_LOW' ? '▲ swing bajo' : '▼ swing alto'}</span> · {priceShort(e.price)}
    </LogRow>
  );
  return (
    <DetectorCard color="var(--ux-block)" title="Swing del servidor"
      state={detectorState(status, 'VIGILANDO', stocks ? 'SUITE_STOCKS' : 'SUITE_SWING')}
      on={status?.enabled} saving={swing.saving} onToggle={status ? () => onChange({ enabled: !status.enabled }) : null}
      chips={status ? (
        <>
          <label className="wl2-chipsel" title="El marco que vigila en vivo">Marco
            <select value={liveTf} disabled={swing.saving} onChange={(e) => onChange({ interval: INTERVAL_CODE[e.target.value] })}>
              {SWING_TFS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <span className="ux-pill ux-pill-flat">{watched.size} {unit}</span>
          <span className="ux-pill ux-pill-flat">hoy {status.today ?? 0} señales</span>
          {liveTf !== gridTf && SWING_TFS.includes(gridTf) && (
            <button type="button" className="ux-chip-btn" disabled={swing.saving} onClick={() => onChange({ interval: INTERVAL_CODE[gridTf] })}
                    title={`Los gráficos de la Watchlist están en ${gridTf}: sus flechas serían las que anota`}>vigilar en {gridTf}</button>
          )}
        </>
      ) : null}
      more={status ? (
        <>
          <div className="ux-label">{stocks ? 'Acciones que vigila (las del núcleo)' : 'Monedas que vigila'}</div>
          <div className="wl2-checks">
            {symbols.map(sym => (
              <label key={sym} className="wl2-check">
                <input type="checkbox" checked={watched.has(sym)} disabled={swing.saving || (watched.has(sym) && watched.size === 1)} onChange={() => toggleCoin(sym)} />
                {short(sym)}
              </label>
            ))}
          </div>
          {swing.log.length > 3 && <div className="ux-label">Las últimas {swing.log.length}</div>}
          <div className="wl2-log wl2-log-long">{swing.log.slice(3).map(signalRow)}</div>
        </>
      ) : null}>
      {!status ? <div className="ux-small ux-muted">{swing.error ? `Sin respuesta del servidor: ${swing.error}` : 'Leyendo…'}</div> : (
        <div className="wl2-log">
          {swing.log.length === 0 ? <span className="ux-small ux-muted">Todavía ninguna señal.</span> : swing.log.slice(0, 3).map(signalRow)}
        </div>
      )}
      {swing.error && status && <div className="ux-small ux-down">{swing.error}</div>}
    </DetectorCard>
  );
}

function WiseSmcCard({ wsmc, onChange, onOpenChart, stocks = false }) {
  const status = wsmc.status;
  const tfs = stocks ? WSMC_TFS.filter(([code]) => code !== 'D') : WSMC_TFS;   // en acciones, sin el día
  const row = (e) => (
    <LogRow key={`${e.symbol}-${e.code}-${e.dir}-${e.t}-${e.info?.scope || ''}`} time={colombiaTime(e.known_at)} symbol={e.symbol}
            onClick={() => onOpenChart(e.symbol, WSMC_NAME[e.interval] || '4h')}
            title={`${e.text} · vela de las ${colombiaTime(e.t)} en ${WSMC_NAME[e.interval] || e.interval}`}>
      <span className={e.dir > 0 ? 'ux-up' : 'ux-down'}>{e.code === 'BS' && e.info?.tag ? e.info.tag : e.name}{e.info?.scope === 'internal' ? ' (interna)' : ''}</span>
    </LogRow>
  );
  return (
    <DetectorCard color="var(--ux-accent)" title="Sabios de Williams y SMC"
      state={detectorState(status, 'VIGILANDO', stocks ? 'SUITE_STOCKS' : 'SUITE_WSMC')}
      on={status?.enabled} saving={wsmc.saving} onToggle={status ? () => onChange({ enabled: !status.enabled }) : null}
      chips={status ? (
        <>
          <label className="wl2-chipsel" title="El marco que vigila">Marco
            <select value={status.interval} disabled={wsmc.saving} onChange={(e) => onChange({ interval: e.target.value })}>
              {tfs.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <span className="ux-pill ux-pill-flat">{stocks ? `${status.symbols.length} acciones` : status.allSymbols ? `todas (${status.symbols.length})` : `${status.symbols.length} monedas`}</span>
          <span className="ux-pill ux-pill-flat">hoy {status.today ?? 0}</span>
        </>
      ) : null}
      more={status ? (
        <>
          <div className="ux-small ux-muted ux-note">Barra divergente, AO tres barras, ruptura de fractal, ruptura de estructura, order block, breaker y barrido de iguales. Ninguna superó al azar en el probador: son ayudas de lectura, no señales.</div>
          <div className="wl2-log wl2-log-long">{wsmc.log.slice(3).map(row)}</div>
        </>
      ) : null}>
      {!status ? <div className="ux-small ux-muted">{wsmc.error ? `Sin respuesta del servidor: ${wsmc.error}` : 'Leyendo…'}</div> : (
        <div className="wl2-log">{wsmc.log.length === 0 ? <span className="ux-small ux-muted">Todavía ninguna.</span> : wsmc.log.slice(0, 3).map(row)}</div>
      )}
      {wsmc.error && status && <div className="ux-small ux-down">{wsmc.error}</div>}
    </DetectorCard>
  );
}

const DX_EVENT = { armada: 'Armada', entrada: 'Entrada', salida: 'Salida', vencida: 'Vencida', 'no entra': 'No entra (ocupada)',
  'no se opera': 'No se opera', revision: 'Revisión', anulada: 'Anulada' };

function DxCard({ dx, onChange, onOpenChart }) {
  const status = dx.status;
  const report = dx.report || {};
  const book = report.book || {};
  const exec = report.exec || {};
  const next = (report.checkpoints || []).find(m => !m.due && m.at);
  const rows = [];
  for (const sym of status?.symbols || []) {
    const s = status.by_symbol?.[sym] || {};
    for (const o of s.open || []) rows.push({ ...o, kind: 'abierta' });
    for (const o of s.pending || []) rows.push({ ...o, kind: 'esperando' });
  }
  const waiting = (status?.symbols || []).reduce((n, s) => n + (status.by_symbol?.[s]?.pendingCount || 0), 0);
  const failing = (status?.symbols || []).filter(s => status.by_symbol?.[s]?.error);
  return (
    <DetectorCard color="var(--ux-step)" title="DX en vivo" sub="apilados desplazados" state={detectorState(status, 'REGISTRANDO', 'SUITE_DX')}
      on={status?.enabled} saving={dx.saving} onToggle={status ? () => onChange({ enabled: !status.enabled }) : null}
      more={status ? (
        <>
          <div className="ux-small ux-muted ux-note">Limit en el borde cercano de la zona movida, válida 200 velas; stop de 10% a 20% del ATR diario; objetivo 2R; una posición a la vez por moneda. {status.since ? `Desde el ${colombiaDay(status.since)}` : ''} · {(status.symbols || []).length} monedas en 30m.</div>
          {book.n ? <div className="ux-small">Con la ejecución medida: {dxR(exec.avgR)} R por trade ({report.measured ?? 0} de {book.n}).</div> : null}
          {next ? <div className="ux-small ux-muted">Próxima lectura del plan: {colombiaDay(next.at)}, a los {next.months} meses.</div> : null}
          <div className="ux-label">Órdenes (las 3 más cerca del precio de cada moneda) y posiciones</div>
          <div className="wl2-log wl2-log-long">
            {rows.length === 0 ? <span className="ux-small ux-muted">Ninguna esperando ni abierta.</span> : rows.map(o => (
              <LogRow key={o.key} time={o.kind === 'abierta' ? 'abierta' : colombiaStamp(o.expires_at)} symbol={o.symbol} onClick={() => onOpenChart(o.symbol, '15m')}
                      title={o.kind === 'abierta' ? `Posición: ${o.dir > 0 ? 'largo' : 'corto'} en ${priceShort(o.entry)} · stop ${priceShort(o.stop)} · objetivo ${priceShort(o.target)}`
                        : `Limit de ${o.dir > 0 ? 'compra' : 'venta'} en ${priceShort(o.limit)} · vence el ${colombiaStamp(o.expires_at)}`}>
                <span className={o.dir > 0 ? 'ux-up' : 'ux-down'}>{o.kind === 'abierta' ? `${o.dir > 0 ? 'Largo' : 'Corto'} ${priceShort(o.entry)} · ${dxR(o.open_r, 2)} R` : `${o.dir > 0 ? 'Compra' : 'Venta'} ${priceShort(o.limit)}`}</span>
              </LogRow>
            ))}
          </div>
          <div className="ux-label">Últimas entradas y salidas</div>
          <div className="wl2-log wl2-log-long">
            {dx.log.map(e => (
              <LogRow key={`${e.key}-${e.type}-${e.detected_at}`} time={colombiaTime(e.at)} symbol={e.symbol} onClick={() => onOpenChart(e.symbol, '15m')} title={e.text}>
                <span className={e.type === 'salida' ? ((e.r ?? 0) >= 0 ? 'ux-up' : 'ux-down') : ''}>{DX_EVENT[e.type] || e.type}{e.type === 'salida' && e.r != null ? ` · ${dxR(e.r, 2)} R` : ''}</span>
              </LogRow>
            ))}
          </div>
        </>
      ) : null}>
      {!status ? <div className="ux-small ux-muted">{dx.error ? `Sin respuesta del servidor: ${dx.error}` : 'Leyendo…'}</div> : (
        <div className="wl2-minis">
          <span><span className="ux-label">Trades</span><b>{book.n || 0}</b></span>
          <span><span className="ux-label">R por trade</span><b className={toneClass(book.avgR)}>{book.n ? dxR(book.avgR, 2) : '—'}</b></span>
          <span><span className="ux-label">Esperando</span><b>{waiting}</b></span>
        </div>
      )}
      {failing.length > 0 && <div className="ux-small ux-down">{failing.map(s => `${short(s)}: ${status.by_symbol[s].error}`).join(' · ')}</div>}
      {dx.error && status && <div className="ux-small ux-down">{dx.error}</div>}
    </DetectorCard>
  );
}

const RULE_EVENT = { senal: 'Señal', entrada: 'Entrada', salida: 'Salida', 'no entra': 'No entra (ocupada)', 'no se opera': 'No se opera',
  revision: 'Revisión', anulada: 'Anulada' };

function RulesCard({ rules, onChange, onOpenChart, stocks = false }) {
  const status = rules.status;
  const unit = stocks ? 'acciones' : 'monedas';
  const records = rules.report?.records || {};
  const ids = Object.keys(status?.records || {});
  const open = ids.flatMap(id => (status.records[id].open || []).map(o => ({ ...o, name: status.records[id].name })));
  const errors = Object.entries(status?.errors || {});
  const waiting = Object.keys(status?.waiting || {});
  const next = ids.length ? (records[ids[0]]?.checkpoints || []).find(m => !m.due && m.at) : null;
  return (
    <DetectorCard color="var(--ux-zone)" title="Reglas en vivo" sub={stocks ? 'Impulso, FVG nuevo' : 'Impulso, FVG nuevo, B1'}
      state={detectorState(status, 'REGISTRANDO', stocks ? 'SUITE_STOCKS' : 'SUITE_RULES')}
      on={status?.enabled} saving={rules.saving} onToggle={status ? () => onChange({ enabled: !status.enabled }) : null}
      chips={status ? (
        <>
          <span className="ux-pill ux-pill-flat">4h · {status.symbols} {unit}</span>
          <span className="ux-pill ux-pill-flat">{open.length} abiertas</span>
          {next ? <span className="ux-pill ux-pill-flat">lectura el {colombiaDay(next.at)}</span> : null}
        </>
      ) : null}
      more={status ? (
        <>
          <div className="ux-small ux-muted ux-note">Las reglas exactas del probador, a mercado en la apertura siguiente a la señal, una posición a la vez por moneda y regla. {status.since ? `Desde el ${colombiaDay(status.since)}` : ''} · {status.checked || 0} de {status.symbols} {unit} revisadas.{stocks ? ' Las velas de 4 horas empiezan a las 09:30 de Nueva York, como en el probador; GE no entra: App 1 no tiene sus velas.' : ''}</div>
          {waiting.length > 0 && <div className="ux-small ux-muted" title={waiting.join(', ')}>B1 espera el OI o el funding de {waiting.length} monedas.</div>}
          <div className="ux-label">Posiciones abiertas</div>
          <div className="wl2-log wl2-log-long">
            {open.length === 0 ? <span className="ux-small ux-muted">Ninguna abierta.</span> : open.map(o => (
              <LogRow key={`${o.record}-${o.key}`} time={o.name} symbol={o.symbol} onClick={() => onOpenChart(o.symbol, '4h')}
                      title={`${o.dir > 0 ? 'Largo' : 'Corto'} en ${priceShort(o.entry)} · stop ${priceShort(o.stop)} · objetivo ${priceShort(o.target)}`}>
                <span className={o.dir > 0 ? 'ux-up' : 'ux-down'}>{o.dir > 0 ? 'Largo' : 'Corto'} {priceShort(o.entry)} · {dxR(o.open_r, 2)} R</span>
              </LogRow>
            ))}
          </div>
          <div className="ux-label">Últimas entradas y salidas</div>
          <div className="wl2-log wl2-log-long">
            {rules.log.map(e => (
              <LogRow key={`${e.record}-${e.key}-${e.type}-${e.detected_at}`} time={colombiaStamp(e.at)} symbol={e.symbol} onClick={() => onOpenChart(e.symbol, '4h')} title={e.text}>
                <span className={e.type === 'salida' ? ((e.r ?? 0) >= 0 ? 'ux-up' : 'ux-down') : ''}>
                  {status.records[e.record]?.name || e.record} · {RULE_EVENT[e.type] || e.type}{e.type === 'salida' && e.r != null ? ` · ${dxR(e.r, 2)} R` : ''}
                </span>
              </LogRow>
            ))}
          </div>
        </>
      ) : null}>
      {!status ? <div className="ux-small ux-muted">{rules.error ? `Sin respuesta del servidor: ${rules.error}` : 'Leyendo…'}</div> : (
        <div className="wl2-rules">
          {ids.map(id => {
            const b = records[id]?.book || {};
            return (
              <div key={id} className="wl2-rule">
                <span className="ux-ellipsis">{status.records[id].name}</span>
                <span className="ux-muted">{b.n || 0} trades</span>
                <b className={toneClass(b.avgR)} title={b.low != null ? `Margen por semanas: ${dxR(b.low, 2)} a ${dxR(b.high, 2)}` : ''}>{b.n ? `${dxR(b.avgR, 2)} R` : '—'}</b>
              </div>
            );
          })}
        </div>
      )}
      {errors.length > 0 && <div className="ux-small ux-down" title={errors.map(([s, e]) => `${s}: ${e}`).join(' · ')}>{errors.length} {unit} con error</div>}
      {rules.error && status && <div className="ux-small ux-down">{rules.error}</div>}
    </DetectorCard>
  );
}

function DetectorsTab({ swing, wsmc, dx, rules, symbols, gridTf, onSwing, onWsmc, onDx, onRules, onOpenChart, onModule }) {
  return (
    <>
      <div className="ux-small ux-muted ux-note">Lo que el servidor detecta solo, al cierre de cada vela. Ninguno envía órdenes: anotan para la central de confluencia.</div>
      <SwingCard swing={swing} symbols={symbols} gridTf={gridTf} onChange={onSwing} onOpenChart={onOpenChart} />
      <WiseSmcCard wsmc={wsmc} onChange={onWsmc} onOpenChart={onOpenChart} />
      <DxCard dx={dx} onChange={onDx} onOpenChart={onOpenChart} />
      <RulesCard rules={rules} onChange={onRules} onOpenChart={onOpenChart} />
      {onModule && <button type="button" className="ux-link wl2-left-link" onClick={() => onModule('central')}>Las estrategias armadas están en Semáforos ›</button>}
    </>
  );
}

/**
 * El panel: sus tres pestañas, la moneda elegida arriba (pinned) y lo de cada una.
 * scanner: el ScannerPanel ya armado; detectors: lo que necesita la pestaña Detectores.
 */
/**
 * La acción elegida en el mapa (30/11/2026, fase 2): su sesión desde el cierre anterior (en diferido), sus cifras y
 * abrirla en el gráfico. Sin funding ni interés abierto: son de los futuros
 */
export function PinnedStock({ symbol, coin, onOpen, onClose }) {
  const p = changePct(coin);
  const curve = tileCurve(coin, 300, 52);
  const pos = rangePos(coin);
  const nucleo = !!coin?.nucleo;
  return (
    <section className="wl2-pin" aria-label={`${symbol}, elegida en el mapa`}>
      <div className="wl2-pin-head">
        <b className="wl2-pin-sym">{symbol}</b>
        <span className="wl2-origin"><span className="wl2-odot" style={{ background: nucleo ? 'var(--ux-accent)' : 'var(--ux-zone)' }} />
          {nucleo ? 'Núcleo (con order flow)' : coin?.fromScanner ? 'Del scanner (no está en la suite)' : 'Solo velas'}</span>
        <span className="ux-grow" />
        <b className="wl2-pin-price">{priceShort(coin?.price)}</b>
        <Pill tone={p > 0 ? 'up' : p < 0 ? 'down' : 'muted'}>{changeText(p)}</Pill>
        <button type="button" className="wl2-x" onClick={onClose} aria-label="Quitar la elegida" title="Quitar la elegida"><IconX size={12} /></button>
      </div>
      {curve ? (
        <svg width="300" height="52" viewBox="0 0 300 52" role="img" aria-label={`${symbol} en la sesión`} className="wl2-pin-curve">
          <rect x="0" y={curve.bandY} width="300" height={curve.bandH} fill="var(--ux-text)" fillOpacity="0.05" />
          <path d={`M0 ${curve.zeroY}H300`} stroke="var(--ux-control)" strokeWidth="1" strokeDasharray="3 3" fill="none" />
          <polyline points={curve.line} fill="none" stroke={p >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx={curve.lastX} cy={curve.lastY} r="2.6" fill={p >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} />
        </svg>
      ) : <div className="wl2-pin-wait ux-muted ux-small">{coin?.error ? `Sin sus velas: ${coin.error}` : 'Leyendo la sesión…'}</div>}
      <div className="wl2-pin-stats">
        <span><span className="ux-label">Cierre anterior</span><b>{priceShort(coin?.open24)}</b></span>
        <span><span className="ux-label">Hueco de apertura</span><b>{changeText(coin?.gap)}</b></span>
        <span><span className="ux-label">Volumen</span><b>{usdShort(coin?.turnover24h)}</b></span>
      </div>
      {pos != null && (
        <div className="wl2-pin-range" title={`Rango de la sesión: ${priceShort(coin.low24)} a ${priceShort(coin.high24)}`}>
          <span className="ux-label">{coin?.live ? 'Rango de hoy' : `Rango de la última sesión (${coin?.day || '—'})`} · {priceShort(coin.low24)} a {priceShort(coin.high24)}</span>
          <span className="wl2-range"><span style={{ left: `${(pos * 100).toFixed(1)}%` }} /></span>
        </div>
      )}
      <div className="wl2-pin-actions">
        <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" onClick={onOpen}
                title="En el gráfico principal, en diferido (17.5 minutos atrás)">Abrir en el gráfico</button>
      </div>
    </section>
  );
}

/**
 * La pestaña Detectores del panel de acciones (01/12/2026, fase 6): el Swing, los sabios y SMC y las reglas en vivo en las
 * acciones del núcleo, en diferido (las mismas tarjetas que en cripto, con sus rutas de /api/stocks)
 */
export function StockDetectorsTab({ swing, wsmc, rules, symbols, gridTf, onSwing, onWsmc, onRules, onOpenChart }) {
  return (
    <>
      <div className="ux-small ux-muted ux-note">Lo que el servidor detecta solo en las acciones del núcleo, al cierre de cada vela del reloj en diferido (17.5 minutos atrás). Ninguno envía órdenes: anotan para la central de confluencia.</div>
      <SwingCard swing={swing} symbols={symbols} gridTf={gridTf} onChange={onSwing} onOpenChart={onOpenChart} stocks />
      <WiseSmcCard wsmc={wsmc} onChange={onWsmc} onOpenChart={onOpenChart} stocks />
      <RulesCard rules={rules} onChange={onRules} onOpenChart={onOpenChart} stocks />
    </>
  );
}

/**
 * El panel de la Watchlist con acciones (30/11, fase 2; desde el 01/12, fase 4, con la pestaña «Scanner»): la elegida,
 * lo que todavía no tienen las acciones y el scanner de acciones en diferido (StockScannerPanel ya armado)
 */
export function StockSide({ pinned = null, onHide, tab = 'acciones', onTab = () => {}, scanner = null, enJuego = null, detectors = null }) {
  return (
    <aside className="wl2-side" aria-label="Panel de la Watchlist">
      <div className="wl2-side-tabs">
        <SideTabs items={[['acciones', 'Acciones', null], ['scanner', 'Scanner', enJuego], ['detectores', 'Detectores', null]]} value={tab} onChange={onTab} />
        <button type="button" className="ux-icon-btn" onClick={onHide} title="Ocultar el panel" aria-label="Ocultar el panel">›</button>
      </div>
      <div className="wl2-side-body">
        {pinned}
        {tab === 'detectores' && detectors ? detectors : tab === 'scanner' && scanner ? scanner : (
          <>
            {!pinned && <p className="ux-small ux-muted">Un clic en una acción del mapa la abre en el gráfico de otra pestaña y la muestra aquí.</p>}
            <p className="ux-small ux-muted">
              Las acciones van en diferido: el plan gratis de Alpaca da el SIP completo con 15 minutos de atraso. Todo llega
              hasta 17.5 minutos atrás. El scanner y los detectores de las acciones están en sus pestañas.
            </p>
          </>
        )}
      </div>
    </aside>
  );
}

export default function WatchSide({ tab, onTab, onHide, pinned = null, market, scanStatus, btc = null, scanner, detectors, onModule = null }) {
  const enJuego = scanStatus?.lists?.enjuego;
  const items = SIDE_TABS.map(([id, text]) => [id, text, id === 'scanner' && enJuego != null ? enJuego : null]);
  return (
    <aside className="wl2-side" aria-label="Panel de la Watchlist">
      <div className="wl2-side-tabs">
        <SideTabs items={items} value={tab} onChange={onTab} />
        <button type="button" className="ux-icon-btn" onClick={onHide} title="Ocultar el panel" aria-label="Ocultar el panel">›</button>
      </div>
      <div className="wl2-side-body">
        {pinned}
        {tab === 'mercado' && <MarketTab market={market} status={scanStatus} btc={btc} onScanner={() => onTab('scanner')} />}
        {tab === 'scanner' && scanner}
        {tab === 'detectores' && <DetectorsTab {...detectors} onModule={onModule} />}
      </div>
    </aside>
  );
}
