# Galería 3 · Williams y SMC: lo que marcó el usuario y qué hacer

El usuario revisó la galería 3 (27/11/2026): **Sí 10 · No 17 · No sé 1** de 28 casos. Sus marcas, tal como las copió,
están en `OrderFlowData/research/pruebas_backtesting/2026-11-21/evidencia/etapa7/galeria_marcas_3.txt`.

Cada No, No sé y nota se revisó con las velas de su caso, el código y la imagen que vio el usuario. Las propuestas se
midieron en BTC 4h, fase 1 (8,076 velas, del 25/04/2020 al 31/12/2023):
- los tres sabios, con `backend/tests/audit/medir_galeria3_williams.py`, que repite exactamente las señales de las
  corridas de la galería (844, 955 y 978);
- SMC, con `backend/tests/audit/medir_galeria3_smc.py`.

Sus salidas están en `evidencia/etapa7/medir_galeria3_williams.txt` y `medir_galeria3_smc.txt`. Todo es solo lectura, y
las horas son de Colombia.

**Sin fallos del motor:** cada elemento hace lo que dice su código. Lo que salió:
- conceptos distintos de los de la app, con propuestas medidas;
- tres cosas de las imágenes (O-44, O-45 y O-46);
- un texto de la ficha que dice más de lo que mide la app (E-20).

| Elemento | Marcas | Lo principal |
|---|---|---|
| Barra divergente | 1 Sí · 3 No | la «angulación» de hoy casi no filtra; el ángulo entre el precio y los labios separa tus cuatro casos |
| AO tres barras | 4 No | no mira si antes hubo un 1.er sabio. El 259 sí lo tenía, y la imagen no lo mostraba |
| Ruptura de fractal | 2 Sí · 2 No | basta la mecha: pedir el cierre más allá del fractal coincide con tus cuatro marcas |
| Ruptura de estructura | 2 Sí · 2 No | el CHoCH que viste en la 42 es de la estructura interna; la galería usó la mayor |
| Order block | 1 Sí · 3 No | la galería lo corrió a mercado y mostró la ruptura (O-21); tu definición es el rebote |
| Breaker | 3 Sí · 1 No sé | la ruptura con volumen, como opción; y la señal en el regreso |
| Barrido de iguales | 1 Sí · 3 No | sin límite de antigüedad (E-14), y ninguno de tus casos giró |

## 1. Los tres sabios de Williams

Las corridas de la galería van a mercado, con stop de 1.5 ATR y 3R. Los sabios van con sus valores de fábrica:
`lookback` 1, `angBars` 5, `minGapAtr` 0, el AO en contra y los dientes.

### Barra divergente (1.er sabio): 1 Sí y 3 No

**Qué hace la app hoy:**
- **La forma** (en un largo; un corto, al revés): un mínimo más bajo que la vela anterior, el cierre en su mitad de
  arriba, la vela entera bajo las tres líneas y el AO rojo.
- **La «angulación» de hoy** (`angBars` 5): la distancia de la barra a la mandíbula tiene que ser mayor que la de 5 velas
  antes. No mide un ángulo ni si las líneas se abren. De 886 barras con la forma, quita 42 (5%).
- **`minGapAtr`** (0): la distancia mínima de la barra a la mandíbula, en ATR. Con 0 no pide nada.

| Caso | Marca | Lo que viste | Estiramiento (a la línea más cercana) | Ángulo contra los labios |
|---|---|---|---|---|
| 56 · corto, 12/11/20 03:00 | No | el precio cerca del Alligator; siguió derecho | 0.26 ATR | 6.0° |
| 165 · corto, 25/02/22 19:00 | No | lo mismo; mejor el largo en el mínimo de la izquierda | 0.92 ATR | 2.2° |
| 246 · largo, 19/04/23 19:00 | No | descenso constante, alineado con el Alligator | 1.80 ATR | 16.0° |
| 301 · largo, 26/12/23 11:00 | Sí | separado, con un ángulo leve | 1.71 ATR | 29.8° |
| 164 · largo, 23/02/22 23:00 | — | el mínimo de la izquierda del 165, el que señalaste | 2.36 ATR | 49.9° |

- **El 164** es un trade de la misma corrida: la app sí tomó ese largo, y ganó 3R.
- **En el 246** los labios ya bajaban con el precio (−0.11 ATR por vela, contra −0.03 en el 301): es el «alineado» que
  viste.
- **El Alligator abierto no separa:** el 301, el Sí, tiene las líneas cruzadas y la menor abertura de los cuatro (0.19
  ATR). Lo que ves como «más abierto» es la distancia del precio al Alligator.
- **Con la entrada del libro** (una orden stop en el otro extremo de la barra, que se cancela si antes el precio pasa el
  extremo de la barra), el 56 no habría entrado: se cancelaba el 12/11/20 11:00. La galería corrió la barra a mercado.

**Propuesta 1, la angulación como la describes:** el ángulo entre dos rectas, desde la última vela que tocó el Alligator
(donde el precio lo cruzó) hasta la barra divergente:
- la del precio, del precio medio de esa vela al de la barra;
- la de los labios, en esas mismas velas.

Las pendientes van en ATR por vela (1 ATR por vela son 45°), sin futuro. En las 844 señales de hoy la mediana es 14.5°.

| Regla | Señales (de 844) | 56 · 165 · 246 · 301 · 164 |
|---|---|---|
| ángulo ≥ 15° | 405 | no · no · sí · sí · sí |
| **ángulo ≥ 20°** | 309 | no · no · no · sí · sí |
| **ángulo ≥ 25°** | 238 | no · no · no · sí · sí |
| ángulo ≥ 30° | 172 | no · no · no · no · sí |
| ≥ 20° en lugar de la angulación de hoy | 324 (15 nuevas) | no · no · no · sí · sí |

- **20° o 25°** dejan fuera tus tres No y conservan el Sí y el 164.
- **Contra los labios, y no contra los dientes:** con los dientes, el 246 da 26.4° y el 301 32.5°; solo los separa un
  umbral de 30°, con menos de 4° a cada lado.
- **Lo que no sirve:**
  - el estiramiento solo no separa el 246 del 301 (1.80 contra 1.71);
  - `minGapAtr` con 2.0 saca el 301 y deja el 246, al revés de lo que buscas.

### AO tres barras (2.º sabio): 4 No

Tres barras seguidas del AO de un color tras una del otro. La app no mira si antes hubo un 1.er sabio.

| Caso | El último 1.er sabio del mismo lado | ¿Vigente? |
|---|---|---|
| 87 · largo, 26/02/21 19:00 | 6 velas antes; en la vela siguiente el precio pasó su mínimo, y su orden nunca se llenó | no |
| 144 · corto, 19/09/21 03:00 | 21 velas antes; se llenó, pero el precio pasó su máximo antes del 2.º | no |
| **259 · corto, 09/01/23 23:00** | **3 velas antes (09/01/23 11:00), con su orden llenada** | **sí** |
| 287 · largo, 19/06/23 19:00 | 28 velas antes, y después hubo uno corto | no |

**El 259 sí tenía su 1.er sabio.** La imagen no lo mostraba: con una regla del 2.º sabio, el indicador Tres sabios
enciende solo el 2.º, y tampoco el Alligator (O-45).

**Propuesta 2, el 2.º sabio solo tras un 1.er sabio del mismo lado, vigente.** Vigente quiere decir:
- el precio no pasó su extremo contrario, que es su stop;
- no hubo después un 1.er sabio del otro lado;
- tiene 50 velas o menos.

| Variante | Señales (de 955) | 87 · 144 · 259 · 287 |
|---|---|---|
| uno en las 10 velas anteriores | 403 | sí · no · sí · no |
| **vigente** | 348 | no · no · sí · no |
| activado (vigente y con su orden llenada) | 329 | no · no · sí · no |
| activado, con la barra de la propuesta 1 (≥ 20°) | 152 | no · no · no · no |

