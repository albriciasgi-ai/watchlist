/**
 * La cocina de estrategias en la suite (28/11/2026): la misma pestaña de App 1 (KitchenPanel, importada sin copiarla),
 * en vivo. Lee las velas cerradas del gráfico a la vista, pinta las mismas filas bajo las velas y guarda las
 * estrategias en el disco. Aquí no se avisa ni se abren órdenes: la señal la da el servidor (kitchen_watch.py) sobre la
 * versión guardada que se arme, por moneda o por lista.
 */
import React, { useCallback, useEffect, useState } from 'react';
import KitchenPanel from '@app1/components/kitchen/KitchenPanel.jsx';
import { getJson, postJson } from './api.js';
import CoinPicker from './CoinPicker.jsx';
import { isStock } from './stockStream.js';
import { LIVE_TFS, armedOf, armedText, closedCandles } from './central.js';

const FOOT = 'En vivo: la cocina pinta dónde se cumple el borrador con las velas ya cerradas. La señal la da el servidor con la versión guardada que armes, al cierre de cada vela, y queda en «Semáforos». El VWAP, el interés abierto, el CVD, el delta y el Swing los calcula el servidor, con los ajustes que tenga el gráfico al armar. Ninguna estrategia ha pasado todavía las tres fases del backtesting global.';

