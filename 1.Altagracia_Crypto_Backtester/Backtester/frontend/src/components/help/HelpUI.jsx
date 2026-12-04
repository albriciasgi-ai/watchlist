/**
 * La ayuda dentro de la app (03/12/2026, fase 1 de docs/PLAN_MANUALES.md): el botón «?» de arriba a la derecha, el
 * panel con la página de la pantalla a la vista, el centro de ayuda con el buscador y el diagnóstico de problemas.
 * App 1 y la Suite usan esta misma pieza. Toma los colores del estilo elegido (THEME) y no usa hojas de estilo.
 * El tour (fase 5, 04/12/2026): globos sobre los elementos numerados de las capturas, la primera vez que se abre una
 * pantalla y con «Ver el tour» en el panel.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { THEME } from '../uiTheme.js';
import { useUiTheme } from '../useUiTheme.js';
import { CALLOUTS, parseInline } from './helpMarkdown.js';
import { APPS, KINDS, chapters, diagnose, inApp, linkTarget, pagesFor, search, tourFor } from './helpIndex.js';
import { HELP } from './helpContent.js';

const FONT = '"Segoe UI", system-ui, sans-serif';

const tone = () => ({
  bg: THEME.surface || '#FFFFFF',
  page: THEME.chartBg || '#FFFFFF',
  text: THEME.text || '#1F2328',
  muted: THEME.textMuted || '#5F6670',
  line: THEME.line || '#E4E7EC',
  hover: THEME.hover || '#F3F4F6',
  accent: THEME.accent || '#2962FF',
  accentSoft: THEME.accentSoft || '#EAF0FF',
  up: THEME.up || '#089981',
  down: THEME.down || '#F23645',
  dark: !!THEME.dark
});

/** Los colores de cada aviso, legibles en los estilos claros y en el oscuro */
const calloutTone = (kind, t) => {
  const base = kind === 'dinero' ? t.down : kind === 'cuidado' ? '#B7791F' : t.accent;
  return { border: base, bg: t.dark ? `${base}22` : `${base}14`, title: base };
};

export function HelpIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8" />
      <path d="M12 17h.01" />
    </svg>
  );
}

