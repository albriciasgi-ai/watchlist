---
id: app1.of-elementos
app: app1
pantalla: app1:manual/orderflow
tipo: referencia
titulo: Elementos OF y la tabla de la vela
capitulo: 05 · Order flow
orden: 2
actualizado: 2026-12-04
captura: app1-of-elementos.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OrderFlowElementsIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/ofElements.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/OrderFlowElementsSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/of_elements.py
---

«Elementos OF» marca sobre las velas los elementos de los setups de Orderflows Unlocked (agotamiento, absorción, barridos, divergencias de delta…), detectados con los trades reales.
Debajo del precio pone la **tabla de la vela**: delta, Máx Δ, Mín Δ, Δ/Vol y delta acumulado del día. Son ayudas de lectura, no señales.

[marcas]
1. **Franjas, celdas y triángulos** sobre las velas: ▲ bajo una vela con elementos alcistas, ▼ sobre una con bajistas, y sus códigos desde 16 px por vela.
2. **La tabla de la vela:** su borde de arriba se arrastra para darle más alto.
3. **▲▼ del panel:** sube o baja la tabla entre los demás paneles.

## Encender los elementos

1. Elige el marco y pulsa **Indicadores**.
2. Marca **Elementos OF** (viene apagado).
3. Acerca el zoom: con más de 60 días a la vista no se piden. Los códigos salen desde 16 px por vela; el triángulo solo, desde 4 px.

> [nota] Necesita el almacén de trades de la moneda, igual que los footprints. Ver [Footprints sobre las velas](pagina:app1.of-footprints).

## Cómo leerlos

- **Franja** (VA, OG, EX, DT, SW, GR, BR…): una zona de precio que nace en la vela y sigue viva hasta que una vela posterior entra en ella. Se dibujan las 25 más recientes.
- **Celdas** (ZP, PD, IV, VL, SQ…): los niveles de la vela donde está el elemento, con su glifo.
- **Contorno** (DB, PW, VI): un recuadro sobre varias velas.
- **Tabla** (DV, XD, SM): se marca en la tabla, no sobre las velas, y no lleva triángulo.
- **El color** dice hacia dónde apuntan los elementos, no hacia dónde irá el precio. Una vela puede tener ▲ y ▼ a la vez.

## La tabla de la vela

| Fila | Qué es | Se resalta |
|---|---|---|
| Delta | compra − venta de la vela | relleno con XD (delta cerca de su extremo exacto) |
| Máx Δ / Mín Δ | lo más alto y lo más bajo que llegó el delta dentro de la vela, exacto | en ámbar con SM (el lado contrario apenas movió el delta) |
| Δ/Vol | delta sobre volumen | cuando es extremo (DV) |
| Δ acum. | delta acumulado del día UTC | |

Máx Δ y Mín Δ salen del almacén de flujo. Sin él, la tabla dice «Tabla de la vela · Máx y Mín Δ: falta el almacén de flujo de BTCUSDT para estas fechas» (con la moneda a la vista).

## Ajustar los elementos

1. En la lista de Indicadores, pulsa el ⚙ junto a **Elementos OF**. Se abre «Elementos Order Flow - BTCUSDT».
2. Enciende o apaga elementos, uno a uno o por grupo con **Todos** / **Quitar todos**.
3. **Aplicar y cerrar.** **Restablecer** vuelve a los de fábrica. **Setups (recetas)…** abre los [Setups de Order Flow](pagina:app1.of-setups).

[marcas app1-of-elementos-ajustes.png]
1. **Cómo se detectan:** velas marcadas, volumen mínimo de la vela y la absorción.
2. **Zonas:** franjas que siguen vivas hasta que el precio vuelve.
3. **Todos / Quitar todos** del grupo.
4. **Setups (recetas)…**
5. **Aplicar y cerrar.**

| Ajuste | De fábrica | Rango |
|---|---|---|
| Velas marcadas (%) | 5 | 1 a 20 |
| Volumen mínimo de la vela (×) | 2 | 0 a 10 |
| Absorción: segundo intento en (velas) | 10 | 1 a 50 |
| Franjas a la vez | 25 | 0 a 200 |
| Opacidad de las franjas (%) | 16 | 4 a 50 |
| Franjas, triángulos y tabla | encendidos | |
| EMA 14 («Momentum Strength») | apagada | |

**Encendidos de fábrica:** VA, OG, EX, DT, DD, AD, SW, VL, DB, DV, GR, BR, XD y SM (más AB, BL y LD, que solo existen en la suite). Los demás se encienden en el modal.

## Los elementos

Los grupos del modal: **Zonas**, **Giro en la zona**, **Continuación** y **Tabla de la vela**.

