# Galería 5 · Perfil por sesión y liquidaciones: lo que marcó el usuario y qué hacer

El usuario revisó la galería 5 (28/11/2026): **Sí 11 · No 13** de 24 casos. Sus marcas, tal como las copió, están en
`OrderFlowData/research/pruebas_backtesting/2026-11-21/evidencia/etapa7/galeria_marcas_5.txt`; los casos sin nota son
Sí.

Cada No y cada nota se revisó con las velas de su caso, el valor de la sesión anterior, las zonas de liquidaciones a la
vista, el trade y la imagen que vio el usuario. Las propuestas se midieron en BTC 15m, fase 1 (132,148 velas, del
25/04/2020 al 31/12/2023; las liquidaciones empiezan el 30/06/2021):
- el perfil por sesión, con `backend/tests/audit/medir_galeria5_perfil.py`;
- las liquidaciones, con `backend/tests/audit/medir_galeria5_liq.py`.

Los dos repiten exactamente las señales de la app antes de medir. Sus salidas están en `evidencia/etapa7/medir_galeria5_perfil.txt`
y `medir_galeria5_liq.txt`. Todo es solo lectura; las horas son de Colombia y las cifras son señales, no trades (una
corrida toma menos: una posición a la vez y sin las de comisión muy alta).

**Sin fallos del motor:** cada elemento hace lo que dice su código. Lo que salió:
- conceptos distintos de los de la app, con propuestas medidas;
- dos cosas de las imágenes (O-47 y O-48);
- dos puntos que la ficha no decía (E-21 y E-22).

| Elemento | Marcas | Lo principal |
|---|---|---|
| Regreso al valor | 4 Sí | no cambia |
| Fallo fuera del valor | 1 Sí · 3 No | hoy basta un intento, aun en una sola vela; tu fallo es un segundo intento que no pasa el extremo del primero |
| Aceptación fuera del valor | 3 Sí · 1 No | 30 minutos fuera es poco: 2 horas, y consolidando |
| Extremo del valor | 1 Sí · 3 No | la señal es el primer toque aunque cierre lejos del borde o llegue con mucho impulso |
| Barrido de la zona | 4 No | en los cuatro la zona ya se había barrido antes: en la 1142, justo en el pico que viste |
| Barrido de un swing | 2 Sí · 2 No | hoy basta pasar el swing: tu barrido vuelve rápido |

**29/11: el usuario decidió** (sección 6) y quedó hecho en el motor 11, con la galería capturada otra vez (sección 7).

**01/12: segunda revisión** (sección 8): Sí 21 · No 3. Los tres No son del extremo del valor: la vela de la señal se
aleja del POC. **02/12:** el usuario eligió las dos condiciones y quedó hecho en el motor 16, con la galería 5b
(sección 9), que revisó el mismo día: Sí 4 de 4. La galería 5 queda sin pendientes (sección 10).

## 1. Perfil por sesión

Las corridas de la galería van con sesiones de un día (UTC, desde las 19:00 de Colombia), el valor de la sesión
anterior (50 franjas y el 70% del volumen), la aceptación de 30 minutos (2 velas de 15m) y el fallo en 3 velas.

### Regreso al valor: 4 Sí

Sin cambios. Comparte con la aceptación sus 30 minutos (`vp.accept`): si la aceptación cambia (propuesta 2), el regreso
conserva los suyos.

### Fallo fuera del valor: 1 Sí y 3 No

**Qué hace la app hoy:** con el cierre anterior dentro del valor, una vela pasa el VAH o el VAL y, en 3 velas o menos, una
cierra de vuelta dentro (la misma vela también). Va al POC. No mira si antes hubo otro intento.

**Tu fallo** (nota del 464): el precio sale del valor y deja un máximo o un mínimo; se retrae; vuelve a intentar romper
ese extremo, falla y regresa al valor.

| Caso | Marca | Lo que viste | Lo que hizo la app | Con la propuesta |
|---|---|---|---|---|
| 117 · corto, 12/11/20 06:30 | No | lo mismo que en el 464 | el precio estuvo sobre el VAH (15753.9) de 01:00 a 05:30 y llegó a 16166 (412 sobre el VAH). Volvió adentro a las 05:45, y la vela de las 06:15 subió a 15813.5: 60 sobre el VAH, el 14% del primero | sin señal |
| 464 · corto, 02/07/21 18:15 | No | un solo intento | la vela de las 18:00 subió a 33836 (132 sobre el VAH, 33704.2) y la de la señal cerró dentro. El intento anterior, el de las 11:15, llegó a 33751.5: este no falló, lo rompió | sin señal |
| 810 · largo, 06/04/22 20:45 | No | la vela roja grande sigue la baja; no hubo un segundo intento con volumen | la vela roja de las 19:45 bajó a 42703.5 (564 bajo el VAL, 43267.9). La de la señal bajó con la mecha a 43215.5 (52 bajo el VAL, el 9%) y cerró dentro, en la misma vela | sin señal |
| 1157 · largo, 10/05/23 16:45 | Sí | el primer intento, la vela roja de las 12:15 (a 26700); el segundo, la de las 16:15 (a 26945.9), que falló | la app tomó un tercer toque chico: la vela de las 16:30 bajó a 27333.3 y la de las 16:45 cerró dentro | la señal pasa a las 16:15, la del segundo intento que describiste |

- **En el 464,** a la apertura de la sesión (23 horas antes, fuera de la imagen) el precio había llegado a 33924. Con
  una ventana de 96 velas, ese sería el primer intento y el 464 volvería.
