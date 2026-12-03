import React from 'react';
import { THEME } from '../uiTheme.js';

/**
 * Piezas del informe del barrido y de la búsqueda (03/12/2026, el prototipo D que eligió el usuario en el lienzo
 * https://claude.ai/artifact/Pw9mzBmjyCZVgTZpuHcWiD): la respuesta en una frase, preguntas con un gráfico cada una, el mapa
 * de las pruebas con sus dos tramos, el gráfico de búsqueda contra validación y «Qué hacer ahora». Cada dato, una vez.
 * Los colores salen del estilo elegido (THEME), con los del Clásico si no hay.
 */

export const tones = () => ({
  ink: THEME.text || '#1F2328',
  muted: THEME.textMuted || '#5F6670',
  faint: THEME.textFaint || '#9AA0A8',
  line: THEME.line || '#E4E7EC',
  soft: THEME.hover || '#F3F4F6',
  bg: THEME.chartBg || '#FFFFFF',
  accent: THEME.accent || '#2962FF',
  accentSoft: THEME.accentSoft || '#E8EEFF',
  good: THEME.upText || '#0a7d5a',
  goodBar: THEME.up || '#089981',
  bad: THEME.downText || '#c62828',
  badBar: THEME.down || '#F23645',
  warn: '#A15C00',
  mixed: THEME.textFaint || '#B9B2A3'
});

export const signedText = (value, digits = 1) => (value === null || value === undefined || Number.isNaN(value) ? '—' : `${value > 0 ? '+' : ''}${Number(value).toFixed(digits)}`);

/** La etiqueta de una prueba o una finalista: «Pista», «Al revés», «Candidata»… con su color */
export function Badge({ kind, children }) {
  const t = tones();
  const styles = {
    good: { background: `${t.goodBar}22`, color: t.good },
    warn: { background: '#F3D9A833', color: t.warn, border: '1px solid #E8C98A' },
    bad: { background: `${t.badBar}1F`, color: t.bad },
    none: { background: t.soft, color: t.muted }
  };
  return <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 9px', borderRadius: 999, whiteSpace: 'nowrap', ...(styles[kind] || styles.none) }}>{children}</span>;
}

/** La respuesta, en una frase grande, con un ícono: ✓ hay algo, — no hay nada */
export function Verdict({ good, warn, title, children }) {
  const t = tones();
  const color = good ? t.accent : warn ? t.warn : t.muted;
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', margin: '4px 0 10px' }}>
      <svg width="30" height="30" viewBox="0 0 44 44" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}>
        <circle cx="22" cy="22" r="20" fill="none" stroke={color} strokeWidth="2.5" />
        {good ? <path d="M13 22l6 6 12-12" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          : warn ? <><path d="M22 12v13" stroke={color} strokeWidth="2.8" strokeLinecap="round" /><circle cx="22" cy="31.5" r="1.9" fill={color} /></>
            : <path d="M14 22h16" stroke={color} strokeWidth="2.5" strokeLinecap="round" />}
      </svg>
      <div>
        <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: t.ink }}>{title}</div>
        {children && <div style={{ fontSize: 13, lineHeight: 1.5, color: t.muted, marginTop: 4 }}>{children}</div>}
      </div>
    </div>
  );
}

/** Las preguntas, una tarjeta cada una, con su número, su gráfico y su respuesta */
export function Questions({ children }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, margin: '6px 0 12px' }}>{children}</div>;
}

export function Question({ n, title, answer, children }) {
  const t = tones();
  return (
    <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <span style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', background: t.accent, color: '#FFFFFF', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
        <b style={{ fontSize: 13, color: t.ink }}>{title}</b>
      </div>
      {children}
      <div style={{ fontSize: 12, lineHeight: 1.5, color: t.ink }}>{answer}</div>
    </div>
  );
}

/** Dos o más barras de 0 a 100, con su etiqueta y su cifra */
export function Bars({ rows }) {
  const t = tones();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      {rows.map(([label, value, text, color]) => (
        <div key={label} style={{ display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr) 44px', gap: 6, alignItems: 'center', fontSize: 11, color: t.ink }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
          <div style={{ height: 10, background: t.soft, borderRadius: 3 }}><div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: 10, background: color || t.ink, borderRadius: 3 }} /></div>
          <b style={{ textAlign: 'right' }}>{text}</b>
        </div>
      ))}
    </div>
  );
}

