import React, { useCallback, useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import { IconInfo } from './uxIcons.jsx';

/**
 * El scanner de acciones en el panel de la Watchlist (01/12/2026, docs/PLAN_ACCIONES_SUITE.md, fase 4): su estado, las
 * listas con su regla y el porqué de cada acción, su detalle al elegirla, las entradas y salidas y los ajustes. Vive en
 * el servidor (server/stock_scanner.py), en diferido como todo lo de acciones. Solo mira: una acción se graba solo con
 * «Agregar a la suite» (la suma a las «solo velas» del registro). Las clases son las del scanner de cripto.
 */
export const STOCK_LISTS = [['enjuego', 'En juego'], ['hueco', 'Hueco'], ['tendencia', 'Tendencia'], ['mias', 'Mis acciones']];
const ok = (x) => x != null && Number.isFinite(x);
const pct = (x, digits = 1) => (ok(x) ? `${x >= 0 ? '+' : ''}${(x * 100).toFixed(digits)}%` : '—');
const usd = (x) => (!ok(x) ? '—' : x >= 1e9 ? `${(x / 1e9).toFixed(2)} B` : x >= 1e6 ? `${(x / 1e6).toFixed(1)} M` : `${Math.round(x / 1e3)} mil`);
const toneOf = (x) => (!ok(x) || x === 0 ? '' : x > 0 ? 'ux-up' : 'ux-down');
const costTone = (r) => (!ok(r) ? 'ux-muted' : r <= 0.1 ? 'ux-up' : r > 0.2 ? 'ux-down' : 'ux-warn-text');
const nyTime = (ms) => (ms ? new Date(ms).toLocaleTimeString('es-CO', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');

function Detail({ symbol, data, error, inSuite, onAdd, adding, onOpenChart }) {
  if (error) return <div className="wl2-scan-detail ux-small ux-down">{error}</div>;
  if (!data) return <div className="wl2-scan-detail ux-small ux-muted">Leyendo {symbol}…</div>;
  const r = data.row || {};
  const d = data.daily || {};
  return (
    <div className="wl2-scan-detail">
      <div className="ux-kv">
        <span className="ux-label">Precio</span><span>{ok(r.price) ? r.price.toFixed(2) : '—'} · {pct(r.chg)} contra el cierre anterior</span>
        <span className="ux-label">Hueco de apertura</span><span>{pct(r.gap)}{ok(r.gap_fill) ? ` · cerrado ${Math.round(Math.max(0, Math.min(1, r.gap_fill)) * 100)}%` : ''}</span>
        <span className="ux-label" title="Volumen de hoy contra el típico a esta hora (10 sesiones anteriores)">Volumen relativo</span><span>{ok(r.rvol) ? `×${r.rvol.toFixed(1)}` : '—'} · {usd(r.dollar)} hoy</span>
        <span className="ux-label">Desde la apertura</span><span>{ok(r.move_atr) ? `${r.move_atr >= 0 ? '+' : ''}${r.move_atr.toFixed(2)} ATR diario` : '—'} · rango {ok(r.range_atr) ? `${r.range_atr.toFixed(2)} ATR` : '—'}</span>
        <span className="ux-label">VWAP de la sesión</span><span>{r.vwap_side > 0 ? 'por encima' : r.vwap_side < 0 ? 'por debajo' : '—'}</span>
        <span className="ux-label">20 sesiones</span><span>{ok(d.lo20) ? `${d.lo20.toFixed(2)} a ${d.hi20.toFixed(2)}` : '—'}{r.break20 ? (r.break20 > 0 ? ' · rompe el máximo' : ' · rompe el mínimo') : ''}</span>
        <span className="ux-label">Volumen promedio</span><span>{usd(d.adv_usd)} por día · ATR diario {ok(d.atr_d) ? d.atr_d.toFixed(2) : '—'}</span>
        <span className="ux-label" title="El spread del NBBO al reloj contra un stop de 1 ATR de 15 minutos">Costo</span>
        <span>{ok(r.cost_r) ? `${r.cost_r.toFixed(2)} R (spread ${r.spread_bps.toFixed(1)} bps)` : 'sin el quote todavía'}{ok(data.atr15) ? ` · ATR 15 min ${data.atr15.toFixed(2)}` : ''}</span>
      </div>
      <div className="ux-row ux-gap-6 ux-wrap" style={{ marginTop: 6 }}>
        <button type="button" className="ux-btn ux-btn-xs ux-btn-primary" onClick={() => onOpenChart(symbol)}
                title="En el gráfico principal, en diferido; se puede operar simulada aunque no esté en la suite">Abrir en el gráfico</button>
        {!inSuite && (
          <button type="button" className="ux-btn ux-btn-xs" disabled={adding} onClick={() => onAdd(symbol)}
                  title="La suma a las «solo velas» del registro: desde ahí el minuto a minuto guarda sus velas de 1 minuto">Agregar a la suite…</button>
        )}
      </div>
    </div>
  );
}

const FIELDS = [
  ['rvol_min', 'Volumen relativo mínimo', 'Para «En juego»: veces el volumen típico a esta hora'],
  ['min_dollar_m', 'Negociado hoy, mínimo (M USD)', 'Para «En juego»'],
  ['gap_min_pct', 'Hueco mínimo (%)', 'Para «Hueco de apertura»'],
  ['trend_atr_min', 'Recorrido mínimo (ATR diario)', 'Para «Tendencia con fuerza»: desde la apertura'],
  ['min_price', 'Precio mínimo (USD)', 'Para entrar al universo'],
  ['min_adv_m', 'Volumen promedio mínimo (M USD por día)', 'Para entrar al universo: 20 sesiones'],
  ['max_universe', 'Tope del universo', 'Las más líquidas primero'],
  ['hold_min', 'Minutos antes de salir de una lista', 'Del reloj: una acción que deja de cumplir sigue marcada este tiempo'],
];

function Config({ config, onSaved }) {
  const [form, setForm] = useState(null);
  const [state, setState] = useState({ saving: false, error: null, done: false });
  useEffect(() => {
    if (!config) return;
    setForm({ ...Object.fromEntries(FIELDS.map(([k]) => [k, ''])), rvol_min: String(config.rvol_min), gap_min_pct: String(config.gap_min_pct),
      trend_atr_min: String(config.trend_atr_min), min_price: String(config.min_price), max_universe: String(config.max_universe),
      hold_min: String(config.hold_min), min_dollar_m: String(config.min_dollar_today / 1e6), min_adv_m: String(config.min_adv_usd / 1e6) });
  }, [config]);
  if (!form) return null;
  const save = async () => {
    const body = { rvol_min: Number(form.rvol_min), gap_min_pct: Number(form.gap_min_pct), trend_atr_min: Number(form.trend_atr_min),
      min_price: Number(form.min_price), max_universe: Number(form.max_universe), hold_min: Number(form.hold_min),
      min_dollar_today: Number(form.min_dollar_m) * 1e6, min_adv_usd: Number(form.min_adv_m) * 1e6 };
    setState({ saving: true, error: null, done: false });
    try {
      await postJson('/api/stocks/scanner/config', body);
      setState({ saving: false, error: null, done: true });
      onSaved();
    } catch (e) {
      setState({ saving: false, error: e.message, done: false });
    }
  };
  return (
    <details className="wl2-fold">
      <summary>Ajustes del scanner de acciones</summary>
      <div className="wl2-fold-body">
        {FIELDS.map(([k, label, title]) => (
          <label key={k} className="wl2-field" title={title}>
            <span>{label}</span>
            <input className="ux-input ux-input-sm" value={form[k]} onChange={(e) => { setForm(f => ({ ...f, [k]: e.target.value })); setState(s => ({ ...s, done: false })); }} />
          </label>
        ))}
        <div className="ux-small ux-muted">Cambiar el precio, el volumen promedio o el tope arma otra vez el universo (unos minutos).</div>
        <div className="ux-row">
          <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={state.saving} onClick={save}>Guardar</button>
          {state.done && <span className="ux-up ux-small">Guardado</span>}
        </div>
        {state.error && <div className="ux-small ux-down">{state.error}</div>}
      </div>
    </details>
  );
}

export default function StockScannerPanel({ active, scan, panelList, onPanelList, registry, onRegistry, onOpenChart, onSelect, onRefresh }) {
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState({ symbol: null, data: null, error: null });
  const [events, setEvents] = useState([]);
  const [config, setConfig] = useState(null);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState(null);
  const status = scan.status;
  const readConfig = useCallback(() => getJson('/api/stocks/scanner/config').then(d => setConfig(d.config)).catch(() => {}), []);
  useEffect(() => { if (active) readConfig(); }, [active, readConfig]);
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const read = () => getJson('/api/stocks/scanner/events?limit=20').then(d => alive && setEvents(d.events || [])).catch(() => {});
    read();
    const timer = setInterval(read, 60000);
    return () => { alive = false; clearInterval(timer); };
  }, [active]);
  useEffect(() => {
    if (!active || !selected) return undefined;
    let alive = true;
    const read = () => getJson(`/api/stocks/scanner/stock/${selected}`)
      .then(d => alive && setDetail({ symbol: selected, data: d, error: null }))
      .catch(e => alive && setDetail({ symbol: selected, data: null, error: e.message }));
    read();
    const timer = setInterval(read, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [active, selected]);
  const pick = (sym) => {
    setSelected(s => (s === sym ? null : sym));
    onSelect?.(sym);
  };
  const toggle = async () => {
    try {
      await postJson('/api/stocks/scanner/config', { enabled: !(config?.enabled ?? status?.enabled) });
      readConfig();
      onRefresh();
    } catch { /* el estado de arriba dice lo que pasó */ }
  };
  const add = async (sym) => {
    if (!registry) return;
    if (!window.confirm(`¿Agregar ${sym} a la suite?\n\nEntra a las «solo velas» del registro: el minuto a minuto guarda sus velas de 1 minuto. Para su cinta (order flow), súmala al núcleo.`)) return;
    setAdding(true);
    setNote(null);
    try {
      const d = await postJson('/api/stocks/registry', { nucleo: registry.nucleo, velas: [...registry.velas, sym] });
      onRegistry({ nucleo: d.nucleo || registry.nucleo, velas: d.velas || [...registry.velas, sym] });
      setNote({ ok: true, text: `${sym} quedó en la suite (solo velas).` });
    } catch (e) {
      setNote({ ok: false, text: e.message });
    } finally {
      setAdding(false);
    }
  };

  const data = scan.lists?.[panelList];
  const rows = data?.rows || [];
  const inSuite = new Set([...(registry?.nucleo || []), ...(registry?.velas || [])]);
  const enabled = config?.enabled ?? status?.enabled;
  const state = !status ? (scan.error ? `Sin respuesta del servidor: ${scan.error}` : 'Leyendo…')
    : !status.configured ? 'Faltan las claves de Alpaca'
      : !status.enabled ? 'Apagado'
        : status.env_off ? 'Apagado en este servidor (SUITE_STOCK_SCANNER=0)'
          : status.building ? `Armando: ${status.building}`
            : status.universe ? `Mira ${status.universe} acciones líquidas · ${status.day === status.universe_day ? 'sesión' : 'última sesión'} ${status.day || '—'}`
              : 'Encendido; empieza en unos segundos';
  return (
    <div className="wl2-scan">
      <div className="wl2-scan-status">
        <span className={`ux-dot ux-dot-${status?.running && status?.universe ? 'ok' : 'bad'}`} />
        <span className="ux-ellipsis" title={state}>{state}</span>
        <span className="ux-grow" />
        <button type="button" className="ux-btn ux-btn-xs" disabled={!status} onClick={toggle}>{enabled ? 'Apagar' : 'Encender'}</button>
      </div>
      {status && (
        <div className="ux-small ux-muted">
          En diferido: medidas hasta las {nyTime(status.clock)} de Nueva York{status.cycle ? ` (${status.cycle.seconds} s)` : ''}
          {status.spreads ? ` · ${status.spreads} spreads` : ''}
        </div>
      )}
      {(status?.errors || []).slice(-1).map(e => <div key={e.at} className="ux-small ux-down">{e.text}</div>)}
      <div className="wl2-listtabs" role="tablist" aria-label="Listas del scanner de acciones">
        {STOCK_LISTS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={k === panelList} className={k === panelList ? 'on' : ''} onClick={() => onPanelList(k)}>
            {label}{status?.lists?.[k] != null ? <span className="wl2-count">{status.lists[k]}</span> : null}
          </button>
        ))}
      </div>
      {data?.rule && <div className="wl2-rule-line"><IconInfo size={13} /><span>{data.rule}</span></div>}
      <div className="wl2-scan-table">
        <div className="wl2-scan-row wl2-scan-head">
          <span>Acción</span><span>Hoy</span><span>Por qué</span>
          <span title="El spread al reloj en R de un stop de 1 ATR de 15 minutos">R</span>
        </div>
        {rows.length === 0 ? (
          <div className="ux-small ux-muted wl2-scan-empty">{data ? (data.building ? 'Armando las medidas…' : 'Ninguna por ahora.') : 'Leyendo…'}</div>
        ) : rows.map(row => (
          <React.Fragment key={row.symbol}>
            <button type="button" className={`wl2-scan-row ${selected === row.symbol ? 'on' : ''}`} onClick={() => pick(row.symbol)}
                    title={[...(row.chips || []).map(c => `${c.text}: ${c.title}`), row.member?.grace ? 'Ya no cumple la regla: sale si no vuelve' : ''].filter(Boolean).join('\n')}>
              <span className="wl2-scan-sym">
                <b>{row.symbol}</b>
                {row.in_suite && <span className="ux-faint ux-small" title={row.nucleo ? 'En el núcleo de la suite' : 'En la suite (solo velas)'}> {row.nucleo ? '●' : '○'}</span>}
                {row.member?.grace && <span className="ux-faint ux-small"> sale</span>}
              </span>
              <span className={toneOf(row.chg)}>{pct(row.chg)}</span>
              <span className="wl2-chips wl2-chips-row">
                {(row.chips || []).filter(c => !/ R$/.test(c.text)).slice(0, 2).map(c => <span key={c.text} className="ux-pill ux-pill-flat" title={c.title}>{c.text}</span>)}
              </span>
              <span className={costTone(row.cost_r)}>{ok(row.cost_r) ? row.cost_r.toFixed(2) : '—'}</span>
            </button>
            {selected === row.symbol && (
              <Detail symbol={selected} data={detail.symbol === selected ? detail.data : null} error={detail.symbol === selected ? detail.error : null}
                      inSuite={inSuite.has(selected)} onAdd={add} adding={adding} onOpenChart={onOpenChart} />
            )}
          </React.Fragment>
        ))}
      </div>
      {note && <div className={`ux-small ${note.ok ? 'ux-up' : 'ux-down'}`}>{note.text}</div>}
      <details className="wl2-fold">
        <summary>Entradas y salidas de la sesión · {events.length}</summary>
        <div className="wl2-fold-body">
          {events.length === 0 ? <span className="ux-small ux-muted">Todavía ninguna.</span> : events.map(e => (
            <button type="button" key={`${e.at}-${e.list}-${e.symbol}-${e.type}`} className="wl2-logrow" onClick={() => pick(e.symbol)}
                    title={(e.chips || []).join(' · ')}>
              <span className="ux-faint">{nyTime(e.at)}</span><b>{e.symbol}</b>
              <span className={e.type === 'entra' ? 'ux-up' : 'ux-down'}>{e.type === 'entra' ? 'entra a' : 'sale de'} {Object.fromEntries(STOCK_LISTS)[e.list] || e.list}</span>
            </button>
          ))}
        </div>
      </details>
      <Config config={config} onSaved={() => { readConfig(); onRefresh(); }} />
      <div className="ux-small ux-muted ux-note">Solo mira, en diferido (17.5 minutos atrás): no envía nada ni graba estas acciones. Dice dónde está la actividad y cuánto cuesta operar ahí; no son señales. Las horas son de Nueva York.</div>
    </div>
  );
}
