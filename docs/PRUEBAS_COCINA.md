# Pruebas a fondo de la cocina de estrategias (desde el 02/12/2026)

Pedido del usuario (02/12): crear 50 estrategias que usen los elementos de la cocina (contexto, zonas y gatillos, con distintas cantidades de pasos, order flow, Williams, SMC, VPA…) y correrlas en la reproducción de a 4, armadas a la vez, para encontrar fallos y mejoras con sus métricas, historial, dashboard y Observador. Empezar por 4 y avanzar por tandas. Las estrategias probadas quedan también en el registro de App 1 del usuario (prefijo «T»), para que las abra y simule él.

## Cómo se prueba

- **Copia aislada:** backend de App 1 en 9330 (código del worktree; caché de velas, estrategias y Observador en el scratchpad) y su página en 9331. Nada toca la App 1 del usuario.
- **Estrategias:** un generador (`estrategias_prueba.py`, en el scratchpad de la sesión) arma cada documento de la cocina y lo guarda por la ruta de las estrategias (`PUT /api/kitchen/strategies/{id}`), en la copia y, terminada la tanda, en el registro del usuario.
- **Referencia del motor:** antes de reproducir, un solo pedido a `/api/kitchen/evaluate` por estrategia sobre todo el periodo da sus señales. Los corredores tienen que ver esas mismas señales: cada una abre un trade o no abre por tener ya una posición («ocupada»).
- **Reproducción:** BTC desde el 01/01/2026, a 50000x, con las 4 armadas en «Automática» y la pestaña Cocina cerrada. Se leen las órdenes, los contadores de cada corredor, Métricas, Historial, Dashboard, «Comparar las cuentas» y el Observador.

## Tanda 1: las cuatro mejores del backtesting global (4 horas, largos y cortos)

| | Estrategia | Contexto | Gatillo | Salida |
|---|---|---|---|---|
| T01 | Impulso 2 ATR en 3 | — | Impulso (3 velas, 2 ATR) | stop 1.5 ATR, 3R |
| T02 | FVG nuevo 0.3 ATR | — | FVG nuevo (0.3 ATR) | stop 1.5 ATR, 3R |
| T03 | B1: FVG + volumen alto | cierre del lado de la EMA 50 | FVG nuevo (0.6 ATR) y volumen alto, en 2 velas | stop 1 ATR, 2R |
| T04 | Ruptura de caja | lado de la EMA 200 y CVD de 20 velas a favor | ruptura de caja (hasta 5.5 ATR) | stop 1.5 ATR, 3R |

Diferencias con sus reglas del probador: la cocina no tiene arrastre ni cierre por tiempo (B1 los tenía), ni la pendiente de la EMA, ni los filtros de OI y multitud de B1.

**Referencia del motor (01/01 al 02/12/2026):** T01 83 señales, T02 182, T03 45 y T04 25.

**Reproducción del 01/01 al 29/03/2026** (con el arreglo de abajo): cada corredor vio exactamente las señales del motor (T01 20, T02 47, T03 12, T04 6), cada trade salió de una de ellas y las demás no abrieron por tener ya una posición. Ninguna perdida ni errores.

| | Trades | Acierto | P&L | R por trade | Caída mayor |
|---|---|---|---|---|---|
| T01 | 17 + 1 abierta | 24 % | −18.71 | −0.11 R | −93.56 |
| T02 | 22 + 1 abierta | 23 % | −31.39 | −0.14 R | −134.79 |
| T03 | 11 | 55 % | +59.98 | +0.55 R | −22.45 |
| T04 | 6 | 50 % | +56.54 | +0.94 R | −21.08 |

Son 3 meses de una sola moneda: no dicen nada de la ventaja de cada una (eso lo dice el backtesting global).

### Hallado

1. **Corregido: las órdenes automáticas no entraban a mercado.** En la parada del reloj en el cierre de una vela con señal, la orden se decidía con el precio de la última actualización de la pantalla, que a 50000x es de hasta una hora simulada antes. Si se alejaba más de 0.1 % del cierre, la orden quedaba limit o stop esperando ese precio: 48 de 57 en la primera corrida, tres de ellas llenadas 47 minutos después. Ahora `kitchenOrder` (`BacktestingApp.jsx`) toma el precio de la hora del reloj (`priceAt`): las 58 de la segunda corrida entraron a mercado en el cierre exacto de su vela. Vale para los corredores y para la pestaña Cocina en «Automática».
2. **En la primera corrida T04 perdió su primera señal** (la vio más de 3 velas tarde y solo avisó). Lee el CVD con el delta real del almacén, que al arrancar todavía se estaba leyendo. En la segunda corrida no pasó: se sigue mirando.
3. **Corregido: el «Profit Factor» no era el profit factor.** Era la ganancia promedio entre la pérdida promedio: T02 decía 2.79 perdiendo dinero (el real era 0.82). Venía de antes de la cocina. Ahora es la ganancia total entre la pérdida total en Métricas (`OrderManager.getMetrics`), en el medidor del dashboard (`AvgProfitLossGauge`, que deja la razón de promedios como «Ratio») y en el Excel del journal de la suite.
4. **Corregido: en «Comparar», «sin abrir» contaba solo las señales con la posición ocupada,** no las que llegaron tarde ni las que dieron error (la de T04 no salía). Ahora las suma, y al pasar el mouse dice cuántas de cada una.
5. **Corregido: la barra de cuentas mostraba la estrategia abierta en la Cocina** («Prueba Shorts · 0 trades») aunque no estuviera armada. Ahora lista las cuentas con órdenes y las estrategias armadas.
6. **Corregido: la cantidad del Historial salía con todos sus decimales** (0.005348431190522558). Ahora va con 6 cifras significativas (`quantityText`), también en Rendimiento, Órdenes pendientes, la confirmación y el dashboard.

**Visto en pantalla tras corregir** (la copia aislada, T03 y T04 armadas, BTC 4h del 01/01 al 06/02/2026): la barra de cuentas con «Manual», T04 y T03, sin «Prueba Shorts» abierta en la Cocina; T03 con Profit Factor 2.84 (95.89 ÷ 33.77) y «Ratio» 1.70x en el medidor; «9 (1 sin abrir)» en «Comparar»; y cantidades como 0.00566492.