- **En el 1157,** la vela de las 16:15 venía de arriba del VAH: hoy un intento solo empieza con el cierre anterior
  dentro del valor. La propuesta lo deja empezar también si el cierre anterior quedó del otro lado.

**Propuesta 1, el fallo como segundo intento.** Una señal de fallo pide:
- un primer intento del mismo lado, en la sesión y en las últimas 24 velas (6 horas): el precio salió del valor, dejó un
  extremo y volvió a cerrar dentro;
- un intento nuevo que llega al menos a la mitad de la distancia del borde a ese extremo, sin pasarlo;
- el cierre de vuelta dentro en 3 velas o menos, como hoy.

| Variante | Señales (de 5,555) | 117 · 464 · 810 · 1157 |
|---|---|---|
| primero en 16 velas, al 50% | 550 | no · no · no · 16:15 |
| **primero en 24 velas, al 50%** | **501** | no · no · no · 16:15 |
| primero en 32 velas, al 50% | 472 | no · no · no · 16:15 |
| primero en 48 velas, al 50% | 414 | no · no · no · 16:15 |
| primero en 96 velas, al 50% | 382 | no · sí · no · 16:15 |
| primero en 24 velas, al 33% | 925 | no · no · no · 16:15 |
| primero en 24 velas, al 67% | 263 | no · no · no · 16:15 |

De 16 a 48 velas el resultado en tus casos es el mismo. Sin el primer intento quedan menos de una de cada diez señales
de hoy: la mayoría eran una mecha fuera y el cierre dentro.

### Aceptación fuera del valor: 3 Sí y 1 No

**Qué hace la app hoy:** 2 cierres seguidos fuera del valor, del mismo lado (30 minutos), contados desde la apertura de
la sesión. Sigue la salida, una vez por lado y sesión.

**Tu aceptación:** que el precio consolide fuera del valor, con volumen y tiempo, y con intentos de volver al valor que
no lo logran. 30 minutos es poco.

| Caso | Marca | Lo que viste | Hoy | Con la propuesta |
|---|---|---|---|---|
| 99 · largo, 17/11/20 06:30 | Sí, con nota | faltan velas en la consolidación | la vela de las 06:15 rompió el VAH (16841.9) y a las 06:30 hubo 2 cierres fuera | 08:15, tras 2 horas arriba |
| 296 · largo, 23/05/21 19:15 | No | muy pocas velas fuera | la sesión abrió dentro a las 19:00 y sus dos primeras velas cerraron sobre el VAH (35294); la tercera volvió adentro | sin señal |
| 592 · corto, 23/02/22 19:15 | Sí | varios intentos de volver, y el precio siguió fuera | antes de abrir la sesión, 24 velas (6 horas, desde las 13:00) ya cerraban bajo el VAL (37860.6), con mechas hasta 38083 que volvían a entrar al valor | 19:00, la primera vela de la sesión |
| 986 · corto, 14/06/23 15:15 | Sí | más tiempo para consolidarla | la vela de las 15:00 cayó del valor a 25400, con mucho volumen, y a las 15:15 hubo 2 cierres fuera | 17:30, cuando 8 velas fuera caben en 3 ATR |

- **En el 592** el tiempo fuera estaba antes de la sesión: el valor se conoce al abrirla, y esas velas ya habían cerrado
  bajo él. La propuesta las cuenta; la app de hoy empieza a contar al abrir la sesión.

**Propuesta 2, la aceptación con tiempo y consolidación:**
- 8 cierres seguidos fuera del mismo lado (2 horas) en vez de 2;
- contando los cierres fuera de antes de la sesión;
- esas 8 velas caben en 3 ATR: consolidan, no corren.

| Variante | Señales (de 1,436) | 99 · 296 · 592 · 986 |
|---|---|---|
| 4 cierres (1 hora) | 1,326 | 07:00 · no · 19:45 · 15:45 |
| 8 cierres (2 horas) | 1,181 | 08:00 · no · 20:45 · 16:45 |
| 8, con los de antes de la sesión | 1,202 | 08:00 · no · 19:00 · 16:45 |
| **8, con los de antes, en 3 ATR** | **1,169** | 08:15 · no · 19:00 · 17:30 |
| 8, con los de antes, en 4 ATR | 1,194 | 08:15 · no · 19:00 · 17:15 |
| 12 cierres (3 horas), con los de antes, en 3 ATR | 1,017 | 09:15 · no · 19:15 · 18:30 |

Ya con 1 hora sale el 296. El volumen no se pide aparte: más tiempo fuera es más volumen negociado fuera.

### Extremo del valor: 1 Sí y 3 No

**Qué hace la app hoy:** la sesión abre dentro del valor y la primera vela que toca un borde da la señal: en el VAL
compra y en el VAH vende, al POC. No mira dónde cierra esa vela ni con qué fuerza llega.

