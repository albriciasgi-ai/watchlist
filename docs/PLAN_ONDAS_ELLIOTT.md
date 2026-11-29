# Plan: ondas de Elliott sin conteos erráticos

Concepto del 29/11/2026, sin código en las apps todavía. Pedido del usuario: leer los cinco libros de
`1.Altagracia_Crypto_Backtester/Backtester/libros trading/elliot waves` y encontrar qué sirve para la app en su estado
actual, atendiendo lo que considera clave: **el conteo de ondas es subjetivo y los indicadores que usó fueron erráticos**.

Este archivo es la hoja de ruta. Lo que se decida y se haga en cada etapa queda además en el CLAUDE.md de la app que lo
reciba.

**Estado (29/11): cerrado.** La prueba rápida en la fase 1 no encontró ventaja en ninguna hipótesis (ver «Prueba rápida
en la fase 1»), y el usuario decidió no avanzar más con las ondas de Elliott. No se construye el motor ni el indicador.

## Los cinco libros

| Libro | Qué trae de verdad |
|---|---|
| Frost y Prechter, «Elliott Wave Principle» (las lecciones de Elliott Wave International, 113 págs.) | Las reglas y guías de siempre, con números. Admite que «siempre hay dos o más interpretaciones válidas» (p. 45) y que el método «rara vez da una señal mecánica» (p. 44) |
| Neely, «Mastering Elliott Wave» (1990, escaneado, leído con OCR) | El método que se presenta como objetivo: monoondas, reglas de retroceso que etiquetan cada tramo, y confirmación del final de un patrón con precio y tiempo |
| Greenblatt, «Breakthrough Strategies for Predicting Any Market» (2.ª ed., 2013, 433 págs.) | Fibonacci en precio (sobre todo la pata siguiente medida contra la corrección anterior) y en tiempo (barras de Fibonacci y Lucas), Gann, divergencias y cinco setups armados a ojo |
| Gorman y Kennedy, «Visual Guide to Elliott Wave Trading» | **Solo el apéndice A** (18 págs.): un resumen de las reglas y las tablas de Fibonacci. Faltan los capítulos de cómo operar cada patrón, que son lo más útil de ese libro |
| «Secrets on Fibonacci Trading: Trading Plan» (Frank Miller) | **Una plantilla de diario en blanco** (147 págs. de formularios). La palabra «Fibonacci» aparece una vez. No trae método |

**Ninguno trae estadísticas.** Todos muestran ejemplos elegidos después. Greenblatt dice que escoge «los mejores
ejemplos»; Frost y Prechter, que la confianza va «en la forma, con las razones de respaldo» (p. 74). Todo lo de aquí es
una hipótesis que pasa por las fases del probador y sus controles, como cualquier regla.

Las notas completas de cada libro, con páginas, están fuera del repositorio:
`OrderFlowData/research/elliott/2026-11-29/notas/`.

## Por qué los indicadores de Elliott son erráticos

No es un defecto de un indicador en particular: viene de la teoría.

1. **El último tramo repinta.** Un zigzag mueve su último pivote hasta que el precio se da vuelta lo suficiente. Un
   conteo armado sobre ese pivote cambia en cada vela.
2. **El grado lo elige quien cuenta.** Frost y Prechter dicen que el grado no se define por precio ni por tiempo, sino
   «por el tamaño y la posición relativos» (p. 9); Neely, que «si algo es subjetivo en la teoría, es el grado» (p. 1-9).
   Con otro umbral de pivotes, son otras ondas y otro conteo.
3. **Las reglas dejan varios conteos válidos.** Son tres reglas duras para el impulso y unas pocas para las
   correcciones; las guías (Fibonacci, alternancia, canales) no eliminan, solo ordenan.