Con la propuesta 1, el 259 sale: su barra divergente tiene 19.5°.

### Ruptura de fractal (3.er sabio): 2 Sí y 2 No

A mercado, la señal es la vela cuyo máximo (largo) o mínimo (corto) pasa el último fractal de su lado, con el fractal del
lado correcto de los dientes. **Basta la mecha.**

- **Caso 1 (56):**
  - **La ruptura:** el fractal es el mínimo 12845 del 24/10/20 23:00. La vela del 26/10/20 03:00 lo pasó por 5 USD y
    cerró 299 arriba: la entrada a mercado fue en 13146, del otro lado.
  - **El 3 verde de la mitad** es otra ruptura, larga, la del fractal 13162, el 24/10/20 19:00. No se operó porque el
    trade anterior seguía abierto.
  - **La app y el indicador usan la misma regla** (`williams.py` y `williams.js`, con paridad): el indicador también
    dibuja el 3 rojo en la vela de la ruptura corta.
- **Caso 4 (274):** sí pasó el fractal 25834, con la mecha: llegó a 25755 y cerró en 25921.6, 87.6 USD arriba. Sí tenía
  antes el 1.º y el 2.º (un 1.er sabio corto el 24/08/23 03:00 y un 2.º a las 15:00), y la imagen no los mostraba (O-45).
- **Casos 2 y 3 (83 y 219):** la vela cerró más allá del fractal (99.5 y 46.5 USD). Ninguno tenía un 1.er sabio vigente
  antes.

**Propuesta 3, la vela cierra más allá del fractal:** 978 → 675 (499 de las de hoy y 176 nuevas: un fractal que solo
se pasó con la mecha sigue esperando su cierre). **Coincide con tus cuatro marcas** (No · Sí · Sí · No). Hoy el 49% de
las rupturas pasan el fractal solo con la mecha y cierran de vuelta.

**Propuesta 4, tras el 1.º y el 2.º del mismo lado** (tu condición): un 1.er sabio vigente y un 2.º después de él.

| Regla | Señales (de 978) | 56 · 83 · 219 · 274 |
|---|---|---|
| tras un 1.er sabio vigente y un 2.º | 173 | no · no · no · sí |
| igual, si un 1.er sabio contrario solo anula al anterior al llenarse su orden | 230 | no · sí · no · sí |
| las propuestas 3 y 4 juntas | 126 | no · no · no · no |

Con tu condición salen el 83 y el 219, que marcaste Sí, y queda el 274, que sí tenía su 1.º y su 2.º.

## 2. SMC

Las corridas de la galería van con la estructura mayor (pivotes de 50 velas), a mercado.

### Order block: 1 Sí y 3 No, y la galería no mostraba el regreso

**Qué pasó:** la señal del order block es la vela de la ruptura que lo crea. A mercado, como la regla de la galería, se
entra en esa ruptura: sus 57 trades son los de la ruptura de estructura, vela por vela (ya anotado como O-21). Las cuatro
imágenes del order block son las de la ruptura, con la zona lejos. La página decía «la señal es el regreso del precio a
esa zona», y eso solo pasa con una entrada limit en la zona (O-44).

| Caso | Marca | El order block | Entrada de la galería | El primer regreso |
|---|---|---|---|---|
| 11 | No | largo, de la vela del 25/03/21 07:00, de 50504 a 52373.5 | 63017, en la ruptura del 13/04/21 03:00 | lo toca el 17/04/21 19:00 y esa vela cierra arriba: rebote. Se rompe el 22/04 |
| 16 | No | corto, del 15/06/21 11:00, de 39798 a 41300 | 30680.5, el 25/06/21 23:00 | el 25/07/21 19:00, con rebote; se rompe el 30/07 |
| 42 | Sí, con nota | largo, del 13/02/23 11:00, de 21327.5 a 21673 | 24330.4, el 15/02/23 15:00 | el 08/03/23 15:00, con rebote; se rompe el 09/03 |
| 52 | No | corto, del 08/08/23 15:00, de 29662 a 30265.8 | 28545.9, el 17/08/23 03:00 | el 16/10/23 07:00, con rebote; se rompe el 22/10 |

**Propuesta 5, la señal en el rebote** («la señal ocurre cuando el precio regresa al order block y rebota en él»; «se
debe entrar en el rebote»): la vela que vuelve a la zona y cierra fuera de ella, del lado del order block, antes de
cerrar más allá de su borde lejano.

| Variante | Señales (de 57) |
|---|---|
| la vela que toca la zona cierra fuera | 29 |
| puede cerrar fuera hasta 3 velas después del primer toque | 33 |
| sin límite, mientras la zona siga viva | 35 |

En tus cuatro casos la vela del primer toque ya cierra fuera, de 4 días a 2 meses después de la ruptura. Con esa señal el
order block deja de ser la ruptura, y a mercado se entra en el rebote.

- **El FVG en la movida que rompió** (tu nota del 52): con la estructura mayor lo tienen los 57, así que no filtra nada.
  Con la interna (pivotes de 5 velas), 241 de 443.
- **Tras una consolidación** (tu nota del 16: «no ha salido del rango horizontal»): falta definirla para medirla. Una
  forma sería pedir que la ruptura salga de una caja del Régimen.

### Breaker: 3 Sí y 1 No sé

La señal es la vela que cierra más allá del order block, del lado contrario. Hace lo que dice.

| Caso | Marca | El breaker | Volumen de la ruptura | El regreso |
|---|---|---|---|---|
| 4 | Sí, con nota | largo, del OB del 14/01/21 (de 37778.5 a 40076), roto el 06/02/21 03:00 | 1.4 veces la mediana de las 20 anteriores | la vela siguiente lo toca y cierra arriba |
| 14 | Sí | corto, del OB del 28/10/21 (de 57476 a 61540), roto el 18/11/21 15:00 | 1.2 veces | la vela siguiente |
| 28 | No sé | largo, del OB del 13/09/22 (de 20758 a 22794), roto el 21/01/23 03:00, 130 días después | 3.9 veces | 5 velas después |
| 31 | Sí | corto, del OB del 03/04/23 (de 27175 a 28081.2), roto el 11/05/23 07:00 | 3.3 veces | la vela siguiente |

**Propuesta 6, la ruptura con volumen** (tu nota del 4: «que se pueda seleccionar»): una casilla, apagada de fábrica,
que pide la vela de la ruptura con 2 veces o más la mediana del volumen de las 20 anteriores. De 44 quedan 35. Salen el
4 (1.4 veces, el que notaste sin volumen) y el 14 (1.2).

**Propuesta 7, la señal en el regreso** (tu duda del 28: «no sabemos si está actuando como soporte»): el precio vuelve a
la zona rota y una vela cierra fuera, del lado del breaker.

| Variante | Señales (de 44) |
|---|---|
| la vela que toca la zona cierra fuera | 25 |
| hasta 3 velas después del toque | 31 |
| sin límite | 33 |

En tus casos el regreso llega en la vela siguiente a la ruptura, salvo en el 28 (5 velas después).

### Barrido de iguales: 1 Sí y 3 No

La señal es la vela que pasa el nivel de dos pivotes casi iguales y cierra de vuelta; va contra el lado barrido. En los
cuatro casos hubo barrido y cierre de vuelta. Lo que falta es el giro.

| Caso | Marca | Los iguales | El barrido | ¿Giró en las 6 velas siguientes? |
|---|---|---|---|---|
| 5 | No | mínimos del 28/07/20 19:00 y el 30/07/20 07:00, en 10835 | 16 velas después, en la vela del desplome del 01/08/20 (de 12011 a 10529.5; cierra en 11333) | no |
| 13 | Sí, con nota | máximos del 18 y el 19/03/22, en 42397 | 13 velas después (máximo 42573; cierra en 42215) | no |
| 32 | No | mínimos del 03 y el 04/03/23, en 22141 | 16 velas después (mínimo 21919; cierra en 22314.1) | no |
| 36 | No | máximos del 18/04/23 07:00 y 15:00, en 30500 | **383 velas después** (dos meses), al final de la subida de junio | no |

