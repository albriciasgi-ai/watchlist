import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '../../config.js';
import { THEME, isNewTheme } from '../uiTheme.js';
import { TF_LABEL } from './ruleTester.js';
import { elementLabel } from './elementLabels.js';
import { KitchenSetup, KitchenResult, HorizonTable, KITCHEN_DEFAULT, kitchenSent, kitchenReady } from './SweepKitchen.jsx';
import { tones, Verdict, Questions, Question, Waffle, LuckStrip, MapLegend, DotMap, NextStep, Heading, PickList, Badge } from './ReportParts.jsx';

/**
 * Pestaña "Barrido" del backtesting global (23/11/2026, pedido del usuario): un mapa de qué elementos traen algo, sin
 * entrada, stop ni objetivo. Todo corre en el backend (signal_sweep.py).
 * - En cada señal, desde la apertura de la vela siguiente: si el precio llega a +2 ATR antes que a −2 ATR, y cuánto fue
 *   a favor y en contra a 6, 12, 24 y 48 velas, contra las velas de su mismo trimestre y lado.
 * - Solo la fase 1 y solo los dos primeros tramos del embudo: la puerta no se mira aquí.
 * - La nota es el peor de los dos tramos. Negativa y pareja: el elemento sirve al revés.
 * - Segundo paso: marcar elementos y barrer sus parejas.
 * - Familias (23/11/2026): un clic marca los elementos de una familia (parejas dentro de ella), o se cruzan dos
 *   familias (cada elemento de una con cada uno de la otra).
 * - Con la cocina (03/12/2026): dos formatos, el de siempre y el que parte de una estrategia de la cocina (guardada o
 *   nueva desde cero) y barre bloques por familias sobre ella (SweepKitchen.jsx, sweep_kitchen.py).
 * - «Sin gasto» (freeMode): el barrido no suma a la cuenta de pruebas de los demás.
 */

const SWEEP_KEY = 'tester_sweep_v1';
const TFS = [5, 15, 30, 45, 60, 240, 1440];
const GROUPS = [['base', 'las 7 de siempre'], ['new', 'las nuevas'], ['all', 'todas']];
const DEFAULT = { tf: 240, group: 'base', flow: true, minSignals: 50, format: 'elements', kitchen: KITCHEN_DEFAULT };

