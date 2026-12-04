---
id: app1.trading
app: app1
pantalla: app1:manual/trading
tipo: referencia
titulo: El panel de trading de la simulación
capitulo: 03 · Órdenes y dibujo
orden: 2
actualizado: 2026-12-04
captura: app1-trading.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TradingControls.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/orderPlan.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/OrderManager.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/PendingOrders.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/OrderConfirmationModal.jsx
---

Abre órdenes simuladas en la hora de la reproducción, con un saldo de 10,000 USDT. Se llenan y se cierran solas con las velas que van pasando, con las comisiones de Bybit.

[marcas]
1. **Órdenes Pendientes:** las Limit y Stop que esperan su precio, con la distancia y su × para cancelar.
2. **Tipo de Orden:** Automática, Market, Limit o Stop. Con Automática, debajo dice cómo saldrá.
3. **Lado:** LONG o SHORT. Con una caja TP/SL en uso, lo decide la caja.
4. **Tamaño de la orden:** «Monto fijo» o «Por riesgo», y debajo «Inversión · Pierde · Gana · R/R», ya con comisiones.
5. **Precio de Entrada** con su casilla «Usar precio actual».

> [nota] El panel abre oculto. Muéstralo con **T**, con el botón flotante 📊 o con ☰ › «Mostrar Panel».

## Abrir una orden

1. Pausa la reproducción (Alt+C) si quieres pensar con calma.
2. Lo más rápido: dibuja una **caja TP/SL** y deja marcada «Usarla». Ver [La barra de dibujo y la caja TP/SL](pagina:app1.dibujo).
3. Sin caja: elige el **Lado**, la **entrada** (o «Usar precio actual») y escribe **Stop Loss %** y **Take Profit %**, o pulsa un botón de **SL/TP Rápido**.
4. Elige el tamaño: **Monto fijo** (USDT de la posición) o **Por riesgo** (USDT que pierdes si toca el stop). Lee la línea de abajo.
5. Si quieres, elige niveles del gráfico para el análisis y escribe una nota. Ver [Niveles con papel](pagina:app1.niveles).
6. Pulsa **«🟢 COMPRAR (LONG)»** o **«🔴 VENDER (SHORT)»**.
7. Una Market abre ya y muestra **«✅ Orden Creada Exitosamente»**. Una Limit o Stop queda en Órdenes Pendientes; el mismo cuadro sale cuando se llena.

[marcas app1-trading-abajo.png]
1. **Stop Loss % y Take Profit %:** distancia desde la entrada. Debajo, el precio que da.
2. **SL/TP Rápido:** «SL 0.5% / TP 1%», «SL 1% / TP 2%» y «SL 2% / TP 4%».
3. **Notas (Opcional):** «Razón del trade, setup, etc.». Viaja con la orden al Historial y al Observador.
4. **Niveles y marcas en análisis:** lo elegido en el gráfico para esta orden.
5. **El botón de enviar.**
6. **«❌ Cerrar Todas»:** cierra a mercado todas las abiertas. Pregunta antes.

## Antes de pulsar comprar o vender, revisa

- **«Se ejecutará como …»** (con Automática): MARKET entra ya; LIMIT o STOP espera su precio.
- **«Pierde $…»:** lo que pierdes si toca el stop, con comisión de entrada y de salida. Por riesgo, es tu riesgo escrito.
- **«R/R 1:…»:** objetivo contra stop, también neto de comisiones. Con stops muy cortos baja mucho.
- **«Inversión $…»:** el tamaño de la posición. Un stop muy cerca da una inversión enorme.

## Qué tipo de orden elegir

- **Automática** (la de siempre): si la entrada está a **0.1 %** del precio o menos, Market. Más lejos, **Limit** si el precio tiene que volver a ella (comprar abajo, vender arriba) y **Stop** si tiene que avanzar hasta ella (comprar arriba, vender abajo).
- **Market:** entra al precio de ese momento. La cantidad se calcula con ese precio.
- **Limit:** espera su precio. Se llena **solo si el precio pasa más allá**: una compra cuando el mínimo de una vela queda por debajo; tocarlo no basta.
- **Stop:** entra cuando el precio **toca** su nivel. En App 1 existe; en la Suite no.

