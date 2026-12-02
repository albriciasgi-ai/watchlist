import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MiniChart from '@app1/components/MiniChart';
import wsManager from '@app1/components/WebSocketManager';
import { getJson, postJson } from './api.js';
import { linesFor } from './botBook.js';
import { TAB, onAnyDrawings, onSymbolsChanged, openScannerTab, symbolsChanged } from './tabs.js';
import { INTERVAL_CODE, SWING, attachSwing, feedSwing, frameName, onSwingChanged, swingOf } from './swingServer.js';
import ScannerPanel, { GRID_COUNTS, GRID_LISTS, LIST_SHORT, costClass } from './ScannerPanel.jsx';
import SuiteShell from './SuiteShell.jsx';
import WatchMap from './WatchMap.jsx';
import WatchSide, { PinnedCoin, PinnedStock, SIDE_TABS, StockDetectorsTab, StockSide } from './WatchSide.jsx';
import StockScannerPanel, { STOCK_LISTS } from './StockScannerPanel.jsx';
import { IconDown, IconPlus } from './uxIcons.jsx';

/**
 * Watchlist (paso 5, parte C, 13/11/2026; rehecha el 29/11 con la barra común de la suite, pedido del usuario: el mismo
 * menú que el Bot, un panel lateral más amable y una vista más armoniosa).
 * - Arriba, la barra común (módulos, cuenta, P&L, salud y pausa) y, debajo, las dos vistas y sus controles: «Monedas»
 *   (las tuyas y una lista del scanner), y los de cada vista.
 * - Mapa (de fábrica, 29/11): un cuadro por moneda, con el color del cambio de 24 h y la línea de sus 24 h (WatchMap.jsx).
 *   Un clic la abre en el gráfico de otra pestaña, siempre la misma (29/11, pedido del usuario), y el panel la muestra
 *   arriba.
 * - Gráficos: la cuadrícula de antes, cada moneda con el gráfico de App 1 en vivo. Marco y días comunes, de 1 a 5
 *   columnas, el orden se cambia arrastrando el nombre, y cada gráfico se arrastra y se acerca, solo para mirar
 *   (viewOnly de MiniChart). Un clic en el nombre abre la moneda en el gráfico principal, en el marco de la cuadrícula.
 *   Se arma la primera vez que se abre y después queda armada: ningún gráfico se pausa. Los que se ven se dibujan a lo
 *   sumo cada 0.5 s y los que no, cada 30 s (liveRedrawMs). Indicadores livianos, los mismos para todas las monedas.
 * - El panel (WatchSide.jsx), en tres pestañas: Mercado, Scanner (ScannerPanel.jsx) y Detectores (Swing, sabios y SMC,
 *   DX y reglas en vivo del servidor). Nada de esto envía órdenes.
 * - Scanner (22/11, docs/PLAN_SCANNER.md): las monedas de una lista suya entran a la Watchlist con «Monedas». No se graban:
 *   solo velas de Bybit, hasta «Agregar a la suite». Una moneda del scanner se abre en otra pestaña (23/11), para no
 *   cambiar el análisis del gráfico principal: la que ya abrió el scanner o la primera libre de la 2 a la 5 (tabChoice.js).
 * - Acciones (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 2): «Cripto · Acciones». Con acciones, el núcleo o todas las
 *   del registro, en diferido (17.5 minutos atrás): el mapa con el cambio contra el cierre anterior y la línea de la
 *   sesión, y la cuadrícula con sus gráficos (stockStream.js). Una acción se abre en el gráfico principal. Sin scanner,
 *   detectores ni Swing todavía (fases 4 y 6).
 */

// 1D, 1W y 1M (16/11): la semana empieza el lunes y el mes el día 1; el mes no tiene Swing
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D', '1W', '1M'];
const WS_CODE = { ...INTERVAL_CODE, '1M': 'M' };
const TF_MS = { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000, '1D': 86400000,
  '1W': 604800000, '1M': 2592000000 };
// Días que carga cada gráfico (el principal carga más): en casi todos los marcos es un solo pedido a Bybit por moneda
const DAY_OPTIONS = { '1m': [1, 2, 3], '5m': [1, 3, 5, 10], '15m': [2, 5, 10, 30], '1h': [7, 14, 30, 60, 120], '4h': [30, 60, 120, 365],
  '1D': [90, 180, 365, 1000], '1W': [365, 730, 1825, 2600], '1M': [1095, 2600, 3000] };
const DEFAULT_DAYS = { '1m': 1, '5m': 3, '15m': 5, '1h': 14, '4h': 60, '1D': 180, '1W': 730, '1M': 3000 };
// Indicadores livianos: se calculan en la página o los da el servidor sin pedir más a Bybit
const LIGHT = [
  ['Swing Detector', 'Swing (del servidor)'], ['Volume Delta', 'Delta de volumen'], ['CVD', 'CVD'], ['FVG', 'FVG'], ['EMA', 'EMA'],
  ['S&R v2', 'S&R v2'], ['Volume Profile', 'Perfil de volumen'], ['Volumen de Respuesta', 'Volumen de Respuesta'], ['Lector VPA', 'Lector VPA'],
  ['Estructura SMC', 'Estructura SMC'], ['Alligator', 'Alligator'], ['Fractales', 'Fractales'], ['Tres sabios', 'Tres sabios'],
  ['Zonas de Williams', 'Zonas de Williams'], ['AO', 'AO (Williams)'],
];
const LIGHT_NAMES = new Set(LIGHT.map(([name]) => name));
const ALL_OFF = Object.fromEntries([
  'Volume Delta', 'Volume Profile', 'CVD', 'Open Interest', 'OI-Volume Confluence', 'Order Flow', 'FVG', 'EMA', 'VP Periodic',
  'Volumen de Respuesta', 'Lector VPA', 'Liquidaciones', 'Elementos OF', 'VWAP', 'Range Detection', 'Rejection Patterns',
  'Double Top/Bottom', 'Support & Resistance', 'S&R v2', 'Swing Detector', 'Estructura SMC', 'Alligator', 'Fractales', 'Tres sabios',
  'Zonas de Williams', 'AO', 'AC', 'Gator', 'MFI',
].map(name => [name, false]));
const DEFAULT_ON = { 'Swing Detector': true };
const VP_CONFIG = { mode: 'dynamic', rowCount: 100, valueAreaPercent: 70, hideWhenFixedRanges: false, showPOC: true, showVAH: true, showVAL: true };
const CELL_HEIGHT = { 1: 460, 2: 340, 3: 280, 4: 240, 5: 210 };
const VISIBLE_MS = 500;   // a la vista: a lo sumo un dibujo por precio cada medio segundo
const HIDDEN_MS = 30000;  // fuera de la vista: uno cada 30 s, con las velas al día
const MOUNT_GAP_MS = 400; // un gráfico nuevo cada 0.4 s
const SWING_VISUAL = { arrowSize: 8, arrowOffset: 6 };
const SETTINGS_KEY = `suite_watchlist_${TAB}`;
const VIEWS = [['mapa', 'Mapa'], ['graficos', 'Gráficos']];
const SIDE_IDS = SIDE_TABS.map(([id]) => id);
const noop = () => {};
const none = () => [];

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

