import React, { useCallback, useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import { IconExternal, IconInfo } from './uxIcons.jsx';

/**
 * El scanner en el panel de la Watchlist (22/11/2026, docs/PLAN_SCANNER.md, paso 1; rehecho el 29/11 como la pestaña
 * «Scanner» del panel): su estado, las listas con su regla y el porqué de cada moneda, su detalle al elegirla, las
 * entradas y salidas y los ajustes. El scanner vive en el servidor (server/scanner.py); aquí solo se lee y se cambia su
 * configuración. Nada se envía al bot, y una moneda se graba solo con «Agregar a la suite». Lo que entra a la Watchlist
 * se elige en «Monedas», arriba; la lectura del mercado está en la pestaña «Mercado».
 */
export const LIST_TABS = [['enjuego', 'En juego'], ['tendencia', 'Tendencia'], ['rapidos', 'Rápidos'], ['mias', 'Mis monedas']];
export const GRID_LISTS = LIST_TABS.slice(0, 3);
export const LIST_SHORT = Object.fromEntries(LIST_TABS);
export const GRID_COUNTS = [6, 9, 12, 16, 20];
const GROUPS = [['cripto', 'Cripto'], ['innovacion', 'Innovación'], ['acciones', 'Acciones'], ['etf', 'ETF'],
  ['materias', 'Materias primas'], ['forex', 'Forex']];
const GROUP_NAME = Object.fromEntries(GROUPS);

const ok = (x) => x != null && Number.isFinite(x);
export const pct = (x, digits = 1) => (ok(x) ? `${x >= 0 ? '+' : ''}${(x * 100).toFixed(digits)}%` : '—');
const plain = (x, digits = 1) => (ok(x) ? `${(x * 100).toFixed(digits)}%` : '—');
const num = (x, digits = 2) => (ok(x) ? x.toFixed(digits) : '—');
const times = (x) => (ok(x) ? `×${x.toFixed(1)}` : '—');
const share = (x) => (ok(x) ? `${Math.round(x * 100)}%` : '—');
const usd = (x) => (!ok(x) ? '—' : x >= 1e9 ? `${(x / 1e9).toFixed(2)} B` : x >= 1e6 ? `${(x / 1e6).toFixed(1)} M` : `${Math.round(x / 1e3)} mil`);
const short = (sym) => sym.replace(/USDT$/, '');
export function priceText(p) {
  if (!ok(p)) return '—';
  if (p >= 1000) return p.toFixed(1);
  if (p >= 10) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  return p.toPrecision(4);
}
const colombiaTime = (ms) => new Date(ms).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false });
const ago = (ms) => {
  if (!ms) return '—';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 90 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
};
/** El costo en R con color: hasta 0.10 R, verde; más de 0.20 R, rojo. El asterisco: estimado con el spread, sin libro */
export function costClass(r) {
  if (!ok(r)) return '';
  return r <= 0.1 ? 'pos' : r > 0.2 ? 'neg' : '';
}
const costTone = (r) => (!ok(r) ? 'ux-muted' : r <= 0.1 ? 'ux-up' : r > 0.2 ? 'ux-down' : 'ux-warn-text');
const costText = (row) => (ok(row?.cost_r_1h) ? `${row.cost_r_1h.toFixed(2)}${row.cost_estimated ? '*' : ''}` : '—');
const toneOf = (x) => (!ok(x) || x === 0 ? '' : x > 0 ? 'ux-up' : 'ux-down');

/** El porqué de una moneda: sus motivos (sin el costo, que va en su columna) y si tiene avisos */
function Chips({ row, max = 3 }) {
  const chips = (row.chips || []).filter(c => !/ R\*?$/.test(c.text)).slice(0, max);
  return (
    <>
      {chips.map(c => <span key={c.text} className="ux-pill ux-pill-flat" title={c.title}>{c.text}</span>)}
      {(row.flags || []).length > 0 && (
        <span className="ux-pill ux-pill-flat ux-pill-down" title={row.flags.map(f => f.text).join('\n')}>{row.flags.length === 1 ? 'aviso' : `${row.flags.length} avisos`}</span>
      )}
    </>
  );
}

