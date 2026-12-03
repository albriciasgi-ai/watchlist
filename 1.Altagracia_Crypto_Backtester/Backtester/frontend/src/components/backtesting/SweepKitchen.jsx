import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../config.js';
import { THEME, isNewTheme } from '../uiTheme.js';
import { TF_LABEL } from './ruleTester.js';

/**
 * El barrido con la cocina (03/12/2026, pedido del usuario: «2 formatos del barrido, el actual y el que usa la cocina [...]
 * las estrategias que ya se han desarrollado [...] o estrategias nuevas desde 0 [...] agrupar las opciones por familias»).
 * Todo corre en el backend (sweep_kitchen.py): aquí se arma la base y se elige qué barrer, y se lee el resultado.
 */

export const KITCHEN_DEFAULT = {
  source: 'saved', id: '', v: 0, mode: 'add', places: ['ctx', 'last'], dirs: ['favor'], scales: [1],
  groups: ['williams', 'smc', 'vpa', 'velas', 'estructura', 'lineas'], skip: [],
  tf: 240, name: '', doc: { side: 'both', ctx: [], zone: { kinds: [], rel: 'near', atr: 0.5, when: 'first' } }
};
const PLACES = [['ctx', 'en el contexto', 'Como filtro: la estrategia solo da su señal si el bloque se cumple (un evento, en las 5 velas anteriores)'],
  ['last', 'dentro del último paso', 'Un bloque más del último paso del gatillo, que se tiene que juntar con los suyos en su plazo'],
  ['new', 'como paso nuevo al final', 'Un paso más, hasta 10 velas después del último']];
const SCALES = [1, 0.5, 1.5, 2];
const SIDES = [['both', 'largos y cortos'], ['long', 'solo largos'], ['short', 'solo cortos']];
const RELS = [['near', 'cerca'], ['in', 'la toca'], ['out', 'sale de ella']];
const KITCHEN_TFS = [5, 15, 30, 60, 240, 1440];
const TF_BY_NAME = { '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1D': 1440 };

