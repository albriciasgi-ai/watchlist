---
id: app1.niveles
app: app1
pantalla: app1:manual/niveles
tipo: referencia
titulo: Niveles con papel y marcas para el análisis
capitulo: 07 · Observador y journal
orden: 2
actualizado: 2026-12-04
captura: app1-niveles.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/AnalysisLevels.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/analysisLevels.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/MiniChart.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/ObserverReading.jsx
---

Antes de mandar una orden, señala en el gráfico los niveles que te hicieron entrar y di qué papel juegan. Viajan con esa orden al Observador, a sus imágenes y al informe, para revisar después qué niveles funcionan.

[marcas]
1. **«Niveles y marcas en análisis»:** la lista de lo elegido para la próxima orden, en el panel de trading.
2. **La ayuda de la lista vacía:** qué se puede elegir con un clic en el gráfico.
3. **El botón de enviar:** al pulsarlo, lo elegido pasa a la orden y la lista queda vacía.

## Elegir un nivel

1. Enciende el indicador que dibuja el nivel (Volume Profile, S&R, FVG, Order Flow, VWAP…).
2. Con el **Cursor**, haz **un clic** (sin arrastrar) sobre la línea, la zona o la marca.
3. Sale el menú **«Incluir en el análisis»** con lo que hay bajo el clic. Marca su casilla.
4. Elige su **papel** en «Elige su papel»: **Soporte, Resistencia, Entrada, Objetivo** o **Solo dato**. Una marca (un rombo, una flecha) queda como **Solo marca**.
5. Si quieres, escribe en **«¿Por qué es importante?»**.
6. En el gráfico queda un círculo pequeño con su número; la lista del panel lleva el mismo número. Al pasar el mouse sale su nombre.

> [nota] Un nivel arriba del precio entra como Resistencia y uno abajo como Soporte; cámbialo si no es así. «Solo dato» es para lo que miraste sin usarlo (un VWAP, un POC lejano): sigue contando como referencia.

## Qué se puede elegir

- **Perfiles:** POC, VAH y VAL del Volume Profile, de los rangos fijos y de VP Periodic.
- **Soportes y resistencias** de S&R y S&R v2.
- **FVG:** borde alto, 50 % y borde bajo de cada gap a la vista.
- **Footprint:** el POC de cada vela, sus stacked y, con cifras, sus desequilibrios.
- **Marcas:** rombos y flechas de Volumen de Respuesta, señales de Swing, entradas de Double Top/Bottom, rechazos, delta contrario, la línea y las bandas del VWAP, y la columna de una vela en los paneles.
- **Liquidaciones:** la franja de una vela fijada.
- **En el 2.º gráfico también:** lo elegido ahí llega a esta lista.

## Manejar la lista

- **Cambiar el papel:** su menú en la lista del panel («Papel en el trade»).
- **Quitar uno:** su ×. **«Quitar todos»** (con dos o más) quita lo que se ve.
- **Vale para una sola orden:** al enviarla, lo elegido pasa a ella y la lista queda vacía para la siguiente.
- **Si cancelas una Limit sin llenar,** lo elegido para ella vuelve a la lista con su papel y su nota.

## Dónde se ve después

- **Las imágenes de la orden:** líneas tenues y aros; el visor del Observador les pone encima los mismos números.
- **El Observador:** la tabla de referencias («Referencia, Papel, Precio, Desde la entrada») con la distancia en ATR, y «Marcas y notas». Ver [El Observador](pagina:app1.observador).
- **El informe y el CSV:** cuánto entras cerca de un nivel y qué tan lejos queda tu objetivo del nivel con papel Objetivo.

## Errores comunes

- **El clic no abre el menú:** no había nada elegible a 6 píxeles, o la herramienta activa no es el Cursor. Acércate a la línea.
- **Un dibujo mío no aparece en el menú:** los dibujos (líneas, rectángulos) no se eligen; van solos con la orden si están en las últimas 100 velas.
- **El footprint no ofrece nada:** solo se elige lo que está dibujado; con velas angostas, solo la línea de stacked y el rombo de delta.
- **Retrocedí y desapareció lo elegido:** solo se muestra lo elegido hasta la hora simulada.

## Cómo funciona por dentro

- La lista se guarda en el navegador por moneda (`analysis_levels_v2_<símbolo>`) y la comparten los cinco marcos. El 2.º gráfico la recibe por el aviso de cambios de `localStorage`.
- Cada elegido guarda precio, hora simulada en que se eligió, papel y nota; nunca su lugar en pantalla.
- Al crear la orden, `takeLevels()` lo pasa a `order.analysisItems` y lo quita de la lista. `restoreLevels()` lo devuelve si la orden se cancela sin llenarse.
- Una referencia a 0.25 ATR o menos de la entrada cuenta como «en el nivel». Una marca sin papel no es referencia.

[ficha]
- Cursor + clic en el nivel → «Incluir en el análisis» → papel y nota.
- Papeles: Soporte, Resistencia, Entrada, Objetivo, Solo dato.
- Vale para una sola orden; si se cancela sin llenar, vuelve.
- Los dibujos van solos; los niveles hay que elegirlos.