const Kv = ({ label, title, children }) => (
  <>
    <span className="ux-label" title={title}>{label}</span>
    <span title={title}>{children}</span>
  </>
);

function CoinDetail({ symbol, data, error, config, inBot, inSuite, pinned, onTogglePin, onAdd, adding, onOpenChart, gridTf }) {
  if (error) return <div className="wl2-scan-detail ux-small ux-down">{error}</div>;
  if (!data) return <div className="wl2-scan-detail ux-small ux-muted">Leyendo {short(symbol)}…</div>;
  const r = data.row || {};
  const book = r.book;
  const age = ok(r.age_days) ? ` · listada hace ${Math.round(r.age_days)} días` : '';
  const size = config?.size_usdt;
  return (
    <div className="wl2-scan-detail">
      <div className="ux-small ux-muted">{GROUP_NAME[r.group] || r.group}{r.st ? ' · ST' : ''}{age}</div>
      {r.pending ? <div className="ux-small ux-muted">Todavía sin medidas: no es candidata o el scanner la está armando.</div> : null}
      {(r.flags || []).map(f => <div key={f.code} className="ux-small ux-down">{f.text}</div>)}
      <div className="wl2-kv">
        <Kv label="Precio">{priceText(r.price)} · {usd(r.turnover24h)} USD en 24 h{r.turnover_rank ? ` · puesto ${r.turnover_rank}` : ''}</Kv>
        <Kv label="Volumen relativo" title={r.rvol_base === 'todos' ? 'Contra todos los días: no hay suficientes del mismo tipo' : 'Contra la misma hora de días del mismo tipo (entre semana o fin de semana)'}>
          1 h {times(r.rvol_1h)} · 4 h {times(r.rvol_4h)} · 24 h {times(r.rvol_24h)}
        </Kv>
        <Kv label="Retorno">1 h {pct(r.ret_1h)} · 24 h {pct(r.ret_24h)} · 7 d {pct(r.ret_7d)}</Kv>
        <Kv label="Propio vs BTC" title="El retorno menos beta × el de BTC (beta y correlación de 30 días con retornos de 1 h)">
          24 h {pct(r.resid_24h)} · 7 d {pct(r.resid_7d)} · beta {num(r.beta_30d)}
        </Kv>
        <Kv label="Volatilidad" title="ATR de 14 velas en % del precio; expansión: el rango de las últimas 24 h contra su mediana de 30 días">
          ATR 1 h {plain(r.atr_1h, 2)} · día {plain(r.atr_d, 1)} · {times(r.vol_exp)}
        </Kv>
        <Kv label="Tendencia" title="Eficiencia: recorrido neto de 7 días ÷ el camino recorrido. Rango: dónde está el precio entre el mínimo y el máximo de 30 días">
          eficiencia {num(r.er_7d)} · rango 30 d {share(r.range_30d)}{r.break20 > 0 ? ' · rompe el máximo de 20 d' : r.break20 < 0 ? ' · rompe el mínimo de 20 d' : ''}
        </Kv>
        <Kv label="Interés abierto">1 h {pct(r.oi_1h)} · 4 h {pct(r.oi_4h)} · 24 h {pct(r.oi_24h)}{r.oi_quadrant ? ` · ${r.oi_quadrant}` : ''}</Kv>
        <Kv label="Funding" title={`Liquida cada ${Math.round((r.funding_min || 480) / 60)} h`}>
          {pct(r.funding_8h, 3)} por 8 h · {ok(r.funding_day) ? (r.funding_day >= 0 ? `el largo paga ${plain(r.funding_day, 3)} por día` : `el corto paga ${plain(-r.funding_day, 3)} por día`) : '—'}
        </Kv>
        <Kv label="Costo" title={`Comisión taker de ida y vuelta, spread y deslizamiento de una orden a mercado de ${size?.toLocaleString('en-US')} USDT. Con entrada limit, la comisión de entrada es maker y no hay deslizamiento al entrar`}>
          {ok(r.cost_rt_bps) ? `${r.cost_rt_bps.toFixed(1)} bps a mercado · ${num(r.cost_limit_bps, 1)} con limit${r.cost_estimated ? ' (estimado)' : ''}` : '—'}
        </Kv>
        <Kv label="Costo en R" title={`En R de un stop de ${config?.stop_atr1h} ATR de 1 h y de ${config?.stop_atr4h} ATR de 4 h`}>
          <span className={costTone(r.cost_r_1h)}>{num(r.cost_r_1h)} R</span> (1 h) · <span className={costTone(r.cost_r_4h)}>{num(r.cost_r_4h)} R</span> (4 h)
        </Kv>
        <Kv label="Libro" title="Deslizamiento desde el precio medio, con la mitad del spread, de una orden a mercado de tu tamaño">
          {book ? `spread ${num(book.spread_bps, 1)} bps · compra ${num(book.buy_bps, 1)} · venta ${num(book.sell_bps, 1)} (${ago(book.at)})` : ok(r.spread_bps) ? `spread ${num(r.spread_bps, 1)} bps (sin libro)` : '—'}
        </Kv>
        <Kv label="En la suite">{inSuite ? 'sí: se graba su libro y su cinta' : 'no: solo velas de Bybit'}</Kv>
        <Kv label="En el bot">{inBot == null ? 'el bot no responde' : inBot ? 'configurada' : 'no configurada'}</Kv>
      </div>
      <div className="wl2-actions">
        <button type="button" className="ux-btn ux-btn-xs ux-btn-primary" onClick={() => onOpenChart(symbol, gridTf)}
                title="En otra pestaña (la que ya abrió el scanner o la primera libre de la 2 a la 5): el gráfico principal no cambia">
          Abrir en otra pestaña<IconExternal size={11} />
        </button>
        <button type="button" className="ux-btn ux-btn-xs" onClick={() => onTogglePin(symbol)}>{pinned ? 'Soltar de la Watchlist' : 'Fijar en la Watchlist'}</button>
        {!inSuite && SUITE_SYMBOL.test(symbol) && (
          <button type="button" className="ux-btn ux-btn-xs" disabled={adding} onClick={() => onAdd(symbol)}
                  title="Abre «Monedas» con ella: eliges qué se graba en el PC (libro, cinta y Hyperliquid) y si se baja su historia, y la agregas a la suite">
            Agregar a la suite…
          </button>
        )}
      </div>
      {!inSuite && !SUITE_SYMBOL.test(symbol) && (
        <div className="ux-small ux-muted">La suite todavía no acepta monedas de una sola letra: se mira aquí, pero no se puede agregar.</div>
      )}
    </div>
  );
}
// Las monedas que acepta la suite (symbols.py): de 2 a 20 letras o números antes de USDT
const SUITE_SYMBOL = /^[A-Z0-9]{2,20}USDT$/;