const api = async (path, body) => {
  const response = await fetch(`${API_BASE_URL}${path}`, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`El backend respondió ${response.status}`);
  return response.json();
};
const tone = (value) => {
  if (!value) return undefined;
  if (value > 0) return isNewTheme() ? THEME.upText : '#0a7d5a';
  return isNewTheme() ? THEME.downText : '#c62828';
};
const signed = (value, digits = 1) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${Number(value).toFixed(digits)}`);
const Val = ({ value, digits }) => <span style={{ color: tone(value) }}>{signed(value, digits)}</span>;
const toggled = (list, value) => (list.includes(value) ? list.filter(x => x !== value) : [...list, value]);
const firstOf = (part, x) => part?.first?.[x] ?? part?.first?.[String(x)] ?? part?.first?.[`${x}.0`];

/** Lo que se envía al backend: solo lo de la fuente elegida */
export const kitchenSent = (k) => {
  const common = { mode: k.mode, places: k.places, dirs: k.dirs, scales: k.scales, groups: k.groups, skip: k.skip };
  return k.source === 'new'
    ? { source: 'new', tf: k.tf, name: k.name, doc: k.doc, ...common }
    : { source: 'saved', id: k.id, v: k.v, ...common };
};
export const kitchenReady = (k) => (k.source === 'new' ? true : !!(k.id && k.v));

export function KitchenSetup({ value, onChange, preview }) {
  const k = { ...KITCHEN_DEFAULT, ...value, doc: { ...KITCHEN_DEFAULT.doc, ...value?.doc, zone: { ...KITCHEN_DEFAULT.doc.zone, ...value?.doc?.zone } } };
  const set = (change) => onChange({ ...k, ...change });
  const setDoc = (change) => set({ doc: { ...k.doc, ...change } });
  const setZone = (change) => setDoc({ zone: { ...k.doc.zone, ...change } });
  const [strategies, setStrategies] = useState(null);
  const [adding, setAdding] = useState('');
  useEffect(() => {
    api('/api/kitchen/strategies').then(r => r.success && setStrategies((r.list || []).filter(x => TF_BY_NAME[x.tf]))).catch(() => setStrategies([]));
  }, []);
  const item = (strategies || []).find(x => x.id === k.id) || null;
  const families = preview?.families || [];
  const names = {};
  families.forEach(f => f.entries.forEach(e => { names[e.key] = e.name; }));
  const trigger = preview?.success ? preview.hasTrigger : k.source === 'saved';
  const mode = trigger ? k.mode : 'trigger';

  return (
    <>
      <div className="rt-row">
        <span title="Una estrategia guardada en la cocina (las de «Armar», también las T01 a T50 de las pruebas), o una nueva armada aquí con su contexto y su zona">Estrategia</span>
        <button type="button" className={`rt-btn${k.source === 'saved' ? ' on' : ''}`} onClick={() => set({ source: 'saved' })}>una guardada</button>
        <button type="button" className={`rt-btn${k.source === 'new' ? ' on' : ''}`} onClick={() => set({ source: 'new', mode: 'trigger' })}>nueva desde cero</button>
      </div>
      {k.source === 'saved' ? (
        <>
          <div className="rt-row">
            <select value={k.id} style={{ maxWidth: 300 }}
              onChange={(e) => { const found = (strategies || []).find(x => x.id === e.target.value); set({ id: e.target.value, v: found ? found.versions[found.versions.length - 1].v : 0 }); }}>
              <option value="">Elige una…</option>
              {(strategies || []).map(x => <option key={x.id} value={x.id}>{x.name} · {x.tf}</option>)}
            </select>
            {item && (
              <select value={k.v || ''} onChange={(e) => set({ v: Number(e.target.value) })}>
                {item.versions.map(v => <option key={v.v} value={v.v}>versión {v.v}</option>)}
              </select>
            )}
          </div>
          {strategies === null && <div className="rt-note">Leyendo las estrategias guardadas…</div>}
          {item && <div className="rt-note">Se barre en su marco ({item.tf}), en las monedas elegidas abajo (no solo en {item.symbol}).</div>}
        </>
      ) : (
        <>
          <div className="rt-row">
            <span>Nombre</span>
            <input type="text" value={k.name} placeholder="Estrategia nueva" maxLength={50} style={{ width: 200 }} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="rt-row">
            <span>Marco</span>
            {KITCHEN_TFS.map(tf => <button key={tf} type="button" className={`rt-btn${k.tf === tf ? ' on' : ''}`} onClick={() => set({ tf })}>{TF_LABEL[tf] || `${tf}m`}</button>)}
          </div>
          <div className="rt-row">
            <span>Lado</span>
            {SIDES.map(([id, text]) => <button key={id} type="button" className={`rt-btn${k.doc.side === id ? ' on' : ''}`} onClick={() => setDoc({ side: id })}>{text}</button>)}
          </div>
          <div className="rt-row" style={{ alignItems: 'flex-start' }}>
            <span title="Lo que ya venía pasando: todos tienen que cumplirse (un evento, en las 5 velas anteriores)">Contexto</span>
            <div style={{ flex: 1 }}>
              {k.doc.ctx.length === 0 && <div className="rt-note">Sin contexto.</div>}
              {k.doc.ctx.map((c, i) => (
                <div key={i} className="rt-row" style={{ margin: '2px 0' }}>
                  <span style={{ flex: 1 }}>{names[c.key] || c.key}</span>
                  <button type="button" className={`rt-btn${c.dir !== 'contra' ? ' on' : ''}`}
                    onClick={() => setDoc({ ctx: k.doc.ctx.map((x, j) => (j === i ? { ...x, dir: x.dir === 'contra' ? 'favor' : 'contra' } : x)) })}>
                    {c.dir === 'contra' ? 'en contra' : 'a favor'}
                  </button>
                  <button type="button" className="rt-btn" onClick={() => setDoc({ ctx: k.doc.ctx.filter((_, j) => j !== i) })} title="Quitarlo">×</button>
                </div>
              ))}
              {k.doc.ctx.length < 8 && (
                <select value={adding} onChange={(e) => { if (e.target.value) setDoc({ ctx: [...k.doc.ctx, { key: e.target.value, dir: 'favor' }] }); setAdding(''); }}>
                  <option value="">+ sumar al contexto…</option>
                  {families.map(f => (
                    <optgroup key={f.id} label={f.name}>
                      {f.entries.map(e => <option key={e.key} value={e.key}>{e.name}{e.state ? '' : ' (evento)'}</option>)}
                    </optgroup>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div className="rt-row" style={{ flexWrap: 'wrap' }}>
            <span title="Todas las zonas de los tipos marcados, cada una con su sentido frente al trade (un soporte para un largo, una resistencia para un corto). Cualquiera sirve">Zona</span>
            {(preview?.zoneKinds || []).map(z => (
              <button key={z.id} type="button" className={`rt-chip${k.doc.zone.kinds.includes(z.id) ? ' on' : ''}`}
                onClick={() => setZone({ kinds: toggled(k.doc.zone.kinds, z.id) })}>{z.name}</button>
            ))}
          </div>
          {k.doc.zone.kinds.length > 0 && (
            <div className="rt-row">
              <span>El precio</span>
              <select value={k.doc.zone.rel} onChange={(e) => setZone({ rel: e.target.value })}>
                {RELS.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
              </select>
              {k.doc.zone.rel === 'near' && (
                <>
                  <span>a</span>
                  <input type="number" step="0.1" min={0.1} max={3} value={k.doc.zone.atr} style={{ width: 54 }} onChange={(e) => setZone({ atr: Number(e.target.value) })} />
                  <span>ATR o menos</span>
                </>
              )}
            </div>
          )}
        </>
      )}

      <div className="rt-row">
        <span title="Sumar a la estrategia: cada bloque se agrega a la estrategia tal como está, y se compara lo que deja contra lo que quita. Como gatillo: el contexto y la zona de la estrategia con cada bloque como único paso, comparado con el mismo bloque sin ellos">Barrer</span>
        <button type="button" className={`rt-btn${mode === 'add' ? ' on' : ''}`} disabled={!trigger} onClick={() => set({ mode: 'add' })}
          title={trigger ? '' : 'La estrategia no tiene gatillo: cada bloque se prueba como gatillo'}>sumando a la estrategia</button>
        <button type="button" className={`rt-btn${mode === 'trigger' ? ' on' : ''}`} onClick={() => set({ mode: 'trigger' })}>cada bloque como gatillo</button>
      </div>
      {mode === 'add' && (
        <div className="rt-row" style={{ flexWrap: 'wrap' }}>
          <span>Dónde</span>
          {PLACES.map(([id, text, title]) => (
            <label key={id} title={title}><input type="checkbox" checked={k.places.includes(id)} onChange={() => set({ places: toggled(k.places, id) })} />{text}</label>
          ))}
        </div>
      )}
      <div className="rt-row" style={{ flexWrap: 'wrap' }}>
        <span>Sentido</span>
        <label><input type="checkbox" checked={k.dirs.includes('favor')} onChange={() => set({ dirs: toggled(k.dirs, 'favor') })} />a favor</label>
        <label title="El bloque del lado contrario al trade: un elemento bajista para un largo"><input type="checkbox" checked={k.dirs.includes('contra')} onChange={() => set({ dirs: toggled(k.dirs, 'contra') })} />en contra</label>
        <span style={{ marginLeft: 8 }} title="Los números de cada bloque: los de fábrica, o multiplicados (dentro de su rango)">Parámetros</span>
        {SCALES.map(s => (
          <label key={s}><input type="checkbox" checked={k.scales.includes(s)} onChange={() => set({ scales: toggled(k.scales, s) })} />{s === 1 ? 'de fábrica' : `×${s}`}</label>
        ))}
      </div>
      <div className="rt-row" style={{ alignItems: 'flex-start' }}>
        <span title="Las familias de bloques que se barren. Ábrela para quitar algún bloque. El order flow solo en las monedas con almacén de trades">Familias</span>
        <div style={{ flex: 1 }}>
          {families.map(f => {
            const on = k.groups.includes(f.id);
            const off = f.entries.filter(e => k.skip.includes(e.key)).length;
            return (
              <details key={f.id} style={{ margin: '2px 0' }}>
                <summary>
                  <label onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" checked={on} onChange={() => set({ groups: toggled(k.groups, f.id) })} />
                    {f.name} ({f.entries.length - off}{off ? ` de ${f.entries.length}` : ''})
                  </label>
                </summary>
                <div className="rt-chips" style={{ margin: '4px 0 4px 18px' }}>
                  {f.entries.map(e => (
                    <button key={e.key} type="button" className={`rt-chip${on && !k.skip.includes(e.key) ? ' on' : ''}`} disabled={!on}
                      onClick={() => set({ skip: toggled(k.skip, e.key) })} title={e.state ? 'Estado: algo que dura' : 'Evento: pasa en una vela'}>{e.name}</button>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      </div>
      {preview && !preview.success && <div className="rt-warn">{preview.message}</div>}
      {preview?.success && preview.tests !== undefined && (
        <div className="rt-note">
          <b>{preview.tests}</b> pruebas en {TF_LABEL[preview.tf] || preview.tf} (el tope es {preview.maxTests}).
          {!preview.hasTrigger && !preview.hasFilter && ' Sin contexto ni zona, es el barrido de siempre en esas monedas: cada bloque solo.'}
        </div>
      )}
    </>
  );
}

export function KitchenResult({ data, onOpenKitchen, open, setOpen }) {
  const k = data.kitchen;
  const main = data.mainX;
  const base = data.base;
  const baseBoth = firstOf(base?.parts?.both, main);
  const withRef = data.rows.some(r => r.vs === 'ref');
  const openRow = (row) => onOpenKitchen?.({
    kitchen: { doc: row.doc, exit: data.baseDoc?.exit }, kitchenRef: { id: k.id, v: k.v, name: k.name }, tf: k.tf
  });
  return (
    <>
      <div className="rt-note">
        Base: <b>{k.name}</b>{k.v ? ` v${k.v}` : ''} · {k.mode === 'add' ? 'sumando cada bloque' : 'cada bloque como gatillo'} · {data.symbols.length} monedas.
        {base && baseBoth && <> La estrategia sola: {base.parts.a.n} · {base.parts.b.n} señales, llega a +{main} ATR antes en el {baseBoth.rate}% (<Val value={baseBoth.mean} /> puntos sobre su control).</>}
        {data.skipped?.length > 0 && ` Sin barrer: ${data.skipped.map(s => `${s.symbol} (${s.reason})`).join(', ')}.`}
      </div>
      <div className="rt-note" style={{ marginTop: 4 }}>
        {withRef
          ? (k.mode === 'add'
            ? <><b>La nota</b> compara lo que el bloque deja contra lo que quita a la estrategia, en errores, en el peor de los dos tramos (cero si van en sentidos contrarios). Positiva: el bloque quita las peores señales.</>
            : <><b>La nota</b> compara el bloque con el contexto y la zona de la estrategia contra lo que ellos le quitan, en errores, en el peor de los dos tramos. Positiva: el contexto y la zona le sirven a ese gatillo.</>)
          : <><b>La nota</b> es la del barrido de siempre: cada bloque contra las velas de su trimestre y lado.</>}
        {' '}Se juzga con {data.config.minSignals} señales o más que deja y {data.minDropped} o más que quita, en cada tramo.
      </div>
      <table className="rt-table" style={{ marginTop: 6 }}>
        <thead>
          <tr>
            <th title={k.mode === 'add' ? 'El bloque y dónde se suma: en el contexto, dentro del último paso o como paso nuevo' : 'El bloque como gatillo'}>{k.mode === 'add' ? 'Se suma' : 'Gatillo'}</th>
            <th title="El peor de los dos tramos, en errores">Nota</th>
            <th title="Señales que deja, en el primer tramo y en el segundo">Deja</th>
            {withRef && <th title="Señales que quita, en el primer tramo y en el segundo">Quita</th>}
            <th title={`Parte de las señales que deja que llega a +${main} ATR antes que a −${main} ATR`}>+{main} antes</th>
            {withRef && <th title="Lo que deja menos lo que quita, en puntos, primer tramo">Tramo 1</th>}
            {withRef && <th title="Lo que deja menos lo que quita, en puntos, segundo tramo">Tramo 2</th>}
            <th title="Lo que deja contra las velas de su trimestre y lado (la nota del barrido de siempre)">Vs. su control</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map(row => {
            const kept = firstOf(row.parts.both, main);
            return (
              <React.Fragment key={row.key}>
                <tr className={`pick${open === row.key ? ' sel' : ''}`} onClick={() => setOpen(open === row.key ? null : row.key)}
                  style={row.judged ? undefined : { opacity: 0.55 }} title={row.judged ? 'Clic para ver el detalle' : 'Pocas señales en algún tramo: no se juzga'}>
                  <td style={{ textAlign: 'left', whiteSpace: 'normal', maxWidth: 220 }}>{row.label}{row.clear ? ' ★' : ''}</td>
                  <td>{row.score === null ? '—' : <Val value={row.score} digits={2} />}</td>
                  <td>{row.parts.a.n} · {row.parts.b.n}</td>
                  {withRef && <td>{row.drop.a.n} · {row.drop.b.n}</td>}
                  <td>{kept ? `${kept.rate}%` : '—'}</td>
                  {withRef && <td>{row.diff.a ? <Val value={row.diff.a.mean} /> : '—'}</td>}
                  {withRef && <td>{row.diff.b ? <Val value={row.diff.b.mean} /> : '—'}</td>}
                  <td>{row.control === null ? '—' : <Val value={row.control} digits={2} />}</td>
                </tr>
                {open === row.key && (
                  <tr>
                    <td colSpan={withRef ? 8 : 5} style={{ textAlign: 'left', whiteSpace: 'normal' }}>
                      <div className="rt-note">
                        {row.coins} monedas con señales · {Math.round((row.parts.both.longs ?? 0) * 100)}% largos.
                        {row.diff?.both && <> Deja contra quita, los dos tramos juntos: <Val value={row.diff.both.mean} /> puntos ±{(1.96 * row.diff.both.se).toFixed(1)} (t {signed(row.diff.both.t, 2)}).</>}
                        {' '}Llega a +X antes que a −X, sobre su control (tramo 1 · tramo 2):{' '}
                        {data.distances.map(x => {
                          const pa = firstOf(row.parts.a, x);
                          const pb = firstOf(row.parts.b, x);
                          return <span key={x}>{x} ATR {signed(pa?.mean)} · {signed(pb?.mean)}; </span>;
                        })}
                      </div>
                      {onOpenKitchen && (
                        <button type="button" className="rt-btn" onClick={() => openRow(row)}
                          title="Abre la estrategia con este bloque en la pestaña «Armar», para mirarla, probarla o guardarla como versión nueva">Abrir en «Armar»</button>
                      )}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
