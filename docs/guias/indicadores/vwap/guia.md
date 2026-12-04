---
titulo: VWAP
subtitulo: El precio medio ponderado por volumen y sus bandas, en sesión, móvil o anclado, más sus tres lecturas de volatilidad (BandWidth, BBWP y TTM Squeeze): cómo lo calcula la app, cómo leerlo y lo que se ha medido.
cubre: Guía de indicadores · VWAP (sesión, rolling y anclado), bandas de desviación y barras de volatilidad.
archivo: GUIA_VWAP.pdf
actualizado: 2026-12-04
---

# Qué es

El **VWAP** (*volume weighted average price*) es el precio promedio al que se negoció, pesando cada vela por su volumen. Dice **a qué precio está, en promedio, el que entró** en el período: si el precio está arriba del VWAP, quien compró en promedio va ganando; abajo, va perdiendo.

- Las mesas institucionales lo usan como referencia de ejecución: comprar bajo el VWAP del día es comprar «barato» frente al resto.
- Las **bandas** de desviación dicen qué tan lejos está el precio de ese promedio, medido con la dispersión del propio período.

> [clave] El VWAP no predice: es un **precio justo** del período. Las bandas dicen cuán estirado está el precio respecto de él.

# Cómo lo calcula la app

## La línea

- **Precio típico** de cada vela: `(máximo + mínimo + cierre) ÷ 3`.
- **VWAP** = suma de (precio típico × volumen) ÷ suma del volumen, **desde el inicio de la ventana** hasta la vela.

## Las bandas

- **Desviación ponderada por volumen:** `σ = raíz( Σ volumen × (precio típico − VWAP)² ÷ Σ volumen )`, en la misma ventana.
- **Bandas** a **±1, ±2 y ±3 σ**.
- **«Ajuste para crypto (1.15x volatilidad)»**, encendido de fábrica: multiplica las tres por 1.15, así ±1 queda en 1.15 σ.

## Tres formas de empezar la cuenta

[esquema tipos.svg]

| Tipo | Ventana | Para qué |
|---|---|---|
| **Rolling** (de fábrica) | Las últimas **200** velas (de 5 a 200) | Un promedio que siempre mira lo mismo hacia atrás; no salta a medianoche. |
| **Session** | Desde la **hora de reinicio** (UTC) de cada día | El VWAP clásico de la sesión: cada día empieza de cero. |
| **Anchored** | Desde una **fecha fija** | El promedio de todos los que entraron desde un evento (un máximo, una noticia). |

> [trampa] **El VWAP de sesión arranca casi sin bandas:** en la primera vela del día la desviación es cero y las bandas se pegan a la línea. Por eso el BandWidth, el BBWP y el TTM no se leen hasta **N velas** de la sesión (1m: 85, 5m: 24, 15m: 10, 1h: 3, 4h: 2), calibrado en BTC: antes de eso, más del 90 % de las sesiones marcaría *squeeze*.

# El VWAP en el gráfico

[captura rolling.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 5 de marzo de 2026: el VWAP de fábrica (rolling de 200 velas). Mira 8 días hacia atrás: casi no sigue la subida, y sus bandas (punteadas y tenues) quedan anchas.»]

[captura sesion.png recorte=200,40,1166,728 pie=«Los mismos días con el VWAP de sesión: cada día empieza de cero, y las bandas se abren a medida que avanza.»]

- **Rolling** sigue al precio con retraso, y sus bandas son anchas porque miran 200 velas.
- **Session** se pega al precio al empezar el día; las bandas crecen con la dispersión de la sesión. Es el que se usa para leer «arriba o abajo del promedio del día».

# Las lecturas de volatilidad

Tres barras finas debajo del precio (apagadas de fábrica; se encienden en el modal con las bandas a la vista):

[captura volatilidad.png recorte=200,40,1166,728 pie=«VWAP de sesión con BandWidth, BBWP y TTM Squeeze encendidos.»]

| Lectura | Cálculo | Estados |
|---|---|---|
| **BandWidth** | `(banda +1 − banda −1) ÷ VWAP × 100` | *Squeeze*, consolidación, normal, tendencia, con umbrales por marco (1h: 0.7, 2.05 y 4.35 %) |
| **BBWP** | El percentil del BandWidth en las **252** velas anteriores | Bajo 20: *squeeze*; 20-80: normal; sobre 80: tendencia |
| **TTM Squeeze** | ¿La banda ±1 cabe dentro de un Keltner de **ATR de 20** × multiplicador alrededor del VWAP? | Encendido (dentro) o apagado |

- **Umbrales del BandWidth calibrados en BTC** (octubre 2021 a noviembre 2026) para que cada estado salga con la misma frecuencia en todos los marcos: cerca de **40 %** *squeeze*, 45 % consolidación, 13 % normal y 2 % tendencia.
- **El multiplicador del Keltner** (1m: 4.2, 5m: 2.2, 15m: 1.35, 1h: 0.6, 4h: 0.2) hace que el TTM se encienda tan seguido como el TTM clásico (Bollinger de 20 a 2σ dentro de Keltner de 20 a 1.5 ATR): 10 % en 1m, 20 % en 5m y 31 a 37 % en 15m, 1h y 4h.

## Los colores de las barras

De arriba abajo: BandWidth, BBWP y TTM. Es un semáforo:

