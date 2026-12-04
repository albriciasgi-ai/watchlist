---
id: suite.bot-actividad
app: suite
pantalla: suite:bot/actividad
tipo: referencia
titulo: La Actividad del bot
capitulo: 06 · Bot
orden: 2
actualizado: 2026-12-04
captura: suite-bot-actividad.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/BotActivity.jsx
  - 12.AltagraciaTradingSuite/web/src/botCabin.js
---

Todo lo que pasó con el bot, con palabras: órdenes, cierres, alertas recibidas y avisos. Sirve para saber por qué algo se abrió, se cerró o no se abrió.

[marcas]
1. **Los filtros:** Todo, Órdenes, Cierres, Alertas y Avisos, cada uno con cuántos hay.
2. **Buscar por moneda** (BTC, ETH…).
3. **La ventana de tiempo:** de 4 h a 6 meses, o todo el historial. De fábrica, 24 h.
4. **Cada hecho**, el más nuevo arriba, con su hora (de Colombia), la moneda y qué pasó.

## Qué significa cada hecho

- **Aviso** (rojo): «sin stop», «el stop no se pudo poner», «cerrada: el stop no se pudo poner», «sin objetivo: el TP no se puso», «orden sin confirmar: revisa Bybit antes de reintentar», «ejecución parcial».
- **Orden:** «Orden a mercado», «Limit colocada», «Semiautomática» (la mandó la central), «Orden rechazada» u «Orden sin confirmar».
- **Cierre:** «Cierre por TP», «por SL», «por liquidación» o «a mano», con el P&L, la R y cuánto duró.
- **Alerta:** «Alerta ejecutada», «bloqueada», «rechazada» u «omitida», con de dónde vino (Watchlist, Analizador, Order Flow, Central).

## Para responder preguntas

- **¿Por qué no se abrió la alerta?** Filtro **Alertas**; el motivo va al lado:
  - «Bloqueada: el origen … no está permitido»: permítelo en [Orígenes](pagina:suite.bot-config) si quieres que opere;
  - «Bloqueada: el bot está en pausa», o «Bloqueada (daily limit)»: se acabó el límite del día;
  - «Rechazada: esa dirección está desactivada para la moneda»: la moneda no opera ese lado (Monedas › Qué puede operar);
  - «Omitida: ya había una posición en la moneda» u «Omitida: ya había una orden esperando»: una sola a la vez por moneda;
  - «Omitida: repetida» u «Omitida: llegó tarde».
- **¿Cómo se cerró?** Filtro **Cierres**: por TP, por SL, por liquidación o a mano.
- **¿Hubo algún problema?** Filtro **Avisos**: cualquier cosa ahí merece mirar la Cabina y Bybit.
- **¿Qué hizo la central?** Busca «Semiautomática» en **Órdenes**, o mira [Señales](pagina:suite.semaforos-senales) en los Semáforos.

> [cuidado] «Orden sin confirmar» quiere decir que el bot mandó la orden y no supo la respuesta: pudo entrar. Mira la Cabina o Bybit antes de mandar otra.

## Cómo funciona por dentro

- **Todo** oculta las alertas ejecutadas, porque ya aparece la orden que abrieron.
- Se muestran 300 por página; «Mostrar N más» trae las siguientes.
- «Cierre por TP» o «por SL» se decide por cercanía del precio de salida al TP o al SL: es una lectura, no un dato de Bybit.
- Las alertas salen del registro del bot (`logs/alerts_received.log`); las órdenes, de su historial.

[ficha]
- Avisos en rojo: mirar la Cabina.
- Alerta «bloqueada»: su origen no está permitido.
- «Sin confirmar»: no reenviar sin mirar Bybit.