/** Una línea del manual: texto, negrita, código y enlaces */
function Inline({ text, onLink, t }) {
  return parseInline(text).map((piece, k) => {
    if (piece.t === 'b') return <b key={k}>{piece.v}</b>;
    if (piece.t === 'code') return <code key={k} style={{ fontFamily: 'Consolas, monospace', fontSize: '0.92em', background: t.hover, padding: '1px 4px', borderRadius: 4 }}>{piece.v}</code>;
    if (piece.t === 'link') {
      const target = linkTarget(piece.href);
      if (target.kind === 'url') return <a key={k} href={target.url} target="_blank" rel="noreferrer" style={{ color: t.accent }}>{piece.v}</a>;
      return (
        <button key={k} type="button" onClick={() => onLink?.(target)}
          style={{ border: 'none', background: 'none', padding: 0, color: t.accent, textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>
          {piece.v}
        </button>
      );
    }
    return <React.Fragment key={k}>{piece.v}</React.Fragment>;
  });
}

const Num = ({ n, t, size = 22 }) => (
  <span style={{ flexShrink: 0, width: size, height: size, borderRadius: size / 2, background: t.accent, color: '#FFFFFF', fontSize: size * 0.52, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
);

/** La captura con sus números encima, en el lugar que dice su .marks.json */
function Capture({ src, placed, alt, t }) {
  const [big, setBig] = useState(false);
  const [failed, setFailed] = useState(false);
  const width = placed?.ancho || 1366;
  const height = placed?.alto || 768;
  const marks = placed?.marcas || [];
  // Su lugar se reserva con su proporción (04/12/2026): si la imagen tarda o no carga, los números no se juntan en una
  // línea, y si falla lo dice con su dirección
  const image = (
    <div style={{ position: 'relative', width: '100%', aspectRatio: `${width} / ${height}`, lineHeight: 0, background: t.bg, borderRadius: 6 }}>
      <img src={src} alt={alt} onError={() => setFailed(true)} onLoad={() => setFailed(false)}
        style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', borderRadius: 6, border: `1px solid ${t.line}`, boxSizing: 'border-box' }} />
      {failed && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, lineHeight: 1.5, fontSize: 13, color: t.muted, textAlign: 'center' }}>
          No se pudo mostrar la captura ({src}). Recarga la página; si sigue, avisa con esta dirección.
        </div>
      )}
      {marks.map(mark => (
        <React.Fragment key={mark.n}>
          {mark.caja && (
            <span style={{
              position: 'absolute', left: `${(mark.caja[0] / width) * 100}%`, top: `${(mark.caja[1] / height) * 100}%`,
              width: `${(mark.caja[2] / width) * 100}%`, height: `${(mark.caja[3] / height) * 100}%`,
              border: `2px solid ${t.accent}`, borderRadius: 4, pointerEvents: 'none'
            }} />
          )}
          <span style={{ position: 'absolute', left: `${(mark.x / width) * 100}%`, top: `${(mark.y / height) * 100}%`, transform: 'translate(-50%, -50%)', boxShadow: '0 0 0 2px #FFFFFF', borderRadius: 12, lineHeight: 'normal' }}>
            <Num n={mark.n} t={t} size={big ? 26 : 20} />
          </span>
        </React.Fragment>
      ))}
    </div>
  );
  return (
    <>
      <button type="button" onClick={() => setBig(true)} title="Ver en grande"
        style={{ display: 'block', width: '100%', padding: 0, border: 'none', background: 'none', cursor: 'zoom-in' }}>{image}</button>
      {big && createPortal(
        <div role="dialog" aria-label="Captura en grande" onClick={() => setBig(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 100002, background: 'rgba(10,12,18,0.78)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, cursor: 'zoom-out' }}>
          <div style={{ width: 'min(1366px, 96vw)' }}>{image}</div>
        </div>,
        document.body
      )}
    </>
  );
}

/** Una página del manual */
export function PageView({ page, onLink, index = HELP }) {
  useUiTheme();
  const t = tone();
  if (!page) return null;
  const src = page.captura ? index.images[page.captura] : null;
  const placed = page.captura ? index.marks[page.captura] : null;
  const text = { fontSize: 14, lineHeight: 1.6, color: t.text };
  return (
    <article style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 12, color: t.muted }}>
        {APPS[page.app]}{page.capitulo ? ` › ${page.capitulo}` : ''} · {KINDS[page.tipo] || page.tipo}{page.duracion ? ` · ${page.duracion}` : ''} · al día el {page.actualizado.split('-').reverse().join('/')}
      </div>
      <h2 style={{ margin: 0, fontSize: 22, lineHeight: 1.25, color: t.text }}>{page.titulo}</h2>
      {page.captura && !src && (
        <div style={{ padding: 12, border: `1px dashed ${t.line}`, borderRadius: 8, fontSize: 13, color: t.muted }}>
          Captura pendiente: {page.captura}
        </div>
      )}
      {page.blocks.map((block, k) => {
        if (block.type === 'h') {
          const size = block.level === 1 ? 20 : block.level === 2 ? 17 : 15;
          return <h3 key={k} style={{ margin: '8px 0 0', fontSize: size, color: t.text }}><Inline text={block.text} onLink={onLink} t={t} /></h3>;
        }
        if (block.type === 'p') return <p key={k} style={{ margin: 0, ...text }}><Inline text={block.text} onLink={onLink} t={t} /></p>;
        if (block.type === 'ul' || block.type === 'ol') {
          const Tag = block.type;
          return <Tag key={k} style={{ margin: 0, paddingLeft: 22, ...text }}>{block.items.map((item, j) => <li key={j}><Inline text={item} onLink={onLink} t={t} /></li>)}</Tag>;
        }
        if (block.type === 'img') {
          const url = index.images[block.src];
          return url ? <Capture key={k} src={url} alt={block.alt} t={t} /> : <div key={k} style={{ fontSize: 13, color: t.muted }}>Imagen pendiente: {block.src}</div>;
        }
        if (block.type === 'marks') {
          const own = block.captura ? index.images[block.captura] : src;
          return (
            <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {own && <Capture src={own} placed={block.captura ? index.marks[block.captura] : placed} alt={page.titulo} t={t} />}
              {block.captura && !own && <div style={{ padding: 12, border: `1px dashed ${t.line}`, borderRadius: 8, fontSize: 13, color: t.muted }}>Captura pendiente: {block.captura}</div>}
              {block.items.map(item => (
                <div key={item.n} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', ...text }}>
                  <Num n={item.n} t={t} />
                  <span><Inline text={item.text} onLink={onLink} t={t} /></span>
                </div>
              ))}
            </div>
          );
        }
        if (block.type === 'callout') {
          const c = calloutTone(block.kind, t);
          return (
            <div key={k} style={{ borderRadius: 8, padding: '10px 12px', background: c.bg, border: `1px solid ${c.border}55` }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: c.title, marginBottom: 2 }}>{CALLOUTS[block.kind]}</div>
              <div style={text}><Inline text={block.text} onLink={onLink} t={t} /></div>
            </div>
          );
        }
        if (block.type === 'table') {
          const cell = { border: `1px solid ${t.line}`, padding: '5px 7px', textAlign: 'left', verticalAlign: 'top' };
          return (
            <div key={k} style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13, lineHeight: 1.45, color: t.text }}>
                {block.head && <thead><tr>{block.head.map((c, j) => <th key={j} style={{ ...cell, background: t.hover }}><Inline text={c} onLink={onLink} t={t} /></th>)}</tr></thead>}
                <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((c, j) => <td key={j} style={cell}><Inline text={c} onLink={onLink} t={t} /></td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'ficha') {
          return (
            <div key={k} style={{ borderRadius: 8, padding: '10px 12px', border: `1px solid ${t.line}` }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: t.muted, marginBottom: 4 }}>En la ficha rápida</div>
              <ul style={{ margin: 0, paddingLeft: 20, ...text }}>{block.items.map((item, j) => <li key={j}><Inline text={item} onLink={onLink} t={t} /></li>)}</ul>
            </div>
          );
        }
        return null;
      })}
    </article>
  );
}

