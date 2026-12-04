---
id: suite.journal-trades
app: suite
pantalla: suite:journal/trades
tipo: referencia
titulo: Los trades, su ficha y su radiografía
capitulo: 07 · Journal
orden: 2
actualizado: 2026-12-04
captura: suite-journal-trades.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/JournalTrades.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalXray.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalStrategy.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalParts.jsx
  - 12.AltagraciaTradingSuite/web/src/JournalVisual.jsx
---

La lista de trades del periodo, agrupada por día, y la ficha de cada uno: qué pasó, con qué imágenes, qué leía la estrategia y si la entrada era buena aparte del resultado.

[marcas]
1. **Herramientas:** Todos, Abiertos, Ganadores y Perdedores (y De prueba, Excluidos y Archivados si hay alguno); los dos lados o uno; «Con imágenes», «Sin SL», la búsqueda en notas y estrategias, y **Seleccionar** para apartar trades de prueba.
2. **Los grupos:** primero «Abiertos ahora», después cada día con su P&L, sus trades, cuántos ganan y su R.
3. **El trade elegido:** hora, moneda, lado, origen, entrada → salida, P&L, R, duración y cuántas imágenes.
4. **La ficha:** moneda, lado, origen, P&L, R, duración y cómo cerró («cerró por TP», «por SL», «liquidación», «a mano»). «Ver en el gráfico» lo abre con sus líneas.
5. **Las partes de la ficha:** Radiografía, Resumen, Imágenes, Estrategia, Regla del laboratorio, Medidas y Notas.

Las marcas de una fila: «*» sin realizar (al precio marca), «≈» estimado, **SIN STOP** (abierto sin SL), «sin R», «antes» (ya estaba abierto al empezar el journal), **FUERA** (excluido de los análisis), **PRUEBA** (de prueba) y **ARCHIVADO**. Las filas apartadas salen atenuadas.

## Revisar un trade

1. Elige el periodo y, si quieres, filtra (Perdedores, una moneda).
2. Clic en el trade. La ficha abre en **Radiografía**.
3. Mira **Resumen**: el recorrido («lo máximo a favor… en contra…»), la trayectoria en R con velas de 5 minutos y la línea de tiempo con las imágenes y los niveles que elegiste.
4. **Imágenes:** Decisión, Apertura, Cierre, 10 velas después y las del análisis post-trade.
5. **Notas:** escribe por qué entraste y qué harías distinto (hasta 4000 caracteres) y **Guardar nota**.

> [nota] El separador entre la lista y la ficha se arrastra para cambiar su ancho; doble clic lo devuelve al de siempre.

## Apartar trades de prueba

Los trades abiertos solo para probar la app no deben contar. Desde el 04/12:

1. Pulsa **Seleccionar**. Sale una barra con «0 elegidos».
2. Clic en cada trade de prueba (o **Todos los de la lista**, después de filtrar). Cada uno se marca con ☑.
3. Elige qué hacer:
   - **Excluir de los análisis:** sigue en la lista, atenuado y con «FUERA», pero no cuenta en nada.
   - **Archivar:** sale de la lista; se ve con el filtro **Archivados**. Tampoco cuenta.
   - **Devolver:** un excluido o archivado vuelve a contar.
   - **Borrar…:** sale del journal para siempre. Pide confirmación.
4. Pulsa **Terminar de elegir**.

«No cuenta» quiere decir: fuera del Resumen, los Días, los Informes y el seguimiento, la barra de arriba («Hoy»), la Cabina del bot y los Semáforos. El total de cada día en la lista dice «N apartados, sin contar».

En la ficha de un excluido o archivado, **Devolver a los análisis** hace lo mismo sin entrar a elegir.

### Los trades de prueba

Desde el 04/12 se elige al enviar la orden si es **En firme** o **De prueba**: en el cuadro de confirmar del [panel de trading](pagina:suite.panel-trading) (fila «Trade») y en el ticket o la automática de una estrategia de la central ([Semáforos](pagina:suite.semaforos-frenos)).

- Un trade de prueba sale con **PRUEBA** y no cuenta en los análisis desde el principio.
- Para borrarlos juntos: filtro **De prueba** › **Seleccionar** › **Todos los de la lista** › **Borrar…**
- Si uno sí debe contar, **Devolver**: sigue con «PRUEBA», pero cuenta. En su ficha, **Sacarlo otra vez** lo vuelve a apartar.

> [cuidado] Borrar no toca el bot ni Bybit: lo que pasó en la cuenta sigue ahí, y el bot lo vuelve a traer al sincronizar. Por eso el journal guarda la marca y no deja devolver un borrado desde la app. Si dudas, archiva.

> [nota] Un trade abierto apartado sigue en la Cabina y en el gráfico mientras la posición exista: es una posición de verdad. Deja de contar al cerrarse.

## La radiografía

[marcas suite-journal-radiografia.png]
1. **Las 7 señales en puntos:** tendencia, volumen, order flow, lector VPA y SMC, liquidaciones, multitud y BTC. Verde a favor, gris neutral, rojo en contra.
2. **El momento:** al decidir, al abrirse o al cerrarse, con lo que cambió desde la decisión.

