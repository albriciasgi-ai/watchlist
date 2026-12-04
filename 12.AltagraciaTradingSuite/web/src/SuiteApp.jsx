import React, { useEffect, useRef, useState } from 'react';
import { useUiTheme } from '@app1/components/useUiTheme.js';
import ThemeSettings from '@app1/components/ThemeSettings.jsx';
import ChartView from './ChartView.jsx';
import WatchlistView from './WatchlistView.jsx';
import BotCabin from './BotCabin.jsx';
import BotActivity from './BotActivity.jsx';
import BotConfig from './BotConfig.jsx';
import JournalView from './JournalView.jsx';
import LiquidityMapView from './LiquidityMapView.jsx';
import CoinsView from './CoinsView.jsx';
import FollowView from './FollowView.jsx';
import CentralView from './CentralView.jsx';
import SuiteShell from './SuiteShell.jsx';
import { HelpCenter } from '@app1/components/help/HelpUI.jsx'; // El centro de ayuda, encima (03/12/2026)
import { timeAgo } from './ux.js';
import { UxLayer, notify } from './uxDialogs.jsx';
import { MODULES, MODULE_PARAM, TAB, URL_CHART_TIMEFRAME, URL_STRATEGY, URL_SYMBOL, openCoinTab, startTabHeartbeat, tabUrl } from './tabs.js';
import { useBotNotifications } from './botNotifications.js';
import { useCentralNotifications } from './centralNotifications.js';

const MODULE_KEY = `suite_module_${TAB}`;
const loadModule = () => {
  try {
    // La ayuda no es un módulo (04/12/2026): una pestaña que la guardó el 03/12 vuelve al gráfico
    const saved = localStorage.getItem(MODULE_KEY);
    return MODULES.includes(saved) ? saved : 'chart';
  } catch {
    return 'chart';
  }
};
const saveModule = (id) => {
  try { localStorage.setItem(MODULE_KEY, id); } catch { /* sin almacenamiento */ }
};

// Una pestaña abierta desde el menú "Pestañas" llega con su módulo en la dirección (?modulo=...): se toma y se guarda,
// y la dirección queda sin él para que recargar no la devuelva a ese módulo si después se cambió.
// Desde el 29/11/2026 el journal es un módulo propio (antes, una sección del bot)
const START = (() => {
  if (!MODULE_PARAM) return { module: loadModule() };
  const start = { module: MODULE_PARAM };
  saveModule(start.module);
  try { window.history.replaceState(null, '', tabUrl(TAB)); } catch { /* sin historial */ }
  return start;
})();

// La pestaña elegida dentro del Bot (29/11/2026), guardada por pestaña de la suite
const BOT_TABS = [['cabina', 'Cabina'], ['actividad', 'Actividad'], ['config', 'Configuración']];
// Lo que dice la franja de las pestañas en cada una
const BOT_INFO = {
  cabina: (pulse, now) => (pulse.book.at
    ? `Posiciones al día por ${pulse.stream?.connected ? 'el WebSocket privado del bot' : 'el bot'} · ${timeAgo(pulse.book.at, now)}`
    : 'Leyendo las posiciones del bot…'),
  actividad: 'Órdenes, cierres, alertas y avisos del bot, con palabras',
  config: 'Lo que cambies aquí vale para la cuenta activa y se confirma mostrando antes → después',
};
const BOT_TAB_KEY = `suite_bot_tab_${TAB}`;
const loadBotTab = () => {
  try {
    const saved = localStorage.getItem(BOT_TAB_KEY);
    return BOT_TABS.some(([id]) => id === saved) ? saved : 'cabina';
  } catch {
    return 'cabina';
  }
};
// Una moneda del scanner abierta en esta pestaña (23/11) llega con su moneda y su marco en la dirección: el gráfico arranca
// con ellas, como con un clic en la Watchlist, y las guarda como suyas
const START_FOCUS = MODULE_PARAM === 'chart' && URL_SYMBOL ? { symbol: URL_SYMBOL, tf: URL_CHART_TIMEFRAME, strategy: URL_STRATEGY, at: Date.now() } : null;