## Tanda 2: una familia por estrategia, con zona y dos pasos (1 hora, largos y cortos)

| | Estrategia | Contexto | Zona | Gatillo | Salida |
|---|---|---|---|---|---|
| T05 | Williams | cierre del lado de la EMA 200 | — | barra divergente, AO tres barras o sabio breakout (cualquiera, en 3 velas) | stop detrás de la vela, 2R |
| T06 | SMC | — | order blocks, que la vela los toque | rechazo en la zona y, en la misma vela o hasta 6 después, cambio de carácter interno | stop en el borde lejano de la zona, 2R |
| T07 | Order flow | CVD de 20 velas a favor | FVG, a 0.3 ATR o menos | llega a la zona y, hasta 4 velas después, absorción, Exhaustion Print o acumulación (al menos 1, en 3 velas) | stop 1.5 ATR, 2R |
| T08 | VPA | medidor a favor (0.3) | — | ruptura con volumen | stop en el swing anterior con 0.2 ATR de aire, 2R |

**Referencia del motor (01/01 al 01/03/2026):** T05 5 señales, T06 15, T07 4 y T08 48.

**Reproducción del 01/01 al 01/03/2026,** las cuatro armadas a la vez (T05 sola, en una segunda corrida: abajo): cada corredor vio exactamente las señales del motor. Las 30 órdenes entraron a mercado al cierre de su vela; ninguna tarde ni con error.

| | Trades | Acierto | P&L | R por trade | Caída mayor | Señales |
|---|---|---|---|---|---|---|
| T05 | 5 | 40 % | +1.24 | — | — | 5 |
| T06 | 10 + 1 abierta | 30 % | −21.07 | −0.21 R | −40.52 | 15 (4 con la posición ocupada) |
| T07 | 4 | 25 % | −14.13 | −0.35 R | −21.85 | 4 |
| T08 | 10 + 1 abierta | 50 % | +45.59 | +0.46 R | −42.33 | 48 (37 con la posición ocupada) |

Dos meses de una moneda: no dicen nada de la ventaja de cada una.

### Hallado

1. **No es de la app: T05 se armó con su primera versión.** El generador la subió otra vez con otro documento pero con el mismo número de versión, y el registro conserva una versión guardada (como debe). El generador ahora la borra antes de volver a subirla, solo en la copia aislada. Repetida sola, T05 dio sus 5 señales y 5 trades.
2. **Corregido (el usuario eligió el tope): el stop «en el swing anterior» no tenía tope.** El corto de T08 del 05/02 entró en 70,844 con el stop en 77,242 (9 % del precio, el swing alto de la caída anterior) y el objetivo en 58,048. Siguió abierto hasta el final de la prueba (01/03) y dejó pasar 37 señales. Con el stop en la zona pasa algo parecido: el corto de T06 del 17/02, con un order block ancho, tenía el stop a 4.4 %. Ahora el stop en el swing o en la zona tiene un tope, «A lo sumo a 5 ATR de la entrada» de fábrica (0 = sin tope): más lejos, va en ATR, como cuando el swing queda del lado equivocado. Repetida sola con el tope, T08 tuvo el corto del 05/02 con el stop a 1.5 ATR (2.66 % del precio), que cerró en su objetivo ese día: 18 trades en lugar de 11, 30 señales con la posición ocupada en lugar de 37, y +56.17 en lugar de +45.59. 7 de sus 48 señales tenían el swing a más de 5 ATR.
3. **Con el stop detrás de la vela, una pérdida pasa de 1R:** el primer trade de T05 perdió 14.23 arriesgando 10 (el stop pegado a la vela y las comisiones). Pasa lo mismo que en «Comparar» desde el 28/11 (una pérdida en el stop mínimo da cerca de −1.6 R): con el stop cerca, las comisiones pesan. Sin revisar si el tamaño por riesgo debería descontarlas.
4. **Sin señales en dos meses:** la ruptura de fractal (WF) sola no dio ninguna en BTC 1h del 01/01 al 01/03, y con el Alligator despierto como contexto los sabios dieron 1. La regla del 2.º y el 3.º sabio (motores 10 a 14) los pide en cadena: es raro, no un fallo.

## Tanda 3: 15 minutos, de 1 a 3 pasos, largos solos y cortos solos

| | Estrategia | Contexto | Zona | Gatillo | Salida |
|---|---|---|---|---|---|
| T09 | Solo largos | EMA 20, 50 y 200 ordenadas | soportes y resistencias, a 0.5 ATR | toca la zona → (en cualquier orden, hasta 6 velas) rebote en la EMA 50 o martillo → cruce de la EMA 20 (hasta 12 velas después) | stop detrás de la vela, 2R |
| T10 | Largos y cortos | — | zonas de liquidaciones; el precio sale de ellas a favor (hasta 5 velas) | vela con volumen alto | stop 1.5 ATR, 2R |
| T11 | Solo cortos | viene de un tramo de 3 ATR en contra (24 velas) | — | envolvente o martillo → cambio de carácter (hasta 12 velas) → delta de la vela a favor, 10 % del volumen o más (en la misma vela o hasta 4) | stop en el swing anterior, 2R |
| T12 | Largos y cortos | — | — | canal gaussiano o cruce de las EMA 20 y 50 (cualquiera, en 5 velas) | stop en el swing con tope de 3 ATR, 2.5R |

**Referencia del motor (enero 2026):** T09 12 señales, T10 211, T11 2 y T12 166 (165 desde que se armó: la primera, a las 04:00 UTC, cae antes del comienzo de la simulación, las 00:00 de Colombia).

**Reproducción de enero 2026, las cuatro armadas a la vez** (la tercera corrida, con los arreglos de abajo): cada corredor vio exactamente las señales del motor. Las 168 órdenes entraron a mercado, ninguna tarde.

| | Trades | Acierto | P&L | R por trade | Caída mayor | Señales |
|---|---|---|---|---|---|---|
| T09 | 9 | 33 % | −35.20 | −0.39 R | −53.86 | 12 (3 con la posición ocupada) |
| T10 | 94 + 1 abierta | 31 % | −279.33 | −0.30 R | −357.09 | 211 (117 con la posición ocupada) |
| T11 | 2 | 50 % | +5.54 | +0.28 R | −13.45 | 2 |
| T12 | 62 | 26 % | −288.64 | −0.47 R | −312.24 | 165 (103 con la posición ocupada) |

