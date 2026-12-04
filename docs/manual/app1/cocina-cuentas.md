---
id: app1.cocina-cuentas
app: app1
pantalla: app1:manual/cocina
tipo: referencia
titulo: Cuentas por estrategia, el foco y «Comparar»
capitulo: 08 · La cocina
orden: 3
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/AccountsBar.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/accounts.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/focus.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/CompareAccounts.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
---

Varias estrategias corren en una sola reproducción y cada una lleva **su cuenta**: sus trades, su historial y su dashboard, aparte de lo que operas a mano. El gráfico muestra completa una sola, la del **foco**, y una tira con las señales de todas.

1. **Cuenta:** la barra aparece en Trading, Métricas, Historial y Dashboard cuando hay más de una cuenta.
2. **Manual:** tus órdenes del panel de trading.
3. **Una estrategia:** «nombre · N trades · P&L · acierto %», con «●» si tiene algo abierto o esperando.

La cuenta elegida va resaltada: métricas, historial y dashboard muestran solo esa.

> [nota] Todas parten del mismo saldo, **10,000**, y viven las mismas velas. Con solo «Manual», la barra no aparece y la app se ve como antes.

## Las cuentas

- **Manual:** todo lo que abres a mano, siempre.
- **Una por estrategia** de la cocina: todas sus versiones juntas. Lo que abre la cocina sin guardar va a «Borrador de la cocina».
- **Una posición a la vez, por cuenta:** una estrategia no espera a que cierre tu orden manual ni la de otra estrategia.
- Las armadas salen en la barra aunque no tengan órdenes todavía.

## Ver una cuenta

1. Abre **📈 Métricas**, **📋 Historial** o **📊 Dashboard**.
2. Pulsa la cuenta en la barra **Cuenta**.
3. Lo que ves es solo de ella. Cerrar y cancelar actúan sobre la orden de verdad.

## El foco del gráfico

- **Con la pestaña 🍳 Cocina abierta,** el foco es la estrategia abierta en ella.
- **Si no,** es la cuenta elegida en la barra.
- Con el foco en una estrategia armada, el gráfico muestra sus filas bajo las velas, sus resaltados y sus trades, y enciende los indicadores que usa.
- Con más de una cuenta, las líneas y las cajas TP/SL de los trades de las demás cuentas se ocultan. No se borran: vuelven al cambiar el foco.

**La tira:** bajo las filas del foco, una línea por estrategia armada, con su nombre y su color (azul, naranja, morado y verde azulado, por orden de armado). Fuerte donde dio señal, clara donde estuvo en posición. La del foco lleva «▸».

> [nota] La tira solo muestra señales ya cerradas y posiciones hasta la hora simulada. El foco no se cambia con un clic en la tira: se cambia en la barra de cuentas.

## Comparar las cuentas

1. **Comparar las cuentas** (en Dashboard, con más de una cuenta). El mismo botón dice después «Ver el dashboard de la cuenta elegida».
2. **Las curvas:** el P&L acumulado de cada cuenta, con el color de su línea en la tira. Sin fechas en el eje.
3. **R por trade:** el resultado de cada trade sobre lo que arriesgaba hasta su stop.
4. **Señales:** las de cada estrategia armada, y cuántas quedaron «sin abrir».
5. **La advertencia:** «Comparar a ojo no valida una estrategia: eso lo hace el backtesting global.»

La tabla trae, por cuenta: **Trades**, **Acierto**, **P&L**, **R por trade**, **Caída mayor**, **Peor racha** (pérdidas seguidas) y **Señales**. Al pasar el mouse por las señales: «Sin abrir: N con su posición ocupada, N vistas tarde o con error y N velas con largo y corto a la vez».

> [cuidado] Unas pocas decenas de trades en una reproducción no dicen nada contra el azar. Para eso está el backtesting global.

## El Observador por cuenta

El informe del Observador tiene un selector **«Todas las cuentas»** cuando hay más de una. Con una cuenta elegida, el informe y «Qué te hace entrar» usan solo sus órdenes. Una orden de antes de las cuentas cuenta como manual.

## Errores comunes

- **No veo la barra de cuentas:** solo hay «Manual». Sale al haber una orden de la cocina o una estrategia armada.
- **Faltan cajas TP/SL en el gráfico:** son de otra cuenta. Elige esa cuenta o «Manual» en la barra, o cierra la pestaña Cocina.
- **La estrategia no abrió con una orden manual abierta:** sí abre; cada cuenta va aparte. Si no abrió, mira [Una señal de la cocina no abrió la orden](diagnostico:app1.orden-no-abre).
- **Comparar dos copias de la misma estrategia:** sus curvas se superponen.

## Cómo funciona por dentro

- Hay un solo gestor de órdenes. Cada orden dice su cuenta (`order.account`): `k:<id de la estrategia>`, `k:borrador` o `manual`.
- Cada cuenta se lee al momento con solo sus órdenes y el mismo saldo de inicio (`accountView` en `accounts.js`).
- El R de un trade incluye las comisiones de entrada y de salida en lo arriesgado: una pérdida en el stop da −1 R.
- La sesión guarda la cuenta en cada orden; las cuentas salen de las órdenes. Lo armado se guarda aparte y se vuelve a armar al cargar.
- Las señales de «Comparar» las cuenta cada corredor desde que se armó en esta simulación. Ver [Armar en la simulación](pagina:app1.cocina-armar).

[ficha]
- Una cuenta por estrategia más «Manual», todas con 10,000.
- Una posición a la vez por cuenta.
- Foco: la de la pestaña Cocina o la elegida en la barra.
- «Comparar» no valida: lo hace el backtesting global.