4. **Un indicador muestra uno solo, y lo cambia.** Elige «el mejor» con alguna puntuación; con cada pivote nuevo gana otro.
5. **El pasado se reetiqueta.** Lo que era la onda 3 pasa a ser la 1 de la 3, o la A. Frost y Prechter lo piden así: un
   conteo alterno que pasa a preferido cuando el otro falla (pp. 45-46).

### Lo medido (fase 0)

Un motor de prueba, fuera de la app (`OrderFlowData/research/elliott/2026-11-29/fase0.py`), en la fase 1 del probador
(antes del 01/01/2024) de las 7 monedas de siempre. Solo describe la identificación; no mide si algo gana.
- Pivotes confirmados de 2, 4 y 8 ATR, sin repintar.
- La estructura de cada tramo, por sus subtramos del grado menor (5 o 3; uno solo vale como comodín).
- Las reglas duras de impulso, diagonal final, zigzag, plana y triángulo contraído.
- El «conteo único» elige, en cada pivote, el escenario que cumple más guías (Fibonacci y alternancia) y, a igualdad,
  el que explica más tramos: como haría un indicador.

| Marco | Grado | Pivotes por año | Se conoce (velas después) | Conteos válidos por pivote (mediana) | Todos coinciden en lo que viene | El conteo único cambia la etiqueta con 1 pivote más | Con 2 | Con 3 |
|---|---|---|---|---|---|---|---|---|
| 4h | 2 ATR | 242 | 3 | 4.6 | 5 % | 76 % | 95 % | 98 % |
| 4h | 4 ATR | 60 | 13 | 3.0 | 12 % | 76 % | 93 % | 97 % |
| 4h | 8 ATR | 14 | 50 | 2.8 | 15 % | 78 % | 95 % | 98 % |
| 1h | 2 ATR | 1,007 | 3 | 4.7 | 4 % | 76 % | 95 % | 99 % |
| 1h | 4 ATR | 281 | 13 | 3.0 | 11 % | 75 % | 94 % | 99 % |
| 1h | 8 ATR | 72 | 50 | 3.0 | 12 % | 76 % | 95 % | 99 % |

Lo que dice:
- **Lo errático es de la teoría, no del grado ni del marco.** Con cualquier grado, un conteo único reetiqueta tres de
  cada cuatro pivotes en cuanto llega el siguiente, y casi todos al tercero. Elegir mejor el umbral no lo arregla.
- **Lo que sí se puede decir es poco y es claro.** Todos los conteos válidos coinciden en lo que viene en el 4 % al 15 %
  de los pivotes. Ahí el conteo predice algo comprobable; el resto del tiempo, lo honesto es decir «no se sabe».
- **Hay muestra para probar.** Patrones por moneda y año en 4h con 4 ATR: onda 3, 4.9; fin de C, 2.9; triángulo, 1.9;
  onda 5, 0.5. En 1h con 4 ATR: 21.1, 19.7, 10.0 y 3.9. Con las 50 monedas alcanza para la fase 1.

Con otra regla de desempate el conteo único cambiaría en otros pivotes, pero tendría que elegir igual entre unos 3 a 5
conteos válidos: lo errático sigue.

**Con la regla de similitud y equilibrio de Neely** (dos tramos vecinos de un mismo patrón: el menor mide al menos 1/3
del mayor en precio o en tiempo; p. 4-4), casi nada cambia: los conteos válidos bajan de 4.6 a 4.4 en el grado menor,
los pivotes con todos de acuerdo suben de 1 a 3 puntos, y el conteo único sigue cambiando en el 75 % al 80 % de los
pivotes con el siguiente. El filtro de grado no arregla lo errático (`fase0.py --similitud`).

## El principio: tratar las ondas como el resto de la app

La app ya resolvió esto para todo lo demás: cada evento cuenta en la vela en que se conoce y nunca se reescribe.

1. **Pivotes confirmados por grado, sin repintar.** Un pivote existe desde la vela en que el precio se dio vuelta `k`
   ATR. Tres grados (por ejemplo 2, 4 y 8 ATR). El atraso es el precio de no repintar: en 4h, un pivote de 4 ATR se
   conoce unas 13 velas (2 días) después de ocurrir, y uno de 8 ATR, unas 50 (8 días).