| Caso | Marca | Lo que viste | Hoy | Con la propuesta |
|---|---|---|---|---|
| 55 · largo, 01/11/20 21:00 | No | más claro el corto de la vela verde que sale del valor (el rectángulo azul) y vuelve al POC | la vela roja de las 21:00 cayó de 13746.5 a 13655.5 y cerró 25 bajo el VAL (0.67 ATR fuera), sin mecha abajo; las 4 velas bajaron 3.1 ATR. El corto que señalaste es otra señal de la corrida: la primera vela de la sesión (19:00) pasó el VAH y cerró dentro | el largo pasa a las 22:15: toca el VAL y cierra en él, con una mecha de 69%. El corto de las 19:00 queda |
| 270 · largo, 05/12/21 19:15 | Sí | — | tocó el VAL a 48588 y cerró a 48679, 27 bajo el VAL (0.08 ATR); las 4 velas bajaron 1.4 ATR | queda igual |
| 377 · corto, 14/08/22 21:30 | No | mejor el martillo rojo de la derecha o el verde de la izquierda | el precio subió del VAL al VAH en 8 velas. La de la señal tocó el VAH (24819) y cerró dentro, pero las 4 velas subieron 2.8 ATR | el corto pasa a las 22:30, la vela roja que vuelve a entrar al valor tras el pico a 25199; el largo, a las 19:15, el martillo verde en el VAL (hoy va a las 19:00, en la vela que cerró 0.94 ATR bajo el VAL) |
| 538 · corto, 11/09/23 22:15 | No | entrar con el precio en el valor; tiene mucha fuerza al alza | la vela verde de las 22:15 subió de 25382.7 a 25856.7 y cerró 350 sobre el VAH (3.9 ATR fuera); las 4 velas subieron 7.8 ATR | sin señal |

**Propuesta 3, el extremo con el precio en el valor y sin impulso.** La primera vela de cada lado y sesión que toca el
borde y además:
- cierra dentro del valor, o a 0.5 ATR o menos del borde;
- llega sin impulso: las 4 últimas velas no avanzaron más de 2 ATR hacia el borde.

| Variante | Señales (de 1,034) | 55 · 270 · 377 · 538 |
|---|---|---|
| cierra dentro o a 0.5 ATR | 994 | 21:15 · igual · igual · no |
| cierra dentro o a 0.25 ATR, sin impulso de 2 ATR | 937 | 22:15 · igual · 22:30 · no |
| **cierra dentro o a 0.5 ATR, sin impulso de 2 ATR** | **953** | 22:15 · igual · 22:30 · no |
| cierra dentro o a 0.5 ATR, sin impulso de 2.5 ATR | 967 | 21:15 · igual · 22:30 · no |
| cierra dentro o a 0.5 ATR, sin impulso de 3 ATR | 976 | 21:15 · igual · igual · no |
| la de 0.5 y 2 ATR, con su mecha del lado del borde (un tercio o más) | 847 | 22:15 · 19:30 · 23:15 · no |

- **Con 0.5 ATR y 2 ATR, tus cuatro casos quedan como los describiste,** también las velas que señalaste: el corto de
  las 19:00 del 55 y los dos martillos del 377.
- **Con 0.25 ATR** cambia poco: el largo del 377 pasa del martillo (19:15, que cerró 0.38 ATR bajo el VAL) a la vela
  siguiente.
- **Pedir la forma de la vela no sirve:** el 270, tu Sí, tiene la mecha de abajo de 22%, y su señal se movería.

## 2. Liquidaciones

Las corridas de la galería van con «basta pasar» (`pierce`), a mercado, con el stop en la vela del elemento y 2R. Las
zonas son las del indicador Liquidaciones al abrir cada vela: hasta 3 por lado, a 6% o menos, con las liquidaciones de
los 30 días anteriores (Coinalyze en estas fechas). Son liquidaciones que ya ocurrieron: una zona nace cuando el precio
pasa por ahí y se liquida dinero.

### Barrido de la zona: 4 No

**Qué hace la app hoy:** el precio está entero de un lado de una zona a la vista (queda armada) y una vela pasa su borde
contrario. Bajar a través de la zona es alcista y subir, bajista. Cada zona se vuelve a armar cada vez que el precio sale
de ella entera (E-22): la misma zona da barridos de ida y de vuelta.

| Caso | Marca | Lo que viste | Lo que hizo la app | Antes |
|---|---|---|---|---|
| 229 · corto, 16/11/21 06:00 | No | el barrido fue a la baja, para un largo; al volver ya no hay liquidez | la zona 60250–60400 (0.77 M de largos) la pasó hacia abajo la vela de las 04:45 (a 60100), antes de la caída a 58500 por las otras dos. A las 06:00 el precio la pasó hacia arriba y cerró dentro de ella, en su mitad de arriba | barrida 5 velas antes |
| 571 · largo, 16/05/22 01:00 | No | sin rechazo; el barrido de verdad es la estrella de arriba | la vela cayó por la zona 29970–30071.25 (1.89 M de largos) hasta 29819.5 y cerró debajo (29943.5); la siguiente siguió a 29336 | barrida hacia abajo el 15/05 a las 12:45, 49 velas antes |
| 914 · corto, 16/11/22 12:30 | No | la liquidación fue en las velas grandes del centro; después no quedaba liquidez | la zona 16503.75–16605 (20.9 M de largos) la pasaron hacia abajo a las 08:00; el precio estuvo en ella cuatro horas, y a las 12:30 la pasó hacia arriba con la mecha y cerró dentro de ella | barrida 18 velas antes |
| 1142 · largo, 23/06/23 20:30 | No | debe ser un corto, a la izquierda, por las zonas de cortos de arriba | la vela bajó por la zona 30375–30476.25 (6.2 M de cortos) hasta 30352.9 y cerró sobre ella: un martillo. Esa zona la había pasado hacia arriba el pico de las 10:00, el que viste | barrida 42 velas antes |