Un mes de una moneda en 15 minutos: no dicen nada de la ventaja de cada una. Con stops de 1.5 ATR o detrás de la vela en 15m, la comisión pesa (ver la tanda 2, punto 3).

### Hallado y corregido

1. **Una señal vista tarde quedaba como una limit lejos del precio.** En la primera corrida, la primera señal de T09 (02/01 15:30) se vio 3 velas tarde: el corredor armó la orden con el cierre de la vela de la señal, el precio ya se había ido y la orden quedó limit a ese cierre. Esperó 18 días (se llenó el 20/01) con la cuenta ocupada: 1 trade de 12 señales. Ahora el corredor y la pestaña Cocina toman el precio de la hora del reloj (`deps.price` y `priceNow`, con `priceAt`): la entrada es la de ese momento, a mercado. Con el arreglo, T09 abrió 9 trades.
2. **Las zonas de liquidaciones solo existían en las últimas 1,300 velas del pedido.** Con lo adelantado, el pedido de un corredor llega hasta 2,000 velas más allá de la vela de ahora, y la vela de ahora quedaba antes de esas 1,300: sin zonas y sin señales (a T10 le faltaron 44 del 19 al 21/01). Le pasaba también a la referencia: con 2,976 velas recorridas daba señales solo desde el 18/01 (100 en lugar de 211). Ahora las zonas cubren todo lo recorrido (`Facts.need_liq`).
3. **El reloj no esperaba la primera respuesta del motor.** Al armar y reproducir de inmediato, las velas pasaban antes de que el corredor tuviera lo calculado: su primera señal se veía tarde (el caso 1) o se perdía sin anotarse (como la primera de T04 en la tanda 1). Ahora, mientras un corredor no tiene lo calculado para la vela de ahora (la primera respuesta, el order flow que se está leyendo o lo adelantado que se acabó), el reloj se detiene en el cierre de la vela en curso y sigue solo cuando llega (`KitchenRunner.waiting`). Con un error del backend no espera, para no colgarse; pausar a mano lo suelta.

## Tanda 4: 1 hora; cuatro pasos, order flow con zona, cajas con VPA y el VWAP del gráfico

| | Estrategia | Contexto | Zona | Gatillo | Salida |
|---|---|---|---|---|---|
| T13 | Cuatro pasos (el máximo) | — | — | impulso de 2 ATR en 3 velas → pausa → rebote en la EMA 20 → volumen alto (cada uno hasta 10 velas después) | stop detrás de la vela, 2R |
| T14 | Order flow | delta de la vela a favor | order blocks, a 1 ATR | stacked imbalance, volume imbalance o sweep (cualquiera, en 3 velas) | stop en el borde lejano de la zona, 2R |
| T15 | Cajas y VPA | — | — | ruptura o compresión de caja → (en cualquier orden, hasta 6 velas) esfuerzo con resultado o ruptura con volumen | stop 1.5 ATR, 2R |
| T16 | El VWAP del gráfico | cierre del lado del VWAP (lo calcula el gráfico) | — | order block, barrido de iguales, breaker o ruptura con volumen (cualquiera, en 3 velas) | stop detrás de la vela, 2R |

**Referencia (01/01 al 01/03/2026):** T13 7 señales, T14 108, T15 94 y T16 85. La de T16 se calculó en la página, con el VWAP del gráfico (`getKitchenSeries`), en un solo pedido.

**Reproducción, las cuatro armadas a la vez** (la segunda corrida, con los arreglos de abajo; el VWAP se encendió el 06/01 con la reproducción andando): T13 y T14, exactamente las del motor; T15, las 94 (85 velas, 9 de ellas con largo y corto a la vez); T16, exactamente las 73 desde que se encendió el VWAP. Todas las órdenes entraron a mercado, ninguna tarde.

| | Trades | Acierto | P&L | R por trade | Caída mayor | Señales |
|---|---|---|---|---|---|---|
| T13 | 5 | 60 % | +34.15 | +0.68 R | −11.22 | 7 (2 con la posición ocupada) |
| T14 | 26 + 1 abierta | 35 % | −14.56 | −0.06 R | −74.57 | 108 (81 ocupada) |
| T15 | 45 + 1 abierta | 36 % | −20.36 | −0.05 R | −103.47 | 85 velas (30 ocupada, 9 con largo y corto) |
| T16 | 43 | 44 % | +94.80 | +0.22 R | −99.96 | 73 desde el 06/01 (30 ocupada) |

Dos meses de una moneda: no dicen nada de la ventaja de cada una.

### Hallado y corregido

1. **Largo y corto en la misma vela: la cocina abría el largo; el backtesting global, ninguno.** El probador no entra con señales opuestas en la misma vela (H19 del protocolo de pruebas, motor 6), y la regla de una estrategia de la cocina en el global hace lo mismo. Los corredores y la pestaña Cocina tomaban el largo y no anotaban el corto (a T15 le faltaban 9 señales en la cuenta). Ahora `freshSignal` lo marca (`both`): no abre ninguna, lo anota («señales de largo y de corto en la misma vela: no abrió») y «Comparar» lo cuenta entre las que no abrieron.
2. **Una estrategia armada que lee una serie del gráfico, con su indicador apagado, no lo decía.** En la Cocina, bajo lo armado, ahora dice «⚠ Lee lo que calcula el gráfico: enciende VWAP en Indicadores, en el marco 1h».
3. **Al encender ese indicador, la estrategia armada seguía sin la serie hasta agotar lo adelantado.** A T16 le faltaron sus 8 primeras señales (del 01 al 05/01). Ahora, al encender o apagar un indicador, las armadas que leen series del gráfico vuelven a pedir, y reintentan unos segundos hasta que el gráfico la calcula (`invalidate` y `retryLack`).

**Sin cambiar (leído en el código, sin probar):** la semiautomática de la suite atiende cada señal por su lado (`kitchen_auto.on_signal`). Con largo y corto en la misma vela, el segundo no saldría porque la moneda ya tiene una orden, pero no se descartan los dos como aquí.

