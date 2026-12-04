---
id: suite.pestanas
app: suite
pantalla: suite:inicio/pestanas
tipo: referencia
titulo: Las pestañas 1 a 5
capitulo: 02 · Escritorio y barra común
orden: 2
actualizado: 2026-12-04
captura: suite-pestanas.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/tabs.js
  - 12.AltagraciaTradingSuite/web/src/TabsMenu.jsx
  - 12.AltagraciaTradingSuite/web/src/tabChoice.js
  - 12.AltagraciaTradingSuite/web/src/SuiteApp.jsx
  - 12.AltagraciaTradingSuite/desktop/main.cjs
---

La Suite puede tener hasta 5 pestañas a la vez. La 1 es la ventana principal; de la 2 a la 5 se abren con otro módulo o con otra moneda. En el escritorio cada una es una ventana propia.

[marcas]
1. **El botón Pestañas:** abre el menú. En el gráfico dice «Pestañas»; en la barra común es un icono.
2. **Una fila por pestaña:** «Pestaña N (esta)» es en la que estás. Sus botones (Gráfico, Watchlist, Journal, Bot, Mapa) la abren con ese módulo.
3. **La pestaña 1 desde otra:** dice «la ventana principal» y no se puede abrir de nuevo.
4. **Activos, Seguimiento, Semáforos y Ayuda:** «Abrir aquí», en esta misma pestaña.
5. **La nota de abajo:** qué comparte cada pestaña y qué hace solo la 1.

## Abrir otra pestaña con un módulo

1. Pulsa **Pestañas** (1).
2. En la fila de la pestaña que quieras (2 a 5), pulsa el módulo.
3. Se abre su ventana. Si ya estaba abierta, se trae al frente con el módulo pedido.

En la fila de **esta** pestaña, el botón cambia el módulo aquí mismo.
Desde la bandeja, **Nueva ventana** abre la primera libre con el último módulo que tuvo.

> [nota] Semáforos, Activos, Seguimiento y Ayuda solo se abren en la pestaña donde estás («Abrir aquí»). Para tenerlos en otra, ábrela con otro módulo y cambia desde la barra de arriba.

## Qué tiene cada pestaña

- **Su propio módulo:** cada una recuerda el último que tuvo, también al recargarla.
- **Su moneda y sus marcos** en el gráfico.
- **Sus indicadores:** usa los de la 1 hasta que cambies uno en ella; desde ahí son suyos.
- **La Watchlist, el mapa de liquidez y Activos:** cada uno guarda lo elegido por pestaña.
- **Los dibujos son los mismos en todas:** son de la moneda, los guarda el servidor y viajan al instante a las demás. Igual las monedas que agregas.

En el escritorio, la barra de tareas dice cuál es: «Pestaña 3 · Watchlist · …». En la barra común, un número junto al logo.

## Lo que hace solo la pestaña 1

- **Toma las imágenes del journal** de cada trade (decisión, apertura, cierre).
- **Da los avisos de Windows** del bot, de los Semáforos y de la radiografía en vivo.
- Por eso no se abre una segunda pestaña 1: daría los avisos dos veces y tomaría las imágenes otra vez.

> [cuidado] Si cierras la pestaña 1 con la X, la Suite sigue en la bandeja y la 1 sigue trabajando oculta. Si la página de la 1 se cierra por otra vía, el escritorio la vuelve a abrir oculta a los 0.5 s.

## Dónde se abren las monedas de otros módulos

Abrir una moneda desde otro módulo no toca el gráfico que estás analizando:

- **Mapa de la Watchlist y monedas del scanner:** van a la pestaña que ya abrió la Watchlist, o a la primera libre de la 2 a la 5.
- **Bot y Semáforos** (desde el 03/12): cada uno a su propia pestaña, igual.
- **Botón «Mapa» del gráfico:** a la pestaña que ya muestra el mapa, o a la primera libre.
- **«Ver en la Cocina» de una estrategia** (Semáforos): a la primera libre, con su cocina y sus indicadores; sin libre, en esta.

Un gráfico que abriste a mano nunca se reemplaza. Si las cuatro están ocupadas:

- desde la Watchlist: «Las pestañas 2 a 5 están abiertas: cierra una para abrir la moneda en otra pestaña»;
- desde el gráfico: «Las pestañas 2 a 5 están abiertas: cierra una para abrir el mapa»;
- desde el Bot o los Semáforos se abre en esta pestaña y lo dice: «Las pestañas 2 a 5 están ocupadas: se abrió aquí.»

## Errores comunes

- **«No me deja abrir la moneda»:** las cuatro pestañas extra están abiertas, aunque estén ocultas o minimizadas. Cierra una.
- **Cambié un indicador en la 1 y la 3 no cambió:** la 3 ya tenía indicadores propios.
- **Borré un dibujo en una pestaña y desapareció en todas:** es lo esperado; los dibujos son de la moneda.

## Cómo funciona por dentro

- La pestaña sale de la dirección: `?pestana=N` (2 a 5); sin ella, la 1. El módulo de cada una se guarda como `suite_module_N`.
- Cada pestaña anota que está viva cada 4 s (`suite_tab_alive_N`). 90 s sin anotar cuenta como cerrada.
- La pestaña que abrió la Watchlist, el Bot o los Semáforos lleva su papel (`origen` en la dirección). Lo pierde si la vuelves a abrir desde el menú Pestañas.
- En el escritorio cada pestaña es una ventana con su propio hilo: medido el 13/11, una pestaña ocupada 1.5 s frenaba 1.5 s la principal cuando compartían hilo.
- Los ajustes de indicadores de la 2 usan el prefijo del 2.º gráfico de App 1; los de la 3 a la 5, `suite_p<N>:`.

[ficha]
- Hasta 5 pestañas; la 1 es la principal.
- Solo la 1 toma las imágenes del journal y da los avisos.
- Dibujos y monedas, iguales en todas; indicadores, de la 1 hasta cambiarlos.
- Las monedas de otros módulos van a la 2-5, nunca a tu gráfico.
- Las cuatro ocupadas: cierra una.