| Barra | Verde | Amarillo | Naranja | Rojo | Gris |
|---|---|---|---|---|---|
| BandWidth | *squeeze* | consolidación | normal | tendencia | sin leer |
| BBWP | *squeeze* (compresión histórica) | normal | | tendencia (extremo histórico) | sin leer |
| TTM | encendido | apagado | | | sin leer |

El gris aparece al inicio de cada sesión, mientras no hay velas suficientes para leer.

> [nota] Un *squeeze* dice que la dispersión del período es chica frente a lo normal de ese marco: el precio está comprimido. No dice hacia dónde sale.

## Un caso: la caída del 10 de octubre de 2025

[captura caida.png recorte=200,40,1166,728 pie=«VWAP de sesión en la caída, con las tres barras de volatilidad (de arriba abajo: BandWidth, BBWP y TTM).»]

- **Qué mirar:** la mañana del 10 de octubre el TTM tuvo tramos en verde (encendido) y el BandWidth en amarillo y naranja. Con la caída, el BandWidth y el BBWP pasan a **rojo** (tendencia) y la mecha de las 16:00 queda muy por debajo de las tres bandas de abajo.
- **Lectura:** una salida fuerte después de la compresión. Pero en los días anteriores también hubo verdes sin caída: el *squeeze* avisa compresión, no dice cuándo ni hacia dónde se sale.

# Los ajustes

[captura ajustes.png recorte=281,48,804,904 ancho=72% pie=«El modal del VWAP (se desplaza hacia abajo).»]

| Ajuste | De fábrica |
|---|---|
| Tipo de VWAP | **Rolling**, 200 velas (5 a 200) |
| Hora de reinicio (sesión) | en UTC |
| Fecha del ancla (anclado) | |
| Bandas | encendidas, 1, 2 y 3 σ |
| Ajuste para crypto | **1.15×**, encendido |
| BandWidth, BBWP, TTM Squeeze | apagados |
| BBWP: velas de referencia / umbrales | 252 / 20 y 80 |
| TTM: ATR | 20 |
| Umbrales del BandWidth, multiplicador del Keltner, velas mínimas de la sesión | por marco (capítulo 4) |
| Colores, grosores, alto de las barras | los del estilo (naranja con Nítido), 8 px |

- **Alcance:** con la casilla marcada, «Modificando preset GLOBAL (todas las monedas)»; sin marcar, solo la moneda. Una moneda con ajuste propio dice OVERRIDE y trae «Reset to Global».
- **Presets personalizados:** guardar la configuración con un nombre y volver a cargarla.
- Se guardan por moneda (`vwap_settings_<moneda>`); los umbrales de volatilidad, por marco. Pasan al instante a los gráficos abiertos de esa moneda.

# Lo medido y dónde más se usa

## Lo medido

| Qué | Resultado |
|---|---|
| Frecuencia de los estados del BandWidth | Calibrados en BTC para 40 / 45 / 13 / 2 % (squeeze / consolidación / normal / tendencia). Es una calibración, no una prueba de ventaja. |
| El TTM con el multiplicador por marco | Se enciende tan seguido como el TTM clásico (10 % a 37 % según el marco). |
| El BandWidth del VWAP como detector de rango | Es uno de los ocho métodos de **Rangos horizontales** (pestaña Régimen), cada uno con su calificación medida. |
| El VWAP como señal de entrada | Sin una prueba propia contra el azar en el backtesting global. |

> [medido] El VWAP es una **referencia de precio** y sus barras, una **lectura de compresión**. Ninguna está validada como señal de dirección.

## Dónde más se usa

- **La cocina:** el VWAP y sus bandas son series del gráfico (`getKitchenSeries`); la cocina usa el tipo y las bandas del modal. El servidor de la suite lo calcula igual para las estrategias en vivo (`kitchen_page.py`).
- **Swing Detector:** su «Filtro VWAP» deja solo los mínimos cerca de las bandas de abajo y los máximos cerca de las de arriba.
- **Rangos horizontales:** el método «BandWidth del VWAP».
- **Niveles con papel:** la línea y las bandas se pueden elegir para el análisis de una orden.

# Trampas, errores comunes y ficha

> [trampa] **El rolling no es el VWAP del día:** promedia las últimas 200 velas. Si buscas «arriba o abajo del promedio de hoy», usa Session.

> [trampa] **El anclado depende del ancla:** otra fecha da otro precio justo. Anclar después de ver el gráfico es elegir el resultado.

> [trampa] **Las bandas no son soportes:** ±2 σ dice que el precio está estirado, no que vaya a volver.

## Errores comunes

- **«Las barras de volatilidad no aparecen»:** se encienden en el modal y necesitan las bandas a la vista.
- **«Cambié el VWAP en una moneda y no cambió en otra»:** los ajustes son por moneda, salvo con la casilla del preset global.
- **«En la primera hora del día todo dice squeeze»:** el VWAP de sesión todavía no tiene las velas mínimas; esas velas no se leen.

## Ficha

| | |
|---|---|
| Línea | Σ precio típico × volumen ÷ Σ volumen, en su ventana |
| Bandas | ±1, ±2 y ±3 σ ponderada por volumen, × 1.15 |
| Tipos | Rolling 200 (de fábrica), Session (reinicio UTC), Anchored |
| Volatilidad | BandWidth (umbrales por marco), BBWP (percentil de 252), TTM (Keltner de ATR 20) |
| Atención | La sesión arranca sin bandas; el rolling no es el VWAP del día |
| Lo medido | Calibrado, no validado como señal |
