---
id: suite.journal-dias
app: suite
pantalla: suite:journal/dias
tipo: referencia
titulo: Los días
capitulo: 07 · Journal
orden: 3
actualizado: 2026-12-04
captura: suite-journal-dias.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/JournalSummary.jsx
---

El periodo día por día: cuánto se ganó o perdió cada día y cada semana, para ver rachas y días malos de un vistazo.

[marcas]
1. **Cada día** del calendario: su P&L y «N trades · W ganan». El color es más fuerte cuanto más ganó (verde) o perdió (rojo).
2. **La semana:** el total de cada semana.
3. **Los días del periodo:** Día («Hoy» el de hoy), Trades, Ganan, P&L, R, el mejor y el peor trade.

## Usarlo

1. Elige el periodo y los filtros arriba (los mismos del [Resumen](pagina:suite.journal-resumen)).
2. Busca los días en rojo fuerte o las semanas en rojo.
3. Clic en un día (en el calendario o en la tabla): lleva a [Trades](pagina:suite.journal-trades) con solo ese día. El chip «Día d/mm ×» quita el filtro.

> [nota] Los días son de Colombia: un trade cerrado a las 8 p. m. cuenta en ese día, aunque en UTC ya sea el siguiente.

## Para responder preguntas

- **¿Pierdo más los lunes, o después de un día malo?** Mira la columna de la semana y los días seguidos en rojo.
- **¿Un día malo fue un solo trade?** Compara «Peor» con el P&L del día.

[ficha]
- Clic en un día: sus trades.
- Color más fuerte, más ganado o perdido.
- Días de Colombia.
