// JournalVisual.jsx - Las pestañas «Regla del laboratorio» y «Medidas» de la ficha del trade, en visual (04/12/2026).
// Lo que calculan el servidor y App 1 no cambia: aquí solo se dibuja. La regla: cuántas partes cumple, los tres marcos,
// la entrada sobre una regla de precio con su zona y sus impulsos, el OI, el volumen y el medidor VPA. Las medidas: el
// balance a favor y en contra, lo que más empuja y cada grupo como mapa de calor por marco o en fichas.
// Los colores salen de las variables --ux-* del estilo elegido; el rojo va en tono pastel, a pedido del usuario.
import React, { useMemo, useState } from 'react';

const STATES = { up: 'Alcista', down: 'Bajista', range: 'Consolidación' };
const OI_STATES = { up: 'Creciendo', down: 'Cayendo', mixed: 'Mixto' };
const TF_NAMES = { 240: '4h', 60: '1h', 15: '15m' };
const VPA_LAST = {
  absorb: 'esfuerzo sin resultado', trap: 'resultado sin esfuerzo', valid: 'esfuerzo con resultado', star: 'estrella',
  hammer: 'martillo', hang: 'hanging man', doji: 'doji', fade: 'el esfuerzo se agota',
};
// El nombre corto de cada parte de la regla (el completo queda en el título)
const PART_SHORT = {
  ctx240_favor: '4h a favor', ctx60_favor: '1h a favor', move240: 'Impulso en 4h', move60: 'Impulso en 1h',
  move15: 'Impulso en 15m', zone_near: 'Zona a ≤0.10%', oi_up: 'OI creciendo', volume_favor: 'Volumen a favor',
};
const finite = (v) => v !== null && v !== undefined && Number.isFinite(Number(v));
const pct = (v) => `${Math.round(v * 100)}%`;
const pct2 = (v) => `${(v * 100).toFixed(2)}%`;
const shortPrice = (v) => String(Number(Number(v).toPrecision(5)));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const toneClass = (t) => (t > 0 ? 'up' : t < 0 ? 'down' : 'flat');

/* ================================ Regla del laboratorio ================================ */

