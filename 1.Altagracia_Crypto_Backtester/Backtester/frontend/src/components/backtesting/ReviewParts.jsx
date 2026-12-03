import React from 'react';
import { tones } from './ReportParts.jsx';

/**
 * La revisión a mano como un juego corto (03/12/2026, prototipo H del lienzo https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL):
 * cómo funciona en tres pasos, una fila de puntos con cómo vas (cada uno se colorea cuando ya quedó atrás), tres botones
 * grandes con su tecla y, al final, tú contra la regla en barras.
 */

export function Steps({ name }) {
  const t = tones();
  const steps = [
    `${name} propone sus señales de un tramo de la fase 1, con la fecha y el precio ocultos.`,
    'En cada una decides: entrar como la regla, entrar con tu caja o no entrar.',
    'Al final, tu resultado contra el de la regla: si tu criterio le suma algo.'
  ];
  return (
    <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 8 }}>
      {steps.map((text, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ width: 22, height: 22, flex: 'none', borderRadius: '50%', background: t.accent, color: '#FFFFFF', fontWeight: 700, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
          <span style={{ fontSize: 12, lineHeight: 1.45, color: t.ink }}>{text}</span>
        </div>
      ))}
    </div>
  );
}

/** Un punto por señal: verde ganaste, rojo perdiste, gris no entraste, negro la de ahora, vacío las que faltan */
export function Dots({ decisions, total, current }) {
  const t = tones();
  const byI = new Map((decisions || []).map(d => [d.i, d]));
  const shown = Math.min(total || 0, 120);
  const color = (i) => {
    if (i === current) return t.ink;
    const d = byI.get(i);
    if (!d) return 'transparent';
    if (d.action === 'skip' || d.action === 'passed' || d.unfilled) return t.mixed;
    if (d.r == null) return `${t.faint}88`;
    return d.r > 0 ? t.goodBar : t.badBar;
  };
  return (
    <div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '4px 0' }} aria-label="Cómo vas en la sesión">
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} title={`Señal ${i + 1}`} style={{ width: 12, height: 12, borderRadius: '50%', boxSizing: 'border-box', border: `1px solid ${t.line}`, background: color(i) }} />
        ))}
      </div>
      <div style={{ fontSize: 11, color: t.muted }}>Verde: ganaste · rojo: perdiste · gris: no entraste · negro: ahora. Cada una se colorea cuando ya quedó atrás.</div>
    </div>
  );
}

/** Un botón grande, con su tecla */
export function BigButton({ title, sub, keyName, primary, disabled, onClick }) {
  const t = tones();
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      style={{ all: 'unset', boxSizing: 'border-box', width: '100%', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1, minHeight: 52, padding: '9px 12px', borderRadius: 10, margin: '3px 0',
        border: `1px solid ${primary ? t.accent : t.line}`, background: primary ? t.accent : 'transparent', color: primary ? '#FFFFFF' : t.ink, display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ flex: 'none', width: 22, height: 22, borderRadius: 6, border: `1px solid ${primary ? '#FFFFFF88' : t.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700 }}>{keyName}</span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <b style={{ fontSize: 14 }}>{title}</b>
        {sub && <span style={{ fontSize: 11, opacity: 0.85, lineHeight: 1.35 }}>{sub}</span>}
      </span>
    </button>
  );
}

/** Tú, esos mismos como la regla, lo que dejaste pasar y la regla en todos: R por trade desde el cero */
export function CompareBars({ summary }) {
  const t = tones();
  const rows = [['Tus trades', summary.taken, t.goodBar], ['Esos mismos, como la regla', summary.takenAsRule, t.accent],
    ['Los que dejaste pasar', summary.skipped, t.badBar], ['La regla en todos', summary.rule, t.mixed]].filter(([, stat]) => stat?.n);
  if (!rows.length) return null;
  const top = Math.max(0.1, ...rows.map(([, stat]) => Math.abs(stat.avgR || 0)));
  return (
    <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6, margin: '6px 0 10px' }}>
      {rows.map(([label, stat, color]) => {
        const w = Math.min(50, (Math.abs(stat.avgR || 0) / top) * 50);
        const good = (stat.avgR || 0) >= 0;
        return (
          <div key={label} style={{ display: 'grid', gridTemplateColumns: '150px minmax(0, 1fr) 84px', gap: 8, alignItems: 'center', fontSize: 12, opacity: stat.n < 30 ? 0.6 : 1 }}>
            <span>{label}</span>
            <div style={{ position: 'relative', height: 14, background: t.soft, borderRadius: 3 }}>
              <span style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: t.faint }} />
              <span style={{ position: 'absolute', left: `${good ? 50 : 50 - w}%`, width: `${w}%`, top: 2, height: 10, borderRadius: 2, background: color }} />
            </div>
            <span style={{ textAlign: 'right', fontWeight: 600, color: good ? t.good : t.bad }}>{`${stat.avgR > 0 ? '+' : ''}${Number(stat.avgR).toFixed(2)}`} R <span style={{ color: t.muted, fontWeight: 400 }}>· {stat.n}</span></span>
          </div>
        );
      })}
      <span style={{ fontSize: 11, color: t.muted }}>R por trade; la cifra de la derecha, cuántos. Con menos de 30, tenue: todavía no dice nada.</span>
    </div>
  );
}