/** Cuadritos: las pruebas que se pudieron juzgar, llenos; las demás, punteados */
export function Waffle({ judged, total }) {
  const t = tones();
  const shown = Math.min(total, 300);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, 10px)', gap: 2 }}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} style={{ aspectRatio: '1', borderRadius: 2, ...(i < Math.round(judged * shown / Math.max(1, total)) ? { background: t.accent } : { border: `1px dashed ${t.faint}` }) }} />
      ))}
    </div>
  );
}

/** Las notas de las pruebas en una línea, con la franja de la suerte (−need a +need). Apila las que caen juntas */
export function LuckStrip({ scores, need }) {
  const t = tones();
  const limit = Math.max(2.5, (need || 2) + 0.4, ...scores.map(s => Math.abs(s) + 0.2));
  const x = (v) => 50 + v / limit * 50;
  const edge = 50 - (need || 0) / limit * 50;
  const stacks = {};
  return (
    <div style={{ position: 'relative', height: 64 }} title="Cada punto es la nota de una prueba. Fuera de la franja no sería suerte">
      {need ? (
        <>
          <div style={{ position: 'absolute', left: `${edge}%`, right: `${edge}%`, top: 0, bottom: 16, background: t.soft, borderRadius: 6 }} />
          <div style={{ position: 'absolute', left: `${edge}%`, top: 0, bottom: 16, width: 2, background: t.ink }} />
          <div style={{ position: 'absolute', right: `${edge}%`, top: 0, bottom: 16, width: 2, background: t.ink }} />
        </>
      ) : null}
      {scores.map((v, i) => {
        const cell = Math.round(x(v) / 2.5);
        const k = stacks[cell] = (stacks[cell] || 0) + 1;
        const color = !v ? t.mixed : v > 0 ? t.goodBar : t.badBar;
        return <div key={i} style={{ position: 'absolute', left: `calc(${x(v)}% + ${Math.floor((k - 1) / 5) * 9 - 4}px)`, top: 36 - 7 * ((k - 1) % 5), width: 8, height: 8, borderRadius: '50%', background: color }} />;
      })}
      {need ? (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, fontSize: 10, color: t.muted }}>
          <span style={{ position: 'absolute', left: `${edge}%`, transform: 'translateX(-50%)' }}>−{need.toFixed(2)}</span>
          <span style={{ position: 'absolute', right: `${edge}%`, transform: 'translateX(50%)' }}>+{need.toFixed(2)}</span>
        </div>
      ) : null}
    </div>
  );
}

/** La leyenda de los colores del mapa */
export function MapLegend() {
  const t = tones();
  const dot = (filled) => <span style={{ width: 9, height: 9, borderRadius: '50%', boxSizing: 'border-box', border: `2px solid ${t.ink}`, background: filled ? t.ink : t.bg }} />;
  const seg = (color) => <span style={{ width: 14, height: 4, background: color }} />;
  const item = { display: 'flex', gap: 4, alignItems: 'center' };
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11, color: t.ink }}>
      <span style={item}>{dot(true)}tramo 1</span><span style={item}>{dot(false)}tramo 2</span>
      <span style={item}>{seg(t.goodBar)}a favor en los dos</span><span style={item}>{seg(t.badBar)}en contra en los dos</span>
      <span style={item}>{seg(t.mixed)}se contradicen</span>
    </div>
  );
}

/**
 * El mapa: una fila por prueba, con sus dos tramos como puntos (en puntos, de −span a +span) unidos por un trazo de color
 * según vayan los dos a favor, los dos en contra o se contradigan, y su nota contra el umbral. Un clic elige la fila.
 * rows: [{ key, name, t1, t2, score, check? }]
 */
