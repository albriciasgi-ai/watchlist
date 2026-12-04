---
id: app1.ind-oi
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: Interés abierto (Open Interest y OI-Volume Confluence)
capitulo: 04 · Indicadores
orden: 8
actualizado: 2026-12-04
captura: app1-ind-oi.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OpenInterestIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OIVolumeConfluenceIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/OIVolumeConfluenceSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/oi_store.py
---

El interés abierto (OI) es cuántos contratos siguen abiertos. Si sube, entra dinero nuevo; si baja, se cierran posiciones.
**Open Interest** dibuja cómo cambia vela a vela, y **OI-Volume Confluence** marca las velas en que el OI y el delta del volumen se mueven fuerte y del mismo lado. Los dos vienen encendidos.

[marcas]
1. **Panel Open Interest:** en modo Histogram, una barra por vela con el cambio del OI; abajo, el último cambio y el OI total («Δ +120 · OI 85,000»).
2. **Panel OI-Volume Confluence:** barras verdes (los dos suben) o rojas (los dos bajan); los grupos de 3 o más llevan su «3x».
3. **Botón OI-Vol:** ajustes de la confluencia.

## Los tres modos del Open Interest

[marcas app1-ind-oi-modo.png]
1. **El selector junto a «Open Interest»** en la lista de indicadores (solo con el indicador encendido): Histogram, Cumulative o Flow.

- **Histogram** (de fábrica): el cambio del OI en cada vela. Con Nítido el título dice «Interés abierto · cambio por vela».
- **Cumulative:** la suma de esos cambios en la vista: «Open Interest Cumulative Delta».
- **Flow:** el OI menos su media exponencial de 13 velas, suavizado con otra de **3**: «Open Interest Flow Sentiment (Smoothing: 3)». Arriba de cero, el OI crece más rápido que su tendencia.

El modo vale para el marco a la vista.

## OI-Volume Confluence

Pone el delta del volumen y el cambio del OI en la misma escala (z-score de las últimas **20** velas) y los compara.

- **Verde:** los dos con z-score positivo. **Rojo:** los dos negativos. Lo demás no se dibuja.
- Solo salen las barras con los **dos** z-scores sobre **1.5** y fuerza (el producto de los dos) de **1.0** o más.

[marcas app1-ind-oi-ajustes.png]
1. **«🎯 Detectar Clusters de OI + Volumen»:** encendido; mínimo **3** barras seguidas (de 2 a 10).
2. **«📊 Filtros de Señales»:** Mín. Z-Score Volumen **1.5**, Mín. Z-Score OI **1.5** y Mín. Strength **1.0**.
3. **«🎨 Visualización»:** altura del panel **100** px (de 60 a 200) y ancho de barras **0.9**.
4. **«▶ Configuración Avanzada»:** Lookback Period (Z-Score), 20 velas, y los colores.

> [nota] Los ajustes de la confluencia no se guardan: al recargar la página vuelven los de fábrica.

## Errores comunes

- **«Requiere Volume Delta y Open Interest activos»** en el panel de la confluencia: enciende los dos.
- **«Sin datos de OI para este periodo (Bybit no tiene datos tan antiguos)»:** la fecha es anterior al primer dato. Si dice «Datos de OI disponibles desde: …», avanza hasta esa fecha.
- **El OI se ve plano al final:** la fecha es posterior al último dato guardado de esa moneda.
- **Esperar que la confluencia marque divergencias:** ya no las dibuja; solo verde y rojo.

## Cómo funciona por dentro

- **BTC** lee el OI de 5 minutos de `OrderFlowData/oi/BTCUSDT_5min.csv` (desde agosto de 2020). 15m, 1h y 4h toman el dato del inicio de cada vela, como los entrega Bybit. Sin ese archivo, la moneda usa el OI que se bajó con sus velas.
- El delta que usa la confluencia es el de Volume Delta: real si la moneda tiene almacén, estimado por el color de la vela si no.
- Los dos indicadores solo reciben las velas a la vista: no ven el futuro.
- El OI de 5 minutos de Bybit y Binance que usa el backtesting global es otra serie (`OrderFlowData/oi/5m/`); este gráfico no la usa.

> [cuidado] El OI es una ayuda de lectura. Las reglas de Byko probadas con él en el backtesting global (trampa de absorción con el salto del OI, purga de OI, ruptura tras acumulación con el OI sostenido) no le ganaron al azar; la purga de OI perdió como el azar en 1 hora.

[ficha]
- Histogram, Cumulative o Flow: el selector junto al nombre.
- Confluencia: verde los dos suben, rojo los dos bajan; z de 1.5 o más.
- Requiere Volume Delta y Open Interest encendidos.
- Los ajustes de la confluencia no se guardan.
