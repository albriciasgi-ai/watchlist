---
id: suite.trading
app: suite
pantalla: suite:chart
tipo: referencia
titulo: El panel de trading
capitulo: 05 · Panel de trading
orden: 1
actualizado: 2026-12-04
captura: suite-panel-trading.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/TradingPanel.jsx
  - 12.AltagraciaTradingSuite/web/src/ChartView.jsx
  - 12.AltagraciaTradingSuite/server/bot_routes.py
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/analysisLevels.js
---

Manda órdenes reales al bot, siempre con stop y objetivo y siempre con una confirmación que dice la cuenta. Lo más rápido: dibujar la caja TP/SL y dejar que el panel la tome.

[marcas]
1. **Panel de trading y Cocina:** las dos pestañas del lado derecho. ⟨ ⟩ lo muestra u oculta.
2. **Trading y Posición:** preparar una orden, o cerrar y mover lo que ya está abierto en esta moneda.
3. **Tipo de orden:** Automática, Market o Limit.
4. **Lado:** LONG o SHORT. Con una caja TP/SL en uso, lo decide la caja.
5. **Tamaño:** «Monto fijo» o «Por riesgo».

## Mandar una orden desde la caja TP/SL

1. En la barra de dibujo, **TP/SL Long** (tecla P) o **TP/SL Short** (tecla S), y dibuja la caja: la línea del medio es la entrada, la roja el stop y la verde el objetivo.
2. En el panel aparece **«Caja TP/SL del gráfico»**: pulsa **«Usarla»**. Entrada, stop, objetivo y lado salen de la caja.
3. Elige el tamaño. **Por riesgo** es lo recomendado: escribes cuánto perder si toca el stop y el panel calcula la cantidad.
4. Pulsa el botón de enviar. La confirmación muestra la cuenta (**DEMO** o **REAL**), el tipo, la cantidad y «Pierde / gana» con las comisiones.
5. Confirma. La posición aparece en el gráfico con su entrada, su stop, su objetivo y su P&L.

> [nota] Si mueves la caja después de «Usarla», el panel se pone al día solo. Con varias cajas, usa la que tocaste por última vez.

## Antes de confirmar, revisa

- **La cuenta:** DEMO o REAL, en grande arriba de la confirmación. Se lee otra vez al preparar la orden.
- **El tipo:** si dice Limit, la orden queda esperando ese precio; si el precio no vuelve, no entra.
- **«Pierde / gana»:** es lo que pierdes en el stop y ganas en el objetivo, ya con las comisiones de entrada y salida.
- **La cantidad:** que no sea mucho mayor de lo que esperas. Un stop muy pegado a la entrada da una cantidad grande.

> [dinero] Con la cuenta REAL activa, la orden va a Bybit con tu dinero.

## Qué tipo de orden elegir

- **Automática** (la de siempre): si la entrada está a 0.1 % del precio o menos, Market; si está más lejos y del lado bueno (una compra por debajo del precio), Limit y espera ese precio. Si está del lado malo (una compra por encima), el panel dice «Se enviará como STOP», pero al enviar lo bloquea: «Esa entrada pide una orden stop y el bot solo tiene Market y Limit: espera el precio o usa Limit».
- **Market:** entra ya, al precio de ahora. La cantidad y el riesgo se calculan con ese precio, no con la entrada de la caja.
- **Limit:** espera tu precio. Una compra Limit por encima del precio (o una venta por debajo) entraría al instante: el panel lo bloquea y dice por qué.
- **No hay órdenes stop de entrada:** el bot no las tiene. Para entrar en una ruptura, espera la ruptura y usa Market.

## Manejar una posición abierta

Desde el gráfico o desde la pestaña **Posición** del panel:

- **Mover el stop o el objetivo:** arrastra su etiqueta en el gráfico, o usa los botones de Posición. Pide confirmación con el precio nuevo y lo que perderías o ganarías ahí.
- **Cerrar:** la × de la línea de entrada, o «Cerrar» en Posición. Cierra a mercado.
- **Cancelar una Limit sin llenar:** la × de su línea. Lo que habías marcado para el análisis vuelve a la lista.
- **El stop nunca se quita:** solo se mueve. Una posición sin stop sale en la Cabina como «SIN STOP».

## Los avisos del panel

- **«no tiene el tick o el paso de cantidad en el bot»:** el bot no sabe la precisión de Bybit de esa moneda. El aviso dice «Sincronizar precisión», pero el botón se llama **«Leer otra vez»**: Bot › Configuración › Monedas, abre la moneda y púlsalo en la línea «Precisión de Bybit». Si la moneda no está en la lista, agrégala ahí. Ver [La configuración del bot](pagina:suite.bot-config).
- **«Ya revisé la Cabina: permitir otra orden»:** una orden anterior de esta moneda quedó sin respuesta. Antes de pulsarlo, mira en la Cabina si se abrió: si se abrió y mandas otra, quedan dos. Ver [Una respuesta se perdió](diagnostico:suite.respuesta-perdida).
- **La orden rechazada por la cuenta:** el bot cambió de cuenta entre que preparaste y confirmaste. Revisa cuál está activa y prepara otra vez.
- **«Servidor sin respuesta»** arriba del gráfico: la suite no llega a su servidor; no se puede enviar nada. Ver [El bot no responde](diagnostico:suite.bot-no-responde).

## Errores comunes

- **Caja dibujada al revés:** un TP/SL Long con el objetivo abajo. Bórrala y dibújala con la herramienta del lado correcto.
- **Stop demasiado cerca:** la cantidad sale enorme y las comisiones pesan más que el riesgo. Deja al menos lo que se mueve una vela normal.
- **Mandar otra igual después de un error:** casi siempre la primera sí llegó. Revisa la Cabina primero.

## Para el análisis: lo que viaja al Journal

1. Con el **Cursor**, haz un clic (sin arrastrar) sobre un nivel de un indicador: un POC, un VAH o VAL, un soporte, un FVG, un footprint o un rombo.
2. Sale el menú **«Incluir en el análisis»**: marca la casilla y elige su papel (Solo dato, Soporte, Resistencia, Entrada u Objetivo). En «¿Por qué es importante?» puedes escribir una línea.
3. Al confirmar la orden, la fila **«Para el análisis»** lista lo elegido (o «nada elegido en el gráfico»). Abajo hay una nota opcional: «Por qué entro».
   La fila **«Trade»** elige **En firme** o **De prueba** (desde el 04/12). Se recuerda para la próxima orden. Un trade de prueba sale con «PRUEBA» en el Journal y no cuenta en los análisis; la orden es de verdad.
4. Al enviar, la suite guarda la **imagen de la decisión** con lo elegido. Todo aparece en la ficha del trade del [Journal](pagina:suite.journal-trades).

> [nota] Los dibujos comunes (líneas, rectángulos) no se pueden elegir: solo los niveles de los indicadores. Lo elegido sale de la lista solo si la orden queda en Bybit; si cancelas la Limit, vuelve con el aviso «Lo elegido para esa orden volvió a la lista».

[ficha]
- Caja TP/SL → «Usarla» → Por riesgo → confirmar.
- Mira DEMO o REAL antes de confirmar.
- Automática: Market a 0.1 % o menos; si no, Limit.
- Respuesta perdida: no reenviar; revisar la Cabina.
- El stop se mueve, nunca se quita.
