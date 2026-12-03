import React from 'react';
import { tones, Verdict, Questions, Question, Bars, Badge } from './ReportParts.jsx';
import { PLACES, VIEW_LABEL, mesaTitle, phaseLabel, verdictOf, drawdown } from './mesa.js';

/**
 * Las piezas del panel del backtesting global (03/12/2026, prototipo D del lienzo
 * https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL): la barra de los cuatro lugares, la estrategia en la mesa con sus
 * fases, las vistas de cada lugar, la barra de corrida y la respuesta de una corrida con sus tres preguntas.
 */

const ICONS = {
  armar: 'M4 20h16M6 16l9.5-9.5a2 2 0 013 3L9 19H6v-3z',
  informe: 'M5 20V10M10 20V4M15 20v-7M20 20V8',
  explorar: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  archivo: 'M4 6h6l2 2h8v11H4zM4 6v13'
};

const fmt = (value, digits = 2) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${Number(value).toFixed(digits)}`);

/** Los cuatro lugares, a la izquierda del panel */
export function Rail({ place, onPlace, full, onFull }) {
  const t = tones();
  return (
    <nav aria-label="Lugares del backtesting global" style={{ width: 62, flex: 'none', borderRight: `1px solid ${t.line}`, display: 'flex', flexDirection: 'column', paddingTop: 6 }}>
      {PLACES.map(item => {
        const on = item.key === place;
        return (
          <button key={item.key} type="button" onClick={() => onPlace(item.key)} aria-current={on ? 'page' : undefined}
            style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '10px 0', fontSize: 11,
              fontWeight: on ? 700 : 500, color: on ? t.accent : t.muted, background: on ? t.accentSoft : 'transparent', boxShadow: on ? `inset 3px 0 0 ${t.accent}` : 'none' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[item.key]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {item.label}
          </button>
        );
      })}
      {onFull && (
        <button type="button" onClick={onFull} title={full ? 'Volver a ver el gráfico al lado (Esc)' : 'El panel a pantalla completa, sin el gráfico'}
          style={{ all: 'unset', cursor: 'pointer', marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '10px 0', fontSize: 11, color: t.muted }}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {full ? 'Reducir' : 'Ampliar'}
        </button>
      )}
    </nav>
  );
}

/** Lo que está en la mesa y sus tres fases, cada una con su resultado. Un clic en una fase la elige */
export function Mesa({ mesa, symbol, tf, phases, phase, runs, free, disabled, onPhase, onChange, tfChoices, onTf }) {
  const t = tones();
  const title = mesaTitle(mesa);
  return (
    <div style={{ borderBottom: `1px solid ${t.line}` }}>
      <div style={{ padding: '10px 12px 6px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', color: t.muted, fontWeight: 700 }}>En la mesa</span>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
            <b style={{ fontSize: 15, lineHeight: 1.25, color: t.ink, overflowWrap: 'anywhere' }}>{title.name}</b>
            <span style={{ fontSize: 12, color: title.dirty ? t.warn : t.muted }}>{title.dirty ? '● ' : ''}{title.sub} · {symbol}{tf ? ` · ${tf}` : ''}</span>
          </div>
          {onChange && <button type="button" className="rt-link" onClick={onChange} style={{ whiteSpace: 'nowrap', fontSize: 12 }}>Cambiar</button>}
        </div>
        {tfChoices && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: t.muted }}>Marco</span>
            {tfChoices.map(value => {
              const on = value === tf;
              return (
                <button key={value} type="button" disabled={disabled} onClick={() => onTf(value)} aria-pressed={on}
                  style={{ all: 'unset', cursor: disabled ? 'default' : 'pointer', padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: on ? 700 : 500,
                    border: `1px solid ${on ? t.accent : t.line}`, background: on ? t.accentSoft : 'transparent', color: on ? t.accent : t.ink }}>{value}</button>
              );
            })}
            {mesa?.savedTf && mesa.savedTf !== tf && <span style={{ fontSize: 11, color: t.warn }}>guardada en {mesa.savedTf}: se cuenta y se corre en {tf}</span>}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 5, padding: '4px 10px 10px' }}>
        {(phases || []).map(p => {
          const on = p.phase === phase;
          const label = phaseLabel(p.phase, runs, free);
          const color = label.state === 'done' ? (label.run.avgR > 0 ? t.good : t.bad) : t.muted;
          return (
            <button key={p.phase} type="button" disabled={disabled || !p.available} onClick={() => onPhase(p.phase)}
              title={p.available ? `${p.name}: ${p.from} a ${p.to}` : 'El almacén de trades no cubre esta fase'}
              style={{ all: 'unset', cursor: disabled || !p.available ? 'default' : 'pointer', flex: '1 1 0', minWidth: 0, boxSizing: 'border-box', borderRadius: 9,
                border: on ? `2px solid ${t.accent}` : `1px solid ${t.line}`, padding: on ? '5px 7px' : '6px 8px', background: on ? t.accentSoft : 'transparent',
                opacity: p.available ? 1 : 0.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: t.ink }}>
                Fase {p.phase}<span aria-hidden="true" style={{ color: label.state === 'done' ? t.accent : t.faint }}>{label.state === 'done' ? '✓' : label.state === 'locked' ? <svg width="11" height="11" viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M5.5 7V5a2.5 2.5 0 015 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg> : '○'}</span>
              </span>
              <span style={{ fontSize: 10, color: t.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.from?.slice(0, 7)} a {p.to?.slice(0, 7)}</span>
              <span style={{ fontSize: 11, fontWeight: 600, color }}>{label.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Las vistas del lugar elegido */
export function Views({ views, view, onView, counts = {} }) {
  const t = tones();
  if (views.length < 2) return null;
  return (
    <div role="tablist" style={{ display: 'flex', gap: 2, padding: '6px 10px', borderBottom: `1px solid ${t.line}`, flexWrap: 'wrap' }}>
      {views.map(key => {
        const on = key === view;
        return (
          <button key={key} type="button" role="tab" aria-selected={on} onClick={() => onView(key)}
            style={{ all: 'unset', cursor: 'pointer', padding: '5px 9px', borderRadius: 6, fontSize: 12, fontWeight: on ? 700 : 500,
              color: on ? t.ink : t.muted, background: on ? t.soft : 'transparent' }}>
            {VIEW_LABEL[key]}{counts[key] ? ` ${counts[key]}` : ''}
          </button>
        );
      })}
    </div>
  );
}

/** La barra de corrida: en palabras qué se corre, el botón y, al lado, en todas las monedas */
export function RunBar({ chips, label, onRun, disabled, note, groups, group, onGroup, allLabel, onAll, progress }) {
  const t = tones();
  return (
    <div style={{ borderTop: `2px solid ${t.accent}`, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 5px', alignItems: 'center', fontSize: 11, color: t.muted }}>
        <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>Corre</span>
        {chips.map(text => <span key={text} style={{ padding: '1px 7px', borderRadius: 999, border: `1px solid ${t.line}`, color: t.ink, fontWeight: 600 }}>{text}</span>)}
      </div>
      {progress || (
        <button type="button" className="rt-btn primary" disabled={disabled} onClick={onRun}
          style={{ width: '100%', padding: '8px 10px', fontWeight: 700, textAlign: 'left', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span>{label}</span><span aria-hidden="true">›</span>
        </button>
      )}
      {note && <div className="rt-note" style={{ margin: 0 }}>{note}</div>}
      {onAll && !progress && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <select value={group} onChange={(e) => onGroup(e.target.value)} disabled={disabled} aria-label="Monedas" style={{ minWidth: 0, flex: '1 1 auto' }}>
            {groups.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
          <button type="button" className="rt-btn" disabled={disabled} onClick={onAll} style={{ whiteSpace: 'nowrap' }}>{allLabel}</button>
        </div>
      )}
    </div>
  );
}

/** El margen de la ventaja sobre el azar, con el cero marcado */
function Interval({ edge }) {
  const t = tones();
  const low = Math.min(edge.low, 0), high = Math.max(edge.high, 0);
  const span = (high - low) || 1;
  const pad = span * 0.15;
  const pos = (v) => ((v - (low - pad)) / (span + 2 * pad)) * 100;
  return (
    <div style={{ position: 'relative', height: 40 }}>
      <div style={{ position: 'absolute', left: `${pos(0)}%`, top: 0, bottom: 14, width: 2, background: t.faint }} />
      <div style={{ position: 'absolute', left: `${pos(edge.low)}%`, width: `${pos(edge.high) - pos(edge.low)}%`, top: 9, height: 8, borderRadius: 4, background: `${edge.clear ? t.goodBar : t.mixed}55` }} />
      <div style={{ position: 'absolute', left: `${pos(edge.r)}%`, top: 6, width: 14, height: 14, marginLeft: -7, borderRadius: '50%', background: edge.clear ? t.goodBar : t.faint }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, fontSize: 10, color: t.muted }}>
        {Math.abs(pos(edge.low) - pos(0)) > 12 && <span style={{ position: 'absolute', left: `${pos(edge.low)}%`, transform: 'translateX(-50%)' }}>{fmt(edge.low)}</span>}
        <span style={{ position: 'absolute', left: `${pos(0)}%`, transform: 'translateX(-50%)' }}>0</span>
        {Math.abs(pos(edge.high) - pos(0)) > 12 && <span style={{ position: 'absolute', left: `${pos(edge.high)}%`, transform: 'translateX(-50%)' }}>{fmt(edge.high)}</span>}
      </div>
    </div>
  );
}

/** La curva de R acumulado con su mayor caída sombreada */
function Curve({ points }) {
  const t = tones();
  if (!points?.length) return null;
  const values = points.map(p => p[1]);
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  const span = high - low || 1;
  const x = (i) => (points.length === 1 ? 150 : (i / (points.length - 1)) * 300);
  const y = (v) => 92 - ((v - low) / span) * 84;
  const dd = drawdown(points);
  const last = values[values.length - 1];
  return (
    <svg viewBox="0 0 300 100" width="100%" preserveAspectRatio="none" role="img"
      aria-label={`R acumulado: termina en ${fmt(last)} R; la mayor caída es de ${dd.depth.toFixed(1)} R`} style={{ height: 96, display: 'block' }}>
      {dd.depth > 0 && <rect x={x(Math.max(0, dd.from))} y="0" width={Math.max(1, x(dd.to) - x(Math.max(0, dd.from)))} height="100" fill={`${t.badBar}22`} />}
      <line x1="0" x2="300" y1={y(0)} y2={y(0)} stroke={t.faint} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      <polyline fill="none" stroke={last >= 0 ? t.goodBar : t.badBar} strokeWidth="1.6" vectorEffect="non-scaling-stroke"
        points={points.map((p, i) => `${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')} />
    </svg>
  );
}

