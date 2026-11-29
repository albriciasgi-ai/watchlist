/**
 * Elegir las monedas en que se vigila una estrategia armada (28/11/2026, pedido del usuario): las de la suite (las de la
 * Watchlist) y las que el scanner tiene ahora en sus listas, con una casilla cada una. Solo elige: armar lo hace quien
 * lo usa. Las del scanner que no están en la suite no se graban, así que sus bloques de order flow no cuentan.
 */
import React, { useEffect, useState } from 'react';
import { getJson } from './api.js';
import { coinGroups, toggleCoin } from './central.js';

const SCANNER_LISTS = [['enjuego', 'En juego'], ['tendencia', 'Tendencia con fuerza'], ['rapidos', 'Rápidos']];
export const MAX_COINS = 60;   // El tope del servidor (kitchen_watch.MAX_SYMBOLS)

export default function CoinPicker({ value, onChange }) {
  const [suite, setSuite] = useState([]);
  const [lists, setLists] = useState({});
  const [note, setNote] = useState(null);

  useEffect(() => {
    let alive = true;
    getJson('/api/suite/symbols').then(d => { if (alive) setSuite(d.symbols || []); }).catch(() => { if (alive) setNote('No se pudieron leer las monedas de la suite.'); });
    Promise.all(SCANNER_LISTS.map(([id]) => getJson(`/api/scanner/list?lista=${id}&limit=50`).then(d => [id, (d.rows || []).map(row => row.symbol)]).catch(() => [id, null])))
      .then(found => { if (alive) setLists(Object.fromEntries(found)); });
    return () => { alive = false; };
  }, []);

  const chosen = Array.isArray(value) ? value : [];
  const groups = coinGroups(suite, SCANNER_LISTS.map(([id, name]) => ({ id, name, symbols: lists[id] })), chosen);
  const full = chosen.length >= MAX_COINS;
  return (
    <div style={{ marginTop: 6, textAlign: 'left' }}>
      {groups.map(group => (
        <div key={group.id} style={{ marginBottom: 6 }}>
          <b>{group.name}</b>{' '}
          {group.symbols.length > 0 && (
            <>
              <button type="button" className="suite-btn" onClick={() => onChange([...new Set([...chosen, ...group.symbols])].slice(0, MAX_COINS))}>Todas</button>{' '}
              <button type="button" className="suite-btn" onClick={() => onChange(chosen.filter(symbol => !group.symbols.includes(symbol)))}>Ninguna</button>
            </>
          )}
          {group.note && <span style={{ opacity: 0.75 }}> · {group.note}</span>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', marginTop: 3 }}>
            {group.symbols.map(symbol => (
              <label key={symbol} style={{ whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={chosen.includes(symbol)} disabled={full && !chosen.includes(symbol)}
                  onChange={() => onChange(toggleCoin(chosen, symbol, MAX_COINS))} /> {symbol.replace(/USDT$/, '')}
              </label>
            ))}
          </div>
        </div>
      ))}
      <div style={{ opacity: 0.75 }}>
        {chosen.length === 1 ? '1 moneda elegida' : `${chosen.length} monedas elegidas`}{full ? ` (el tope es ${MAX_COINS})` : ''}.
        {note ? ` ${note}` : ''}
      </div>
    </div>
  );
}
