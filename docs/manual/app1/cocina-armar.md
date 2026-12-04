---
id: app1.cocina-armar
app: app1
pantalla: app1:manual/cocina
tipo: referencia
titulo: Una estrategia de la cocina en la simulación
capitulo: 08 · La cocina
orden: 2
actualizado: 2026-12-04
captura: app1-cocina-salida.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/KitchenPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/ArmControls.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenRunner.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/kitchenDoc.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
---

Cuando cierra una vela con señal, la cocina puede avisar, dibujar la caja TP/SL y abrir la orden en la simulación. Hay dos maneras: desde la pestaña abierta, o **armada**, que sigue sola aunque cierres la pestaña.

[marcas]

También:

- **Capa 4 · Salida:** el stop, el objetivo y el tamaño de cada señal.
- **Stop:** «a una distancia de la entrada», «detrás de la vela de la señal», «en el borde lejano de la zona» o «en el swing anterior (mínimo o máximo)».
- **Objetivo a** N «R (veces el riesgo)».
- **Tamaño:** «por riesgo» (USDT que se pierden si toca el stop) o «monto fijo» (USDT de posición).
- **Cuando cierra una vela con señal:** «Avisar y armar la caja TP/SL» y «Pausar la reproducción».
- **La orden:** «Preguntar» o «Automática».

> [nota] Es una simulación: ninguna orden de la cocina de App 1 va a Bybit.

## La salida, de fábrica

| Ajuste | De fábrica | Rango |
|---|---|---|
| Stop | a **1.5 ATR** de la entrada | 0.2 a 10 ATR |
| Aire detrás de la vela, la zona o el swing | **0.1 ATR** | 0 a 2 |
| Tope del stop en la zona o el swing («A lo sumo a») | **5 ATR** (0 = sin tope) | 0 a 50 |
| Objetivo | **2R** | 0.2 a 20 |
| Tamaño | **por riesgo, 10 USDT** | desde 0.01 |

Si el stop elegido no se puede usar, vuelve al de ATR y el aviso lo dice:

- «La señal no tiene una zona cerca: el stop va en ATR.»
- «La señal no tiene un swing anterior de ese lado: el stop va en ATR.»
- «El borde de la zona no queda detrás de la entrada: el stop va en ATR.»
- «El borde de la zona quedaba a más de N ATR de la entrada: el stop va en ATR.»
- «El stop quedaba a menos de 0.25 ATR de la entrada: se llevó hasta ahí.»

Cambiar la salida no vuelve a calcular dónde se cumple la estrategia, pero sí es parte de ella: guardarla con otra salida es otra versión.

## Usarla con la pestaña abierta

1. En **Capa 4 · Salida**, deja marcado **Avisar y armar la caja TP/SL** (de fábrica, encendido, con **Pausar la reproducción** y **Preguntar**).
2. Reproduce. La cocina cuenta desde la próxima vela que cierre: lo que ya pasó no avisa.
3. Con **Preguntar**, al cerrar la vela sale «Señal de largo/corto en la vela del …» con entrada, stop, objetivo y tamaño, y la caja en el gráfico: «La caja TP/SL está en el gráfico: puedes moverla antes de abrir. Vale 3 velas; entra al precio del momento.»
4. **Abrir la orden** muestra la confirmación de siempre. **Descartar** quita la caja.
5. Con **Automática**, la orden se abre sola al precio del momento.

La orden queda en el historial y en el Observador, con la nota «Cocina: «nombre» vN · señal de … · automática» o «confirmada a mano».

> [cuidado] Sin armarla, la cocina avisa y abre órdenes **solo con la pestaña Cocina abierta**. Al cambiar de pestaña, deja de atender.

## Armarla en la simulación

1. **La versión** que se arma («Versión que se arma»).
2. **El modo:** «Automática» o «Solo avisa».
3. **Armar en esta simulación.** Hasta **4** estrategias armadas a la vez.
4. **La estrategia guardada:** los controles van bajo cada una, en **Estrategias guardadas**.

