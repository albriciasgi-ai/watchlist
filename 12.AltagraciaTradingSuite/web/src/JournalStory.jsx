// El informe nuevo del journal, arriba de Informes (03/12/2026, el prototipo D que eligió el usuario: A, B y C unidos,
// «más bonito e inspirador»; lienzo https://claude.ai/artifact/Q2JTKMtWUmwNVdxUnYCjZM). De arriba abajo: el periodo en una
// frase con su curva, las estrategias como un semáforo (un clic abre su diagnóstico), el viaje de los trades en cuatro
// momentos con preguntas numeradas, y «Qué hacer ahora». Cada dato una vez; las tablas de siempre quedan en «Ver el detalle».
// Las cuentas están en journalStory.js. Los colores salen del estilo elegido (variables --ux-*), sin CSS nuevo.
import React, { useMemo, useState } from 'react';
import { SEM_GREEN, SEM_MIDDLE } from './semMap.js';
import { blockNames, useInsight } from './JournalInsights.jsx';
import { crowdLanes, rWord } from './journalInsights.js';
import {
  brakeWords, conditionRows, conditionWords, costDots, crowdWords, dumbbells, equityCurve, funnelSegments, liquidationWords,
  nextSteps, plural, regimeShort, regimeWords, ringDash, separationRows, stopSquares, stopWords, strategyCards, cellTone,
  verdictParts,
} from './journalStory.js';
import { shortDate } from './ux.js';

