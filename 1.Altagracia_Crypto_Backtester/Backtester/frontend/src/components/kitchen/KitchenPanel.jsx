// La cocina de estrategias en la simulación manual (26/11/2026, pasos 1.1 y 1.2 de docs/PLAN_CENTRAL_ESTRATEGIAS.md).
// Abre en blanco. El usuario reproduce, pausa donde ve algo, hace clic en esa vela y suma lo que se cumple ahí al
// contexto, a la capa de zona o a un paso del gatillo. El backend (kitchen.py) dice dónde se cumple cada cosa en lo ya
// recorrido, solo con velas cerradas en la hora simulada. Los bloques de order flow se detectan en segundo plano:
// mientras tanto la pantalla lo dice y vuelve a preguntar.
// Paso 1.3 (27/11/2026): cuando cierra una vela con señal, la cocina lo avisa, dibuja la caja TP/SL con la salida de la
// estrategia y, preguntando o sola, abre la orden por el camino de las órdenes manuales. Solo con la pestaña abierta.
// Por adelantado (27/11/2026, idea del usuario): el pedido lleva también las velas de los próximos segundos de
// reproducción, y lo que vuelve se guarda entero pero se muestra recortado a la hora simulada (`asOf`). Así las filas,
// el aviso y la orden caen en su vela a cualquier velocidad. `result` (lo adelantado) no se dibuja nunca: solo `fresh`.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isBlind, maskDate, priceText, volumeText } from '../backtesting/blindClock.js';
import OrderConfirmationModal from '../backtesting/OrderConfirmationModal';
import { usePortalTarget } from '../backtesting/PopupWindow';
import { THEME } from '../uiTheme.js';
import { TF_MS, lastClosedIndex } from '../backtesting/replayClock.js';
import {
  BLOCK_FAMILIES, EVENT, FORMULA_FUNCS, FORMULA_MAX, FORMULA_SERIES, LINE_OPTIONS, SIDELESS_ZONES, STATE, VP_PARTS, ZONE_KINDS, ZONE_TYPES, allBlocks, blockDef, dirForSeries, dirOptions, isAbsDir, blockText, kindIn, lineLabel, pageSource, pickText, protoOf, zoneName
} from './kitchenCatalog.js';
import {
  EXIT_CAP, EXIT_LIMITS, MAX_PICKS, MAX_STEPS, SIDE_NAMES, SIGNAL_LATE_MAX, TF_MINUTES, VIEW_BARS, ZONE_NEAR, ZONE_OUT, addBlock, addPick, addStep, allBlocksOf, blankDoc, candleVerdict, closedWindow,
  freshSignal, kitchenTag, normalizeExit, setExit, signalPlan, aheadBars, aheadWithoutData, asOf, dropAhead, nextSignalClose,
  docForEngine, draftKey, drawnZones, isBlank, kitchenBands, levelLines, levelZones, loadStore, mergeStores, mirrored, normalizeDoc, offersForEngine, phrase, pickFromZone, pickRange,
  placeFor, profileZones, relativeDir, removeBlock, removePick, removeStep, samePick, saveStore, setLink, setParam, setStep, setZone, editBlock,
  saveTarget, strategyIndicators, withSide, withVersion, withoutStrategy, asKindPick, sameSettings, seenPhases, docCore
} from './kitchenDoc.js';
import { checkFormula, deleteStrategy, evaluateGlobal, evaluateKitchen, fetchSpent, fetchStrategies, importStrategies, putStrategy, settingsFor } from './kitchenApi.js';
import { MODES, STORE_EVENT, docJson, globalUrl, handoffFor, handoffOf, openChannel, readHandoff, takeHandoff, takesChange, windowId, writeHandoff } from './kitchenSync.js';
import { HelpCard, HelpToggle } from './KitchenHelp.jsx';
import { copyDoc, kitText, pasteDoc } from './kitchenKit.js';
import AnalysisLevels from '../backtesting/AnalysisLevels.jsx';
import { clearLevels, copyLevels, strategyLevelsKey } from '../indicators/analysisLevels.js';
import './Kitchen.css';

const PLAYING_GAP_MS = 250;    // Mientras reproduce: a lo sumo un pedido cada tanto, y nunca dos a la vez
const PAUSED_GAP_MS = 120;
const PENDING_GAP_MS = 900;    // Con el order flow detectándose: cada cuánto se vuelve a preguntar
const PROFILES_GAP_MS = 1000;  // Cada cuánto se miran los VP fijos del gráfico: se crean y cambian fuera de esta pestaña
const SETTINGS_GAP_MS = 2000;  // Cada cuánto se miran los ajustes de los indicadores del gráfico (29/11)
const PENDING_GLOBAL_MS = 2000;   // El backtesting global, mientras lee los trades de la fase: cada cuánto vuelve a preguntar
const SYNC_GAP_MS = 400;       // Un cambio en la estrategia abierta llega a la otra ventana tras tanto sin cambios
const GLOBAL_ACK_MS = 700;     // Lo que se espera a que responda un backtesting global ya abierto, antes de abrir otro
const HELP_KEY = 'kitchen_help_v1';
const RUN_KEY = 'kitchen_run_v1';   // Qué hace la cocina al dar señal: avisar, pausar y cómo abre la orden
const BOX_CANDLES = 8;              // Ancho de la caja propuesta, en velas
const STOP_FROM = { atr: 'en ATR desde la entrada', candle: 'detrás de la vela de la señal', zone: 'en el borde lejano de la zona', swing: 'en el swing anterior' };

function loadRun() {
  const base = { on: true, pause: true, mode: 'ask' };
  try {
    const raw = JSON.parse(localStorage.getItem(RUN_KEY) || 'null') || {};
    return { on: raw.on !== false, pause: raw.pause !== false, mode: raw.mode === 'auto' ? 'auto' : 'ask' };
  } catch {
    return base;
  }
}

const POP_WIDTH = 400;              // Ancho de la ventana flotante de la vela elegida
const PICK_TABS = [['zonas', 'Zonas'], ['eventos', 'Eventos'], ['estados', 'Estados'], ['lineas', 'Líneas']];

/**
 * Hacia dónde apunta un bloque en el gráfico (28/11, pedido del usuario): 1 alcista o hacia arriba, −1 bajista o hacia
 * abajo, 0 sin lado. Con largos y cortos en espejo se lee para el lado que se dice estar mirando.
 */
function wayOf(block, expressSide) {
  const def = blockDef(block?.id);
  const dir = block?.p?.dir;
  if (!def?.sided || !dir || dir === 'any') return 0;
  if (dir === 'up') return 1;
  if (dir === 'down') return -1;
  return ((expressSide === 'long') === (dir !== 'contra')) ? 1 : -1;
}
const wayColor = (way) => `rgb(${way > 0 ? THEME.upRgb || '8, 153, 129' : THEME.downRgb || '242, 54, 69'})`;
// El borde de color del bloque: verde si es alcista, rojo si es bajista. Sin CSS nuevo: va en la pieza
const wayEdge = (way) => (way ? { borderLeft: `4px solid ${wayColor(way)}` } : undefined);
const WayMark = ({ way }) => (way ? <span aria-hidden="true" style={{ color: wayColor(way), marginRight: 4 }}>{way > 0 ? '▲' : '▼'}</span> : null);

const number = (n) => Number(n || 0).toLocaleString('es-CO');
const candles = (n) => `${number(n)} ${Number(n) === 1 ? 'vela' : 'velas'}`;
const times = (n) => `${number(n)} ${Number(n) === 1 ? 'vez' : 'veces'}`;
// Un precio para leer: con fecha oculta, el índice; si no, con los decimales que pide su tamaño
const price = (value) => priceText(value, value >= 1000 ? 1 : value >= 10 ? 2 : value >= 1 ? 3 : value >= 0.01 ? 5 : 7);
const FLOW_WAITING = { loading: 'detectando…', none: 'sin almacén de trades', error: 'sin order flow' };

function when(timestamp) {
  if (isBlind()) return maskDate(timestamp);
  return new Date(timestamp).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// scope y preset (28/11, la suite): un gráfico abierto para una estrategia guardada tiene su propio borrador, que arranca
// con esa versión; el borrador de siempre de la moneda no se toca
function loadDraft(symbol, scope = '', preset = null) {
  try {
    const raw = JSON.parse(localStorage.getItem(draftKey(symbol, scope)) || 'null') || (preset ? { doc: preset.doc, name: preset.name, id: preset.id, version: preset.v } : null);
    return { doc: normalizeDoc(raw?.doc), name: raw?.name || '', id: raw?.id || null, version: raw?.version || 0 };
  } catch {
    return { doc: blankDoc(), name: '', id: null, version: 0 };
  }
}

function loadHelp() {
  try {
    return JSON.parse(localStorage.getItem(HELP_KEY) || 'null') || { general: true };
  } catch {
    return { general: true };
  }
}

// Lo que cambia entre los ajustes guardados con una versión y los del gráfico de ahora (29/11), en palabras
const SETTING_NAMES = [
  ['page', 'vwap', 'el VWAP'], ['page', 'oi', 'el interés abierto'], ['page', 'cvd', 'el CVD'], ['session', 'smc', 'la estructura SMC'],
  ['session', 'wise', 'los sabios de Williams'], ['session', 'vpa', 'el Lector VPA'], ['session', 'rv', 'el Volumen de Respuesta'],
  ['session', 'sr', 'S&R v2'], ['swing', null, 'el Swing']
];
function settingsDifferences(saved, now) {
  if (saved === undefined) return Object.keys(now || {}).length ? null : [];   // null: la versión no guardó sus ajustes
  return SETTING_NAMES.filter(([group, part]) => !sameSettings(part ? saved?.[group]?.[part] : saved?.[group], part ? now?.[group]?.[part] : now?.[group]))
    .map(([, , label]) => label);
}

/** «v1 en la fase 1 (4h: BTC, ETH) · v2 en las fases 1 y 2 (…)»: lo que gastó cada versión (kitchen_tester.spent) */
function spentText(versions) {
  const coins = (symbols) => (symbols.length > 3 ? `${symbols.length} monedas` : symbols.map(s => s.replace(/USDT$/, '')).join(', '));
  return Object.entries(versions || {}).sort((a, b) => Number(a[0]) - Number(b[0])).map(([v, phases]) => {
    const parts = Object.entries(phases).sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([phase, tfs]) => `fase ${phase} (${Object.entries(tfs).map(([tf, symbols]) => `${tf}: ${coins(symbols)}`).join('; ')})`);
    return `v${v} en la ${parts.join(', la ')}`;
  }).join(' · ');
}

const RARE_TRADES = 30;   // Menos veces que esto en la fase 1: no alcanza para juzgar la estrategia (el «pasa» pide 30 trades)

/** Lo que dice el motor de un bloque en lo recorrido. Un bloque de order flow que todavía no cuenta lo dice. En el
 * backtesting global (`phase`, 29/11), un evento que ocurre menos de 30 veces en la fase 1 lo avisa */
function countText(block, info, seen, phase = false) {
  if (!info) return '';
  if (info.pending) return FLOW_WAITING[info.pending] || '';
  if (kindIn(block) === STATE) return `${number(info.count)} de ${candles(seen)}`;
  return phase && info.count < RARE_TRADES ? `${times(info.count)} · muy raro: no alcanza para ${RARE_TRADES} trades` : times(info.count);
}

/** Lo que dice el motor de una zona elegida en lo recorrido. lastTime: la última vela cerrada; tfMs: lo que dura una vela */
function pickCount(pick, info, lastTime, tfMs) {
  if (!info) return '';
  if (pick.type !== 'one') return info.count === 1 ? '1 zona' : `${number(info.count)} zonas`;
  if (info.count) return info.open ? 'vigente' : 'ya terminó';
  if (lastTime === null || pick.from <= lastTime) return 'no cuenta en lo recorrido';
  // Una zona fija empieza en la primera vela que abre después de sumarla; una que viene de otra fecha, más adelante
  return pick.from <= lastTime + 2 * tfMs ? 'cuenta desde la próxima vela' : 'todavía no cuenta';
}

/** Una zona elegida en la capa de zona: su texto, lo que dice el motor y, abierta, lo que es. Abierta se dibuja en el gráfico */
const ZoneChip = ({ pick, side, info, lastTime, tfMs, open, onOpen, onRemove, phase = false, onAsKind = null }) => {
  const type = ZONE_TYPES[pick.kind];
  // En el backtesting global (29/11) una zona fija no se prueba: se eligió viendo lo que pasó
  const onlySim = phase && pick.type === 'one';
  return (
    <div className={`kt-chip-box${open ? ' open' : ''}`}>
      <div className="kt-chip-row">
        <button type="button" className="kt-chip zone" onClick={onOpen} title={`${type.help} Un clic la resalta en el gráfico.`}>
          {pickText(pick, side, pick.type === 'one' ? pickRange(pick, price) : '')}
        </button>
        <span className="kt-count">{onlySim ? 'solo en la simulación' : pickCount(pick, info, lastTime, tfMs)}</span>
        <button type="button" className="kt-x" onClick={onRemove} title="Quitar esta zona" aria-label="Quitar esta zona">×</button>
      </div>
      {onlySim && (
        <div className="kt-note">
          Una zona fija se eligió viendo lo que pasó: aquí no cuenta, y «Probar» no corre mientras esté en la estrategia.
          {onAsKind ? ' Se puede cambiar por todas las de su tipo, que el motor calcula en cualquier fecha: ' : ' Su tipo (un dibujo o un nivel elegido con un clic) no se calcula en el histórico: quítala para probar.'}
          {onAsKind && <button type="button" className="btn-quick" onClick={onAsKind}>Usar todas las de su tipo</button>}
        </div>
      )}
      {open && (
        <div className="kt-chip-edit">
          <div className="kt-note">
            {pick.type === 'one'
              ? `Una zona fija: desde el ${when(pick.from)}, solo esta franja de precio. Sirve en la simulación manual; no se puede probar en el histórico.`
              : 'Todas las de este tipo: una regla. Vale para cualquier fecha y después se puede probar en el histórico.'}
            {' '}{type.help}{type.shown ? ` En el gráfico las dibuja el indicador «${type.shown}»; aquí se resaltan mientras esta zona esté abierta.` : ''}
          </div>
        </div>
      )}
    </div>
  );
};

/** Una zona de la vela elegida (o un dibujo), con sus dos maneras de sumarla */
const ZoneOffer = ({ zone, note, used, full, onAll, onOne, oneLabel = 'Solo esta' }) => (
  <div className="kt-offer">
    <div className="kt-offer-text">
      <span className="kt-chip zone flat">{zone.kind === 'draw' ? (zone.lo === zone.hi ? 'Línea dibujada' : 'Zona dibujada') : zoneName(zone)} · {pickRange(zone, price)}</span>
      {note && <span className="kt-count">{note}</span>}
    </div>
    <div className="kt-offer-actions">
      {onAll && (used.all ? <span className="kt-count">Ya están</span>
        : <button type="button" className="btn-quick kt-main" disabled={full} onClick={onAll} title="Todas las zonas de este tipo: una regla, que después se puede probar en el histórico">Todas</button>)}
      {onOne && (used.one ? <span className="kt-count">Ya está</span>
        : <button type="button" className={`btn-quick${onAll ? '' : ' kt-main'}`} disabled={full} onClick={onOne} title="Solo esta franja de precio: una zona fija, para seguirla en la simulación manual">{oneLabel}</button>)}
    </div>
  </div>
);

const Field = ({ label, children }) => (
  <label className="kt-field"><span>{label}</span>{children}</label>
);

/** La fórmula de un bloque por fórmula (04/12): se escribe aparte y entra a la estrategia con «Aplicar», ya revisada */
const FormulaField = ({ label, value, onApply }) => {
  const [text, setText] = useState(value || '');
  const [state, setState] = useState({ busy: false, error: '', flow: false });
  // Solo cuenta la última revisión: la de la fórmula guardada, al abrir el bloque, puede llegar después de la de «Aplicar»
  const lastCheck = useRef(0);
  useEffect(() => { setText(value || ''); }, [value]);
  // La que ya está en la estrategia (pegada o de una versión guardada) se revisa al abrir el bloque
  useEffect(() => {
    const ticket = ++lastCheck.current;
    checkFormula(value || '').then(out => { if (ticket === lastCheck.current) setState({ busy: false, error: out.ok ? '' : out.error, flow: !!out.flow }); }).catch(() => {});
  }, [value]);
  const apply = () => {
    const ticket = ++lastCheck.current;
    setState(current => ({ ...current, busy: true }));
    checkFormula(text).then(out => {
      if (ticket !== lastCheck.current) return;
      setState({ busy: false, error: out.ok ? '' : out.error, flow: !!out.flow });
      if (out.ok) onApply(text.trim());
    }).catch(problem => { if (ticket === lastCheck.current) setState({ busy: false, error: `No se pudo revisar: ${problem.message}`, flow: false }); });
  };
  const changed = text.trim() !== String(value || '').trim();
  return (
    <div className="kt-formula-box">
      <span className="kt-label">{label}</span>
      <textarea className="kt-formula" rows={3} maxLength={FORMULA_MAX} spellCheck={false} value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) apply(); }} />
      <div className="kt-row small">
        <button type="button" className={`btn-quick${changed ? ' kt-main' : ''}`} disabled={state.busy || !changed} onClick={apply}
          title="Revisa la fórmula y, si vale, la pone en la estrategia (también con Ctrl+Enter)">{state.busy ? 'Revisando…' : 'Aplicar'}</button>
        {changed && <span className="kt-count">Sin aplicar: la estrategia sigue con la anterior.</span>}
      </div>
      {state.error && <div className="kt-error">{state.error}</div>}
      {!state.error && state.flow && <div className="kt-count">Lee el delta real: solo cuenta en las monedas con almacén de trades.</div>}
      <details className="kt-note">
        <summary>Qué se puede escribir</summary>
        <div><strong>Series:</strong> {FORMULA_SERIES.map(([key, what]) => `${key} (${what})`).join('; ')}.</div>
        <div><strong>Funciones:</strong> {FORMULA_FUNCS.map(([key, what]) => `${key}: ${what}`).join('; ')}.</div>
        <div><strong>Operadores:</strong> + − * /, &gt; &lt; &gt;= &lt;= = !=, y, o, no, y paréntesis. Los números de velas van fijos (ema(cierre, 50), no ema(cierre, x)). Mientras una serie no tiene dato (el arranque de una EMA larga), la vela no cuenta.</div>
      </details>
    </div>
  );
};

