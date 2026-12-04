---
id: app1.explorar-barrido
app: app1
pantalla: app1:global/explorar/barrido
tipo: referencia
titulo: El barrido de señales
capitulo: 10 · Barrido, búsqueda y régimen
orden: 1
actualizado: 2026-12-04
captura: app1-barrido.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SweepTab.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SweepKitchen.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/signal_sweep.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/sweep_kitchen.py
---

Un mapa de qué elementos (o qué bloques sumados a una estrategia) traen algo, **sin entrada, stop ni objetivo**. Sirve para saber dónde buscar antes de armar una estrategia; no dice qué operar.

[marcas]
1. **Explorar › Barrido:** el lugar y su vista.
2. **Formato «los elementos»:** cada elemento del probador solo, y después sus parejas.
3. **Formato «con la cocina»:** parte de una estrategia y barre bloques sobre ella.
4. **Marco:** 5m, 15m, 30m, 45m, 1h, 4h o 1D (de fábrica, 4h).
5. **Monedas:** «las 7 de siempre», «las nuevas» o «todas».
6. **Mínimo de señales por tramo** (de fábrica 50; de 20 a 2000).
7. **«Barrer los elementos»:** lanza el barrido en el backend.

## Qué mide

En cada señal, desde la apertura de la vela siguiente:

- si el precio llega a **+2 ATR antes que a −2 ATR** (sin ventaja es 50 %);
- cuánto fue a favor y en contra a **6, 12, 24 y 48 velas**, en ATR de la vela de la señal.

Todo va contra un control: las velas de su **mismo trimestre y lado**, en la misma moneda. Así no se premia a un elemento por aparecer en un mes en que todo subía.

- Usa **solo la fase 1**, partida en dos tramos (de fábrica, hasta el 01/01/2022 y del 01/01/2022 al 01/01/2023), con un hueco de 30 días tras el corte. La puerta del embudo no se mira aquí.
- La **nota** de cada fila es el peor de los dos tramos. Negativa y pareja: el elemento sirve al revés (de giro).
- El umbral sube con el número de pruebas: se reparte el 5 % entre todas («Con 49 pruebas son 2.0 errores en cada tramo; con una sola, 1.3»).

> [cuidado] «Sin comisiones: dice dónde buscar, no qué operar.» Lo que pasa el umbral se eligió mirando estos mismos datos: no está validado contra el azar hasta que una estrategia armada con ello pase la fase 2.

## Barrer los elementos

1. Explorar › **Barrido**. Formato **los elementos**.
2. Elige el **marco** y las **monedas**.
3. Deja marcada **«con los de order flow»** si quieres los elementos de order flow (solo en monedas con almacén de trades y hasta 4 horas; la primera vez de cada marco tarda varios minutos por moneda en 15m y 5m).
4. **Barrer los elementos.** Mientras corre, el botón dice «Barriendo…» y debajo va la barra con la etapa.
5. Al terminar aparece el informe y el barrido queda en **Barridos hechos** (los 6 últimos, con un botón cada uno).

Si ya había uno corriendo: «Ya había un barrido corriendo: se sigue ese.»

## Leer el informe

1. **La respuesta:** «N elementos se separan de la suerte» o «Ningún elemento se separa de la suerte».
2. **¿Cuántas pruebas cuentan?** Las punteadas dan menos del mínimo de señales en algún tramo.
3. **¿Alguna le gana a la suerte?** Cuántas pasan de ±2 errores contra las que se esperan por azar.
4. **El mapa:** cada punto, cuánto más llega el precio a +2 ATR tras sus señales que tras una vela cualquiera, en los dos tramos. Un clic en una fila abre su ficha, con su sello.

Los sellos de cada fila:

- **Pasa** / **Pasa al revés:** supera el umbral, a favor o al revés.
- **Pista:** gana en los dos tramos, sin llegar al umbral.
- **Al revés:** pierde en los dos tramos.
- **Se contradice:** un tramo dice que sirve y el otro que no.
- **Sin datos:** muy pocas señales para juzgar.

> [nota] Si «pasan de ±2 errores» y «por azar se esperan» dan cifras parecidas, no hay nada: el informe lo dice con «Si las dos cifras se parecen, no hay nada aquí.»

## Barrer parejas

