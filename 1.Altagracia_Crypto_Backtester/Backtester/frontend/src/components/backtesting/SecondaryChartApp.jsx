import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MiniChart from '../MiniChart';
import { API_BASE_URL } from '../../config.js';
import { useUiTheme } from '../useUiTheme.js';
import { isBlind, maskDate, setBlindAnchor, setBlindScale } from './blindClock.js';
import { withoutSubdivisions } from './marketData';
import { HEARTBEAT_MS, openReplayChannel, replayBasics, reportOf, sameBasics, secondaryChartUrl } from './replayChannel.js';
import { createFollower, createSourcePicker } from './replayFollower.js';
import { TF_MS, lastClosedIndex } from './replayClock';
import { strategyAccount } from './accounts.js';
import { focusTrades } from './focus.js';
import VolumeProfileSettings from '../VolumeProfileSettings';
import RangeDetectionSettings from '../RangeDetectionSettings';
import RejectionPatternSettings from '../RejectionPatternSettings';
import SupportResistanceSettings from '../SupportResistanceSettings';
import SupportResistance2Settings from '../SupportResistance2Settings';
import VWAPSettings from '../VWAPSettings';
import DoubleTopBottomSettings from '../DoubleTopBottomSettings';
import SwingDetectorSettings from '../SwingDetectorSettings';
import OIVolumeConfluenceSettings from '../OIVolumeConfluenceSettings';
import OrderFlowSettings from '../OrderFlowSettings';
import FVGSettings from '../FVGSettings';
import EMASettings from '../EMASettings';
import HorizontalRangesSettings from '../HorizontalRangesSettings';
import LiquidationsSettings from '../LiquidationsSettings';
import OrderFlowElementsSettings from '../OrderFlowElementsSettings';
import OrderFlowSetupsSettings from '../OrderFlowSetupsSettings';
import VPPeriodicSettings from '../VPPeriodicSettings';
import ResponseVolumeSettings from '../ResponseVolumeSettings';
import OIContextSettings from '../OIContextSettings';
import VPASettings from '../VPASettings';
import WilliamsSettings from '../WilliamsSettings';
import SMCSettings from '../SMCSettings';
import { WILLIAMS_NAMES } from '../indicators/williams.js';
import { evaluateKitchen, fetchStrategies } from '../kitchen/kitchenApi.js';
import { kitchenBands, pageIndicators, strategyIndicators } from '../kitchen/kitchenDoc.js';
import { KitchenRunner } from '../kitchen/kitchenRunner.js';
import { strategyLevelsKey } from '../indicators/analysisLevels.js';
import '../../backtesting_styles.css'; // El gráfico llena su panel, como en la principal

/**
 * Segundo gráfico (?grafico=2): otra pestaña que sigue la reproducción de la principal, con su propio
 * marco e indicadores, para no saturar el gráfico principal. No tiene reloj ni órdenes: la hora, el
 * símbolo, la fecha oculta y las líneas de los trades llegan de la principal por BroadcastChannel.
 * Las velas salen del caché del navegador que guardó la principal (IndexedDB), o del backend.
 * Lo que se elige aquí para el análisis llega a la orden de la principal (analysisLevels usa localStorage).
 *
 * La principal informa la hora de su pantalla unas 9 veces por segundo. Aquí la hora avanza en cada cuadro
 * de la pantalla, minuto a minuto, sin pasar nunca de la última informada (replayFollower.js): así las
 * velas se ven formar también a 10000x, donde cada informe trae 19 minutos de golpe.
 *
 * Cada indicador tiene su ⚙️ con los mismos modales de la principal. Lo que se cambia aquí queda solo en
 * este gráfico (secondaryStorage.js guarda esas claves aparte); mientras no se cambie, usa lo de la principal.
 */

const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h'];
const MAX_DAYS = { '1m': 730, '5m': 1825, '15m': 1825, '1h': 1825, '4h': 1825 };
const SETTINGS_KEY = 'app1_grafico2';
// ?grafico=2&estrategia=<id>&v=<versión> (28/11): el gráfico de una estrategia de la cocina, abierto desde la pestaña Cocina.
// Enciende los indicadores que usa (se suman a los de este gráfico) y muestra lo resaltado de esa estrategia. Desde el
// 02/12 también sus filas bajo las velas (contexto, zona, cada paso y la señal), en el marco de este gráfico, y solo los
// trades de su cuenta: lo mismo que el gráfico principal con esa estrategia en la pestaña Cocina
const STRATEGY_ASKED = (() => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const id = params.get('estrategia');
  return id ? { id, v: Number(params.get('v')) || null } : null;
})();
const DAY_MS = 86400000;