- **En la 36** los iguales son de dos meses antes: no están en la imagen, y el barrido llega al final de una subida
  fuerte. El barrido no tiene límite de antigüedad (E-14): la mediana es de 10 velas, y el más viejo, de 3,300.
- **En la 32** la mecha del barrido (hasta 21919) está, pero dentro de la zona azul del elemento, entre el marcador
  «barrido» y los textos de la salida: se distingue mal (O-46).

**Propuesta 8, iguales recientes:** el barrido a 30 velas (5 días) o menos del segundo pivote. De 49 quedan 37; con 60
velas, 39. Sale la 36.

**Propuesta 9, el giro confirmado** («que barra dos swings y vaya en la dirección contraria»; «hace falta el barrido
antes del movimiento fuerte»): la señal ya no es la vela del barrido sino la primera de las 6 siguientes que cierra más
allá de su extremo contrario (sobre su máximo si barrió mínimos).
- De 49 quedan 17; con 3 velas, 9.
- Con una ruptura de la estructura interna a favor en lugar del cierre, 8.
- **Tus cuatro casos salen,** también el 13, que marcaste Sí con la nota de que no giraba con fuerza.

### Ruptura de estructura: 2 Sí y 2 No

Las cuatro hacen lo que dice la definición: el cierre pasa el último pivote de la estructura mayor.

| Caso | Marca | La ruptura | Lo que viste |
|---|---|---|---|
| 11 | Sí | BOS al alza del pivote del 13/03/21 en 61939.5, cierre 1,077 arriba | — |
| 16 | No | CHoCH a la baja del pivote del 08/06/21 en 30980, cierre 300 abajo | «el precio está en un canal: no hay tendencia» |
| 42 | No | BOS al alza del pivote del 01/02/23 en 24280, cierre 50 arriba, tras una subida de 2,800 | «¿la entrada no debía ser en el CHoCH de abajo, junto al OB?» |
| 52 | Sí | BOS a la baja del pivote del 01/08/23 en 28555.6, cierre 10 abajo | — |

- **En la 42,** el CHoCH que viste es de la estructura interna (pivotes de 5 velas), el 14/02/23 11:00 en 22079, al
  comienzo de la subida. La galería usó la estructura mayor, que llega tarde.
- **La regla ya deja elegir** la estructura (interna o mayor) y el tipo de ruptura (BOS, CHoCH o las dos). Con la
  interna hay 443 rupturas (194 BOS y 249 CHoCH), contra 57 de la mayor.
- **En la 16,** dejar solo los BOS la saca: de 57 quedan 25, y siguen el 11, el 42 y el 52. El filtro de régimen («solo
  fuera del rango mayor») no separa: deja 8 de 57 y ninguno de tus cuatro.
- **Pregunta 10:** para operar la ruptura de estructura, ¿piensas en la interna (el CHoCH al comienzo del movimiento,
  como en la 42) o en la mayor?

## 3. De las imágenes

- **O-44, el order block a mercado:** sus imágenes son las de la ruptura de estructura. Con la propuesta 5 se capturaría
  el rebote; si no, la galería tendría que correrlo con una entrada limit en la zona.
- **O-45, los tres sabios:** con una regla de un sabio, el indicador Tres sabios muestra solo ese sabio, y con el 2.º no
  se enciende el Alligator. No viste el 1.er sabio del 259 ni el 1.º y el 2.º del 274. Para juzgar «después del 1.º y el
  2.º», las capturas tienen que mostrar los tres sabios y el Alligator.
- **O-46, el barrido de iguales y el breaker:**
  - la imagen empieza 5 velas antes de la señal, y los iguales pueden quedar fuera (la 36);
  - la zona del elemento y los textos tapan la mecha del barrido (la 32);
  - en el breaker y el order block la imagen termina 2 velas después de la señal: no se ve si la zona aguanta.
- **E-20, la ficha de la barra divergente:** dice que las líneas del Alligator «se van abriendo», y la app no lo mide.
  En las señales de hoy, las líneas están cruzadas en el 29%; en el 165 se cerraban (de 1.70 a 0.44 ATR).
- **Una observación, sin cambio propuesto:** el indicador Fractales pinta en gris un fractal que, en la vela en que se
  supo, quedaba del lado equivocado de los dientes; el 3.er sabio mira los dientes de la vela que lo pasa. En 79 de las
  978 rupturas se ve un 3 sobre un fractal gris (en ninguno de tus casos).

## 4. Para decidir

| # | Elemento | Propuesta | Señales: hoy → con la propuesta | Tus casos |
|---|---|---|---|---|
| 1 | Barra divergente | el ángulo contra los labios, de 20° o 25° | 844 → 309 o 238 | quedan como los marcaste |
| 2 | AO tres barras | solo tras un 1.er sabio vigente | 955 → 348 | queda el 259, que sí tenía su 1.er sabio |
| 3 | Ruptura de fractal | la vela cierra más allá del fractal | 978 → 675 | quedan como los marcaste |
| 4 | Ruptura de fractal | solo tras el 1.º y el 2.º | 978 → 173 | salen el 83 y el 219 (Sí) y queda el 274 |
| 5 | Order block | la señal en el rebote (la vela que toca, o hasta 3 velas) | 57 → 29 o 33 | entran en el rebote |
| 6 | Breaker | casilla: la ruptura con volumen (2 veces) | 44 → 35 | salen el 4 y el 14 |
| 7 | Breaker | la señal en el regreso | 44 → 25 o 31 | el regreso, casi siempre en la vela siguiente |
| 8 | Barrido de iguales | iguales de 30 velas o menos | 49 → 37 | sale la 36 |
| 9 | Barrido de iguales | la señal en el giro (6 velas) | 49 → 17 | salen los cuatro |
| 10 | Ruptura de estructura | ¿la estructura interna o la mayor? Y, para la 16, ¿solo BOS? | 57 → 25 con solo BOS | — |

**Las propuestas 3 y 4 de la ruptura de fractal no van juntas sin perder tus Sí:** juntas dejan 126 señales y ninguno de
los cuatro casos.

## 5. Si se aplican

- **Un motor 10 del probador:** quedan fuera solo las corridas que usan un elemento que cambió.
- **Los sabios cambian también** en el indicador Tres sabios de App 1 (`williams.js`, que debe seguir igual a
  `williams.py`), en la cocina, en el barrido y en la detección de la suite (`wise_smc_watch.py`).
- **SMC, lo mismo:** `smcStructure.js` y `smc.py` van con paridad, y los usan la cocina y la suite.
- **Los casos se capturan otra vez,** con los arreglos de las imágenes. Los que ya eran caso conservan su clave y tu
  marca.

## 6. Lo que decidió el usuario (28/11)

Respondió las dos preguntas abiertas; las demás propuestas quedaron como se recomendaron (1 con 20°, 2, 3, 5 y 7 hasta
3 velas, 6, 8 con 30 velas y 9 con 6):
- **Propuesta 4:** «Sí, siempre luego de los sabios 1 y 2». Va junto con la 3: la ruptura de fractal cierra más allá y
  solo tras el 1.º y el 2.º.
- **Pregunta 10:** «se podría dejar la opción de escoger una o las dos» estructuras. Y para operar el BOS: «me parece
  mejor hacerlo al retraerse luego del rompimiento, luego del swing low que hay arriba en la parte derecha de la imagen.
  Estaría entrando luego de la última vela roja de la derecha» (caso 42).

## 7. Lo que se hizo (29/11): el motor 10

