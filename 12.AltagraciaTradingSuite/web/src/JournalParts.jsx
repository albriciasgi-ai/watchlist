// Las piezas del detalle del journal que vienen del Observador de App 1 (12 y 13/11/2026): la lectura de la regla del
// laboratorio al decidir, las 58 medidas al decidir y el informe de ganadoras contra perdedoras. Desde el 29/11 con
// las piezas nuevas; lo que calculan y dicen no cambió.
import React from 'react';
import { vpaRow } from '@app1/components/backtesting/observer.js';
import { shortDate } from './ux.js';

const num = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
export const price = (v) => (num(v) === null ? '—' : String(Number(Number(v).toPrecision(10))));
// Un nivel calculado (VWAP, POC...) trae decimales de más: 7 cifras, como su etiqueta en el gráfico
export const levelPrice = (v) => (num(v) === null ? '—' : String(Number(Number(v).toPrecision(7))));
const value = (v) => (v === null || v === undefined ? '—' : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));
const when = (ms) => (ms ? shortDate(ms) : '—');

// La regla del laboratorio (13/11/2026): los mismos nombres del Observador de App 1
const STATES = { up: 'Alcista', down: 'Bajista', range: 'Consolidación' };
const FAVOR = { favor: 'a favor del trade', against: 'en contra del trade', range: 'sin dirección' };
const OI_STATES = { up: 'Creciendo', down: 'Cayendo', mixed: 'Mixto' };
const FRAME_NAMES = { 240: '4h', 60: '1h', 15: '15m' };
export const share = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);
const signedPct = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`;
const rValue = (v) => (v === null || v === undefined ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}`);

/** Lo que leía la regla, bloque por bloque, como lo describe el Observador de App 1 (sin "Tú": la suite no pide marcas) */
function readingRows(rows) {
  return (rows || []).map(row => {
    if (row.block === 'context_240' || row.block === 'context_60') {
      const label = row.block === 'context_240' ? 'Contexto 4 horas' : 'Contexto 1 hora';
      if (!row.rule) return { label, text: 'Sin velas suficientes' };
      return { label, text: `${STATES[row.rule]}, ${FAVOR[row.favor]} (eficiencia ${row.efficiency.toFixed(2)}, volumen en velas alcistas ${share(row.up_volume)})` };
    }
    if (row.block === 'move') {
      const frames = row.rule ? Object.keys(row.rule).sort((a, b) => b - a) : [];
      return {
        label: 'Movimiento con volumen',
        text: frames.length
          ? frames.map(tf => {
            const m = row.rule[tf];
            return `${FRAME_NAMES[tf]}: ${levelPrice(m.lo)} a ${levelPrice(m.hi)}, volumen ${m.ratio.toFixed(1)}x, ${m.atrs.toFixed(1)} ATR`;
          }).join(' · ')
          : 'Sin movimiento vigente a favor',
      };
    }
    if (row.block === 'zone') {
      const z = row.rule;
      return {
        label: 'Zona',
        text: z
          ? `${z.typ === 'FVG' ? 'FVG' : 'Cluster de volumen'} de ${FRAME_NAMES[z.tf]} ${levelPrice(z.x0)} a ${levelPrice(z.x1)}, a ${(row.gap * 100).toFixed(2)}% de la entrada${row.near ? ': cerca (0.10% o menos)' : ''}`
          : 'Sin zonas del lado del trade',
        note: !z || row.chance === null || row.chance === undefined ? null : `Por azar, el ${share(row.chance)} de los precios cercanos queda igual de cerca de una zona`,
      };
    }
    if (row.block === 'vpa') {
      const vpa = vpaRow({ ...row, you: null });
      return { label: vpa.label, text: vpa.rule, note: vpa.note };
    }
    if (row.block === 'oi') return { label: 'Interés abierto', text: row.rule ? `${OI_STATES[row.rule]} (${signedPct(row.change)} en 4 horas)` : 'Sin dato de OI' };
    return { label: 'Volumen', text: row.rule === null || row.rule === undefined ? 'Sin dato' : `Última vela de 15m: ${row.rule.toFixed(1)}x su promedio` };
  });
}

