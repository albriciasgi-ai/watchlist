import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../../config.js';
import { THEME, isNewTheme } from '../uiTheme.js';
import { TF_LABEL, describeRule, fmtR } from './ruleTester.js';
import { tones, Verdict, Scatter, Badge, NextStep, Heading, PickList, Num as ReportNum } from './ReportParts.jsx';
import { Tile, Tiles, Slider, FunnelLine, GenChart } from './SearchParts.jsx';
import { elementLabel, elementLabels } from './elementLabels.js';
import { notifyStoreChanged } from '../kitchen/kitchenSync.js';

/**
 * Pestaña "Búsqueda" del backtesting global: algoritmo genético sobre las casillas de la regla, solo en la fase 1.
 * Todo corre en el backend (rule_search.py). Aquí se elige la configuración, se sigue el avance y se leen las finalistas.
 * La validación interna de cada regla (lo posterior a la fecha de corte) solo se muestra cuando la búsqueda terminó.
 */

const SEARCH_KEY = 'tester_search_v1';
const NAMES = {
  CC: 'Cambio de carácter', VH: 'Volumen alto para su hora', LIQ: 'Barrido de liquidaciones', HM: 'Martillo o estrella',
  EN: 'Envolvente', DJ: 'Doji', RF: 'Flecha de Volumen de Respuesta', RB: 'Rombo de Volumen de Respuesta', GC: 'Gaussian Channel',
  BX: 'Ruptura de caja', BE: 'Borde de caja, hacia el centro', CP: 'Compresión (va con las dos órdenes stop)', FV: 'FVG nuevo',
  SP: 'Swing del detector', IM: 'Impulso',
  WD: 'Barra divergente (1.er sabio de Williams)', WA: 'AO tres barras (2.º sabio)', WF: 'Ruptura de fractal (3.er sabio)', WB: 'Sabio breakout (con el Alligator dormido)',
  BS: 'Ruptura de estructura (SMC)', OB: 'Order block (SMC)', BK: 'Breaker (SMC)', EQ: 'Barrido de iguales (SMC)',
  QA: 'Esfuerzo sin resultado (VPA)', QB: 'Ruptura con volumen (VPA)', QF: 'Ruptura sin volumen (VPA)', QR: 'Retroceso sin volumen (VPA)',
  QT: 'Prueba de poco volumen (VPA)', QS: 'Volumen de frenado o de techo (VPA)', QC: 'Clímax de volumen (VPA)', QE: 'Medidor VPA cruza el umbral',
  QV: 'Esfuerzo con resultado (VPA)', QG: 'Medidor VPA gira'
};
const DEFAULT_CONFIG = {
  tfs: [240], codes: ['CC', 'VH', 'HM', 'EN', 'DJ', 'RF', 'RB', 'GC', 'BX', 'BE', 'CP', 'FV', 'SP', 'IM', 'WD', 'WA', 'WF', 'BS', 'OB', 'BK', 'EQ'],
  population: 60, generations: 25, maxElements: 2,
  minTrades: 150, minCoins: 4, split: '2023-01-01', lines: true, invert: true, mutation: 0.1,
  flow: true, regime: true, trailing: true, straddle: true, stopEntry: true, williams: true, vpa: true, chain: true, checkNew: true, checkStocks: true, fitness: 'promedio',
  holdMargin: false,
  // Embudo (23/11): la fase 1 en tres tramos con hueco; la búsqueda trabaja en dos y el tercero es la puerta, con cupo
  funnel: true, split1: '2022-01-01', gapDays: 30, gateQuota: 10, phase2Quota: 5,
  // Con qué monedas elige, y el filtro de mercado como pieza
  group: 'base', market: true,
  // Desde el 02/12: partir de los elementos básicos o de una estrategia de la cocina (search_kitchen.py)
  from: 'elements', base: { id: '', v: 0, parts: ['params', 'steps', 'context', 'zone', 'exit', 'blocks'],
    catalog: ['williams', 'smc', 'vpa', 'velas', 'estructura', 'lineas'], maxExtra: 2, beatBase: true }
};
// Lo que se puede variar de una estrategia, en el orden de search_kitchen.PARTS
const KITCHEN_PARTS = [
  ['params', 'Parámetros de cada bloque', 'Los números y las opciones de cada bloque (velas, ATR, umbrales…) y la EMA que lee, con los rangos de la cocina. No los valores propios de un Elemento OF: cada juego distinto es otra lectura de los trades de la fase entera'],
  ['steps', 'Pasos', 'El plazo de cada paso, cómo se juntan sus bloques, el plazo entre pasos y, en un paso con varios bloques, quitar alguno'],
  ['context', 'Contexto', 'Quitar cada bloque del contexto, las velas en que cuenta un evento y sumar un filtro de una lista corta (lado de la EMA 50 o 200, EMA ordenadas, CVD, medidor VPA)'],
  ['zone', 'Zona', 'Qué se pide de la zona (cerca, la toca, sale de ella), a cuántos ATR, cuándo se mira, el sentido de cada tipo y quitar cada una'],
  ['exit', 'Salida', 'El stop (en ATR, tras la vela, en la zona o en el swing), su ATR, su aire, el objetivo en R y el tope del stop'],
  ['blocks', 'Sumar y cambiar bloques', 'Sumar bloques de otros indicadores (los grupos elegidos abajo): en el contexto, dentro de un paso o como paso nuevo, a favor o en contra, con sus parámetros de fábrica o multiplicados; y cambiar un bloque por otro de su familia (un sabio por otro, un elemento SMC por otro)'],
  ['side', 'Lado', 'Probar solo largos o solo cortos']
];
const kitchenTitle = (k) => (k ? `«${k.name}» v${k.v}` : '');
const GROUPS = [['base', 'las 7 de siempre'], ['new', 'las nuevas'], ['all', 'todas (las de siempre y las nuevas)']];
const day = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');
const REGIME_TITLES = [['trend', 'Tendencia de 4 horas'], ['vol', 'Volatilidad']];
// Las tres ventajas del tablero, en el orden en que se muestran (desde el 23/11 la búsqueda elige con ellas)
const THREE = [['edge', 'azar'], ['legEdge', 'tramo'], ['quarterEdge', 'su trimestre']];

const api = async (path, body) => {
  const response = await fetch(`${API_BASE_URL}${path}`, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  return response.json();
};

const loadConfig = () => {
  try {
    return { ...DEFAULT_CONFIG, ...(JSON.parse(localStorage.getItem(SEARCH_KEY)) || {}).config };
  } catch {
    return DEFAULT_CONFIG;
  }
};
const loadLast = () => {
  try {
    return (JSON.parse(localStorage.getItem(SEARCH_KEY)) || {}).last || null;
  } catch {
    return null;
  }
};
const store = (config, last) => {
  try {
    localStorage.setItem(SEARCH_KEY, JSON.stringify({ config, last }));
  } catch { /* sin almacenamiento se usa igual */ }
};

const tone = (value) => {
  if (!value) return undefined;
  if (value > 0) return isNewTheme() ? THEME.upText : '#0a7d5a';
  return isNewTheme() ? THEME.downText : '#c62828';
};
const R = ({ value, digits = 3 }) => <span style={{ color: tone(value) }}>{fmtR(value, digits)}</span>;
const Num = ({ value, onChange, min, max, step = 1, disabled }) => (
  <input type="number" value={value} min={min} max={max} step={step} disabled={disabled}
    onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} style={{ width: 64 }} />
);
const Check = ({ checked, onChange, children, title, disabled }) => (
  <label title={title}><input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />{children}</label>
);
// La etiqueta y el color de una finalista, por su veredicto
const verdictKind = (f) => {
  const text = f.verdict || '';
  if (f.candidate || /^Pasa la puerta$/.test(text)) return ['good', f.candidate ? 'Candidata a la fase 2' : 'Pasa la puerta', '#1F6B57'];
  if (/frágil/i.test(text)) return ['warn', 'Frágil', '#A15C00'];
  if (/descartar/i.test(text)) return ['bad', 'Descartar', '#C2410C'];
  return ['none', 'Sin juzgar', '#8A8478'];
};