Detalle en `Backtester/CLAUDE.md`, «PROBADOR DE REGLAS DEL OBSERVADOR», «Motor 10». Cada señal va donde el usuario la
operaría, y la de antes queda como opción.

**La ruptura de estructura en la retracción**, leída en las velas del caso 42:
1. tras la ruptura (15/02/23 15:00) el precio sube a 25,296;
2. vuelve al nivel roto (24,280) y lo pasa: la vela roja grande del 16/02/23 15:00;
3. la vela verde de las 19:00 hace el mínimo (23,340);
4. la roja de las 23:00 no hace otro: es la señal. Se entra en la apertura siguiente, 23,640.1.

La regla pide que el precio se aleje primero, con una vela que pase el extremo de la vela de la ruptura. Sin eso, en el
caso 52 tomaba como retracción la mecha de la vela siguiente a la ruptura. El 52 sale: no tuvo retracción.

**Medido en BTC 4h, fase 1** (`tests/audit/medir_motor10.py`; con las opciones de antes da lo de la galería):

| Elemento | Antes | Motor 10 | Tus casos |
|---|---|---|---|
| Barra divergente | 844 | 309 | queda el 301; salen el 56, el 165 y el 246 |
| AO tres barras | 955 | 169 | salen los cuatro (el 259, con su barra a 19.5°) |
| Ruptura de fractal | 978 | 95 | salen los cuatro |
| Ruptura de estructura | 57 | 34 | el 11, el 16 y el 42, en su retracción (9, 3 y 8 velas después); sale el 52 |
| Order block | 57 | 33 | los cuatro, en su rebote |
| Breaker | 44 | 31 | los cuatro, en su regreso (23 con la casilla del volumen) |
| Barrido de iguales | 49 | 17 | salen los cuatro |

**Las imágenes:**
- **O-44:** el order block ya muestra el rebote: es su señal.
- **O-45:** en el trade elegido se ven también los sabios que la regla pide antes, con el Alligator y el AO, y las
  capturas de los sabios llevan los paneles.
- **O-46:**
  - cada caso empieza tantas velas antes como pide su señal (los iguales, el 1.er sabio, la ruptura) y lleva un margen
    de precio;
  - el order block y el breaker siguen 12 velas después de la señal: se ve si la zona aguanta.
- **E-20:** la ficha de la barra divergente describe el ángulo y ya no dice que las líneas «se van abriendo».

**La página 3**, rehecha con los 28 casos del motor 10 (`G10_<código>`):
- la barra divergente 301 conserva tu marca (clave WD-12);
- de los demás casos que marcaste, la señal nueva del mismo elemento entra como caso nuevo, con la nota «era el caso
  del usuario»: los order blocks y los breakers en su rebote y su regreso, y las rupturas 11, 16 y 42 en su retracción;
- los que salieron se reemplazan con otros casos de la corrida;
- al pie de cada caso va lo que midió el motor 10: el ángulo, el 1.er y el 2.º sabio de antes, la retracción, el toque y
  el rebote, el volumen de la ruptura del breaker, los iguales y su barrido.

## 8. Segunda revisión (29/11), con el motor 10

El usuario revisó la página del motor 10: **Sí 20 · No 8** de 28 (`evidencia/etapa7/galeria_marcas_3b.txt`).
- **Todos Sí:** la ruptura de estructura, el breaker y el barrido de iguales.
- **Los No:** tres de la barra divergente, dos del AO tres barras, uno de la ruptura de fractal y dos del order block.
- **Una estrategia nueva:** el «sabio breakout».

Medido en BTC 4h, fase 1, con `tests/audit/medir_galeria3b.py`; su salida está en `evidencia/etapa7/medir_galeria3b.txt`.

### La barra divergente y los sabios que la piden

Las notas del usuario:
- 57: «la barra divergente debe tener un pabilo largo hacia abajo»;
- 113: «no parece tener suficiente angulación»;
- 127: «no tiene suficiente angulación, los alligators estaban entrecruzados»;
- y en los 1.er sabios de los No del 2.º y el 3.º: «faltaba la angulación», «entrecruzados», «angulación insuficiente».

| 1.er sabio | Marca | Ángulo | Contacto | De la barra a las líneas | Mecha del giro | Líneas |
|---|---|---|---|---|---|---|
| 194 | Sí | 29.8° | 3 velas antes | 1.71 ATR | 0.61 | los labios fuera; dientes y mandíbula cruzados |
| del AO 26 | Sí | 33.3° | 3 | 1.46 | 0.47 | abiertas |
| del AO 30 | Sí | 29.2° | 4 | 1.87 | 0.66 | abiertas |
| 57 | No | 25.2° | 4 | 1.92 | **0.17** | abiertas |
| 113 | No | 21.7° | 1 | **0.45** | 0.65 | cruzadas |
| 127 (y la del AO 67) | No | 32.6° | 1 | **0.29** | 0.56 | casi juntas (0.21 ATR) |
| del AO 83 | No | 42.8° | 1 | **0.88** | 0.45 | cruzadas |
| del fractal 50 | No | 20.9° | 1 | **0.24** | 0.64 | cruzadas |
| del fractal 62 | No | 34.0° | 2 | **0.86** | 0.82 | cruzadas en 3 de las 5 velas de antes |
| del fractal 16 | (el 3.º, Sí) | 21.3° | 1 | 0.62 | 0.61 | cruzadas |
| del fractal 23 | (el 3.º, Sí) | 32.6° | 1 | 0.32 | 0.64 | abiertas |

- **El ángulo de los No es alto** porque el contacto fue en la vela anterior: medido sobre una o dos velas, cualquier paso
  da un ángulo grande. Es lo que el usuario no ve como angulación.
- **Lo que separa es la distancia** de la barra a las líneas: la «cauchera» de su primera revisión («el precio mucho más
  lejos de él… entre más estirado más fuerte es el retroceso»). Con el motor 10 ya está el ángulo, y la distancia hace
  el resto.
- Con las líneas no alcanza: el 194, un Sí, tiene los dientes y la mandíbula cruzados.

**Propuesta 11, la barra a 1 ATR o más de las líneas y con mecha del giro de un tercio del rango o más:**
- **La barra divergente:** de 309 a 143. Salen los siete No, y quedan los tres 1.er sabios que el usuario aceptó.
- **El 2.º sabio:** de 169 a 120. Siguen el 26 y el 30 (Sí) y salen el 67 y el 83 (No).
- **La ruptura de fractal:** de 95 a 75, y salen los cuatro casos.
  - El 50 y el 62 salen bien: el usuario dijo que su 1.er sabio no servía. El 50 pasa al sabio breakout (abajo).
  - **El 16 y el 23, que marcó Sí, también salen.** Su 1.er sabio está a 0.62 y 0.32 ATR de las líneas, como el 127.
    No son sabios breakout: la vela de antes tenía las líneas abiertas.
  - **Pregunta 12:** ¿el 3.er sabio pide el 1.er sabio con la distancia, aunque salgan el 16 y el 23? Si no, el 2.º y el
    3.º seguirían aceptando el 1.er sabio de hoy, y volverían el 67 y el 83, que marcó No.

### El order block

Las notas del usuario:
- 4: «se forma en el rebote, sería en la vela verde de la izquierda, una vez que se ha devuelto»;
- 7: «lo mismo… o también en la que aparece el stoploss».

En los dos, la vela del primer toque es un impulso contra la zona:
- 4: una roja de 3.09 ATR, de 60,066 a 54,771;
- 7: una verde de 3.37 ATR.

El motor 10 la tomaba como el rebote porque cierra fuera. En los Sí, la vela del toque es más chica: 1.07 ATR en el 23 y
0.76 en el 29.

**Propuesta 13, saltar la vela del toque si es un impulso de 1.5 ATR o más contra la zona,** y esperar desde la siguiente:
- quedan 33 señales;
- el 4 pasa a la vela verde del 17/04/21 23:00, la que señaló el usuario;
- el 7 pasa a la vela siguiente (25/07/21 23:00);
- el 23 y el 29 quedan igual.

