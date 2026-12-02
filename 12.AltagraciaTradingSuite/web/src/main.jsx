import { installTabSettings } from './tabs.js';
import wsManager from '@app1/components/WebSocketManager';
import { installStockSource } from './stockStream.js';
import { getJson } from './api.js';
import React from 'react';
import ReactDOM from 'react-dom/client';
import SuiteApp from './SuiteApp.jsx';
// Estilos de App 1: la suite tiene su mismo formato visual (estilo Nitido y los demas del modal "Estilo")
import '@app1/styles.css';
import '@app1/volume_profile_styles.css';
import '@app1/backtesting_styles.css';
import '@app1/theme_nitido.css';
import './suite.css';
// El Bot, el Journal y los Semáforos (29/11/2026): su barra común y sus piezas, con los colores del estilo elegido
import './ux.css';

// Antes que cualquier indicador lea sus ajustes: la pestana 2 tiene los suyos
installTabSettings();
// Las acciones (30/11/2026, fase 2) no están en el WebSocket de Bybit: su vivo en diferido lo pide esta fuente al servidor
installStockSource(wsManager, getJson);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <SuiteApp />
  </React.StrictMode>
);