// Los mismos indicadores que ofrece la principal, apagados salvo el volumen
const INDICATORS = [
  'Volume Delta', 'Volume Profile', 'CVD', 'Open Interest', 'OI-Volume Confluence', 'Contexto OI', 'Order Flow', 'FVG', 'EMA', 'VP Periodic',
  'Volumen de Respuesta', 'Lector VPA', 'Liquidaciones', 'Elementos OF', 'VWAP', 'Range Detection', 'Rangos horizontales', 'Rejection Patterns',
  'Double Top/Bottom', 'Support & Resistance', 'S&R v2', 'Swing Detector', 'Estructura SMC', 'Alligator', 'Fractales', 'Tres sabios', 'Zonas de Williams', 'AO', 'AC', 'Gator', 'MFI'
];
const DEFAULT_ON = new Set(['Volume Delta']);

// Indicadores con modal de ajustes (los mismos que en la principal)
const WITH_SETTINGS = new Set([
  'Volume Profile', 'Range Detection', 'Rejection Patterns', 'Support & Resistance', 'S&R v2', 'VWAP',
  'Double Top/Bottom', 'Swing Detector', 'OI-Volume Confluence', 'Contexto OI', 'Order Flow', 'FVG', 'EMA', 'VP Periodic',
  'Volumen de Respuesta', 'Lector VPA', 'Liquidaciones', 'Elementos OF', 'Rangos horizontales', 'Estructura SMC', 'Alligator', 'Fractales', 'Tres sabios', 'Zonas de Williams', 'AO', 'AC', 'Gator', 'MFI'
]);

/** Fondo y caja de los modales que no traen la suya */
const ModalBox = ({ onClose, width = 600, children }) => (
  <div
    className="modal-overlay"
    onClick={onClose}
    style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3000 }}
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

const DEFAULT_VP_CONFIG = {
  mode: 'dynamic', rowCount: 100, valueAreaPercent: 70, hideWhenFixedRanges: false, showPOC: true, showVAH: true, showVAL: true
};

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento la elección dura hasta cerrar la pestaña
  }
}

/** Las velas que guardó la principal en el navegador, o null */
export function cachedMarketData(symbol) {
  return new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open('backtestingCache', 1);
    } catch {
      resolve(null);
      return;
    }
    request.onerror = () => resolve(null);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('marketData')) {
        const store = db.createObjectStore('marketData', { keyPath: 'symbol' });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('marketData')) {
        resolve(null);
        return;
      }
      const get = db.transaction(['marketData'], 'readonly').objectStore('marketData').get(symbol);
      get.onsuccess = () => resolve(get.result ? withoutSubdivisions(get.result.data) : null);
      get.onerror = () => resolve(null);
    };
  });
}

// La hora del encabezado cambia en cada cuadro al reproducir: el formato se arma una sola vez
const TIME_FORMAT = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
});
const formatTime = (time) => (isBlind() ? maskDate(time) : TIME_FORMAT.format(new Date(time)));

// Con miles de velas a la vista un dibujo tarda decenas de ms. La hora avanza entonces cada varios cuadros,
// para que dibujar no ocupe más de 2/5 del tiempo y el mouse siga respondiendo
const DRAW_HEADROOM = 2.5;
const MAX_COMMIT_GAP_MS = 250;

// ?grafico=2&medir=1 muestra en el encabezado cuántas veces por segundo llega la hora y cuántas se dibuja
const MEASURING = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('medir') === '1';
// Las filas de la estrategia (02/12): si el backend no respondió, se vuelve a preguntar tras esto
const ERROR_RETRY_MS = 5000;

