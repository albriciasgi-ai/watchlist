import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onPick } from './ladderPick.js';
import MiniChart from '@app1/components/MiniChart';
import DrawingSidebar from '@app1/components/drawing/DrawingSidebar';
import TimeframeTabs from '@app1/components/backtesting/TimeframeTabs';
import VolumeProfileSettings from '@app1/components/VolumeProfileSettings';
import RangeDetectionSettings from '@app1/components/RangeDetectionSettings';
import RejectionPatternSettings from '@app1/components/RejectionPatternSettings';
import SupportResistanceSettings from '@app1/components/SupportResistanceSettings';
import SupportResistance2Settings from '@app1/components/SupportResistance2Settings';
import VWAPSettings from '@app1/components/VWAPSettings';
import DoubleTopBottomSettings from '@app1/components/DoubleTopBottomSettings';
import SwingDetectorSettings from '@app1/components/SwingDetectorSettings';
import OIVolumeConfluenceSettings from '@app1/components/OIVolumeConfluenceSettings';
import OrderFlowSettings from '@app1/components/OrderFlowSettings';
import FVGSettings from '@app1/components/FVGSettings';
import EMASettings from '@app1/components/EMASettings';
import HorizontalRangesSettings from '@app1/components/HorizontalRangesSettings';
import LiquidationsSettings from '@app1/components/LiquidationsSettings';
import OrderFlowElementsSettings from '@app1/components/OrderFlowElementsSettings';
import OrderFlowSetupsSettings from '@app1/components/OrderFlowSetupsSettings';
import VPPeriodicSettings from '@app1/components/VPPeriodicSettings';
import ResponseVolumeSettings from '@app1/components/ResponseVolumeSettings';
import OIContextSettings from '@app1/components/OIContextSettings';
import VPASettings from '@app1/components/VPASettings';
import WilliamsSettings from '@app1/components/WilliamsSettings';
import SMCSettings from '@app1/components/SMCSettings';
import { WILLIAMS_NAMES } from '@app1/components/indicators/williams.js';
import { isNewTheme } from '@app1/components/uiTheme.js';
import { Icon } from '@app1/components/uiIcons.jsx';
import '@app1/components/drawing/DrawingToolbar.css';
import '@app1/components/drawing/DrawingSidebar.css';
import TradingPanel from './TradingPanel.jsx';
import KitchenLive from './KitchenLive.jsx';
import StockTradingPanel from './StockTradingPanel.jsx';
import { runSimAction, simLinesFor, subscribeSim } from './simBook.js';
import { isStock } from './stockStream.js';
import { clockLabel } from './stockClock.js';
import { TF_MS as KITCHEN_TF } from './central.js';
import { strategyIndicators } from '@app1/components/kitchen/kitchenDoc.js';
import OffscreenCapture from './OffscreenCapture.jsx';
import { openDecisionLevels } from './openDecision.js';
import { getJson, postJson } from './api.js';
import { linesFor, runPositionAction, subscribeBook, subscribeCancels } from './botBook.js';
import { dropLevels, knownLevels, restoreLevels } from '@app1/components/indicators/analysisLevels.js';
import { TAB, onDrawings, onSymbolsChanged, openMapTab, sendDrawings, symbolsChanged } from './tabs.js';
import TabsMenu from './TabsMenu.jsx';
import { HelpButton, HelpIcon } from '@app1/components/help/HelpUI.jsx'; // Ayuda dentro de la app (03/12/2026, docs/PLAN_MANUALES.md)
import {
  SWING, RULE_KEYS, VISUAL_KEYS, attachSwing, feedSwing, frameName, notifySwingChanged, pick, profileRectIds,
  saveProfileRects, saveSwingRules, swingOf,
} from './swingServer.js';

/**
 * Grafico en vivo con el formato de la pestana principal de App 1: barra de dibujo, encabezado con los
 * marcos, un MiniChart por marco (cambiar de marco no recarga) y el panel de trading a la derecha.
 * Cada pestana (1 y 2) tiene sus indicadores; los dibujos son por moneda y se comparten al instante.
 */

// 1D, 1W y 1M (16/11, pedido del usuario): velas de Bybit; la semana empieza el lunes y el mes el día 1 (UTC). Sus
// gráficos se arman la primera vez que se abren (CALENDAR_TFS), no al cargar la página
const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D', '1W', '1M'];
const CALENDAR_TFS = ['1D', '1W', '1M'];
const FRAME_TABS = [
  { id: '1m', label: '1m', color: '#E91E63', emoji: '⚡' }, { id: '5m', label: '5m', color: '#9C27B0', emoji: '🔥' },
  { id: '15m', label: '15m', color: '#2196F3', emoji: '📊' }, { id: '1h', label: '1h', color: '#4CAF50', emoji: '📈' },
  { id: '4h', label: '4h', color: '#FF9800', emoji: '🏆' }, { id: '1D', label: '1D', color: '#795548', emoji: '📅' },
  { id: '1W', label: '1W', color: '#607D8B', emoji: '🗓' }, { id: '1M', label: '1M', color: '#3F51B5', emoji: '🗓' },
];
// Dias de velas por marco (el servidor tiene el mismo tope)
const DAYS = { '1m': 3, '5m': 10, '15m': 30, '1h': 120, '4h': 365, '1D': 1000, '1W': 2600, '1M': 3000 };
// El mes, en 30 días: solo sirve para estimar cuántas velas caben (la imagen de cierre y "10 velas después")
const TF_MS = { '1m': 60000, '5m': 300000, '15m': 900000, '1h': 3600000, '4h': 14400000, '1D': 86400000,
  '1W': 604800000, '1M': 2592000000 };
const CLOSE_MAX_CANDLES = 200; // un trade más largo que esto en el marco a la vista se retrata en un marco mayor

