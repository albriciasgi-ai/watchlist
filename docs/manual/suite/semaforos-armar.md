---
id: suite.semaforos-armar
app: suite
pantalla: suite:central/estrategias
tipo: referencia
titulo: Armar una estrategia y cómo le va
capitulo: 08 · Semáforos
orden: 2
actualizado: 2026-12-04
captura: suite-semaforos-estrategias.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/CentralStrategies.jsx
  - 12.AltagraciaTradingSuite/web/src/KitchenLive.jsx
  - 12.AltagraciaTradingSuite/web/src/centralBoard.js
  - 12.AltagraciaTradingSuite/web/src/journalStory.js
---

Una estrategia guardada en la Cocina no hace nada sola: hay que **armarla** en una versión, un marco y unas monedas. Armada, el vigilante la lee en cada vela que cierra y aparece en el tablero. Esta pestaña también dice cómo le va a cada una.

[marcas]
1. **Filtro:** Todas, Armadas y Sin armar.
2. **Cada estrategia:** sus versiones, si está ARMADA o SIN ARMAR, lo armado (versión, marco, monedas) y qué hace con una señal («automática · su salida», «sin tickets: solo avisa» o «N tickets listos»).
3. **Señales, 7 días:** una barra por día y la última señal.
4. **Sus botones:** «Ver en la Cocina», «Cambiar lo armado…», «Desarmar» o «Armar…».

## Armar desde esta pestaña

[marcas suite-semaforos-armar.png]
1. **Versión:** cuál de las guardadas.
2. **Marco:** 1m, 5m, 15m, 1h o 4h.
3. **Monedas:** solo una, elegir varias, o todas las de la suite (una moneda que entre después a la suite entra sola).
4. **Ajustes de los indicadores:** desde aquí se arma con los de fábrica.
5. **Automática:** que cada señal salga sola, con la salida guardada en esa versión. Encendida, elige si **sus trades** van **En firme** o **De prueba** (desde el 04/12; ver [Trades del Journal](pagina:suite.journal-trades)).
6. **Ticket para la semiautomática:** la orden que sale con una señal, si prefieres fijarla tú.

1. Pestaña **Estrategias**, **Armar…** (o **Cambiar lo armado…**).
2. Llena los pasos. Abajo, **«Lo que va a pasar»** lo dice con palabras («Sin ticket, las señales solo avisan», etc.).
3. Pulsa **Armar** (o «Armar en automática…», o «Armar y dejar el ticket listo…», que piden confirmación).

> [nota] Automática y ticket no van juntos en el mismo armado: encender uno apaga el otro. Si los dos existen en una moneda, manda el ticket.

## Armar desde la Cocina del gráfico

1. En el gráfico, pestaña **Cocina**, abre la estrategia.
2. En la fila **En vivo**, elige la versión, el marco y el alcance: «solo esta moneda», «todas las de la suite» o «elegir monedas…» (hasta 60).
3. **Armar.** Sale «Armada «nombre»: … Cuenta desde la próxima vela que cierre.»

> [cuidado] Desde la Cocina se arma con **los ajustes de los indicadores del gráfico**, no con los de fábrica. Si los cambiaste, la estrategia en vivo no es la misma que probaste.

## Cómo le va a cada estrategia

Cada tarjeta trae sus resultados de los últimos 30 días:

- **La luz:** «va bien» (más de +0.2 R por señal), «revisar», o «falta muestra» con menos de 10 señales o trades.
- **La cifra grande en R:** por señal en vivo (cada señal simulada con su salida) o, si no hay, por trade real.
- **La curva** del R acumulado y «N señales en vivo: R total».
- **«N trades reales: R c/u · ±USDT»:** lo que de verdad se operó.
- **El régimen de 4h:** una tira y una frase del tipo «Gana en tendencia, pierde en rango».

> [cuidado] Con menos de 30 señales, la cifra describe lo que pasó; no prueba que la estrategia funcione. Ninguna está validada contra el azar en vivo.

## Errores comunes

- **Guardar en la Cocina y esperar que aparezca en el tablero:** guardar no arma.
- **Esperar señales del pasado:** lo de antes de armar no cuenta; se cuenta desde la próxima vela.
- **Monedas que el bot no opera:** sale un aviso con «Agregarlas al bot…»; sin eso, sus señales no pueden abrir nada.

## Cómo funciona por dentro

- Lo armado se guarda en `data/kitchen/armed.json`, con un id `<estrategia>-v<versión>-<marco>`.
- Los resultados salen del Journal: `/api/journal/insights/backtest?days=30` (las señales en vivo simuladas con su salida), `/insights/regime` y los trades del bot.

[ficha]
- Guardar no arma: Armar elige versión, marco y monedas.
- Desde la Cocina: con los ajustes del gráfico.
- «falta muestra» con menos de 10; «va bien» con más de +0.2 R.