export default function SuiteApp() {
  useUiTheme();
  useBotNotifications();
  useCentralNotifications();
  const [module, setModule] = useState(START.module);
  const [botTab, setBotTab] = useState(loadBotTab);
  const [botSection, setBotSection] = useState('monedas'); // la sección a la vista en Bot › Configuración
  const [showTheme, setShowTheme] = useState(false);
  const [showHelp, setShowHelp] = useState(false); // el centro de ayuda, encima de lo que se ve (× o Esc lo cierran)
  const [focusTrade, setFocusTrade] = useState(null); // "Ver en el gráfico" desde el journal
  const [journalFocus, setJournalFocus] = useState(null); // "Volver al journal" desde el gráfico: el trade que se miraba
  const [focusSymbol, setFocusSymbol] = useState(START_FOCUS); // una moneda de la Watchlist o del scanner
  const [coinsFocus, setCoinsFocus] = useState(null); // "Agregar a la suite" del scanner: el módulo Monedas con esa moneda
  // La Watchlist se arma la primera vez que se abre y después queda armada: sus gráficos no se pausan
  const [watchlistOn, setWatchlistOn] = useState(START.module === 'watchlist');
  // El mapa de liquidez (13/11), igual: se arma la primera vez y queda armado
  const [mapOn, setMapOn] = useState(START.module === 'mapa');
  // El Bot, el Journal y los Semáforos (01/12/2026), igual: antes se armaban de cero cada vez que se entraba y pedían
  // todo otra vez. Ocultos no piden nada (active), y al volver se ponen al día enseguida
  const [kept, setKept] = useState(() => new Set(['bot', 'journal', 'central'].filter(m => m === START.module)));
  // Cada pestaña anota que está abierta y con qué módulo: el botón "Mapa" busca así una libre (tabs.js)
  const moduleRef = useRef(module);
  moduleRef.current = module;
  useEffect(() => startTabHeartbeat(() => moduleRef.current), []);

  const choose = (id) => {
    if (id === 'watchlist') setWatchlistOn(true);
    if (id === 'mapa') setMapOn(true);
    if (id === 'bot' || id === 'journal' || id === 'central') {
      setKept(prev => (prev.has(id) ? prev : new Set([...prev, id])));
    }
    setModule(id);
    saveModule(id);
  };
  const chooseBotTab = (id) => {
    setBotTab(id);
    try { localStorage.setItem(BOT_TAB_KEY, id); } catch { /* sin almacenamiento */ }
  };
  // Desde el menú "Pestañas" o la barra común, para esta misma pestaña. opts.tab: la pestaña del Bot que se abre
  const openModule = (name, opts = null) => {
    if (name === 'ayuda') { setShowHelp(true); return; }
    if (name === 'bot' && opts?.tab && BOT_TABS.some(([id]) => id === opts.tab)) chooseBotTab(opts.tab);
    if (name === 'bot' && opts?.section) setBotSection(opts.section);
    choose(name);
  };
  // extra: { kitchen: true } abre la pestaña Cocina del panel sin una estrategia guardada («Nueva en la Cocina»)
  const openChart = (symbol, tf, strategy = null, extra = null) => {
    setFocusSymbol({ symbol, tf, strategy, at: Date.now(), ...(extra || {}) });
    choose('chart');
  };
  // El Bot y los Semáforos (03/12/2026, pedido del usuario) abren la moneda en otra pestaña, la suya: el módulo queda a
  // la vista. Sin pestaña libre (las 2 a 5 ocupadas), en esta, como antes, y lo dice
  const openChartTab = (role) => (symbol, tf = null, strategy = null) => {
    if (!strategy && symbol) {
      const n = openCoinTab(symbol, tf, role);
      if (n) return;
      notify({ tone: 'info', title: `${symbol} en esta pestaña`, text: 'Las pestañas 2 a 5 están ocupadas: se abrió aquí.' });
    }
    openChart(symbol, tf, strategy);
  };
  const openCoins = (symbol) => {
    setCoinsFocus(symbol ? { symbol, at: Date.now() } : null);
    choose('monedas');
  };

  return (
    <>
      {/* Los módulos quedan montados: volver al gráfico o a la Watchlist no los recarga */}
      <div style={{ display: module === 'chart' ? 'block' : 'none' }}>
        <ChartView
          active={module === 'chart'}
          onOpenBot={() => choose('bot')}
          onOpenTheme={() => setShowTheme(true)}
          onOpenWatchlist={() => choose('watchlist')}
          onModule={openModule}
          focusTrade={focusTrade}
          focusSymbol={focusSymbol}
          onBackToJournal={(t) => { setJournalFocus({ trade: t }); choose('journal'); }}
          onOpenLights={() => choose('central')}
        />
      </div>
      {watchlistOn && (
        <div style={{ display: module === 'watchlist' ? 'block' : 'none' }}>
          <WatchlistView
            active={module === 'watchlist'}
            onOpenChart={openChart}
            onBack={() => choose('chart')}
            onOpenTheme={() => setShowTheme(true)}
            onModule={openModule}
            onOpenCoins={openCoins}
            onOpenFollow={() => choose('seguimiento')}
          />
        </div>
      )}
      {mapOn && (
        <div style={{ display: module === 'mapa' ? 'block' : 'none' }}>
          <LiquidityMapView
            active={module === 'mapa'}
            onBack={TAB === 1 ? () => choose('chart') : null}
            onOpenTheme={() => setShowTheme(true)}
            onModule={openModule}
          />
        </div>
      )}
      {module === 'monedas' && (
        <CoinsView
          active
          focus={coinsFocus}
          onFocusDone={() => setCoinsFocus(null)}
          onBack={() => choose('chart')}
          onWatchlist={() => choose('watchlist')}
          onOpenTheme={() => setShowTheme(true)}
          onModule={openModule}
        />
      )}
      {module === 'seguimiento' && (
        <FollowView
          active
          onBack={() => choose('chart')}
          onWatchlist={() => choose('watchlist')}
          onOpenTheme={() => setShowTheme(true)}
          onModule={openModule}
        />
      )}
      {/* El Bot, el Journal y los Semáforos (29/11/2026) van con la barra común: módulos, cuenta, P&L, salud y pausa */}
      {kept.has('central') && (
        <div style={{ display: module === 'central' ? 'block' : 'none' }}>
          <CentralView active={module === 'central'} onOpenChart={openChartTab('semaforos')} onNavigate={openModule} onOpenTheme={() => setShowTheme(true)}
            onNewInKitchen={() => openChart(null, null, null, { kitchen: true })} />
        </div>
      )}
      {kept.has('journal') && (
        <div style={{ display: module === 'journal' ? 'block' : 'none' }}>
          <JournalView active={module === 'journal'} focus={journalFocus} onFocusDone={() => setJournalFocus(null)} onNavigate={openModule} onOpenTheme={() => setShowTheme(true)}
            onShowTrade={(t) => { setFocusTrade({ ...t, requestedAt: Date.now() }); choose('chart'); }} />
        </div>
      )}
      {kept.has('bot') && (
        <div style={{ display: module === 'bot' ? 'block' : 'none' }}>
          <SuiteShell module="bot" active={module === 'bot'} onNavigate={openModule} onOpenTheme={() => setShowTheme(true)} tabs={BOT_TABS} tab={botTab} onTab={chooseBotTab}
            info={BOT_INFO[botTab]}>
            {botTab === 'cabina' && (
              <BotCabin active={module === 'bot'} onOpenChart={(symbol) => openChartTab('bot')(symbol, null)}
                onGoConfig={(section) => { setBotSection(section); chooseBotTab('config'); }} />
            )}
            {botTab === 'actividad' && <BotActivity active={module === 'bot'} />}
            {botTab === 'config' && <BotConfig active={module === 'bot'} section={botSection} onSection={setBotSection} />}
          </SuiteShell>
        </div>
      )}
      {showTheme && <ThemeSettings onClose={() => setShowTheme(false)} />}
      {/* El centro de ayuda (03/12/2026, encima desde el 04/12): no queda guardado como módulo de la pestaña */}
      {showHelp && <HelpCenter app="suite" onClose={() => setShowHelp(false)} />}
      <UxLayer />
    </>
  );
}
