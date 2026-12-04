---
id: app1.ind-oi
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: Interés abierto (Open Interest, OI-Volume Confluence y Contexto OI)
capitulo: 04 · Indicadores
orden: 8
actualizado: 2026-12-04
captura: app1-ind-oi.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OpenInterestIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OIVolumeConfluenceIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/OIVolumeConfluenceSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OIContextIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/oiContext.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/OIContextSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/smcStructure.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/MiniChart.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/oi_context.py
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

## Contexto OI: respaldo y liquidaciones

Un indicador aparte (apagado de fábrica) que lee el OI, el delta y el volumen para dos preguntas: ¿el movimiento tiene
posiciones nuevas detrás? y ¿alguien acaba de ser sacado a la fuerza en un swing?

- **Respaldo (verde o rojo):** en las últimas **6** velas el OI sube (más de **0.1 %**, con pendiente positiva), la suma
  del delta va hacia el mismo lado que el precio y el volumen medio de las **3** últimas velas supera en **5 %** al de las 3
  anteriores. Verde si el delta es positivo, rojo si es negativo. **Tenue:** OI y delta a favor pero sin el volumen.
  **Gris:** sin respaldo.
- **Liquidación (ámbar, numerada):** en una vela el OI cae más de **3** veces su cambio medio de las **20** anteriores, el
  delta pasa de **2** veces su media y el volumen de **2.5** veces la suya. Delta positivo: se liquidan cortos, lectura
  bajista. Negativo: se liquidan largos, lectura alcista. La señal solo sale donde la vela cumple las condiciones
  marcadas en sus ajustes; de fábrica, **cualquiera** de estas dos:
  - la mecha toca (con **0.1 %** de margen) una **zona del indicador Liquidaciones** (las que dibujaría en esa hora, solo
    con lo ya conocido; se cargan aunque Liquidaciones esté apagado) o, en vivo en la suite, una **franja de
    Liquidaciones Hyperliquid** del mismo lado (con ese indicador encendido);
  - barre unos **iguales del SMC** (EQH si se liquidan cortos, EQL si largos) en esa vela o en la anterior, con los
    ajustes de iguales del indicador Estructura SMC de la moneda, aunque esté apagado.

  Con las dos a la vez el número lleva un **aro**. También se puede marcar «barriendo un swing» (de **5** velas a cada
  lado, hasta **150** velas atrás, que nadie había superado) y pedir **todas** en vez de cualquiera. Sin ninguna marcada
  sale siempre, tenue.

Lo que dibuja:

1. **Panel «Contexto OI»** con dos partes que se encienden y apagan por separado en sus ajustes: la **barra de
   confluencia** (el estado de cada vela) y el **histograma** del cambio del OI por vela. Las dos usan los mismos colores.
   Con las dos apagadas el panel desaparece y el precio gana ese alto.
2. **Tarjeta «Contexto ahora»** arriba a la izquierda del precio: el estado de la última vela cerrada a la vista
   («Respaldo alcista · 3/3») y por qué, con ✓ o ✗ en el OI, el delta y el volumen; debajo, las dos últimas liquidaciones
   a la vista, con el indicador del que salió su zona («8. Liq. de largos · en zona 61.9M de Liquidaciones (Coinalyze) ·
   barrió EQL del SMC ↩ · hace 31 velas»). Con fecha oculta no nombra la fuente. Si no hay de dónde sacar zonas lo dice
   («Sin zonas de liquidaciones para esta moneda»).
3. **Números ámbar** en las velas de liquidación: el mismo número en el precio, en el histograma y en la tarjeta.
4. **La zona que mandó**, punteada en ámbar: la de Liquidaciones desde que nació (o la franja de Hyperliquid) hasta unas
   velas después de la señal, con su etiqueta («4 · Liquidaciones (Coinalyze) · 65.8M en 30 d»), y la línea de los
   iguales del SMC que barrió, desde su primer pivote («4 · EQL del SMC»). Se apaga en «Sobre el precio».
5. **Clic en un número ámbar:** abre su detalle. Arriba, la hora, el lado y la lectura; la caída del OI, el delta y el
   volumen; la zona (monto, días, fuente y precios), el barrido del SMC o el swing, y qué condiciones cumplió. Debajo,
   una tabla de las **5 velas antes** y **hasta 5 después** (solo las ya conocidas y a la vista): su cambio, el volumen
   en veces la media de las 20 velas antes de la señal, el delta, el cambio del OI y el estado. «Incluir en el
   análisis…» abre el menú de siempre de ese punto. Con fecha oculta, las horas salen como «Día 3 14:30».

En sus ajustes (⚙️ en la lista) se cambian los umbrales de los dos modos y lo que se dibuja. Valen para todos los
marcos de la moneda y se guardan en el navegador. Cada vela entra con su lectura en «Incluir en el análisis», y las
liquidaciones se pueden elegir como marcas.

