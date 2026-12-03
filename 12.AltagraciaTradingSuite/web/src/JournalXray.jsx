// La radiografía de un trade (03/12/2026, pedido del usuario: «algo más gráfico y atractivo» que la tabla de medidas):
// las 7 señales (tendencia, volumen, order flow, lector VPA y SMC, liquidaciones, multitud y BTC) al decidir, al abrirse
// y al cerrarse, cada una a favor, neutral o en contra del trade, con el veredicto de la entrada separado del resultado,
// la salida en una línea y el recorrido en R. Lo calcula el servidor (/api/journal/xray/{id}) con las medidas del trade.
import React, { useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import { TrajectoryChart } from './JournalParts.jsx';
import { MOMENTS, TONE_COLOR, TONE_PILL, scoreBar, strategyOfTrade, toneChanges, toneCount } from './journalInsights.js';
import { Pill, Segmented } from './uxParts.jsx';

const low = (name) => name.charAt(0).toLowerCase() + name.slice(1);   // sin bajar las siglas (VPA, SMC, BTC)
const fmt = (v) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}`);

function GroupCard({ g, onLesson }) {
  const bar = scoreBar(g.score);
  return (
    <div className="ux-well ux-col ux-gap-4" style={{ borderLeft: `3px solid ${TONE_COLOR[g.tone]}` }}>
      <div className="ux-row ux-gap-6">
        <span className="ux-strong">{g.name}</span>
        <span className="ux-grow" />
        <Pill tone={TONE_PILL[g.tone]}>{g.word}</Pill>
      </div>
      {bar && (
        <div className="ux-group-bar" title={`Puntaje ${fmt(g.score)} (de −1, todo en contra, a +1, todo a favor)`}>
          <div className="ux-meter" style={{ position: 'absolute', left: 0, right: 0, top: 4 }} />
          <div className="ux-group-zero" style={{ left: '50%' }} />
          <div className={`ux-group-fill ${g.score >= 0 ? 'up' : 'down'}`} style={{ left: `${bar.left}%`, width: `${Math.max(1, bar.width)}%` }} />
        </div>
      )}
      {g.items.map(i => (
        <div key={i.key} className="ux-row ux-gap-6 ux-small" title={i.value === null ? 'Sin dato' : `${i.label}: ${fmt(i.value)}`}>
          <span className="ux-muted ux-grow ux-ellipsis">{i.label}</span>
          <span style={{ position: 'relative', width: 64, height: 6, flexShrink: 0 }} className="ux-meter">
            {i.pos !== null && <span style={{ position: 'absolute', top: -2, left: `calc(${(i.pos * 100).toFixed(0)}% - 3px)`, width: 6, height: 10, borderRadius: 2,
              background: i.pos >= 0.5 ? 'var(--ux-up)' : 'var(--ux-down)' }} />}
          </span>
          <b style={{ width: 46, textAlign: 'right' }}>{fmt(i.value)}</b>
        </div>
      ))}
      {!g.items.length && <span className="ux-small ux-muted">{g.detail}</span>}
      {onLesson && g.tone === 'con' && (
        <button type="button" className="ux-link ux-small ux-self-start" onClick={() => onLesson(g)}
          title="Una regla que se prueba sola contra las señales de la central: cuánto habría cambiado no entrar así">Probar una lección con esto…</button>
      )}
    </div>
  );
}

function LessonForm({ group, trade, onDone }) {
  const strategy = strategyOfTrade(trade);
  const [text, setText] = useState(`No entrar con ${low(group.name)} en contra`);
  const [scope, setScope] = useState(strategy ? 'one' : 'all');
  const [state, setState] = useState(null);
  const save = async () => {
    setState('saving');
    try {
      await postJson('/api/journal/lessons', { text: text.trim(), group: group.key, when: 'con', strategy: scope === 'one' ? strategy : '' });
      setState('ok');
    } catch (e) {
      setState(e.message);
    }
  };
  if (state === 'ok') {
    return (
      <div className="ux-banner ux-col ux-gap-4">
        <span>Lección guardada «a prueba». En Informes › Lecciones se ve cuánto habría cambiado con las señales de la central.</span>
        <button type="button" className="ux-link ux-self-start" onClick={onDone}>Cerrar</button>
      </div>
    );
  }
  return (
    <div className="ux-well ux-col ux-gap-6">
      <span className="ux-small ux-strong">Lección: no entrar con «{group.name}» en contra</span>
      <input className="ux-input" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} aria-label="Texto de la lección" />
      {strategy && (
        <select className="ux-input ux-select-sm ux-self-start" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="A qué estrategia se aplica">
          <option value="one">Solo {strategy.replace(/^central:/, '')}</option>
          <option value="all">Todas las estrategias de la central</option>
        </select>
      )}
      <span className="ux-small ux-muted">No cambia nada de lo que opera: es una sombra. Cada señal cerrada de la central se juzga con su radiografía, y se compara lo real con lo que habría pasado sin las señales que la lección deja pasar.</span>
      {state && state !== 'saving' && <span className="ux-small ux-down">{state}</span>}
      <div className="ux-row ux-gap-6">
        <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" disabled={state === 'saving' || text.trim().length < 3} onClick={save}>Guardar a prueba</button>
        <button type="button" className="ux-btn ux-btn-sm" onClick={onDone}>Cancelar</button>
      </div>
    </div>
  );
}

export default function JournalXray({ trade }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [moment, setMoment] = useState('decision');
  const [lesson, setLesson] = useState(null);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    setMoment('decision');
    setLesson(null);
    getJson(`/api/journal/xray/${encodeURIComponent(trade.trade_id)}`)
      .then(d => { if (alive) setData(d); })
      .catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [trade.trade_id, trade.status]);

  if (error) return <div className="ux-banner ux-banner-down">La radiografía no llegó: {error}</div>;
  if (!data) return <div className="ux-small ux-muted">Armando la radiografía (las medidas del trade; la primera vez, de 10 a 30 s)…</div>;
  if (!data.available) return <div className="ux-small ux-muted">Sin radiografía: {data.reason || 'el trade no tiene medidas'}.</div>;

  const groups = data.moments[moment] || data.moments.decision || [];
  const count = toneCount(groups);
  const v = data.verdict;
  const changes = moment === 'decision' ? [] : toneChanges(data.moments.decision, data.moments[moment]);
  const items = MOMENTS.filter(([id]) => data.moments[id]).map(([id, text]) => [id, text]);
  return (
    <div className="ux-col ux-gap-10">
      <div className="ux-row ux-gap-8 ux-wrap">
        <Pill tone={TONE_PILL[v.tone]}>{v.label}</Pill>
        <span className="ux-small ux-muted">al decidir, {v.fav} de 7 a favor y {v.con} en contra</span>
      </div>
      <div className="ux-row ux-gap-4" aria-label="Las 7 señales, en puntos">
        {groups.map(g => <span key={g.key} title={`${g.name}: ${g.word}`} style={{ flex: 1, height: 8, borderRadius: 3, background: TONE_COLOR[g.tone] }} />)}
      </div>
      {data.exit_line && <span className="ux-small">{data.exit_line}</span>}
      {data.trajectory?.path && <TrajectoryChart trajectory={data.trajectory} />}
      {items.length > 1 && <Segmented items={items} value={moment} onChange={setMoment} label="Momento de la radiografía" />}
      <span className="ux-small ux-muted">
        {MOMENTS.find(([id]) => id === moment)?.[1]}: {count.fav} a favor, {count.neu} neutrales, {count.con} en contra{count.nod ? `, ${count.nod} sin dato` : ''}.
        {changes.length > 0 && <> Desde la decisión: {changes.map(c => `${low(c.name)} pasó a ${c.to === 'con' ? 'en contra' : c.to === 'fav' ? 'a favor' : 'neutral'}`).join(', ')}.</>}
      </span>
      {lesson && <LessonForm group={lesson} trade={trade} onDone={() => setLesson(null)} />}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 8 }}>
        {groups.map(g => <GroupCard key={g.key} g={g} onLesson={moment === 'decision' ? setLesson : null} />)}
      </div>
      <span className="ux-small ux-muted">
        Cada señal resume medidas del trade, todas desde su lado (positivo es a favor). Es una lectura, no una regla probada contra el azar: sirve para comparar tus trades entre sí. Todas las medidas, en «Medidas».
      </span>
    </div>
  );
}
