---
id: app1.ind-patrones
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: Patrones (Rejection Patterns y Double Top/Bottom)
capitulo: 04 · Indicadores
orden: 4
actualizado: 2026-12-04
captura: app1-ind-patrones.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/RejectionPatternIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/candlePatterns.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/RejectionPatternSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/DoubleTopBottomIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/DoubleTopBottomSettings.jsx
---

Dos indicadores marcan formas del precio: **Rejection Patterns** (velas de rechazo: martillo, estrella fugaz, envolvente y doji) y **Double Top/Bottom** (dos extremos parecidos con rechazo).
Los dos vienen apagados y sus ajustes están en inglés.

[marcas]
1. **Botón Rechazos:** ajustes de Rejection Patterns.
2. **Botón DTB:** ajustes de Double Top/Bottom.
3. **El gráfico** con los patrones de vela y un doble techo o suelo con su línea y su flecha de entrada.

## Rejection Patterns

[marcas app1-ind-patrones-rechazos.png]
1. **Visualization Mode:** «📊 Show All Patterns» (todos los detectados, sin contexto; de fábrica) o «✓ Validated Only» (solo los que tocan un nivel de referencia).
2. **Patterns to Detect:** 🔨 Hammer, ⭐ Shooting Star y 📦 Engulfing encendidos; 🎯 Doji apagado. Mecha mínima del martillo y la estrella: 2 cuerpos.
3. **Reference Contexts for Validation:** los perfiles o rangos contra los que se valida («➕ Add Reference Context»). Sin ellos, «⚠️ No reference contexts configured.»
4. **Filters & Confidence:** confianza mínima **60%**, tolerancia de proximidad **1%** y la tendencia previa (5 velas).

### La regla de cada forma (rango = máximo − mínimo)

- **Doji:** cuerpo de hasta 5% del rango.
- **Martillo:** cuerpo de hasta 33% del rango, mecha de abajo de al menos 2 cuerpos y la de arriba de hasta 10% del rango. La **estrella fugaz**, al revés.
- **Envolvente:** colores opuestos, la vela anterior con cuerpo de al menos 10% de su rango, la actual de al menos 30%, más grande y cubriéndola. Un empate en un borde vale.
- Una vela lleva a lo sumo un patrón: doji, si no envolvente, si no martillo o estrella.
- **Tendencia previa** (de fábrica sí): un patrón alcista pide que el cierre anterior esté bajo el de 5 velas antes; uno bajista, sobre él.
- **Volumen** («📊 Volume Z-Score Filter (Advanced)», apagado): z-score del volumen de la vela contra las 20 anteriores, mínimo 1.0 σ.

Solo se marcan **velas cerradas**.

### Validated Only

1. Agrega un contexto: un Volume Profile o un rango, con su POC, VAH y VAL.
2. Elige **✓ Validated Only**.
3. El patrón cuenta si su mecha toca el nivel (el mínimo en uno alcista, el máximo en uno bajista) y la vela cierra de su lado.

En la simulación, cada vela solo se valida con niveles que ya estaban formados: el modal lo dice («En backtesting cada vela solo se valida con niveles que ya estaban formados.»).

## Double Top/Bottom

Dos máximos (o mínimos) parecidos, con un patrón de rechazo en cada uno, y una flecha de entrada.

El modal tiene cinco pestañas: **Pattern**, **Volume**, **Momentum**, **Filters** y **Visualization**.

Valores de fábrica:

- **Pattern:** Lookback Candles **50**, Candles Per Extreme **5**, Price Margin **2%**, entre extremos de **5 a 50** velas, Max Breakout **2%**; los cuatro rechazos encendidos.
- **Volume:** filtro de volumen y de volumen alto en los extremos, apagados.
- **Momentum:** apagado (marubozu, soldados y cuervos, cuerpo grande).
- **Filters:** confianza mínima **60**, «Require Rejection at Both Extremes» encendido, validación posterior de 5 velas con 0.5% de movimiento.

Si la configuración no puede dar ningún patrón de un lado, el modal avisa: «Con esta configuración no saldrá ningún Double Top: …» y dice qué encender.

## Errores comunes

- **Double Top/Bottom tarda:** dice «Double Top/Bottom: calculando...». En 1m el envío al backend pesa cerca de 120 MB; en 15m, unos 20 MB.
- **Un patrón doble aparece unas velas después:** se muestra cuando cerró la última vela que usa (los 5 de cada extremo y la validación posterior).
- **En Validated Only no sale nada:** no hay contextos de referencia agregados, o ninguno estaba formado todavía en esa fecha.

## Cómo funciona por dentro

- La regla de las velas está en `candlePatterns.js` (página) y `backend/candle_patterns.py` (servidor), línea por línea iguales.
- Show All Patterns calcula en la página; Validated Only envía al backend las velas cerradas visibles y las anteriores que hacen falta, hasta 1,500, una petición a la vez.
- Double Top/Bottom se calcula en el backend (`double_topbottom_detector.py`) con las velas de la simulación. Si llega uno mejor, el anterior queda visible solo hasta esa hora.
- Ajustes: `rejection_pattern_config_<símbolo>` y `double_topbottom_config_<símbolo>`.
- **Medido en BTC** con 999 velas cerradas: el 18% de las velas de 15m lleva un patrón; el 17% en 1h y el 14.5% en 4h. En cripto el envolvente es frecuente porque cada vela abre en el cierre anterior.

> [cuidado] Tras un patrón con volumen (z ≥ 2) el movimiento siguiente fue 15 a 25% más grande que tras una vela cualquiera, pero **sin dirección**. En 15m todas las variantes perdieron igual o más que el azar. No son señales validadas.

[ficha]
- Rechazos: martillo, estrella y envolvente encendidos; doji apagado.
- Show All Patterns de fábrica; Validated Only pide contextos.
- Solo velas cerradas, con tendencia previa de 5 velas.
- Double Top/Bottom: 50 velas, margen 2%, confianza 60.
- Ninguno le ganó al azar.