| Código | Elemento | Forma | En pocas palabras |
|---|---|---|---|
| VA | VA abandonada | franja | la vela siguiente no entra en el área de valor (70 %) |
| OG | Orderflows Gap | franja | dos áreas de valor sin solape, con hueco en ATR |
| AP / SL | POC alineado / POC Slingshot | franja | mismo POC en dos velas / dos velas del mismo color con el POC hacia atrás |
| RL | Absorción (varios intentos) | franja | segundo choque con un nivel ya intentado, con mucho volumen agresivo; la señal va en contra de los intentos. Idea del usuario, no del libro |
| EX | Exhaustion Print | franja | el lado pasivo del extremo casi en cero, solo en un swing |
| ZP / DT | Zero Print / Delta Tail | celdas / franja | 0 en una celda del inicio / mecha larga con el delta en contra |
| RS | Retail Suck | franja | el pasivo del extremo decrece tres niveles |
| DD / PD | Delta Divergence / Price Action Divergence | franja / celdas | extremo de 5 velas con delta del color / delta contra el color |
| IV | Inverse Imbalance | celdas | dos desequilibrios contrarios seguidos en la mitad lejana |
| AD | Acumulación/Distribución | franja | la mayor celda en el lado contrario, en el tercio del inicio |
| SW / VL / SQ | Market Sweep / Vertical Liquidity / Orderflows Sequencing | franja / celdas / celdas | rachas de niveles: sin contrapartida, con agresor grande, agresor creciente |
| DB / PW | Delta Breakout / POC Wave | contorno | salto de delta entre dos velas / tres velas como el libro |
| DV | Delta/Volume extremo | tabla | Δ/Vol a favor sobre el umbral |

**Con «vol.»** (solo en velas con volumen de 2 veces la mediana de las 20 anteriores; vienen apagados): OP Open POC, IR Imbalance Reversal, VD Volume Decline, ST Stacked Imbalance, VI Volume Imbalance (3 o más), RD Imbalance Reload, TP Thin Print.

**Con «flujo»** (necesitan el almacén de flujo): GR Orden grande, BR Barrido real (4 celdas o más), XD Extreme Delta (cierra en su extremo), SM Small Min/Max Delta.

**«libro: solo en la suite»:** AB, BL y LD salen del libro grabado de la suite. App 1 no tiene libro de sus fechas: nunca los muestra.

## Los avisos

- «Elementos OF: acerca el zoom (hasta 60 días a la vista)».
- «Elementos OF: menos de 30 días de historia, sin los elementos calibrados»: con poca historia antes de la fecha, solo salen los elementos sin umbral relativo.
- «Elementos OF: no se pudo leer el almacén de trades».

## Incluir un elemento en el análisis de una orden

1. Con el cursor de selección, haz clic sobre una franja, celda o triángulo.
2. Se abre el menú «Incluir en el análisis» con lo que hay en ese punto.
3. Elige lo que quieres que quede en el Observador con esa orden.

## Errores comunes

- **Leer el ▲ como «compra aquí»:** dice que los elementos de la vela son alcistas, no que el precio subirá.
- **Esperar BR y GR entre el 07/12/2021 y el 19/12/2022:** Bybit publicó esos días la hora en segundos y no se pueden separar órdenes; el delta exacto sí vale.
- **Bajar «Velas marcadas» esperando más marcas:** es al revés; menos por ciento es más exigente.

## Cómo funciona por dentro

- La detección corre en el backend (`backend/of_elements.py`) con los trades del almacén, a un step de análisis fijo por marco, sin agrupar niveles.
- **Umbrales relativos:** cada día se calculan con las velas de los 30 días anteriores (nunca el día en curso), para que cada elemento marque cerca del 5 % de las velas. Con menos de 100 velas de historia no hay umbral.
- **Nada del futuro:** cada elemento trae la hora en que se conoce. La VA abandonada se conoce al cerrar la vela siguiente; el Exhaustion Print, al cerrar la segunda. Las franjas se cortan con las velas ya conocidas.
- **Por adelantado al reproducir:** pide 400 velas hacia adelante (hasta 1,600 y 30 días); el dibujo solo muestra lo ya conocido.
- **Flujo:** `OrderFlowData/flow/<MONEDA>/<año>/`, armado desde los trades. Una orden agresiva son los trades seguidos del mismo lado en el mismo instante.
- Los ajustes viven en el navegador (`of_elements_settings_<MONEDA>`) y valen para todos los marcos.
- La EMA 14 se colorea si su pendiente pasa de 0.25 ATR en 3 velas.

> [cuidado] Ningún elemento está validado como señal contra el azar. Las reglas salen de leer las láminas del libro y de calibrarlas en BTC; para saber si algo sirve está el backtesting global.

[ficha]
- «Elementos OF» viene apagado; hasta 60 días a la vista.
- Umbral: 5 % de las velas, con los 30 días anteriores.
- «vol.»: volumen 2x la mediana de 20 velas.
- La tabla: Delta, Máx Δ, Mín Δ, Δ/Vol y Δ acumulado del día.
- Ayuda de lectura, no señal.
