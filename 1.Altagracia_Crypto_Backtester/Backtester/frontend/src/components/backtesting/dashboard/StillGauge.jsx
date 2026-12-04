import React, { memo } from 'react';
import GaugeChart from 'react-gauge-chart';

/**
 * El medidor de react-gauge-chart, quieto (03/12/2026, el medidor que titilaba en el journal de la suite). La librería
 * borra y vuelve a armar su SVG cada vez que su componente se pinta, aunque nada haya cambiado: cualquier repintado de
 * la página (datos que llegan, el pulso del bot, el estilo) lo hacía parpadear. Aquí solo se vuelve a dibujar si cambia
 * algo de lo que muestra
 */
const same = (a, b) => a.percent === b.percent && a.nrOfLevels === b.nrOfLevels && a.arcWidth === b.arcWidth
  && a.textColor === b.textColor && a.needleColor === b.needleColor && a.needleBaseColor === b.needleBaseColor
  && a.hideText === b.hideText && a.animate === b.animate && a.id === b.id
  && (a.colors || []).join('|') === (b.colors || []).join('|');

const StillGauge = memo(function StillGauge(props) {
  return <GaugeChart {...props} />;
}, same);

export default StillGauge;