- **En los cuatro, la zona ya se había barrido.** En la 229, la 914 y la 1142, el barrido de antes es el que tú
  señalaste como el de verdad, y la señal de la app fue el precio volviendo por la zona ya barrida.
- **Las dos zonas de cortos de arriba que viste en la 1142** (31050–31151.25 y 31320–31421.25, 3.4 M cada una) no
  existían antes del pico: las crearon sus liquidaciones. Al abrir la vela del máximo (10:45) había tres zonas a la vista:
  29700–29801.25 (largos) y 30375–30476.25 y 30071.25–30172.5 (cortos). La imagen dibuja las zonas de la vela de la señal
  en toda la ventana (O-47). A las 10:15 la app sí dio un corto por la zona 30577.5–30678.75 (cortos), y ese pasa las
  propuestas.
- **La estrella de arriba de la 571** (15/05 a las 17:00, hasta 31518) llegó a una zona de 0.73 M de largos
  (31421.25–31522.5), pero le faltaron 4.5 para pasar su borde de arriba, y esa zona se había cruzado 11 veces el 10 y el
  11/05. Con tu regla de la 229, ya no tenía liquidez.

**Propuesta 4, una zona barrida no vuelve a contar.** Después de un barrido, esa zona no se arma ni da señales mientras
siga en la ventana de 30 días del indicador. Las zonas se arman de nuevo en cada vela: una que comparte al menos la mitad
de su ancho con una ya barrida es la misma.

**Propuesta 5, el rechazo.** La vela del barrido cierra de vuelta del otro lado del borde que pasó (en esa vela o la
siguiente) y cierra en su mitad a favor: un martillo a través de la zona en un largo, una estrella en un corto.

| Variante | Señales (de 3,711) | 229 · 571 · 914 · 1142 |
|---|---|---|
| **sin las zonas ya barridas** | **574** | no · no · no · no |
| el rechazo solo (cierra de vuelta en esa vela, en su mitad a favor) | 1,039 | no · no · sí · sí |
| **sin las ya barridas, con el rechazo en esa vela o la siguiente** | **180** | no · no · no · no |
| sin las ya barridas, con el rechazo en la misma vela | 177 | no · no · no · no |
| sin las ya barridas, cerrando fuera de la zona, del lado de donde vino | 109 | no · no · no · no |
| sin las ya barridas, bastando llegar a la mitad de la zona y cerrando fuera de ella | 213 | no · no · no · no |
| el lado de la zona (bajar por una de largos, subir por una de cortos), solo | 2,247 | no · sí · no · no |

- **El rechazo solo no basta:** la 914 y la 1142 cierran de vuelta, en su mitad a favor. Lo que las separa es que la
  zona ya estaba barrida.
- **El lado de la zona no hace falta:** sin las ya barridas casi no cambia (574 → 422), y en el barrido de un swing saca
  el 165, tu Sí (era un corto en una zona de largos).
- **Bastar con llegar a la mitad de la zona** (tu estrella de la 571) suma pocas: 213 contra 109.

### Barrido de un swing en una zona: 2 Sí y 2 No

**Qué hace la app hoy:** el precio pasa un swing (5 velas a cada lado) que cae dentro de una zona a la vista, con 0.1% de
margen. Basta pasarlo (`pierce`). La variante «cierra de vuelta» (`reclaim`) existe, con 3 velas, y la galería no la usó.

| Caso | Marca | Lo que viste | La vela del barrido | ¿Vuelve? |
|---|---|---|---|---|
| 165 · corto, 26/01/22 14:00 | Sí | — | subió a 38888, 419 sobre el swing (38469), y cerró a 37841: mecha de 88% | en la misma vela |
| 411 · largo, 09/07/22 19:00 | No | el barrido debe darse en una consolidación y volver rápido; aquí parece una ruptura | bajó a 21413, 93 bajo el swing (21506), y cerró a 21492: bajo el swing y en su mitad de abajo | la siguiente cerró sobre el swing, pero dos velas después el precio cayó a 21354 |
| 575 · corto, 28/11/22 23:00 | No | no es solo pasar el swing: debe volver rápido, con impulso | subió a 16373.5 y cerró a 16306.5, sobre el swing (16300) | nunca: la siguiente subió a 16429.5 |
| 821 · largo, 31/08/23 16:00 | Sí | — | bajó a 25627.2 y cerró a 25856.8: 27 bajo el swing, en su mitad de arriba (mecha de 59%) | la siguiente (16:15) |

**Propuesta 6, el barrido vuelve rápido.** El precio cierra de vuelta del lado del swing en la vela del barrido o en la
siguiente, y la vela del barrido cierra en su mitad a favor. La señal se conoce al cerrar la vela que vuelve.

| Variante | Señales (de 3,138) | 165 · 411 · 575 · 821 |
|---|---|---|
| cierra de vuelta en la misma vela | 1,740 | sí · no · no · no |
| cierra de vuelta en esa vela o la siguiente | 2,179 | sí · 19:15 · no · 16:15 |
| cierra de vuelta en 3 velas (la variante de hoy) | 2,469 | sí · 19:15 · no · 16:15 |
| la vela del barrido en su mitad a favor | 1,141 | sí · no · sí · sí |
| **cierra de vuelta en esa vela o la siguiente, y la del barrido en su mitad a favor** | **1,072** | sí · no · no · 16:15 |
| lo mismo, con el lado de la zona | 620 | no · no · no · 16:15 |
| lo mismo, con el barrido de 0.3 del rango de las 20 velas anteriores o más | 164 | sí · no · no · no |