- **El veredicto** juzga la entrada aparte del resultado, por ejemplo «Buena entrada, mala suerte», con «al decidir, X de 7 a favor y Y en contra».
- **Una tarjeta por señal** con las medidas que la forman.
- En una señal en contra, **«Probar una lección con esto…»** guarda una regla «a prueba» que no opera: en [Informes](pagina:suite.journal-informes) › Lecciones se ve cuánto habría cambiado.

> [cuidado] La radiografía es una lectura, no una regla probada contra el azar. Sirve para preguntar, no para decidir sola.

## Las otras partes de la ficha

- **Estrategia:** en un trade de la central, lo que decía su estrategia en la vela de la señal (las capas, cada bloque y la tira de velas). En uno manual, las estrategias armadas en esa moneda al decidir.
- **Regla del laboratorio:** la lectura al decidir, como en el Observador de App 1, en dibujos (desde el 04/12):
  - **el puntaje:** «4 / 8 partes de la regla», con una barra de 8 segmentos y la lista ✓/× de cada parte; la franja ámbar «Lectura parcial» dice cuántos de los 45 días había grabados;
  - **los tres marcos:** 4h, 1h y 15m con su contexto (Alcista, Bajista o Consolidación, en verde si va con el trade), su eficiencia, el volumen a favor (la raya es el 50%) y su impulso («2.2x · 4.0 ATR»);
  - **dónde entró:** una regla de precio con tu entrada (línea negra), la zona y los impulsos; «cerca» en verde si quedó a 0.10% o menos, y lo que daría el azar;
  - **interés abierto** (4 barras por hora), **volumen de 15m** contra 1x y el **lector VPA** de −2 a +2 con el punto de cada marco.
- **Medidas:** cada medida en los tres momentos (al decidir, al abrirse, al cerrarse), incluidos 30 testigos en 9 grupos (EMA, VWAP, VPA, Elementos OF, liquidaciones, Hyperliquid, funding, BTC y régimen de 4h), en dibujos (desde el 04/12):
  - **Balance del trade:** cuántas medidas con dirección van a favor, sin inclinarse y en contra, y las 4 que más empujan de cada lado;
  - **cada grupo** se pliega con un clic; lo que se mide por marco sale como mapa de calor (verde a favor, rojo suave en contra, ámbar fuera de lo normal, gris sin dirección) y lo demás en fichas con su barra;
  - **Comparar** pone en cada celda el valor al decidir junto al del cierre. Una vacía dice por qué al pasar el mouse («ningún FVG», «nada en tu entrada»).

> [nota] La guía `docs/guias/GUIA_REGLA_Y_MEDIDAS.pdf` explica cada pieza de las dos pestañas con imágenes.

## Los avisos

- **«Armando la radiografía (las medidas del trade; la primera vez, de 10 a 30 s)…»:** espera; la primera vez pide velas a Bybit.
- **«Sin radiografía: …»** o **«La radiografía no llegó: …»:** faltan las medidas de ese trade (por ejemplo, uno «anterior» o muy viejo).
- **«Sin imágenes»:** las toma la pestaña 1; si estaba cerrada al abrirse el trade, no las hay. La de decisión solo existe si la orden salió del panel.
- **«Ningún trade con estos filtros»:** cambia el periodo, los filtros o la búsqueda.

## Errores comunes

- **Buscar cómo borrar una nota:** no se puede; las notas solo se agregan. Se borran las imágenes del análisis post-trade y, con **Seleccionar › Borrar…**, el trade entero del journal.
- **Borrar un trade que podrías querer ver después:** mejor archívalo; un borrado no vuelve desde la app.
- **Leer el R de un trade sin SL:** no tiene; queda fuera del R por trade.

## Cómo funciona por dentro

- La radiografía la arma el servidor (`/api/journal/xray/<id>`): cada señal es el promedio de tanh(valor × peso) de sus medidas, de −1 a +1; cuenta a favor por encima de 0.15.
- Las imágenes y lo elegido para el análisis viven en el servidor de la suite (`data/journal`); el trade, en el bot.
- Al excluir, archivar, devolver o borrar, la lista cambia en el acto y se guarda detrás; si el servidor no lo guarda, sale un aviso y la lista vuelve a como estaba.
- Lo de prueba: la decisión del panel lleva `test`, y la central anota el número de cada orden de prueba en `data/journal/test_orders.jsonl`. Un trade de prueba cuenta como excluido, salvo con la marca `counted` (devuelto).
- Las marcas de los trades apartados van en `data/journal/marks.json`, por número de trade (Bybit, Alpaca y entrenamiento). La ruta del journal sin `marked=1` ya los deja fuera, salvo los abiertos.

[ficha]
- Clic en el trade: abre en Radiografía.
- Veredicto: la entrada, aparte del resultado.
- Notas: solo se agregan, hasta 4000 caracteres.
- Imágenes: las toma la pestaña 1.
- Regla: cuántas de 8 partes y si la lectura es parcial.
- Medidas: la barra del balance y lo que más empuja en contra.
- Seleccionar: excluir, archivar o borrar los trades de prueba.
- De prueba: se elige al enviar; filtro «De prueba» para borrarlos juntos.