/** La lectura de la regla del laboratorio en el minuto de la decisión: solo con el trade cerrado, como en App 1 */
export function ReadingTable({ data, trade }) {
  if (trade.status !== 'closed') {
    return <div className="ux-muted">La lectura de la regla del laboratorio se ve cuando el trade se cierra, como en el Observador de App 1.</div>;
  }
  if (!data) return <div className="ux-muted">Leyendo la regla del laboratorio en el minuto de la decisión…</div>;
  if (!data.available) return <div className="ux-muted">Sin lectura de la regla: {data.reason || data.error || 'no disponible'}</div>;
  const parts = (data.conditions || []).filter(c => c.rule);
  const present = parts.filter(c => c.value === true).length;
  const cover = data.coverage || {};
  return (
    <div className="ux-col ux-gap-8">
      <div className="ux-small ux-muted">
        Regla del laboratorio (la del Observador de App 1) a las {when(data.at)}, desde el lado del trade
        {data.entry ? `, entrada ${price(data.entry)}` : ''}. Solo usa lo ocurrido antes de decidir.
      </div>
      {!data.complete && (
        <div className="ux-banner ux-banner-warn ux-small">
          Lectura parcial: la regla mira {(cover.needed || 46) - 1} días antes de la decisión y {trade.symbol}{' '}
          {cover.from
            ? `tiene trades grabados desde el ${cover.from.slice(8, 10)}/${cover.from.slice(5, 7)} (${cover.days} ${cover.days === 1 ? 'día seguido' : 'días seguidos'})`
            : 'no tiene trades grabados de esos días'}.
          {' '}Lo que no alcanzó a ver sale sin dato o sin movimiento, y este trade no entra en el informe de la regla.
        </div>
      )}
      {!data.final && <div className="ux-small ux-muted">El almacén de trades todavía no llega a la hora de la decisión: la lectura puede cambiar.</div>}
      <div className="ux-kv">
        {readingRows(data.rows).map(row => (
          <React.Fragment key={row.label}>
            <span className="ux-muted">{row.label}</span>
            <span>{row.text}{row.note ? <span className="ux-small ux-muted"> · {row.note}</span> : null}</span>
          </React.Fragment>
        ))}
      </div>
      {parts.length > 0 && (
        <div className="ux-small ux-muted">
          Partes de la regla presentes: <b>{present} de {parts.length}</b>. {parts.map(c => `${c.label}: ${c.value === true ? 'sí' : c.value === false ? 'no' : 'sin dato'}`).join(' · ')}
        </div>
      )}
    </div>
  );
}

/** Acierto y R de un grupo, como en el informe del Observador de App 1 */
function Outcome({ stats }) {
  if (!stats || !stats.n) return <td colSpan={2} className="ux-muted">sin trades</td>;
  return (<><td>{share(stats.win_rate)} ({stats.wins}/{stats.n})</td><td>{rValue(stats.avg_r)}</td></>);
}

