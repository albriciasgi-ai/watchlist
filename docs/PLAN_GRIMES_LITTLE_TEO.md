# Plan: lo que sirve de Grimes, Little y Teo

Análisis del 29/11/2026, sin código en las apps. Pedido del usuario, tras cerrar las ondas de Elliott: leer los otros
tres libros de `1.Altagracia_Crypto_Backtester/Backtester/libros trading` y analizarlos.

Las notas completas de cada libro, con páginas, y el texto extraído (el de Teo, con el OCR de Windows) están fuera del
repositorio: `OrderFlowData/research/libros_tecnico/2026-11-29/`.

**Estado (29/11):** las seis ideas medibles se probaron en la fase 1 y **ninguna pasa** (ver «Resultados de las seis
pruebas»).

## Los tres libros

| Libro | Qué es | Evidencia |
|---|---|---|
| Adam Grimes, «The Art and Science of Technical Analysis» (2012, 480 págs.) | Estructura de mercado (ciclo de Wyckoff, tendencias, rangos y transiciones), ocho setups con entrada, stop y gestión, y cómo medir una ventaja | Algunas pruebas propias, sobre todo de lo que **no** funciona. De sus ocho setups no da ningún resultado: solo ejemplos «cuidadosamente elegidos» |
| L. A. Little, «Trend Qualification and Trading» (2011, 352 págs.) | Pivotes de seis barras, una máquina de estados de la tendencia (confirmada o sospechosa según el volumen), tres marcos de unas 60 barras y diez setups | Ninguna. Unos 70 gráficos de acciones en diario, comentados después. El autor vende un servicio que automatiza su método |
| Rayner Teo, «Price Action Trading Secrets» (2021, 137 págs., de imágenes) | Divulgativo: cuatro etapas del mercado, áreas de valor, dos fórmulas (reversión en un área y ruptura tras acumulación) y gestión | Ninguna. Dice que hacer backtest de price action es «casi imposible». Solo unas 25 páginas traen reglas |

### Grimes confirma lo que la app ya midió

Es el único que piensa como el probador: dice que los mercados están «muy cerca de ser eficientes», que la ventaja es
encontrar momentos «un poco menos aleatorios», que en datos aleatorios también aparecen tendencias, y que hay que
comparar con el azar. Lo que reporta que **no** funciona coincide con lo que la app ya halló:
- **Soportes y resistencias:** líneas trazadas al azar, con las velas ocultas, se comportan como niveles «creíbles»;
  los niveles se rompen «casi tan seguido como aguantan», y cada prueba los debilita (después de 2 o 3, la ruptura es
  más probable).
- **Medias móviles:** ninguna es mejor que otra ni tiene una ventaja verificable; filtrar por su pendiente solo atrasa.
- **Volumen:** «ayuda tanto como estorba».
- **Divergencias de momentum:** fallan casi tan seguido como funcionan.
- **Rupturas:** «la mayoría fallan»; tomarlas sin discriminar es «morir de mil cortes».
- **Estructuras simples sin contexto** (comprar en soporte, vender lo sobreextendido): no ganan en muestras grandes.

Lo que sí afirma, **sin dar cifras**: varias velas seguidas que cierran en su extremo anuncian al menos un leve giro («un
principio verificable estadísticamente»); hay una leve ventaja para la continuación tras una compresión de volatilidad;
y hay una leve ventaja en desvanecer los movimientos que llegan a los bordes del canal de Keltner.

## Lo que ya está probado en la app

