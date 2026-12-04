---
id: suite.scanner
app: suite
pantalla: suite:watchlist
tipo: referencia
titulo: El scanner y los detectores
capitulo: 03 · Watchlist y scanner
orden: 2
actualizado: 2026-12-04
captura: suite-scanner.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/ScannerPanel.jsx
  - 12.AltagraciaTradingSuite/web/src/WatchSide.jsx
  - 12.AltagraciaTradingSuite/server/scanner.py
---

El scanner mira todos los perpetuos USDT de Bybit y arma listas de dónde hay actividad, con lo que cuesta operar ahí. Vive en el servidor; en la Watchlist se lee en la pestaña **Scanner** del panel. Solo mira: no envía nada al bot ni graba esas monedas.

[marcas]
1. **Estado:** «Mira N perpetuos · M candidatas», «Armando: …», «Apagado»… y el botón **Apagar / Encender**.
2. **Seguimiento:** qué pasó después de cada hallazgo, en otro módulo.
3. **Las listas:** En juego, Tendencia, Rápidos y Mis monedas, con cuántas tiene cada una.
4. **La regla de la lista** a la vista, con sus cifras.
5. **Una fila:** la moneda, su cambio de 24 h, el porqué (sus chips) y el costo en R.

También:

- **Entradas y salidas de hoy**, plegadas.

> [nota] No son señales. Dicen dónde está la actividad y cuánto cuesta operar ahí. El [Seguimiento](pagina:suite.seguimiento) mide qué pasó después.

## Las cuatro listas

- **En juego:** libro suficiente (ida y vuelta de 20 bps o menos para 1,000 USDT) y volumen relativo de 24 h de 1.5 o más, o de la última hora de 3 o más, contra la misma hora de días del mismo tipo. Ordena por el de 24 h.
- **Tendencia (con fuerza):** libro suficiente, rompe el máximo o el mínimo de los 20 días anteriores, eficiencia de 7 días en el tercio alto de las candidatas y movimiento propio de 7 días a favor. Ordena por el movimiento propio.
- **Rápidos:** precio 1 % o más y OI +4 % o más en 5 min, o precio 10 % y OI +1 % en 15 min, con 1 M USD por día o más (los ejemplos del Pump Screener de WunderTrading). Solo para mirar.
- **Mis monedas:** las de la suite, de más a menos turnover.

Las cifras son las de fábrica; la regla que sale en el panel (4) dice las tuyas.

## Mirar una moneda

1. Haz clic en su fila. Se abre su detalle debajo, y se pone al día cada 30 s.
2. Lee: **Volumen relativo**, **Propio vs BTC**, **Volatilidad**, **Tendencia**, **Funding**, **Costo**, **Costo en R** y **Libro**. Al pasar el mouse cada uno dice cómo se calcula.
3. Botones: abrir su gráfico **en otra pestaña** (el principal no cambia), fijarla en la Watchlist y **Agregar a la suite…**, que abre [Activos](pagina:suite.activos) con ella para elegir qué se graba.

> [cuidado] «La suite todavía no acepta monedas de una sola letra: se mira aquí, pero no se puede agregar.»

## El costo en R

- Es lo que cuesta entrar y salir (comisión taker de ida y vuelta, spread y deslizamiento de una orden a mercado de tu tamaño), medido en R de un stop de **1 ATR de 1 h** (y de 1.5 ATR de 4 h en el detalle).
- **Verde** hasta 0.10 R; **rojo** más de 0.20 R; ámbar en medio.
- Con **\*** es estimado con el spread, sin libro.
- Con entrada limit la comisión de entrada es maker y no hay deslizamiento al entrar: el costo real baja.

## Cambiar los ajustes del scanner

1. Abre **Ajustes del scanner** (al final de la pestaña).
2. Cambia: Tamaño de orden (USDT), Piso de liquidez (M USD por día), Volumen relativo de 24 h mínimo, Volumen relativo de 1 h mínimo, «Libro suficiente: hasta (bps)», Minutos antes de salir de una lista, los **Grupos que mira** (Cripto, Innovación, Acciones, ETF, Materias primas, Forex) e «Incluir las que Bybit marca ST».
3. **Guardar.** Sale «Guardado».

De fábrica: 1,000 USDT, 5 M USD por día, 1.5 y 3, 20 bps, 60 minutos, Cripto e Innovación, sin ST.

## Los detectores

En la pestaña **Detectores**, lo que el servidor detecta solo, al cierre de cada vela. Cada uno en su tarjeta con su interruptor:

[marcas suite-watchlist-detectores.png]
1. **Swing del servidor:** su marco, cuántas monedas vigila y las señales de hoy.
2. **Sabios de Williams y SMC.**
3. **DX en vivo:** los apilados desplazados, con sus órdenes y su libro de trades.
4. **Reglas en vivo:** Impulso, FVG nuevo y B1, en 4h.

- La pastilla dice su estado: «VIGILANDO» o «REGISTRANDO», «APAGADO», «APAGADO AQUÍ» (variable del servidor en 0), «OTRO PROCESO» o «EMPIEZA».
- **«vigilar en …»** aparece si los gráficos de la Watchlist están en otro marco: pone el Swing en ese marco.
- **Ver más:** las monedas que vigila y lo último anotado.

> [nota] «Ninguno envía órdenes: anotan para la central de confluencia.» De los sabios y SMC: «Ninguna superó al azar en el probador: son ayudas de lectura, no señales.»

## Errores comunes

- **El scanner no muestra monedas:** mira el estado (1). Ver [El scanner no muestra monedas](diagnostico:suite.scanner-vacio).
- **«Apagado en este servidor (SUITE_SCANNER=0)»:** se apagó con una variable al arrancar; el botón no lo enciende.
- **«Otro proceso mira con esta carpeta de datos»:** otra copia de la suite usa la misma carpeta; solo una mira a la vez.
- **Una moneda salió de la lista y volvió a entrar:** al dejar de cumplir su regla sigue 60 minutos marcada; si ya no se puede operar, sale en el acto.

## Cómo funciona por dentro

- Los precios de todas se leen cada 30 s; las medidas, en una vuelta de 15 min que empieza 20 s después del cierre de la vela. Los libros, cada 5 min (hasta 200 por vuelta).
- Las candidatas pasan el piso de liquidez: hasta 150. Lo que entra y sale de cada lista queda en `data/scanner`.
- **Lectura del mercado:** en bloque con correlación mediana de 7 días ≥ 0.70 y dispersión ≤ 3 puntos; por su lado con < 0.50 o ≥ 6. Es una hipótesis.
- Rutas: `/api/scanner/status`, `/api/scanner/list`, `/api/scanner/market`, `/api/scanner/coin/{moneda}`, `/api/scanner/config`, `/api/scanner/events`.

[ficha]
- Listas: En juego, Tendencia, Rápidos, Mis monedas.
- Costo en R: verde ≤ 0.10, rojo > 0.20; * = estimado.
- Solo mira: no envía ni graba.
- Agregar a la suite pasa por Activos.
- Detectores: Swing, sabios y SMC, DX, reglas; ninguno opera.