Lo que no sirve:
- pedir el color del order block mueve el 29, un Sí (30 señales);
- con 1 ATR se mueve el 23.

**En el 7, el usuario también ve la entrada en el regreso a la zona** del 26/07/21 11:00. Esa vela sube a 40,555, dentro
de la zona, y ahí tocó el stop de 1.5 ATR de la corrida. Con el stop detrás de la zona (el «borde lejano», 41,300) seguía
el trade.

### El sabio breakout (pedido del usuario)

En el 3.er sabio 50: «Esta podría ser otra estrategia diferente: con los alligators entrecruzados, romper el fractal con
volumen para hacer un breakout. Implementemos eso (sabio breakout podemos llamarlo)». Esa ruptura (10/04/23 11:00) traía
7.7 veces la mediana del volumen, con las líneas cruzadas en la vela de antes.

**Propuesta 14, el sabio breakout:**
- **La señal:** con las tres líneas del Alligator cruzadas (ni abiertas hacia arriba ni hacia abajo) en la vela de antes,
  una vela cierra más allá del último fractal de su lado, con 2 veces o más la mediana del volumen de las 20 anteriores.
- **El lado:** largo si rompe hacia arriba, corto si rompe hacia abajo. No pide ni el 1.º ni el 2.º sabio.
- **Cuándo se sabe y la zona:** al cerrar esa vela. La zona va del fractal al cierre, así el stop «borde lejano» queda
  detrás del nivel roto.

| Variante | Señales (BTC 4h f1) |
|---|---|
| **líneas cruzadas, volumen ≥ 2 veces** | **61** (28 largos) |
| líneas cruzadas, volumen ≥ 1.5 veces | 88 |
| el Alligator «dormido» de la app (cruzadas o abertura < 0.5 ATR), volumen ≥ 2 veces | 103 |
| líneas cruzadas, sin pedir volumen | 134 |

El 50 entra en todas. Pedir el fractal fuera de la boca casi no cambia nada (de 61 a 61).

## 9. Lo que decidió el usuario (29/11), segunda revisión

«Sí, aplícalas», con tres precisiones:
- **El 1.er sabio:** «es mejor medirlo por distancia, más que por ángulo». Responde también la pregunta 12: el 2.º y el
  3.º piden el 1.er sabio con la distancia, aunque salgan el 16 y el 23.
- **El sabio breakout:** «el alligator debe estar entrecruzado durante varias velas, no sólo la última antes del
  breakout. Que se pueda configurar la cantidad de velas».
- **La galería:** «dame otra galería sólo con los cambios para poder ver si en verdad es lo que quiero que identifique».

## 10. Lo que se hizo (29/11): el motor 12

Detalle en `Backtester/CLAUDE.md`, «PROBADOR DE REGLAS DEL OBSERVADOR», «Motor 12». Medido con
`tests/audit/medir_motor12.py`; su salida está en `evidencia/etapa7/medir_motor12.txt`.

**La barra divergente con la cauchera** (a 1 ATR o más de las líneas y mecha del giro de 0.33 del rango): de 309 a 143.
- Salen los siete No de la segunda revisión y los tres de la primera (56, 165 y 246); quedan el 194 y el 164.
- **El ángulo de 20° sigue.** Medirla solo por la distancia y la mecha deja 320 barras y devuelve el 246 de la primera
  revisión, que marcaste No («descenso constante, alineado con el Alligator»): está a 1.80 ATR de las líneas, pero con
  16°. La distancia es la medida principal y el ángulo saca las barras que bajan junto con el Alligator. Se apaga en la
  regla con 0.

**El 2.º y el 3.º:** de 169 a 120 y de 95 a 75. Siguen el 26 y el 30; salen el 67, el 83, el 50, el 62 y, como dijiste,
el 16 y el 23. Con menos 1.er sabios hay señales nuevas (29 y 24): una barra del otro lado pegada al Alligator, que ya no
es 1.er sabio, deja de cancelar al que vale.

**El sabio breakout:** con el Alligator **dormido** en cada una de las velas de antes. «Dormido» es como lo dibuja la app:
las líneas cruzadas o casi juntas, a menos de media ATR. En tu caso 50 las líneas se cruzaban solo en las 2 velas de antes
de la ruptura, pero el Alligator dormía desde hacía 12: pedir las líneas cruzadas en cada vela lo dejaba fuera desde 3.

| Velas dormido | Volumen ≥ 2 veces | ≥ 1.5 | Sin pedir |
|---|---|---|---|
| 3 | 71 | 105 | 171 |
| **5 (de fábrica)** | **62** | 87 | 129 |
| 8 | 34 | 44 | 70 |
| 10 | 28 | 36 | 48 |

El 50 entra en todos (12 velas dormido, 7.7 veces el volumen). Las velas y el volumen se eligen en la regla y en el modal
del indicador.

**El order block:** de las 33 señales, 12 tienen un toque de impulso; 9 pasan a una vela posterior. El 4 pasa a la vela
verde del 17/04/21 23:00 y el 7 a la del 25/07/21 23:00; el 23 y el 29 no cambian.

**La galería de los cambios:** `revision_visual/galeria/GALERIA_3b_cambios_motor12.html`, 20 casos, solo con lo que
cambió:
- **la barra divergente:** 4 que quedan y no habías visto (el motor 12 solo quita barras);
- **el AO tres barras y la ruptura de fractal:** 4 de las señales nuevas cada uno. Al pie va la barra que antes las
  cancelaba y por qué ya no es un 1.er sabio;
- **el order block:** los 4 que se movieron, con tu 4 y tu 7;
- **el sabio breakout:** 4, con tu 50.

Los casos empiezan sin marca (claves `<código>12-<trade>`). La página 3 queda como estaba, con tus marcas.

## 11. Tercera revisión (30/11): la galería de los cambios del motor 12

El usuario revisó `GALERIA_3b_cambios_motor12.html`: **Sí 13 · No 7** de 20 (`evidencia/etapa7/galeria_marcas_3c.txt`).
- **Todos Sí:** la ruptura de fractal (14, 17, 25 y 41) y el order block (4, 7, 17 y 24), este con una nota para los cuatro.
- **Los No:** dos de la barra divergente, tres del AO tres barras (y el 1.er sabio del cuarto) y dos del sabio breakout.

Cada caso se revisó con sus velas. Medido en BTC 4h, fase 1, con `tests/audit/medir_galeria3c.py`; su salida está en
`evidencia/etapa7/medir_galeria3c.txt`.

### La barra divergente y el 1.er sabio del AO

Las notas del usuario:
- 38: «los alligators estaban entrecruzados, es importante que estén bien abiertos porque muestran que hay tendencia y
  además el precio debe estar muy alejado de ellos»;
- 97: «lo mismo del caso 2»;
- el 1.er sabio del AO 7, 8, 12 y 54: «no está bien identificado», «es importante que los alligators no estén
  entrecruzados sino bien abiertos al momento de la detección».

Los 1.er sabios que el usuario juzgó y el motor 12 conserva, en sus tres revisiones. La boca va de la mandíbula (azul) a
los labios (verde), en ATR, del lado de la tendencia de la que viene la barra: en una alcista, los labios bajo la
mandíbula. Negativa, cruzada al revés.