## Tanda 5: 4 horas; «Solo avisa», monto fijo, el contexto en la señal y salir de una zona en contra

| | Estrategia | Lo que prueba | Gatillo | Salida |
|---|---|---|---|---|
| T17 | FVG nuevo o rechazo en un FVG, zona FVG «toca» | el modo «Solo avisa» | FVG nuevo (0.3 ATR) o rechazo en la zona (cualquiera, en 2 velas) | stop en la zona, 2R |
| T18 | Impulso de 2 ATR en 3 velas | tamaño por monto fijo (500 USDT) | impulso | stop 1.5 ATR, 3R |
| T19 | EMA 200 a favor, mirada en la señal | el contexto al final («cuándo se mira: en la señal») | un sabio (breakout, 1.º o 2.º) → en cualquier orden, cruce de la EMA 20 | stop en el swing, 2R |
| T20 | Sale de un soporte o resistencia en contra | «sale de» la zona, en contra del trade | cambio de carácter, envolvente o martillo | stop detrás de la vela, 2R |

**Referencia (01/11/2025 al 01/03/2026):** T17 59 señales, T18 32, T19 2 y T20 4.

**Reproducción, las cuatro armadas a la vez:** T18, T19 y T20 dieron exactamente las del motor. T17 avisó 65 veces y no abrió ninguna orden, como pide «Solo avisa». Las 6 de más se explican abajo. Las 23 órdenes de T18 fueron de 500 USDT. Todas a mercado, ninguna tarde.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T17 | 0 (solo avisa) | — | — | 65 avisos |
| T18 | 23 | 26 % | −39.55 | 32 (9 con la posición ocupada) |
| T19 | 2 | 0 % | −21.62 | 2 |
| T20 | 4 | 0 % | −46.34 | 4 |

### Hallado

1. **Para decidir: las zonas que conoce la cocina dependen de cuántas velas viejas lleva el pedido.** T17 vio 6 señales más que la referencia (del 13 al 20/11), y la referencia las da también si se le pasan 2,000 velas de 4h hacia atrás en lugar de 300. La causa es un FVG de 4h de hace más de 6 meses que seguía abierto. Lo dice el diseño de la cocina («conoce las zonas nacidas en las velas que recibe»: unos 216 días en 4h), pero tiene dos efectos:
   - **Entre pedidos:** con lo adelantado, cada pedido nuevo empieza más adelante. Una zona muy vieja puede contar en un pedido y dejar de contar en el siguiente.
   - **Frente al backtesting global:** el global arma la fase entera y conoce todas las zonas, así que una estrategia con zonas puede dar más señales allí que en la simulación.

   Una salida sería una memoria de zonas por moneda y marco que no dependa de dónde empieza el pedido. No se cambió.

## Tanda 6: 5 minutos, order flow fino

| | Estrategia | Contexto y zona | Gatillo | Salida |
|---|---|---|---|---|
| T21 | Delta extremo | CVD de 20 velas a favor | delta extremo o mínimo/máximo delta chico (cualquiera, en 2 velas) | stop 1 ATR, 1.5R |
| T22 | Órdenes reales | cerca de un FVG (0.5 ATR) | barrido real u orden grande | stop en la zona, 2R |
| T23 | Absorción | cerca de una zona de liquidaciones | absorción o Exhaustion Print (en 3 velas) | stop en el swing, tope de 3 ATR, 2R |
| T24 | Divergencias y la tabla de la vela | — | divergencia de delta o de precio → en la misma vela o hasta 3 después, máximo delta de la vela de 2 veces lo típico | stop detrás de la vela, 2R |

**Referencia (10 al 20/01/2026, desde las 05:00 UTC, el comienzo de la simulación):** T21 235 señales, T22 36, T23 17 y T24 119.

**Reproducción, las cuatro armadas a la vez:** las cuatro dieron exactamente las señales del motor, con los Elementos OF de 5 minutos leídos del almacén en segundo plano. Las 300 órdenes entraron a mercado, ninguna tarde.

| | Trades | Acierto | P&L | Pérdida media | Ganancia media | Stop medio |
|---|---|---|---|---|---|---|
| T21 | 179 | 22 % | −3,064.08 | −23.62 | +6.22 | 0.096 % |
| T22 | 15 + 1 abierta | 27 % | −98.07 | −14.83 | +16.25 | 0.344 % |
| T23 | 14 | 36 % | −61.17 | −15.81 | +16.23 | 0.306 % |
| T24 | 91 | 20 % | −1,711.69 | −26.28 | +11.47 | 0.128 % |

### Hallado

1. **Para decidir: con stops cortos, el tamaño por riesgo no cuenta las comisiones.** En 5 minutos el stop de 1 ATR queda a 0.1 % del precio. Arriesgar 10 USDT da una posición de unos 10,400 USDT, y la comisión taker de entrada y salida (0.055 % por lado) suma unos 11 USDT. Así un trade perdedor de T21 pierde 23.62 en promedio (2.4R) y uno ganador gana 6.22 de los 15 de su objetivo. El 02/12 la suite ya cambió esto en el ticket de la semiautomática, a pedido tuyo (`signal_plan(..., fee=)`); la cocina, la simulación manual y el backtesting global siguen sin contarlas, a propósito. Lo mismo se vio en la tanda 2 (punto 3) y en «Comparar» (una pérdida en el stop mínimo da −1.6 R).

## Tanda 7: 15 minutos, series que calcula el gráfico

| | Estrategia | Serie del gráfico | Gatillo | Salida |
|---|---|---|---|---|
| T25 | Interés abierto | histograma (muy grande, 3 veces lo típico) y flow (gira) | uno de los dos → en la misma vela o hasta 4 después, volumen alto | stop 1.5 ATR, 2R |
| T26 | CVD | contexto: el CVD sobre cero | impulso de 2 ATR | stop detrás de la vela, 2R |
| T27 | Swing | la marca del Swing Detector | la marca → cruce de la EMA 20 (hasta 6 velas) | stop en el swing, 2R |
| T28 | Bandas del VWAP | cruza la banda superior 1 o rebota en la inferior 1 | cualquiera, en 2 velas | stop detrás de la vela, 2R |

