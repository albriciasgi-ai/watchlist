import React, { useState } from 'react';
import './RejectionPatternSettings.css';
import { OI_CONTEXT_DEFAULTS, OI_CONTEXT_LIMITS, cleanOIContextConfig } from './indicators/oiContext.js';
import { saveOIContextSettings } from './indicators/OIContextIndicator.js';

/** Ajustes del Contexto OI (04/12/2026). Aplican a todos los marcos del símbolo. */
const OIContextSettings = ({ symbol, indicator, onApply, onClose }) => {
  const [values, setValues] = useState(() => ({ ...OI_CONTEXT_DEFAULTS, ...indicator.config }));
  const set = (key, value) => setValues(previous => ({ ...previous, [key]: value }));

  const handleApply = () => {
    const settings = cleanOIContextConfig(values);
    saveOIContextSettings(symbol, settings);
    onApply(settings);
    onClose();
  };

  const number = (key, label, step, hint) => (
    <div className="setting-row">
      <label>{label}</label>
      <input type="number" min={OI_CONTEXT_LIMITS[key][0]} max={OI_CONTEXT_LIMITS[key][1]} step={step} value={values[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
      {hint && <span className="hint">{hint}</span>}
    </div>
  );

  const check = (key, label) => (
    <div className="setting-row" style={{ marginBottom: '8px' }}>
      <label className="checkbox-label">
        <input type="checkbox" checked={!!values[key]} onChange={(e) => set(key, e.target.checked)} />
        {label}
      </label>
    </div>
  );

  return (
    <div className="indicator-settings-overlay">
      <div className="indicator-settings-modal">
        <div className="settings-header">
          <h3>Contexto OI - {symbol}</h3>
          <button className="close-btn" onClick={onClose}>×</button>
        </div>

        <div className="settings-content">
          <div className="settings-section">
            <h4>Panel</h4>
            {check('showStrip', 'Barra de confluencia (estado de cada vela)')}
            {check('showHisto', 'Histograma del cambio del OI por vela')}
            <span className="hint" style={{ display: 'block' }}>
              Las dos usan los mismos colores. Con las dos apagadas el panel desaparece; el cálculo, la tarjeta y los números siguen.
            </span>
          </div>

          <div className="settings-section">
            <h4>Sobre el precio</h4>
            {check('showCard', 'Tarjeta «Contexto ahora» (estado de la última vela cerrada y por qué)')}
            {check('showMarks', 'Números en las velas de liquidación')}
            {check('showZones', 'La zona, la franja de Hyperliquid o el nivel del SMC que hizo salir cada número, con su fuente')}
          </div>

          <div className="settings-section">
            <h4>Modo 1 · Respaldo</h4>
            {number('window', 'Velas que se miran', 1, 'El OI debe subir en ellas y la suma del delta ir hacia el mismo lado que el precio.')}
            {number('oiRisePct', 'Subida mínima del OI (%)', 0.05, 'Del cierre de hace esas velas al de ahora.')}
            {number('volBars', 'Velas del filtro de volumen', 1, 'Compara el volumen medio de las últimas con el de las anteriores.')}
            {number('volRise', 'Volumen creciendo desde (veces)', 0.05, '1,05 = al menos 5 % más que las anteriores.')}
            {check('requireVolume', 'Pedir el volumen creciendo (sin él, OI y delta se dibujan tenues)')}
          </div>

          <div className="settings-section">
            <h4>Modo 2 · Liquidación</h4>
            {number('liqRef', 'Velas de referencia', 1, 'Cada medida se compara con su media en estas velas anteriores.')}
            {number('liqOiX', 'Caída del OI desde (veces su cambio medio)', 0.5)}
            {number('liqDeltaX', 'Delta desde (veces su media)', 0.5, 'Positivo: se liquidan cortos, lectura bajista. Negativo: largos, lectura alcista.')}
            {number('liqVolX', 'Volumen desde (veces su media)', 0.5)}
            <span className="hint" style={{ display: 'block', marginBottom: '8px' }}>
              La señal ámbar sale donde la vela cumple las condiciones marcadas. Sin ninguna marcada, sale siempre (tenue).
            </span>
            {check('liqAtZone', 'En una zona de liquidaciones (la mecha la toca)')}
            {check('liqAtSmc', 'Barriendo unos iguales del SMC (EQH para cortos, EQL para largos), en esa vela o la anterior')}
            {check('liqAtSwing', 'Barriendo un swing que nadie había superado')}
            <div className="setting-row">
              <label>Combinar las marcadas</label>
              <select value={values.liqCombine} onChange={(e) => set('liqCombine', e.target.value)}>
                <option value="any">Cualquiera de ellas (con dos o más, el número lleva un aro)</option>
                <option value="all">Todas a la vez</option>
              </select>
              <span className="hint">Los iguales usan los ajustes del indicador SMC de la moneda, aunque esté apagado.</span>
            </div>
            {check('useLiqZones', 'Zonas del indicador Liquidaciones (las conocidas antes de la vela; se cargan aunque esté apagado)')}
            {check('useHyperliquid', 'Franjas de Liquidaciones Hyperliquid del mismo lado (solo en vivo en la suite, con ese indicador encendido)')}
            {number('zoneTolPct', 'Margen para tocar la zona (%)', 0.05)}
            {number('swingBars', 'Velas a cada lado de un swing', 1, 'Un swing cuenta desde que cierra la última vela de su derecha.')}
            {number('swingLookback', 'Swings de hasta (velas atrás)', 10)}
            {number('swingTolPct', 'La mecha llega al swing desde (%)', 0.05, '0 = tiene que pasarlo. Solo cuentan swings que nadie superó antes.')}
          </div>

          <div className="settings-section">
            <h4>Cómo leerlo</h4>
            <span className="hint" style={{ display: 'block' }}>
              Verde o rojo: el OI sube, el delta va con el precio y el volumen crece. Tenue: OI y delta sin el volumen. Gris: sin respaldo.
              Ámbar: caída brusca del OI con delta y volumen grandes, en una zona de liquidaciones o barriendo iguales del SMC (de fábrica; con las dos, un aro); el número es el mismo en el precio, en el histograma y en la tarjeta.
            </span>
            <span className="hint" style={{ display: 'block', marginTop: '8px' }}>
              El OI se lee al cierre de cada vela (viene cada 5 minutos: en 1m y 5m la caída dentro de la vela no se ve).
              El delta es el real cuando el Order Flow está encendido y tiene todas las velas; si no, el estimado del panel de volumen
              (el volumen con el signo del color de la vela), y la tarjeta dice «estimado». Todavía no está medido: es contexto, no una señal.
            </span>
          </div>
        </div>

        <div className="settings-footer">
          <button className="btn-secondary" onClick={() => setValues({ ...OI_CONTEXT_DEFAULTS })}>Restablecer</button>
          <button className="btn-primary" onClick={handleApply}>Aplicar y cerrar</button>
        </div>
      </div>
    </div>
  );
};

export default OIContextSettings;