/** La respuesta de una corrida: una frase y tres preguntas (¿gana?, ¿es más que suerte?, ¿se aguanta?) */
export function Answer({ result }) {
  const t = tones();
  const s = result.summary || {};
  const base = result.baseline || {};
  const edge = result.edge;
  const verdict = verdictOf(result);
  const top = Math.max(Math.abs(s.avgR || 0), Math.abs(base.avgR || 0), 0.05);
  const width = (v) => Math.max(2, (Math.abs(v || 0) / top) * 100);
  const dd = drawdown(result.equity);
  return (
    <>
      <Verdict good={verdict.kind === 'good'} warn={verdict.kind === 'warn'} title={verdict.title}>
        {s.n ? <>{s.n} trades y {fmt(s.avgR)} R por trade{edge ? <>. Le saca {fmt(edge.r)} R a entrar al azar, con un margen de {fmt(edge.low)} a {fmt(edge.high)}: {edge.clear ? 'no toca el cero.' : 'toca el cero.'}</> : '.'}</> : null}
      </Verdict>
      {s.n > 0 && (
        <Questions>
          <Question n={1} title="¿Gana algo?" answer={<><b>{s.avgR > 0 ? 'Sí.' : 'No.'}</b> {s.winRate}% de acierto; profit factor {s.profitFactor ?? '—'}.</>}>
            <Bars rows={[['La estrategia', width(s.avgR), `${fmt(s.avgR)} R`, s.avgR >= 0 ? t.goodBar : t.badBar],
              ...(base.n ? [['Entrar al azar', width(base.avgR), `${fmt(base.avgR)} R`, t.mixed]] : [])]} />
          </Question>
          {edge && (
            <Question n={2} title="¿Es más que suerte?"
              answer={<><b>{edge.clear ? 'Sí.' : edge.low > -0.05 && edge.r > 0 ? 'Casi.' : 'No.'}</b> {edge.clear ? 'El margen sobre el azar no llega al cero.' : 'El margen sobre el azar llega al cero: así también lo daría la suerte.'}</>}>
              <Interval edge={edge} />
            </Question>
          )}
          <Question n={3} title="¿Se aguanta?"
            answer={<>Su mayor caída, en rojo: <b>{Number(s.maxDrawdownR ?? dd.depth).toFixed(1)} R</b>, con rachas de hasta {s.worstStreak ?? '—'} pérdidas seguidas.</>}>
            <Curve points={result.equity} />
          </Question>
        </Questions>
      )}
    </>
  );
}