**Referencia (01 al 21/02/2026):** se calcula en la página (`getKitchenSeries` y un solo pedido), al final de la reproducción. Antes, el Swing solo conoce sus marcas hasta la hora simulada: calculada al comienzo daba 1 señal.

**Reproducción, las cuatro armadas a la vez** (la segunda corrida; el CVD, el VWAP y el Swing se encendieron el 01/02 a las 19:15 UTC, con las cuatro ya armadas): T25, T26 y T27 dieron exactamente las del motor (275, 42 y 108), y T28 446 menos las 5 velas con largo y corto a la vez. Todas las órdenes a mercado, ninguna tarde.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T25 | 71 + 1 abierta | 31 % | −145.67 | 275 (203 con la posición ocupada) |
| T26 | 33 | 42 % | +32.48 | 42 desde las 19:15 (9 ocupada) |
| T27 | 27 + 1 abierta | 30 % | −56.19 | 108 (80 ocupada) |
| T28 | 128 | 31 % | −437.23 | 441 velas (309 ocupada, 5 con largo y corto) |

### Hallado y corregido

1. **Una estrategia que no se adelanta veía sus señales una vela tarde.** Una que lee marcas del gráfico (el Swing) se calcula vela por vela. Cuando lo calculado llegaba justo a la última vela cerrada, el reloj no paraba en el cierre de la vela en curso: pasaba de largo y la señal se veía después. En la primera corrida, T27 tuvo 11 órdenes tarde y 3 señales perdidas. Ahora, si lo calculado no llega a la vela en curso, el reloj se detiene en su cierre y espera la respuesta (`nextStop`). Con eso T27 no tuvo ninguna tarde. Es más lento: con una estrategia así armada, la reproducción para en cada vela.
2. **Retenida esperando un cálculo, la reproducción se veía en pausa pero seguía sola.** Mientras el reloj esperaba a una estrategia, la pantalla mostraba «Reproducir». Al llegar la respuesta seguía sola, y no había un «Pausa» que lo evitara. Ahora, retenida, se ve reproduciendo: «Pausa» la detiene y no sigue sola (probado cuatro veces con T27). Mientras espera, los pedidos no se espacian como al reproducir.

## Tanda 8: 1 hora, junio y julio de 2026

| | Estrategia | Contexto y zona | Gatillo | Salida |
|---|---|---|---|---|
| T29 | Volumen de Respuesta | lejos de la EMA 50 (2 ATR), en contra | rombo (giro) o flecha (cualquiera, en 2 velas) | stop detrás de la vela, 2R |
| T30 | Alligator dormido | el Alligator dormido | ruptura de caja | stop 1.5 ATR, 3R |
| T31 | Cruce de EMA y medidor VPA | — | cruce de las EMA 50 y 200, el medidor gira o cruza el umbral (cualquiera) | stop en el swing, 2R |
| T32 | Zona mirada en la señal | en una zona de liquidaciones, mirada en la señal | barrido de iguales, martillo o envolvente | stop en la zona, 2R |

**Referencia (01/06 al 01/08/2026, desde las 05:00 UTC):** T29 22 señales, T30 23, T31 83 y T32 60.

**Reproducción, las cuatro armadas a la vez:** exactamente las señales del motor. Las 97 órdenes, a mercado y ninguna tarde. Sin arreglos.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T29 | 13 | 23 % | −49.82 | 22 (9 con la posición ocupada) |
| T30 | 18 | 22 % | −42.00 | 23 (5) |
| T31 | 14 | 43 % | +22.66 | 83 (69) |
| T32 | 52 | 27 % | −282.55 | 60 (8) |

## Tanda 9: 4 horas, abril a julio de 2026

| | Estrategia | Lo que prueba | Gatillo | Salida |
|---|---|---|---|---|
| T33 | Martillo o doji | parámetros de los patrones: sin tendencia previa, tamaño 0.3 ATR | martillo o doji (cualquiera, en 2 velas) | stop detrás de la vela, 2.5R |
| T34 | Canal gaussiano | otros valores: 100 velas, 3 polos, 2 de ancho | el canal | stop en el swing **sin tope** (0), 2R |
| T35 | Open POC o VA abandonada | Open POC sin filtro de volumen; objetivo a 1R | cualquiera, en 2 velas | stop 1.5 ATR, 1R |
| T36 | Valor y POC | contexto: EMA 20, 50 y 200 ordenadas | POC alineado, slingshot o delta breakout | stop detrás de la vela, 2R |

**Referencia (01/04 al 01/08/2026, desde las 05:00 UTC):** T33 8 señales, T34 38, T35 80 y T36 38.

**Reproducción, las cuatro armadas a la vez:** exactamente las señales del motor. Las 106 órdenes, a mercado y ninguna tarde. Sin arreglos. El stop del swing sin tope llegó a 9.05 % del precio en T34, como se pidió con 0.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T33 | 6 + 1 abierta | 43 % | +29.46 | 8 (1 con la posición ocupada) |
| T34 | 6 + 1 abierta | 29 % | −1.16 | 38 (31) |
| T35 | 63 + 1 abierta | 52 % | −11.29 | 80 (16) |
| T36 | 28 | 32 % | −47.96 | 38 (10) |

**De la referencia, no de la app:** la primera referencia de T36 daba una señal más (09/04 12:00). La daba solo con 300 velas de 4h hacia atrás, que no bastan para asentar la EMA 200 del contexto; con 1,000 o más, no. El corredor manda las 1,000 velas recorridas más su calentamiento, así que su última vela tiene historia de sobra. Desde aquí las referencias de 1h y 4h van con 1,300 velas hacia atrás.

## Tanda 10: 15 minutos, del 01 al 21/03/2026; cómo se combinan los pasos

| | Estrategia | Lo que prueba | Salida |
|---|---|---|---|
| T37 | Solo cortos, cuatro pasos | el paso 1 con «al menos 2 de 3» (volumen alto, envolvente, esfuerzo sin resultado); luego cruce de la EMA 20, impulso y volumen alto, cada uno después del anterior | stop detrás de la vela, 2R |
| T38 | Solo largos, tres pasos | los pasos «en cualquier orden»: FVG nuevo, volumen alto y rebote en la EMA 50 | stop 1.5 ATR, 2R |
| T39 | Sale de un order block a favor | «sale de» una zona de order blocks, a favor; volumen alto o impulso | stop en el swing, 2R |
| T40 | Rechazo en un FVG | el stop en la zona sin tope (0) y 4R; rechazo → en la misma vela o hasta 4 después, envolvente, martillo o volumen alto | stop en la zona, 4R |

