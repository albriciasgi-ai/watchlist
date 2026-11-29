// Barra de cuentas de la simulación manual (28/11/2026, etapa 1): «Manual» y una por estrategia de la cocina, con sus
// trades, su P&L y su acierto. La elegida decide lo que muestran métricas, historial y dashboard. Con solo «Manual» no
// se muestra: la app se ve como antes. Sin CSS nuevo: la sección y los botones de siempre
import React, { useEffect, useState } from 'react';
import { accountSummary, listAccounts } from './accounts.js';

const money = (value) => `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`;

export default function AccountsBar({ orderManager, selected, onSelect, extra = null }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(tick => tick + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const accounts = listAccounts(orderManager?.orders || [], extra);
  // Una cuenta elegida que ya no existe (otra sesión) vuelve a «Manual»
  useEffect(() => {
    if (!accounts.some(account => account.id === selected)) onSelect(accounts[0].id);
  });
  if (accounts.length < 2) return null;

  return (
    <div className="control-section">
      <label>Cuenta</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {accounts.map(account => {
          const summary = accountSummary(orderManager, account.id);
          const on = account.id === selected;
          return (
            <button
              key={account.id}
              type="button"
              className="btn-quick"
              onClick={() => onSelect(account.id)}
              aria-pressed={on}
              title={`${account.name}: ${summary.trades} trades cerrados${summary.open ? `, ${summary.open} abiertos o esperando` : ''}. Métricas, historial y dashboard muestran solo esta cuenta`}
              style={on ? { fontWeight: 700, outline: '2px solid currentColor', outlineOffset: -2 } : undefined}
            >
              {account.name} · {summary.trades} {summary.trades === 1 ? 'trade' : 'trades'}
              {summary.trades > 0 && ` · ${money(summary.pnl)} · ${Math.round(summary.winRate)} %`}
              {summary.open > 0 && ' · ●'}
            </button>
          );
        })}
      </div>
    </div>
  );
}