export function DotMap({ rows, picked, onPick, span = 25, need, left = 'peores', right = 'mejores', extra }) {
  const t = tones();
  const px = (v) => Math.max(1, Math.min(99, 50 + (v || 0) / span * 50));
  const cols = `${extra ? '22px ' : ''}minmax(0, 200px) minmax(0, 1fr) 112px`;
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'grid', gridTemplateColumns: cols, gap: '0 10px', fontSize: 10, color: t.muted, borderBottom: `1px solid ${t.line}`, padding: '4px 6px' }}>
        {extra && <span />}
        <span>Prueba</span>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{left} −{span}</span><span>0</span><span>+{span} {right}</span></div>
        <span>Nota{need ? ` · umbral ${need.toFixed(2)}` : ''}</span>
      </div>
      {rows.map(row => {
        const a = px(row.t1), b = px(row.t2);
        const color = row.t1 > 0 && row.t2 > 0 ? t.goodBar : row.t1 < 0 && row.t2 < 0 ? t.badBar : t.mixed;
        const on = row.key === picked;
        return (
          <div key={row.key} role="button" tabIndex={0} onClick={() => onPick(row.key)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(row.key); } }}
            style={{ display: 'grid', gridTemplateColumns: cols, gap: '0 10px', alignItems: 'center', height: 28, padding: '0 6px', borderRadius: 6, cursor: 'pointer',
              background: on ? t.accentSoft : undefined, boxShadow: on ? `inset 3px 0 0 ${t.accent}` : undefined, opacity: row.score === null || row.score === undefined ? 0.55 : 1 }}
            title={`${row.name} · tramo 1 ${signedText(row.t1)} · tramo 2 ${signedText(row.t2)}`}>
            {extra && <span onClick={(e) => e.stopPropagation()}>{extra(row)}</span>}
            <span style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: t.ink }}>{row.name}{row.star ? ' ★' : ''}</span>
            <span style={{ position: 'relative', height: 28, display: 'block' }}>
              <span style={{ position: 'absolute', left: '50%', top: 5, bottom: 5, width: 1, background: t.line }} />
              {row.t1 !== null && row.t2 !== null && row.t1 !== undefined && row.t2 !== undefined && (
                <span style={{ position: 'absolute', top: 12, height: 4, borderRadius: 2, left: `${Math.min(a, b)}%`, width: `${Math.abs(a - b)}%`, background: color }} />
              )}
              {row.t1 !== null && row.t1 !== undefined && <span style={{ position: 'absolute', top: 8, width: 11, height: 11, marginLeft: -5.5, borderRadius: '50%', boxSizing: 'border-box', border: `2px solid ${t.ink}`, background: t.ink, left: `${a}%` }} />}
              {row.t2 !== null && row.t2 !== undefined && <span style={{ position: 'absolute', top: 8, width: 11, height: 11, marginLeft: -5.5, borderRadius: '50%', boxSizing: 'border-box', border: `2px solid ${t.ink}`, background: t.bg, left: `${b}%` }} />}
            </span>
            <span style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <span style={{ position: 'relative', flex: 1, height: 6, background: t.soft, borderRadius: 3, display: 'block' }}>
                {row.score ? <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, width: `${Math.min(100, Math.abs(row.score) / (need || 2) * 100)}%`, background: row.score > 0 ? t.goodBar : t.badBar }} /> : null}
                <span style={{ position: 'absolute', right: 0, top: -3, bottom: -3, width: 2, background: t.ink }} />
              </span>
              <span style={{ width: 34, textAlign: 'right', fontSize: 11, fontWeight: 600, color: !row.score ? t.muted : row.score > 0 ? t.good : t.bad }}>
                {row.score === null || row.score === undefined ? '—' : signedText(row.score, 2)}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Búsqueda contra validación: cada finalista un punto numerado, con sus márgenes en cruz; la franja de arriba es «ganó en
 * la validación», y la línea punteada, lo que gana la mejor por pura suerte. points: [{ id, label, x, y, mx, my, color }]
 */
