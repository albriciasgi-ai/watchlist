---
titulo: Contexto OI
subtitulo: El indicador que junta el open interest, el delta y el volumen con las liquidaciones: ¿el movimiento tiene posiciones nuevas detrás? ¿alguien acaba de ser sacado a la fuerza? Cómo lo calcula, cómo leerlo y qué falta medir.
cubre: Guía de indicadores · Contexto OI: modo respaldo, modo liquidación, tarjeta «Contexto ahora», señales ámbar con su zona y su detalle.
archivo: GUIA_CONTEXTO_OI.pdf
actualizado: 2026-12-04
---

# Qué responde

El **Contexto OI** junta tres lecturas que ya existían por separado (el interés abierto, el delta y el volumen) con las **zonas de liquidaciones** y los **iguales del SMC**, para responder dos preguntas sobre cada vela:

1. **¿El movimiento tiene respaldo?** Es decir, ¿entran posiciones nuevas a favor, con compra o venta agresiva y con volumen creciendo? (modo **respaldo**, verde o rojo).
2. **¿Alguien acaba de ser liquidado, y dónde?** Una caída brusca del OI con delta y volumen extremos, en una zona donde ya se liquidó mucho dinero o barriendo unos iguales (modo **liquidación**, ámbar y numerado).

> [clave] El indicador **no da entradas**: da contexto. Todavía no está medido contra el azar (capítulo 6). Viene apagado de fábrica y está en App 1, el 2.º gráfico, el backtesting global, la suite y la app 15.

[esquema modos.svg]

# Modo 1: respaldo

## La regla

| Pieza | Condición (de fábrica) |
|---|---|
| **OI sube** | En las últimas **6** velas, el OI sube más de **0.1 %** y su pendiente (regresión lineal) es positiva. |
| **Delta a favor** | La suma del delta de esas 6 velas va hacia el **mismo lado** que el precio (cierre de ahora contra el de hace 6 velas). |
| **Volumen creciendo** | El volumen promedio de las **3** últimas velas supera en **5 %** al de las 3 anteriores. Es el filtro («Pedir el volumen», encendido). |

- **Verde:** las tres, con delta positivo (entran compradores agresivos con posiciones nuevas).
- **Rojo:** las tres, con delta negativo.
- **Tenue:** el OI y el delta sí, pero sin el volumen.
- **Gris:** sin respaldo.

## En el gráfico

[captura respaldo.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 5 de marzo de 2026: la subida del 4 de marzo con respaldo (verde) en la barra de abajo y el histograma del OI.»]

- **La barra de confluencia** (la tira de abajo): el estado de cada vela, verde, rojo, tenue o gris; ámbar en las liquidaciones.
- **El histograma**: el cambio del OI de cada vela, con los mismos colores.
- Las dos partes se encienden y apagan por separado; con las dos apagadas el panel desaparece y el precio gana ese alto.

> [nota] A diferencia del panel Open Interest, el Contexto OI toma el OI **al cierre** de cada vela (el dato de 5 minutos en la hora de cierre; si la vela sigue abierta, el último conocido). Por eso **no tiene la vela de atraso** que explica la guía de Interés abierto: la caída del OI aparece en la vela en que ocurrió.

# Modo 2: liquidación

## La vela candidata

En una vela, a la vez:

- el OI **cae** más de **3 veces** su cambio medio (en valor absoluto) de las **20** velas anteriores;
- el **delta** pasa de **2 veces** su media;
- el **volumen** pasa de **2.5 veces** su media.

**El signo del delta dice quién salió:**

- **delta positivo:** compras a mercado mientras el OI cae: se **liquidan cortos**. Lectura **bajista** (se acabó el combustible de la subida);
- **delta negativo:** se **liquidan largos**. Lectura **alcista**.

## Dónde vale: las condiciones

La candidata solo sale como **señal ámbar** si cumple las condiciones marcadas. De fábrica, **cualquiera** de estas dos:

1. **En una zona de liquidaciones:** la mecha toca (con **0.1 %** de margen) una zona del indicador **Liquidaciones**, la que dibujaría a la hora de la vela, solo con lo ya conocido (se carga aunque Liquidaciones esté apagado); o, en vivo en la suite, una franja de **Liquidaciones Hyperliquid** del mismo lado.
2. **Barriendo iguales del SMC:** la vela (o la anterior) barre unos iguales del SMC del lado liquidado: **EQH** si se liquidan cortos, **EQL** si largos. Con los ajustes de iguales de la Estructura SMC de la moneda, aunque esté apagada.

- También se puede marcar **«barriendo un swing»** (5 velas a cada lado, hasta **150** velas atrás, que nadie había superado) y pedir **todas** en vez de cualquiera.
- Con zona **y** SMC a la vez, el número lleva un **aro**.
- Sin ninguna condición marcada, sale siempre, tenue.

> [nota] La condición de zonas se agregó el 04/12 a pedido tuyo («el de liquidaciones no es tan efectivo»): antes salían demasiadas señales ámbar. En la prueba del 10/10/2025, en 15m, salieron 9 señales ese día: las zonas cerca del precio son varias y angostas, y un día violento toca muchas.

## En el gráfico

[captura vista.png recorte=200,40,1166,728 pie=«BTCUSDT 15m, simulación iniciada el 11/10/2025: la caída del 10 de octubre con sus señales ámbar 2 a 8, sus zonas de Liquidaciones (Coinalyze) y el EQL del SMC barrido.»]