| Idea de los libros | Libro | Lo que la app ya probó |
|---|---|---|
| Soportes, resistencias y áreas de valor | Los tres | No aguantan más que un precio al azar |
| Patrones de vela como gatillo (martillo, envolvente, penetrante, estrellas) | Teo, Little | Martillo, envolvente y doji: sin ventaja; en el barrido, el precio tendía a seguir, no a girar |
| Falso rompimiento, failure test, spring, test de swing fallido | Grimes, Little, Teo | Falso rompimiento de Byko y barrido de iguales de SMC: sin ventaja |
| Ruptura tras acumulación, desde una base o con «buildup» | Los tres | Ruptura tras acumulación de Byko, ruptura y borde de caja, compresión: sin ventaja en la comprobación |
| Retroceso en tendencia, profundidad del retroceso, movimiento medido | Los tres | La onda 3 de Elliott y los retrocesos de Fibonacci: sin ventaja (29/11) |
| Pivotes, máximos y mínimos crecientes, cambio de tendencia | Los tres | Swing, cambio de carácter, estructura SMC: sin ventaja |
| Filtros de media móvil y de régimen | Los tres | EMA, VWAP, régimen y filtro de mercado: no separan |
| Volumen alto en la ruptura | Little, Grimes | La ruptura con volumen del Lector VPA pasó solo en las monedas nuevas, y con el criterio actual (motor 6) ya no pasa |

## Lo nuevo y medible

En orden de lo que creo que vale probar primero:

1. **Fuerza relativa entre monedas** (Grimes: comprar las más fuertes en sus retrocesos, vender las más débiles en sus
   rebotes, «no salir a buscar gangas»). Es de otro tipo que todo lo probado: hasta ahora cada regla mira una moneda
   sola; esta compara las 50 entre sí. El seguimiento del scanner no la probó: medía qué monedas se mueven, no cuáles
   se mueven más que las demás. Fuera de los libros, la fuerza relativa de una a cuatro semanas es de los pocos efectos
   documentados en estudios de cripto; no lo he comprobado con nuestros datos.
2. **Velas seguidas que cierran en su extremo** (Grimes): tres o más velas que cierran en el 20 % de arriba (o de abajo)
   de su rango anuncian un giro, aunque sea leve. Es barato de comprobar como en el barrido de señales, y choca con lo
   que el barrido ya vio en los patrones de giro (el precio tendía a seguir): una prueba que decide algo.
3. **Ruptura de un swing, confirmada o sospechosa** (Little): la vela que cierra más allá de un swing de seis velas es
   «confirmada» si tiene más volumen que la vela del propio swing, y «sospechosa» si tiene menos. Es otra forma de medir
   el volumen que la del Lector VPA (que lo compara con lo normal de su hora). Se mide la diferencia entre las dos.
4. **Vela ancha que no se supera en seis velas** (Little): la primera ruptura con cierre lleva el precio de media a una
   vez el tamaño de esa vela. Es la única predicción con números del libro: se mide cuántas veces llega, contra cajas
   del mismo tamaño puestas al azar.
5. **Moneda tendencial o reversora** (Teo): cada moneda se clasifica por cómo le fue, en las semanas anteriores, a un
   sistema simple de ruptura del máximo o mínimo del día previo. Como filtro de las reglas de tendencia.
6. **Filtros para las reglas que casi pasaron** (el impulso de 4 horas y el FVG nuevo con la EMA 50):
   - no entrar si el swing contrario más cercano está a menos de 0.8 veces la distancia al stop (Teo);
   - no entrar a favor si el precio está muy estirado sobre su media de 50 (Teo);
   - no entrar a favor durante unas velas después de una que cerró entera fuera del canal de Keltner (Grimes).

**Menos prometedoras, porque se parecen a lo que ya falló:** el «pullback de calidad» de Grimes, la profundidad del
retroceso de Teo, el test de swing fallido con menos volumen y el «retest and regenerate» de Little, el «Anti», los tres
empujes y las barras internas.

**Lo que no se puede programar sin juicio:** los niveles «obvios» o «significativos», el «buildup» de Teo (no da
números), las velas ancla de Little, distinguir un clímax de una tendencia fuerte, y la gestión «según el contexto».

## Propuesta: una prueba rápida en la fase 1, como con Elliott

Con el mismo método (`OrderFlowData/research/elliott/2026-11-29/bt.py`): un script fuera de la app con la simulación, los
costos y los controles del probador, el criterio fijado aquí antes de correr y la réplica en las 7 monedas de siempre y
en las 43 nuevas. Las ideas 1 a 4 son mediciones baratas e independientes:
- **A. Fuerza relativa:** cada día, las 50 monedas ordenadas por su retorno de las semanas anteriores; cuánto rinden
  después las más fuertes contra las más débiles y contra grupos al azar, con costos. Y, aparte, como filtro del
  impulso de 4 horas.
