"""
Protocolo (22/11/2026), etapa 7, prueba adicional 1: la galería de TODOS los elementos del probador (pedido del usuario:
los va a combinar en recetas nuevas y necesita que todos funcionen). Junta las capturas de cada elemento
(evidencia/pantalla/G_<clave>/) en 5 páginas por familia, con la definición de cada elemento tal como la calcula la app
y, en cada caso, "Sí, es lo que entiendo", "No" o "No sé" y una nota. Un botón copia las marcas para pegarlas en el chat.
Las imágenes van dentro de cada página (reducidas): se abren con doble clic, sin servidor.

23/11: el usuario pidió 4 casos por elemento en vez de los 12 capturados ("la mayoría son parecidos"). `pick()` elige
4 repartidos en la fase y, si hay de los dos lados, 2 largos y 2 cortos. Cada caso conserva su clave (`FV-7`, por su
lugar entre los 12), así las marcas ya hechas siguen valiendo.

Uso (desde backend/): python -B tests/audit/galeria_html.py CARPETA_DE_SALIDA [CASOS_POR_ELEMENTO]   (4; 0 = todos)
"""
import base64
import html
import io
import json
import re
import sys
from pathlib import Path

SHOTS = Path(r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\evidencia\pantalla")
RUNS = Path(r"C:\Users\inven\OrderFlowData\research\pruebas_backtesting\2026-11-21\evidencia\etapa7\galeria_corridas.json")
# Motor 7 (23-24/11/2026): los elementos que cambiaron se corren y capturan otra vez, en G7_<clave>, con claves de caso
# nuevas (<clave>7-<n>): las marcas de antes eran de otros casos
RUNS_M7 = RUNS.with_name("galeria_corridas_m7.json")
M7 = ("HM", "EN", "DJ", "RBg", "RBs", "BX", "BE", "CC", "QA", "QV", "QB", "QR", "QT", "QS", "QC", "QE", "QG")
# Motor 8 (26/11/2026, galería 4): los elementos de order flow que cambiaron, en G8_<clave>, con las claves de
# galeria_corridas_m8.json (las velas que ya eran caso conservan la suya)
RUNS_M8 = RUNS.with_name("galeria_corridas_m8.json")
M8 = ("EX", "VD", "DT", "DD", "IV", "SQ", "VL", "AD", "RL")
# Motor 9 (27/11/2026, segunda revisión de la galería 4): el barrido real, la absorción y el Exhaustion Print, en
# G9_<clave>, con las claves de galeria_corridas_m9.json (las velas que ya eran caso conservan la suya)
RUNS_M9 = RUNS.with_name("galeria_corridas_m9.json")
M9 = ("BR", "RL", "EX")
# Motor 10 (29/11/2026, galería 3): los tres sabios y SMC, en G10_<clave>, con las claves de galeria_corridas_m10.json (la
# vela que ya era caso conserva la suya; la señal nueva de un elemento que era caso entra con clave nueva)
RUNS_M10 = RUNS.with_name("galeria_corridas_m10.json")
M10 = ("WD", "WA", "WF", "BS", "OB", "BK", "EQ")
# Motor 11 (29/11/2026, galería 5): el fallo, la aceptación y el extremo del valor, y los dos barridos de liquidaciones, en
# G11_<clave>, con las claves de galeria_corridas_m11.json (igual que el motor 10)
RUNS_M11 = RUNS.with_name("galeria_corridas_m11.json")
M11 = ("VF", "VX", "VE", "LIQz", "LIQs")
# Motor 12 (29/11/2026, segunda revisión de la galería 3): una página aparte solo con los cambios (lo pidió el usuario), en
# G12_<clave>, con las claves de galeria_corridas_m12.json. La página 3 queda como estaba, con sus marcas
RUNS_M12 = RUNS.with_name("galeria_corridas_m12.json")
M12 = ("WD", "WA", "WF", "OB", "WB")
# Motor 13 (30/11/2026, tercera revisión de la galería 3): otra página aparte solo con los cambios, en G13_<clave>, con las
# claves de galeria_corridas_m13.json. Las páginas 3 y 3b quedan como estaban
RUNS_M13 = RUNS.with_name("galeria_corridas_m13.json")
M13 = ("WD", "WA", "WF", "WB", "OB")
# Motor 14 (30/11/2026, cuarta revisión de la galería 3): otra página aparte solo con los cambios, en G14_<clave>, con las
# claves de galeria_corridas_m14.json. Las páginas 3, 3b y 3c quedan como estaban
RUNS_M14 = RUNS.with_name("galeria_corridas_m14.json")
M14 = ("WD", "WA", "WF", "WB")
# Motor 16 (02/12/2026, segunda revisión de la galería 5): una página aparte solo con el extremo del valor, en G16_VE, con
# las claves de galeria_corridas_m16.json. La página 5 queda como estaba, con sus marcas
RUNS_M16 = RUNS.with_name("galeria_corridas_m16.json")
M16 = ("VE",)
H4, M15 = "BTC · 4h", "BTC · 15m"
PER_ELEMENT = 4

# clave: (título, marco, cómo lo calcula la app, qué mirar en la captura)
E = {
    # Velas, patrones y cajas
    "FV": ("FVG nuevo", H4, "Un hueco entre la primera y la tercera de tres velas seguidas: en un alza, el mínimo de la tercera queda por encima del máximo de la primera (en una baja, al revés). Solo huecos de 0.3 ATR o más. Se conoce al cerrar la tercera.", "la caja clara del hueco y que la vela resaltada sea la tercera de las tres."),
    "IM": ("Impulso", H4, "El cierre avanza al menos 2 ATR respecto del cierre de 3 velas antes. La señal es la primera vela que lo cumple (la anterior no lo cumplía); su zona va del mínimo al máximo de esas velas.", "el avance de las últimas 3 velas hasta la vela resaltada."),
    "SP": ("Swing", H4, "Un máximo (o mínimo) que es el único extremo de 5 velas a cada lado. Se conoce 5 velas después. Un mínimo es alcista y un máximo, bajista.", "el extremo marcado y que la vela resaltada sea la quinta después de él."),
    "VH": ("Volumen alto para su hora", H4, "Una vela con el doble del volumen medio de su misma hora en los 30 días anteriores. Su lado es su color.", "la barra de volumen de la vela resaltada (abajo, bajo las velas) contra las demás, sobre todo las de su misma hora (en 4h, una de cada 6)."),
    "RF": ("Flecha del volumen de respuesta", H4, "Una vela con el doble o más del volumen mediano de su misma hora en los 30 días anteriores, que va a favor del tramo en curso (tramos que giran con 2 ATR). Su lado es el color de la vela.", "la barra de volumen de la vela resaltada (abajo) y que vaya en la dirección del tramo; el panel Volumen de Respuesta (más abajo) marca la flecha."),
    "RBg": ("Rombo del volumen de respuesta, como giro", H4, "Después de un tramo en que dominó el volumen de la tendencia, una vela de respuesta sube el promedio de la respuesta y lo iguala (el equilibrio del indicador Volumen de Respuesta). Si el equilibrio llega porque una vela de la tendencia deja la ventana, no hay rombo (desde el 23/11). Como giro, se opera contra el tramo, con la zona del cierre al extremo del tramo.", "en el panel Volumen de Respuesta (abajo), el tramo previo en que dominó el volumen de la tendencia y el rombo en la vela resaltada, donde la respuesta lo iguala; el trade va contra el tramo."),
    "RBs": ("Rombo del volumen de respuesta, siguiendo el tramo", H4, "El mismo rombo (solo cuando sube la respuesta), operado a favor del tramo, con la vela como zona.", "lo mismo que el rombo como giro (panel Volumen de Respuesta, abajo), pero el trade va a favor del tramo."),
    "HM": ("Martillo o estrella fugaz", H4, "Martillo (alcista): cuerpo arriba y una mecha de abajo larga (2 cuerpos o más y al menos 0.5 ATR), con la vela anterior cerrando más abajo que la de 6 velas antes, y en un swing: su mínimo pasa el de las 5 velas anteriores y las 2 siguientes no lo alcanzan. Estrella fugaz (bajista), al revés. La señal se conoce al cerrar la 2.ª vela después del patrón (desde el 23/11).", "el patrón, 2 velas antes de la vela resaltada (la que confirma el swing): su mecha y que sea el extremo."),
    "EN": ("Envolvente", H4, "Una vela cuyo cuerpo (de al menos 0.5 ATR) envuelve el cuerpo de la anterior, de color contrario, con la vela anterior cerrando en contra respecto de la de 6 velas antes, y en un swing: el extremo de las dos velas pasa el de las 5 anteriores y las 2 siguientes no lo alcanzan. La señal se conoce al cerrar la 2.ª vela después (desde el 23/11).", "las dos velas del patrón, 2 velas antes de la resaltada, y que su extremo sea el del swing."),
    "DJ": ("Doji", H4, "Doji libélula (alcista) o lápida (bajista): cuerpo casi nulo y una mecha larga hacia un lado (al menos 0.5 ATR), con la vela anterior cerrando en contra respecto de la de 6 velas antes, y en un swing confirmado por las 2 velas siguientes. La señal se conoce al cerrar la 2.ª (desde el 23/11).", "la mecha del doji, 2 velas antes de la resaltada, y que sea el extremo."),
    "GC": ("Gaussian Channel", H4, "Una vela cierra fuera de la banda del canal gaussiano (periodo 144, 4 polos, ancho 1.414) y la anterior no, con la línea central a favor: arriba es largo y abajo, corto. Sale al cerrar de vuelta dentro de la banda.", "las bandas del canal y que la vela resaltada cierre afuera."),
    "BX": ("Ruptura de caja", H4, "La primera vela que cierra fuera de una caja (una congestión que encuentra el detector de eficiencia con caja), del lado de ese cierre (desde el 23/11; antes pedía 0.5 ATR de margen). Solo cajas de hasta 5.5 ATR de alto.", "la caja (rectángulo con su centro punteado) y que la vela resaltada sea la primera que cierra fuera de ella."),
    "BE": ("Borde de caja, hacia el centro", H4, "La llegada del precio a la franja del 5% de arriba o de abajo de una caja vigente, para ir hacia su centro, con los filtros de cuerpo y cierre de fábrica. Una llegada por tramo: se rearma cuando una vela cierra en el tercio del centro, desde la vela siguiente (desde el 23/11).", "la caja y que la vela resaltada llegue a su franja del 5% de arriba o de abajo."),
    "CP": ("Compresión", H4, "La vela en que se detecta una caja. No tiene dirección: pone dos órdenes stop por fuera de la caja y entra la que se llena primero.", "la caja recién detectada y por qué lado salió el precio."),
    "CC": ("Cambio de carácter", H4, "Una tendencia de swings crecientes (2 tramos, swing de 3 velas; un máximo más alto cuenta solo si una vela cerró sobre el anterior) y una vela que cierra bajo el mínimo que originó el último tramo al alza abre un corto; al revés, un largo. La estructura va en velas de 4h (desde el 24/11).", "los swings de la tendencia, el swing roto (el que originó el último tramo) y que la vela resaltada cierre más allá."),
    # VPA
    "QA": ("Esfuerzo sin resultado (VPA)", H4, "Una vela con mucho volumen y poco rango (grado de 50% o más), alto para su hora y frente a las 20 velas anteriores; no cuenta si la vela anterior fue ancha, porque esa sí tuvo resultado, ni si la vela misma es ancha: se movió, aunque su volumen fuera todavía mayor (desde el 24/11). Se opera contra el color de la vela.", "el volumen alto (barra de abajo) frente a las velas de al lado, con una vela de poco recorrido que no sigue a una vela ancha."),
    "QV": ("Esfuerzo con resultado (VPA)", H4, "Elemento nuevo (24/11): una vela de rango ancho con volumen alto, para su hora y frente a las 20 velas anteriores, aunque su volumen sea todavía mayor que su rango (como la vela del 17/04/21, que antes salía como esfuerzo sin resultado). Va a favor de su color. Sirve de gatillo en una regla en secuencia, tras un clímax, un frenado o una prueba.", "el rango y el volumen (barra de abajo) de la vela resaltada frente a las de al lado."),
    "QB": ("Ruptura con volumen (VPA)", H4, "El primer cierre a más de 0.1 ATR fuera del máximo o mínimo de las 20 velas anteriores (con el cierre anterior adentro), si ese rango mide hasta 6 ATR, con volumen alto para su hora y frente a las 20 velas anteriores (desde el 24/11).", "el nivel roto (borde del rango), que la vela resaltada cierre más allá y su volumen (barra de abajo) frente a las de al lado."),
    "QF": ("Ruptura sin volumen (VPA)", H4, "La misma ruptura del rango de 20 velas, pero con volumen bajo para su hora. Se opera contra la ruptura.", "el nivel roto y el poco volumen de la vela resaltada (barra de abajo)."),
    "QR": ("Retroceso sin volumen tras la ruptura (VPA)", H4, "Después de una ruptura con volumen, en 8 velas el precio vuelve a ½ ATR del nivel con volumen medio bajo, al menos una vela vuelve en contra de la ruptura (desde el 24/11) y la vela resaltada cierra otra vez a favor.", "la ruptura previa (una vela grande que cierra fuera del rango), las velas que vuelven al nivel con poco volumen y la vela resaltada, que vuelve a cerrar a favor de la ruptura."),
    "QT": ("Prueba de poco volumen (VPA)", H4, "Una vela de poco volumen que entra al precio de una vela de las 20 anteriores con volumen alto y del color contrario, y la rechaza con la mecha: hacia abajo es alcista (prueba de oferta) y hacia arriba, bajista. Desde el 24/11, solo dentro de una caja de la pestaña Régimen (la de oferta en su mitad de abajo, la de demanda en la de arriba) y tras un frenado o un clímax de su lado en las 20 velas anteriores.", "la consolidación tras el frenado o el clímax, la vela de volumen alto anterior (su barra abajo) y la mecha de la vela resaltada, con poco volumen."),
    "QS": ("Frenado o techo (VPA)", H4, "En un tramo de al menos 2 ATR, 2 de las 3 últimas velas tienen mecha de al menos media vela contra el tramo (desde el 24/11; antes un tercio), cierre en su mitad de ese lado y volumen alto para su hora y frente a las 20 velas anteriores. Se opera contra el tramo, una vez por tramo.", "las mechas largas y el volumen (barras de abajo) de las velas resaltadas al final del tramo."),
    "QC": ("Clímax de volumen (VPA)", H4, "2 o más velas con volumen muy alto (3 veces o más, para su hora y frente a las 20 velas anteriores, desde el 24/11) y mecha contra el tramo, en 6 velas y a menos de 1 ATR entre sí. Se opera contra el tramo, una vez por tramo.", "las velas de volumen muy alto (barras de abajo) al final del tramo, frente a las de antes."),
    "QE": ("El medidor VPA cruza el umbral", H4, "El medidor de fuerza y debilidad del Lector VPA cruza su umbral: hacia arriba es largo y hacia abajo, corto. Desde el 24/11 el medidor lee la vela ancha con volumen alto como esfuerzo con resultado (antes, una roja así lo subía), y por eso hay cruces nuevos.", "el medidor en el panel del Lector VPA (abajo) en la vela resaltada."),
    "QG": ("El medidor VPA gira", H4, "Elemento nuevo (24/11): el medidor cruza el cero después de haber pasado el umbral del otro lado (pasó de −1 y ahora es positivo: largo; al revés, corto). El cruce del umbral (el elemento de arriba) sirve para seguir el movimiento; este, para el giro.", "en el panel del Lector VPA (abajo), las barras que pasaron la línea punteada de un lado y la vela resaltada, donde el medidor cruza el cero."),
    # Williams y SMC
    # Williams y SMC con el motor 10 (28/11, decidido por el usuario en la galería 3)
    "WD": ("Barra divergente (1.er sabio)", H4, "Largo: una vela que hace un mínimo más bajo que la anterior, cierra en su mitad de arriba y queda entera bajo las tres líneas del Alligator, con el AO en rojo; y con angulación (desde el 28/11): el ángulo entre la recta del precio y la de los labios, desde la última vela que tocó el Alligator hasta la barra, de 20° o más (1 ATR por vela son 45°). Corto, al revés.", "la vela resaltada, el Alligator y cómo se alejó el precio de los labios desde que los tocó; el ángulo va al pie."),
    "WA": ("AO tres barras (2.º sabio)", H4, "Tres barras seguidas del AO del mismo color después de una de color contrario: verdes para un largo, rojas para un corto. Desde el 28/11, solo tras un 1.er sabio del mismo lado que todavía vale: el precio no pasó su otro extremo, no hubo después uno del otro lado y tiene 50 velas o menos.", "el 1.er sabio antes (su fecha va al pie), las barras del AO en su panel y la vela resaltada, que es la tercera."),
    "WF": ("Ruptura de fractal (3.er sabio)", H4, "Desde el 28/11, una vela cierra más allá del último fractal (un máximo con dos velas más bajas a cada lado, o un mínimo al revés), del lado correcto de los dientes del Alligator, y solo tras el 1.º y el 2.º del mismo lado: un 1.er sabio que vale y un 2.º después de él. A mercado, la señal es esa vela.", "el fractal, que la vela resaltada cierre más allá, y el 1.º y el 2.º antes (sus fechas van al pie)."),
    "BS": ("Ruptura de estructura (SMC)", H4, "Un cierre más allá del último swing de la estructura mayor (BOS si sigue la tendencia, CHoCH si la cambia). Desde el 28/11 la señal va en la retracción: el precio se aleja, vuelve al nivel roto y hace un mínimo (un máximo en la bajista); la señal es la vela que no hace otro, hasta 30 velas después de la ruptura. La zona va del mínimo de la retracción al cierre.", "el nivel roto, que el precio volvió a él y la vela resaltada, la que no hace otro mínimo; la ruptura va al pie."),
    "OB": ("Order block (SMC)", H4, "La vela del extremo antes del movimiento que rompe la estructura. Desde el 28/11 la señal es el rebote: el precio vuelve a la zona y una vela cierra fuera de ella, del lado del order block, hasta 3 velas después de tocarla y antes de romperla.", "la caja del order block, que el precio la toque y que la vela resaltada cierre fuera; las velas de después dicen si aguanta."),
    "BK": ("Breaker (SMC)", H4, "Un order block que el precio rompió: queda del lado contrario. Desde el 28/11 la señal es el regreso: el precio vuelve a la zona rota y una vela cierra fuera, del lado del breaker, hasta 3 velas después de tocarla.", "el order block roto, el regreso del precio y que la vela resaltada cierre fuera; el volumen de la ruptura va al pie."),
    "EQ": ("Barrido de iguales (SMC)", H4, "Dos máximos (o mínimos) casi iguales y una vela que los pasa y cierra de vuelta: barrer los máximos es bajista y los mínimos, alcista. Desde el 28/11, solo con iguales recientes (el barrido a 30 velas o menos del segundo) y la señal es el giro: la primera de las 6 velas siguientes que cierra más allá del otro extremo de la vela del barrido.", "los iguales, la mecha del barrido y que la vela resaltada cierre más allá de ella."),
    # Order flow
    "VA": ("VA abandonada", M15, "La vela siguiente no entra en el área de valor de la vela (el 70% de su volumen, por niveles).", "el área de valor de la vela y que la siguiente no la toque."),
    "OG": ("Orderflows Gap", M15, "Las áreas de valor de dos velas seguidas no se tocan, con un hueco de al menos el umbral relativo en ATR.", "el hueco entre las dos áreas de valor; al pie, su tamaño contra el umbral."),
    "AP": ("POC alineado", M15, "El mismo POC (precio de más volumen) en dos velas seguidas.", "los POC de las dos velas (la línea azul de cada footprint) al mismo precio."),
    "SL": ("POC Slingshot", M15, "Dos velas del mismo color con el POC de la segunda hacia atrás del de la primera.", "los POC de las dos velas (la línea azul de cada footprint)."),
    "RL": ("Absorción (varios intentos)", M15, "Motor 8, la idea del usuario: una barrera que aguanta varios intentos. Un intento es una vela con mucho volumen agresivo en una celda (el 5% mayor de las celdas de 30 días) que cierra del otro lado de esa celda: llegó desde abajo comprando y cerró debajo, o desde arriba vendiendo y cerró encima. La señal es la vela que vuelve a intentar en el mismo nivel (a una celda o menos) en las 10 velas siguientes al primer intento, sin que ninguna vela entre las dos cerrara más allá del nivel; va en contra de los intentos. Cada intento más vuelve a dar la señal. Las 10 velas se eligen en el probador y en el modal (hasta 50). Motor 9 (lo que dijiste de la 451): la vela de la señal tiene la forma del rechazo: su mecha del lado del nivel (abajo en un largo, arriba en un corto) mide un tercio del rango o más, o la del otro lado no pasa del 5%.", "el primer intento y el segundo: de cerca, un marco en la celda de cada uno, en su vela, y el cierre del otro lado; la mecha del rechazo en la vela de la señal; al pie, el volumen del segundo contra el umbral y la forma de la vela."),
    "EX": ("Exhaustion Print", M15, "Motor 8: en el extremo hacia donde fue el precio, el lado que empuja casi en cero (bajo el umbral relativo). Si la vela hace el máximo de 5 velas, mira la compra en su máximo (los compradores se agotan: bajista); si hace el mínimo, la venta en su mínimo (alcista). Motor 9 (lo que dijiste de la 1095): solo en un swing. La vela hace el máximo o el mínimo de 5 velas, contándola a ella, y no los dos, y las 2 velas siguientes no lo alcanzan; la señal se conoce al cerrar la segunda, que es la vela resaltada. El umbral sigue saliendo de todas las velas.", "la vela del Exhaustion Print, dos antes de la resaltada, en el extremo de las 5, y las dos siguientes sin alcanzarlo; de cerca, un marco en la celda del extremo y lo poco que hay del lado que se agota; al pie, cuánto contra su umbral y el swing."),
    "ZP": ("Zero Print", M15, "Un 0 en una de las dos celdas del inicio de la vela (el mínimo de una verde, el máximo de una roja).", "de cerca, las dos celdas del inicio y el 0 del lado pasivo (una celda sin cifra)."),
    "DT": ("Delta Tail", M15, "Motor 8: la mecha donde empieza la vela (abajo en una verde, arriba en una roja) ocupa la mitad de su rango o más; el cuerpo va con delta a favor del color y la mecha con delta en contra, en su celda del extremo (desde el 10% del volumen medio por nivel) o sumada entera.", "la mecha (el marco va sobre ella) y, de cerca, su delta (compra menos venta) en contra frente al del cuerpo; al pie, cuánto de la vela es mecha."),
    "RS": ("Retail Suck", M15, "El lado pasivo del extremo decrece en tres niveles seguidos, con tamaño relativo.", "de cerca, el lado pasivo de las tres celdas del extremo, de mayor a menor; al pie, contra su umbral."),
    "DD": ("Delta Divergence", M15, "Una vela verde que hace el mínimo de 5 velas con el delta positivo, o una roja en el máximo con el delta negativo. Motor 8: una vela que hace a la vez el máximo y el mínimo (envuelve a las anteriores) no cuenta.", "la vela en el extremo de 5 velas y, en la tabla de abajo, su delta del lado de su color."),
    "PD": ("Price Action Divergence", M15, "El delta va contra el color de la vela, con tamaño relativo.", "el color de la vela contra su delta (bajo la vela y en la tabla); al pie, contra su umbral."),
    "IV": ("Inverse Imbalance", M15, "Dos desequilibrios contrarios seguidos en la mitad lejana de la vela (diagonal 4 a 1). Motor 8: la vela cierra en la mitad de su rango del lado de su color.", "de cerca, los dos desequilibrios contrarios (cifras en negrita) en la mitad lejana; al pie, dónde cerró."),
    "AD": ("Acumulación/Distribución", M15, "La celda de más volumen está del lado contrario y en el tercio del inicio de la vela. Motor 8: en esa celda, el lado contrario es al menos el doble del agresor.", "de cerca, la celda mayor, con el lado contrario al menos el doble; al pie, su tamaño contra el umbral."),
    "SW": ("Market Sweep", M15, "Una racha de 3 o más niveles sin contrapartida (el agresor barre sin que nadie le compre o venda).", "de cerca, la racha de celdas con el lado pasivo casi vacío; al pie, cuántas."),
    "VL": ("Vertical Liquidity", M15, "Una racha de 3 o más niveles con el agresor en el percentil 90 de 30 días. Motor 8: en cada nivel de la racha el agresor le gana al lado contrario.", "de cerca, la racha de celdas con mucho agresor, ganándole al otro lado; al pie, cuántas."),
    "SQ": ("Orderflows Sequencing", M15, "Una racha de 4 o más niveles desde el inicio de la vela con el agresor creciente. Motor 8: en cada nivel el agresor le gana al lado contrario y tiene al menos el 5% del volumen medio por nivel.", "de cerca, el agresor que crece nivel a nivel y le gana al otro lado; al pie, cuántos niveles."),
    "DB": ("Delta Breakout", M15, "Un salto de delta entre dos velas del mismo color, sobre el volumen típico.", "el delta de las dos velas (en la tabla); al pie, el salto contra su umbral."),
    "PW": ("POC Wave", M15, "Tres velas con sus POC en ola, como el libro.", "los POC de las tres velas (la línea azul de cada footprint)."),
    "DV": ("Delta/Volumen extremo", M15, "La razón delta/volumen a favor del color en o sobre el umbral relativo.", "el Δ/Vol de la vela en la tabla (resaltado); al pie, contra su umbral."),
    "ST": ("Desequilibrios apilados", M15, "Tres o más desequilibrios diagonales de 4 a 1 seguidos, a favor del color de la vela, en una vela con 2 o más veces el volumen mediano de las 20 anteriores.", "la franja del apilado y, de cerca, los desequilibrios en negrita; abajo, el volumen."),
    "VI": ("Volume Imbalance", M15, "Tres o más desequilibrios a favor del color, seguidos o no, en una vela de mucho volumen.", "los desequilibrios a favor en el footprint; abajo, el volumen; al pie, cuántos."),
    "IR": ("Imbalance Reversal", M15, "Un desequilibrio contrario en uno de los dos precios del inicio, en una vela de mucho volumen.", "de cerca, el desequilibrio contrario en el extremo de inicio; abajo, el volumen."),
    "RD": ("Imbalance Reload", M15, "Un desequilibrio al mismo precio en dos velas seguidas del mismo color, de mucho volumen.", "de cerca, un marco en cada celda que comparten la vela anterior y la de la señal: en las dos hay un desequilibrio a favor del color. Uno frente a una celda vacía también cuenta, aunque el footprint no lo marca; y en una celda con desequilibrio de los dos lados, el footprint marca solo el mayor."),
    "VD": ("Volume Decline", M15, "Motor 8: en el extremo hacia donde fue el precio, el lado que empuja decrece en sus tres precios (la compra hacia el máximo de 5 velas: bajista; la venta hacia el mínimo: alcista); si no hace ninguno, el pasivo crece del 1.º al 3.º precio desde el inicio, como antes. En una vela de mucho volumen.", "de cerca, las tres celdas del extremo marcado, decreciendo hacia él; abajo, el volumen."),
    "TP": ("Thin Print", M15, "Un nivel interior con contrapartida 0 (hasta 3 por vela), en una vela de mucho volumen.", "de cerca, un marco en cada celda interior con un lado vacío; abajo, el volumen."),
    "OP": ("Open POC", M15, "El POC de la vela queda fuera del rango de las 5 velas anteriores por al menos 0.25 ATR, en una vela de mucho volumen.", "el POC de la vela (línea azul) y el rango de las 5 anteriores; abajo, el volumen."),
    "RX": ("Ratio de extremos", M15, "En el lado pasivo, el 2.º precio dividido por el extremo da menos de 0.70 o más de 30, en una vela de mucho volumen.", "de cerca, las dos celdas del extremo del lado pasivo; abajo, el volumen."),
    "XD": ("Extreme Delta", M15, "El delta cierra en el 95% o más de su máximo (o mínimo) exacto dentro de la vela, con la razón delta/volumen sobre el umbral relativo.", "la tabla de la vela: el delta, resaltado, cierra en su máximo (o mínimo); al pie, contra su umbral."),
    "SM": ("Small Min/Max Delta", M15, "El lado contrario al color apenas movió el delta: un mínimo de delta pequeño en una verde, un máximo pequeño en una roja.", "la tabla de la vela: el Máx o el Mín Δ del lado contrario, resaltado y casi en cero."),
    "BR": ("Barrido real", M15, "La mayor orden agresiva de la vela que cruzó 3 precios o más, con USD sobre el umbral relativo. Motor 9 (lo que dijiste de la 624, la 780 y la 1558): además, en las celdas de la orden y 5 a cada lado, la agresión de su lado suma al menos el doble que la del lado contrario.", "la franja de la orden y, de cerca, un marco en las celdas enteras que cruzó (desde el 27/11, de la que contiene su primer precio a la que contiene el último) y lo que negoció el otro lado alrededor; al pie, sus USD contra el umbral y cuánto domina su lado."),
    "GR": ("Orden grande", M15, "La mayor orden agresiva de la vela, de un solo instante, con USD sobre el umbral relativo. No es la suma de muchas operaciones: el POC de la vela puede tener más volumen, hecho de muchas órdenes chicas (lo decidiste el 27/11).", "la franja de la orden y, de cerca, un marco en las celdas enteras de su precio o de los que cruzó (desde el 27/11); al pie, sus USD contra el umbral."),
    # Perfil por sesión y liquidaciones
    "VR": ("Regreso al valor de la sesión anterior", M15, "La sesión (un día, en UTC) abre fuera del área de valor de la anterior y 30 minutos de cierres seguidos quedan dentro: va al borde contrario. Una vez por sesión.", "el valor de la sesión anterior (POC, VAH y VAL) y el regreso del precio."),
    "VF": ("Fallo fuera del valor de la sesión anterior", M15, "Un segundo intento (motor 11). En la sesión el precio sale del valor, deja un máximo (o un mínimo) y vuelve a cerrar dentro; en las 24 velas siguientes sale otra vez del mismo lado, no pasa ese extremo, llega al menos a la mitad de su distancia al VAH (o al VAL) y en 3 velas o menos cierra de vuelta dentro: va al POC. La vuelta puede ser en la misma vela, con la mecha fuera y el cierre dentro.", "el primer intento y su extremo (marcado «1.er intento»), el segundo que no lo pasa y su cierre de vuelta dentro."),
    "VX": ("Aceptación fuera del valor de la sesión anterior", M15, "8 horas de cierres seguidos fuera del valor, del mismo lado (motor 11): cuentan los de antes de abrir la sesión, comparados con este valor, y esas 32 velas caben en 6 ATR (una consolidación fuera, no un tramo que se va). Sigue la salida. Una vez por lado y sesión.", "los cierres fuera del valor anterior desde «Cierra fuera desde aquí» y que formen una consolidación."),
    "VE": ("Extremo del valor de la sesión anterior", M15, "La sesión abre dentro del área de valor de la anterior y el precio llega a un borde: en el VAL compra y en el VAH vende, con el objetivo en el POC. Desde el motor 11, la vela que toca cierra dentro del valor o a 0.5 ATR o menos del borde y no llega con impulso (las 4 velas hasta ella avanzan 2 ATR o menos hacia él); una vela que toca sin cumplirlo no gasta el borde.", "las líneas del valor anterior, dónde abre la sesión y que la vela resaltada toque el borde sin cerrar lejos de él."),
    "LIQz": ("Barrido de la zona de liquidaciones", M15, "El precio estuvo entero de un lado de una zona de liquidaciones a la vista y una vela pasa su borde contrario: bajar a través de la zona es alcista (barrió esas liquidaciones) y subir, bajista. Desde el motor 11, con el rechazo: la vela del barrido cierra en su mitad a favor y una vela cierra de vuelta del otro lado del borde, esa o la siguiente. Y una zona barrida no vuelve a contar en 2,880 velas (30 días en 15m), aunque el precio salga de ella y vuelva: ya no tiene liquidez.", "la zona barrida (resaltada) desde que se ve, las ya barridas («Ya barrida», con su barrido anterior) y el cierre de vuelta."),
    "LIQs": ("Barrido de un swing en una zona de liquidaciones", M15, "El precio pasa un swing (5 velas a cada lado) que cae dentro de una zona de liquidaciones a la vista: barrer un mínimo es alcista y un máximo, bajista. Desde el motor 11, con el rechazo: la vela del barrido cierra en su mitad a favor y una vela cierra de vuelta del lado del swing, esa o la siguiente (si no, es una ruptura).", "el swing pasado, la zona donde cae y el cierre de vuelta rápido."),
}

# La página de los cambios del motor 12: lo que identifica ahora cada elemento que cambió y el sabio breakout
E12 = {
    "WD": ("Barra divergente (1.er sabio)", H4, "Lo de antes (un mínimo más bajo que la vela anterior, el cierre en su mitad de arriba, la vela entera bajo las tres líneas del Alligator, el AO en rojo y 20° o más contra los labios) y desde el 29/11 la cauchera que pediste: la vela entera a 1 ATR o más de la línea más cercana del Alligator, y su mecha del lado del giro (la de abajo en un largo) de un tercio del rango o más (0.33). El ángulo sigue: sin él volvía el 246 de tu primera revisión («descenso alineado con el Alligator»), a 1.80 ATR de las líneas. Corto, al revés. El motor 12 solo quita barras: estas son de las que quedan y no habías visto.", "lo lejos que queda la vela de las tres líneas y su mecha del lado del giro; la distancia, la mecha y el ángulo van al pie."),
    "WA": ("AO tres barras (2.º sabio)", H4, "Tres barras seguidas del AO del mismo color después de una de color contrario, solo tras un 1.er sabio del mismo lado que todavía vale, y desde el 29/11 con el 1.er sabio de la cauchera. Con menos 1.er sabios aparecen señales nuevas: una barra del otro lado que ya no es 1.er sabio deja de cancelar al que vale. Estas son de esas nuevas.", "el 1.er sabio antes (va al pie, con su distancia y su mecha), las barras del AO en su panel y la vela resaltada; al pie, la barra que antes lo cancelaba."),
    "WF": ("Ruptura de fractal (3.er sabio)", H4, "Una vela cierra más allá del último fractal, del lado correcto de los dientes, tras el 1.º y el 2.º del mismo lado; desde el 29/11, con el 1.er sabio de la cauchera. Como en el 2.º, aparecen señales nuevas: estas son de esas.", "el fractal, que la vela resaltada cierre más allá, y el 1.º y el 2.º antes (sus fechas van al pie)."),
    "OB": ("Order block (SMC)", H4, "El rebote: el precio vuelve a la zona y una vela cierra fuera de ella, del lado del order block, hasta 3 velas después de tocarla. Desde el 29/11, si la vela del primer toque es un impulso contra la zona (su cuerpo de 1.5 ATR o más, del color contrario), no cuenta como rebote aunque cierre fuera: se espera desde la vela siguiente, cuando el precio ya se devolvió. Estos son los que cambiaron, con tus casos 4 y 7.", "la caja del order block, la vela grande del toque y que la vela resaltada sea la siguiente que cierra fuera; las velas de después dicen si aguanta."),
    "WB": ("Sabio breakout (nuevo)", H4, "Tu idea: con el Alligator dormido (las líneas cruzadas o casi juntas, a menos de media ATR) en cada una de las 5 velas anteriores, una vela cierra más allá del último fractal de su lado con 2 veces o más la mediana del volumen de las 20 velas anteriores. Largo si rompe hacia arriba, corto hacia abajo; no pide el 1.º ni el 2.º. Las velas y el volumen se eligen en la regla: con 8 velas quedan 34 señales en la fase y con 10, 28; con 5, 62. A mercado, entra en la apertura de la vela siguiente.", "el Alligator enredado antes, el fractal que se rompe (la línea de la entrada) y la barra de volumen de la vela resaltada; al pie, cuántas velas durmió y cuánto volumen trajo."),
}
PAGE_M12 = ("3b_cambios_motor12", "Williams y SMC · los cambios del motor 12", list(M12),
            "Lo que decidiste en tu segunda revisión de la página 3 (29/11): la barra divergente medida por la distancia a las líneas, el order block sin el toque de impulso y el sabio breakout, con el Alligator dormido durante varias velas. Solo van los cambios: lo nuevo que identifica cada elemento. La página 3 queda como estaba, con tus marcas. En la barra divergente, en el AO tres barras y en la ruptura de fractal, el motor 12 sacó tus No (57, 113 y 127; 67 y 83; 50 y 62) y también el 16 y el 23 de la ruptura, que marcaste Sí: su 1.er sabio estaba pegado al Alligator.")

# La página de los cambios del motor 13: lo que identifica ahora cada elemento que cambió y la opción del order block
E13 = {
    "WD": ("Barra divergente (1.er sabio)", H4, "Lo del motor 12 (un mínimo más bajo que la vela anterior, el cierre en su mitad de arriba, la vela entera bajo las tres líneas del Alligator, el AO en rojo, 20° o más contra los labios y la mecha del giro de un tercio del rango) y desde el 30/11 lo que pediste en tu tercera revisión: la vela a 1.3 ATR o más de la línea más cercana del Alligator (antes 1: «el precio debe estar muy alejado de ellos») y la boca del Alligator abierta hacia la tendencia de la que viene la barra: los labios (verde) por fuera de la mandíbula (azul), bajo ella en un largo. Pediste las líneas «bien abiertas»: en tus casos, pedir las tres en orden sacaba 7 de tus 10 Sí, como el 194 (los labios fuera, los dientes y la mandíbula cruzados); lo que los separaba era la distancia y la boca cruzada. Corto, al revés. El motor 13 solo quita barras: estas son de las que quedan y no habías visto.", "lo lejos que queda la vela de las líneas y que la verde esté por fuera de la azul; al pie, la distancia, la boca y el ángulo."),
    "WA": ("AO tres barras (2.º sabio)", H4, "Tres barras seguidas del AO del mismo color tras una de color contrario, después de un 1.er sabio que todavía vale, y desde el 30/11 con el AO del otro lado del cero, como pediste: bajo el cero en un largo, sobre él en un corto (en tu caso 12 eran justo las dos ocurrencias que diste por buenas). Con el 1.er sabio nuevo. Estas son de las señales del motor 13 que no habías visto: primero las nuevas (un 1.er sabio del otro lado que ya no vale deja de cancelar al que vale) y, si no llegan a cuatro, de las que quedan.", "las tres barras del AO en su panel, del otro lado del cero, y el 1.er sabio antes; al pie, el AO de la señal y la distancia y la boca del 1.er sabio."),
    "WF": ("Ruptura de fractal (3.er sabio)", H4, "Una vela cierra más allá del último fractal, del lado correcto de los dientes, tras el 1.º y el 2.º del mismo lado; desde el 30/11, con el 1.er sabio y el 2.º nuevos (la boca abierta y el AO del otro lado del cero). Como en el 2.º, primero las señales nuevas y, si no llegan a cuatro, de las que quedan y no habías visto.", "el fractal y que la vela resaltada cierre más allá; el 1.º y el 2.º antes (al pie, sus fechas y el AO del 2.º)."),
    "WB": ("Sabio breakout", H4, "Tu idea, con lo que pediste en la tercera revisión: además del Alligator dormido en las 5 velas anteriores y del cierre más allá del último fractal con 2 veces o más la mediana del volumen de las 20 velas anteriores, las tres líneas casi horizontales: en las 12 velas antes de la ruptura caben en una franja de 1 ATR. Las dos cifras se eligen en la regla y en el modal. Con eso salieron tu 10 y tu 47, y siguieron el 35 y el 45 (tu 50). Estos son de los que quedan y no habías visto.", "las tres líneas planas y juntas antes de la ruptura, el fractal que se rompe (la línea de la entrada) y la barra de volumen; al pie, la franja, las velas dormido y el volumen."),
    "OB": ("Order block (SMC), con la opción nueva", H4, "La opción que pediste para no entrar antes de tiempo, apagada de fábrica: el rebote espera a que el precio llegue a la mitad de la zona y después es la primera vela que cierra fuera, del lado del order block, en una ventana de 10 velas (el toque de impulso sigue sin contar). En la fase 1 entra en 14 order blocks y pierde más que el rebote de fábrica (−0.75 R por trade contra −0.52, con el stop de 1.5 ATR y 3R): es para ver si identifica lo que querías. Van tu 7 y tu 17 de la página del motor 12 y otros dos que se movieron.", "la caja del order block, la vela que llega a su mitad y la vela resaltada, la primera que cierra fuera desde ahí; las velas de después dicen si aguanta."),
}
PAGE_M13 = ("3c_cambios_motor13", "Williams y SMC · los cambios del motor 13", list(M13),
            "Lo que decidiste en tu tercera revisión (30/11, propuestas 15 a 18): la barra divergente a 1.3 ATR y con la boca del Alligator abierta, el AO tres barras con el AO del otro lado del cero, el sabio breakout con las líneas casi horizontales y, en el order block, la opción de esperar a la mitad de la zona. Solo van los cambios. Las páginas 3 y 3b quedan como estaban, con tus marcas. El motor 13 sacó tus No de la página anterior: el 38 y el 97 de la barra divergente, el 7, el 8, el 12 y el 54 del AO (el 7 por su 1.er sabio) y el 10 y el 47 del breakout.")

# La página de los cambios del motor 14: la barra divergente como swing y tras una tendencia, y la opción del breakout
E14 = {
    "WD": ("Barra divergente (1.er sabio)", H4, "Lo del motor 13 (un mínimo más bajo que la vela anterior, el cierre en su mitad de arriba, la vela entera a 1.3 ATR o más de las líneas del Alligator con la boca abierta hacia la tendencia, el AO en rojo, 20° o más contra los labios y la mecha del giro de un tercio del rango) y desde el 30/11 lo que pediste en tu cuarta revisión. La barra es un swing: un fractal de su lado, con dos velas a cada lado que no llegan a su mínimo (en un largo). Se sabe cuando se confirma, 2 velas después, y esa vela es la señal. Y viene de una tendencia de 20 velas o más: las velas desde el máximo (en un largo) de las 100 anteriores («si ha bajado poco tiempo, posiblemente va a seguir en su dirección»). Corto, al revés. El motor 14 solo quita barras: van la que viste mejor en la imagen de tu 66 y 3 que no habías visto.", "que la barra del recuadro sea el mínimo de su zona, con dos velas más altas a cada lado, y la vela resaltada, la que lo confirma; hacia la izquierda, la tendencia desde su máximo. Al pie, la fecha de la barra y de la señal, las velas de la tendencia y cuánto se movió el precio mientras se confirmaba."),
    "WA": ("AO tres barras (2.º sabio)", H4, "Tres barras seguidas del AO del mismo color tras una de color contrario, del otro lado del cero, después de un 1.er sabio que todavía vale; desde el 30/11, el 1.er sabio del motor 14 (un swing tras 20 velas de tendencia), que vale desde que se confirma. El motor 14 no trae señales nuevas del AO tres barras: estas son de las que quedan y no habías visto.", "las tres barras del AO en su panel y el 1.er sabio antes, con su swing; al pie, el AO de la señal y la fecha y la tendencia del 1.er sabio."),
    "WF": ("Ruptura de fractal (3.er sabio)", H4, "Una vela cierra más allá del último fractal, del lado correcto de los dientes, tras el 1.º y el 2.º del mismo lado; desde el 30/11, con el 1.er sabio del motor 14. Hay una señal nueva: la barra del otro lado que la cancelaba ya no es un 1.er sabio (venía de 17 velas de tendencia). Va con 3 que no habías visto.", "el fractal y que la vela resaltada cierre más allá; el 1.º y el 2.º antes (al pie, sus fechas y la tendencia del 1.º)."),
    "WB": ("Sabio breakout, con la opción nueva", H4, "La opción que pediste en el 33 (los Alligator «alineados para subir si es para un long»), apagada de fábrica: en la vela de la ruptura, los labios (verde) quedan por fuera de los dientes (rojo) y de la mandíbula (azul), del lado de la ruptura: sobre las dos en un largo, bajo las dos en un corto. Lo demás sigue: el Alligator dormido en las 5 velas anteriores, las líneas en una franja de 1 ATR en las 12 de antes y el volumen de 2 veces la mediana de las 20 anteriores. Con ella quedan 18 de 38: siguen tu 6, tu 11, el 35 y el 45 (tu 50), y salen el 27 y el 33. Estos son de los que quedan y no habías visto.", "que la línea verde quede por fuera de las otras dos en la vela resaltada, a favor de la ruptura; al pie, a cuánto queda de la más cercana."),
}
PAGE_M14 = ("3d_cambios_motor14", "Williams y SMC · los cambios del motor 14", list(M14),
            "Lo que decidiste en tu cuarta revisión (30/11): la barra divergente es un swing (la propuesta 19) y viene de una tendencia de 20 velas o más (tu idea sobre el 22); el sabio breakout suma la opción de los labios por fuera. Solo van los cambios. Las páginas 3, 3b y 3c quedan como estaban, con tus marcas. Con el motor 14 salen tu No 22 (14 velas de tendencia) y el AO 34, cuyo 1.er sabio marcaste mal (17 velas). También salen tus Sí 24 y 81, que no son un swing (una vela de después bajó más); el 66, al que reemplaza la barra de su derecha que viste mejor (va aquí); y el AO 26 de la segunda revisión, cuyo 1.er sabio viene de 17 velas. Con 15 velas, en vez de 20, solo saldría el 22.")

# La página de los cambios del motor 16: el extremo del valor con la vela que ya va hacia el POC
E16 = {
    "VE": ("Extremo del valor de la sesión anterior", M15, "La sesión abre dentro del área de valor de la anterior y el precio llega a un borde: en el VAL compra y en el VAH vende, con el objetivo en el POC. Lo del motor 11 (no llega con impulso: las 4 velas hasta la vela que toca avanzan 2 ATR o menos hacia el borde) y desde el 02/12 lo que decidiste tras tu segunda revisión («debería apuntar al poc anterior, acá va para el otro lado»), las dos condiciones: la vela que toca el borde cierra dentro del valor (antes bastaba a 0.5 ATR de él) y hacia el POC, verde en un largo y roja en un corto. Una vela que toca sin cumplirlo no gasta el borde: la señal pasa a la siguiente que lo toca y cumple. Van tus tres No en su vela nueva y un corto que no habías visto.", "que la vela resaltada toque el borde y cierre dentro del valor, del color que va hacia el POC; en tus tres casos, que la vela de antes (la roja que se alejaba) quede a su izquierda. Al pie, el cierre, el impulso y de qué caso viene."),
}
PAGE_M16 = ("5b_cambios_motor16", "Perfil por sesión · los cambios del motor 16", list(M16),
            "Lo que decidiste tras tu segunda revisión de la página 5 (01/12; el 02/12, la propuesta 7 con las dos condiciones): en el extremo del valor, la vela que toca el borde cierra dentro del valor y hacia el POC. Solo va el extremo, lo único que cambió. La página 5 queda como estaba, con tus marcas; tu Sí, el 358, no cambia y queda ahí. En la fase 1 el extremo pasa de 953 señales a 853.")

PAGES = [
    ("1_velas", "Velas, patrones y cajas", ["FV", "IM", "SP", "VH", "RF", "RBg", "RBs", "HM", "EN", "DJ", "GC", "BX", "BE", "CP", "CC"],
     ""),
    ("2_vpa", "Lector VPA", ["QA", "QV", "QB", "QF", "QR", "QT", "QS", "QC", "QE", "QG"],
     "Volumen y rango de cada vela se miden contra lo normal de su misma hora en los 30 días anteriores; desde el 24/11, un volumen alto lo es también frente a las 20 velas anteriores (lo que ve el ojo). Cada lectura es un grado de 0 a 100% y cuenta desde 50%. Una vela ancha con volumen alto tuvo resultado, también para el medidor. Los elementos que cambiaron el 24/11 y los dos nuevos traen casos nuevos. Cada vela que ya era caso conserva tu marca; las capturas llevan el medidor nuevo."),
    ("3_williams_smc", "Williams y SMC", ["WD", "WA", "WF", "BS", "OB", "BK", "EQ"], ""),
    ("4_orderflow", "Order flow (footprint)", ["VA", "OG", "AP", "SL", "RL", "EX", "ZP", "DT", "RS", "DD", "PD", "IV", "AD", "SW", "VL", "SQ", "DB", "PW", "DV",
                                               "ST", "VI", "IR", "RD", "VD", "TP", "OP", "XD", "SM", "BR", "GR"],
     "Con los trades reales del almacén. El «inicio» de una vela es su mínimo si es verde y su máximo si es roja. «Agresor a favor» son las compras en una verde y las ventas en una roja; «pasivo», el lado contrario. Los umbrales «relativos» salen de los 30 días anteriores, para que cada elemento marque cerca del 5% de las velas. «Vela de mucho volumen»: 2 o más veces la mediana de las 20 anteriores. Desde el 25/11 el footprint va con las celdas con que se calcula el elemento (de 1 a 10 USD, según el precio: de lejos se ve como un mapa de calor) y con el POC de cada vela; los Elementos OF muestran solo ese elemento, y abajo van el volumen y la tabla de la vela (delta, Máx Δ, Mín Δ, Δ/Vol y delta acumulado del día). En los de desequilibrios, el footprint marca los de 4 a 1 en diagonal. En los elementos de celdas, la segunda imagen es de cerca: la zona del elemento en la vela de la señal, con un marco azul en sus celdas y, en cada celda, la venta a la izquierda y la compra a la derecha (una celda sin cifra es un 0 exacto; «0» es algo de menos de 0.05 BTC). Al pie, el valor del elemento contra su umbral. Desde el 26/11 (motor 8), los nueve elementos que cambiaron con lo que decidiste en esta galería traen casos de su corrida nueva: la absorción en varios intentos, Exhaustion Print, Delta Tail, Delta Divergence, Inverse Imbalance, Acumulación/Distribución, Vertical Liquidity, Sequencing y Volume Decline. Cada vela que ya era caso conserva tu marca; las demás empiezan sin marca. El ratio de extremos salió de la página. Desde el 27/11 (motor 9, lo que decidiste en tu segunda revisión), el barrido real, la absorción y el Exhaustion Print traen casos de su corrida nueva, con la misma regla de conservar tu marca; el marco de cerca del barrido real y de la orden grande va en las celdas enteras de la orden, y los 4 casos de la orden grande se capturaron otra vez con ese marco."),
    ("5_perfil_liq", "Perfil por sesión y liquidaciones", ["VR", "VF", "VX", "VE", "LIQz", "LIQs"],
     "El perfil es el de la sesión anterior ya cerrada (un día, en UTC), con el volumen real del almacén. Las zonas de liquidaciones son las del indicador Liquidaciones a la vista en esa vela. Desde el 29/11 (motor 11, lo que decidiste en esta galería), el fallo, la aceptación, el extremo del valor y los dos barridos traen casos de su corrida nueva; cada vela que ya era caso conserva tu marca y las demás empiezan sin marca. Las imágenes del perfil marcan dónde abre la sesión, y las de las zonas dibujan cada zona desde que se ve."),
]


def picture(path, width=1000, quality=68):
    from PIL import Image  # aquí: galeria_cifras.py usa este módulo con el python de App 1, que no tiene PIL
    img = Image.open(path).convert("RGB")
    if img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality, optimize=True)
    # Con su tamaño en la etiqueta, la página no se corre mientras cargan las imágenes (los enlaces a cada elemento)
    uri = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    return f'src="{uri}" width="{img.width}" height="{img.height}"'