| 1.er sabio | Marca | Las líneas en la barra | Boca | De la barra a las líneas |
|---|---|---|---|---|
| 194 (el 301 de la 1.ª revisión) | Sí, dos veces | los labios fuera; dientes y mandíbula cruzados | 0.10 | 1.71 ATR |
| 164 (1.ª revisión) | Sí | la boca abierta, con los dientes por fuera de los labios | 0.54 | 2.36 |
| 28 | Sí | en orden | 1.47 | 2.69 |
| 81 | Sí | en orden | 0.74 | 2.74 |
| del AO 26 y del AO 30 (2.ª revisión) | Sí | en orden | 0.45 y 0.38 | 1.46 y 1.87 |
| de los fractales 14, 17, 25 y 41 | Sí (sin nota) | los labios fuera, salvo el 25, en orden | de 0.20 a 1.16 | de 1.90 a 2.72 |
| 38 | **No** | en orden, casi juntas | 0.14 | **1.03** |
| 97 | **No** | **cruzadas** | **−0.12** | 1.64 |
| del AO 7 (y del 8, el mismo) | **No** | **cruzadas** | **−0.16** | **1.09** |
| del AO 12 | **No** | **cruzadas** | **−0.54** | 1.35 |
| del AO 54 | **No** | **cruzadas** | **−0.00** | **1.16** |

- **«Bien abiertos» como lo lee la app no separa.** El Alligator «despierto» (las tres líneas en orden, a 0.5 ATR o más)
  lo tienen en la barra solo el 28, el 81 y el 1.º del fractal 25: pedirlo deja 64 barras y saca 7 de los 10 Sí; pedirlo
  en las 5 velas de antes, 8. El 194, que marcaste Sí dos veces, tenía los labios fuera y los dientes y la mandíbula
  cruzados.
- **Lo que separa los 15 es la distancia y la boca.** Los No pegados al Alligator están a 1.03, 1.09 y 1.16 ATR; los Sí, a
  1.46 o más. Los No que sí están lejos (el 97 y el 1.º del AO 12) tienen la boca cruzada: los labios del lado
  equivocado de la mandíbula.

**Propuesta 15, el 1.er sabio a 1.3 ATR o más de las líneas (antes 1) y con la boca abierta hacia la tendencia** (los
labios más allá de la mandíbula):
- **La barra divergente:** de 143 a 88. Siguen los 10 Sí y salen los 5 No.
- **Con ella, el 2.º y el 3.º:** de 120 a 87 y de 75 a 55. Siguen el AO 26 y el 30 y los cuatro fractales. Salen los AO
  8, 12 y 54, y también el 7: su 2.º estaba bien, pero su 1.º no.
- **La distancia:** de 1.2 a 1.4 ATR separa igual (de 100 a 83 barras); con 1.5 sale el 1.º del AO 26 (1.46). Pedir una
  boca de 0.1 ATR o más saca el 194 (0.097).

### El AO tres barras

La nota del 12: «el segundo sabio está bien identificado en las dos primeras ocurrencias. Creo que es importante añadir a
los requisitos del segundo sabio, que si es para un long, el AO sea negativo y tenga el cambio de las 3 barras de color».

Los cuatro 2.º sabios que mostraba esa imagen, desde su 1.er sabio:
- 12/08/20 15:00, AO −163.6, y 13/08/20 23:00, AO −14.1: los dos que el usuario dio por buenos;
- 15/08/20 03:00, AO +176.2, y la señal, 17/08/20 11:00, AO +276.2.

| 2.º sabio | Marca | AO en la señal |
|---|---|---|
| AO 7, corto | Sí | +31.4 |
| AO 26, corto (2.ª revisión) | Sí | +2,163.6 |
| AO 30, largo (2.ª revisión) | Sí | −2,495.5 |
| AO 8, corto | No | −58.3 |
| AO 12, largo | No | +276.2 |
| AO 54, largo | No (por su 1.º) | −32.0 |

**Propuesta 16, el 2.º sabio con el AO del otro lado del cero:** bajo el cero en un largo y sobre él en un corto. Con
tres barras que suben, si la última está bajo el cero, lo están las tres. Vale también para el 2.º de la cadena del 3.º:
es el mismo sabio.
- **Sola:** de 120 a 83. Siguen el 7, el 26 y el 30; salen el 8 y el 12. El 54 sigue: lo saca la propuesta 15, por su
  1.er sabio.
- **Con la propuesta 15:** de 87 a 64.
- **El 3.º no cambia** con la propuesta 15 (55): los cuatro fractales siguen.

### El sabio breakout

Las notas: 10, «además de estar entrecruzados los alligators, también lleven muchas velas casi horizontales»; 47,
«similar al caso 1».

La franja que ocupan las tres líneas en las velas de antes de la ruptura, de la más alta a la más baja, en ATR:

| Caso | Marca | Velas dormido | En 5 velas | En 10 | En 12 | En 15 |
|---|---|---|---|---|---|---|
| 35 | Sí | 11 | 0.43 | 0.53 | 0.83 | 1.17 |
| 45 (tu 50) | Sí | 12 | 0.62 | 0.62 | 0.62 | 0.69 |
| 10 | **No** | 10 | 0.38 | 0.74 | **1.39** | 1.82 |
| 47 | **No** | 7 | 0.28 | 0.84 | **1.08** | 1.19 |

- **En las 5 velas que mira la regla, los No son tan planos como los Sí.** La diferencia está antes: en el 10 la
  mandíbula venía subiendo, y en el 47 los labios bajaron y volvieron a subir.
- **Pedir más velas dormido no separa:** con 10, sigue el 10 (dormía 10); con 12, sale el 35 (11).

**Propuesta 17, las tres líneas casi horizontales,** además del Alligator dormido en las 5 velas de antes: en las 12
velas antes de la ruptura caben en una franja de 1 ATR. Las dos cifras se eligen en la regla y en el modal.
- De 62 a 38 (13 largos). Siguen el 35 y el 45; salen el 10 y el 47.
- Con 0.9 ATR quedan 32; con 1.1 vuelve el 47.

### El order block

La nota, para los cuatro (todos Sí): «me parece mejor que dejemos una ventana más larga para identificar, que no sean sólo
3 velas porque en los 4 casos estamos viendo que entramos antes de tiempo. Veo que puede haber algo interesante y es
seguir la tendencia que genera el order block, actualmente estamos usándolo como señal de giro pero no está siendo
efectiva aunque la identificación está bien».

Con sus velas:
- **La ventana no retrasa la entrada.** El rebote es la primera vela que cierra fuera de la zona, y en los cuatro llegó en
  la vela siguiente al toque de impulso. Con 10, 20 o 50 velas los cuatro quedan igual; las señales pasan de 33 a 34 o 35
  (order blocks que rebotaron más tarde). La ventana ya se elige en la regla («hasta 3 velas tras tocarlo», de 0 a 50).
- **El 17 y el 24 cerraron fuera porque el precio todavía no había entrado:** el impulso apenas tocó el borde (en el 17,
  21,101 contra el techo de 21,189; en el 24, 24,560 contra el suelo de 24,548). Después el precio entró: el 17 bajó a
  20,754 (19/08/22 15:00) y el 24 la atravesó y cerró arriba el 14/03/23 07:00 (se volvió breaker).
- **El 7 volvió a la zona** el 26/07/21 11:00, el regreso que viste en la segunda revisión.
- **En el 4 el rebote fue real** (el impulso llegó al suelo de la zona), pero la vela siguiente bajó a 53,116 y tocó el
  stop de 1.5 ATR.

| Variante, en BTC 4h f1 (a mercado, stop 1.5 ATR, 3R) | Señales | R por trade | Tus casos |
|---|---|---|---|
| el rebote del motor 12 (hasta 3 velas) | 33 | −0.52 (31 trades) | los cuatro, −1 R |
| el rebote hasta 10 velas | 34 | −0.54 | iguales |
| tras llegar a la mitad de la zona, hasta 10 velas | 14 | −0.75 | el 7, al 26/07/21 11:00; el 17, al 19/08/22 23:00; el 24, sin señal; el 4, igual. Los tres, −1 R |
| a favor de la tendencia que lo crea («al crearse», ya está en la regla) | 57 | **+0.08** | en su ruptura, −1 R |

