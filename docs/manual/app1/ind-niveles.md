---
id: app1.ind-niveles
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: VWAP y niveles (VWAP, S&R, S&R v2, swings, rangos, EMA y FVG)
capitulo: 04 · Indicadores
orden: 3
actualizado: 2026-12-04
captura: app1-ind-niveles.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/VWAPIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/SupportResistance2Indicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/swingLevels.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/HorizontalRangesIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/FVGIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/EMAIndicator.js
---

Los indicadores de esta familia dibujan **líneas y zonas de precio** sobre las velas: el precio medio por volumen (VWAP), soportes y resistencias, swings, rangos, medias y huecos.
Para las sesiones con su perfil, ver VP Periodic en [Volumen y perfil](pagina:app1.ind-volumen).

[marcas]
1. **Botón VWAP:** ajustes del VWAP.
2. **Botón S&R:** ajustes de Support & Resistance (el viejo, no el v2).
3. **Botón Rangos:** ajustes de Range Detection.
4. **El gráfico** con VWAP y sus bandas, S&R v2 y las EMA.

## VWAP

El precio medio ponderado por volumen, con bandas de desviación a ±1, ±2 y ±3 σ.

[marcas app1-ind-niveles-vwap.png]
1. **Tipo de VWAP:** «Session - Reinicia diariamente» (a la «Hora de reinicio (UTC)»), «Rolling - Ventana móvil (CONFIGURABLE)» (de 5 a 200 velas) o «Anchored - Desde fecha fija».
2. **La casilla de alcance:** marcada dice «🌐 Modificando preset GLOBAL (todas las monedas)» («Los cambios se aplicarán a todas las monedas que no tengan overrides»); sin marcar, «✏️ Modificando solo BTCUSDT». Una moneda con ajuste propio dice OVERRIDE y trae «🔄 Reset to Global».
3. **Presets Personalizados:** guardar la configuración con un nombre y volver a cargarla.

Valores de fábrica: **Rolling de 200 velas**, bandas encendidas (1, 2 y 3 σ), «Ajuste para crypto (1.15x volatilidad)» encendido. BandWidth, BBWP y TTM Squeeze vienen apagados; se encienden con las bandas a la vista.

## Support & Resistance y S&R v2

- **Support & Resistance** (el de siempre): niveles por pivotes con volumen alto (z-score). Verde: soporte; rojo: resistencia; morado: consolidación. Ajustes en inglés: Historical Days **90**, Z-Score Threshold **1.0**, Z-Score Period **50**, Left/Right Bars **12**, Min Touches **2**, Cluster Distance **0.5%**, Max Levels **20**. Botones **Reset to Default** y **Apply & Close**.
- **S&R v2:** el mapa de los swings que el precio no ha superado. Un nivel vale hasta que **una vela cierra** más allá de todos sus toques; una mecha no lo rompe. Línea sólida: activo; punteada: roto hace poco. Fábrica: Swing Bars **5**, Price Range **10%**, Cluster Distance **0.3%**, Min Touches **1**, Max Levels **5** por lado, Min Volume Z-Score **0** (sin filtro), Volume Lookback **50**.

> [cuidado] El propio modal de S&R v2 lo dice: «Es un mapa de estructura: medido en BTC, estos niveles no aguantan más que un precio al azar».

## Swing Detector

Flechas en los máximos y mínimos confirmados.

- **Swing Bars (N-bar pivot):** **5** velas a cada lado (de 2 a 15). Un swing aparece cuando ya cerraron sus 5 velas de la derecha.
- **Dirección:** BOTH (de fábrica), LONG (solo mínimos) o SHORT (solo máximos).
- **Filtro de Volumen:** Min Z-Score **0**, Lookback Bars **20**.
- **Filtro VWAP** (apagado; requiere el VWAP encendido): solo dentro de los rectángulos dibujados; cerca de las bandas de abajo deja solo LONG, cerca de las de arriba solo SHORT.

## Rangos: Range Detection y Rangos horizontales

- **Range Detection** (botón **Rangos**): «Habilitar detección automática de rangos». Detecta consolidaciones por ATR y les crea un Volume Profile. Fábrica: Longitud Mínima del Rango **20** velas, Multiplicador ATR **1.0**, Período ATR **200**, Máximo velas fuera **5**. Solo analiza velas cerradas al abrir o aplicar el modal.
- **Rangos horizontales** (desde la lista): cajas de rango con los detectores de la pestaña Régimen. Método de fábrica: **Eficiencia con caja**; hay otros siete (Range Detection de App 1, TTM Squeeze, BBWP, VP progresivo, ADX bajo, Eficiencia baja y BandWidth del VWAP), cada uno con su calificación medida.

[marcas app1-ind-niveles-rangos.png]
1. **Método:** con su explicación y su calificación J en 4h («0 es azar»).
2. **Rango mayor:** une las cajas en un rango más largo, en naranja (apagado de fábrica).
3. **Perfil de volumen:** un perfil por rango (apagado), real si el almacén cubre todo el rango.
4. **Aplicar y cerrar.**

La caja va punteada hasta la vela en que se supo y marcada desde ahí.

## EMA

Medias exponenciales del cierre. De fábrica tres líneas: **20, 50 y 200** velas. Hasta **6** líneas, de 2 a 400 velas, con «+ Otra EMA». Es la misma EMA del backtesting global y de la cocina.

## FVG

Fair value gaps abiertos: el hueco entre la vela 1 y la 3 de un movimiento de tres velas.

- **Tamaño mínimo:** **0.03%** del precio («La regla del laboratorio usa 0.03%.»).
- **Cuándo deja de estar abierto:** «Se recorta con cada vela y termina al llenarse» (de fábrica), «Termina al primer toque» o «Conserva su tamaño hasta que el precio lo cruce».
- **Edad máxima:** 0 (sin límite). **Velas antes de la vista donde se buscan:** 300.

## Errores comunes

- **Cambié el VWAP en una moneda y cambió en otra:** estaba en «Modificando preset GLOBAL».
- **El Swing Detector no marca el último máximo:** necesita sus velas de la derecha cerradas.
- **El botón «Rangos» abre otra cosa:** es Range Detection; Rangos horizontales está en la lista.

## Cómo funciona por dentro

- **VWAP:** en la simulación no pide nada al backend; cada vela cerrada usa su punto y la vela en formación, lo ocurrido hasta ese momento. Ajustes en `vwap_settings_<símbolo>` y, para todas las monedas, `vwap_settings__todas`; los presets en `vwap_custom_presets`.
- **Support & Resistance:** en la simulación se calcula en la página con las velas conocidas; nunca pide al backend los niveles de hoy. Ajustes en `support_resistance_config_<símbolo>`.
- **S&R v2:** `swingLevels.js`; ajustes en `support_resistance_2_config_<símbolo>`.
- **EMA** y **FVG:** `ema_settings_<símbolo>` y `fvg_settings_<símbolo>`.

> [cuidado] Ninguno de estos niveles es una señal validada. Medido en el backtesting global, en 1h: tocar la EMA 14 o el VWAP 200 tras un patrón con volumen no pasó su margen contra el azar.

[ficha]
- VWAP de fábrica: Rolling de 200 velas, bandas 1-2-3 σ.
- S&R v2: un nivel cae con un cierre, no con una mecha; no aguanta más que el azar.
- Swing: 5 velas a cada lado; aparece 5 velas después.
- EMA: 20, 50 y 200. FVG: 0.03%, se recorta.
