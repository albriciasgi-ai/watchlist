---
titulo: Interés abierto
subtitulo: Open Interest y OI-Volume Confluence: qué miden, cómo los calcula la app, cómo leerlos en el gráfico y lo que se ha medido con ellos.
cubre: Guía 7 de 10 · Indicadores: Open Interest (Histogram, Cumulative y Flow) y OI-Volume Confluence.
archivo: GUIA_INTERES_ABIERTO.pdf
actualizado: 2026-12-04
---

# Qué es el interés abierto

El **interés abierto** (OI, por *open interest*) es la cantidad de contratos de futuros que siguen abiertos en un momento dado. En los perpetuos de Bybit se cuenta en monedas: un OI de 85,000 en BTCUSDT son 85,000 BTC en posiciones abiertas, sumando todos los largos (o todos los cortos: son la misma cantidad).

Cada contrato tiene dos dueños, uno largo y uno corto. Por eso el OI no dice cuántos compran o venden, sino **cuántas posiciones siguen vivas**. Sube cuando entran posiciones nuevas por los dos lados y baja cuando salen por los dos lados.

[esquema contratos.svg pie=«Las cuatro formas en que se cruza una operación. Solo dos mueven el OI.»]

## Volumen e interés abierto no son lo mismo

- **El volumen** cuenta todo lo que se negoció en la vela: abrir, cerrar y pasar posiciones de mano.
- **El OI** es un saldo: cuántas posiciones quedan abiertas al final. Una vela con muchísimo volumen puede dejar el OI igual, si casi todo fue gente que cerraba frente a gente que abría.
- **El delta** (Volume Delta) dice quién fue más agresivo, el comprador o el vendedor con orden a mercado. No dice si abría o cerraba. El OI completa esa parte.

> [clave] Precio, delta y OI responden tres preguntas distintas: **adónde** fue el precio, **quién empujó** con órdenes a mercado y si ese empuje **abrió o cerró** posiciones.

## Las cuatro combinaciones con el precio

La lectura clásica cruza el sentido del precio con el del OI. Cada cuadrante propone quién está moviendo el mercado:

[esquema cuadrantes.svg]

1. **Precio sube y OI sube:** entran largos nuevos con orden a mercado. Del otro lado, alguien abre cortos con órdenes límite. Hay dinero nuevo detrás de la subida.
2. **Precio sube y OI baja:** la subida la hacen cortos que compran para salir, por cobertura o por liquidación. Cuando terminan de salir, se acaba el combustible.
3. **Precio baja y OI sube:** entran cortos nuevos agresivos, o largos que compran la caída con límite. Se acumulan posiciones de los dos lados: una de las dos va a quedar atrapada.
4. **Precio baja y OI baja:** salen los largos, vendiendo o liquidados. Si la caída del OI es brusca y grande, es una **purga**: el mercado se limpia de apalancamiento.

> [cuidado] Esta tabla describe **quién empujó**, no **adónde va** el precio. En BTC, después de un día en cualquiera de los cuatro cuadrantes, las seis velas de 4 horas siguientes no se separan del promedio (capítulo 7).

# De dónde salen los datos

## Qué guarda la app

- **BTC:** el OI de Bybit cada 5 minutos, desde el **4 de agosto de 2020**, en `OrderFlowData/oi/BTCUSDT_5min.csv`. Tiene un solo hueco de 20 minutos (8 de febrero de 2021).
- **Las demás monedas:** el OI que se bajó junto con sus velas (`backtesting_cache`). En monedas sin ese archivo el panel puede no tener datos de fechas viejas.
- **Los marcos de 15m, 1h y 4h** toman el dato de 5 minutos que cae justo en el **inicio** de cada vela, igual que los entrega Bybit (Bybit da los mismos valores en todos sus marcos: es la misma foto).
- Si falta el dato exacto, el panel usa **el último conocido antes** de la vela (relleno hacia adelante). Antes del primer dato no hay nada que mostrar.