2. **La estructura de cada tramo, contada.** Si un tramo tiene 5 (o 9, 13) tramos del grado menor es motivo; si tiene 3
   (o 7, 11), correctivo (Frost y Prechter, p. 27). Uno solo no se sabe. Así el «5-3-5-3-5» del impulso se comprueba.
3. **Todos los conteos válidos, no uno.** En cada pivote se listan los escenarios que cumplen las reglas duras, cada uno
   con lo que espera del tramo siguiente, **el precio que lo invalida** y sus objetivos de Fibonacci.
4. **Lo que dicen todos.** Cuando todos los escenarios coinciden, el conteo dice algo que se puede comprobar; cuando no,
   la app lo dice en vez de elegir.
5. **Nada se reescribe.** Lo que se dijo en una vela queda como se dijo. Un escenario que el precio mata queda como
   «invalidado en tal vela».
6. **Operar solo lo que trae su stop.** Los patrones operables son los que, si el conteo está mal, lo dicen enseguida:
   el nivel de invalidación es el stop.

## Qué se puede construir

### 1. Motor de ondas sin futuro (`elliott.py`, backend de App 1)

Un solo motor para el indicador, la cocina, el probador y la suite en vivo, como `kitchen.py`. Da, por moneda, marco y
grado: los pivotes con su vela de confirmación, la estructura de cada tramo, los escenarios válidos de cada pivote con su
invalidación y sus objetivos, y los eventos operables con su `known`.

### 2. Indicador «Ondas de Elliott» (App 1 y la suite)

- Los pivotes de cada grado, punteados hasta confirmarse.
- Los escenarios vivos, no uno: cuántos hay, la etiqueta solo si todos coinciden, y en la tarjeta de la vela lo que
  espera cada uno.
- La línea de invalidación de cada escenario y sus zonas objetivo.
- Un escenario invalidado se ve como tal, en su vela.

### 3. Patrones operables (elementos del probador y bloques de la cocina)

| Patrón | De dónde | Entrada | Stop (la regla) | Objetivo |
|---|---|---|---|---|
| **Onda 3** | Frost y Prechter p. 10 y 67; Greenblatt cap. 2 | Con 1-2 válidas y la 2 entre 38.2 y 78.6 % de la 1: al confirmarse la 2, o al pasar el final de la 1 | El inicio de la 1 (la 2 nunca lo pasa) | 1.618 de la 1 desde el final de la 2; después 2.618 |
| **Onda 5** | Frost y Prechter p. 10, 33 y 67-68 | Con 1-2-3-4 válidas y la 4 entre 23.6 y 50 % de la 3: al confirmarse la 4 | El final de la 1 (la 4 nunca lo pasa) | 5 = 1, o 0.618 de 1→3 |
| **Fin de C** (zigzag o plana) | Frost y Prechter p. 69; Neely p. 6-3 y 6-4 | C entre 0.618 y 1.618 de A, y la etapa 1 de Neely: el precio rompe la línea 0-B en un tiempo igual o menor que el de C | Más allá de C | El inicio de la corrección; la etapa 2 de Neely pide retroceder toda la C en ese tiempo |
| **Fin de un impulso** | Neely p. 6-1 a 6-3 | Cinco tramos válidos y la etapa 1: el precio rompe la línea 2-4 en un tiempo igual o menor que el de la onda 5 | Más allá del fin de la 5 | Según la onda extendida: el fin de la 4, la zona de la 4, o el 61.8 % de la 5 |
| **Pata contra su corrección** | Greenblatt cap. 8 | La pata que sigue a una corrección confirmada llega a 1.618, 2.618 o 4.236 de ella: zona de giro | Más allá del nivel siguiente | El inicio de esa pata |
| **Empuje tras triángulo** | Frost y Prechter p. 25; apéndice | Ruptura de la línea b-d | Más allá de e | El ancho del triángulo |
| **Diagonal final** | Frost y Prechter pp. 14-16 | La quinta cierra de vuelta dentro de la cuña | Más allá de la 5 | El inicio de la diagonal |
| **Predicción unánime** | Del principio 4 | Todos los escenarios dicen que el tramo siguiente pasará el extremo anterior (o que no) | El nivel que los invalida a todos | El extremo anterior |

