---
id: suite.semaforos-mapa
app: suite
pantalla: suite:central/tablero
tipo: referencia
titulo: El mapa de los Semáforos
capitulo: 08 · Semáforos
orden: 1
actualizado: 2026-12-03
captura: suite-semaforos-mapa.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/SemMap.jsx
  - 12.AltagraciaTradingSuite/web/src/CentralView.jsx
  - 12.AltagraciaTradingSuite/server/kitchen_watch.py
---

Un cuadro por moneda (o por estrategia y moneda) que dice qué tan cerca está cada estrategia armada de dar su señal. Sirve para anticipar el movimiento, no para verlo después.

[marcas]
1. **Las pestañas del módulo:** Tablero en vivo, Estrategias y Señales.
2. **Los colores.** Verde: con señal, a punto o con una señal en sus últimas 10 velas. Fucsia: a medio camino (con su contexto, cerca de la zona, en ella o con pasos del gatillo). Blanco: quieta. Lo más listo va primero.
3. **Cada cuadro:** la moneda y la estrategia, y su tira: las últimas velas en su marco, una fila por capa (C contexto, Z zona, 1, 2… los pasos), con ▲ o ▼ donde dio señal.
4. **El detalle del elegido:** cada capa con su luz y **«Si se da»**: la orden exacta que saldría con una señal ahora, con su stop, su objetivo y su riesgo.

> [nota] «Abrir en el gráfico» (y un clic en una señal) abre la moneda en otra pestaña, la de los Semáforos: el tablero sigue a la vista. Con las pestañas 2 a 5 ocupadas se abre en esta.

> [nota] El mapa solo mira: mandar órdenes depende del ticket, de la semiautomática o de la automática de cada estrategia, y de los frenos de la central.

> [dinero] Sin el permiso de Real, la central solo envía con una cuenta Demo activa. Con la Real activa y sin el permiso, la señal solo avisa.

[ficha]
- Verde: señal o a punto. Fucsia: a medio camino. Blanco: quieta.
- «Si se da»: la orden que saldría ahora.
- Sin permiso de Real, solo Demo.
