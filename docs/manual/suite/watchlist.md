---
id: suite.watchlist
app: suite
pantalla: suite:watchlist
tipo: referencia
titulo: La Watchlist: el mapa y los gráficos
capitulo: 03 · Watchlist y scanner
orden: 1
actualizado: 2026-12-04
captura: suite-watchlist-mapa.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/WatchlistView.jsx
  - 12.AltagraciaTradingSuite/web/src/WatchMap.jsx
  - 12.AltagraciaTradingSuite/web/src/WatchSide.jsx
  - 12.AltagraciaTradingSuite/web/src/watchMap.js
---

Todas tus monedas (y las de una lista del scanner) de un vistazo: un mapa de calor con la línea de 24 h de cada una, o una cuadrícula de gráficos en vivo. Solo mira: nada de aquí envía órdenes.

[marcas]
1. **Mapa y Gráficos:** las dos vistas.
2. **Mercado:** Cripto (Bybit, en vivo) o Acciones (Alpaca, en diferido 17.5 minutos).
3. **Monedas:** qué entra a la Watchlist: «Mis monedas», una lista del scanner, o las dos.
4. **La línea de cada cuadro** y **el orden de los cuadros.**
5. **Un cuadro:** el color dice cuánto se movió en 24 h; la línea, cómo.
6. **La escala** de colores, de −10 % a +10 %, y qué es cada marca.
7. **+ Moneda** y el botón del **panel** de la derecha.

## Leer el mapa

- **El color:** el cambio de 24 h, en escalones de 0.5, 1.5, 3, 6 y 10 % o más, verde si sube y rojo si baja (los colores del estilo elegido).
- **La línea:** las últimas 24 h. La raya punteada es el precio de hace 24 h; la franja sombreada, ±1 %. Si la franja llena el cuadro, casi no se movió.
- **El punto junto al nombre:** el del color de acento es «Mis monedas»; el otro color, «Del scanner». La leyenda de abajo lo dice.
- **Abajo:** el precio y el volumen de 24 h.
- **Arriba:** cuántas monedas, cuántas suben y cuántas bajan, y la hora de Bybit de los datos.

Con **«Forma de cada una»** cada línea usa su propia escala: se ve la forma. Con **«Escala común»** todas usan la misma: se comparan los tamaños, y una moneda extrema se sale de su cuadro.
**«Por el cambio»** ordena de la que más sube a la que más baja; **«Tu orden»**, el tuyo y después las del scanner.

## Abrir una moneda del mapa

1. Haz clic en su cuadro.
2. Se abre su gráfico **en otra pestaña**, siempre la misma (la de la Watchlist). Tu gráfico principal no cambia.
3. El panel de la derecha la muestra arriba: su línea, Vol 24 h, Funding, Interés abierto, su rango y el porqué del scanner.
4. Desde ahí: **Abrir en el gráfico** (las tuyas, en el gráfico principal) o **Abrir en otra pestaña** (las del scanner), **Fijar en la Watchlist** y **Agregar a la suite…**.

Si las pestañas 2 a 5 están ocupadas sale, unos segundos: «Las pestañas 2 a 5 están abiertas: cierra una para abrir la moneda en otra pestaña». Ver [Las pestañas](pagina:suite.pestanas).

## Elegir qué monedas se ven

1. Pulsa **Monedas** (3).
2. Marca o quita **Mis monedas** (las de la suite).
3. En **Del scanner**, elige Ninguna, En juego, Tendencia con fuerza o Rápidos, y **«Las primeras N de la lista»** (6, 9, 12, 16 o 20).
4. Las **fijadas** (★) se ven siempre, aunque salgan de su lista. La × las suelta.

> [nota] Las del scanner no se graban: solo velas de Bybit, hasta «Agregar a la suite». Ver [Activos](pagina:suite.activos).

## La vista Gráficos

[marcas suite-watchlist-graficos.png]
1. **Marco de los gráficos:** de 1m a 1M, el mismo para todas.
2. **Días** que carga cada gráfico y **Columnas** (1 a 5).
3. **Indicadores:** los livianos, los mismos para todas.
4. **El nombre de una moneda:** un clic la abre; arrastrándolo cambias el orden.