- **B. Cierres en el extremo:** si tras tres o más cierres en el extremo el precio llega antes a 2 ATR en contra que a
  2 ATR a favor, contra las demás velas de su trimestre y lado.
- **C. Ruptura confirmada o sospechosa:** el mismo trade en las dos, y la diferencia.
- **D. Vela ancha:** cuántas veces la ruptura llega a media y a una vez su tamaño, contra cajas al azar del mismo alto.

Las definiciones exactas se fijan en este archivo antes de correr, si el usuario lo aprueba.

## Las seis pruebas (fijadas el 29/11, antes de correrlas)

Pedido del usuario: «probemos las 6 cosas que podríamos medir. En orden y vamos descartando».

**Común a todas:**
- Solo la fase 1 del probador (hasta el 01/01/2024). Las fases 2 y 3 no se tocan.
- Dos grupos: las 7 monedas de siempre (con las velas del almacén antes del caché, como el probador) y las 43 nuevas.
- Los trades se simulan con la simulación del probador (a mercado en la apertura siguiente, comisión taker de 0.055 %
  por lado, minuto a minuto donde hay almacén) y una posición a la vez por moneda y regla. Script:
  `OrderFlowData/research/libros_tecnico/2026-11-29/libros_bt.py`, con el mismo método que `bt.py` de Elliott.
- **Pasa una regla con trades** si, en el mismo marco, en los dos grupos: tiene 30 trades o más, R por trade positivo, y
  ventaja con margen (el borde bajo sobre cero) contra el azar, contra el tramo, contra el azar del trimestre y lado, y
  contra su control propio.

**1 · Fuerza relativa entre monedas (Grimes).**
- Velas de 1 día de las 50 monedas juntas (la comparación necesita todas). Cada lunes a las 00:00 UTC, con las que
  tienen 35 días de historia y la semana siguiente completa (al menos 15):
  - puntaje = promedio de los percentiles de su retorno de 7 y de 28 días, hasta el cierre del domingo;
  - largo el quinto de arriba y corto el quinto de abajo, con igual peso, de la apertura del lunes a la del lunes siguiente;
  - costo: 0.11 % de ida y vuelta por pata, 0.22 % por semana en la diferencia.
- Medida: la diferencia semanal neta (arriba − abajo − 0.22 %), con su margen (cada semana es un dato), y cada pata
  contra el promedio de todas las monedas.
- **Pasa** si la diferencia neta es positiva con margen en toda la fase 1 y positiva en cada uno de sus tres tramos (cortes
  2022-01-01 y 2023-01-01): la réplica es por tiempo, porque los grupos de monedas no se pueden separar aquí.

**2 · Velas seguidas que cierran en su extremo (Grimes).**
- En 4h y 1h. Una vela cierra «en su máximo» si su cierre queda en el 20 % de arriba de su rango («en su mínimo», en el
  20 % de abajo). Evento: la vela que completa tres seguidas en su máximo (o en su mínimo); no hay otro hasta que la
  racha se corta. Se conoce al cerrar.
- Medida, la del barrido de señales (`signal_sweep.fields`): entrando en la apertura siguiente, si el precio llega antes
  a 2 ATR en la dirección del giro que a 2 ATR en la otra (en 48 velas), menos lo que hicieron las velas de su moneda y
  trimestre en ese mismo lado. Margen agrupado por semanas.
- **Pasa** (etapa A) si el exceso en la dirección del giro es positivo con margen en los dos grupos, en el mismo marco.
  Solo entonces, etapa B: el trade (stop y objetivo a 2 ATR) con costos y controles.

**3 · Ruptura de un swing, confirmada o sospechosa (Little).**
- En 4h y 1h. Swing alto: un máximo mayor que el de la vela anterior que no superan las 6 siguientes; se conoce al
  cerrar la sexta. Bajo, al revés. Ruptura: la primera vela que cierra más allá del swing más reciente sin romper.
  «Confirmada» si su volumen es mayor que el de la vela del swing; «sospechosa» si es menor.
