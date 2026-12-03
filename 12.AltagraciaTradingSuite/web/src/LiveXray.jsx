// La radiografía en vivo de las posiciones abiertas, en la Cabina del bot (03/12/2026): las 7 señales al abrirse y en la
// última vela de 15m cerrada, con un aviso si se dieron vuelta (4 o más en contra, más que al abrir), y el aviso de lo
// amontonado (3 o más posiciones del mismo lado muy ligadas a BTC). Solo mira: no cierra ni mueve nada.
import React, { useEffect, useRef } from 'react';
import { usePoll } from './botPulse.js';
import { TONE_COLOR, liveWords } from './journalInsights.js';
import { TAB } from './tabs.js';
import { SidePill } from './uxParts.jsx';

function notify(title, body) {
  try {
    if (TAB !== 1 || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    new Notification(title, { body, icon: '/icon.svg' });
  } catch { /* sin avisos del sistema: se ve en la Cabina */ }
}

const Dots = ({ groups, label }) => (
  <span className="ux-row ux-gap-2" aria-label={label} title={label}>
    {(groups || Array.from({ length: 7 })).map((g, i) => (
      <span key={g?.key || i} title={g ? `${g.name}: ${g.word}` : 'calculando'} style={{ width: 10, height: 10, borderRadius: 2, background: g ? TONE_COLOR[g.tone] : 'var(--ux-chip)' }} />
    ))}
  </span>
);

export default function LiveXray({ active = true }) {
  const [state, read] = usePoll('/api/journal/insights/live-xray', 60000, active);
  const [crowd] = usePoll('/api/journal/insights/crowding?days=2', 120000, active);
  const seen = useRef(new Set());
  const seenCrowd = useRef(new Set());
  const pending = state.data?.pending || 0;
  // Mientras falta calcular alguna, se vuelve a pedir pronto
  useEffect(() => {
    if (!active || !pending) return undefined;
    const t = setTimeout(read, 5000);
    return () => clearTimeout(t);
  }, [active, pending, state.data, read]);
  const positions = state.data?.positions || [];
  useEffect(() => {
    for (const p of positions) {
      const key = `${p.trade_id}:${p.candle}`;
      if (p.alert && !seen.current.has(key)) {
        seen.current.add(key);
        notify(`${p.symbol}: las señales se dieron vuelta`, liveWords(p));
      }
    }
  }, [positions]);
  const alerts = crowd.data?.alerts || [];
  useEffect(() => {
    for (const a of alerts) {
      if (!seenCrowd.current.has(a)) { seenCrowd.current.add(a); notify('Posiciones amontonadas', a); }
    }
  }, [alerts]);
  if (!positions.length && !alerts.length) return null;
  return (
    <section className="ux-card ux-section" aria-label="Radiografía en vivo">
      <div className="ux-row ux-gap-10">
        <h2 className="ux-h2">Radiografía en vivo</h2>
        <span className="ux-small ux-muted">las 7 señales al abrir → ahora (última vela de 15m cerrada) · verde a favor, rojo en contra, amarillo neutral</span>
      </div>
      {alerts.map((a, i) => <div key={i} className="ux-banner ux-banner-warn">{a}</div>)}
      <div className="ux-col ux-gap-4">
        {positions.map(p => (
          <div key={p.trade_id} className="ux-row ux-gap-8 ux-wrap" style={{ padding: '3px 0' }}>
            <b style={{ width: 90 }} className="ux-ellipsis">{p.symbol.replace(/USDT$/, '')}</b>
            <SidePill side={p.side} />
            <Dots groups={p.at_open} label="Al abrir" />
            <span className="ux-muted">→</span>
            <Dots groups={p.now} label="Ahora" />
            <span className={`ux-small ${p.alert ? 'ux-down ux-strong' : 'ux-muted'}`}>{liveWords(p)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