def caption(meta):
    detail = (meta or {}).get("detail") or ""
    head = detail.split("\n")[0]
    side = "largo" if "Largo" in head else ("corto" if "Corto" in head else "")
    m = re.search(r"Señal ([^·]+)", detail)
    return (m.group(1).strip() if m else "", side)


def pick(items, k):
    """Hasta k casos variados de los capturados (en orden de la fase): repartidos en la fase y, si hay de los dos
    lados, la mitad largos y la mitad cortos (o todos los del lado que tenga menos). k = 0: todos."""
    if not k or len(items) <= k:
        return list(items)

    def spread(group, q):  # q casos repartidos en el grupo, sin tomar los bordes
        m = len(group)
        return list(group) if q >= m else [group[int((j + 0.5) * m / q)] for j in range(q)]

    longs = [it for it in items if it["side"] == "largo"]
    shorts = [it for it in items if it["side"] == "corto"]
    if not longs or not shorts or len(longs) + len(shorts) < len(items):
        return spread(items, k)
    q_short = min(len(shorts), k // 2)
    q_long = min(len(longs), k - q_short)
    q_short = min(len(shorts), k - q_long)
    return sorted(spread(longs, q_long) + spread(shorts, q_short), key=lambda it: it["i"])


def build_page(slug, title, codes, note, runs, nav_pages, per_element=PER_ELEMENT, runs_m7=None, runs_m8=None, runs_m9=None, runs_m10=None,
               runs_m11=None, runs_m12=None, runs_m13=None, runs_m14=None, runs_m16=None):
    runs_m7, runs_m8, runs_m9, runs_m10, runs_m11 = runs_m7 or {}, runs_m8 or {}, runs_m9 or {}, runs_m10 or {}, runs_m11 or {}
    parts, nav, total, missing = [], [], 0, []
    # Las páginas de los cambios (motores 12, 13, 14 y 16) van con sus carpetas, sus claves y sus fichas
    change = (16 if runs_m16 is not None else 14 if runs_m14 is not None else 13 if runs_m13 is not None
              else 12 if runs_m12 is not None else None)
    runs_change = runs_m16 if change == 16 else runs_m14 if change == 14 else runs_m13 if change == 13 else runs_m12
    for code in codes:
        name, market, definition, look = ((E16 if change == 16 else E14 if change == 14 else E13 if change == 13 else E12)[code]
                                          if change else E[code])
        m11 = change is None and code in M11 and any((SHOTS / f"G11_{code}").glob("trade_*.jpg"))
        m10 = change is None and not m11 and code in M10 and any((SHOTS / f"G10_{code}").glob("trade_*.jpg"))
        m9 = change is None and not m10 and code in M9 and (SHOTS / f"G9_{code}").exists()
        m8 = change is None and not m10 and not m9 and code in M8 and (SHOTS / f"G8_{code}").exists()
        m7 = change is None and not m10 and not m9 and not m8 and code in M7 and (SHOTS / f"G7_{code}").exists()
        folder = SHOTS / (f"G{change}_{code}" if change else f"G11_{code}" if m11 else f"G10_{code}" if m10 else f"G9_{code}" if m9
                          else f"G8_{code}" if m8 else f"G7_{code}" if m7 else f"G_{code}")
        prefix = (f"{code}{change}" if change else f"{code}11" if m11 else f"{code}10" if m10 else f"{code}9" if m9 else f"{code}8" if m8
                  else f"{code}7" if m7 else code)
        runs_new = (runs_change if change else runs_m11 if m11 else runs_m10 if m10 else runs_m9 if m9 else runs_m8 if m8
                    else runs_m7 if m7 else {})
        # Una captura con los paneles puede no tener la de solo el precio (los rombos del motor 7)
        files = sorted({folder / re.sub(r"_paneles(?=[.]jpg$)", "", f.name) for f in folder.glob("trade_[0-9][0-9][0-9][0-9]*.jpg")
                        if re.fullmatch(r"trade_[0-9]{4}(_paneles)?[.]jpg", f.name)}) if folder.exists() else []
        if not files:
            missing.append(code)
            continue
        nav.append(f'<a href="#{code}">{html.escape(name)}</a>')
        items = []
        for i, img in enumerate(files, 1):
            meta_path = img.with_suffix(".json")
            meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
            when, side = caption(meta)
            # 23/11: si hay captura con los paneles (la barra de volumen y los indicadores de abajo), va esa
            shown_img = img.with_name(img.stem + "_paneles.jpg")
            # 25/11: en el order flow, la imagen de cerca de las celdas del elemento, con sus cifras (galeria_of.py)
            close = img.with_name(img.stem + "_cerca.jpg")
            items.append({"i": i, "img": shown_img if shown_img.exists() else img, "when": when, "side": side,
                          "n": int(img.stem.split("_")[1]), "close": close if close.exists() else None})
        chosen = pick(items, per_element)
        # 23/11: el número de los elementos de volumen (cuánto volumen tuvo la vela), de galeria_cifras.py
        figures_path = folder / "cifras.json"
        figures = json.loads(figures_path.read_text(encoding="utf-8")) if figures_path.exists() else {}
        # 24/11: tras rehacer una corrida, cada caso lleva la clave de su vela (keys de galeria_corridas_m7.json): una
        # vela que sigue conserva su marca y una nueva empieza sin marca. Un texto es la clave entera (la de una página
        # anterior, como QE-7); un número, su lugar con el prefijo de la página
        keys = (runs_new.get(code) or {}).get("keys") or {}
        cases = []
        for shown, it in enumerate(chosen, 1):
            img, when, side, n = it["img"], it["when"], it["side"], it["n"]
            own = keys.get(str(n), it["i"])
            key = own if isinstance(own, str) else f"{prefix}-{own}"  # su lugar entre los capturados: las marcas siguen
            figure = figures.get(str(n))
            figure = f'<br><b>{html.escape(figure[:1].upper() + figure[1:])}</b>' if figure else ""
            close = (f'<img loading="lazy" {picture(it["close"])} alt="{html.escape(name)}, caso {shown}, de cerca">'
                     if it.get("close") else "")
            cases.append(
                f'<figure class="case" id="{key}"><img loading="lazy" {picture(img)} alt="{html.escape(name)}, caso {shown}">{close}'
                f'<figcaption><b>Caso {shown}</b> · señal {html.escape(when)} (hora de Colombia) · {side} · trade {n} de la corrida{figure}'
                f'<div class="marks" data-key="{key}" data-trade="{n}">'
                f'<label><input type="radio" name="{key}" value="Sí"> Sí, es lo que entiendo</label>'
                f'<label><input type="radio" name="{key}" value="No"> No</label>'
                f'<label><input type="radio" name="{key}" value="No sé"> No sé</label>'
                f'<input type="text" class="note" placeholder="Nota (opcional): qué ves distinto"></div></figcaption></figure>')
            total += 1
        info = runs_new.get(code) or runs.get(code) or {}
        trades = info.get("trades")
        parts.append(
            f'<section id="{code}"><h2>{html.escape(name)} <small>{market} · fase 1 · {len(chosen)} casos de {trades} trades</small></h2>'
            f'<p class="def"><b>Cómo lo calcula la app:</b> {html.escape(definition)}</p>'
            f'<p class="look"><b>Qué mirar:</b> {html.escape(look)}</p>'
            f'<p class="run">Corrida {html.escape(info.get("run", ""))}</p><div class="grid">{"".join(cases)}</div></section>')
    pages = " · ".join(f'<a href="GALERIA_{s}.html"{" class=here" if s == slug else ""}>{html.escape(t)}</a>' for s, t in nav_pages)
    how_many = (f"Son hasta {per_element} por elemento, repartidos en la fase y, si los hay, de los dos lados."
                if per_element else "Son todos los capturados de cada elemento, a lo largo de la fase.")
    page = (TEMPLATE.replace("{{TITLE}}", html.escape(title)).replace("{{PAGES}}", pages).replace("{{NOTE}}", html.escape(note))
            .replace("{{HOW_MANY}}", how_many)
            .replace("{{NAV}}", " · ".join(nav)).replace("{{SECTIONS}}", "".join(parts)).replace("{{TOTAL}}", str(total))
            .replace("{{KEY}}", f"galeria_etapa7_{slug}"))
    return page, total, missing


def main(out_dir, per_element=PER_ELEMENT):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    runs = json.loads(RUNS.read_text(encoding="utf-8"))
    nav_pages = [(s, t) for s, t, _, _ in PAGES]
    for slug, title, codes, note in PAGES:
        runs_m7 = json.loads(RUNS_M7.read_text(encoding="utf-8")) if RUNS_M7.exists() else {}
        runs_m8 = json.loads(RUNS_M8.read_text(encoding="utf-8")) if RUNS_M8.exists() else {}
        runs_m9 = json.loads(RUNS_M9.read_text(encoding="utf-8")) if RUNS_M9.exists() else {}
        runs_m10 = json.loads(RUNS_M10.read_text(encoding="utf-8")) if RUNS_M10.exists() else {}
        runs_m11 = json.loads(RUNS_M11.read_text(encoding="utf-8")) if RUNS_M11.exists() else {}
        page, total, missing = build_page(slug, title, codes, note, runs, nav_pages, per_element, runs_m7, runs_m8, runs_m9, runs_m10,
                                          runs_m11)
        path = out_dir / f"GALERIA_{slug}.html"
        path.write_text(page, encoding="utf-8")
        print(f"{path.name}: {total} casos" + (f" · sin capturas: {', '.join(missing)}" if missing else "") + f" ({path.stat().st_size / 1e6:.1f} MB)")


TEMPLATE = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Galería · {{TITLE}}</title>
<style>
:root { --bg: #f6f7f9; --card: #ffffff; --ink: #1d2433; --muted: #5b6576; --line: #d9dee6; --accent: #2f6fde; --ok: #157f3b; --bad: #b42318; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 "Segoe UI", system-ui, sans-serif; }
header { position: sticky; top: 0; z-index: 5; background: var(--card); border-bottom: 1px solid var(--line); padding: 10px 20px; }
header h1 { margin: 0 0 2px; font-size: 19px; }
header p { margin: 3px 0; color: var(--muted); max-width: 1150px; font-size: 14px; }
.pages a { color: var(--accent); text-decoration: none; font-size: 14px; }
.pages a.here { color: var(--ink); font-weight: 600; }
.bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 6px; }
button { background: var(--accent); color: #fff; border: 0; border-radius: 6px; padding: 7px 13px; font: inherit; cursor: pointer; }
button.alt { background: #e8edf5; color: var(--ink); }
#count { color: var(--muted); font-size: 14px; }
nav { padding: 10px 20px; font-size: 14px; }
nav a { color: var(--accent); text-decoration: none; }
section { padding: 6px 20px 22px; scroll-margin-top: 190px; }
.case { scroll-margin-top: 190px; }
h2 { font-size: 18px; margin: 16px 0 6px; }
h2 small { color: var(--muted); font-weight: 400; font-size: 13px; }
.def, .look { max-width: 1150px; margin: 4px 0; }
.note-page { padding: 0 20px; color: var(--muted); max-width: 1150px; }
.run { color: var(--muted); font-size: 12px; margin: 2px 0 10px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr)); gap: 14px; }
.case { margin: 0; background: var(--card); border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.case img { width: 100%; height: auto; display: block; cursor: zoom-in; }
figcaption { padding: 8px 10px 10px; font-size: 13px; color: var(--muted); }
figcaption b { color: var(--ink); }
.marks { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 6px; color: var(--ink); }
.marks .note { flex: 1 1 100%; padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; font: inherit; }
.case.si { border-color: var(--ok); }
.case.no { border-color: var(--bad); box-shadow: 0 0 0 2px rgba(180,35,24,.15); }
#zoom { position: fixed; inset: 0; background: rgba(10,14,22,.92); display: none; align-items: center; justify-content: center; z-index: 10; cursor: zoom-out; }
#zoom img { max-width: 98vw; max-height: 96vh; }
</style></head>
<body>
<header>
<h1>Galería de elementos · {{TITLE}}</h1>
<div class="pages">{{PAGES}}</div>
<p>Cada caso es una señal real del probador (motor 6, copia aislada, BTC fase 1). {{HOW_MANY}} Marca si
lo que la app llama así es lo que tú entiendes por ese elemento. No importa si el trade ganó o perdió. La franja vertical
azul es la vela de la señal (cuando la regla decide) y el cuadro dice qué se cumplía; las marcas y cajas claras son el
elemento; la caja verde y roja es el trade. La regla entra en la apertura de la vela siguiente a la resaltada. La captura
termina unas velas después de la señal, para que el elemento se vea grande: el trade puede seguir fuera de la imagen. Un
clic en la imagen la agranda.</p>
<div class="bar"><button id="copy">Copiar mis marcas de esta página</button><button class="alt" id="clear">Borrar mis marcas</button>
<span id="count"></span></div>
</header>
<p class="note-page">{{NOTE}}</p>
<nav>{{NAV}}</nav>
{{SECTIONS}}
<div id="zoom"><img alt=""></div>
<script>
const KEY = '{{KEY}}';
let store = {};
try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { store = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
const total = {{TOTAL}};
function paint() {
  let si = 0, no = 0, duda = 0;
  document.querySelectorAll('.marks').forEach(m => {
    const k = m.dataset.key, v = store[k] || {};
    m.querySelectorAll('input[type=radio]').forEach(r => { r.checked = r.value === v.mark; });
    m.querySelector('.note').value = v.note || '';
    const fig = m.closest('.case');
    fig.classList.toggle('si', v.mark === 'Sí');
    fig.classList.toggle('no', v.mark === 'No');
    if (v.mark === 'Sí') si++; else if (v.mark === 'No') no++; else if (v.mark === 'No sé') duda++;
  });
  document.getElementById('count').textContent = `Sí ${si} · No ${no} · No sé ${duda} · sin marcar ${total - si - no - duda} de ${total}`;
}
document.addEventListener('change', e => {
  const m = e.target.closest('.marks'); if (!m) return;
  const k = m.dataset.key; store[k] = store[k] || {};
  if (e.target.type === 'radio') store[k].mark = e.target.value;
  if (e.target.classList.contains('note')) store[k].note = e.target.value;
  save(); paint();
});
document.addEventListener('input', e => {
  if (!e.target.classList.contains('note')) return;
  const k = e.target.closest('.marks').dataset.key; store[k] = store[k] || {}; store[k].note = e.target.value; save();
});
document.getElementById('copy').onclick = async () => {
  const lines = ['Galería · {{TITLE}}: ' + document.getElementById('count').textContent];
  document.querySelectorAll('section').forEach(s => {
    const title = s.querySelector('h2').childNodes[0].textContent.trim();
    const rows = [...s.querySelectorAll('.marks')].map((m, i) => {
      const v = store[m.dataset.key] || {};
      return (v.mark && v.mark !== 'Sí') || v.note ? `caso ${i + 1} (trade ${m.dataset.trade}): ${v.mark || 'sin marcar'}${v.note ? ' (' + v.note + ')' : ''}` : null;
    }).filter(Boolean);
    const marked = [...s.querySelectorAll('.marks')].filter(m => (store[m.dataset.key] || {}).mark).length;
    lines.push(`${title}: ${marked} marcados` + (rows.length ? ' · ' + rows.join('; ') : (marked ? ' · todos "Sí"' : '')));
  });
  const text = lines.join('\\n');
  try { await navigator.clipboard.writeText(text); alert('Copiado. Pégalo en el chat.'); }
  catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); alert('Copiado. Pégalo en el chat.'); }
};
document.getElementById('clear').onclick = () => { if (confirm('¿Borrar todas tus marcas de esta página?')) { store = {}; save(); paint(); } };
const zoom = document.getElementById('zoom');
document.addEventListener('click', e => {
  if (e.target.matches('.case img')) { zoom.querySelector('img').src = e.target.src; zoom.style.display = 'flex'; }
  else if (e.target.closest('#zoom')) zoom.style.display = 'none';
});
paint();
</script>
</body></html>
"""

def main_m12(out_dir):
    """Solo la página de los cambios del motor 12 (las demás no se tocan): con todos sus casos (4 por elemento)."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    runs = json.loads(RUNS.read_text(encoding="utf-8"))
    runs_m12 = json.loads(RUNS_M12.read_text(encoding="utf-8"))
    nav_pages = [(s, t) for s, t, _, _ in PAGES] + [PAGE_M12[:2]]
    slug, title, codes, note = PAGE_M12
    page, total, missing = build_page(slug, title, codes, note, runs, nav_pages, 0, runs_m12=runs_m12)
    path = out_dir / f"GALERIA_{slug}.html"
    path.write_text(page, encoding="utf-8")
    print(f"{path.name}: {total} casos" + (f" · sin capturas: {', '.join(missing)}" if missing else "") + f" ({path.stat().st_size / 1e6:.1f} MB)")


def main_m13(out_dir):
    """Solo la página de los cambios del motor 13 (las demás no se tocan): con todos sus casos (4 por elemento)."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    runs = json.loads(RUNS.read_text(encoding="utf-8"))
    runs_m13 = json.loads(RUNS_M13.read_text(encoding="utf-8"))
    nav_pages = [(s, t) for s, t, _, _ in PAGES] + [PAGE_M12[:2], PAGE_M13[:2]]
    slug, title, codes, note = PAGE_M13
    page, total, missing = build_page(slug, title, codes, note, runs, nav_pages, 0, runs_m13=runs_m13)
    path = out_dir / f"GALERIA_{slug}.html"
    path.write_text(page, encoding="utf-8")
    print(f"{path.name}: {total} casos" + (f" · sin capturas: {', '.join(missing)}" if missing else "") + f" ({path.stat().st_size / 1e6:.1f} MB)")


def main_m14(out_dir):
    """Solo la página de los cambios del motor 14 (las demás no se tocan): con todos sus casos (4 por elemento)."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    runs = json.loads(RUNS.read_text(encoding="utf-8"))
    runs_m14 = json.loads(RUNS_M14.read_text(encoding="utf-8"))
    nav_pages = [(s, t) for s, t, _, _ in PAGES] + [PAGE_M12[:2], PAGE_M13[:2], PAGE_M14[:2]]
    slug, title, codes, note = PAGE_M14
    page, total, missing = build_page(slug, title, codes, note, runs, nav_pages, 0, runs_m14=runs_m14)
    path = out_dir / f"GALERIA_{slug}.html"
    path.write_text(page, encoding="utf-8")
    print(f"{path.name}: {total} casos" + (f" · sin capturas: {', '.join(missing)}" if missing else "") + f" ({path.stat().st_size / 1e6:.1f} MB)")


def main_m16(out_dir):
    """Solo la página de los cambios del motor 16 (las demás no se tocan): con todos sus casos."""
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    runs = json.loads(RUNS.read_text(encoding="utf-8"))
    runs_m16 = json.loads(RUNS_M16.read_text(encoding="utf-8"))
    nav_pages = [(s, t) for s, t, _, _ in PAGES] + [PAGE_M12[:2], PAGE_M13[:2], PAGE_M14[:2], PAGE_M16[:2]]
    slug, title, codes, note = PAGE_M16
    page, total, missing = build_page(slug, title, codes, note, runs, nav_pages, 0, runs_m16=runs_m16)
    path = out_dir / f"GALERIA_{slug}.html"
    path.write_text(page, encoding="utf-8")
    print(f"{path.name}: {total} casos" + (f" · sin capturas: {', '.join(missing)}" if missing else "") + f" ({path.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[2] == "m16":
        main_m16(sys.argv[1])
    elif len(sys.argv) > 2 and sys.argv[2] == "m14":
        main_m14(sys.argv[1])
    elif len(sys.argv) > 2 and sys.argv[2] == "m13":
        main_m13(sys.argv[1])
    elif len(sys.argv) > 2 and sys.argv[2] == "m12":
        main_m12(sys.argv[1])
    else:
        main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else PER_ELEMENT)
