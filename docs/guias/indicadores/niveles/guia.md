---
titulo: Niveles
subtitulo: EMA, FVG, Support & Resistance, S&R v2, Swing Detector, Range Detection y Rangos horizontales: cómo arma cada uno sus niveles y zonas, cuándo se sabe cada uno, cómo leerlos y lo que se ha medido. El VWAP tiene su propia guía.
cubre: Guía 2 de 10 · Indicadores: EMA, FVG, Support & Resistance, S&R v2, Swing Detector, Range Detection y Rangos horizontales.
archivo: GUIA_NIVELES.pdf
actualizado: 2026-12-04
---

# Siete formas de marcar niveles

| Indicador | Qué marca | Se sabe |
|---|---|---|
| **EMA** | Medias exponenciales del cierre (20, 50 y 200) | Al cerrar la vela |
| **FVG** | Huecos que dejan tres velas seguidas | Al cerrar la tercera vela |
| **Support & Resistance** | Niveles por pivotes con volumen alto | Al confirmarse el pivote |
| **S&R v2** | Los swings que el precio no ha superado | Al confirmarse el swing |
| **Swing Detector** | Máximos y mínimos confirmados | 5 velas después |
| **Range Detection** | Consolidaciones por ATR, con su perfil | Al cerrar el rango |
| **Rangos horizontales** | Cajas de rango con los detectores de la pestaña Régimen | Punteadas hasta que se supo |

> [clave] Todos se calculan con las velas ya cerradas de la simulación: ninguno ve el futuro. Los que necesitan velas a la derecha (un swing, un pivote, una caja) aparecen **tarde**, y lo dibujan punteado o desde que se supo.

# EMA y FVG

[captura ema-fvg.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 5 de marzo de 2026: las EMA de 20, 50 y 200 y los FVG abiertos.»]

## EMA

- **Media exponencial del cierre:** `EMA = cierre × k + EMA anterior × (1 − k)`, con `k = 2 ÷ (N + 1)`.
- De fábrica **20, 50 y 200** velas; hasta **6** líneas, de 2 a 400 velas, con «+ Otra EMA».
- Es la misma EMA del backtesting global y de la cocina (ajustes en `ema_settings_<moneda>`).

## FVG (fair value gap)

[esquema fvg.svg]

- **El hueco entre la vela 1 y la 3** de un movimiento de tres velas: en una subida, entre el **máximo de la vela 1** y el **mínimo de la vela 3**; en una bajada, al revés. La vela 2 es la que «dejó el hueco».
- **Tamaño mínimo:** **0.03 %** del precio («la regla del laboratorio»).
- **Cuándo deja de estar abierto** (de fábrica, «Se recorta con cada vela y termina al llenarse»): cada vela que entra lo achica hasta donde llegó; cuando se llena entero, se termina. Otras opciones: «Termina al primer toque» o «Conserva su tamaño hasta que el precio lo cruce».
- **Edad máxima:** 0 (sin límite). **Busca** 300 velas antes de la vista.

[captura ajustes-fvg.png recorte=281,48,804,904 ancho=60% pie=«El modal del FVG.»]

# Support & Resistance y S&R v2

## Support & Resistance (el de siempre)

[captura sr.png recorte=200,40,1166,728 pie=«Support & Resistance: verde soporte, rojo resistencia, morado consolidación.»]

- Niveles en **pivotes** (12 velas a cada lado) que tuvieron **volumen alto**: z-score de 1.0 o más sobre 50 velas.
- Se agrupan los pivotes a **0.5 %** o menos y cuenta los toques (mínimo **2**); hasta **20** niveles, en **90** días.
- **Verde:** soporte. **Rojo:** resistencia. **Morado:** consolidación (el precio está en medio).
- En la simulación se calcula en la página con las velas conocidas; nunca pide al backend los niveles de hoy.

## S&R v2

[captura sr2-swing.png recorte=200,40,1166,728 pie=«S&R v2 con el Swing Detector: los swings que siguen sin superarse, y las flechas de los máximos y mínimos confirmados.»]

- **El mapa de los swings no superados:** cada swing (5 velas a cada lado) es un nivel mientras **ninguna vela haya cerrado más allá de todos sus toques**. Una mecha **no** lo rompe.
- **Línea sólida:** activo. **Punteada:** roto hace poco.
- Se agrupan los swings a **0.3 %**; hasta **5** niveles por lado, a menos de **10 %** del precio.

> [medido] El propio modal lo dice: «Es un mapa de estructura: medido en BTC, estos niveles no aguantan más que un precio al azar».

# Swing Detector

