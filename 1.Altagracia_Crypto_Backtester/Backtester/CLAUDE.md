# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a cryptocurrency trading platform watchlist application with advanced Volume Profile visualization. The system displays real-time cryptocurrency prices with technical indicators including Volume Delta, CVD (Cumulative Volume Delta), and dynamic/fixed Volume Profile analysis.

**Stack:**
- Frontend: React 18 + Vite (development), uPlot (charting)
- Backend: FastAPI + Uvicorn (Python 3.10+)
- Data Source: Bybit Futures API (REST + WebSocket)

---

## Notas técnicas

El detalle de esta carpeta (antes en este archivo) está en `NOTAS_TECNICAS.md`, sin cambios. No se carga solo:
leer con Grep la sección que haga falta. Una referencia a «CLAUDE.md sección X» de esta carpeta está ahí.
Lo nuevo se documenta en `NOTAS_TECNICAS.md`; aquí solo lo esencial.

Secciones:

- Project Overview
- 🚨 ESTADO ACTUAL - SESIÓN OCTUBRE 22, 2026
- 🆕 FIX CRÍTICO: Sistema de Caché Permanente (Octubre 2026) ✅ RESUELTO
- 🔧 FIX CRÍTICO: Gráfico Congelado en Timeframe 5m (Octubre 2026) ✅ RESUELTO
- CONTEXTO OI: RESPALDO Y LIQUIDACIONES (04/12/2026)
- ORDER FLOW SOBRE LAS VELAS (Noviembre 2026)
- ELEMENTOS DE ORDER FLOW (Noviembre 2026)
- SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11 (Noviembre 2026)
- INDICADORES SIN FUTURO (Noviembre 2026)
- COCINA DE ESTRATEGIAS (26/11/2026)
- PROBADOR DE REGLAS DEL OBSERVADOR (17/11/2026)
- FLUJOS ON-CHAIN (21/11/2026)
- OI DE 5 MINUTOS DE BYBIT Y BINANCE (21/11/2026)
- ELEMENTOS DE BYKO EN EL PROBADOR (21/11/2026)
- ZONAS DE TRADER DALE CON EL PRIMER REGRESO (21/11/2026)
- REVISIÓN DE CANDIDATOS POR SESIONES (18/11/2026)
- BÚSQUEDA GENÉTICA DE REGLAS (18/11/2026)
- REGÍMENES: TENDENCIA U HORIZONTALIDAD (19/11/2026)
- SMART MONEY CONCEPTS E INDICADORES DE BILL WILLIAMS (20/11/2026)
- LECTOR VPA: VOLUME PRICE ANALYSIS DE COULLING (21/11/2026)
- RANGOS HORIZONTALES (20/11/2026)
- ACCIONES DE ALPACA: ALMACÉN Y VELAS (19/11/2026)
- BARRIDO DE SEÑALES (23/11/2026)
- EMBUDO DE LA BÚSQUEDA (23/11/2026)
- MONTE CARLO, FRECUENCIA DE LA SEÑAL Y FIGURAS DEL ENTRENADOR (23/11/2026)
- ESTADO PARA EL ENTRENADOR (17/11/2026)
- REJECTION PATTERNS: REGLA CORREGIDA (16/11/2026)
- OBSERVADOR (Noviembre 2026)
- REGISTRO AUTOMÁTICO (Noviembre 2026)
- ÓRDENES (Noviembre 2026)
- SESIONES (Noviembre 2026)
- VOLUMEN DE RESPUESTA (Noviembre 2026)
- REPRODUCCIÓN LIGERA (Noviembre 2026)
- JOURNAL DE TRADES (Noviembre 2026)
- DASHBOARD DE TRADING, COMPARTIDO CON LA SUITE (13/11/2026)
- NITIDEZ DEL GRÁFICO (Noviembre 2026)
- ESTILO NÍTIDO (Noviembre 2026)
- LIQUIDACIONES (Noviembre 2026)
- 🆕 NUEVO: ORDER FLOW INDICATOR (Octubre 2026) ✅ COMPLETADO
- Development Commands
- Architecture
- Important Implementation Notes
- Troubleshooting
- Security Features (v2.7.0+)
- Performance Optimizations (v2.6.0+)
- ZOOM SYSTEM (Octubre 2026)
- SISTEMA DE VISUALIZACIÓN DE VOLUMEN MEJORADO (Febrero 2026)
- HISTORIAL DE PROBLEMAS Y SOLUCIONES (Febrero 2026)
- Concepto
- Objetivo
- Implementación Técnica
- Configuración
- Esquema de Colores
- Información Mostrada en UI
- Ejemplo de Interpretación
- Archivos Modificados
- Ventajas vs Visualizar OI y Volumen por Separado
- Posibles Mejoras Futuras
- MEJORAS AL PANEL DE TRADING (Octubre 2026)
- Atajos de Teclado Actualizados
- Archivos Modificados en Esta Sesión
- FIX: NAVEGACIÓN A TRADES HISTÓRICOS (Octubre 2026)