export default function KitchenLive({ symbol, timeframe, getChart, picked, onBands, shapes, onOpenLights, strategy = null, onDropStrategy = null, onLevelsKey = null }) {
  // El gráfico de una estrategia guardada (28/11): su versión en un borrador propio; el de siempre de la moneda no se toca
  const scope = strategy && !strategy.missing ? `${strategy.id}v${strategy.v}` : '';
  const [now, setNow] = useState(() => Date.now());
  const [armed, setArmed] = useState([]);
  const [forms, setForms] = useState({});      // Por estrategia guardada: versión, marco y monedas con que se arma
  const [note, setNote] = useState(null);

  // La hora: solo importa cuando cierra una vela, pero la pestaña la mira para saber cuál es la última cerrada
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(timer);
  }, []);

  const readArmed = useCallback(() => getJson('/api/central/armed').then(d => setArmed(d.armed || [])).catch(() => {}), []);
  useEffect(() => {
    readArmed();
    const timer = setInterval(readArmed, 15000);
    return () => clearInterval(timer);
  }, [readArmed]);

  const getCandles = useCallback(() => closedCandles(getChart()?.getCandles?.() || [], timeframe), [getChart, timeframe]);
  const getShapes = useCallback(() => getChart()?.getDrawings?.() || [], [getChart]);
  const getProfiles = useCallback(() => getChart()?.getIndicatorManager?.()?.getFixedRangeLevels?.() || [], [getChart]);
  const getPage = useCallback((candles, known) => getChart()?.getIndicatorManager?.()?.getKitchenSeries?.(candles, known) || null, [getChart]);
  const lastPrice = (() => { const list = getChart()?.getCandles?.() || []; return list.length ? list[list.length - 1].close : null; })();

  const formOf = (item) => {
    const last = item.versions[item.versions.length - 1];
    return { v: last.v, tf: LIVE_TFS.includes(item.tf) ? item.tf : '15m', scope: 'one', coins: [symbol], ...(forms[item.id] || {}) };
  };
  const setForm = (item, patch) => setForms(current => ({ ...current, [item.id]: { ...formOf(item), ...patch } }));

  // Una acción (01/12/2026, fase 5): se arma en ella, en diferido; «todas» y la lista son las monedas de la suite
  const stock = isStock(symbol);
  const arm = async (item) => {
    const form = stock ? { ...formOf(item), scope: 'one' } : formOf(item);
    let symbols = [symbol];
    if (form.scope === 'all') symbols = 'all';
    if (form.scope === 'list') {
      if (!form.coins?.length) { setNote('Elige al menos una moneda para armar.'); return; }
      symbols = form.coins;
    }
    try {
      // Con los ajustes del gráfico de ahora: el servidor arma con ellos el VWAP, el interés abierto y el CVD
      const live = getChart()?.getIndicatorManager?.()?.getKitchenLiveSettings?.() || {};
      const out = await postJson('/api/central/arm', { strategy: item.id, v: Number(form.v), tf: form.tf, symbols, page: live.page || {}, settings: live.session || {} });
      setNote(`Armada «${item.name}»: ${armedText(out.armed)}. Cuenta desde la próxima vela que cierre.`);
      readArmed();
    } catch (problem) {
      setNote(`No se pudo armar: ${problem.message}`);
    }
  };
  const disarm = async (entry) => {
    try {
      await postJson('/api/central/disarm', { id: entry.id });
      setNote(`Desarmada: ${armedText(entry)}.`);
      readArmed();
    } catch (problem) {
      setNote(`No se pudo desarmar: ${problem.message}`);
    }
  };

  const savedExtra = (item) => {
    const form = formOf(item);
    const mine = armedOf(armed, item.id);
    return (
      <div>
        <div className="kt-row small">
          <span className="kt-label">En vivo</span>
          <select value={form.v} onChange={e => setForm(item, { v: Number(e.target.value) })} aria-label="Versión que se arma">
            {[...item.versions].reverse().map(version => <option key={version.v} value={version.v}>versión {version.v}</option>)}
          </select>
          <select value={form.tf} onChange={e => setForm(item, { tf: e.target.value })} aria-label="Marco en que se vigila">
            {LIVE_TFS.map(tf => <option key={tf} value={tf}>{tf}</option>)}
          </select>
          {stock ? <span className="kt-label" title="En diferido, 17.5 minutos atrás. Para otra acción, ármala desde su gráfico">solo {symbol} · diferido</span> : (
            <select value={form.scope} onChange={e => setForm(item, { scope: e.target.value })} aria-label="Monedas en que se vigila">
              <option value="one">solo {symbol}</option>
              <option value="all">todas las de la suite</option>
              <option value="list">elegir monedas…</option>
            </select>
          )}
          <button type="button" className="btn-quick kt-main" onClick={() => arm(item)}
            title="El servidor evalúa esa versión al cierre de cada vela y anota sus señales. No envía órdenes">Armar</button>
        </div>
        {!stock && form.scope === 'list' && <CoinPicker value={form.coins} onChange={coins => setForm(item, { coins })} />}
        {mine.map(entry => (
          <div key={entry.id} className="kt-row small">
            <span className="kt-count">● Armada: {armedText(entry)}</span>
            <button type="button" className="btn-quick" onClick={() => disarm(entry)}>Desarmar</button>
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      {(note || armed.length > 0) && (
        <div className="price-hint" style={{ margin: '6px 10px' }}>
          {note || `${armed.length === 1 ? '1 estrategia armada' : `${armed.length} estrategias armadas`} en el servidor.`}
          {onOpenLights && <>{' '}<button type="button" className="suite-btn" onClick={onOpenLights}>Ver semáforos</button></>}
        </div>
      )}
      {strategy && (
        <div className="price-hint" style={{ margin: '6px 10px' }}>
          {strategy.missing
            ? 'La estrategia con que se abrió este gráfico ya no está guardada: se muestra el borrador de la moneda.'
            : `Gráfico de «${strategy.name}», versión ${strategy.v}: la cocina muestra esa versión, en un borrador propio de esta pestaña, y el gráfico tiene encendidos los indicadores que usa.`}
          {onDropStrategy && <>{' '}<button type="button" className="suite-btn" onClick={onDropStrategy} title="Vuelve al borrador de siempre de la moneda. Los indicadores quedan como están">Soltar</button></>}
        </div>
      )}
      <KitchenPanel
        key={`${symbol}|${scope}`}
        scope={scope}
        preset={scope ? strategy : null}
        symbol={symbol}
        timeframe={timeframe}
        getCandles={getCandles}
        currentTime={now}
        isPlaying={false}
        picked={picked}
        onBands={onBands}
        shapes={shapes}
        getShapes={getShapes}
        getProfiles={getProfiles}
        getPage={getPage}
        currentPrice={lastPrice}
        speed={0}
        live
        onSaved={readArmed}
        savedExtra={savedExtra}
        footNote={FOOT}
        onLevelsKey={onLevelsKey}
      />
    </>
  );
}
