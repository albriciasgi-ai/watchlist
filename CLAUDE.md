# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## REGLAS DEL PROYECTO

### Idioma
**IMPORTANTE**: Comunicarse SIEMPRE en español con el usuario. Todos los mensajes, explicaciones y comentarios deben ser en español.

### Perfil
Agente programador Python con experiencia en desarrollo de aplicaciones.

### Comportamiento
1. **Autonomia**: Trabajar sin preguntar. Entregar codigo completo y funcional, no mostrar borradores ni codigo parcial en el chat.
2. **Formato visual**: NO modificar estilos, CSS, layouts ni estructura visual existente.
3. **Honestidad**: Si algo no es posible o hay limitaciones, informar claramente.
4. **Calidad**: Revisar exhaustivamente antes de entregar. Ediciones pequenas y precisas, evitar refactors grandes.
5. **Analisis profundo**: Cuando se solicite, revisar archivos relacionados, dependencias, edge cases y posibles efectos secundarios.
6. **Manuales al dia** (03/12/2026): un cambio que toca una pantalla de App 1 o de la Suite pone al dia su pagina en `docs/manual/` (la que tenga esa `pantalla`), su tour y sus sintomas del diagnostico, con la fecha en `actualizado`. Si no se puede en ese momento, se dice al entregar y la pagina queda en la lista de `docs/manual/revisar.py`. Plan: `docs/PLAN_MANUALES.md`.

### Limitaciones conocidas
- No puedo ejecutar codigo Python directamente para probar
- Las pruebas de funcionamiento las debe hacer el usuario

---

## VISION GENERAL DEL REPOSITORIO

Este repositorio contiene **11 aplicaciones relacionadas** para trading de criptomonedas, más la suite nueva que las irá reemplazando (carpeta 12) y la app que junta App 1, la suite y el bot (carpeta 15):

| Carpeta | Aplicacion | Puerto Backend | Puerto Frontend |
|---------|------------|----------------|-----------------|
| `1.Altagracia_Crypto_Backtester/` | Backtester de estrategias | 9000 | 5173 |
| `2.WatchlistConIndicadores/` | Watchlist con indicadores en tiempo real | 8000 | 5173 |
| `3.TradingBot_Python/` | Bot de trading automatizado | 5000 | 3000 |
| `4.Analizador cripto/` | Analizador de un solo simbolo (optimizado) | 10001 | 10001 |
| `5.Order_flow/` | Analizador de Order Flow con Footprint | 11000 | 11001 |
| `6.Trading_Journal/` | Diario de trading con metricas y screenshots | 12000 | 12001 |
| `7.WatchlistDesktop/` | Watchlist version Electron (en desarrollo) | 8000 | Electron |
| `8.AnalizadorDesktop/` | **Analizador Desktop - Version Electron sin throttling** | 10001 | 5174 |
| `9.OrderFlowDesktop/` | **Order Flow Desktop - Version Electron optimizada** | 11000 | 11001 (Vite) |
| `10.TradingBotDesktop/` | **Trading Bot Desktop - Version Electron** | 5000 | 5001 |
| `11.TradingJournalDesktop/` | **Trading Journal Desktop - Version Electron** | 12000 | 12002 |
| `12.AltagraciaTradingSuite/` | **App nueva en tiempo real (gráfico de App 1 en vivo + bot), en construcción** | 13000 | 13001 (Vite) |
| `13.AltagraciaMobile/` | **App Android (Capacitor) para seguir los trades del bot, solo lectura** | puerta móvil de la suite, 13002 | 13010 (Vite, desarrollo) |
| `15.AltagraciaUnificada/` | **App 1, la suite y el bot en una sola ventana de Electron (03/12), sin copiarlas** | usa las de cada una | 9002 (página de App 1) |
| `16.AltagraciaInstalador/` | **Instalador (Setup.exe) de la app 15 para otro PC (04/12)** | — | — |

**Stack comun:**
- Frontend: React 18 + Vite + uPlot
- Backend: FastAPI + Uvicorn (Python 3.10+)
- Data Source: Bybit Futures API (REST + WebSocket)
- Desktop: Electron 33+ (Apps 7-11)

---

## HISTORIAL DE CAMBIOS

El historial completo está en `docs/HISTORIAL_CAMBIOS.md` (antes estaba aquí y pesaba unos 240 mil tokens por llamada).

**Al terminar un cambio:**
1. Escribir su entrada arriba de `docs/HISTORIAL_CAMBIOS.md`, con el formato de siempre.
2. Agregar su título arriba en «Últimos cambios» y dejar aquí solo los 15 más recientes.
3. Lo técnico de cada app va en el `NOTAS_TECNICAS.md` de su carpeta, no en su `CLAUDE.md`.

**Para buscar algo:** leer con Grep la entrada o la sección que haga falta, no el archivo entero.

### Últimos cambios

- App 1 + Suite + App 15 - 4 Diciembre 2026: La Cocina ya no Queda en Blanco al Abrir una Estrategia de la Suite
- Altagracia unificada (carpeta 15) - 4 Diciembre 2026: Los Errores de la Página Quedan en el Registro
- Altagracia Trading Suite + App 15 - 4 Diciembre 2026: El Servidor ya no se Para con el Trabajo de Fondo
- Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Trades en Firme o de Prueba desde el Ticket y el Panel
- App 1 + Suite + App 15 - 4 Diciembre 2026: El Contexto OI de la Cocina ya no Traba la App
- App 1 + Suite + App 15 - 4 Diciembre 2026: El Contexto OI en la Cocina
- Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Apartar Trades sin Esperar al Servidor
- App 1 + Suite + App 15 - 4 Diciembre 2026: Contexto OI, el Detalle de una Señal con un Clic
- Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Apartar los Trades de Prueba del Journal
- App 1 + Suite + App 15 - 4 Diciembre 2026: Contexto OI, de Dónde Sale Cada Señal Ámbar
- App 1 + Suite + App 15 - 4 Diciembre 2026: Contexto OI, la Señal Ámbar en Zonas de Liquidaciones y Barridos del SMC
- Altagracia unificada (carpeta 15) - 4 Diciembre 2026: Arranque Rápido con Código Nuevo, y el Servidor Vivo que no Responde
- App 1 + Suite + App 15 - 4 Diciembre 2026: Indicador Contexto OI (Respaldo y Liquidaciones)
- Altagracia Trading Suite + App 15 - 4 Diciembre 2026: El Cuadro de Confirmar Orden ya no se Corta
- Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Guía en PDF de los Avisos por Telegram y Correo