> [cuidado] Todavía no está medido: es contexto, no una señal. El delta es el real solo con **Order Flow** encendido y
> footprints en todas las velas de la ventana; si no, es el estimado (el volumen con el signo del color de la vela) y la
> tarjeta dice «(estimado)». Una vela de barrido con mecha larga puede salir con el signo al revés: para el modo de
> liquidaciones conviene tener el Order Flow encendido.

## En la cocina

La familia **«Contexto OI: respaldo y liquidaciones»** tiene tres bloques, con la misma regla del indicador y sus mismos
ajustes, en la simulación manual, en el backtesting global y en vivo en la suite:

- **Respaldo OI** (estado): la vela es verde o roja; «a favor» es verde en un largo y roja en un corto. Puede contar
  también la vela tenue.
- **Nace el respaldo OI** (evento): la primera vela con respaldo de ese lado.
- **Liquidación OI** (evento): un círculo ámbar; «a favor» es la liquidación del lado contrario al trade (largos
  liquidados para un largo). Con sus condiciones: zona de liquidaciones, iguales del SMC y swing, con «cualquiera» o «todas».

No hace falta tener el indicador encendido: la cocina lo calcula sola. Diferencias con el gráfico:

- **El OI** es el de 5 minutos de Bybit al cierre de cada vela (cada dato cuenta 5 minutos después de su marca). En vivo,
  las últimas velas lo toman de Bybit.
- **El delta** es el estimado (el del panel de volumen), salvo que el bloque pida «real»: entonces espera el almacén de trades.
- **Las zonas de liquidaciones** son las que mostraba el indicador al **abrir** cada vela (en el gráfico, a su cierre), y
  en la simulación manual solo en las últimas 1,300 velas. **Hyperliquid no cuenta** en la cocina.
- Un clic en una vela de la cocina ofrece estos bloques cuando se cumplen en ella.

## Errores comunes

- **Un bloque del Contexto OI de la cocina no se cumple nunca:** la moneda no tiene OI de 5 minutos guardado en esas fechas, o el bloque pide el delta real y la moneda no tiene almacén de trades.
- **El Contexto OI está encendido pero no veo su panel:** apagaste la barra de confluencia y el histograma en sus ajustes; enciende al menos uno.
- **La tarjeta dice «Sin datos de OI para estas velas»:** la fecha está fuera del OI guardado de la moneda.
- **No sale ninguna señal ámbar:** de fábrica necesita una zona de liquidaciones o un barrido de iguales del SMC. Liquidaciones solo tiene datos desde julio de 2021 y en las monedas con Coinalyze. Marca también el swing, o ninguna condición, en los ajustes.
- **Hyperliquid no cuenta en la simulación:** su mapa es el de ahora; solo sirve para las últimas velas en vivo.
- **En 1m o 5m casi no salen liquidaciones:** el OI viene cada 5 minutos; la caída dentro de la vela no se ve.
- **«Requiere Volume Delta y Open Interest activos»** en el panel de la confluencia: enciende los dos.
- **«Sin datos de OI para este periodo (Bybit no tiene datos tan antiguos)»:** la fecha es anterior al primer dato. Si dice «Datos de OI disponibles desde: …», avanza hasta esa fecha.
- **El OI se ve plano al final:** la fecha es posterior al último dato guardado de esa moneda.
- **Esperar que la confluencia marque divergencias:** ya no las dibuja; solo verde y rojo.

## Cómo funciona por dentro

- **BTC** lee el OI de 5 minutos de `OrderFlowData/oi/BTCUSDT_5min.csv` (desde agosto de 2020). 15m, 1h y 4h toman el dato del inicio de cada vela, como los entrega Bybit. Sin ese archivo, la moneda usa el OI que se bajó con sus velas.
- El delta que usa la confluencia es el de Volume Delta: real si la moneda tiene almacén, estimado por el color de la vela si no.
- Los dos indicadores solo reciben las velas a la vista: no ven el futuro.
- **Contexto OI** usa el OI **al cierre** de cada vela (el dato de 5 minutos en la hora de cierre; si la vela sigue abierta, el último conocido) y no el del inicio, como el panel Open Interest. Un swing cuenta desde que cierra la última vela de su derecha. Calcula solo las velas a la vista con la historia que piden sus ventanas.
- El OI de 5 minutos de Bybit y Binance que usa el backtesting global es otra serie (`OrderFlowData/oi/5m/`); este gráfico no la usa.

> [cuidado] El OI es una ayuda de lectura. Las reglas de Byko probadas con él en el backtesting global (trampa de absorción con el salto del OI, purga de OI, ruptura tras acumulación con el OI sostenido) no le ganaron al azar; la purga de OI perdió como el azar en 1 hora.

[ficha]
- Histogram, Cumulative o Flow: el selector junto al nombre.
- Confluencia: verde los dos suben, rojo los dos bajan; z de 1.5 o más.
- Requiere Volume Delta y Open Interest encendidos.
- Los ajustes de la confluencia no se guardan.
- Contexto OI: verde o rojo con OI, delta y volumen a favor; ámbar numerado, liquidación en una zona de liquidaciones o barriendo iguales del SMC (con las dos, aro).
- Barra de confluencia e histograma se apagan por separado; la tarjeta dice el estado de ahora.