- Trade a favor de la ruptura: stop 1.5 ATR, objetivo 2R.
- **Pasa** si la confirmada pasa el criterio común, con la sospechosa como control propio.

**4 · Vela ancha no superada en seis velas (Little).**
- En 4h y 1h. Vela ancha: rango de 2 ATR o más (si en 4h no llega a 100 casos por grupo, 1.5 ATR: se decide por la
  cuenta, sin mirar resultados). Las 6 siguientes no pasan ni su máximo ni su mínimo.
- Evento: la primera vela, en las 50 siguientes, que cierra más allá de su máximo (largo) o de su mínimo (corto).
- Trade: stop en la mitad de la vela ancha con 0.1 ATR de aire; objetivo en el borde roto más una vez el tamaño de la
  vela (si queda a menos de 0.3 R, no se opera).
- Control propio: velas igual de anchas cuyas 6 siguientes sí pasaron uno de sus extremos, con la misma ruptura y el
  mismo trade.
- **Pasa** con el criterio común.

**5 · Moneda tendencial o reversora (Teo).**
- Cada día, cada moneda se clasifica con un sistema que compra al pasar el máximo del día anterior y vende y se da vuelta
  al pasar su mínimo (las velas de 4h dicen qué pasó primero). Si ganó en los 30 días anteriores, la moneda es
  «tendencial»; si perdió, «reversora».
- Uso: el impulso de 4h (la regla exacta del registro en vivo: el cierre avanza 2 ATR en 3 velas, stop 1.5 ATR,
  objetivo 3R), según la clase de la moneda el día anterior a la señal.
- **Pasa** si el impulso en monedas tendenciales pasa el criterio común, con el impulso en monedas reversoras como
  control propio.

**6 · Tres filtros para el impulso y el FVG nuevo** (4h, reglas exactas del registro en vivo; el FVG: hueco de 0.3 ATR,
stop 1.5 ATR, objetivo 3R).
- a) Obstáculo (Teo): fuera si un swing contrario (5 velas por lado, ya confirmado) queda entre la entrada y 0.8 veces la
  distancia al stop, del lado del objetivo.
- b) Estirado (Teo): fuera si el cierre de la señal está a más de 3 ATR de su media de 50, a favor del trade.
- c) Vela libre (Grimes): fuera si en las 3 velas anteriores alguna quedó entera fuera del canal de Keltner (EMA 20 ±
  2.25 ATR) del lado del trade.
- Medida: los trades de la regla sin filtro, separados en los que el filtro deja y los que quita.
- **Pasa** un filtro si lo que deja le gana con margen a lo que quita, en los dos grupos, en alguna de las dos reglas.
  Como en el criterio común, con menos de 30 trades de un lado no se juzga (aclarado antes de la corrida completa: en la
  prueba del script con dos monedas, un filtro quitaba solo 5 trades).

## Resultados de las seis pruebas (29/11)

**1 · Fuerza relativa: descartada.** 121 semanas (del 06/09/2021 al fin de 2023; antes no había 15 monedas con
historia), unas 45 monedas por semana.

| | Por semana | Margen |
|---|---|---|
| Diferencia neta (fuertes − débiles − 0.22 %) | +0.10 % | −0.92 % a +1.11 % |
| Diferencia antes de costos | +0.32 % | −0.70 % a +1.33 % |
| Las fuertes contra el promedio | +0.14 % | −0.55 % a +0.84 % |
| El promedio contra las débiles | +0.17 % | −0.32 % a +0.66 % |
| Tramo 2021 (17 semanas) / 2022 (52) / 2023 (52) | −0.36 % / −0.36 % / +0.70 % | |

Sin margen, y negativa en dos de los tres tramos.

**2 · Cierres seguidos en el extremo: descartada** (etapa A; la B no se corre). Exceso del giro sobre las velas de su
moneda, trimestre y lado, en puntos de porcentaje:

| Marco | Grupo | Eventos | El giro acierta | Exceso (margen) |
|---|---|---|---|---|
| 4h | 7 de siempre | 208 | 46.2 % | −1.6 (−8.4 a +5.2) |
| 4h | 43 nuevas | 1,768 | 47.9 % | −1.7 (−6.0 a +2.6) |
| 1h | 7 de siempre | 1,312 | 49.6 % | +0.1 (−3.0 a +3.3) |
| 1h | 43 nuevas | 10,504 | 50.8 % | +0.8 (−0.7 a +2.4) |