export function Scatter({ points, luck, picked, onPick, xLabel, yLabel }) {
  const t = tones();
  const values = points.flatMap(p => [p.x - (p.mx || 0), p.x + (p.mx || 0), p.y - (p.my || 0), p.y + (p.my || 0)]).concat([luck || 0, 0]).filter(Number.isFinite);
  const lo = Math.min(-0.1, ...values) - 0.03;
  const hi = Math.max(0.1, ...values) + 0.03;
  const X = (v) => (v - lo) / (hi - lo) * 100;
  const Y = (v) => 100 - (v - lo) / (hi - lo) * 100;
  const clip = (v) => Math.max(0, Math.min(100, v));
  return (
    <div>
      <div style={{ position: 'relative', height: 300, borderLeft: `1px solid ${t.faint}`, borderBottom: `1px solid ${t.faint}`, margin: '4px 0 22px 34px' }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: `${Y(0)}%`, background: t.accentSoft }} />
        <div style={{ position: 'absolute', left: `${X(0)}%`, top: 0, bottom: 0, width: 1, background: t.line }} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: `${Y(0)}%`, height: 1, background: t.line }} />
        {Number.isFinite(luck) && luck > lo && luck < hi && (
          <>
            <div style={{ position: 'absolute', left: `${X(luck)}%`, top: 0, bottom: 0, borderLeft: `2px dashed ${t.warn}` }} />
            <div style={{ position: 'absolute', left: `calc(${X(luck)}% + 4px)`, top: 6, width: 92, fontSize: 10, lineHeight: 1.3, color: t.warn }}>lo que gana la mejor por suerte: {signedText(luck, 2)} R</div>
          </>
        )}
        <div style={{ position: 'absolute', left: 6, top: 6, fontSize: 10, fontWeight: 600, color: t.accent }}>{yLabel}</div>
        {points.map(p => {
          const cx = X(p.x), cy = Y(p.y);
          const on = p.id === picked;
          return (
            <React.Fragment key={p.id}>
              {p.mx ? <div style={{ position: 'absolute', height: 1, background: p.color, opacity: 0.45, top: `${cy}%`, left: `${clip(X(p.x - p.mx))}%`, width: `${clip(X(p.x + p.mx)) - clip(X(p.x - p.mx))}%` }} /> : null}
              {p.my ? <div style={{ position: 'absolute', width: 1, background: p.color, opacity: 0.45, left: `${cx}%`, top: `${clip(Y(p.y + p.my))}%`, height: `${clip(Y(p.y - p.my)) - clip(Y(p.y + p.my))}%` }} /> : null}
              <button type="button" onClick={() => onPick(p.id)} aria-label={p.title || p.label}
                style={{ position: 'absolute', left: `${cx}%`, top: `${cy}%`, width: on ? 26 : 22, height: on ? 26 : 22, margin: on ? '-13px 0 0 -13px' : '-11px 0 0 -11px', borderRadius: '50%',
                  background: p.color, border: `2px solid ${on ? t.ink : t.bg}`, color: '#FFFFFF', fontSize: 11, fontWeight: 700, padding: 0, cursor: 'pointer' }}>{p.label}</button>
            </React.Fragment>
          );
        })}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: -18, display: 'flex', justifyContent: 'space-between', fontSize: 10, color: t.muted }}>
          <span>{signedText(lo, 2)}</span><span>{xLabel}</span><span>{signedText(hi, 2)}</span>
        </div>
        <div style={{ position: 'absolute', left: -34, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: 10, color: t.muted }}>
          <span>{signedText(hi, 2)}</span><span>{signedText(lo, 2)}</span>
        </div>
      </div>
    </div>
  );
}

/** Un número dentro de un círculo, del color de su punto */
export function Num({ color, children }) {
  return <span style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', background: color, color: '#FFFFFF', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</span>;
}

/** «Qué hacer ahora», en un recuadro */
export function NextStep({ children }) {
  const t = tones();
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 10, border: `1px solid ${t.accentSoft}`, background: t.accentSoft, margin: '10px 0', fontSize: 13, lineHeight: 1.55, color: t.ink }}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke={t.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <div><b>Qué hacer ahora.</b> {children}</div>
    </div>
  );
}

/** El encabezado de una sección dentro del informe */
export function Heading({ children, sub }) {
  const t = tones();
  return (
    <div style={{ margin: '14px 0 6px' }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: t.ink }}>{children}</div>
      {sub && <div style={{ fontSize: 12, color: t.muted, lineHeight: 1.5, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

/** La lista de las mejores al final: botones; la elegida, marcada */
export function PickList({ items, picked, onPick }) {
  const t = tones();
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '4px 0 8px' }}>
      {items.map(item => (
        <button key={item.key} type="button" className={`rt-btn${item.key === picked ? ' on' : ''}`} onClick={() => onPick(item.key)} title={item.title || item.name}
          style={{ display: 'flex', gap: 6, alignItems: 'center', maxWidth: 260 }}>
          {item.num && <Num color={item.color || t.accent}>{item.num}</Num>}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
          {item.score !== undefined && item.score !== null && <b>{signedText(item.score, 2)}</b>}
        </button>
      ))}
    </div>
  );
}
