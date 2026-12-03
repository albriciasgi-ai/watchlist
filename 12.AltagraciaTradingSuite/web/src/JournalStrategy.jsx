// La pestaña «Estrategia» de la ficha del trade (02/12/2026, fase 1 de «medir todo en cada trade»). Un trade de la
// semiautomática muestra lo que decía su estrategia en la vela de la señal: cada capa con su valor, cada paso, cada
// bloque y la tira de sus últimas velas, con la versión exacta que estaba armada. Un trade del panel muestra lo que
// decía cada estrategia armada en esa moneda al decidir. Todo lo anotó el servidor en su momento.
// Sin CSS nuevo: las clases ux- y estilos en la pieza.
import React, { useEffect, useState } from 'react';
import { normalizeDoc, stepText, TONES } from '@app1/components/kitchen/kitchenDoc.js';
import { blockText } from '@app1/components/kitchen/kitchenCatalog.js';
import { getJson } from './api.js';
import { clockText } from './ux.js';
import { actionText, agoText, blockRows, docOf, layerRows, sideName, stepWords, trailRows, watchSummary } from './journalStrategy.js';

const CELL = 6;
const KIT = { TONES, normalizeDoc, stepText, blockText };

function Trail({ trail }) {
  const rows = trailRows(trail, KIT);
  if (!rows.length) return null;
  return (
    <div className="ux-col ux-gap-2" title="Sus últimas velas, capa por capa; la de la derecha es la vela leída">
      {rows.map(row => (
        <div key={row.label} className="ux-row ux-gap-4" style={{ minWidth: 0 }}>
          <span className="ux-small ux-muted" style={{ width: 14, textAlign: 'right' }} title={row.title}>{row.label}</span>
          <span style={{ display: 'flex', gap: 1, flex: 1, minWidth: 0, maxWidth: row.cells.length * (CELL + 1) }}>
            {row.cells.map((v, i) => (
              <span key={i} style={{ flex: '1 1 0', minWidth: 1, height: CELL, borderRadius: 1,
                background: v ? `rgba(${row.tone}, ${v === 2 ? 0.9 : 0.35})` : 'transparent',
                outline: i === row.cells.length - 1 ? `1px solid rgba(${row.tone}, 0.9)` : 'none' }} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

function StateView({ state, doc, side, trail = true }) {
  const layers = layerRows(state, KIT);
  const blocks = blockRows(state, doc, side, KIT);
  return (
    <div className="ux-col ux-gap-8">
      <table className="ux-grid-table">
        <tbody>
          {layers.map(row => (
            <tr key={row.id}>
              <td style={{ borderLeft: `3px solid rgba(${row.tone}, 0.9)` }}><b>{row.label}</b></td>
              <td>{row.ok ? '✓' : '·'}</td>
              <td className="ux-small">
                {row.detail}
                {row.step !== undefined && doc ? <div className="ux-muted">{stepWords(doc, row.step, side, KIT)}</div> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {blocks.length > 0 && (
        <div className="ux-col ux-gap-2">
          <span className="ux-small ux-strong">Cada bloque</span>
          <table className="ux-grid-table">
            <tbody>
              {blocks.map(row => (
                <tr key={row.uid}>
                  <td className="ux-small ux-muted" style={{ borderLeft: `3px solid rgba(${row.tone}, 0.9)` }}>{row.where}</td>
                  <td className="ux-small">{row.text}</td>
                  <td className={`ux-small ${row.ago === 0 ? 'ux-strong' : 'ux-muted'}`}>{row.known ? agoText(row.ago) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {trail && <Trail trail={state?.trail} />}
    </div>
  );
}

export default function JournalStrategy({ trade }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    let alive = true;
    setData(null);
    setOpen(null);
    getJson(`/api/journal/strategy/${encodeURIComponent(trade.trade_id)}`)
      .then(d => { if (alive) setData(d); })
      .catch(e => { if (alive) setData({ available: false, reason: e.message }); });
    return () => { alive = false; };
  }, [trade.trade_id]);
  if (!data) return <div className="ux-muted">Leyendo lo que decía la estrategia…</div>;
  if (!data.available) return <div className="ux-small ux-muted">{data.reason || 'Sin lectura de la estrategia.'}</div>;
  const side = sideName(trade.side);
  const found = data.signal;
  const sig = found?.signal;
  const reading = found?.reading;
  return (
    <div className="ux-col ux-gap-12">
      {found && (
        <div className="ux-col ux-gap-8">
          <div className="ux-small">
            <b>{sig ? `${sig.name} v${sig.v}` : 'Estrategia'}</b>{sig ? ` · ${sig.symbol} ${sig.tf}` : ''}
            {sig ? ` · señal de ${sig.side > 0 ? 'largo' : 'corto'} en la vela de las ${clockText(sig.t)}` : ''}
            {sig?.delay_ms ? ` · vista ${(sig.delay_ms / 1000).toFixed(1)} s tras el cierre` : ''}
          </div>
          <div className="ux-small ux-muted">{actionText(found.action)}</div>
          {reading ? (
            <>
              <div className="ux-small ux-muted">
                Lo que decía la estrategia al cierre de esa vela{reading.bars_after ? ` (leída ${reading.bars_after} vela${reading.bars_after === 1 ? '' : 's'} después)` : ''}
                {reading.atr ? ` · ATR ${Number(reading.atr).toPrecision(5)}` : ''}
                {reading.unavailable?.length ? ` · ${reading.unavailable.length} bloque(s) no contaban en vivo` : ''}
              </div>
              <StateView state={reading.state} doc={docOf(data.docs, sig?.strategy, sig?.v, KIT)} side={side} />
            </>
          ) : <div className="ux-small ux-muted">Esta señal no tiene la lectura de la estrategia: se anota desde el 02/12, y una señal de antes no la tiene.</div>}
        </div>
      )}
      {data.watching?.length > 0 && (
        <div className="ux-col ux-gap-6">
          <span className="ux-small ux-strong">Las estrategias armadas en esta moneda al decidir</span>
          {data.watching.map((item, i) => (
            <div key={`${item.arm}${i}`} className="ux-well ux-col ux-gap-4">
              <button type="button" className="ux-link ux-self-start" onClick={() => setOpen(open === i ? null : i)}>
                {item.name} v{item.v} · {item.tf} — {watchSummary(item)}{item.t ? ` (vela de las ${clockText(item.t)})` : ''}
                {item.same_side === false ? ` · solo opera ${item.state?.side > 0 ? 'largos' : 'cortos'}` : ''}
              </button>
              {open === i && item.state && (
                <StateView state={item.state} doc={docOf(data.docs, item.strategy, item.v, KIT)} side={item.state.side ? sideName(item.state.side) : side} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
