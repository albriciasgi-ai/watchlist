import React, { useEffect, useRef, useState } from 'react';
import { MAX_TABS, TAB, openTab } from './tabs.js';

const MODULE_LABELS = [['chart', 'Gráfico'], ['watchlist', 'Watchlist'], ['journal', 'Journal'], ['bot', 'Bot'], ['mapa', 'Mapa']];

/**
 * Menú "Pestañas" (13/11/2026): abre de la 2 a la 5 con el módulo que se elija (en Electron, otra ventana) o cambia el
 * módulo de esta. Varias pestañas con el gráfico dan varias monedas con su gráfico completo a la vez. La 1 es la
 * ventana principal: desde otra no se abre de nuevo, para no tener dos que tomen las imágenes del journal.
 * onModule(module) cambia el módulo de esta pestaña.
 */
export default function TabsMenu({ onModule, buttonClass = 'suite-btn', children = null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const go = (n, module) => {
    setOpen(false);
    if (n === TAB) onModule?.(module);
    else openTab(n, module);
  };
  return (
    <div className="tabs-menu-anchor" ref={ref}>
      <button
        type="button"
        className={buttonClass}
        onClick={() => setOpen(v => !v)}
        title="Abrir otra pestaña con el gráfico, la Watchlist, el journal, el bot, el mapa de liquidez o las monedas"
      >
        {children || 'Pestañas'}
      </button>
      {open && (
        <div className="suite-menu tabs-menu">
          {Array.from({ length: MAX_TABS }, (_, i) => i + 1).map(n => (
            <div key={n} className="tabs-menu-row">
              <span className="tabs-menu-name">{n === TAB ? `Pestaña ${n} (esta)` : `Pestaña ${n}`}</span>
              {n === 1 && TAB !== 1
                ? <span className="wl-muted">la ventana principal</span>
                : MODULE_LABELS.map(([module, label]) => (
                  <button key={module} type="button" className="suite-btn" onClick={() => go(n, module)}>{label}</button>
                ))}
            </div>
          ))}
          {/* El módulo "Monedas" (23/11): en una fila aparte, para no ensanchar las de arriba */}
          <div className="tabs-menu-row">
            <span className="tabs-menu-name">Activos</span>
            <button type="button" className="suite-btn" onClick={() => go(TAB, 'monedas')}
              title="Qué se guarda de cada moneda: su grabación en el PC, su almacén y lo demás">Abrir aquí</button>
          </div>
          {/* El seguimiento de los hallazgos del scanner (24/11), igual: en su fila */}
          <div className="tabs-menu-row">
            <span className="tabs-menu-name">Seguimiento</span>
            <button type="button" className="suite-btn" onClick={() => go(TAB, 'seguimiento')}
              title="Qué pasó después de cada hallazgo del scanner y qué se estaba encendiendo">Abrir aquí</button>
          </div>
          {/* La central de estrategias en vivo (28/11): los semáforos de lo armado, igual */}
          <div className="tabs-menu-row">
            <span className="tabs-menu-name">Semáforos</span>
            <button type="button" className="suite-btn" onClick={() => go(TAB, 'central')}
              title="Cómo va cada estrategia armada en cada moneda, sus señales y la semiautomática">Abrir aquí</button>
          </div>
          {/* El centro de ayuda (03/12/2026, docs/PLAN_MANUALES.md): el manual y los problemas frecuentes */}
          <div className="tabs-menu-row">
            <span className="tabs-menu-name">Ayuda</span>
            <button type="button" className="suite-btn" onClick={() => go(TAB, 'ayuda')}
              title="El manual de la Suite y de App 1, y el diagnóstico de los problemas frecuentes">Abrir aquí</button>
          </div>
          <div className="wl-muted tabs-menu-note">
            Cada pestaña tiene su moneda y sus marcos. Usa los indicadores de la 1 hasta que cambies uno en ella, y los
            dibujos son los mismos en todas. Solo la 1 toma las imágenes del journal y da los avisos de Windows.
          </div>
        </div>
      )}
    </div>
  );
}