> [nota] El backtesting global usa además otra serie, el OI de 5 minutos de Bybit y de Binance en `OrderFlowData/oi/5m/`. El gráfico no la usa.

## Sin futuro

El panel solo recibe las velas que la simulación ya mostró. El dato de cada vela es el del **inicio** de esa vela, que ya existía cuando la vela empezó. En la simulación manual y en la suite el panel nunca ve lo que viene.

## Una vela de atraso

Ese mismo cuidado tiene un costo. El OI es una foto tomada al inicio de cada vela. La barra de la vela N es la foto de N menos la de N−1. Esa resta mide lo que pasó **durante la vela anterior**:

[esquema calculo.svg]

En el gráfico se ve así: una vela grande que cierra muchas posiciones muestra su barra naranja en **la vela siguiente**, no en ella misma. El capítulo 6 lo muestra con la caída del 10 de octubre de 2025.

> [trampa] Al leer una vela cerrada, la barra que le corresponde es **la de la vela de su derecha**. Con la vela en formación, la última barra todavía habla de la vela anterior.

> [nota] Esto no pasa en el backtesting global ni en sus filtros de OI: allí el OI de cada vela es el conocido **a su cierre** (`flow_filters.oi_at_close`), y el cambio cae en la vela correcta. El panel y el probador están corridos una vela entre sí.

# Open Interest: el panel y sus tres modos

[captura panel.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, simulación iniciada el 11/10/2025 a medianoche: los cinco días antes, con la caída del 10 de octubre a la derecha. Paneles más altos que de fábrica y el Volume Profile apagado.» numeros=no]

[captura panel.png recorte=200,490,1166,278 pie=«De cerca: los tres paneles de abajo.»]

[marcas]
1. **Panel Open Interest** en modo Histogram, con el estilo Nítido: «Interés abierto · cambio por vela». Una barra por vela; a la derecha, la escala (+17559 / −17559) es la barra más grande de la vista.
2. **El pie:** el cambio y el OI de la última vela a la vista («Δ −626 · OI 48369»).
3. **La barra de la purga:** −17,559 BTC de OI, en la vela que sigue a la de la caída (la de la mecha larga). Es la vela de atraso del capítulo 2.
4. **Panel OI-Volume Confluence** («Confluencia de interés abierto y volumen»).
5. **Un grupo «4x»:** cuatro barras rojas sueltas en cuatro días. Cuentan como un grupo porque no hubo ninguna verde entre ellas (capítulo 4).
6. **▲ ▼:** suben o bajan el panel entre los demás. El borde de arriba de cada panel se arrastra para darle más alto.

## El selector de modo

El modo se elige en la lista de **Indicadores**, en el desplegable que aparece junto a «Open Interest» cuando está encendido. Vale para el marco a la vista: 1h puede estar en Flow y 4h en Histogram.

[captura modo-selector.png recorte=683,30,683,330 ancho=75% pie=«La lista de Indicadores del marco de 1h.»]

[marcas]
1. **El selector del modo**, junto a «Open Interest»: Histogram, Cumulative o Flow.

[esquema modos.svg pie=«Una serie inventada de 60 velas, dibujada con las mismas fórmulas del panel: sube parejo, una purga, quieto y una recarga.»]

## Histogram (de fábrica)

- **Qué calcula:** `OI(vela) − OI(vela anterior)`. En la primera vela a la vista, 0.
- **Cómo lo dibuja:** azul hacia arriba si el OI subió, naranja hacia abajo si bajó. Con el estilo Nítido, los colores de «interés abierto» del estilo y el título «Interés abierto · cambio por vela».
- **Escala:** la barra más grande **de lo que está a la vista** llena medio panel. Los números de la derecha (+N / −N) son ese máximo. Al desplazarse o hacer zoom, la escala cambia.
- **Para qué sirve:** ver de un vistazo dónde entró y dónde salió dinero, y cuánto comparado con lo demás de la vista.

