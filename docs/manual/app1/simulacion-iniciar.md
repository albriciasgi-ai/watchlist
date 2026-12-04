---
id: app1.iniciar
app: app1
pantalla: app1:inicio
tipo: referencia
titulo: Iniciar una simulación manual
capitulo: 02 · Simulación manual
orden: 1
actualizado: 2026-12-04
captura: app1-iniciar.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/blindClock.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TimeController.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/observer.py
---

Elige la moneda y desde cuándo reproducir el mercado. Con «Fecha al azar y oculta» la app elige el día y lo esconde, para que no recuerdes qué pasó después.

[marcas]
1. **Símbolo:** la moneda de Bybit Futures, por ejemplo `BTCUSDT`.
2. **Fecha de Inicio (opcional):** el día en que empieza la reproducción, a medianoche de tu hora.
3. **«Fecha al azar y oculta»:** la app elige el día. Con la casilla marcada, la fecha de arriba no se puede tocar.
4. **«Inicializar Backtesting»:** descarga las velas y abre la simulación en pausa.

## Iniciar con una fecha

1. Pulsa **Simulación manual** y escribe el **Símbolo**.
2. Elige la **Fecha de Inicio**. Sin fecha, empieza unos 6 meses antes de la última vela (en 15m, el marco con que abre).
3. Pulsa **«Inicializar Backtesting»**. El botón dice «Cargando datos...» y abajo sale «Descargando datos históricos para 5 timeframes...» con su barra.
4. Al terminar se abre la simulación en pausa, en 15m. Pulsa reproducir o «Una vela más». Ver [El encabezado](pagina:app1.encabezado).

> [nota] La primera vez de una moneda tarda: «Esto puede tomar 1-2 minutos (1m y 5m tienen muchos datos)». Después se usa la copia del navegador y abre en segundos.

## Iniciar con la fecha oculta

1. Marca **«Fecha al azar y oculta»** y pulsa **«Inicializar Backtesting»**.
2. El backend elige un día con trades descargados y una hora al azar. Esa fecha queda anotada para no repetirla.
3. El encabezado dice **«Día 0 14:30»** en lugar de la fecha: cuenta los días desde el inicio, en hora de Colombia.
4. El precio sale como **índice**: el del inicio vale un número al azar entre 80 y 120, con 3 decimales, y el resto se mueve en el mismo porcentaje. El volumen, el delta, el CVD, el OI y las cantidades se escalan para que la vela típica del inicio valga 1,000.
5. Para ver la fecha real: pestaña **Observador › «Revelar fecha»**. Quita el día relativo y el índice a la vez.

[marcas app1-fecha-oculta.png]
1. **«Día N hh:mm»:** días desde el inicio, nunca la fecha.
2. **El precio como índice,** con 3 decimales y sin signo de dólar.
3. **«Fecha oculta activa.» y «Revelar fecha»,** en la pestaña Observador.

> [cuidado] Revelar la fecha no se puede deshacer en esa simulación. Las órdenes hechas antes de revelarla siguen contando como «con fecha oculta» en el informe del Observador.

## Elegir la velocidad y el marco

- **Velocidad:** en el encabezado, de 0.5x a 50000x. En 1x el tiempo simulado pasa como el real; en 60x, una vela de 1h dura un minuto. Abre en 1x y conserva lo elegido al volver de «Configurar».
- **Marcos:** 1m, 5m, 15m, 1h y 4h, en pestañas. Cada uno tiene sus propios dibujos e indicadores («💡 Cada timeframe tiene sus propios dibujos»). Mientras un marco se descarga, su pestaña dice «Descargando datos de …».
- **Cómo avanza la vela:** el reloj no salta vela a vela. Avanza por tramos dentro de la vela (estados intravela), así se ve formarse: en 15m, de 5 en 5 minutos; en 1h, de 15 en 15; en 4h, de hora en hora; en 1m y 5m, minuto a minuto.

## Los avisos al iniciar

- **«Por favor ingresa un símbolo»:** el Símbolo está vacío.
- **«❌ Fecha muy antigua. Los datos inician el …»:** la fecha es anterior a la primera vela guardada.
- **«❌ Fecha muy reciente. Los datos terminan el … Por favor selecciona una fecha anterior al …»:** hace falta dejar al menos 3 días de velas después (7 en 1h y 4h).
- **«❌ Solo hay N velas disponibles después de esta fecha…»:** hacen falta al menos 100 velas por delante. El aviso sugiere una fecha.
- **«❌ No hay trades descargados para este símbolo.»:** la fecha oculta necesita trades de Bybit descargados de esa moneda. Ver [Los datos de order flow](pagina:app1.datos-orderflow).
- **«❌ No quedan fechas sin usar en los datos descargados.»:** ya se usaron todos los días posibles. Descarga más días de trades.

## Errores comunes

- **Elegir la fecha oculta y luego leer la fecha en otro lado:** el JSON de «Exportar» de una sesión y algunos avisos de indicadores siguen con precios y fechas reales.
- **Esperar que «Sin fecha» empiece hace un año:** el texto de ayuda lo dice, pero en 15m empieza unos 180 días antes de la última vela.

## Cómo funciona por dentro

- La fecha oculta la elige `blind_start()` en `backend/observer.py` (`GET /api/observer/blind-start/{símbolo}`): un día de cualquier tramo sin huecos del almacén de trades, al menos **45 días** después de su inicio y **14** antes de su final, separado **14 días** de las fechas ocultas ya usadas, a una hora al azar. Queda como evento `blind` en `OrderFlowData/observer/journal.jsonl`.
- El índice lo fija `scaleFromCandles()` en `blindClock.js`: el cierre de la última vela antes del inicio vale `base` (al azar entre 80 y 120) y el volumen se divide por la mediana de las 96 velas anteriores × 1/1,000. Solo cambia lo que se lee: órdenes, registro, sesión e informe siguen en precios reales.
- El reloj es `TimeController.js`: en 1x cada tramo dura su tiempo real; a más velocidad hace varios tramos por tic, sin saltarse velas para las órdenes.
- Las velas se guardan en el navegador (IndexedDB). Se descargan otra vez si la copia tiene menos de 30 días de velas o su última vela tiene más de 30 días; si tiene más de 1 hora, se buscan solo las velas nuevas.
- Saldo de inicio: 10,000 USDT, en cada simulación nueva.

[ficha]
- Sin fecha: unos 6 meses antes de la última vela.
- Fecha oculta: «Día N» y precio como índice (80 a 120).
- «Revelar fecha» en la pestaña Observador.
- Hacen falta 100 velas por delante.
