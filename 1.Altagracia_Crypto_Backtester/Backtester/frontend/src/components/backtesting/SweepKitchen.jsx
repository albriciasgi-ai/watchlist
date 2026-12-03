import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../config.js';
import { THEME, isNewTheme } from '../uiTheme.js';
import { TF_LABEL } from './ruleTester.js';
import { tones, Verdict, Questions, Question, Bars, Waffle, LuckStrip, MapLegend, DotMap, NextStep, Heading, PickList, Badge } from './ReportParts.jsx';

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

/** Un renglón del análisis completo: lo que hizo el precio tras las señales, a 6, 12, 24 y 48 velas */
export function HorizonTable({ data, row }) {
  const of = (group, key) => group?.[key] ?? group?.[String(key)] ?? group?.[`${key}.0`];
  return (
    <table className="rt-table" style={{ marginBottom: 0 }}>
      <thead><tr><th>Velas</th><th>A favor</th><th>En contra</th><th>Asimetría sobre su control</th><th>Tramo 1</th><th>Tramo 2</th></tr></thead>
      <tbody>
        {data.horizons.map(h => {
          const both = of(row.parts.both?.asym, h);
          return (
            <tr key={h}>
              <td>{h}</td>
              <td>{signed(of(row.parts.both?.mfe, h), 2)}</td>
              <td>{signed(-of(row.parts.both?.mae, h), 2)}</td>
              <td>{both ? <><Val value={both.mean} digits={2} /> ±{(1.96 * both.se).toFixed(2)}</> : '—'}</td>
              <td>{signed(of(row.parts.a?.asym, h)?.mean, 2)}</td>
              <td>{signed(of(row.parts.b?.asym, h)?.mean, 2)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Lo que el bloque deja contra lo que quita, en palabras, y su etiqueta */
export function kitchenReading(row, need, mode) {
  const ref = row.vs === 'ref';
  const t1 = ref ? row.diff?.a?.mean : firstOf(row.parts.a, 2)?.mean;
  const t2 = ref ? row.diff?.b?.mean : firstOf(row.parts.b, 2)?.mean;
  const keep = (row.parts.a?.n || 0) + (row.parts.b?.n || 0);
  const drop = (row.drop?.a?.n || 0) + (row.drop?.b?.n || 0);
  const both = t1 > 0 && t2 > 0, against = t1 < 0 && t2 < 0;
  const s = (v) => signed(v);
  let sentence;
  if (!row.judged) {
    sentence = `Deja ${row.parts.a?.n || 0} y ${row.parts.b?.n || 0} señales en los tramos 1 y 2: muy pocas para juzgar. Sus cifras salen de muy pocos casos y no dicen nada.`;
  } else if (!ref) {
    sentence = both ? `Sus señales llegan a +2 ATR antes más veces que una vela cualquiera de su trimestre y lado: ${s(t1)} puntos en el tramo 1 y ${s(t2)} en el tramo 2.`
      : against ? `Sus señales llegan a +2 ATR menos veces que una vela cualquiera: ${s(t1)} y ${s(t2)} puntos. Serviría al revés.`
        : `En el tramo 1 da ${s(t1)} puntos y en el tramo 2, ${s(t2)}: un tramo dice que ayuda y el otro que perjudica.`;
  } else {
    const kept = mode === 'add' ? 'deja' : 'quedan con el contexto y la zona';
    const lost = mode === 'add' ? 'quita' : 'el contexto y la zona le quitan';
    sentence = both ? `Las ${keep} señales que ${kept} llegan a +2 ATR antes más veces que las ${drop} que ${lost}: ${s(t1)} puntos en el tramo 1 y ${s(t2)} en el tramo 2. ${mode === 'add' ? 'Quita las que más fallan.' : 'El contexto y la zona le sirven.'}`
      : against ? `Las ${keep} señales que ${kept} llegan a +2 ATR menos veces que las ${drop} que ${lost}: ${s(t1)} y ${s(t2)} puntos. ${mode === 'add' ? 'Quita las buenas: serviría al revés.' : 'El contexto y la zona le quitan las buenas.'}`
        : `En el tramo 1 lo que ${kept} es ${s(t1)} puntos y en el tramo 2, ${s(t2)}: un tramo dice que ayuda y el otro que perjudica. No hay un efecto estable.`;
  }
  const score = row.score;
  const verdict = !row.judged ? 'Sin nota.' : !score ? 'Nota 0: los tramos van en sentidos contrarios.'
    : `Nota ${signed(score, 2)} de los ${need?.toFixed(2)} que hacen falta: ${Math.abs(score) >= need ? 'no es suerte.' : 'no alcanza a separarse de la suerte.'}`;
  const badge = !row.judged ? ['none', 'Sin datos'] : row.clear ? ['good', score > 0 ? 'Pasa' : 'Pasa al revés'] : both ? ['warn', 'Pista'] : against ? ['bad', 'Al revés'] : ['none', 'Se contradice'];
  return { t1, t2, keep, drop, sentence, verdict, badge };
}

export function KitchenResult({ data, onOpenKitchen, open, setOpen }) {
  const [listOpen, setListOpen] = useState(false);
  const k = data.kitchen;
  const main = data.mainX;
  const base = data.base;
  const need = data.need;
  const t = tones();
  const judged = data.rows.filter(r => r.judged);
  const loose = data.rows.filter(r => !r.judged);
  const picked = data.rows.find(r => r.key === open) || judged[0] || data.rows[0];
  const pick = (key) => setOpen(key);
  const baseBoth = firstOf(base?.parts?.both, main);
  const total = (base?.parts?.a?.n || 0) + (base?.parts?.b?.n || 0);
  const same = judged.filter(r => { const x = kitchenReading(r, need, k.mode); return (x.t1 > 0 && x.t2 > 0) || (x.t1 < 0 && x.t2 < 0); }).length;
  const short = k.name.length > 28 ? `${k.name.slice(0, 26)}…` : k.name;
  const mapRows = judged.map(r => { const x = kitchenReading(r, need, k.mode); return { key: r.key, name: r.label, t1: x.t1, t2: x.t2, score: r.score, star: r.clear }; });
  const reading = picked ? kitchenReading(picked, need, k.mode) : null;
  const openRow = (row) => onOpenKitchen?.({
    kitchen: { doc: row.doc, exit: data.baseDoc?.exit }, kitchenRef: { id: k.id, v: k.v, name: k.name }, tf: k.tf
  });
  const what = k.mode === 'add' ? `mejora ${short}` : `sirve de gatillo con el contexto y la zona de ${short}`;
  const best = judged.reduce((a, r) => (Math.abs(r.score || 0) > Math.abs(a?.score || 0) ? r : a), null);
  const span = Math.min(40, Math.max(10, Math.ceil(Math.max(5, ...mapRows.flatMap(r => [Math.abs(r.t1 || 0), Math.abs(r.t2 || 0)])) / 5) * 5));
  const top = [...judged].sort((a, b) => Math.abs(b.score || 0) - Math.abs(a.score || 0)).slice(0, 12);

  return (
    <>
      <div className="rt-note">
        {k.name}{k.v ? ` v${k.v}` : ''} · {TF_LABEL[k.tf] || k.tf} · {k.mode === 'add' ? 'sumando cada bloque' : 'cada bloque como gatillo'} · {data.symbols.length} monedas
        {data.skipped?.length > 0 && ` · sin barrer: ${data.skipped.map(s => `${s.symbol.replace('USDT', '')} (${s.reason})`).join(', ')}`}
      </div>
      <Verdict good={data.clear > 0} title={data.clear > 0
        ? `${data.clear === 1 ? 'Un bloque' : `${data.clear} bloques`} ${k.mode === 'add' ? `mejora${data.clear === 1 ? '' : 'n'} ${short}` : `sirve${data.clear === 1 ? '' : 'n'} de gatillo`} más de lo que daría la suerte`
        : !judged.length ? 'Ninguna prueba dejó señales suficientes para juzgarla' : `Ningún bloque ${what} más de lo que daría la suerte`}>
        {data.clear > 0 ? 'Es una pista para seguir, no un resultado: se eligió mirando estos mismos datos.' : null}
      </Verdict>
      <Questions>
        {k.mode === 'add' && baseBoth && (
          <Question n={1} title={`¿${short} sola tiene ventaja?`}
            answer={<><b>{baseBoth.mean > 0 && baseBoth.t >= 2 ? 'Sí.' : 'No.'}</b> Llega a +{main} ATR antes que a −{main} ATR {baseBoth.mean >= 0 ? `${signed(baseBoth.mean)} puntos sobre` : `${signed(baseBoth.mean)} puntos bajo`} una vela cualquiera de su trimestre y lado.</>}>
            <Bars rows={[[`sola · ${total} señales`, baseBoth.rate, `${baseBoth.rate}%`, t.ink], ['vela cualquiera', baseBoth.rate - baseBoth.mean, `${(baseBoth.rate - baseBoth.mean).toFixed(1)}%`, t.faint]]} />
          </Question>
        )}
        <Question n={k.mode === 'add' && baseBoth ? 2 : 1} title="¿Cuántas pruebas cuentan?"
          answer={<><b>{judged.length} de {data.rows.length}.</b> Las punteadas dejan menos de {data.config.minSignals} señales en algún tramo{withRefText(data)}.{data.same?.length ? ` ${data.same.length} más daban lo mismo que otra y no cuentan.` : ''}</>}>
          <Waffle judged={judged.length} total={data.rows.length} />
        </Question>
        <Question n={k.mode === 'add' && baseBoth ? 3 : 2} title="¿Alguna le gana a la suerte?"
          answer={<><b>{data.clear ? (data.clear === 1 ? 'Una.' : `${data.clear}.`) : 'Ninguna.'}</b> {judged.length ? `Pasan de ±2 errores ${data.beyond2}; por azar se esperan ${data.expected2}. ${same} van en el mismo sentido en los dos tramos.` : ''}</>}>
          <LuckStrip scores={judged.map(r => r.score || 0)} need={need} />
        </Question>
      </Questions>

      {judged.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' }}>
          <div style={{ flex: '999 1 420px', minWidth: 0 }}>
            <Heading sub={data.rows.some(r => r.vs === 'ref') ? `Cada punto: cuánto más llegan a +${main} ATR las señales que el bloque deja que las que quita, en puntos. Un clic elige la fila.` : `Cada punto: sus señales sobre una vela cualquiera de su trimestre y lado, en puntos. Un clic elige la fila.`}>
              Las {judged.length} pruebas
            </Heading>
            <MapLegend />
            <DotMap rows={mapRows} picked={picked?.key} onPick={pick} need={need} span={span} />
            {loose.length > 0 && (
              <div className="rt-note" style={{ marginTop: 6 }}>
                Sin señales suficientes ({loose.length} pruebas): {[...new Set(loose.map(r => r.label.split(' · ')[0]))].slice(0, 8).join(', ')}{loose.length > 8 ? '…' : ''}.{' '}
                <button type="button" className="rt-link" onClick={() => setListOpen(v => !v)}>{listOpen ? 'Ocultar la lista' : 'Ver la lista'}</button>
              </div>
            )}
            {listOpen && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                {loose.map(r => <button key={r.key} type="button" className={`rt-chip${r.key === picked?.key ? ' on' : ''}`} onClick={() => pick(r.key)}>{r.label} ({r.parts.a.n}·{r.parts.b.n})</button>)}
              </div>
            )}
          </div>
          {picked && reading && (
            <div style={{ flex: '1 1 230px', minWidth: 0, border: `1px solid ${t.line}`, borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                <b style={{ fontSize: 14, lineHeight: 1.3 }}>{picked.label}</b>
                <Badge kind={reading.badge[0]}>{reading.badge[1]}</Badge>
              </div>
              {picked.vs === 'ref' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 6 }}>
                  <div style={{ borderRadius: 8, padding: '6px 8px', background: t.accentSoft }}><div style={{ fontSize: 18, fontWeight: 700, color: t.accent }}>{reading.keep}</div><div style={{ fontSize: 11 }}>{k.mode === 'add' ? 'deja' : 'con contexto y zona'}</div></div>
                  <div style={{ borderRadius: 8, padding: '6px 8px', background: t.soft }}><div style={{ fontSize: 18, fontWeight: 700 }}>{reading.drop}</div><div style={{ fontSize: 11 }}>{k.mode === 'add' ? 'quita' : 'les quitan'}</div></div>
                </div>
              )}
              <div style={{ fontSize: 13, lineHeight: 1.55 }}>{reading.sentence}</div>
              {k.mode === 'add' && picked.vs === 'ref' && reading.keep + reading.drop !== total && (
                <div className="rt-note">Dentro de un paso algunas señales pasan a otra vela: por eso lo que deja y lo que quita no suman {total}.</div>
              )}
              <div className="rt-note" style={{ borderTop: `1px solid ${t.line}`, paddingTop: 8 }}>{reading.verdict}</div>
              {onOpenKitchen && <button type="button" className="rt-btn" onClick={() => openRow(picked)} title="La estrategia con este bloque en la pestaña «Armar», para mirarla, probarla o guardarla como versión">Abrir en «Armar»</button>}
            </div>
          )}
        </div>
      )}

      <NextStep>
        {data.clear > 0
          ? 'Lo que pasó el umbral se eligió mirando estos datos: ábrelo en «Armar» y pruébalo en la fase 2 antes de creerle.'
          : best && best.score
            ? `Lo más cercano (${best.label}, ${signed(best.score, 2)}) es una pista para la búsqueda, no un resultado.${k.mode === 'add' && baseBoth && !(baseBoth.mean > 0 && baseBoth.t >= 2) ? ' Antes de afinar esta estrategia, conviene barrer una que sola ya le gane a una vela cualquiera.' : ''}`
            : 'Ninguna prueba deja una pista. Prueba otras familias, otros lugares o el sentido en contra.'}
      </NextStep>

      {picked && (
        <>
          <Heading sub="Elige una de las mejores, o cualquier fila del mapa, para ver su análisis completo.">Análisis completo</Heading>
          <PickList items={top.map(r => ({ key: r.key, name: r.label, score: r.score }))} picked={picked.key} onPick={pick} />
          <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}><b>{picked.label}</b><Badge kind={reading.badge[0]}>{reading.badge[1]}</Badge></div>
            <table className="rt-table" style={{ marginBottom: 6 }}>
              <thead><tr><th></th><th>Deja</th>{picked.vs === 'ref' && <th>Quita</th>}<th>+{main} antes</th><th>Sobre su control</th>{picked.vs === 'ref' && <th>Deja contra quita</th>}</tr></thead>
              <tbody>
                {[['a', 'Tramo 1'], ['b', 'Tramo 2'], ['both', 'Los dos']].map(([name, label]) => {
                  const kept = firstOf(picked.parts[name], main);
                  const diff = picked.diff?.[name];
                  return (
                    <tr key={name}>
                      <td>{label}</td><td>{picked.parts[name]?.n || 0}</td>{picked.vs === 'ref' && <td>{picked.drop?.[name]?.n || 0}</td>}
                      <td>{kept ? `${kept.rate}%` : '—'}</td>
                      <td>{kept ? <><Val value={kept.mean} /> ±{(1.96 * kept.se).toFixed(1)}</> : '—'}</td>
                      {picked.vs === 'ref' && <td>{diff ? <><Val value={diff.mean} /> ±{(1.96 * diff.se).toFixed(1)} (t {signed(diff.t, 2)})</> : '—'}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="rt-note" style={{ marginBottom: 6 }}>
              {picked.coins} monedas con señales · {Math.round((picked.parts.both?.longs ?? 0) * 100)}% largos. Llega a +X antes que a −X, sobre su control (tramo 1 · tramo 2):{' '}
              {data.distances.map(x => <span key={x}>{x} ATR {signed(firstOf(picked.parts.a, x)?.mean)} · {signed(firstOf(picked.parts.b, x)?.mean)}; </span>)}
            </div>
            {picked.parts.both?.n > 0 && <HorizonTable data={data} row={picked} />}
            <div className="rt-note" style={{ marginTop: 6 }}>En ATR de la vela de la señal. «A favor» y «en contra» son promedios sin control: sirven para pensar dónde iría un stop o un objetivo.</div>
          </div>
        </>
      )}
    </>
  );
}

const withRefText = (data) => (data.rows.some(r => r.vs === 'ref') ? ` o quitan menos de ${data.minDropped}` : '');
