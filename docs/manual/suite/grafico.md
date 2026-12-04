---
id: suite.grafico
app: suite
pantalla: suite:chart
tipo: referencia
titulo: El gráfico en vivo
capitulo: 04 · Gráfico
orden: 1
actualizado: 2026-12-04
captura: suite-grafico.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/ChartView.jsx
  - 12.AltagraciaTradingSuite/web/src/botBook.js
  - 12.AltagraciaTradingSuite/web/src/TabsMenu.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/drawing/DrawingSidebar.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/positionLines.js
---

El gráfico de App 1 con velas de ahora: los mismos indicadores y dibujos, más tus posiciones del bot encima. Desde aquí se mira, se dibuja y se opera.

[marcas]
1. **Mercado:** Cripto (Bybit, en vivo) o Acciones (Alpaca, 17.5 minutos atrás).
2. **Moneda.** El **+** de al lado agrega una moneda de Bybit (escribe, por ejemplo, `LINKUSDT`).
3. **Marcos:** 1m, 5m, 15m, 1h, 4h, 1D, 1W y 1M. Cambiar de marco no recarga la página.
4. **Pestañas:** abre de la 2 a la 5 con otra moneda u otro módulo. En la suite no hay 2.º gráfico: se usa otra pestaña.
5. **Estilo y colores** del gráfico.
6. **Indicadores:** el número dice cuántos hay encendidos; en verde si hay alguno.
7. **Barra de dibujo:** las herramientas, Deshacer, Rehacer y Limpiar.
8. **Los puntos de estado:** «Order flow» y «Bot demo» (o «Bot sin respuesta»; « · pausa» si está en pausa).
9. **Panel de trading y Cocina.** El botón **)** de arriba lo oculta o lo muestra. Ver [El panel de trading](pagina:suite.trading).

## Cambiar de moneda y de marco

1. Elige **Cripto** o **Acciones** en el primer selector.
2. Elige la moneda en el segundo. Si no está, pulsa **+**, escribe el par de Bybit (`LINKUSDT`) y **Agregar**.
3. Pulsa el marco arriba. 1D, 1W y 1M se arman la primera vez que se abren: tardan unos segundos más.
4. La moneda, el marco y los indicadores quedan guardados en esa pestaña: al abrirla otra vez vuelve igual.

> [nota] Para ver dos monedas a la vez, abre otra pestaña con **Pestañas**. Cada una recuerda lo suyo.

## Encender indicadores

[marcas suite-grafico-indicadores.png]
1. **Para qué monedas:** «Los mismos en todas las monedas» o «Propios de cada moneda». Valen para los cinco marcos.
2. **La casilla** enciende o apaga cada indicador.
3. **El engranaje** («Configurar…») abre sus ajustes.
4. **«Restablecer orden y altura de paneles»** deja los paneles de abajo como de fábrica.

1. Pulsa **Indicadores**.
2. Marca la casilla del que quieras. Aparece en el gráfico o en un panel de abajo.
3. Con el engranaje cambias sus ajustes. Se guardan solos en este equipo.

> [cuidado] Los ajustes de los indicadores también los usa la Cocina al armar una estrategia desde el gráfico: si los cambias, la estrategia que armes después usa los nuevos.

## Dibujar

- **Herramientas:** Cursor, Línea Tendencia, Línea Horizontal, Línea Vertical, Rectángulo, Fibonacci, Texto, TP/SL Long y TP/SL Short.
- **Borrar uno:** selecciónalo con el Cursor y pulsa **Supr**. **Esc** cancela el que estás dibujando.
- **Limpiar:** borra todos los dibujos de la moneda, con una pregunta antes: «¿Seguro que quieres borrar todos los dibujos de…? Se borran en todos los marcos y en la otra pestaña.»
- **Se guardan por moneda** en el servidor de la suite: los ves en todos los marcos y en las otras pestañas con esa moneda.
- **La rueda del mouse** sobre el gráfico mide.

> [nota] Las letras de las herramientas (P, S, T…) solo aparecen en el título del botón: en la suite no funcionan como atajo. Elige la herramienta con un clic.

## VP fijo

