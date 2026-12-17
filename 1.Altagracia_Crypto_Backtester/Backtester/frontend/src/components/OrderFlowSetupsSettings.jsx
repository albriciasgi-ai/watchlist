import React, { useEffect, useMemo, useRef, useState } from 'react';
import './RejectionPatternSettings.css';
import { API_BASE_URL } from '../config.js';
import { OF_ELEMENTS, OF_GROUPS } from './indicators/ofElements.js';
import {
  SETUP_LIBRARY, SETUP_MODES, allRecipes, cleanRecipe, recipeCore, recipeLabel, recipeText, recipeVersion, recipeVersions,
  reserveDate, reserveMs, saveSetupsConfig, withVersion, MAX_SETUP_WINDOW, MAX_ENTRY_BARS, MAX_SLOTS,
  MIN_EMA_PERIOD, MAX_EMA_PERIOD, DEFAULT_EMA_PERIOD, cleanEmaPeriod, GROUP_DIRS
} from './indicators/ofSetups.js';

const FILTERS = [['all', 'Todos'], ['active', 'Activos'], ['giro', 'Giro'], ['continuación', 'Continuación'], ['custom', 'Propios']];
// Los elementos por familia (zonas, giro, continuación, tabla de la vela), sin los retirados
const CODES_BY_FAMILY = OF_GROUPS.map(([key, label, description]) => ({
  key, label, description,
  items: Object.entries(OF_ELEMENTS).filter(([, info]) => info.group === key && !info.retired).map(([code, info]) => `${code} ${info.name}`)
}));
const FAMILY_SHORT = { zones: 'Zonas', turn: 'Giro', trend: 'Continuación', table: 'Tabla' };
const familiesOf = (text) => [...new Set(text.split('|').map(code => OF_ELEMENTS[code.trim().toUpperCase()]?.group).filter(Boolean))];
const familyText = (text) => familiesOf(text).map(key => FAMILY_SHORT[key]).join(' / ');

const realDate = (ms) => new Date(ms).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: '2-digit' });

const fmt = (value, digits = 2) => (value === null || value === undefined ? '–' : `${value > 0 ? '+' : ''}${Number(value).toFixed(digits)}`);

/** Resultado de una receta en el histórico, en una línea */
function EvalLine({ result }) {
  if (!result) return null;
  if (result.loading) return <span className="hint">Evaluando…</span>;
  if (result.error) return <span className="hint" style={{ color: '#C62828' }}>{result.error}</span>;
  const { setup, baseline, edgeR, smallSample } = result;
  const range = setup.wilson?.[0] !== null && setup.wilson?.[0] !== undefined ? ` (${setup.wilson[0]}–${setup.wilson[1]})` : '';
  return (
    <span className="hint" style={{ color: edgeR > 0 ? '#2E7D32' : '#555' }}>
      {result.validation ? 'Comprobación final: ' : ''}{setup.n} casos · acierto {setup.winRate ?? '–'}%{range} · R neto {fmt(setup.avgR)} · base {fmt(baseline.avgR)} · ventaja {fmt(edgeR)}
      {smallSample ? ' · muestra pequeña' : ''}
    </span>
  );
}

/** Comprobaciones finales ya hechas de una receta, la más nueva primero */
function CheckLine({ checks }) {
  if (!checks.length) return null;
  const last = checks[0];
  return (
    <div style={{ marginLeft: 54 }}>
      <span className="hint">
        Comprobada {checks.length} {checks.length === 1 ? 'vez' : 'veces'}. Última: v{last.version ?? 0} el {realDate(last.at)},
        {' '}{last.setup?.n} casos, R neto {fmt(last.setup?.avgR)}, ventaja {fmt(last.edgeR)}
      </span>
    </div>
  );
}