Cada uno, en el probador, con los controles de siempre (azar, tramo, trimestre y lado) y **uno propio: la misma
geometría sin Elliott**. Para la onda 3: cualquier mínimo más alto tras un tramo, con el mismo retroceso, sin pedir la
estructura 5-3 ni las reglas. Si Elliott no le gana a eso, no aporta nada sobre un retroceso cualquiera.

### 4. Fibonacci en precio

- **Racimos:** dos o más relaciones de distinto grado que caen en el mismo precio (Frost y Prechter p. 72, Greenblatt
  cap. 7, el apéndice). Como zona de la cocina, medidos desde pivotes confirmados.
- **Control:** el mismo número de niveles al azar a la misma distancia. La app ya midió que los soportes y resistencias,
  el perfil del día anterior y los FVG no aguantan más que un precio al azar: hay que esperar lo mismo y probarlo.

### 5. Tiempo

Greenblatt cuenta barras hasta números de Fibonacci y Lucas, con ±1 barra. Con sus listas, esa banda cubre cerca del 40 %
de las barras entre la 4 y la 90: casi cualquier giro «cae» en una ventana. Solo vale contra un control al azar muy
exigente, y va al final. **Gann y el cuadrado de 9 quedan fuera:** el libro deja mover el decimal, elegir el par de
pivotes y la unidad de tiempo; así cualquier giro cuadra con algo.

### 6. El método de Neely

Es el único libro que intenta un algoritmo, y buena parte de su cadena es mecánica: datos, monoondas, razones de
retroceso, tablas de etiquetas, reglas de construcción y confirmación con plazo. Pero tiene cuatro límites:
- **Mira hacia adelante:** etiquetar un tramo pide los 3 a 5 tramos siguientes.
- **Reetiqueta el pasado por diseño:** compactación con reevaluación, ondas faltantes, «cambios localizados».
- **Tiene válvulas de escape:** la «Exception Rule» deja fallar una regla «con causa», y una condición que falla «por
  poco» se da por cumplida (p. 3-34, 9-7).
- **Lo admite y no da estadística:** el método no se puede computarizar del todo (p. 1-6), «si algo es subjetivo en la
  teoría, es el grado» (p. 1-9), y «señales poco frecuentes pero fiables» (p. 1-4) es solo una afirmación.

Lo que sí sirve, en orden:
1. **La confirmación en dos etapas, con precio y plazo** (cap. 6). Cada etapa se cumple en una vela concreta, o vence
   en una vela concreta: el conteo queda aceptado o descartado sin opinión.

   | Patrón | Etapa 1 | Etapa 2 |
   |---|---|---|
   | Impulso | Romper la línea 2-4 en un tiempo igual o menor que el de la onda 5. Si tarda más: la 5 es terminal, la 4 no terminó o el conteo está mal | Según la onda extendida: volver al fin de la 4 (1.ª), a la zona de la 4 (3.ª), o retroceder al menos 61.8 % de la 5 sin retrocederla toda (5.ª) |
   | Zigzag o plana con b menor que a | Romper la línea 0-B (del inicio de a al fin de b) en un tiempo igual o menor que el de c | Retroceder toda la c en ese tiempo |
   | Triángulo contraído | Romper la línea b-d en un tiempo igual o menor que el de e | El empuje pasa el extremo del triángulo y termina en menos de la mitad del tiempo del triángulo |
   | Terminal (diagonal final; cap. 10, p. 10-10) | Retroceder todo el patrón en la mitad de su tiempo o menos | El extremo aguanta unas dos veces lo que tardó el patrón |