- **La consolidación** (la 411: el rango grande frente al barrido) no separa: lo hondo del barrido frente al rango de las
  20 velas anteriores es 0.46 en la 165, 0.37 en la 411, 0.36 en la 575 y 0.25 en la 821, tu Sí.

## 3. De las imágenes

- **O-47, las zonas de liquidaciones:** la imagen dibuja las zonas de la vela de la señal en toda la ventana. Una zona
  que nació después de una vela de la izquierda aparece sobre ella como si ya estuviera: en la 1142, las dos zonas de
  cortos de arriba las creó el pico que viste. Propuesta: dibujar cada zona desde la vela en que empieza a verse, y la
  zona ya barrida con su barrido anterior.
- **O-48, el inicio de la sesión:** en el perfil por sesión, la caja del valor empieza donde abre la sesión, pero nada lo
  dice; en el 55 escribiste «no sé dónde abrió la sesión actual». Propuesta: marcar «abre la sesión» en ese borde y, con
  la propuesta 1, el primer intento del fallo.
- **E-21, el fallo en una sola vela:** la ficha decía «una vela pasa el VAH o el VAL y en 3 velas una cierra de vuelta
  dentro»; no decía que puede ser la misma vela, con la mecha fuera y el cierre dentro (la 810).
- **E-22, la zona que se vuelve a armar:** la ficha del barrido de la zona no decía que una zona barrida se vuelve a armar
  cada vez que el precio sale de ella entera, y da barridos de ida y de vuelta (la 229 y la 914).

## 4. Para decidir

| # | Elemento | Propuesta | Señales: hoy → con la propuesta | Tus casos |
|---|---|---|---|---|
| 1 | Fallo fuera del valor | un segundo intento: el primero en las 24 velas anteriores, y el nuevo llega a la mitad de su extremo sin pasarlo | 5,555 → 501 | salen los tres No; el 1157 pasa a las 16:15, el segundo intento que describiste |
| 2 | Aceptación fuera del valor | 8 cierres seguidos fuera (2 horas), con los de antes de la sesión, en 3 ATR | 1,436 → 1,169 | sale el 296; los tres Sí llegan después (el 592, en la primera vela de la sesión) |
| 3 | Extremo del valor | cierra dentro o a 0.5 ATR del borde, sin un impulso de más de 2 ATR en 4 velas | 1,034 → 953 | sale el 538, queda el 270, y el 55 y el 377 pasan a las velas que señalaste |
| 4 | Barrido de la zona | una zona barrida no vuelve a contar en 30 días | 3,711 → 574 | salen los cuatro |
| 5 | Barrido de la zona | y el rechazo: cierra de vuelta en esa vela o la siguiente, la del barrido en su mitad a favor | 574 → 180 | salen los cuatro |
| 6 | Barrido de un swing | cierra de vuelta en esa vela o la siguiente, la del barrido en su mitad a favor | 3,138 → 1,072 | salen el 411 y el 575; queda el 165 y el 821 pasa a la vela siguiente |

**Las cifras de cada propuesta** (las 24 velas del fallo, las 2 horas y los 3 ATR de la aceptación, los 0.5 y los 2 ATR
del extremo, los 30 días de la zona barrida y la vela siguiente del rechazo) quedarían como parámetros, con esos valores de
fábrica. Las imágenes (O-47 y O-48) se corrigen al capturar otra vez.

## 5. Si se aplican

- **Un motor 11 del probador** (el 10 es el de la galería 3): quedan fuera solo las corridas que usan el fallo, la
  aceptación, el extremo del valor o las liquidaciones. El regreso al valor no cambia.
- **Lo que no cambia:** las zonas de liquidaciones (`liquidationZones.js` y `liq_sweeps.zones_at`) ni el perfil
  (`sessionProfile.js` y `vp_sessions.sessions`); cambian solo las señales del probador. La cocina usa las zonas, no los
  barridos, y el barrido de señales no incluye estos elementos.
- **La ventana del probador** suma las cifras nuevas en sus secciones, y la aceptación tiene sus minutos aparte de los
  del regreso.
- **Los casos se capturan otra vez,** con los arreglos de las imágenes. Los que ya eran caso conservan su clave y tu
  marca.

## 6. Lo que decidió el usuario (29/11)

| # | Propuesta | Respuesta |
|---|---|---|
| 1 | El fallo como segundo intento | Sí |
| 2 | La aceptación con 2 horas fuera, con los de antes de la sesión, en 3 ATR | «No, mejor a más tiempo, unas 8 horas» |
| 3 | El extremo del valor sin cierre lejos ni impulso | Sí |
| 4 | Una zona barrida no vuelve a contar en 30 días | Sí: «ese valor depende del timeframe» |
| 5 | El rechazo en el barrido de la zona | Sí |
| 6 | El rechazo en el barrido de un swing | Sí |

Lo que quedaba abierto, medido antes de llevarlo al motor (`tests/audit/medir_galeria5_decision.py`, salida en
`evidencia/etapa7/medir_galeria5_decision.txt`):