/** Una fase que lo que está en la mesa todavía no corrió, con las corridas de sus otras versiones en esa fase */
export function PhaseEmpty({ mesaName, phaseInfo, others, onOpen }) {
  const t = tones();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <b style={{ fontSize: 16, color: t.ink }}>Fase {phaseInfo?.phase} de {mesaName}: sin correr</b>
        <div className="rt-note" style={{ marginTop: 4 }}>
          {phaseInfo ? `Del ${phaseInfo.from} al ${phaseInfo.to}. ` : ''}
          {phaseInfo?.phase > 1
            ? 'Es una comprobación: se corre una sola vez, y si después cambias la estrategia por lo que veas aquí, la fase queda gastada para la versión nueva.'
            : 'La fase 1 se puede correr las veces que haga falta.'} La barra de abajo la corre.
        </div>
      </div>
      {others?.length > 0 && (
        <div style={{ border: `1px dashed ${t.line}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="rt-note" style={{ margin: 0 }}>Otras versiones en esta fase</span>
          {others.map(item => (
            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', fontSize: 12 }}>
              <span>v{item.v} · {item.n} trades · {fmt(item.avgR)} R</span>
              <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <Badge kind={item.edge?.clear ? 'good' : 'none'}>{item.edge?.clear ? 'le gana al azar' : 'como el azar'}</Badge>
                <button type="button" className="rt-link" onClick={() => onOpen(item.id)}>Ponerla en la mesa</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
