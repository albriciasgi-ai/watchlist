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