- **La aceptación con 8 horas** (32 cierres seguidos fuera en 15m, con los de antes de la sesión):
  - sin caja, 754 señales; con la caja de 3 ATR que iba con las 2 horas, solo 9: en 8 horas el precio se mueve más;
  - en las señales sin caja, las 32 velas ocupan una mediana de 7.6 ATR (la mitad, entre 6.0 y 10.0);
  - **queda en 6 ATR** (669 señales): son los 3 ATR propuestos crecidos con la raíz del tiempo (3 × √(8/2)), y siguen
    dejando fuera los tramos que se van. Con 4 ATR quedan 263, y el 99 y el 986 se quedan sin señal; con 8 ATR, 732.
  - Tus casos: el 99 llega a las 14:30 (+32 velas); el 592, a las 20:45 (+6), con las 6 horas bajo el VAL de antes de la
    sesión; el 986 completa sus 8 horas en la sesión siguiente, a las 04:00; el 296 (No) da otra aceptación más tarde en
    la misma sesión, a las 09:45 del día siguiente, tras 9 horas sobre el VAH.
- **La zona barrida en cada marco:** el plazo va en velas, 2,880 (30 días en 15m, 10 en 5m, 120 en 1h y 480 en 4h).
  Señales con el rechazo, en la fase 1:

| Marco | Hoy | Con 30 días en todos los marcos | Con 2,880 velas (lo que quedó) |
|---|---|---|---|
| 5 minutos (desde el 23/10/21) | 4,071 | 153 | 211 (10 días) |
| 15 minutos | 3,711 | 180 | 180 (30 días) |
| 1 hora | 2,389 | 154 | 123 (120 días) |
| 4 horas | 1,354 | 146 | 107 (480 días) |

## 7. El motor 11 y la galería

**Lo que hace ahora la app** (`vp_sessions.py`, `liq_sweeps.py`, `rule_tester.py`; cada cifra es un parámetro del
probador con ese valor de fábrica, y lo de antes queda como opción):

- **Fallo fuera del valor:** un segundo intento. El primero, en las 24 velas anteriores de la sesión; el nuevo llega a la
  mitad de su distancia al borde sin pasar su extremo y cierra de vuelta dentro. Su zona va del borde al extremo del
  primer intento: el stop «borde lejano de la zona» queda detrás de los dos intentos, donde el fallo deja de serlo. Con la
  zona hasta el segundo intento, el stop quedaba tan cerca que la comisión dejaba fuera más de la mitad (270 de 501).
- **Aceptación fuera del valor:** 8 horas (480 minutos) de cierres seguidos fuera, con los de antes de la sesión, que
  caben en 6 ATR. Tiene sus minutos aparte de los del regreso al valor.
- **Extremo del valor:** la vela que toca el borde cierra dentro o a 0.5 ATR o menos de él, y las 4 velas hasta ella no
  avanzan más de 2 ATR hacia él; una que toca sin cumplirlo no gasta el borde. Con la orden esperando en el borde, no
  cambia.
- **Barrido de la zona:** una zona barrida no vuelve a contar en 2,880 velas (cuenta todo barrido, con rechazo o sin
  él), y el barrido pide el rechazo.
- **El rechazo** (la variante de fábrica de los dos barridos): la vela del barrido cierra en su mitad a favor y una vela
  cierra de vuelta del otro lado del nivel pasado, esa o la siguiente; se conoce al cerrar esa vela. «Basta pasarla» y
  «La pasa y cierra de vuelta» quedan como opción, y las reglas guardadas traen la suya.

**Señales en BTC 15m, fase 1, con el motor:** iguales a las medidas, señal por señal, salvo dos diferencias de conteo.

| Elemento | Antes | Motor 11 |
|---|---|---|
| Fallo fuera del valor | 5,555 | 501 |
| Aceptación fuera del valor | 1,436 | 669 |
| Extremo del valor | 1,034 | 953 |
| Barrido de la zona | 3,711 | 180 barridos, 178 señales |
| Barrido de un swing | 3,138 | 1,076 |

- Barrido de la zona: una vela que barre dos zonas a la vez da una sola señal (como el caso nuevo 32).
- Barrido de un swing: 4 más que lo medido (1,072). Son velas que barren dos swings a la vez y solo uno tiene rechazo: la
  medición miraba solo el de la zona mayor.

**La galería 5** (los cinco, corridos otra vez en la copia aislada y capturados en `G11_<código>`; el regreso al valor no
cambió):

| Elemento | Trades antes → ahora | Tus casos |
|---|---|---|
| Fallo fuera del valor | 1,273 → 214 | salen el 117, el 464 y el 810; el 1157 sale también (abajo); cuatro casos nuevos |
| Aceptación fuera del valor | 1,084 → 511 | el 99, el 296 y el 592 siguen con su señal nueva (casos 44, 153 y 306); el 986 sale (su aceptación cae en la sesión siguiente); uno nuevo |
| Extremo del valor | 592 → 553 | el 270 conserva tu marca (su vela sigue); el 55 y el 377 siguen en las velas que señalaste (casos 56 y 358); sale el 538; uno nuevo |
| Barrido de la zona | 1,256 → 152 | salen los cuatro; cuatro nuevos |
| Barrido de un swing | 903 → 531 | el 165 conserva tu marca; salen el 411 y el 575; el 821 sale también (abajo); tres nuevos |

- **El 1157 y el 821 tienen su señal nueva donde la mediste** (16:15 en los dos), pero no dan trade con la regla de la
  galería:
  - el 1157: el objetivo es el POC y, con el stop detrás del primer intento, queda a menos de 0.3 R (con el stop detrás
    del segundo, la comisión se comía el riesgo);
  - el 821: la comisión se come el riesgo de su stop.
