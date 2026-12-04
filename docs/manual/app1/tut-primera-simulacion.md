---
id: app1.tut-primera-simulacion
app: app1
pantalla: app1:inicio
tipo: tutorial
titulo: Tu primera simulación manual, con una orden por riesgo
capitulo: 12 · Tutoriales
orden: 1
duracion: 15 minutos
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TradingControls.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/orderPlan.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/OrderManager.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/drawing/shapes/TPSLBox.js
---

De la pantalla de inicio a un trade cerrado en el historial. Al terminar habrás reproducido el mercado, preparado una orden con la caja TP/SL, elegido cuánto pierdes si toca el stop y leído cómo cerró. Todo es simulado: nada va a Bybit.

> [nota] Antes: App 1 abierta en `http://localhost:9001` (ver [App 1 en una página](pagina:app1.inicio)). Cada simulación nueva empieza con 10,000 USDT.

## Paso 1 · Inicia la reproducción

[marcas app1-iniciar.png]
1. **Símbolo:** escribe `BTCUSDT`.
2. **Fecha de Inicio:** el día en que empieza.
4. **«Inicializar Backtesting».**

En el menú de inicio pulsa **Simulación manual**, escribe el símbolo, elige una fecha (o marca «Fecha al azar y oculta» si no quieres saber la época) y pulsa **«Inicializar Backtesting»**.

**Deberías ver:** el botón dice «Cargando datos...» y, al terminar, el gráfico en 15m y en pausa.

**Si no lo ves:** un aviso rojo dice qué falta (fecha muy antigua, muy reciente o pocas velas); están todos en [Iniciar una simulación](pagina:app1.iniciar). Si se queda cargando, ver [Algo nuevo no aparece o la página se queda «Cargando…»](diagnostico:app1.backend-viejo).

**Por qué importa:** la primera vez de una moneda baja 5 marcos y tarda 1 o 2 minutos; las siguientes abren en segundos.

## Paso 2 · Avanza hasta un punto que te guste

[marcas app1-encabezado.png]
2. **Reproducir y pausar** (Alt+C).
3. **Una vela más:** avanza hasta el cierre de la vela y queda en pausa.
4. **Velocidad,** de 0.5x a 50000x.
5. **Marcos:** 1m, 5m, 15m, 1h y 4h.

Reproduce a 60x o más, mira el 1h y el 15m, y **pausa** cuando veas un lugar donde entrarías. Para afinar, usa **Una vela más**.

**Deberías ver:** la hora simulada y el precio cambian arriba a la izquierda; la vela en curso se forma por tramos.

**Si no lo ves:** si el gráfico no se mueve, pulsa reproducir otra vez o sube la velocidad. Ver [El encabezado](pagina:app1.encabezado).

**Por qué importa:** la orden se piensa en pausa. Con el reloj corriendo, el precio se aleja mientras escribes.

## Paso 3 · Dibuja la caja TP/SL

[marcas app1-dibujo.png]
1. **Cursor:** para dejar de dibujar.
5. **TP/SL Long:** caja de compra (objetivo arriba, stop abajo).
6. **TP/SL Short:** caja de venta.

Elige **TP/SL Long** o **TP/SL Short** y haz **un clic** en el gráfico, a la altura del precio actual. Arrastra la línea roja hasta donde pondrías el stop (detrás de lo que invalida tu idea) y la verde hasta el objetivo. Después pulsa **Cursor**.

**Deberías ver:** la caja con su objetivo a 2 veces el riesgo al crearla; al moverla, la proporción cambia.

**Si no lo ves:** si la caja sale al revés (objetivo del lado del stop), bórrala con Supr y usa la del otro lado. Ver [La barra de dibujo y la caja TP/SL](pagina:app1.dibujo).

**Por qué importa:** el stop se elige por el gráfico, no por el tamaño. El tamaño se calcula después, a partir de él.

## Paso 4 · Muestra el panel y deja que use la caja

[marcas app1-caja-tpsl.png]
1. **La caja en el gráfico.**
2. **«Caja TP/SL del gráfico»** con su casilla «Usarla».
3. **Lado:** lo decide la caja.

Pulsa **T** (o el botón flotante 📊) para mostrar el panel de trading.

**Deberías ver:** «Caja TP/SL del gráfico» con «Usarla» marcada y la línea «LONG · Entrada … · SL … · TP …» (o SHORT).

**Si no lo ves:** el panel toma la última caja que no es de una orden; si ya la usaste, dibuja otra. Ver [El panel de trading](pagina:app1.trading).

**Por qué importa:** con la caja en uso, entrada, stop y objetivo pasan solos al panel: no hay que copiar precios.

## Paso 5 · Elige el tamaño por riesgo

[marcas app1-trading.png]
2. **Tipo de Orden:** deja **Automática**.
4. **Tamaño de la orden:** pulsa **Por riesgo**.

Pulsa **Por riesgo** y escribe cuántos USDT aceptas perder si toca el stop (de fábrica, 10; por ejemplo 100, el 1 % de los 10,000 de inicio).

**Deberías ver:** debajo, «Inversión $… · Pierde $… · Gana $… · R/R 1:…», y arriba «Se ejecutará como MARKET» si la entrada está a 0.1 % del precio o menos.

**Si no lo ves:** «Por riesgo necesita un Stop Loss»: la caja no está en uso o no tiene stop. Si dice LIMIT o STOP, el precio se alejó de la caja: muévela al precio o espera a que llegue.

**Por qué importa:** «Pierde $» ya trae la comisión de entrada y la de salida, así que es lo que pierdes de verdad. Con un stop muy cerca, la **Inversión** se dispara: léela antes de enviar.

## Paso 6 · Envía la orden

[marcas app1-trading-abajo.png]
3. **Notas (Opcional):** por qué entras.
5. **El botón de enviar.**

Escribe en una línea por qué entras y pulsa **«🟢 COMPRAR (LONG)»** o **«🔴 VENDER (SHORT)»**.

**Deberías ver:** «✅ Orden Creada Exitosamente» y la caja movida a la entrada real. Una Limit o Stop queda en **Órdenes Pendientes** hasta llenarse.

**Si no lo ves:** «Precio actual no disponible. Por favor inicia la reproducción primero.»: reproduce o avanza una vela. Los demás avisos están en [El panel de trading](pagina:app1.trading).

**Por qué importa:** el cuadro de confirmación calcula «Risk/Reward» y «Riesgo Total» **sin comisiones**; el que vale es la línea del panel. La nota viaja con la orden al historial y al Observador.

## Paso 7 · Deja correr y lee cómo cerró

[marcas app1-historial.png]
2. **Historial:** la tabla de trades cerrados.
5. **«Historial de Trades (N)».**

Reproduce sin tocar nada hasta que el precio toque el stop o el objetivo. Abre **📋 Historial** en el panel.

**Deberías ver:** una fila con su P&L y cómo cerró: 🎯 objetivo o 🛑 stop. Con 📍 el gráfico vuelve a ese trade.

**Si no lo ves:** si sigue abierta, está en **Métricas › Órdenes Abiertas**. Ver [Historial, métricas y cuentas](pagina:app1.historial).

**Por qué importa:** el stop y el objetivo cierran al **tocar** su precio; si los dos caen en la misma vela, cuenta el stop. Un trade no dice nada: junta 30 o más antes de sacar conclusiones, y recuerda que nada de esto está validado contra el azar.

[ficha]
- Pausa, dibuja la caja, luego el tamaño.
- Por riesgo: «Pierde $» ya trae comisiones.
- Revisa «Se ejecutará como …» y la Inversión.
- Stop y objetivo en la misma vela: cuenta el stop.