## Cómo se llenan y se cierran

- La orden solo responde a velas que **empiezan después** de crearla: la vela en curso no la llena.
- **Limit:** se llena a su precio, al pasarlo. **Stop:** a su precio, al tocarlo. No hay deslizamiento.
- **Stop Loss y Take Profit:** cierran al **tocar** su precio, con el mínimo y el máximo de la vela, y salen exactos a ese precio.
- **Stop y objetivo en la misma vela:** cuenta el stop. Es lo prudente: la vela no dice cuál llegó primero.
- Se revisan con las velas del marco más fino que hay (normalmente 1m), en orden, aunque la reproducción vaya muy rápida.
- **Cerrar a mano:** pestaña **Métricas › Órdenes Abiertas**, botón de cerrar («¿Cerrar esta orden?»), o «❌ Cerrar Todas». Cierra al precio de ese momento.
- **Cancelar una pendiente:** la × de Órdenes Pendientes («¿Cancelar esta orden pendiente?»). Lo elegido para el análisis vuelve a la lista.

## Comisiones

- **Limit:** 0.02 % a la entrada (maker).
- **Market, Stop, y toda salida (SL, TP o a mano):** 0.055 % (taker).
- Son las de Bybit VIP 0. El P&L de cada trade ya las descuenta.

> [cuidado] El cuadro «✅ Orden Creada Exitosamente» calcula «Risk/Reward» y «Riesgo Total» **sin comisiones**, mientras que la línea del panel las incluye. Con stops cortos, la del panel es la que vale.

## Los avisos del panel

- **«Precio actual no disponible. Por favor inicia la reproducción primero.»** y **«Tiempo actual no disponible…»:** reproduce o avanza una vela antes.
- **«Precio de entrada inválido»:** el campo está vacío o en 0.
- **«Para calcular por riesgo la orden necesita un Stop Loss»:** con «Por riesgo», pon stop o usa una caja.
- **«Cantidad inválida»:** el monto o el riesgo está vacío o en 0.
- **«Primero ingresa un precio de entrada»:** al pulsar SL/TP Rápido con el campo de entrada vacío.
- **«No hay órdenes abiertas»:** al pulsar «Cerrar Todas» sin nada abierto.

## Errores comunes

- **Una Limit que nunca se llena** aunque el precio la tocó: necesita que lo pase. Es a propósito: en el mercado puede haber cola delante.
- **Escribir la entrada con «Usar precio actual» marcado:** el campo está bloqueado y sigue al precio. Desmárcala. Con Limit se desmarca sola.
- **Esperar que el stop se mueva solo:** no hay stop móvil ni break even. Para cambiar el stop de una pendiente, cancélala y crea otra.
- **Con la fecha oculta,** la entrada se escribe en el **índice**, no en dólares. El panel la convierte.

## Cómo funciona por dentro

- La cantidad por riesgo es `riesgo / (|entrada − stop| + entrada × comisión de entrada + stop × 0.00055)` (`orderQuantity()` en `orderPlan.js`): el stop cuesta exactamente lo arriesgado, comisiones incluidas.
- La regla de la Limit es `limitFilled()` en `OrderManager.js` (`'cross'`). `localStorage.setItem('limit_fill_rule', 'touch')` y recargar vuelve a la regla vieja de llenarse al tocar, para compararlas; cada Limit llenada guarda con cuál fue.
- El modo de tamaño elegido se recuerda (`backtesting_order_size_mode`). De fábrica: Monto fijo 100 USDT y riesgo 10 USDT.
- Cada orden se registra en el Observador con lo que había en pantalla y la sesión se guarda sola.
- Con estrategias armadas de la cocina, cada una abre sus órdenes en **su propia cuenta**; las tuyas van a «Manual». Ver [Historial, métricas y cuentas](pagina:app1.historial).

[ficha]
- Automática: Market a 0.1 % o menos; si no, Limit o Stop.
- La Limit se llena al pasar su precio, no al tocarlo.
- SL y TP en la misma vela: cuenta el stop.
- Comisiones: 0.02 % Limit, 0.055 % lo demás y toda salida.
- «Pierde $» del panel ya trae comisiones.