const SHADOW = '0 1px 2px var(--ux-shadow), 0 6px 20px var(--ux-shadow)';
const soft = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, var(--ux-card))`;
const TONE = { up: 'var(--ux-up)', down: 'var(--ux-down)', none: 'var(--ux-line-soft)' };
const TONE_TEXT = { up: 'var(--ux-up-text)', down: 'var(--ux-down-text)' };
export const LIGHT = {
  go: { color: SEM_GREEN, word: 'va bien' },
  check: { color: SEM_MIDDLE, word: 'revisar' },
  few: { color: 'var(--ux-faint)', word: 'falta muestra' },
};
const STOP_LOOK = { 'en contra': ['var(--ux-up)', 'bien cortado: siguió en contra'], objetivo: ['var(--ux-warn)', 'barrido: luego fue al objetivo'],
  'de lado': ['var(--ux-faint)', 'de lado'] };

const box = (extra = {}) => ({ background: 'var(--ux-card)', borderRadius: 16, boxShadow: SHADOW, padding: 20, display: 'flex', flexDirection: 'column',
  gap: 14, minWidth: 0, boxSizing: 'border-box', ...extra });
const Eyebrow = ({ children, color = 'var(--ux-accent-text)' }) => (
  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color }}>{children}</span>
);
const Muted = ({ children, style }) => <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--ux-muted)', ...style }}>{children}</div>;
const Answer = ({ children }) => <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>{children}</div>;
const Waiting = ({ what }) => <Muted>Calculando {what}…</Muted>;

function Heading({ eyebrow, title, children, id }) {
  return (
    <div id={id} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 20 }}>{title}</b>
        {children}
      </div>
    </div>
  );
}

function Question({ n, title }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ flex: 'none', width: 20, height: 20, borderRadius: '50%', background: 'var(--ux-accent)', color: 'var(--ux-on-accent)', fontSize: 11,
        fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
      <b style={{ fontSize: 13 }}>{title}</b>
    </div>
  );
}

/** Una barra que sale del centro: left y width en px sobre un ancho de 2 × half */
function CenterBar({ bar, half = 120, tone, faded = false, height = 10 }) {
  return (
    <div style={{ position: 'relative', width: 2 * half, height, flex: 'none', background: 'var(--ux-well)', borderRadius: height / 2 }}>
      <div style={{ position: 'absolute', left: half, top: -2, bottom: -2, width: 1, background: 'var(--ux-faint)' }} />
      <div style={{ position: 'absolute', top: 1, height: height - 2, borderRadius: (height - 2) / 2, left: bar.left, width: bar.width,
        background: TONE[tone], opacity: faded ? 0.5 : 1 }} />
    </div>
  );
}

const Icon = ({ children, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
    strokeLinejoin="round">{children}</svg>
);
const ICONS = {
  before: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" fill="currentColor" /></>,
  enter: <path d="M4 12h12M12 6l6 6-6 6" />,
  open: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  exit: <path d="M6 21V4M6 4h11l-2 4 2 4H6" />,
  brake: <path d="M4 5h16l-6 8v5l-4 2v-7z" />,
  lesson: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z" />,
  backtest: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" />,
  wait: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
};
const IconTile = ({ name }) => (
  <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--ux-accent-soft)', color: 'var(--ux-accent-text)', display: 'flex',
    alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Icon>{ICONS[name]}</Icon></span>
);

// ---------- arriba: la frase, la curva y cuatro cifras ----------
function Hero({ parts, curve, closed, signals, periodLabel, small }) {
  const p = curve.path;
  return (
    <div style={box({ flexDirection: 'row', flexWrap: 'wrap', gap: 28, alignItems: 'center', padding: '26px 28px', borderRadius: 20 })}>
      <div style={{ flex: '1 1 380px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Eyebrow>TU PERIODO EN UNA FRASE · {String(periodLabel || '').toUpperCase()}</Eyebrow>
        <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.22, letterSpacing: '-0.01em' }}>
          {parts.map((x, i) => <span key={i} style={x.tone ? { color: TONE_TEXT[x.tone] } : undefined}>{x.t}</span>)}
        </div>
        <Muted>
          {plural(closed, 'trade cerrado', 'trades cerrados')}{signals ? ` y ${plural(signals, 'señal', 'señales')} de la central` : ''}.
          {small ? ' Muestra pequeña: describe lo que pasó, todavía no prueba nada.' : ''}
        </Muted>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
          {[['js-strategies', 'Tus estrategias'], ['js-journey', 'El viaje de tus trades'], ['js-next', 'Qué hacer ahora']].map(([id, text], i) => (
            <button key={id} type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              style={{ fontSize: 12, padding: '6px 12px', borderRadius: 999, border: 0, cursor: 'pointer',
                background: i === 0 ? 'var(--ux-accent)' : 'var(--ux-accent-soft)', color: i === 0 ? 'var(--ux-on-accent)' : 'var(--ux-accent-text)' }}>
              {text}
            </button>
          ))}
        </div>
      </div>
      <div style={{ flex: '1 1 420px', minWidth: 0, maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <b style={{ fontSize: 36, lineHeight: 1, color: curve.total >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{rWord(curve.total, 1)}</b>
          <span style={{ fontSize: 12, color: 'var(--ux-muted)' }}>en {plural(curve.n, 'trade', 'trades')} con R, uno tras otro</span>
        </div>
        {p ? (
          <svg viewBox="0 0 560 190" style={{ width: '100%', height: 'auto' }} role="img" aria-label="R acumulado trade a trade en el periodo">
            <path d={p.area} fill={curve.total >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} fillOpacity="0.1" />
            <line x1="0" x2="560" y1={p.zero} y2={p.zero} stroke="var(--ux-faint)" strokeDasharray="4 4" />
            <path d={p.line} fill="none" stroke={curve.total >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx={p.endX - 4} cy={p.endY} r="5" fill={curve.total >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} stroke="var(--ux-card)" strokeWidth="2" />
          </svg>
        ) : <Muted>Sin trades cerrados con R en este periodo.</Muted>}
      </div>
    </div>
  );
}

function Tiles({ curve, green, judged }) {
  const ring = ringDash(curve.wins, curve.n);
  const tile = (children) => (
    <div style={box({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 14 })}>{children}</div>
  );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
      {tile(<>
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="30" fill="none" stroke="var(--ux-well)" strokeWidth="8" />
          <circle cx="36" cy="36" r="30" fill="none" stroke="var(--ux-up)" strokeWidth="8" strokeLinecap="round"
            strokeDasharray={`${ring.on.toFixed(1)} ${ring.circ.toFixed(1)}`} transform="rotate(-90 36 36)" />
          <text x="36" y="41" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--ux-text)">{curve.n ? Math.round((100 * curve.wins) / curve.n) : 0}%</text>
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column' }}><b style={{ fontSize: 15 }}>{curve.wins} de {curve.n}</b><span style={{ fontSize: 12, color: 'var(--ux-muted)' }}>trades ganaron</span></div>
      </>)}
      {tile(<div style={{ display: 'flex', flexDirection: 'column' }}>
        <b style={{ fontSize: 24, color: curve.pnl >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{curve.pnl >= 0 ? '+' : '−'}{Math.abs(curve.pnl).toFixed(2)}</b>
        <span style={{ fontSize: 12, color: 'var(--ux-muted)' }}>USDT de P&amp;L neto</span>
      </div>)}
      {tile(<div style={{ display: 'flex', flexDirection: 'column' }}>
        <b style={{ fontSize: 24, color: curve.drawdown > 0 ? 'var(--ux-down-text)' : 'var(--ux-text)' }}>{curve.drawdown > 0 ? `−${curve.drawdown.toFixed(1)} R` : '0 R'}</b>
        <span style={{ fontSize: 12, color: 'var(--ux-muted)' }}>la peor caída desde un máximo</span>
      </div>)}
      {tile(<div style={{ display: 'flex', flexDirection: 'column' }}>
        <b style={{ fontSize: 24 }}>{judged === null ? '…' : `${green} de ${judged}`}</b>
        <span style={{ fontSize: 12, color: 'var(--ux-muted)' }}>estrategias en verde</span>
      </div>)}
    </div>
  );
}

// ---------- las estrategias ----------
function Legend() {
  const dot = (color) => <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: color, marginRight: 5 }} />;
  return (
    <span style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--ux-muted)' }}>
      <span>{dot(SEM_GREEN)}va bien</span><span>{dot(SEM_MIDDLE)}revisar</span><span>{dot('var(--ux-faint)')}menos de 10: falta muestra</span>
      <span>· un clic abre su diagnóstico</span>
    </span>
  );
}

export function RegimeStrip({ cells, height = 8 }) {
  return (
    <div style={{ display: 'flex', gap: 3 }}>
      {cells.map(c => {
        const look = cellTone(c);
        return <span key={c.name} title={`${regimeShort(c.name)}: ${c.n ? `${rWord(c.avg)} por señal en ${c.n}` : 'sin señales'}`}
          style={{ flex: 1, height, borderRadius: 3, background: c.n ? soft(TONE[look.tone], Math.round(look.alpha * 100)) : 'var(--ux-well)' }} />;
      })}
    </div>
  );
}

function StrategyCard({ card, on, onPick }) {
  const light = LIGHT[card.light];
  const p = card.curve;
  return (
    <button type="button" onClick={onPick} aria-pressed={on}
      style={{ ...box({ padding: 16, gap: 8, textAlign: 'left', cursor: 'pointer', border: 0, font: 'inherit', color: 'var(--ux-text)' }),
        outline: on ? '2px solid var(--ux-accent)' : '2px solid transparent' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}>
        <span style={{ width: 12, height: 12, borderRadius: '50%', background: light.color, flex: 'none' }} />
        <b className="ux-ellipsis" style={{ fontSize: 13.5 }} title={card.name}>{card.name}</b>
        <span style={{ marginLeft: 'auto', flex: 'none', fontSize: 10.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
          background: soft(light.color, 16), color: 'var(--ux-text)' }}>{light.word}</span>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
        <b style={{ fontSize: 22, color: (card.big ?? 0) >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{rWord(card.big)}</b>
        <span style={{ fontSize: 11.5, color: 'var(--ux-muted)' }}>{card.bigWord}</span>
      </div>
      {p ? (
        <svg viewBox="0 0 240 46" preserveAspectRatio="none" style={{ width: '100%', height: 46 }} aria-hidden="true">
          <line x1="0" x2="240" y1={p.zero} y2={p.zero} stroke="var(--ux-line)" strokeDasharray="3 3" />
          <path d={p.line} fill="none" stroke={p.last >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : <div style={{ height: 46, display: 'flex', alignItems: 'center', fontSize: 11.5, color: 'var(--ux-faint)' }}>{card.central ? 'sin señales en vivo' : 'no es de la central'}</div>}
      <RegimeStrip cells={card.regime} />
      <span style={{ fontSize: 11.5, color: 'var(--ux-muted)' }}>
        {card.liveN ? `${plural(card.liveN, 'señal', 'señales')} · ` : ''}{plural(card.realN, 'trade real', 'trades reales')}
      </span>
    </button>
  );
}

function StrategyDetail({ card, onOnly, onLesson }) {
  const light = LIGHT[card.light];
  const names = useMemo(() => blockNames(card.blockDoc), [card.blockDoc]);
  const maxAvg = Math.max(0.5, ...card.regime.filter(c => c.n).map(c => Math.abs(c.avg)));
  return (
    <div style={box({ flexDirection: 'row', flexWrap: 'wrap', gap: 24, padding: '22px 24px', borderRadius: 20 })}>
      <div style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ width: 14, height: 14, borderRadius: '50%', background: light.color }} />
          <b style={{ fontSize: 18 }}>{card.name}</b>
          <span style={{ fontSize: 11.5, padding: '2px 10px', borderRadius: 999, background: soft(light.color, 16), fontWeight: 700 }}>{light.word}</span>
          {card.backtest && (
            <span style={{ marginLeft: 'auto', fontSize: 12, color: card.backtest.has ? 'var(--ux-muted)' : 'var(--ux-warn-text)' }}>
              {card.backtest.has ? `backtest: ${card.backtest.state}` : 'sin backtest'}
            </span>
          )}
        </div>
        {card.words.map((w, i) => <span key={i} style={{ fontSize: 13, lineHeight: 1.5 }}>• {w}</span>)}
        {card.liveCum.length > 1 && <BigCurve values={card.liveCum} />}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
          <button type="button" className="ux-btn ux-btn-sm ux-btn-primary" onClick={() => onOnly(card.key)}>Solo esta en el detalle</button>
          {card.central && <button type="button" className="ux-btn ux-btn-sm" onClick={() => onLesson(card)}>Escribir una lección</button>}
        </div>
      </div>
      <div style={{ flex: '0 1 460px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <b style={{ fontSize: 12.5 }}>R por señal según el mercado de 4 h</b>
          {card.regime.map(c => {
            const w = c.n ? Math.min(1, Math.abs(c.avg) / maxAvg) * 85 : 0;
            return (
              <div key={c.name} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}>
                <span style={{ width: 128, flex: 'none' }}>{regimeShort(c.name)}</span>
                <CenterBar bar={{ left: c.avg >= 0 ? 85 : 85 - w, width: c.n ? Math.max(2, w) : 0 }} half={85} tone={c.avg >= 0 ? 'up' : 'down'} />
                <b style={{ width: 66, flex: 'none', textAlign: 'right', whiteSpace: 'nowrap' }}>{c.n ? rWord(c.avg) : '—'}</b>
                <span style={{ color: 'var(--ux-muted)', fontSize: 11, whiteSpace: 'nowrap' }}>{c.n ? plural(c.n, 'señal', 'señales') : ''}</span>
              </div>
            );
          })}
        </div>
        {card.blocks.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <b style={{ fontSize: 12.5 }}>¿Qué bloque sobra? Gana reciente contra viejo</b>
            {card.blocks.map((b, i) => (
              <div key={b.uid} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }} title={names[b.uid] || b.label}>
                <span className="ux-ellipsis" style={{ flex: '1 1 0' }}>{names[b.uid] || `Bloque ${i + 1}`}</span>
                <span style={{ flex: 'none' }}>reciente <b>{b.freshRate === null ? '—' : `${Math.round(b.freshRate * 100)} %`}</b></span>
                <span style={{ flex: 'none' }}>viejo <b>{b.staleRate === null ? '—' : `${Math.round(b.staleRate * 100)} %`}</b></span>
                <span style={{ flex: 'none', width: 88, textAlign: 'right', color: b.verdict === 'decides' ? 'var(--ux-up-text)' : b.verdict === 'idle' ? 'var(--ux-warn-text)' : 'var(--ux-muted)' }}>
                  {b.verdict === 'decides' ? 'decide' : b.verdict === 'idle' ? 'puede sobrar' : 'sin comparar'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BigCurve({ values }) {
  const vals = values;
  const lo = Math.min(0, ...vals);
  const hi0 = Math.max(0, ...vals);
  const hi = hi0 === lo ? lo + 1 : hi0;
  const y = (v) => 6 + ((hi - v) / (hi - lo)) * 138;
  const line = `M0,${y(0).toFixed(1)} ${vals.map((v, i) => `L${(((i + 1) / vals.length) * 560).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}`;
  const last = vals[vals.length - 1];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <svg viewBox="0 0 560 150" style={{ width: '100%', maxWidth: 560, height: 'auto' }} role="img" aria-label="R acumulado de sus señales en vivo">
        <line x1="0" x2="560" y1={y(0)} y2={y(0)} stroke="var(--ux-line)" strokeDasharray="4 3" />
        <path d={line} fill="none" stroke={last >= 0 ? 'var(--ux-up)' : 'var(--ux-down)'} strokeWidth="2.5" />
      </svg>
      <span style={{ fontSize: 11.5, color: 'var(--ux-muted)' }}>Sus señales en vivo, simuladas con su salida, una tras otra.</span>
    </div>
  );
}