const clampDays = (tf, days) => (DAY_OPTIONS[tf].includes(days) ? days : DEFAULT_DAYS[tf]);

function priceText(p) {
  if (!Number.isFinite(p)) return '—';
  if (p >= 1000) return p.toFixed(1);
  if (p >= 10) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  return p.toPrecision(4);
}

/** El porqué del scanner en la cabecera de una celda: su primer motivo, el costo en R y si tiene avisos */
function ScanHead({ row }) {
  const first = (row.chips || []).find(c => !/ R\*?$/.test(c.text));
  const flags = row.flags || [];
  return (
    <>
      {first && <span className="wl-chip" title={first.title}>{first.text}</span>}
      {row.cost_r_1h != null && (
        <span className={`wl-chip ${costClass(row.cost_r_1h)}`} title="Costo de ida y vuelta en R de un stop de 1 ATR de 1 h (*: estimado con el spread)">
          {row.cost_r_1h.toFixed(2)}{row.cost_estimated ? '*' : ''} R
        </span>
      )}
      {flags.length > 0 && <span className="wl-chip warn" title={flags.map(f => f.text).join('\n')}>!</span>}
    </>
  );
}

const scanTitle = (row, where) => [
  `Del scanner. ${where}.`,
  ...(row?.chips || []).map(c => `${c.text}: ${c.title}`),
  ...(row?.flags || []).map(f => `Aviso: ${f.text}`),
].join('\n');

/** Nombre, precio y cambio de 24 h de una moneda, con los precios del WebSocket que ya usa su gráfico (uno por segundo) */
function CellHead({ symbol, tf, note, scanRow = null, draggable = true, inTab = false, onOpen, onDragStart, onDragEnd }) {
  const [tick, setTick] = useState({ price: null, pct: null });
  useEffect(() => {
    const merged = {};
    let last = 0;
    let timer = null;
    const flush = () => {
      timer = null;
      last = Date.now();
      setTick({ price: merged.price ?? null, pct: merged.pct ?? null });
    };
    const onMessage = (data) => {
      if (!data?.topic?.startsWith('tickers.')) return;
      const d = data.data || {};
      if (d.lastPrice !== undefined) merged.price = parseFloat(d.lastPrice);
      if (d.price24hPcnt !== undefined) merged.pct = parseFloat(d.price24hPcnt) * 100;
      if (!timer) timer = setTimeout(flush, Math.max(0, last + 1000 - Date.now()));
    };
    const code = WS_CODE[tf];
    wsManager.subscribe(symbol, onMessage, code);
    return () => {
      if (timer) clearTimeout(timer);
      wsManager.unsubscribe(symbol, onMessage, code);
    };
  }, [symbol, tf]);
  const pct = tick.pct;
  const where = inTab ? 'Un clic la abre en otra pestaña' : 'Un clic la abre en el gráfico principal';
  return (
    <div className="wl-head" draggable={draggable} onClick={onOpen} onDragStart={draggable ? onDragStart : undefined}
         onDragEnd={draggable ? onDragEnd : undefined}
         title={scanRow ? scanTitle(scanRow, where) : draggable ? `${where}; arrástrala para cambiar el orden` : where}>
      <span className="wl-sym">{symbol.replace(/USDT$/, '')}</span>
      <span>{priceText(tick.price)}</span>
      {Number.isFinite(pct) && <span className={pct >= 0 ? 'pos' : 'neg'}>{pct >= 0 ? '+' : ''}{pct.toFixed(2)}%</span>}
      <span className="suite-spacer" />
      {scanRow && <ScanHead row={scanRow} />}
      {note && <span className="wl-note" title={note.title}>{note.text}</span>}
    </div>
  );
}

/** El gráfico de una moneda: solo se vuelve a dibujar en React si cambia lo suyo (los demás estados de la vista no lo tocan) */
const GridChart = React.memo(function GridChart({ symbol, tf, days, states, redrawMs, chartRef, getPositionLines }) {
  return (
    <div className="backtesting-main" style={{ height: '100%' }}>
      <div className="timeframes-container" style={{ height: '100%' }}>
        <div className="timeframe-panel" style={{ display: 'block', height: '100%' }}>
          <MiniChart
            ref={chartRef}
            symbol={symbol}
            interval={tf}
            days={days}
            isActive={false}
            indicatorStates={states}
            backtestingMode={false}
            vpConfig={VP_CONFIG}
            vpFixedRange={null}
            oiMode="histogram"
            rejectionPatternConfig={null}
            currentTool="select"
            onToolChange={noop}
            getTradeBoundaries={none}
            getPositionLines={getPositionLines}
            chosenStyle="numbers"
            liveRedrawMs={redrawMs}
            viewOnly
            onRequestPause={noop}
            onRequestTimeChange={noop}
            onDrawingsChange={noop}
          />
        </div>
      </div>
    </div>
  );
});

/** Un menú de la franja de arriba: se abre con su botón y se cierra con un clic afuera */
function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); };
  }, [open]);
  return { open, setOpen, ref };
}

/**
 * «Monedas»: qué entra a la Watchlist (las dos vistas). Tus monedas, una lista del scanner (las primeras N) o las dos, y
 * las fijadas, que se ven siempre. Reemplaza al botón «Scanner · lista» y a «La cuadrícula» del panel del scanner.
 */