2. **Su manera de operar:** entrar solo con el patrón completo y confirmado, «aunque sea de la forma más pequeña»
   (p. 2-10), y no entrar cuando hay varias interpretaciones aceptables: para él eso dice que el mercado está «en el
   centro» de un patrón, en una b, una 3 o una x (p. 12-45). Es la regla de la unanimidad de arriba.
3. **Un tramo existe cuando el precio rompe el extremo del anterior** (p. 3-15): una fecha de confirmación sin umbral.
4. **Similitud y equilibrio** (p. 4-4): probada en la fase 0, casi no cambia nada.
5. **Las reglas de retroceso 1 a 7**, que etiquetan cada tramo (:5, :3, :F3, :c3, :L5…) según cuánto lo retrocede el
   siguiente y sus vecinos. Están pasadas a tablas en las notas. Son programables, pero son cientos de condiciones, dejan
   listas de etiquetas y no una, y necesitan los tramos siguientes. Quedan para después, y solo si el motor simple
   muestra algo.

Para cripto, Neely no tiene una regla probada: pide un dato por unidad de tiempo, con el máximo y el mínimo en el orden
en que ocurrieron. App 1 tiene velas de 1 minuto para saber ese orden.

## Prueba rápida en la fase 1 (fijada el 29/11, antes de correrla)

Pedido del usuario: probar estos primeros indicios como se hizo con Byko y Dale, para saber si vale la pena construir el
motor y el indicador.

**Cómo:**
- Un script fuera de la app (`OrderFlowData/research/elliott/2026-11-29/bt.py`). Usa la simulación, los costos y los
  controles del probador: `rule_tester.simulate`, el azar, el tramo y el azar del trimestre y lado, con el margen
  agrupado por semanas, y las monedas juntas como en el informe «Todas».
- No guarda corridas en el registro del usuario: los cachés del probador van a una carpeta temporal.
- **Datos:** la fase 1 (hasta el 01/01/2024) de las 7 monedas de siempre (con las velas del almacén antes del caché,
  como el probador) y de las 43 nuevas, en 4h y 1h. Las fases 2 y 3 no se tocan.
- **Pivotes:** los de la fase 0, confirmados de 4 ATR, con la estructura de cada tramo por sus subtramos de 2 ATR (5 o
  3; uno solo vale como comodín). Variante declarada: 2 ATR con subtramos de 1 ATR.
- **Trades:**
  - entrada a mercado en la apertura de la vela siguiente a la que da a conocer la señal;
  - stop en el nivel de la regla, con 0.1 ATR de aire;
  - objetivo en el nivel del patrón; si queda a menos de 0.3 R, no se opera;
  - sin cierre por tiempo, y una posición a la vez por moneda e hipótesis;
  - comisión taker de 0.055 % por lado, y el minuto a minuto en las monedas con almacén.