/** La lectura de la regla al decidir, en visual. `data` es lo de /api/journal/reading (ya disponible) */
export function ReadingVisual({ data, symbol }) {
  const sign = data.side === 'short' || data.reading?.side === -1 ? -1 : 1;
  const row = (block) => (data.rows || []).find(r => r.block === block) || {};
  const parts = (data.conditions || []).filter(c => c.rule);
  const present = parts.filter(c => c.value === true).length;
  const share = parts.length ? present / parts.length : 0;
  const verdict = share >= 0.75 ? 'La entrada cumple casi toda la regla.'
    : share >= 0.4 ? 'La entrada cumple la regla a medias.'
      : 'La entrada va casi contra la regla: le faltan la mayoría de sus partes.';
  const cover = data.coverage || {};
  const needed = (cover.needed || 46) - 1;
  const move = row('move').rule || {};

  // Los tres marcos: contexto, eficiencia, volumen a favor e impulso
  const frames = [240, 60, 15].map(tf => {
    const c = tf === 240 ? row('context_240') : tf === 60 ? row('context_60') : null;
    const m = move[tf];
    const tone = c && c.rule ? (c.favor === 'favor' ? 1 : c.favor === 'against' ? -1 : 0) : null;
    const favVol = c && finite(c.up_volume) ? (sign > 0 ? c.up_volume : 1 - c.up_volume) : null;
    return { tf, c, m, tone, favVol };
  });

  // La entrada sobre una regla de precio, con la zona y los impulsos
  const zone = row('zone');
  const prices = [data.entry].filter(finite);
  if (zone.rule) prices.push(zone.rule.x0, zone.rule.x1);
  Object.values(move).forEach(m => prices.push(m.lo, m.hi));
  let lo = Math.min(...prices);
  let hi = Math.max(...prices);
  const padP = (hi - lo) * 0.06 || (data.entry || 1) * 0.01;
  lo -= padP; hi += padP;
  const fx = (v) => (v - lo) / (hi - lo);
  const lanes = [];
  const lane = (key, name, a, b, kind, tag) => {
    const left = fx(Math.min(a, b));
    const width = Math.max(0.005, fx(Math.max(a, b)) - left);
    lanes.push({ key, name, left, width, kind, tag, place: width > 0.3 ? 'inside' : left + width > 0.62 ? 'before' : 'after' });
  };
  if (zone.rule) lane('zone', `Zona ${TF_NAMES[zone.rule.tf] || ''}`, zone.rule.x0, zone.rule.x1, 'zone', zone.rule.typ === 'FVG' ? 'FVG' : 'cluster de volumen');
  [240, 60, 15].forEach(tf => { const m = move[tf]; if (m) lane(`m${tf}`, `Impulso ${TF_NAMES[tf]}`, m.lo, m.hi, m.d === sign ? 'favor' : 'against', `${shortPrice(m.lo)}–${shortPrice(m.hi)}`); });
  const gap = finite(zone.gap) ? `${(zone.gap * 100).toFixed(2)}%` : null;

  // OI por hora, volumen y VPA
  const oi = row('oi');
  const blocks = data.reading?.oi?.blocks || [];
  const bmin = Math.min(...blocks);
  const bmax = Math.max(...blocks);
  const volume = row('volume').rule;
  const vpa = row('vpa');
  const frameMeters = data.reading?.vpa?.frames || {};
  const meterLeft = (m) => `${(clamp(m, -2, 2) + 2) / 4 * 100}%`;
  const vpaTone = vpa.rule === 'favor' ? 1 : vpa.rule === 'against' ? -1 : 0;

  return (
    <div className="jv">
      <section className="jv-card">
        <div className="jv-score">
          <div className="jv-score-num">
            <span className={`jv-big jv-tone-${share >= 0.75 ? 'up' : share >= 0.4 ? 'warn' : 'down'}`}>{present}<small> / {parts.length}</small></span>
            <span className="jv-muted">partes de la regla</span>
          </div>
          <div className="jv-grow jv-col">
            <div className="jv-segs" style={{ gridTemplateColumns: `repeat(${Math.max(1, parts.length)}, minmax(0, 1fr))` }}>
              {parts.map(p => <span key={p.id} className={p.value === true ? 'on' : ''} />)}
            </div>
            <span>{verdict}</span>
          </div>
        </div>
        <div className="jv-checks">
          {parts.map(p => (
            <span key={p.id} title={p.label} className={p.value === true ? 'on' : ''}>
              <i>{p.value === true ? '✓' : p.value === false ? '×' : '?'}</i>{PART_SHORT[p.id] || p.label}
            </span>
          ))}
        </div>
        {!data.complete && (
          <div className="jv-partial" title="Lo que no alcanzó a ver sale sin dato o sin movimiento, y este trade no entra en el informe de la regla">
            <b>Lectura parcial</b>
            <span className="jv-bar jv-grow"><span style={{ width: pct(clamp((cover.days || 0) / needed, 0, 1)) }} /></span>
            <span>{cover.days || 0} de {needed} días grabados de {symbol}</span>
          </div>
        )}
        {!data.final && <div className="jv-note">El almacén de trades todavía no llega a la hora de la decisión: la lectura puede cambiar.</div>}
      </section>

      <section className="jv-card">
        <div className="jv-head"><span className="jv-label">Los tres marcos</span><span className="jv-note">desde el lado del trade</span></div>
        <div className="jv-frames">
          <span /><span className="jv-note">Contexto</span><span className="jv-note">Eficiencia</span><span className="jv-note">Vol. a favor</span><span className="jv-note">Impulso</span>
          {frames.map(f => (
            <React.Fragment key={f.tf}>
              <b>{TF_NAMES[f.tf]}</b>
              <span className={`jv-chip ${f.c ? `jv-chip-${toneClass(f.tone)}` : 'jv-chip-none'}`}>{f.c ? (f.c.rule ? STATES[f.c.rule] : 'Sin velas') : 'no lo mira'}</span>
              <span className="jv-barrow">
                <span className="jv-bar"><span className="jv-fill-gray" style={{ width: f.c && finite(f.c.efficiency) ? pct(clamp(f.c.efficiency, 0, 1)) : 0 }} /></span>
                <span>{f.c && finite(f.c.efficiency) ? f.c.efficiency.toFixed(2) : '—'}</span>
              </span>
              <span className="jv-barrow">
                <span className={`jv-bar ${f.favVol !== null ? 'jv-bar-down' : ''}`}>
                  <span className={f.favVol !== null && f.favVol >= 0.5 ? 'jv-fill-up' : 'jv-fill-down'} style={{ width: f.favVol !== null ? pct(f.favVol) : 0 }} />
                  <span className="jv-mid" />
                </span>
                <span>{f.favVol !== null ? pct(f.favVol) : '—'}</span>
              </span>
              <span className={`jv-chip ${f.m ? 'jv-chip-up' : 'jv-chip-none'}`}>{f.m ? `${f.m.ratio.toFixed(1)}x · ${f.m.atrs.toFixed(1)} ATR` : 'ninguno'}</span>
            </React.Fragment>
          ))}
        </div>
        <div className="jv-note">
          Eficiencia: qué tan recto fue el precio (1 = sin retrocesos). La raya del volumen es el 50%. El impulso es el
          movimiento con volumen vigente a favor: veces su volumen normal y su tamaño en ATR.
        </div>
      </section>

      <section className="jv-card">
        <div className="jv-head">
          <span className="jv-label">Dónde entró</span>
          <b className={zone.rule && zone.near ? 'jv-tone-up' : 'jv-tone-warn'}>
            {zone.rule ? (zone.near ? `zona a ${gap}: cerca` : `zona a ${gap}: lejos`) : 'sin zona del lado del trade'}
          </b>
        </div>
        {lanes.length > 0 && (
          <>
            <div className="jv-lanes">
              {lanes.map(l => (
                <div key={l.key} className="jv-lane">
                  <span className="jv-note">{l.name}</span>
                  <span className="jv-lane-track">
                    <span className={`jv-lane-bar jv-lane-${l.kind}`} style={{ left: pct2(l.left), width: pct2(l.width) }} />
                    <span className="jv-lane-tag" style={l.place === 'inside' ? { left: `calc(${pct2(l.left)} + 4px)` } : l.place === 'before' ? { right: `calc(${pct2(1 - l.left)} + 4px)` } : { left: `calc(${pct2(l.left + l.width)} + 4px)` }}>{l.tag}</span>
                  </span>
                </div>
              ))}
              <span className="jv-entry-line" style={{ left: `calc(68px + (100% - 68px) * ${fx(data.entry).toFixed(4)})` }} />
            </div>
            <div className="jv-lane jv-note">
              <span /><span className="jv-axis"><span>{shortPrice(lo)}</span><b>entrada {shortPrice(data.entry)}</b><span>{shortPrice(hi)}</span></span>
            </div>
          </>
        )}
        <div className="jv-note">
          {zone.rule
            ? <>La regla quiere la entrada a 0.10% o menos de una zona.{finite(zone.chance) ? ` Por azar, el ${pct(zone.chance)} de los precios cercanos queda igual de cerca: ${zone.chance >= 0.5 ? 'aquí estar cerca no dice mucho.' : 'estar cerca sí dice algo.'}` : ''}</>
            : 'No había FVG ni cluster de volumen del lado del trade.'}
        </div>
      </section>

      <div className="jv-pair">
        <section className="jv-card">
          <span className="jv-label">Interés abierto</span>
          {blocks.length > 0 && (
            <div className="jv-oi">
              {blocks.map((v, i) => (
                <span key={i} className={i === 0 ? 'jv-fill-gray' : v >= blocks[i - 1] ? 'jv-fill-up' : 'jv-fill-down'}
                  style={{ height: `${(30 + 70 * (bmax > bmin ? (v - bmin) / (bmax - bmin) : 0.5)).toFixed(0)}%` }} />
              ))}
            </div>
          )}
          <div className="jv-row">
            <span className={`jv-chip jv-chip-${oi.rule === 'up' ? 'up' : oi.rule === 'down' ? 'down' : 'flat'}`}>{oi.rule ? OI_STATES[oi.rule] : 'Sin dato'}</span>
            {finite(oi.change) && <b>{oi.change >= 0 ? '+' : ''}{(oi.change * 100).toFixed(2)}%</b>}
          </div>
          <span className="jv-note">últimas 4 horas, por hora · la regla pide que crezca</span>
        </section>
        <section className="jv-card">
          <span className="jv-label">Volumen 15m</span>
          <span className={`jv-big jv-tone-${finite(volume) && volume >= 1 ? 'up' : 'flat'}`}>{finite(volume) ? `${volume.toFixed(2)}x` : '—'}<small> su promedio</small></span>
          <span className="jv-gauge">
            <span className={finite(volume) && volume >= 1 ? 'jv-fill-up' : 'jv-fill-gray'} style={{ width: finite(volume) ? pct(clamp(volume / 3, 0, 1)) : 0 }} />
            <i style={{ left: '33.3%' }} />
          </span>
          <span className="jv-axis jv-note"><span>0</span><span>1x normal</span><span>3x</span></span>
        </section>
      </div>

      <section className="jv-card">
        <div className="jv-head">
          <span className="jv-label">Lector VPA</span>
          <span className={`jv-chip jv-chip-${toneClass(vpaTone)}`}>{vpa.rule === 'favor' ? 'A favor del trade' : vpa.rule === 'against' ? 'En contra del trade' : vpa.rule ? 'Neutro' : 'Sin lectura'}</span>
        </div>
        <div className="jv-meter">
          <span className="jv-meter-track" />
          {[[240, '4h'], [60, '1h'], [15, '15m']].map(([tf, name]) => {
            const f = frameMeters[tf];
            if (!f || !finite(f.meter)) return null;
            const own = String(vpa.tf) === String(tf);
            const t = Math.abs(f.meter) < 0.3 ? 0 : Math.sign(f.meter) === sign ? 1 : -1;
            return (
              <span key={tf} className={`jv-meter-mark ${own ? 'own' : ''}`} style={{ left: meterLeft(f.meter) }} title={`${name}: medidor ${f.meter.toFixed(2)}`}>
                <b>{own ? `${name} (su marco)` : name}</b><i className={`jv-dot-${toneClass(t)}`} />
              </span>
            );
          })}
        </div>
        <span className="jv-axis jv-note"><span>−2 bajista fuerte</span><span>neutro</span><span>alcista fuerte +2</span></span>
        {((vpa.elements || []).length > 0 || Object.keys(vpa.last || {}).length > 0) && (
          <div className="jv-row jv-wrap">
            {(vpa.elements || []).map((e, i) => (
              <span key={i} className={`jv-chip jv-chip-${e.dir === sign ? 'up' : 'down'}`}>
                {e.code} {e.dir > 0 ? 'alcista' : 'bajista'} · {e.ago === 0 ? 'última vela' : `hace ${e.ago} ${e.ago === 1 ? 'vela' : 'velas'}`}
              </span>
            ))}
            {Object.keys(vpa.last || {}).map(k => <span key={k} className="jv-chip jv-chip-flat">última vela: {VPA_LAST[k] || k}</span>)}
          </div>
        )}
        <span className="jv-note">
          {vpa.rule
            ? `Medidor del marco de la orden: ${finite(vpa.meter) ? `${vpa.meter >= 0 ? '+' : ''}${vpa.meter.toFixed(2)}` : '—'}. Fuerte desde ±${vpa.thr || 1}; entre −0.3 y +0.3 no se inclina. El trade es ${sign > 0 ? 'largo: le sirve la derecha' : 'corto: le sirve la izquierda'}.`
            : 'Sin lectura del lector VPA (pocos días de velas).'}
        </span>
      </section>
    </div>
  );
}

