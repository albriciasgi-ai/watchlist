---
id: suite.tut-revisar-trade
app: suite
pantalla: suite:journal/trades
tipo: tutorial
titulo: Revisar un trade cerrado: radiografía y lecciones
capitulo: 12 · Tutoriales
orden: 2
duracion: 10 minutos
actualizado: 2026-12-04
archivos:
  - 12.AltagraciaTradingSuite/web/src/JournalTrades.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalXray.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalStory.jsx
---

Después de cerrar un trade: ver si la entrada era buena aparte del resultado, qué pasó mientras estaba abierto, y dejar una lección «a prueba» si algo estaba en contra.

## Paso 1 · Encuentra el trade

[marcas suite-journal-trades.png]
1. **Herramientas:** «Perdedores» o la búsqueda acortan la lista.
2. **Los días:** cada grupo con su P&L y su R.
3. **El trade**, con su P&L, su R y cuánto duró.

En **Journal › Trades**, elige el periodo arriba, filtra si quieres y haz clic en el trade.

**Deberías ver:** la ficha a la derecha, con el P&L neto, la R y cómo cerró («cerró por SL», «por TP», «a mano»).

**Si no lo ves:** si el trade no está, pulsa «Pedir cierres a Bybit» o amplía el periodo. Ver [El Journal y su Resumen](pagina:suite.journal-resumen).

**Por qué importa:** la R dice el resultado en unidades de riesgo: un −1 es un stop normal; menos que −1, el stop resbaló o no había stop.

## Paso 2 · Lee la radiografía

[marcas suite-journal-radiografia.png]
1. **Las 7 señales** al decidir: verde a favor, rojo en contra.
2. **El momento:** cambia a «Al abrirse» y «Al cerrarse» para ver qué cambió.

La ficha abre en **Radiografía**. Lee el veredicto («Buena entrada, mala suerte», «Entrada floja»…) y las tarjetas en rojo.

**Deberías ver:** «al decidir, X de 7 a favor y Y en contra» y una tarjeta por señal con sus medidas.

**Si no lo ves:** la primera vez tarda de 10 a 30 s («Armando la radiografía…»). «Sin radiografía» quiere decir que faltan sus medidas.

**Por qué importa:** separa la calidad de la entrada de la suerte. Un trade ganador con 5 de 7 en contra no es un modelo a repetir.

## Paso 3 · Mira el recorrido

En la pestaña **Resumen** de la ficha:

1. «lo máximo a favor… en contra…»: cuánto llegó a ir a favor antes de cerrar.
2. La **trayectoria** en R, con velas de 5 minutos, y la línea de tiempo con las imágenes y los niveles que elegiste al decidir.

**Deberías ver:** la curva del trade con las líneas de +1R y −1R.

**Por qué importa:** un perdedor que llegó a +1.5R pide revisar la salida, no la entrada.

## Paso 4 · Deja una lección a prueba (opcional)

En una tarjeta en rojo de la radiografía, pulsa **«Probar una lección con esto…»**, revisa la regla y **Guardar a prueba**.

**Deberías ver:** «Lección guardada «a prueba». En Informes › Lecciones se ve cuánto habría cambiado…».

**Por qué importa:** la lección no opera. Cada señal nueva se compara con su sombra; con 30 o más decides si la adoptas. Así no cambias una estrategia por un solo trade. Ver [Los informes](pagina:suite.journal-informes).

## Paso 5 · Escribe una nota

En **Notas**, escribe por qué entraste y qué harías distinto, y **Guardar nota**.

> [nota] Las notas solo se agregan: no se editan ni se borran.

[ficha]
- Radiografía: la entrada, aparte del resultado.
- Recorrido: cuánto fue a favor antes de cerrar.
- Lección a prueba: 30 señales antes de decidir.
