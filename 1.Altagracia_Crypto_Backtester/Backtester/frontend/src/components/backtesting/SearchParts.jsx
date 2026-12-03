import React from 'react';
import { tones } from './ReportParts.jsx';

/**
 * Las opciones de la búsqueda genética a la vista (03/12/2026, prototipo F del lienzo
 * https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL): de dónde parte, qué puede cambiar (tarjetas que dicen qué tocan),
 * cuánto busca (deslizadores con lo que cuesta), cómo juzga (la fase 1 dibujada con sus tramos y la puerta) y, mientras
 * corre, la mejor y la mediana por generación.
 */

const PHASE1 = ['2020-04-25', '2023-12-31'];
const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);

/** Una tarjeta que se elige: título, lo que hace y una casilla */
export function Tile({ title, text, on, onClick, radio = false }) {
  const t = tones();
  return (
    <button type="button" role={radio ? 'radio' : 'checkbox'} aria-checked={!!on} onClick={onClick}
      style={{ all: 'unset', cursor: 'pointer', boxSizing: 'border-box', border: on ? `2px solid ${t.accent}` : `1px solid ${t.line}`, padding: on ? '8px 9px' : '9px 10px',
        borderRadius: 10, background: on ? t.accentSoft : 'transparent', display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <b style={{ fontSize: 13, color: t.ink }}>{title}</b>
        <span aria-hidden="true" style={{ width: 16, height: 16, flex: 'none', borderRadius: radio ? '50%' : 4, border: `1.5px solid ${on ? t.accent : t.faint}`, background: on ? t.accent : 'transparent',
          color: '#FFFFFF', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on ? '✓' : ''}</span>
      </span>
      {text && <span style={{ fontSize: 11, color: t.muted, lineHeight: 1.4 }}>{text}</span>}
    </button>
  );
}

export function Tiles({ children, columns = 2 }) {
  return <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${columns === 2 ? 150 : 120}px, 1fr))`, gap: 8, margin: '4px 0 8px' }}>{children}</div>;
}

/** Un deslizador con su número al lado y una nota debajo */
export function Slider({ label, value, min, max, step = 1, onChange, note }) {
  const t = tones();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, margin: '4px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: t.ink }}><span>{label}</span><b>{value}</b></div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%', accentColor: t.accent }} />
      {note && <span style={{ fontSize: 11, color: t.muted }}>{note}</span>}
    </div>
  );
}

/** La fase 1 dibujada: los dos tramos de búsqueda y la puerta (o la validación, sin embudo) */
export function FunnelLine({ funnel, split1, split, gapDays = 0 }) {
  const t = tones();
  const a = ms(PHASE1[0]), z = ms(PHASE1[1]);
  const pos = (iso) => Math.max(0, Math.min(100, ((ms(iso) - a) / (z - a)) * 100));
  const gap = (gapDays * 86400000) / (z - a) * 100;
  const seg = (left, right, text, kind) => (
    <div style={{ position: 'absolute', left: `${left}%`, width: `${Math.max(0, right - left)}%`, top: 6, height: 22, boxSizing: 'border-box', borderRadius: 4,
      background: kind === 'gate' ? '#F3D9A855' : `${t.goodBar}33`, border: kind === 'gate' ? '1px dashed #C99A3A' : 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: kind === 'gate' ? '#7A4500' : t.ink, overflow: 'hidden', whiteSpace: 'nowrap' }}>{text}</div>
  );
  const cut1 = funnel ? pos(split1) : null;
  const cut = pos(split);
  return (
    <div>
      <div style={{ position: 'relative', height: 50 }}>
        {funnel ? (
          <>
            {seg(0, cut1, 'Tramo 1')}
            {seg(cut1 + gap, cut, 'Tramo 2')}
            {seg(cut + gap, 100, 'Puerta', 'gate')}
          </>
        ) : (
          <>
            {seg(0, cut, 'Búsqueda')}
            {seg(cut, 100, 'Validación', 'gate')}
          </>
        )}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 34, fontSize: 10, color: t.muted }}>
          <span style={{ position: 'absolute', left: 0 }}>abr 2020</span>
          {funnel && <span style={{ position: 'absolute', left: `${cut1}%`, transform: 'translateX(-50%)' }}>{split1}</span>}
          <span style={{ position: 'absolute', left: `${cut}%`, transform: 'translateX(-50%)' }}>{split}</span>
          <span style={{ position: 'absolute', right: 0 }}>dic 2023</span>
        </div>
      </div>
      <div style={{ fontSize: 12, color: t.ink, lineHeight: 1.45 }}>
        {funnel
          ? 'Busca con los dos tramos y califica cada regla por el peor. La puerta nadie la mira mientras se busca: al final la ven solo las mejores, con cupo.'
          : 'Elige con lo anterior al corte; lo posterior es la validación, que no elige nada.'}
      </div>
    </div>
  );
}

/** La mejor y la mediana de la aptitud por generación: si sigue mejorando o se estancó */
export function GenChart({ history }) {
  const t = tones();
  const rows = (history || []).filter(h => h.best !== null && h.best !== undefined);
  if (rows.length < 2) return null;
  const values = rows.flatMap(h => [h.best, h.median ?? h.best]);
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const W = 320, H = 100;
  const x = (i) => 10 + (i / (rows.length - 1)) * (W - 20);
  const y = (v) => 8 + (1 - (v - lo) / span) * (H - 16);
  const line = (key) => rows.map((h, i) => `${x(i).toFixed(1)},${y(h[key] ?? h.best).toFixed(1)}`).join(' ');
  const last = rows[rows.length - 1];
  const before = rows[Math.max(0, rows.length - 3)];
  const stuck = rows.length >= 3 && last.best <= before.best + 1e-9;
  return (
    <div style={{ margin: '6px 0' }}>
      <svg viewBox={`0 0 ${W} ${H + 14}`} width="100%" role="img" aria-label="Aptitud de la mejor y de la mediana por generación" style={{ display: 'block', maxWidth: 520 }}>
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke={t.faint} strokeDasharray="3 3" />
        <polyline points={line('median')} fill="none" stroke={t.mixed} strokeWidth="2" />
        <polyline points={line('best')} fill="none" stroke={t.goodBar} strokeWidth="2" />
        {rows.map((h, i) => <circle key={h.generation} cx={x(i)} cy={y(h.best)} r="2.5" fill={t.goodBar} />)}
        <text x={W - 4} y={y(last.best) - 5} fontSize="10" textAnchor="end" fill={t.good}>la mejor {last.best > 0 ? '+' : ''}{Number(last.best).toFixed(3)}</text>
        <text x={W - 4} y={Math.min(H + 2, y(last.median ?? last.best) + 13)} fontSize="10" textAnchor="end" fill={t.muted}>la mediana {Number(last.median ?? 0).toFixed(3)}</text>
        <text x="10" y={H + 12} fontSize="10" fill={t.muted}>gen. {rows[0].generation}</text>
        <text x={W - 10} y={H + 12} fontSize="10" textAnchor="end" fill={t.muted}>gen. {last.generation}</text>
      </svg>
      <div style={{ fontSize: 12, color: t.ink }}>
        {stuck ? 'En las últimas generaciones la mejor no mejora: la búsqueda se estancó.' : 'La mejor todavía mejora de una generación a otra.'}
      </div>
    </div>
  );
}