## Cumulative

- **Qué calcula:** la suma de los cambios **desde la primera vela a la vista**. Arranca en 0 en el borde izquierdo.
- **Cómo lo dibuja:** cada vela es un tramo de la suma, de su valor anterior al nuevo: azul si sube, naranja si baja. El título dice «Open Interest Cumulative Delta» y el pie, la suma y el OI.
- **Para qué sirve:** ver la tendencia del OI en la ventana: si se viene cargando o descargando a lo largo del movimiento. Es la lectura del «OI que crece progresivamente» antes de entrar.

[captura modo-acumulado.png recorte=200,540,1166,228 pie=«El mismo día en Cumulative: en cuatro días el OI apenas se movió (+3,571 en lo más alto); la purga se lleva 23 mil BTC y la suma termina en −19,441. Este modo no tiene título en español con Nítido.»]

> [trampa] Como la suma empieza en el borde izquierdo, **cambia al desplazar el gráfico**. Un mismo tramo puede verse en positivo o en negativo según dónde empiece la vista. Compara la forma, no el número.

## Flow

- **Qué calcula:** el OI menos su media exponencial de **13** velas, y eso suavizado con otra media exponencial de **3**. Es la idea de «OI Flow Sentiment» de LuxAlgo.
- **Cómo lo dibuja:** verde azulado sobre cero, rojo bajo cero. La barra se ve **más tenue** cuando retrocede (sobre cero y más baja que la anterior, o bajo cero y menos negativa).
- **Lectura:** sobre cero, el OI crece más rápido que su tendencia reciente; bajo cero, se descarga. Un cambio de signo marca un giro en el ritmo de entrada de posiciones.
- **Lo que no tiene:** el suavizado (3) no se puede cambiar desde la app, y el «Price Sentiment» del indicador original existe en el código, pero no tiene interruptor: no se dibuja.

[captura modo-flow.png recorte=200,540,1166,228 pie=«El mismo día en Flow: cuatro días cerca de cero (verde cuando el OI crecía más rápido que su media de 13 velas, rojo cuando más lento) y el desplome lo hunde. Las barras tenues del final retroceden: la media alcanza al OI.»]

> [trampa] Las medias de 13 y 3 arrancan en la **primera vela a la vista**. Las primeras 15-20 velas del borde izquierdo todavía se están acomodando, y su valor depende de dónde empiece la vista.

## Lo que muestra el panel cuando no hay datos

| Lo que dice | Por qué |
|---|---|
| «⏳ Descargando Open Interest de Bybit...» | Está pidiendo el OI de lo que está a la vista. Pasa en segundos. |
| «Datos de OI disponibles desde: …» | La vista es anterior al primer dato. Avanza hasta esa fecha. |
| «Sin datos de OI para este periodo (Bybit no tiene datos tan antiguos)» | No hay ningún dato de OI antes de la vista. |
| «OI: … (sin cambios en rango visible)» | Todos los cambios de la vista son 0: la vista es posterior al último dato guardado, y el relleno hacia adelante repite el último valor. |
| «❌ Error cargando Open Interest» | El backend no respondió. Mira si está corriendo (puerto 9000). |

# OI-Volume Confluence

Marca las velas en que **el delta del volumen y el cambio del OI se mueven fuerte y hacia el mismo lado**: compradores agresivos con posiciones nuevas (verde), o vendedores agresivos con posiciones que se cierran (rojo).

## Cómo lo calcula

[esquema confluencia.svg]

