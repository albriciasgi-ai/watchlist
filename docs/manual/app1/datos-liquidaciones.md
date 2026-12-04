---
id: app1.datos-liquidaciones
app: app1
pantalla: app1:manual/liquidaciones
tipo: referencia
titulo: Las liquidaciones: fuentes, cobertura y actualización
capitulo: 11 · Datos
orden: 2
actualizado: 2026-12-04
captura: app1-liquidaciones-ajustes.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/LiquidationsSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/LiquidationsIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/liq_store.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/liq_update.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/liq_auto.py
---

El indicador **Liquidaciones** dibuja los precios donde se liquidó mucho dinero en los últimos días. Son zonas de barrido para estar alerta, no entradas ni imanes. Esta página dice de dónde salen esos datos, qué fechas cubren y cómo se actualizan.

[marcas]
1. **Zonas:** cuántas, a qué distancia y con qué ventana hacia atrás.
2. **Ventana hacia atrás (días):** una liquidación más vieja deja de contar. De fábrica, 30 días.
3. **Qué se muestra:** largos, cortos, monto y edad, aviso de zonas fuera de la vista, opacidad y colores.
4. **Restablecer:** vuelve a los valores de fábrica (sin guardar hasta aplicar).
5. **Aplicar y cerrar:** guarda los ajustes de esa moneda y los aplica a todos sus marcos.

## Abrir los ajustes

1. En la simulación manual, **Indicadores** en el encabezado.
2. Marca **Liquidaciones**.
3. Pulsa su ⚙️ («Configurar Liquidaciones»).

Valen para todos los marcos de la moneda y quedan guardados en el navegador, por moneda.

## Los valores de fábrica

- **Zonas por lado del precio:** 3 (de 1 a 8). Las que tienen el precio adentro se muestran siempre.
- **Distancia máxima al precio:** 6 % (de 0.5 a 30).
- **Espacio mínimo entre zonas:** 0.25 % (de 0 a 3).
- **Ventana hacia atrás:** 30 días (de 1 a 90).
- **Ancho de franja:** 0.1 % del precio (de 0.02 a 1). Nunca es más fina que el dato de la fuente.
- **Tamaño mínimo:** 5 % de la mayor zona de la ventana.
- **Opacidad de la mayor zona:** 35 %. Largos liquidados en fucsia, cortos en cian.

Un número fuera de su rango se ajusta al guardar.

## Ver qué fechas cubre cada fuente

[marcas app1-liquidaciones-datos.png]
1. **Datos disponibles:** cada fuente con su tramo, sus días con datos y su clase (eventos con hora, por intervalo o por día).
2. **Fuente:** «Automática: la mejor de cada fecha» o una fija.
3. **Aplicar y cerrar.**

1. Abre los ajustes y baja hasta **Datos disponibles**.
2. Lee el tramo de cada fuente.
3. Para comparar dos fuentes en la misma fecha, fija una en **Fuente** y aplica.

Sin archivos para la moneda: «Sin datos cargados para … Se actualizan con backend/liq_update.py.»

## Las cuatro fuentes

En automática manda, en cada fecha, **la primera de la lista que tenga datos**. Nunca se mezclan dos fuentes: sus montos no se comparan.

1. **MarginPad, todo el mercado:** dinero liquidado por día y precio, sin hora. Un día se conoce al cerrar (00:00 UTC del día siguiente). Solo da los últimos 30 días: se acumula historial corriéndolo seguido.
2. **Coinalyze, todo el mercado, precio estimado:** por intervalo, sumando los perpetuos de todos los exchanges. No trae precio: se estima con las velas de 5 minutos de Bybit dentro de cada intervalo. Pide una clave de Coinalyze que crea el usuario.
3. **Binance Coin-M, un solo mercado:** eventos con hora, solo del 2023-06-25 al 2024-10-14. Binance publica como máximo una por segundo: es un piso.
4. **Bitfinex, un mercado pequeño:** eventos con hora desde 2019.

> [cuidado] Una zona de MarginPad o de Coinalyze aparece al cerrar su día o su intervalo, no antes. Con fecha oculta, el gráfico no nombra la fuente: cada una delata una época.

## Lo que dice el gráfico arriba a la izquierda

- «Liquidaciones · MarginPad, todo el mercado · 30 d»: la fuente en uso y la ventana; puede sumar «datos desde …», «datos hasta …» o «ninguna zona a menos de 6%».
- «Liquidaciones: sin datos en esta fecha · hay …»: ninguna fuente cubre la hora simulada; dice qué fechas sí hay. No dibuja nada.
- «Liquidaciones: no hay datos para este símbolo».
- «Liquidaciones: el backend no respondió, se reintenta».

## Velas fijadas

1. Con **Ofrecer el máximo y el mínimo de cada vela al hacer clic** marcado, haz clic en la punta de una vela.
2. En el menú, **Fijar liq. del máximo** o **Fijar liq. del mínimo**.
3. Queda una franja desde esa vela hasta hoy con lo liquidado en su mecha (hasta 0.5 % del precio de fábrica), aunque sea de hace meses.
4. Para soltarla, la × de su fila en los ajustes, o **Soltar todas**.

## La actualización diaria

- La tarea programada de Windows **«App1 Liquidaciones»** corre `liq_auto.py` todos los días a las 7:30, sin ventana. Si el equipo estaba apagado, corre apenas se pueda.
- **Coinalyze** en cada corrida (sus intervalos de 15 minutos alcanzan unos 20 días atrás). **MarginPad** cuando su día más nuevo tiene 5 días o más. **Bitfinex** no: es lento y aporta poco.
- Monedas: BTC, ETH, SOL, SUI, TRX, ARB y GALA; y, solo con Coinalyze, las de la lista y las estrategias armadas de la suite.
- Solo agrega: nunca borra ni cambia lo guardado. Si otra corrida sigue activa, no hace nada.
- Registro: `OrderFlowData/liquidations/actualizacion.log`. `liq_auto.py --revisar` dice qué haría, sin bajar nada.

## En el backtesting global

El elemento **LIQ** (barrido de una zona de liquidaciones) solo existe desde el primer día con datos: la regla dice «Hay liquidaciones desde el …: antes no sale ningún barrido.» o «Este símbolo no tiene liquidaciones descargadas.» En las acciones no vale.

## Errores comunes

- **No veo zonas en una fecha vieja:** antes del 2023-06-25 solo hay Bitfinex (un mercado pequeño) o nada. Mira **Datos disponibles**.
- **Las zonas cambian al pasar de MarginPad a Coinalyze:** son fuentes distintas y sus montos no se comparan.
- **Una moneda nueva sin datos:** la tarea diaria solo baja las de su lista; las demás, a mano con `liq_update.py`.

## Cómo funciona por dentro

- Archivos: `OrderFlowData/liquidations/<MONEDA>_marginpad.csv`, `_coinalyze.csv`, `_binance_cm.csv` y `_bitfinex.csv` (`ORDERFLOW_LIQ` cambia la carpeta).
- El backend nunca entrega una celda que se conoció después de la hora simulada.
- Más de 7 días sin un solo dato cuentan como hueco de la descarga, no como días tranquilos.
- Por pedido, como mucho 400 días hacia atrás y 250,000 celdas (se quedan las más recientes).

[ficha]
- Zonas para estar alerta, no entradas.
- Automática: la primera fuente con datos en cada fecha; nunca se mezclan.
- Tarea «App1 Liquidaciones», 7:30 cada día; solo agrega.
- De fábrica: 3 zonas por lado, 6 %, 30 días.
