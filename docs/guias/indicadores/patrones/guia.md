---
titulo: Patrones
subtitulo: Rejection Patterns (martillo, estrella fugaz, envolvente y doji) y Double Top/Bottom: la regla exacta de cada forma, cuándo se sabe, cómo validarla con niveles y lo que se ha medido.
cubre: Guía 3 de 10 · Indicadores: Rejection Patterns y Double Top/Bottom.
archivo: GUIA_PATRONES.pdf
actualizado: 2026-12-04
---

# Formas del precio

Dos indicadores marcan **formas** del precio. Los dos vienen apagados y sus ajustes están en inglés.

- **Rejection Patterns:** una vela que rechaza un precio (martillo, estrella fugaz, envolvente, doji).
- **Double Top/Bottom:** dos máximos (o mínimos) parecidos, cada uno con su rechazo, y una flecha de entrada.

> [clave] Las dos son lecturas de **rechazo**: el precio fue a un lugar y no se quedó. Lo medido (capítulo 4) dice que después de un patrón el movimiento es más grande, pero **sin dirección**.

# Rejection Patterns

## La regla de cada vela

[esquema velas.svg]

| Forma | Regla (rango = máximo − mínimo) |
|---|---|
| **Doji** | Cuerpo de hasta **5 %** del rango. |
| **Martillo** | Cuerpo de hasta **33 %** del rango, mecha de abajo de al menos **2 cuerpos** y la de arriba de hasta **10 %** del rango. |
| **Estrella fugaz** | El martillo al revés. |
| **Envolvente** | Colores opuestos; la vela anterior con cuerpo de al menos 10 % de su rango y la actual de al menos 30 %, más grande y cubriéndola. Un empate en un borde vale. |

- Una vela lleva **a lo sumo un patrón**: doji; si no, envolvente; si no, martillo o estrella.
- **Tendencia previa** (de fábrica, encendida): un patrón alcista pide que el cierre anterior esté **bajo** el de 5 velas antes; uno bajista, **sobre** él.
- **Volumen** (apagado): z-score del volumen de la vela contra las 20 anteriores, mínimo 1.0 σ.
- Solo **velas cerradas**. La regla está en `candlePatterns.js` y `backend/candle_patterns.py`, línea por línea iguales.

## En el gráfico

[captura rechazos.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 5 de marzo de 2026: Rejection Patterns en modo «Show All Patterns».»]

> [trampa] **En cripto la envolvente es muy frecuente:** cada vela abre en el cierre de la anterior, así que dos velas de colores opuestos se «envuelven» seguido. El 17 % de las velas de 1h lleva algún patrón.

## Show All o Validated Only

- **Show All Patterns** (de fábrica): todos los detectados, sin contexto. Se calcula en la página.
- **Validated Only:** solo los que **tocan un nivel de referencia**. Agrega un contexto (un Volume Profile o un rango, con su POC, VAH y VAL) con «Add Reference Context»; el patrón cuenta si su mecha toca el nivel (el mínimo en uno alcista, el máximo en uno bajista) y la vela cierra de su lado, dentro de la **tolerancia de 1 %**.
- En la simulación, cada vela solo se valida con niveles que **ya estaban formados**.
- **Confianza mínima:** 60 %.

[captura ajustes-rechazos.png recorte=281,48,804,904 ancho=72% pie=«El modal de Rejection Patterns.»]

# Double Top/Bottom

[captura dtb.png recorte=200,40,1166,728 pie=«BTCUSDT 4h, agosto de 2025, con Double Top/Bottom encendido. Un patrón se ve como una línea entre los dos extremos con su flecha de entrada, cuando lo hay en la vista.»]

## La regla

- Busca en las últimas **50** velas dos extremos del mismo lado, cada uno el más alto (o bajo) de **5** velas a cada lado.
- Los dos a menos de **2 %** de precio entre sí, separados por **5 a 50** velas, sin que el precio haya roto más de **2 %** entre ellos.
- **Un rechazo en cada extremo** (encendido de fábrica): una de las cuatro velas de rechazo.
- **Validación posterior:** 5 velas con un movimiento de 0.5 % hacia el lado de la entrada.
- **Confianza** de 60 o más, con puntos por volumen y momento si se encienden (Volume y Momentum, apagados).

## Cuándo aparece

- Se calcula en el **backend** (`double_topbottom_detector.py`) con las velas de la simulación.
- Se muestra cuando cerró **la última vela que usa** (los 5 de cada extremo y la validación): aparece **varias velas después** del segundo extremo.
- Si llega uno mejor, el anterior queda visible solo hasta esa hora.
- Si la configuración no puede dar ningún patrón de un lado, el modal avisa: «Con esta configuración no saldrá ningún Double Top: …».

[captura ajustes-dtb.png recorte=281,48,804,904 ancho=72% pie=«El modal de Double Top/Bottom, con sus cinco pestañas.»]

| Pestaña | De fábrica |
|---|---|
| Pattern | Lookback 50, Candles Per Extreme 5, Price Margin 2 %, 5 a 50 velas entre extremos, Max Breakout 2 %, los cuatro rechazos |
| Volume | Filtros de volumen apagados |
| Momentum | Apagado (marubozu, soldados y cuervos, cuerpo grande) |
| Filters | Confianza 60, rechazo en los dos extremos, validación de 5 velas con 0.5 % |
| Visualization | Línea, flecha y etiqueta |

# Lo medido

| Qué | Resultado |
|---|---|
| Frecuencia en BTC (999 velas cerradas) | 18 % de las velas de 15m llevan un patrón; 17 % en 1h; 14.5 % en 4h. |
| Tras un patrón con volumen (z ≥ 2) | El movimiento siguiente fue **15 a 25 % más grande** que tras una vela cualquiera, pero **sin dirección**. |
| Patrones como entrada en 15m | Todas las variantes perdieron igual o más que el azar. |
| Tocar la EMA 14 o el VWAP 200 tras un patrón con volumen, 1h | No pasó su margen contra el azar. |
| Envolventes en la búsqueda genética | Las finalistas de la búsqueda «A» fueron todas envolventes y ninguna pasó a candidata. |

> [medido] Un rechazo avisa que viene movimiento, no hacia dónde. Ninguna variante le ganó al azar.

# Errores comunes y ficha

- **«Double Top/Bottom: calculando...»:** tarda; en 1m el envío al backend pesa cerca de 120 MB.
- **«El doble aparece unas velas después»:** se muestra al cerrar la última vela que usa.
- **«En Validated Only no sale nada»:** no hay contextos, o ninguno estaba formado en esa fecha.

| | Rejection Patterns | Double Top/Bottom |
|---|---|---|
| Qué marca | Martillo, estrella, envolvente (doji apagado) | Dos extremos parecidos con rechazo |
| Se sabe | Al cerrar la vela | Varias velas después del segundo extremo |
| De fábrica | Show All; tendencia previa de 5 velas; confianza 60 | 50 velas, margen 2 %, confianza 60 |
| Lo medido | Más movimiento, sin dirección | Sin ventaja |