/* ====================================== Medidas ====================================== */

const TFS = ['15m', '1h', '4h'];
const TF_RE = /_(15m|1h|4h)$/;
// Las parejas que se leen juntas: lo de un lado contra lo del otro
const PAIRS = {
  w_of_favor_24h: ['w_of_contra_24h', 'Elementos OF en 24 h', 'a favor', 'en contra'],
  w_liq_ahead: ['w_liq_behind', 'Liquidado en 30 días, a menos de 3 % (M USD)', 'delante', 'detrás'],
  w_hl_ahead: ['w_hl_behind', 'Hyperliquid: liquidaciones a menos de 5 % (M USD)', 'delante', 'detrás'],
};
const PAIRED = new Set(Object.values(PAIRS).map(p => p[0]));
// Con dirección: positivo es a favor del trade. Lo que dice «a favor» en el nombre, salvo posiciones, distancias y conteos
const NOT_DIR = /^(value_pos|smc_place|smc_ob|w_of_|book_(?!imbalance))/;
const DISCRETE = /^(leg_|bw_alligator|bw_zone|smc_bias|w_reg_trend)/;
export const isDirectional = (key, label) => /^(ctx_|vol_bias_)/.test(key) || (/a favor/.test(label) && !NOT_DIR.test(key));
// Hasta dónde se pinta más fuerte una medida: su escala de «bastante»
const scaleOf = (key, label) => (/^aggr_/.test(key) ? 3 : /^(ctx_|vol_bias_|pressure_)/.test(key) ? 0.3 : /^delta_|imbalance/.test(key) ? 0.5
  : /bps/.test(label) ? 2 : /%|ATR|desviaciones/.test(label) ? 1.5 : 1);