Sobre el gráfico, arriba a la derecha, queda solo el botón **VP fijo** (04/12/2026; la pantalla completa salió: se ve mejor en el modo normal). Los ajustes de los indicadores (VWAP, S&R, Rechazos…) se abren con su engranaje en **Indicadores**.

**Un perfil de volumen entre dos puntos, sin dibujar un rectángulo:**
1. Pulsa **VP fijo** y luego **Marcar dos puntos**.
2. Haz clic donde empieza el rango y otro donde termina. Arriba se lee qué clic falta; tras el primero queda una línea punteada.
3. El perfil aparece entre esas dos velas, con su POC y su área de valor. **Esc** cancela.

En **VP fijo** sigue la lista de perfiles (activar, configurar o borrar cada uno), y **+ Nuevo Rango** con fechas o con un rectángulo.

## Tus posiciones sobre el gráfico

Si el bot tiene una posición u orden en esta moneda, se dibuja sola:

- **La entrada** con su tamaño y su P&L, y dos botones: **⇕** y **×**.
- **El SL y el TP** con lo que perderías o ganarías si el precio llega ahí. **«Liq.»** marca el precio de liquidación.
- **Una Limit sin llenar** con su **×**.

### Mover el stop o el objetivo

1. Arrastra la etiqueta **SL** o **TP** al precio nuevo.
2. Se pide confirmación: «¿Mover el stop loss del LONG BTCUSDT a 51,600?» y «Si el precio llega ahí, la posición se cierra con ≈ −12.40 USD (sin comisiones).»
3. Acepta. Mientras viaja dice «moviendo…»; al llegar, «SL de BTCUSDT en 51,600».

> [cuidado] Si sueltas el stop del lado equivocado del precio no se pregunta nada: sale «El stop de un long va por debajo del precio actual» (o su versión para short y para el objetivo) y la línea vuelve a su lugar.

### Cerrar o cancelar

- **Cerrar la posición:** la **×** de la entrada. Pregunta «¿Cerrar a mercado el LONG de 0.016 BTCUSDT…?» con el P&L de ahora, sin comisiones. Cierra a mercado.
- **Cancelar una Limit:** la **×** de su línea. Pregunta «¿Cancelar la orden Limit de compra…?». Lo que habías marcado para el análisis vuelve a la lista.
- **Quitar el TP:** se puede; el stop no se quita nunca, solo se mueve.

> [dinero] Con la cuenta REAL activa, la pregunta lo dice («(cuenta REAL)») y lo que hagas toca tu dinero.

## Los avisos del gráfico

- **Abajo a la derecha, un aviso en verde** (5 s) dice lo que se hizo; **en rojo** (12 s) dice por qué no se pudo, con el texto del bot. Un clic lo cierra.
- **«Servidor sin respuesta»:** la página no llega al servidor de la suite (se pregunta cada 30 s). No se puede operar. Ver [El bot no responde](diagnostico:suite.bot-no-responde).
- **«Bot sin respuesta»** en los puntos de estado: el servidor está, pero el bot (puerto 5000) no.

## Errores comunes

- **Buscar el 2.º gráfico:** en la suite es otra pestaña (**Pestañas › 2 a 5**).
- **Esperar que la tecla P dibuje la caja:** no funciona; usa el botón.
- **Arrastrar el SL en una posición de la cuenta equivocada:** la pregunta dice la cuenta; léela antes de aceptar.

## Cómo funciona por dentro

- La moneda, el marco y los indicadores se guardan en el equipo, por pestaña (`suite_chart_<n>`). Los dibujos, en el servidor (`/api/drawings/<moneda>`).
- Las líneas de la posición se dibujan sobre el gráfico con el libro del bot, que la página lee cada 2 s.
- Mover, cerrar y cancelar pasan por el servidor de la suite, que exige una palabra de confirmación en cada pedido (`MOVER_STOP`, `CERRAR_POSICION`, `CANCELAR_ORDEN`) y se lo manda al bot.

[ficha]
- Otra moneda a la vez: Pestañas › 2 a 5.
- SL y TP: arrastrar la etiqueta y confirmar.
- × en la entrada: cierra a mercado. × en una Limit: la cancela.
- El stop se mueve, nunca se quita.
- Las letras de dibujo no son atajos en la suite.