/** Grupos seguidos 0..n-1, en su orden, y sus mínimos con la misma renumeración (los grupos sin casillas desaparecen) */
function normalizeGroups(slots, groupMins = {}, groupDirs = {}) {
  const groupOf = slot => Math.max(0, Math.min(3, Number(slot.group) || 0));
  const used = [...new Set(slots.map(groupOf))].sort((a, b) => a - b);
  const index = new Map(used.map((group, n) => [group, n]));
  const mins = {};
  const dirs = {};
  used.forEach((group, n) => {
    if (groupMins?.[group] !== undefined) mins[n] = groupMins[group];
    if (groupDirs?.[group] !== undefined) dirs[n] = groupDirs[group];
  });
  return { slots: slots.map(slot => ({ ...slot, group: index.get(groupOf(slot)) })), groupMins: mins, groupDirs: dirs };
}

/** Editor de una receta: casillas, modo, ventana y filtros */
function RecipeEditor({ recipe, versions, onSave, onSaveAsNew, onCancel }) {
  const [draft, setDraft] = useState(() => {
    const slots = recipe.slots.map(slot => ({ text: slot.codes.join('|'), group: slot.group }));
    return { ...recipe, ...normalizeGroups(slots, recipe.groupMins, recipe.groupDirs) };
  });
  const [error, setError] = useState(null);
  const set = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
  const setNested = (key, field, value) => setDraft(previous => ({ ...previous, [key]: { ...previous[key], [field]: value } }));
  const setSlot = (index, field, value) => setDraft(previous => ({
    ...previous, slots: previous.slots.map((slot, k) => (k === index ? { ...slot, [field]: value } : slot))
  }));

  const build = () => {
    const unknown = draft.slots.flatMap(slot => slot.text.split('|').map(code => code.trim().toUpperCase())).filter(code => code && !OF_ELEMENTS[code]);
    if (unknown.length) {
      setError(`Códigos desconocidos: ${unknown.join(', ')}`);
      return null;
    }
    const recipeOut = cleanRecipe({
      ...draft,
      slots: draft.slots.map(slot => ({ codes: slot.text.split('|').map(code => code.trim().toUpperCase()).filter(Boolean), group: Number(slot.group) || 0 }))
    });
    if (!recipeOut) setError('La receta necesita al menos una casilla con un código');
    return recipeOut;
  };

  const grouped = draft.mode === 'groups' || draft.mode === 'sequence';
  const sequence = draft.mode === 'sequence';
  const groupIds = [...new Set(draft.slots.map(slot => Number(slot.group) || 0))].sort((a, b) => a - b);
  const applySlots = slots => setDraft(previous => ({ ...previous, ...normalizeGroups(slots, previous.groupMins, previous.groupDirs) }));
  const addSlot = group => draft.slots.length < MAX_SLOTS && applySlots([...draft.slots, { text: '', group }]);
  const removeSlot = index => applySlots(draft.slots.filter((_, j) => j !== index));
  const removeGroup = group => applySlots(draft.slots.filter(slot => (Number(slot.group) || 0) !== group));
  const moveSlot = (index, group) => applySlots(draft.slots.map((slot, j) => (j === index ? { ...slot, group } : slot)));
  const groupName = n => (sequence ? `Paso ${n + 1}${n === groupIds.length - 1 && groupIds.length > 1 ? ' · dispara' : ''}` : `Grupo ${n + 1}`);

  return (
    <div className="settings-section" style={{ border: '1px solid #90A4AE', borderRadius: 6, padding: 10 }}>
      <h4>{recipe.builtin ? `Editar ${recipeLabel(recipe)}` : 'Receta propia'}</h4>
      <div className="setting-row"><label>Nombre</label><input type="text" value={draft.name} onChange={(e) => set('name', e.target.value)} /></div>
      <div className="setting-row">
        <label>Lado</label>
        <select value={draft.side} onChange={(e) => set('side', e.target.value)}>
          <option value="both">Los dos</option><option value="long">Solo alcista</option><option value="short">Solo bajista</option>
        </select>
      </div>
      <div className="setting-row">
        <label>Cómo se combinan</label>
        <select value={draft.mode} onChange={(e) => set('mode', e.target.value)}>
          {SETUP_MODES.map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}
        </select>
      </div>
      {draft.mode === 'threshold' && (
        <div className="setting-row"><label>Mínimo de casillas</label><input type="number" min="1" max={MAX_SLOTS} value={draft.min} onChange={(e) => set('min', e.target.value)} /></div>
      )}
      <div className="setting-row">
        <label>Ventana (velas)</label>
        <input type="number" min="1" max={MAX_SETUP_WINDOW} value={draft.window} onChange={(e) => set('window', e.target.value)} />
        <span className="hint">1 = misma vela. La vela que dispara siempre aporta un voto.</span>
      </div>
      <p className="hint" style={{ margin: '6px 0' }}>
        Casillas: cada una acepta uno o más códigos separados por "|" (basta con que aparezca cualquiera) y cuenta como una sola casilla.
        {' La dirección de los elementos es relativa al setup: a favor = la misma, en contra = la opuesta (en un setup alcista, un giro suele buscarse con elementos bajistas) e indistinto = cualquiera.'}
        {grouped ? ' Cada grupo es un paso: las casillas de un mismo grupo se buscan juntas y cada grupo tiene su mínimo. Para pedir 2 de 3 elementos, ponlos en casillas separadas dentro del mismo grupo y pon mínimo 2.' : ''}
      </p>
      {!grouped && (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
            <span className="hint">Elementos</span>
            <select value={draft.groupDirs?.[0] || 'with'} onChange={(e) => setNested('groupDirs', 0, e.target.value)} title="Dirección de los elementos respecto al setup">
              {GROUP_DIRS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {draft.slots.map((slot, k) => (
            <div key={k} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
              <input type="text" value={slot.text} onChange={(e) => setSlot(k, 'text', e.target.value)} style={{ flex: 1 }} placeholder="SW|BR" />
              <span className="hint" style={{ fontSize: 10, whiteSpace: 'nowrap', minWidth: 70 }} title="Familia del elemento">{familyText(slot.text)}</span>
              <button className="btn-secondary" onClick={() => removeSlot(k)}>×</button>
            </div>
          ))}
          {draft.slots.length < MAX_SLOTS && <button className="btn-secondary" onClick={() => addSlot(0)}>+ Casilla</button>}
        </>
      )}
      {grouped && (
        <>
          {sequence && <p className="hint" style={{ margin: '4px 0' }}>Los pasos van en orden dentro de la ventana; el último dispara y debe cumplirse en la vela de disparo. Un solo grupo = todo en la misma vela.</p>}
          {groupIds.map((group, n) => {
            const members = draft.slots.map((slot, k) => ({ slot, k })).filter(({ slot }) => (Number(slot.group) || 0) === group);
            const filled = members.filter(({ slot }) => slot.text.trim()).length;
            const families = new Set(members.flatMap(({ slot }) => familiesOf(slot.text)));
            const mixed = families.has('turn') && families.has('trend');
            return (
              <div key={group} style={{ border: '1px solid #B0BEC5', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
                  <strong>{groupName(n)}</strong>
                  <span className="hint">deben cumplirse</span>
                  <input type="number" min="1" max={Math.max(1, filled)} value={draft.groupMins?.[group] ?? 1} onChange={(e) => setNested('groupMins', group, e.target.value)} style={{ width: 56 }} />
                  <span className="hint">de {filled} {filled === 1 ? 'casilla' : 'casillas'} · elementos</span>
                  <select value={draft.groupDirs?.[group] || 'with'} onChange={(e) => setNested('groupDirs', group, e.target.value)} title="Dirección de los elementos de este grupo respecto al setup">
                    {GROUP_DIRS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                  {mixed && <span className="hint" style={{ color: '#E65100' }}>mezcla giro y continuación (suelen ir en direcciones opuestas: sepáralos en pasos)</span>}
                  {groupIds.length > 1 && <button className="btn-secondary" style={{ marginLeft: 'auto' }} onClick={() => removeGroup(group)}>Quitar {sequence ? 'paso' : 'grupo'}</button>}
                </div>
                {members.map(({ slot, k }) => (
                  <div key={k} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
                    <input type="text" value={slot.text} onChange={(e) => setSlot(k, 'text', e.target.value)} style={{ flex: 1 }} placeholder="SW|BR" />
              <span className="hint" style={{ fontSize: 10, whiteSpace: 'nowrap', minWidth: 70 }} title="Familia del elemento">{familyText(slot.text)}</span>
                    {groupIds.length > 1 && (
                      <select value={group} onChange={(e) => moveSlot(k, Number(e.target.value))} title="Mover a otro grupo" style={{ width: 110 }}>
                        {groupIds.map((id, i) => <option key={id} value={id}>{groupName(i).replace(' · dispara', '')}</option>)}
                      </select>
                    )}
                    <button className="btn-secondary" onClick={() => removeSlot(k)}>×</button>
                  </div>
                ))}
                {draft.slots.length < MAX_SLOTS && <button className="btn-secondary" onClick={() => addSlot(group)}>+ Casilla en este {sequence ? 'paso' : 'grupo'}</button>}
              </div>
            );
          })}
          {!groupIds.length && draft.slots.length < MAX_SLOTS && <button className="btn-secondary" onClick={() => addSlot(0)}>+ Casilla</button>}
          {groupIds.length > 0 && groupIds.length < 4 && draft.slots.length < MAX_SLOTS && (
            <button className="btn-secondary" onClick={() => addSlot(groupIds.length)}>+ {sequence ? 'Paso' : 'Grupo'}</button>
          )}
        </>
      )}
      <div className="hint" style={{ margin: '6px 0', fontSize: 10 }}>
        {CODES_BY_FAMILY.map(family => (
          <p key={family.key} style={{ margin: '2px 0' }} title={family.description}><strong>{family.label}:</strong> {family.items.join(' · ')}</p>
        ))}
      </div>
      <div className="setting-row"><label className="checkbox-label"><input type="checkbox" checked={!!draft.momentum} onChange={(e) => set('momentum', e.target.checked)} />Momentum: EMA con pendiente a favor y el precio de su lado (el periodo se cambia arriba, en «EMA»)</label></div>
      <div className="setting-row">
        <label className="checkbox-label"><input type="checkbox" checked={!!draft.swing?.on} onChange={(e) => setNested('swing', 'on', e.target.checked)} />Swing: mínimo o máximo de</label>
        <input type="number" min="2" max="20" value={draft.swing?.bars ?? 5} onChange={(e) => setNested('swing', 'bars', e.target.value)} style={{ width: 50 }} />
        <span className="hint">velas, hasta</span>
        <input type="number" min="0" max="5" value={draft.swing?.flex ?? 0} onChange={(e) => setNested('swing', 'flex', e.target.value)} style={{ width: 50 }} />
        <span className="hint">velas antes</span>
      </div>
      <div className="setting-row"><label className="checkbox-label"><input type="checkbox" checked={!!draft.swing?.onSwing} onChange={(e) => setNested('swing', 'onSwing', e.target.checked)} />Un voto en la vela del swing</label></div>
      <div className="setting-row">
        <label className="checkbox-label"><input type="checkbox" checked={!!draft.entry?.on} onChange={(e) => setNested('entry', 'on', e.target.checked)} />Confirmar la entrada: el precio avanza</label>
        <input type="number" min="0.05" max="3" step="0.05" value={draft.entry?.atr ?? 0.25} onChange={(e) => setNested('entry', 'atr', e.target.value)} style={{ width: 60 }} />
        <span className="hint">ATR a favor dentro de</span>
        <input type="number" min="1" max={MAX_ENTRY_BARS} value={draft.entry?.bars ?? 2} onChange={(e) => setNested('entry', 'bars', e.target.value)} style={{ width: 50 }} />
        <span className="hint">velas</span>
      </div>
      {versions?.length > 0 && (
        <p className="hint" style={{ margin: '6px 0' }}>
          Versiones: {versions.map(item => `v${item.v} ${realDate(item.at)}${item.note ? ` (${item.note})` : ''}`).join(' · ')}.
          Guardar crea la siguiente.
        </p>
      )}
      {error && <p className="hint" style={{ color: '#C62828' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button className="btn-primary" onClick={() => { const out = build(); if (out) onSave(out); }}>Guardar</button>
        {recipe.builtin && <button className="btn-secondary" onClick={() => { const out = build(); if (out) onSaveAsNew(out); }}>Guardar como propia</button>}
        <button className="btn-secondary" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  );
}

/** Setups de Orderflows Unlocked: cuáles se ven, su evaluación en el histórico y recetas propias */
const OrderFlowSetupsSettings = ({ symbol, indicator, onApply, onClose }) => {
  const [config, setConfig] = useState(() => JSON.parse(JSON.stringify(indicator.setupsConfig)));
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [results, setResults] = useState({});
  const [rules, setRules] = useState({ days: 180, stop_atr: 1.5, target_r: 2, horizon: 96 });
  const [batch, setBatch] = useState(null);
  const stopBatch = useRef(false);
  const [validations, setValidations] = useState([]);

  const loadValidations = () => fetch(`${API_BASE_URL}/api/orderflow/setups/${symbol}/validations`)
    .then(response => response.json())
    .then(data => setValidations(data.validations || []))
    .catch(() => {});
  useEffect(() => { loadValidations(); }, [symbol]); // eslint-disable-line react-hooks/exhaustive-deps
  const checksOf = (id) => validations.filter(item => item.recipe?.id === id);

  const recipes = useMemo(() => allRecipes(config), [config]);
  const active = new Set(config.active || []);
  const shown = recipes.filter(recipe => {
    if (filter === 'active') return active.has(recipe.id);
    if (filter === 'custom') return !recipe.builtin;
    if (filter === 'giro' || filter === 'continuación') return recipe.kind === filter;
    return true;
  });

  const toggle = (id) => setConfig(previous => {
    const set = new Set(previous.active || []);
    if (set.has(id)) set.delete(id); else set.add(id);
    return { ...previous, active: [...set] };
  });

  const evaluate = async (recipe, final = false) => {
    setResults(previous => ({ ...previous, [recipe.id]: { loading: true } }));
    try {
      const response = await fetch(`${API_BASE_URL}/api/orderflow/setups/${symbol}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          interval: String(indicator.tfMinutes), recipe: { ...recipe, emaPeriod: cleanEmaPeriod(config.emaPeriod) }, known_until: Math.round(indicator.clock || Date.now()),
          target: indicator.config.target / 100, vol_filter: indicator.config.volFilter, ...rules,
          reserve_ms: reserveMs(config), validation: final, version: recipeVersion(config, recipe.id)
        })
      });
      const data = await response.json();
      if (final && data.success) loadValidations();
      setResults(previous => ({ ...previous, [recipe.id]: data.success ? data : { error: data.message || 'No se pudo evaluar' } }));
      return data;
    } catch (error) {
      setResults(previous => ({ ...previous, [recipe.id]: { error: error.message } }));
      return null;
    }
  };

  /** Comprobación final en lo reservado: una vez por versión, cuando la receta ya está decidida */
  const finalCheck = (recipe) => {
    const version = recipeVersion(config, recipe.id);
    const before = checksOf(recipe.id);
    const same = before.filter(item => item.version === version);
    const lines = [
      `Comprobación final de ${recipeLabel(recipe)} v${version} en los datos desde el ${reserveDate(config)}.`,
      'Esos datos dejan de estar reservados para esta receta: si después la ajustas mirando este resultado, la próxima comprobación ya no es limpia.',
      before.length ? `Ya se comprobó ${before.length} ${before.length === 1 ? 'vez' : 'veces'}${same.length ? `, ${same.length} con esta versión` : ''}.` : '',
      '¿Seguir?'
    ];
    if (window.confirm(lines.filter(Boolean).join('\n\n'))) evaluate(recipe, true);
  };

  const evaluateShown = async () => {
    stopBatch.current = false;
    const list = shown.filter(recipe => !recipe.missing?.length || recipe.slots.length);
    for (let k = 0; k < list.length; k++) {
      if (stopBatch.current) break;
      setBatch(`${k + 1} de ${list.length}`);
      await evaluate(list[k]);
    }
    setBatch(null);
  };

  const sortByEdge = () => {
    const order = new Map(recipes.map(recipe => [recipe.id, results[recipe.id]?.edgeR ?? -Infinity]));
    setFilter('all');
    setConfig(previous => ({ ...previous, sortedBy: [...order.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id) }));
  };
  const ordered = config.sortedBy ? [...shown].sort((a, b) => config.sortedBy.indexOf(a.id) - config.sortedBy.indexOf(b.id)) : shown;

  const saveRecipe = (recipe) => {
    setConfig(previous => {
      if (recipe.builtin) {
        const base = SETUP_LIBRARY.find(item => item.id === recipe.id);
        const core = recipeCore(recipe);
        const next = { ...previous, overrides: { ...previous.overrides, [recipe.id]: { ...core, name: core.name || base.name } } };
        return withVersion(next, { ...recipe, name: core.name || base.name });
      }
      const custom = (previous.custom || []).filter(item => item.id !== recipe.id);
      return withVersion({ ...previous, custom: [...custom, recipe] }, recipe);
    });
    setEditing(null);
  };

  const saveAsNew = (recipe) => {
    const id = `R${Date.now()}`;
    const copy = { ...recipe, id, builtin: false, num: undefined, name: `${recipe.name} (propia)`, kind: recipe.kind };
    setConfig(previous => withVersion({ ...previous, custom: [...(previous.custom || []), copy], active: [...(previous.active || []), id] }, copy));
    setEditing(null);
  };

  const removeCustom = (id) => setConfig(previous => ({
    ...previous, custom: (previous.custom || []).filter(item => item.id !== id), active: (previous.active || []).filter(item => item !== id)
  }));

  const restore = (id) => setConfig(previous => {
    const overrides = { ...previous.overrides };
    delete overrides[id];
    const base = SETUP_LIBRARY.find(item => item.id === id);
    const next = { ...previous, overrides };
    // Volver al libro también es una versión, si antes hubo otras
    return recipeVersions(previous, id).length && base ? withVersion(next, cleanRecipe(base), 'del libro') : next;
  });

  const handleApply = () => {
    const clean = { ...config, emaPeriod: cleanEmaPeriod(config.emaPeriod), sortedBy: undefined };
    saveSetupsConfig(symbol, clean);
    onApply(clean);
    onClose();
  };

  return (
    <div className="indicator-settings-overlay">
      <div className="indicator-settings-modal" style={{ maxWidth: 900, width: '92vw' }}>
        <div className="settings-header">
          <h3>Setups de Order Flow - {symbol}</h3>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        <div className="settings-content">
          <div className="settings-section">
            <p className="hint" style={{ margin: 0 }}>
              Cada setup es una receta de Elementos OF: qué elementos deben coincidir, en la misma vela o en una ventana, y en qué orden.
              Leídas de las láminas de Orderflows Unlocked, que no traen entrada, stop ni resultados: son hipótesis.
              "Evaluar" corre la receta en los días anteriores a la hora simulada, entrando al cierre de la vela que la completa,
              con comisión taker de entrada y salida, contra la base de las velas del mismo color con las mismas reglas.
              Desde la fecha de corte los datos quedan reservados: "Evaluar" nunca los mira, aunque la hora simulada sea posterior.
              "Comprobación final" corre la receta solo en lo reservado y queda registrada con su versión: úsala una vez, cuando ya decidiste las reglas.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
              <span className="hint">Días</span>
              <input type="number" min="7" max="730" value={rules.days} onChange={(e) => setRules({ ...rules, days: Number(e.target.value) })} style={{ width: 70 }} />
              <span className="hint">Stop (ATR)</span>
              <input type="number" min="0.25" max="5" step="0.25" value={rules.stop_atr} onChange={(e) => setRules({ ...rules, stop_atr: Number(e.target.value) })} style={{ width: 60 }} />
              <span className="hint">Objetivo (R)</span>
              <input type="number" min="0.5" max="10" step="0.5" value={rules.target_r} onChange={(e) => setRules({ ...rules, target_r: Number(e.target.value) })} style={{ width: 60 }} />
              <span className="hint">Horizonte (velas)</span>
              <input type="number" min="4" max="500" value={rules.horizon} onChange={(e) => setRules({ ...rules, horizon: Number(e.target.value) })} style={{ width: 70 }} />
              <span className="hint">Fecha de corte (UTC)</span>
              <input type="date" value={reserveDate(config)} onChange={(e) => e.target.value && setConfig(previous => ({ ...previous, reserve: e.target.value }))} />
              <span className="hint" title="La EMA que dibuja el indicador y la del momentum de los setups">EMA (periodos)</span>
              <input type="number" min={MIN_EMA_PERIOD} max={MAX_EMA_PERIOD} value={config.emaPeriod ?? DEFAULT_EMA_PERIOD} onChange={(e) => setConfig(previous => ({ ...previous, emaPeriod: e.target.value }))} style={{ width: 60 }} />
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {FILTERS.map(([key, label]) => (
                <button key={key} className={filter === key ? 'btn-primary' : 'btn-secondary'} onClick={() => setFilter(key)}>{label}</button>
              ))}
              {batch ? <button className="btn-secondary" onClick={() => { stopBatch.current = true; }}>Detener ({batch})</button>
                : <button className="btn-secondary" onClick={evaluateShown}>Evaluar los {shown.length} de la lista</button>}
              <button className="btn-secondary" onClick={sortByEdge}>Ordenar por ventaja</button>
              <button className="btn-secondary" onClick={() => setEditing(cleanRecipe({ id: `R${Date.now()}`, name: 'Receta propia', slots: [{ codes: ['EX'] }], mode: 'strict', window: 1 }))}>+ Receta propia</button>
            </div>
          </div>

          {editing && <RecipeEditor recipe={editing} versions={recipeVersions(config, editing.id)} onSave={saveRecipe} onSaveAsNew={saveAsNew} onCancel={() => setEditing(null)} />}

          <div className="settings-section">
            {ordered.map(recipe => (
              <div key={recipe.id} style={{ borderBottom: '1px solid #ECEFF1', padding: '5px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={active.has(recipe.id)} onChange={() => toggle(recipe.id)} />
                  <strong style={{ width: 38 }}>{recipeLabel(recipe)}</strong>
                  <span style={{ flex: 1 }}>
                    {recipe.name}
                    <span className="hint" style={{ marginLeft: 6 }}>{recipeText(recipe)} · {recipe.kind || 'propia'}</span>
                    {recipe.missing?.length ? <span className="hint" style={{ marginLeft: 6, color: '#B26A00' }}>sin {recipe.missing.join(', ')}</span> : null}
                    {config.overrides?.[recipe.id] ? <span className="hint" style={{ marginLeft: 6, color: '#1565C0' }}>editado</span> : null}
                    {recipeVersion(config, recipe.id) > 0 ? <span className="hint" style={{ marginLeft: 6 }}>v{recipeVersion(config, recipe.id)}</span> : null}
                  </span>
                  <button className="btn-secondary" onClick={() => evaluate(recipe)}>Evaluar</button>
                  <button className="btn-secondary" onClick={() => finalCheck(recipe)} title="Corre la receta solo en las fechas reservadas y lo deja registrado">Comprobación final</button>
                  <button className="btn-secondary" onClick={() => setEditing(recipe)}>Editar</button>
                  {recipe.builtin && config.overrides?.[recipe.id] && <button className="btn-secondary" onClick={() => restore(recipe.id)}>Del libro</button>}
                  {!recipe.builtin && <button className="btn-secondary" onClick={() => removeCustom(recipe.id)}>Quitar</button>}
                </div>
                <div style={{ marginLeft: 54 }}><EvalLine result={results[recipe.id]} /></div>
                <CheckLine checks={checksOf(recipe.id)} />
              </div>
            ))}
          </div>
        </div>

        <div className="settings-footer">
          <button className="btn-secondary" onClick={() => setConfig(previous => ({ ...previous, active: [] }))}>Apagar todos</button>
          <button className="btn-primary" onClick={handleApply}>Aplicar y cerrar</button>
        </div>
      </div>
    </div>
  );
};

export default OrderFlowSetupsSettings;
