---
titulo: Order flow en el gráfico
subtitulo: Los footprints («Order Flow») y los Elementos OF: qué se negoció en cada precio de cada vela, cómo lo dibuja la app con los trades reales de Bybit, cómo leerlo y lo que se ha medido.
cubre: Guía 9 de 10 · Indicadores: Order Flow (footprints) y Elementos OF (los elementos de Orderflows Unlocked y la tabla de la vela).
archivo: GUIA_ORDER_FLOW.pdf
actualizado: 2026-12-04
---

# Qué es el order flow

Una vela dice dónde abrió, cerró y llegó el precio. El **order flow** dice **quién** lo movió: cuánto se compró y cuánto se vendió **a mercado** en cada precio.

- **Compra agresiva (ask):** alguien compró a mercado y se comió las ventas límite que esperaban.
- **Venta agresiva (bid):** alguien vendió a mercado contra las compras límite.
- **Delta:** compra agresiva − venta agresiva. Positivo, empujaron los compradores.

La app lo calcula con **los trades reales de Bybit**, uno por uno, guardados en el **almacén de trades** de cada moneda. No es una estimación por el color de la vela.

> [clave] Dos indicadores leen el mismo almacén: **Order Flow** dibuja el footprint de cada vela, y **Elementos OF** marca los patrones del libro *Orderflows Unlocked* y pone la tabla de la vela. Esta guía explica los dos en el gráfico; los casos de cada elemento, uno por uno, están en `GUIA_ELEMENTOS_ORDER_FLOW.pdf`.

# El footprint

[esquema anatomia.svg pie=«Una vela inventada con las reglas del indicador.»]

- **Celdas:** a la izquierda la venta agresiva, a la derecha la compra agresiva, una fila por nivel de precio (el **step**).
- **Imbalance:** en un nivel, un lado es **3 veces** o más el otro. Se resalta con borde. Opción: comparar en **diagonal** (la compra contra la venta del nivel de abajo, como el libro).
- **Stacked:** **3** o más imbalances seguidos del mismo lado. Con poco zoom es una línea; con el footprint a la vista, una franja que sigue **3 velas** a la derecha.
- **Perfil de la vela, POC y área de valor:** el volumen por nivel; el **POC** es el de más volumen; el **área de valor**, el **70 %** del volumen alrededor del POC.
- **Rombo de delta:** el delta va **contra el color** de la vela y suma al menos el **20 %** de su volumen.
- **El delta bajo la vela**, desde 60 px por vela.

## En el gráfico

[captura footprints.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 10 de octubre de 2025, con zoom: la vela de las 16:00 de la caída, de 117,000 a 101,000, con su perfil y su POC en azul.»]

| Ancho de la vela | Se ve |
|---|---|
| Menos de 16 px | La vela normal, las líneas de stacked y los rombos de delta |
| De 16 a 59 px | Vela, celdas de venta y compra, y el perfil de la vela |
| Desde 60 px | Además el delta bajo la vela; las cifras de cada celda si la columna mide 30 px y la celda 10 px |

- **El step automático** se elige con la primera respuesta como fracción del precio (BTC cerca de 80,000: 5 en 1m, 10 en 5m y 15m, 25 en 1h, 50 en 4h) y solo cambia si el precio se aleja 30 %. Con «Máximo de niveles por vela» (10), una vela ancha **une niveles**: en la caída de la captura, cada celda junta varios cientos de dólares.
- **Pedidos:** hasta 1,600 velas a la vista y 70 días de trades. Más que eso: «Order Flow: acerca el zoom para cargar los footprints».

> [trampa] **El step cambia lo que ves.** Con el step automático, una vela ancha tiene celdas gruesas y los imbalances se calculan sobre esas celdas, no sobre los ticks. Un step fijo más fino da más imbalances; el ratio de 3 no significa lo mismo con otro step.

# Elementos OF

Los elementos del método *Orderflows Unlocked* (las 270 láminas de los PDF del curso), detectados con los trades reales en el backend (`backend/of_elements.py`).

[captura elementos.png recorte=200,40,1166,728 pie=«Los mismos días con Elementos OF y su tabla de la vela.»]

## Cómo se dibujan

- **Franja** (VA, OG, EX, DT, SW, GR, BR…): una zona de precio que nace en la vela y sigue viva **hasta que una vela posterior entra en ella**. Se dibujan las 25 más recientes.
- **Celdas** (ZP, PD, IV, VL, SQ…): los niveles de la vela donde está el elemento.
- **Contorno** (DB, PW, VI): un recuadro sobre varias velas.
- **Tabla** (DV, XD, SM): se marca en la tabla, no sobre las velas.
- **▲ bajo la vela** si sus elementos son alcistas, **▼ encima** si son bajistas. Una vela puede tener los dos. Los códigos salen desde 16 px por vela; el triángulo solo, desde 4 px.