| Hipótesis | Señal | Stop | Objetivo | Control propio: la misma geometría sin Elliott |
|---|---|---|---|---|
| **H1 · Onda 3** | Un mínimo más alto tras un tramo (la 2 no pasa el inicio de la 1), con la 2 entre 38.2 y 78.6 % de la 1 y estructura 5 y 3. Se conoce al confirmarse el pivote de la 2 | Inicio de la 1 | 1.618 de la 1 desde el fin de la 2 | Mínimos más altos tras un tramo sin la banda o sin la estructura |
| **H2 · Fin de C** | Zigzag contra el tramo anterior: B entre 23.6 y 78.6 % de A sin pasar su inicio; C pasa el fin de A y mide entre 0.618 y 1.618 de A; estructura 5-3-5. Y la etapa 1 de Neely: un cierre más allá de la línea 0-B en no más velas que las de C, contadas desde su fin. Se conoce en esa vela o al confirmarse el pivote de C, lo último | Fin de C | Inicio de A | Dos tramos contra el anterior (máximo más bajo y mínimo más bajo) que no cumplen lo de Elliott, al confirmarse el pivote |
| **H3 · Fin de impulso** | Cinco tramos con las reglas duras (2 no pasa el inicio de 1, 3 pasa el fin de 1, 4 no entra en 1, 3 no es la más corta, 5 pasa la 3) y estructura 5-3-5-3-5. Y la etapa 1 de Neely: un cierre más allá de la línea 2-4 en no más velas que las de la 5. Se opera en contra | Fin de la 5 | Fin de la 4 | Cinco tramos con máximos y mínimos crecientes que no cumplen lo de Elliott, al confirmarse el pivote |
| **H4 · Predicción unánime** (sin trades) | Pivotes donde todos los escenarios válidos dicen que el tramo siguiente pasará el extremo anterior, o que no | — | — | La tasa de los demás pivotes |

**Criterio:**
- **H1 a H3 son candidatas a la fase 2** solo si, en el mismo marco y grado, **en las 7 de siempre y en las 43 nuevas**:
  el R por trade es positivo y la ventaja tiene margen (su borde bajo sobre cero) contra el azar, contra el tramo,
  contra el azar del trimestre y lado, y contra su control propio. Es el criterio del tablero, más el control propio y
  la réplica en los dos grupos.
- **H4 pasa** si, en los dos grupos, la predicción unánime acierta más que los demás pivotes, con margen.
- Son 3 hipótesis con trades en 2 marcos y 2 grados, y H4 en 2 marcos y 2 grados, cada una en dos grupos: se cuentan
  todas al leer los resultados.
- Como en el tablero del probador, con menos de 30 trades una celda no pasa (muestra chica).

**H4b, fijada después de ver que H4 pasa en 4h y antes de correrla:** H4 compara con los demás pivotes, pero tiene una
explicación sin Elliott: si el último tramo fue largo, al siguiente le cuesta más pasar el extremo anterior. H4b compara
cada predicción unánime con los pivotes no unánimes del mismo tipo, moneda y décimo del tamaño del último tramo (en ATR),
y aparte con los del mismo décimo de la razón entre el último tramo y el anterior. Si el exceso desaparece, H4 era solo
el tamaño de los tramos y Elliott no aporta.

### Resultados (29/11): ninguna pasa

**Trades.** R por trade después de costos, con los trades entre paréntesis:

| Hipótesis | Grupo | 4h, 4 ATR | 4h, 2 ATR | 1h, 4 ATR | 1h, 2 ATR |
|---|---|---|---|---|---|
| Onda 3 | 7 de siempre | +0.09 (57) | +0.11 (169) | +0.05 (205) | −0.06 (687) |
| Onda 3 | 43 nuevas | −0.10 (428) | +0.06 (1,117) | −0.03 (1,389) | −0.01 (4,131) |
| Fin de C | 7 de siempre | 0.00 (14) | −0.13 (114) | +0.01 (98) | −0.02 (454) |
| Fin de C | 43 nuevas | −0.08 (127) | −0.10 (768) | −0.07 (554) | −0.05 (3,103) |
| Fin de impulso | 7 de siempre | (1 trade) | −0.46 (18) | −0.43 (8) | −0.18 (81) |
| Fin de impulso | 43 nuevas | −0.02 (12) | −0.09 (129) | +0.03 (56) | −0.01 (464) |

- **Ninguna celda pasa.** Ninguna le gana con margen al azar, al tramo ni al azar de su trimestre y lado; el R por
  trade no tiene margen sobre cero en ninguna.
- **Contra su control propio**, la onda 3 le gana a «cualquier mínimo más alto tras un tramo» en 2 de las 8 celdas, solo
  en las monedas nuevas (+0.15 y +0.12 R, con margen). Pero ese control pierde de −0.09 a −0.14 R y la onda 3 queda en
  cero: las condiciones de Elliott quitan trades malos, no dan una ventaja.