**Referencia (desde las 05:00 UTC del 01/03):** T37 2 señales, T38 42, T39 91 y T40 69.

**Reproducción, las cuatro armadas a la vez:** exactamente las señales del motor. Las 77 órdenes, a mercado y ninguna tarde. Sin arreglos.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T37 | 1 | 100 % | +17.40 | 2 (1 con la posición ocupada) |
| T38 | 22 + 1 abierta | 32 % | −47.02 | 42 (19) |
| T39 | 38 + 1 abierta | 39 % | +5.38 | 91 (52) |
| T40 | 13 + 1 abierta | 23 % | −0.74 | 69 (55) |

## Tanda 11: 1 hora, septiembre y octubre de 2026; los elementos de VPA y order flow que faltaban

| | Estrategia | Contexto | Gatillo (cualquiera, en 2 velas) | Salida |
|---|---|---|---|---|
| T41 | VPA | — | ruptura sin volumen, retroceso sin volumen, frenado o estrella | stop detrás de la vela, 2R |
| T42 | Order flow | del lado de la EMA 50 | sequencing o vertical liquidity | stop 1.5 ATR, 2R |
| T43 | Order flow | — | inverse imbalance, thin print sin filtro de volumen o zero print | stop en el swing, 2R |
| T44 | Order flow | viene de un tramo de 3 ATR en contra | delta tail, retail suck o acumulación/distribución | stop detrás de la vela, 2R |

**Referencia (desde las 05:00 UTC del 01/09):** T41 16 señales, T42 67, T43 56 y T44 37.

**Reproducción, las cuatro armadas a la vez:** las mismas señales del motor (en número, primera y última). Las 111 órdenes, a mercado y ninguna tarde. Sin arreglos.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T41 | 12 | 25 % | −84.27 | 16 (4 con la posición ocupada) |
| T42 | 43 + 1 abierta | 30 % | −105.13 | 67 (23) |
| T43 | 24 + 1 abierta | 36 % | +4.25 | 56 (31) |
| T44 | 30 | 20 % | −223.10 | 37 (7) |

## Tanda 12: 5 minutos, del 05 al 12/10/2026; los últimos elementos de order flow

| | Estrategia | Gatillo | Salida |
|---|---|---|---|
| T45 | Mínimo/máximo delta chico y volumen alto | los dos («todos»), en 2 velas | stop 2 ATR, 2R |
| T46 | Imbalance reload, reversal o volume decline | cualquiera, con filtro de volumen de 1.5 | stop 2 ATR, 1.5R |
| T47 | Orderflows gap, slingshot o POC wave | cualquiera | stop en el swing, tope de 4 ATR, 2R |
| T48 | Δ/Vol extremo o rechazo | contexto: delta de la vela a favor, 10 % del volumen o más; zona: soportes y resistencias | stop en la zona, 2R |

**Referencia (desde las 05:00 UTC del 05/10):** T45 24 señales (25 con más historia, abajo), T46 351, T47 329 y T48 83.

**Reproducción, las cuatro armadas a la vez:** las señales del motor. T46 tuvo 33 velas con largo y corto a la vez, y T47 2: cada una cuenta una vez y no abre (tanda 4). Todas las órdenes, a mercado y ninguna tarde. Sin arreglos.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T45 | 16 | 38 % | −67.56 | 25 (9 con la posición ocupada) |
| T46 | 96 | 37 % | −670.81 | 351 (189 ocupada, 33 velas con largo y corto) |
| T47 | 67 | 31 % | −624.41 | 329 (258 ocupada, 2 velas con largo y corto) |
| T48 | 68 | 24 % | −1,575.30 | 83 (15 ocupada) |

**De la referencia, no de la app:** T45 vio una señal más que la referencia (06/10 02:20). «Volumen alto para su hora» compara con la misma hora de los 30 días anteriores, y en 5m la referencia de 8,000 velas no llega a 30 días; con 9,000, da esa señal. El corredor manda más velas.

**Para tener en cuenta:** en 1 minuto, el calentamiento de la cocina se corta en 8,000 velas (unos 5.5 días), así que «volumen alto para su hora» no tiene sus 30 días. No se probó en 1m.

## Tanda 13: ETH, 1 hora, julio y agosto de 2026; otra moneda

| | Estrategia | Lo que prueba |
|---|---|---|
| T49 | Completa: EMA 200 y CVD a favor; cerca de un FVG o un order block; toca o rechaza → al menos 2 de volumen alto, envolvente y ruptura con volumen → cruce de la EMA 20 | dos bloques de contexto, dos tipos de zona, tres pasos con modos distintos, stop en el swing con tope de 4 ATR y monto fijo de 300 USDT |
| T50 | Solo largos: EMA ordenadas; sale de un soporte a favor con impulso o ruptura de caja | — |
| T03 | La de la tanda 1 (B1, 4h), armada en ETH | una estrategia guardada en BTC, usada en otra moneda |
| T14 | La de la tanda 4 (order flow cerca de un order block, 1h), en ETH | lo mismo, con el almacén de trades de ETH |

**Referencia (desde las 05:00 UTC del 01/07):** T49 3 señales, T50 2, T03 8 y T14 130.

**Reproducción, las cuatro armadas a la vez en ETH:** T49, T50 y T03 dieron exactamente las del motor; la orden de T49 fue de 300 USDT. A T14 le faltaron 6 cortos del 19 al 21/08 (124 de 130): la referencia los da con 3,000 velas de historia y no con 1,700, como el corredor. Un order block bajista de hace más de 70 días seguía vigente (el punto 1 de la tanda 5). Todas las órdenes, a mercado y ninguna tarde.

| | Trades | Acierto | P&L | Señales |
|---|---|---|---|---|
| T49 | 1 | 0 % | −12.15 | 3 (2 con la posición ocupada) |
| T50 | 2 | 0 % | −21.25 | 2 |
| T03 (ETH) | 7 | 43 % | +14.70 | 8 (1) |
| T14 (ETH) | 24 + 1 abierta | 38 % | +10.81 | 124 (99) |

