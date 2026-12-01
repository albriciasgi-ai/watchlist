// El Resumen y los Días del Journal (29/11/2026, fase 3 del rediseño): las cifras del periodo, el P&L acumulado y por
// día, el calendario del mes, por origen y por moneda, la distribución de R y la lista de días. Las cuentas están en
// journalView.js; aquí solo se dibujan. Las gráficas son SVG propios, con los colores del estilo.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { R_BINS, dailySeries, dayTotals, groupTotals, monthCalendar, originKey, rHistogram, summaryStats } from './journalView.js';
import { dayMonth, fixed, originInfo, rText, signed, tone } from './ux.js';
import { EmptyState, Sparkline } from './uxParts.jsx';
import { IconCalendar } from './uxIcons.jsx';

/** El ancho de un elemento, al día cuando cambia el tamaño de la ventana */
export function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

const dayLabel = (day) => `${Number(day.slice(8, 10))}/${Number(day.slice(5, 7))}`;

/** P&L acumulado (línea) y de cada día (barras), con la mayor caída sombreada. mode: 'usd' o 'r' */
function PnlChart({ series, mode, drawdown, height = 196 }) {
  const [ref, width] = useWidth();
  const pad = { l: 44, r: 8, t: 8, b: 20 };
  const key = mode === 'r' ? ['r', 'cumR'] : ['pnl', 'cum'];
  const values = series.flatMap(d => [d[key[0]], d[key[1]]]);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const w = Math.max(0, width - pad.l - pad.r);
  const h = height - pad.t - pad.b;
  const slot = series.length ? w / series.length : 0;
  const y = (v) => pad.t + h * (1 - (v - lo) / span);
  const x = (i) => pad.l + slot * (i + 0.5);
  const ticks = [lo, lo + span / 3, lo + (2 * span) / 3, hi].map(v => Number(v.toFixed(mode === 'r' ? 1 : 0)));
  const ddFrom = drawdown ? series.findIndex(d => d.day >= drawdown.fromDay) : -1;
  const ddTo = drawdown ? series.findIndex(d => d.day >= drawdown.toDay) : -1;
  const labelEvery = Math.max(1, Math.ceil(series.length / Math.max(1, Math.floor(w / 46))));
  return (
    <div ref={ref} className="ux-chart">
      {width > 0 && series.length > 0 && (
        <svg width={width} height={height} role="img" aria-label="P&L acumulado y por día">
          {ticks.map((v, i) => (
            <g key={i}>
              <line x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} stroke="var(--ux-line-soft)" />
              <text x={pad.l - 6} y={y(v) + 3} textAnchor="end" className="ux-axis">{mode === 'r' ? `${v}R` : v}</text>
            </g>
          ))}
          {drawdown && ddTo >= 0 && (
            <rect x={pad.l + slot * Math.max(0, ddFrom)} width={Math.max(slot, slot * (ddTo - Math.max(0, ddFrom) + 1))} y={pad.t} height={h}
              fill="var(--ux-down)" opacity="0.08"><title>Mayor caída</title></rect>
          )}
          <line x1={pad.l} x2={width - pad.r} y1={y(0)} y2={y(0)} stroke="var(--ux-control)" />
          {series.map((d, i) => {
            const v = d[key[0]];
            const top = Math.min(y(v), y(0));
            return (
              <rect key={d.day} x={x(i) - Math.max(2, slot * 0.32)} width={Math.max(3, slot * 0.64)} y={top} height={Math.max(1, Math.abs(y(v) - y(0)))}
                rx="1.5" fill={v >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} opacity="0.55">
                <title>{`${dayLabel(d.day)}: ${mode === 'r' ? rText(v) : `${signed(v)} USDT`} · ${d.n} trade(s)`}</title>
              </rect>
            );
          })}
          <polyline fill="none" stroke={series[series.length - 1][key[1]] >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="2" strokeLinejoin="round"
            points={series.map((d, i) => `${x(i)},${y(d[key[1]])}`).join(' ')} />
          {series.map((d, i) => (i % labelEvery === 0 || i === series.length - 1) && (
            <text key={`l${d.day}`} x={x(i)} y={height - 5} textAnchor="middle" className="ux-axis">{dayLabel(d.day)}</text>
          ))}
        </svg>
      )}
    </div>
  );
}