- **Flechas** en los máximos y mínimos con **5 velas** a cada lado más bajas (o más altas). Aparece cuando **cerraron sus 5 velas de la derecha**: 5 velas tarde.
- **Dirección:** BOTH, LONG (solo mínimos) o SHORT (solo máximos).
- **Filtro de volumen:** z-score mínimo 0 (sin filtro) sobre 20 velas.
- **Filtro VWAP** (apagado; necesita el VWAP): solo dentro de los rectángulos dibujados; cerca de las bandas de abajo, solo LONG; de las de arriba, solo SHORT.

> [trampa] El último máximo de la pantalla casi nunca tiene flecha: le faltan sus 5 velas de la derecha. Si la tuviera, sería mirar el futuro.

# Range Detection y Rangos horizontales

[captura rangos.png recorte=200,40,1166,728 pie=«BTCUSDT 4h, agosto de 2025: las cajas de Rangos horizontales (Eficiencia con caja) y los rangos de Range Detection.»]

## Range Detection (botón «Rangos»)

- Detecta **consolidaciones por ATR:** al menos **20** velas dentro de una franja de **1.0 × ATR de 200**, con a lo sumo **5** velas fuera. Les crea un Volume Profile.
- Analiza las velas cerradas al abrir o aplicar el modal.

## Rangos horizontales

- Cajas de rango con los **detectores de la pestaña Régimen**. Método de fábrica: **Eficiencia con caja** (la caja nace cuando la eficiencia del precio de 20 velas baja de 0.2 y termina si cierra a 0.5 ATR fuera o la eficiencia pasa de 0.5).
- Otros siete métodos: Range Detection de App 1, TTM Squeeze, BBWP, VP progresivo, ADX bajo, Eficiencia baja y BandWidth del VWAP. Cada uno muestra su **calificación J** en 4h («0 es azar»).
- **Rango mayor** (apagado): une las cajas en un rango más largo, en naranja. **Perfil de volumen** (apagado): uno por rango, real si el almacén cubre el rango.
- La caja va **punteada hasta la vela en que se supo** y marcada desde ahí.

[captura ajustes-rangos.png recorte=281,48,804,904 ancho=72% pie=«El modal de Rangos horizontales, con la calificación de cada método.»]

# Lo medido

| Qué | Dónde | Resultado |
|---|---|---|
| S&R v2: ¿los niveles aguantan? | BTC | No más que un precio al azar. |
| Tocar la EMA 14 o el VWAP 200 tras un patrón con volumen | Backtesting global, 1h | No pasó su margen contra el azar. |
| FVG a mercado (hueco ≥ 0.3 ATR, 1.5 ATR, 3R), 4h | Fases 1 y 2 (19/11) | Fase 1 +0.26 R; fase 2 +0.13 R con ventaja que **toca el cero**: no pasa. |
| B5: FVG nuevo + EMA 50 + OI subiendo | Fases 1 a 3 (20/11) | Pasó la fase 2 (+0.20 R) y **cayó en la fase 3** (−0.03 R). |
| FVG como zona que aguanta | Estudio del libro (27/11) | No aguanta más que el azar del mismo ancho (corregido un sesgo que lo inflaba 18 a 26 puntos). |
| Ruptura de caja con EMA 200 y CVD, 4h | Fases 1 a 3 | Pasó la fase 2 en 50 monedas y **cayó en la fase 3**. |
| Detectores de rango | Pestaña Régimen | Cada método tiene su calificación J; sirven para **saber si hay rango**, no para entrar. |

> [medido] Los niveles ordenan el gráfico, pero ninguno tuvo una ventaja que sobreviviera a los datos nuevos (fase 3). Úsalos como mapa.

# Dónde más se usa, errores comunes y ficha

- **La cocina:** EMA (varios periodos), FVG, Swing, S&R y las cajas como bloques, con los ajustes del modal.
- **Backtesting global:** los elementos FV (FVG), SP (swing) y las cajas (BX y bordes), y la EMA como filtro.
- **Niveles con papel:** cualquier nivel dibujado por un indicador se puede elegir para el análisis de una orden.

## Errores comunes

- **«El Swing no marca el último máximo»:** le faltan sus velas de la derecha.
- **«El botón “Rangos” abre otra cosa»:** es Range Detection; Rangos horizontales está en la lista.
- **«El FVG se achicó»:** es el modo de fábrica: se recorta con cada vela que entra.

## Ficha

| | |
|---|---|
| EMA | 20, 50, 200; hasta 6 líneas |
| FVG | Hueco vela 1 a vela 3 ≥ 0.03 %; se recorta y termina al llenarse |
| S&R | Pivotes de 12 velas con volumen (z ≥ 1); 90 días |
| S&R v2 | Swings no superados; un cierre lo rompe, una mecha no |
| Swing | 5 velas a cada lado; aparece 5 velas después |
| Rangos | Eficiencia con caja de fábrica; 8 métodos con su J |
| Lo medido | Ninguno con ventaja sostenida |
