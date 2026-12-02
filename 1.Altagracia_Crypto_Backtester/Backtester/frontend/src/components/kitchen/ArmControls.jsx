// Armar una estrategia guardada en la simulación manual (28/11/2026, etapa 2): bajo cada estrategia de la pestaña
// Cocina de App 1. Armada, su corredor la atiende con la pestaña abierta o cerrada, en su propia cuenta. Sin CSS nuevo
import React, { useState } from 'react';
import { MAX_ARMED, RUN_MODES, runnerText } from './kitchenRunner.js';
import { isBlind, maskDate } from '../backtesting/blindClock.js';
import { pageIndicators } from './kitchenDoc.js';

const when = (time) => (isBlind() ? maskDate(time) : new Date(time).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }));

export default function ArmControls({ item, armed, runner, count, onArm, onDisarm }) {
  const last = item.versions[item.versions.length - 1];
  const [version, setVersion] = useState(String(last.v));
  const [mode, setMode] = useState('auto');
  if (armed) {
    return (
      <div className="kt-note">
        <div className="kt-row">
          <strong>Armada en esta simulación</strong> · versión {armed.version} · {armed.tf} · {RUN_MODES[armed.mode]}
          <button type="button" className="btn-quick" onClick={() => onDisarm(item.id)} title="Deja de atenderla. Su cuenta y sus trades quedan">Desarmar</button>
        </div>
        <div>Su cuenta: «{item.name}». Cuenta desde la vela que cerró al armarla, con la pestaña Cocina abierta o cerrada.</div>
        {runner?.error && <div>No pudo consultar el motor: {runner.error}</div>}
        {/* 02/12, tanda 4: armada, una estrategia que lee una serie del gráfico con su indicador apagado no daba señales sin decirlo */}
        {runner?.result?.lacking && (
          <div>⚠ Lee lo que calcula el gráfico: enciende {pageIndicators(armed.doc).join(', ') || 'su indicador'} en Indicadores, en el marco {armed.tf}. Mientras esté apagado, esos bloques no cuentan.</div>
        )}
        {(runner?.log || []).map((entry, i) => <div key={i}>{when(entry.time)} · {runnerText(entry)}</div>)}
      </div>
    );
  }
  const full = count >= MAX_ARMED;
  return (
    <div className="kt-row">
      <select value={version} onChange={e => setVersion(e.target.value)} aria-label="Versión que se arma">
        {[...item.versions].reverse().map(v => <option key={v.v} value={v.v}>versión {v.v}</option>)}
      </select>
      <select value={mode} onChange={e => setMode(e.target.value)} aria-label="Qué hace con su señal">
        {Object.entries(RUN_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button type="button" className="btn-quick" disabled={full}
        title={full ? `Ya hay ${MAX_ARMED} estrategias armadas: desarma una primero` : 'La atiende en esta simulación, en su propia cuenta, aunque la pestaña Cocina esté cerrada'}
        onClick={() => onArm(item, item.versions.find(v => String(v.v) === version) || last, mode)}>Armar en esta simulación</button>
    </div>
  );
}