Las velas de ETH de la copia aislada se copiaron de la caché de App 1 (solo leyéndola): bajarlas de Bybit tardaba cerca de una hora.

## Resumen de las 50

**Lo que se probó:** 50 estrategias (T01 a T50) en 13 tandas, armadas de a 4 en la simulación manual de App 1, en 5m, 15m, 1h y 4h, en BTC y en ETH, de 2025-11 a 2026-10:
- **Capas:** contexto (también mirado en la señal), zonas de los cuatro tipos y relaciones «cerca», «toca» y «sale de», y de 1 a 4 pasos con «todos», «al menos N», «cualquiera», «después», «a la vez» y «en cualquier orden».
- **Elementos:** casi todos los del catálogo: patrones, cajas, impulso, FVG, Williams, SMC, VPA, Volumen de Respuesta, canal gaussiano, los 30 Elementos OF, delta, CVD, la tabla de la vela y las series del gráfico (VWAP y sus bandas, interés abierto, CVD, Swing).
- **Salidas:** los cuatro stops (con y sin tope), objetivo de 1R a 4R, por riesgo y por monto fijo, y «Automática» y «Solo avisa».

En cada tanda, lo que vio cada estrategia se comparó señal por señal con un solo pedido al motor sobre todo el periodo.

**Resultado:** con los arreglos, las 50 vieron las señales del motor. Las únicas diferencias que quedan vienen de cuánta historia lleva el pedido: las zonas muy viejas (punto 1 de abajo).

**Corregido en las pruebas** (en main):
1. La orden automática de una señal entraba limit o stop con el precio viejo de la pantalla; ahora entra a mercado con el de la hora del reloj (tanda 1).
2. El «Profit Factor» de Métricas y del dashboard era la razón de promedios; ahora es la ganancia total entre la pérdida total (tanda 1).
3. «Comparar», la barra de cuentas y la cantidad del Historial (tanda 1).
4. Tope en ATR del stop en el swing o en la zona, 5 de fábrica (tanda 2, decidido por ti).
5. Una señal vista tarde quedaba como una limit lejos del precio y la cuenta ocupada (tanda 3).
6. Las zonas de liquidaciones solo existían en las últimas 1,300 velas del pedido (tanda 3).
7. El reloj espera a que cada estrategia armada tenga lo calculado para la vela de ahora; antes su primera señal se veía tarde o se perdía (tanda 3), y una que no se adelanta veía cada señal una vela tarde (tanda 7).
8. Largo y corto en la misma vela no abren ninguno, como en el backtesting global (tanda 4).
9. Una estrategia que lee el gráfico avisa si su indicador está apagado y vuelve a pedir al encenderlo (tanda 4).
10. Retenida esperando un cálculo, la reproducción se veía en pausa pero seguía sola; ahora se ve reproduciendo y «Pausa» la detiene (tanda 7).

**Para decidir:**
1. **Las zonas viejas dependen de cuánta historia lleva el pedido.** La cocina conoce las zonas nacidas en las velas que recibe. Un FVG o un order block de hace meses que sigue vigente cuenta o no según dónde empieza el pedido. Pasó en la tanda 5 (T17, 6 señales de más) y en la 13 (T14 en ETH, 6 de menos). El backtesting global, que arma la fase entera, sí los conoce todos. Una salida: una memoria de zonas por moneda y marco que no dependa del pedido.
2. **El tamaño por riesgo no cuenta las comisiones.** Con stops cortos (5m, o detrás de la vela) una pérdida es de 2 a 2.6R y una ganancia de 2R queda en 0.6 a 1.1R (tanda 6). La semiautomática de la suite ya las cuenta desde el 02/12; la cocina, la simulación manual y el backtesting global no.
3. **En 1 minuto, el calentamiento de la cocina se corta en 8,000 velas (5.5 días)**, y «volumen alto para su hora» pide 30 días (tanda 12). No se probó en 1m.
4. **Una estrategia que lee marcas del gráfico (el Swing) detiene la reproducción en cada vela**, para no ver tarde sus señales (tanda 7). Es correcto, pero a 50000x esas estrategias van unas 5 veces más lento.
5. **La semiautomática de la suite atiende largo y corto de la misma vela por separado** (tanda 4); la cocina ahora no abre ninguno.

**Las estrategias** están en tu registro de App 1 como «T01 …» a «T50 …», para abrirlas y simularlas.

## Lo decidido tras las 50 (02/12)

El usuario respondió los cinco puntos «para decidir»:

1. **«Guardar las zonas por moneda y marco».** Hecho. Los soportes y resistencias, los FVG y los order blocks salen de la historia de la moneda (las velas del caché de App 1), armados por tramos fijos de 24,000 velas que terminan en bloques de 4,000. Todos los pedidos cuya última vela cae en el mismo bloque usan el mismo tramo, y lo recortan a sus velas.
   - **Sin futuro:** una zona cuenta desde que se conoce y termina en la vela que la rompe, así que armada con velas de más y recortada es la misma. La prueba compara un pedido de 700 velas, uno de 1,700 y la historia entera hasta la última vela: las tres dan las mismas zonas.
   - **Con los datos reales** (velas del caché de la copia aislada): T17 da 67 señales con 300 o con 2,000 velas de 4h hacia atrás, y T14 en ETH, 131 con 840 o con 3,000. Antes cambiaban con eso (59 contra 65, y 124 contra 130).
   - **Si la historia no llega a la última vela del pedido, o sus velas no son las mismas,** se arman con las velas del pedido, como antes. Es el caso de la suite en vivo. Las zonas de liquidaciones ya cubrían todo lo recorrido (tanda 3).
   - **Costo:** el primer pedido de cada marco lee el archivo de velas (unos 5 s); armar las zonas del tramo, de 0.5 a 1.2 s; los siguientes pedidos, 0.01 a 0.03 s.