1. Toma el **delta** de cada vela de Volume Delta (real si la moneda tiene almacén de trades, estimado por el color de la vela si no) y el **cambio del OI** de cada vela, el mismo del Histogram.
2. Pasa cada serie a **z-score** de **20** velas: cuántas desviaciones se aleja ese valor del promedio de las 20 últimas, con él incluido. Las primeras 19 velas a la vista quedan en 0.
3. **Verde** si los dos z son positivos y **rojo** si los dos son negativos. Si van en contra, no se dibuja nada.
4. Solo quedan las velas con **los dos z por encima de 1.5** en valor absoluto, y con fuerza (z del delta × z del OI) de **1.0** o más.
5. El alto de la barra es esa fuerza. **Las dos, verde y roja, van hacia arriba**, porque el producto de dos negativos también es positivo.
6. **Grupos:** si hay 3 o más barras **del mismo color seguidas entre las que pasan el filtro**, se pinta un fondo con borde punteado y su «3x», «4x»…

> [trampa] Un grupo cuenta barras seguidas **entre las que se dibujan**, no velas seguidas. Dos barras verdes con diez velas vacías en medio siguen siendo el mismo grupo. En la captura del capítulo 3, un «4x» abarca **cuatro días** con cuatro barras sueltas.

> [trampa] El cambio del OI que usa es el del Histogram, que va **una vela atrasado** (capítulo 2). La confluencia compara el delta de **esta** vela con el OI de **la anterior**. En un movimiento que dura varias velas casi no importa; en una vela suelta, sí.

## Lo que no hace

- **No marca divergencias.** La leyenda todavía dice «Diverge», pero esas barras ya no se dibujan.
- **No mira el precio.** Verde no significa que la vela subió: significa compra agresiva y OI subiendo. Una vela bajista con esas dos cosas también sale verde.
- **No funciona sola:** necesita **Volume Delta** y **Open Interest** encendidos. Sin ellos dice «Requiere Volume Delta y Open Interest activos».
- **Con el OI en Flow,** igual usa el cambio por vela del Histogram, no el Flow.
- El filtro de fuerza de 1.0 casi no filtra nada: con los dos z sobre 1.5, el producto ya es de 2.25 o más. Solo cuenta si bajas los mínimos de z.

## El pie del panel

Abajo a la izquierda, el estado de la **última vela** («Sube», «Baja» o «━») y sus dos z («V:+1.8 OI:+2.1»). Esa etiqueta se calcula aunque la vela no pase el filtro: «Sube» con z de 0.3 solo dice que los dos son positivos.

# Los ajustes

## Open Interest

| Ajuste | De fábrica | Dónde | Qué cambia |
|---|---|---|---|
| Modo | Histogram | Desplegable junto al nombre, en la lista de Indicadores | Histogram, Cumulative o Flow. Por marco. |
| Alto del panel | 150 px | El borde de arriba del panel | Se guarda por moneda junto con el orden de los paneles. |
| Suavizado del Flow | 3 | — | Fijo en el código. |

## OI-Volume Confluence (el engranaje junto a su nombre, en la lista de Indicadores)

[captura confluencia-ajustes.png recorte=433,135,500,730 ancho=62% pie=«El modal de la confluencia, con los valores de fábrica (se desplaza hacia abajo).»]

[marcas]
1. **Detectar Clusters de OI + Volumen:** encendido; mínimo **3** barras (de 2 a 10).
2. **Filtros de Señales:** Mín. Z-Score Volumen **1.5**, Mín. Z-Score OI **1.5**, Mín. Strength **1.0**.
3. **Visualización:** altura del indicador **100** px y ancho de las barras **0.9**.

Más abajo, **▶ Configuración Avanzada** abre el periodo de los z-score (**20** velas) y los colores.

| Si quieres… | Cambia |
|---|---|
| Ver más barras, más débiles | Baja los dos z mínimos a 1.0. |
| Solo los extremos | Sube los dos z mínimos a 2.0. |
| Que la referencia sea un día entero en 1h | Periodo de 24. |
| Ver solo grupos largos | Mínimo de barras en 4 o 5. |

> [cuidado] Los ajustes de la confluencia **no se guardan**: al recargar la página vuelven los de fábrica.