const FIELD_NAMES = {
  size_usdt: 'El tamaño de orden (USDT)', floor_usd: 'El piso de liquidez (en USD)', rvol24_min: 'El volumen relativo de 24 h',
  rvol1h_min: 'El volumen relativo de 1 h', book_max_bps: 'El libro suficiente (bps)', hold_min: 'Los minutos antes de salir',
  groups: 'Los grupos',
};

function ConfigSection({ config, onSaved }) {
  const [form, setForm] = useState(null);
  const [state, setState] = useState({ saving: false, error: null, done: false });
  useEffect(() => {
    if (!config) return;
    setForm({
      size_usdt: String(config.size_usdt), floor_m: String(config.floor_usd / 1e6), groups: [...config.groups],
      allow_st: config.allow_st, rvol24_min: String(config.rvol24_min), rvol1h_min: String(config.rvol1h_min),
      book_max_bps: String(config.book_max_bps), hold_min: String(config.hold_min),
    });
  }, [config]);
  if (!form) return null;
  const set = (key, value) => { setForm(f => ({ ...f, [key]: value })); setState(s => ({ ...s, done: false })); };
  const toggleGroup = (g) => set('groups', form.groups.includes(g) ? form.groups.filter(x => x !== g) : [...form.groups, g]);
  const save = async () => {
    const body = {
      size_usdt: Number(form.size_usdt), floor_usd: Number(form.floor_m) * 1e6, groups: form.groups, allow_st: form.allow_st,
      rvol24_min: Number(form.rvol24_min), rvol1h_min: Number(form.rvol1h_min), book_max_bps: Number(form.book_max_bps),
      hold_min: Number(form.hold_min),
    };
    setState({ saving: true, error: null, done: false });
    try {
      await postJson('/api/scanner/config', body);
      setState({ saving: false, error: null, done: true });
      onSaved();
    } catch (e) {
      // El servidor nombra el campo por su clave: aquí va con el nombre que se ve en el formulario
      const text = Object.entries(FIELD_NAMES).reduce((msg, [key, name]) => msg.replace(key, name), e.message || '');
      setState({ saving: false, error: text, done: false });
    }
  };
  const field = (key, label, title) => (
    <label className="wl2-field" title={title}>
      <span>{label}</span>
      <input className="ux-input ux-input-sm" value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  );
  return (
    <details className="wl2-fold">
      <summary>Ajustes del scanner</summary>
      <div className="wl2-fold-body">
        {field('size_usdt', 'Tamaño de orden (USDT)', 'Para el deslizamiento y el costo en R')}
        {field('floor_m', 'Piso de liquidez (M USD por día)', 'Turnover de 24 h que tiene que pasar una moneda para ser candidata')}
        {field('rvol24_min', 'Volumen relativo de 24 h mínimo', 'Para la lista «En juego»')}
        {field('rvol1h_min', 'Volumen relativo de 1 h mínimo', 'O este, en la última hora')}
        {field('book_max_bps', 'Libro suficiente: hasta (bps)', 'Spread y deslizamiento de ida y vuelta para tu tamaño')}
        {field('hold_min', 'Minutos antes de salir de una lista', 'Una moneda que deja de cumplir su regla sigue este tiempo, marcada; si ya no se puede operar, sale en el acto')}
        <span className="ux-label">Grupos que mira</span>
        <div className="wl2-checks">
          {GROUPS.map(([g, label]) => (
            <label key={g} className="wl2-check">
              <input type="checkbox" checked={form.groups.includes(g)} disabled={form.groups.length === 1 && form.groups.includes(g)} onChange={() => toggleGroup(g)} />
              {label}
            </label>
          ))}
        </div>
        <label className="wl2-check" title="La etiqueta ST de Bybit marca monedas de riesgo">
          <input type="checkbox" checked={form.allow_st} onChange={(e) => set('allow_st', e.target.checked)} /> Incluir las que Bybit marca ST
        </label>
        <div className="ux-row">
          <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={state.saving} onClick={save}>Guardar</button>
          {state.done && <span className="ux-up ux-small">Guardado</span>}
        </div>
        {state.error && <div className="ux-small ux-down">{state.error}</div>}
      </div>
    </details>
  );
}

