---
id: suite.journal-resumen
app: suite
pantalla: suite:journal/resumen
tipo: referencia
titulo: El Journal y su Resumen
capitulo: 07 · Journal
orden: 1
actualizado: 2026-12-04
captura: suite-journal-resumen.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/JournalView.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalSummary.jsx
  - 12.AltagraciaTradingSuite/web/src/journalView.js
---

Cada trade real del bot, solo y sin escribir nada: entra al abrirse y se cierra con el resultado de Bybit, neto de comisiones. El Resumen responde «¿cómo me fue en este periodo?».

[marcas]
1. **Fuente:** Bybit, Alpaca (acciones) o Entrenamiento (acciones).
2. **Periodo:** este mes, el mes anterior, o los últimos 7, 30, 90 o 365 días (días de Colombia).
3. **Filtros:** Moneda y Origen (quién abrió el trade); Cuenta, si hay más de una. Valen para Resumen, Trades y Días.
4. **«Pedir cierres a Bybit»:** trae ya los cierres, sin esperar al minuto.
5. **P&L neto:** la suma del periodo, en USDT, con su mini curva.
6. **R por trade:** el R medio de los trades que tienen stop.
7. **P&L acumulado y por día**, en USDT o en R, con la mayor caída sombreada.
8. **El calendario del mes:** días ganadores y perdedores. «Ver los días» lleva a [Días](pagina:suite.journal-dias).

## Las seis cifras

- **P&L neto:** la suma del resultado de cada trade cerrado, ya con comisiones.
- **Acierto:** ganadores entre el total. Un trade en 0 no cuenta como ganador ni perdedor.
- **Factor de beneficio:** lo ganado entre lo perdido. «∞» si no hubo pérdidas.
- **Ganancia y pérdida media**, y la relación entre las dos.
- **R por trade:** el resultado de cada trade sobre lo que arriesgaba su stop inicial; promedio de los que tienen stop («… R en N con SL»).
- **Mayor caída:** la mayor bajada desde un máximo del P&L acumulado, con sus días y su R. «Sin caídas en el periodo» si no hubo.

Debajo: **Por origen** (Panel, Central, Analizador, Externa…), **Por moneda** (las 8 primeras) y la **Distribución de R** («N trades con SL · M sin SL no entran»).

> [nota] **Externa** es un trade abierto en Bybit a mano o con otra app: el bot lo anota, pero sin SL no tiene R.

## Cómo entra un trade

1. El bot ve una posición nueva por su WebSocket y la anota con su origen, su entrada, su SL y su TP.
2. Al cerrarse, Bybit da el resultado neto. El bot lo pide al arrancar, cada minuto y 3 s después de que la posición baja.
3. Si Bybit no lo da, el bot lo arma con las ejecuciones: sale con **«≈»** (estimado) y se reemplaza solo cuando llega el de Bybit.
4. La pestaña 1 de la suite guarda las imágenes de apertura, cierre y 10 velas después.

> [cuidado] Un trade no se puede editar: el Journal es lo que pasó en Bybit. Lo que sí se agrega son notas (en la ficha del trade).

Los trades de prueba se apartan en [Trades](pagina:suite.journal-trades) con **Seleccionar** (desde el 04/12): excluidos, archivados o borrados, no cuentan en estas cifras, el calendario ni la barra de arriba.

## Los avisos

- **«Sin trades cerrados · periodo»:** no hay cierres con esos filtros. Cambia el periodo, quita los filtros o pide los cierres.
- **«N ejecución(es) nueva(s) de Bybit.»** o **«Sin novedades en Bybit.»:** la respuesta de «Pedir cierres».
- **«El journal no responde»** con «Intentar otra vez»: el bot o el servidor no contestan. Si dice «El bot que está corriendo es de antes del journal: reinícialo (puerto 5000).», reinicia el bot.

## Cómo funciona por dentro

- La página lee el Journal cada 15 s y el P&L abierto cada 2 s.
- El R lo calcula el bot: resultado neto / (|entrada − SL inicial| × cantidad cerrada).
- El estimado resta la comisión de cierre real y una de apertura estimada (0.055 %).

[ficha]
- Entra solo: abrir y cerrar en Bybit basta.
- «≈» = cierre estimado; se corrige solo.
- R sobre el stop inicial; sin SL, sin R.
- No se borra ni se edita; se agregan notas.