// Imagen 10 velas después del cierre, como la de cierre de App 1 (12/11/2026): queda en localStorage hasta tomarla, así
// sobrevive a cerrar o reiniciar la suite. Una vencida hace más de 3 días, o con la apertura fuera de lo que carga el
// marco, se descarta; tres intentos sin imagen también
const AFTER_KEY = 'suite_after_shots';
const AFTER_CANDLES = 10;
const AFTER_MAX_LATE_MS = 3 * 86400000;
const AFTER_MAX_TRIES = 3;
const loadAfterShots = () => {
  try {
    const list = JSON.parse(localStorage.getItem(AFTER_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const saveAfterShots = (list) => {
  try {
    localStorage.setItem(AFTER_KEY, JSON.stringify(list));
  } catch {
    // Sin almacenamiento la imagen se toma solo si la página sigue abierta
  }
};

/**
 * Marco de la imagen de cierre: el que está a la vista si el trade cabe (hasta 200 velas y dentro de los días que
 * carga el marco, con aire antes de la apertura); si no, el primero mayor donde quepa. Nunca uno menor
 */
function closeFrame(start, end, preferred) {
  const from = Math.max(0, TIMEFRAMES.indexOf(preferred));
  for (let i = from; i < TIMEFRAMES.length; i++) {
    const tf = TIMEFRAMES[i];
    if ((end - start) / TF_MS[tf] <= CLOSE_MAX_CANDLES && end - start <= DAYS[tf] * 86400000 * 0.8) return tf;
  }
  return TIMEFRAMES[TIMEFRAMES.length - 1];
}

const DEFAULT_STATES = {
  'Volume Delta': true, 'Volume Profile': false, 'CVD': false, 'Open Interest': false, 'OI-Volume Confluence': false, 'Contexto OI': false,
  'Order Flow': true, 'FVG': false, 'EMA': false, 'VP Periodic': false, 'Volumen de Respuesta': false, 'Lector VPA': false, 'Liquidaciones': false,
  'Liquidaciones Hyperliquid': false,
  'Elementos OF': false, 'VWAP': false, 'Range Detection': false, 'Rangos horizontales': false, 'Rejection Patterns': false, 'Double Top/Bottom': false,
  'Support & Resistance': false, 'S&R v2': false, 'Swing Detector': false,
  'Estructura SMC': false, 'Alligator': false, 'Fractales': false, 'Tres sabios': false, 'Zonas de Williams': false,
  'AO': false, 'AC': false, 'Gator': false, 'MFI': false,
};
const WITH_SETTINGS = new Set([
  'Volume Profile', 'Range Detection', 'Rejection Patterns', 'Support & Resistance', 'S&R v2', 'VWAP', 'Double Top/Bottom',
  'Swing Detector', 'OI-Volume Confluence', 'Contexto OI', 'Order Flow', 'FVG', 'EMA', 'VP Periodic', 'Volumen de Respuesta', 'Lector VPA', 'Liquidaciones', 'Elementos OF',
  'Rangos horizontales', 'Estructura SMC', ...WILLIAMS_NAMES,
]);
// Acciones de EE. UU. (30/11/2026, docs/PLAN_ACCIONES_SUITE.md, fase 2): sin interés abierto, liquidaciones ni
// Hyperliquid (son de los futuros), y el Swing del servidor todavía no las vigila. Con una acción a la vista no se
// ofrecen ni se encienden; lo elegido para cripto queda igual
const STOCK_HIDDEN = ['Open Interest', 'OI-Volume Confluence', 'Contexto OI', 'Liquidaciones', 'Liquidaciones Hyperliquid', 'Swing Detector'];
const STOCK_OFF = Object.fromEntries(STOCK_HIDDEN.map(name => [name, false]));
const DEFAULT_VP_CONFIG = {
  mode: 'dynamic', rowCount: 100, valueAreaPercent: 70, hideWhenFixedRanges: false, showPOC: true, showVAH: true, showVAL: true,
};
const SETTINGS_KEY = `suite_chart_${TAB}`;

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

function initialTabStates(saved) {
  return Object.fromEntries(TIMEFRAMES.map(tf => {
    const own = saved.tabs?.[tf] || {};
    return [tf, {
      vpConfig: { ...DEFAULT_VP_CONFIG, ...(own.vpConfig || {}) },
      vpFixedRange: null,
      oiMode: own.oiMode || 'histogram',
    }];
  }));
}

/**
 * Indicadores encendidos: los mismos en los cinco marcos (13/11/2026). Antes cada marco tenía los suyos: se toman los
 * del marco que estaba a la vista
 */
function initialIndicators(saved) {
  const before = saved.tabs?.[saved.timeframe]?.indicatorStates || saved.tabs?.['15m']?.indicatorStates || {};
  return { ...DEFAULT_STATES, ...(saved.indicators || before) };
}

/**
 * Los indicadores de la pestaña 1, la del gráfico principal. Las pestañas 2 a 5 los usan, al día, hasta que se cambie
 * uno en ellas (13/11/2026, pedido del usuario: una moneda abierta desde la Watchlist de cualquier pestaña llega con
 * todos los indicadores del gráfico principal; antes una pestaña nueva empezaba con los de fábrica)
 */
const MAIN_SETTINGS_KEY = 'suite_chart_1';
function mainIndicators() {
  let main = {};
  try {
    main = JSON.parse(localStorage.getItem(MAIN_SETTINGS_KEY)) || {};
  } catch {
    main = {};
  }
  return {
    mode: main.indicatorMode === 'coin' ? 'coin' : 'shared',
    shared: initialIndicators(main),
    coin: main.coinIndicators && typeof main.coinIndicators === 'object' ? main.coinIndicators : {},
  };
}

const ModalBox = ({ onClose, width = 600, children }) => (
  <div
    onClick={onClose}
    style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3000 }}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{ backgroundColor: 'white', borderRadius: 8, maxWidth: width, maxHeight: '85vh', width: '90%', overflow: 'auto', position: 'relative', boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}
    >
      <button
        onClick={onClose}
        title="Cerrar"
        style={{ position: 'sticky', top: 8, float: 'right', marginRight: 8, background: '#f44336', color: 'white', border: 'none', borderRadius: '50%', width: 32, height: 32, fontSize: 20, cursor: 'pointer', zIndex: 1 }}
      >
        ×
      </button>
      <div style={{ padding: 20 }}>{children}</div>
    </div>
  </div>
);

const dayText = (day) => (day ? day.split('-').reverse().slice(0, 2).join('/') : '—');

/** Puntos de estado en el encabezado: grabacion de trades, almacen y bot */
function StatusDots({ onOpenBot }) {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    let alive = true;
    const read = () => getJson('/api/suite/status').then(s => alive && setStatus(s)).catch(() => alive && setStatus(null));
    read();
    const timer = setInterval(read, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, []);
  if (!status) return <span className="suite-dots"><span className="suite-dot bad" />Servidor sin respuesta</span>;
  const rec = status.recorder || {};
  const btc = status.store?.BTCUSDT || {};
  const recording = rec.records || rec.other_process_records || status.local_tape?.running;
  const bot = status.bot || {};
  return (
    <span className="suite-dots">
      <span
        title={`Grabación de trades: ${rec.records ? `esta app (${rec.symbols} monedas)` : rec.other_process_records || status.local_tape?.running ? 'el backend 11000' : 'apagada'}\n`
          + `Almacén oficial BTC hasta ${dayText(btc.official_last)} · días en vivo: ${btc.live_days?.length ? btc.live_days.map(dayText).join(', ') : 'ninguno'}`}
      >
        <span className={`suite-dot ${recording ? 'ok' : 'bad'}`} />Order flow
      </span>
      <span title="Estado del bot" onClick={onOpenBot} style={{ cursor: 'pointer' }}>
        <span className={`suite-dot ${bot.online ? (bot.trading_paused ? 'warn' : 'ok') : 'bad'}`} />
        Bot {bot.online ? `${bot.mode || ''}${bot.trading_paused ? ' · pausa' : ''}` : 'sin respuesta'}
      </span>
    </span>
  );
}

/**
 * El reloj de las acciones en el encabezado (30/11/2026, fase 2): «Diferido 17.5 min · 10:42 NY · abierta · cierra en
 * 5 h 18 min». Lo lee del servidor cada 30 s y avanza solo entre lecturas; es una pieza aparte para que el gráfico no se
 * vuelva a dibujar con cada paso del reloj
 */
function StockClockLabel() {
  const [state, setState] = useState(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const read = () => getJson('/api/stocks/clock').then(info => alive && setState({ info, readAt: Date.now() }))
      .catch(e => alive && setState({ error: e.message }));
    read();
    const timer = setInterval(read, 30000);
    const tick = setInterval(() => setTick(n => n + 1), 10000);
    return () => { alive = false; clearInterval(timer); clearInterval(tick); };
  }, []);
  if (!state) return null;
  if (state.error) {
    return <span className="current-time-compact" title={state.error}>Diferido · sin reloj (¿faltan las claves de Alpaca?)</span>;
  }
  const label = clockLabel(state.info, state.readAt);
  return <span className="current-time-compact" title={label.title}>{label.text}</span>;
}

export default function ChartView({ active = true, onOpenBot, onOpenTheme, onOpenWatchlist = null, onModule = null, focusTrade = null, focusSymbol = null,
  onBackToJournal = null, onOpenLights = null }) {
  const saved = useMemo(loadSettings, []);
  const chartRefs = useRef({});
  const [symbols, setSymbols] = useState([saved.symbol || 'BTCUSDT']);
  // Una pestaña abierta por el scanner (23/11) arranca ya con su moneda y su marco, sin armar antes los de la última vez
  const [symbol, setSymbol] = useState(focusSymbol?.symbol || saved.symbol || 'BTCUSDT');
  // Cripto o acciones (30/11/2026, fase 2): sale de lo que está a la vista; cada mercado recuerda el último
  const market = isStock(symbol) ? 'stocks' : 'crypto';
  const lastByMarket = useRef({
    crypto: saved.cryptoSymbol || (!isStock(saved.symbol || '') && saved.symbol) || 'BTCUSDT',
    stocks: saved.stockSymbol || (isStock(saved.symbol || '') && saved.symbol) || 'AAPL',
  });
  lastByMarket.current[market] = symbol;
  const [stockList, setStockList] = useState(null);   // { nucleo, velas }: el registro de acciones
  const [tapeMin, setTapeMin] = useState(0);
  const [activeTimeframe, setActiveTimeframe] = useState(TIMEFRAMES.includes(focusSymbol?.tf) ? focusSymbol.tf
    : TIMEFRAMES.includes(saved.timeframe) ? saved.timeframe : '15m');
  // Los gráficos de 1D, 1W y 1M se arman al abrirlos por primera vez y después quedan armados, como los demás
  const [openedTfs, setOpenedTfs] = useState(() => new Set([activeTimeframe]));
  useEffect(() => {
    setOpenedTfs(prev => (prev.has(activeTimeframe) ? prev : new Set([...prev, activeTimeframe])));
  }, [activeTimeframe]);
  const [tabStates, setTabStates] = useState(() => initialTabStates(saved));
  // Los mismos indicadores para todas las monedas, o los propios de cada una (los que no tienen, usan los comunes)
  const [indicatorMode, setIndicatorMode] = useState(saved.indicatorMode === 'coin' ? 'coin' : 'shared');
  const [sharedStates, setSharedStates] = useState(() => initialIndicators(saved));
  const [coinStates, setCoinStates] = useState(() => (saved.coinIndicators && typeof saved.coinIndicators === 'object' ? saved.coinIndicators : {}));
  // Pestañas 2 a 5: los de la pestaña 1, al día, hasta que se cambie uno aquí (entonces son propios: ownIndicators)
  const [ownIndicators, setOwnIndicators] = useState(TAB === 1 || saved.indicatorsCustom === true);
  const [inherited, setInherited] = useState(() => (TAB === 1 ? null : mainIndicators()));
  useEffect(() => {
    if (ownIndicators) return undefined;
    const onStorage = (e) => {
      if (e.key !== MAIN_SETTINGS_KEY) return;
      const next = mainIndicators();
      // La pestaña 1 guarda también al cambiar de moneda o de marco: si los indicadores no cambiaron, nada se toca
      setInherited(prev => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [ownIndicators]);
  const view = useMemo(
    () => (ownIndicators ? { mode: indicatorMode, shared: sharedStates, coin: coinStates } : inherited),
    [ownIndicators, indicatorMode, sharedStates, coinStates, inherited],
  );
  const statesFor = useCallback(
    (sym) => (view.mode === 'coin' && view.coin[sym] ? { ...DEFAULT_STATES, ...view.coin[sym] } : view.shared),
    [view],
  );
  const currentStates = useMemo(() => statesFor(symbol), [statesFor, symbol]);
  // Lo que se enciende en el gráfico: con una acción, sin los indicadores de los futuros (STOCK_HIDDEN)
  const chartStates = useMemo(() => (market === 'stocks' ? { ...currentStates, ...STOCK_OFF } : currentStates),
    [currentStates, market]);
  const currentStatesRef = useRef(chartStates);
  currentStatesRef.current = chartStates;
  const [showList, setShowList] = useState(false);
  const [settingsFor, setSettingsFor] = useState(null);
  const [currentTool, setCurrentTool] = useState('select');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [showTrading, setShowTrading] = useState(saved.showTrading !== false);
  // Central de estrategias (28/11/2026): el panel derecho muestra el panel de trading o la cocina de App 1, en vivo.
  // La cocina pinta sus filas bajo las velas y un clic en una vela le dice cuál mirar, solo mientras está a la vista
  const [sidePanel, setSidePanel] = useState(saved.sidePanel === 'kitchen' || focusSymbol?.strategy ? 'kitchen' : 'trading');
  // El gráfico de una estrategia guardada (28/11, pedido del usuario): la cocina abre esa versión en un borrador propio
  // y el gráfico enciende los indicadores que usa. `strategyView` es cuál ({ id, v }); `strategyDoc`, ya leída del disco
  const [strategyView, setStrategyView] = useState(focusSymbol?.strategy || saved.strategyView || null);
  const [strategyDoc, setStrategyDoc] = useState(null);
  const strategyFreshRef = useRef(null);   // La que acaba de pedirse: al llegar su documento se encienden sus indicadores
  const kitchenBandsRef = useRef([]);
  const [kitchenPick, setKitchenPick] = useState(null);
  // La función es siempre la misma: en vivo el gráfico se redibuja con cada precio desde un dibujo ya armado, que no
  // vería una función nueva. Con la cocina fuera de la vista no devuelve nada
  const kitchenOnRef = useRef(false);
  const [kitchenLevelsKey, setKitchenLevelsKey] = useState(null);   // Lo resaltado de la estrategia en la cocina (28/11): el gráfico lo usa con la pestaña abierta
  const getKitchenBands = useCallback(() => (kitchenOnRef.current ? kitchenBandsRef.current : []), []);
  const handleKitchenBands = useCallback((bands) => {
    kitchenBandsRef.current = bands || [];
    chartRefs.current[activeTfRef.current]?.redraw?.();
  }, []);
  const handleKitchenPick = useCallback((time, price, levels = null) => setKitchenPick({
    time, price, nonce: Date.now(),
    levels: (levels || []).map(level => ({
      id: level.id, kind: level.kind, source: level.source, price: level.price, low: level.low, high: level.high,
      line: level.line, mark: !!level.mark, panel: !!level.panel, volumeBar: !!level.volumeBar
    }))
  }), []);
  const getActiveChart = useCallback(() => chartRefs.current[activeTfRef.current] || null, []);
  // Un precio elegido en el ladder (pestaña Mapa) abre el panel de trading si estaba oculto (14/11/2026). Solo la
  // pestaña que muestra esa moneda; el panel prepara la Limit y la confirma como siempre
  useEffect(() => onPick((pick) => { if (pick.symbol === symbolRef.current) setShowTrading(true); }), []);
  const [adding, setAdding] = useState(false);
  const [newSymbol, setNewSymbol] = useState('');
  const [addError, setAddError] = useState('');
  // Mapa de liquidez (13/11): en otra pestaña, con esta moneda y este marco; este gráfico no cambia
  const [mapNote, setMapNote] = useState('');
  const openMap = () => {
    const n = openMapTab(symbol, activeTimeframe);
    setMapNote(n ? '' : 'Las pestañas 2 a 5 están abiertas: cierra una para abrir el mapa');
  };
  useEffect(() => {
    if (!mapNote) return undefined;
    const timer = setTimeout(() => setMapNote(''), 6000);
    return () => clearTimeout(timer);
  }, [mapNote]);
  const [shapes, setShapes] = useState([]);
  const [rejectionConfig, setRejectionConfig] = useState(null);
  const [positionNotice, setPositionNotice] = useState(null);
  const listRef = useRef(null);
  // Swing del servidor (paso 5, parte B): el indicador dibuja lo que calcula el servidor (swingServer.js)
  const [swingVisual, setSwingVisual] = useState(() => saved.swingVisual || {});
  const [swingSave, setSwingSave] = useState(null);   // { saving } | { savedAt } | { error }
  const swingRef = useRef({});             // marco -> { ind, data, version, last, pending, tried }
  const swingVersionRef = useRef(0);       // sube con un cambio de reglas, dibujos o VP Fixed: los marcos vuelven a pedir
  const swingSaveTimer = useRef(null);
  const swingSavingRef = useRef(false);    // mientras se guarda, lo que llega del servidor no pisa el modal
  const swingVisualRef = useRef(swingVisual);
  swingVisualRef.current = swingVisual;

  // Posiciones y órdenes reales sobre el gráfico (paso 4): el getter es estable y lee la moneda a la vista
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;
  const activeTfRef = useRef(activeTimeframe);
  activeTfRef.current = activeTimeframe;
  // Las acciones (fase 3, 01/12/2026): sus órdenes y posiciones son las del simulador, nunca las del bot de Bybit
  const getPositionLines = useCallback(() => (isStock(symbolRef.current) ? simLinesFor(symbolRef.current) : linesFor(symbolRef.current)), []);
  // Journal (paso 4): una imagen del gráfico a la vista, subida al servidor de la suite (mismo contrato que App 1)
  const captureFor = useCallback(async (name, options = {}) => {
    const tf = activeTfRef.current;
    try {
      const shot = await chartRefs.current[tf]?.captureScreenshot?.('journal', name, options);
      return { image: shot?.screenshotPath || null, frame: tf };
    } catch {
      return { image: null, frame: tf }; // gráfico oculto o sin velas: el contexto va sin imagen
    }
  }, []);
  const saveContext = useCallback((context) => postJson('/api/journal/context', context)
    .catch(e => console.warn('[journal] contexto no guardado:', e.message)), []);

  // Al enviar una orden desde el panel: la imagen de la decisión (con contexto) sale ya, con lo elegido; lo elegido
  // sale de la lista y queda en el journal solo cuando se sabe qué pasó con la orden (settle). Antes salía al enviar:
  // si el bot rechazaba la orden, o se cancelaba la Limit para cambiarla, la orden que sí abría no llevaba nada (12/11/2026)
  const handleDecision = useCallback(({ symbol: sym, side, note, order, test = false }) => {
    const at = Date.now();
    const levels = knownLevels(sym, Infinity);
    const shot = sym === symbolRef.current
      ? captureFor(`decision-${at}`, { context: true, items: levels })
      : Promise.resolve({ image: null, frame: null });
    return shot.then(({ image, frame }) => ({
      // outcome: 'placed' (quedó en Bybit), 'unknown' (sin respuesta) o 'rejected' (no salió). ids: la orden de Bybit
      settle: (outcome, ids = {}) => {
        if (outcome === 'rejected') return; // lo elegido sigue en la lista para la orden corregida
        // En Bybit: como en App 1, lo elegido pasa a este trade y la lista queda para el siguiente. Sin respuesta, la
        // decisión se guarda con una copia y la lista sigue: el reintento lo lleva
        if (outcome === 'placed') dropLevels(sym, levels);
        saveContext({
          kind: 'decision', symbol: sym, side, at, image, frame, note, levels, order, outcome, ...(test ? { test: true } : {}),
          ...(ids.order_id ? { order_id: String(ids.order_id) } : {}),
          ...(ids.order_link_id ? { order_link_id: String(ids.order_link_id) } : {}),
        });
      },
    }));
  }, [captureFor, saveContext]);

  // Una orden simulada de acciones (fase 3): la imagen de la decisión con lo elegido, para el journal de entrenamiento
  const handleSimDecision = useCallback(({ symbol: sym, levels }) => (sym === symbolRef.current
    ? captureFor(`sim-decision-${Date.now()}`, { context: true, items: levels })
    : Promise.resolve({ image: null, frame: null })), [captureFor]);

  // Una Limit del panel cancelada sin llenarse: lo elegido para ella vuelve a la lista, para la orden que la reemplace
  useEffect(() => subscribeCancels(async (line) => {
    if (!line?.orderId && !line?.orderLinkId) return;
    const query = line.orderId ? `order_id=${encodeURIComponent(line.orderId)}` : `order_link_id=${encodeURIComponent(line.orderLinkId)}`;
    try {
      const { decision } = await getJson(`/api/journal/decision?${query}`);
      const back = restoreLevels(line.symbol, decision?.levels || []);
      if (back) {
        const notice = { ok: true, message: `Lo elegido para esa orden volvió a la lista (${back}): lo lleva la orden que la reemplace` };
        setPositionNotice(notice);
        setTimeout(() => setPositionNotice(n => (n === notice ? null : n)), 8000);
      }
    } catch {
      // Sin decisión guardada de esa orden (de una alerta o de otra app): no hay nada que devolver
    }
  }), []);

  // Imágenes de apertura y cierre de una moneda que no está a la vista, o con el gráfico oculto (módulo del bot):
  // su gráfico se arma fuera de la pantalla (OffscreenCapture), una imagen a la vez (12/11/2026, pedido del usuario)
  const [offscreenJob, setOffscreenJob] = useState(null);
  // Los indicadores de la moneda de la imagen: el mismo objeto mientras no cambien, así su gráfico no los vuelve a aplicar
  const offscreenStates = useMemo(() => (offscreenJob ? statesFor(offscreenJob.symbol) : null), [offscreenJob, statesFor]);
  const offscreenQueueRef = useRef([]);
  const offscreenBusyRef = useRef(false);
  const chartsBoxRef = useRef(null);
  const chartSizeRef = useRef({ width: 1200, height: 720 }); // el último tamaño del gráfico a la vista
  const chartSize = useCallback(() => {
    const r = chartsBoxRef.current?.getBoundingClientRect();
    if (r && r.width > 300 && r.height > 200) chartSizeRef.current = { width: Math.round(r.width), height: Math.round(r.height) };
    return chartSizeRef.current;
  }, []);
  const pumpOffscreen = useCallback(() => {
    if (offscreenBusyRef.current) return;
    const next = offscreenQueueRef.current.shift();
    if (!next) return;
    offscreenBusyRef.current = true;
    setOffscreenJob(next);
  }, []);
  const afterQueuedRef = useRef(new Set()); // imágenes "después" ya en la cola, para no encolarlas dos veces
  const finishOffscreen = useCallback((job, image) => {
    if (image && job.sim) {
      // una orden simulada de acciones: la imagen va a su trade de entrenamiento
      postJson(`/api/stocks/sim/${encodeURIComponent(job.sim)}/image`, { kind: job.kind, image, frame: job.tf, at: job.at })
        .catch(e => console.warn('[entrenamiento] imagen no guardada:', e.message));
    } else if (image) {
      saveContext({ kind: job.kind, symbol: job.symbol, side: job.side, at: job.at, image, frame: job.tf,
                    ...(job.until ? { until: job.until } : {}) });
    }
    if (job.kind === 'after') {
      // Tomada, sale de la lista; sin imagen, se reintenta en la próxima revisión hasta AFTER_MAX_TRIES
      afterQueuedRef.current.delete(job.afterId);
      const list = loadAfterShots()
        .map(entry => (entry.id === job.afterId ? { ...entry, tries: (entry.tries || 0) + 1 } : entry))
        .filter(entry => entry.id !== job.afterId || (!image && entry.tries < AFTER_MAX_TRIES));
      saveAfterShots(list);
    }
    offscreenBusyRef.current = false;
    setOffscreenJob(null);
    setTimeout(pumpOffscreen, 300);
  }, [saveContext, pumpOffscreen]);

  // Las imágenes "después" vencidas se toman fuera de la pantalla: al abrir la página y cada 30 s. Solo la pestaña 1
  useEffect(() => {
    if (TAB !== 1) return undefined;
    const review = () => {
      const now = Date.now();
      const list = loadAfterShots();
      const kept = list.filter(entry => now - entry.dueAt <= AFTER_MAX_LATE_MS
        && now - entry.start <= (DAYS[entry.tf] || 0) * 86400000 * 0.95);
      if (kept.length !== list.length) saveAfterShots(kept);
      for (const entry of kept) {
        if (entry.dueAt > now || afterQueuedRef.current.has(entry.id)) continue;
        afterQueuedRef.current.add(entry.id);
        offscreenQueueRef.current.push({
          id: entry.id, afterId: entry.id, kind: 'after', symbol: entry.symbol, side: entry.side, at: entry.closedAt, until: entry.dueAt,
          tf: entry.tf, days: DAYS[entry.tf], size: chartSize(), box: entry.box,
          options: { showFrom: entry.start, showUntil: entry.dueAt, items: entry.items || [] },
        });
      }
      pumpOffscreen();
    };
    review();
    const timer = setInterval(review, 30000);
    return () => clearInterval(timer);
  }, [pumpOffscreen, chartSize]);

  // Imagen de cierre como en App 1 (12/11/2026, pedido del usuario): encuadrada desde la apertura del trade, con su
  // caja de entrada, SL y TP hasta el cierre y lo elegido para él, en un marco donde el trade quepa. La caja lleva el
  // SL y el TP vigentes al cerrar: si se movieron, los nuevos (el usuario lo vio con ARB: salían los iniciales)
  const captureBoxRef = useRef(null); // { symbol, box }: la caja del trade que se retrata, solo mientras se dibuja la imagen
  const closePlan = useCallback(async (p, closedAt) => {
    let trade = null;
    try {
      const { trades } = await getJson(`/api/bot/journal?days=30&symbol=${encodeURIComponent(p.symbol)}`);
      const entry = Number(p.entryPrice);
      // El trade del journal del bot de esa posición: misma moneda y lado, abierto antes y con la misma entrada
      trade = (trades || [])
        .filter(t => t.symbol === p.symbol && t.side === p.side && t.opened_at && t.opened_at <= closedAt
          && (!(entry > 0) || !(t.entry > 0) || Math.abs(t.entry - entry) / entry < 0.005))
        .sort((a, b) => b.opened_at - a.opened_at)[0] || null;
    } catch {
      // Sin el journal del bot la imagen sale como antes: la vista a esa hora
    }
    if (!trade) return { tf: activeTfRef.current, start: null, box: null, items: [] };
    const start = trade.opened_at;
    const positive = (v) => (Number(v) > 0 ? Number(v) : null);
    const box = {
      side: p.side === 'Buy' ? 'long' : 'short', entry: positive(trade.entry) ?? positive(p.entryPrice),
      stop: positive(trade.stop_loss) ?? positive(p.stopLoss) ?? positive(trade.initial_stop_loss),
      target: positive(trade.take_profit) ?? positive(p.takeProfit) ?? positive(trade.initial_take_profit),
      start, end: closedAt,
    };
    return { tf: closeFrame(start, closedAt, activeTfRef.current), start, box, items: trade.decision?.levels || [] };
  }, []);

  // Imagen de apertura con lo elegido para ese trade, como en App 1 (13/11/2026): los niveles de su decisión
  // (openDecision.js). Un trade sin decisión (de una alerta) no dibuja nada elegido
  const openPlan = useCallback(async (p, openedAt) => {
    const items = await openDecisionLevels(p, openedAt, {
      fetchTrades: async (sym) => (await getJson(`/api/bot/journal?days=1&symbol=${encodeURIComponent(sym)}`)).trades,
    });
    return { tf: activeTfRef.current, start: null, box: null, items };
  }, []);

  useEffect(() => {
    let last = '';
    let known = null; // { account, map } con las posiciones de todas las monedas en la lectura anterior
    return subscribeBook((book) => {
      const key = JSON.stringify(linesFor(symbolRef.current));
      if (key !== last) {
        last = key;
        chartRefs.current[activeTfRef.current]?.forceRedraw?.(); // sin esperar el próximo precio
      }
      // Imágenes de apertura y cierre para el journal, de todas las monedas. Solo la pestaña 1: la 2.ª las repetiría
      if (book.error || !book.at) return;
      const account = book.account?.id ?? null;
      const now = new Map(book.positions.filter(p => Number(p.size) > 0).map(p => [`${p.symbol}:${p.positionIdx ?? 0}:${p.side}`, p]));
      // Con otra cuenta las posiciones son otras: no se abrió ni se cerró nada
      if (TAB === 1 && known && known.account === account) {
        const moment = async (kind, p) => {
          const at = Date.now();
          // Apertura: la vista a esa hora con contexto y lo elegido para el trade (openPlan). Cierre: el trade completo
          // con su caja (closePlan)
          const plan = kind === 'close' ? await closePlan(p, at) : await openPlan(p, at);
          const tf = plan.tf;
          const options = kind === 'open' ? { context: true, items: plan.items } : { showFrom: plan.start, items: plan.items };
          // Y 10 velas después, la misma imagen con lo que hizo el precio tras el cierre (como la de cierre de App 1)
          if (kind === 'close' && plan.start) {
            saveAfterShots([...loadAfterShots(), {
              id: `after-${p.symbol}-${p.side}-${at}`, symbol: p.symbol, side: p.side, closedAt: at, dueAt: at + AFTER_CANDLES * TF_MS[tf],
              tf, start: plan.start, box: plan.box, items: plan.items, tries: 0,
            }]);
          }
          if (p.symbol === symbolRef.current && tf === activeTfRef.current && chartRefs.current[tf]?.isShown?.()) {
            setTimeout(async () => {
              // La caja solo existe mientras se dibuja la imagen: la vista de quien opera no la muestra
              captureBoxRef.current = plan.box ? { symbol: p.symbol, box: plan.box } : null;
              const pending = captureFor(`${kind}-${at}`, options);
              captureBoxRef.current = null;
              const { image, frame } = await pending;
              if (image) saveContext({ kind, symbol: p.symbol, side: p.side, at, image, frame });
            }, Math.max(0, 1500 - (Date.now() - at))); // que el gráfico dibuje antes la línea nueva (o la quite)
          } else {
            offscreenQueueRef.current.push({ id: `${kind}-${p.symbol}-${p.side}-${at}`, kind, symbol: p.symbol, side: p.side, at, tf,
                                             days: DAYS[tf], size: chartSize(), options, box: plan.box });
            pumpOffscreen();
          }
        };
        for (const [k, p] of now) if (!known.map.has(k)) moment('open', p);
        for (const [k, p] of known.map) if (!now.has(k)) moment('close', p);
      }
      known = { account, map: now };
    });
  }, [captureFor, saveContext, pumpOffscreen, chartSize, closePlan, openPlan]);

  // Las órdenes simuladas de acciones (fase 3, 01/12/2026): el gráfico se redibuja cuando cambian, y la pestaña 1 toma
  // las imágenes de apertura (con lo elegido) y de cierre (el trade con su caja), como las de los trades del bot. Van a su
  // trade de entrenamiento (/api/stocks/sim/{id}/image)
  useEffect(() => {
    let last = '';
    let known = null; // id -> estado en la lectura anterior
    return subscribeSim((book) => {
      if (isStock(symbolRef.current)) {
        const key = JSON.stringify(simLinesFor(symbolRef.current));
        if (key !== last) {
          last = key;
          chartRefs.current[activeTfRef.current]?.forceRedraw?.();
        }
      }
      if (book.error && !book.at) return;
      if (book.executor === 'bot') { known = null; return; }   // las de Alpaca no son trades de entrenamiento
      const now = new Map([...book.orders, ...book.recent].map(o => [o.id, o]));
      if (TAB === 1 && known) {
        const shot = (kind, o) => {
          const items = o.decision?.levels || [];
          const side = o.side === 'long' ? 'Buy' : 'Sell';
          const at = kind === 'open' ? o.fill_at : o.exit_at;
          const box = kind === 'close'
            ? { side: o.side, entry: o.fill_price, stop: o.stop, target: o.target, start: o.fill_at, end: o.exit_at }
            : null;
          const tf = kind === 'close' ? closeFrame(o.fill_at, o.exit_at, activeTfRef.current) : activeTfRef.current;
          const options = kind === 'open' ? { context: true, items } : { showFrom: o.fill_at, items };
          if (o.symbol === symbolRef.current && tf === activeTfRef.current && chartRefs.current[tf]?.isShown?.()) {
            setTimeout(async () => {
              captureBoxRef.current = box ? { symbol: o.symbol, box } : null;
              const pending = captureFor(`sim-${kind}-${o.id}`, options);
              captureBoxRef.current = null;
              const { image, frame } = await pending;
              if (image) {
                postJson(`/api/stocks/sim/${encodeURIComponent(o.id)}/image`, { kind, image, frame, at })
                  .catch(e => console.warn('[entrenamiento] imagen no guardada:', e.message));
              }
            }, 1500);
          } else {
            offscreenQueueRef.current.push({ id: `sim-${kind}-${o.id}`, sim: o.id, kind, symbol: o.symbol, side, at, tf,
                                             days: DAYS[tf], size: chartSize(), options, box });
            pumpOffscreen();
          }
        };
        for (const [id, o] of now) {
          const before = known.get(id);
          if (o.fill_at && (!before || before.status === 'pending')) shot('open', o);
          if (o.status === 'closed' && (!before || before.status !== 'closed') && o.exit_at) shot('close', o);
        }
      }
      known = new Map([...now].map(([id, o]) => [id, { status: o.status }]));
    });
  }, [captureFor, pumpOffscreen, chartSize]);

  // Análisis post-trade (13/11/2026, pedido del usuario): desde "Ver en el gráfico", dibujar sobre el trade (por ejemplo
  // sus conclusiones) y guardar una imagen en el journal. Lo dibujado va a una capa del trade (data/journal/analysis), que
  // los gráficos muestran en lugar de los dibujos de la moneda mientras dura el análisis (drawingsSource de MiniChart):
  // no pasa al panel de trading, al Swing ni a las otras pestañas, y se puede seguir editando otro día. Lo elegido a la
  // vista es lo de ese trade, con los números de su decisión (chosenItems)
  const [analysis, setAnalysis] = useState(null); // el trade que se analiza
  const analysisRef = useRef(null);
  analysisRef.current = analysis;
  const [analysisNote, setAnalysisNote] = useState('');
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const analysisSource = useMemo(() => {
    if (!analysis) return null;
    const path = `/api/journal/analysis/${encodeURIComponent(analysis.trade_id)}/drawings`;
    return {
      key: `analysis:${analysis.trade_id}`,
      load: async () => (await getJson(path)).shapes || [],
      save: (shapes) => postJson(path, { shapes }),
    };
  }, [analysis]);
  const analysisItems = useMemo(() => (analysis ? (analysis.decision?.levels || []) : null), [analysis]);
  // El análisis es de la moneda del trade: otra moneda lo termina
  useEffect(() => {
    if (analysisRef.current && analysisRef.current.symbol !== symbol) setAnalysis(null);
  }, [symbol]);

  // "Ver en el gráfico" desde el journal: su moneda, la vista en su apertura y su caja con entrada, SL y TP iniciales
  const focusBoxRef = useRef(null);
  const [focusedTrade, setFocusedTrade] = useState(null);
  const getTradeBoxes = useCallback(() => {
    const boxes = [];
    for (const shown of [focusBoxRef.current, captureBoxRef.current]) {
      if (shown && shown.symbol === symbolRef.current) boxes.push(shown.box);
    }
    return boxes;
  }, []);
  useEffect(() => {
    if (!focusTrade) return undefined;
    const t = focusTrade;
    const start = t.opened_at || t.closed_at;
    if (!start) return undefined;
    setAnalysis(null); // otro trade (o el mismo, pedido de nuevo): el análisis anterior termina
    setAnalysisNote('');
    // Cerrado: con el SL y el TP vigentes al cerrar, como su imagen de cierre. Abierto: con los iniciales (el plan);
    // los vigentes ya están en las líneas de la posición
    const closedTrade = t.status === 'closed';
    focusBoxRef.current = {
      symbol: t.symbol,
      box: { side: t.side === 'Buy' ? 'long' : 'short', entry: t.entry,
             stop: closedTrade ? (t.stop_loss ?? t.initial_stop_loss) : (t.initial_stop_loss ?? t.stop_loss),
             target: closedTrade ? (t.take_profit ?? t.initial_take_profit) : (t.initial_take_profit ?? t.take_profit),
             start, end: t.closed_at || Date.now() },
    };
    setFocusedTrade(t);
    if (t.symbol !== symbolRef.current) setSymbol(t.symbol);
    // Los gráficos de otra moneda se montan de nuevo: se espera a que tengan velas
    const focus = () => {
      const chart = chartRefs.current[activeTfRef.current];
      chart?.focusOn?.(start, t.entry);
      chart?.forceRedraw?.();
    };
    const timers = t.symbol !== symbolRef.current ? [setTimeout(focus, 2500), setTimeout(focus, 6000)] : [setTimeout(focus, 300)];
    return () => timers.forEach(clearTimeout);
  }, [focusTrade]);
  const clearFocusedTrade = () => {
    focusBoxRef.current = null;
    setFocusedTrade(null);
    setAnalysis(null);
    setAnalysisNote('');
    chartRefs.current[activeTfRef.current]?.forceRedraw?.();
  };
  // La conclusión escrita solo se guarda con una imagen: al salir del análisis sin guardarla, se pregunta
  const noteCanGo = () => !analysisNote.trim()
    || window.confirm('La conclusión escrita no se guardó: solo se guarda con "Guardar imagen en el journal".\n\n¿Salir igual?');
  const endAnalysis = () => {
    if (!noteCanGo()) return;
    setAnalysis(null);
    setAnalysisNote('');
  };
  const leaveFocus = () => {
    if (noteCanGo()) clearFocusedTrade();
  };
  // "Volver al journal" (13/11/2026, pedido del usuario): termina el análisis y quita el trade del gráfico, y el journal
  // abre ese trade. Lo dibujado ya quedó guardado en su capa
  const backToJournal = () => {
    const t = focusedTrade;
    if (!t || !noteCanGo()) return;
    clearFocusedTrade();
    onBackToJournal?.(t);
  };
  // La imagen del análisis: lo que se ve en el marco a la vista (caja del trade, lo elegido y lo dibujado), con la
  // conclusión escrita. Se une al trade por su número, a cualquier hora
  const saveAnalysisImage = async () => {
    const t = analysisRef.current;
    if (!t || analysisBusy) return;
    setAnalysisBusy(true);
    let result;
    try {
      const shot = await captureFor(`analysis-${Date.now()}`);
      if (!shot.image) throw new Error('no se pudo tomar la imagen del gráfico');
      const note = analysisNote.trim();
      if (String(t.trade_id).startsWith('sim-')) {
        // un trade de entrenamiento de acciones (fase 3): la imagen va a su orden simulada
        await postJson(`/api/stocks/sim/${encodeURIComponent(t.trade_id)}/image`, {
          kind: 'analysis', image: shot.image, frame: shot.frame, at: Date.now(), ...(note ? { note } : {}),
        });
      } else {
        await postJson('/api/journal/context', {
          kind: 'analysis', symbol: t.symbol, side: t.side, at: Date.now(), trade_id: t.trade_id, image: shot.image, frame: shot.frame,
          ...(note ? { note } : {}),
        });
      }
      setAnalysisNote('');
      result = { ok: true, message: `Imagen del análisis guardada en el journal del trade (${shot.frame})` };
    } catch (e) {
      result = { ok: false, message: `La imagen del análisis no se guardó: ${e.message}` };
    } finally {
      setAnalysisBusy(false);
    }
    setPositionNotice(result);
    setTimeout(() => setPositionNotice(n => (n === result ? null : n)), result.ok ? 5000 : 12000);
  };
  const handlePositionAction = useCallback(async (action) => {
    const result = action?.line?.simId ? await runSimAction(action) : await runPositionAction(action);
    chartRefs.current[activeTfRef.current]?.forceRedraw?.();
    if (result) {
      setPositionNotice(result);
      setTimeout(() => setPositionNotice(n => (n === result ? null : n)), result.ok ? 5000 : 12000);
    }
  }, []);

  // Watchlist (paso 5, parte C): un clic en una moneda la abre aquí, en el marco de la cuadrícula
  useEffect(() => {
    if (!focusSymbol?.symbol && !focusSymbol?.kitchen) return;
    if (focusSymbol.symbol && focusSymbol.symbol !== symbolRef.current) setSymbol(focusSymbol.symbol);
    if (TIMEFRAMES.includes(focusSymbol.tf)) setActiveTimeframe(focusSymbol.tf);
    if (focusSymbol.strategy) {
      strategyFreshRef.current = `${focusSymbol.strategy.id}|${focusSymbol.strategy.v}`;
      setStrategyView(focusSymbol.strategy);
      setSidePanel('kitchen');
      setShowTrading(true);
    } else if (focusSymbol.kitchen) {
      // «Nueva en la Cocina» de los Semáforos (29/11): la pestaña Cocina con el borrador de la moneda, sin una guardada
      setStrategyView(null);
      setSidePanel('kitchen');
      setShowTrading(true);
    }
  }, [focusSymbol]);

  // La versión guardada se lee del disco. Recién pedida, enciende los indicadores que usa: en las pestañas 2 a 5 quedan
  // solo esos (son los propios de la pestaña); en la 1 se suman a los que hay, sin apagar ninguno
  useEffect(() => {
    if (!strategyView) { setStrategyDoc(null); return undefined; }
    let alive = true;
    getJson('/api/kitchen/strategies').then(d => {
      if (!alive) return;
      const item = (d.list || []).find(s => s.id === strategyView.id);
      const version = item?.versions?.find(v => v.v === strategyView.v);
      if (!item || !version) { setStrategyDoc({ ...strategyView, missing: true }); return; }
      setStrategyDoc({ id: item.id, v: version.v, name: item.name, doc: version.doc });
      if (strategyFreshRef.current !== `${item.id}|${version.v}`) return;
      strategyFreshRef.current = null;
      const names = strategyIndicators(version.doc).filter(name => name in DEFAULT_STATES);
      const wanted = Object.fromEntries(names.map(name => [name, true]));
      const base = takeOwnIndicators();
      const from = TAB === 1 ? null : Object.fromEntries(Object.keys(DEFAULT_STATES).map(name => [name, false]));
      if (base.mode === 'coin') setCoinStates(prev => ({ ...prev, [symbolRef.current]: { ...(from || prev[symbolRef.current] || base.shared), ...wanted } }));
      else setSharedStates(prev => ({ ...(from || prev), ...wanted }));
    }).catch(() => { if (alive) setStrategyDoc({ ...strategyView, missing: true }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strategyView]);

  // Las acciones (30/11, fase 2): el núcleo (con order flow) y las demás (solo velas), del registro del servidor
  useEffect(() => {
    if (market !== 'stocks' || stockList) return undefined;
    let alive = true;
    getJson('/api/stocks/registry').then(d => alive && setStockList({ nucleo: d.nucleo || [], velas: d.velas || [] }))
      .catch(() => {});
    return () => { alive = false; };
  }, [market, stockList]);
  const changeMarket = (next) => {
    if (next !== market) setSymbol(lastByMarket.current[next]);
  };

  const readSymbols = useCallback(() => getJson('/api/suite/symbols').then(d => setSymbols(d.symbols)).catch(() => {}), []);
  useEffect(() => onSymbolsChanged(list => setSymbols(list)), []);
  useEffect(() => { readSymbols(); }, [readSymbols]);

  useEffect(() => {
    try {
      const tabs = Object.fromEntries(TIMEFRAMES.map(tf => [tf, { vpConfig: tabStates[tf].vpConfig, oiMode: tabStates[tf].oiMode }]));
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        symbol, timeframe: activeTimeframe, tabs, showTrading, sidePanel, swingVisual, strategyView,
        cryptoSymbol: lastByMarket.current.crypto, stockSymbol: lastByMarket.current.stocks,
        indicators: sharedStates, indicatorMode, coinIndicators: coinStates,
        ...(TAB > 1 ? { indicatorsCustom: ownIndicators } : {}),
      }));
    } catch {
      // Sin almacenamiento la eleccion dura hasta cerrar la pagina
    }
  }, [symbol, activeTimeframe, tabStates, showTrading, sidePanel, swingVisual, sharedStates, indicatorMode, coinStates, ownIndicators, strategyView]);

  // Solo en desarrollo: acceso a los graficos desde la consola para revisarlos
  useEffect(() => {
    if (import.meta.env.DEV) {
      window.__suiteCharts = chartRefs;
      window.__suiteSwing = swingRef; // lo último que dio el servidor por marco
    }
  }, []);

  // Al volver al modulo o cambiar de marco el grafico se redibuja con su tamano real
  useEffect(() => {
    if (active) setTimeout(() => chartRefs.current[activeTimeframe]?.forceRedraw?.(), 50);
  }, [active, activeTimeframe, showTrading]);

  // Double Top/Bottom y Rejection solo piden sus patrones al activarse: en vivo se vuelven a pedir cada 5 minutos
  useEffect(() => {
    const timer = setInterval(() => {
      const tf = activeTimeframe;
      const current = chartRefs.current[tf]?.getIndicatorManager?.();
      if (!current) return;
      ['Double Top/Bottom', 'Rejection Patterns'].forEach(name => {
        const ind = current.indicators?.find(i => i.name === name);
        if (ind?.enabled && typeof ind.fetchData === 'function') {
          Promise.resolve(ind.fetchData()).then(() => chartRefs.current[tf]?.forceRedraw?.()).catch(() => {});
        }
      });
    }, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [activeTimeframe, symbol]);

  // Cerrar la lista de indicadores con un clic afuera
  useEffect(() => {
    if (!showList) return undefined;
    const close = (e) => { if (listRef.current && !listRef.current.contains(e.target)) setShowList(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [showList]);

  // Dibujos: los mismos en los cinco marcos y en la otra pestana, si mira la misma moneda. Durante un análisis
  // post-trade los gráficos muestran la capa del trade: los de la moneda (de otra pestaña) solo van al panel y al Swing
  const loadEverywhere = useCallback((list, except) => {
    if (!analysisRef.current) {
      TIMEFRAMES.forEach(tf => {
        if (tf !== except) chartRefs.current[tf]?.loadDrawings?.(list, true);
      });
    }
    setShapes(list);
    // Los rectángulos son las zonas del filtro VWAP del Swing: el servidor ya tiene los dibujos guardados
    swingVersionRef.current += 1;
    notifySwingChanged(symbolRef.current);
  }, []);
  const handleDrawingsChange = useCallback((list, sourceInterval) => {
    if (analysisRef.current) {
      // Lo dibujado en el análisis: ya quedó en la capa del trade; solo pasa a los otros marcos
      TIMEFRAMES.forEach(tf => {
        if (tf !== sourceInterval) chartRefs.current[tf]?.loadDrawings?.(list, true);
      });
      return;
    }
    loadEverywhere(list, sourceInterval);
    sendDrawings(symbol, list);
  }, [symbol, loadEverywhere]);
  useEffect(() => onDrawings((sym, list) => { if (sym === symbol) loadEverywhere(list); }), [symbol, loadEverywhere]);
  useEffect(() => {
    // Una respuesta que llega tarde, de la moneda anterior, no debe dejar sus cajas TP/SL en el panel de esta (03/12)
    let alive = true;
    setShapes([]);
    getJson(`/api/drawings/${symbol}`).then(d => alive && setShapes(d.shapes || [])).catch(() => {});
    return () => { alive = false; };
  }, [symbol]);

  const managerOf = (tf) => chartRefs.current[tf]?.getIndicatorManager?.() || null;
  const manager = () => managerOf(activeTimeframe);
  const applyToAll = (change) => {
    TIMEFRAMES.forEach(tf => {
      const current = managerOf(tf);
      if (!current) return;
      change(current);
      chartRefs.current[tf]?.forceRedraw?.();
    });
  };
  const redraw = () => chartRefs.current[activeTimeframe]?.forceRedraw?.();
  const setTab = (tf, change) => setTabStates(prev => ({ ...prev, [tf]: { ...prev[tf], ...change(prev[tf]) } }));
  // Un indicador vale para los cinco marcos: de todas las monedas, o solo de esta si cada una tiene los suyos. En las
  // pestañas 2 a 5, el primer cambio les da sus propios indicadores, a partir de los de la pestaña 1
  const takeOwnIndicators = () => {
    if (ownIndicators) return view;
    setOwnIndicators(true);
    setIndicatorMode(inherited.mode);
    setSharedStates(inherited.shared);
    setCoinStates(inherited.coin);
    return inherited;
  };
  const toggle = (name, value) => {
    const base = takeOwnIndicators();
    if (base.mode === 'coin') setCoinStates(prev => ({ ...prev, [symbol]: { ...(prev[symbol] || base.shared), [name]: value } }));
    else setSharedStates(prev => ({ ...prev, [name]: value }));
  };
  const changeIndicatorMode = (mode) => {
    takeOwnIndicators();
    setIndicatorMode(mode);
  };
  const followMainIndicators = () => {
    setInherited(mainIndicators());
    setOwnIndicators(false);
  };
  const closeSettings = () => setSettingsFor(null);
  const noop = useCallback(() => {}, []);
  const noTrades = useCallback(() => [], []);

  // Swing del servidor (paso 5, parte B): cada marco con el Swing encendido pide sus señales al servidor al cerrar su
  // vela, y otra vez si cambian las reglas, los dibujos o los VP Fixed. Mientras no llegan, el indicador no calcula
  // por su cuenta: lo haría con la vela en curso
  useEffect(() => {
    let alive = true;
    let busy = false;
    let sentRects = null;
    swingRef.current = {};
    const round = async () => {
      if (busy) return;
      busy = true;
      try {
        TIMEFRAMES.forEach(tf => {
          // Gráfico recién armado: lo último que dio el servidor, o nada mientras llega
          const st = swingRef.current[tf] || (swingRef.current[tf] = {});
          attachSwing(st, swingOf(managerOf(tf)), swingVisualRef.current);
        });
        const frames = TIMEFRAMES.filter(tf => currentStatesRef.current?.[SWING] && swingRef.current[tf]?.ind);
        if (!frames.length) return;
        // Los rectángulos de un VP Fixed no cuentan para el filtro VWAP: el servidor los sabe por la página
        const ids = profileRectIds(managerOf(frames[0]));
        if (ids.join('|') !== sentRects) {
          try {
            await saveProfileRects(symbol, ids);
            sentRects = ids.join('|');
            swingVersionRef.current += 1;
          } catch {
            // Se reintenta en la vuelta siguiente; mientras, el servidor usa la lista anterior
          }
        }
        for (const tf of frames) {
          if (!alive) return;
          const drew = await feedSwing(swingRef.current[tf], {
            symbol, tf, tfMs: TF_MS[tf], version: swingVersionRef.current, visual: swingVisualRef.current,
            keepRules: swingSavingRef.current, isAlive: () => alive,
          });
          if (drew) chartRefs.current[tf]?.forceRedraw?.();
        }
      } finally {
        busy = false;
      }
    };
    round();
    const timer = setInterval(round, 2000);
    return () => { alive = false; clearInterval(timer); };
  }, [symbol]);

  // Modal del Swing: las flechas quedan en la pestaña y las reglas en el servidor, para la moneda. Se guardan medio
  // segundo después del último cambio, así un deslizador no manda un pedido por paso
  const changeSwing = (next) => {
    const rules = pick(next, RULE_KEYS);
    const before = pick(swingOf(manager())?.getConfig?.(), RULE_KEYS);
    setSwingVisual(prev => ({ ...prev, ...pick(next, VISUAL_KEYS) }));
    applyToAll(m => swingOf(m)?.updateConfig(next));
    // Solo las flechas: nada que guardar en el servidor
    if (JSON.stringify(rules) === JSON.stringify(before) && !swingSavingRef.current) return;
    clearTimeout(swingSaveTimer.current);
    const sym = symbol;
    swingSavingRef.current = true;
    setSwingSave({ saving: true });
    swingSaveTimer.current = setTimeout(async () => {
      try {
        await saveSwingRules(sym, rules);
        swingVersionRef.current += 1;
        notifySwingChanged(sym);   // la Watchlist vuelve a pedir las señales de esta moneda
        setSwingSave({ savedAt: Date.now() });
      } catch (e) {
        setSwingSave({ error: e.message });
      } finally {
        swingSavingRef.current = false;
      }
    }, 500);
  };

  const openSettings = (name) => {
    if (!manager()) {
      alert('El gráfico todavía está cargando. Espera unos segundos e inténtalo de nuevo.');
      return;
    }
    setShowList(false);
    if (name === SWING) setSwingSave(null);
    setSettingsFor(name);
  };

  const addSymbol = async () => {
    const s = newSymbol.trim().toUpperCase();
    if (!s) return;
    setAddError('');
    try {
      const d = await postJson('/api/suite/symbols', { symbol: s });
      setSymbols(d.symbols);
      symbolsChanged(d.symbols); // la Watchlist y las otras pestañas la muestran al instante
      setSymbol(s);
      setAdding(false);
      setNewSymbol('');
    } catch (e) {
      setAddError(e.message);
    }
  };

  const renderSettings = () => {
    const current = settingsFor ? manager() : null;
    if (!current) return null;
    const state = tabStates[activeTimeframe];
    if (WILLIAMS_NAMES.includes(settingsFor)) {
      return (
        <WilliamsSettings
          symbol={symbol}
          which={settingsFor}
          indicator={current.getWilliamsHub()}
          onApply={(settings) => applyToAll(m => m.getWilliamsHub().setConfig(settings))}
          onClose={closeSettings}
        />
      );
    }
    if (settingsFor === 'Estructura SMC') {
      return (
        <SMCSettings
          symbol={symbol}
          indicator={current.getSMCIndicator()}
          onApply={(settings) => applyToAll(m => m.getSMCIndicator().updateConfig(settings))}
          onClose={closeSettings}
        />
      );
    }
    switch (settingsFor) {
      case 'Volume Profile':
        return (
          <ModalBox onClose={closeSettings}>
            <h3 style={{ marginTop: 0 }}>Volume Profile ({activeTimeframe})</h3>
            <VolumeProfileSettings
              config={state.vpConfig}
              onConfigChange={(next) => setTab(activeTimeframe, s => ({ vpConfig: { ...s.vpConfig, ...next } }))}
              onFixedRangeChange={(start, end) => setTab(activeTimeframe, () => ({ vpFixedRange: { start, end, applyToAll: false, symbol } }))}
              applyToAll={false}
              onApplyToAllChange={noop}
              currentSymbol={symbol}
            />
          </ModalBox>
        );
      case 'Range Detection':
        return <RangeDetectionSettings symbol={symbol} indicatorManager={current} candles={null} onClose={closeSettings} />;
      case 'Rejection Patterns':
        return (
          <RejectionPatternSettings
            symbol={symbol}
            indicatorManager={current}
            onConfigChange={(config) => { setRejectionConfig(config); applyToAll(m => m.updateRejectionPatternConfig(config)); }}
            onShowModeChange={(mode) => applyToAll(m => m.getRejectionPatternIndicator()?.setShowMode(mode))}
            onClose={closeSettings}
            initialConfig={rejectionConfig}
          />
        );
      case 'Support & Resistance':
        return <SupportResistanceSettings symbol={symbol} indicatorManager={current} onClose={closeSettings} />;
      case 'S&R v2':
        return (
          <SupportResistance2Settings
            symbol={symbol}
            indicatorManager={current}
            onConfigChange={config => applyToAll(m => m.supportResistance2Indicator?.updateConfig(config))}
            onClose={closeSettings}
          />
        );
      case 'VWAP':
        return (
          <ModalBox onClose={closeSettings} width={900}>
            <VWAPSettings
              config={current.getIndicatorConfig('VWAP') || {}}
              onConfigChange={async (newConfig) => {
                await current.applyConfig('VWAP', newConfig);
                const vwap = current.indicators.find(ind => ind.name === 'VWAP');
                if (vwap) {
                  vwap._lastCalculatedLength = 0;
                  vwap._calculationValid = false;
                }
                redraw();
              }}
              currentSymbol={symbol}
              interval={activeTimeframe}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      case 'Double Top/Bottom':
        return (
          <ModalBox onClose={closeSettings} width={900}>
            <DoubleTopBottomSettings
              symbol={symbol}
              initialConfig={current.getIndicatorConfig('Double Top/Bottom')}
              onConfigChange={async (newConfig) => {
                // Vale para los cinco marcos (comparten la configuración guardada de la moneda) y no lo enciende
                // ni lo apaga: eso lo decide la lista de indicadores
                await Promise.all(TIMEFRAMES.map(async tf => {
                  const m = managerOf(tf);
                  const ind = m?.indicators?.find(i => i.name === 'Double Top/Bottom');
                  if (!ind) return;
                  await m.applyConfig('Double Top/Bottom', { ...newConfig, enabled: ind.enabled });
                  chartRefs.current[tf]?.forceRedraw?.();
                }));
              }}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      case 'Swing Detector': {
        const info = swingRef.current[activeTimeframe]?.data;
        return (
          <ModalBox onClose={closeSettings} width={700}>
            <div className="suite-result" style={{ marginTop: 0, marginBottom: 10 }}>
              Las señales las calcula el servidor de la suite con las velas cerradas: lo que ves es lo que detecta. Los
              cambios se guardan en el servidor para {symbol}. No envía alertas.
              {info && (
                <div style={{ marginTop: 4 }}>
                  {info.detected_live
                    ? `El servidor vigila ${symbol} en vivo en ${frameName(info.detection_interval)} y anota cada señal.`
                    : `El servidor vigila en vivo en ${frameName(info.detection_interval)}: en este marco (${activeTimeframe}) las señales son solo para ver.`}
                </div>
              )}
              <div style={{ marginTop: 4 }}>
                Su filtro VWAP usa el VWAP de sesión con las bandas de fábrica y actúa aunque el indicador VWAP esté apagado.
              </div>
            </div>
            {swingSave?.saving && <div className="suite-result" style={{ marginTop: 0, marginBottom: 10 }}>Guardando…</div>}
            {swingSave?.savedAt && <div className="suite-result ok" style={{ marginTop: 0, marginBottom: 10 }}>Guardado en el servidor.</div>}
            {swingSave?.error && <div className="suite-result bad" style={{ marginTop: 0, marginBottom: 10 }}>No se guardó: {swingSave.error}</div>}
            <SwingDetectorSettings
              symbol={symbol}
              config={current.getIndicatorConfig('Swing Detector')}
              onConfigChange={changeSwing}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      }
      case 'OI-Volume Confluence':
        return (
          <ModalBox onClose={closeSettings} width={700}>
            <OIVolumeConfluenceSettings
              config={current.getIndicatorConfig('OI-Volume Confluence') || {}}
              onConfigChange={async (newConfig) => { await current.applyConfig('OI-Volume Confluence', newConfig); redraw(); }}
              currentSymbol={symbol}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      case 'Order Flow':
        return (
          <OrderFlowSettings
            symbol={symbol}
            indicator={current.getOrderFlowIndicator()}
            activeTimeframe={activeTimeframe}
            onApply={(settings) => applyToAll(m => m.getOrderFlowIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'FVG':
        return (
          <FVGSettings
            symbol={symbol}
            indicator={current.getFVGIndicator()}
            onApply={(settings) => applyToAll(m => m.getFVGIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'EMA':
        return (
          <EMASettings
            symbol={symbol}
            indicator={current.getEMAIndicator()}
            onApply={(settings) => applyToAll(m => m.getEMAIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Rangos horizontales':
        return (
          <HorizontalRangesSettings
            symbol={symbol}
            indicator={current.getHorizontalRangesIndicator()}
            onApply={(settings) => applyToAll(m => m.getHorizontalRangesIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'VP Periodic':
        return (
          <VPPeriodicSettings
            symbol={symbol}
            indicator={current.getVPPeriodicIndicator()}
            onApply={(settings) => applyToAll(m => m.getVPPeriodicIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Volumen de Respuesta':
        return (
          <ResponseVolumeSettings
            symbol={symbol}
            indicator={current.getResponseVolumeIndicator()}
            onApply={(settings) => applyToAll(m => m.getResponseVolumeIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Contexto OI':
        return (
          <OIContextSettings
            symbol={symbol}
            indicator={current.getOIContextIndicator()}
            onApply={(settings) => applyToAll(m => m.getOIContextIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Lector VPA':
        return (
          <VPASettings
            symbol={symbol}
            indicator={current.getVPAIndicator()}
            onApply={(settings) => applyToAll(m => m.getVPAIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Liquidaciones':
        return (
          <LiquidationsSettings
            symbol={symbol}
            indicator={current.getLiquidationsIndicator()}
            onApply={(settings) => applyToAll(m => m.getLiquidationsIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Elementos OF':
        return (
          <OrderFlowElementsSettings
            symbol={symbol}
            indicator={current.getOFElementsIndicator()}
            onApply={(settings) => applyToAll(m => m.getOFElementsIndicator().updateConfig(settings))}
            onClose={closeSettings}
            onOpenSetups={() => setSettingsFor('Setups')}
          />
        );
      case 'Setups':
        return (
          <OrderFlowSetupsSettings
            symbol={symbol}
            indicator={current.getOFElementsIndicator()}
            onApply={(config) => applyToAll(m => m.getOFElementsIndicator().setSetupsConfig(config))}
            onClose={closeSettings}
          />
        );
      default:
        return null;
    }
  };

  const states = currentStates;
  const listed = Object.entries(states).filter(([name]) => market !== 'stocks' || !STOCK_HIDDEN.includes(name));
  const enabledCount = Object.values(chartStates).filter(Boolean).length;
  const newTheme = isNewTheme();
  const stocksOn = market === 'stocks';
  const stockNames = [...(stockList?.nucleo || []), ...(stockList?.velas || [])];

  // Con acciones también (fase 5, 01/12): la cocina evalúa sus velas en diferido y las arma en el servidor
  const kitchenOn = showTrading && sidePanel === 'kitchen' && !!KITCHEN_TF[activeTimeframe];
  kitchenOnRef.current = kitchenOn;
  return (
    <div className="backtesting-container">
      <DrawingSidebar
        selectedTool={currentTool}
        onToolChange={setCurrentTool}
        onUndo={() => chartRefs.current[activeTimeframe]?.undo?.()}
        onRedo={() => chartRefs.current[activeTimeframe]?.redo?.()}
        onClearAll={() => {
          if (window.confirm(`¿Seguro que quieres borrar todos los dibujos de ${symbol}? Se borran en todos los marcos y en la otra pestaña.`)) {
            chartRefs.current[activeTimeframe]?.clearAll?.();
          }
        }}
        isCollapsed={sidebarCollapsed}
        isHidden={sidebarHidden}
        onToggleCollapse={() => {
          if (sidebarHidden) {
            setSidebarHidden(false);
            setSidebarCollapsed(false);
          } else if (sidebarCollapsed) {
            setSidebarHidden(true);
          } else {
            setSidebarCollapsed(true);
          }
        }}
      />
      {(sidebarHidden || sidebarCollapsed) && (
        <button
          className="btn-show-drawing-sidebar"
          onClick={() => { setSidebarHidden(false); setSidebarCollapsed(false); }}
          title="Mostrar la barra de dibujo"
        >
          {newTheme ? <Icon name="pencil" size={16} /> : '🖌'}
        </button>
      )}

      <div className="backtesting-header compact">
        <div className="header-left">
          <span className="app-title">📊</span>
          <select className="suite-select" value={market} onChange={(e) => changeMarket(e.target.value)} aria-label="Mercado"
            title="Cripto (Bybit, en vivo) o acciones de EE. UU. (Alpaca, en diferido: 17.5 minutos atrás)">
            <option value="crypto">Cripto</option>
            <option value="stocks">Acciones</option>
          </select>
          <select className="suite-select symbol-select" value={symbol} onChange={(e) => setSymbol(e.target.value)} aria-label={stocksOn ? 'Acción' : 'Moneda'}>
            {stocksOn ? (
              <>
                {stockList?.nucleo?.length > 0 && (
                  <optgroup label="Núcleo (con order flow)">
                    {stockList.nucleo.map(s => <option key={s} value={s}>{s}</option>)}
                  </optgroup>
                )}
                {stockList?.velas?.length > 0 && (
                  <optgroup label="Solo velas">
                    {stockList.velas.map(s => <option key={s} value={s}>{s} · solo velas</option>)}
                  </optgroup>
                )}
                {!stockNames.includes(symbol) && <option value={symbol}>{symbol} · del scanner</option>}
              </>
            ) : (
              <>
                {symbols.map(s => <option key={s} value={s}>{s}</option>)}
                {/* Una moneda abierta desde el scanner de la Watchlist (22/11) que no es de la suite: sin grabar su libro ni su cinta */}
                {symbol && symbols.length > 0 && !symbols.includes(symbol) && <option value={symbol}>{symbol} · sin grabar</option>}
              </>
            )}
          </select>
          {stocksOn ? null : adding ? (
            <span className="suite-add">
              <input
                autoFocus
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') addSymbol(); if (e.key === 'Escape') setAdding(false); }}
                placeholder="Ej: LINKUSDT"
                aria-label="Moneda nueva"
              />
              <button type="button" className="btn-action-compact" onClick={addSymbol}>Agregar</button>
              <button type="button" className="btn-action-compact" onClick={() => { setAdding(false); setAddError(''); }}>×</button>
              {addError && <span className="suite-add-error">{addError}</span>}
            </span>
          ) : (
            <button type="button" className="btn-action-compact" onClick={() => setAdding(true)} title="Agregar una moneda de Bybit">+</button>
          )}
          {TAB > 1 && <span className="current-time-compact">Pestaña {TAB}</span>}
          {/* Con una acción, el reloj en diferido en lugar de los puntos de la grabación de cripto y del bot (no aplican) */}
          {stocksOn ? <StockClockLabel /> : <StatusDots onOpenBot={onOpenBot} />}
        </div>

        <div className="header-center">
          <TimeframeTabs activeTimeframe={activeTimeframe} onTabChange={setActiveTimeframe} compact={true} tabs={FRAME_TABS} />
        </div>

        <div className="header-right">
          <TabsMenu onModule={onModule} buttonClass="btn-action-compact theme-settings-btn">
            {newTheme ? <><Icon name="layers" size={15} /><span>Pestañas</span></> : '🗗'}
          </TabsMenu>
          {onOpenWatchlist && (
            <button className="btn-action-compact theme-settings-btn" onClick={onOpenWatchlist} title="Watchlist: todas las monedas en una cuadrícula">
              {newTheme ? <><Icon name="rect" size={15} /><span>Watchlist</span></> : '▦'}
            </button>
          )}
          {!stocksOn && (
            <button className="btn-action-compact theme-settings-btn" onClick={openMap} title="Mapa de liquidez del libro grabado, en otra pestaña: este gráfico no cambia">
              {newTheme ? <><Icon name="profile" size={15} /><span>Mapa</span></> : '▤'}
            </button>
          )}
          {mapNote && <span className="suite-add-error">{mapNote}</span>}
          <button className="btn-action-compact theme-settings-btn" onClick={onOpenBot} title="Bot: estado, configuración y riesgo">
            {newTheme ? <><Icon name="sliders" size={15} /><span>Bot</span></> : '🤖'}
          </button>
          <button className="btn-action-compact theme-settings-btn" onClick={onOpenTheme} title="Estilo y colores">
            {newTheme ? <><Icon name="palette" size={15} /><span>Estilo</span></> : '🎨'}
          </button>
          <div className="indicator-selector-compact" ref={listRef}>
            <button
              className="btn-action-compact indicators"
              onClick={() => setShowList(open => !open)}
              title="Indicadores"
              style={{ background: enabledCount > 0 ? '#4CAF50' : 'transparent', padding: '4px 8px' }}
            >
              {newTheme ? <><Icon name="layers" size={15} /><span>Indicadores {enabledCount}</span></> : `📊 (${enabledCount})`}
            </button>
            {showList && (
              <div
                className="indicator-list-panel"
                style={{
                  position: 'absolute', top: '100%', right: 0, marginTop: 5, background: 'white', border: '1px solid #ccc',
                  borderRadius: 4, padding: 10, minWidth: 250, width: 'min(520px, calc(100vw - 24px))', maxHeight: 'calc(100vh - 56px)', overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 1000,
                }}
              >
                <h4 style={{ margin: '0 0 6px 0', fontSize: 14, color: '#333' }}>Indicadores ({view.mode === 'coin' ? symbol : 'todas las monedas'})</h4>
                {TAB > 1 && (
                  <div style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>
                    {ownIndicators ? (
                      <>
                        Propios de esta pestaña.{' '}
                        <button type="button" onClick={followMainIndicators} style={{ fontSize: 11, padding: '1px 6px', cursor: 'pointer' }}>
                          Usar los de la pestaña 1
                        </button>
                      </>
                    ) : 'Los de la pestaña 1, al día. Si cambias uno, esta pestaña tendrá los suyos.'}
                  </div>
                )}
                <select
                  value={view.mode}
                  onChange={(e) => changeIndicatorMode(e.target.value)}
                  aria-label="Indicadores por moneda"
                  style={{ width: '100%', padding: '3px 4px', fontSize: 12, marginBottom: 4, border: '1px solid #ccc', borderRadius: 3, background: '#fff', color: '#333' }}
                >
                  <option value="shared">Los mismos en todas las monedas</option>
                  <option value="coin">Propios de cada moneda</option>
                </select>
                <div style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>
                  Valen para los cinco marcos.{view.mode === 'coin' && !view.coin[symbol] ? ' Esta moneda usa los comunes hasta que cambies uno.' : ''}
                </div>
                {/* Dos columnas (21/11/2026): con los indicadores de Williams y SMC la lista era muy larga */}
                <div style={{ columnCount: 2, columnGap: 16 }}>
                {listed.map(([name, enabled]) => (
                  <label key={name} style={{ display: 'block', padding: '6px 0', cursor: 'pointer', fontSize: 13, color: '#333', breakInside: 'avoid' }}>
                    <input type="checkbox" checked={enabled} onChange={(e) => toggle(name, e.target.checked)} style={{ marginRight: 8 }} />
                    {name}
                    {name === 'Open Interest' && enabled && (
                      <select
                        value={tabStates[activeTimeframe].oiMode}
                        onChange={(e) => setTab(activeTimeframe, () => ({ oiMode: e.target.value }))}
                        onClick={(e) => e.stopPropagation()}
                        style={{ marginLeft: 8, padding: '2px 4px', fontSize: 11, border: '1px solid #ccc', borderRadius: 3, background: '#f5f5f5', color: '#333' }}
                      >
                        <option value="histogram">Histogram</option>
                        <option value="cumulative">Cumulative</option>
                        <option value="flow">Flow</option>
                      </select>
                    )}
                    {WITH_SETTINGS.has(name) && (
                      <span
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); openSettings(name); }}
                        style={{ marginLeft: 8, cursor: 'pointer', fontSize: 12, opacity: 0.7 }}
                        title={`Configurar ${name}`}
                      >
                        {/* En línea con el nombre: el ícono es un bloque y bajaba a una línea propia */}
                        {newTheme ? <Icon name="sliders" size={13} style={{ display: 'inline-block', verticalAlign: '-2px' }} /> : '⚙️'}
                      </span>
                    )}
                  </label>
                ))}
                </div>
                <button
                  type="button"
                  onClick={() => TIMEFRAMES.forEach(tf => chartRefs.current[tf]?.resetPanels?.())}
                  style={{ width: '100%', marginTop: 8, padding: '4px 8px', fontSize: 11, color: '#333', background: '#f5f5f5', border: '1px solid #ccc', borderRadius: 3, cursor: 'pointer' }}
                >
                  Restablecer orden y altura de paneles
                </button>
                <div style={{ fontSize: 11, color: '#666', marginTop: 6 }}>
                  {stocksOn
                    ? 'Acciones: todo llega hasta el reloj en diferido (17.5 minutos atrás). Footprints y Elementos OF solo en el núcleo; sin interés abierto, liquidaciones ni Swing.'
                    : 'Los footprints llegan hasta el último minuto guardado (cerca de 1 minuto atrás).'}
                </div>
              </div>
            )}
          </div>
          <button
            className="btn-action-compact"
            onClick={() => setShowTrading(v => !v)}
            title={stocksOn ? (showTrading ? 'Ocultar la cinta' : 'Mostrar la cinta')
              : (showTrading ? 'Ocultar el panel de trading' : 'Mostrar el panel de trading')}
          >
            {showTrading ? '⟩' : '⟨'}
          </button>
          {/* Ayuda de esta pantalla, arriba a la derecha (03/12/2026) */}
          <HelpButton app="suite" screen="suite:chart" className="btn-action-compact theme-settings-btn">
            {newTheme ? <><HelpIcon size={15} /><span>Ayuda</span></> : '❔'}
          </HelpButton>
        </div>
      </div>

      <div className="backtesting-main-wrapper" style={{ position: 'relative', display: 'flex' }}>
        <div
          className={`backtesting-main chart-with-sidebar ${sidebarCollapsed ? 'sidebar-collapsed' : ''} ${sidebarHidden ? 'sidebar-hidden' : ''}`}
          style={{ flex: 1, display: 'flex', position: 'relative' }} // la barra del trade y los avisos se centran sobre el gráfico, no bajo la barra de dibujo
        >
          <div className="timeframes-container" ref={chartsBoxRef}>
            {TIMEFRAMES.filter(tf => !CALENDAR_TFS.includes(tf) || openedTfs.has(tf)).map(tf => (
              <div key={tf} className="timeframe-panel" style={{ display: activeTimeframe === tf ? 'block' : 'none' }}>
                <MiniChart
                  ref={el => { chartRefs.current[tf] = el; }}
                  key={`${symbol}-${tf}`}
                  minimalButtons // 04/12: sobre el gráfico solo «VP fijo»
                  symbol={symbol}
                  interval={tf}
                  days={DAYS[tf]}
                  isActive={active && activeTimeframe === tf}
                  indicatorStates={chartStates}
                  backtestingMode={false}
                  vpConfig={tabStates[tf].vpConfig}
                  vpFixedRange={tabStates[tf].vpFixedRange}
                  oiMode={tabStates[tf].oiMode}
                  rejectionPatternConfig={rejectionConfig}
                  onOpenVpSettings={() => openSettings('Volume Profile')}
                  onOpenRangeDetectionSettings={() => openSettings('Range Detection')}
                  onOpenRejectionPatternSettings={() => openSettings('Rejection Patterns')}
                  onOpenSupportResistanceSettings={() => openSettings('Support & Resistance')}
                  onOpenVWAPSettings={() => openSettings('VWAP')}
                  onOpenDoubleTopBottomSettings={() => openSettings('Double Top/Bottom')}
                  onOpenSwingDetectorSettings={() => openSettings('Swing Detector')}
                  onOpenOIVolumeConfluenceSettings={() => openSettings('OI-Volume Confluence')}
                  currentTool={currentTool}
                  onToolChange={setCurrentTool}
                  getTradeBoundaries={noTrades}
                  getTradeBoxes={getTradeBoxes}
                  getTradeBands={getKitchenBands}
                  onPickCandle={kitchenOn && activeTimeframe === tf && !analysis ? handleKitchenPick : null}
                  getPositionLines={getPositionLines}
                  onPositionAction={handlePositionAction}
                  chosenStyle="numbers"
                  chosenItems={analysisItems}
                  levelsKey={kitchenOn && !analysis ? kitchenLevelsKey : null}
                  drawingsSource={analysisSource}
                  onRequestPause={noop}
                  onRequestTimeChange={noop}
                  onDrawingsChange={handleDrawingsChange}
                />
              </div>
            ))}
          </div>
          {focusedTrade && focusedTrade.symbol === symbol && (
            <div className="suite-result ok" style={{ position: 'absolute', bottom: 8, left: '50%', transform: 'translateX(-50%)', zIndex: 60, background: 'var(--t-chart, #fff)', marginTop: 0, width: 'max-content', maxWidth: '94%' }}>
              {analysis ? 'Análisis post-trade' : 'Trade del journal'}: {focusedTrade.side === 'Buy' ? 'LONG' : 'SHORT'} {focusedTrade.symbol}
              {focusedTrade.pnl !== null && focusedTrade.pnl !== undefined ? ` · ${focusedTrade.pnl >= 0 ? '+' : '−'}${Math.abs(focusedTrade.pnl).toFixed(2)} USD` : ''}
              {!analysis && (
                <>
                  {' '}<button type="button" className="suite-btn" onClick={() => setAnalysis(focusedTrade)}
                    title="Dibujar sobre el trade (por ejemplo sus conclusiones) y guardar una imagen en su journal. Lo dibujado queda en el trade, no en el gráfico de la moneda">
                    Análisis post-trade
                  </button>
                </>
              )}
              {analysis && (
                <>
                  {' '}<input type="text" className="suite-input" style={{ width: 220 }} maxLength={4000} placeholder="Conclusión (opcional)"
                    value={analysisNote} onChange={(e) => setAnalysisNote(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') saveAnalysisImage(); }} />
                  {' '}<button type="button" className="suite-btn" disabled={analysisBusy} onClick={saveAnalysisImage}>
                    {analysisBusy ? 'Guardando…' : 'Guardar imagen en el journal'}
                  </button>
                  {' '}<button type="button" className="suite-btn" onClick={endAnalysis}>Terminar análisis</button>
                </>
              )}
              {' '}<button type="button" className="suite-btn" onClick={leaveFocus}>Quitar</button>
              {onBackToJournal && (
                <>
                  {' '}<button type="button" className="suite-btn" onClick={backToJournal}
                    title="Vuelve al journal con este trade abierto. Quita el trade del gráfico; lo dibujado en su análisis ya quedó guardado">
                    Volver al journal
                  </button>
                </>
              )}
              {analysis && (
                <div style={{ fontSize: 11, opacity: 0.8, marginTop: 4 }}>
                  Lo que dibujes queda en este trade, no en el gráfico de la moneda, y vuelve al abrir su análisis otra vez. Los números son lo elegido para él.
                </div>
              )}
            </div>
          )}
          {positionNotice && (
            <div
              className={`suite-result ${positionNotice.ok ? 'ok' : 'bad'}`}
              style={{ position: 'absolute', top: 6, left: '50%', transform: 'translateX(-50%)', zIndex: 60, maxWidth: 560, background: 'var(--t-chart, #fff)', marginTop: 0 }}
              onClick={() => setPositionNotice(null)}
            >
              {positionNotice.message}
            </div>
          )}
        </div>

        {stocksOn ? (
          // Acciones (fase 3, 01/12): el panel de trading SIMULADO (trading, posición y la cinta del núcleo). Las órdenes
          // van al simulador de la suite, que las llena con los trades reales que siguen al reloj; nunca al bot de Bybit
          // La cocina con acciones (fase 5): la misma pestaña, en diferido; sus órdenes semiautomáticas van al simulador
          <div className={`backtesting-sidebar ${showTrading ? '' : 'hidden'}`} style={{ width: showTrading ? (sidePanel === 'kitchen' ? 380 : 340) : 0 }}>
            <div className="sidebar-tabs">
              <button className={`tab-btn ${sidePanel === 'trading' ? 'active' : ''}`} onClick={() => setSidePanel('trading')}>Panel de trading</button>
              <button className={`tab-btn ${sidePanel === 'kitchen' ? 'active' : ''}`} onClick={() => setSidePanel('kitchen')}
                title="La cocina de estrategias de App 1 con esta acción, en diferido: armarla en el servidor, que la evalúa al cierre de cada vela">Cocina</button>
            </div>
            {showTrading && (
              <div style={{ display: sidePanel === 'trading' ? 'contents' : 'none' }}>
                <StockTradingPanel symbol={symbol} shapes={shapes} active={active && sidePanel === 'trading'} onClose={() => setShowTrading(false)}
                  onDecision={handleSimDecision} tapeMin={tapeMin} onTapeMin={setTapeMin} />
              </div>
            )}
            {sidePanel === 'kitchen' && showTrading && (
              <div className="sidebar-content">
                {KITCHEN_TF[activeTimeframe]
                  ? (strategyView && !strategyDoc
                    ? <div className="price-hint" style={{ margin: 10 }}>Leyendo la estrategia guardada…</div>
                    : <KitchenLive symbol={symbol} timeframe={activeTimeframe} getChart={getActiveChart} picked={kitchenPick}
                        onBands={handleKitchenBands} shapes={shapes} onOpenLights={onOpenLights}
                        strategy={strategyDoc} onDropStrategy={() => setStrategyView(null)} onLevelsKey={setKitchenLevelsKey} />)
                  : <div className="price-hint" style={{ margin: 10 }}>La cocina trabaja en 1m, 5m, 15m, 1h y 4h: elige uno de esos marcos.</div>}
              </div>
            )}
          </div>
        ) : (
        <div className={`backtesting-sidebar ${showTrading ? '' : 'hidden'}`} style={{ width: showTrading ? (sidePanel === 'kitchen' ? 380 : 340) : 0 }}>
          <div className="sidebar-tabs">
            <button className={`tab-btn ${sidePanel === 'trading' ? 'active' : ''}`} onClick={() => setSidePanel('trading')}>Panel de trading</button>
            <button className={`tab-btn ${sidePanel === 'kitchen' ? 'active' : ''}`} onClick={() => setSidePanel('kitchen')}
              title="La cocina de estrategias de App 1, en vivo: armar una estrategia con clics en el gráfico, guardarla y armarla en el servidor">Cocina</button>
          </div>
          <div style={{ display: sidePanel === 'trading' ? 'contents' : 'none' }}>
            <TradingPanel symbol={symbol} shapes={shapes} onClose={() => setShowTrading(false)} onDecision={handleDecision} />
          </div>
          {sidePanel === 'kitchen' && showTrading && (
            <div className="sidebar-content">
              {KITCHEN_TF[activeTimeframe]
                ? (strategyView && !strategyDoc
                  ? <div className="price-hint" style={{ margin: 10 }}>Leyendo la estrategia guardada…</div>
                  : <KitchenLive symbol={symbol} timeframe={activeTimeframe} getChart={getActiveChart} picked={kitchenPick}
                      onBands={handleKitchenBands} shapes={shapes} onOpenLights={onOpenLights}
                      strategy={strategyDoc} onDropStrategy={() => setStrategyView(null)} onLevelsKey={setKitchenLevelsKey} />)
                : <div className="price-hint" style={{ margin: 10 }}>La cocina trabaja en 1m, 5m, 15m, 1h y 4h: elige uno de esos marcos.</div>}
            </div>
          )}
        </div>
        )}
      </div>

      {settingsFor && renderSettings()}
      {offscreenJob && (
        <OffscreenCapture
          key={offscreenJob.id}
          job={offscreenJob}
          size={offscreenJob.size}
          tabState={{ ...tabStates[offscreenJob.tf], indicatorStates: offscreenStates }}
          swingVisual={swingVisual}
          rejectionConfig={rejectionConfig}
          onDone={finishOffscreen}
        />
      )}
    </div>
  );
}