Tras un barrido de elementos, **Siguiente paso: las parejas**:

1. Marca elementos con la casilla de su fila, o una **familia** entera con su botón.
2. **Barrer las parejas de los N marcados**: las dos señales del mismo lado dentro de **3 velas**.
3. O **Entre dos familias**: cada elemento de una con cada uno de la otra, sin las parejas internas.

El tope es **150 parejas por barrido** («El tope es 150 parejas por barrido: desmarca algunos.») y 30 elementos por lista.

Las familias: Volumen y VPA, Delta del footprint, Desequilibrios y agresión, Valor y POC, Estructura y SMC, Williams, Patrones de vela, Cajas, impulso y canal, Interés abierto.

## Barrer con la cocina

[marcas app1-barrido-cocina.png]
1. **Estrategia:** «una guardada» (con su versión) o «nueva desde cero» (nombre, marco, lado, contexto y zona).
2. **Barrer › «sumando a la estrategia»:** cada bloque se agrega a la estrategia y se compara lo que deja contra lo que quita.
3. **«cada bloque como gatillo»:** el contexto y la zona de la estrategia con cada bloque como único paso.
4. **Dónde, Sentido y Parámetros:** en el contexto, dentro del último paso o como paso nuevo; a favor o en contra; ×1, ×0.5, ×1.5 o ×2.
5. **Familias** de bloques (Williams, SMC, VPA, Velas y volumen, FVG/impulso/cajas/canal, EMA y tramos; order flow solo en monedas con almacén).
6. **«Barrer sobre la estrategia (N pruebas)»:** el número sale de lo elegido.

1. Formato **con la cocina**.
2. Elige la estrategia y la versión, o arma una nueva.
3. Elige el modo, los lugares, el sentido, los parámetros y las familias. Abre una familia para quitar algún bloque.
4. **Barrer sobre la estrategia.**
5. En el análisis de una fila, **Abrir en «Armar»** pone la estrategia con ese bloque en la mesa, como cambio sin guardar. Ver [Armar](pagina:app1.global-armar).

Avisos del backend:

- «El barrido con la cocina corre en 5m, 15m, 30m, 1h, 4h y 1D» (45m no).
- «Esa versión tiene una zona fija (un dibujo o «Solo esta»): no se puede barrer en el histórico»
- «Para sumar bloques, la estrategia necesita un gatillo: sin él, prueba cada bloque como gatillo»
- «Elige al menos una familia de bloques» y «Con lo elegido no queda ningún bloque que barrer».

> [nota] Con la cocina, la respuesta lo dice: «Es una pista para seguir, no un resultado: se eligió mirando estos mismos datos.» Pruébalo en la fase 2 antes de creerle.

## «Sin gasto»

Con **Sin gasto** encendido arriba ([la mesa](pagina:app1.global-mesa)), sale «**Sin gasto:** este barrido no suma a la cuenta de pruebas de los demás.» y el barrido queda marcado «sin gasto» en la lista.

## Errores comunes

- **Esperar un resultado operable:** no hay comisiones ni salida. Es un mapa.
- **Barrer muchas parejas «por si acaso»:** con más pruebas, el umbral sube y el azar llena la lista.
- **Barrer 15m o 5m con order flow por primera vez:** detecta los elementos de toda la fase en cada moneda; tarda minutos por moneda.

## Cómo funciona por dentro

- Cada barrido se guarda en `OrderFlowData/observer/tester/sweep/<id>.json` y se anota en `sweeps.jsonl`; «Barridos hechos» cuenta las pruebas de todos, sin los «sin gasto».
- Lo elegido en el formulario queda en el navegador (`tester_sweep_v1`).
- El barrido de liquidaciones (LIQ) no entra: recalcula las zonas en cada vela.
- Las dos metas en la misma vela, o ninguna en 48 velas, no cuentan.
- Con la cocina: hasta **300 pruebas** por barrido, y al menos 20 señales quitadas por tramo para comparar lo que deja contra lo que quita.

[ficha]
- Mide +2 ATR antes que −2 ATR, contra su trimestre y lado.
- Solo fase 1, dos tramos; sin comisiones.
- Mínimo 50 señales por tramo; parejas hasta 150.
- Lo que pasa es una pista: valídalo en la fase 2.
