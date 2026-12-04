---
id: suite.ladder-cinta
app: suite
pantalla: suite:mapa
tipo: referencia
titulo: El ladder y la cinta de operaciones grandes
capitulo: 11 · Mapa de liquidez
orden: 2
actualizado: 2026-12-04
captura: suite-mapa-ladder.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/LadderPanel.jsx
  - 12.AltagraciaTradingSuite/web/src/ladderPlan.js
  - 12.AltagraciaTradingSuite/web/src/ladderLogic.js
  - 12.AltagraciaTradingSuite/web/src/TapePanel.jsx
---

A la derecha del mapa de liquidez: el **ladder** (el libro de ahora, precio por precio) y la **cinta** con las órdenes a mercado más grandes. Desde el ladder se prepara una orden con un clic; enviarla sigue pidiendo la confirmación del panel de trading.

[marcas]
1. **Step:** cuánto precio junta cada fila, en ticks. Cada moneda recuerda el suyo; «automático» es ~0.01 % del precio.
2. **Negoc.:** la ventana de lo negociado (1, 5, 15 o 30 min; 5 de fábrica).
3. **Centrar:** vuelve a seguir al precio. La rueda del mouse mueve el ladder y deja de seguirlo.
4. **Clic pone:** Entrada, Stop u Objetivo (✓ cuando ya está), y Limpiar.

Debajo, **las filas**, de izquierda a derecha: lo agregado o retirado en compra en los últimos 5 s (Δ), la compra en espera, el precio, la venta en espera, lo agregado o retirado en venta, y lo negociado en la ventana (compra y venta agresivas).
**El pie** dice el step, lo que hay a la vista y su desequilibrio (o la fila bajo el mouse), y el aviso del último clic.

## Preparar una orden desde el ladder

1. Con **Entrada** elegido (4), haz clic en la columna de **Compra** (una compra) o de **Venta** (una venta) a ese precio.
2. El panel de trading recibe una **Limit** a ese precio: «Al panel: Limit compra a … · ahora elige el stop».
3. El botón pasa solo a **Stop**: clic en el precio del stop. Luego a **Objetivo**.
4. Con los tres, el ladder dibuja la **caja TP/SL** de la moneda: «Caja TP/SL dibujada · … · confírmala en el panel».
5. En el gráfico principal, el panel la toma; revisa y confirma como siempre. Ver [El panel de trading](pagina:suite.trading).

> [dinero] El ladder no envía nada solo. La orden sale al confirmarla en el panel de trading, a la cuenta activa del bot: con REAL, con tu dinero.

Los avisos de un clic mal puesto:

- «Ese precio está entre la mejor compra y la mejor venta: elige Compra o Venta»
- «Primero la entrada»
- «El stop de una compra va debajo de la entrada» / «El stop de una venta va encima de la entrada»
- «El objetivo de una compra va encima de la entrada» / «El objetivo de una venta va debajo de la entrada»

**Limpiar** borra la entrada, el stop y el objetivo elegidos aquí; la caja ya dibujada queda.

## Lo que marca el ladder

- **Tus posiciones** de esa moneda: entrada, SL, TP y liquidación.
- **Tus órdenes Limit**, con su **cola estimada**: lo que tienes delante, en un rango (lo retirado no se sabe si estaba delante o detrás).
- **Tu plan** del ladder (entrada, stop y objetivo elegidos).

## La cinta de operaciones grandes

[marcas suite-mapa-cinta.png]
1. **Tamaño mínimo:** Auto (el 1 % más grande de los últimos 30 minutos) o ≥ 50k a ≥ 1M USD.
2. **⚙:** el estilo de las líneas de la cinta en el gráfico (grosor, trazo, opacidad, texto).
3. **Los últimos 30 s:** lo comprado y vendido a mercado, de todos los tamaños.

También:

- **Una orden:** ▲ verde compra agresiva, ▼ rojo venta agresiva; en negrita las de 3 veces el mínimo o más.

- Los trades del mismo instante y lado son **una orden**. Si cruzó varios precios dice el rango («65,586.5→65,576.2»): un barrido.
- Resaltada si tocó el precio de una Limit tuya.
- Sin ninguna: «Ninguna orden de ese tamaño en 30 minutos».

## Llevar una orden de la cinta al gráfico

1. Haz clic en la orden. Aparece una línea **punteada** (provisional) en el gráfico, a su precio promedio.
2. **Dejar en firme:** queda como referencia hasta que la borres. **Borrar** la quita.
3. **En firme (N)** lista todas las de esa moneda, aunque su orden ya salió de la cinta.

Es un dibujo de la moneda: se ve en el mapa, el gráfico principal y la Watchlist. En el gráfico principal, una línea en firme también se puede elegir para el análisis del trade.

> [nota] Una provisional por moneda: otro clic la reemplaza.

## Errores comunes

- **«Ladder: cargando el libro…»** que no termina: la suite no está grabando el libro de esa moneda (Activos › Libro), o la grabación está apagada en este servidor.
- **El clic no hace nada:** fue en el pie del ladder o fuera de las filas.
- **La caja no apareció en el gráfico:** «No se pudo dibujar la caja: …» dice por qué.

## Cómo funciona por dentro

- El ladder sale del libro que la suite ya tiene en memoria (`/api/book/ladder`): no abre otra conexión a Bybit. Se lee cada 250 ms a la vista y cada 2 s oculto.
- La cinta sale de los trades que ya recibe la suite (`/api/book/tape`), cada 1 s (4 s oculta). Las líneas en firme guardan 30 minutos de órdenes.
- La cola de tus Limit se guarda por orden (`suite_ladder_queue`) y sobrevive a recargar.
- Con acciones, la cinta es la del núcleo en diferido: una orden son los trades del mismo lado a 1 ms o menos, y dice sus bolsas (D: fuera de bolsa), ISO, subasta o lote impar.

[ficha]
- Entrada → Stop → Objetivo: tres clics, y la caja TP/SL sale sola.
- Nada se envía sin la confirmación del panel.
- Cinta: Auto = el 1 % más grande de 30 min.
- Clic en una orden de la cinta: línea provisional; «Dejar en firme».
- Tus Limit llevan su cola estimada.