// ---------- el viaje ----------
function Stage({ icon, step, title, big, bigWord, children }) {
  return (
    <div style={box()}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <IconTile name={icon} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--ux-muted)' }}>MOMENTO {step}</span>
          <b style={{ fontSize: 16 }}>{title}</b>
        </div>
        <div style={{ marginLeft: 'auto', textAlign: 'right', display: 'flex', flexDirection: 'column', maxWidth: 230 }}>
          <b style={{ fontSize: 24, lineHeight: 1.1, color: 'var(--ux-accent-text)' }}>{big}</b>
          <span style={{ fontSize: 11.5, color: 'var(--ux-muted)' }}>{bigWord}</span>
        </div>
      </div>
      <div style={{ height: 1, background: 'var(--ux-line)' }} />
      {children}
    </div>
  );
}

function Before({ report }) {
  const rows = conditionRows(report?.rule);
  const sep = separationRows(report?.rows, report?.threshold, 5, 100);
  return (
    <>
      <Question n={1} title="¿Qué cambió el resultado al decidir?" />
      {rows.map(c => (
        <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 12 }}>{c.label}</span>
          {[['con', c.with, false], ['sin', c.without, true]].map(([w, x, faded]) => (
            <div key={w} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11, color: 'var(--ux-muted)' }}>
              <span style={{ width: 24 }}>{w}</span>
              <CenterBar bar={x} tone={x.v >= 0 ? 'up' : 'down'} faded={faded} />
              <b style={{ color: 'var(--ux-text)', width: 64 }}>{rWord(x.v)}</b><span>{plural(x.n, 'trade', 'trades')}</span>
            </div>
          ))}
        </div>
      ))}
      <Answer>{conditionWords(rows)}</Answer>
      <Question n={2} title="¿Qué medida separa ganadoras de perdedoras?" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', gap: 8, fontSize: 10.5, color: 'var(--ux-muted)' }}>
          <span style={{ flex: '0 0 40%' }} />
          <div style={{ flex: '1 1 0', display: 'flex', justifyContent: 'space-between' }}><span>perdedoras más alto</span><span>ganadoras más alto</span></div>
        </div>
        {sep.rows.map(r => (
          <div key={r.label} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12 }}
            title={`Ganadoras ${r.winners ?? '—'} · perdedoras ${r.losers ?? '—'} (medianas)`}>
            <span className="ux-ellipsis" style={{ flex: '0 0 40%' }}>{r.label}</span>
            <div style={{ position: 'relative', flex: '1 1 0', height: 16 }}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 7, height: 2, background: 'var(--ux-well)' }} />
              {sep.band && <div style={{ position: 'absolute', left: `${sep.band.left}%`, width: `${sep.band.width}%`, top: 2, height: 12, borderRadius: 3, background: 'var(--ux-well)' }} />}
              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 1, background: 'var(--ux-faint)' }} />
              <div style={{ position: 'absolute', left: `calc(${r.x}% - 6px)`, top: 2, width: 12, height: 12, borderRadius: '50%', background: TONE[r.tone],
                boxShadow: r.clear ? '0 0 0 2px var(--ux-card), 0 0 0 4px var(--ux-accent)' : 'none' }} />
            </div>
          </div>
        ))}
      </div>
      <Muted>
        {sep.rows.some(r => r.clear)
          ? `«${sep.rows.find(r => r.clear).label}» separa más que el azar (con anillo). La franja gris es «no las distingue».`
          : 'Ninguna separa más que el azar todavía: la franja gris es «no las distingue».'}
      </Muted>
    </>
  );
}

