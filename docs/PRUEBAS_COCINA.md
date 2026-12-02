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
