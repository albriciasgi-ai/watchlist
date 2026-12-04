---
id: app1.dibujo
app: app1
pantalla: app1:manual/dibujo
tipo: referencia
titulo: La barra de dibujo y la caja TP/SL
capitulo: 03 · Órdenes y dibujo
orden: 1
actualizado: 2026-12-04
captura: app1-dibujo.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/drawing/DrawingSidebar.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/drawing/DrawingToolManager.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/drawing/shapes/TPSLBox.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/orderPlan.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/MiniChart.jsx
---

La barra de la izquierda dibuja sobre el gráfico. La caja TP/SL es la forma más rápida de preparar una orden: su entrada, su stop y su objetivo pasan solos al panel de trading.

[marcas]
1. **Cursor:** elegir, mover y borrar dibujos. Un clic sobre un nivel de un indicador abre «Incluir en el análisis».
2. **Línea Tendencia,** entre dos puntos.
3. **Rectángulo:** una zona. También puede ser la zona de una estrategia de la cocina.
4. **Fibonacci:** de un extremo al otro del movimiento.
5. **TP/SL Long:** caja de compra, objetivo arriba y stop abajo.
6. **TP/SL Short:** caja de venta, objetivo abajo y stop arriba.
7. **Deshacer, Rehacer y Limpiar.** Limpiar pregunta antes.
8. **Contraer y ocultar la barra** (tecla D).

> [nota] Cada marco (1m, 5m, 15m, 1h, 4h) tiene sus propios dibujos. Lo dibujado en 15m no aparece en 1h.

## Dibujar la caja TP/SL

1. Pulsa **TP/SL Long** para comprar o **TP/SL Short** para vender.
2. Haz **un clic** en el gráfico, en el precio de entrada. Sale una caja de 45 píxeles de riesgo, 130 de ancho y objetivo a 2 veces el riesgo.
3. Ajusta: arrastra la **línea roja** (stop) o la **verde** (objetivo). Arrastra la del medio para mover la entrada, y los bordes para el ancho.
4. La herramienta sigue activa: cada clic hace otra caja. Pulsa **Cursor** para dejar de dibujar.
5. Muestra el panel de trading (T). Aparece **«Caja TP/SL del gráfico»** con la casilla **«Usarla»** marcada y una línea: «LONG · Entrada … · SL … · TP …».
6. Elige el tamaño y pulsa el botón de comprar o vender. Ver [El panel de trading](pagina:app1.trading).

[marcas app1-caja-tpsl.png]
1. **La caja en el gráfico:** el número va en su entrada.
2. **«Caja TP/SL del gráfico»** y su casilla «Usarla». La línea de abajo dice lado, entrada, stop y objetivo.
3. **Lado:** con la caja en uso lo decide la caja; los botones LONG y SHORT quedan apagados.
4. **El botón de enviar:** «🟢 COMPRAR (LONG)» o «🔴 VENDER (SHORT)».

> [nota] El panel toma la **última caja dibujada que no es de una orden**. Una orden cancelada deja libre su caja otra vez.

## La caja de una orden

- Al abrirse la orden, la caja se mueve a la **entrada real** (el precio de llenado).
- Si mueves la caja de una orden pendiente o abierta, vuelve sola a los precios de la orden: **moverla no cambia la orden**. Para cambiar una pendiente, cancélala y dibuja otra.
- Al cerrarse, la caja termina en la salida.
- Una orden **Market** con stop y objetivo puestos a mano (sin caja) dibuja su caja sola, de 5 velas de ancho.

## Otras herramientas

- **Línea Horizontal** y **Línea Vertical:** un clic.
- **Texto:** un clic y escribe. «Ctrl+Enter guarda, Esc cancela».
- **Medir:** con la **rueda del mouse pulsada** (clic del medio) mide entre dos puntos: diferencia de precio y en %, tiempo y número de velas. Esc cancela la medida.
- **Borrar un dibujo:** elígelo con el Cursor y pulsa **Supr**.
- **Limpiar:** pregunta «¿Seguro que quieres borrar todos los dibujos del timeframe 15m?» (con el marco a la vista) y borra solo los de ese marco.
- **Zoom vertical:** Ctrl + rueda sobre el gráfico.

## Errores comunes

- **Las letras de los avisos no son atajos:** cada botón dice una letra entre paréntesis («TP/SL Long (P)», «Fibonacci (F)»…), pero en App 1 esas letras no eligen la herramienta. Algunas hacen otra cosa: **T** muestra u oculta el panel de trading, **F** pone el gráfico a pantalla completa y **D** contrae la barra.
- **Deshacer con Ctrl+Z:** no funciona con el teclado; usa el botón Deshacer.
- **Caja al revés:** una TP/SL Long con el objetivo debajo de la entrada se lee como venta. Bórrala y usa la herramienta del lado que quieres.
- **La caja no sale en el panel:** ya la usa una orden. Dibuja otra.

## Cómo funciona por dentro

- La caja nueva la calcula `defaultBoxSize()` en `TPSLBox.js`: 45 px de riesgo, 130 px de ancho, riesgo/beneficio 2 (`DEFAULT_REWARD_RATIO`), sin salirse del gráfico.
- `latestFreeBox()` en `orderPlan.js` da al panel la última caja libre; su lado sale de dónde está el objetivo: debajo de la entrada es short.
- `boxesFollowOrders()` devuelve a sus precios la caja de una orden viva cada vez que cambian los dibujos.
- Los precios de la caja llevan 2 decimales desde 10; por debajo, los que dan unas 5 cifras (`boxPriceDigits()`). Con fecha oculta muestra el índice.
- Las imágenes de las órdenes incluyen las cajas. Los dibujos de las últimas 100 velas viajan con la orden al Observador (líneas, rectángulos y Fibonacci; la caja, la medida y el texto no).

[ficha]
- TP/SL Long o Short → un clic en la entrada → ajustar stop y objetivo.
- El panel usa la última caja libre («Usarla»).
- Mover la caja de una orden no cambia la orden.
- Las letras de los botones no son atajos en App 1.