const api = async (path, body) => {
  const response = await fetch(`${API_BASE_URL}${path}`, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  return response.json();
};
const load = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(SWEEP_KEY)) || {};
    return { config: { ...DEFAULT, ...saved.config, kitchen: { ...KITCHEN_DEFAULT, ...saved.config?.kitchen } }, last: saved.last || null };
  } catch {
    return { config: DEFAULT, last: null };
  }
};
const tone = (value) => {
  if (!value) return undefined;
  if (value > 0) return isNewTheme() ? THEME.upText : '#0a7d5a';
  return isNewTheme() ? THEME.downText : '#c62828';
};
const signed = (value, digits = 1) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${Number(value).toFixed(digits)}`);
const Val = ({ value, digits }) => <span style={{ color: tone(value) }}>{signed(value, digits)}</span>;
const date = (ms) => (ms ? new Date(ms).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '');
const day = (iso) => (iso ? iso.split('-').reverse().join('/') : '—');


/** El barrido de siempre en el formato del informe (03/12): la respuesta, tres preguntas, el mapa y el análisis completo */
function ElementsResult({ data, open, setOpen, label, pairsMode, picked, toggle }) {
  const t = tones();
  const cfg = data.config;
  const main = data.mainX;
  const first = (row, part) => row.parts?.[part]?.first?.[main] || row.parts?.[part]?.first?.[String(main)] || row.parts?.[part]?.first?.[`${main}.0`];
  const judged = data.rows.filter(r => r.judged);
  const loose = data.rows.filter(r => !r.judged);
  const row = data.rows.find(r => r.key === open) || judged[0] || data.rows[0];
  const same = judged.filter(r => { const a = first(r, 'a')?.mean, b = first(r, 'b')?.mean; return (a > 0 && b > 0) || (a < 0 && b < 0); }).length;
  const mapRows = judged.map(r => ({ key: r.key, name: label(r), t1: first(r, 'a')?.mean, t2: first(r, 'b')?.mean, score: r.score, star: r.clear }));
  const span = Math.min(40, Math.max(5, Math.ceil(Math.max(3, ...mapRows.flatMap(r => [Math.abs(r.t1 || 0), Math.abs(r.t2 || 0)])) / 5) * 5));
  const best = judged.reduce((a, r) => (Math.abs(r.score || 0) > Math.abs(a?.score || 0) ? r : a), null);
  const what = pairsMode ? 'pareja' : 'elemento';
  const reading = (r) => {
    if (!r) return null;
    const a = first(r, 'a')?.mean, b = first(r, 'b')?.mean;
    const both = a > 0 && b > 0, against = a < 0 && b < 0;
    const sentence = !r.judged ? `Da ${r.parts.a.n} y ${r.parts.b.n} señales en los tramos 1 y 2: muy pocas para juzgar.`
      : both ? `Tras sus señales, el precio llega a +${main} ATR antes que a −${main} ATR más veces que tras una vela cualquiera de su trimestre y lado: ${signed(a)} puntos en el tramo 1 y ${signed(b)} en el tramo 2.`
        : against ? `Tras sus señales, el precio llega a +${main} ATR menos veces que tras una vela cualquiera: ${signed(a)} y ${signed(b)} puntos. Serviría al revés (de giro).`
          : `En el tramo 1 da ${signed(a)} puntos y en el tramo 2, ${signed(b)}: un tramo dice que sirve y el otro que no.`;
    const badge = !r.judged ? ['none', 'Sin datos'] : r.clear ? ['good', r.score > 0 ? 'Pasa' : 'Pasa al revés'] : both ? ['warn', 'Pista'] : against ? ['bad', 'Al revés'] : ['none', 'Se contradice'];
    return { sentence, badge };
  };
  const now = reading(row);
  const top = [...judged].sort((a, b) => Math.abs(b.score || 0) - Math.abs(a.score || 0)).slice(0, 12);
  return (
    <>
      <div className="rt-note">
        {data.symbols.length} monedas · tramos hasta el {day(cfg.split1)} y del {day(cfg.split1)} al {day(cfg.split)}, hueco de {cfg.gapDays} días
        {data.skipped?.length > 0 && ` · sin velas de ese marco: ${data.skipped.length}`}
        {pairsMode && ` · pareja: las dos señales del mismo lado dentro de ${data.pairWindow} velas`}
        {pairsMode && cfg.pairsB?.length > 0 && ' · entre dos familias'}
      </div>
      <Verdict good={data.clear > 0} title={data.clear > 0
        ? `${data.clear === 1 ? `Un${pairsMode ? 'a' : ''} ${what}` : `${data.clear} ${what}s`} se separa${data.clear === 1 ? '' : 'n'} de la suerte`
        : !judged.length ? 'Ninguna prueba dio señales suficientes para juzgarla' : `Ningún${pairsMode ? 'a' : ''} ${what} se separa de la suerte`}>
        Sin comisiones: dice dónde buscar, no qué operar.
      </Verdict>
      <Questions>
        <Question n={1} title="¿Cuántas pruebas cuentan?" answer={<><b>{judged.length} de {data.rows.length}.</b> Las punteadas dan menos de {cfg.minSignals} señales en algún tramo.</>}>
          <Waffle judged={judged.length} total={data.rows.length} />
        </Question>
        <Question n={2} title="¿Alguna le gana a la suerte?"
          answer={<><b>{data.clear ? (data.clear === 1 ? 'Una.' : `${data.clear}.`) : 'Ninguna.'}</b> Pasan de ±2 errores {data.beyond2}; por azar se esperan {data.expected2}. {data.beyond2 <= data.expected2 * 1.5 + 1 ? 'Si las dos cifras se parecen, no hay nada aquí.' : 'Hay más de lo que da el azar: hay estructura.'}</>}>
          <LuckStrip scores={judged.map(r => r.score || 0)} need={data.need} />
        </Question>
        <Question n={3} title="¿Van en el mismo sentido en los dos tramos?" answer={<><b>{same} de {judged.length}.</b> Las demás dicen una cosa en un tramo y la contraria en el otro.</>}>
          <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', background: t.soft }}>
            <div style={{ width: `${judged.length ? same / judged.length * 100 : 0}%`, background: t.warn }} />
          </div>
        </Question>
      </Questions>
      {judged.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
          <div style={{ flex: '999 1 420px', minWidth: 0 }}>
            <Heading sub={`Cada punto: cuánto más llega el precio a +${main} ATR tras sus señales que tras una vela cualquiera de su trimestre y lado, en puntos. Un clic elige la fila${pairsMode ? '' : '; la casilla la marca para barrer sus parejas'}.`}>Las {judged.length} pruebas</Heading>
            <MapLegend />
            <DotMap rows={mapRows} picked={row?.key} onPick={setOpen} need={data.need} span={span}
              extra={pairsMode ? null : (r) => <input type="checkbox" checked={picked.includes(r.key)} onChange={() => toggle(r.key)} aria-label={`Marcar ${r.name}`} />} />
            {loose.length > 0 && <div className="rt-note" style={{ marginTop: 6 }}>Sin señales suficientes ({loose.length}): {loose.slice(0, 10).map(label).join(', ')}{loose.length > 10 ? '…' : ''}.</div>}
          </div>
          {row && now && (
            <div style={{ flex: '1 1 230px', minWidth: 0, border: `1px solid ${t.line}`, borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b style={{ fontSize: 14 }}>{label(row)}</b><Badge kind={now.badge[0]}>{now.badge[1]}</Badge></div>
              <div style={{ fontSize: 13, lineHeight: 1.55 }}>{now.sentence}</div>
              <div className="rt-note" style={{ borderTop: `1px solid ${t.line}`, paddingTop: 8 }}>
                {!row.judged ? 'Sin nota.' : !row.score ? 'Nota 0: los tramos van en sentidos contrarios.' : `Nota ${signed(row.score, 2)} de los ${data.need?.toFixed(2)} que hacen falta: ${row.clear ? 'no es suerte.' : 'no alcanza a separarse de la suerte.'}`}
              </div>
            </div>
          )}
        </div>
      )}
      <NextStep>
        {data.clear > 0 ? 'Lo que pasó es una pista para la búsqueda genética o para una regla a mano: se eligió mirando estos datos, y se juzga después, en la puerta.'
          : best?.score ? `Lo más cercano (${label(best)}, ${signed(best.score, 2)}) no alcanza. ${pairsMode ? 'Prueba otras parejas o otro marco.' : 'Puedes barrer las parejas de los elementos que van en el mismo sentido.'}`
            : 'Nada deja una pista en este marco: prueba otro marco u otras monedas.'}
      </NextStep>
      {row && (
        <>
          <Heading sub="Elige una de las mejores, o cualquier fila del mapa, para ver su análisis completo.">Análisis completo</Heading>
          <PickList items={top.map(r => ({ key: r.key, name: label(r), score: r.score }))} picked={row.key} onPick={setOpen} />
          <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}><b>{label(row)}</b><Badge kind={now.badge[0]}>{now.badge[1]}</Badge></div>
            <div className="rt-note" style={{ marginBottom: 6 }}>
              {row.parts.a.n} · {row.parts.b.n} señales · {row.coins} monedas · {Math.round((row.parts.both?.longs ?? 0) * 100)}% largos. Llega a +X antes que a −X, sobre su control (tramo 1 · tramo 2):{' '}
              {data.distances.map(x => <span key={x}>{x} ATR {signed(row.parts.a?.first?.[x]?.mean ?? row.parts.a?.first?.[`${x}.0`]?.mean)} · {signed(row.parts.b?.first?.[x]?.mean ?? row.parts.b?.first?.[`${x}.0`]?.mean)}; </span>)}
            </div>
            {row.parts.both?.n > 0 && <HorizonTable data={data} row={row} />}
            <div className="rt-note" style={{ marginTop: 6 }}>En ATR de la vela de la señal. «A favor» y «en contra» son promedios sin control: sirven para pensar dónde iría un stop o un objetivo.</div>
          </div>
        </>
      )}
    </>
  );
}

export default function SweepTab({ freeMode = false, onOpenKitchen }) {
  const initial = useMemo(load, []);
  const [config, setConfig] = useState(initial.config);
  const [current, setCurrent] = useState(initial.last);
  const [data, setData] = useState(null);
  const [past, setPast] = useState({ sweeps: [], tests: 0, families: [], maxPairs: 150 });
  const [cross, setCross] = useState({ a: '', b: '' });
  const [job, setJob] = useState(null);
  const [message, setMessage] = useState('');
  const [picked, setPicked] = useState([]);
  const [open, setOpen] = useState(null);
  const patch = (change) => setConfig(previous => ({ ...previous, ...change }));
  const withKitchen = config.format === 'kitchen';
  const [preview, setPreview] = useState(null);
  const kitchenKey = JSON.stringify(kitchenSent(config.kitchen));
  useEffect(() => {
    if (!withKitchen) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      api('/api/sweep/kitchen-preview', kitchenReady(config.kitchen) ? kitchenSent(config.kitchen) : {})
        .then(r => {
          if (!alive) return;
          // Sin éxito, se conservan las familias de la respuesta anterior para que el formulario no se vacíe
          setPreview(previous => (r.success ? r : { ...r, families: previous?.families, zoneKinds: previous?.zoneKinds }));
        })
        .catch(error => alive && setPreview(previous => ({ success: false, message: error.message, families: previous?.families, zoneKinds: previous?.zoneKinds })));
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [withKitchen, kitchenKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      localStorage.setItem(SWEEP_KEY, JSON.stringify({ config, last: current }));
    } catch {
      // Sin almacenamiento, lo elegido dura hasta cerrar la ventana
    }
  }, [config, current]);

  const loadPast = useCallback(() => api('/api/sweep/list').then(r => r.success && setPast(r)).catch(() => {}), []);
  useEffect(() => { loadPast(); }, [loadPast]);
  useEffect(() => {
    if (!current) return;
    api(`/api/sweep/${current}`).then(r => (r.success ? setData(r) : setMessage(r.message))).catch(error => setMessage(error.message));
  }, [current]);
  useEffect(() => {
    if (!job || job.state !== 'running') return undefined;
    const timer = setInterval(async () => {
      try {
        const answer = await api(`/api/sweep/job/${job.id}`);
        if (!answer.success) return;
        setJob(answer.job);
        if (answer.job.state === 'done') {
          setCurrent(answer.job.sweep);
          setPicked([]);
          loadPast();
        }
        if (answer.job.state === 'error') setMessage(answer.job.error);
      } catch {
        // Un pedido que falla no corta el seguimiento
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [job, loadPast]);

  const start = async (pairs, pairsB) => {
    setMessage('');
    try {
      const sent = { ...config, pairs: pairs || [], pairsB: pairsB || [], free: freeMode };
      delete sent.kitchen;
      if (withKitchen && !pairs) Object.assign(sent, { from: 'kitchen', kitchen: kitchenSent(config.kitchen) });
      const answer = await api('/api/sweep/start', { config: sent });
      if (!answer.success) {
        setMessage(answer.message);
        return;
      }
      if (answer.already) setMessage('Ya había un barrido corriendo: se sigue ese.');
      setJob({ id: answer.job, state: 'running', stage: 'Empezando', done: 0, total: 1 });
    } catch (error) {
      setMessage(error.message);
    }
  };

  const running = job?.state === 'running';
  const cfg = data?.config;
  const names = data?.names || {};
  const label = (row) => row.codes.map(code => elementLabel(code, names[code])).join(' + ');
  const main = data?.mainX;
  const first = (row, part) => row.parts?.[part]?.first?.[main] || row.parts?.[part]?.first?.[String(main)] || row.parts?.[part]?.first?.[`${main}.0`];
  const of = (group, key) => group?.[key] ?? group?.[String(key)] ?? group?.[`${key}.0`];
  const toggle = (code) => setPicked(previous => (previous.includes(code) ? previous.filter(c => c !== code) : [...previous, code]));
  const pairsMode = !!cfg?.pairs?.length;
  const maxPairs = past.maxPairs || 150;
  // Las familias, con los elementos que este barrido juzgó (los que existen en ese marco y esas monedas)
  const inTable = new Set(pairsMode ? [] : (data?.rows || []).filter(r => r.judged).map(r => r.key));
  const families = (past.families || []).map(f => ({ ...f, codes: f.codes.filter(c => inTable.has(c)) })).filter(f => f.codes.length > 0);
  const familyOn = (family) => family.codes.every(c => picked.includes(c));
  const toggleFamily = (family) => setPicked(previous => (familyOn(family)
    ? previous.filter(c => !family.codes.includes(c))
    : [...previous, ...family.codes.filter(c => !previous.includes(c))]));
  const pickedPairs = (picked.length * (picked.length - 1)) / 2;
  const famA = families.find(f => f.id === cross.a);
  const famB = families.find(f => f.id === cross.b);
  const crossPairs = famA && famB && famA.id !== famB.id ? famA.codes.length * famB.codes.length : 0;

  return (
    <>
      <div className="rt-group">
        <h4>Barrido de señales</h4>
        <div className="rt-row">
          <span title="Los elementos: el barrido de siempre, cada elemento solo y sus parejas. Con la cocina: una estrategia guardada o nueva, y cada bloque de las familias elegidas sumado a ella o como su gatillo">Formato</span>
          <button type="button" className={`rt-btn${!withKitchen ? ' on' : ''}`} onClick={() => patch({ format: 'elements' })}>los elementos</button>
          <button type="button" className={`rt-btn${withKitchen ? ' on' : ''}`} onClick={() => patch({ format: 'kitchen' })}>con la cocina</button>
        </div>
        <div className="rt-note">
          Un mapa de qué elementos traen algo, sin entrada, stop ni objetivo. En cada señal se mira, desde la apertura de la vela siguiente, si el precio
          llega a +2 ATR antes que a −2 ATR (sin ventaja es 50%) y cuánto fue a favor y en contra, contra las velas de su mismo trimestre y lado.
          Solo la fase 1 y solo los dos primeros tramos del embudo: la puerta no se mira aquí. Sin comisiones: dice dónde buscar, no qué operar.
        </div>
        {withKitchen && <KitchenSetup value={config.kitchen} onChange={(kitchen) => patch({ kitchen })} preview={preview} />}
        {!withKitchen && <div className="rt-row" style={{ marginTop: 6 }}>
          <span>Marco</span>
          {TFS.map(tf => (
            <button key={tf} type="button" className={`rt-btn${config.tf === tf ? ' on' : ''}`} onClick={() => patch({ tf })}>{TF_LABEL[tf] || `${tf}m`}</button>
          ))}
        </div>}
        <div className="rt-row">
          <span>Monedas</span>
          <select value={config.group} onChange={(e) => patch({ group: e.target.value })}>
            {GROUPS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
          {!withKitchen && <label title="Los elementos de order flow (imbalances, absorción, barridos reales…) solo existen en las monedas con almacén de trades y hasta 4 horas. La primera vez de cada marco hay que detectarlos en toda la fase: varios minutos por moneda en 15 y 5 minutos">
            <input type="checkbox" checked={config.flow !== false} onChange={(e) => patch({ flow: e.target.checked })} />con los de order flow
          </label>}
        </div>
        <div className="rt-row">
          <span title="Con menos señales en alguno de los dos tramos, el elemento se muestra pero no se juzga">Mínimo</span>
          <input type="number" value={config.minSignals} min={20} max={2000} style={{ width: 64 }}
            onChange={(e) => patch({ minSignals: e.target.value === '' ? '' : Number(e.target.value) })} />
          <span>señales por tramo</span>
        </div>
        {freeMode && <div className="rt-note"><b>Sin gasto:</b> este barrido no suma a la cuenta de pruebas de los demás.</div>}
        <button type="button" className="rt-btn primary" style={{ width: '100%', padding: '6px 0', margin: '6px 0' }}
          disabled={running || (withKitchen && (!kitchenReady(config.kitchen) || !preview?.success))} onClick={() => start(null)}>
          {running ? 'Barriendo…' : withKitchen ? `Barrer sobre la estrategia${preview?.tests ? ` (${preview.tests} pruebas)` : ''}` : 'Barrer los elementos'}
        </button>
        {running && (
          <>
            <div className="rt-progress" style={{ margin: '6px 0' }}><div style={{ width: `${job.total ? Math.round(100 * job.done / job.total) : 0}%` }} /></div>
            <div className="rt-note">{job.stage}</div>
          </>
        )}
        {message && <div className="rt-warn">{message}</div>}
        {past.sweeps.length > 0 && (
          <div className="rt-note" style={{ marginTop: 4 }}>
            Barridos hechos: {past.sweeps.length}, con <b>{past.tests.toLocaleString('es-CO')}</b> pruebas juzgadas entre todos.{' '}
            {past.sweeps.slice(0, 6).map(s => (
              <button key={s.id} type="button" className={`rt-btn${s.id === current ? ' on' : ''}`} style={{ marginRight: 4, marginTop: 4 }} onClick={() => setCurrent(s.id)}
                title={`${date(s.at)} · ${s.tests} pruebas`}>
                {s.kitchen ? `${s.kitchen} · ` : ''}{TF_LABEL[s.tf] || s.tf}{s.cross ? ' entre familias' : s.pairs ? ' parejas' : ''} · {s.group === 'base' ? 'de siempre' : s.group === 'new' ? 'nuevas' : 'todas'}{s.free ? ' · sin gasto' : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {data && (
        <div className="rt-group">
          <h4>{data.kitchen ? 'Con la cocina' : pairsMode ? 'Parejas' : 'Elementos'} · {TF_LABEL[cfg.tf] || cfg.tf} · {date(data.at)}{cfg.free ? ' · sin gasto' : ''}</h4>
          {data.kitchen
            ? <KitchenResult data={data} onOpenKitchen={onOpenKitchen} open={open} setOpen={setOpen} />
            : <ElementsResult data={data} open={open} setOpen={setOpen} label={label} pairsMode={pairsMode} picked={picked} toggle={toggle} />}
          {!pairsMode && !data.kitchen && (
            <>
              <Heading sub="Marca elementos en el mapa (la casilla de cada fila) o una familia entera, y barre sus parejas: las dos señales del mismo lado dentro de 3 velas.">Siguiente paso: las parejas</Heading>
              {families.length > 0 && (
                <div className="rt-row" style={{ flexWrap: 'wrap' }}>
                  <span title="Un clic marca o desmarca todos los elementos juzgados de esa familia. Con una sola marcada, el botón de abajo barre las parejas dentro de ella">Familias</span>
                  {families.map(f => (
                    <button key={f.id} type="button" className={`rt-btn${familyOn(f) ? ' on' : ''}`} onClick={() => toggleFamily(f)}
                      title={f.codes.map(c => elementLabel(c, names[c])).join(', ')}>
                      {f.name} ({f.codes.length})
                    </button>
                  ))}
                  {picked.length > 0 && <button type="button" className="rt-btn" onClick={() => setPicked([])}>Desmarcar todo</button>}
                </div>
              )}
              <div className="rt-row">
                <button type="button" className="rt-btn" disabled={running || picked.length < 2 || pickedPairs > maxPairs} onClick={() => start(picked)}
                  title="Barre todas las parejas de los elementos marcados entre sí (a mano o por familia): las dos señales del mismo lado dentro de 3 velas">
                  Barrer las parejas de los {picked.length} marcados{picked.length >= 2 ? ` (${pickedPairs} pruebas)` : ''}
                </button>
                {pickedPairs > maxPairs && <span className="rt-warn">El tope es {maxPairs} parejas por barrido: desmarca algunos.</span>}
              </div>
              {families.length > 1 && (
                <div className="rt-row" style={{ flexWrap: 'wrap' }}>
                  <span title="Cada elemento de una familia con cada uno de la otra, sin las parejas internas: junta cosas que miden algo distinto">Entre dos familias</span>
                  <select value={cross.a} onChange={(e) => setCross(previous => ({ ...previous, a: e.target.value }))}>
                    <option value="">elige…</option>
                    {families.map(f => <option key={f.id} value={f.id}>{f.name} ({f.codes.length})</option>)}
                  </select>
                  <span>×</span>
                  <select value={cross.b} onChange={(e) => setCross(previous => ({ ...previous, b: e.target.value }))}>
                    <option value="">elige…</option>
                    {families.filter(f => f.id !== cross.a).map(f => <option key={f.id} value={f.id}>{f.name} ({f.codes.length})</option>)}
                  </select>
                  <button type="button" className="rt-btn" disabled={running || !crossPairs || crossPairs > maxPairs} onClick={() => start(famA.codes, famB.codes)}>
                    Barrer{crossPairs ? ` (${crossPairs} pruebas)` : ''}
                  </button>
                  {crossPairs > maxPairs && <span className="rt-warn">El tope es {maxPairs} parejas por barrido.</span>}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
