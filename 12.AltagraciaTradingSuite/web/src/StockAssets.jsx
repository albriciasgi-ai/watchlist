import React, { useCallback, useEffect, useState } from 'react';
import { getJson, postJson } from './api.js';
import { dayLong, mbText } from './coinsView.js';

/**
 * «Activos › Acciones» (02/12/2026, docs/PLAN_ACCIONES_SUITE.md): una fila por acción del registro, con su grupo (el
 * núcleo, con su order flow completo, o las demás con sus velas), cómo se arma su lado del agresor, los días de historia,
 * lo que ocupa y lo que espera en la cola. La historia del núcleo se pide aquí (30 o 60 días de bolsa) y se detiene.
 * Pasar una acción al núcleo o sacarla cambia lo que baja el minuto a minuto: pide confirmación y una palabra en el
 * servidor. Un periodo largo de unas acciones (para el order flow del probador de App 1) se pide aquí también. Nada se envía a Alpaca ni al bot; nada de lo guardado se borra.
 */
const SIDE = { lee_ready: 'Lee-Ready (con su NBBO)', tick: 'regla del tick' };

export default function StockAssets({ active = true }) {
  const [data, setData] = useState(null);
  const [hist, setHist] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [filter, setFilter] = useState('nucleo');
  const [span, setSpan] = useState({ from: '2023-01-01', to: '2025-12-31' });

  const read = useCallback(async (force = false) => {
    try {
      const [a, h] = await Promise.all([getJson(`/api/stocks/assets${force ? '?force=true' : ''}`), getJson('/api/stocks/history')]);
      setData(a);
      setHist(h);
      setError(null);
    } catch (e) {
      setError(`Sin respuesta del servidor: ${e.message}`);
    }
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    read();
    const timer = setInterval(() => read(), 15000);
    return () => clearInterval(timer);
  }, [active, read]);

  const run = async (key, work) => {
    setBusy(key);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
      read(true);
    }
  };

  const rows = data?.rows || [];
  const nucleo = rows.filter(r => r.group === 'nucleo');
  const shown = filter === 'all' ? rows : rows.filter(r => r.group === filter);
  const pending = hist?.pending || 0;

  const askHistory = (days) => {
    if (!window.confirm(`¿Bajar la historia de ${days} días de bolsa del núcleo (${nucleo.length} acciones)?\n\n`
      + 'Cada día trae todos los trades del SIP con sus quotes, con el lado del agresor por Lee-Ready. Los días que ya '
      + 'están no se repiten. Corre en segundo plano mientras la suite esté abierta: unos 35 días por hora.')) return;
    run('history', async () => {
      const d = await postJson('/api/stocks/history', { days });
      setNotice(d.added ? `${d.added.toLocaleString('en-US')} días nuevos en la cola.` : 'No faltaba ningún día: ya está todo pedido o bajado.');
    });
  };

  const stopHistory = () => {
    if (!window.confirm('¿Detener la historia que falta?\n\nTermina el día que está bajando. Lo bajado queda, y el repaso de cada noche sigue.')) return;
    run('stop', async () => {
      const d = await postJson('/api/stocks/history/stop', {});
      setNotice(`${d.cancelled} días salieron de la cola.`);
    });
  };

  // El periodo largo para el probador de App 1 (02/12): el usuario eligió AAPL, NVDA y GOOGL de 2023 a 2025
  const perDay = (row) => (row.days ? row.mb.official / row.days : 0);
  const askRange = (symbols) => {
    const years = Math.max(0, (Date.parse(span.to) - Date.parse(span.from)) / (365.25 * 86400000));
    const days = Math.round(years * 252);
    const picked = rows.filter(r => symbols.includes(r.symbol));
    const mb = picked.reduce((a, r) => a + perDay(r), 0);
    const jobs = days * symbols.length;
    const lines = [`¿Bajar los días completos de ${symbols.join(', ')} del ${span.from} al ${span.to}?`, '',
      `Son unos ${days.toLocaleString('en-US')} días de bolsa por acción (${jobs.toLocaleString('en-US')} en total), con todos los trades y quotes del SIP y el lado del agresor por Lee-Ready. Los que ya están no se repiten.`,
      mb ? `Con lo que ocupan hoy sus días, del orden de ${(mb * days / 1024).toFixed(1)} GB en el disco.` : 'Sin días bajados todavía para medir lo que ocupan.',
      `Corre en segundo plano mientras la suite esté abierta, después de lo más reciente: unos 30 días por hora con acciones así (${Math.round(jobs / 30)} horas).`,
      'Sirve para el order flow de esas acciones en el probador de App 1: sus fases salen de los días bajados.'];
    if (!window.confirm(lines.join('\n'))) return;
    run('range', async () => {
      const d = await postJson('/api/stocks/history/range', { symbols, from: span.from, to: span.to, confirm: 'BAJAR_HISTORIA' });
      setNotice(`${(d.added || 0).toLocaleString('en-US')} días nuevos en la cola${d.calendar ? '' : ' (sin el calendario de Alpaca de esos años: se toman los días hábiles)'}.`);
    });
  };
  const stopRange = (symbol) => {
    if (!window.confirm(`¿Detener lo que falta del periodo${symbol ? ` de ${symbol}` : ''}?\n\nLo bajado queda.`)) return;
    run('stoprange', async () => {
      const d = await postJson('/api/stocks/history/range/stop', symbol ? { symbol } : {});
      setNotice(`${d.cancelled} días salieron de la cola.`);
    });
  };
  const rangePending = rows.reduce((a, r) => a + (r.range?.pending || 0) + (r.range?.running || 0), 0);

  const move = (row) => {
    const toNucleo = row.group !== 'nucleo';
    const text = toNucleo
      ? `¿Pasar ${row.symbol} al núcleo?\n\nEl minuto a minuto bajará también todos sus trades y quotes del día (Lee-Ready), y la historia la incluirá. En las acciones grandes ocupa de unos 2 a 15 MB por día de bolsa.`
      : `¿Sacar ${row.symbol} del núcleo?\n\nDeja de bajar sus trades y quotes: queda con sus velas de 1 minuto. Lo ya bajado no se borra.`;
    if (!window.confirm(text)) return;
    run(row.symbol, async () => {
      await postJson(`/api/stocks/assets/${row.symbol}`, { group: toNucleo ? 'nucleo' : 'velas', confirm: 'CAMBIAR_NUCLEO' });
      setNotice(toNucleo ? `${row.symbol} pasó al núcleo.` : `${row.symbol} salió del núcleo.`);
    });
  };

  return (
    <>
      {error && <div className="bot-warning">{error}</div>}
      {notice && <div className="bot-empty">{notice}</div>}
      {!data && !error && <div className="bot-empty">Leyendo las acciones…</div>}

      {data && (
        <div className="bot-cards">
          <div className="bot-card">
            <div className="label">En el registro</div>
            <div className="value">{rows.length} acciones</div>
          </div>
          <div className="bot-card" title="Con su order flow completo: todos los trades y quotes, con Lee-Ready">
            <div className="label">Núcleo</div>
            <div className="value">{nucleo.length}</div>
          </div>
          <div className="bot-card" title="Lo que ocupan en OrderFlowData/alpaca: días oficiales, el día en curso y las velas">
            <div className="label">En el disco</div>
            <div className="value">{mbText(data.total_mb)}</div>
          </div>
          <div className="bot-card" title={(hist?.now || []).join('\n')}>
            <div className="label">Historia del núcleo</div>
            <div className="value">{pending ? `${pending.toLocaleString('en-US')} días en cola` : 'sin descargas'}</div>
          </div>
        </div>
      )}

      {data && (
        <div className="bot-section">
          <h3>Historia del núcleo</h3>
          <div className="suite-add-coin">
            <button type="button" className="suite-btn" disabled={!!busy} onClick={() => askHistory(30)}>Bajar 30 días…</button>
            <button type="button" className="suite-btn" disabled={!!busy} onClick={() => askHistory(60)}>Bajar 60 días…</button>
            {pending > 0 && <button type="button" className="suite-btn" disabled={!!busy} onClick={stopHistory}>Detener</button>}
            {hist?.now?.length > 0 && <span className="wl-muted">bajando: {hist.now.join(', ')}</span>}
            {hist?.calls_last_min !== undefined && <span className="wl-muted">· {hist.calls_last_min} pedidos en el último minuto (tope {hist.cap})</span>}
          </div>
          {hist?.errors?.length > 0 && <div className="bot-warning">Último error: {hist.errors[hist.errors.length - 1].job}: {hist.errors[hist.errors.length - 1].msg}</div>}
          <div className="bot-empty">
            Los días de bolsa se cuentan hacia atrás desde ayer. Bajar 60 días con el núcleo de 20 toma unas 17 horas. Un día
            ocupa lo que dice cada fila (en el disco ÷ días): de unos 2 a 15 MB en las acciones grandes.
          </div>
        </div>
      )}

      {data && (
        <div className="bot-section">
          <h3>Historia para el probador de App 1</h3>
          <div className="suite-add-coin">
            <span className="wl-muted">del</span>
            <input className="suite-input" style={{ width: 'auto' }} type="date" value={span.from} min="2016-01-01"
              onChange={(e) => setSpan(v => ({ ...v, from: e.target.value }))} aria-label="Desde" />
            <span className="wl-muted">al</span>
            <input className="suite-input" style={{ width: 'auto' }} type="date" value={span.to} min="2016-01-01"
              onChange={(e) => setSpan(v => ({ ...v, to: e.target.value }))} aria-label="Hasta" />
            <button type="button" className="suite-btn" disabled={!!busy || !span.from || !span.to}
              onClick={() => askRange(['AAPL', 'NVDA', 'GOOGL'].filter(x => rows.some(r => r.symbol === x)))}>Bajar AAPL, NVDA y GOOGL…</button>
            {rangePending > 0 && <button type="button" className="suite-btn" disabled={!!busy} onClick={() => stopRange(null)}>Detener el periodo</button>}
            {rangePending > 0 && <span className="wl-muted">{rangePending.toLocaleString('en-US')} días del periodo en cola</span>}
          </div>
          <div className="bot-empty">
            Una regla con order flow en una acción corre en el probador de App 1 sobre su almacén, solo en los días bajados, y
            sus fases salen de ellos (exploración hasta 2023, validación de 2024 a junio de 2025, final desde julio de 2025).
            Una regla de solo velas sigue con sus velas desde 2016. Otra acción se baja con «Periodo…» en su fila.
          </div>
        </div>
      )}

      {data && (
        <div className="bot-section">
          <h3>
            Acciones ({shown.length}){' '}
            <select className="suite-input" style={{ width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Qué acciones">
              <option value="nucleo">El núcleo</option>
              <option value="velas">Las demás (solo velas)</option>
              <option value="all">Todas</option>
            </select>
          </h3>
          <table className="bot-table">
            <thead>
              <tr>
                <th>Acción</th>
                <th title="El núcleo baja todos sus trades y quotes; las demás, sus velas de 1 minuto">Grupo</th>
                <th title="Cómo se sabe el lado del agresor de cada trade">Lado del agresor</th>
                <th title="Días oficiales armados (con su cinta, entre paréntesis)">Días de historia</th>
                <th>Desde</th>
                <th>Hasta</th>
                <th title="Días en curso grabados por el minuto a minuto o el vivo">En curso</th>
                <th title="Las velas de 15 minutos desde 2016 de App 1">Velas</th>
                <th title="Días oficiales · día en curso · velas">En el disco</th>
                <th title="Días de la historia o del repaso nocturno que esperan en la cola">En cola</th>
                <th title="Días de su almacén en cada fase del probador de App 1: exploración (hasta 2023) · validación (2024 a junio de 2025) · final (desde julio de 2025)">Probador (fases 1 · 2 · 3)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map(row => (
                <tr key={row.symbol}>
                  <td><b>{row.symbol}</b></td>
                  <td>{row.group === 'nucleo' ? 'núcleo' : 'solo velas'}</td>
                  <td>{SIDE[row.side_rule]}</td>
                  <td>{row.days}{row.with_tape !== row.days ? ` (${row.with_tape})` : ''}</td>
                  <td>{dayLong(row.first) || '—'}</td>
                  <td>{dayLong(row.last) || '—'}</td>
                  <td>{row.live_days || '—'}</td>
                  <td>{row.candles ? 'Sí' : '—'}</td>
                  <td title={`oficiales ${mbText(row.mb.official)} · en curso ${mbText(row.mb.live)} · velas ${mbText(row.mb.candles)}`}>{mbText(row.mb.total)}</td>
                  <td>{row.pending || '—'}</td>
                  <td title={row.range ? `periodo: ${row.range.done} hechos · ${row.range.pending + row.range.running} en cola${row.range.error ? ` · ${row.range.error} con error` : ''}` : undefined}>
                    {row.phases ? row.phases.join(' · ') : '—'}
                  </td>
                  <td>
                    <button type="button" className="suite-btn" disabled={!!busy || (row.group !== 'nucleo' && nucleo.length >= data.nucleo_max)}
                      onClick={() => move(row)}>{row.group === 'nucleo' ? 'Sacar del núcleo…' : 'Al núcleo…'}</button>
                    {' '}
                    {(row.range?.pending || 0) + (row.range?.running || 0) > 0
                      ? <button type="button" className="suite-btn" disabled={!!busy} onClick={() => stopRange(row.symbol)}>Detener periodo…</button>
                      : <button type="button" className="suite-btn" disabled={!!busy || !span.from || !span.to} title={`Bajar sus días del ${span.from} al ${span.to} para el probador`}
                          onClick={() => askRange([row.symbol])}>Periodo…</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="bot-empty">
            Las acciones se agregan a la suite desde el scanner de acciones de la Watchlist («Agregar a la suite»). Sacar una
            acción del núcleo o apagar algo no borra nada de lo guardado.
          </div>
        </div>
      )}
    </>
  );
}
