// Piezas visuales comunes del Bot, el Journal y los Semáforos (29/11/2026): pastillas con palabras en lugar de
// códigos, el origen con su punto, el estado vacío, las pestañas de cada módulo y la mini-gráfica de una cifra.
import React from 'react';
import { originInfo } from './ux.js';
import { IconCalendar } from './uxIcons.jsx';

/** Una pastilla: tone 'up' | 'down' | 'warn' | 'alarm' (rojo lleno) | 'accent' | 'muted' | 'neutral' */
export const Pill = ({ tone = 'neutral', title, children, className = '' }) => (
  <span className={`ux-pill ux-pill-${tone} ${className}`} title={title}>{children}</span>
);

/** El lado de una posición o un trade: LARGO en verde, CORTO en rojo */
export const SidePill = ({ side }) => {
  const s = String(side || '').toLowerCase();
  const long = s === 'buy' || s === 'long' || side === 1;
  return <Pill tone={long ? 'up' : 'down'}>{long ? 'LARGO' : 'CORTO'}</Pill>;
};

/** Un punto de estado: 'ok' | 'warn' | 'bad' | 'unknown' */
export const Dot = ({ state = 'unknown', title }) => <span className={`ux-dot ux-dot-${state}`} title={title} />;

/** El origen de una orden o un trade, con el punto de su color */
export function OriginTag({ origin, source = null, pattern = null }) {
  const info = originInfo(origin, source, pattern);
  return (
    <span className="ux-tag" title={info.title}>
      <span className={`ux-tag-dot ux-c-${info.dot}`} />{info.label}
    </span>
  );
}

/** Lo que se ve cuando no hay nada: qué falta y qué hacer */
export function EmptyState({ icon: Icon = IconCalendar, title, text, action = null, compact = false }) {
  return (
    <div className={`ux-empty ${compact ? 'ux-empty-compact' : ''}`}>
      <span className="ux-empty-icon"><Icon size={compact ? 20 : 28} /></span>
      <b>{title}</b>
      {text && <span className="ux-muted ux-small">{text}</span>}
      {action && <button type="button" className="ux-btn ux-btn-sm" onClick={action.onClick} disabled={action.disabled}>{action.label}</button>}
    </div>
  );
}

/** Las pestañas de un módulo (Cabina, Actividad, Configuración…), como un control segmentado */
export function Segmented({ items, value, onChange, label }) {
  return (
    <div className="ux-segmented" role="tablist" aria-label={label}>
      {items.map(([id, text, badge]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>
          {text}
          {badge ? <span className="ux-seg-badge">{badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Una mini-gráfica del mismo dato de su tarjeta: línea en escalones o área */
export function Sparkline({ values, width = 96, height = 30, tone = 0, steps = false, area = false, label = '' }) {
  const list = (values || []).filter(v => Number.isFinite(v));
  if (list.length < 2) return null;
  const min = Math.min(0, ...list);
  const max = Math.max(0, ...list);
  const span = max - min || 1;
  const y = (v) => 2 + (height - 4) * (1 - (v - min) / span);
  const x = (i) => (width * i) / (list.length - 1);
  let d = `M0 ${y(list[0]).toFixed(1)}`;
  list.forEach((v, i) => {
    if (i === 0) return;
    d += steps ? ` H${x(i).toFixed(1)} V${y(v).toFixed(1)}` : ` L${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
  });
  const color = tone > 0 ? 'var(--ux-up)' : tone < 0 ? 'var(--ux-down)' : 'var(--ux-accent)';
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label || 'mini-gráfica'} className="ux-spark">
      {area && <path d={`${d} L${width} ${height} L0 ${height} Z`} fill={color} fillOpacity="0.12" stroke="none" />}
      <path d={`M0 ${y(0).toFixed(1)} H${width}`} fill="none" stroke="var(--ux-control)" strokeWidth="1" strokeDasharray="3 3" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/** Una cifra con su unidad: el color solo si gana o pierde */
export const Figure = ({ value, unit, toneOf = 0, size = 'lg' }) => (
  <span className={`ux-figure ux-figure-${size}`}>
    <span className={toneOf > 0 ? 'ux-up' : toneOf < 0 ? 'ux-down' : ''}>{value}</span>
    {unit ? <span className="ux-unit"> {unit}</span> : null}
  </span>
);
