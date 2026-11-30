// Confirmaciones propias, preguntas y avisos de la interfaz nueva (29/11/2026), en lugar de window.confirm,
// window.prompt y los textos sueltos. La confirmación dice la cuenta, el antes y el después y qué pasa; el servidor
// sigue pidiendo su palabra (la manda quien llama, al confirmar). Sin la capa montada, vuelven window.confirm y
// window.prompt, con el mismo texto.
import React, { useEffect, useRef, useState } from 'react';
import useUiTheme from '@app1/components/useUiTheme.js';
import { bookAccount } from './botBook.js';
import { accountInfo } from './ux.js';
import { uxVars } from './uxTheme.js';
import { IconCheck, IconInfo, IconWarn, IconX } from './uxIcons.jsx';

let mounted = 0;
let current = null;
const queue = [];
const dialogListeners = new Set();
const toastListeners = new Set();
let toasts = [];
let toastId = 0;
let dialogId = 0;

const showDialog = () => dialogListeners.forEach(fn => fn(current));
const nextDialog = () => {
  current = queue.shift() || null;
  showDialog();
};

/** El texto de un diálogo en una sola pieza, para window.confirm o window.prompt */
export function plainText(spec) {
  const account = spec.account === false ? null : spec.account || (spec.withAccount ? accountInfo(bookAccount()) : null);
  const head = [spec.subject, account?.known ? `${account.label}${account.name ? ` · ${account.name}` : ''}` : null].filter(Boolean).join(' · ');
  return [
    `${spec.title}${head ? ` (${head})` : ''}`,
    spec.before !== undefined && spec.after !== undefined ? `${spec.before} → ${spec.after}` : null,
    ...(spec.lines || []).map(line => `• ${line}`),
  ].filter(Boolean).join('\n');
}

function open(spec, kind) {
  if (!mounted || typeof document === 'undefined') {
    if (kind === 'text') return Promise.resolve(window.prompt(plainText(spec), spec.input?.value || ''));
    return Promise.resolve(window.confirm(plainText(spec)));
  }
  return new Promise((resolve) => {
    queue.push({ id: ++dialogId, spec, kind, resolve });
    if (!current) nextDialog();
  });
}

/**
 * Pide confirmar. spec: { title, subject?, tone: 'warn'|'danger'|'info', withAccount?, account?, before?, after?,
 * lines?: [], confirmLabel?, cancelLabel?, danger?, single?, wide? }. Devuelve una promesa con true o false.
 * single: solo informa (un botón, «Entendido»); wide: más ancho, para un texto largo.
 */
export const confirmAction = (spec) => open(spec, 'confirm');

/** Pide un texto (en lugar de window.prompt). spec además lleva input: { label, value, maxLength, placeholder }. Da el texto o null */
export const askText = (spec) => open(spec, 'text');

/** Un aviso abajo a la derecha que se va solo. spec: { tone: 'ok'|'bad'|'info', title, text?, ms? } */
export function notify(spec) {
  const id = ++toastId;
  const ms = spec.ms ?? (spec.tone === 'bad' ? 9000 : 5000);
  toasts = [...toasts, { id, ...spec }].slice(-4);
  toastListeners.forEach(fn => fn(toasts));
  setTimeout(() => dismiss(id), ms);
  return id;
}

function dismiss(id) {
  toasts = toasts.filter(t => t.id !== id);
  toastListeners.forEach(fn => fn(toasts));
}

const TONE_ICON = { warn: IconWarn, danger: IconWarn, info: IconInfo };