No hay giro: tres cierres seguidos en el extremo no dicen nada de lo que viene.

**3 · Ruptura confirmada o sospechosa: descartada.** La confirmada (R por trade y ventajas, con su margen):

| Marco | Grupo | Trades | R | Contra el azar | Trimestre y lado | Contra la sospechosa |
|---|---|---|---|---|---|---|
| 4h | 7 de siempre | 1,377 | +0.09 (−0.01 a +0.18) | +0.10 (0.00 a +0.20) | +0.05 | +0.10 (−0.03 a +0.22) |
| 4h | 43 nuevas | 8,682 | −0.02 | +0.02 | −0.01 | +0.02 (−0.03 a +0.07) |
| 1h | 7 de siempre | 5,875 | −0.04 | +0.04 | +0.03 | +0.07 (+0.01 a +0.13) |
| 1h | 43 nuevas | 35,473 | −0.05 (−0.09 a −0.02) | +0.01 | 0.00 | +0.04 (+0.01 a +0.06) |

En 1h la confirmada pierde menos que la sospechosa, con margen: el volumen de Little dice algo, pero las dos pierden.

**4 · Vela ancha no superada: descartada.** Con 2 ATR hubo casos de sobra (229 y 1,441 en 4h). R por trade: 4h, +0.05
(197 trades) y +0.04 (1,160); 1h, −0.03 (781) y −0.04 (4,915). Ninguna ventaja con margen, tampoco contra las velas
anchas que sí se superaron.

**5 · Moneda tendencial o reversora: descartada, y al revés.** El impulso en monedas tendenciales: +0.12 R (415
trades) y +0.02 (2,371). En las reversoras rinde más: +0.20 (458) y +0.21 (3,039). La diferencia es de −0.08 (−0.33 a
+0.16) en las de siempre y de −0.19 (−0.29 a −0.09) en las nuevas.

**6 · Tres filtros: ninguno pasa.** Lo que deja el filtro menos lo que quita, en R por trade:

| Filtro | Impulso, siempre | Impulso, nuevas | FVG, siempre | FVG, nuevas |
|---|---|---|---|---|
| Obstáculo | −0.05 (−0.31 a +0.20) | −0.16 (−0.26 a −0.06) | +0.05 (−0.17 a +0.28) | −0.15 (−0.23 a −0.06) |
| Estirado | +0.15 (−0.10 a +0.41) | +0.14 (+0.03 a +0.24) | +0.03 (−0.20 a +0.26) | +0.12 (+0.03 a +0.21) |
| Vela libre | (quita 29: no se juzga) | +0.13 (−0.20 a +0.45) | −0.19 (−0.56 a +0.18) | +0.17 (+0.02 a +0.31) |

- El obstáculo sale al revés: en las nuevas, los trades con un swing contrario cerca rinden más.
- El estirado es lo más cercano a pasar: mejora en las cuatro celdas, pero solo con margen en las nuevas.

### Conclusión

**Ninguna de las seis pasa.** Lo que se vio de paso (el volumen de Little en 1h, el impulso mejor en monedas
«reversoras», el obstáculo al revés, el estirado con el mismo signo en las cuatro celdas) no es una ventaja confirmada:
con unas 75 comparaciones en el día entre Elliott y estos libros, algunas diferencias con margen salen por azar. Si se
quisiera seguir alguna, sería como hipótesis nueva, fijada antes y medida en datos que no se miraron. Las fases 2 y 3 no
se tocaron. Resultados: `prueba1.json` a `prueba6.json`, en la carpeta del estudio.

## Fuentes

En `OrderFlowData/research/libros_tecnico/2026-11-29/`: `notas/` (grimes.md, little.md y teo.md, con páginas),
`textos/` (el texto extraído de los tres) y `libros_bt.py` con sus resultados (`prueba1.json` a `prueba6.json`). Cada
prueba se repite con `python -B libros_bt.py <1 a 6>`, de 1 a 6 minutos.