[captura elementos-lejos.png recorte=200,40,1166,728 pie=«En 15m, sin zoom: solo los triángulos y las franjas.»]

## Umbrales que se calibran solos

Cada elemento con un umbral relativo marca **cerca del 5 %** de las velas: el umbral de cada día se calcula con las velas de los **30 días anteriores** (nunca el día en curso). Con menos de 100 velas de historia no hay umbral: «menos de 30 días de historia, sin los elementos calibrados».

## Los elementos

| Código | Elemento | Forma | En pocas palabras |
|---|---|---|---|
| VA | VA abandonada | franja | la vela siguiente no entra en el área de valor (70 %) |
| OG | Orderflows Gap | franja | dos áreas de valor sin solape, con hueco en ATR |
| AP / SL | POC alineado / POC Slingshot | franja | mismo POC en dos velas / dos velas del mismo color con el POC hacia atrás |
| RL | Absorción (varios intentos) | franja | segundo choque con un nivel ya intentado, con mucho volumen agresivo (idea tuya) |
| EX | Exhaustion Print | franja | el lado pasivo del extremo casi en cero, solo en un swing |
| ZP / DT | Zero Print / Delta Tail | celdas / franja | 0 en una celda del inicio / mecha larga con el delta en contra |
| RS | Retail Suck | franja | el pasivo del extremo decrece tres niveles |
| DD / PD | Delta / Price Action Divergence | franja / celdas | extremo de 5 velas con delta del color / delta contra el color |
| IV | Inverse Imbalance | celdas | dos desequilibrios contrarios seguidos en la mitad lejana |
| AD | Acumulación / Distribución | franja | la mayor celda en el lado contrario, en el tercio del inicio |
| SW / VL / SQ | Market Sweep / Vertical Liquidity / Sequencing | franja / celdas | rachas de niveles: sin contrapartida, con agresor grande, agresor creciente |
| DB / PW | Delta Breakout / POC Wave | contorno | salto de delta entre dos velas / tres velas como el libro |
| DV | Delta/Volume extremo | tabla | Δ/Vol a favor sobre el umbral |

- **Con «vol.»** (solo en velas con 2 veces la mediana de volumen de las 20 anteriores; apagados): OP, IR, VD, ST, VI, RD, TP.
- **Con «flujo»** (necesitan el almacén de flujo, que agrupa los trades seguidos del mismo lado en el mismo instante como **una orden**): GR orden grande, BR barrido real (4 celdas o más), XD extreme delta, SM small min/max delta.
- **Solo en la suite:** AB, BL y LD salen del libro grabado (ver la guía de El libro).
- **Encendidos de fábrica:** VA, OG, EX, DT, DD, AD, SW, VL, DB, DV, GR, BR, XD y SM.

## La tabla de la vela

| Fila | Qué es | Se resalta |
|---|---|---|
| Delta | compra − venta de la vela | relleno con XD (cerró cerca de su extremo exacto) |
| Máx Δ / Mín Δ | lo más alto y lo más bajo que llegó el delta **dentro** de la vela, exacto | en ámbar con SM (el lado contrario casi no lo movió) |
| Δ/Vol | delta sobre volumen | cuando es extremo (DV) |
| Δ acum. | delta acumulado del día UTC | |

> [trampa] **Máx Δ y Mín Δ necesitan el almacén de flujo.** Sin él: «falta el almacén de flujo de BTCUSDT para estas fechas». Entre el 07/12/2021 y el 19/12/2022 Bybit publicó la hora en segundos: no se pueden separar órdenes y no hay GR ni BR (el delta sí vale).

# Los dos juntos

[captura juntos.png recorte=200,40,1166,728 pie=«Footprints y Elementos OF a la vez: las franjas de los elementos quedan detrás de los footprints.»]

- Los elementos se dibujan **debajo** de los footprints y de los perfiles: con los dos encendidos, la franja se ve a los lados de la vela.
- Para leer un elemento, apaga los footprints o aléjate; para leer las cifras, apaga los elementos.

# Nada del futuro

- **Footprints:** cada pedido lleva la hora simulada y corta por **minuto cerrado**. La vela en formación muestra su footprint parcial; al retroceder la hora se borra lo que todavía no se conocía.
- **Elementos:** cada uno trae la hora en que se conoce. La VA abandonada se conoce al cerrar la vela siguiente; el Exhaustion Print, al cerrar la segunda. Las franjas se cortan con las velas ya conocidas.
- **Al reproducir,** los dos piden por adelantado (300 a 1,200 velas los footprints; 400 a 1,600 y 30 días los elementos) a un depósito que el dibujo no lee: cada pieza pasa a la vista cuando su vela cierra.

# Los ajustes

## Order Flow

[captura ajustes-fp.png recorte=281,48,804,904 ancho=72% pie=«El modal «Order Flow - BTCUSDT» (se desplaza hacia abajo).»]