2. **«Que todas incluyan las comisiones».** Hecho. El tamaño por riesgo cuenta la comisión de entrada (0.02 % maker en una limit, 0.055 % taker en las demás) y la de salida en el stop (taker). Así lo hacen el panel de trading de App 1 y de la suite, la orden de una señal de la cocina, las estrategias armadas, el backtesting global y el R de «Comparar». Lo que se ve («pierde», «gana») también las incluye.
3. **«Que sean 30».** Hecho. En 1m la cocina calienta con 44,640 velas (31 días) y el motor acepta 48,000 por pedido. En los demás marcos, lo mismo de antes.
4. **«Que sea más lenta, solo para esas que tienen el swing».** Ya era así: solo las estrategias que leen una marca del gráfico detienen el reloj en cada vela.
5. **La semiautomática con largo y corto en la misma vela:** el usuario pidió una sugerencia; se le propuso que no abra ninguno, como la cocina y el backtesting global, y dijo «Sí, que no abra». Hecho: el vigilante marca cada señal con `both` y la semiautomática la deja en «solo avisó». Pruebas: `kitchen_checks.py` (55) y `kitchen_auto_checks.py` (49).


## En el backtesting global: las 50 en la fase 1 (02 y 03/12)

**Pedido:** lo mismo en el backtesting global, solo para buscar fallos, sin que cuente en tus mediciones del azar ni en tu registro.

**Cómo se probó:**
- **Copia aislada:** el backend en 9330 y la página en 9331, con el registro, el tablero, los candados de fases y las estrategias en una carpeta aparte (`ORDERFLOW_OBSERVER` y `ORDERFLOW_STRATEGIES`). El caché de las fases y las T se copiaron de tu carpeta, solo leyendo. Nada cuenta en tu App 1, así que no hizo falta un interruptor en el código.
- **«Probar» en la fase 1:** cada T en su moneda y su marco, como lo corre ese botón (`rule_tester.run` con la regla de `kitchen_tester.clean_rule`).
- **Un oráculo propio** (`harness.py` en el scratchpad):
  - **las señales,** con el motor de la cocina por ventanas de 3,000 velas con el calentamiento de la simulación, como las vería la simulación manual. En las de 5m y en T43, T44 y T14, en 6 ventanas repartidas por la fase, porque leer el order flow ventana por ventana llevaba más de una hora por estrategia;
  - **los trades,** con un simulador aparte: a mercado en la apertura siguiente, stop y objetivo de `signal_plan` (con su tope de 5 ATR), taker de ida y vuelta, el tope de 0.3 R de comisión, una posición a la vez, y largo y corto en la misma vela no abren ninguno.
- **Además:** T03, T04 y T14 en ETH.

**Resultado:** las 50 dan los trades del oráculo. Lo que difiere se explica así:
- **Velas dudosas** (de 1 a 10 por estrategia): el stop y el objetivo caen en la misma vela. El probador las decide con los minutos; el oráculo, sin ellos, cuenta el stop.
- **Zonas y líneas que vienen de antes del calentamiento de la simulación:** T04, T06, T14 (BTC y ETH), T16, T17, T36, T39 y T40 dan en el global entre 1 y 411 señales más que el motor por ventanas. El global calienta con toda la fase y ve FVG y order blocks de hace meses, y una EMA 200 ya asentada. La simulación calienta con 300 velas en 4h, 840 en 1h y 3,360 en 15m. Con 40,000 velas de calentamiento, el motor da cada una de las que se miraron (todas, salvo las de T14: es un order block como en T06 y T39, y sus trades son los del simulador con las señales del global, pero su comprobación una por una no terminó). Solo cambia el trade que sigue a una de esas señales (la posición queda ocupada).
- **Una diferencia de precio:** en T39, un objetivo que la vela pasó al abrir. El probador lo da en el objetivo; el oráculo, en la apertura (0.003 R).

**Hallado y corregido:**
1. **Una estrategia guardada se abría en el marco del gráfico.** En «Armar», abrir T01 (de 4h) con el gráfico en 15m la contaba en 15m. «Probar» la habría corrido en 15m y, al guardarse, la estrategia habría quedado como de 15m. Ahora el gráfico pasa a su marco, también con una estrategia que llega de la otra ventana, y el botón lo dice: «Probar en la fase 1 · BTCUSDT · 4h» (`KitchenPanel.jsx`, `followTf`; `RuleTesterApp.jsx`, `global.setTimeframe`).
2. **El order flow propio de la fase empezaba en su primera vela.** Lo que la cocina lee aparte en el global (la tabla exacta de la vela, Máx Δ y Mín Δ, y los Elementos OF con valores propios) no tenía las velas de calentamiento. En las primeras velas de cada fase, «N veces lo típico» se medía con menos historia. En T24 (5m), al empezar la fase 2, el global daba una señal menos que la simulación a las 02:10 del 01/01/2024. Ahora se lee desde el calentamiento de la corrida (`kitchen_tester._detect_flow`). Sus archivos llevan `_w` y los de antes no se reusan. Prueba: `test_el_order_flow_propio_de_la_fase_se_lee_desde_las_velas_de_calentamiento`.

**Visto en pantalla** (copia aislada, 1366×768):
- abrir T01, T04, T07 y T28 en «Armar», cada una en su marco;
- «Probar» de T04 (84 señales y 68 trades, igual al oráculo) y de T28 (27,087 y 4,105);
- Resumen, Trades, el trade elegido con sus filas de la cocina debajo de las velas y el cuadro de la señal, Historial y el tablero;
- «Probar en todas» y «Todas» con T04 en las 7 de siempre;
- los avisos: T07 en LINK (sin almacén de trades) y una zona fija.

**Tiempos:** «Probar» tarda segundos con lo de la fase ya leído. La primera vez con la tabla exacta de la vela en 5m, unos 14 minutos (lee el delta exacto de la fase y lo guarda).

**Para decidir:**
1. **El calentamiento de la simulación manual es corto para la EMA 200 en 4h** (300 velas). En las primeras velas de cada pedido, la EMA no está asentada como en el global, y una estrategia que la lee puede ver alguna señal distinta. Las zonas ya no dependen de eso (salen de la historia de la moneda).
2. **El global no opera las señales cuya comisión pasa de 0.3 R** (el tope del probador); la simulación y la suite sí las operan. En 15m son muchas: T05, 326 de 659; T09, 320 de 584. «Armar» lo dice en sus ayudas.