- **El rebote pierde frente a los controles:** −0.45 R contra el azar y −0.51 contra seguir el tramo (este con margen:
  ir contra el impulso que llega al order block pierde).
- **«Al crearse»**, la señal en la ruptura que deja el order block y a su favor: +0.13 R sobre el azar (de −0.38 a
  +0.62) y +0.08 sobre seguir el tramo. Mejor que el rebote, sin ventaja clara.
- **El breaker** (el order block roto, en su regreso; corrida del motor 10): 29 trades, −0.07 R.

**Propuesta 18, el order block:** la identificación queda como está, como dijiste.
- **Para seguir la tendencia:** «al crearse» ya está en la regla. Así lo entendí: entrar a favor del order block cuando
  se crea.
- **Para entrar más tarde,** como opción de la regla, apagada de fábrica: el rebote tras llegar a la mitad de la zona,
  con una ventana de 10 velas.
- **La ventana de fábrica** queda en 3: subirla no cambia tus cuatro.

## 12. Para decidir (30/11)

- **15.** El 1.er sabio a 1.3 ATR o más de las líneas y con la boca del Alligator abierta hacia la tendencia.
- **16.** El 2.º sabio con el AO del otro lado del cero (también en la cadena del 3.º).
- **17.** El sabio breakout con las líneas en una franja de 1 ATR en las 12 velas de antes.
- **18.** El order block: nada cambia de fábrica. Se suma, apagada, la opción del rebote tras llegar a la mitad de la
  zona; para seguir la tendencia, «al crearse».

Con 15 a 17, en BTC 4h f1: barra divergente 143 → 88, AO tres barras 120 → 64, ruptura de fractal 75 → 55, sabio
breakout 62 → 38. Iría al motor 13, con otra galería solo de los cambios.

## 13. Lo que decidió el usuario (30/11), tercera revisión

«Sí, aplícalas»: las propuestas 15 a 18, como se propusieron.

## 14. Lo que se hizo (30/11): el motor 13

Detalle en `Backtester/CLAUDE.md`, «PROBADOR DE REGLAS DEL OBSERVADOR», «Motor 13».

- **La barra divergente** a 1.3 ATR o más de las líneas y con la boca del Alligator abierta hacia la tendencia: de 143 a
  88. Siguen tus 10 Sí y salen tus 5 No.
- **El AO tres barras** con el AO del otro lado del cero (también en la cadena del 3.º): de 120 a 64, sin señales nuevas.
  Siguen el 26 y el 30; salen el 7 (por su 1.er sabio), el 8, el 12 y el 54.
- **La ruptura de fractal:** de 75 a 55, con 2 señales nuevas. Siguen tus cuatro casos.
- **El sabio breakout** con las líneas casi horizontales (en una franja de 1 ATR en las 12 velas de antes): de 62 a 38.
  Siguen el 35 y el 45 (tu 50); salen el 10 y el 47.
- **El order block:** la opción de esperar a la mitad de la zona, apagada de fábrica; con ella y 10 velas, 14 señales.
  Tu 7 pasa al 26/07/21 11:00 y tu 17 al 19/08/22 23:00.

**La galería de los cambios:** `revision_visual/galeria/GALERIA_3c_cambios_motor13.html`, 20 casos:
- **la barra divergente y el sabio breakout:** 4 de los que quedan y no habías visto (el motor 13 solo quita);
- **el AO tres barras:** 4 que no habías visto;
- **la ruptura de fractal:** las 2 señales nuevas (al pie, la barra que antes las cancelaba y por qué ya no) y 2 que no
  habías visto;
- **el order block con la opción encendida:** tu 7 y tu 17, y otros 2 que se movieron.

Los casos empiezan sin marca (claves `<código>13-<trade>`). Las páginas 3 y 3b quedan como estaban, con tus marcas.

## 15. Cuarta revisión (30/11): la galería de los cambios del motor 13

El usuario revisó `GALERIA_3c_cambios_motor13.html`: **Sí 19 · No 1** de 20 (`evidencia/etapa7/galeria_marcas_3d.txt`).
- **El único No:** la barra divergente 22.
- **Todos Sí:** el AO tres barras, la ruptura de fractal, el sabio breakout y el order block con la opción. Algunos, con
  notas.

Medido en BTC 4h, fase 1, con `tests/audit/medir_galeria3d.py`; su salida está en `evidencia/etapa7/medir_galeria3d.txt`.

### La barra divergente como swing (pedido del usuario)

La nota del 24 (Sí): «nos hizo falta tener en cuenta que la barra divergente debe ser un swing high/low. De esa forma la
detección pasa a ser cuando se confirme el swing. Incluyámoslo en la lógica de detección». Y la del 66 (Sí): «el segundo
detectado es de mejor calidad que el primero de la izquierda».

Medido con los 1.er sabios que juzgaste en las cuatro revisiones. Un swing: el extremo de la barra pasa el de N velas
anteriores y las M siguientes no lo alcanzan; se sabe al cerrar la última de ellas.

| Swing | Barras divergentes | AO tres barras | Ruptura de fractal | Tus Sí que salen |
|---|---|---|---|---|
| motor 13, sin swing | 88 | 64 | 55 | — |
| **la barra es un fractal (2 a cada lado, el de Williams)** | **50** | **63** | **55** | el 81, el 24 y el 66 |
| 5 antes y 2 después (los patrones del motor 7) | 49 | 62 | 50 | además, el 1.º del fractal 28 (empata con un mínimo anterior) |
| 5 antes y 1 después | 64 | 62 | 50 | el 24 y el 1.º del fractal 28 |

- **El 24 no es un swing:** la vela siguiente bajó 0.22 ATR más, y esa vela no es una barra divergente. Sale sin reemplazo.
- **El 81 tampoco:** dos velas después bajó 0.40 ATR más, en una vela que no es barra divergente.
- **El 66 se cambia por el que viste mejor:** el precio siguió subiendo, y 4 velas después la barra divergente de la
  derecha sí es un swing.
- **Tus No (el 22 y el 1.º del AO 34) son swings:** el swing no los saca.

**Propuesta 19, la barra divergente es un fractal de su lado** (dos velas a cada lado, sin contar las iguales de la
derecha, como los fractales de Williams), y se sabe cuando se sabe el fractal: 2 velas después. El 2.º y el 3.º la
cuentan desde ahí. Se apaga en la regla.

### El 22 y el 1.er sabio del AO 34

- **El 22 (No):** «es bueno que el sabio venga al final de una tendencia que ya lleva varios impulsos. En este caso bajó y
  está subiendo, con los alligators cambiando de orientación».
- **El 1.er sabio del AO 34:** «el sabio 1 no lo está. Por eso sigue bajando».

Medido en tus 1.er sabios (`medir_galeria3d.py`), ninguna medida los separa de tus Sí:
- **las velas con la boca abierta:** el 22, 1; tus Sí, de 1 a 110 (el 194, el 24 y otros tres, 1 o 2);
- **cuánto crece la boca en 3 velas:** mezclado;
- **el tramo desde el extremo contrario de las 30 velas anteriores:** el 22, 5.1 ATR; el 34, 5.2; tus Sí, de 4.3 a 10.7;
- **los impulsos** (mínimos sucesivos de la tendencia, con los fractales): el 22, 2; el 34, 5; tus Sí, de 1 a 3.

Queda sin propuesta.

### El sabio breakout con el Alligator alineado (pedido del usuario)

La nota del 33 (Sí): «podemos incluir que también los alligators estén alineados para subir si es para un long y para
bajar si es un short… Que sea algo seleccionable».

| En la vela de la ruptura | Señales (de 38) | Tus casos que quedan (todos Sí) |
|---|---|---|
| **las tres líneas en orden** (labios sobre dientes sobre mandíbula, en un largo) | 14 (7 largos) | 6, 35 y 45 (tu 50); salen el 11, el 27 y el 33 |
| solo los labios por fuera de las otras dos | 18 (7 largos) | 6, 11, 35 y 45 |
| las tres líneas subiendo | 3 | 6 no, ninguno |

