// El mapa de la Watchlist (29/11/2026, pedido del usuario: el mapa de calor con la línea de las tarjetas dentro de cada
// cuadro). Un cuadro por moneda: el color dice cuánto se movió en 24 h (la misma escala para todas, con los colores del
// estilo elegido) y la línea, cómo se movió. Un clic la abre en el gráfico de otra pestaña, siempre la misma (29/11,
// pedido del usuario), y el panel la muestra arriba. Los datos salen de /api/watch/map (server/watch_map.py), cada 20 s
// mientras se ve; las cuentas, de watchMap.js.
// Acciones (30/11/2026, market="stocks"): de /api/stocks/map, en diferido; el color dice el cambio contra el cierre
// anterior y la línea, la sesión desde ese cierre (se ve el hueco de la apertura). Con la bolsa cerrada, la última sesión.
// El clic, igual que en cripto.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import useUiTheme from '@app1/components/useUiTheme.js';
import { THEME } from '@app1/components/uiTheme.js';
import { getJson } from './api.js';
import { clockText } from './ux.js';
import {
  changePct, changeText, commonRange, mapPalette, mapSummary, orderSymbols, priceShort, scaleOf, stockCoin, tileCurve, tileLayout, toneOf, usdShort,
} from './watchMap.js';

const REFRESH_MS = 20000;
const PENDING_MS = 4000;     // con monedas sin su línea todavía, se vuelve a pedir pronto
const GAP = 6;
const TILE_PAD_X = 8;
const TILE_CHROME = 12 + 17 + 14 + 4;   // relleno, cabecera, pie y separaciones: lo que queda es la línea

