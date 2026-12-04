---
id: suite.trading
app: suite
pantalla: suite:chart
tipo: referencia
titulo: El panel de trading
capitulo: 05 · Panel de trading
orden: 1
actualizado: 2026-12-03
captura: suite-panel-trading.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/TradingPanel.jsx
  - 12.AltagraciaTradingSuite/web/src/ChartView.jsx
  - 12.AltagraciaTradingSuite/server/bot_routes.py
---

A la derecha del gráfico. Toma la caja TP/SL que dibujaste, calcula el tamaño y manda la orden al bot, siempre con stop y objetivo y siempre con confirmación.

[marcas]
1. **Panel de trading y Cocina:** las dos pestañas del lado derecho. ⟨ ⟩ lo muestra u oculta.
2. **Trading y Posición:** preparar una orden, o cerrar y mover lo que ya está abierto en esta moneda.
3. **Tipo de orden.** «Automática» usa Market si la entrada está a 0.1 % del precio o menos; si no, Limit y espera ese precio. El bot no tiene órdenes stop.
4. **Lado:** LONG o SHORT. Con una caja TP/SL en uso, lo decide la caja.
5. **Tamaño:** «Monto fijo» o «Por riesgo». Por riesgo, lo que pierdes en el stop incluye las comisiones de entrada y de salida; el deslizamiento no, porque no se sabe antes.

## La caja TP/SL

Dibuja una caja TP/SL en el gráfico (barra de dibujo, «TP/SL Long» o «TP/SL Short») y el panel suma la sección «Caja TP/SL del gráfico». Con «Usarla», la entrada, el stop y el objetivo salen de la caja que tocaste por última vez; si la arrastras, el panel se pone al día.

> [dinero] Con la cuenta REAL activa, la orden va a Bybit con tu dinero. La cuenta se vuelve a leer al preparar la orden, y el servidor la rechaza si el bot ya opera con otra.

> [cuidado] Si la respuesta del bot se pierde, no envíes otra igual: esa moneda espera 10 minutos o hasta «Ya revisé la Cabina». Ver [Una respuesta se perdió](diagnostico:suite.respuesta-perdida).

> [nota] Lo que marques en el gráfico para el análisis («Para el análisis») viaja con la orden al Journal.

[ficha]
- Automática: Market a 0.1 % o menos del precio; si no, Limit.
- Por riesgo: lo que pierdes en el stop, con comisiones.
- Respuesta perdida: no reenviar; revisar la Cabina.