**Propuesta 20, la opción «el Alligator alineado en el sentido de la ruptura»,** apagada de fábrica: en la vela de la
ruptura, las tres líneas en orden. Saca el 33, como pediste, y también el 11 y el 27, que marcaste Sí.

### El order block a favor o en contra (pedido del usuario)

La nota del 5 (Sí): «me gustaría que podamos operar a favor o en contra del order block y que se pueda seleccionar».

Ya se puede: la casilla «Invertir», junto a «Lado», en los elementos de la regla. Con la regla de la galería (a mercado,
stop de 1.5 ATR y 3R), en BTC 4h, fase 1:

| Order block | A favor | En contra («Invertir») |
|---|---|---|
| el rebote de fábrica | 31 trades, −0.52 R por trade | 29 trades, **+0.76 R**; +0.85 sobre el azar (de +0.09 a +1.62) |
| tras la mitad de la zona (10 velas) | 14 trades, −0.75 R | 14 trades, **+0.97 R**; +1.11 sobre el azar (de +0.03 a +2.20) |

En contra gana con margen en la fase 1. Son pocos trades y una sola moneda: para tomarlo en serio hay que correrlo en
las demás monedas y después en la fase 2.

### El caso 9 del order block (tu 17), con las 50 velas siguientes

La pregunta: «en este caso qué ocurre en las siguientes 50 velas? dame una imagen de él». La imagen:
`evidencia/pantalla/G13_OB50/trade_0009_paneles.jpg`.
- **El trade:** entra en 21,295.0 el 20/08/22 03:00, con el stop en 20,608.6 y el objetivo en 23,354.2. Sale en el stop
  el 26/08/22 07:00: −1.03 R.
- **Las 50 velas** (hasta el 28/08/22 07:00):
  - el precio aguanta sobre la zona unos 6 días, entre 21,000 y 21,900;
  - el máximo, 21,880, el 24/08/22 11:00: +1.3 ATR (0.85 R), lejos del objetivo;
  - el 26/08/22 una vela grande atraviesa la zona; el primer cierre bajo ella es el de las 11:00, 39 velas después de
    la señal;
  - sigue hasta 19,761 el 27/08/22 07:00 (−3.4 ATR), y la vela 50 cierra en 20,007.5, sobre un order block mayor más
    abajo.

## 16. Para decidir (30/11)

- **19.** La barra divergente es un fractal de su lado; se sabe 2 velas después. De fábrica, y se apaga en la regla.
- **20.** La opción del sabio breakout «el Alligator alineado en el sentido de la ruptura» (las tres líneas en orden),
  apagada de fábrica.

El 22 y el 1.º del AO 34 quedan sin regla, y el order block en contra ya existe («Invertir»). Iría al motor 14, con otra
galería solo de los cambios.

## 17. Lo que decidió el usuario (30/11), cuarta revisión

- **El order block 9:** «es más claro».
- **La propuesta 19:** «sí, que sea un swing».
- **La propuesta 20:** «probemos con lo que dices de que los labios queden por fuera»: la variante «solo los labios por
  fuera de las otras dos» (18 señales), no las tres líneas en orden.
- **El 22:** «la idea es que estos sabios se usan para encontrar los puntos donde el mercado gira y cambia de dirección
  pero para eso es necesario que haya estado bajando por un buen tiempo. Podríamos medirlo como cuántas velas ha ido
  bajando y eso lo usamos como filtro. Si ha bajado/subido poco tiempo, posiblemente va a seguir en su dirección».

Medido (`medir_galeria3d.py`): las velas desde el máximo (en un largo; el mínimo en un corto) de las 100 anteriores, con
el swing.

| Tendencia mínima | Barras divergentes | AO tres barras | Ruptura de fractal | Tus casos que salen |
|---|---|---|---|---|
| sin pedirla | 50 | 63 | 55 | — |
| 15 velas | 49 | 62 | 55 | el No 22 (14 velas) |
| **20 velas** | **45** | **56** | **56** | además, los 1.er sabios del AO 34 (No) y del AO 26 (Sí), con 17 velas |
| 30 velas | 40 | 50 | 51 | además, el 301 (Sí, 27 velas) |

Tus demás Sí vienen de 27 velas o más. El 1.er sabio del AO 34 y el del AO 26 empatan en 17: ninguna cifra los separa.
Con 200 velas hacia atrás en vez de 100, el 22 da 163 y no sale con ninguna de las cifras medidas (de 15 a 40).

## 18. Lo que se hizo (30/11): el motor 14

Detalle en `Backtester/CLAUDE.md`, «PROBADOR DE REGLAS DEL OBSERVADOR», «Motor 14».

- **La barra divergente es un swing:** un fractal de su lado, que se sabe 2 velas después; esa vela es la señal. Con la
  tendencia de 20 velas o más: de 88 a 45. Salen tu No 22 y tus Sí 24 y 81 (no son un swing). El 66 sale y queda la
  barra de su derecha, la que viste mejor. Siguen el 301 (el 194 de la segunda revisión), el 28, el 47 y el 164.
- **El AO tres barras:** de 64 a 56, sin señales nuevas. Salen el AO 34 (su 1.er sabio, el que marcaste mal) y el AO 26
  de la segunda revisión (su 1.er sabio viene de 17 velas). Siguen el 30, el 10, el 13 y el 40.
- **La ruptura de fractal:** de 55 a 56, con 1 nueva: la barra del otro lado que la cancelaba ya no es un 1.er sabio.
  Siguen tus ocho casos.
- **El sabio breakout:** la opción de los labios por fuera, apagada de fábrica; con ella, 18 de 38. Siguen el 6, el 11, el
  35 y el 45 (tu 50); salen el 27 y el 33.
- **La tendencia se elige** en la regla y en el modal (de 0 a 100 velas). Con 15 solo sale el 22.

**La galería de los cambios:** `revision_visual/galeria/GALERIA_3d_cambios_motor14.html`, 16 casos:
- **la barra divergente:** la de la derecha del 66 y 3 que no habías visto (ni como caso ni como 1.er sabio de tus casos
  del AO y del fractal). Al pie, la vela que confirma el swing y las velas de la tendencia;
- **el AO tres barras:** 4 que no habías visto;
- **la ruptura de fractal:** la señal nueva y 3 que no habías visto;
- **el sabio breakout con la opción encendida:** 4 que no habías visto. En tres, los labios quedan a menos de 0.1 ATR de
  la línea más cercana.

Los casos empiezan sin marca (claves `<código>14-<trade>`). Las páginas 3, 3b y 3c quedan como estaban, con tus marcas.

## 19. Quinta revisión (30/11): la galería de los cambios del motor 14

El usuario revisó `GALERIA_3d_cambios_motor14.html`: **Sí 16 · No 0 · No sé 0** de 16
(`evidencia/etapa7/galeria_marcas_3e.txt`). Todos Sí: la barra divergente como swing, el AO tres barras, la ruptura de
fractal y el sabio breakout con los labios por fuera. Y confirmó la tendencia mínima: «sí, 20 velas».

**La galería 3 queda sin pendientes:** lo último de cada elemento quedó en Sí.
- la barra divergente, el AO tres barras, la ruptura de fractal y el sabio breakout, en esta revisión (motor 14);
- el order block, en la tercera (motor 12) y, con la opción de la mitad de la zona, en la cuarta (motor 13);
- la ruptura de estructura, el breaker y el barrido de iguales, en la segunda (motor 10).

Las opciones quedan apagadas, como pediste («que sea algo seleccionable»): la mitad de la zona del order block y los
labios por fuera del breakout. El order block en contra se elige con «Invertir».
