---
id: app1.of-footprints
app: app1
pantalla: app1:manual/orderflow
tipo: referencia
titulo: Footprints sobre las velas (indicador «Order Flow»)
capitulo: 05 · Order flow
orden: 1
actualizado: 2026-12-04
captura: app1-of-footprints.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OrderFlowIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/OrderFlowSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/FootprintSidebar.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/footprint_store.py
---

El indicador «Order Flow» pone el footprint de cada vela encima del gráfico: cuánto se compró y se vendió a mercado en cada precio, con los trades reales de Bybit.
Sirve para leer quién empujó la vela y dónde, sin ver nunca lo que todavía no pasó en la hora simulada.

[marcas]
1. **Indicadores:** «Order Flow» se enciende en esta lista, una vez por marco.
2. **Marco a la vista:** cada marco tiene sus indicadores; el ejemplo está en 1h.
3. **Zoom de 1 día:** acerca la vista para que las velas pasen de 16 px y salga el footprint.
4. **Los footprints:** vela, celdas de venta y compra, y el perfil de la vela con su POC.

## Encender los footprints

1. Elige el marco en las pestañas de arriba (los indicadores son de cada marco).
2. Pulsa **Indicadores** y marca **Order Flow**. Viene apagado de fábrica.
3. Acerca el zoom con la rueda o con los botones **1D**, **3D**, **1W** sobre el gráfico.
4. Cuando cada vela mide 16 px o más, el footprint reemplaza a la vela.

[marcas app1-of-footprints-lista.png]
1. **«Order Flow»** en la lista de Indicadores del marco.
2. **Su ⚙** («Configurar Order Flow»): abre los ajustes de abajo.
3. **«Elementos OF»:** otro indicador, que lee los mismos trades. Ver [Elementos OF](pagina:app1.of-elementos).

## Qué se ve según el zoom

| Ancho de la vela | Se ve |
|---|---|
| Menos de 16 px | La vela normal, las líneas de stacked imbalance y los rombos de delta contrario a la vela |
| De 16 a 59 px | Vela, celdas de venta y compra, y el perfil de la vela |
| Desde 60 px | Además el delta bajo la vela. Las cifras de cada celda salen si la columna mide 30 px y la celda 10 px |

- **Celdas:** a la izquierda la venta agresiva (bid), a la derecha la compra agresiva (ask). Delta = compra − venta.
- **Imbalance:** un lado supera al otro 3 veces o más en el mismo nivel. Se resalta con borde.
- **Stacked:** 3 o más imbalances seguidos en la misma dirección. Con poco zoom es una línea; con el footprint a la vista, una franja que sigue 3 anchos de vela hacia la derecha.
- **Rombo de delta:** el delta va contra el color de la vela y suma al menos el 20 % de su volumen.
- **Área de valor de la vela:** el 70 % del volumen alrededor del POC, en otro color dentro del perfil.

## Los avisos sobre el gráfico

Salen en gris, arriba a la izquierda del gráfico:

- «Order Flow: acerca el zoom para cargar los footprints»: hay más de 1,600 velas en pantalla, o más de 70 días de trades. Lo ya cargado se sigue dibujando.
- «Order Flow: sin trades descargados para este rango»: el almacén no tiene esos días.
- «Order Flow: no se pudo leer el almacén de trades»: el backend no respondió; vuelve a intentar a los 5 segundos.

Si no ves nada, sigue [No veo los footprints](diagnostico:app1.footprints).

## Ajustar el footprint

1. En la lista de Indicadores, pulsa el ⚙ junto a **Order Flow**. Se abre «Order Flow - BTCUSDT».
2. Cambia lo que necesites.
3. **Aplicar y cerrar.** **Restablecer** vuelve a los de fábrica.

[marcas app1-of-footprints-ajustes.png]
1. **Tamaño de celda (step):** un campo por marco. Vacío es «Auto».
2. **Máximo de niveles por vela:** con step automático, cuántos niveles puede tener una vela.
3. **Imbalances:** el ratio mínimo y, debajo, los filtros de volumen.
4. **Qué se compara:** el mismo nivel o en diagonal.
5. **Aplicar y cerrar.**

Más abajo en el mismo cuadro: **Qué se muestra** (las casillas de vela, celdas, perfil, POC, área de valor, imbalances, delta y rombos), **Zoom** y **Franjas de stacked**.

Los ajustes valen para todos los marcos de la moneda y se guardan por moneda.