const yesNo = { si: 'Sí', no: 'No' };

/** El recorrido de un síntoma: preguntas de sí o no hasta la causa */
export function DiagnoseView({ item, onLink }) {
  useUiTheme();
  const t = tone();
  const [answers, setAnswers] = useState([]);
  useEffect(() => { setAnswers([]); }, [item?.id]);
  if (!item) return null;
  const state = diagnose(item, answers);
  const q = item.preguntas[state.step];
  const btn = { minWidth: 96, height: 40, borderRadius: 8, border: `1px solid ${t.line}`, background: t.bg, color: t.text, font: 'inherit', fontSize: 14, fontWeight: 600, cursor: 'pointer' };
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 12, color: t.muted }}>{APPS[item.app]} · Diagnóstico</div>
      <h2 style={{ margin: 0, fontSize: 20, color: t.text }}>{item.sintoma}</h2>
      {answers.map((answer, k) => (
        <div key={k} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', borderRadius: 8, background: t.hover, fontSize: 13, color: t.text }}>
          <span style={{ color: t.up, fontWeight: 700 }}>✓</span>
          <span style={{ flex: 1 }}><Inline text={item.preguntas[k].pregunta} onLink={onLink} t={t} /></span>
          <b>{yesNo[answer]}</b>
        </div>
      ))}
      {!state.done && q && (
        <div style={{ padding: 14, borderRadius: 10, border: `2px solid ${t.accent}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Num n={state.step + 1} t={t} size={24} />
            <span style={{ fontSize: 15, fontWeight: 600, color: t.text, lineHeight: 1.4 }}><Inline text={q.pregunta} onLink={onLink} t={t} /></span>
          </div>
          {q.pista && <div style={{ fontSize: 13, color: t.muted, paddingLeft: 34 }}><Inline text={q.pista} onLink={onLink} t={t} /></div>}
          <div style={{ display: 'flex', gap: 8, paddingLeft: 34 }}>
            <button type="button" style={btn} onClick={() => setAnswers([...answers, 'si'])}>Sí</button>
            <button type="button" style={btn} onClick={() => setAnswers([...answers, 'no'])}>No</button>
          </div>
        </div>
      )}
      {state.found && (
        <div style={{ padding: 14, borderRadius: 10, background: t.dark ? `${t.up}22` : `${t.up}14`, border: `1px solid ${t.up}55` }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: t.up }}>CAUSA PROBABLE</div>
          <div style={{ fontSize: 15, fontWeight: 600, color: t.text, margin: '4px 0' }}><Inline text={state.found.causa} onLink={onLink} t={t} /></div>
          <div style={{ fontSize: 14, lineHeight: 1.55, color: t.text }}><Inline text={state.found.hacer} onLink={onLink} t={t} /></div>
        </div>
      )}
      {state.done && !state.found && (
        <div style={{ padding: 14, borderRadius: 10, border: `1px solid ${t.line}`, fontSize: 14, lineHeight: 1.55, color: t.text }}>
          <b>No es ninguna de estas.</b> Junta la captura de la pantalla, el registro del servidor (en la Suite, bandeja › «Registro del servidor»; en App 1, la ventana negra del backend) y qué hiciste justo antes, y pide ayuda. Nunca envíes tus claves.
        </div>
      )}
      {answers.length > 0 && (
        <button type="button" onClick={() => setAnswers([])} style={{ alignSelf: 'flex-start', border: 'none', background: 'none', color: t.accent, cursor: 'pointer', font: 'inherit', fontSize: 13, fontWeight: 600, padding: 0 }}>
          Empezar de nuevo
        </button>
      )}
    </section>
  );
}

const sideBtn = (t, on) => ({
  display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
  background: on ? t.accentSoft : 'transparent', color: on ? t.text : t.muted, fontWeight: on ? 600 : 400, font: 'inherit', fontSize: 13
});

/**
 * El centro de ayuda: el buscador, los capítulos de la app y el diagnóstico. asPage: ocupa su lugar en la página, sin
 * botón de cerrar; si no, se abre encima de todo y se cierra con × o Esc.
 */
export function HelpCenter({ app = 'app1', open = { kind: 'home' }, onClose, asPage = false, index = HELP }) {
  useUiTheme();
  const t = tone();
  const [which, setWhich] = useState(app);
  const [query, setQuery] = useState('');
  const [view, setView] = useState(open);
  useEffect(() => {
    if (asPage) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [asPage, onClose]);
  const found = useMemo(() => search(index, query, which), [index, query, which]);
  const groups = useMemo(() => chapters(index, which), [index, which]);
  const diags = index.diagnoses.filter(item => item.app === which || item.app === 'comun');
  const go = (target) => {
    if (target.kind === 'page' && index.byId[target.id]) setView({ kind: 'page', id: target.id });
    else if (target.kind === 'diag' && index.diagById[target.id]) setView({ kind: 'diag', id: target.id });
    else if (target.kind === 'center') setView({ kind: 'home' });
  };
  const home = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2 style={{ margin: 0, fontSize: 22, color: t.text }}>¿Qué necesitas?</h2>
      <p style={{ margin: 0, fontSize: 14, color: t.muted, lineHeight: 1.6 }}>
        Busca arriba, elige una página a la izquierda o, si algo falla, abre el diagnóstico. El manual va en español y
        funciona sin internet: es parte de la app.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
        {groups.flatMap(group => group.pages).filter(page => page.inicio || page.tipo === 'referencia').slice(0, 8).map(page => (
          <button key={page.id} type="button" onClick={() => setView({ kind: 'page', id: page.id })}
            style={{ textAlign: 'left', padding: 12, borderRadius: 10, border: `1px solid ${t.line}`, background: t.bg, color: t.text, cursor: 'pointer', font: 'inherit' }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{page.titulo}</div>
            <div style={{ fontSize: 12, color: t.muted, marginTop: 2 }}>{page.capitulo || APPS[page.app]}</div>
          </button>
        ))}
        {diags.length > 0 && (
          <button type="button" onClick={() => setView({ kind: 'diag', id: diags[0].id })}
            style={{ textAlign: 'left', padding: 12, borderRadius: 10, border: `1px solid ${t.down}55`, background: t.bg, color: t.text, cursor: 'pointer', font: 'inherit' }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Algo no funciona</div>
            <div style={{ fontSize: 12, color: t.muted, marginTop: 2 }}>{diags.length} problemas frecuentes, de la causa a la solución</div>
          </button>
        )}
      </div>
    </div>
  );
  const body = view.kind === 'page' ? <PageView page={index.byId[view.id]} onLink={go} index={index} />
    : view.kind === 'diag' ? <DiagnoseView item={index.diagById[view.id]} onLink={go} />
      : home;
  const frame = (
    <div role={asPage ? undefined : 'dialog'} aria-label="Centro de ayuda"
      style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: t.page, color: t.text, fontFamily: FONT }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderBottom: `1px solid ${t.line}`, background: t.bg, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15 }}>Centro de ayuda</b>
        <div style={{ display: 'flex', gap: 4 }}>
          {['app1', 'suite'].map(key => (
            <button key={key} type="button" onClick={() => { setWhich(key); setView({ kind: 'home' }); }}
              style={{ padding: '4px 10px', borderRadius: 6, border: `1px solid ${which === key ? t.accent : t.line}`, background: which === key ? t.accentSoft : t.bg, color: t.text, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>
              {APPS[key]}
            </button>
          ))}
        </div>
        <label style={{ flex: '1 1 260px', display: 'flex', alignItems: 'center', gap: 8, border: `1px solid ${t.line}`, borderRadius: 8, padding: '0 10px', height: 34, background: t.page }}>
          <span style={{ color: t.muted, display: 'inline-flex' }}><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6" /><path d="M13 13l5 5" /></svg></span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en el manual: «stop», «footprints», «Demo o Real»…" aria-label="Buscar en el manual"
            style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', color: t.text, font: 'inherit', fontSize: 14 }} />
        </label>
        {!asPage && (
          <button type="button" onClick={onClose} aria-label="Cerrar el centro de ayuda" title="Cerrar (Esc)"
            style={{ width: 34, height: 34, borderRadius: 8, border: `1px solid ${t.line}`, background: t.bg, color: t.text, cursor: 'pointer', fontSize: 18 }}>×</button>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <nav aria-label="Páginas del manual" style={{ width: 270, flexShrink: 0, overflowY: 'auto', borderRight: `1px solid ${t.line}`, padding: '12px 10px', background: t.bg }}>
          <button type="button" style={sideBtn(t, view.kind === 'home')} onClick={() => setView({ kind: 'home' })}>Inicio</button>
          {query.trim() && (
            <div style={{ margin: '10px 0' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: t.muted, padding: '0 10px 4px', letterSpacing: '0.04em' }}>RESULTADOS</div>
              {found.length === 0 && <div style={{ fontSize: 13, color: t.muted, padding: '0 10px' }}>Nada con esas palabras.</div>}
              {found.map(item => (
                <button key={`${item.kind}:${item.id}`} type="button" style={sideBtn(t, view.id === item.id)} onClick={() => setView({ kind: item.kind, id: item.id })}>
                  {item.kind === 'diag' ? '⚠ ' : ''}{item.titulo}
                </button>
              ))}
            </div>
          )}
          {groups.map(group => (
            <div key={group.name} style={{ margin: '10px 0' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: t.muted, padding: '0 10px 4px', letterSpacing: '0.04em' }}>{group.name.toUpperCase()}</div>
              {group.pages.map(page => (
                <button key={page.id} type="button" style={sideBtn(t, view.kind === 'page' && view.id === page.id)} onClick={() => setView({ kind: 'page', id: page.id })}>{page.titulo}</button>
              ))}
            </div>
          ))}
          {diags.length > 0 && (
            <div style={{ margin: '10px 0' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: t.muted, padding: '0 10px 4px', letterSpacing: '0.04em' }}>ALGO NO FUNCIONA</div>
              {diags.map(item => (
                <button key={item.id} type="button" style={sideBtn(t, view.kind === 'diag' && view.id === item.id)} onClick={() => setView({ kind: 'diag', id: item.id })}>{item.sintoma}</button>
              ))}
            </div>
          )}
        </nav>
        <main style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: '20px 28px' }}>
          <div style={{ maxWidth: 860 }}>{body}</div>
        </main>
      </div>
    </div>
  );
  if (asPage) return frame;
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 100000, display: 'flex' }}>{frame}</div>,
    document.body
  );
}

/** El panel de la derecha: la página de la pantalla a la vista, con las demás de esa pantalla */
export function HelpPanel({ app, screen, onClose, onCenter, onTour, index = HELP }) {
  useUiTheme();
  const t = tone();
  const { pages, exact } = useMemo(() => pagesFor(index, app, screen), [index, app, screen]);
  const [view, setView] = useState(() => (pages[0] ? { kind: 'page', id: pages[0].id } : null));
  useEffect(() => { setView(pages[0] ? { kind: 'page', id: pages[0].id } : null); }, [pages]);
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const go = (target) => {
    if (target.kind === 'center') onCenter?.({ kind: 'home' });
    else if (target.kind === 'page' && index.byId[target.id]) setView({ kind: 'page', id: target.id });
    else if (target.kind === 'diag' && index.diagById[target.id]) setView({ kind: 'diag', id: target.id });
  };
  const diags = index.diagnoses.filter(item => inApp({ app: item.app }, app));
  const pill = (on) => ({ padding: '3px 9px', borderRadius: 999, border: `1px solid ${on ? t.accent : t.line}`, background: on ? t.accentSoft : t.bg, color: t.text, cursor: 'pointer', font: 'inherit', fontSize: 12 });
  return createPortal(
    <aside role="dialog" aria-label="Ayuda de esta pantalla" data-help-ui="panel"
      style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(460px, 100vw)', zIndex: 99999, background: t.page, color: t.text, borderLeft: `1px solid ${t.line}`, boxShadow: '-8px 0 24px rgba(0,0,0,0.18)', display: 'flex', flexDirection: 'column', fontFamily: FONT }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: `1px solid ${t.line}`, background: t.bg }}>
        <span style={{ color: t.accent, display: 'inline-flex' }}><HelpIcon size={18} /></span>
        <b style={{ fontSize: 14, flex: 1 }}>Ayuda de esta pantalla</b>
        <button type="button" onClick={onClose} aria-label="Cerrar la ayuda" title="Cerrar (Esc)"
          style={{ width: 30, height: 30, borderRadius: 6, border: `1px solid ${t.line}`, background: t.bg, color: t.text, cursor: 'pointer', fontSize: 17 }}>×</button>
      </div>
      {pages.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 14px', borderBottom: `1px solid ${t.line}` }}>
          {pages.map(page => (
            <button key={page.id} type="button" style={pill(view?.kind === 'page' && view.id === page.id)} onClick={() => setView({ kind: 'page', id: page.id })}>{page.titulo}</button>
          ))}
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 16px' }}>
        {!exact && (
          <div style={{ fontSize: 13, color: t.muted, marginBottom: 12 }}>Esta pantalla todavía no tiene su página. Mientras tanto, lo general de la app:</div>
        )}
        {view?.kind === 'page' && <PageView page={index.byId[view.id]} onLink={go} index={index} />}
        {view?.kind === 'diag' && <DiagnoseView item={index.diagById[view.id]} onLink={go} />}
        {!view && <div style={{ fontSize: 14, color: t.muted }}>El manual de esta app todavía no tiene páginas.</div>}
      </div>
      <div style={{ display: 'flex', gap: 8, padding: '10px 14px', borderTop: `1px solid ${t.line}`, background: t.bg }}>
        <button type="button" onClick={() => onCenter?.({ kind: 'home' })}
          style={{ flex: 1, height: 36, borderRadius: 8, border: 'none', background: t.accent, color: '#FFFFFF', fontWeight: 600, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>Centro de ayuda</button>
        {onTour && (
          <button type="button" onClick={onTour}
            style={{ flex: 1, height: 36, borderRadius: 8, border: `1px solid ${t.line}`, background: t.bg, color: t.text, fontWeight: 600, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>Ver el tour</button>
        )}
        {diags.length > 0 && (
          <button type="button" onClick={() => onCenter?.({ kind: 'diag', id: diags[0].id })}
            style={{ flex: 1, height: 36, borderRadius: 8, border: `1px solid ${t.line}`, background: t.bg, color: t.text, fontWeight: 600, cursor: 'pointer', font: 'inherit', fontSize: 13 }}>Algo no funciona</button>
        )}
      </div>
    </aside>,
    document.body
  );
}

/**
 * El elemento de un paso del tour, como lo busca capturar.cjs: por selector CSS o por el comienzo de su texto (el más
 * chico), solo entre los visibles en la ventana. Devuelve su caja o null.
 */
export function findTarget(spec) {
  if (!spec || typeof document === 'undefined') return null;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'
      && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  };
  let list = [];
  try {
    if (spec.selector) list = [...document.querySelectorAll(spec.selector)];
    else if (spec.texto) {
      const tags = spec.etiqueta || 'button,a,label,select,span,div,h1,h2,h3,h4,b,strong,input';
      list = [...document.querySelectorAll(tags)].filter(el => (el.textContent || el.value || '').trim().startsWith(spec.texto));
      list.sort((a, b) => a.getBoundingClientRect().width * a.getBoundingClientRect().height - b.getBoundingClientRect().width * b.getBoundingClientRect().height);
    }
  } catch { return null; }
  // Lo de la ayuda (panel, centro, el propio tour) no cuenta
  list = list.filter(el => visible(el) && !el.closest('[data-help-ui]'));
  const el = list[spec.indice || 0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

/** Los globos del tour: uno por paso, sobre su elemento, con Anterior, Siguiente y Terminar (o Esc) */
export function HelpTour({ steps, onClose }) {
  useUiTheme();
  const t = tone();
  // Todos los pasos: uno cuyo elemento todavía no está a la vista sale centrado, con una nota
  const [list] = useState(() => steps || []);
  const [k, setK] = useState(0);
  const [box, setBox] = useState(null);
  useEffect(() => { if (!list.length) onClose?.(); }, [list, onClose]);
  useEffect(() => {
    const update = () => setBox(list[k] ? findTarget(list[k].spec) : null);
    update();
    const id = setInterval(update, 400);
    window.addEventListener('resize', update);
    return () => { clearInterval(id); window.removeEventListener('resize', update); };
  }, [k, list]);
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.();
      if (event.key === 'ArrowRight') setK(i => Math.min(i + 1, list.length - 1));
      if (event.key === 'ArrowLeft') setK(i => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list, onClose]);
  if (!list.length) return null;
  const step = list[k];
  const width = 320;
  const pad = 6;
  const below = box ? box.y + box.h + 190 < innerHeight : true;
  const top = box ? (below ? box.y + box.h + 12 : Math.max(8, box.y - 12 - 180)) : innerHeight / 2 - 90;
  const left = box ? Math.min(Math.max(8, box.x + box.w / 2 - width / 2), innerWidth - width - 8) : innerWidth / 2 - width / 2;
  const last = k === list.length - 1;
  const btn = (primary) => ({ height: 30, padding: '0 12px', borderRadius: 7, border: primary ? 'none' : `1px solid ${t.line}`, background: primary ? t.accent : t.bg, color: primary ? '#FFFFFF' : t.text, fontWeight: 600, cursor: 'pointer', font: 'inherit', fontSize: 12.5 });
  return createPortal(
    <div data-help-ui="tour" style={{ position: 'fixed', inset: 0, zIndex: 100001, pointerEvents: 'none', fontFamily: FONT }}>
      {box && (() => {
        // El fondo se oscurece con cuatro franjas alrededor del elemento, que queda a la vista y enmarcado
        const x0 = Math.max(0, box.x - pad);
        const y0 = Math.max(0, box.y - pad);
        const x1 = Math.min(innerWidth, box.x + box.w + pad);
        const y1 = Math.min(innerHeight, box.y + box.h + pad);
        const dim = { position: 'fixed', background: 'rgba(10,12,18,0.45)' };
        return (
          <>
            <div style={{ ...dim, left: 0, top: 0, width: '100vw', height: y0 }} />
            <div style={{ ...dim, left: 0, top: y1, width: '100vw', bottom: 0 }} />
            <div style={{ ...dim, left: 0, top: y0, width: x0, height: y1 - y0 }} />
            <div style={{ ...dim, left: x1, top: y0, right: 0, height: y1 - y0 }} />
            <div data-help-ui="tour-box" style={{ position: 'fixed', left: x0, top: y0, width: x1 - x0, height: y1 - y0, borderRadius: 8, border: `2px solid ${t.accent}` }} />
          </>
        );
      })()}
      <div role="dialog" aria-label="Tour de esta pantalla"
        style={{ position: 'fixed', left, top, width, pointerEvents: 'auto', background: t.page, color: t.text, borderRadius: 10, border: `1px solid ${t.line}`,
          boxShadow: '0 10px 30px rgba(0,0,0,0.28)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: t.muted }}>
          <Num n={step.n} t={t} size={20} />
          <span style={{ flex: 1 }}>{step.titulo} · {k + 1} de {list.length}</span>
          <button type="button" onClick={onClose} aria-label="Terminar el tour" title="Terminar (Esc)"
            style={{ width: 24, height: 24, borderRadius: 6, border: `1px solid ${t.line}`, background: t.bg, color: t.text, cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>×</button>
        </div>
        <div style={{ fontSize: 13.5, lineHeight: 1.5 }}><Inline text={step.text} onLink={() => {}} t={t} /></div>
        {!box && <div style={{ fontSize: 12, color: t.muted }}>No está a la vista ahora: puede estar más abajo, en otra pestaña o aparecer al abrir algo.</div>}
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          {k > 0 && <button type="button" style={btn(false)} onClick={() => setK(k - 1)}>Anterior</button>}
          <button type="button" style={btn(true)} onClick={() => (last ? onClose?.() : setK(k + 1))}>{last ? 'Terminar' : 'Siguiente'}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Un tour a la vez, aunque haya dos botones «?» montados (la barra común y el encabezado del gráfico) */
const TOUR = { busy: false };

/** ¿Se puede abrir solo el tour de esta pantalla? No en las capturas del manual ni si ya se vio */
function tourAllowed(screen) {
  try {
    if (window.__manualFind || localStorage.getItem('help_tour_off') === '1') return false;
    return localStorage.getItem(`help_tour_${screen}`) !== '1';
  } catch { return false; }
}

/**
 * El botón «?» con su panel y su centro. app: 'app1' o 'suite'. screen: la pantalla a la vista («suite:bot/cabina»).
 * className y children: el aspecto de los botones de esa barra. onOpenCenter: si se da, el centro lo abre la app (el
 * centro de quien lo usa); si no, se abre encima.
 */
export function HelpButton({ app, screen, className, style, children, onOpenCenter }) {
  const [panel, setPanel] = useState(false);
  const [center, setCenter] = useState(null);
  const [tour, setTour] = useState(null);
  const ref = useRef(null);
  const steps = useMemo(() => (screen ? tourFor(HELP, app, screen) : []), [app, screen]);
  // La primera vez que se abre una pantalla con tour, se ofrece solo; nunca con este botón oculto (un módulo que la
  // suite deja montado detrás) y solo si alguno de sus elementos está a la vista
  useEffect(() => {
    if (!steps.length) return undefined;
    const id = setTimeout(() => {
      const r = ref.current?.getBoundingClientRect();
      if (TOUR.busy || !r || !r.width || !tourAllowed(screen) || !steps.some(step => findTarget(step.spec))) return;
      try { localStorage.setItem(`help_tour_${screen}`, '1'); } catch { /* sin almacenamiento: se ofrece otra vez */ }
      TOUR.busy = true;
      setTour(steps);
    }, 2500);
    return () => clearTimeout(id);
  }, [steps, screen]);
  const closeTour = () => { TOUR.busy = false; setTour(null); };
  const startTour = () => {
    if (TOUR.busy) return;
    setPanel(false);
    TOUR.busy = true;
    setTour(steps);
  };
  const openCenter = (view) => {
    setPanel(false);
    if (onOpenCenter) onOpenCenter(view);
    else setCenter(view || { kind: 'home' });
  };
  return (
    <>
      <button ref={ref} type="button" className={className} style={style} onClick={() => setPanel(open => !open)}
        title="Ayuda de esta pantalla" aria-label="Ayuda de esta pantalla" aria-expanded={panel} data-help="ayuda">
        {children || <HelpIcon />}
      </button>
      {panel && <HelpPanel app={app} screen={screen} onClose={() => setPanel(false)} onCenter={openCenter} onTour={steps.length ? startTour : null} />}
      {tour && <HelpTour steps={tour} onClose={closeTour} />}
      {center && <HelpCenter app={app} open={center} onClose={() => setCenter(null)} />}
    </>
  );
}

export default HelpButton;