function Enter({ signals, entry }) {
  const f = funnelSegments(signals?.groups);
  const c = costDots(entry?.rows, 100);
  const color = { sent: 'var(--ux-accent)', skipped: SEM_MIDDLE, none: 'var(--ux-faint)' };
  return (
    <>
      <Question n={3} title="¿Qué me costaron los frenos de la central?" />
      {f.total ? (
        <>
          <div style={{ display: 'flex', height: 30, borderRadius: 8, overflow: 'hidden' }}>
            {f.segs.map(s => (
              <div key={s.name} title={`${s.name}: ${s.n} · ${s.done ? rWord(s.sum_r, 1) : 'sin cerrar'}`}
                style={{ flex: `${s.n} 1 0`, minWidth: 0, background: color[s.kind], borderRight: '2px solid var(--ux-card)', color: '#FFFFFF',
                  fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{s.n}</div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '4px 16px' }}>
            {f.segs.map(s => (
              <div key={s.name} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, minWidth: 0 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: color[s.kind], flex: 'none' }} />
                <span className="ux-ellipsis" style={{ flex: '1 1 0' }} title={s.name}>{s.name}</span>
                <span style={{ color: 'var(--ux-muted)', flex: 'none' }}>{s.n}</span>
                <b style={{ width: 62, flex: 'none', textAlign: 'right', color: s.sum_r >= 0 ? 'var(--ux-up-text)' : 'var(--ux-down-text)' }}>{s.done ? rWord(s.sum_r, 1) : '—'}</b>
              </div>
            ))}
          </div>
          <Muted>Cada número: cuántas señales; a la derecha, cuánto habrían dado (o dieron) con su salida.</Muted>
          <Answer>{brakeWords(signals.groups)}</Answer>
        </>
      ) : <Muted>Sin señales de la central en este periodo.</Muted>}
      <Question n={4} title="¿Entré a buen precio?" />
      {c ? (
        <>
          <div style={{ position: 'relative', height: 36 }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 16, height: 1, background: 'var(--ux-line)' }} />
            <div style={{ position: 'absolute', left: `${c.zero}%`, top: 0, bottom: 0, width: 1, background: 'var(--ux-faint)' }} />
            <div style={{ position: 'absolute', left: `${c.x(entry.summary.avg)}%`, top: -2, bottom: -2, width: 2, background: 'var(--ux-accent)' }} />
            {c.dots.map((d, i) => (
              <div key={i} style={{ position: 'absolute', left: `calc(${d.x}% - 5px)`, top: 4 + d.row * 9, width: 10, height: 10, borderRadius: '50%',
                background: TONE[d.tone], opacity: 0.8 }} />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--ux-muted)' }}><span>← peor precio</span><span>mejor que el cierre de la señal →</span></div>
          <Answer>
            En {plural(entry.summary.n, 'orden', 'órdenes')} de la central, <b>{rWord(entry.summary.avg)} {entry.summary.avg >= 0 ? 'mejor' : 'peor'}</b> que el
            cierre de la señal en promedio (línea azul). Las que tardaron más de 30 s: {rWord(entry.summary.slow_avg)}.
          </Answer>
        </>
      ) : <Muted>Sin órdenes de la central unidas a su trade en este periodo.</Muted>}
    </>
  );
}

function Open({ exc, crowd }) {
  const d = dumbbells(exc?.rows, 100, 150);
  const now = Date.now();
  const spans = crowd?.spans || [];
  const from = Math.max(now - 4 * 86400000, spans.length ? Math.min(...spans.map(s => s.opened_at)) : now - 86400000);
  const L = crowdLanes(spans, from, now, 100);
  const laneH = 9;
  const lanes = [...L.Buy.map(s => ({ ...s, y: s.lane })), ...L.Sell.map(s => ({ ...s, y: L.BuyLanes + 1 + s.lane }))];
  const height = (L.BuyLanes + 1 + L.SellLanes) * (laneH + 2);
  return (
    <>
      <Question n={5} title="¿Cuánto dejé en la mesa?" />
      {d ? (
        <>
          <div style={{ position: 'relative', height: 150, marginLeft: 30 }}>
            {d.refs.map(r => (
              <React.Fragment key={r.v}>
                <div style={{ position: 'absolute', left: 0, right: 0, top: r.y, borderTop: r.v === 0 ? '1px solid var(--ux-faint)' : '1px dashed var(--ux-line)' }} />
                <span style={{ position: 'absolute', left: -30, top: r.y - 7, fontSize: 10, color: 'var(--ux-muted)' }}>{r.v > 0 ? `+${r.v}R` : `${r.v}R`}</span>
              </React.Fragment>
            ))}
            {d.bars.map(b => (
              <React.Fragment key={b.id}>
                <div title={`${b.symbol} · salió ${rWord(b.r)} · lo mejor ${rWord(b.best)} · lo peor ${rWord(b.worst)}`}
                  style={{ position: 'absolute', left: `calc(${b.x}% - 1.5px)`, top: b.top, height: Math.max(2, b.bottom - b.top), width: 3, borderRadius: 2, background: 'var(--ux-control)' }} />
                <div style={{ position: 'absolute', left: `calc(${b.x}% - 5px)`, top: b.exit - 5, width: 10, height: 10, borderRadius: '50%', background: TONE[b.tone],
                  border: '1.5px solid var(--ux-card)', boxSizing: 'border-box', pointerEvents: 'none' }} />
              </React.Fragment>
            ))}
          </div>
          <Answer>
            Cada barra va de lo peor a lo mejor del trade; el punto es dónde salió. <b>{exc.summary.never_half}</b> nunca llegaron a +0.5 R a favor y{' '}
            <b>{exc.summary.lost_after_1r}</b> perdieron después de ir +1 R.
          </Answer>
        </>
      ) : <Muted>Sin trades cerrados con su recorrido en este periodo.</Muted>}
      <Question n={6} title="¿Cuántas posiciones tenía a la vez?" />
      {lanes.length ? (
        <>
          <div style={{ position: 'relative', height, background: 'var(--ux-well)', borderRadius: 8, overflow: 'hidden' }}>
            {lanes.map(s => (
              <div key={s.trade_id} title={`${s.symbol} · ${s.side === 'Buy' ? 'larga' : 'corta'} · ${s.r === null ? 'abierta' : rWord(s.r)}`}
                style={{ position: 'absolute', left: `${s.x}%`, width: `${s.w}%`, top: 2 + s.y * (laneH + 2), height: laneH, borderRadius: 3,
                  background: s.r === null ? 'var(--ux-accent)' : s.r > 0 ? 'var(--ux-up)' : 'var(--ux-down)', opacity: 0.8 }} />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--ux-muted)' }}>
            <span>arriba largas, abajo cortas · desde {shortDate(from)}</span><span>ahora</span>
          </div>
        </>
      ) : null}
      <Answer>{crowdWords(crowd)}</Answer>
    </>
  );
}

function Exit({ stops, liq }) {
  const squares = stopSquares(stops?.rows);
  const s = liq?.summary;
  const rate = (w, n) => (n ? w / n : 0);
  return (
    <>
      <Question n={7} title="¿Mis stops están bien puestos?" />
      {squares.length ? (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {squares.map(x => <span key={x.id} title={`${x.symbol.replace(/USDT$/, '')} · ${STOP_LOOK[x.result][1]} · ${rWord(x.r)}`}
              style={{ width: 26, height: 26, borderRadius: 6, background: STOP_LOOK[x.result][0] }} />)}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--ux-muted)' }}>
            {Object.values(STOP_LOOK).map(([color, word]) => (
              <span key={word}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: color, marginRight: 4 }} />{word}</span>
            ))}
          </div>
        </>
      ) : null}
      <Answer>{stopWords(stops?.summary)}</Answer>
      <Question n={8} title="¿Ayudó el imán de las liquidaciones?" />
      {s?.n ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
          {[['más por delante', s.ahead_wins, s.ahead_n], ['más por detrás', s.behind_wins, s.behind_n]].map(([w, a, n]) => (
            <div key={w} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ width: 110 }}>{w}</span>
              <div style={{ width: 160, height: 10, background: 'var(--ux-well)', borderRadius: 5 }}>
                <div style={{ width: `${rate(a, n) * 100}%`, height: 10, borderRadius: 5, background: 'var(--ux-up)' }} />
              </div>
              <b>{n ? `${Math.round(rate(a, n) * 100)} %` : '—'}</b><span style={{ color: 'var(--ux-muted)' }}>ganaron, de {n}</span>
            </div>
          ))}
        </div>
      ) : null}
      <Muted>{liquidationWords(s)}</Muted>
    </>
  );
}

