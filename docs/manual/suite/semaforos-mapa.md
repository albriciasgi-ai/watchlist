---
id: suite.semaforos-mapa
app: suite
pantalla: suite:central/tablero
tipo: referencia
titulo: El mapa de los Semáforos
capitulo: 08 · Semáforos
orden: 1
actualizado: 2026-12-04
captura: suite-semaforos-mapa.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/SemMap.jsx
  - 12.AltagraciaTradingSuite/web/src/CentralView.jsx
  - 12.AltagraciaTradingSuite/server/kitchen_watch.py
  - 12.AltagraciaTradingSuite/web/src/semMap.js
  - 12.AltagraciaTradingSuite/web/src/centralBoard.js
---

Un cuadro por moneda (o por estrategia y moneda) que dice qué tan cerca está cada estrategia armada de dar su señal. Sirve para anticipar el movimiento, no para verlo después.

[marcas]
1. **Las pestañas del módulo:** Tablero en vivo, Estrategias y Señales.
2. **Los colores.** Verde: con señal, a punto o con una señal en sus últimas 10 velas. Fucsia: a medio camino (con su contexto, cerca de la zona, en ella o con pasos del gatillo). Blanco: quieta. Lo más listo va primero.
3. **Cada cuadro:** la moneda y la estrategia, y su tira: las últimas velas en su marco, una fila por capa (C contexto, Z zona, 1, 2… los pasos), con ▲ o ▼ donde dio señal.
4. **El detalle del elegido:** cada capa con su luz y **«Si se da»**: la orden exacta que saldría con una señal ahora, con su stop, su objetivo y su riesgo.

## Leer el mapa

1. Arriba, los filtros: **Marco**, **Moneda** y **Solo lo cercano**. «Un cuadro por moneda» o «Uno por estrategia y moneda» cambia cómo se agrupan.
2. Busca lo verde y lo fucsia: van primero.
3. Un clic en un cuadro lo elige y llena el detalle (4). Doble clic abre su gráfico.
4. En el detalle, lee la fila de cada capa y **«Si se da»**: «largo en ≈ X · stop Y · objetivo Z (2 R) · cantidad con 10 USDT de riesgo».
5. La línea del ticket dice qué pasaría con una señal: «Sin ticket: si llega la señal, solo avisa.», «Ticket listo: …», «Ticket apagado: …» o «Automática: si llega la señal, sale sola…».

Lo que dice cada cuadro: «señal ahora», «señal hace N velas», «a punto», «paso k de n», «en la zona», «cerca de la zona», «con su contexto», «quieta», «leyendo…» o «sin datos».

## Dos botones distintos

- **«Abrir en el gráfico»** (y un clic en una señal): la moneda en su marco, en otra pestaña, la de los Semáforos. El tablero sigue a la vista. Con las pestañas 2 a 5 ocupadas se abre en esta.
- **«Ver su gráfico ↗»:** otra pestaña con la Cocina abierta en esa estrategia y sus indicadores, para ver por qué está como está.

## La vista «Lista por etapa»

[marcas suite-semaforos-lista.png]
1. **Mapa de proximidad:** una fila por estrategia armada y una columna por moneda, con el color de su etapa. «—» no está armada ahí; «sin datos» le faltan datos en vivo. Un clic en una celda abre esa estrategia en esa moneda.
2. **Lo más cerca de una señal:** agrupado en Señal, A punto, En marcha y Esperando (este último plegado). Columnas: Moneda, Estrategia, Lado, Contexto, Zona, Gatillo, Señal, Cómo va y Ticket.
3. **El menú ⋯ de cada fila:** «Ver su gráfico ↗», «Abrir en el gráfico», «Poner un ticket…» o «Editar el ticket…», «Apagar el ticket» o «Encender el ticket…» y «Quitar el ticket».

«Cómo va» lo dice con palabras: «Falta el paso 2 de 3 · le quedan 4 velas», «Lejos de la zona: a 1.8 ATR»…

## Cómo funciona por dentro

- La página pide el tablero cada 5 s y lo lento cada 15 s. El vigilante del servidor lee cada vela que cierra, en cada moneda y marco armados.
- Una estrategia sigue en verde 10 velas después de su señal. El detalle dibuja las últimas 40 velas de su marco; la franja es su zona.
- Es una lectura de la estrategia, no una predicción: ninguna está validada contra el azar en vivo. Cómo les va está en [Armar una estrategia](pagina:suite.semaforos-armar).

> [nota] El mapa solo mira: mandar órdenes depende del ticket, de la semiautomática o de la automática de cada estrategia, y de los frenos de la central. Ver [Ticket, automática y frenos](pagina:suite.semaforos-frenos).

> [dinero] Sin el permiso de Real, la central solo envía con una cuenta Demo activa. Con la Real activa y sin el permiso, la señal solo avisa.

[ficha]
- Verde: señal o a punto. Fucsia: a medio camino. Blanco: quieta.
- «Si se da»: la orden que saldría ahora.
- Sin permiso de Real, solo Demo.