> [nota] Los colores que elijas en el modal se respetan con cualquier estilo. Si no los tocas, la confluencia usa los colores de subida y bajada del estilo.

# Cómo leerlo: casos reales

Cinco casos de BTCUSDT en 1h, todos de la historia guardada. Cada uno lo eligió `herramientas/casos_oi.py`, que busca los días más marcados de cada cuadrante con el mismo cálculo del panel. La simulación se inició el día siguiente, así que las 24 velas del caso son las últimas a la vista.

## Caso 1 · Precio sube y OI sube

[captura caso-sube-sube.png recorte=200,40,1166,728 pie=«4 de marzo de 2026: el precio +7.4 % y el OI +15.9 % en 24 velas.»]

- **Qué mirar:** el 4 de marzo, desde la mañana, cada vela verde grande lleva una barra azul alta (recuerda: la barra va una vela a la derecha). Antes, del 28 de febrero al 3 de marzo, el precio subía con barras de los dos colores.
- **La confluencia** marca un grupo verde «6x», pero abarca **cuatro días**: son seis barras sueltas sin ninguna roja entre ellas, no seis velas seguidas.
- **La barra más alta de la vista** (+3,279, el 2 de marzo a media mañana) sale justo a la derecha de la vela verde que rompe de 66,000 a 69,000: es el OI que entró en la ruptura.
- **Lectura:** se abren largos con mercado y hay quien les vende abriendo cortos. Es la subida «con dinero nuevo» de la tabla.

## Caso 2 · Precio sube y OI baja

[captura caso-sube-baja.png recorte=200,40,1166,728 pie=«6 de febrero de 2026: el precio +9.0 % y el OI −10.9 % en 24 velas.»]

- **Qué mirar:** el 6 de febrero, el rebote desde 63,000 hasta 71,000 va con barras **naranjas**. La más grande de la vista (−3,051) sale justo a la derecha de la vela del mínimo.
- **Antes,** el 5 de febrero, la caída iba sobre todo con barras azules: el cuadrante 3. Los cortos que entraron en la caída son los que cierran en el rebote.
- **Lectura:** cortos que compran para salir. La subida es real, pero la empujan posiciones que se cierran, no dinero nuevo.

## Caso 3 · Precio baja y OI sube

[captura caso-baja-sube.png recorte=200,40,1166,728 pie=«4 de febrero de 2026: el precio −7.3 % y el OI +11.9 % en 24 velas.»]

- **Qué mirar:** el 4 de febrero el precio baja de 76,000 a 70,800 y las barras son casi todas **azules**; la más alta de la vista (+2,512) llega en la última parte de la caída. El 3 de febrero, la caída de 78,000 a 73,000 también sumó OI.
- **La confluencia** pone dos barras verdes en días de caída: verde no quiere decir vela verde, sino delta y OI positivos a la vez.
- **Lectura:** cortos nuevos agresivos, o largos que compran la caída con límite. Las posiciones se acumulan y una de las dos partes va a quedar atrapada. Son los días justo antes del caso 2.

## Caso 4 · Precio baja y OI baja: la purga del 10 de octubre de 2025

[captura panel.png recorte=1040,40,326,728 ancho=58% numeros=no pie=«10 de octubre de 2025, de cerca: el OI −32 % en el día; −25.5 % en una sola hora.»]

- **Qué mirar:** la vela de la mecha larga, la de las 16:00 (hora de Colombia), y **una vela después**, la barra naranja gigante. Es la vela de atraso del capítulo 2 en un caso real: con el OI de 5 minutos se ve que el desplome ocurrió entre las 16:10 y las 16:25, dentro de la vela de las 16:00, y el panel lo pone en la de las 17:00.
- **Lectura:** liquidaciones en cadena. La escala del panel queda dominada por esa barra y el resto de la vista se ve plano: haz zoom o desplázate para leer lo demás.

## Caso 5 · El OI salta en una hora