const SecondaryChartApp = () => {
  useUiTheme();
  const saved = useMemo(loadSettings, []);
  const [replay, setReplay] = useState(null); // Símbolo, inicio y fecha oculta de la principal: cambian poco
  const [shownTime, setShownTime] = useState(null); // Hora que se dibuja: la fija el seguidor en cada cuadro
  const [market, setMarket] = useState(null); // { symbol, data }: las velas, con el símbolo al que pertenecen
  const [measure, setMeasure] = useState(null);
  const [status, setStatus] = useState('Esperando a la pestaña principal…');
  const [timeframe, setTimeframe] = useState(TIMEFRAMES.includes(saved.timeframe) ? saved.timeframe : '1h');
  const [indicatorStates, setIndicatorStates] = useState(() => Object.fromEntries(
    INDICATORS.map(name => [name, saved.indicators?.[name] ?? DEFAULT_ON.has(name)])
  ));
  const [showList, setShowList] = useState(false);
  const [strategy, setStrategy] = useState(STRATEGY_ASKED);   // { id, v, name, missing }: la estrategia de este gráfico
  useEffect(() => {
    if (!STRATEGY_ASKED) return undefined;
    let alive = true;
    fetchStrategies().then(data => {
      if (!alive) return;
      const item = (data?.list || []).find(entry => entry.id === STRATEGY_ASKED.id);
      const version = item?.versions?.find(entry => entry.v === STRATEGY_ASKED.v) || item?.versions?.[item.versions.length - 1];
      if (!item || !version) { setStrategy({ ...STRATEGY_ASKED, missing: true }); return; }
      setStrategy({ id: item.id, v: version.v, name: item.name, doc: version.doc });
      const wanted = strategyIndicators(version.doc).filter(name => INDICATORS.includes(name));
      if (wanted.length) setIndicatorStates(states => ({ ...states, ...Object.fromEntries(wanted.map(name => [name, true])) }));
    }).catch(() => { if (alive) setStrategy({ ...STRATEGY_ASKED, missing: true }); });
    return () => { alive = false; };
  }, []);
  const dropStrategy = () => {
    setStrategy(null);
    try { window.history.replaceState(null, '', secondaryChartUrl()); } catch { /* Solo es la dirección */ }
  };
  const [settingsFor, setSettingsFor] = useState(null); // Indicador cuyo modal está abierto
  const [vpConfig, setVpConfig] = useState(() => ({ ...DEFAULT_VP_CONFIG, ...(saved.vpConfig || {}) }));
  const [vpFixedRange, setVpFixedRange] = useState(null);
  const [rejectionConfig, setRejectionConfig] = useState(null);
  const [currentTool, setCurrentTool] = useState('select');
  const loadedSymbol = useRef(null);
  const channelRef = useRef(null);
  const timeframeRef = useRef(timeframe);
  const tradesRef = useRef([]);
  const boxesRef = useRef([]);
  const chartRef = useRef(null);
  // Lo que no pasa por React: el seguidor de la hora, la principal que se sigue y el cuadro pedido
  const followRef = useRef(null);
  if (!followRef.current) {
    followRef.current = {
      follower: createFollower(), picker: createSourcePicker(),
      basics: null, drawn: '', shown: null, frame: 0, committedAt: 0, reports: 0, commits: 0
    };
  }
  // Las filas de la estrategia (02/12): su corredor solo para mirar, lo último que se armó para el gráfico y la cuenta en foco
  const viewerRef = useRef(null);
  const viewCacheRef = useRef({ runner: null, result: null, last: null, view: null });
  const shownRef = useRef(null);
  shownRef.current = shownTime;
  const marketRef = useRef(null);
  marketRef.current = market;
  const strategyDoc = strategy && !strategy.missing ? strategy.doc || null : null;
  const neededIndicators = useMemo(() => (strategyDoc ? pageIndicators(strategyDoc) : []), [strategyDoc]);
  const focusAccount = strategy && !strategy.missing ? strategyAccount(strategy.id) : null;
  const focusRef = useRef(null);
  focusRef.current = focusAccount;
  const [, setViewerTick] = useState(0);

  // Un cuadro de la pantalla: pregunta al seguidor qué hora toca y, si cambió, la pasa al gráfico.
  // Sigue pidiendo cuadros solo mientras queda tramo por recorrer
  const runFrames = useCallback(() => {
    const follow = followRef.current;
    if (follow.frame) return;
    const step = () => {
      follow.frame = 0;
      const now = performance.now();
      const cost = chartRef.current?.drawCost?.() || 0;
      const due = now - follow.committedAt >= Math.min(MAX_COMMIT_GAP_MS, cost * DRAW_HEADROOM) - 2;
      if (due) {
        const time = follow.follower.frame(now);
        if (time !== null && time !== follow.shown) {
          follow.shown = time;
          follow.committedAt = now;
          follow.commits++;
          setShownTime(time);
        }
      }
      if (!due || follow.follower.pending()) follow.frame = requestAnimationFrame(step);
    };
    follow.frame = requestAnimationFrame(step);
  }, []);

  useEffect(() => () => {
    cancelAnimationFrame(followRef.current.frame);
    followRef.current.frame = 0;
  }, []);

  useEffect(() => {
    document.title = 'App 1 · 2.º gráfico';
  }, []);

  // Escucha a la principal y le pide el estado al abrir
  useEffect(() => {
    const channel = openReplayChannel();
    if (!channel) {
      setStatus('Este navegador no permite comunicar pestañas (BroadcastChannel).');
      return undefined;
    }
    const hello = () => channel.postMessage({ type: 'hello', timeframe: timeframeRef.current });
    channel.onmessage = (event) => {
      const message = event.data;
      const follow = followRef.current;
      if (message?.type === 'gone') {
        follow.picker.release(message.source); // La principal se cerró o se recargó: la que informe ahora toma su lugar
        return;
      }
      const report = reportOf(message);
      if (!report) return;
      const now = performance.now();
      // Con dos pestañas principales abiertas se sigue una sola: atendiendo a las dos saltaría entre sus horas
      const { follow: mine, changed } = follow.picker.accept(message.source, report.time, now, report.playing);
      if (!mine) return;

      // La fecha oculta primero: nada de este estado se dibuja con la fecha o la escala anteriores
      setBlindAnchor(message.blindAnchor ?? null);
      setBlindScale(message.blindAnchor == null ? null : message.blindScale);
      const basics = replayBasics(message);
      const sameSimulation = sameBasics(follow.basics, basics);
      // Otra principal u otra simulación: la hora no se recorre desde la anterior, se toma la nueva
      if (changed || !sameSimulation) follow.follower.reset();
      if (changed) hello(); // La principal nueva todavía no sabe que este gráfico existe
      if (!sameSimulation) {
        follow.basics = basics;
        setReplay(basics);
      }

      tradesRef.current = message.trades || [];
      boxesRef.current = message.boxes || [];
      // El gráfico no se redibuja solo cuando cambian los trades o se revela la fecha: se le pide
      const drawn = JSON.stringify([message.trades, message.boxes, basics.blindAnchor, basics.blindScale]);
      if (drawn !== follow.drawn) {
        follow.drawn = drawn;
        chartRef.current?.redraw?.();
      }

      if (report.time !== follow.follower.state().target) follow.reports++;
      follow.follower.report(report, now);
      // Un retroceso tampoco espera al cuadro: con la pestaña oculta no hay cuadros y quedaría la hora posterior
      if (changed || !sameSimulation || (follow.shown !== null && report.time < follow.shown)) {
        // La hora nueva entra en el mismo render que el símbolo y la fecha oculta nuevos: el gráfico nunca
        // se dibuja con la hora de la simulación anterior
        follow.shown = report.time;
        follow.committedAt = now;
        setShownTime(report.time);
      }
      runFrames();
    };
    channelRef.current = channel;
    hello();
    // Mientras este gráfico está a la vista la principal avanza con pasos finos: se le avisa cada pocos
    // segundos. Oculto no avisa, y la principal vuelve a su paso de siempre
    const beat = setInterval(() => { if (!document.hidden) hello(); }, HEARTBEAT_MS);
    const onVisible = () => { if (!document.hidden) hello(); };
    document.addEventListener('visibilitychange', onVisible);
    // Al cerrar, la principal vuelve al paso de su propio marco
    const bye = () => channel.postMessage({ type: 'bye' });
    window.addEventListener('beforeunload', bye);
    return () => {
      clearInterval(beat);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('beforeunload', bye);
      channel.close();
      channelRef.current = null;
    };
  }, [runFrames]);

  // La principal sabe qué marco se mira aquí
  useEffect(() => {
    timeframeRef.current = timeframe;
    channelRef.current?.postMessage({ type: 'tf', timeframe });
  }, [timeframe]);

  // Velas del símbolo de la principal: del caché del navegador, o del backend
  useEffect(() => {
    const symbol = replay?.symbol;
    if (!symbol || loadedSymbol.current === symbol) return;
    loadedSymbol.current = symbol;
    let active = true;
    (async () => {
      setStatus(`Cargando las velas de ${symbol}…`);
      let data = await cachedMarketData(symbol);
      if (!data) {
        try {
          const response = await fetch(`${API_BASE_URL}/api/backtesting/bulk-data/${symbol}`);
          data = withoutSubdivisions(await response.json());
        } catch (error) {
          if (active) setStatus(`No se pudieron cargar las velas: ${error.message}`);
          return;
        }
      }
      if (!active) return;
      setMarket({ symbol, data });
      setStatus(null);
    })();
    return () => { active = false; };
  }, [replay?.symbol]);

  useEffect(() => {
    saveSettings({ timeframe, indicators: indicatorStates, vpConfig });
  }, [timeframe, indicatorStates, vpConfig]);

  // ==================== Las filas de la estrategia (02/12, pedido del usuario) ====================
  // Las mismas de la pestaña Cocina del gráfico principal (contexto, zona, cada paso y la señal), calculadas aquí en el
  // marco de este gráfico, con sus velas y lo que calculan sus indicadores, por un corredor solo para mirar: no atiende
  // señales ni abre órdenes. Así se siguen dos estrategias a la vez, una en cada gráfico. Lo calculado por adelantado se
  // recorta a la última vela cerrada en la hora que se dibuja, que nunca pasa de la de la principal
  const runnerArgs = useCallback(() => {
    const { playing, speed } = followRef.current.follower.state();
    return { now: shownRef.current, playing, speed };
  }, []);
  const viewReady = !!(strategyDoc && replay?.symbol && market?.symbol === replay.symbol);
  useEffect(() => {
    if (!viewReady) return undefined;
    let retry = 0;
    // Tras cada respuesta: se dibuja y se ve si falta pedir algo, como hacen los corredores de la principal. Una respuesta a
    // medias (el order flow todavía se está leyendo) vuelve a preguntar en un momento; tras un error se espera un poco más
    const changed = () => {
      setViewerTick(tick => tick + 1);
      chartRef.current?.redraw?.();
      clearTimeout(retry);
      if (!runner.error) {
        runner.update(runnerArgs());
        return;
      }
      retry = setTimeout(() => {
        runner.invalidate();   // Aunque lo de antes alcance: así se sabe si el backend volvió
        runner.update(runnerArgs());
      }, ERROR_RETRY_MS);
    };
    const runner = new KitchenRunner(
      { id: strategy.id, name: strategy.name, version: strategy.v, doc: strategyDoc, tf: timeframe, mode: 'alert', watch: true },
      {
        symbol: replay.symbol,
        candles: (tf) => marketRef.current?.data?.timeframes?.[tf]?.main || [],
        page: (tf, rows, known) => chartRef.current?.getIndicatorManager?.()?.getKitchenSeries?.(rows, known) || null,
        evaluate: evaluateKitchen,
        changed,
        poke: () => runner.update(runnerArgs())
      }
    );
    viewerRef.current = runner;
    runner.update(runnerArgs());
    return () => {
      clearTimeout(retry);
      runner.stop();
      if (viewerRef.current === runner) viewerRef.current = null;
      chartRef.current?.redraw?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewReady, strategy?.id, strategy?.v, strategyDoc, replay?.symbol, replay?.simulationStartTime, timeframe, runnerArgs]);
  // Cada hora nueva: pide lo que falte (lo calculado por adelantado alcanza para muchas velas)
  useEffect(() => {
    if (shownTime !== null) viewerRef.current?.update(runnerArgs());
  }, [shownTime, runnerArgs]);
  // Un indicador encendido, apagado o con otros ajustes cambia lo que la estrategia lee del gráfico: se pide de nuevo
  const refreshRows = useCallback(() => {
    const runner = viewerRef.current;
    if (!runner) return;
    runner.invalidate();
    runner.update(runnerArgs());
  }, [runnerArgs]);
  useEffect(() => { refreshRows(); }, [indicatorStates, refreshRows]);
  // Lo que se dibuja de la estrategia a la hora que se muestra: sus filas y su cuenta de señales, armadas una vez por vela
  // cerrada o por respuesta nueva (el gráfico las pide en cada cuadro)
  const strategyView = useCallback(() => {
    const runner = viewerRef.current;
    const now = shownRef.current;
    if (!runner || !Number.isFinite(now)) return null;
    const last = runner.lastTime(now);
    const cache = viewCacheRef.current;
    if (cache.runner === runner && cache.result === runner.result && cache.last === last) return cache.view;
    const fresh = runner.fresh(now);
    const evalTime = fresh?.times?.length ? fresh.times[fresh.times.length - 1] : null;
    // Reproduciendo, lo calculado puede ir unas velas atrás de la última cerrada: la última fila lo dice («faltan N»)
    const behind = evalTime !== null && last !== null && last > evalTime ? Math.round((last - evalTime) / TF_MS[runner.tf]) : 0;
    const view = { bands: kitchenBands(fresh, { tf: runner.tf, behind }), fresh, behind };
    viewCacheRef.current = { runner, result: runner.result, last, view };
    return view;
  }, []);
  const getStrategyBands = useCallback(() => strategyView()?.bands || [], [strategyView]);

  const toggle = (name) => setIndicatorStates(previous => ({ ...previous, [name]: !previous[name] }));

  // Los modales cambian los indicadores de este gráfico y lo redibujan
  const manager = () => chartRef.current?.getIndicatorManager?.() || null;
  const applyHere = (change) => {
    const current = manager();
    if (!current) return;
    change(current);
    chartRef.current?.forceRedraw?.();
    refreshRows();
  };
  const closeSettings = () => setSettingsFor(null);
  const candlesOfChart = () => market?.data?.timeframes?.[timeframe]?.main || [];
  const closedCandles = () => {
    const candles = candlesOfChart();
    return shownTime === null ? [] : candles.slice(0, lastClosedIndex(candles, timeframe, shownTime) + 1);
  };

  const renderSettings = () => {
    const current = settingsFor ? manager() : null;
    if (!current || !replay) return null;
    const symbol = replay.symbol;
    if (WILLIAMS_NAMES.includes(settingsFor)) {
      return (
        <WilliamsSettings
          symbol={symbol}
          which={settingsFor}
          indicator={current.getWilliamsHub()}
          onApply={(settings) => applyHere(m => m.getWilliamsHub().setConfig(settings))}
          onClose={closeSettings}
        />
      );
    }
    if (settingsFor === 'Estructura SMC') {
      return (
        <SMCSettings
          symbol={symbol}
          indicator={current.getSMCIndicator()}
          onApply={(settings) => applyHere(m => m.getSMCIndicator().updateConfig(settings))}
          onClose={closeSettings}
        />
      );
    }
    switch (settingsFor) {
      case 'Volume Profile':
        return (
          <ModalBox onClose={closeSettings}>
            <h3 style={{ marginTop: 0 }}>Volume Profile · 2.º gráfico</h3>
            <VolumeProfileSettings
              config={vpConfig}
              onConfigChange={(next) => setVpConfig(previous => ({ ...previous, ...next }))}
              onFixedRangeChange={(start, end) => setVpFixedRange({ start, end, applyToAll: false, symbol })}
              applyToAll={false}
              onApplyToAllChange={noop}
              currentSymbol={symbol}
            />
          </ModalBox>
        );
      case 'Range Detection':
        return (
          <div className="modal-overlay" onClick={closeSettings}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <RangeDetectionSettings symbol={symbol} indicatorManager={current} candles={closedCandles()} onClose={closeSettings} />
            </div>
          </div>
        );
      case 'Rejection Patterns':
        return (
          <RejectionPatternSettings
            symbol={symbol}
            indicatorManager={current}
            onConfigChange={(config) => { setRejectionConfig(config); applyHere(m => m.updateRejectionPatternConfig(config)); }}
            onShowModeChange={(mode) => applyHere(m => m.getRejectionPatternIndicator()?.setShowMode(mode))}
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
            onConfigChange={config => applyHere(m => m.supportResistance2Indicator?.updateConfig(config))}
            onClose={closeSettings}
          />
        );
      case 'VWAP':
        return (
          <ModalBox onClose={closeSettings}>
            <VWAPSettings
              config={current.getIndicatorConfig('VWAP') || {}}
              onConfigChange={async (next) => {
                await current.applyConfig('VWAP', next);
                const vwap = current.indicators.find(indicator => indicator.name === 'VWAP');
                if (vwap) {
                  vwap._lastCalculatedLength = 0;
                  vwap._calculationValid = false;
                }
                chartRef.current?.forceRedraw?.();
                refreshRows();
              }}
              currentSymbol={symbol}
              interval={timeframe}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      case 'Double Top/Bottom':
        return (
          <ModalBox onClose={closeSettings} width={700}>
            <DoubleTopBottomSettings
              symbol={symbol}
              initialConfig={current.getIndicatorConfig('Double Top/Bottom')}
              onConfigChange={async (next) => {
                await current.applyConfig('Double Top/Bottom', next, candlesOfChart(), replay.simulationStartTime);
                // Como en la principal: apagar y encender para que el gráfico tome los patrones nuevos
                setIndicatorStates(previous => ({ ...previous, 'Double Top/Bottom': false }));
                setTimeout(() => setIndicatorStates(previous => ({ ...previous, 'Double Top/Bottom': next.enabled !== false })), 50);
              }}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      case 'Swing Detector':
        return (
          <ModalBox onClose={closeSettings} width={500}>
            <SwingDetectorSettings
              symbol={symbol}
              config={current.getIndicatorConfig('Swing Detector')}
              onConfigChange={async (next) => {
                await current.applyConfig('Swing Detector', next);
                chartRef.current?.forceRedraw?.();
                refreshRows();
              }}
              onClose={closeSettings}
            />
          </ModalBox>
        );
      case 'OI-Volume Confluence':
        return (
          <ModalBox onClose={closeSettings} width={500}>
            <OIVolumeConfluenceSettings
              config={current.getIndicatorConfig('OI-Volume Confluence') || {}}
              onConfigChange={async (next) => {
                await current.applyConfig('OI-Volume Confluence', next);
                chartRef.current?.forceRedraw?.();
              }}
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
            activeTimeframe={timeframe}
            onApply={(settings) => applyHere(m => m.getOrderFlowIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'EMA':
        return (
          <EMASettings
            symbol={symbol}
            indicator={current.getEMAIndicator()}
            onApply={(settings) => applyHere(m => m.getEMAIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'FVG':
        return (
          <FVGSettings
            symbol={symbol}
            indicator={current.getFVGIndicator()}
            onApply={(settings) => applyHere(m => m.getFVGIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Rangos horizontales':
        return (
          <HorizontalRangesSettings
            symbol={symbol}
            indicator={current.getHorizontalRangesIndicator()}
            onApply={(settings) => applyHere(m => m.getHorizontalRangesIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'VP Periodic':
        return (
          <VPPeriodicSettings
            symbol={symbol}
            indicator={current.getVPPeriodicIndicator()}
            onApply={(settings) => applyHere(m => m.getVPPeriodicIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Volumen de Respuesta':
        return (
          <ResponseVolumeSettings
            symbol={symbol}
            indicator={current.getResponseVolumeIndicator()}
            onApply={(settings) => applyHere(m => m.getResponseVolumeIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Lector VPA':
        return (
          <VPASettings
            symbol={symbol}
            indicator={current.getVPAIndicator()}
            onApply={(settings) => applyHere(m => m.getVPAIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Contexto OI':
        return (
          <OIContextSettings
            symbol={symbol}
            indicator={current.getOIContextIndicator()}
            onApply={(settings) => applyHere(m => m.getOIContextIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Liquidaciones':
        return (
          <LiquidationsSettings
            symbol={symbol}
            indicator={current.getLiquidationsIndicator()}
            onApply={(settings) => applyHere(m => m.getLiquidationsIndicator().updateConfig(settings))}
            onClose={closeSettings}
          />
        );
      case 'Elementos OF':
        return (
          <OrderFlowElementsSettings
            symbol={symbol}
            indicator={current.getOFElementsIndicator()}
            onApply={(settings) => applyHere(m => m.getOFElementsIndicator().updateConfig(settings))}
            onClose={closeSettings}
            onOpenSetups={() => setSettingsFor('Setups OF')}
          />
        );
      case 'Setups OF':
        return (
          <OrderFlowSetupsSettings
            symbol={symbol}
            indicator={current.getOFElementsIndicator()}
            onApply={(config) => applyHere(m => m.getOFElementsIndicator().setSetupsConfig(config))}
            onClose={closeSettings}
          />
        );
      default:
        return null;
    }
  };
  // Con una estrategia, y más de una cuenta, solo los trades de la suya (02/12): como el foco del gráfico principal
  const getTradeBoundaries = useCallback(() => focusTrades(tradesRef.current, boxesRef.current, focusRef.current).trades, []);
  const getTradeBoxes = useCallback(() => focusTrades(tradesRef.current, boxesRef.current, focusRef.current).boxes, []);
  useEffect(() => { chartRef.current?.redraw?.(); }, [focusAccount]);
  const noop = useCallback(() => {}, []);

  // Solo cambia con la simulación o el marco. Calculado en cada render cambiaría al pasar la medianoche,
  // y el gráfico rearma sus indicadores cuando cambia
  const days = useMemo(() => (replay?.simulationStartTime
    ? Math.min(Math.ceil((Date.now() - replay.simulationStartTime) / DAY_MS), MAX_DAYS[timeframe])
    : MAX_DAYS[timeframe]), [replay?.simulationStartTime, timeframe]);

  // Medición a pedido (?grafico=2&medir=1): por segundo, cuántas horas distintas llegan y cuántas se dibujan
  useEffect(() => {
    if (!MEASURING) return undefined;
    const timer = setInterval(() => {
      const follow = followRef.current;
      const { target, shown, speed } = follow.follower.state();
      setMeasure({
        reports: follow.reports, commits: follow.commits,
        lag: target !== null && speed > 0 ? Math.round((target - shown) / speed) : 0,
        cost: chartRef.current?.drawCost?.() || 0
      });
      follow.reports = 0;
      follow.commits = 0;
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const enabledCount = Object.values(indicatorStates).filter(Boolean).length;

  // Lo que dice el encabezado de las filas de la estrategia: cuántas señales en lo recorrido, o qué les falta
  const rowsNote = (() => {
    if (!strategyDoc) return null;
    const off = neededIndicators.filter(name => INDICATORS.includes(name) && !indicatorStates[name]);
    if (off.length) {
      return { text: `⚠ enciende ${off.join(', ')}`, title: `Esta estrategia lee lo que calcula ${off.join(', ')} en este gráfico, con sus ajustes: apagado, esos bloques no cuentan.` };
    }
    const runner = viewerRef.current;
    const fresh = runner ? strategyView()?.fresh : null;
    const failed = runner?.error ? `No se pudieron calcular sus filas: ${runner.error}. Se vuelve a intentar en unos segundos.` : null;
    if (!fresh) {
      return failed ? { text: '⚠ sin filas', title: failed } : { text: 'calculando sus filas…', title: 'Sus filas bajo las velas: contexto, zona, cada paso y la señal.' };
    }
    const count = (fresh.signals || []).length;
    const reading = fresh.flow?.state === 'loading' || runner.result?.pending;
    return {
      text: `${count === 1 ? '1 señal' : `${count.toLocaleString('es-CO')} señales`}${reading ? ' · leyendo el order flow…' : ''}${failed ? ' · ⚠ sin respuesta' : ''}`,
      title: `${failed ? `${failed} Lo que se ve es lo último que respondió. ` : ''}Sus filas bajo las velas, en ${timeframe.toUpperCase()}: contexto, zona, cada paso y la señal, en las últimas ${fresh.seen.toLocaleString('es-CO')} velas ya cerradas, como la pestaña Cocina del gráfico principal. Solo mira: aquí no avisa ni abre órdenes.`
    };
  })();

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: 'var(--t-page, #fff)', color: 'var(--t-text, #222)' }}>
      <div style={{ height: 38, display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', borderBottom: '1px solid var(--t-line, #ddd)', fontSize: 13, flexShrink: 0 }}>
        <strong>{replay?.symbol || 'App 1'}</strong>
        <span style={{ opacity: 0.7 }}>2.º gráfico</span>
        {shownTime !== null && <span>{formatTime(shownTime)}</span>}
        {strategy && (
          <span style={{ opacity: 0.85 }} title="Lo resaltado en el gráfico es el de esta estrategia: un clic en un nivel lo resalta en ella, no en el análisis del trade">
            {strategy.missing ? 'La estrategia ya no está guardada' : `Estrategia «${strategy.name || '…'}»${strategy.v ? ` v${strategy.v}` : ''}`}
            {rowsNote && <span title={rowsNote.title} style={{ marginLeft: 6, fontSize: 11 }}>· {rowsNote.text}</span>}
            {' '}<button type="button" onClick={dropStrategy} title="Quita sus filas, vuelve a mostrar todos los trades y a lo resaltado para el análisis del trade. Los indicadores quedan como están"
              style={{ padding: '1px 6px', fontSize: 11, cursor: 'pointer', borderRadius: 3, border: '1px solid var(--t-line, #ccc)', background: 'var(--t-control, #f5f5f5)', color: 'inherit' }}>Soltar</button>
          </span>
        )}
        <div style={{ display: 'flex', gap: 2, marginLeft: 12 }}>
          {TIMEFRAMES.map(tf => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              style={{
                padding: '3px 8px', fontSize: 12, cursor: 'pointer', borderRadius: 3,
                border: '1px solid var(--t-line, #ccc)',
                background: tf === timeframe ? 'var(--t-accent, #2962FF)' : 'var(--t-control, #f5f5f5)',
                color: tf === timeframe ? '#fff' : 'inherit'
              }}
            >
              {tf.toUpperCase()}
            </button>
          ))}
        </div>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setShowList(open => !open)}
            style={{ padding: '3px 10px', fontSize: 12, cursor: 'pointer', borderRadius: 3, border: '1px solid var(--t-line, #ccc)', background: 'var(--t-control, #f5f5f5)', color: 'inherit' }}
          >
            Indicadores {enabledCount}
          </button>
          {showList && (
            <div style={{ position: 'absolute', top: 30, left: 0, zIndex: 2000, background: 'var(--t-surface, #fff)', border: '1px solid var(--t-line, #ccc)', borderRadius: 4, padding: 8, width: 'min(480px, calc(100vw - 24px))', maxHeight: '70vh', overflowY: 'auto', boxShadow: '0 4px 14px rgba(0,0,0,0.15)' }}>
              {/* Dos columnas (21/11/2026): con los indicadores de Williams y SMC la lista era muy larga */}
              <div style={{ columnCount: 2, columnGap: 16 }}>
              {INDICATORS.map(name => (
                <div key={name} style={{ display: 'flex', alignItems: 'center', padding: '4px 0', fontSize: 13, breakInside: 'avoid' }}>
                  <label style={{ flex: 1, cursor: 'pointer' }}>
                    <input type="checkbox" checked={!!indicatorStates[name]} onChange={() => toggle(name)} style={{ marginRight: 8 }} />
                    {name}
                  </label>
                  {WITH_SETTINGS.has(name) && (
                    <button
                      type="button"
                      title={`Ajustes de ${name} en este gráfico`}
                      onClick={() => { setShowList(false); setSettingsFor(name); }}
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, padding: '0 4px' }}
                    >
                      ⚙️
                    </button>
                  )}
                </div>
              ))}
              </div>
              <div style={{ fontSize: 11, opacity: 0.7, marginTop: 6 }}>⚙️ cambia los ajustes solo en este gráfico. Mientras no los cambies, usa los de la pestaña principal.</div>
            </div>
          )}
        </div>
        {measure && (
          <span style={{ marginLeft: 'auto', fontSize: 11, opacity: 0.7 }}>
            hora recibida {measure.reports}/s · dibujada {measure.commits}/s · atraso {measure.lag} ms · dibujo {measure.cost.toFixed(1)} ms
          </span>
        )}
        <span style={{ marginLeft: measure ? 12 : 'auto', fontSize: 11, opacity: 0.7 }}>
          {replay ? 'Sigue la reproducción de la pestaña principal' : 'Sin conexión con la pestaña principal'}
        </span>
      </div>

      <div className="backtesting-main" style={{ flex: 1, position: 'relative', minHeight: 0 }} onMouseDown={() => setShowList(false)}>
        {status && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, opacity: 0.8 }}>
            {status}
          </div>
        )}
        {!status && replay && shownTime !== null && market?.symbol === replay.symbol && (
          <div className="timeframe-panel" style={{ position: 'absolute', inset: 0 }}>
            <MiniChart
              ref={chartRef}
              key={`${replay.symbol}-${timeframe}-${replay.simulationStartTime}`}
              symbol={replay.symbol}
              interval={timeframe}
              days={days}
              isActive={true}
              indicatorStates={indicatorStates}
              backtestingMode={true}
              backtestingData={market.data}
              currentTime={shownTime}
              simulationStartTime={replay.simulationStartTime}
              vpConfig={vpConfig}
              vpFixedRange={vpFixedRange}
              oiMode="histogram"
              rejectionPatternConfig={rejectionConfig}
              currentTool={currentTool}
              onToolChange={setCurrentTool}
              getTradeBoundaries={getTradeBoundaries}
              getTradeBoxes={getTradeBoxes}
              getTradeBands={getStrategyBands}
              onRequestPause={noop}
              onRequestTimeChange={noop}
              onDrawingsChange={noop}
              onCandleClick={noop}
              chosenStyle="numbers"
              levelsKey={strategy && !strategy.missing ? strategyLevelsKey(replay.symbol, strategy.id) : null}
            />
          </div>
        )}
      </div>
      {settingsFor && renderSettings()}
    </div>
  );
};

export default SecondaryChartApp;
