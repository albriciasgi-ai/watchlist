import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../../config.js';
import { tones, Heading } from './ReportParts.jsx';
import { regimeSentence } from './mesa.js';

/**
 * La pestaña Régimen empieza por lo que está en la mesa (03/12/2026, prototipo G del lienzo
 * https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL): en qué mercado de 4 horas cayó cada trade de su corrida a la vista
 * (rango, subida o bajada; volatilidad alta o baja) y cómo le fue en cada uno. Con una estrategia de la cocina, un botón
 * suma ese mercado a su contexto en «Armar», donde se cuenta sin gastar.
 */

const SMALL = 30;
const fmt = (v) => (v === null || v === undefined ? '—' : `${v > 0 ? '+' : ''}${Number(v).toFixed(2)}`);
const NAMES = { rango: 'Rango', subida: 'Subida', bajada: 'Bajada', alta: 'Volatilidad alta', baja: 'Volatilidad baja' };

function Bar({ label, n, r, top }) {
  const t = tones();
  const w = Math.min(50, (Math.abs(r || 0) / (top || 1)) * 50);
  const good = (r || 0) >= 0;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '112px minmax(0, 1fr) 80px', gap: 8, alignItems: 'center', fontSize: 12, opacity: n < SMALL ? 0.5 : 1 }}>
      <span>{label}</span>
      <div style={{ position: 'relative', height: 14, background: t.soft, borderRadius: 3 }}>
        <span style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: t.faint }} />
        <span style={{ position: 'absolute', left: `${good ? 50 : 50 - w}%`, width: `${w}%`, top: 2, height: 10, borderRadius: 2, background: good ? t.goodBar : t.badBar }} />
      </div>
      <span style={{ textAlign: 'right', fontWeight: 600, color: good ? t.good : t.bad }}>{fmt(r)} R <span style={{ color: t.muted, fontWeight: 400 }}>· {n}</span></span>
    </div>
  );
}

export default function MesaRegime({ run, name, onUse }) {
  const t = tones();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setData(null);
    setError('');
    if (!run?.id) return undefined;
    let alive = true;
    fetch(`${API_BASE_URL}/api/tester/result/${run.id}/regimes`).then(r => r.json())
      .then(answer => { if (!alive) return; if (answer.success) setData(answer); else setError(answer.message || 'No se pudo leer el régimen'); })
      .catch(e => alive && setError(e.message));
    return () => { alive = false; };
  }, [run?.id]);
  if (!run) {
    return (
      <div className="rt-note" style={{ marginBottom: 10 }}>
        Arriba de todo saldría en qué mercado gana lo que está en la mesa: para eso, ábrela en «Informe» con una fase corrida.
      </div>
    );
  }
  const trend = (data?.trend || []).filter(row => row.label in NAMES);
  const vol = (data?.vol || []).filter(row => row.label in NAMES);
  const top = Math.max(0.1, ...[...trend, ...vol].map(row => Math.abs(row.avgR)));
  const kitchen = !!run.rule?.kitchen;
  return (
    <div style={{ marginBottom: 12 }}>
      <Heading sub={`${name} · fase ${run.phase} · ${run.summary?.n ?? 0} trades, por el mercado de 4 horas al conocerse la señal. Con menos de ${SMALL} trades, tenue.`}>
        ¿En qué mercado gana?
      </Heading>
      {error && <div className="rt-warn">{error}</div>}
      {!data && !error && <div className="rt-note">Leyendo el régimen de cada trade…</div>}
      {data && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
          <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', color: t.muted, fontWeight: 700 }}>Tendencia de 4 horas</span>
            {trend.map(row => <Bar key={row.label} label={NAMES[row.label]} n={row.n} r={row.avgR} top={top} />)}
            <span style={{ fontSize: 12, color: t.ink, lineHeight: 1.45 }}>{regimeSentence(trend, NAMES, SMALL)}</span>
          </div>
          <div style={{ border: `1px solid ${t.line}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', color: t.muted, fontWeight: 700 }}>Volatilidad</span>
            {vol.map(row => <Bar key={row.label} label={NAMES[row.label]} n={row.n} r={row.avgR} top={top} />)}
            <span style={{ fontSize: 12, color: t.ink, lineHeight: 1.45 }}>{regimeSentence(vol, NAMES, SMALL)}</span>
          </div>
        </div>
      )}
      {data && kitchen && onUse && (
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="rt-btn" onClick={() => onUse({ trend: 'rango', vol: 'any' })}>Sumar «mercado de 4 h en rango» al contexto</button>
            <button type="button" className="rt-btn" onClick={() => onUse({ trend: 'tendencia', vol: 'any' })}>Sumar «en tendencia a favor»</button>
          </div>
          <div className="rt-note" style={{ margin: 0 }}>
            Se abre en «Armar» como un cambio sin guardar de la estrategia: ahí se cuenta sin gastar nada. Filtrar por mercado es otra regla, que se vuelve a probar desde la fase 1.
          </div>
        </div>
      )}
    </div>
  );
}