- **Las imágenes** ya marcan dónde abre la sesión, el primer intento del fallo y desde dónde cierra fuera la aceptación
  (O-48), y dibujan cada zona desde que se ve, con las ya barridas como «Ya barrida» y su barrido anterior (O-47).
- Al pie de cada caso, lo que midió el motor 11; los casos que vienen de uno tuyo dicen «era el caso del usuario».

## 8. Segunda revisión (01/12): el extremo del valor

Revisaste la galería del motor 11: **Sí 21 · No 3** de 24 (`evidencia/etapa7/galeria_marcas_5b.txt`). Los tres No son
del extremo del valor, con la misma nota: «debería apuntar al poc anterior, acá va para el otro lado». Lo demás queda sin
pendientes: lo último de cada elemento está en Sí (el regreso al valor desde la primera revisión; el fallo, la aceptación
y los dos barridos con el motor 11).

Medido con `backend/tests/audit/medir_galeria5b.py`, que repite exactamente las señales de la app antes de medir (BTC
15m, fase 1; la salida, en `evidencia/etapa7/medir_galeria5b.txt`). **Sin fallos del motor.**

### Los cuatro casos, con sus velas

| Caso | Marca | La sesión | La vela de la señal | La caja | Cómo terminó |
|---|---|---|---|---|---|
| 56 · largo, 01/11/20 22:15 | No | abrió en 13750.5, sobre el POC (13724.6), y bajó al VAL (13682.4) | roja: abrió en 13690, bajó a 13655 y cerró en 13681.5, 0.02 ATR bajo el VAL | stop a 74 y objetivo a 43 (1:0.58) | +0.38 R a la 01:15, fuera de la imagen; antes bajó a 13640.5 |
| 261 · largo, 05/12/21 19:15 | No | abrió en 49358, sobre el POC (49181.7), y en dos velas bajó al VAL (48706.4) | roja: abrió en 48836.5, bajó a 48588 y cerró en 48679, 0.08 ATR bajo el VAL | stop a 979 y objetivo a 503 (1:0.51) | +0.46 R a las 23:15; antes bajó a 48294 |
| 290 · largo, 02/02/22 01:30 | No | abrió en 38680, sobre el POC (38392.3), y en seis horas y media bajó al VAL (38264.3) | roja grande: abrió en 38419.5, bajó a 38233 y cerró cerca de su mínimo, en 38253, 0.11 ATR bajo el VAL | stop a 294 y objetivo a 139 (1:0.47) | +0.33 R a las 03:15, en la imagen; antes bajó a 38205.5 |
| 358 · corto, 14/08/22 22:30 | Sí | abrió en 24290.5, en el VAL y bajo el POC (24505.6); subió por todo el valor y pasó el máximo anterior | roja: abrió en 25009.5 y volvió a entrar al valor: cerró en 24814, 0.03 ATR bajo el VAH (24819) | stop a 279 y objetivo a 308 (1:1.11) | +1.01 R |

### Lo que tienen en común los tres No

- **No es la forma del trade ni cómo terminó.** En los cuatro la sesión abrió del otro lado del POC, el precio cruzó el
  valor hasta el borde y el trade vuelve al POC. Los cuatro llegaron al objetivo; el 290, dentro de la imagen.
- **Es la vela de la señal.** En los tres No es roja en un largo: el precio sigue bajando, alejándose del POC («va para el
  otro lado»). En el Sí es roja en un corto: ya va hacia el POC. El 56 tiene una mecha de abajo del 69 %, pero cerró
  más abajo de donde abrió.
- **Y su cierre.** Los tres No cierran apenas fuera del valor (0.02, 0.08 y 0.11 ATR bajo el VAL; el motor 11 deja hasta
  0.5 ATR), y el Sí, dentro. Es lo que pediste en la primera revisión para el 538: «debe entrar cuando está en la VA».
- **El 261 es la señal que en la primera revisión fue el 270,** que marcaste Sí. Su vela no cambió.
- **En la fase,** la vela de la señal del motor 11 va hacia el POC en el 55 % de las señales y cierra dentro del valor en
  el 69 %; las dos cosas, en el 40 %.

### Propuesta 7, medida: la vela de la señal ya va hacia el POC

Además de lo del motor 11. Como hoy, una vela que toca el borde sin cumplirlo no lo gasta: la señal pasa a la siguiente
que lo toca y cumple.

| Variante | Señales (de 953) | 56 · 261 · 290 · 358 |
|---|---|---|
| **cierra hacia el POC (verde en un largo, roja en un corto) y dentro del valor** | **853** | 22:45 · 19:45 · 01:45 · igual |
| cierra hacia el POC | 890 | 22:45 · 19:45 · 01:45 · igual |
| cierra dentro del valor (sin los 0.5 ATR de tolerancia) | 919 | 22:45 · 19:45 · 01:45 · igual |
| cierra hacia el POC y en su mitad de ese lado | 884 | 22:45 · 19:45 · 01:45 · igual |
| cierra en su mitad del lado del POC | 920 | igual · 19:45 · 01:45 · igual |
| su mecha del lado del borde, un tercio de su rango o más | 847 | igual · 19:30 · 01:45 · 23:15 |

- **Con las cuatro primeras, tus tres No pasan a la primera vela verde que toca el VAL y cierra dentro,** 1 o 2 velas
  después. El 358 queda.
  - 56, a las 22:45: abrió en 13680.5, bajó a 13670.5 y cerró en 13689.5, 0.21 ATR dentro;
  - 261, a las 19:45: bajó a 48385.5 y cerró en 48721.5, en el 91 % de su rango, 0.04 ATR dentro;
  - 290, a las 01:45: bajó a 38205.5 y cerró en 38264.5, justo en el VAL.
