import React from 'react';
import { tones, Heading } from './ReportParts.jsx';
import { elementLabel } from './elementLabels.js';
import { cutSentence, sepRows } from './mesa.js';

/**
 * La pestaña «Patrones» en gráficos (03/12/2026, prototipo E del lienzo https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL):
 * cuándo gana la estrategia (R por trade de cada corte desde el cero, con sus trades), qué había alrededor de la señal
 * (cada elemento con y sin él) y qué separa a ganadores de perdedores (las medidas desde el 50 %, con la franja del azar).
 * Lo de pocos trades va tenue. Las tablas de siempre siguen, plegadas, al final.
 */

const SMALL = 30;
const fmt = (v, d = 2) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${Number(v).toFixed(d)}`);

function Card({ title, children, sentence }) {
  const t = tones();
  return (
    <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', color: t.muted, fontWeight: 700 }}>{title}</span>
      {children}
      {sentence && <span style={{ fontSize: 12, color: t.ink, lineHeight: 1.45 }}>{sentence}</span>}
    </div>
  );
}

/** Una barra de R por trade desde el cero; la cifra de la derecha dice cuántos trades */
function RBar({ label, n, r, top }) {
  const t = tones();
  const w = Math.min(50, (Math.abs(r || 0) / (top || 1)) * 50);
  const good = (r || 0) >= 0;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr) 78px', gap: 8, alignItems: 'center', fontSize: 12, opacity: n < SMALL ? 0.5 : 1 }}
      title={n < SMALL ? `${n} trades: con menos de ${SMALL} puede ser suerte` : `${n} trades`}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: t.ink }}>{label}</span>
      <div style={{ position: 'relative', height: 14, background: t.soft, borderRadius: 3 }}>
        <span style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: t.faint }} />
        <span style={{ position: 'absolute', left: `${good ? 50 : 50 - w}%`, width: `${w}%`, top: 2, height: 10, borderRadius: 2, background: good ? t.goodBar : t.badBar }} />
      </div>
      <span style={{ textAlign: 'right', fontWeight: 600, color: good ? t.good : t.bad }}>{fmt(r)} R <span style={{ color: t.muted, fontWeight: 400 }}>· {n}</span></span>
    </div>
  );
}

function Cut({ title, rows, top, labels = false, names }) {
  if (!rows?.length || (rows.length === 1 && !rows[0].label)) return null;
  return (
    <Card title={title} sentence={cutSentence(rows, SMALL)}>
      {rows.map(row => <RBar key={row.label} label={labels ? elementLabel(row.label, names?.[row.label]) : row.label} n={row.n} r={row.avgR} top={top} />)}
    </Card>
  );
}

/** Cada elemento: un punto sin él y otro con él; la línea, lo que cambia */
function Forest({ rows, names }) {
  const t = tones();
  const lo = -1.5, hi = 2.5;
  const pos = (v) => ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * 100;
  return (
    <>
      <div style={{ display: 'flex', gap: 12, fontSize: 11, color: t.muted, flexWrap: 'wrap' }}>
        <span>○ sin el elemento</span><span style={{ color: t.good }}>● con él, mejor</span><span style={{ color: t.bad }}>● con él, peor</span><span>la cifra: trades con él</span>
      </div>
      {rows.map(row => {
        const a = row.without.avgR ?? 0, w = row.with.avgR ?? 0;
        const color = w > a ? t.goodBar : t.badBar;
        return (
          <div key={`${row.label}${row.against ? 'c' : ''}`} style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr) 36px', gap: 8, alignItems: 'center', fontSize: 12, opacity: row.with.n < 10 ? 0.6 : 1 }}
            title={`Con: ${row.with.n} trades, ${fmt(w)} R · sin: ${row.without.n} trades, ${fmt(a)} R`}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{elementLabel(row.label, names?.[row.label])}{row.against && <span style={{ color: t.muted }}> · en contra</span>}</span>
            <div style={{ position: 'relative', height: 16 }}>
              <span style={{ position: 'absolute', left: `${pos(0)}%`, top: 0, bottom: 0, width: 1, background: t.faint }} />
              <span style={{ position: 'absolute', left: `${Math.min(pos(a), pos(w))}%`, width: `${Math.abs(pos(w) - pos(a))}%`, top: 7, height: 2, background: color }} />
              <span style={{ position: 'absolute', left: `${pos(a)}%`, top: 3, width: 10, height: 10, marginLeft: -5, borderRadius: '50%', border: `2px solid ${t.faint}`, background: t.bg, boxSizing: 'border-box' }} />
              <span style={{ position: 'absolute', left: `${pos(w)}%`, top: 3, width: 10, height: 10, marginLeft: -5, borderRadius: '50%', background: color }} />
            </div>
            <span style={{ textAlign: 'right', color: t.muted }}>{row.with.n}</span>
          </div>
        );
      })}
      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr) 36px', gap: 8, fontSize: 10, color: t.muted }}>
        <span />
        <div style={{ position: 'relative', height: 12 }}>
          {[-1, 0, 1, 2].map(v => <span key={v} style={{ position: 'absolute', left: `${pos(v)}%`, transform: 'translateX(-50%)' }}>{v > 0 ? `+${v}` : v} R</span>)}
        </div>
        <span />
      </div>
    </>
  );
}

/** Cada medida: en cuántos pares ganador-perdedor el ganador tiene el valor mayor, desde el 50 %, con la franja del azar */
function Separation({ wl }) {
  const t = tones();
  const rows = sepRows(wl, 12);
  const span = 25;   // de 25 % a 75 %
  const band = Math.min(span, (wl.threshold || 0) * 100);
  return (
    <>
      {rows.map(row => {
        const d = (row.share - 0.5) * 100;
        const w = Math.min(50, (Math.abs(d) / span) * 50);
        return (
          <div key={row.key} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 110px', gap: 8, alignItems: 'center', fontSize: 12 }}
            title={`${row.group} · separa en el ${(row.share * 100).toFixed(0)} % de los pares${row.clear ? ': pasa el umbral del azar' : ''}`}>
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: row.clear ? 700 : 400 }}>{row.label}</span>
              <span style={{ fontSize: 11, color: t.muted }}>ganadores {Number(row.first_median).toFixed(2)} · perdedores {Number(row.second_median).toFixed(2)}</span>
            </span>
            <div style={{ position: 'relative', height: 14, background: t.soft, borderRadius: 3 }}>
              <span style={{ position: 'absolute', left: `${50 - (band / span) * 50}%`, width: `${(band / span) * 100}%`, top: 0, bottom: 0, background: `${t.faint}33` }} />
              <span style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: t.faint }} />
              <span style={{ position: 'absolute', left: `${d >= 0 ? 50 : 50 - w}%`, width: `${w}%`, top: 3, height: 8, borderRadius: 2, background: row.clear ? t.accent : d >= 0 ? `${t.goodBar}88` : `${t.badBar}88` }} />
            </div>
          </div>
        );
      })}
    </>
  );
}

export default function PatternsView({ result, names, tables }) {
  const t = tones();
  const b = result.breakdowns || {};
  const wl = result.winnersVsLosers;
  const cuts = ['year', 'side', 'hour', 'vpShape', 'vpShapeSide', 'vpOpen', 'combo', 'ruleElements'];
  const top = Math.max(0.1, ...cuts.flatMap(key => (Array.isArray(b[key]) ? b[key] : []).filter(r => r.avgR !== undefined).map(r => Math.abs(r.avgR || 0))));
  const around = [...(b.otherElements || []), ...(b.againstElements || []).map(row => ({ ...row, against: true }))]
    .filter(row => row.with?.n >= 3 && row.with?.avgR !== null && row.without?.avgR !== null)
    .sort((x, y) => (y.with.avgR - y.without.avgR) - (x.with.avgR - x.without.avgR)).slice(0, 12);
  const roomy = around.filter(row => row.with.n >= SMALL);
  const s = result.summary || {};
  return (
    <>
      <Heading sub={`${s.n} trades · ${fmt(s.avgR)} R por trade. Con menos de ${SMALL} trades, tenue: puede ser suerte.`}>¿Cuándo gana y cuándo pierde?</Heading>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10, marginBottom: 12 }}>
        <Cut title="Por año" rows={b.year} top={top} />
        <Cut title="Por lado" rows={b.side} top={top} />
        <Cut title="Por hora de entrada (UTC)" rows={b.hour} top={top} />
        <Cut title="Por forma del perfil de la sesión anterior" rows={b.vpShape} top={top} />
        <Cut title="Por forma del perfil y lado" rows={b.vpShapeSide} top={top} />
        <Cut title="Por apertura frente al valor anterior" rows={b.vpOpen} top={top} />
        <Cut title="Por combinación de elementos de la regla" rows={b.combo} top={top} labels names={names} />
      </div>
      {around.length > 0 && (
        <>
          <Heading sub="Elementos de order flow que no están en la estrategia y aparecieron en la ventana de la señal: R por trade con y sin ellos.">¿Qué había alrededor de la señal?</Heading>
          <Card title="Con y sin cada elemento"
            sentence={roomy.length
              ? `Con muestra (${SMALL} trades o más): ${roomy.map(row => `${elementLabel(row.label, names?.[row.label])} ${fmt(row.with.avgR)} R con él contra ${fmt(row.without.avgR)} sin él`).join('; ')}.`
              : `Ninguno aparece en ${SMALL} trades o más: son pistas, no filtros.`}>
            <Forest rows={around} names={names} />
          </Card>
          <div style={{ height: 12 }} />
        </>
      )}
      <Heading sub="Las medidas del Observador al entrar. La barra: en cuántos pares ganador-perdedor el ganador tiene el valor mayor (50 % es no distinguirlos).">¿Qué separa a los ganadores de los perdedores?</Heading>
      {!wl ? <div className="rt-note">Faltan trades con medidas (al menos 5 ganadores y 5 perdedores).</div> : (
        <Card title="Ganadores contra perdedores"
          sentence={wl.rows.some(row => row.clear)
            ? `Pasan el umbral del azar: ${wl.rows.filter(row => row.clear).map(row => row.label).join(', ')}. En la fase 1 sirve para proponer un filtro; hay que comprobarlo en la fase 2.`
            : 'La franja gris es lo que da el azar al mirar todas las medidas. Ninguna la pasa: ninguna separa con margen.'}>
          <Separation wl={wl} />
        </Card>
      )}
      <details className="rt-full" style={{ marginTop: 12 }}>
        <summary>Las tablas completas</summary>
        <div style={{ color: t.ink }}>{tables}</div>
      </details>
    </>
  );
}