[captura caso-salto.png recorte=200,40,1166,728 pie=«24 de junio de 2026: el OI +8.1 % durante la vela de las 09:00, con el precio −0.4 %. El panel pone la barra en la vela de las 10:00.»]

- **Qué mirar:** la barra azul de +4,230, mucho más alta que todas las de la semana. Su vela de verdad es la de su izquierda (la vela de atraso): una vela pequeña en medio de una caída fuerte.
- **Lectura:** entraron muchas posiciones de golpe en plena caída, y esa hora el precio casi no se movió: alguien las absorbió con límite del otro lado. Es la idea de la «trampa de absorción» de Byko. Aquí el precio siguió bajando hasta 59,000 y después rebotó a 61,300: el salto no dijo hacia dónde.
- **Lo medido:** en el backtesting global, esa trampa no le ganó al azar (capítulo 7).

# Lo medido

## Lo que se probó antes

| Idea | Dónde | Resultado |
|---|---|---|
| Trampa de absorción (OI salta sin que el precio avance), Byko | Backtesting global, 1h y 4h, 50 monedas (21/11) | En 1h separa +0.29 R contra las llegadas sin el salto, pero **no le gana al azar**, y con el OI de Bybit solo se va. |
| Purga de OI (reversión tras una caída brusca del OI), Byko | Ídem | **Pierde como el azar** en 1h. |
| Ruptura con el OI subiendo lento y parejo, Byko | Ídem | Sin ventaja. Ninguna regla de Byko pasó. |
| OI acumulado: cuánto OI entró en 7, 14 o 30 días | 8 reglas, 50 monedas (19/11) | La cantidad casi no ordena (+0.05 R en 30 días). |
| OI **sostenido**: qué parte de los pasos de 4h subió en 14 días | Ídem | Lo más parejo: +0.05 R en 9 de 10 rupturas y 5 de 6 giros, también en la fase 3. **Modula, no decide.** Quedó como filtro `flow.steady` (≥ 0.52). |
| B5: FVG nuevo + EMA 50 + **OI sube 2 % en 6 velas** | Fases 1 a 3 (20/11) | Pasó la fase 2 (+0.20 R) y **cayó en la fase 3** (−0.03 R). |
| Tu lectura: el OI creciendo en 4 bloques antes de entrar | Ronda 3 de order flow, 95 días de BTC (5/11) | Hipótesis fijada; el corte exploratorio iba a favor con muy pocos casos (12 contra 15). Sin validar. |

## Medido para esta guía

¿Qué hace el precio después de un día en cada cuadrante? BTC en 4h, del 25 de octubre de 2021 al 4 de noviembre de 2026 (las velas del caché de App 1): al cierre de cada vela, el cambio del precio y del OI de las 6 velas anteriores (un día). Luego, cuánto se movió el precio en las 6 velas siguientes, en ATR de 14. Sin costos ni entradas: solo describe.

| Después de un día con… | Velas 2021-23 | Siguiente día 2021-23 (ATR) | Velas 2024-26 | Siguiente día 2024-26 (ATR) |
|---|---|---|---|---|
| Precio sube, OI sube | 1,262 | +0.08 ± 0.30 | 1,679 | +0.09 ± 0.21 |
| Precio sube, OI baja | 1,085 | +0.11 ± 0.26 | 1,580 | +0.11 ± 0.21 |
| Precio baja, OI sube | 1,288 | −0.02 ± 0.24 | 1,552 | −0.03 ± 0.23 |
| Precio baja, OI baja | 1,144 | −0.04 ± 0.25 | 1,425 | +0.06 ± 0.21 |
| Todas las velas | 4,781 | +0.03 ± 0.13 | 6,236 | +0.06 ± 0.11 |