| Ajuste | De fábrica | Rango |
|---|---|---|
| Tamaño de celda (step), por marco | Auto | cualquier precio; un step fijo se respeta hasta 200 niveles por vela |
| Máximo de niveles por vela | 10 | 3 a 50 |
| Ratio mínimo | 3 | 1.1 a 50 |
| Qué se compara | «Compra y venta del mismo nivel» | o «Diagonal: compra contra la venta del nivel inferior» |
| Volumen mínimo de la vela (%) | 0 (sin filtro) | 0 a 1000 |
| Velas anteriores para el promedio | 20 | 1 a 100 |
| Volumen de la celda del imbalance (% de su vela) | 0 (sin filtro) | 0 a 100 |
| «Contar el nivel aunque el otro lado esté en cero» | apagado | |
| Niveles seguidos para un stacked | 3 | 2 a 20 |
| Z-Score mínimo de volumen para mostrar stacked | 0 (todos) | 0 a 5 |
| Perfil junto al footprint | Volumen | Delta, o «Volumen y al lado el delta» |
| Área de valor (% del volumen de la vela) | 70 | 50 a 95 |
| Parte del volumen contra la vela para el rombo (%) | 20 | 1 a 100 |
| Ancho de vela para ver el footprint (px) | 16 | 4 a 200 |
| Ancho de vela para ver cifras y delta (px) | 60 | 20 a 400 |
| Tamaño de las cifras (px) | 9 | 7 a 14 |
| Tamaño del delta debajo de la vela (px) | 13 | 8 a 24 |
| Franjas de stacked: grosor, largo, opacidad | 2 px, 3 velas, 70 % | 1-6, 1-8, 10-100 |

Las casillas de «Qué se muestra» vienen todas encendidas. Fuera de rango, un número se ajusta al guardar.

> [nota] El step, el ratio, el modo y los filtros cambian lo que entrega el almacén: al aplicarlos se vuelven a pedir los footprints. Lo demás solo cambia el dibujo.

## El almacén de trades

- Los footprints salen del almacén de la moneda, un archivo por día con compra, venta y trades por minuto y precio.
- BTC, ETH, SOL, ARB y GALA lo traen; otra moneda, solo si bajaste sus días en el Panel Order Flow (el panel arma el almacén al terminar).
- Una fecha posterior al último día descargado queda sin footprints.
- La app reproduce solo con días oficiales de Bybit, que no tienen huecos de grabación.

## Errores comunes

- **Encenderlo en un marco y buscarlo en otro:** cada marco tiene su lista.
- **Ver velas normales con el indicador encendido:** faltan píxeles. Acerca el zoom hasta 16 px por vela.
- **Esperar el panel de footprints al hacer clic en una vela:** la barra lateral de footprints anclados sigue en el código, pero el clic en la vela no está conectado: no se abre.

## Cómo funciona por dentro

- **Nada del futuro:** cada pedido lleva la hora simulada (`known_until`) y corta por minuto cerrado. La vela en formación muestra su footprint parcial. Al retroceder el tiempo se borra lo que todavía no se conocía.
- **Por adelantado al reproducir:** se piden 300 velas hacia adelante (hasta 1,200 si la reproducción se las come) a un depósito que el dibujo no lee; cada footprint pasa a la vista cuando su vela cierra.
- **Step automático:** se elige con la primera respuesta, como fracción del precio (con BTC cerca de 80,000: 1m 5, 5m y 15m 10, 1h 25, 4h 50) y solo cambia si el precio se aleja 30 %. Con «Máximo de niveles por vela», una vela ancha une niveles en grupos redondos.
- **Pedidos:** hasta 1,600 velas a la vista y 70 días de trades; al desplazarse pide media pantalla de más a cada lado, hasta 200 velas.
- Los ajustes viven en el navegador (`orderflow_settings_<MONEDA>`). El almacén, en `OrderFlowData/store/<MONEDA>/<año>/` (la variable `ORDERFLOW_STORE` lo cambia); lo lee `backend/footprint_store.py`.
- El mismo almacén sirve a otros indicadores, aunque «Order Flow» esté apagado: el VP de rango fijo usa volumen real si cubre el 99 % de sus minutos (dice «· real» junto al POC), y el volumen usa el delta real si todas las velas lo tienen (su título dice «trades reales»).

> [nota] El footprint es una lectura, no una señal. Ninguna regla de imbalances o stacked está validada contra el azar en este indicador; para probar una idea está el backtesting global.

[ficha]
- «Order Flow» viene apagado; se enciende por marco.
- El footprint sale desde 16 px por vela; cifras y delta desde 60 px.
- Imbalance 3x; stacked 3 niveles; área de valor 70 %.
- «acerca el zoom»: más de 1,600 velas o 70 días a la vista.
- Sin almacén de la moneda, solo velas.