/** Lo que leía la regla en los trades cerrados: las tablas del informe del Observador de App 1, con lecturas completas */
export function RuleReport({ rule }) {
  return (
    <div className="ux-col ux-gap-8">
      <h3 className="ux-h2">Lo que leía la regla del laboratorio (lectura al decidir, como el Observador de App 1)</h3>
      <div className="ux-small ux-muted">
        {rule.complete} trades con lectura completa
        {rule.partial ? ` · ${rule.partial} con lectura parcial, fuera de estas tablas (su moneda tiene menos de 45 días de trades grabados antes de la decisión)` : ''}
        {rule.without ? ` · ${rule.without} sin lectura` : ''}
        {rule.pending ? ` · faltan ${rule.pending}: pide el informe otra vez para leerlas` : ''}.
      </div>
      {rule.small_sample && rule.complete > 0 && (
        <div className="ux-banner ux-banner-warn ux-small">Muestra pequeña: con menos de 30 trades estas diferencias pueden ser azar. Sirven para ver hábitos, no para concluir.</div>
      )}
      {rule.complete > 0 && (
        <>
          <table className="ux-grid-table">
            <thead>
              <tr><th rowSpan={2}>Condición</th><th rowSpan={2}>Presente</th><th colSpan={2}>Con</th><th colSpan={2}>Sin</th></tr>
              <tr><th>Acierto</th><th>R</th><th>Acierto</th><th>R</th></tr>
            </thead>
            <tbody>
              {rule.conditions.map(row => (
                <tr key={row.id}><td>{row.label}</td><td>{share(row.share)}</td><Outcome stats={row.with} /><Outcome stats={row.without} /></tr>
              ))}
            </tbody>
          </table>
          {rule.habits?.length > 0 && (
            <>
              <h3 className="ux-h2">Cuánto sigues cada parte de la regla</h3>
              <table className="ux-grid-table">
                <thead><tr><th>Parte de la regla</th><th>Presente en tus trades</th></tr></thead>
                <tbody>{rule.habits.map(row => <tr key={row.id}><td>{row.label}</td><td>{share(row.share)}</td></tr>)}</tbody>
              </table>
            </>
          )}
          {rule.zones?.orders > 0 && (
            <div className="ux-small ux-muted">
              Entradas cerca de una zona: {rule.zones.near} de {rule.zones.orders} ({share(rule.zones.near / rule.zones.orders)}).
              Por azar se esperaría {share(rule.zones.chance)}: si estás cerca de eso, la regla todavía no distingue tus entradas.
            </div>
          )}
          {rule.best_worst?.length > 0 && (
            <>
              <h3 className="ux-h2">Tus mejores trades contra los peores (por R)</h3>
              <table className="ux-grid-table">
                <thead><tr><th>Condición</th><th>Mejor tercio</th><th>Peor tercio</th></tr></thead>
                <tbody>{rule.best_worst.map(row => <tr key={row.id}><td>{row.label}</td><td>{share(row.best)}</td><td>{share(row.worst)}</td></tr>)}</tbody>
              </table>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Las medidas de App 1 al decidir, por grupo (marco), en columnas */
export function MeasuresTable({ data, catalog }) {
  if (!data) return <div className="ux-muted">Calculando las medidas al decidir (pide velas a Bybit)…</div>;
  if (!data.available) return <div className="ux-muted">Sin medidas: {data.reason || data.error || 'no disponibles'}</div>;
  const groups = {};
  for (const item of catalog || []) (groups[item.group] = groups[item.group] || []).push(item);
  return (
    <div className="ux-col ux-gap-8">
      <div className="ux-small ux-muted">
        Medidas de App 1 al cerrar la vela de 15m de las {when(data.decision_candle)} (antes de decidir), vistas desde el lado del trade.
      </div>
      <div className="ux-measures">
        {Object.entries(groups).map(([group, items]) => (
          <React.Fragment key={group}>
            <div className="ux-measures-group">{group}</div>
            {items.map(item => (
              <div key={item.key} className="ux-measure"><span className="ux-muted">{item.label}</span><b>{value(data.decision?.[item.key])}</b></div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

/** El informe de ganadoras contra perdedoras (medidas al decidir) y, debajo, lo que leía la regla */
export function WinnersReport({ report }) {
  if (report.error) return <div className="ux-banner ux-banner-down">{report.error}</div>;
  return (
    <div className="ux-col ux-gap-10">
      <div className="ux-small ux-muted">
        {report.winners} ganadoras y {report.losers} perdedoras con medidas
        {report.without_measures ? ` · ${report.without_measures} sin medidas (anteriores al journal)` : ''}
        {report.pending ? ` · faltan ${report.pending}: pide el informe otra vez para calcularlas` : ''}.
        {' '}«Separa» = en qué parte de los pares (una ganadora, una perdedora) la ganadora tiene el valor mayor; 50% es no distinguirlas.
      </div>
      {report.small_sample && (
        <div className="ux-banner ux-banner-warn ux-small">Muestra pequeña (menos de 30 trades o de 5 por grupo): el informe describe, no es evidencia.</div>
      )}
      {report.rows?.length > 0 && (
        <table className="ux-grid-table">
          <thead><tr><th>Medida</th><th>Grupo</th><th>Ganadoras (mediana)</th><th>Perdedoras (mediana)</th><th>Separa</th><th /></tr></thead>
          <tbody>
            {report.rows.slice(0, 15).map(row => (
              <tr key={row.key}>
                <td>{row.label}</td><td>{row.group}</td><td>{value(row.first_median)}</td><td>{value(row.second_median)}</td>
                <td>{Math.round(row.share * 100)}%</td><td>{row.clear ? <b className="ux-up">más que el azar</b> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {report.rule && <RuleReport rule={report.rule} />}
    </div>
  );
}