// ---------- qué hacer ahora ----------
function NextCards({ steps, onAct }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
      {steps.map(s => (
        <div key={s.kind} style={box({ padding: 18, gap: 10 })}>
          <IconTile name={s.kind} />
          <b style={{ fontSize: 15 }}>{s.title}</b>
          <span style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--ux-muted)' }}>{s.text}</span>
          <button type="button" className="ux-link" style={{ alignSelf: 'flex-start', marginTop: 'auto', fontSize: 13, fontWeight: 600, padding: 0 }}
            onClick={() => onAct(s)}>{s.button} →</button>
        </div>
      ))}
    </div>
  );
}

const q = (path, days) => `/api/journal/insights/${path}?days=${days}`;

/**
 * days: los del periodo; trades: los del journal en el periodo (los cerrados cuentan); report: el informe de ganadoras de
 * todos los trades (null mientras llega); onDetail(tab, prefill): abre «Ver el detalle» en esa parte del seguimiento;
 * onOnly(key): el detalle solo con esa estrategia
 */
export default function JournalStory({ days, trades, report, periodLabel, onDetail, onOnly }) {
  const [backtest] = useInsight(q('backtest', days));
  const [regime] = useInsight(q('regime', days));
  const [blocks] = useInsight(q('blocks', days));
  const [stops] = useInsight(q('stops', days));
  const [signals] = useInsight(q('signals', days));
  const [crowd] = useInsight(q('crowding', Math.min(days, 30)));
  const [exc] = useInsight(q('excursions', days));
  const [liq] = useInsight(q('liquidations', days));
  const [entry] = useInsight(q('entry-costs', days));
  const [pick, setPick] = useState(null);

  const curve = useMemo(() => equityCurve(trades), [trades]);
  // Las tarjetas no esperan al informe de ganadoras (lo lento: calcula las medidas que falten): sin él salen con lo en vivo,
  // y los trades reales de cada estrategia se suman cuando llega
  const reportOk = !!(report && !report.error);
  const strategiesReady = !!(backtest.data && regime.data && blocks.data && stops.data);
  const { cards, others } = useMemo(() => (strategiesReady
    ? strategyCards({ report: reportOk ? report : { groups: [] }, backtest: backtest.data, regime: regime.data, blocks: blocks.data, stops: stops.data })
    : { cards: [], others: 0 }), [strategiesReady, reportOk, report, backtest.data, regime.data, blocks.data, stops.data]);
  const parts = strategiesReady && reportOk ? verdictParts(cards, regime.data)
    : [{ t: report?.error ? 'El informe no llegó: la respuesta del periodo queda para después.' : 'Armando la respuesta del periodo…' }];
  const steps = useMemo(() => (strategiesReady && reportOk && signals.data ? nextSteps({ signals: signals.data, cards }) : []), [strategiesReady, reportOk, signals.data, cards]);
  const nSignals = (signals.data?.groups || []).reduce((s, g) => s + g.n, 0);
  const chosen = cards.find(c => c.key === pick) || cards[0] || null;
  const judged = cards.filter(c => c.light !== 'few').length;
  const small = curve.n < 30;
  const rule = report?.rule?.overall;
  const sumOf = (s, k) => s?.data?.summary?.[k];

  const lesson = (card) => onDetail('lecciones', { text: `${card.name}: no entrar cuando…`, strategy: card.key });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <Hero parts={parts} curve={curve} closed={(trades || []).filter(t => t.status === 'closed').length} signals={nSignals} periodLabel={periodLabel} small={small} />
      <Tiles curve={curve} green={cards.filter(c => c.light === 'go').length} judged={strategiesReady && reportOk ? judged : null} />

      <Heading id="js-strategies" eyebrow="TUS ESTRATEGIAS" title="¿Cuál me da dinero, y dónde?"><Legend /></Heading>
      {!strategiesReady ? <Waiting what="tus estrategias" /> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
            {cards.map(c => <StrategyCard key={c.key} card={c} on={chosen?.key === c.key} onPick={() => setPick(c.key)} />)}
            <div style={{ border: '1.5px dashed var(--ux-control)', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--ux-muted)' }}>
              <b style={{ color: 'var(--ux-text)', fontSize: 13 }}>Cómo leer una tarjeta</b>
              <span>La cifra grande: R por señal en vivo (o por trade real, si no es de la central).</span>
              <span>La curva: sus señales en vivo, una tras otra.</span>
              <span>La tira: el mercado de 4 h, de tendencia a favor a en contra; verde gana, rojo pierde.</span>
              {others > 0 && <span>{plural(others, 'trade', 'trades')} de otros orígenes (anterior, externa…) cuentan arriba, sin tarjeta.</span>}
            </div>
          </div>
          {chosen && <StrategyDetail card={chosen} onOnly={onOnly} onLesson={lesson} />}
        </>
      )}

      <Heading id="js-journey" eyebrow="EL VIAJE DE TUS TRADES" title="Qué pasó antes, al entrar, mientras estaba abierto y al salir" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: 16 }}>
        <Stage icon="before" step={1} title="Antes de entrar" big={rule?.n ? `${Math.round(rule.win_rate * 100)} %` : '—'}
          bigWord={rule?.n ? `de acierto en ${plural(rule.n, 'trade', 'trades')} con la lectura de la regla` : 'sin lecturas de la regla todavía'}>
          {reportOk ? <Before report={report} /> : report?.error ? <Muted>El informe no llegó: {report.error}</Muted>
            : <Waiting what="lo que leía la regla (las medidas que falten se calculan ahora; puede tardar unos minutos)" />}
        </Stage>
        <Stage icon="enter" step={2} title="Al entrar" big={nSignals || '—'}
          bigWord={nSignals ? (() => { const f = funnelSegments(signals.data.groups); return `señales: ${f.sent} al bot, ${f.skipped} frenadas, ${f.alone} solo avisaron`; })() : 'señales de la central'}>
          {signals.data && entry.data ? <Enter signals={signals.data} entry={entry.data} /> : <Waiting what="las señales y las entradas" />}
        </Stage>
        <Stage icon="open" step={3} title="Mientras está abierto" big={sumOf(exc, 'never_half') ?? '—'}
          bigWord={exc.data ? `nunca llegaron a +0.5 R; ${sumOf(exc, 'lost_after_1r')} perdieron tras ir +1 R` : 'el recorrido de cada trade'}>
          {exc.data && crowd.data ? <Open exc={exc.data} crowd={crowd.data} /> : <Waiting what="el recorrido de cada trade" />}
        </Stage>
        <Stage icon="exit" step={4} title="Al salir" big={stops.data ? `${sumOf(stops, 'swept')} de ${sumOf(stops, 'n')}` : '—'}
          bigWord="stops barridos: el precio volvió y llegó al objetivo">
          {stops.data && liq.data ? <Exit stops={stops.data} liq={liq.data} /> : <Waiting what="lo que pasó tras cada stop" />}
        </Stage>
      </div>

      <Heading id="js-next" eyebrow="QUÉ HACER AHORA" title="Pasos para mejorar lo que viene" />
      {steps.length ? <NextCards steps={steps} onAct={(s) => onDetail(s.tab, s.prefill || null)} /> : <Waiting what="los pasos" />}
    </div>
  );
}
