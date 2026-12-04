---
id: app1.historial
app: app1
pantalla: app1:manual/historial
tipo: referencia
titulo: Historial, métricas, dashboard y cuentas
capitulo: 03 · Órdenes y dibujo
orden: 3
actualizado: 2026-12-04
captura: app1-historial.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TradeHistory.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/PerformancePanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/dashboard/TradingDashboard.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/AccountsBar.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/accounts.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/CompareAccounts.jsx
---

El diario de la simulación: cada trade cerrado con su resultado, su imagen y un botón para volver a él en el gráfico, más las métricas, las curvas y, si armaste estrategias de la cocina, una cuenta por estrategia.

[marcas]
1. **Métricas:** saldo, acierto, profit factor, caída máxima y las órdenes abiertas.
2. **Historial:** la tabla de trades cerrados.
3. **Dashboard:** curva de capital, gráficos, Monte Carlo y exportar a Excel.
4. **Filtros:** «Todos los lados / Long / Short» y «Todos los resultados / Ganadores / Perdedores».
5. **«Historial de Trades (N)»:** cuántos trades cerrados tiene la cuenta elegida.

## Revisar un trade

1. Muestra el panel (T) y abre **📋 Historial**.
2. Cada fila dice número, lado, fecha de entrada y salida, entrada, salida, cantidad, P&L, P&L %, duración y cómo cerró: 🎯 objetivo, 🛑 stop, ✋ a mano.
3. Pulsa **📍** («Ver trade en el gráfico»): el gráfico va a ese trade y el reloj **retrocede** hasta ahí.
4. Pulsa **📸** («Ver las imágenes del trade») para ver la decisión, la apertura y el cierre. «—» dice «Este trade no tiene imagen».
5. Para seguir donde ibas, avanza otra vez con reproducir. Lo que hagas antes de volver cuenta como «hecho tras retroceder».

> [cuidado] Ir a un trade con 📍 mueve el reloj hacia atrás. Las órdenes nuevas antes de volver a la hora que tenías quedan fuera del informe del Observador (salvo que lo pidas).

## Las métricas

[marcas app1-metricas.png]
1. **Balance:** Inicial (10,000), Actual, No realizado, Realizado y Total.
2. **Métricas:** Total Trades, Abiertos, Ganadores, Perdedores, Win Rate, Ganancia y Pérdida promedio, Profit Factor, Max Drawdown, Mayor Ganancia y Mayor Pérdida.
3. **Órdenes Abiertas:** cada una con su P&L y el botón para cerrarla a mercado.

## El dashboard

- **Curva de capital (Equity Curve), Profit/Loss por Trade, Win Rate, Profit Factor y Riesgo y Recompensa** (Max Drawdown, Max Growth y su relación).
- **Monte Carlo:** cuánto pudo cambiar la curva por el orden y la suerte. Hacen falta al menos 2 trades; con menos de 30 avisa «Muestra pequeña».
- **Trades Detallados:** la tabla con casillas. Los gráficos y el Excel usan **solo los trades marcados** («N de M trades seleccionados»).
- **«📥 Exportar a Excel»:** un archivo con los trades, las métricas y los gráficos.

> [nota] Ninguna de estas cifras dice si tu forma de operar le gana al azar. Para eso está el informe del [Observador](pagina:app1.observador) y el backtesting global.

## Las cuentas por estrategia

Con estrategias de la cocina armadas en la simulación, cada una opera en **su propia cuenta**, con el mismo saldo de inicio. Tus órdenes del panel van a **«Manual»**.

1. Arriba de Métricas, Historial y Dashboard aparece **Cuenta**, con un botón por cuenta: «Manual · 4 trades · +12.50 · 50 %». El ● dice que tiene algo abierto o esperando.
2. Pulsa una: Métricas, Historial y Dashboard muestran **solo esa cuenta**.
3. En Dashboard, **«Comparar las cuentas»** pone todas juntas: Trades, Acierto, P&L, R por trade, Caída mayor, Peor racha y Señales. **«Ver el dashboard de la cuenta elegida»** vuelve.
4. El informe del Observador también filtra por cuenta.

> [nota] Con solo «Manual», la barra de cuentas no aparece. Se pueden armar hasta 4 estrategias a la vez; una cuenta abre una posición a la vez.

## Errores comunes

- **No veo un trade en el Historial:** todavía está abierto (míralo en Métricas › Órdenes Abiertas) o la cuenta elegida es otra.
- **«No hay trades que coincidan con los filtros»:** vuelve los filtros a «Todos».
- **El dashboard no cambia:** revisa las casillas de Trades Detallados.
- **«📸» con «—»:** la orden se canceló o la imagen no se guardó. La de cierre se toma 10 velas después de cerrar: si dejaste la sesión antes, no llega.

## Cómo funciona por dentro

- Hay un solo gestor de órdenes (`OrderManager.js`). Cada orden dice su cuenta (`order.account`): `manual` o `k:<id de la estrategia>`. `accountView()` en `accounts.js` da a cada pestaña solo las órdenes de la cuenta elegida, con el mismo saldo de inicio.
- Las órdenes y el historial viven en la sesión, en el navegador (IndexedDB). Las imágenes, en `backend/screenshots/sessions`.
- Una sesión guardada antes del 28/11/2026 no trae cuentas: todo es «Manual».
- La comparación de cuentas (`compareAccounts()`) mide R sobre lo que cada trade arriesgaba hasta su stop.

[ficha]
- 📍 lleva al trade (y retrocede el reloj); 📸 abre sus imágenes.
- 🎯 objetivo, 🛑 stop, ✋ a mano.
- El dashboard usa solo los trades marcados.
- Una cuenta por estrategia armada; las tuyas, «Manual».
