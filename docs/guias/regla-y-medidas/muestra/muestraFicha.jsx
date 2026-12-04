// Página de muestra para las capturas de la guía (04/12/2026, docs/guias/regla-y-medidas/LEEME.md): la ficha con
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@app1/styles.css';
import '@app1/theme_nitido.css';
import './suite.css';
import './ux.css';
import { uxVars } from './uxTheme.js';
import { MeasuresTable, ReadingTable } from './JournalParts.jsx';
import { MeasuresVisual } from './JournalVisual.jsx';
import { momentValues, momentEmpty } from './journalMoments.js';
import D from './muestraDatos.json';

const Box = ({ id, children }) => (
  <div data-cap={id} className="ux-sheet-body" style={{ width: 452, boxSizing: 'border-box', overflow: 'visible', background: 'var(--ux-card)', padding: '10px 14px', flex: 'none', height: 'auto', maxHeight: 'none' }}>{children}</div>
);
function App() {
  const closed = (t) => ({ status: 'closed', symbol: t.symbol });
  return (
    <div className="ux-root" style={{ ...uxVars(), display: 'flex', gap: 30, padding: 20, alignItems: 'flex-start', height: 'auto', overflow: 'visible', flexDirection: 'row' }}>
      <Box id="regla-lpt"><ReadingTable data={D.lpt.reading} trade={closed(D.lpt)} /></Box>
      <Box id="regla-inj"><ReadingTable data={D.inj.reading} trade={closed(D.inj)} /></Box>
      <Box id="medidas-lpt"><MeasuresTable data={D.lpt.measures} catalog={D.catalog} /></Box>
      <Box id="comparar-lpt"><MeasuresVisual catalog={D.catalog} values={momentValues(D.lpt.measures, 'decision')} closeValues={momentValues(D.lpt.measures, 'close')}
        empty={momentEmpty(D.lpt.measures, 'decision')} compare /></Box>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
