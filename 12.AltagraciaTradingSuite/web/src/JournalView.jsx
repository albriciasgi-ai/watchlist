// El Journal de trades reales (paso 4 de la integración, 12/11/2026): el Observador de App 1 con trades de verdad.
// Desde el 29/11/2026 (fase 3 del rediseño, pedido del usuario: «rudimentarios y poco intuitivos») es un módulo propio
// con cuatro pestañas: Resumen (cifras, P&L acumulado y por día, calendario, por origen y moneda, distribución de R),
// Trades (la lista por día y la ficha de cada trade al lado), Días (el calendario y los días del periodo) e Informes
// (qué distingue a las ganadoras, la regla del laboratorio y el dashboard de App 1 con «Exportar a Excel»).
// Lo que se mide y se guarda no cambió: los hechos vienen del bot y de Bybit; las imágenes, la decisión, las medidas y
// la lectura de la regla, del servidor de la suite.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteJson, getJson, postJson } from './api.js';
import { subscribeBook } from './botBook.js';
import { simLiveMap, subscribeSim } from './simBook.js';
import JournalDashboard from './JournalDashboard.jsx';
import JournalSummary, { JournalDays } from './JournalSummary.jsx';
import JournalTrades from './JournalTrades.jsx';
import { WinnersReport } from './JournalParts.jsx';
import JournalInsights from './JournalInsights.jsx';
import JournalStory from './JournalStory.jsx';
import { exportMeasures } from './journalMeasuresExcel.js';
import { MOMENTS } from './journalMoments.js';
import SuiteShell from './SuiteShell.jsx';
import { TAB } from './tabs.js';
import { PERIODS, applyFilters, closedIn, filterChoices, monthWindow, periodFor, periodRange } from './journalView.js';
import { colombiaDay, shortDate, timeAgo } from './ux.js';
import { confirmAction, notify } from './uxDialogs.jsx';
import { EmptyState } from './uxParts.jsx';
import { IconRefresh, IconWarn } from './uxIcons.jsx';

const TABS = [['resumen', 'Resumen'], ['trades', 'Trades'], ['dias', 'Días'], ['informes', 'Informes']];
const TAB_KEY = `suite_journal_tab_${TAB}`;
const PERIOD_KEY = `suite_journal_period_${TAB}`;
// La fuente (01/12/2026, fase 3 de las acciones): los trades del bot en Bybit, o el entrenamiento de acciones (las órdenes
// simuladas en diferido, server/stock_sim.py). Las mismas pestañas; el entrenamiento no tiene la regla del laboratorio
// (usa el interés abierto) ni el informe de ganadoras de Bybit
// Desde el 02/12 también los trades de acciones del bot con Alpaca (su journal aparte), con la decisión del panel
const SOURCES = [['bot', 'Bybit'], ['alpaca', 'Alpaca (acciones)'], ['sim', 'Entrenamiento (acciones)']];
// marked=1 (04/12/2026): con los trades excluidos y archivados, cada uno con su `mark`; los borrados no vuelven
const SOURCE_URL = { bot: (d) => `/api/bot/journal?days=${d}&marked=1`, alpaca: (d) => `/api/stocks/exec/journal?days=${d}&marked=1`,
  sim: (d) => `/api/stocks/sim/journal?days=${d}&marked=1` };
const MARK_DONE = { excluded: 'fuera de los análisis', archived: 'archivado(s)', deleted: 'borrado(s) del journal', '': 'de vuelta en los análisis' };
const sourceOf = (id) => (String(id || '').startsWith('sim-') ? 'sim' : String(id || '').startsWith('alpaca:') ? 'alpaca' : 'bot');
const SOURCE_KEY = `suite_journal_source_${TAB}`;
// «Ver el detalle» de Informes (03/12): las tablas de siempre, plegadas bajo el informe nuevo
const DETAIL_KEY = `suite_journal_detail_${TAB}`;
const SIM_READING = { available: false, reason: 'la regla del laboratorio usa el interés abierto de cripto: no aplica a las acciones.' };
const ALPACA_MEASURES = { available: false, error: 'las 58 medidas al decidir se calculan con las velas de cripto: en acciones están en el entrenamiento.' };
const load = (key, list, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return list.some(([id]) => id === saved) ? saved : fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* sin almacenamiento */ }
};