function Dialog({ item, onClose }) {
  const { spec, kind } = item;
  const [text, setText] = useState(spec.input?.value || '');
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);
  const inputRef = useRef(null);
  const tone = spec.tone || (spec.danger ? 'danger' : 'warn');
  const Icon = TONE_ICON[tone] || IconWarn;
  const account = spec.account === false ? null : spec.account || (spec.withAccount ? accountInfo(bookAccount()) : null);
  // Con texto: validate(texto) da el motivo para no aceptarlo, preview(texto) lo que pasaría con él, y allowEmpty
  // deja confirmar vacío (por ejemplo, quitar el TP). confirmLabel puede depender del texto
  const input = spec.input || {};
  const value = text.trim();
  const problem = kind === 'text' && input.validate ? input.validate(value) : null;
  const preview = kind === 'text' && input.preview && !problem ? input.preview(value) : null;
  const canConfirm = kind !== 'text' || ((input.allowEmpty || value) && !problem);
  const confirmLabel = typeof spec.confirmLabel === 'function' ? spec.confirmLabel(value) : spec.confirmLabel;
  const done = (ok) => onClose(kind === 'text' ? (ok ? value : null) : ok);
  useEffect(() => {
    (kind === 'text' ? inputRef : spec.danger ? cancelRef : confirmRef).current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        done(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className="ux-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) done(false); }}>
      <div className={`ux-dialog ${spec.wide ? 'ux-dialog-wide' : ''}`} role="dialog" aria-modal="true" aria-label={spec.title}>
        <div className="ux-dialog-head">
          <span className={`ux-dialog-icon ux-dialog-icon-${tone}`}><Icon size={14} /></span>
          <div className="ux-col">
            <b className="ux-dialog-title">{spec.title}</b>
            {(spec.subject || account?.known) && (
              <span className="ux-dialog-sub">
                {spec.subject}
                {spec.subject && account?.known ? ' · ' : ''}
                {account?.known && <><b className={account.real ? 'ux-text-real' : 'ux-text-demo'}>{account.label}</b>{account.name ? ` · ${account.name}` : ''}</>}
              </span>
            )}
          </div>
        </div>
        {spec.before !== undefined && spec.after !== undefined && (
          <div className="ux-dialog-change">
            <span className="ux-dialog-before">{spec.before}</span><span className="ux-muted">→</span><span className="ux-dialog-after">{spec.after}</span>
          </div>
        )}
        {spec.lines?.length > 0 && (
          <div className="ux-dialog-lines">{spec.lines.filter(Boolean).map((line, i) => <span key={i}>• {line}</span>)}</div>
        )}
        {kind === 'text' && (
          <label className="ux-col ux-gap-4">
            {input.label && <span className="ux-label">{input.label}</span>}
            <span className="ux-input-wrap">
              <input ref={inputRef} className="ux-input" value={text} maxLength={input.maxLength || 200} placeholder={input.placeholder || ''}
                inputMode={input.numeric ? 'decimal' : undefined}
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && canConfirm) done(true); }} />
              {input.suffix && <span className="ux-input-suffix">{input.suffix}</span>}
            </span>
            {problem && <span className="ux-small ux-down">{problem}</span>}
            {preview && <span className="ux-small ux-muted">{preview}</span>}
          </label>
        )}
        <div className="ux-dialog-actions">
          {!spec.single && <button ref={cancelRef} type="button" className="ux-btn" onClick={() => done(false)}>{spec.cancelLabel || 'Cancelar'}</button>}
          <button ref={confirmRef} type="button" className={`ux-btn ${spec.danger ? 'ux-btn-danger-solid' : 'ux-btn-primary'}`}
            disabled={!canConfirm} onClick={() => done(true)}>
            {confirmLabel || (spec.single ? 'Entendido' : 'Confirmar')}
          </button>
        </div>
      </div>
    </div>
  );
}

const TOAST_ICON = { ok: IconCheck, bad: IconX, info: IconInfo };

/** La capa de los diálogos y los avisos: una sola, en la raíz de la página */
export function UxLayer() {
  useUiTheme();
  const [dialog, setDialog] = useState(current);
  const [list, setList] = useState(toasts);
  useEffect(() => {
    mounted += 1;
    dialogListeners.add(setDialog);
    toastListeners.add(setList);
    return () => {
      mounted -= 1;
      dialogListeners.delete(setDialog);
      toastListeners.delete(setList);
    };
  }, []);
  const close = (value) => {
    const item = current;
    item?.resolve(value);
    nextDialog();
  };
  return (
    <div className="ux-layer" style={uxVars()}>
      {dialog && <Dialog key={dialog.id} item={dialog} onClose={close} />}
      {list.length > 0 && (
        <div className="ux-toasts" role="status" aria-live="polite">
          {list.map(t => {
            const Icon = TOAST_ICON[t.tone] || IconInfo;
            return (
              <div key={t.id} className="ux-toast">
                <span className={`ux-toast-icon ux-toast-${t.tone || 'info'}`}><Icon size={12} /></span>
                <span className="ux-grow"><b>{t.title}</b>{t.text ? ` ${t.text}` : ''}</span>
                <button type="button" className="ux-link" onClick={() => dismiss(t.id)} aria-label="Cerrar el aviso">×</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