const isTimes = (label) => /veces|contra sus últimas/.test(label);
const fmt = (v) => (!finite(v) ? '—' : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : Math.abs(v) >= 100 ? v.toFixed(0)
  : Number.isInteger(v) ? String(v) : v.toFixed(2));

/** El nombre corto de una medida: sin su marco, sin «, a favor» y sin una explicación larga entre paréntesis */
function shortName(label, tf) {
  let s = label.replace(/^(Libro|Hyperliquid): /, '');
  if (tf) s = s.replace(new RegExp(` ${tf}(?=[ ,)]|$)`), '');
  s = s.replace(/, a favor(?= \(|$)/, '');
  const m = s.match(/ \(([^)]*)\)$/);
  if (m && m[1].length > 12) s = s.slice(0, m.index);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** El tono de una medida: dirección (1, 0, −1), intensidad de 0 a 1 y si está fuera de lo normal */
export function measureTone(key, label, v) {
  if (!finite(v)) return { dir: 0, i: 0, none: true };
  if (isDirectional(key, label)) {
    const i = Math.min(DISCRETE.test(key) ? 0.8 : 1, Math.abs(v) / scaleOf(key, label));
    return i < 0.15 ? { dir: 0, i } : { dir: v > 0 ? 1 : -1, i };
  }
  return { dir: 0, i: 0, odd: isTimes(label) && v >= 1.5 };
}

// El fondo de una celda: verde más fuerte cuanto más a favor; rojo pastel, más suave, cuanto más en contra
function cellStyle(t) {
  if (t.none) return { background: 'transparent', color: 'var(--ux-faint)' };
  if (t.dir > 0) return { background: `color-mix(in srgb, var(--ux-up) ${Math.round(14 + 40 * t.i)}%, var(--ux-card))`, color: 'var(--ux-up-text)' };
  if (t.dir < 0) return { background: `color-mix(in srgb, var(--ux-down) ${Math.round(9 + 21 * t.i)}%, var(--ux-card))`, color: 'var(--ux-down-text)' };
  if (t.odd) return { background: 'var(--ux-warn-soft)', color: 'var(--ux-warn-text)' };
  return { background: 'var(--ux-well)', color: 'var(--ux-text)' };
}

/**
 * Las medidas del trade, en visual. `values` y `closeValues` son las del momento elegido y las del cierre; `empty` dice por
 * qué quedó vacía una medida; `compare` pone en cada celda el valor al decidir junto al del cierre
 */
export function MeasuresVisual({ catalog, values, closeValues, empty, compare }) {
  const [closed, setClosed] = useState({});
  const V = values || {};
  const C = closeValues || {};
  const labels = useMemo(() => Object.fromEntries((catalog || []).map(i => [i.key, i.label])), [catalog]);

  // El balance: las medidas con dirección, a favor, sin inclinarse y en contra
  const dirs = (catalog || []).filter(i => finite(V[i.key]) && isDirectional(i.key, i.label))
    .map(i => ({ ...i, v: V[i.key], t: measureTone(i.key, i.label, V[i.key]) }));
  const fav = dirs.filter(d => d.t.dir > 0).sort((a, b) => b.t.i - a.t.i);
  const ag = dirs.filter(d => d.t.dir < 0).sort((a, b) => b.t.i - a.t.i);
  const flat = dirs.length - fav.length - ag.length;
  const share = (n) => (dirs.length ? `${(n / dirs.length) * 100}%` : '0%');
  const top = (list) => list.slice(0, 4).map(d => {
    const tf = (d.key.match(TF_RE) || [])[1];
    return { key: d.key, name: `${tf ? `${tf} · ` : ''}${shortName(d.label, tf)}`, full: d.label, v: fmt(d.v), w: pct(d.t.i) };
  });

  const groups = [];
  const byGroup = {};
  for (const item of catalog || []) {
    if (!byGroup[item.group]) { byGroup[item.group] = []; groups.push(item.group); }
    byGroup[item.group].push(item);
  }

  return (
    <div className="jv">
      <section className="jv-card">
        <div className="jv-head"><span className="jv-label">Balance del trade</span><span className="jv-note">{dirs.length} medidas con dirección</span></div>
        <div className="jv-balance">
          <span className="jv-fill-up" style={{ width: share(fav.length) }} />
          <span className="jv-fill-gray" style={{ width: share(flat) }} />
          <span className="jv-fill-down" style={{ width: share(ag.length) }} />
        </div>
        <div className="jv-axis">
          <b className="jv-tone-up">{fav.length} a favor</b><span className="jv-muted">{flat} sin inclinarse</span><b className="jv-tone-down">{ag.length} en contra</b>
        </div>
        <div className="jv-tops">
          {[['up', 'Lo que más empuja a favor', top(fav)], ['down', 'Lo que más empuja en contra', top(ag)]].map(([tone, title, list]) => (
            <div key={tone} className="jv-col">
              <b className={`jv-small jv-tone-${tone}`}>{title}</b>
              {list.length === 0 && <span className="jv-note">ninguna</span>}
              {list.map(x => (
                <div key={x.key} className="jv-top" title={x.full}>
                  <span className="jv-row"><span className="jv-ellipsis jv-grow">{x.name}</span><b>{x.v}</b></span>
                  <span className="jv-bar jv-bar-thin"><span className={`jv-fill-${tone}`} style={{ width: x.w }} /></span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <div className="jv-legend">
        <span><i style={cellStyle({ dir: 1, i: 0.6 })} />a favor del trade</span>
        <span><i style={cellStyle({ dir: -1, i: 0.6 })} />en contra</span>
        <span><i style={cellStyle({ odd: true })} />fuera de lo normal</span>
        <span><i style={cellStyle({})} />dato sin dirección</span>
      </div>

      {groups.map(g => {
        const items = byGroup[g];
        // Va al mapa por marco lo que se mide en dos marcos o más y lleva el marco en su nombre
        const inMatrix = (i) => { const tf = (i.key.match(TF_RE) || [])[1]; return tf && i.label.includes(` ${tf}`); };
        const tfs = new Set(items.filter(inMatrix).map(i => i.key.match(TF_RE)[1]));
        const matrix = tfs.size >= 2;
        const mItems = matrix ? items.filter(inMatrix) : [];
        const tItems = (matrix ? items.filter(i => !inMatrix(i)) : items).filter(i => !PAIRED.has(i.key));
        const open = !closed[g];
        const measured = items.filter(i => finite(V[i.key])).length;
        const dots = items.map(i => measureTone(i.key, i.label, V[i.key])).filter(t => t.dir).sort((a, b) => b.dir - a.dir);
        const cols = TFS.filter(x => tfs.has(x));
        const colsCss = `minmax(0, 1fr) repeat(${cols.length}, ${compare ? 76 : 60}px)`;
        const rows = [];
        const seen = {};
        for (const i of mItems) {
          const tf = i.key.match(TF_RE)[1];
          const base = i.key.replace(TF_RE, '');
          if (!seen[base]) { seen[base] = { base, name: shortName(i.label, tf), full: i.label.replace(` ${tf}`, ''), keys: {} }; rows.push(seen[base]); }
          seen[base].keys[tf] = i;
        }
        const cell = (i, v, tag) => {
          const t = measureTone(i.key, i.label, v);
          const why = !finite(v) && empty?.[i.key];
          return <span key={tag} className="jv-cell" style={cellStyle(t)} title={`${tag}${finite(v) ? fmt(v) : (why || 'sin dato')}`}>{finite(v) ? fmt(v) : why ? 'nada' : '—'}</span>;
        };
        return (
          <section key={g} className="jv-card">
            <button type="button" className="jv-group" aria-expanded={open} onClick={() => setClosed({ ...closed, [g]: open })}>
              <span className="jv-caret">{open ? '▾' : '▸'}</span>
              <b className="jv-grow">{g}</b>
              <span className="jv-dots">{dots.map((t, k) => <i key={k} className={`jv-dot-${toneClass(t.dir)}`} />)}</span>
              <span className="jv-note">{measured}/{items.length}</span>
            </button>
            {open && matrix && (
              <div className="jv-col jv-gap-3">
                <div className="jv-mrow" style={{ gridTemplateColumns: colsCss }}>
                  <span />{cols.map(x => <span key={x} className="jv-note jv-center"><b>{x}</b>{compare ? ' dec | cie' : ''}</span>)}
                </div>
                {rows.map(r => (
                  <div key={r.base} className="jv-mrow" style={{ gridTemplateColumns: colsCss }}>
                    <span className="jv-mname" title={r.full}>{r.name}</span>
                    {cols.map(x => {
                      const i = r.keys[x];
                      if (!i) return <span key={x} className="jv-cell" title="no se mide en este marco" />;
                      return (
                        <span key={x} className="jv-cells">
                          {compare ? [cell(i, V[i.key], 'Al decidir: '), cell(i, C[i.key], 'Al cerrarse: ')] : cell(i, V[i.key], '')}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
            {open && tItems.length > 0 && (
              <div className="jv-tiles">
                {tItems.map(i => <MeasureTile key={i.key} item={i} V={V} C={C} empty={empty} labels={labels} compare={compare} />)}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Una medida sin marco, en ficha: con su dibujo según lo que es (pareja, percentil, posición, hora, dirección, veces) */
function MeasureTile({ item, V, C, empty, labels, compare }) {
  const { key, label } = item;
  const v = V[key];
  const c = C[key];
  const after = compare && finite(c) && c !== v ? <span className="jv-note">al cerrarse: {fmt(c)}</span> : null;
  let name = shortName(label, null);
  let big = fmt(v);
  let sub = '';
  let bar = null;
  let tone = null;
  if (PAIRS[key]) {
    const [other, pairName, a, b] = PAIRS[key];
    const w = V[other];
    const total = (finite(v) ? v : 0) + (finite(w) ? w : 0);
    name = pairName;
    big = `${fmt(v)} | ${fmt(w)}`;
    sub = ` ${a} | ${b}`;
    bar = <span className="jv-bar jv-bar-down"><span className="jv-fill-up" style={{ width: pct(total ? v / total : 0.5) }} /><span className="jv-mid" /></span>;
    return (
      <div className="jv-tile" title={`${label} · ${labels[other] || ''}`}>
        <span className="jv-note">{name}</span><span className="jv-tile-v">{big}<small>{sub}</small></span>{bar}
        {compare && <span className="jv-note">al cerrarse: {fmt(C[key])} | {fmt(C[other])}</span>}
      </div>
    );
  }
  if (!finite(v)) {
    return <div className="jv-tile jv-tile-empty" title={label}><span className="jv-note">{name}</span><span className="jv-tile-v jv-muted">{empty?.[key] || '—'}</span>{after}</div>;
  }
  if (/percentil/.test(label)) {
    sub = ' de 100';
    bar = <span className="jv-bar"><span className={v >= 80 || v <= 20 ? 'jv-fill-warn' : 'jv-fill-gray'} style={{ width: `${clamp(v, 0, 100)}%` }} /></span>;
  } else if (key === 'value_pos') {
    sub = v < 0 ? ' bajo el valor' : v > 1 ? ' sobre el valor' : ' dentro del valor';
    bar = <span className="jv-bar jv-bar-pos"><span className="jv-pos" style={{ left: `calc(${clamp(v, 0, 1) * 100}% - 4px)` }} /></span>;
  } else if (key === 'hour') {
    big = `${String(v).padStart(2, '0')}:00`;
    sub = ' UTC';
    bar = <span className="jv-bar"><span className="jv-pos" style={{ left: `${(v / 24) * 100}%` }} /></span>;
  } else if (key === 'w_reg_vol_4h') {
    big = v ? 'Alta' : 'Baja';
  } else if (isDirectional(key, label)) {
    const t = measureTone(key, label, v);
    tone = t.dir;
    big = `${v > 0 ? '+' : ''}${fmt(v)}`;
    bar = (
      <span className="jv-bar">
        <span className={v >= 0 ? 'jv-fill-up' : 'jv-fill-down'} style={{ left: v >= 0 ? '50%' : `${50 - t.i * 50}%`, width: `${t.i * 50}%` }} />
        <span className="jv-mid jv-mid-dark" />
      </span>
    );
  } else if (isTimes(label)) {
    sub = 'x';
    bar = <span className="jv-gauge jv-gauge-thin"><span className={v >= 1.5 ? 'jv-fill-warn' : 'jv-fill-gray'} style={{ width: pct(clamp(v / 3, 0, 1)) }} /><i style={{ left: '33.3%' }} /></span>;
  }
  return (
    <div className={`jv-tile ${tone > 0 ? 'jv-tile-up' : tone < 0 ? 'jv-tile-down' : ''}`} title={label}>
      <span className="jv-note">{name}</span>
      <span className={`jv-tile-v ${tone ? `jv-tone-${toneClass(tone)}` : ''}`}>{big}<small>{sub}</small></span>
      {bar}{after}
    </div>
  );
}
