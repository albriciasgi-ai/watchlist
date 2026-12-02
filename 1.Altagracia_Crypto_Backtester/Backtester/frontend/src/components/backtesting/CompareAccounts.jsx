// «Comparar» (28/11/2026, etapa 4 de varias estrategias a la vez): las curvas de todas las cuentas en un solo gráfico y
// una tabla con lo de cada una. Todas parten del mismo saldo y viven las mismas velas: se comparan en igualdad.
// Sin CSS nuevo: la sección y la tabla del panel; el gráfico es un SVG con su estilo en la pieza
import React, { useEffect, useState } from 'react';
import { compareAccounts } from './accounts.js';

const W = 600;
const H = 220;
const PAD = 8;
const money = (value) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`;
const cell = { padding: '3px 6px', textAlign: 'right', whiteSpace: 'nowrap' };

/** Las curvas de P&L acumulado en un solo SVG: el eje es el tiempo de las salidas, sin fechas (la fecha oculta no se ve) */
function Curves({ rows }) {
  const points = rows.flatMap(row => row.curve);
  if (!points.length) return <div className="analysis-levels-hint">Todavía no hay trades cerrados.</div>;
  const times = points.map(([t]) => t);
  const values = [0, ...points.map(([, v]) => v)];
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const x = (t) => PAD + (t1 > t0 ? ((t - t0) / (t1 - t0)) * (W - 2 * PAD) : (W - 2 * PAD) / 2);
  const y = (v) => H - PAD - (high > low ? ((v - low) / (high - low)) * (H - 2 * PAD) : (H - 2 * PAD) / 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Curvas de P&L de cada cuenta">
      <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity="0.3" strokeDasharray="4 4" />
      {rows.filter(row => row.curve.length).map(row => {
        const path = [[t0, 0], ...row.curve].map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
        return <path key={row.id} d={path} fill="none" stroke={`rgb(${row.tone})`} strokeWidth="2" />;
      })}
    </svg>
  );
}

export default function CompareAccounts({ orderManager, accounts, signals }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(tick => tick + 1), 1500);
    return () => clearInterval(timer);
  }, []);
  const rows = compareAccounts(orderManager, accounts, signals?.() || {});

  return (
    <div className="control-section">
      <label>Comparar las cuentas</label>
      <Curves rows={rows} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '6px 0' }}>
        {rows.map(row => (
          <span key={row.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span aria-hidden="true" style={{ width: 12, height: 3, background: `rgb(${row.tone})`, display: 'inline-block' }} />{row.name}
          </span>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr>
              <th style={{ ...cell, textAlign: 'left' }}>Cuenta</th>
              <th style={cell}>Trades</th>
              <th style={cell}>Acierto</th>
              <th style={cell}>P&L</th>
              <th style={cell} title="Resultado de cada trade sobre lo que arriesgaba hasta su stop">R por trade</th>
              <th style={cell}>Caída mayor</th>
              <th style={cell} title="La mayor racha de trades perdedores seguidos">Peor racha</th>
              <th style={cell} title="Señales de la estrategia armada, y cuántas no abrieron por tener ya una posición en su cuenta">Señales</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                <td style={{ ...cell, textAlign: 'left' }}>{row.name}{row.open ? ' ●' : ''}</td>
                <td style={cell}>{row.trades}</td>
                <td style={cell}>{row.winRate === null ? '—' : `${Math.round(row.winRate)} %`}</td>
                <td style={cell}>{money(row.pnl)}</td>
                <td style={cell}>{row.avgR === null ? '—' : `${row.avgR >= 0 ? '+' : '−'}${Math.abs(row.avgR).toFixed(2)} R`}</td>
                <td style={cell}>{row.maxDrawdown ? `−${row.maxDrawdown.toFixed(2)}` : '0'}</td>
                <td style={cell}>{row.worstStreak}</td>
                <td style={cell} title={Number.isFinite(row.signals) ? `Sin abrir: ${row.busy || 0} con su posición ocupada, ${row.missed || 0} vistas tarde o con error y ${row.both || 0} velas con largo y corto a la vez` : undefined}>
                  {Number.isFinite(row.signals) ? `${row.signals}${(row.busy || 0) + (row.missed || 0) + (row.both || 0) ? ` (${(row.busy || 0) + (row.missed || 0) + (row.both || 0)} sin abrir)` : ''}` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="analysis-levels-hint">
        Todas parten del mismo saldo y viven las mismas velas. Las señales cuentan desde que se armó cada estrategia en esta simulación. Comparar a ojo no valida una estrategia: eso lo hace el backtesting global.
      </div>
    </div>
  );
}