- **No sirven:** la mitad de la vela deja el 56 (su mecha lo pone en la mitad alta), y la mecha mueve el 358, tu Sí.
- **De la primera revisión:** el 55 pasa también a las 22:45 (es el 56), el 270 a las 19:45 (es el 261), el 377 sigue a
  las 22:30 (es el 358) y el 538 sigue sin señal.
- **Recomendada, la primera:** pide las dos cosas de tus notas, «apuntar al POC» (esta) y «entrar cuando está en la VA»
  (la del 538). En tus casos da lo mismo que cada una sola; en la fase, juntas dejan 853 señales, y cada una sola, 890 y
  919.
- **La caja no mejora:** la entrada sube un poco hacia el objetivo y el stop sigue donde estaba (abajo).

### La otra lectura posible: la caja

Si «va para el otro lado» es la caja y no la vela: en los tres No el stop está al doble de distancia que el objetivo
(1:0.47 a 1:0.58), y en el Sí, un poco más cerca (1:1.11). Es lo común en el extremo: en los 553 trades de la galería el
objetivo está más cerca que el stop en el 64 % (la mediana, 1:0.79). No viene del elemento sino del stop de la regla de la
galería: el borde lejano de su zona, que en el extremo va del borde al mínimo de la sesión anterior (al máximo, en un
corto). Se cambiaría en la regla, con otro stop; por ejemplo, detrás de la vela de la señal.

### Si se aplica

- **Un motor 16 del probador** (el 15 es el barrido real de 4 celdas, de la galería 4): quedan fuera solo las corridas que
  usan el extremo del valor con la vela que toca el borde. Con la orden esperando en el borde, no cambia.
- **Las dos condiciones quedan como parámetros**, con su valor de fábrica: la tolerancia del cierre (`vp.edgeClose`) pasa
  de 0.5 ATR a 0, y «hacia el POC» es una casilla nueva, encendida.
- **Una galería solo con los cambios** (como la 3b a la 3e): el extremo, con tus tres casos en su vela nueva, el 358 y
  casos nuevos. Las demás páginas quedan como están, con tus marcas.
- **La guía de perfil y liquidaciones** (rehecha el 01/12) describe el extremo del motor 11: habría que ponerla al día.

## 9. El motor 16 y la galería 5b (02/12)

Elegiste la propuesta 7 con las dos condiciones («Sí, las dos»).

**Lo que hace ahora la app** (`vp_sessions.py`, `rule_tester.py`; cada cifra es un parámetro del probador con ese valor
de fábrica): en el extremo del valor tras tocar el borde, la vela que toca cierra **dentro del valor** (antes bastaba a 0.5
ATR del borde) y **hacia el POC**, verde en un largo y roja en un corto. Lo del motor 11 sigue: sin impulso, y una vela
que toca sin cumplirlo no gasta el borde. En la regla, `edgeClose` 0 y la casilla «y hacia el POC»; con 0.5 y sin la
casilla, es el motor 11. Con la orden esperando en el borde, o con la primera vela que toca, nada cambia.

**Medido:** en BTC 15m, fase 1, 953 → 853 señales, señal por señal lo medido en la sección 8.

**La galería 5b** (solo el extremo, corrido otra vez en la copia aislada y capturado en `G16_VE`):

| Caso | Viene de | La vela de la señal | Cómo terminó |
|---|---|---|---|
| 48 · largo, 01/11/20 22:45 | tu 56 (No) | verde: toca el VAL y cierra en 13,689.5, dentro | +0.25 R |
| 215 · largo, 05/12/21 19:45 | tu 261 (No) | verde: baja a 48,385.5 y vuelve, cierra en 48,721.5 | +0.40 R |
| 240 · largo, 02/02/22 01:45 | tu 290 (No) | verde: cierra en 38,264.5, justo en el VAL | +0.28 R |
| 209 · corto, 29/11/21 19:15 | nuevo | roja: toca el VAH y cierra en 57,838.5, dentro | +0.43 R |

- **La corrida de la galería:** 553 → 461 trades, 60 % de acierto y −0.07 R por trade, sin margen sobre el azar (como
  antes: sirve para ver que la regla hace lo que decidiste, no para saber si gana).
- **Tu Sí, el 358, no cambia:** queda en la página 5 con su marca.
- **La página 5 queda como estaba**, con tus marcas. Las capturas de la 5b van sin el footprint ni los Elementos OF, como
  las de la página 5.
- **La guía** `GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf` quedó al día: la ficha del extremo con su esquema nuevo (la roja
  que toca y no cuenta, y la verde que es la señal) y estos casos, y tus marcas de la segunda revisión en las demás.

## 10. La galería 5b, revisada (02/12)

Revisaste la página 5b: **Sí 4 de 4** (`evidencia/etapa7/galeria_marcas_5c.txt`). Tus tres No en su vela nueva (48, 215 y
240) y el corto nuevo (209) quedaron como los entiendes.

**La galería 5 queda sin pendientes:** lo último de cada elemento está en Sí. El regreso al valor, desde la primera
revisión; el fallo, la aceptación y los dos barridos, con el motor 11; el extremo del valor, con el motor 16. La guía lleva
ya estas marcas.