| Ajuste | De fábrica | Rango |
|---|---|---|
| Tamaño de celda (step), por marco | Auto | un step fijo se respeta hasta 200 niveles por vela |
| Máximo de niveles por vela | 10 | 3 a 50 |
| Ratio mínimo del imbalance | 3 | 1.1 a 50 |
| Qué se compara | el mismo nivel | o diagonal |
| Volumen mínimo de la vela (% del promedio de 20) | 0 | 0 a 1000 |
| Volumen de la celda del imbalance (% de su vela) | 0 | 0 a 100 |
| Niveles seguidos para un stacked | 3 | 2 a 20 |
| Z-Score mínimo de volumen para el stacked | 0 | 0 a 5 |
| Perfil junto al footprint | volumen | delta, o los dos |
| Área de valor | 70 % | 50 a 95 |
| Rombo: volumen contra la vela | 20 % | 1 a 100 |
| Ancho para ver el footprint / las cifras | 16 / 60 px | 4-200 / 20-400 |

El step, el ratio, el modo y los filtros **vuelven a pedir** los footprints; lo demás solo cambia el dibujo. Se guardan por moneda (`orderflow_settings_<moneda>`).

## Elementos OF

[captura ajustes-el.png recorte=281,48,804,904 ancho=72% pie=«El modal «Elementos Order Flow - BTCUSDT».»]

| Ajuste | De fábrica | Rango |
|---|---|---|
| Velas marcadas | 5 % | 1 a 20 (menos es más exigente) |
| Volumen mínimo de la vela («vol.») | 2× | 0 a 10 |
| Absorción: segundo intento en | 10 velas | 1 a 50 |
| Franjas a la vez / opacidad | 25 / 16 % | 0-200 / 4-50 |
| EMA 14 («Momentum Strength») | apagada | se colorea si sube o baja más de 0.25 ATR en 3 velas |

Desde el modal, **Setups (recetas)…** abre los 91 setups del curso armados con estos elementos.

# Lo medido

| Qué | Cómo | Resultado |
|---|---|---|
| Los 91 setups de *Orderflows Unlocked* | 33 días de BTC, 617 pruebas en 10 configuraciones (5/11) | 11 con p < 0.05 (31 esperadas por azar); **ninguna** pasa la corrección por pruebas múltiples. |
| Los umbrales literales del libro en BTC | 60 días, 15m | Marcan demasiado: Exhaustion de 9 sale en el 87 % de las velas, Stacked 3:1 en el 33 %. Por eso los umbrales se calibran al 5 %. |
| Lo que cuesta operar | Comisión taker ida y vuelta | 2.59 ATR en 1m, 0.98 en 5m, 0.53 en 15m, 0.23 en 1h: en marcos cortos el costo se come cualquier ventaja chica. |
| Los elementos en el backtesting global | Protocolo de pruebas, motores 5 a 8 y galería 4 | Las reglas quedaron como las revisaste en la galería; **ningún elemento** está validado como señal contra el azar. |
| DX (apilados desplazados) | Fases 1 a 3 | Pasó con el motor 4 y **no pasa** con el motor 6: la ventaja era del motor con órdenes límite. |

> [medido] El order flow describe **quién empujó** cada vela con precisión, pero ninguno de sus patrones tiene ventaja medida como señal. Úsalo para leer la vela, no para decidir la entrada solo.

# Errores comunes y ficha

## Errores comunes

- **«Encendí Order Flow y veo velas normales»:** faltan píxeles. Acerca el zoom (rueda) hasta 16 px por vela.
- **«Sin trades descargados para este rango»:** el almacén no tiene esos días. BTC, ETH, SOL, ARB y GALA lo traen; otras monedas, desde el Panel Order Flow.
- **«Leí el ▲ como compra aquí»:** dice que los elementos de la vela son alcistas, no que el precio subirá.
- **«Bajé “Velas marcadas” y salen menos»:** es al revés: 1 % es más exigente que 5 %.
- **«Elementos OF: acerca el zoom»:** con más de 60 días a la vista no se piden.

## Ficha

| | Order Flow | Elementos OF |
|---|---|---|
| Qué muestra | Compra y venta a mercado por nivel de cada vela | Patrones de *Orderflows Unlocked* y la tabla de la vela |
| Datos | Almacén de trades (un archivo por día) | Almacén de trades y de flujo |
| De fábrica | Imbalance 3×, stacked 3, área de valor 70 % | Cada elemento marca cerca del 5 % de las velas |
| Se ve desde | 16 px por vela (cifras desde 60) | Triángulo desde 4 px, códigos desde 16 |
| Atención | El step cambia los imbalances | Umbrales de los 30 días anteriores; nada del futuro |
| Lo medido | Ningún patrón con ventaja sobre el azar | Ídem |