- **La confirmación de Neely** deja pasar cerca de la mitad de los fines de C y del 55 % al 60 % de los fines de
  impulso. Con ella tampoco ganan.

**Predicción unánime (H4) y su comprobación (H4b).** Solo hubo predicciones unánimes de «no pasará el extremo
anterior»; nunca de que lo pasaría.

| Marco | Grado | Grupo | Unánimes | Aciertan | Los demás pivotes | Exceso (puntos) | Contra pivotes con el último tramo del mismo tamaño |
|---|---|---|---|---|---|---|---|
| 4h | 4 ATR | 7 de siempre | 109 | 65.1 % | 54.5 % | +10.6 (+1.3 a +19.9) | +0.3 (−15.6 a +16.2), 20 comparables |
| 4h | 4 ATR | 43 nuevas | 748 | 64.7 % | 54.3 % | +10.4 (+6.9 a +14.0) | +1.3 (−8.2 a +10.7), 63 comparables |
| 4h | 2 ATR | 7 de siempre | 176 | 71.6 % | 52.2 % | +19.4 (+12.0 a +26.7) | +3.6 (−2.8 a +10.0) |
| 4h | 2 ATR | 43 nuevas | 1,101 | 66.5 % | 52.0 % | +14.5 (+11.5 a +17.4) | +0.5 (−1.9 a +2.8) |
| 1h | 4 ATR | 7 de siempre | 463 | 57.9 % | 53.3 % | +4.6 (0.0 a +9.1) | −6.8 (−10.9 a −2.8) |
| 1h | 4 ATR | 43 nuevas | 2,920 | 62.7 % | 52.3 % | +10.5 (+8.7 a +12.3) | −2.0 (−3.5 a −0.5) |
| 1h | 2 ATR | 7 de siempre | 677 | 70.5 % | 53.0 % | +17.4 (+13.7 a +21.2) | +1.0 (−2.1 a +4.1) |
| 1h | 2 ATR | 43 nuevas | 4,501 | 67.9 % | 52.5 % | +15.4 (+13.9 a +16.8) | +1.0 (−0.2 a +2.2) |

- H4 pasa su criterio en las 8 celdas, pero **H4b lo explica**: la unanimidad aparece sobre todo después de un tramo
  largo, y a un tramo largo le cuesta que el siguiente lo supere, con o sin Elliott. Contra pivotes con el último tramo
  del mismo tamaño, el exceso queda en cero o por debajo. En 4h con 4 ATR casi no hay pivotes no unánimes de ese tamaño
  para comparar (20 y 63): ahí se concentran las unánimes.
- Contra la razón entre el último tramo y el anterior el exceso sigue (+10 a +20 puntos): esa razón no mide el tamaño.

**Conclusión.** Contadas de forma objetiva y sin futuro, las ondas de Elliott no dan ventaja en la fase 1: ni la onda 3,
ni el fin de C ni el fin de un impulso confirmados con Neely, en 4h ni en 1h, con 4 ni con 2 ATR, en las 7 de siempre
ni en las 43 nuevas. Lo único que predecía algo era el tamaño del último tramo, que no es de Elliott. Las fases 2 y 3
no se tocaron. Resultados: `bt_resultados_240.json`, `bt_resultados_60.json` y `h4b_resultados_*.json`, en la carpeta
del estudio.

## Etapas

**Etapa 1. Motor, indicador y galería (para ver, no para medir si gana).**
- `elliott.py` con los pivotes por grado, la estructura de cada tramo, los escenarios con su invalidación y sus
  objetivos, y los patrones operables, cada cosa con la vela en que se conoce.
- Las confirmaciones de Neely como eventos: «confirmado» en la vela en que se cumple cada etapa, y «descartado» en la
  vela en que vence su plazo o el precio pasa la invalidación.