/** Unas barras horizontales con el cero a la izquierda (o en medio, si hay negativos) */
function GroupBars({ rows, render }) {
  const max = Math.max(1e-9, ...rows.map(r => Math.abs(r.pnl)));
  const hasNeg = rows.some(r => r.pnl < 0);
  const zero = hasNeg ? 30 : 0;
  return (
    <div className="ux-col ux-gap-8">
      {rows.map(r => {
        const share = Math.abs(r.pnl) / max;
        const width = (hasNeg && r.pnl < 0 ? zero : 100 - zero) * share;
        return (
          <div key={r.key} className="ux-group-row">
            {render(r)}
            <span className="ux-group-bar">
              {hasNeg && <span className="ux-group-zero" style={{ left: `${zero}%` }} />}
              <span className={`ux-group-fill ${r.pnl >= 0 ? 'up' : 'down'}`}
                style={r.pnl >= 0 ? { left: `${zero}%`, width: `${width}%` } : { left: `${zero - width}%`, width: `${width}%` }} />
            </span>
            <b className={`ux-right ux-tone-${tone(r.pnl)}`}>{signed(r.pnl)}</b>
          </div>
        );
      })}
    </div>
  );
}

function RHistogramChart({ hist, height = 150 }) {
  const [ref, width] = useWidth();
  const max = Math.max(1, ...hist.counts);
  const pad = { l: 6, r: 6, t: 14, b: 18 };
  const w = Math.max(0, width - pad.l - pad.r);
  const slot = w / hist.counts.length;
  const h = height - pad.t - pad.b;
  return (
    <div ref={ref} className="ux-chart">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Distribución de R">
          {hist.counts.map((c, i) => {
            const bh = (c / max) * h;
            const negative = R_BINS[i][1] <= 0;
            return (
              <g key={i}>
                <rect x={pad.l + slot * i + 3} width={Math.max(2, slot - 6)} y={pad.t + h - bh} height={Math.max(c ? 2 : 0, bh)} rx="2"
                  fill={negative ? 'var(--ux-down)' : 'var(--ux-up)'} opacity="0.7"><title>{`${hist.labels[i]} R: ${c} trade(s)`}</title></rect>
                {c > 0 && <text x={pad.l + slot * (i + 0.5)} y={pad.t + h - bh - 3} textAnchor="middle" className="ux-axis">{c}</text>}
                <text x={pad.l + slot * (i + 0.5)} y={height - 5} textAnchor="middle" className="ux-axis">{hist.labels[i]}</text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/** El calendario del mes, con el total de cada semana. big: el de la pestaña «Días» */
export function MonthCalendar({ month, days, today, big = false, onPick = null, selected = null }) {
  const cal = useMemo(() => monthCalendar(month.y, month.m, days), [month.y, month.m, days]);
  const intensity = (pnl) => 0.1 + 0.3 * Math.min(1, Math.abs(pnl) / cal.max);
  return (
    <div className={`ux-cal ${big ? 'big' : ''}`}>
      {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => <span key={d} className="ux-cal-head">{d}</span>)}
      <span className="ux-cal-head ux-strong">Semana</span>
      {cal.weeks.map((week, i) => (
        <React.Fragment key={i}>
          {week.days.map(cell => {
            const t = cell.total;
            const style = t ? { background: `color-mix(in srgb, var(${t.pnl >= 0 ? '--ux-up' : '--ux-down'}) ${Math.round(intensity(t.pnl) * 100)}%, transparent)` } : null;
            return (
              <button key={cell.day} type="button" disabled={!t || !onPick}
                className={`ux-cal-day ${cell.inMonth ? '' : 'out'} ${t ? 'has' : ''} ${cell.day === today ? 'today' : ''} ${selected === cell.day ? 'on' : ''}`}
                style={style} onClick={() => t && onPick?.(cell.day)}
                title={t ? `${cell.day}: ${signed(t.pnl)} USDT · ${t.n} trade(s) · ${t.wins} ganan` : cell.day}>
                <span className="ux-cal-num">{cell.d}</span>
                {t && <span className={`ux-cal-pnl ux-tone-${tone(t.pnl)}`}>{signed(t.pnl, big ? 2 : 1)}</span>}
                {t && big && <span className="ux-cal-sub">{t.n} trade{t.n === 1 ? '' : 's'} · {t.wins} ganan</span>}
              </button>
            );
          })}
          <span className="ux-cal-week">
            {week.n ? <><b className={`ux-tone-${tone(week.pnl)}`}>{signed(week.pnl, 1)}</b><span>{week.n} tr</span></> : <span className="ux-faint">—</span>}
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

const UNIT_MODES = [['usd', 'USDT'], ['r', 'R']];

export default function JournalSummary({ closed, period, today, onDays }) {
  const [mode, setMode] = useState('usd');
  const stats = useMemo(() => summaryStats(closed), [closed]);
  const days = useMemo(() => dayTotals(closed), [closed]);
  const series = useMemo(() => dailySeries(days), [days]);
  const byOrigin = useMemo(() => groupTotals(closed, originKey), [closed]);
  const bySymbol = useMemo(() => groupTotals(closed, t => t.symbol), [closed]);
  const hist = useMemo(() => rHistogram(closed), [closed]);
  const month = period.month || { y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 };
  const monthName = new Date(Date.UTC(month.y, month.m, 15)).toLocaleString('es-CO', { month: 'long', timeZone: 'UTC' });
  const monthInfo = useMemo(() => monthCalendar(month.y, month.m, days), [month.y, month.m, days]);
  if (!closed.length) {
    return (
      <div className="ux-scroll">
        <EmptyState icon={IconCalendar} title={`Sin trades cerrados · ${period.label.toLowerCase()}`}
          text="Los cierres llegan de Bybit. Elige otro periodo, quita los filtros o pide los cierres ahora." />
      </div>
    );
  }
  const dd = stats.drawdown;
  const drawdown = dd ? { ...dd, fromDay: dd.from ? days.find(d => d.trades.some(t => t.closed_at === dd.from))?.day || days[0].day : days[0].day, toDay: days.find(d => d.trades.some(t => t.closed_at === dd.to))?.day } : null;
  const maxAvg = Math.max(stats.avgWin || 0, Math.abs(stats.avgLoss || 0)) || 1;
  return (
    <div className="ux-scroll ux-journal-summary">
      <div className="ux-kpis ux-kpis-6">
        <div className="ux-card ux-kpi ux-kpi-spark">
          <div className="ux-col ux-gap-4">
            <span className="ux-label">P&L neto</span>
            <span className={`ux-big ux-tone-${tone(stats.net)}`}>{signed(stats.net)}</span>
            <span className="ux-small ux-muted">USDT · {stats.n} trades</span>
          </div>
          <Sparkline values={stats.equity} tone={tone(stats.net)} area width={78} height={34} label="P&L acumulado" />
        </div>
        <div className="ux-card ux-kpi ux-kpi-spark">
          <div className="ux-col ux-gap-4">
            <span className="ux-label">Acierto</span>
            <span className="ux-big">{stats.winRate === null ? '—' : `${fixed(stats.winRate * 100, 1)}%`}</span>
            <span className="ux-small ux-muted"><b className="ux-up">{stats.wins}</b> ganan · <b className="ux-down">{stats.losses}</b> pierden</span>
          </div>
          <svg width="40" height="40" viewBox="0 0 36 36" role="img" aria-label={`Acierto ${Math.round((stats.winRate || 0) * 100)}%`}>
            <circle cx="18" cy="18" r="14" fill="none" stroke="var(--ux-down-bar)" strokeWidth="5" />
            <circle cx="18" cy="18" r="14" fill="none" stroke="var(--ux-up)" strokeWidth="5" strokeDasharray={`${(stats.winRate || 0) * 88} 88`} transform="rotate(-90 18 18)" />
          </svg>
        </div>
        <div className="ux-card ux-kpi">
          <span className="ux-label">Factor de beneficio</span>
          <span className="ux-big">{stats.profitFactor === null ? '—' : stats.profitFactor === Infinity ? '∞' : fixed(stats.profitFactor)}</span>
          <span className="ux-small ux-muted">{signed(stats.gains)} / {signed(stats.lossSum)}</span>
        </div>
        <div className="ux-card ux-kpi">
          <span className="ux-label">Ganancia y pérdida media</span>
          <div className="ux-avg-row"><b className="ux-up">{stats.avgWin === null ? '—' : signed(stats.avgWin)}</b>
            <span className="ux-meter ux-grow"><span className="ux-meter-fill up" style={{ width: `${((stats.avgWin || 0) / maxAvg) * 100}%` }} /></span></div>
          <div className="ux-avg-row"><b className="ux-down">{stats.avgLoss === null ? '—' : signed(stats.avgLoss)}</b>
            <span className="ux-meter ux-grow"><span className="ux-meter-fill down" style={{ width: `${(Math.abs(stats.avgLoss || 0) / maxAvg) * 100}%` }} /></span></div>
          <span className="ux-small ux-muted">relación {stats.ratio === null ? '—' : fixed(stats.ratio)}</span>
        </div>
        <div className="ux-card ux-kpi ux-kpi-spark">
          <div className="ux-col ux-gap-4">
            <span className="ux-label">R por trade</span>
            <span className={`ux-big ux-tone-${tone(stats.avgR)}`}>{stats.avgR === null ? '—' : rText(stats.avgR)}</span>
            <span className="ux-small ux-muted">{signed(stats.sumR, 1)} R en {stats.nR} con SL</span>
          </div>
          <Sparkline values={stats.equityR} tone={tone(stats.sumR)} width={70} height={34} label="R acumulado" />
        </div>
        <div className="ux-card ux-kpi">
          <span className="ux-label">Mayor caída</span>
          <span className={`ux-big ${dd ? 'ux-down' : ''}`}>{dd ? signed(-dd.amount) : '0.00'}</span>
          <span className="ux-small ux-muted">
            {!dd ? 'Sin caídas en el periodo'
              : `USDT · ${dd.from && dayMonth(dd.from) === dayMonth(dd.to) ? `el ${dayMonth(dd.to)}` : `${dd.from ? `del ${dayMonth(dd.from)}` : 'desde el comienzo'} al ${dayMonth(dd.to)}`} · ${rText(dd.r, 1)}`}
          </span>
        </div>
      </div>

      <div className="ux-journal-row">
        <section className="ux-card ux-section ux-span-2" aria-label="P&L acumulado y por día">
          <div className="ux-row ux-gap-12 ux-wrap">
            <h2 className="ux-h2">P&L acumulado y por día</h2>
            <span className="ux-legend"><span className="ux-legend-line" />acumulado</span>
            <span className="ux-legend"><span className="ux-legend-box up" /><span className="ux-legend-box down" />cada día</span>
            {dd && <span className="ux-legend"><span className="ux-legend-box dd" />mayor caída</span>}
            <span className="ux-grow" />
            <div className="ux-segmented ux-segmented-sm">
              {UNIT_MODES.map(([id, text]) => <button key={id} type="button" className={mode === id ? 'on' : ''} onClick={() => setMode(id)}>{text}</button>)}
            </div>
          </div>
          <PnlChart series={series} mode={mode} drawdown={drawdown} />
        </section>
        <section className="ux-card ux-section" aria-label={`Calendario de ${monthName}`}>
          <div className="ux-row ux-gap-8">
            <h2 className="ux-h2 ux-capital">{monthName}</h2>
            <span className="ux-small ux-muted">
              <b className="ux-up">{monthInfo.winners}</b> días ganadores · <b className="ux-down">{monthInfo.losers}</b> perdedores
            </span>
            <span className="ux-grow" />
            <button type="button" className="ux-link ux-small" onClick={onDays}>Ver los días</button>
          </div>
          <MonthCalendar month={month} days={days} today={today} />
        </section>
      </div>

      <div className="ux-journal-row ux-journal-row-3">
        <section className="ux-card ux-section" aria-label="Por origen">
          <div className="ux-row ux-gap-8"><h2 className="ux-h2">Por origen</h2><span className="ux-small ux-muted">quién abrió el trade</span></div>
          <GroupBars rows={byOrigin} render={(g) => {
            const info = originInfo(g.sample.origin, g.sample.source, g.sample.origin === 'CENTRAL' ? g.sample.pattern : null);
            return (
              <span className="ux-col">
                <span className="ux-row ux-gap-6 ux-strong ux-ellipsis"><span className={`ux-tag-dot ux-c-${info.dot}`} />{g.key}</span>
                <span className="ux-small ux-muted">{g.n} trade{g.n === 1 ? '' : 's'} · {Math.round((g.wins / g.n) * 100)}%</span>
              </span>
            );
          }} />
          <span className="ux-small ux-muted ux-push-bottom">Externa: abierta en Bybit a mano o con otra app; sin SL no tiene R.</span>
        </section>
        <section className="ux-card ux-section" aria-label="Por moneda">
          <div className="ux-row ux-gap-8"><h2 className="ux-h2">Por moneda</h2><span className="ux-small ux-muted">neto de comisiones</span></div>
          <GroupBars rows={bySymbol.slice(0, 8)} render={(g) => (
            <span><b>{g.key.replace(/USDT$/, '')}</b> <span className="ux-small ux-muted">· {g.n} trade{g.n === 1 ? '' : 's'}</span></span>
          )} />
          {bySymbol.length > 8 && <span className="ux-small ux-muted">y {bySymbol.length - 8} monedas más</span>}
        </section>
        <section className="ux-card ux-section" aria-label="Distribución de R">
          <div className="ux-row ux-gap-8"><h2 className="ux-h2">Distribución de R</h2>
            <span className="ux-small ux-muted">{stats.nR} trades con SL{hist.none ? ` · ${hist.none} sin SL no entran` : ''}</span></div>
          <RHistogramChart hist={hist} />
        </section>
      </div>
    </div>
  );
}

/** La pestaña «Días»: el calendario grande y la lista de días del periodo. Un clic lleva a sus trades */
export function JournalDays({ closed, period, today, onPickDay }) {
  const days = useMemo(() => dayTotals(closed), [closed]);
  const month = period.month || { y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 };
  if (!closed.length) {
    return <div className="ux-scroll"><EmptyState icon={IconCalendar} title={`Sin trades cerrados · ${period.label.toLowerCase()}`} text="Elige otro periodo o quita los filtros." /></div>;
  }
  return (
    <div className="ux-scroll ux-days">
      <section className="ux-card ux-section ux-days-cal">
        <h2 className="ux-h2 ux-capital">{new Date(Date.UTC(month.y, month.m, 15)).toLocaleString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
        <MonthCalendar month={month} days={days} today={today} big onPick={onPickDay} />
        <span className="ux-small ux-muted">Un clic en un día abre sus trades. El color es más fuerte cuanto más ganó o perdió el día.</span>
      </section>
      <section className="ux-card ux-section ux-grow">
        <h2 className="ux-h2">Los días del periodo</h2>
        <table className="ux-grid-table ux-clickable">
          <thead><tr><th>Día</th><th>Trades</th><th>Ganan</th><th className="ux-right">P&L</th><th className="ux-right">R</th><th className="ux-right">Mejor</th><th className="ux-right">Peor</th></tr></thead>
          <tbody>
            {days.slice().reverse().map(d => {
              const pnls = d.trades.map(t => t.pnl || 0);
              return (
                <tr key={d.day} onClick={() => onPickDay(d.day)}>
                  <td>{d.day === today ? 'Hoy' : `${Number(d.day.slice(8, 10))}/${d.day.slice(5, 7)}`}</td>
                  <td>{d.n}</td><td>{d.wins} ({Math.round((d.wins / d.n) * 100)}%)</td>
                  <td className={`ux-right ux-tone-${tone(d.pnl)}`}><b>{signed(d.pnl)}</b></td>
                  <td className={`ux-right ux-tone-${tone(d.r)}`}>{d.withR ? rText(d.r) : '—'}</td>
                  <td className="ux-right ux-up">{signed(Math.max(...pnls))}</td>
                  <td className="ux-right ux-down">{signed(Math.min(...pnls))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