/** Un bloque dentro de una capa: su texto, cuántas veces se cumple y, abierto, lo que se le puede cambiar */
const Chip = ({ block, side, expressSide, info, seen, open, onOpen, onChange, onRemove, phase = false }) => {
  const def = blockDef(block.id);
  const kind = kindIn(block);
  const way = wayOf(block, expressSide);
  // El lado de un bloque: alcista o bajista con un lado fijo; con los dos en espejo, a favor o en contra del trade
  const setWay = (next) => onChange(b => ({ ...b, p: { ...b.p, dir: side === 'both' ? next : relativeDir(next === 'favor' ? 1 : -1, side) } }));
  const chosen = side === 'both' ? (block.p.dir === 'contra' ? 'contra' : 'favor') : (way > 0 ? 'favor' : 'contra');
  const select = ([key, label, options]) => (
    <Field key={key} label={label}>
      <select value={block.p[key]} onChange={e => onChange(b => ({ ...b, p: { ...b.p, [key]: e.target.value } }))}>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </Field>
  );
  return (
    <div className={`kt-chip-box${open ? ' open' : ''}`}>
      <div className="kt-chip-row">
        <button type="button" className={`kt-chip ${kind === STATE ? 'state' : 'event'}`} onClick={onOpen} style={wayEdge(way)}
          title={`${def?.help || ''} Un clic lo resalta en el gráfico y abre sus opciones.`}>
          <WayMark way={way} />{blockText(block, side)}
        </button>
        <span className="kt-count">{countText(block, info, seen, phase)}</span>
        <button type="button" className={`btn-quick kt-gear${open ? ' on' : ''}`} onClick={onOpen} title="Lo que se le puede cambiar a este bloque: velas, umbrales, sentido" aria-label="Opciones de este bloque">{open ? 'Cerrar' : 'Opciones'}</button>
        <button type="button" className="kt-x" onClick={onRemove} title="Quitar este bloque" aria-label="Quitar este bloque">×</button>
      </div>
      {open && (
        <div className="kt-chip-edit">
          {def?.sided && def?.series && block.id !== 'pmark' && (
            <Field label="Sentido">
              <select value={block.p.dir} onChange={e => onChange(b => ({ ...b, p: { ...b.p, dir: e.target.value } }))}>
                {dirOptions(block.id).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </Field>
          )}
          {def?.sided && !(def?.series && block.id !== 'pmark') && (
            <div className="kt-row small">
              <span className="kt-label">Lado</span>
              {(side === 'both' ? [['favor', 'A favor del trade'], ['contra', 'En contra del trade']] : [['favor', '▲ Alcista · hacia arriba'], ['contra', '▼ Bajista · hacia abajo']]).map(([value, label]) => (
                <button key={value} type="button" className={`kt-seg${chosen === value ? ' on' : ''}`} onClick={() => setWay(value)}
                  title="El mismo bloque, hacia el otro lado: cambia su texto y su color">{label}</button>
              ))}
            </div>
          )}
          {(def?.lines || []).map(([key, label]) => (
            <Field key={key} label={label}>
              <select value={block.p[key]} onChange={e => onChange(b => ({ ...b, p: { ...b.p, [key]: e.target.value } }))}>
                {LINE_OPTIONS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </Field>
          ))}
          {def?.series && (
            <Field label="Serie del gráfico">
              <select value={block.p.s} onChange={e => onChange(b => ({ ...b, p: { ...b.p, s: e.target.value, dir: dirForSeries(b.id, e.target.value, b.p.dir) } }))}>
                {def.series.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </Field>
          )}
          {(def?.texts || []).map(([key, label]) => (
            <FormulaField key={key} label={label} value={block.p[key]} onApply={value => onChange(b => ({ ...b, p: { ...b.p, [key]: value } }))} />
          ))}
          {(def?.selects || []).map(select)}
          {(def?.fields || []).map(([key, label, min, max, step]) => (
            <Field key={key} label={label}>
              <input type="number" min={min} max={max} step={step} value={block.p[key]}
                onChange={e => { const value = Number(e.target.value); if (Number.isFinite(value) && e.target.value !== '') onChange(b => ({ ...b, p: { ...b.p, [key]: Math.max(min, Math.min(max, value)) } })); }} />
            </Field>
          ))}
          {(def?.selectsAfter || []).map(select)}
          {block.conv === 'recent' && (
            <Field label="Cuenta si ocurrió en las últimas (velas)">
              <input type="number" min={1} max={50} step={1} value={block.cn}
                onChange={e => { const value = Number(e.target.value); if (value >= 1) onChange(b => ({ ...b, cn: Math.min(50, Math.round(value)) })); }} />
            </Field>
          )}
          <div className="kt-note">{def?.help}{def?.shown ? ` En el gráfico lo dibuja el indicador «${def.shown}».` : ''}</div>
          <div className="kt-note">✓ Este bloque está en firme en la estrategia: cuenta aunque lo cierres. Mientras está abierto se resalta en su propia fila bajo las velas; cerrado, sigue contando dentro de la fila de su capa.</div>
        </div>
      )}
    </div>
  );
};

/** En qué capa quedó un bloque: 'el contexto' o 'el paso 2' */
function whereOf(doc, uid) {
  if (doc.ctx.some(block => block.uid === uid)) return 'el contexto';
  const index = doc.gat.findIndex(step => step.blocks.some(block => block.uid === uid));
  return index >= 0 ? `el paso ${index + 1}` : '';
}

/** Una fila de lo que hay en la vela elegida, con sus botones para sumarlo */
const Offer = ({ item, doc, side, expressSide, at, tfMs, onAdd, used }) => {
  const def = blockDef(item.id);
  if (!def) return null;
  const natural = placeFor(doc, def, at, tfMs);
  const other = placeFor(doc, def, at, tfMs, true);
  const name = (place) => (place.kind === 'ctx' ? 'Contexto' : place.isNew ? 'Paso nuevo' : `Paso ${place.index + 1}`);
  return (
    <div className="kt-offer">
      <div className="kt-offer-text">
        <span className={`kt-chip ${def.kind === STATE ? 'state' : 'event'} flat`} style={wayEdge(wayOf(item, expressSide))}><WayMark way={wayOf(item, expressSide)} />{blockText(item, side)}</span>
        {item.note && <span className="kt-count">{item.note}</span>}
      </div>
      {used ? <span className="kt-count">✓ En firme{typeof used === 'string' ? ` · en ${used}` : ''}</span> : (
        <div className="kt-offer-actions">
          <button type="button" className="btn-quick kt-main" onClick={() => onAdd('auto', item)} aria-label={`${name(natural)}: ${blockText(item, side)}`}>{name(natural)}</button>
          <button type="button" className="btn-quick" onClick={() => onAdd('alt', item)} aria-label={`${name(other)}: ${blockText(item, side)}`}>{name(other)}</button>
        </div>
      )}
    </div>
  );
};

export default function KitchenPanel({
  symbol, timeframe, getCandles, currentTime, isPlaying, picked, onBands, shapes, getShapes, getProfiles, getPage,
  currentPrice, priceNow, onPause, isBusy, onBox, onDropBox, onOrder, speed, onPlay, onStopAt, stopHit,
  onSaved = null, savedExtra = null, footNote = null,   // La suite: avisar un guardado, lo que suma a cada estrategia guardada (armar) y su nota final
  live = false,   // En la suite la señal la da el servidor: aquí no se avisa ni se abren órdenes
  scope = '', preset = null,  // La suite: el borrador propio de un gráfico abierto para una estrategia guardada
  onViewStrategy = null,      // App 1 (28/11): «Ver su gráfico» de una estrategia guardada. ({ id, v, name, indicators, where: 'main' | 'second' })
  onAccount = null,
  armedIds = null,            // App 1 (28/11, etapa 2): las estrategias armadas en la simulación. Si la abierta lo está, la atiende su corredor y esta pestaña no           // App 1 (28/11): la estrategia abierta, para su cuenta aunque todavía no tenga órdenes ({ strategyId, name })
  onLevelsKey = null,         // Lo resaltado en el gráfico es lo de esta estrategia (28/11): la lista que el gráfico usa mientras la pestaña está abierta
  getSettings = null,         // App 1 (29/11): los ajustes de los indicadores del gráfico ({ page, session, swing }), que viajan con cada versión
  // El backtesting global (29/11): la pestaña «Armar». { phase: la fase de «Probar», probe(meta, { all }), coinGroup,
  // setCoinGroup, groups: [[valor, texto]], busy, refresh }. Cuenta en la fase 1 entera, nunca avisa ni abre órdenes
  global = null
}) {
  const draft = useMemo(() => loadDraft(symbol, scope, preset), [symbol, scope]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [doc, setDoc] = useState(draft.doc);
  const [name, setName] = useState(draft.name);
  const [savedAs, setSavedAs] = useState({ id: draft.id, version: draft.version });
  const [viewSide, setViewSide] = useState('short');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState(null);       // El bloque abierto: se resalta en su propia fila del gráfico
  const [focusZone, setFocusZone] = useState(null);   // La zona abierta: sus franjas se dibujan en el gráfico
  const [pick, setPick] = useState(null);         // Hora de la vela elegida en el gráfico
  const [pickPrice, setPickPrice] = useState(null);   // Y el precio del clic: la zona que quedó debajo va primero
  const [pickNote, setPickNote] = useState(null);
  const [pickLevels, setPickLevels] = useState([]);   // Lo que dibuja el gráfico bajo el clic: niveles y líneas de sus indicadores
  const [missing, setMissing] = useState([]);         // Indicadores apagados que algún bloque necesita
  const [retry, setRetry] = useState(0);          // Cuenta las veces que se volvió a preguntar por el order flow
  const [help, setHelp] = useState(loadHelp);
  const [store, setStore] = useState(() => loadStore());
  const [storeNote, setStoreNote] = useState(null);   // Si las estrategias no se pudieron leer o guardar en el disco
  const [palette, setPalette] = useState(false);
  const [paletteStep, setPaletteStep] = useState(null);   // El paso al que suma el buscador (28/11); sin elegir, el último
  const paletteRef = useRef(null);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState(null);
  const [candleInfo, setCandleInfo] = useState(null);   // Lo que el motor dijo de la vela elegida
  const [pickTab, setPickTab] = useState('eventos');     // La parte de la vela elegida que se mira en su ventana
  const [popPos, setPopPos] = useState(null);            // Dónde quedó la ventana de la vela, si se arrastró
  const [added, setAdded] = useState(null);              // Lo último que quedó en firme, para confirmarlo
  const [paletteWay, setPaletteWay] = useState(0);       // El lado con que entran los bloques del buscador: 0, de fábrica
  const panelRef = useRef(null);
  const portalTarget = usePortalTarget();
  const [profilesKey, setProfilesKey] = useState('[]');   // Los VP fijos del gráfico, con sus niveles de ahora
  const candleRef = useRef(null);
  const requestRef = useRef({ controller: null, timer: null, lastAt: 0, serial: 0 });
  const [runPrefs, setRun] = useState(loadRun);
  const armedHere = !live && !!savedAs.id && Array.isArray(armedIds) && armedIds.includes(savedAs.id);
  const run = useMemo(() => (live || armedHere || global ? { ...runPrefs, on: false } : runPrefs), [runPrefs, live, armedHere, global]);
  const mode = global ? 'global' : live ? 'live' : 'sim';
  const [chartSettings, setChartSettings] = useState(null);   // Los ajustes del gráfico que lee esta estrategia (29/11)
  const [spent, setSpent] = useState(null);                   // En qué fases se probó cada versión de la abierta (29/11)
  const [incoming, setIncoming] = useState(null);             // Una estrategia que mandó la otra ventana, esperando
  const [probing, setProbing] = useState(false);
  const meRef = useRef(windowId());
  const [alert, setAlert] = useState(null);       // La última señal avisada: su orden propuesta o abierta, o por qué no
  const [confirm, setConfirm] = useState(null);   // La orden recién abierta a mano: su confirmación, como en el panel
  const alertRef = useRef(null);
  alertRef.current = alert;
  const alertBoxRef = useRef(null);
  const seenRef = useRef({ key: null, until: null });   // Hasta qué vela ya se miraron las señales de esta estrategia
  const resultRef = useRef(null);                 // La última respuesta entera, con lo adelantado: nunca se dibuja
  const hitRef = useRef(stopHit?.nonce ?? null);   // La última parada del reloj ya atendida. Una de antes de abrir la pestaña (de un corredor) no es suya
  const [slow, setSlow] = useState(false);        // La estrategia lee algo del gráfico que no se puede calcular por adelantado
  const liveRef = useRef({});

  const tfMs = TF_MS[timeframe];
  const side = doc.side;
  const main = getCandles?.() || [];
  const lastIndex = Number.isFinite(currentTime) ? lastClosedIndex(main, timeframe, currentTime) : -1;
  const lastTime = lastIndex >= 0 ? main[lastIndex].timestamp : null;
  const engineDoc = useMemo(() => JSON.stringify(docForEngine(doc)), [doc]);
  const exitKey = JSON.stringify(doc.exit || null);

  // Los perfiles de rango fijo los dibuja y los calcula el gráfico, con lo ya ocurrido: se miran cada tanto, porque se
  // crean, se mueven y se recalculan (al avanzar la hora, o al llegar su volumen real) sin pasar por esta pestaña
  useEffect(() => {
    const read = () => {
      let next = '[]';
      try { next = JSON.stringify(getProfiles?.() || []); } catch { /* Sin gráfico todavía */ }
      setProfilesKey(current => (current === next ? current : next));
    };
    read();
    const timer = setInterval(read, PROFILES_GAP_MS);
    return () => clearInterval(timer);
  }, [getProfiles, symbol, timeframe]);
  // Cada nivel cuenta desde ahora (la hora simulada en que se suma), no desde antes: el rango se eligió viendo lo que pasó
  const profiles = useMemo(
    () => profileZones(JSON.parse(profilesKey), Number.isFinite(currentTime) ? currentTime : null),
    [profilesKey, currentTime]
  );
  // Los niveles de los indicadores bajo el clic, con los ajustes de la sesión: zonas fijas que cuentan desde ahora
  const levelOffers = useMemo(() => levelZones(pickLevels, Number.isFinite(currentTime) ? currentTime : null), [pickLevels, currentTime]);
  const pickLines = useMemo(() => levelLines(pickLevels), [pickLevels]);
  const offersRef = useRef([]);
  offersRef.current = [...offersForEngine(profiles), ...levelOffers.map(item => ({ ref: item.id, kind: item.kind, lo: item.lo, hi: item.hi }))];

  // Lo resaltado de esta estrategia (28/11): su propia lista, aparte de la del análisis del trade y de las demás estrategias.
  // El gráfico la usa mientras esta pestaña está abierta; al cerrarla vuelve la de la moneda
  const levelsKey = strategyLevelsKey(symbol, savedAs.id, scope);
  useEffect(() => { onLevelsKey?.(levelsKey); }, [onLevelsKey, levelsKey]);
  useEffect(() => () => onLevelsKey?.(null), [onLevelsKey]);
  useEffect(() => { onAccount?.({ strategyId: savedAs.id, name: savedAs.id ? (name || 'Estrategia sin nombre') : 'Borrador de la cocina' }); }, [onAccount, savedAs.id, name]);

  // El borrador sigue ahí al cambiar de pestaña o recargar
  useEffect(() => {
    try {
      localStorage.setItem(draftKey(symbol, scope), JSON.stringify({ doc, name, id: savedAs.id, version: savedAs.version }));
    } catch { /* Sin espacio: el borrador queda solo en la pantalla */ }
  }, [symbol, scope, doc, name, savedAs]);

  useEffect(() => {
    try { localStorage.setItem(HELP_KEY, JSON.stringify(help)); } catch { /* Solo es la ayuda */ }
  }, [help]);

  // Un clic en una vela del gráfico. La vela en formación no cuenta: se toma la última cerrada
  useEffect(() => {
    if (!picked || !Number.isFinite(picked.time)) return;
    if (lastTime === null) return;
    setPickPrice(Number.isFinite(picked.price) && picked.price > 0 ? picked.price : null);
    setPickLevels(Array.isArray(picked.levels) ? picked.levels : []);
    // Un clic sobre un nivel o una línea del gráfico abre la ventana en lo que se tocó
    const under = Array.isArray(picked.levels) ? picked.levels : [];
    setPickTab(levelLines(under).length ? 'lineas' : under.length ? 'zonas' : 'eventos');
    if (picked.time > lastTime) {
      setPick(lastTime);
      setPickNote('Esa vela todavía se está formando: se muestra la última cerrada.');
    } else {
      setPick(picked.time);
      setPickNote(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  // Si la simulación retrocede, la vela elegida puede quedar en el futuro: se suelta
  useEffect(() => {
    if (pick !== null && lastTime !== null && pick > lastTime) setPick(null);
  }, [pick, lastTime]);

  // Pide al motor lo que se cumple en lo recorrido: al cambiar la estrategia, al cerrar una vela o al elegir una.
  // Con la cocina en blanco y sin vela elegida no hay nada que pedir
  const blank = isBlank(doc);
  useEffect(() => {
    const state = requestRef.current;
    if (global) return undefined;   // El backtesting global pide la fase entera: lo hace el efecto de más abajo
    if (lastTime === null) return undefined;
    if (blank && pick === null) {
      state.controller?.abort();
      clearTimeout(state.again);
      state.serial += 1;
      state.flight = null;
      resultRef.current = null;
      setResult(null);
      setBusy(false);
      return undefined;
    }
    // Lo que hay en una vela ya cerrada no cambia al avanzar: mientras reproduce se pide una sola vez, salvo que falte
    // su order flow, que todavía se está detectando
    const known = candleRef.current;
    const askPick = pick !== null && (!isPlaying || known?.t !== pick || known?.flow === 'loading') ? pick : null;
    // Reproduciendo, un pedido a la vez: si cada vela nueva cortara el pedido en curso, a velocidad alta ninguno
    // terminaría y las filas quedarían atrás hasta pausar. El que está en curso termina y enseguida sale otro, con lo último
    // Lo adelantado todavía alcanza y es de esta estrategia: nada que pedir. Con una vela elegida sí se pide lo suyo
    const have = resultRef.current;
    const covered = have && have.docKey === engineDoc && have.tfName === timeframe && have.symbol === symbol
      && lastTime >= have.baseTime && lastTime <= have.refillAt;
    if (covered && askPick === null && !have.pending) return undefined;
    const asking = `${engineDoc}|${askPick}|${pickPrice}`;
    if (isPlaying && state.flight === asking) {
      state.queued = true;
      return undefined;
    }
    const run = async () => {
      state.timer = null;
      state.flight = asking;
      state.queued = false;
      clearTimeout(state.again);
      // Las velas del pedido: las cerradas y, por adelantado, las de los próximos segundos de reproducción
      let window_ = closedWindow(getCandles?.() || [], timeframe, currentTime, VIEW_BARS, aheadBars(speed, tfMs));
      if (!window_) { state.flight = null; return; }
      state.controller?.abort();
      const controller = new AbortController();
      state.controller = controller;
      const serial = ++state.serial;
      state.lastAt = Date.now();
      setBusy(true);
      try {
        const sendPick = askPick !== null && askPick >= window_.rows[window_.rows.length - window_.view][0] ? askPick : null;
        // Lo que calculan los indicadores encendidos del gráfico, con sus ajustes, en lo recorrido y en lo adelantado
        const tail = window_.rows.slice(-window_.view).map(row => ({ timestamp: row[0], open: row[1], high: row[2], low: row[3], close: row[4], volume: row[5] }));
        let page = getPage?.(tail, window_.view - window_.ahead) || null;
        const lacking = new Set();
        const pageKeys = [];
        for (const block of allBlocksOf(JSON.parse(engineDoc))) {
          const source = pageSource(block);
          if (!source) continue;
          const keys = block.id === 'pmark' ? [['marks', block.p.s]] : ['psube', 'ppos', 'pumbral', 'pgrande', 'pcruza', 'pgiro'].includes(block.id) ? [['nums', block.p.s]]
            : ['line', 'a', 'b'].filter(key => String(block.p[key] || '').startsWith('p:')).map(key => ['lines', block.p[key].slice(2)]);
          pageKeys.push(...keys);
          if (keys.some(([group, key]) => !page?.[group]?.[key])) lacking.add(source);
        }
        // Una marca del gráfico (el Swing) se conoce solo con lo ya ocurrido, y una serie puede no llegar tan lejos
        // como las velas (el delta real, el interés abierto todavía sin cargar): ahí se adelanta menos, o nada
        const drop = pageKeys.some(([group]) => group === 'marks') ? window_.ahead : aheadWithoutData(window_, page, pageKeys);
        // Sin nada adelantado, la cocina calcula vela por vela, como antes: a velocidad alta puede ir atrás, y lo dice
        const stepwise = window_.ahead > 0 && drop >= window_.ahead;
        setSlow(previous => (previous === stepwise ? previous : stepwise));
        if (drop > 0) ({ window: window_, page } = dropAhead(window_, page, drop));
        const hasPage = page && ['lines', 'nums', 'marks'].some(group => Object.keys(page[group] || {}).length);
        setMissing(previous => (previous.join('|') === [...lacking].join('|') ? previous : [...lacking]));
        const data = await evaluateKitchen(symbol, {
          tf: TF_MINUTES[timeframe], candles: window_.rows, view: window_.view, doc: JSON.parse(engineDoc),
          pick: sendPick, pickPrice: sendPick !== null ? pickPrice : null,
          // Los niveles de los VP fijos del gráfico: el motor los ordena con sus zonas, por cercanía al clic
          ...(sendPick !== null && offersRef.current.length ? { offers: offersRef.current } : {}),
          ...(hasPage ? { page: { lines: page.lines, nums: page.nums, marks: page.marks } } : {}),
          ...(page?.settings && Object.keys(page.settings).length ? { settings: page.settings } : {})
        }, controller.signal);
        if (serial !== state.serial) return;
        // Vale mientras la hora simulada siga entre la vela del pedido y la mitad de lo adelantado: ahí se pide más
        const next = {
          ...data, tfName: timeframe, docKey: engineDoc, symbol, baseTime: window_.lastTime, endTime: window_.endTime, ahead: window_.ahead,
          refillAt: window_.atEnd ? Infinity : window_.lastTime + Math.floor(window_.ahead / 2) * tfMs
        };
        resultRef.current = next;
        setResult(next);
        if (data.candle) {
          candleRef.current = data.candle;
          setCandleInfo(data.candle);
        }
        setError(null);
        // El order flow se detecta en segundo plano: mientras falte, se vuelve a preguntar
        if (data.pending) state.again = setTimeout(() => setRetry(value => value + 1), PENDING_GAP_MS);
      } catch (problem) {
        if (problem.name === 'AbortError' || serial !== state.serial) return;
        setError(problem.message || 'No se pudo consultar el backend');
      } finally {
        if (serial === state.serial) {
          setBusy(false);
          state.flight = null;
          if (state.queued) { state.queued = false; setRetry(value => value + 1); }
        }
      }
    };
    const gap = isPlaying ? PLAYING_GAP_MS : PAUSED_GAP_MS;
    const wait = Math.max(isPlaying ? 0 : PAUSED_GAP_MS, state.lastAt + gap - Date.now());
    clearTimeout(state.timer);
    state.timer = setTimeout(run, wait);
    return () => clearTimeout(state.timer);
    // currentTime no va: solo importa cuando cierra una vela (lastTime). profilesKey: con una vela elegida, sus zonas
    // incluyen los niveles de los VP fijos, que pueden cambiar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, timeframe, engineDoc, blank, lastTime, pick, pickPrice, isPlaying, retry, speed, pick !== null ? profilesKey : '']);

  // Los ajustes de los indicadores del gráfico (29/11): se miran cada tanto, porque se cambian en sus modales, fuera de
  // esta pestaña. Con ellos se cuenta en el backtesting global y se guarda cada versión
  const [liveKey, setLiveKey] = useState('');
  useEffect(() => {
    if (!getSettings) return undefined;
    const read = () => {
      let next = '';
      try { next = JSON.stringify(getSettings() || {}); } catch { /* Sin gráfico todavía */ }
      setLiveKey(current => (current === next ? current : next));
    };
    read();
    const timer = setInterval(read, SETTINGS_GAP_MS);
    return () => clearInterval(timer);
  }, [getSettings]);

  // El backtesting global (29/11): lo que cuenta la estrategia en la fase 1 entera, con los ajustes del gráfico. Contar no
  // gasta nada (no queda en el registro de variantes). Se pide al cambiar la estrategia, la vela elegida o los ajustes;
  // la primera vez de cada marco y fase el backend lee los trades de toda la fase y responde `pending` mientras tanto
  useEffect(() => {
    if (!global) return undefined;
    const state = requestRef.current;
    if (timeframe === '1m' || !TF_MINUTES[timeframe]) {
      state.serial += 1;
      resultRef.current = null;
      setResult(null);
      setError('El backtesting global no tiene 1 minuto: elige 5M o más en el gráfico.');
      return undefined;
    }
    if (blank && pick === null) {
      state.controller?.abort();
      clearTimeout(state.again);
      state.serial += 1;
      resultRef.current = null;
      setResult(null);
      setBusy(false);
      setError(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      state.controller?.abort();
      clearTimeout(state.again);
      const controller = new AbortController();
      state.controller = controller;
      const serial = ++state.serial;
      setBusy(true);
      try {
        const data = await evaluateGlobal(symbol, {
          // Con su salida: las ayudas (el costo del stop, el acierto mínimo) se miden con ella
          tf: TF_MINUTES[timeframe], doc: { ...JSON.parse(engineDoc), exit: JSON.parse(exitKey) }, settings: liveKey ? JSON.parse(liveKey) : {},
          pick, pickPrice: pick !== null ? pickPrice : null,
          // Sin gasto de las fases (03/12): además, los trades de la estrategia en la fase (R y acierto)
          free: !!global?.free
        }, controller.signal);
        if (serial !== state.serial) return;
        const next = { ...data, tfName: timeframe, docKey: engineDoc, symbol };
        resultRef.current = next;
        setResult(next);
        if (data.candle) {
          candleRef.current = data.candle;
          setCandleInfo(data.candle);
        }
        setError(null);
        if (data.pending) state.again = setTimeout(() => setRetry(value => value + 1), PENDING_GLOBAL_MS);
      } catch (problem) {
        if (problem.name === 'AbortError' || serial !== state.serial) return;
        setError(problem.message || 'No se pudo consultar el backend');
      } finally {
        if (serial === state.serial) setBusy(false);
      }
    }, PAUSED_GAP_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!global, !!global?.free, symbol, timeframe, engineDoc, exitKey, liveKey, blank, pick, pickPrice, retry]);

  useEffect(() => () => { requestRef.current.controller?.abort(); clearTimeout(requestRef.current.again); }, []);

  // Otra moneda u otro marco: lo calculado ya no vale. Solo al cambiar: al montarse todo está en blanco, y en desarrollo
  // React corre dos veces los efectos al montar, lo que borraba el bloque abierto que llega desde una corrida (29/11)
  const shownFor = useRef(`${symbol}|${timeframe}`);
  useEffect(() => {
    if (shownFor.current === `${symbol}|${timeframe}`) return;
    shownFor.current = `${symbol}|${timeframe}`;
    resultRef.current = null; setResult(null); setPick(null); setFocus(null); setFocusZone(null); setCandleInfo(null); candleRef.current = null;
  }, [symbol, timeframe]);

  // Lo único que se muestra: la respuesta recortada a la última vela cerrada en la hora simulada. En el backtesting
  // global, la fase 1 entera: la respuesta llega hasta su última vela y ahí no hay hora simulada
  const fresh = useMemo(() => {
    if (!result || result.tfName !== timeframe) return null;
    if (global) return Array.isArray(result.times) && result.times.length ? asOf(result, result.times[result.times.length - 1], Number.MAX_SAFE_INTEGER) : null;
    return lastTime !== null ? asOf(result, lastTime, VIEW_BARS) : null;
  }, [result, timeframe, lastTime, !!global]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Reproduciendo, lo calculado puede ir unas velas atrás de la última cerrada
  const evalTime = fresh?.times?.length ? fresh.times[fresh.times.length - 1] : null;
  const behind = !global && evalTime !== null && lastTime !== null && lastTime > evalTime ? Math.round((lastTime - evalTime) / tfMs) : 0;
  const focusBlock = focus ? allBlocksOf(doc).find(block => block.uid === focus) : null;
  const zone = doc.zone;
  const openZone = focusZone && zone.picks.some(item => item.uid === focusZone) ? focusZone : null;

  // Lo que se pinta en el gráfico: una fila por capa, las señales, las líneas, la vela elegida y las zonas
  useEffect(() => {
    onBands?.(kitchenBands(fresh, {
      tf: timeframe, pick, focus: focusBlock ? focus : null, focusText: focusBlock ? blockText(focusBlock, side) : '', focusZone: openZone, behind
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, pick, focus, openZone, timeframe, side, doc, behind]);
  useEffect(() => () => onBands?.([]), []);   // eslint-disable-line react-hooks/exhaustive-deps

  // ==================== Paso 1.3: el aviso, la caja y la orden de una señal ====================

  useEffect(() => {
    try { localStorage.setItem(RUN_KEY, JSON.stringify(runPrefs)); } catch { /* Solo son preferencias */ }
  }, [runPrefs]);

  const exit = useMemo(() => normalizeExit(doc.exit), [doc.exit]);
  liveRef.current = { currentPrice, priceNow, currentTime, lastTime, tfMs, exit, run, name, savedAs, main, timeframe, stopHit };

  /** Quita del gráfico la caja de una propuesta que no llegó a ser una orden */
  const dropProposal = useCallback(() => {
    const current = alertRef.current;
    if (current?.status === 'proposed' && current.boxId) onDropBox?.(current.boxId);
  }, [onDropBox]);

  // Otra estrategia, otro marco u otra moneda: lo que ya pasó no avisa. Las señales cuentan desde la próxima vela que cierre
  const armKey = `${symbol}|${timeframe}|${engineDoc}`;
  useEffect(() => {
    seenRef.current = { key: armKey, until: liveRef.current.lastTime };
    dropProposal();
    setAlert(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armKey]);
  useEffect(() => () => dropProposal(), [dropProposal]);   // Al salir de la pestaña, una propuesta sin usar no queda en el gráfico

  // Si la simulación retrocede, las velas que vuelven a cerrar avisan otra vez. Una propuesta vale SIGNAL_LATE_MAX velas
  useEffect(() => {
    if (lastTime === null) return;
    const seen = seenRef.current;
    if (seen.until === null || seen.until === undefined || lastTime < seen.until) seen.until = lastTime;
    const current = alertRef.current;
    if (current?.status === 'proposed' && (lastTime > current.signal.time + SIGNAL_LATE_MAX * tfMs || lastTime < current.signal.time)) {
      dropProposal();
      setAlert({ ...current, status: 'expired', boxId: null });
    }
  }, [lastTime, tfMs, dropProposal]);

  // Cada respuesta del motor: si cerró una vela con señal, se avisa una sola vez. Solo velas ya cerradas en la hora simulada
  useEffect(() => {
    const live = liveRef.current;
    const seen = seenRef.current;
    if (!fresh || fresh.docKey !== engineDoc || seen.key !== armKey || live.lastTime === null || fresh.pending) return;
    const evalTime = fresh.times?.length ? Math.min(fresh.times[fresh.times.length - 1], live.lastTime) : null;
    if (evalTime === null) return;
    const signal = live.run.on ? freshSignal(fresh, { seenUntil: seen.until, lastTime: live.lastTime, tfMs: live.tfMs }) : null;
    seen.until = Math.max(seen.until ?? evalTime, evalTime);
    if (!signal) return;
    dropProposal();
    const base = { signal, at: Date.now() };
    // El reloj se detuvo en el cierre de esta vela para atender la señal: si no toca quedar en pausa, sigue
    const hit = live.stopHit;
    const byStop = !!hit && hit.time === signal.time + live.tfMs && hitRef.current !== hit.nonce;
    if (byStop) hitRef.current = hit.nonce;
    const resume = () => { if (byStop) onPlay?.(); };
    if (signal.missed) { setAlert({ ...base, status: 'missed' }); resume(); return; }
    if (signal.both) { setAlert({ ...base, status: 'both' }); resume(); return; }   // Largo y corto en la misma vela: no entra
    if (isBusy?.(live.savedAs.id)) { setAlert({ ...base, status: 'busy' }); resume(); return; }   // Una a la vez, en la cuenta de esta estrategia
    const index = lastClosedIndex(live.main, live.timeframe, signal.time + live.tfMs);
    const bar = index >= 0 && live.main[index].timestamp === signal.time ? live.main[index] : null;
    // El precio de la hora del reloj (02/12; App 1 lo da con `priceNow`): el de la pantalla puede ser de una hora simulada
    // antes, y con él una señal vista tarde quedaba como una limit lejos del precio
    const clock = Number(live.priceNow?.());
    const plan = signalPlan(live.exit, { signal, candle: bar, entry: clock > 0 ? clock : live.currentPrice });
    if (!plan.ok) { setAlert({ ...base, status: 'error', message: plan.why }); resume(); return; }
    const full = {
      ...plan, time: live.lastTime + live.tfMs, sizeMode: live.exit.sizeMode, amount: live.exit.amount,
      tag: kitchenTag({ name: live.name, id: live.savedAs.id, version: live.savedAs.version, signal, mode: live.run.mode, from: plan.from })
    };
    if (live.run.mode === 'auto') {
      // Sin pausa, el reloj sigue antes de crear la orden: la imagen de apertura lo detiene y lo suelta como siempre
      if (!live.run.pause) resume();
      const out = onOrder?.({ ...full, boxId: null }) || { ok: false, why: 'Sin gestor de órdenes.' };
      setAlert(out.ok ? { ...base, status: 'opened', plan: full, order: out.order } : { ...base, status: 'error', plan: full, message: out.why });
    } else {
      setAlert({ ...base, status: 'proposed', plan: full, boxId: onBox?.(full) ?? null });
      if (!live.run.pause) resume();
    }
    if (live.run.pause) onPause?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);

  // Con lo adelantado se sabe en qué vela cae la próxima señal: el reloj se detiene justo en su cierre, para que el
  // aviso y la orden sean de esa vela a cualquier velocidad. Es solo una hora para el reloj: no se muestra
  useEffect(() => {
    const valid = result && result.docKey === engineDoc && result.tfName === timeframe && !result.pending;
    onStopAt?.(run.on && valid && lastTime !== null ? nextSignalClose(result, lastTime, tfMs) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, lastTime, run.on, engineDoc, timeframe]);
  useEffect(() => () => onStopAt?.(null), []);   // eslint-disable-line react-hooks/exhaustive-deps
  // Si el reloj se detuvo por una señal y nadie la atendió (ya estaba vista, o el aviso se apagó), sigue
  useEffect(() => {
    if (stopHit && hitRef.current !== stopHit.nonce) { hitRef.current = stopHit.nonce; onPlay?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopHit]);

  useEffect(() => { if (alert?.at) alertBoxRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [alert?.at]);

  /** «Abrir la orden»: con la caja como esté ahora en el gráfico, por si se movió */
  const openProposed = () => {
    const current = alertRef.current;
    if (current?.status !== 'proposed') return;
    const box = (getShapes?.() || []).find(shape => shape.id === current.boxId && shape.type === 'tpsl');
    const plan = box
      ? { ...current.plan, entry: box.entryPrice, stop: box.slPrice, target: box.tpPrice, side: box.tpPrice < box.entryPrice ? 'short' : 'long', boxId: box.id }
      : { ...current.plan, boxId: null };
    const out = onOrder?.(plan) || { ok: false, why: 'Sin gestor de órdenes.' };
    if (!out.ok) { setAlert({ ...current, message: out.why }); return; }
    setAlert({ ...current, status: 'opened', order: out.order, boxId: null, message: null });
    setConfirm(out.order);
  };
  const discardProposed = () => { dropProposal(); setAlert(null); };

  const change = useCallback((next) => { setDoc(next); setNotice(null); setAdded(null); }, []);
  const toggleHelp = (id) => setHelp(current => ({ ...current, [id]: !current[id] }));
  const seen = fresh?.seen || 0;
  const candle = candleInfo && candleInfo.t === pick ? candleInfo : null;
  const expressSide = side === 'both' ? viewSide : side;

  // Cada bloque de una serie del gráfico se ofrece solo en las series donde dice algo (un giro, en el flow; un valor
  // grande, en el histograma)
  const fitsSeries = (item) => { const def = blockDef(item.id); return !def?.series || def.series.some(([key]) => key === item.p?.s); };
  const offered = (item) => {
    const def = blockDef(item.id);
    const p = { ...item.p, ...(def?.sided && !isAbsDir(item.p?.dir) ? { dir: relativeDir(item.d || 1, side, viewSide) } : {}) };
    const parts = [];
    if (Number.isFinite(item.obs?.pct)) parts.push(`ahora, ${item.obs.pct > 0 ? '+' : ''}${item.obs.pct} %`);
    if (Number.isFinite(item.obs?.x)) parts.push(`ahora, ${item.obs.x} veces lo típico`);
    if (item.obs?.atr !== undefined) parts.push(`ahora, ${item.obs.atr} ATR`);
    if (item.obs?.meter !== undefined) parts.push(`ahora, ${item.obs.meter > 0 ? '+' : ''}${item.obs.meter}`);
    if (Number.isFinite(item.obs?.share)) parts.push(`ahora, ${item.obs.share} % del volumen${item.id === 'cvd' ? ' de esas velas' : ''}`);
    if (item.late) parts.push(`se supo ${candles(item.late)} después`);
    return { id: item.id, p, note: parts.join(' · ') };
  };

  // La capa de zona: lo que el usuario elige en el gráfico, o uno de sus dibujos
  const usedPick = (candidate) => zone.picks.some(item => samePick(item, candidate));
  const full = zone.picks.length >= MAX_PICKS;
  const addZone = (candidate) => {
    const next = addPick(doc, candidate);
    change(next);
    if (next !== doc) {
      const item = next.zone.picks[next.zone.picks.length - 1];
      setFocusZone(item.uid);   // Recién elegida, se resalta en el gráfico
      setAdded({ text: pickText(item, side, item.type === 'one' ? pickRange(item, price) : ''), where: 'la capa 2 · Zona' });
    }
  };
  const zoneNote = (item) => {
    const parts = [item.under ? 'bajo tu clic' : item.touch ? 'esta vela la toca' : Number.isFinite(item.gapAtr) ? `a ${item.gapAtr} ATR de esta vela` : ''];
    if (ZONE_TYPES[item.kind]?.shown) parts.push(`la dibuja «${ZONE_TYPES[item.kind].shown}»`);
    if (item.own) parts.push('cuenta desde ahora');
    return parts.filter(Boolean).join(' · ');
  };
  // Las zonas de la vela elegida. Las que vuelven con `ref` son de la página (un nivel de un VP fijo): se suman como
  // están ahora en el gráfico
  const offerByRef = new Map([...profiles.flatMap(group => group.zones.map(item => [item.id, item])), ...levelOffers.map(item => [item.id, item])]);
  // Una línea del gráfico bajo el clic (el VWAP, una EMA, el Alligator): sus condiciones no dependen de esa vela
  const lineOffers = pickLines.flatMap(line => [
    { id: 'side', p: { ...blockDef('side').p, line, dir: 'favor' } }, { id: 'lejos', p: { ...blockDef('lejos').p, line } },
    { id: 'cross', p: { ...blockDef('cross').p, line, dir: 'favor' } }, { id: 'bounce', p: { ...blockDef('bounce').p, line, dir: 'favor' } }
  ]);
  const candleZones = (candleInfo && candleInfo.t === pick ? candleInfo.zones || [] : [])
    .map(item => (item.ref === undefined ? item : offerByRef.has(item.ref) ? { ...item, own: offerByRef.get(item.ref) } : null))
    .filter(Boolean);
  // Un dibujo cuenta desde ahora (la hora simulada en que se suma), no desde antes: se dibujó sabiendo lo que pasó
  const drawn = drawnZones(getShapes?.() || shapes || [], Number.isFinite(currentTime) ? currentTime : null);
  // Un bloque recién sumado queda abierto: sus opciones (velas, umbrales, sentido) a la vista, y resaltado en el gráfico
  // El buscador, abierto para un paso: un clic en una vela ofrece solo lo que ocurrió en ella; aquí está todo lo demás
  const openPalette = (index) => {
    setPaletteStep(index);
    setPalette(true);
    setTimeout(() => paletteRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 0);
  };
  const addOpen = (next) => {
    change(next);
    const before = new Set(allBlocksOf(doc).map(block => block.uid));
    const fresh_ = allBlocksOf(next).find(block => !before.has(block.uid));
    if (fresh_) {
      setFocus(fresh_.uid);
      setAdded({ text: blockText(fresh_, next.side), where: whereOf(next, fresh_.uid) });
    }
  };
  // El buscador con el lado elegido: el mismo bloque, alcista o bajista
  // «Todas las de un tipo» sin pasar por una vela (03/12, el usuario: «no me deja escoger algo para la zona»)
  const addKindZone = (kind, dir = 'any') => {
    const next = addPick(doc, { type: 'kind', kind, dir: SIDELESS_ZONES.includes(kind) ? 'any' : dir });
    if (next === doc) { setNotice('Esa zona ya está en la capa 2, o la capa ya tiene todas las que admite.'); return; }
    change(next);
    setAdded({ text: ZONE_TYPES[kind].all, where: 'la capa 2 · Zona' });
  };
  const zoneOptions = ZONE_KINDS.flatMap(kind => (SIDELESS_ZONES.includes(kind)
    ? [[`${kind}|any`, ZONE_TYPES[kind].all]]
    : [[`${kind}|favor`, `${ZONE_TYPES[kind].all}, a favor`], [`${kind}|contra`, `${ZONE_TYPES[kind].all}, en contra`], [`${kind}|any`, `${ZONE_TYPES[kind].all}, de los dos lados`]]));
  const paletteProto = (def) => protoOf(def.id, paletteWay && def.sided && !def.series ? { dir: relativeDir(paletteWay, side, viewSide) } : {});
  const addZoneEvent = (id) => addOpen(addBlock(doc, pick !== null ? 'auto' : 'step', protoOf(id), pick, tfMs));
  const flowInfo = fresh?.flow || null;
  // Dónde está en firme lo que se ofrece ('' si no está): así la ventana de la vela lo confirma
  const isUsed = (item) => {
    const found = allBlocksOf(doc).find(block => block.id === item.id && JSON.stringify(block.p) === JSON.stringify({ ...blockDef(item.id).p, ...item.p }));
    return found ? whereOf(doc, found.uid) || true : '';
  };
  const addFromCandle = (target, item) => {
    const at = pick + (item.lateMs || 0);
    addOpen(addBlock(doc, target, { id: item.id, p: item.p }, at, tfMs));
  };

  const pickedCandle = pick !== null ? main[lastClosedIndex(main, timeframe, pick + tfMs)] : null;
  const verdicts = candleVerdict(candle, doc);
  const stepsInfo = fresh?.steps || [];
  const usedSteps = doc.gat.map((step, i) => (step.blocks.length ? i : -1)).filter(i => i >= 0);
  const infoOfStep = (index) => stepsInfo[usedSteps.indexOf(index)] || null;

  // Las estrategias viven en el disco (28/11), donde también las lee la suite. Al abrir, lo que había en el navegador
  // se sube (lo que el disco no tenga) y el navegador queda como copia, por si el backend no responde
  const syncStore = useCallback(async () => {
    try {
      const local = loadStore();
      const remote = local.list.length ? await importStrategies(local.list) : await fetchStrategies();
      const { store: merged, pending } = mergeStores(local, remote);
      for (const item of pending) await putStrategy(item);
      saveStore(merged);
      setStore(merged);
      setStoreNote(null);
      return true;
    } catch (problem) {
      setStoreNote(`Las estrategias no se pudieron leer del disco (${problem.message}). Se muestran las de este navegador.`);
      return false;
    }
  }, []);
  useEffect(() => { syncStore(); }, [syncStore]);
  // Una estrategia guardada desde otra pestaña de esta ventana (la búsqueda) o desde la otra ventana: se vuelve a leer
  useEffect(() => {
    const reload = () => { syncStore(); };
    globalThis.addEventListener?.(STORE_EVENT, reload);
    return () => globalThis.removeEventListener?.(STORE_EVENT, reload);
  }, [syncStore]);

  // Los ajustes de los indicadores que lee la estrategia, como los guarda una versión (29/11): la cuenta del servidor
  // (kitchen_page.settings_for). Sin cómo leerlos (la suite) o sin backend, undefined: la versión se guarda sin ellos
  const currentSettings = async () => {
    if (!getSettings) return undefined;
    try { return await settingsFor(JSON.parse(engineDoc), getSettings() || {}); } catch { return undefined; }
  };

  // Con otro nombre que la estrategia abierta, o con «Guardar como nueva», es una estrategia nueva: la abierta queda igual.
  // Desde el 29/11 cada versión guarda los ajustes que lee (con otros es otra versión) y, en la simulación manual, las
  // fases del probador que se veían a la hora simulada. quiet: sin aviso de «sin cambios» (lo usa «Probar»)
  const save = async (asNew = false, quiet = false) => {
    const target = asNew === true ? null : saveTarget(store, savedAs.id, name);
    const settings = await currentSettings();
    const seen = mode === 'sim' ? seenPhases(currentTime) : [];
    const out = withVersion(store, { id: target, name, symbol, tf: timeframe, settings, seen }, doc);
    if (!out.saved && !out.touched) {
      if (!quiet) setNotice(`Sin cambios: ya está guardada como la versión ${out.version}. Para guardarla aparte, cámbiale el nombre o usa «Guardar como nueva».`);
      return { ...out, store };
    }
    if (!saveStore(out.store)) { setNotice('No se pudo guardar: el navegador no tiene espacio.'); return null; }
    setStore(out.store);
    if (out.saved) {
      // Una estrategia nueva se lleva lo resaltado de donde salió; desde un borrador sin guardar, lo resaltado pasa a ella
      const nextKey = strategyLevelsKey(symbol, out.id, scope);
      if (nextKey !== levelsKey) {
        copyLevels(levelsKey, nextKey);
        if (!savedAs.id) clearLevels(levelsKey);
      }
      setSavedAs({ id: out.id, version: out.version });
      setNotice(target ? `Guardada como la versión ${out.version}.` : `Guardada como estrategia nueva: «${out.store.list.find(item => item.id === out.id).name}», versión ${out.version}.`);
    } else if (!quiet) {
      setNotice(`Sin cambios: ya está guardada como la versión ${out.version}.`);
    }
    putStrategy(out.store.list.find(item => item.id === out.id))
      .then(() => { setStoreNote(null); onSaved?.(); })
      .catch(problem => setStoreNote(`La versión ${out.version} quedó solo en este navegador: el disco no respondió (${problem.message}). Se sube sola al volver a abrir la cocina.`));
    return out;
  };
  const open = (item, version) => {
    if (!isBlank(doc) && !window.confirm('Se reemplaza lo que hay en la cocina por la estrategia guardada. ¿Seguir?')) return false;
    change(normalizeDoc(version.doc));
    setName(item.name);
    setSavedAs({ id: item.id, version: version.v });
    setFocus(null);
    followTf(item.tf);
    return true;
  };
  // En el backtesting global (02/12): una estrategia guardada se abre en su marco. «Armar» cuenta y «Probar» corre en el
  // marco del gráfico, y una de 4h abierta con el gráfico en 15m se contaba y se probaba en 15m (y al guardarse quedaba
  // como de 15m). La simulación manual sigue contando en el marco a la vista
  function followTf(tf) {
    if (global?.setTimeframe && tf && tf !== timeframe) global.setTimeframe(tf);
  }
  // El gráfico de una estrategia (28/11): en el gráfico principal, la cocina pasa a ella (si no estaba ya) y se encienden los
  // indicadores que usa; en el 2.º gráfico, otra pestaña que sigue la reproducción con esos indicadores y lo resaltado de ella
  const viewStrategy = (item, where) => {
    const version = item.versions[item.versions.length - 1];
    const shown = savedAs.id === item.id ? (item.versions.find(v => v.v === savedAs.version) || version) : version;
    if (where === 'main' && savedAs.id !== item.id && !open(item, version)) return;
    onViewStrategy({ id: item.id, v: shown.v, name: item.name, indicators: strategyIndicators(shown.doc), where });
  };
  const drop = (item) => {
    if (!window.confirm(`Se borra «${item.name}» con sus ${item.versions.length} versiones. No se puede deshacer. ¿Borrarla?`)) return;
    // Primero el disco: si no responde, no se borra aquí (al abrir la cocina volvería a subirse)
    deleteStrategy(item.id).then(() => {
      saveStore(withoutStrategy(loadStore(), item.id));
      setStore(current => withoutStrategy(current, item.id));
      if (savedAs.id === item.id) setSavedAs({ id: null, version: 0 });
      clearLevels(strategyLevelsKey(symbol, item.id));   // Lo resaltado de una estrategia borrada se va con ella
      setStoreNote(null);
      onSaved?.();
    }).catch(problem => setStoreNote(`No se pudo borrar: el disco no respondió (${problem.message}).`));
  };
  // ==================== Pegar y copiar la estrategia en JSON, y el kit para otra IA (04/12) ====================
  const [paste, setPaste] = useState(null);   // null cerrado; { text, note, error } abierto
  const [copyBox, setCopyBox] = useState(null); // Lo que no se pudo copiar solo: { what, text }, para copiarlo a mano
  const copyText = (text, what) => {
    const done = () => { setCopyBox(null); setNotice(`${what} quedó copiado: pégalo donde lo necesites.`); };
    // Sin permiso al portapapeles se prueba el copiado de siempre; si tampoco, el texto queda a la vista para copiarlo a mano
    const old = () => {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      area.remove();
      if (ok) done();
      else setCopyBox({ what, text });
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(old);
    else old();
  };
  const downloadKit = () => {
    const url = URL.createObjectURL(new Blob([kitText()], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'KIT_COCINA_SONNET.md';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const openPasted = () => {
    const got = pasteDoc(paste?.text);
    if (got.error) { setPaste(current => ({ ...current, error: got.error, note: '' })); return; }
    if (!isBlank(doc) && !window.confirm('Lo pegado reemplaza lo que hay en la cocina. Lo que no esté guardado como versión se pierde. ¿Abrirlo?')) return;
    change(got.doc);
    setName('');
    if (!savedAs.id) clearLevels(levelsKey);
    setSavedAs({ id: null, version: 0 });
    setFocus(null);
    const notes = [...got.notes];
    if (got.dropped.length) notes.unshift(`Se ${got.dropped.length === 1 ? 'descartó un bloque' : `descartaron ${got.dropped.length} bloques`} que la cocina no conoce: ${[...new Set(got.dropped)].join(', ')}.`);
    setPaste(null);
    setNotice(`Estrategia pegada en la cocina, sin guardar todavía. ${notes.join(' ')}`.trim());
    // Las fórmulas se revisan aparte: una que no vale queda en la estrategia, pero no se cumple nunca
    Promise.all(got.formulas.map(f => checkFormula(f).catch(() => ({ ok: true })))).then(results => {
      const bad = results.map((out, i) => (out.ok ? null : `«${got.formulas[i]}»: ${out.error}`)).filter(Boolean);
      if (bad.length) setNotice(current => `${current || ''} Ojo, ${bad.length === 1 ? 'una fórmula no vale' : `${bad.length} fórmulas no valen`} y no se cumple${bad.length === 1 ? '' : 'n'} nunca hasta corregirla${bad.length === 1 ? '' : 's'} en sus opciones: ${bad.join(' ')}`);
    });
  };

  const empty = () => {
    if (!isBlank(doc) && !window.confirm('Se vacía la cocina. Lo que no esté guardado como versión se pierde. ¿Vaciar?')) return;
    change(blankDoc());
    setName('');
    if (!savedAs.id) clearLevels(levelsKey);   // Un borrador vaciado empieza sin nada resaltado; lo de una guardada queda con ella
    setSavedAs({ id: null, version: 0 });
    setFocus(null);
  };

  // ==================== Los ajustes de cada versión, «Probar» y las dos ventanas (29/11) ====================

  // Los ajustes del gráfico que lee esta estrategia: en el backtesting global vienen con lo contado; en la simulación
  // manual se piden aparte, con la misma cuenta del servidor
  useEffect(() => {
    if (global || !getSettings || !liveKey) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      settingsFor(JSON.parse(engineDoc), JSON.parse(liveKey))
        .then(found => { if (active) setChartSettings(found); })
        .catch(() => { if (active) setChartSettings(null); });
    }, 600);
    return () => { active = false; clearTimeout(timer); };
  }, [!!global, getSettings, liveKey, engineDoc]);   // eslint-disable-line react-hooks/exhaustive-deps
  const nowSettings = global ? (fresh?.docKey === engineDoc ? fresh?.settings ?? null : null) : chartSettings;
  const openItem = savedAs.id ? store.list.find(item => item.id === savedAs.id) : null;
  const openVersion = openItem?.versions?.find(version => version.v === savedAs.version) || null;
  const settingsDiff = openVersion && nowSettings ? settingsDifferences(openVersion.settings, nowSettings) : [];

  // En qué fases se probó cada versión de la estrategia abierta (backtesting global)
  useEffect(() => {
    if (!global || !savedAs.id) { setSpent(null); return undefined; }
    let active = true;
    fetchSpent(savedAs.id).then(data => { if (active) setSpent(data); }).catch(() => { if (active) setSpent(null); });
    return () => { active = false; };
  }, [!!global, savedAs.id, global?.refresh]);   // eslint-disable-line react-hooks/exhaustive-deps

  // «Probar» (backtesting global): guarda la versión (si cambió, con los ajustes de ahora) y la corre en el probador. El
  // resultado sale en la misma ventana. Cada versión probada es una variante más del registro
  const probe = async (all = false) => {
    if (!global || probing) return;
    if (!doc.gat.some(step => step.blocks.length)) { setNotice('Para probarla hace falta un gatillo: al menos un bloque en la capa 3.'); return; }
    if (zone.picks.some(item => item.type === 'one')) { setNotice('La estrategia tiene una zona fija, que solo vale en la simulación: cámbiala por todas las de su tipo o quítala para probarla.'); return; }
    setProbing(true);
    try {
      const prior = openVersion;
      const out = await save(false, true);
      if (!out?.id) return;
      const item = out.store.list.find(entry => entry.id === out.id);
      const version = item?.versions.find(entry => entry.v === out.version);
      if (!version) return;
      if (out.saved && prior && prior.settings === undefined && openItem?.id === out.id) {
        setNotice(`La versión ${prior.v} no guardó los ajustes de los indicadores: se prueba como la versión ${out.version}, con los del gráfico de ahora.`);
      } else if (out.saved) {
        setNotice(`Se prueba la versión ${out.version}, recién guardada.`);
      }
      await global.probe({ id: item.id, version: version.v, name: item.name, doc: version.doc, settings: version.settings || {}, tf: timeframe, seen: item.seen?.phases || [] }, { all });
    } finally {
      setProbing(false);
    }
  };

  // El panel del backtesting global (03/12): la mesa dice qué estrategia y versión está abierta y si tiene cambios sin
  // guardar, y la barra de corrida de abajo corre con «Probar» de aquí (guarda la versión si cambió y la prueba)
  const newName = !!openItem && openItem.name !== (String(name || '').trim().slice(0, 60) || 'Estrategia sin nombre');
  // settingsDiff es null cuando la versión no guardó sus ajustes (04/12: las de la cocina de la suite en vivo): cuenta como
  // un cambio, como dice su aviso. Leer su largo dejaba la página en blanco al abrir una de ellas con ajustes en el gráfico
  const dirty = !openVersion || docCore(openVersion.doc) !== docCore(doc) || newName
    || settingsDiff === null || settingsDiff.length > 0;
  const stateKey = JSON.stringify([savedAs.id, savedAs.version, name, dirty, newName, isBlank(doc), timeframe, openItem?.tf]);
  useEffect(() => {
    if (!global?.onState) return;
    global.onState({
      id: openItem ? savedAs.id : null, version: openVersion ? savedAs.version : 0, name, dirty, newName, blank: isBlank(doc), tf: timeframe, savedTf: openItem?.tf || null,
      meta: openItem && openVersion ? { id: openItem.id, version: openVersion.v, name: openItem.name, doc: openVersion.doc, settings: openVersion.settings || {}, tf: timeframe, seen: openItem.seen?.phases || [] } : null
    });
  }, [stateKey, !!openVersion]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (global?.probeRef) global.probeRef.current = probe;

  // Las dos ventanas de App 1: la misma estrategia guardada abierta en las dos sigue igual en las dos, y una se le puede
  // pasar a la otra. En la suite no: allí no hay otra ventana de App 1
  // synced: la versión que ya conoce la otra ventana (una versión nueva se avisa aunque el documento sea el mismo)
  const syncRef = useRef({ id: draft.id, json: docJson(draft.doc, draft.name), synced: draft.version || 0 });
  syncRef.current.id = savedAs.id;
  const channelRef = useRef(null);
  const ackRef = useRef(null);
  const openIncoming = (item) => {
    change(normalizeDoc(item.doc));
    setName(item.name || '');
    setSavedAs({ id: item.id || null, version: item.version || 0 });
    syncRef.current = { id: item.id || null, json: docJson(normalizeDoc(item.doc), item.name || ''), synced: item.version || 0 };
    setFocus(item.focus || null);   // Desde el resumen de una corrida, con un bloque a la vista
    setIncoming(null);
    followTf(item.tf);
    setNotice(`Abierta desde ${MODES[item.from] || 'la otra ventana'}: «${item.name || 'Estrategia sin nombre'}»${item.version ? `, versión ${item.version}` : ''}.`);
    syncStore();
  };
  const receiveRef = useRef(null);
  receiveRef.current = (item) => {
    takeHandoff(item);
    if (isBlank(doc) || (savedAs.id && item.id === savedAs.id)) openIncoming(item);
    else setIncoming(item);
  };
  useEffect(() => {
    if (live) return undefined;
    const channel = openChannel((message) => {
      if (message?.type === 'open' && message.to === mode) {
        channel.post({ type: 'ack', at: message.at, from: meRef.current });
        receiveRef.current?.(message);
      } else if (message?.type === 'store') {
        syncStore();
      } else if (message?.type === 'ack' && ackRef.current === message.at) {
        ackRef.current = null;
      } else if (takesChange(message, syncRef.current, meRef.current)) {
        const newer = (message.version || 0) !== (syncRef.current.synced || 0);
        syncRef.current.json = message.json;   // Lo que llega de la otra ventana no vuelve a salir
        syncRef.current.synced = message.version || 0;
        // Una versión que guardó la otra ventana: se vuelve a leer la lista, para tenerla con sus ajustes y sus fases (y
        // para no guardar aquí otra con el mismo número). La otra ventana ya la dejó en el navegador al guardarla
        if (newer) syncStore();
        setDoc(normalizeDoc(message.doc));
        setName(message.name || '');
        setSavedAs({ id: message.id, version: message.version || 0 });
        setNotice('Cambiada en la otra ventana de App 1: aquí quedó igual.');
      }
    });
    channelRef.current = channel;
    // Una estrategia que mandó la otra ventana antes de que esta se abriera
    const waiting = handoffFor(readHandoff(), mode);
    if (waiting) {
      channel.post({ type: 'ack', at: waiting.at, from: meRef.current });
      receiveRef.current?.(waiting);
    }
    return () => { channel.close(); channelRef.current = null; };
  }, [live, mode]);
  useEffect(() => {
    if (live || !savedAs.id) return undefined;
    const json = docJson(normalizeDoc(doc), name);
    if (syncRef.current.json === json && syncRef.current.synced === (savedAs.version || 0)) return undefined;
    const timer = setTimeout(() => {
      syncRef.current.json = json;
      syncRef.current.synced = savedAs.version || 0;
      channelRef.current?.post({ type: 'doc', id: savedAs.id, version: savedAs.version, name, doc, json, from: meRef.current });
    }, SYNC_GAP_MS);
    return () => clearTimeout(timer);
  }, [live, doc, name, savedAs]);
  // «Probar en el backtesting global ↗» y «Verla en la simulación manual ↗»: se guarda (si cambió) y pasa a la otra ventana
  const sendTo = async (to) => {
    const out = isBlank(doc) ? null : await save(false, true);
    const id = out?.id ?? savedAs.id;
    const version = out?.version ?? savedAs.version;
    const item = handoffOf({ to, from: mode, id, version, name, doc, symbol, tf: timeframe });
    writeHandoff(item);
    ackRef.current = item.at;
    channelRef.current?.post(item);
    if (to === 'global') {
      // Si el backtesting global ya está abierto en otra pestaña, la toma por el canal y responde: no se abre otra. Si no
      // responde pronto, se abre en esta moneda (el navegador deja abrir una ventana unos segundos después del clic)
      setTimeout(() => {
        if (ackRef.current !== item.at) {
          setNotice('Pasada al backtesting global: está en su pestaña «Armar», en la otra pestaña del navegador.');
          return;
        }
        let win = null;
        try {
          win = window.open('', 'app1-backtesting-global');
          if (win && !/[?&]probador=1/.test(win.location.search || '')) win.location.href = globalUrl(symbol);
        } catch { win = null; }
        win?.focus?.();
        setNotice(win ? 'Pasada al backtesting global: está en su pestaña «Armar».' : 'El navegador no dejó abrir la ventana: abre el backtesting global desde el inicio de App 1; la estrategia te espera en su pestaña «Armar» 10 minutos.');
      }, GLOBAL_ACK_MS);
    } else {
      try { window.opener?.focus?.(); } catch { /* Otra ventana */ }
      setTimeout(() => {
        setNotice(ackRef.current === item.at
          ? 'La simulación manual no respondió: ábrela en otra pestaña e inicia la simulación. Su pestaña «Cocina» toma la estrategia al abrirse (la espera 10 minutos).'
          : 'Pasada a la simulación manual: está en su pestaña «Cocina».');
      }, 900);
    }
  };

  const paletteTarget = Math.max(0, Math.min(doc.gat.length - 1, paletteStep ?? doc.gat.length - 1));
  const found = useMemo(() => {
    const text = search.trim().toLowerCase();
    return allBlocks().filter(def => !text || def.name.toLowerCase().includes(text) || blockText(protoOf(def.id), expressSide).toLowerCase().includes(text));
  }, [search, expressSide]);

  // La ventana de la vela elegida (28/11, pedido del usuario): flota sobre el gráfico, a la izquierda del panel, y el
  // panel queda como estaba. Se arrastra por su título
  const popPlace = () => {
    if (popPos) return popPos;
    const rect = panelRef.current?.getBoundingClientRect?.();
    const view = panelRef.current?.ownerDocument?.defaultView || window;
    // A la izquierda del panel, sobre el gráfico (la simulación manual). Si no cabe (en el backtesting global el panel va a
    // la izquierda), a su derecha
    const before = (rect ? rect.left : view.innerWidth) - POP_WIDTH - 18;
    const left = before >= 8 || !rect ? Math.max(8, before) : Math.min(rect.right + 18, Math.max(8, view.innerWidth - POP_WIDTH - 8));
    return { left, top: Math.max(70, Math.min(rect ? rect.top : 70, view.innerHeight - 260)) };
  };
  const dragPop = (event) => {
    if (event.button !== 0 || event.target.closest('button')) return;
    const from = popPlace();
    const start = { x: event.clientX, y: event.clientY };
    const host = event.currentTarget.ownerDocument;
    const view = host.defaultView || window;
    const move = (e) => setPopPos({
      left: Math.max(0, Math.min(view.innerWidth - 80, from.left + e.clientX - start.x)),
      top: Math.max(0, Math.min(view.innerHeight - 60, from.top + e.clientY - start.y))
    });
    const stop = () => { host.removeEventListener('mousemove', move); host.removeEventListener('mouseup', stop); };
    host.addEventListener('mousemove', move);
    host.addEventListener('mouseup', stop);
    event.preventDefault();
  };
  // Lo que la estrategia tiene en firme, por capa: es lo que cuenta, se vea o no su bloque abierto
  const firmParts = [
    doc.ctx.length ? `contexto: ${doc.ctx.length === 1 ? '1 bloque' : `${doc.ctx.length} bloques`}` : '',
    zone.picks.length ? `zona: ${zone.picks.length === 1 ? '1 zona' : `${zone.picks.length} zonas`}` : '',
    ...doc.gat.map((step, i) => (step.blocks.length ? `paso ${i + 1}: ${step.blocks.length === 1 ? '1 bloque' : `${step.blocks.length} bloques`}` : ''))
  ].filter(Boolean);

  const chip = (block) => (
    <Chip key={block.uid} block={block} side={side} expressSide={expressSide} info={fresh?.blocks?.[block.uid]} seen={seen} open={focus === block.uid} phase={!!global}
      onOpen={() => setFocus(current => (current === block.uid ? null : block.uid))}
      onChange={fn => change(editBlock(doc, block.uid, fn))}
      onRemove={() => { change(removeBlock(doc, block.uid)); if (focus === block.uid) setFocus(null); }} />
  );

  return (
    <div className="kt-panel" ref={panelRef}>
      <div className="kt-head">
        <h3>Cocina de estrategias</h3>
        <HelpToggle open={!!help.general} onClick={() => toggleHelp('general')} />
      </div>
      {help.general && (
        <>
          <HelpCard id="general" />
          <HelpCard id="elegir" />
        </>
      )}

      {alert && (
        <div ref={alertBoxRef} className={`kt-verdict${alert.status === 'proposed' || alert.status === 'opened' ? ' yes' : ' near'}`}>
          <strong>
            Señal de {alert.signal.side > 0 ? 'largo' : 'corto'} en la vela del {when(alert.signal.time)}
            {alert.signal.late > 0 ? ` · llegó ${candles(alert.signal.late)} tarde` : ''}
          </strong>
          {alert.plan && (
            <div>
              Entrada {price(alert.plan.entry)} · stop {price(alert.plan.stop)} ({Math.round(alert.plan.riskAtr * 100) / 100} ATR, {STOP_FROM[alert.plan.from]})
              {' '}· objetivo {price(alert.plan.target)} ({alert.plan.rr}R) · {alert.plan.sizeMode === 'risk' ? `arriesga ${alert.plan.amount} USDT` : `${alert.plan.amount} USDT`}
            </div>
          )}
          {alert.plan?.note && <div className="kt-count">{alert.plan.note}</div>}
          {alert.status === 'proposed' && (
            <>
              <div className="kt-count">La caja TP/SL está en el gráfico: puedes moverla antes de abrir. Vale {candles(SIGNAL_LATE_MAX)}; entra al precio del momento.</div>
              <div className="kt-row">
                <button type="button" className="btn-quick kt-main" onClick={openProposed}>Abrir la orden</button>
                <button type="button" className="btn-quick" onClick={discardProposed}>Descartar</button>
              </div>
            </>
          )}
          {alert.status === 'opened' && (
            <div className="ok">✓ Orden abierta{alert.order?.tradeNumber ? ` (trade #${alert.order.tradeNumber})` : alert.order?.status === 'pending' ? ', esperando su precio' : ''}: está en el historial, marcada como nacida de la cocina.</div>
          )}
          {alert.status === 'busy' && <div className="no">Esta estrategia ya tiene una posición abierta o una orden esperando en su cuenta: va una a la vez, así que esta señal solo avisa.</div>}
          {alert.status === 'missed' && <div className="no">Pasaron {candles(alert.signal.late)} desde esa vela (la reproducción iba más rápido que el cálculo): ya no se propone la orden. Vale hasta {candles(SIGNAL_LATE_MAX)} después.</div>}
          {alert.status === 'both' && <div className="no">Esa vela dio señal de largo y de corto a la vez: no se abre ninguna, como en el backtesting global.</div>}
          {alert.status === 'expired' && <div className="no">La propuesta venció sin abrirse: pasaron más de {candles(SIGNAL_LATE_MAX)}. Su caja se quitó del gráfico.</div>}
          {alert.message && <div className="no">{alert.message}</div>}
          {alert.status !== 'proposed' && (
            <div className="kt-row"><button type="button" className="btn-quick" onClick={() => setAlert(null)}>Cerrar el aviso</button></div>
          )}
        </div>
      )}
      {confirm && <OrderConfirmationModal order={confirm} currentPrice={currentPrice} onClose={() => setConfirm(null)} />}

      {error && <div className="kt-error">{error}</div>}
      {missing.length > 0 && (
        <div className="kt-hint">Enciende {missing.map(name => `«${name}»`).join(', ')} en Indicadores: hay bloques que leen lo que ese indicador calcula en el gráfico, con tus ajustes. Mientras esté apagado no cuentan.</div>
      )}
      {slow && !isBlank(doc) && (
        <div className="kt-note">Esta estrategia lee del gráfico el Swing, o el delta real de los footprints, que solo existen para lo ya ocurrido: se calcula vela por vela y no por adelantado. A velocidad alta puede ir unas velas atrás; una señal vale hasta {candles(SIGNAL_LATE_MAX)} después de la suya.</div>
      )}
      {lastTime === null && <div className="kt-note">{global ? 'Esperando las velas del gráfico…' : 'Todavía no cerró ninguna vela en este marco: avanza la simulación.'}</div>}
      {global && result?.pending && result.loading && (
        <div className="kt-hint">{result.loading.stage}{result.loading.total > 1 ? ` (${result.loading.done} de ${result.loading.total} partes)` : ''}. Lo que no depende de eso ya cuenta, y lo demás entra solo cuando termine.</div>
      )}
      {global && fresh?.pageErrors && Object.keys(fresh.pageErrors).length > 0 && (
        <div className="kt-note">No se pudo armar lo que lee del gráfico ({Object.entries(fresh.pageErrors).map(([key, why]) => `${key}: ${why}`).join('; ')}): esos bloques no cuentan.</div>
      )}
      {flowInfo?.state === 'loading' && (
        <div className="kt-hint">
          Order flow: leyendo los trades de este tramo{flowInfo.total > 1 ? ` (${flowInfo.done} de ${flowInfo.total} partes)` : ''}. La primera vez tarda; lo demás ya cuenta, y los bloques de order flow entran solos cuando termine.
        </div>
      )}
      {flowInfo?.state === 'error' && <div className="kt-error">No se pudo leer el order flow de este tramo ({flowInfo.message}). Los bloques de order flow no cuentan; se intenta de nuevo con la próxima vela o el próximo cambio.</div>}
      {flowInfo?.state === 'none' && allBlocksOf(doc).some(block => blockDef(block.id)?.flow) && (
        <div className="kt-note">{symbol} no tiene almacén de trades, o este marco no lo usa: los bloques de order flow de la estrategia no cuentan aquí.</div>
      )}
      {flowInfo?.state === 'ready' && Number.isFinite(flowInfo.liveDays) && allBlocksOf(doc).some(block => blockDef(block.id)?.flow) && (
        <div className="kt-note">{symbol} no tiene almacén oficial de trades: el order flow sale de sus {flowInfo.liveDays} días grabados en vivo. Los umbrales de los elementos relativos se calibran con esos días (lo normal son 30): con pocos son menos firmes, o no marcan todavía.</div>
      )}
      {flowInfo?.state === 'ready' && flowInfo.cover < 0.98 && (
        <div className="kt-note">El almacén de trades cubre el {Math.round(flowInfo.cover * 100)} % de estas velas: en el resto, los bloques de order flow no cuentan.</div>
      )}

      <div className="kt-row">
        <span className="kt-label">Busco</span>
        {['short', 'long', 'both'].map(value => (
          <button key={value} type="button" className={`kt-seg${side === value ? ' on' : ''}`} onClick={() => change(withSide(doc, value))}>{SIDE_NAMES[value]}</button>
        ))}
      </div>
      {side === 'both' && (
        <div className="kt-row">
          <span className="kt-label">Lo que elijo lo estoy viendo para un</span>
          {['short', 'long'].map(value => (
            <button key={value} type="button" className={`kt-seg${viewSide === value ? ' on' : ''}`} onClick={() => setViewSide(value)}>{value === 'short' ? 'corto' : 'largo'}</button>
          ))}
        </div>
      )}

      <div className="kt-legend">
        <span className="kt-chip state flat">estado</span><span>se cumple vela tras vela</span>
        <span className="kt-chip event flat">evento</span><span>ocurre en una vela</span>
        <span className="kt-chip zone flat">zona</span><span>un área de precio que dura</span>
      </div>

      <div className="kt-phrase">{global && isBlank(doc) ? 'Todavía está en blanco. Haz clic en una vela de la fase 1 del gráfico y elige lo que quieras usar.' : phrase(doc, price)}</div>
      {!isBlank(doc) && (
        <div className="kt-verdict yes">
          <strong>✓ En firme en la estrategia</strong> · {firmParts.join(' · ')}
          {added && <div className="ok">Recién agregado: «{added.text}» quedó en {added.where}.</div>}
          <div className="kt-count">Lo que está en sus capas cuenta siempre, aunque cierres su bloque, sueltes la vela o cambies de pestaña. Solo sale con su ×.</div>
        </div>
      )}

      {pick !== null && createPortal((() => {
        const place = popPlace();
        const events = candle ? candle.events.filter(fitsSeries) : [];
        const states = candle ? candle.states.filter(fitsSeries) : [];
        const counts = { zonas: candleZones.length, eventos: events.length, estados: states.length, lineas: lineOffers.length };
        const tab = counts[pickTab] || pickTab !== 'lineas' ? pickTab : 'eventos';
        return (
          <div className="level-menu kt-panel" role="dialog" aria-label="Lo que hay en la vela elegida"
            style={{ position: 'fixed', left: place.left, top: place.top, width: POP_WIDTH, maxHeight: `calc(100vh - ${place.top + 12}px)`, overflowY: 'auto', overflowX: 'hidden', boxSizing: 'border-box' }}>
            <div className="kt-card-head" onMouseDown={dragPop} style={{ cursor: 'move' }} title="Arrastra este título para mover la ventana">
              <strong>¿Qué hay en la vela del {when(pick)}?</strong>
              <button type="button" className="kt-x" onClick={() => setPick(null)} title="Cerrar y soltar esta vela" aria-label="Cerrar y soltar esta vela">×</button>
            </div>
            {pickNote && <div className="kt-note">{pickNote}</div>}
            {pickedCandle && pickedCandle.timestamp === pick && (
              <div className="kt-note">
                Cierre {priceText(pickedCandle.close, 2)}{candle?.rangeAtr !== null && candle?.rangeAtr !== undefined ? ` · rango de ${candle.rangeAtr} ATR` : ''} · volumen {volumeText(pickedCandle.volume)}
              </div>
            )}
            {!candle && <div className="kt-note">{!busy && fresh && pick < fresh.times[0] ? (global ? 'Esa vela queda antes de la fase 1: elige una de la fase.' : `Esa vela queda antes de las últimas ${candles(seen)}: elige una más reciente.`) : 'Mirando esa vela…'}</div>}
            {verdicts.map(verdict => (
              <div key={verdict.side} className={`kt-verdict${verdict.signal ? ' yes' : verdict.near ? ' near' : ''}`}>
                <strong>{verdict.title}</strong>
                {verdict.lines.map((line, i) => <div key={i} className={line.ok ? 'ok' : 'no'}>{line.ok ? '✓' : '✗'} {line.text}</div>)}
              </div>
            ))}
            {added && <div className="kt-verdict yes"><span className="ok">✓ «{added.text}» quedó en firme en {added.where}. Ya está en el panel de la cocina.</span></div>}
            <div className="kt-row">
              {PICK_TABS.filter(([id]) => id !== 'lineas' || counts.lineas > 0).map(([id, label]) => (
                <button key={id} type="button" className={`kt-seg${tab === id ? ' on' : ''}`} onClick={() => setPickTab(id)}>{label} · {candle || id === 'lineas' ? counts[id] : '…'}</button>
              ))}
            </div>
            {tab === 'lineas' && (
              <>
                <div className="kt-sub">Línea bajo tu clic · {pickLines.map(lineLabel).join(', ')}</div>
                {lineOffers.map((item, i) => (
                  <Offer key={`l${i}`} item={item} doc={doc} side={side} expressSide={expressSide} at={pick} tfMs={tfMs} onAdd={addFromCandle} used={isUsed(item)} />
                ))}
                <div className="kt-note">Una línea cambia con cada vela: estas condiciones no son de la vela del clic, se cumplen donde se cumplan. Cada una se puede dar vuelta y afinar después, en su bloque.</div>
              </>
            )}
            {candle && tab === 'zonas' && (
              <>
                {!candleZones.length && <div className="kt-note">Ninguna cerca: soportes y resistencias, FVG abiertos, order blocks, zonas de liquidaciones o niveles y clusters de tus VP fijos a menos de 3 ATR de la vela o de tu clic.</div>}
                {candleZones.map((item, i) => {
                  if (item.own) {
                    if (global) return null;   // Un nivel de un VP fijo o de un indicador es una zona fija: solo en la simulación
                    return (
                      <ZoneOffer key={`z${i}`} zone={item.own} note={zoneNote(item)} used={{ one: usedPick(item.own) }} full={full}
                        onOne={() => addZone(item.own)} oneLabel="Usar esta" />
                    );
                  }
                  const all = pickFromZone(item, 'kind', side, viewSide);
                  const one = pickFromZone(item, 'one', side, viewSide);
                  return (
                    <ZoneOffer key={`z${i}`} zone={item} note={zoneNote(item)} used={{ all: usedPick(all), one: usedPick(one) }} full={full}
                      onAll={() => addZone(all)} onOne={global ? undefined : () => addZone(one)} />
                  );
                })}
                {candleZones.length > 0 && (
                  <div className="kt-note">{global
                    ? '«Todas»: todas las de ese tipo, una regla que se prueba en el histórico. Una zona fija («Solo esta», un dibujo, un nivel elegido con un clic) no va aquí: se eligió viendo lo que pasó, y solo vale en la simulación manual.'
                    : '«Todas»: todas las de ese tipo, una regla que después se puede probar. «Solo esta»: esa franja fija, para seguirla en la simulación.'} Van a la capa 2 · Zona: no son un paso del gatillo.{full ? ` La capa admite hasta ${MAX_PICKS} zonas.` : ''}</div>
                )}
              </>
            )}
            {candle && tab === 'eventos' && (
              <>
                <div className="kt-note">Solo lo que ocurrió en esta vela. Para pedir otra cosa en el gatillo (un desequilibrio, volumen alto…), usa «+ Agregar un bloque a este paso» en la capa 3.</div>
                {candle.flow === 'loading' && <div className="kt-note">Los de order flow todavía se están leyendo: aparecen solos al terminar.</div>}
                {!events.length && <div className="kt-note">Ninguno de los que la cocina conoce.</div>}
                {events.map((item, i) => {
                  const offer = { ...offered(item), lateMs: (item.late || 0) * tfMs };
                  return <Offer key={`e${i}`} item={offer} doc={doc} side={side} expressSide={expressSide} at={pick + offer.lateMs} tfMs={tfMs} onAdd={addFromCandle} used={isUsed(offer)} />;
                })}
              </>
            )}
            {candle && tab === 'estados' && (
              <>
                {!states.length && <div className="kt-note">Ninguno se cumple en esta vela.</div>}
                {states.map((item, i) => {
                  const offer = offered(item);
                  return <Offer key={`s${i}`} item={offer} doc={doc} side={side} expressSide={expressSide} at={pick} tfMs={tfMs} onAdd={addFromCandle} used={isUsed(offer)} />;
                })}
              </>
            )}
            {candle && tab !== 'zonas' && tab !== 'lineas' && (
              <div className="kt-note">El primer botón es donde le toca por su vela: lo de una misma vela va junto, y lo de una vela posterior, a un paso después. «Contexto» lo pide como condición previa; «Paso N», como parte del gatillo. Ninguno de los dos lo vuelve zona: las zonas están en su pestaña.</div>
            )}
          </div>
        );
      })(), portalTarget)}
      {pick !== null && (
        <div className="kt-hint">Vela del {when(pick)} elegida: lo que hay en ella está en la ventana que flota sobre el gráfico. Lo que sumes ahí queda en firme en este panel. <button type="button" className="btn-quick" onClick={() => setPick(null)}>Soltar la vela</button></div>
      )}
      {pick === null && lastTime !== null && (
        <div className="kt-hint">Haz clic en una vela del gráfico para ver lo que se cumple en ella y sumarlo.</div>
      )}

      <div className="kt-layer">
        <div className="kt-layer-head">
          <strong>Capa 1 · Contexto <span>· lo que ya venía pasando</span></strong>
          <HelpToggle open={!!help.contexto} onClick={() => toggleHelp('contexto')} />
        </div>
        {help.contexto && <HelpCard id="contexto" />}
        {!doc.ctx.length && <div className="kt-empty">Aquí van los estados</div>}
        {doc.ctx.map(chip)}
        {doc.ctx.length > 0 && (
          <div className="kt-row small">
            <span className="kt-label">Se mira</span>
            <select value={doc.ctxWhen} onChange={e => change({ ...doc, ctxWhen: e.target.value })}>
              <option value="first">mientras se junta el paso 1</option>
              <option value="last">en la señal</option>
            </select>
            {fresh?.context?.has && <span className="kt-count">se cumple en {number(fresh.context.count)} de {candles(seen)}</span>}
          </div>
        )}
      </div>

      <div className="kt-layer">
        <div className="kt-layer-head">
          <strong>Capa 2 · Zona <span>· dónde</span></strong>
          <HelpToggle open={!!help.zona} onClick={() => toggleHelp('zona')} />
        </div>
        {help.zona && <HelpCard id="zona" />}
        {!zone.picks.length && <div className="kt-empty">Aquí van las zonas: haz clic en una del gráfico, o en la vela donde el precio la toca, o súmalas por tipo aquí abajo</div>}
        <div className="kt-row small">
          <span className="kt-label">Sumar todas las de un tipo</span>
          <select value="" aria-label="Sumar todas las zonas de un tipo" onChange={e => { const [kind, dir] = e.target.value.split('|'); if (kind) addKindZone(kind, dir); }}>
            <option value="">Elegir…</option>
            {zoneOptions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </div>
        {zone.picks.map((item, index) => (
          <React.Fragment key={item.uid}>
            {index > 0 && <div className="kt-count">o</div>}
            <ZoneChip pick={item} side={side} info={fresh?.zone?.picks?.[item.uid]} lastTime={lastTime} tfMs={tfMs} open={openZone === item.uid} phase={!!global}
              onAsKind={global && asKindPick(item, side, viewSide) ? () => change(addPick(removePick(doc, item.uid), asKindPick(item, side, viewSide))) : null}
              onOpen={() => setFocusZone(current => (current === item.uid ? null : item.uid))}
              onRemove={() => { change(removePick(doc, item.uid)); if (focusZone === item.uid) setFocusZone(null); }} />
          </React.Fragment>
        ))}
        {zone.picks.length > 0 && (
          <>
            <div className="kt-row small">
              <span className="kt-label">El precio</span>
              <select value={zone.rel} onChange={e => change(setZone(doc, { rel: e.target.value }))}>
                <option value="near">se acerca a</option>
                <option value="in">la toca</option>
                <option value="out">sale de</option>
              </select>
              {zone.rel === 'out' && (
                <>
                  <select value={zone.outDir} onChange={e => change(setZone(doc, { outDir: e.target.value }))} aria-label="Por dónde sale de la zona">
                    <option value="any">por cualquier lado</option>
                    <option value="up">hacia arriba</option>
                    <option value="down">hacia abajo</option>
                    <option value="favor">a favor del trade</option>
                    <option value="contra">en contra del trade</option>
                  </select>
                  <span>, hasta</span>
                  <input type="number" min={ZONE_OUT.min} max={ZONE_OUT.max} step={1} value={zone.outBars}
                    onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= ZONE_OUT.min) change(setZone(doc, { outBars: value })); }} />
                  <span>velas después</span>
                </>
              )}
              {zone.rel === 'near' && (
                <>
                  <input type="number" min={ZONE_NEAR.min} max={ZONE_NEAR.max} step={0.1} value={zone.atr}
                    onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= ZONE_NEAR.min) change(setZone(doc, { atr: value })); }} />
                  <span>ATR o menos</span>
                </>
              )}
            </div>
            {zone.rel === 'out' && (
              <div className="kt-note">El precio estuvo en la zona (alguna de las {candles(zone.outBars)} anteriores la tocó) y esta vela cierra fuera de ella, del lado que elijas. Vale vela tras vela mientras dure ese plazo: es una condición de la zona, no un gatillo.</div>
            )}
            <div className="kt-row small">
              <span className="kt-label">Se mira</span>
              <select value={zone.when} onChange={e => change(setZone(doc, { when: e.target.value }))}>
                <option value="first">mientras se junta el paso 1</option>
                <option value="last">en la señal</option>
              </select>
              {fresh?.zone?.has && (
                <span className="kt-count">se cumple en {number(fresh.zone.count)} de {candles(seen)} · el precio llegó {times(fresh.zone.arrivals)}</span>
              )}
            </div>
            <div className="kt-row small">
              <span className="kt-label">Pedir en un paso que el precio</span>
              <button type="button" className="btn-quick" onClick={() => addZoneEvent('ztoca')} title={blockDef('ztoca').help}>+ llegue a la zona</button>
              <button type="button" className="btn-quick" onClick={() => addZoneEvent('zrech')} title={blockDef('zrech').help}>+ la rechace</button>
            </div>
          </>
        )}
        {global ? (
          <div className="kt-note">Aquí no van las zonas fijas (tus dibujos, los niveles de tus VP fijos o de un indicador elegidos con un clic): se eligieron viendo lo que pasó, y solo valen en la simulación manual. Las de un tipo («todas las de su tipo») se calculan en cualquier fecha.</div>
        ) : (<>
        <div className="kt-sub">Tus dibujos · {drawn.length}</div>
        {!drawn.length && <div className="kt-note">Un rectángulo o una línea horizontal que dibujes en el gráfico aparece aquí, para usarlo como zona.</div>}
        {drawn.map(item => (
          <ZoneOffer key={item.id} zone={item} used={{ one: usedPick(item) }} full={full} onOne={() => addZone(item)} oneLabel="Usar esta" />
        ))}
        {drawn.length > 0 && <div className="kt-note">Un dibujo cuenta desde el momento en que lo sumas, no hacia atrás: lo trazaste viendo lo que ya pasó. Si después lo mueves, la zona de la estrategia no cambia: quítala y súmalo otra vez.</div>}
        <div className="kt-sub">Tus VP fijos · {profiles.length}</div>
        {!profiles.length && <div className="kt-note">Un perfil de volumen de rango fijo (VP Fixed Range) que tengas en el gráfico aparece aquí: su POC, su VAH, su VAL, su área de valor (del VAL al VAH) y sus clusters de volumen (las zonas de más volumen, dentro o fuera del área de valor) sirven de zona.</div>}
        {profiles.map(group => (
          <div key={group.id} className="kt-vp">
            <span className="kt-count">
              {group.label ? `Rango ${group.label} · ` : ''}{when(group.start)} a {Number.isFinite(currentTime) && group.end > currentTime ? 'ahora (su rango sigue abierto)' : when(group.end)}
              {group.real ? ' · volumen real' : ''}
            </span>
            <div className="kt-row">
              {group.zones.map(item => {
                const used = usedPick(item);
                const what = item.shape === 'va' ? 'el área de valor' : item.shape === 'node' ? `este cluster de volumen (${item.share !== null ? `${Math.round(item.share * 100)} % del volumen del perfil, ` : ''}${item.inValue ? 'dentro' : 'fuera'} del área de valor)` : `el ${VP_PARTS[item.shape]}`;
                return (
                  <button key={item.id} type="button" className="btn-quick" disabled={used || full} onClick={() => addZone(item)}
                    title={used ? 'Ya está en la estrategia' : `Usar ${what} de este perfil como zona fija: ${pickRange(item, price)}`}>
                    {used ? '✓ ' : ''}{item.shape === 'node' ? `Cluster ${pickRange(item, price)}${item.share !== null ? ` · ${Math.round(item.share * 100)} %` : ''}` : `${VP_PARTS[item.shape]}${item.shape === 'va' ? '' : ` ${price(item.lo)}`}`}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {profiles.length > 0 && <div className="kt-note">Un nivel de un VP fijo cuenta desde el momento en que lo sumas, con el precio que tiene ahora, no hacia atrás: el rango lo elegiste viendo lo que ya pasó. Si el perfil cambia después (su rango sigue abierto, o lo mueves), la zona de la estrategia no cambia: quítala y súmala otra vez.</div>}
        </>)}
      </div>

      <div className="kt-layer">
        <div className="kt-layer-head">
          <strong>Capa 3 · Gatillo <span>· qué tiene que pasar</span></strong>
          <HelpToggle open={!!help.gatillo} onClick={() => toggleHelp('gatillo')} />
        </div>
        {help.gatillo && <HelpCard id="gatillo" />}
        {doc.gat.map((step, index) => {
          const info = infoOfStep(index);
          return (
            <React.Fragment key={index}>
              {index > 0 && (
                <div className="kt-link">
                  <span>↓</span>
                  <select value={doc.links[index - 1]?.type || 'after'} onChange={e => change(setLink(doc, index - 1, { type: e.target.value }))}>
                    <option value="after">después</option>
                    <option value="same">al tiempo o después</option>
                    <option value="any">en cualquier orden</option>
                  </select>
                  <span>, hasta</span>
                  <input type="number" min={1} max={60} value={doc.links[index - 1]?.max || 5}
                    onChange={e => { const value = Number(e.target.value); if (value >= 1) change(setLink(doc, index - 1, { max: Math.min(60, Math.round(value)) })); }} />
                  <span>velas</span>
                </div>
              )}
              <div className="kt-step">
                <div className="kt-step-head">
                  <strong>Paso {index + 1}</strong>
                  {index === 0 && <HelpToggle open={!!help.paso} onClick={() => toggleHelp('paso')} label="¿Qué es un paso?" />}
                  {(doc.gat.length > 1 || step.blocks.length > 0) && (
                    <button type="button" className="kt-x" onClick={() => change(removeStep(doc, index))} title="Quitar este paso con lo que tiene" aria-label="Quitar este paso">×</button>
                  )}
                </div>
                {index === 0 && help.paso && <HelpCard id="paso" />}
                {!step.blocks.length && <div className="kt-empty">Aquí van los eventos{index === 0 ? ': lo primero que tiene que ocurrir' : ''}</div>}
                {step.blocks.map(chip)}
                <div className="kt-row small">
                  <button type="button" className="btn-quick" onClick={() => openPalette(index)}
                    title="Todos los bloques: order flow (desequilibrios, absorción, delta…), volumen alto, velas, VPA, estructura, Williams y líneas. Un clic en una vela ofrece solo lo que ocurrió en ella">
                    + Agregar un bloque a este paso
                  </button>
                </div>
                {step.blocks.length > 1 && (
                  <div className="kt-row small">
                    <select value={step.mode} onChange={e => change(setStep(doc, index, { mode: e.target.value }))}>
                      <option value="all">todos</option>
                      <option value="min">al menos</option>
                      <option value="any">cualquiera</option>
                    </select>
                    {step.mode === 'min' && (
                      <input type="number" min={1} max={step.blocks.length} value={Math.min(step.min, step.blocks.length)}
                        onChange={e => { const value = Number(e.target.value); if (value >= 1) change(setStep(doc, index, { min: Math.min(step.blocks.length, Math.round(value)) })); }} />
                    )}
                    {step.mode !== 'any' && (
                      <>
                        <span>, en</span>
                        <input type="number" min={1} max={20} value={step.win}
                          onChange={e => { const value = Number(e.target.value); if (value >= 1) change(setStep(doc, index, { win: Math.min(20, Math.round(value)) })); }} />
                        <span>velas</span>
                      </>
                    )}
                  </div>
                )}
                {info && (
                  <div className="kt-count">
                    Se cumple {times(info.done)}{usedSteps.indexOf(index) > 0 || doc.ctx.length || zone.picks.length ? `; encadenado con lo anterior, ${times(info.reached)}` : ''}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
        {doc.gat.length < MAX_STEPS && doc.gat[doc.gat.length - 1].blocks.length > 0 && (
          <button type="button" className="btn-quick" onClick={() => change(addStep(doc))}>+ Otro paso</button>
        )}
      </div>

      <div className="kt-layer">
        <div className="kt-layer-head">
          <strong>Capa 4 · Salida <span>· qué hace cada señal</span></strong>
          <HelpToggle open={!!help.salida} onClick={() => toggleHelp('salida')} />
        </div>
        {help.salida && <HelpCard id="salida" />}
        <div className="kt-row small">
          <span className="kt-label">Stop</span>
          <select value={exit.stop} onChange={e => change(setExit(doc, { stop: e.target.value }))}>
            <option value="atr">a una distancia de la entrada</option>
            <option value="candle">detrás de la vela de la señal</option>
            <option value="zone">en el borde lejano de la zona</option>
            <option value="swing">en el swing anterior (mínimo o máximo)</option>
          </select>
          {exit.stop === 'atr' ? (
            <>
              <input type="number" min={EXIT_LIMITS.atr[1]} max={EXIT_LIMITS.atr[2]} step={0.1} value={exit.atr}
                onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= EXIT_LIMITS.atr[1]) change(setExit(doc, { atr: value })); }} />
              <span>ATR</span>
            </>
          ) : (
            <>
              <span>, con</span>
              <input type="number" min={EXIT_LIMITS.buf[1]} max={EXIT_LIMITS.buf[2]} step={0.05} value={exit.buf}
                onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= 0) change(setExit(doc, { buf: value })); }} />
              <span>ATR de aire</span>
            </>
          )}
        </div>
        {exit.stop !== 'atr' && (
          <div className="kt-row small">
            <span className="kt-label">Si no se puede, a</span>
            <input type="number" min={EXIT_LIMITS.atr[1]} max={EXIT_LIMITS.atr[2]} step={0.1} value={exit.atr}
              onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= EXIT_LIMITS.atr[1]) change(setExit(doc, { atr: value })); }} />
            <span>ATR de la entrada</span>
          </div>
        )}
        {(exit.stop === 'zone' || exit.stop === 'swing') && (
          <div className="kt-row small" title="Si el borde de la zona o el swing queda más lejos que esto de la entrada, el stop va a la distancia de arriba. 0 = sin tope.">
            <span className="kt-label">A lo sumo a</span>
            <input type="number" min={EXIT_CAP[1]} max={EXIT_CAP[2]} step={0.5} value={exit.maxAtr}
              onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= 0) change(setExit(doc, { maxAtr: value })); }} />
            <span>ATR de la entrada (0 = sin tope)</span>
          </div>
        )}
        {exit.stop === 'zone' && !zone.picks.length && <div className="kt-note">La estrategia no tiene zonas en la capa 2: mientras no las tenga, el stop va en ATR.</div>}
        <div className="kt-row small">
          <span className="kt-label">Objetivo a</span>
          <input type="number" min={EXIT_LIMITS.rr[1]} max={EXIT_LIMITS.rr[2]} step={0.5} value={exit.rr}
            onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value >= EXIT_LIMITS.rr[1]) change(setExit(doc, { rr: value })); }} />
          <span>R (veces el riesgo)</span>
        </div>
        <div className="kt-row small">
          <span className="kt-label">Tamaño</span>
          <select value={exit.sizeMode} onChange={e => change(setExit(doc, { sizeMode: e.target.value }))}>
            <option value="risk">por riesgo</option>
            <option value="fixed">monto fijo</option>
          </select>
          <input type="number" min={EXIT_LIMITS.amount[1]} step={1} value={exit.amount}
            onChange={e => { const value = Number(e.target.value); if (e.target.value !== '' && value > 0) change(setExit(doc, { amount: value })); }} />
          <span>{exit.sizeMode === 'risk' ? 'USDT que se pierden si toca el stop' : 'USDT de posición'}</span>
        </div>
        {live && <div className="kt-note">En vivo la señal la da el servidor, al cierre de cada vela: se arma abajo, en «Estrategias guardadas», con la versión guardada.</div>}
        {armedHere && <div className="kt-note">Esta estrategia está armada en la simulación: la atiende su corredor, con la versión armada y en su propia cuenta (abajo, en «Estrategias guardadas»). Esta pestaña solo pinta; lo que cambies aquí no le llega hasta que la vuelvas a armar.</div>}
        {global && <div className="kt-note">En el backtesting global cada señal entra a mercado en la apertura de la vela siguiente, con las comisiones, una posición a la vez y el tope de la comisión del probador (una señal cuyo stop está tan cerca que la comisión pasa de 0.3 R no se opera). El tamaño no cambia el resultado en R.</div>}
        {!live && !armedHere && !global && (<>
        <div className="kt-sub">Cuando cierra una vela con señal</div>
        <div className="kt-row small">
          <label><input type="checkbox" checked={run.on} onChange={e => setRun(value => ({ ...value, on: e.target.checked }))} /> Avisar y armar la caja TP/SL</label>
          <label><input type="checkbox" checked={run.pause} disabled={!run.on} onChange={e => setRun(value => ({ ...value, pause: e.target.checked }))} /> Pausar la reproducción</label>
        </div>
        <div className="kt-row small">
          <span className="kt-label">La orden</span>
          {[['ask', 'Preguntar'], ['auto', 'Automática']].map(([value, label]) => (
            <button key={value} type="button" className={`kt-seg${run.mode === value ? ' on' : ''}`} disabled={!run.on} onClick={() => setRun(current => ({ ...current, mode: value }))}>{label}</button>
          ))}
        </div>
        <div className="kt-note">
          {!run.on ? 'Apagado: la cocina solo pinta dónde se cumple la estrategia.'
            : run.mode === 'auto' ? 'Automática: la orden se abre sola al precio del momento, con esta salida, y queda en el historial y en el Observador como cualquier orden manual.'
              : 'Preguntar: la caja queda propuesta en el gráfico y tú decides si abrir la orden. Puedes moverla antes.'}
          {' '}Va una posición a la vez en la cuenta de esta estrategia, cuenta desde la próxima vela que cierre y solo con esta pestaña abierta. Para que opere con la pestaña cerrada, o junto a otras, ármala abajo en la simulación.
        </div>
        </>)}
      </div>

      {fresh && !isBlank(doc) && global && (() => {
        const f = fresh.funnel || {};
        const ph = fresh.phase || {};
        const c = fresh.costs || {};
        const n = fresh.signals.length;
        const chain = [
          f.context !== null && f.context !== undefined ? `contexto en ${number(f.context)} velas` : null,
          f.zone !== null && f.zone !== undefined ? `contexto y zona en ${number(f.zone)}` : null,
          ...(f.steps || []).map((count, k) => `paso ${k + 1} encadenado en ${number(count)}`),
          n === 1 ? '1 señal' : `${number(n)} señales`
        ].filter(Boolean);
        return (
          <div className={`kt-total${n ? ' yes' : ''}`}>
            {usedSteps.length
              ? <>En la fase 1 de {symbol} en {timeframe}{ph.from ? ` (${ph.from} a ${ph.to})` : ''} la estrategia da <strong>{n === 1 ? '1 señal' : `${number(n)} señales`}</strong>{doc.side === 'both' && Number.isFinite(f.longs) ? ` (${number(f.longs)} de largo y ${number(n - f.longs)} de corto)` : ''}.</>
              : <>Todavía no hay gatillo: el contexto y la zona solos no dan señales.</>}
            {usedSteps.length > 0 && n < RARE_TRADES && <div className="no">Muy pocas: con menos de {RARE_TRADES} señales no alcanza para {RARE_TRADES} trades, y el probador no la da por buena aunque gane.</div>}
            {f.bars > 0 && <div className="kt-count">Embudo, en {candles(f.bars)} de la fase: {chain.join(' → ')}.</div>}
            {c.n > 0 && (
              <div className="kt-count">
                Con esta salida, el stop de las señales queda en la mediana a {Number(c.stopPct).toLocaleString('es-CO', { maximumFractionDigits: 2 })} % del precio y la comisión de ida y vuelta cuesta {c.feeR} R por trade: con el objetivo a {c.rr}R hace falta acertar al menos el {c.minWin} % para no perder.
                {c.capped ? ` En ${number(c.capped)} señales el stop queda tan cerca que la comisión pasa de 0.3 R: el probador no las opera.` : ''}
              </div>
            )}
            {fresh.pending && <div className="kt-count">Falta el order flow de la fase: esta cuenta todavía no incluye sus bloques.</div>}
            <div className="kt-count">Se lee así: {phrase(doc, price)}</div>
            {global?.free && fresh.quick && !fresh.quick.error && (
              <div className="kt-count" style={{ fontWeight: 600 }}
                title="Sin gasto de las fases: los trades de la estrategia en la fase 1 de esta moneda, con su salida, como «Probar» pero sin los controles al azar y sin quedar en el registro. No dice si le gana al azar: eso lo dice «Probar»">
                Sin gasto, en la fase 1 de {symbol}: {number(fresh.quick.n || 0)} trades · acierto {fresh.quick.winRate ?? '—'} % · {fresh.quick.avgR != null ? `${fresh.quick.avgR > 0 ? '+' : ''}${fresh.quick.avgR}` : '—'} R por trade · {fresh.quick.totalR != null ? `${fresh.quick.totalR > 0 ? '+' : ''}${fresh.quick.totalR}` : '—'} R en total{fresh.quick.profitFactor != null ? ` · factor de beneficio ${fresh.quick.profitFactor}` : ''}.
              </div>
            )}
            {global?.free && fresh.quick?.error && <div className="kt-count">Sin gasto: no se pudieron simular los trades ({fresh.quick.error}).</div>}
            <div className="kt-count">{global?.free
              ? 'Sin gasto de las fases: contar muestra el R y el acierto, y lo que pruebes con «Probar» no cuenta como variante. Lo que ves aquí ya no es una comprobación limpia.'
              : 'Contar no gasta nada: no queda en el registro. «Probar» sí: cada versión probada es una variante más. Aquí nunca se ven el R ni el acierto: eso lo dice «Probar».'}{busy ? ' Actualizando…' : ''}</div>
          </div>
        );
      })()}
      {fresh && !isBlank(doc) && !global && (
        <div className={`kt-total${fresh.signals.length ? ' yes' : ''}`}>
          {usedSteps.length
            ? <>La estrategia da <strong>{fresh.signals.length === 1 ? '1 señal' : `${number(fresh.signals.length)} señales`}</strong> en las últimas {candles(seen)} de {timeframe}.</>
            : <>Todavía no hay gatillo: el contexto y la zona solos no dan señales.</>}
          {usedSteps.length > 0 && !fresh.signals.length && <div className="kt-count">Mira en qué paso se corta: es el que tiene pocas o ninguna vez «encadenado».</div>}
          {fresh.pending && allBlocksOf(doc).some(block => blockDef(block.id)?.flow) && (
            <div className="kt-count">Falta el order flow: esta cuenta todavía no incluye sus bloques.</div>
          )}
          <div className="kt-count">Se lee así: {phrase(doc, price)}</div>
          <div className="kt-count">
            Solo cuenta velas ya cerradas en la hora simulada.
            {behind > 0 ? ` Calculado hasta la vela del ${when(evalTime)}: ${behind === 1 ? 'falta 1 vela' : `faltan ${number(behind)} velas`}, que entran en un momento.` : busy ? ' Actualizando…' : ' Al día.'}
          </div>
        </div>
      )}

      <div className="kt-layer" ref={paletteRef}>
        <div className="kt-layer-head">
          <strong>Buscar un bloque <span>· todos los bloques, también los que no ocurren en la vela elegida</span></strong>
          <button type="button" className="kt-help-toggle" onClick={() => setPalette(value => !value)}>{palette ? 'Cerrar' : 'Abrir'}</button>
        </div>
        {palette && (
          <>
            <input className="kt-search" type="search" placeholder="Buscar: EMA, volumen, martillo…" value={search} onChange={e => setSearch(e.target.value)} />
            <div className="kt-row small">
              <span className="kt-label">Los bloques con lado entran</span>
              {[[0, 'como vienen de fábrica'], [1, '▲ alcistas'], [-1, '▼ bajistas']].map(([value, label]) => (
                <button key={value} type="button" className={`kt-seg${paletteWay === value ? ' on' : ''}`} onClick={() => setPaletteWay(value)}>{label}</button>
              ))}
            </div>
            <div className="kt-note">Cada elemento es un solo bloque: su lado (alcista o bajista) se elige aquí o después, en el bloque, y cambia su color: borde verde con ▲, o rojo con ▼.</div>
            {BLOCK_FAMILIES.map(family => {
              const list = found.filter(def => def.fam === family.id);
              if (!list.length) return null;
              return (
                <div key={family.id}>
                  <div className="kt-sub">{family.name}</div>
                  {list.map(def => (
                    <div key={def.id} className="kt-offer">
                      <div className="kt-offer-text">
                        <span className={`kt-chip ${def.kind === STATE ? 'state' : 'event'} flat`} title={def.help} style={wayEdge(wayOf(paletteProto(def), expressSide))}>
                          <WayMark way={wayOf(paletteProto(def), expressSide)} />{blockText(paletteProto(def), expressSide)}
                        </span>
                      </div>
                      <div className="kt-offer-actions">
                        <button type="button" className={`btn-quick${def.kind === STATE ? ' kt-main' : ''}`} onClick={() => addOpen(addBlock(doc, 'ctx', paletteProto(def), null, tfMs))}>Contexto</button>
                        <button type="button" className={`btn-quick${def.kind === EVENT ? ' kt-main' : ''}`} onClick={() => addOpen(addBlock(doc, { step: paletteTarget }, paletteProto(def), null, tfMs))}>Paso {paletteTarget + 1}</button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
            {(() => {
              const words = search.trim().toLowerCase();
              const kinds = ZONE_KINDS.filter(kind => !words || `${ZONE_TYPES[kind].all} ${ZONE_TYPES[kind].shown || ''} zona`.toLowerCase().includes(words));
              if (!kinds.length) return null;
              return (
                <div>
                  <div className="kt-sub">Zonas: van a la capa 2 (dónde), no a un paso</div>
                  {kinds.map(kind => (
                    <div key={kind} className="kt-offer">
                      <div className="kt-offer-text"><span className="kt-chip zone flat" title={ZONE_TYPES[kind].help}>{ZONE_TYPES[kind].all}</span></div>
                      <div className="kt-offer-actions">
                        {SIDELESS_ZONES.includes(kind)
                          ? <button type="button" className="btn-quick kt-main" onClick={() => addKindZone(kind)}>Zona</button>
                          : <>
                            <button type="button" className="btn-quick kt-main" onClick={() => addKindZone(kind, 'favor')} title="Las que están del lado del trade: soportes en un largo, resistencias en un corto">Zona a favor</button>
                            <button type="button" className="btn-quick" onClick={() => addKindZone(kind, 'any')}>De los dos lados</button>
                          </>}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
            <div className="kt-note">Cada bloque entra con sus valores de fábrica: los del backtesting global. Un clic sobre él, ya en su capa, abre lo que se le puede cambiar.</div>
          </>
        )}
      </div>

      {global && (
        <div className="kt-layer">
          <div className="kt-layer-head"><strong>Probar <span>· en el probador, con sus fases</span></strong></div>
          {global.bar && <div className="kt-note">Se corre con la barra de abajo: dice qué versión, en qué moneda y en qué fase. Si hay cambios sin guardar, los guarda como una versión nueva antes de correrla.</div>}
          {!global.bar && <>
          <div className="kt-row">
            <button type="button" className="btn-quick kt-main" disabled={probing || global.busy || isBlank(doc)} onClick={() => probe(false)}>
              {probing ? 'Guardando y probando…' : `Probar en la fase ${global.phase} · ${symbol} · ${timeframe}`}
            </button>
          </div>
          <div className="kt-row small">
            <select value={global.coinGroup} disabled={probing || global.busy} onChange={e => global.setCoinGroup(e.target.value)} aria-label="Monedas de «Probar en todas»">
              {(global.groups || []).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <button type="button" className="btn-quick" disabled={probing || global.busy || isBlank(doc)} onClick={() => probe(true)}>Probar en todas (fase {global.phase} · {timeframe})</button>
          </div>
          <div className="kt-note">
            «Probar» guarda la versión (si cambió, con los ajustes de los indicadores de ahora) y la corre como una regla del probador, con los tres controles: el resultado sale aquí, en «Resumen» o en «Todas», y queda en el tablero. La fase se elige arriba, en el encabezado; {global.phase === 1 ? 'la 1 se puede repetir.' : `la ${global.phase} corre una sola vez cada versión.`}
          </div>
          </>}
          {openItem?.seen?.phases?.length > 0 && (
            <div className="kt-hint">
              Se cocinó en la simulación manual con fechas de la fase {openItem.seen.phases.join(' y la ')}: {openItem.seen.phases.includes(global.phase) ? `probarla en la fase ${global.phase} no llega limpio.` : 'esas fases no llegan limpias.'}
            </div>
          )}
          {spent?.versions && Object.keys(spent.versions).length > 0
            ? <div className="kt-count">Probada: {spentText(spent.versions)}.</div>
            : savedAs.id ? <div className="kt-count">Ninguna versión de esta estrategia se probó todavía.</div> : null}
        </div>
      )}

      {!global && (
      <div className="kt-layer">
        <div className="kt-layer-head"><strong>Resaltado <span>· lo importante de esta estrategia en el gráfico</span></strong></div>
        <AnalysisLevels
          symbol={levelsKey}
          time={Number.isFinite(currentTime) ? currentTime : Infinity}
          numbered
          title={savedAs.id ? `Resaltado en «${name || 'Estrategia sin nombre'}»` : 'Resaltado en este borrador'}
          hint="Con esta pestaña abierta, un clic sobre un POC, un soporte, un FVG, una marca o cualquier nivel del gráfico lo resalta en esta estrategia, con su número. Cada estrategia tiene lo suyo: lo de las demás no se ve, y la lista del análisis del trade (la del panel de trading) no cambia."
        />
        {savedAs.id && <div className="kt-note">Lo resaltado va con la estrategia en todas sus versiones y no cuenta como una versión nueva.</div>}
      </div>
      )}

      <div className="kt-layer">
        <div className="kt-layer-head"><strong>Guardar <span>· cada guardado suma una versión</span></strong></div>
        <div className="kt-row">
          <input className="kt-name" type="text" maxLength={60} placeholder="Nombre de la estrategia" value={name} onChange={e => setName(e.target.value)} />
          <button type="button" className="btn-quick kt-main" disabled={isBlank(doc)} onClick={() => save()}>Guardar versión</button>
          {savedAs.id && <button type="button" className="btn-quick" disabled={isBlank(doc)} onClick={() => save(true)}
            title="Guarda lo que hay en la cocina como otra estrategia. La que estaba abierta queda como está">Guardar como nueva</button>}
        </div>
        <div className="kt-row">
          <button type="button" className="btn-quick" disabled={isBlank(doc)} onClick={() => change(mirrored(doc))} title="Cada bloque pasa a decir lo contrario: lo alcista, bajista">Espejar los bloques</button>
          <button type="button" className="btn-quick" disabled={isBlank(doc)} onClick={empty}>Vaciar la cocina</button>
        </div>
        <div className="kt-row">
          <button type="button" className={`btn-quick${paste ? ' on' : ''}`} onClick={() => setPaste(paste ? null : { text: '', error: '' })}
            title="Pega una estrategia en JSON: la respuesta entera de otra IA (Sonnet u otra) armada con el kit, o una copiada de aquí">Pegar estrategia (JSON)</button>
          <button type="button" className="btn-quick" disabled={isBlank(doc)} onClick={() => copyText(copyDoc(doc), 'El JSON de la estrategia')}
            title="Copia lo que hay en la cocina en JSON: para guardarlo aparte o para pedirle a otra IA que lo cambie">Copiar como JSON</button>
          <button type="button" className="btn-quick" onClick={() => copyText(kitText(), 'El kit para otra IA')}
            title="Copia el kit con el formato y todos los bloques de la cocina. Pégalo al empezar un chat con Sonnet (también en el plan gratuito) y luego describe tu idea: te devuelve la estrategia en JSON para pegarla aquí">Copiar kit para Sonnet</button>
          <button type="button" className="btn-quick" onClick={downloadKit}
            title="El mismo kit como archivo (KIT_COCINA_SONNET.md), para adjuntarlo en el chat en lugar de pegarlo">Bajar el kit (.md)</button>
        </div>
        {copyBox && (
          <div className="kt-formula-box">
            <div className="kt-note">{copyBox.what} no se pudo copiar solo: el sistema no dio permiso al portapapeles. Está seleccionado abajo: cópialo con Ctrl+C.</div>
            <textarea className="kt-paste" readOnly autoFocus value={copyBox.text} onFocus={e => e.target.select()} />
            <div className="kt-row small"><button type="button" className="btn-quick" onClick={() => setCopyBox(null)}>Cerrar</button></div>
          </div>
        )}
        {paste && (
          <div className="kt-formula-box">
            <textarea className="kt-paste" spellCheck={false} placeholder="Pega aquí la respuesta de la IA entera, o solo el JSON" value={paste.text}
              onChange={e => setPaste({ text: e.target.value, error: '' })} />
            <div className="kt-row small">
              <button type="button" className="btn-quick kt-main" disabled={!paste.text.trim()} onClick={openPasted}>Abrir en la cocina</button>
              <button type="button" className="btn-quick" onClick={() => setPaste(null)}>Cancelar</button>
            </div>
            {paste.error && <div className="kt-error">{paste.error}</div>}
            <div className="kt-note">Queda como un borrador nuevo, sin guardar: revísalo en el gráfico y guárdalo como versión si te sirve.</div>
          </div>
        )}
        {mode === 'sim' && (
          <div className="kt-row">
            <button type="button" className="btn-quick" disabled={isBlank(doc)} onClick={() => sendTo('global')}
              title="La guarda (si cambió) y la abre en la pestaña «Armar» del backtesting global, donde se cuenta en la fase 1 entera y se prueba con las fases del probador">Probar en el backtesting global ↗</button>
          </div>
        )}
        {mode === 'global' && (
          <div className="kt-row">
            <button type="button" className="btn-quick" disabled={isBlank(doc)} onClick={() => sendTo('sim')}
              title="La guarda (si cambió) y la abre en la pestaña «Cocina» de la simulación manual, para verla en la reproducción">Verla en la simulación manual ↗</button>
          </div>
        )}
        {incoming && (
          <div className="kt-verdict near">
            <strong>{MODES[incoming.from] ? `Llegó desde ${MODES[incoming.from]}` : 'Llegó de la otra ventana'}: «{incoming.name || 'Estrategia sin nombre'}»{incoming.version ? `, versión ${incoming.version}` : ''}</strong>
            <div className="kt-count">Abrirla reemplaza lo que hay en la cocina{savedAs.id ? '' : ', que no está guardado'}.</div>
            <div className="kt-row">
              <button type="button" className="btn-quick kt-main" onClick={() => openIncoming(incoming)}>Abrirla</button>
              <button type="button" className="btn-quick" onClick={() => setIncoming(null)}>Ahora no</button>
            </div>
          </div>
        )}
        {notice && <div className="kt-note">{notice}</div>}
        {savedAs.id && <div className="kt-count">En la cocina: «{name || 'Estrategia sin nombre'}», desde su versión {savedAs.version}.</div>}
        {savedAs.id && settingsDiff === null && (
          <div className="kt-note">La versión {savedAs.version} no guardó los ajustes de los indicadores que lee. {global ? '«Probar» la guarda como una versión nueva, con los del gráfico de ahora.' : 'Al guardarla otra vez, la versión nueva lleva los del gráfico de ahora.'}</div>
        )}
        {savedAs.id && settingsDiff?.length > 0 && (
          <div className="kt-hint">La versión {savedAs.version} se cocinó con otros ajustes de {settingsDiff.join(', ')}. {global ? 'Lo que se cuenta aquí es con los del gráfico de ahora, y «Probar» la guarda como una versión nueva con ellos.' : 'Lo que pinta la cocina es con los del gráfico de ahora: guardarla así es otra versión.'}</div>
        )}
        {storeNote && <div className="kt-note">{storeNote}</div>}
        {store.list.length > 0 && <div className="kt-sub">Estrategias guardadas</div>}
        {store.list.map(item => {
          const last = item.versions[item.versions.length - 1];
          return (
            <React.Fragment key={item.id}>
            <div className="kt-saved">
              <div>
                <strong>{item.name}</strong>
                <div className="kt-count">{item.symbol} · {item.tf} · {item.versions.length === 1 ? '1 versión' : `${item.versions.length} versiones`} · {new Date(last.at).toLocaleDateString('es-CO')}</div>
              </div>
              <div className="kt-offer-actions">
                <select value="" onChange={e => { const version = item.versions.find(v => String(v.v) === e.target.value); if (version) open(item, version); }} aria-label="Abrir una versión">
                  <option value="">Abrir…</option>
                  {[...item.versions].reverse().map(version => <option key={version.v} value={version.v}>versión {version.v} · {new Date(version.at).toLocaleDateString('es-CO')}</option>)}
                </select>
                <button type="button" className="kt-x" onClick={() => drop(item)} title="Borrar esta estrategia y sus versiones" aria-label="Borrar esta estrategia">×</button>
              </div>
            </div>
            {onViewStrategy && (
              <div className="kt-row">
                <button type="button" className="btn-quick" onClick={() => viewStrategy(item, 'main')}
                  title="La abre en la cocina, si no lo estaba, y enciende en el gráfico los indicadores que usa. Lo resaltado es el de esta estrategia">Ver su gráfico</button>
                <button type="button" className="btn-quick" onClick={() => viewStrategy(item, 'second')}
                  title="Abre el 2.º gráfico en otra pestaña, que sigue la reproducción, con los indicadores que usa esta estrategia y lo resaltado de ella">2.º gráfico ↗</button>
              </div>
            )}
            {savedExtra?.(item)}
            </React.Fragment>
          );
        })}
      </div>

      <div className="kt-note">
        {footNote || (global
          ? 'Aquí se cuenta en la fase 1 entera, sin gastar nada; las fases 2 y 3 nunca se ven mientras se arma. Lo que valida una estrategia es «Probar», con las fases del probador.'
          : 'La cocina avisa y abre órdenes solo con esta pestaña abierta, en la simulación manual. Lo que valida una estrategia es el backtesting global, no la cocina.')}
      </div>
    </div>
  );
}