function CoinsMenu({ source, onSource, scanList, onScanList, scanCount, onScanCount, pins, onUnpin, suiteCount, listCounts }) {
  const menu = useMenu();
  const mine = source !== 'scanner';
  const list = source === 'mias' ? null : scanList;
  const setMine = (on) => {
    if (on) onSource(list ? 'ambas' : 'mias');
    else if (list) onSource('scanner');
  };
  const setList = (k) => {
    if (!k) { onSource('mias'); return; }
    onScanList(k);
    onSource(mine ? 'ambas' : 'scanner');
  };
  const label = [mine ? 'Mis monedas' : null, list ? `${mine ? '' : 'Solo '}${LIST_SHORT[list]}` : null].filter(Boolean).join(' + ');
  return (
    <div className="ux-anchor" ref={menu.ref}>
      <button type="button" className="wl2-pick" aria-expanded={menu.open} onClick={() => menu.setOpen(v => !v)}
              title="Qué monedas se ven en la Watchlist">
        <span className="ux-muted">Monedas</span><b>{label}</b>{pins.length ? <span className="ux-muted">+{pins.length} fijada{pins.length > 1 ? 's' : ''}</span> : null}<IconDown size={12} />
      </button>
      {menu.open && (
        <div className="ux-menu wl2-menu" role="menu">
          <label className="wl2-menu-row">
            <input type="checkbox" checked={mine} disabled={!list} onChange={(e) => setMine(e.target.checked)} />
            <span className="wl2-odot" style={{ background: 'var(--ux-accent)' }} />Mis monedas<span className="ux-grow" /><span className="ux-faint">{suiteCount}</span>
          </label>
          <div className="ux-menu-sep" />
          <span className="ux-label wl2-menu-label">Del scanner</span>
          <label className="wl2-menu-row">
            <input type="radio" name={`wl-list-${TAB}`} checked={!list} onChange={() => setList(null)} />Ninguna
          </label>
          {GRID_LISTS.map(([k, name]) => (
            <label key={k} className="wl2-menu-row">
              <input type="radio" name={`wl-list-${TAB}`} checked={list === k} onChange={() => setList(k)} />
              <span className="wl2-odot" style={{ background: 'var(--ux-zone)' }} />{k === 'tendencia' ? 'Tendencia con fuerza' : name}
              <span className="ux-grow" /><span className="ux-faint">{listCounts?.[k] ?? '—'}</span>
            </label>
          ))}
          <label className="wl2-menu-row ux-muted">
            Las primeras
            <select className="ux-input ux-select-sm" value={scanCount} disabled={!list} onChange={(e) => onScanCount(Number(e.target.value))}>
              {GRID_COUNTS.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            de la lista
          </label>
          {pins.length > 0 && (
            <>
              <div className="ux-menu-sep" />
              <span className="ux-label wl2-menu-label">Fijadas: se ven siempre</span>
              <div className="wl2-pins">
                {pins.map(s => (
                  <span key={s} className="ux-chip-box">{s.replace(/USDT$/, '')}
                    <button type="button" className="ux-chip-x" onClick={() => onUnpin(s)} aria-label={`Soltar ${s}`} title="Soltar">×</button>
                  </span>
                ))}
              </div>
            </>
          )}
          <div className="ux-small ux-muted wl2-menu-note">Las del scanner no se graban: solo velas de Bybit, hasta «Agregar a la suite».</div>
        </div>
      )}
    </div>
  );
}

/** Los indicadores livianos de la vista Gráficos, los mismos para todas las monedas */
function IndicatorsMenu({ indicators, onChange, skip = [] }) {
  const menu = useMenu();
  const count = Object.entries(indicators).filter(([name, on]) => on && !skip.includes(name)).length;
  return (
    <div className="ux-anchor" ref={menu.ref}>
      <button type="button" className="wl2-pick" aria-expanded={menu.open} onClick={() => menu.setOpen(v => !v)}>
        Indicadores<span className="wl2-count">{count}</span><IconDown size={12} />
      </button>
      {menu.open && (
        <div className="ux-menu wl2-menu wl2-menu-ind" role="menu">
          {LIGHT.filter(([name]) => !skip.includes(name)).map(([name, label]) => (
            <label key={name} className="wl2-menu-row">
              <input type="checkbox" checked={!!indicators[name]} onChange={(e) => onChange({ ...indicators, [name]: e.target.checked })} />{label}
            </label>
          ))}
          <div className="ux-small ux-muted wl2-menu-note">
            Valen para todas las monedas. Los pesados (Order Flow, Elementos OF, VWAP, Interés abierto y patrones) quedan en el gráfico principal: con todas las monedas a la vez pedirían demasiado a Bybit.
          </div>
        </div>
      )}
    </div>
  );
}

/** «+ Moneda»: agrega una moneda de Bybit a la suite (el servidor la comprueba) sin salir de la Watchlist */
function AddCoin({ onAdded }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const close = () => { setAdding(false); setError(''); setValue(''); };
  const add = async () => {
    const s = value.trim().toUpperCase();
    if (!s) return;
    setError('');
    try {
      const d = await postJson('/api/suite/symbols', { symbol: s });
      onAdded(d.symbols);
      close();
    } catch (e) {
      setError(e.message);
    }
  };
  if (!adding) {
    return (
      <button type="button" className="ux-btn ux-btn-sm" onClick={() => setAdding(true)} title="Agregar una moneda de Bybit a la suite">
        <IconPlus size={12} />Moneda
      </button>
    );
  }
  return (
    <span className="wl2-add">
      <input autoFocus className="ux-input ux-input-sm" value={value} placeholder="Ej: LINKUSDT" aria-label="Moneda nueva"
             onChange={(e) => setValue(e.target.value.toUpperCase())}
             onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') close(); }} />
      <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" onClick={add}>Agregar</button>
      <button type="button" className="ux-btn ux-btn-sm ux-btn-ghost" onClick={close} aria-label="Cancelar">×</button>
      {error && <span className="ux-small ux-down wl2-add-error" title={error}>{error}</span>}
    </span>
  );
}

const MiniSeg = ({ items, value, onChange, label }) => (
  <div className="ux-segmented ux-segmented-sm" role="group" aria-label={label}>
    {items.map(([id, text, title]) => (
      <button key={id} type="button" className={value === id ? 'on' : ''} onClick={() => onChange(id)} title={title}>{text}</button>
    ))}
  </div>
);

export default function WatchlistView({ active = true, onOpenChart, onOpenTheme, onModule = null, onOpenCoins = null, onOpenFollow = null }) {
  const saved = useMemo(loadSettings, []);
  const [symbols, setSymbols] = useState([]);
  const [tf, setTf] = useState(TIMEFRAMES.includes(saved.tf) ? saved.tf : '15m');
  const [daysByTf, setDaysByTf] = useState({ ...DEFAULT_DAYS, ...(saved.daysByTf || {}) });
  const [columns, setColumns] = useState([1, 2, 3, 4, 5].includes(saved.columns) ? saved.columns : 4);
  const [order, setOrder] = useState(Array.isArray(saved.order) ? saved.order : []);
  const [indicators, setIndicators] = useState(() => {
    const own = Object.fromEntries(Object.entries(saved.indicators || {}).filter(([name]) => LIGHT_NAMES.has(name)));
    return { ...DEFAULT_ON, ...own };
  });
  // La vista (29/11): el mapa de fábrica, o la cuadrícula de gráficos
  const [view, setView] = useState(VIEWS.some(([id]) => id === saved.view) ? saved.view : 'mapa');
  const [gridOn, setGridOn] = useState(saved.view === 'graficos');   // la cuadrícula se arma la primera vez que se abre
  const [mapLine, setMapLine] = useState(saved.mapLine === 'comun' ? 'comun' : 'propia');
  const [mapOrder, setMapOrder] = useState(saved.mapOrder === 'tuyo' ? 'tuyo' : 'cambio');
  // El panel (29/11): abierto o no, y su pestaña. Lo guardado antes decía cuál de los dos paneles se veía
  const [panelOpen, setPanelOpen] = useState(() => ('panelOpen' in saved ? !!saved.panelOpen
    : 'panel' in saved ? saved.panel != null : saved.showPanel !== false));
  const [sideTab, setSideTab] = useState(() => (SIDE_IDS.includes(saved.sideTab) ? saved.sideTab
    : saved.panel === 'scanner' ? 'scanner' : saved.panel === 'swing' ? 'detectores' : 'mercado'));
  // Cripto o acciones (30/11/2026, fase 2): las acciones van en diferido; el núcleo (con order flow) o todas
  const [wlMarket, setWlMarket] = useState(saved.market === 'acciones' ? 'acciones' : 'cripto');
  const [stockSet, setStockSet] = useState(['todas', 'scanner'].includes(saved.stockSet) ? saved.stockSet : 'nucleo');
  // El scanner de acciones (01/12, fase 4): qué lista va a la Watchlist, la del panel y su pestaña
  const [stockScanList, setStockScanList] = useState(['enjuego', 'hueco', 'tendencia'].includes(saved.stockScanList) ? saved.stockScanList : 'enjuego');
  const [stockSideTab, setStockSideTab] = useState(['scanner', 'detectores'].includes(saved.stockSideTab) ? saved.stockSideTab : 'acciones');
  // Los detectores de las acciones (fase 6): el Swing, los sabios y SMC y las reglas en vivo, con sus rutas de /api/stocks
  const [sSwing, setSSwing] = useState({ status: null, log: [], error: null, saving: false });
  const [sWsmc, setSWsmc] = useState({ status: null, log: [], error: null, saving: false });
  const [sRules, setSRules] = useState({ status: null, report: null, log: [], error: null, saving: false });
  const [stockPanelList, setStockPanelList] = useState('enjuego');
  const [stockScan, setStockScan] = useState({ status: null, lists: {}, error: null });
  const [stockList, setStockList] = useState(null);   // { nucleo, velas }: el registro de acciones del servidor
  const stocksOn = wlMarket === 'acciones';
  const stocksRef = useRef(stocksOn);
  stocksRef.current = stocksOn;
  // Scanner (22/11): de dónde salen las monedas, qué lista, cuántas y las fijadas
  const [source, setSource] = useState(['mias', 'scanner', 'ambas'].includes(saved.source) ? saved.source : 'mias');
  const [scanList, setScanList] = useState(GRID_LISTS.some(([k]) => k === saved.scanList) ? saved.scanList : 'enjuego');
  const [scanCount, setScanCount] = useState(GRID_COUNTS.includes(saved.scanCount) ? saved.scanCount : 12);
  const [pins, setPins] = useState(Array.isArray(saved.pins) ? saved.pins.filter(s => typeof s === 'string' && /^[A-Z0-9]{1,24}USDT$/.test(s)) : []);
  const [panelList, setPanelList] = useState('enjuego');
  const [scan, setScan] = useState({ status: null, lists: {}, error: null });
  const [selected, setSelected] = useState(null);   // la moneda elegida en el mapa
  const [mapData, setMapData] = useState({});
  const [mountedSet, setMountedSet] = useState(() => new Set());
  const [visible, setVisible] = useState(() => new Set());
  const [dragging, setDragging] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [swing, setSwing] = useState({ status: null, log: [], error: null, saving: false });
  const [wsmc, setWsmc] = useState({ status: null, log: [], error: null, saving: false });
  const [dxState, setDx] = useState({ status: null, report: null, log: [], error: null, saving: false });
  const [ruleState, setRules] = useState({ status: null, report: null, log: [], error: null, saving: false });
  const days = clampDays(tf, daysByTf[tf]);
  const showGrid = view === 'graficos';
  const detectorsOn = active && !stocksOn && panelOpen && sideTab === 'detectores';

  const wrapRef = useRef(null);
  const chartRefs = useRef({});
  const refSetters = useRef({});
  const positionGetters = useRef({});
  const cellEls = useRef({});
  const observerRef = useRef(null);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const indicatorsRef = useRef(indicators);
  indicatorsRef.current = indicators;
  const feedsRef = useRef({});              // moneda -> estado del Swing de su gráfico (swingServer.js)
  const swingVersion = useRef({ all: 0 });  // sube con un cambio que mueve señales: de todas o de una moneda

  const chooseView = (id) => {
    if (id === 'graficos') setGridOn(true);
    setView(id);
  };

  // Monedas de la suite: las agregadas aquí, en el gráfico principal o en otra pestaña aparecen al instante
  useEffect(() => {
    let alive = true;
    const read = () => getJson('/api/suite/symbols').then(d => alive && setSymbols(d.symbols || [])).catch(() => {});
    read();
    const timer = setInterval(read, 60000);
    const stop = onSymbolsChanged(list => alive && setSymbols(list));
    return () => { alive = false; clearInterval(timer); stop(); };
  }, []);
  const symbolsAdded = (list) => { setSymbols(list); symbolsChanged(list); };
  useEffect(() => {
    if (!stocksOn || stockList) return undefined;
    let alive = true;
    getJson('/api/stocks/registry').then(d => alive && setStockList({ nucleo: d.nucleo || [], velas: d.velas || [] }))
      .catch(() => {});
    return () => { alive = false; };
  }, [stocksOn, stockList]);

  // El scanner de acciones: estado y listas cada 30 s mientras se usan (la de la Watchlist y la del panel)
  const stockScanOn = active && stocksOn && ((panelOpen && stockSideTab === 'scanner') || stockSet === 'scanner');
  const readStockScan = useCallback(async () => {
    const names = [...new Set([...(stockSet === 'scanner' ? [stockScanList] : []), ...(panelOpen && stockSideTab === 'scanner' ? [stockPanelList] : [])])];
    try {
      const [status, ...lists] = await Promise.all([
        getJson('/api/stocks/scanner/status'), ...names.map(n => getJson(`/api/stocks/scanner/list?lista=${n}&limit=50`))]);
      setStockScan(s => ({ status, error: null, lists: { ...s.lists, ...Object.fromEntries(names.map((n, i) => [n, lists[i]])) } }));
    } catch (e) {
      setStockScan(s => ({ ...s, error: e.message }));
    }
  }, [stockSet, stockScanList, panelOpen, stockSideTab, stockPanelList]);
  useEffect(() => {
    if (!stockScanOn) return undefined;
    readStockScan();
    const timer = setInterval(readStockScan, 30000);
    return () => clearInterval(timer);
  }, [stockScanOn, readStockScan]);
  const stockScanKey = (stockScan.lists[stockScanList]?.rows || []).slice(0, 20).map(r => r.symbol).join(',');

  const ordered = useMemo(
    () => [...order.filter(s => symbols.includes(s)), ...symbols.filter(s => !order.includes(s))],
    [order, symbols],
  );

  // Scanner: estado y listas cada 30 s mientras se usan: la de la Watchlist, y la del panel en Mercado o Scanner
  const panelScan = panelOpen && (sideTab === 'scanner' || sideTab === 'mercado');
  const scanOn = active && !stocksOn && (panelScan || source !== 'mias');
  const readScan = useCallback(async () => {
    const names = [...new Set([...(source !== 'mias' ? [scanList] : []), ...(panelScan ? [panelList] : [])])];
    try {
      const [status, ...lists] = await Promise.all([
        getJson('/api/scanner/status'), ...names.map(n => getJson(`/api/scanner/list?lista=${n}&limit=50`))]);
      setScan(s => ({ status, error: null, lists: { ...s.lists, ...Object.fromEntries(names.map((n, i) => [n, lists[i]])) } }));
    } catch (e) {
      setScan(s => ({ ...s, error: e.message }));
    }
  }, [source, scanList, panelScan, panelList]);
  useEffect(() => {
    if (!scanOn) return undefined;
    readScan();
    const timer = setInterval(readScan, 30000);
    return () => clearInterval(timer);
  }, [scanOn, readScan]);
  // Las primeras de la lista. Las que ya se ven conservan su lugar: una moneda nueva entra al final, así la cuadrícula
  // no se reordena en cada vuelta del scanner
  const scanRows = scan.lists[scanList]?.rows;
  const scanTopKey = (scanRows || []).slice(0, scanCount).map(r => r.symbol).join(',');
  const stableRef = useRef([]);
  const scanShown = useMemo(() => {
    const top = scanTopKey ? scanTopKey.split(',') : [];
    const kept = stableRef.current.filter(s => top.includes(s));
    const next = [...kept, ...top.filter(s => !kept.includes(s))];
    stableRef.current = next;
    return next;
  }, [scanTopKey]);
  // Lo que se ve: las tuyas, la lista del scanner y las fijadas (desde el 29/11 las fijadas se ven siempre)
  const gridSymbols = useMemo(() => {
    if (stocksOn && stockSet === 'scanner') return stockScanKey ? stockScanKey.split(',') : [];
    if (stocksOn) return stockList ? (stockSet === 'todas' ? [...stockList.nucleo, ...stockList.velas] : stockList.nucleo) : [];
    const extra = [...pins, ...(source === 'mias' ? [] : scanShown)].filter((s, i, all) => all.indexOf(s) === i);
    return source === 'scanner' ? extra : [...ordered, ...extra.filter(s => !ordered.includes(s))];
  }, [stocksOn, stockList, stockSet, stockScanKey, source, ordered, pins, scanShown]);
  const gridRef = useRef(gridSymbols);
  gridRef.current = gridSymbols;
  // El porqué de cada moneda: de la lista de la Watchlist, o de otra lista leída
  const scanRowOf = useMemo(() => {
    const out = {};
    Object.entries(scan.lists).forEach(([name, data]) => {
      if (name !== scanList) (data?.rows || []).forEach(r => { if (!out[r.symbol]) out[r.symbol] = { ...r, listName: LIST_SHORT[name] }; });
    });
    (scanRows || []).forEach(r => { out[r.symbol] = { ...r, listName: LIST_SHORT[scanList] }; });
    return out;
  }, [scan.lists, scanList, scanRows]);
  const togglePin = (sym) => setPins(p => (p.includes(sym) ? p.filter(s => s !== sym) : [...p, sym]));
  // Una moneda del scanner (23/11) se abre en otra pestaña: el análisis del gráfico principal no se toca. Con la
  // Watchlist en «Las dos», las de la suite siguen abriéndose en el gráfico principal
  const fromScanner = (sym) => !stocksOn && (source === 'scanner' || !symbols.includes(sym));
  const [scanNote, setScanNote] = useState('');
  const openScanCoin = (sym, frame) => {
    setScanNote(openScannerTab(sym, frame) ? '' : 'Las pestañas 2 a 5 están abiertas: cierra una para abrir la moneda en otra pestaña');
  };
  const openCoin = (sym, frame = tf) => (fromScanner(sym) ? openScanCoin(sym, frame) : onOpenChart(sym, frame));
  // Un clic en el mapa (29/11, pedido del usuario): la moneda, sea de la suite o del scanner, se abre en el gráfico de
  // otra pestaña, siempre la misma (la de las monedas de la Watchlist), y el panel la muestra arriba
  const openMapCoin = (sym) => {
    setSelected(sym);
    setScanNote(openScannerTab(sym, tf) ? '' : 'Las pestañas 2 a 5 están abiertas: cierra una para abrir la moneda en otra pestaña');
  };
  useEffect(() => {
    if (!scanNote) return undefined;
    const timer = setTimeout(() => setScanNote(''), 6000);
    return () => clearTimeout(timer);
  }, [scanNote]);
  // La elegida que ya no está en la Watchlist deja de estarlo
  useEffect(() => {
    if (selected && !gridSymbols.includes(selected)) setSelected(null);
  }, [selected, gridSymbols]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        tf, daysByTf, columns, order: ordered, indicators, view, mapLine, mapOrder, panelOpen, sideTab, source, scanList, scanCount, pins,
        market: wlMarket, stockSet, stockScanList, stockSideTab,
      }));
    } catch {
      // Sin almacenamiento la vista dura hasta cerrar la página
    }
  }, [tf, daysByTf, columns, ordered, indicators, view, mapLine, mapOrder, panelOpen, sideTab, source, scanList, scanCount, pins, wlMarket, stockSet, stockScanList, stockSideTab]);

  // Los gráficos se arman de a uno, en el orden de la cuadrícula. Un cambio de marco o de días los arma de nuevo
  useEffect(() => {
    setMountedSet(new Set());
    feedsRef.current = {};
  }, [tf, days]);
  useEffect(() => {
    if (!gridOn) return undefined;
    const next = gridSymbols.find(s => !mountedSet.has(s));
    if (!next) return undefined;
    const timer = setTimeout(() => setMountedSet(prev => new Set(prev).add(next)), mountedSet.size === 0 ? 0 : MOUNT_GAP_MS);
    return () => clearTimeout(timer);
  }, [gridOn, gridSymbols, mountedSet]);

  // Qué celdas se ven: las que no, se dibujan cada 30 s. Con el módulo oculto, o en el mapa, ninguna se ve
  useEffect(() => {
    if (!gridOn) return undefined;
    const io = new IntersectionObserver((entries) => {
      setVisible(prev => {
        const next = new Set(prev);
        entries.forEach(e => {
          const sym = e.target.dataset.symbol;
          if (e.isIntersecting) next.add(sym);
          else next.delete(sym);
        });
        return next;
      });
    }, { root: wrapRef.current, threshold: 0 });
    observerRef.current = io;
    Object.values(cellEls.current).forEach(el => el && io.observe(el));
    return () => io.disconnect();
  }, [gridOn]);
  const cellRef = useCallback((sym) => {
    if (!refSetters.current[`cell:${sym}`]) {
      refSetters.current[`cell:${sym}`] = (el) => {
        const old = cellEls.current[sym];
        if (old && old !== el) observerRef.current?.unobserve(old);
        cellEls.current[sym] = el;
        if (el) observerRef.current?.observe(el);
      };
    }
    return refSetters.current[`cell:${sym}`];
  }, []);
  const chartRef = useCallback((sym) => {
    if (!refSetters.current[`chart:${sym}`]) {
      refSetters.current[`chart:${sym}`] = (el) => {
        if (el) chartRefs.current[sym] = el;
        else delete chartRefs.current[sym];
      };
    }
    return refSetters.current[`chart:${sym}`];
  }, []);
  const positionsOf = useCallback((sym) => {
    if (!positionGetters.current[sym]) positionGetters.current[sym] = () => linesFor(sym);
    return positionGetters.current[sym];
  }, []);

  // Al volver a la cuadrícula, lo que se ve se dibuja con su tamaño real
  useEffect(() => {
    if (!active || !showGrid) return undefined;
    const timer = setTimeout(() => {
      visibleRef.current.forEach(sym => chartRefs.current[sym]?.forceRedraw?.());
    }, 60);
    return () => clearTimeout(timer);
  }, [active, showGrid, columns, panelOpen]);

  // Los dibujos que cambian en el gráfico principal o en otra pestaña llegan a la celda de su moneda (aquí no se editan)
  useEffect(() => onAnyDrawings((sym, shapes) => chartRefs.current[sym]?.loadDrawings?.(shapes, true)), []);

  // Swing del servidor en cada gráfico: al cerrar una vela del marco y cuando cambian reglas o dibujos de la moneda
  useEffect(() => onSwingChanged((sym) => {
    if (sym) swingVersion.current[sym] = (swingVersion.current[sym] || 0) + 1;
    else swingVersion.current.all += 1;
  }), []);
  useEffect(() => {
    if (!gridOn) return undefined;
    let alive = true;
    let busy = false;
    const round = async () => {
      if (busy) return;
      busy = true;
      try {
        const list = gridRef.current.filter(sym => chartRefs.current[sym]);
        list.forEach(sym => {
          const st = feedsRef.current[sym] || (feedsRef.current[sym] = {});
          attachSwing(st, swingOf(chartRefs.current[sym].getIndicatorManager?.()), SWING_VISUAL);
        });
        if (!indicatorsRef.current[SWING] || stocksRef.current) return;   // el Swing del servidor no vigila acciones
        for (let i = 0; i < list.length && alive; i += 4) {
          await Promise.all(list.slice(i, i + 4).map(async (sym) => {
            const version = `${swingVersion.current.all}:${swingVersion.current[sym] || 0}`;
            const drew = await feedSwing(feedsRef.current[sym], {
              symbol: sym, tf, tfMs: TF_MS[tf], days, version, visual: SWING_VISUAL, isAlive: () => alive,
            });
            // Lo que no se ve muestra las flechas nuevas en su próximo dibujo (cada 30 s)
            if (drew && visibleRef.current.has(sym)) chartRefs.current[sym]?.forceRedraw?.();
          }));
        }
      } finally {
        busy = false;
      }
    };
    round();
    const timer = setInterval(round, 2000);
    return () => { alive = false; clearInterval(timer); };
  }, [gridOn, tf, days]);

  // Swing del servidor: estado y últimas señales cada 30 s mientras se ve el módulo (la cuadrícula dice qué vigila)
  const readSwing = useCallback(async () => {
    try {
      const [status, log] = await Promise.all([getJson('/api/swing/status'), getJson('/api/swing/log?limit=40')]);
      setSwing(s => ({ ...s, status, log: log.signals || [], error: null }));
    } catch (e) {
      setSwing(s => ({ ...s, error: e.message }));
    }
  }, []);
  useEffect(() => {
    if (!active) return undefined;
    readSwing();
    const timer = setInterval(readSwing, 30000);
    return () => clearInterval(timer);
  }, [active, readSwing]);
  // Los sabios y la estructura SMC, DX y las reglas en vivo: mientras se ve la pestaña Detectores
  const readWsmc = useCallback(async () => {
    try {
      const [status, log] = await Promise.all([getJson('/api/wsmc/status'), getJson('/api/wsmc/log?limit=30')]);
      setWsmc(s => ({ ...s, status, log: log.signals || [], error: null }));
    } catch (e) {
      setWsmc(s => ({ ...s, error: e.message }));
    }
  }, []);
  const readDx = useCallback(async () => {
    try {
      const [status, report, log] = await Promise.all([getJson('/api/dx/status'), getJson('/api/dx/report'), getJson('/api/dx/log?limit=400')]);
      // Las armadas, vencidas y llenadas con otra posición abierta son muchas más (unas 40 órdenes esperan por moneda):
      // la lista muestra las entradas, las salidas y las revisiones
      const trades = (log.events || []).filter(e => e.type === 'entrada' || e.type === 'salida' || e.type === 'revision' || e.type === 'anulada').slice(0, 20);
      setDx(s => ({ ...s, status, report, log: trades, error: null }));
    } catch (e) {
      setDx(s => ({ ...s, error: e.message }));
    }
  }, []);
  const readRules = useCallback(async () => {
    try {
      const [status, report, log] = await Promise.all([getJson('/api/rules/status'), getJson('/api/rules/report'), getJson('/api/rules/log?limit=600')]);
      const trades = (log.events || []).filter(e => e.type === 'entrada' || e.type === 'salida' || e.type === 'revision').slice(0, 25);
      setRules(s => ({ ...s, status, report, log: trades, error: null }));
    } catch (e) {
      setRules(s => ({ ...s, error: e.message }));
    }
  }, []);
  useEffect(() => {
    if (!detectorsOn) return undefined;
    readWsmc();
    readDx();
    readRules();
    const fast = setInterval(() => { readWsmc(); readDx(); }, 30000);
    const slow = setInterval(readRules, 60000);
    return () => { clearInterval(fast); clearInterval(slow); };
  }, [detectorsOn, readWsmc, readDx, readRules]);
  const changer = (setter, path, reread) => async (body) => {
    setter(s => ({ ...s, saving: true, error: null }));
    try {
      await postJson(path, body);
      await reread();
    } catch (e) {
      setter(s => ({ ...s, error: e.message }));
    } finally {
      setter(s => ({ ...s, saving: false }));
    }
  };
  // Los de las acciones, mientras se ve su pestaña Detectores
  const stockDetOn = active && stocksOn && panelOpen && stockSideTab === 'detectores';
  const readStockDet = useCallback(async () => {
    const one = async (setter, base, withReport) => {
      try {
        const [status, log, report] = await Promise.all([getJson(`${base}/status`), getJson(`${base}/log?limit=${withReport ? 600 : 40}`),
          withReport ? getJson(`${base}/report`) : Promise.resolve(null)]);
        const rows = withReport ? (log.events || []).filter(e => e.type === 'entrada' || e.type === 'salida' || e.type === 'revision').slice(0, 25)
          : (log.signals || []);
        setter(s => ({ ...s, status, report, log: rows, error: null }));
      } catch (e) {
        setter(s => ({ ...s, error: e.message }));
      }
    };
    await Promise.all([one(setSSwing, '/api/stocks/swing'), one(setSWsmc, '/api/stocks/wsmc'), one(setSRules, '/api/stocks/rules', true)]);
  }, []);
  useEffect(() => {
    if (!stockDetOn) return undefined;
    readStockDet();
    const timer = setInterval(readStockDet, 30000);
    return () => clearInterval(timer);
  }, [stockDetOn, readStockDet]);
  const changeSSwing = changer(setSSwing, '/api/stocks/swing/config', readStockDet);
  const changeSWsmc = changer(setSWsmc, '/api/stocks/wsmc/config', readStockDet);
  const changeSRules = changer(setSRules, '/api/stocks/rules/config', readStockDet);
  const changeSwing = changer(setSwing, '/api/swing/config', readSwing);
  const changeWsmc = changer(setWsmc, '/api/wsmc/config', readWsmc);
  const changeDx = changer(setDx, '/api/dx/config', readDx);
  const changeRules = changer(setRules, '/api/rules/config', readRules);

  // Solo en desarrollo: para revisar la cuadrícula y el mapa desde la consola
  useEffect(() => {
    if (import.meta.env.DEV) window.__suiteWatchlist = { chartRefs, visibleRef, feedsRef };
  }, []);

  const states = useMemo(() => ({ ...ALL_OFF, ...indicators, ...(stocksOn ? { [SWING]: false } : {}) }), [indicators, stocksOn]);
  const watched = new Set(swing.status?.symbols || []);
  const liveTf = swing.status ? frameName(swing.status.interval) : null;

  // Arrastrada hacia abajo queda después de la otra; hacia arriba, antes: así llega a cualquier lugar, también al último
  const moveTo = (from, to) => {
    if (!from || from === to) return;
    const down = ordered.indexOf(from) < ordered.indexOf(to);
    const list = ordered.filter(s => s !== from);
    list.splice(list.indexOf(to) + (down ? 1 : 0), 0, from);
    setOrder(list);
  };
  const originOf = useCallback((sym) => (stocksOn ? (stockList?.nucleo?.includes(sym) ? 'mias' : 'scanner')
    : symbols.includes(sym) && source !== 'scanner' ? 'mias' : 'scanner'), [stocksOn, stockList, symbols, source]);
  const market = scan.lists[panelList]?.market || Object.values(scan.lists).find(l => l?.market)?.market || null;
  const sourceText = source === 'mias' ? 'En la Watchlist: tus monedas. Una lista del scanner se suma con «Monedas», arriba.'
    : `En la Watchlist: ${source === 'ambas' ? 'tus monedas y ' : ''}las primeras ${scanCount} de «${LIST_SHORT[scanList]}». Se cambia en «Monedas», arriba.`;

  const tools = (
    <>
      <MiniSeg label="Mercado" value={wlMarket} onChange={setWlMarket}
               items={[['cripto', 'Cripto', 'Las monedas de la suite y del scanner, en vivo (Bybit)'],
                       ['acciones', 'Acciones', 'Las acciones de EE. UU., en diferido: 17.5 minutos atrás (Alpaca)']]} />
      {stocksOn ? (
        <>
          <MiniSeg label="Qué acciones" value={stockSet} onChange={setStockSet}
                   items={[['nucleo', `Núcleo${stockList ? ` (${stockList.nucleo.length})` : ''}`, 'Las del núcleo: con footprints, Elementos OF y cinta'],
                           ['todas', `Todas${stockList ? ` (${stockList.nucleo.length + stockList.velas.length})` : ''}`, 'El núcleo y las demás (solo velas)'],
                           ['scanner', 'Scanner', 'Las primeras 20 de una lista del scanner de acciones, en diferido']]} />
          {stockSet === 'scanner' && (
            <select className="ux-input ux-select-sm" value={stockScanList} onChange={(e) => setStockScanList(e.target.value)} aria-label="Lista del scanner">
              {STOCK_LISTS.filter(([k]) => k !== 'mias').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          )}
        </>
      ) : (
        <CoinsMenu source={source} onSource={setSource} scanList={scanList} onScanList={setScanList} scanCount={scanCount} onScanCount={setScanCount}
                   pins={pins} onUnpin={togglePin} suiteCount={symbols.length} listCounts={scan.status?.lists} />
      )}
      {view === 'mapa' ? (
        <>
          <MiniSeg label="La línea de cada cuadro" value={mapLine} onChange={setMapLine}
                   items={[['propia', 'Forma de cada una', 'Cada línea con su escala: se ve la forma del movimiento'], ['comun', 'Escala común', 'La misma escala para todas: se comparan los tamaños. La de la mayoría: una moneda extrema se sale de su cuadro']]} />
          <MiniSeg label="El orden de los cuadros" value={mapOrder} onChange={setMapOrder}
                   items={[['cambio', 'Por el cambio', 'De la que más sube a la que más baja'], ['tuyo', 'Tu orden', 'El de tus monedas, y después las del scanner']]} />
        </>
      ) : (
        <>
          <MiniSeg label="Marco de los gráficos" value={tf} onChange={setTf} items={TIMEFRAMES.map(t => [t, t])} />
          <label className="wl2-inline">Días
            <select className="ux-input ux-select-sm" value={days} onChange={(e) => setDaysByTf(d => ({ ...d, [tf]: Number(e.target.value) }))} aria-label="Días">
              {DAY_OPTIONS[tf].map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="wl2-inline">Columnas
            <select className="ux-input ux-select-sm" value={columns} onChange={(e) => setColumns(Number(e.target.value))} aria-label="Columnas">
              {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <IndicatorsMenu indicators={indicators} onChange={setIndicators} skip={stocksOn ? [SWING] : []} />
        </>
      )}
    </>
  );
  const aside = (
    <>
      {scanNote && <span className="ux-small ux-warn-text wl2-note" title={scanNote}>{scanNote}</span>}
      {!stocksOn && <AddCoin onAdded={symbolsAdded} />}
      <button type="button" className={`wl2-panel-btn ${panelOpen ? 'on' : ''}`} aria-pressed={panelOpen} onClick={() => setPanelOpen(v => !v)}
              title={panelOpen ? 'Ocultar el panel' : 'Mostrar el panel: mercado, scanner y detectores'} aria-label="Panel">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="1.5" /><path d="M10 2.5v11" /></svg>
      </button>
    </>
  );

  const pinnedSym = view === 'mapa' && selected && gridSymbols.includes(selected) ? selected : null;
  const pinned = pinnedSym && stocksOn ? (
    <PinnedStock symbol={pinnedSym} coin={mapData[pinnedSym]} onOpen={() => openCoin(pinnedSym)} onClose={() => setSelected(null)} />
  ) : pinnedSym ? (
    <PinnedCoin symbol={pinnedSym} coin={mapData[pinnedSym]} origin={originOf(pinnedSym)} scanRow={scanRowOf[pinnedSym] || null}
                inSuite={symbols.includes(pinnedSym)} pinned={pins.includes(pinnedSym)} onOpen={() => openCoin(pinnedSym)}
                onTogglePin={() => togglePin(pinnedSym)} onAdd={onOpenCoins ? () => onOpenCoins(pinnedSym) : null} onClose={() => setSelected(null)} />
  ) : null;

  return (
    <SuiteShell module="watchlist" active={active} onNavigate={onModule} onOpenTheme={onOpenTheme} tabs={VIEWS} tab={view} onTab={chooseView}
                tools={tools} aside={aside} clock={false}>
      <div className="wl2-body">
        <div className="wl2-left">
          {view === 'mapa' && (
            <WatchMap key={wlMarket} active={active} symbols={gridSymbols} originOf={originOf} selected={selected}
                      onOpen={openMapCoin} order={mapOrder} lineMode={mapLine} onData={setMapData}
                      market={stocksOn ? 'stocks' : 'crypto'} />
          )}
          {gridOn && (
            <div className="wl2-grid ux-card" style={{ display: showGrid ? 'flex' : 'none' }}>
              <div className="wl-grid-wrap" ref={wrapRef}>
                {gridSymbols.length === 0 && (
                  <div className="wl-empty">
                    {stocksOn ? (stockList ? 'Sin acciones en el registro.' : 'Leyendo las acciones…')
                      : source === 'mias' ? 'Todavía sin monedas.'
                      : scan.error ? `Sin respuesta del scanner: ${scan.error}`
                        : !scan.lists[scanList] ? 'Esperando la lista del scanner…'
                          : `Ninguna moneda en «${LIST_SHORT[scanList]}» por ahora.`}
                  </div>
                )}
                <div className="wl-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
                  {gridSymbols.map(sym => {
                    const isWatched = watched.has(sym);
                    const note = isWatched ? {
                      text: liveTf === tf ? 'Swing en vivo' : `Swing ${liveTf}`,
                      title: liveTf === tf ? 'El Swing del servidor vigila esta moneda en este marco' : `El Swing del servidor vigila esta moneda en ${liveTf}`,
                    } : null;
                    const canDrag = source === 'mias' && ordered.includes(sym);
                    return (
                      <div
                        key={sym}
                        data-symbol={sym}
                        ref={cellRef(sym)}
                        className={`wl-cell ${dragOver === sym ? 'drag-over' : ''} ${dragging === sym ? 'dragging' : ''}`}
                        style={{ height: CELL_HEIGHT[columns] }}
                        onDragOver={(e) => { if (canDrag && dragging && dragging !== sym) { e.preventDefault(); if (dragOver !== sym) setDragOver(sym); } }}
                        onDragLeave={() => setDragOver(d => (d === sym ? null : d))}
                        onDrop={(e) => { if (!canDrag) return; e.preventDefault(); moveTo(dragging, sym); setDragOver(null); setDragging(null); }}
                      >
                        <CellHead
                          symbol={sym}
                          tf={tf}
                          note={note}
                          scanRow={source !== 'mias' || panelScan ? scanRowOf[sym] || null : null}
                          draggable={canDrag}
                          inTab={fromScanner(sym)}
                          onOpen={() => openCoin(sym, tf)}
                          onDragStart={(e) => { setDragging(sym); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', sym); }}
                          onDragEnd={() => { setDragging(null); setDragOver(null); }}
                        />
                        <div className="wl-chart">
                          {mountedSet.has(sym) ? (
                            <GridChart
                              key={`${sym}-${tf}-${days}`}
                              symbol={sym}
                              tf={tf}
                              days={days}
                              states={states}
                              redrawMs={active && showGrid && visible.has(sym) ? VISIBLE_MS : HIDDEN_MS}
                              chartRef={chartRef(sym)}
                              getPositionLines={positionsOf(sym)}
                            />
                          ) : (
                            <div className="wl-placeholder">Cargando…</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
        {panelOpen && stocksOn && (
          <StockSide pinned={pinned} onHide={() => setPanelOpen(false)} tab={stockSideTab} onTab={setStockSideTab}
            enJuego={stockScan.status?.lists?.enjuego ?? null}
            detectors={(
              <StockDetectorsTab swing={sSwing} wsmc={sWsmc} rules={sRules} symbols={stockList?.nucleo || []} gridTf={tf}
                onSwing={changeSSwing} onWsmc={changeSWsmc} onRules={changeSRules} onOpenChart={(sym, frame) => onOpenChart(sym, frame || tf)} />
            )}
            scanner={(
              <StockScannerPanel active={active && stockSideTab === 'scanner'} scan={stockScan} panelList={stockPanelList} onPanelList={setStockPanelList}
                registry={stockList} onRegistry={setStockList} onOpenChart={(sym) => onOpenChart(sym, tf)}
                onSelect={(sym) => { if (gridSymbols.includes(sym)) setSelected(sym); }} onRefresh={readStockScan} />
            )} />
        )}
        {panelOpen && !stocksOn && (
          <WatchSide
            tab={sideTab}
            onTab={setSideTab}
            onHide={() => setPanelOpen(false)}
            pinned={pinned}
            market={market}
            scanStatus={scan.status}
            btc={mapData.BTCUSDT || null}
            onModule={onModule}
            scanner={(
              <ScannerPanel
                active={active && panelOpen && sideTab === 'scanner'}
                scan={scan}
                panelList={panelList}
                onPanelList={setPanelList}
                pins={pins}
                onTogglePin={togglePin}
                suiteSymbols={symbols}
                onSymbolsAdded={symbolsAdded}
                onAddCoin={onOpenCoins}
                onOpenFollow={onOpenFollow}
                onOpenChart={openScanCoin}
                gridTf={tf}
                onRefresh={readScan}
                sourceText={sourceText}
              />
            )}
            detectors={{
              swing, wsmc, dx: dxState, rules: ruleState, symbols: ordered, gridTf: tf,
              onSwing: changeSwing, onWsmc: changeWsmc, onDx: changeDx, onRules: changeRules, onOpenChart,
            }}
          />
        )}
      </div>
    </SuiteShell>
  );
}