- Cada gráfico es el de App 1, en vivo. Se arrastra y se acerca, solo para mirar: aquí no se dibuja.
- Un clic en el nombre abre tus monedas en el gráfico principal, en el marco de la cuadrícula; las del scanner, en otra pestaña.
- **Indicadores livianos:** Swing (del servidor), Delta de volumen, CVD, FVG, EMA, S&R v2, Perfil de volumen, Volumen de Respuesta, Lector VPA, Estructura SMC, Alligator, Fractales, Tres sabios, Zonas de Williams y AO. De fábrica, solo el Swing.
- Los pesados (Order Flow, Elementos OF, VWAP, Interés abierto y patrones) quedan en el gráfico principal: «con todas las monedas a la vez pedirían demasiado a Bybit».

## El panel: Mercado

[marcas suite-watchlist-mercado.png]
1. **Mercado, Scanner y Detectores:** las tres pestañas del panel.
2. **Lectura del mercado:** en bloque, cada una por su lado o mixto, con su pista.
3. **Seis recuadros:** BTC, Volatilidad de BTC, Amplitud, Movimiento propio, Dispersión y Funding · OI.
4. **El pie:** cuántos perpetuos mira el scanner y «Ver el scanner».

- **En bloque:** correlación de 7 días de 0.70 o más y dispersión de 3 puntos o menos. **Cada una por su lado:** correlación bajo 0.50 o dispersión de 6 o más.
- **Volatilidad de BTC:** su ATR diario y en qué percentil del último año está.
- **Amplitud:** cuántas suben en 24 h y cuántas están sobre su promedio de 20 días.
- **Movimiento propio:** cuántas le ganan a BTC en 7 días.
- **Funding · OI:** el funding ponderado por el interés abierto, llevado a 8 h, y el cambio del OI en 24 h.

> [cuidado] La lectura del mercado es una hipótesis del plan del scanner: no está validada contra el azar. Sirve para ubicarse, no para decidir.

La pestaña **Scanner** está en [El scanner](pagina:suite.scanner). **Detectores** también.

## Errores comunes

- **El mapa dice «Sin monedas»:** «Elige cuáles se ven en «Monedas», arriba.»
- **Un cuadro dice «sin sus velas»:** Bybit no dio sus velas; vuelve a intentarlo en 20 s.
- **El panel no aparece:** está oculto; pulsa el botón del panel (7). Su «›» lo oculta otra vez.
- **Busco un indicador pesado en la cuadrícula:** no está; ábrela en el gráfico principal.

## Cómo funciona por dentro

- El mapa sale de `/api/watch/map` (`server/watch_map.py`) cada 20 s mientras se ve; con acciones, de `/api/stocks/map`.
- Con acciones el color es el cambio contra el cierre anterior y la línea, la sesión desde ese cierre (se ve el hueco de apertura). Ver [Acciones en diferido](pagina:suite.acciones).
- La escala común usa el rango de la mayoría (del 10 % más bajista al 10 % más alcista), con al menos ±1 %; con 5 monedas o menos, el de todas.
- La cuadrícula se arma la primera vez que la abres y queda armada: monta un gráfico cada 0.4 s. Los que se ven se dibujan a lo sumo cada 0.5 s; los que no, cada 30 s.
- Días de fábrica por marco: 1m 1 día, 5m 3, 15m 5, 1h 14, 4h 60, 1D 180, 1W 730, 1M 3000. Columnas de fábrica: 4.
- Lo elegido se guarda por pestaña (`suite_watchlist_N`).

[ficha]
- Mapa: color = cambio de 24 h; línea = cómo; raya = hace 24 h; franja = ±1 %.
- Un clic en un cuadro: su gráfico en otra pestaña y su detalle al lado.
- «Monedas»: Mis monedas + una lista del scanner; ★ fijadas.
- Gráficos: marco, días y columnas comunes; solo indicadores livianos.
- Nada de aquí envía órdenes.
