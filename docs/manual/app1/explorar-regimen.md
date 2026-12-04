---
id: app1.explorar-regimen
app: app1
pantalla: app1:global/explorar/regimen
tipo: referencia
titulo: Régimen del mercado
capitulo: 10 · Barrido, búsqueda y régimen
orden: 3
actualizado: 2026-12-04
captura: app1-regimen.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RegimeTab.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/MesaRegime.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/regime.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/regime_detectors.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/trade_regime.py
---

Dos cosas en un lugar: **en qué mercado gana** lo que está en la mesa (arriba), y **qué detector de rangos** lo ve mejor en el gráfico de la fase 1 (abajo).

[marcas]
1. **Explorar › Régimen.**
2. **Arriba, «¿En qué mercado gana?»:** la estrategia de la mesa por tendencia y volatilidad de 4 horas, o el aviso de que falta una fase corrida.
3. **El detector:** la lista; debajo, qué hace y sus números.
4. **Detectar en:** el marco del gráfico, o 1h o 15m si el gráfico es mayor.
5. **Afinados** y **De fábrica:** los dos juegos de números.

## ¿En qué mercado gana lo que está en la mesa?

Sale arriba solo si lo que está en la mesa tiene una fase corrida abierta en «Informe». Si no: «Arriba de todo saldría en qué mercado gana lo que está en la mesa: para eso, ábrela en «Informe» con una fase corrida.» Ver [el informe](pagina:app1.global-informe).

Con una corrida abierta salen dos tarjetas:

- **Tendencia de 4 horas:** Rango, Subida y Bajada, con su R por trade y cuántos trades.
- **Volatilidad:** alta y baja.
- Bajo cada una, **una frase**: dónde gana más y dónde menos.
- Con una estrategia de la cocina, **dos botones** para sumar el mercado a su contexto.

- Cada trade se etiqueta con el mercado de 4 horas **al conocerse la señal**, con velas ya cerradas: sin futuro.
- **Subida:** cierre sobre la EMA 50 y la EMA subió más de 0.3 ATR en las últimas 10 velas. **Bajada**, el espejo. Si no, **rango**.
- **Volatilidad alta:** el ATR 14 sobre el precio pasa de su mediana de las 180 velas anteriores (30 días).
- Con menos de 30 trades, la barra sale tenue y la frase dice «nada se distingue todavía».

## Sumar el mercado a la estrategia

1. Corre la estrategia en una fase y ábrela en «Informe».
2. Explorar › **Régimen**.
3. Pulsa **Sumar «mercado de 4 h en rango» al contexto** o **Sumar «en tendencia a favor»**.
4. La estrategia se abre en [Armar](pagina:app1.global-armar) con el bloque «El mercado de 4 horas» en su contexto, como **cambio sin guardar**. Ahí se cuenta sin gastar.

> [cuidado] «Filtrar por mercado es otra regla, que se vuelve a probar desde la fase 1.» Elegir el filtro mirando la fase 2 o la 3 gasta esa fase.

## Ver un detector de rangos en el gráfico

[marcas app1-regimen-ajustes.png]
1. **«Construir el rango mayor»** y sus tres números.
2. **Referencia:** ventana de velas y tramos mínimos.
3. **Qué se dibuja:** la referencia y las zonas del detector.
4. **«Ver en el gráfico (moneda, marco)».**

1. Pon el gráfico en **15m, 1h o 4h** (si no: «Pon el gráfico en 15m, 1h o 4h: el régimen se mide en el marco del gráfico.»).
2. Elige el **detector**. Debajo sale qué hace.
3. Cambia sus números, o pulsa **Afinados** (afinados en la fase 1) o **De fábrica** (como estaban en App 1 o App 8).
4. **Ver en el gráfico.**

En el gráfico:

- **Arriba, la referencia:** verde en tendencia alcista, roja en bajista, nada en horizontal. **Mira el futuro a propósito:** es la vara para calificar, no algo operable.
- **Abajo, barra morada** mientras el detector dice rango, con la caja de cada rango: punteada antes de que se pudiera saber, continua desde la vela en que se supo.
- **Naranja:** el rango mayor, si lo construyes.
- Barra arriba y abajo a la vez: el detector confundió tendencia con rango.

Los detectores: Eficiencia con caja (el de fábrica), Eficiencia baja, ADX bajo, TTM Squeeze, BBWP, Range Detection de App 1 (ATR), BandWidth del VWAP de sesión de App 1 y VP progresivo (D creciente) de App 8.

## Leer la calificación

- **Marca:** cuánto del tiempo marca rango.
- **Precisión:** de lo que marca, cuánto era horizontal; entre paréntesis, lo horizontal de todo el tiempo («marcar siempre da eso»).
- **Rango hallado** y **Tendencia confundida** (el error caro).
- **J** = rango hallado − tendencia confundida: «0 es azar y 1, perfecto».
- Filas: la fase 1 completa, antes y después de su corte, y el rango mayor si se construyó.

> [nota] «Conocer la referencia 12 velas tarde ya da J de 0.49 en 4h: un detector sin futuro siempre llega tarde.»

La tabla **Zonas** lista cada rango con cuándo se supo, sus velas y cuánto fue horizontal; **Ver** lleva el gráfico ahí. «solo las que caen más en tendencia que en rango» deja las malas. Se muestran las primeras 300.

## El rango mayor

Une las cajas del detector en un rango de más tiempo. Empieza con una caja, crece con las que aparecen mientras sigue y termina tras varios cierres seguidos fuera. Sin futuro.

- **Alto máximo del rango:** 8 ATR. **Margen fuera de la caja:** 0.5 ATR. **Cierres seguidos fuera para terminar:** 3.
- Medido en 4h y siete monedas: con 3 cierres dura unos 5 días.

## Errores comunes

- **Operar la referencia:** usa velas posteriores; solo califica.
- **Detectar en 15m con el gráfico en 4h:** «detectar en 1h o 15m separa peor que en 4h»; en velas chicas un retroceso ya parece rango.
- **«El backend de App 1 no tiene todavía los detectores de régimen: reinícialo (puerto 9000) y recarga la página.»** Ver [Algo nuevo no aparece](diagnostico:app1.backend-viejo).

## Cómo funciona por dentro

- La referencia marca como tendencia la cuarta parte del tiempo con el avance más derecho; el resto es horizontal. La ventana de fábrica en la pantalla es 48 velas, y los tramos de al menos 8.
- Solo la fase 1 de la moneda; nada de las fases 2 y 3.
- Lo elegido queda en el navegador (`tester_regime_v1`).
- El régimen de cada trade lo lee `/api/tester/result/<corrida>/regimes`. Es solo descripción: no filtra ni elige.

[ficha]
- Arriba: en qué mercado de 4 h gana la estrategia de la mesa.
- Sumar el mercado lo abre en «Armar» sin guardar; es otra regla.
- La referencia mira el futuro: solo califica.
- J: 0 es azar, 1 perfecto.
