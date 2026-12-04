---
id: suite.journal-informes
app: suite
pantalla: suite:journal/informes
tipo: referencia
titulo: Los informes del Journal
capitulo: 07 · Journal
orden: 4
actualizado: 2026-12-04
captura: suite-journal-informes.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/JournalView.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalStory.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalInsights.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalDashboard.jsx
  - 12.AltagraciaTradingSuite/server/journal_routes.py
---

Las respuestas del periodo: qué gana, qué pierde, dónde y por qué, y qué hacer ahora. Solo con la fuente Bybit.

[marcas]
1. **Tu periodo en una frase:** lo que gana y lo que pierde, la curva de R acumulado y las cifras: cuántos ganaron, el P&L neto, la peor caída y cuántas estrategias van en verde.
2. **Tus estrategias:** «¿Cuál me da dinero, y dónde?», una tarjeta por estrategia con su luz.

## Leer el informe nuevo

De arriba abajo:

1. **Tu periodo en una frase.** Con menos de 30 trades avisa: «Muestra pequeña: describe lo que pasó, todavía no prueba nada.»
2. **Tus estrategias.** Luz «va bien», «revisar» o «menos de 10: falta muestra». Un clic abre su diagnóstico, con «Solo esta en el detalle» y «Escribir una lección».
3. **El viaje de tus trades:** cuatro momentos y ocho preguntas:
   - ¿Qué cambió el resultado al decidir?
   - ¿Qué medida separa ganadoras de perdedoras?
   - ¿Qué me costaron los frenos de la central?
   - ¿Entré a buen precio?
   - ¿Cuánto dejé en la mesa?
   - ¿Cuántas posiciones tenía a la vez?
   - ¿Mis stops están bien puestos?
   - ¿Ayudó el imán de las liquidaciones?
4. **Qué hacer ahora:** hasta 3 pasos sacados de tus datos.

> [nota] Se arma solo al entrar. Mientras falten medidas de algún trade, se vuelve a pedir cada 5 s (hasta 30 veces): «Armando la respuesta del periodo…».

## El detalle

**▸ Ver el detalle** despliega dos partes.

**Qué distingue a las ganadoras de las perdedoras:**

1. Elige la estrategia (o «Todos los trades») y el momento de las medidas.
2. **Armar el informe.**
3. Lee la tabla por estrategia (Trades, Acierto, P&L neto, R por trade) y la de medidas (la mediana en ganadoras y en perdedoras, y cuánto **separa**).
4. **Medidas a Excel** exporta las medidas de cada trade.

**El seguimiento, en diez partes:**

- **Recorrido:** lo mejor contra lo peor en R de cada trade, y lo que quedó en la mesa.
- **Stops:** qué pasó en las 12 h después de cada stop: «barrido» si el precio luego fue al objetivo, o «bien cortado».
- **Liquidaciones:** si había más liquidado delante o detrás del trade, y cómo salió.
- **Costo de entrar:** el precio de cada orden de la central contra el cierre de la vela de su señal, en R.
- **Señales sin abrir:** las señales de la central simuladas: enviadas, frenadas o que solo avisaron.
- **Amontonado:** posiciones a la vez, racimos de 3 o más del mismo lado y su lazo con BTC.
- **Vivo vs backtest:** cada versión en vivo contra 2,000 caminos de su backtest.
- **Bloques:** qué bloque de la estrategia sobra.
- **Régimen:** cada estrategia según el régimen de 4h.
- **Lecciones:** reglas «a prueba» del tipo «no entrar cuando X está en contra», que **no operan**. Cada señal se compara con su sombra; con 30 o más se decide adoptarla, descartarla o borrarla.

**Dashboard de Trading:** el de App 1, con sus filtros y **Exportar a Excel** (hojas Trades, Resumen, Por origen y Por moneda).

> [cuidado] Una medida que «separa» en pocos trades puede ser azar. Antes de cambiar una estrategia por un informe, déjala como lección a prueba y espera 30 señales.

## Los avisos

- **«El informe no llegó: la respuesta del periodo queda para después.»:** el servidor tardó o falló; entra otra vez a Informes.
- Con Alpaca o Entrenamiento: Informes no aplica.

[ficha]
- Menos de 30 trades: describe, no prueba.
- Una medida que separa: probarla como lección primero.
- Lecciones: no operan; se deciden con 30 señales.