> [medido] Ningún cuadrante se separa del total: las diferencias (0.1 ATR o menos) quedan muy dentro del margen (± 0.2 a 0.3 ATR, contando una ventana de cada seis como independiente). El de «precio baja, OI baja» cambia de signo entre los dos periodos. **El cuadrante dice quién empujó el día que pasó, no qué hará el precio el día siguiente.** El script es `herramientas/casos_oi.py` y sus números quedan en `datos/casos_oi.json`.

## Qué queda por probar

- **Tu regla de la ronda 3** (el OI creciendo en 4 bloques de 4 horas antes de entrar) en todo el historial sin los 95 días ya vistos: está fijada en `REGLAS_RONDA3.md`.
- **La confluencia como filtro con la vela corregida** (OI al cierre, como en el probador): el filtro `conf` del backtesting global ya la usa así. La del panel, nunca se midió.

# Dónde más se usa

## En la cocina

Los bloques del grupo «Gráfico» leen las series que el panel calcula con tus ajustes. **El indicador tiene que estar encendido** en ese marco; si no, la cocina dice «enciende Open Interest».

| Serie | Qué es | Bloques que la usan |
|---|---|---|
| `oi_hist` | La barra del Histogram | Un valor muy grande (`pgrande`, de fábrica 3 veces la mediana de 100 velas), sobre o bajo cero, pasa un umbral |
| `oi` | El OI acumulado | Sube o baja en N velas (`psube`), pasa un umbral. En la cocina es el cambio de las **últimas 1,000 velas**, no el de la vista (29/11) |
| `oi_flow` | El Flow | Sube o baja, sobre o bajo cero, cruza el cero (`pcruza`), gira (`pgiro`), pasa un umbral |

## En el backtesting global

| Filtro | Qué pide |
|---|---|
| OI sube / OI baja | El OI cambió más de 2 % en las últimas 6 velas, hacia ese lado. |
| Confluencia (`conf`) | Como el panel, pero con el OI al cierre de la vela: el delta y el OI del lado del trade. |
| Sin confluencia en contra | Lo mismo, al revés: deja todo menos los dos en contra. |
| OI sostenido (`steady`) | Al menos 52 % de los pasos de 4h del OI subieron en los últimos 14 días. |

## En la suite

La suite muestra el mismo gráfico de App 1 con velas en vivo: los dos paneles se ven igual. El servidor de la suite calcula el OI para las estrategias en vivo con las mismas reglas (`kitchen_page.py`).

# Errores comunes y ficha

## Errores comunes

- **«Encendí Open Interest y la confluencia sigue diciendo que lo requiere»:** también falta **Volume Delta**.
- **«La barra grande no está en la vela del movimiento»:** está en la siguiente. Es la vela de atraso.
- **«El acumulado dice otra cosa que ayer»:** la suma empieza en el borde izquierdo de la vista.
- **«Todo el panel se ve plano»:** hay una barra enorme en la vista (una purga) que fija la escala. Desplázate o haz zoom.
- **«Cambié los ajustes de la confluencia y se perdieron»:** no se guardan; vuelven al recargar.
- **«Verde, pero la vela es roja»:** la confluencia no mira el precio, solo el delta y el OI.
- **«El OI se ve plano al final»:** la fecha es posterior al último dato guardado de esa moneda.

## Ficha

| | Open Interest | OI-Volume Confluence |
|---|---|---|
| Qué mide | Cuántas posiciones entran o salen en cada vela | Velas con delta y OI extremos del mismo lado |
| Cálculo | OI al inicio de la vela menos el de la anterior | z de 20 velas de los dos; los dos sobre 1.5 |
| Modos | Histogram, Cumulative (desde el borde izquierdo), Flow (EMA 13 y 3) | Verde: los dos suben; rojo: los dos bajan |
| Escala | La de lo que está a la vista | Percentil 95 de la vista |
| Atención | Una vela de atraso | Grupos por barras dibujadas, no por velas; ajustes sin guardar |
| Lo medido | Ninguna regla con OI le ganó al azar; el sostenido modula +0.05 R | Nunca medida como señal en el panel |