- El indicador «Ondas de Elliott» en la simulación manual, el 2.º gráfico y el backtesting global.
- **Una galería de 4 casos por patrón** (BTC, fase 1), como la del protocolo de pruebas: el usuario marca Sí, No o No sé.
  Es la respuesta a «el conteo es subjetivo»: antes de medir nada, el usuario confirma que lo que el motor llama onda 3
  es lo que él llamaría onda 3. Lo que no, se corrige o se descarta.
- Pruebas: nada del futuro (el mismo resultado con 900 y con 1,200 velas) y que un escenario dicho no se reescribe.

**Etapa 2. Medir, con el criterio fijado aquí antes de correr.**
- Los patrones como elementos del probador, con el stop de la regla y los objetivos de Fibonacci, contra el azar, el
  tramo, el trimestre y lado, y la misma geometría sin Elliott.
- La predicción unánime como pregunta de «Frecuencia de la señal»: si el tramo siguiente pasa el extremo anterior más
  veces que cuando los escenarios no coinciden.
- Fase 1 primero, en las 7 monedas de siempre y en las 43 nuevas, en 4h y 1h. Las fases 2 y 3, solo para lo que pase.

**Etapa 3. La cocina y el vivo, solo con lo que pase.**
- Bloques de la cocina: los patrones como eventos, «todos los escenarios alcistas» como estado, y la invalidación y los
  objetivos como zonas.
- La suite: el indicador en vivo y, si una regla pasa las tres fases, sus semáforos.

## Lo que queda fuera

- La «pinta correcta», la personalidad de cada onda y el sentimiento: no tienen regla.
- Contar desde los grados mayores (Supercycle, Primary): no hay datos de cripto para eso.
- Gann, el cuadrado de 9 y los pitchforks ajustados a mano.
- Elegir «el conteo»: la app muestra los escenarios y lo que comparten.

## Decisiones del usuario

**Decidido por el usuario el 29/11: cerrar aquí** («dejemos así entonces, no avancemos más con ondas de Elliott»).

Tras la prueba rápida, mi recomendación había cambiado a no construir el motor ni el indicador para operar. Las
opciones que se le dieron:
1. **Cerrar aquí las ondas de Elliott**, como se cerraron las reglas de Byko y las zonas de Dale (lo que recomiendo).
2. **Un indicador solo para mirar** (los pivotes confirmados y cuántos conteos caben en cada uno), sabiendo que no da
   señales con ventaja.
3. **Lo que no se probó:** la onda 5, el triángulo, la diagonal final, la pata contra su corrección de Greenblatt y el
   tiempo. Con lo medido no espero que cambien la conclusión, y probarlos gasta más pruebas sobre los mismos datos.
4. **El libro completo de Gorman y Kennedy:** sus capítulos de cómo operar cada patrón traen entradas y stops tal como
   los opera Elliott Wave International. Sería la única fuente nueva que podría cambiar la forma de las hipótesis.

## Fuentes y archivos

En `OrderFlowData/research/elliott/2026-11-29/`, fuera del repositorio:
- `notas/`: las notas de cada libro, con páginas (las de Neely traen las tablas de las reglas 1 a 7);
- `textos/`: el texto extraído de los cinco PDF (el de Neely, con el OCR de Windows) y `herramientas/`, cómo se sacó;
- `pivots.py`, `fase0.py` y `fase0_resumen.py`: la fase 0, con sus resultados en `fase0_resultados.json` y
  `fase0_resultados_similitud.json`;
- `bt.py`, `bt_resumen.py` y `h4b.py`: la prueba rápida en la fase 1, con sus resultados en `bt_resultados_240.json`,
  `bt_resultados_60.json` y `h4b_resultados_240.json` y `_60.json`. `python -B bt.py 240` la repite en unos 10 minutos
  (1h, 11); los cachés del probador van a `_probador_temporal`.
