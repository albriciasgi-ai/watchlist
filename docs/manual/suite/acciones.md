---
id: suite.acciones
app: suite
pantalla: suite:chart
tipo: referencia
titulo: Acciones en diferido y el simulador
capitulo: 09 · Acciones
orden: 1
actualizado: 2026-12-04
captura: suite-acciones-grafico.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/StockTradingPanel.jsx
  - 12.AltagraciaTradingSuite/web/src/StockScannerPanel.jsx
  - 12.AltagraciaTradingSuite/web/src/StockAssets.jsx
  - 12.AltagraciaTradingSuite/server/stock_sim.py
  - 12.AltagraciaTradingSuite/server/stock_feed.py
  - 12.AltagraciaTradingSuite/server/stock_scanner.py
---

La suite también muestra acciones de EE. UU. (datos de Alpaca), **17.5 minutos atrás**. Se entrenan con un simulador que llena tus órdenes con los trades reales que siguieron al reloj, sin dinero. Para operarlas en vivo con Alpaca, ver [Alpaca en el bot](pagina:suite.acciones-alpaca).

[marcas]
1. **Mercado:** Cripto (Bybit, en vivo) o Acciones (Alpaca, en diferido). Cada pestaña recuerda la última de cada mercado.
2. **La acción** a la vista.
3. **El reloj en diferido:** «Diferido 17.5 min · hora de Nueva York · abierta o cerrada · cuánto falta».
4. **Panel de Trading · SIMULADO:** el panel de acciones.

## Qué se ve con una acción

- **Velas** de todas las acciones del registro, hasta el reloj.
- **Footprints, Elementos OF y la cinta:** solo en el **núcleo** (las acciones con todos sus trades y quotes). Las demás son «solo velas».
- **VWAP de la sesión.**
- No hay interés abierto, liquidaciones ni Swing.
- Las horas son de Nueva York.

Si el reloj dice «Diferido · sin reloj (¿faltan las claves de Alpaca?)», el servidor no tiene las claves de datos de Alpaca o no responde. Ver [Las acciones no se mueven](diagnostico:suite.acciones-quietas).

## Poner una orden simulada

[marcas suite-acciones-panel.png]
1. **Trading, Posición y Cinta:** las tres pestañas del panel.
2. **Tipo de Orden:** Automática, Market, Limit o Stop.
3. **Lado:** LONG o SHORT (con una caja TP/SL en uso, lo decide la caja).
4. **Tamaño:** «Monto fijo» o «Por riesgo», en USD.
5. **Cerrar antes del cierre (15:55 de Nueva York)**, marcada de fábrica.

1. Dibuja una caja **TP/SL** en el gráfico y pulsa **Usarla**, o escribe el SL y el TP en % (o los rápidos: 0.3/0.6, 0.5/1, 1/2).
2. Elige el tamaño. Por riesgo: cantidad = lo que arriesgas ÷ (entrada − stop), en **acciones enteras**.
3. Pulsa **«COMPRAR (LONG) · simulada»** o **«VENDER (SHORT) · simulada»**. Sale **«Confirmar orden SIMULADA (entrenamiento)»** con la acción, el lado, el tipo, la cantidad, el stop, el objetivo, «Pierde / gana» (sin el costo) y «Al cierre».
4. **Poner la orden simulada.**

Según el tipo, sale «Orden simulada: se llena con el siguiente trade después del reloj.» (Market) o «Orden Limit simulada: espera su precio en los trades que siguen (orden del día).»

> [nota] A diferencia del bot de cripto, aquí sí hay orden **Stop** de entrada (para entrar en una ruptura). La Automática elige Market cerca del precio, Limit del lado bueno y Stop del lado malo.

## Antes de confirmar, revisa

- El título dice **SIMULADA**. Si dice «Confirmar orden en ALPACA …», el ejecutor es el bot: la orden va a Alpaca. Ver [Alpaca en el bot](pagina:suite.acciones-alpaca).
- **«Al cierre»:** «se cierra a las 15:55 de Nueva York» o «pasa la noche». Pasar la noche: «en un salto el stop puede salir peor».
- **«Pierde / gana»** no incluye el costo: va aparte («sin el costo de ≈ …»).

Los bloqueos del botón, con su texto:

- «Sin precio de la acción al reloj (el minuto a minuto o las claves de Alpaca)»
- «Una Limit así cruza el precio y se llenaría a mercado»
- «Un stop de entrada va del otro lado del precio»
- «El stop o el objetivo están del lado equivocado»
- «Con ese riesgo no alcanza para una acción» / «Con ese monto no alcanza para una acción»

## Cómo llena el simulador

- **Market:** al precio del siguiente trade después del reloj.
- **Limit** (entrada u objetivo): cuando un trade pasa **más allá** de su precio; tocarlo no basta. En un hueco, a su precio.
- **Stop** (entrada o salida): con el primer trade que lo toca o lo pasa, al precio de ese trade. Si el precio saltó, sale peor.
- Stop y objetivo en el mismo minuto: se sabe cuál fue primero; cada trade trae su hora.
- Solo trades de la sesión regular que mueven el último precio (sin pre, post ni condiciones especiales).
- El núcleo se llena con su cinta; las demás, con velas de 1 minuto (apertura, extremo más cercano, el otro y cierre). Cada trade dice de dónde salió.
- **Costo:** 0.02 % por lado. No cuenta el préstamo de un corto.
- **Orden del día:** la entrada que no se llena vence al cierre (o a las 15:55 con «Cerrar antes del cierre»).
- Una sola orden o posición por acción a la vez.

## Las acciones en la Watchlist y el scanner

[marcas suite-acciones-watchlist.png]
1. **Mercado › Acciones** en la Watchlist.
2. **Qué acciones:** Núcleo, Todas o Scanner (las primeras 20 de una lista).
3. **El mapa:** el color es el cambio contra el cierre anterior; la línea, la sesión (se ve el hueco de apertura).
4. **El panel:** el scanner de acciones y sus detectores.

Listas del scanner de acciones (cifras de fábrica):

- **En juego:** volumen de hoy 2 veces o más el típico a esta hora (10 sesiones anteriores), con 2 M USD negociados o más.
- **Hueco:** abrió a 2 % o más del cierre anterior.
- **Tendencia:** rompe el máximo o el mínimo de las 20 sesiones anteriores, va 0.5 ATR diario o más desde la apertura y del mismo lado de la VWAP.
- **Mis acciones:** las del registro de la suite.

El universo: acciones de 5 USD o más con 20 M USD de volumen promedio por día, hasta 1,500.
«Solo mira, en diferido (17.5 minutos atrás): no envía nada ni graba estas acciones.»

## El journal de entrenamiento

Las órdenes simuladas quedan en Journal › Fuente **«Entrenamiento (acciones)»**, aparte de Bybit y de Alpaca, con su imagen, lo elegido y sus medidas. Ver [El Journal](pagina:suite.journal-resumen).

> [cuidado] Nada de lo simulado está validado contra el azar. Entrenar en diferido sirve para practicar la lectura, no prueba que una estrategia gane.

## Errores comunes

- **La orden no se llena:** el minuto a minuto va atrás del reloj, o el precio no pasó más allá de tu Limit.
- **«Pasa la noche» sin querer:** quedó desmarcada «Cerrar antes del cierre»; se recuerda para la próxima.
- **Footprints vacíos en una acción:** no es del núcleo. Pásala al núcleo en [Activos](pagina:suite.activos) › Acciones.

## Cómo funciona por dentro

- **El diferido:** el plan gratis de Alpaca no deja pedir los últimos 15 minutos del SIP; el servidor va 16 minutos atrás y el reloj de las velas 90 s más: 17.5 minutos.
- El núcleo baja todos sus trades y quotes y arma el lado del agresor con Lee-Ready; las demás, por tick. Hasta 99 acciones en el núcleo.
- Las órdenes simuladas quedan en `data/stocks/sim/orders.json`. Nunca van a Alpaca ni al bot de Bybit con el simulador.
- La semiautomática de los Semáforos también manda las señales de acciones al simulador (con el ejecutor de fábrica).
- Rutas: `/api/stocks/clock`, `/api/stocks/map`, `/api/stocks/sim/order`, `/api/stocks/sim/state`, `/api/stocks/exec/state`, `/api/stocks/scanner/list`.

[ficha]
- Acciones: 17.5 minutos atrás, horas de Nueva York.
- Footprints y cinta solo en el núcleo.
- Simulador: Market al siguiente trade; Limit si lo pasa; Stop al trade que lo toca.
- Costo 0.02 % por lado; cierra a las 15:55 de fábrica.
- «SIMULADA» en la confirmación: sin dinero.