export default function ScannerPanel({
  active, scan, panelList, onPanelList, pins, onTogglePin, suiteSymbols, onSymbolsAdded, onOpenChart, gridTf, onRefresh,
  onAddCoin = null, onOpenFollow = null, sourceText = '',
}) {
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState({ symbol: null, data: null, error: null });
  const [events, setEvents] = useState([]);
  const [botCoins, setBotCoins] = useState(undefined);
  const [config, setConfig] = useState(null);
  const [toggling, setToggling] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(null);
  const status = scan.status;

  const readConfig = useCallback(() => getJson('/api/scanner/config').then(d => setConfig(d.config)).catch(() => {}), []);
  useEffect(() => { if (active) readConfig(); }, [active, readConfig]);
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const read = () => {
      getJson('/api/scanner/events?limit=15').then(d => alive && setEvents(d.events || [])).catch(() => {});
      getJson('/api/bot/config').then(d => alive && setBotCoins(new Set((d.coins || []).map(c => c.symbol)))).catch(() => alive && setBotCoins(null));
    };
    read();
    const timer = setInterval(read, 60000);
    return () => { alive = false; clearInterval(timer); };
  }, [active]);
  // El detalle de la moneda elegida: al elegirla y cada 30 s (el servidor trae su libro al día)
  useEffect(() => {
    if (!active || !selected) return undefined;
    let alive = true;
    const read = () => getJson(`/api/scanner/coin/${selected}`)
      .then(d => alive && setDetail({ symbol: selected, data: d, error: null }))
      .catch(e => alive && setDetail({ symbol: selected, data: null, error: e.message }));
    setDetail(d => (d.symbol === selected ? d : { symbol: selected, data: null, error: null }));
    read();
    const timer = setInterval(read, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [active, selected]);

  const toggleScanner = async () => {
    setToggling(true);
    try {
      await postJson('/api/scanner/config', { enabled: !(config?.enabled ?? status?.enabled) });
      await readConfig();
      onRefresh();
    } catch {
      // el estado de arriba dice lo que pasó
    } finally {
      setToggling(false);
    }
  };
  const addToSuite = async (sym) => {
    // Con el módulo Monedas (23/11), ahí se elige qué se guarda de ella (su grabación y su historia) antes de agregarla
    if (onAddCoin) {
      onAddCoin(sym);
      return;
    }
    if (!window.confirm(`¿Agregar ${short(sym)} a la suite?\n\nDesde ahí la suite graba su libro, su cinta y Hyperliquid mientras esté abierta: de 3 a 20 MB de libro por día. La nube no la graba.`)) return;
    setAdding(true);
    setAddError(null);
    try {
      const d = await postJson('/api/suite/symbols', { symbol: sym });
      onSymbolsAdded(d.symbols);
    } catch (e) {
      setAddError(e.message);
    } finally {
      setAdding(false);
    }
  };

  const data = scan.lists?.[panelList];
  const rows = data?.rows || [];
  const enabled = config?.enabled ?? status?.enabled;
  const state = !status ? (scan.error ? `Sin respuesta del servidor: ${scan.error}` : 'Leyendo…')
    : status.running ? (status.building ? `Armando: ${status.loaded} de ${status.candidates} monedas` : `Mira ${status.universe} perpetuos · ${status.candidates} candidatas`)
      : !status.enabled ? 'Apagado'
        : status.env_off ? 'Apagado en este servidor (SUITE_SCANNER=0)'
          : status.other_process ? 'Otro proceso mira con esta carpeta de datos' : 'Encendido; empieza en unos segundos';
  const inSuite = new Set(suiteSymbols);
  return (
    <div className="wl2-scan">
      <div className="wl2-scan-status">
        <span className={`ux-dot ux-dot-${status?.running ? 'ok' : 'bad'}`} />
        <span className="ux-ellipsis">{state}</span>
        <span className="ux-grow" />
        <button type="button" className="ux-btn ux-btn-xs" disabled={toggling || !status} onClick={toggleScanner}>{enabled ? 'Apagar' : 'Encender'}</button>
        {onOpenFollow && (
          <button type="button" className="ux-btn ux-btn-xs" onClick={onOpenFollow}
                  title="Qué pasó después de cada hallazgo: el movimiento importante y lo que se estaba encendiendo">Seguimiento<IconExternal size={10} /></button>
        )}
      </div>
      {status && (
        <div className="ux-small ux-muted">
          {status.tickers_at ? `Precios ${ago(status.tickers_at)}` : 'Sin precios todavía'}
          {status.cycle ? ` · medidas de las ${colombiaTime(status.cycle.at)} (${status.cycle.seconds} s)` : ''}
        </div>
      )}
      {(status?.errors || []).slice(-1).map(e => <div key={e.at} className="ux-small ux-down">{e.text}</div>)}

      <div className="wl2-listtabs" role="tablist" aria-label="Listas del scanner">
        {LIST_TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={k === panelList} className={k === panelList ? 'on' : ''} onClick={() => onPanelList(k)}>
            {label}{status?.lists?.[k] != null ? <span className="wl2-count">{status.lists[k]}</span> : null}
          </button>
        ))}
      </div>
      {data?.rule && <div className="wl2-rule-line"><IconInfo size={13} /><span>{data.rule}</span></div>}

      <div className="wl2-scan-table">
        <div className="wl2-scan-row wl2-scan-head">
          <span>Moneda</span><span>24 h</span><span>Por qué</span>
          <span title={`Costo de ida y vuelta en R de un stop de ${config?.stop_atr1h ?? 1} ATR de 1 h, con ${config?.size_usdt?.toLocaleString('en-US') ?? '—'} USDT. *: estimado con el spread`}>R</span>
        </div>
        {rows.length === 0 ? (
          <div className="ux-small ux-muted wl2-scan-empty">{data ? (data.building ? 'Armando las medidas…' : 'Ninguna por ahora.') : 'Leyendo…'}</div>
        ) : rows.map(row => (
          <React.Fragment key={row.symbol}>
            <button type="button" className={`wl2-scan-row ${selected === row.symbol ? 'on' : ''}`}
                    onClick={() => setSelected(s => (s === row.symbol ? null : row.symbol))}
                    title={[...(row.chips || []).map(c => `${c.text}: ${c.title}`), ...(row.flags || []).map(f => `Aviso: ${f.text}`),
                      row.member?.grace ? 'Ya no cumple la regla: sale en una hora si no vuelve' : ''].filter(Boolean).join('\n')}>
              <span className="wl2-scan-sym">
                {pins.includes(row.symbol) && <span className="wl2-star" title="Fijada en la Watchlist">★</span>}
                <b>{short(row.symbol)}</b>
                {row.member?.grace && <span className="ux-faint ux-small"> sale</span>}
              </span>
              <span className={toneOf(row.ret_24h)}>{pct(row.ret_24h)}</span>
              <span className="wl2-chips wl2-chips-row"><Chips row={row} max={2} /></span>
              <span className={costTone(row.cost_r_1h)}>{costText(row)}</span>
            </button>
            {selected === row.symbol && (
              <CoinDetail symbol={selected} data={detail.symbol === selected ? detail.data : null} error={detail.symbol === selected ? detail.error : null}
                          config={config || data?.config} inBot={botCoins === undefined ? undefined : botCoins === null ? null : botCoins.has(selected)}
                          inSuite={inSuite.has(selected)} pinned={pins.includes(selected)} onTogglePin={onTogglePin} onAdd={addToSuite}
                          adding={adding} onOpenChart={onOpenChart} gridTf={gridTf} />
            )}
          </React.Fragment>
        ))}
      </div>
      {addError && <div className="ux-small ux-down">{addError}</div>}
      {sourceText && <div className="ux-small ux-muted">{sourceText}</div>}

      <details className="wl2-fold">
        <summary>Entradas y salidas de hoy · {events.length}</summary>
        <div className="wl2-fold-body">
          {events.length === 0 ? <span className="ux-small ux-muted">Todavía ninguna.</span> : events.map(e => (
            <button type="button" key={`${e.at}-${e.list}-${e.symbol}-${e.type}`} className="wl2-logrow" onClick={() => setSelected(e.symbol)}
                    title={e.gap ? 'Salió por un corte: el scanner no miró en ese tiempo, y esta es la última vez que la vio'
                      : `${e.type === 'entra' ? 'Entró' : 'Salió'} · ${(e.chips || []).join(' · ')}`}>
              <span className="ux-faint">{colombiaTime(e.at)}</span><b>{short(e.symbol)}</b>
              <span className={e.type === 'entra' ? 'ux-up' : 'ux-down'}>{e.type === 'entra' ? 'entra a' : 'sale de'} {LIST_SHORT[e.list] || e.list}{e.gap ? ' · corte' : ''}</span>
            </button>
          ))}
        </div>
      </details>
      <ConfigSection config={config} onSaved={() => { readConfig(); onRefresh(); }} />
      <div className="ux-small ux-muted ux-note">Solo mira: no envía nada al bot ni graba estas monedas. Dice dónde está la actividad y cuánto cuesta operar ahí; no son señales.</div>
    </div>
  );
}