/** El resumen del informe (el prototipo D): la respuesta, el embudo, búsqueda contra validación con las tarjetas, y qué hacer */
function SearchSummary({ report, cfg, picked, onPick, describe }) {
  const t = tones();
  const fins = report.finalists || [];
  const cands = fins.filter(f => verdictKind(f)[0] === 'good');
  const gate = !!report.funnel;
  const place = gate ? 'la puerta' : 'la validación';
  const luck = report.testedBefore > 0 && report.luckAllR != null ? report.luckAllR : report.luckR;
  const looked = fins.filter(f => !f.hold?.pending);
  const points = looked.map((f, i) => ({ id: f.key, label: String(fins.indexOf(f) + 1), x: f.train?.edge ?? 0, y: f.hold?.edge ?? 0,
    mx: f.train?.se ? 1.96 * f.train.se : 0, my: f.hold?.se ? 1.96 * f.hold.se : 0, color: verdictKind(f)[2], title: describe(f) }));
  if (report.base && !report.base.hold?.pending && report.base.train) {
    points.push({ id: 'base', label: 'B', x: report.base.train.edge ?? 0, y: report.base.hold?.edge ?? 0, mx: report.base.train.se ? 1.96 * report.base.train.se : 0,
      my: report.base.hold?.se ? 1.96 * report.base.hold.se : 0, color: '#6B665D', title: 'La estrategia tal como está' });
  }
  const sentence = (f) => {
    const n = (seg) => f[seg]?.n ?? 0;
    const e = (seg) => fmtR(f[seg]?.edge, 2);
    const m = (seg) => (f[seg]?.se ? `±${(1.96 * f[seg].se).toFixed(2)}` : '');
    if (f.hold?.pending) return `${e('train')} R sobre el azar en la búsqueda (${n('train')} trades). No miró ${place}.`;
    return `${e('train')} R sobre el azar en la búsqueda (${n('train')} trades, ${m('train')}) y ${e('hold')} en ${place} (${n('hold')}, ${m('hold')}). ${f.neighborsUp} de ${f.neighbors?.length ?? 0} vecinas ganan.`;
  };
  const steps = [
    { n: report.tested, text: 'reglas probadas' },
    { n: report.qualified, text: 'con trades suficientes' },
    { n: gate ? report.gate?.looked ?? fins.length : fins.length, text: gate ? 'finalistas miraron la puerta' : 'finalistas a la validación' },
    { n: cands.length, text: gate ? 'pasan la puerta' : 'candidatas a la fase 2', on: true }
  ];
  const title = cands.length ? `${cands.length === 1 ? '1 regla' : `${cands.length} reglas`} de ${report.tested} merece${cands.length === 1 ? '' : 'n'} la fase 2`
    : `Ninguna de las ${report.tested} reglas merece la fase 2`;
  return (
    <>
      <Verdict good={cands.length > 0} title={title}>
        {cands.length ? `Ganan en la búsqueda y en ${place}${gate ? '' : ', y sus vecinas aguantan'}. Con ${report.tested} reglas probadas, la mejor gana ${fmtR(luck, 2)} R por pura suerte.`
          : fins.length ? `Ninguna finalista aguanta en ${place}.` : 'Ninguna regla llegó a finalista.'}
      </Verdict>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', border: `1px solid ${t.line}`, borderRadius: 10, overflow: 'hidden', marginBottom: 10 }}>
        {steps.map((s, i) => (
          <div key={i} style={{ padding: '10px 12px', borderLeft: i ? `1px solid ${t.line}` : 'none', background: s.on && s.n ? t.accentSoft : undefined }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: s.on && s.n ? t.accent : t.ink }}>{s.n ?? '—'}</div>
            <div style={{ fontSize: 11, lineHeight: 1.35, color: t.muted }}>{s.text}</div>
          </div>
        ))}
      </div>
      {fins.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
          {points.length > 0 && (
            <div style={{ flex: '1 1 300px', minWidth: 0 }}>
              <Heading sub={`A la derecha, ganó en la búsqueda; arriba, en ${place}. Las cruces son su margen. Un clic la elige.`}>¿Siguen ganando con datos nuevos?</Heading>
              <Scatter points={points} luck={luck} picked={picked} onPick={onPick} xLabel="búsqueda (R)" yLabel={`ganó en ${place}`} />
            </div>
          )}
          <div style={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {fins.map((f, i) => {
              const [kind, badge, color] = verdictKind(f);
              const on = f.key === picked;
              return (
                <button key={f.key} type="button" onClick={() => onPick(f.key)}
                  style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'flex-start', border: `1px solid ${on ? t.accent : t.line}`, borderRadius: 10, padding: '10px 12px', background: on ? t.accentSoft : undefined }}>
                  <ReportNum color={color}>{i + 1}</ReportNum>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                    <b style={{ fontSize: 13, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={describe(f)}>{describe(f)}</b>
                    <span><Badge kind={kind}>{badge}</Badge></span>
                    <span style={{ fontSize: 12, lineHeight: 1.45, color: t.muted }}>{sentence(f)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <NextStep>
        {cands.length ? `Lleva a la fase 2 solo ${cands.length === 1 ? 'la candidata' : 'dos o tres de las candidatas'}, elegidas ahora y sin ajustarlas después. Con ventajas chicas, la comisión y el deslizamiento se las pueden comer.`
          : fins.length ? 'Ninguna merece la fase 2. Prueba otros elementos, otro marco o una búsqueda desde una estrategia de la cocina.'
            : 'No hubo finalistas: baja el mínimo de trades o prueba otros elementos.'}
      </NextStep>
    </>
  );
}

const STATE = { running: 'corriendo', done: 'terminada', stopped: 'detenida', error: 'con error' };
const date = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '');

export default function RuleSearchTab({ onLoadRule, onOpenKitchen, freeMode = false }) {
  const [config, setConfig] = useState(loadConfig);
  const [current, setCurrent] = useState(loadLast);
  const [data, setData] = useState(null);
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const patch = (change) => setConfig(previous => ({ ...previous, ...change }));
  const toggle = (key, value) => setConfig(previous => {
    const has = previous[key].includes(value);
    return { ...previous, [key]: has ? previous[key].filter(x => x !== value) : [...previous[key], value] };
  });

  useEffect(() => store(config, current), [config, current]);
  // Las estrategias de la cocina guardadas, para partir de una
  const [strategies, setStrategies] = useState(null);   // null: todavía no llegó la lista
  const [genes, setGenes] = useState(null);
  const fromKitchen = config.from === 'kitchen';
  useEffect(() => {
    if (!fromKitchen) return;
    api('/api/kitchen/strategies').then(r => r.success && setStrategies((r.list || []).filter(x => ['5m', '15m', '1h', '4h'].includes(x.tf)))).catch(() => setStrategies([]));
  }, [fromKitchen]);
  const baseItem = (strategies || []).find(x => x.id === config.base?.id) || null;
  const setBase = (change) => setConfig(previous => ({ ...previous, base: { ...DEFAULT_CONFIG.base, ...previous.base, ...change } }));
  const baseCfg = { ...DEFAULT_CONFIG.base, ...(config.base || {}) };
  const partsKey = `${(baseCfg.parts || []).join(',')}|${(baseCfg.catalog || []).join(',')}|${baseCfg.maxExtra}`;
  const baseSent = () => ({ from: 'kitchen', id: baseCfg.id, v: baseCfg.v, parts: baseCfg.parts, catalog: baseCfg.catalog,
    maxExtra: baseCfg.maxExtra, beatBase: baseCfg.beatBase !== false });
  useEffect(() => {
    if (!fromKitchen || !config.base?.id || !config.base?.v) { setGenes(null); return undefined; }
    let alive = true;
    const timer = setTimeout(() => {
      api('/api/search/kitchen-genes', baseSent())
        .then(r => { if (alive) setGenes(r); }).catch(error => alive && setGenes({ success: false, message: error.message }));
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [fromKitchen, config.base?.id, config.base?.v, partsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const togglePart = (part) => {
    const parts = baseCfg.parts || [];
    setBase({ parts: parts.includes(part) ? parts.filter(x => x !== part) : [...parts, part] });
  };
  const toggleGroup = (group) => {
    const groups = baseCfg.catalog || [];
    setBase({ catalog: groups.includes(group) ? groups.filter(x => x !== group) : [...groups, group] });
  };
  // Una candidata guardada en la cocina (03/12): como estrategia nueva (sale en la lista de «Armar») o como versión de la
  // de la base. Lo que respondió queda bajo su candidata, con «Abrirla en «Armar»»
  const [savedOf, setSavedOf] = useState({});
  useEffect(() => { setSavedOf({}); }, [data?.id]);
  const saveCandidate = async (key, as, label) => {
    if (!data?.id) return;
    setSavedOf(previous => ({ ...previous, [key]: { busy: true } }));
    try {
      const answer = await api(`/api/search/${data.id}/save-version`, { key, as, label });
      setSavedOf(previous => ({ ...previous, [key]: answer }));
      if (answer.success && !answer.already) notifyStoreChanged();
    } catch (error) {
      setSavedOf(previous => ({ ...previous, [key]: { success: false, message: error.message } }));
    }
  };
  const savedText = (answer) => {
    if (!answer) return null;
    if (answer.busy) return 'Guardando…';
    if (!answer.success) return answer.message || 'No se pudo guardar';
    if (answer.already === 'base') return `Es igual a la versión ${answer.v} de «${answer.name}»: ya estaba guardada y no se guardó otra.`;
    if (answer.already === 'saved') return `Ya estaba guardada como «${answer.name}».`;
    return answer.new
      ? `Guardada como estrategia nueva: «${answer.name}». Sale en la lista de «Armar» y en la simulación manual (${answer.tf}).`
      : `Guardada como versión ${answer.v} de «${answer.name}»: en «Armar», ábrela y elige la versión ${answer.v}.`;
  };
  const openKitchen = (doc, k) => onOpenKitchen?.({
    kitchen: { doc, exit: doc?.exit }, kitchenRef: { id: k.id, v: k.v, name: k.name }, tf: k.tf
  });
  const loadList = useCallback(() => api('/api/search/list').then(r => r.success && setList(r.searches)).catch(() => {}), []);
  useEffect(() => { loadList(); }, [loadList]);

  const refresh = useCallback(async (id) => {
    if (!id) return;
    const answer = await api(`/api/search/${id}`);
    if (answer.success) setData(answer);
    else setMessage(answer.message);
  }, []);
  useEffect(() => { refresh(current).catch(error => setMessage(error.message)); }, [current, refresh]);
  useEffect(() => {
    if (data?.state !== 'running') return undefined;
    const timer = setInterval(() => refresh(data.id).catch(() => {}), 3000);
    return () => clearInterval(timer);
  }, [data?.state, data?.id, refresh]);
  useEffect(() => { if (data && data.state !== 'running') loadList(); }, [data?.state, loadList]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Ver" en la lista de arriba abre la búsqueda y lleva el panel a su informe, que queda debajo del formulario
  const shownRef = useRef(null);
  const scrollToShown = useRef(false);
  useEffect(() => {
    if (!scrollToShown.current || !data || data.id !== current) return;
    scrollToShown.current = false;
    shownRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [data, current]);
  const view = (id) => {
    scrollToShown.current = true;
    setCurrent(id);
  };

  const start = async (resume) => {
    setBusy(true);
    setMessage('');
    try {
      const sent = { ...config, base: fromKitchen ? baseSent() : null, free: freeMode };
      const answer = await api('/api/search/start', resume ? { resume } : { config: sent });
      if (!answer.success) {
        setMessage(answer.message);
        return;
      }
      if (answer.already) setMessage('Ya había una búsqueda corriendo: se sigue esa.');
      setCurrent(answer.search);
      await refresh(answer.search);
      loadList();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    if (!data?.id) return;
    await api(`/api/search/stop/${data.id}`, {}).catch(error => setMessage(error.message));
    setMessage('Se detiene al terminar la regla en curso. Lo hecho queda guardado y se puede retomar.');
  };

  const running = data?.state === 'running';
  const report = data?.report;
  // El informe (03/12): la finalista cuyo análisis completo se ve; de fábrica, la primera candidata o la primera finalista
  const [shownKeyRaw, setShownKey] = useState(null);
  const finalistKeys = (report?.finalists || []).map(f => f.key).concat(report?.base ? ['base'] : []);
  const shownKey = finalistKeys.includes(shownKeyRaw) ? shownKeyRaw
    : ((report?.finalists || []).find(f => f.candidate || /^Pasa la puerta$/.test(f.verdict)) || report?.finalists?.[0])?.key || (report?.base ? 'base' : null);
  const describeFinalist = (f) => (f.changes ? (f.changes.length ? f.changes.join(' · ') : 'La estrategia tal como está') : describeRule(f.rule));
  const pickItems = [...(report?.finalists || []).map((f, i) => ({ key: f.key, num: i + 1, name: describeFinalist(f), color: verdictKind(f)[2], title: f.verdict })),
    ...(report?.base ? [{ key: 'base', num: 'B', name: 'La estrategia tal como está', color: '#6B665D' }] : [])];
  const cfg = data?.config;
  const job = data?.job;
  const pct = job?.total ? Math.round(100 * job.done / job.total) : 0;
  const estimate = (config.population || 0) * (config.generations || 0);

  return (
    <>
      <div className="rt-note" style={{ marginBottom: 8 }}>
        Un algoritmo genético arma reglas con las mismas casillas de la pestaña «Avanzado» (elementos, ventana, entrada, stop, salida y un filtro
        de VWAP o EMA), las corre en todas las monedas y se queda con las mejores para cruzarlas y mutarlas. Usa solo la <b>fase 1</b>, partida
        en dos: elige con lo anterior a la fecha de corte y guarda lo posterior como <b>validación</b>, que no decide nada y solo se muestra al
        terminar. Corre en el backend, sin gastar tokens. Las fases 2 y 3 no se tocan.
      </div>

      {list.length > 0 && (
        <div className="rt-group">
          <h4>Búsquedas anteriores</h4>
          <table className="rt-table">
            <thead><tr><th style={{ textAlign: 'left' }}>Búsqueda</th><th>Estado</th><th>Candidatas</th><th></th></tr></thead>
            <tbody>
              {list.map(s => (
                <tr key={s.id}>
                  <td style={{ whiteSpace: 'normal', textAlign: 'left' }}>{date(s.startedAt)}<br /><span className="rt-note">{s.config.tfs.map(tf => TF_LABEL[tf]).join(', ')} · {s.config.kitchen ? `desde ${kitchenTitle(s.config.kitchen)}` : elementLabels(s.config.codes, ', ')} · {s.tested} reglas</span></td>
                  <td>{STATE[s.state] || s.state}</td><td>{s.state === 'done' ? s.candidates : '—'}</td>
                  <td>
                    <button type="button" className="rt-btn" disabled={s.id === data?.id} onClick={() => view(s.id)}>
                      {s.id === data?.id ? 'Abierta' : 'Ver'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!running && (
        <div className="rt-group">
          <h4>Búsqueda nueva</h4>
          <Heading>¿De dónde parte?</Heading>
          <Tiles>
            <Tile radio title="Los elementos básicos" text="Arma reglas desde cero con las casillas de «Avanzado»." on={!fromKitchen} onClick={() => patch({ from: 'elements' })} />
            <Tile radio title="Una estrategia de la cocina" text="Parte de ella y prueba variaciones, sin cambiar su estructura." on={fromKitchen} onClick={() => patch({ from: 'kitchen' })} />
          </Tiles>
          {fromKitchen ? (
            <>
              <div className="rt-row">
                <span>Estrategia</span>
                <select value={config.base?.id || ''} style={{ maxWidth: 260 }}
                  onChange={(e) => { const item = (strategies || []).find(x => x.id === e.target.value); setBase({ id: e.target.value, v: item ? item.versions[item.versions.length - 1].v : 0 }); }}>
                  <option value="">Elige una…</option>
                  {(strategies || []).map(x => <option key={x.id} value={x.id}>{x.name} · {x.tf}</option>)}
                </select>
                {baseItem && (
                  <select value={config.base?.v || ''} onChange={(e) => setBase({ v: Number(e.target.value) })}>
                    {baseItem.versions.map(v => <option key={v.v} value={v.v}>versión {v.v}</option>)}
                  </select>
                )}
              </div>
              {strategies === null && <div className="rt-note">Leyendo las estrategias guardadas…</div>}
              {strategies?.length === 0 && <div className="rt-note">No hay estrategias guardadas en 5m, 15m, 1h o 4h: se arman en la pestaña «Armar».</div>}
              <Heading sub="Cada tarjeta dice qué toca. Lo demás queda como en la estrategia.">¿Qué puede cambiar?</Heading>
              <Tiles>
                {KITCHEN_PARTS.map(([part, label, title]) => (
                  <Tile key={part} title={label} text={title.split(/[.:]/)[0]} on={(baseCfg.parts || []).includes(part)} onClick={() => togglePart(part)} />
                ))}
              </Tiles>
              {(baseCfg.parts || []).includes('blocks') && (
                <>
                  <div className="rt-row">
                    <span title="Hasta cuántos bloques de otros indicadores puede sumar cada candidata">Sumar hasta</span>
                    <Num value={baseCfg.maxExtra} min={1} max={5} onChange={(maxExtra) => setBase({ maxExtra: Math.max(1, Math.min(5, Number(maxExtra) || 1)) })} />
                    <span>bloques, de</span>
                  </div>
                  <div className="rt-chips" style={{ margin: '4px 0' }}>
                    {(genes?.catalog || []).map(c => (
                      <button key={c.group} type="button" className={`rt-chip${(baseCfg.catalog || []).includes(c.group) ? ' on' : ''}`}
                        onClick={() => toggleGroup(c.group)} title={`${c.n} bloques`}>{c.label} · {c.n}</button>
                    ))}
                  </div>
                </>
              )}
              <div className="rt-row">
                <Check checked={baseCfg.beatBase !== false} onChange={(beatBase) => setBase({ beatBase })}
                  title="La aptitud resta lo que le falta para el R por trade de la estrategia en su peor tramo, y a la puerta solo llega la que le gana a la estrategia en sus dos tramos. Sin marcar, basta ganarle al azar (con un stop más corto se le gana al azar con un R casi en cero)">
                  Pedir más R por trade que la estrategia</Check>
              </div>
              {genes && !genes.success && <div className="rt-warn">{genes.message}</div>}
              {genes?.success && (
                <details className="rt-note" style={{ margin: '4px 0' }}>
                  <summary>{genes.genes} cosas que variar en {TF_LABEL[genes.tf] || genes.tf} (cada candidata es otra versión, juzgada como una regla más)</summary>
                  {KITCHEN_PARTS.filter(([part]) => genes.parts[part]).map(([part, label]) => (
                    <div key={part} style={{ marginTop: 4 }}><b>{label}</b>
                      {genes.parts[part].map((g, i) => (
                        <div key={i}>{g.label}: {g.options.map((o, j) => (j === g.base ? <b key={j}>{o}</b> : <span key={j}>{o}</span>)).reduce((acc, x, j) => (j ? [...acc, ' · ', x] : [x]), [])}</div>
                      ))}
                    </div>
                  ))}
                  {genes.needs?.length > 0 && <div style={{ marginTop: 4 }}>Lee del gráfico: {genes.needs.join(', ')} (con los ajustes que guardó la versión).</div>}
                </details>
              )}
              <div className="rt-note">
                {freeMode && <b>Sin gasto de las fases: la puerta no suma las miradas de búsquedas anteriores. </b>}
                La primera candidata es la estrategia tal como está; las demás nacen cerca de ella y se cruzan y mutan. Las candidatas no se anotan
                en el registro del probador: cuentan en la suerte de la búsqueda, como las de siempre. Si la estrategia se armó mirando la fase 1
                entera, la puerta no llega limpia.
              </div>
            </>
          ) : (
            <>
          <div className="rt-row">
            <span>Marcos</span>
            {[60, 240, 1440].map(tf => <button key={tf} type="button" className={`rt-btn${config.tfs.includes(tf) ? ' on' : ''}`} onClick={() => toggle('tfs', tf)}>{TF_LABEL[tf]}</button>)}
          </div>
          {config.tfs.includes(60) && <div className="rt-note">En 1h, la primera vez detecta los elementos de la fase en cada moneda con almacén: varios minutos por moneda.</div>}
          <div className="rt-chips" style={{ margin: '6px 0' }}>
            {Object.keys(NAMES).map(code => (
              <button key={code} type="button" className={`rt-chip${config.codes.includes(code) ? ' on' : ''}`} onClick={() => toggle('codes', code)}
                title={`${code} · ${NAMES[code]}${code === 'LIQ' ? ' · lento: arma las zonas de liquidaciones en cada vela' : ''}`}>
                {elementLabel(code, NAMES[code])}
              </button>
            ))}
          </div>
          <div className="rt-row">
            <span>Hasta</span><Num value={config.maxElements} min={1} max={3} onChange={(maxElements) => patch({ maxElements })} /><span>elementos por regla</span>
            <Check checked={config.lines} onChange={(lines) => patch({ lines })}>filtro de VWAP o EMA</Check>
            <Check checked={config.invert} onChange={(invert) => patch({ invert })}>puede invertir</Check>
          </div>
          <div className="rt-row">
            <span>Puede usar</span>
            <Check checked={config.flow !== false} onChange={(flow) => patch({ flow })} title="Filtros de CVD de N velas a favor y de OI">filtros de CVD y OI</Check>
            <Check checked={config.regime !== false} onChange={(regime) => patch({ regime })} title="Solo dentro, solo fuera o solo tras romper un rango">régimen</Check>
            <Check checked={config.market !== false} onChange={(market) => patch({ market })} title="El filtro de mercado de la pestaña Avanzado: sin subida con volatilidad alta, solo en rango, solo en tendencia, solo con volatilidad baja o solo con volatilidad alta, medido en velas de 4 horas">mercado</Check>
            <Check checked={config.trailing !== false} onChange={(trailing) => patch({ trailing })} title="Trailing a 3 o 4 ATR o al 5% del mejor precio, con arranque y stop a la entrada">trailing</Check>
            <Check checked={config.straddle !== false} onChange={(straddle) => patch({ straddle })} title="Dos órdenes stop, una arriba y otra abajo: entra la primera">dos órdenes stop</Check>
            <Check checked={config.stopEntry !== false} onChange={(stopEntry) => patch({ stopEntry })} title="Una orden stop a favor en el borde de la zona del elemento, como los sabios de Williams, y la salida bajo el mínimo de las últimas 3 o 5 velas (con el trailing)">orden stop a favor</Check>
            <Check checked={config.williams !== false} onChange={(williams) => patch({ williams })} title="Alligator despierto, del lado de los dientes o dormido; zona de Williams a favor; AO y AC a favor; Gator comiendo o despierto; vela verde o squat del MFI; premium y discount, y a favor de la estructura mayor SMC; objetivo en el máximo o mínimo del rango SMC">filtros de Williams y SMC</Check>
            <Check checked={config.vpa !== false} onChange={(vpa) => patch({ vpa })} title="El medidor del Lector VPA en la vela de la señal: a favor del trade, o que no esté en contra">medidor VPA</Check>
            <Check checked={config.chain !== false} onChange={(chain) => patch({ chain })} title="Flujos on-chain diarios de Coin Metrics: flujo neto de BTC o ETH a los exchanges, o emisión de USDT y USDC, en 7 o 30 días, a favor del trade o que no vaya en contra">flujos on-chain</Check>
          </div>
            </>
          )}
          <div className="rt-row">
            <span title="Promedio: la ventaja sobre el azar con el mismo stop y salida (la pared del tablero), menos su margen agrupado por semana y por mes (el más ancho). Seguir el tramo y el azar del trimestre y el lado se calculan y se muestran, pero no eligen. Constancia: la mediana de la ventaja de cada trimestre del tramo de búsqueda (cada trimestre contra el azar de la moneda); no la mueven uno o dos trimestres excepcionales, y premia las reglas que ganan un poco casi siempre">Elegir por</span>
            <select value={config.fitness || 'promedio'} onChange={(e) => patch({ fitness: e.target.value })}>
              <option value="promedio">promedio de la ventaja</option>
              <option value="constancia">constancia por trimestre</option>
            </select>
          </div>
          <div className="rt-row">
            <Check checked={!!config.holdMargin} onChange={(holdMargin) => patch({ holdMargin })}
              title="Una finalista es candidata si en la validación (o en la puerta) le gana al azar, la pared del tablero, y sus vecinas aguantan. Marcado, además tiene que ganarle con margen y con R positivo, como «pasa» en el tablero. En la validación hay pocos trades: con el margen casi ninguna queda, y se descartan reglas que podrían mejorarse. El margen lo pide después el tablero, en la fase 2">
              {config.funnel !== false ? 'En la puerta, pedir también el margen (el de todas las miradas)' : 'En la validación, pedir también el margen'}</Check>
          </div>
          <div className="rt-row">
            <Check checked={config.checkNew !== false} onChange={(checkNew) => patch({ checkNew })}
              title="Al terminar, cada finalista se corre también en las monedas nuevas, en toda su fase 1. Nunca eligen nada: solo dicen si lo encontrado se repite en monedas que la búsqueda no vio">
              Al terminar, comprobar las finalistas en las monedas nuevas</Check>
            <Check checked={config.checkStocks !== false} onChange={(checkStocks) => patch({ checkStocks })}
              title="Y en las acciones de Alpaca (otro mercado, desde 2016), en su fase 1 con los mismos dos tramos. Solo informa">y en las acciones</Check>
          </div>
          <div className="rt-row">
            <span title="Las monedas con que la búsqueda califica cada regla. Con las nuevas hay muchos más trades y los márgenes son más angostos, pero cada regla tarda unas 6 veces más. Al terminar, las finalistas se corren además en el otro grupo, que no eligió nada">Elegir con</span>
            <select value={config.group || 'base'} onChange={(e) => patch({ group: e.target.value })}>
              {GROUPS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </div>
          <div className="rt-note">
            {(config.group || 'base') === 'base'
              ? 'La búsqueda elige con las 7 monedas de siempre.'
              : 'Con las monedas nuevas cada regla tarda unas 6 veces más (15 a 25 s en 4h): conviene menos población o menos generaciones.'}
            {' '}Con más piezas hay más reglas posibles y más suerte: el umbral de suerte del informe lo tiene en cuenta.
          </div>
          <Heading>¿Cuánto busca?</Heading>
          <Slider label="Candidatas por generación" value={config.population} min={10} max={300} step={5} onChange={(population) => patch({ population })}
            note="Más candidatas: más variedad, más tiempo." />
          <Slider label="Generaciones" value={config.generations} min={1} max={200} onChange={(generations) => patch({ generations })}
            note="Cada una cruza y muta las mejores de la anterior." />
          <div className="rt-row">
            <span>mutación</span><Num value={config.mutation} min={0.01} max={0.5} step={0.01} onChange={(mutation) => patch({ mutation })} />
            <span className="rt-note" style={{ margin: 0 }}>Hasta <b>{estimate.toLocaleString('es-CO')}</b> reglas</span>
          </div>
          <div className="rt-row">
            <span>Mínimo</span><Num value={config.minTrades} min={20} max={5000} onChange={(minTrades) => patch({ minTrades })} /><span>trades y a favor en</span>
            <Num value={config.minCoins} min={1} max={50} onChange={(minCoins) => patch({ minCoins })} /><span>monedas</span>
          </div>
          <Heading>¿Cómo la juzga?</Heading>
          <FunnelLine funnel={config.funnel !== false} split1={config.split1} split={config.split} gapDays={config.gapDays || 0} />
          <div className="rt-row">
            <Check checked={config.funnel !== false} onChange={(funnel) => patch({ funnel })}
              title="La fase 1 se parte en tres tramos seguidos, con un hueco entre ellos. La búsqueda trabaja en los dos primeros y califica cada regla por el peor de los dos. El tercero es la puerta: nadie lo mira mientras se busca, y al terminar solo lo ven las mejores, con cupo. Así lo que se gasta probando queda en la fase 1 y las fases 2 y 3 llegan limpias. Sin marcar: los dos tramos de antes, con la validación calculada para todas las reglas">
              Embudo: tres tramos y una puerta con cupo</Check>
          </div>
          {config.funnel !== false && (
            <>
              <div className="rt-row">
                <span title="Hasta aquí va el primer tramo de búsqueda; desde aquí (más el hueco), el segundo. Al menos 180 días antes de la puerta">Primer corte</span>
                <input type="date" value={config.split1} min="2020-12-01" max="2023-04-01" onChange={(e) => patch({ split1: e.target.value })} />
                <span title="Días sin usar tras cada corte: lo que miran hacia atrás las medidas, para que un tramo no herede nada del anterior">hueco</span>
                <Num value={config.gapDays} min={0} max={60} onChange={(gapDays) => patch({ gapDays })} /><span>días</span>
              </div>
              <div className="rt-row">
                <span title="Cuántas finalistas miran la puerta. Cada mirada sube el margen que la puerta pide: con 10, 2.6 errores en vez de 1.6">Cupo de la puerta</span>
                <Num value={config.gateQuota} min={5} max={20} onChange={(gateQuota) => patch({ gateQuota })} />
                <span title="De las que pasan la puerta, cuántas quedan como candidatas a la fase 2">y para la fase 2</span>
                <Num value={config.phase2Quota} min={3} max={5} onChange={(phase2Quota) => patch({ phase2Quota })} />
              </div>
            </>
          )}
          <div className="rt-row">
            <span>{config.funnel !== false ? 'Puerta desde' : 'Validación desde'}</span>
            <input type="date" value={config.split} min="2021-06-01" max="2023-10-01" onChange={(e) => patch({ split: e.target.value })} />
            <span className="rt-note">hasta el final de la fase 1 (31/12/2023)</span>
          </div>
          <div className="rt-note">
            Hasta {estimate.toLocaleString('es-CO')} reglas (las repetidas no se vuelven a correr), unos 2 a 4 s cada una en 4h. Se puede dejar corriendo:
            cada generación queda guardada, y si se corta se retoma.
          </div>
          <button type="button" className="rt-btn primary" style={{ width: '100%', padding: '6px 0', margin: '6px 0' }}
            disabled={busy || (fromKitchen ? !(config.base?.id && config.base?.v && genes?.success) : (!config.tfs.length || !config.codes.length))} onClick={() => start(null)}>
            {busy ? 'Empezando…' : 'Empezar la búsqueda'}
          </button>
        </div>
      )}
      {message && <div className="rt-warn">{message}</div>}

      {data && (
        <div className="rt-group" ref={shownRef}>
          <h4>Búsqueda {data.id} · {STATE[data.state] || data.state}</h4>
          <div className="rt-note">
            {cfg.tfs.map(tf => TF_LABEL[tf]).join(', ')} · {cfg.kitchen
              ? `desde la estrategia ${kitchenTitle(cfg.kitchen)}, variando ${KITCHEN_PARTS.filter(([p]) => cfg.kitchen.parts.includes(p)).map(([, label]) => label.toLowerCase()).join(', ')}`
              : `${elementLabels(cfg.codes, ', ')} · hasta ${cfg.maxElements} elementos`} · población {cfg.population} ·
            {' '}{cfg.generations} generaciones · {cfg.group === 'new' ? 'elige con las monedas nuevas · ' : cfg.group === 'all' ? 'elige con todas las monedas · ' : ''}
            {cfg.funnel
              ? `embudo: tramos hasta el ${day(cfg.split1)} y del ${day(cfg.split1)} al ${day(cfg.split)}, puerta desde el ${day(cfg.split)}, hueco de ${cfg.gapDays} días, cupo ${cfg.gateQuota} y ${cfg.phase2Quota}`
              : `validación desde ${cfg.split}`}
            {cfg.controls === 'tres' || cfg.controls === 'azar'
              ? ` · ${cfg.controls === 'azar' ? 'con el azar como pared' : 'con los tres controles'} · candidatas ${cfg.holdMargin ? 'con' : 'sin'} margen en la ${cfg.funnel ? 'puerta' : 'validación'}` : ''}
            {' '}· semilla {cfg.seed} · empezada {date(data.startedAt)}
          </div>
          {running && job && (
            <>
              <div className="rt-progress" style={{ margin: '6px 0' }}><div style={{ width: `${pct}%` }} /></div>
              <div className="rt-note">{job.stage}</div>
              <button type="button" className="rt-btn" onClick={stop} style={{ marginTop: 4 }}>Detener</button>
            </>
          )}
          {data.state === 'error' && <div className="rt-warn">{data.error}</div>}
          {(data.state === 'stopped' || data.state === 'error') && (
            <button type="button" className="rt-btn primary" disabled={busy} onClick={() => start(data.id)} style={{ marginTop: 4 }}>
              Retomar desde la generación {data.generation + 1}
            </button>
          )}
          <div className="rt-note" style={{ marginTop: 6 }}>Reglas distintas probadas: <b>{data.tested}</b>. Generación {data.generation} de {cfg.generations}.</div>
          <GenChart history={data.history} />
          {data.history?.length > 0 && (
            <table className="rt-table" style={{ marginTop: 4 }}>
              <thead><tr><th>Gen.</th><th>Mejor aptitud</th><th>Mediana</th><th>Con trades suficientes</th><th>Probadas</th></tr></thead>
              <tbody>
                {data.history.slice(-8).map(h => (
                  <tr key={h.generation}><td>{h.generation}</td><td><R value={h.best} /></td><td><R value={h.median} /></td><td>{h.qualified}</td><td>{h.tested}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {report && (
        <div className="rt-group">
          <h4>Resultado</h4>
          <SearchSummary report={report} cfg={cfg} picked={shownKey} onPick={setShownKey} describe={describeFinalist} />
          <Heading sub="Elige una de las mejores, en la lista o en el gráfico, para ver su análisis completo.">Análisis completo</Heading>
          {pickItems.length > 0 && <PickList items={pickItems} picked={shownKey} onPick={setShownKey} />}
          {report.base && shownKey === 'base' && (
            <div style={{ borderTop: '1px solid var(--t-line, #ddd)', padding: '6px 0', marginTop: 6 }}>
              <div><b>La estrategia tal como está</b> ({kitchenTitle(cfg.kitchen)}), para comparar{report.base.finalist ? ': además fue finalista' : ''}</div>
              <table className="rt-table">
                <thead><tr><th></th><th>Trades</th><th>R medio</th><th>Sobre el azar</th><th>Monedas a favor</th></tr></thead>
                <tbody>
                  {[...(report.base.parts ? [['Tramo 1', report.base.parts.a], ['Tramo 2', report.base.parts.b]] : []),
                    [report.base.parts ? 'Los dos tramos' : 'Búsqueda', report.base.train], [report.base.parts ? 'Puerta' : 'Validación', report.base.hold]].map(([label, x]) => (
                    x?.pending ? <tr key={label}><td>{label}</td><td colSpan={4}>sin mirar: ninguna finalista llegó a la puerta</td></tr> :
                    <tr key={label}><td>{label}</td><td>{x?.n ?? 0}</td><td><R value={x?.avgR} /></td><td><R value={x?.edge} /> ±{x?.se ? (1.96 * x.se).toFixed(2) : '—'}</td><td>{x?.coinsUp ?? 0} de {x?.coinsWith ?? 0}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="rt-note">Aptitud <R value={report.base.fitness} />. {report.funnel ? 'Mirar la puerta con la base cuenta como una mirada más.' : ''}</div>
            </div>
          )}
          {!report.finalists.length && (report.funnel
            ? <div className="rt-note">Ninguna regla ganó en sus dos tramos{report.gate?.best != null ? <> (la mejor aptitud fue <R value={report.gate.best} />)</> : null}: nadie miró la puerta, y no se gastó.</div>
            : <div className="rt-note">Ninguna regla llegó al mínimo de trades.</div>)}
          {report.finalists.map((f, i) => (f.key !== shownKey ? null : (
            <div key={f.key} style={{ borderTop: "1px solid var(--t-line, #ddd)", padding: "6px 0", marginBottom: 4 }}>
              <div><b>{i + 1}.</b> {describeFinalist(f)}</div>
              <div className={f.candidate ? 'rt-warn' : 'rt-note'} style={{ margin: '4px 0' }}><b>{f.verdict}</b></div>
              <table className="rt-table">
                <thead><tr><th></th><th>Trades</th><th>R medio</th>
                  <th title={f.train.three && cfg.controls === 'azar' ? 'Sobre el azar con el mismo stop y salida (la pared del tablero), con su margen'
                    : f.train.three && cfg.controls === 'tres' ? 'Sobre el control que más le exige, de los tres del tablero, con su margen' : 'Sobre el mejor de los dos controles de cada moneda'}>Sobre controles</th>
                  <th>Monedas a favor</th></tr></thead>
                <tbody>
                  {f.parts && [['a', 'Tramo 1'], ['b', 'Tramo 2']].map(([name, label]) => (
                    <tr key={name} title="Cada tramo de búsqueda por separado: la aptitud es la del peor de los dos">
                      <td>{label}</td><td>{f.parts[name].n}</td><td><R value={f.parts[name].avgR} /></td>
                      <td><R value={f.parts[name].edge} /> ±{f.parts[name].se ? (1.96 * f.parts[name].se).toFixed(2) : '—'}</td><td>{f.parts[name].coinsUp} de {f.parts[name].coinsWith}</td>
                    </tr>
                  ))}
                  <tr><td>{f.parts ? 'Los dos tramos' : 'Búsqueda'}</td><td>{f.train.n}</td><td><R value={f.train.avgR} /></td><td><R value={f.train.edge} /> ±{f.train.se ? (1.96 * f.train.se).toFixed(2) : '—'}</td><td>{f.train.coinsUp} de {f.train.coinsWith}</td></tr>
                  <tr><td>{f.parts ? 'Puerta' : 'Validación'}</td><td>{f.hold.n}</td><td><R value={f.hold.avgR} /></td><td><R value={f.hold.edge} /> ±{f.hold.se ? (1.96 * f.hold.se).toFixed(2) : '—'}</td><td>{f.hold.coinsUp} de {f.hold.coinsWith}</td></tr>
                  {['train', 'hold'].filter(seg => f[seg]?.three).map(seg => (
                    <tr key={`t${seg}`} title={`Contra cada control del tablero, con el margen agrupado ${cfg.controls === 'azar' ? 'por semana y por mes' : 'por semanas'}: el azar con el mismo stop y salida, seguir el tramo al azar y el azar del trimestre y el lado de cada trade${cfg.controls === 'azar' ? '. La pared es el azar; los otros dos son información' : ''}`}>
                      <td>{seg === 'train' ? 'Búsqueda' : f.parts ? 'Puerta' : 'Validación'}, cada control</td>
                      <td colSpan={4} style={{ whiteSpace: 'normal', textAlign: 'left' }}>{THREE.filter(([k]) => f[seg].three[k]).map(([k, label], j) => (
                        <span key={k}>{j ? ' · ' : ''}{label} <R value={f[seg].three[k].r} /> ({fmtR(f[seg].three[k].low, 2)} a {fmtR(f[seg].three[k].high, 2)})</span>
                      ))}</td>
                    </tr>
                  ))}
                  {['train', 'hold'].filter(seg => f[seg]?.consistency?.total).map(seg => (
                    <tr key={`c${seg}`} title="Trimestres sobre el azar de su trimestre, y la mediana de la ventaja por trimestre">
                      <td>{seg === 'train' ? 'Búsqueda' : f.parts ? 'Puerta' : 'Validación'}, constancia</td><td colSpan={2}>{f[seg].consistency.positive} de {f[seg].consistency.total} trimestres</td>
                      <td><R value={f[seg].consistency.median} /> mediana</td>
                      <td>{f[seg].consistency.top4Share != null ? `4 mejores: ${Math.round(f[seg].consistency.top4Share * 100)}%` : '—'}</td>
                    </tr>
                  ))}
                  {f.stocks && ['train', 'hold'].map(seg => (
                    <tr key={`a${seg}`} title="Las acciones, otro mercado que la búsqueda nunca vio, en el mismo tramo de su fase 1">
                      <td>Acciones, {seg === 'train' ? 'búsqueda' : f.parts ? 'puerta' : 'validación'}</td><td>{f.stocks[seg].n}</td><td><R value={f.stocks[seg].avgR} /></td>
                      <td><R value={f.stocks[seg].edge} /> ±{f.stocks[seg].se ? (1.96 * f.stocks[seg].se).toFixed(2) : '—'}</td><td>{f.stocks[seg].coinsUp} de {f.stocks[seg].coinsWith}</td>
                    </tr>
                  ))}
                  {f.baseCoins && ['train', 'hold'].map(seg => (
                    <tr key={`b${seg}`} title="Las 7 monedas de siempre, que en esta búsqueda no eligieron nada, en el mismo tramo de su fase 1">
                      <td>De siempre, {seg === 'train' ? 'búsqueda' : 'puerta'}</td><td>{f.baseCoins[seg].n}</td><td><R value={f.baseCoins[seg].avgR} /></td>
                      <td><R value={f.baseCoins[seg].edge} /> ±{f.baseCoins[seg].se ? (1.96 * f.baseCoins[seg].se).toFixed(2) : '—'}</td><td>{f.baseCoins[seg].coinsUp} de {f.baseCoins[seg].coinsWith}</td>
                    </tr>
                  ))}
                  {f.newCoins && ['train', 'hold'].map(seg => (
                    <tr key={seg} title="Las monedas nuevas, que la búsqueda nunca vio, en el mismo tramo de su fase 1">
                      <td>Nuevas, {seg === 'train' ? 'búsqueda' : f.parts ? 'puerta' : 'validación'}</td><td>{f.newCoins[seg].n}</td><td><R value={f.newCoins[seg].avgR} /></td>
                      <td><R value={f.newCoins[seg].edge} /> ±{f.newCoins[seg].se ? (1.96 * f.newCoins[seg].se).toFixed(2) : '—'}</td><td>{f.newCoins[seg].coinsUp} de {f.newCoins[seg].coinsWith}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {f.regimes && (
                <table className="rt-table" title="En qué condiciones cayó cada trade, con velas de 4 horas ya cerradas al entrar. Tendencia: el cierre sobre la EMA 50 y la EMA subiendo más de 0.3 ATR en 10 velas (o el espejo); si no, rango. Volatilidad: el ATR sobre el precio contra su mediana de 30 días. Solo describe: no filtra ni elige">
                  <thead><tr><th>Régimen al entrar</th><th>Búsqueda</th><th>R medio</th><th>Sobre su control</th><th>Puerta</th><th>R medio</th><th>Sobre su control</th></tr></thead>
                  <tbody>
                    {REGIME_TITLES.flatMap(([kind]) => {
                      const train = f.regimes.train?.[kind] || [];
                      const hold = f.regimes.hold?.[kind] || [];
                      const labels = [...new Set([...train, ...hold].map(r => r.label))];
                      return labels.map(label => {
                        const t = train.find(r => r.label === label);
                        const h = hold.find(r => r.label === label);
                        return (
                          <tr key={`${kind}${label}`}>
                            <td>{label}</td>
                            <td>{t?.n ?? 0}</td><td>{t ? <R value={t.avgR} /> : '—'}</td><td>{t ? <R value={t.edge} /> : '—'}</td>
                            <td>{h?.n ?? 0}</td><td>{h ? <R value={h.avgR} /> : '—'}</td><td>{h ? <R value={h.edge} /> : '—'}</td>
                          </tr>
                        );
                      });
                    })}
                  </tbody>
                </table>
              )}
              <div className="rt-note" style={{ marginTop: 4 }}>
                Vecinas (un valor movido al de al lado): {f.neighborsUp} de {f.neighbors.length} con ventaja en la búsqueda.
                {f.parts && f.passed && <> {f.strong ? 'Pasa la puerta con el margen de todas las miradas.' : `Pasa la puerta sin ese margen: ${cfg.controls === 'azar' ? 'le gana al azar' : 'les gana a los tres controles'}, pero podría ser suerte.`}</>}
                {' '}Por moneda en la {f.parts ? 'puerta' : 'validación'}: {f.coins.filter(c => c.hold?.n).map(c => `${c.symbol.replace('USDT', '')} ${fmtR(c.hold.edge, 2)} (${c.hold.n})`).join(' · ')}
              </div>
              {f.doc ? (
                <>
                  <div className="rt-row" style={{ marginTop: 4, flexWrap: 'wrap', gap: 6 }}>
                    <button type="button" className="rt-btn" onClick={() => openKitchen(f.doc, cfg.kitchen)}
                      title="La abre en la pestaña «Armar» como un cambio sin guardar de la estrategia de la base: desde ahí se cuenta, se prueba o se guarda">
                      Abrir en «Armar»</button>
                    {f.changes && f.changes.length === 0 ? (
                      <span className="rt-note">Es la estrategia tal como está (versión {cfg.kitchen.v}): no hace falta guardarla.</span>
                    ) : (
                      <>
                        <button type="button" className="rt-btn" disabled={savedOf[f.key]?.busy}
                          onClick={() => saveCandidate(f.key, 'new', `búsq. ${String(data.id).slice(6, 8)}/${String(data.id).slice(4, 6)} #${i + 1}`)}
                          title="La guarda como una estrategia aparte, con la moneda, el marco y los ajustes de los indicadores de la base. Sale en la lista de «Armar» y en la simulación manual">
                          Guardar como estrategia nueva</button>
                        <button type="button" className="rt-btn" disabled={savedOf[f.key]?.busy} onClick={() => saveCandidate(f.key, 'version')}
                          title={`La suma como una versión nueva de «${cfg.kitchen.name}»: en «Armar» se elige en la lista de sus versiones`}>
                          Como versión de la base</button>
                      </>
                    )}
                  </div>
                  {savedOf[f.key] && (
                    <div className="rt-note" style={{ marginTop: 4 }}>
                      {savedText(savedOf[f.key])}
                      {savedOf[f.key].success && (
                        <> <button type="button" className="rt-btn" style={{ marginLeft: 6 }}
                          onClick={() => openKitchen(f.doc, { id: savedOf[f.key].id, v: savedOf[f.key].v, name: savedOf[f.key].name, tf: cfg.kitchen.tf })}>
                          Abrirla en «Armar»</button></>
                      )}
                    </div>
                  )}
                </>
              ) : (
              <button type="button" className="rt-btn" style={{ marginTop: 4 }} onClick={() => onLoadRule(f.rule)}
                title="Carga la regla en la pestaña Avanzado. Desde ahí se corre como cualquier otra, y la fase 2 pide confirmar como siempre">
                Cargar en la pestaña Avanzado
              </button>
              )}
            </div>
          )))}
          <Heading>Cómo se juzgó</Heading>
          <div className="rt-note">
            De <b>{report.tested}</b> reglas probadas, {report.qualified} llegaron al mínimo de trades. Entre tantas, una regla sin ventaja puede
            verse hasta <b>{fmtR(report.luckR)}</b> R sobre los controles por pura suerte: una ventaja menor que eso en el tramo de búsqueda no dice nada.
          </div>
          {report.funnel ? (
            <>
              <div className="rt-note" style={{ marginTop: 4 }}>
                Por tramo, ese umbral de suerte es de {fmtR(report.luckParts?.a)} R en el primero y {fmtR(report.luckParts?.b)} R en el segundo.
                {report.testedBefore > 0 && <> Contando las <b>{report.testedBefore.toLocaleString('es-CO')}</b> reglas de las búsquedas anteriores, sube a <b>{fmtR(report.luckAllR)}</b> R.</>}
              </div>
              <div className="rt-note" style={{ marginTop: 4 }}>
                {report.gate.free && <b>Sin gasto de las fases: el margen cuenta solo las miradas de esta búsqueda. </b>}
                <b>La puerta</b> (el tercer tramo, que la búsqueda no miró): la vieron {report.gate.looked} finalistas de un cupo de {report.gate.quota} (solo las que ganaron en sus dos tramos)
                {report.gate.before > 0 && <>, y antes {report.gate.before} de otras búsquedas con el mismo corte</>}. Con {report.gate.looks} miradas, ganar
                con margen pide {report.gate.z} errores en vez de 1.64. Pasaron {report.gate.passed}, {report.gate.strong} de ellas con ese margen;
                a la fase 2 van a lo sumo {report.gate.phase2Quota}.
              </div>
            </>
          ) : (
          <div className="rt-note" style={{ marginTop: 4 }}>
            En la validación, el 10% con mejor aptitud ({report.topCount} reglas) dio <R value={report.topHoldEdge} /> R sobre los controles, contra
            {' '}<R value={report.allHoldEdge} /> R de todas. Si las mejores no superan al resto en la validación, la búsqueda eligió suerte.
            {report.spearman != null && <> Correlación por rangos entre búsqueda y validación: {report.spearman} ({report.pairs} reglas); alta no significa
              ventaja, porque las reglas que pierden suelen perder en los dos tramos.</>}
          </div>
          )}
          <div className="rt-note">
            Una candidata se corre en la pestaña «Avanzado» con "Correr en todas las monedas" en la fase 1 y, si te convence, en la fase 2. Lleva a la
            fase 2 solo dos o tres, elegidas ahora y sin ajustarlas después: cada regla que pasa por ahí la gasta un poco.
          </div>
        </div>
      )}

      {data?.best?.length > 0 && (
        <div className="rt-group">
          <h4>Mejores en el tramo de búsqueda</h4>
          <div className="rt-note">Las que eligió el algoritmo, sin las vecinas que se prueban al terminar.</div>
          <table className="rt-table">
            <thead><tr><th>Regla</th><th>Aptitud</th><th>Trades</th><th>Sobre controles</th>{report && <th>{report.funnel ? 'Puerta' : 'Validación'}</th>}<th></th></tr></thead>
            <tbody>
              {data.best.map(b => (
                <tr key={b.key}>
                  <td style={{ maxWidth: 260, whiteSpace: "normal", textAlign: "left" }}>{b.changes ? (b.changes.length ? b.changes.join(' · ') : <b>La estrategia tal como está</b>) : describeRule(b.rule)}</td>
                  <td><R value={b.fitness} /></td><td>{b.train.n}</td><td><R value={b.train.edge} /></td>
                  {report && <td>{b.hold?.pending ? <span title="No fue finalista: nunca miró la puerta">sin mirar</span> : <><R value={b.hold?.edge} /> ({b.hold?.n ?? 0})</>}</td>}
                  <td>{b.doc
                    ? <button type="button" className="rt-btn" onClick={() => openKitchen(b.doc, cfg.kitchen)} title="Abrir en la pestaña «Armar»">Armar</button>
                    : <button type="button" className="rt-btn" onClick={() => onLoadRule(b.rule)} title="Cargar en la pestaña Avanzado">Regla</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