/**
 * focus (13/11/2026): al volver del gráfico con «Volver al journal», el trade que se miraba ({ trade }): queda elegido,
 * en «Trades», con un periodo que lo incluye. onFocusDone avisa que ya se usó. onNavigate y onOpenTheme son los de la
 * barra común
 */
export default function JournalView({ active = true, onShowTrade, focus = null, onFocusDone = null, onNavigate, onOpenTheme }) {
  const [tab, setTab] = useState(() => (focus ? 'trades' : load(TAB_KEY, TABS, 'resumen')));
  const [periodId, setPeriodId] = useState(() => (focus ? periodFor(focus.trade) : load(PERIOD_KEY, PERIODS, 'm0')));
  const [source, setSource] = useState(() => (focus ? sourceOf(focus.trade?.trade_id) : load(SOURCE_KEY, SOURCES, 'bot')));
  const sim = source === 'sim';
  const alpaca = source === 'alpaca';
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const [filters, setFilters] = useState({ symbol: '', origin: '', account: '' });
  const [dayFilter, setDayFilter] = useState(null);
  const [selectedId, setSelectedId] = useState(focus?.trade?.trade_id || null);
  const [now, setNow] = useState(Date.now());
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [live, setLive] = useState({});
  const [busy, setBusy] = useState(false);
  const [syncedAt, setSyncedAt] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [measures, setMeasures] = useState({});
  const [readings, setReadings] = useState({});
  const [report, setReport] = useState(null);
  const [reportBusy, setReportBusy] = useState(false);
  // El informe por estrategia y por momento, y las medidas a Excel (fase 4, 02/12/2026)
  const [reportGroup, setReportGroup] = useState('');
  const [reportMoment, setReportMoment] = useState('decision');
  const [excelBusy, setExcelBusy] = useState(null);
  // El informe nuevo (03/12): su propio informe de ganadoras, de todos los trades al decidir, que se completa solo
  const [story, setStory] = useState(null);
  const [detailOpen, setDetailOpen] = useState(() => { try { return localStorage.getItem(DETAIL_KEY) === '1'; } catch { return false; } });
  const [want, setWant] = useState(null);
  const [markRev, setMarkRev] = useState(0);
  const detailRef = useRef(null);
  const insightsRef = useRef(null);
  const focusScroll = useRef(Boolean(focus));
  useEffect(() => {
    if (focus) onFocusDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const chooseTab = (id) => { setTab(id); save(TAB_KEY, id); };
  const choosePeriod = (id) => { setPeriodId(id); save(PERIOD_KEY, id); setDayFilter(null); setReport(null); setStory(null); };

  const period = useMemo(() => periodRange(periodId, now), [periodId, now]);
  // El informe del informe nuevo: al entrar a Informes y al cambiar el periodo; mientras falten medidas, vuelve a pedir
  const storyAsk = useRef(0);
  useEffect(() => {
    if (!active || tab !== 'informes' || source !== 'bot') return undefined;
    let alive = true;
    let timer = null;
    let tries = 0;
    const ask = storyAsk.current + 1;
    storyAsk.current = ask;
    const go = () => {
      getJson(`/api/journal/report?days=${period.days}&group=&moment=decision${monthWindow(period)}`).then((d) => {
        if (!alive || storyAsk.current !== ask) return;
        setStory(d);
        if (d.pending > 0 && tries < 30) { tries += 1; timer = setTimeout(go, 5000); }
      }).catch((e) => { if (alive) setStory(s => s || { error: e.message }); });
    };
    go();
    return () => { alive = false; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, tab, source, period.id, period.days, markRev]);

  // Marcas de trades apartados (04/12/2026): se ven al instante en la página y se guardan detrás, de a una. Una lectura
  // que empezó antes de que se guardara la última no se usa: traería la lista sin ella
  const markGen = useRef(0);
  const markChain = useRef(Promise.resolve());
  const read = useCallback(async () => {
    try {
      const asked = source;
      const gen = markGen.current;
      const d = await getJson(SOURCE_URL[source](period.days));
      if (sourceRef.current !== asked) return;   // la respuesta de la otra fuente, pedida antes del cambio
      if (markGen.current !== gen) return;       // una marca nueva mientras se leía: la próxima lectura ya la trae
      setData(d);
      setError(null);
    } catch (e) {
      if (sourceRef.current !== source) return;
      setError(/not found/i.test(e.message) ? 'El bot que está corriendo es de antes del journal: reinícialo (puerto 5000).' : `No se pudo leer el journal: ${e.message}`);
    }
  }, [period.days, source]);
  useEffect(() => {
    if (!active) return undefined;
    read();
    const timer = setInterval(read, 15000);
    return () => clearInterval(timer);
  }, [active, read]);
  // P&L sin realizar de los abiertos: el de Bybit, del libro de posiciones (cada 2 s)
  useEffect(() => {
    if (!active) return undefined;
    if (sim) return subscribeSim(() => setLive(simLiveMap()));
    if (alpaca) return undefined;            // las de Alpaca: su P&L abierto está en el panel de acciones
    return subscribeBook((book) => {
      const map = {};
      for (const p of book.positions || []) map[`${p.symbol}:${p.side}`] = p;
      setLive(map);
    });
  }, [active, sim, alpaca]);
  const chooseSource = (id) => {
    setSource(id);
    save(SOURCE_KEY, id);
    setData(null);
    setError(null);
    setLive({});
    setSelectedId(null);
    setReport(null);
    setStory(null);
    setFilters({ symbol: '', origin: '', account: '' });
  };

  // Los apartados (04/12/2026, trades de prueba): `listed` trae los excluidos y archivados para la lista de Trades;
  // `all`, lo que cuenta en las cifras, el calendario y los informes, va sin ellos
  const listed = useMemo(() => data?.trades || [], [data]);
  const all = useMemo(() => listed.filter(t => !t.mark), [listed]);
  const choices = useMemo(() => filterChoices(listed), [listed]);
  const filtered = useMemo(() => applyFilters(all, filters), [all, filters]);
  const filteredListed = useMemo(() => applyFilters(listed, filters), [listed, filters]);
  const closed = useMemo(() => closedIn(filtered, period), [filtered, period]);
  // El informe nuevo es de todos los trades del periodo, como sus rutas: sin los filtros de moneda, origen o cuenta
  const closedAll = useMemo(() => closedIn(all, period), [all, period]);
  const inList = useMemo(() => filteredListed.filter(t => t.status === 'open' || (t.closed_at >= period.from && t.closed_at < period.to)), [filteredListed, period]);

  // Medidas y lectura de la regla del trade elegido: se piden una vez por trade (cerradas quedan guardadas en el servidor)
  const requested = useRef(new Set());
  useEffect(() => {
    if (!selectedId || requested.current.has(selectedId)) return;
    requested.current.add(selectedId);
    if (selectedId.startsWith('alpaca:')) {
      setMeasures(m => ({ ...m, [selectedId]: ALPACA_MEASURES }));
      return;
    }
    if (!catalog) getJson('/api/journal/catalog').then(d => setCatalog(d.measures || [])).catch(() => setCatalog([]));
    getJson(selectedId.startsWith('sim-') ? `/api/stocks/sim/measures/${encodeURIComponent(selectedId)}`
      : `/api/journal/measures/${encodeURIComponent(selectedId)}`)
      .then(d => setMeasures(m => ({ ...m, [selectedId]: d })))
      .catch(e => setMeasures(m => ({ ...m, [selectedId]: { available: false, error: e.message } })));
  }, [selectedId, catalog]);
  const readingAsked = useRef(new Map());
  const selectedStatus = listed.find(t => t.trade_id === selectedId)?.status;
  useEffect(() => {
    if (!selectedId || selectedStatus !== 'closed') return;
    if (selectedId.startsWith('sim-') || selectedId.startsWith('alpaca:')) {
      if (!readings[selectedId]) setReadings(r => ({ ...r, [selectedId]: SIM_READING }));
      return;
    }
    const have = readings[selectedId];
    if (have && (have.final || have.cached)) return;
    const last = readingAsked.current.get(selectedId);
    if (last && Date.now() - last < 60000) return;
    readingAsked.current.set(selectedId, Date.now());
    const id = selectedId;
    getJson(`/api/journal/reading/${encodeURIComponent(id)}`)
      .then(d => setReadings(r => ({ ...r, [id]: d })))
      .catch(e => setReadings(r => ({ ...r, [id]: { available: false, error: e.message } })));
  }, [selectedId, selectedStatus, readings, data]);

  const sync = async () => {
    setBusy(true);
    try {
      const r = await postJson(alpaca ? '/api/stocks/exec/journal/sync' : '/api/bot/journal/sync', {});
      const where = alpaca ? 'Alpaca' : 'Bybit';
      notify({ tone: 'ok', title: r.added ? `${r.added} ejecución(es) nueva(s) de ${where}.` : `Sin novedades en ${where}.` });
      setSyncedAt(Date.now());
      await read();
    } catch (e) {
      notify({ tone: 'bad', title: 'No se pudieron pedir los cierres.', text: e.message });
    } finally {
      setBusy(false);
    }
  };
  // Borrar una imagen del análisis post-trade (13/11/2026, pedido del usuario): solo las de análisis, con confirmación
  const removeImage = async (trade, img) => {
    if (busy) return;
    const ok = await confirmAction({
      title: 'Borrar la imagen del análisis', subject: `${trade.symbol} · ${shortDate(img.at)}`, tone: 'danger', danger: true, account: false, confirmLabel: 'Borrar',
      lines: ['No se puede deshacer.', 'Los dibujos del análisis y las demás imágenes del trade no cambian.'],
    });
    if (!ok) return;
    setBusy(true);
    try {
      if (String(trade.trade_id).startsWith('sim-')) {
        await postJson(`/api/stocks/sim/${encodeURIComponent(trade.trade_id)}/unimage`, { image: img.image });
      } else {
        await deleteJson(`/api/journal/analysis/${encodeURIComponent(trade.trade_id)}/image?image=${encodeURIComponent(img.image)}`);
      }
      notify({ tone: 'ok', title: 'Imagen del análisis borrada.' });
      await read();
    } catch (e) {
      notify({ tone: 'bad', title: 'La imagen no se borró.', text: e.message });
    } finally {
      setBusy(false);
    }
  };
  // Apartar trades de prueba (04/12/2026, pedido del usuario): excluirlos de los análisis, archivarlos o borrarlos del
  // journal; state vacío los devuelve. Devuelve true si se guardó
  // Rápido aunque el servidor esté ocupado (pedido del usuario, 04/12): la lista cambia al instante y se guarda detrás;
  // si no se guarda, avisa y vuelve a leer lo que de verdad hay
  const markTrades = async (ids, state) => {
    if (!ids.length) return false;
    const n = ids.length;
    const what = `${n} trade${n === 1 ? '' : 's'}`;
    if (state === 'deleted') {
      const ok = await confirmAction({
        title: 'Borrar del journal', subject: what, tone: 'danger', danger: true, account: false, confirmLabel: 'Borrar',
        lines: ['Salen del journal para siempre: de la lista, las cifras, los informes, la cabina y los semáforos. No se pueden devolver desde la app.',
          'El registro del bot y Bybit no cambian: lo que pasó en la cuenta sigue ahí. Si quieres poder verlos después, mejor archívalos.'],
      });
      if (!ok) return false;
    }
    const chosen = new Set(ids);
    markGen.current += 1;
    setData(d => d && {
      ...d,
      trades: (d.trades || []).flatMap((t) => {
        if (!chosen.has(t.trade_id)) return [t];
        if (state === 'deleted') return [];
        const { mark, ...rest } = t;
        return [state ? { ...rest, mark: state } : rest];
      }),
    });
    if (state && ids.includes(selectedId) && state !== 'excluded') setSelectedId(null);
    setReport(null);
    notify({ tone: 'ok', title: `${what} ${MARK_DONE[state || '']}.` });
    // Devolver un trade de prueba (04/12) lo deja «counted»: sin eso volvería a quedar excluido por ser de prueba
    const tests = new Set(listed.filter(t => t.test).map(t => t.trade_id));
    const groups = state ? [[state, ids]] : [['', ids.filter(id => !tests.has(id))], ['counted', ids.filter(id => tests.has(id))]];
    const save = () => Promise.all(groups.filter(([, list]) => list.length)
      .map(([s, list]) => postJson('/api/journal/marks', { trade_ids: list, state: s })))
      .catch((e) => notify({ tone: 'bad', title: 'No se guardó en el servidor: la lista vuelve a como estaba.', text: e.message }))
      .finally(() => {
        markGen.current += 1;
        setMarkRev(v => v + 1);   // el informe nuevo se vuelve a pedir sin ellos
        read();
      });
    markChain.current = markChain.current.then(save, save);
    return true;
  };
  const saveNote = async (trade, text) => {
    setBusy(true);
    try {
      await postJson(String(trade.trade_id).startsWith('sim-') ? `/api/stocks/sim/${encodeURIComponent(trade.trade_id)}/note`
        : `/api/bot/journal/${encodeURIComponent(trade.trade_id)}/note`, { text });
      await read();
      notify({ tone: 'ok', title: 'Nota guardada.' });
      return true;
    } catch (e) {
      notify({ tone: 'bad', title: 'La nota no se guardó.', text: e.message });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const askReport = async (group = reportGroup, moment = reportMoment) => {
    setReportBusy(true);
    try {
      setReport(await getJson(`/api/journal/report?days=${period.days}&group=${encodeURIComponent(group)}&moment=${moment}${monthWindow(period)}`));
    } catch (e) {
      setReport({ error: e.message });
    } finally {
      setReportBusy(false);
    }
  };

  const chooseReport = (group, moment) => {
    setReportGroup(group);
    setReportMoment(moment);
    askReport(group, moment);
  };
  // En el detalle, el informe de todos los trades al decidir ya lo trajo el informe nuevo: no hace falta armarlo otra vez
  const shownReport = report || (!reportGroup && reportMoment === 'decision' && story && !story.error ? story : null);
  const showDetail = (open) => { setDetailOpen(open); save(DETAIL_KEY, open ? '1' : '0'); };
  const goDetail = (ref = detailRef) => setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  // Desde el informe nuevo: una parte del seguimiento (con una lección ya escrita) o solo una estrategia
  const openDetail = (insightTab, prefill = null) => {
    showDetail(true);
    setWant({ tab: insightTab, prefill, n: Date.now() });
    goDetail(insightsRef);
  };
  const onlyStrategy = (key) => {
    showDetail(true);
    chooseReport(key, reportMoment);
    goDetail();
  };
  const toExcel = async () => {
    setExcelBusy('Leyendo las medidas…');
    try {
      const name = await exportMeasures({ days: period.days, window: monthWindow(period), group: reportGroup, groups: shownReport?.groups, label: period.label, onProgress: setExcelBusy });
      notify({ tone: 'good', title: 'Medidas exportadas.', text: name });
    } catch (e) {
      notify({ tone: 'bad', title: 'No se pudo exportar.', text: e.message });
    } finally {
      setExcelBusy(null);
    }
  };

  const today = colombiaDay(now);
  const select = (key, label, list, allText) => (
    <select className="ux-input ux-select-sm" value={filters[key]} onChange={(e) => setFilters(f => ({ ...f, [key]: e.target.value }))} aria-label={label}>
      <option value="">{allText}</option>
      {list.map(item => <option key={item} value={item}>{item}</option>)}
    </select>
  );
  const aside = (
    <span className="ux-row ux-gap-6">
      <select className="ux-input ux-select-sm ux-strong" value={source} onChange={(e) => chooseSource(e.target.value)} aria-label="Fuente"
        title="Bybit: los trades del bot. Alpaca: los trades de acciones del bot en su cuenta de Alpaca. Entrenamiento: las órdenes simuladas de acciones en diferido, sin dinero">
        {SOURCES.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
      <select className="ux-input ux-select-sm ux-strong" value={periodId} onChange={(e) => choosePeriod(e.target.value)} aria-label="Periodo">
        {PERIODS.map(([id]) => <option key={id} value={id}>{periodRange(id, now).label}</option>)}
      </select>
      {choices.accounts.length > 1 && select('account', 'Cuenta', choices.accounts, 'Cuenta: todas')}
      {select('symbol', 'Moneda', choices.symbols, 'Moneda: todas')}
      {select('origin', 'Origen', choices.origins, 'Origen: todos')}
      {!sim && <span className="ux-sep ux-sep-sm" />}
      {!sim && <button type="button" className="ux-btn ux-btn-sm ux-btn-ghost" disabled={busy} onClick={sync} title={alpaca ? 'Pedir ya a Alpaca las ejecuciones de la cuenta' : 'Pedir ya a Bybit los cierres de los últimos 7 días (el bot los pide cada minuto)'}>
        <IconRefresh size={12} />{syncedAt ? `${alpaca ? 'Alpaca' : 'Cierres de Bybit'}: ${timeAgo(syncedAt, now)}` : alpaca ? 'Pedir ejecuciones a Alpaca' : 'Pedir cierres a Bybit'}
      </button>}
    </span>
  );

  const body = () => {
    if (error && !data) return <div className="ux-scroll"><EmptyState icon={IconWarn} title="El journal no responde" text={error} action={{ label: 'Intentar otra vez', onClick: read }} /></div>;
    if (!data) return <div className="ux-scroll"><div className="ux-muted">{sim ? 'Leyendo el journal de entrenamiento…' : alpaca ? 'Leyendo el journal de acciones del bot…' : 'Leyendo el journal del bot…'}</div></div>;
    if (tab === 'trades') {
      return (
        <JournalTrades trades={inList} live={live} now={now} selectedId={selectedId} onSelect={(id) => { focusScroll.current = false; setSelectedId(id); }}
          dayFilter={dayFilter} onClearDay={() => setDayFilter(null)} onShowTrade={onShowTrade} measures={measures} readings={readings}
          catalog={catalog} busy={busy} onRemoveImage={removeImage} onSaveNote={saveNote} focusScroll={focusScroll.current} onMark={markTrades} />
      );
    }
    if (tab === 'dias') return <JournalDays closed={closed} period={period} today={today} onPickDay={(day) => { setDayFilter(day); chooseTab('trades'); }} />;
    if (tab === 'informes') {
      return (
        <div className="ux-scroll ux-col ux-gap-12">
          {!sim && !alpaca && (
            <JournalStory days={Math.max(1, Math.min(365, period.days || 30))} trades={closedAll} report={story}
              periodLabel={period.label} onDetail={openDetail} onOnly={onlyStrategy} />
          )}
          {!sim && !alpaca && (
            <button ref={detailRef} type="button" className="ux-btn" aria-expanded={detailOpen} onClick={() => showDetail(!detailOpen)}
              style={{ alignSelf: 'flex-start', scrollMarginTop: 8 }}>
              {detailOpen ? '▾ Ocultar el detalle' : '▸ Ver el detalle'}
              <span className="ux-muted ux-small">· las tablas de siempre: ganadoras contra perdedoras, la regla y las diez partes del seguimiento</span>
            </button>
          )}
          {sim || alpaca ? (
            <section className="ux-card ux-section">
              <span className="ux-small ux-muted">
                {alpaca ? 'Acciones con Alpaca: la decisión de cada trade (imagen, lo elegido y la nota) está en su ficha.'
                  : 'Entrenamiento de acciones: las medidas al decidir de cada trade están en su ficha (Trades › Medidas).'} El informe de
                ganadoras contra perdedoras y la regla del laboratorio son de los trades del bot en Bybit.
              </span>
            </section>
          ) : detailOpen && (
          <section className="ux-card ux-section">
            <div className="ux-row ux-gap-10 ux-wrap">
              <h2 className="ux-h2">Qué distingue a las ganadoras de las perdedoras</h2>
              <span className="ux-small ux-muted">medidas {MOMENTS.find(([id]) => id === reportMoment)?.[1].toLowerCase()} y la regla del laboratorio · {period.label.toLowerCase()}</span>
              <span className="ux-grow" />
              <select className="ux-input ux-select-sm" value={reportGroup} aria-label="Estrategia del informe" disabled={reportBusy}
                onChange={(e) => chooseReport(e.target.value, reportMoment)} title="Solo los trades de una estrategia de la central, los manuales o un origen">
                <option value="">Todos los trades</option>
                {(shownReport?.groups || []).map(g => <option key={g.key} value={g.key}>{g.label} ({g.n})</option>)}
              </select>
              <select className="ux-input ux-select-sm" value={reportMoment} aria-label="Momento de las medidas" disabled={reportBusy}
                onChange={(e) => chooseReport(reportGroup, e.target.value)} title="Comparar las medidas al decidir, al abrirse o al cerrarse la posición">
                {MOMENTS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
              </select>
              <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={reportBusy} onClick={() => askReport()}>
                {reportBusy ? 'Armando el informe…' : shownReport ? 'Armar otra vez' : 'Armar el informe'}
              </button>
              <button type="button" className="ux-btn ux-btn-sm" disabled={!!excelBusy} onClick={toExcel}
                title="Un Excel con una fila por trade cerrado y una columna por medida y momento (al decidir, al abrirse y al cerrarse), con su trayectoria; con la estrategia elegida, solo sus trades">
                {excelBusy || 'Medidas a Excel'}
              </button>
            </div>
            {shownReport ? <WinnersReport report={shownReport} onGroup={(key) => chooseReport(key, reportMoment)} /> : (
              <span className="ux-small ux-muted">Compara, en cada medida (las de App 1, Williams y SMC, el libro y los testigos), tus ganadoras con tus perdedoras, por estrategia y al decidir, al abrirse o al cerrarse, y lo que leía la regla del laboratorio. Calcula hasta 8 medidas y 8 lecturas que falten cada vez.</span>
            )}
          </section>
          )}
          {!sim && !alpaca && detailOpen && (
            <section ref={insightsRef} className="ux-card ux-section" style={{ scrollMarginTop: 8 }}>
              <JournalInsights days={Math.max(1, Math.min(365, period.days || 30))} group={reportGroup} want={want} />
            </section>
          )}
          <section className="ux-card ux-section">
            <JournalDashboard trades={closed} days={period.days} periodLabel={period.month ? period.label : null} />
          </section>
        </div>
      );
    }
    return <JournalSummary closed={closed} period={period} today={today} onDays={() => chooseTab('dias')} />;
  };

  return (
    <SuiteShell module="journal" active={active} onNavigate={onNavigate} onOpenTheme={onOpenTheme} tabs={TABS} tab={tab} onTab={chooseTab} aside={aside}
      info={error && data ? <span className="ux-down">{error}</span>
        : sim ? <span className="ux-muted">Entrenamiento: órdenes simuladas de acciones en diferido, con los trades reales que siguieron · sin dinero</span>
        : alpaca ? <span className="ux-muted">Acciones del bot en su cuenta de Alpaca ({data?.account?.mode === 'live' ? 'LIVE, dinero real' : 'paper'}) · neto de las tasas de las ventas</span> : null}>
      {body()}
    </SuiteShell>
  );
}