Ya armada, en su lugar dice «Armada en esta simulación · versión N · marco · modo», con **Desarmar** y lo último que hizo. Desarmar deja su cuenta y sus trades.

1. Guarda la estrategia (las armadas son versiones guardadas).
2. En **Estrategias guardadas**, bajo la estrategia, elige versión y modo.
3. **Armar en esta simulación.** Dice: «Su cuenta: «…». Cuenta desde la vela que cerró al armarla, con la pestaña Cocina abierta o cerrada.»
4. Reproduce. Cada armada trabaja en el marco en que se guardó y abre en **su propia cuenta**. Ver [Cuentas, foco y «Comparar»](pagina:app1.cocina-cuentas).

Lo que anota cada armada, en su lista:

- «señal de largo: abrió el trade #N»;
- «señal de corto: ya tenía una posición en su cuenta, solo avisó»;
- «señal de largo que llegó tarde: solo avisó»;
- «señal de corto (solo avisa)»;
- «señales de largo y de corto en la misma vela: no abrió, como en el backtesting global».

> [nota] «Preguntar» no existe para una armada: no tiene pantalla donde proponer. Si la estrategia abierta en la pestaña está armada, la pestaña solo pinta: «Esta pestaña solo pinta; lo que cambies aquí no le llega hasta que la vuelvas a armar.»

## Lo que no abre

- **Ya hay una posición o una orden esperando en su cuenta:** una a la vez por cuenta. «Esta estrategia ya tiene una posición abierta o una orden esperando en su cuenta: va una a la vez, así que esta señal solo avisa.»
- **Largo y corto en la misma vela:** «Esa vela dio señal de largo y de corto a la vez: no se abre ninguna, como en el backtesting global.»
- **Llegó tarde** (más de 3 velas después): «Pasaron N velas desde esa vela (la reproducción iba más rápido que el cálculo): ya no se propone la orden.»
- **Propuesta sin abrir:** «La propuesta venció sin abrirse: pasaron más de 3 velas. Su caja se quitó del gráfico.»
- **Un indicador que lee, apagado:** la armada dice «⚠ Lee lo que calcula el gráfico: enciende … en Indicadores, en el marco …».

Si una señal no abrió, sigue [Una señal de la cocina no abrió la orden](diagnostico:app1.orden-no-abre). Si un bloque no cuenta, [La cocina dice «enciende …»](diagnostico:app1.cocina-enciende).

## Errores comunes

- **Armar y esperar señales viejas:** cuenta desde la vela que cerró al armarla.
- **Cambiar la estrategia en la pestaña y esperar que la armada cambie:** hay que guardarla y armarla otra vez.
- **Cambiar de moneda:** desarma todas.
- **Mover la caja lejos del precio:** la orden ya no entra a mercado; espera su precio, como en el panel de trading en «Automática».

## Cómo funciona por dentro

- Cada armada tiene un **corredor** (`kitchenRunner.js`): la cocina sin pantalla, con las velas y los indicadores de su marco, un pedido a la vez.
- **El reloj se detiene** justo en el cierre de la vela de la próxima señal (la más cercana entre la pestaña y los corredores). Sin la pestaña abierta, la reproducción sigue sola.
- La orden usa el precio de la hora del reloj; junto al precio entra a mercado.
- Las preferencias del aviso (`kitchen_run_v1`) son del navegador, no de la estrategia.
- La sesión guarda lo armado (versión, marco, modo y documento) y al cargarla lo vuelve a armar, contando desde la vela de ese momento.

[ficha]
- Salida de fábrica: stop a 1.5 ATR, objetivo 2R, 10 USDT de riesgo.
- Stop nunca a menos de 0.25 ATR; una señal vale 3 velas.
- Sin armar: solo con la pestaña Cocina abierta.
- Armadas: hasta 4, cada una en su cuenta, una posición a la vez.
- Largo y corto en la misma vela: no abre.