export default function WatchMap({ active, symbols, originOf, selected, onOpen, order = 'cambio', lineMode = 'propia', onData,
  market = 'crypto' }) {
  const stocks = market === 'stocks';
  const revision = useUiTheme();
  const [data, setData] = useState({ coins: {}, at: null, error: null, loading: true });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const gridRef = useRef(null);
  const key = symbols.join(',');

  // Los datos, mientras se ve el mapa: precio, cambio, volumen, funding, interés abierto y la línea de 24 h
  useEffect(() => {
    if (!active || !symbols.length) return undefined;
    let alive = true;
    let timer = null;
    const read = async () => {
      try {
        let d;
        if (stocks) {
          // extra: las del scanner que no están en el registro (fase 4); el servidor ignora las que sí están
          const r = await getJson(`/api/stocks/map?extra=${encodeURIComponent(key)}`);
          d = { at: r.clock, coins: Object.fromEntries((r.rows || []).map(row => [row.symbol, stockCoin(row)])) };
        } else {
          d = await getJson(`/api/watch/map?symbols=${encodeURIComponent(key)}`);
        }
        if (!alive) return;
        setData(prev => ({ coins: { ...prev.coins, ...(d.coins || {}) }, at: d.at, source: d.source, error: null, loading: false }));
        const pending = Object.values(d.coins || {}).some(c => c.pending);
        timer = setTimeout(read, pending ? PENDING_MS : REFRESH_MS);
      } catch (e) {
        if (!alive) return;
        setData(prev => ({ ...prev, error: e.message, loading: false }));
        timer = setTimeout(read, REFRESH_MS);
      }
    };
    const start = setTimeout(read, 120);
    return () => { alive = false; clearTimeout(start); clearTimeout(timer); };
  }, [active, key, stocks]);
  useEffect(() => { onData?.(data.coins); }, [data.coins, onData]);

  // El tamaño del espacio del mapa: de ahí salen las columnas y el tamaño de los cuadros
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setSize(s => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: Math.floor(r.width), h: Math.floor(r.height) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const palette = useMemo(() => mapPalette({
    up: THEME.up, down: THEME.down, card: (THEME.dark ? THEME.surface : THEME.chartBg) || '#FFFFFF', text: THEME.text, dark: !!THEME.dark,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [revision]);
  const list = useMemo(() => orderSymbols(symbols, data.coins, order), [symbols, data.coins, order]);
  const layout = tileLayout(list.length, size.w, size.h, { gap: GAP });
  const lineW = Math.max(0, layout.tileW - 2 * TILE_PAD_X);
  const lineH = Math.max(0, layout.tileH - TILE_CHROME);
  const range = useMemo(() => (lineMode === 'comun' ? commonRange(list.map(s => data.coins[s])) : null), [lineMode, list, data.coins]);
  const summary = mapSummary(list.map(s => data.coins[s]));
  const scale = scaleOf(palette);

  return (
    <section className="wl2-map ux-card" aria-label="Mapa de calor de la Watchlist">
      <div className="wl2-map-head">
        <b className="ux-h2">{stocks ? 'Cambio contra el cierre anterior' : 'Cambio en 24 h'}</b>
        <span className="ux-muted">· {list.length} {stocks ? 'acciones' : 'monedas'}{summary.n ? ` · ${summary.up} suben y ${summary.down} bajan` : ''}</span>
        <span className="ux-grow" />
        <span className="ux-small ux-muted">el color dice cuánto se movió; la línea, cómo</span>
        {data.at && <span className="ux-small ux-faint">· {stocks ? `en diferido, a las ${clockText(data.at)}` : `Bybit ${clockText(data.at)}`}</span>}
      </div>
      <div className="wl2-map-grid" ref={gridRef}>
        {list.length === 0 ? (
          <div className="wl2-empty"><b>{stocks ? 'Sin acciones' : 'Sin monedas'}</b><span className="ux-small ux-muted">{stocks ? 'El registro de acciones del servidor está vacío.' : 'Elige cuáles se ven en «Monedas», arriba.'}</span></div>
        ) : data.error && !Object.keys(data.coins).length ? (
          <div className="wl2-empty"><b>Sin respuesta del servidor</b><span className="ux-small ux-muted">{data.error}</span></div>
        ) : layout.tileW > 0 && (
          <div className="wl2-tiles" style={{ gridTemplateColumns: `repeat(${layout.cols}, ${layout.tileW}px)`, gridAutoRows: `${layout.tileH}px`, gap: GAP }}>
            {list.map(sym => {
              const coin = data.coins[sym] || null;
              const pct = changePct(coin);
              const tone = toneOf(pct, palette);
              const curve = coin && lineW > 8 && lineH > 8 ? tileCurve(coin, lineW, lineH, range) : null;
              const mine = originOf(sym) === 'mias';
              const name = sym.replace(/USDT$/, '');
              return (
                <button key={sym} type="button" className={`wl2-tile ${selected === sym ? 'on' : ''}`}
                        style={{ background: tone.bg, color: tone.fg }}
                        onClick={() => onOpen(sym)}
                        title={stocks
                          ? `${name} · ${priceShort(coin?.price)} · ${changeText(pct)} contra el cierre anterior${coin?.gap != null ? ` · hueco de apertura ${changeText(coin.gap)}` : ''} · vol ${usdShort(coin?.turnover24h)}${coin?.day && !coin?.live ? ` · sesión del ${coin.day}` : ''}
${mine ? 'Núcleo (con order flow)' : 'Solo velas'} · un clic la abre en otra pestaña y la muestra al lado`
                          : `${name} · ${priceShort(coin?.price)} · ${changeText(pct)} en 24 h · vol ${usdShort(coin?.turnover24h)}
${mine ? 'Mis monedas' : 'Del scanner'} · un clic la abre en otra pestaña y la muestra al lado`}>
                  <span className="wl2-tile-head">
                    <span className="wl2-odot" style={{ background: mine ? 'var(--ux-accent)' : 'var(--ux-zone)' }} />
                    <b className="ux-ellipsis">{name}</b>
                    <span className="ux-grow" />
                    <b className="wl2-tile-chg">{changeText(pct)}</b>
                  </span>
                  {curve ? (
                    <svg width={lineW} height={lineH} viewBox={`0 0 ${lineW} ${lineH}`} aria-hidden="true">
                      <rect x="0" y={curve.bandY} width={lineW} height={curve.bandH} fill="currentColor" fillOpacity="0.06" />
                      <path d={`M0 ${curve.zeroY}H${lineW}`} stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="2 3" fill="none" />
                      <polyline points={curve.line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
                      <circle cx={curve.lastX} cy={curve.lastY} r="2.2" fill="currentColor" />
                    </svg>
                  ) : (
                    <span className="wl2-tile-wait" style={{ height: lineH }}>{coin?.error ? 'sin sus velas' : 'leyendo…'}</span>
                  )}
                  <span className="wl2-tile-foot"><span>{priceShort(coin?.price)}</span><span className="ux-grow" /><span>vol {usdShort(coin?.turnover24h)}</span></span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="wl2-legend">
        <div className="wl2-scale" aria-label={stocks ? 'Escala del cambio contra el cierre anterior' : 'Escala del cambio de 24 h'}>
          <div className="wl2-scale-bar">{scale.map((c, i) => <span key={i} style={{ background: c }} />)}</div>
          <div className="wl2-scale-ticks">
            <span style={{ left: '8.33%' }}>−10%</span><span style={{ left: '25%' }}>−3%</span><span style={{ left: '50%' }}>0</span>
            <span style={{ left: '75%' }}>+3%</span><span style={{ left: '91.67%' }}>+10%</span>
          </div>
        </div>
        <span className="ux-legend"><span className="wl2-odot" style={{ background: 'var(--ux-accent)' }} />{stocks ? 'Núcleo (con order flow)' : 'Mis monedas'}</span>
        <span className="ux-legend"><span className="wl2-odot" style={{ background: 'var(--ux-zone)' }} />{stocks ? 'Solo velas' : 'Del scanner'}</span>
        <span className="ux-legend">
          <svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true">
            <rect x="0" y="4" width="34" height="8" fill="var(--ux-text)" fillOpacity="0.06" />
            <path d="M0 8H34" stroke="var(--ux-text)" strokeOpacity="0.35" strokeDasharray="2 3" />
            <polyline points="1,9 7,7 12,11 18,6 24,3 30,5 33,2" fill="none" stroke="var(--ux-text)" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          {lineMode === 'comun' ? 'misma escala para todas' : 'escala de cada una'} · franja: ±1% · raya: {stocks ? 'el cierre anterior' : 'hace 24 h'}
        </span>
        <span className="ux-grow" />
        <span className="ux-small ux-muted">Clic: su gráfico en otra pestaña, y al lado su detalle</span>
      </div>
    </section>
  );
}