[marcas]
1. **La tarjeta «Contexto ahora»** (arriba a la izquierda): el estado de la última vela cerrada a la vista («Sin respaldo · 1/3») con ✓ o ✗ del OI, el delta y el volumen; debajo, las dos últimas liquidaciones a la vista con su zona y su fuente («7. Liq. de largos · en zona 61.9M de Liquidaciones (Coinalyze) · hace 31 velas»).
2. **Los números ámbar:** el mismo número en el precio, en el histograma y en la tarjeta. El **2** lleva aro: cumplió zona y SMC.
3. **La zona que mandó**, punteada en ámbar desde que nació hasta unas velas después de la señal, con su etiqueta («6, 7 · Liquidaciones (Coinalyze) · 61.9M en 30 d»), y la línea de los iguales del SMC barridos («2 · EQL del SMC»).

# El detalle de una señal

Un **clic en un número ámbar** abre su detalle:

[captura detalle.png recorte=900,315,466,453 ancho=75% pie=«El detalle de la señal 7: la vela de las 16:00 del 10 de octubre de 2025.»]

- **Arriba:** la hora, el lado y la lectura («se liquidaron largos · lectura alcista»); la caída del OI, el delta y el volumen («OI −7.52 % · Δ −2.7K · vol 7.4×»); la zona (monto, días, fuente y precios); el barrido del SMC o el swing, y qué condiciones cumplió («Condiciones (cualquiera): zona ✓ · SMC ✗»).
- **La tabla:** las **5 velas antes** y **hasta 5 después** (solo las ya conocidas y a la vista), con su cambio, el volumen en veces la media de las 20 velas antes de la señal, el delta, el cambio del OI y el estado.
- **«Incluir en el análisis…»** abre el menú de siempre de ese punto.
- Con fecha oculta, las horas salen como «Día 3 14:30» y no se nombra la fuente.

> [nota] En la tabla del ejemplo se ve el desplome en tres velas: −5.46 %, −7.52 % y −15.84 % de OI entre las 15:45 y las 16:15, con 5.8, 7.4 y 15.3 veces el volumen normal. La señal 7 es la del medio; la 8, la siguiente.

# Los ajustes

[captura ajustes.png recorte=281,48,804,904 ancho=72% pie=«El modal del Contexto OI (⚙️ en la lista de Indicadores).»]

| Grupo | Ajuste | De fábrica | Límites |
|---|---|---|---|
| Respaldo | Velas de la ventana | 6 | 3 a 30 |
| | Subida mínima del OI | 0.1 % | 0 a 5 |
| | Velas del volumen / cuánto más | 3 / 1.05× | 2-10 / 1-3 |
| | Pedir el volumen | sí | |
| Liquidación | Velas de referencia | 20 | 10 a 100 |
| | Caída del OI / delta / volumen | 3× / 2× / 2.5× | 1.5-10 / 1-10 / 1-10 |
| Dónde | En zona de liquidaciones / iguales del SMC / swing | sí / sí / no | |
| | Combinar | cualquiera | o todas |
| | Zonas de Liquidaciones / franjas de Hyperliquid | sí / sí | |
| | Margen de la mecha | 0.1 % | 0 a 1 |
| | Swing: velas a cada lado / hasta / margen | 5 / 150 / 0.15 % | 2-15 / 20-500 / 0-2 |
| Dibujo | Barra, histograma, tarjeta, números, zonas | todos encendidos | |

Valen para todos los marcos de la moneda y se guardan en el navegador.

# Lo que falta medir y las trampas

## Lo medido

> [medido] **Nada todavía.** Es contexto, no una señal. Lo que existe son las piezas por separado: el OI sostenido modula +0.05 R en rupturas y giros, pero ninguna regla con OI ni con zonas de liquidaciones le ganó al azar (guías de Interés abierto y Liquidaciones). La forma de saber si el Contexto OI suma es llevarlo al backtesting global con una hipótesis fijada antes.

## Trampas

> [trampa] **El delta estimado puede ir al revés.** El delta es el real solo con **Order Flow** encendido y footprints en todas las velas de la ventana; si no, es el estimado por el color de la vela y la tarjeta dice «(estimado)». Una vela de barrido con mecha larga puede salir con el signo invertido y cambiar el lado de la liquidación. Para el modo liquidación, enciende Order Flow.

> [trampa] **En 1m y 5m casi no salen liquidaciones:** el OI viene cada 5 minutos, así que la caída dentro de la vela no se ve.

> [trampa] **Hyperliquid no cuenta en la simulación:** su mapa es el de ahora; solo sirve para las últimas velas en vivo, en la suite.

> [trampa] **Un día violento toca muchas zonas:** las señales se amontonan (9 el 10/10/2025 en 15m). Mira el detalle de cada una antes de leerlas como nueve eventos distintos.

## Errores comunes

- **«Está encendido pero no veo su panel»:** apagaste la barra y el histograma; enciende al menos uno.
- **«Sin datos de OI para estas velas»:** la fecha está fuera del OI guardado de la moneda.
- **«No sale ninguna señal ámbar»:** necesita una zona o un barrido del SMC. Liquidaciones tiene datos desde julio de 2021 y en las monedas con Coinalyze. Marca también el swing, o ninguna condición.

# Ficha

| | |
|---|---|
| Respaldo | OI sube en 6 velas (> 0.1 %), delta del lado del precio, volumen 5 % arriba: verde o rojo; tenue sin volumen |
| Liquidación | OI cae > 3× su cambio medio, delta > 2×, volumen > 2.5× (20 velas); delta + cortos (bajista), − largos (alcista) |
| Dónde | En zona de Liquidaciones o Hyperliquid, o barriendo iguales del SMC (cualquiera); aro si las dos |
| Se ve | Barra y histograma abajo, tarjeta «Contexto ahora», números ámbar, la zona que mandó, detalle con un clic |
| OI | Al cierre de cada vela: sin la vela de atraso del panel Open Interest |
| Lo medido | Sin medir todavía |
