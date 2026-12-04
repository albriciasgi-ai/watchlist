---
titulo: VPA y Volumen de Respuesta
subtitulo: El Lector VPA (el Volume Price Analysis de Anna Coulling, con reglas medibles) y el Volumen de Respuesta: qué leen, cómo lo calcula la app, cómo leerlos en el gráfico y lo que se ha medido.
cubre: Guía 6 de 10 · Indicadores: Lector VPA (diez elementos y el medidor) y Volumen de Respuesta.
archivo: GUIA_VPA_INDICADORES.pdf
actualizado: 2026-12-04
---

# La idea: esfuerzo y resultado

El *Volume Price Analysis* (VPA) de Anna Coulling (*A Complete Guide To Volume Price Analysis*, 2013) lee cada vela como una pregunta: **¿el resultado (el rango del precio) va de acuerdo con el esfuerzo (el volumen)?**

- **Esfuerzo con resultado:** mucho volumen y una vela ancha. El movimiento es real.
- **Esfuerzo sin resultado:** mucho volumen y una vela chica. Alguien absorbió el empuje del otro lado: puede anticipar un giro.
- **Resultado sin esfuerzo:** una vela ancha con poco volumen. Nadie la respalda: es sospechosa (la «trampa»).

Coulling dice que el VPA no se automatiza: hay que leerlo. El **Lector VPA** de la app hace lo contrario a propósito: convierte cada lectura en un número, para poder medirlo. Para no forzar sí o no, cada lectura es un **grado** de 0 a 100 %.

> [clave] El lector no dice «compra» ni «vende». Dice cuánta fuerza o debilidad muestran las velas, según su volumen y su rango comparados con lo normal.

# Cómo mide la app

## Lo normal es lo de esa misma hora

El volumen de BTC a las 9:30 de Nueva York no se parece al de las 3:00. Por eso cada vela se compara con **la mediana de su misma hora en los 30 días anteriores**, no con las velas de al lado:

- **Volumen relativo** = volumen de la vela ÷ mediana de esa hora (1.0 = lo normal).
- **Rango relativo** = (máximo − mínimo) ÷ mediana del rango de esa hora.
- Con menos de **5 días** de esa hora todavía no hay lectura: las primeras velas de la historia quedan en blanco.
- En 1d y más, todas las velas son «la misma hora».

Para los elementos (no para el medidor), «alto» tiene que serlo **también** contra las **20** velas anteriores: se toma el menor de los dos grados (motor 7, 24/11/2026).

## Grados en lugar de umbrales

[esquema grados.svg]

| Lectura | 0 % hasta | 100 % desde |
|---|---|---|
| Volumen bajo | 0.95× (sube al bajar) | 0.6× |
| Volumen alto | 1.2× | 1.8× |
| Volumen ultra alto | 2.0× | 3.0× |
| Rango ancho | 1.2× | 1.8× |

Un elemento se dibuja cuando su grado llega a **50 %** («cuenta desde 0.5»). La opacidad del signo dice el grado: más opaco, más seguro.

## El tramo

El tramo es un zigzag de **2 ATR**: cambia de dirección cuando el precio cierra 2 ATR (de Wilder, 14) en contra del extremo. Le dice al lector si está en una subida o en una bajada, y cuánto lleva (su **madurez**: de 2 a 6 ATR). Un martillo arriba de una subida madura no se lee igual que abajo de una bajada.

# El medidor

[esquema medidor.svg]

Cada vela aporta un valor, positivo (fuerza) o negativo (debilidad), y el medidor es la suma con memoria: `medidor = medidor anterior × 0.75 + aporte`. Lo que pasó hace 4 velas pesa un tercio.

| Lectura | Peso | Hacia dónde |
|---|---|---|
| Esfuerzo sin resultado | 1.0 | en contra de la vela |
| Trampa (rango ancho con poco volumen) | 0.8 | en contra de la vela |
| Esfuerzo con resultado | 0.5 | a favor de la vela |
| Estrella o martillo | 1.0 × peso por volumen | martillo suma, estrella resta |
| Colgado arriba / martillo invertido abajo | 0.5 × madurez | resta / suma |
| Doji con volumen | 0.6 × madurez | en contra del tramo |
| Volumen que se apaga mientras avanza | 0.8 | en contra del tramo |

- El panel «Lector VPA · fuerza y debilidad» dibuja el medidor con líneas punteadas en **±1** (el umbral).
- **Ninguna vela decide sola**, como pide el libro: hacen falta varias en el mismo sentido para pasar ±1.

# Los diez elementos

Los signos sobre las velas. Verde: fuerza (a favor de subir); rojo: debilidad. Los de fábrica están marcados.

| Signo | Elemento | De fábrica | La regla exacta |
|---|---|---|---|
| ◆ | Esfuerzo sin resultado | sí | Volumen alto y rango menor que 0.35-0.7 veces el volumen. No cuenta si la vela anterior fue ancha (esa tuvo resultado). |
| V | Esfuerzo con resultado | no | Rango ancho, volumen alto y rango de al menos 0.6-0.9 veces el volumen. Sale en 1 de cada 12 velas. |
| ▲ | Ruptura con volumen | sí | Cierra más de 0.1 ATR fuera del rango de las **20** velas anteriores (si ese rango mide 6 ATR o menos), con volumen alto. |
| ✕ | Ruptura sin volumen | sí | La misma ruptura con volumen bajo: se marca **en contra** (sospecha de falsa). |
| ↺ | Retroceso sin volumen | sí | Hasta **8** velas después de una ruptura: el precio vuelve a 0.5 ATR del nivel, con volumen promedio bajo y al menos una vela en contra, y cierra otra vez del lado de la ruptura. |
| T | Prueba de poco volumen | no | Mecha larga, cuerpo chico y volumen bajo, dentro de una caja de consolidación y tras un frenado o un clímax de su lado. |
| S | Volumen de frenado o de techo | sí | En un tramo de 2 ATR o más: 2 de las **3** últimas velas con volumen alto, mecha de media vela y cierre del lado contrario. Uno por tramo. |
| C | Clímax de volumen | sí | 2 o más velas con volumen **ultra alto** y mecha a favor del tramo en las **6** últimas, con sus extremos a menos de 1 ATR. Uno por tramo. |
| E | Medidor cruza el umbral | no | El medidor pasa de un lado a otro de ±1. |
| G | El medidor gira | no | El medidor cruza el cero después de haber pasado el umbral del otro lado. |

> [nota] El backtesting global usa estos mismos elementos con los códigos QA (esfuerzo sin resultado), QV, QB (ruptura con volumen), QF, QR, QT, QS, QC, QE y QG. `backend/vpa.py` da los mismos números que el gráfico, al bit.

# El panel en el gráfico

[captura vista.png recorte=200,40,1166,728 pie=«BTCUSDT 4h, simulación iniciada el 06/02/2025: el lector solo, con el resto de los indicadores apagados.»]

[marcas]
1. **✕ Ruptura sin volumen:** la vela sale por arriba del rango con poco volumen; el signo, en contra.
2. **▲ Ruptura con volumen:** verde, a favor de la ruptura alcista.
3. **C Clímax:** debajo de la vela, porque es de fuerza: cerró una bajada.
4. **S Frenado:** al final de la bajada del 2 de febrero (caso 1).
5. **La leyenda del panel:** «medidor −0.07 (debilidad) · tramo bajista», el valor y el tramo de la última vela.
6. **El medidor:** una barra por vela, verde arriba de cero y roja abajo; más intensa cuando pasa ±1 (las líneas punteadas).

- **Sobre las velas:** los signos de los elementos, verdes o rojos, más opacos cuanto más grado.
- **Ancho de vela por volumen** (opción, apagada): el cuerpo de cada vela se ensancha con su volumen relativo (0.7 × raíz del volumen relativo, entre 0.25 y 1 del lugar). Las velas con poco volumen se ven finas.

# Cómo leerlo: casos reales

Cinco casos de BTCUSDT en 4h. Los eligió `herramientas/casos_vpa.py`, que corre el mismo lector del backend sobre toda la historia desde 2025 y toma el elemento de más grado de cada tipo. La simulación empieza 4 días después, así que el elemento queda cerca del borde derecho.

## Caso 1 · Volumen de frenado

[captura vista.png recorte=700,40,666,728 ancho=70% pie=«2 de febrero de 2025: frenado alcista (S) con grado 99 %.»]

- **Qué mirar:** al final de una bajada de varios ATR, velas con volumen alto, mecha inferior larga y cierre en la mitad de arriba: alguien compra todo lo que se vende.
- **Lectura del libro:** el «stopping volume», el primer aviso de que la bajada se agota. El libro pide esperar la confirmación.

## Caso 2 · Esfuerzo sin resultado

[captura caso-esfuerzo.png recorte=800,40,566,728 ancho=72% pie=«14 de agosto de 2026, 03:00: esfuerzo sin resultado (◆) con grado 75 %, el más alto desde 2025.»]

- **Qué mirar:** el rombo sobre una vela de cuerpo chico con volumen alto para su hora.
- **Lectura:** el empuje no movió el precio. Es raro: con las reglas del motor 7 salen 15 en cinco años de 4h.

## Caso 3 · Ruptura y retroceso sin volumen

[captura caso-ruptura.png recorte=800,40,566,728 ancho=72% pie=«29 de marzo de 2025: retroceso sin volumen (↺) tras una ruptura bajista con volumen (▲).»]

- **Qué mirar:** la ruptura del rango de 20 velas con volumen, y la vuelta al nivel roto con velas de poco volumen que cierran otra vez del lado de la ruptura.
- **Lectura:** el nivel roto ahora resiste y nadie empuja en contra: es la entrada del libro después de una ruptura.

## Caso 4 · Clímax de volumen

[captura caso-climax.png recorte=800,40,566,728 ancho=72% pie=«10 de julio de 2025, 23:00: clímax de techo (C) en una subida.»]

- **Qué mirar:** dos o más velas con volumen ultra alto y mecha superior en la zona alta, con los máximos a menos de 1 ATR.
- **Lectura:** compran los últimos y venden los que llegaron antes. Coulling lo llama el clímax de compra.

## Caso 5 · Ruptura sin volumen

[captura caso-falsa.png recorte=800,40,566,728 ancho=72% pie=«26 de octubre de 2025, 07:00: ruptura sin volumen (✕), marcada en contra de la ruptura.»]

- **Qué mirar:** la vela que sale del rango con volumen bajo para su hora. El signo va del lado contrario al de la ruptura.
- **Lectura:** sin esfuerzo, la ruptura es sospechosa. Medido: no le gana al azar como señal (capítulo 9).

# Volumen de Respuesta

Un concepto propio, no del libro. Compara el volumen de las **velas principales de la tendencia** con el de las velas de la **respuesta** (la retracción). Mientras la tendencia domina, el movimiento tiene combustible; cuando la respuesta la iguala, avisa de menos continuidad.

[captura respuesta.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, simulación iniciada el 05/03/2026: el panel del Volumen de Respuesta, las flechas de agresión y los rombos de equilibrio.»]

## Cómo lo calcula

1. El tramo es el mismo zigzag de **2 ATR**. Dentro de él toma una ventana de las **10** últimas velas.
2. En esa ventana elige las **5 velas principales** de cada lado: las de más volumen a favor del tramo (tendencia) y en contra (respuesta). Cada volumen se compara primero con lo normal de **su hora** en los 30 días anteriores.
3. El **equilibrio** es el volumen promedio de la tendencia ÷ el de la respuesta. El panel lo dibuja: arriba de cero pesan más las velas de compra, abajo las de venta.
4. La tendencia **domina** desde **2** veces la respuesta. El **rombo** aparece cuando el equilibrio baja a **1** (la respuesta igualó a la tendencia), solo en una vela de respuesta que sube el promedio de la respuesta.
5. **Flechas** sobre el precio: velas de agresión con **2** veces o más el volumen normal de esa hora.

> [medido] En BTC, 2025-2026, con los valores de fábrica: tras el rombo, el precio hizo un nuevo extremo del tramo 6 puntos menos en 15m (29 % contra 35 %) y 11 menos en 1h (21 % contra 32 %). En ETH y SOL se repite en 1h, débil en 15m. En 4h no hay muestra suficiente. **Avisa de menos continuidad, no dice hacia dónde va el precio.**

# Los ajustes

## Lector VPA (el engranaje junto a su nombre, en la lista de Indicadores)

[captura ajustes.png recorte=281,48,804,904 ancho=72% pie=«El modal del Lector VPA: «Qué es», «Lo normal y el tramo» y el comienzo de «Grados». Sigue hacia abajo con el medidor, los elementos y el dibujo.»]

| Grupo | Ajuste | De fábrica | Límites |
|---|---|---|---|
| Lo normal | Días que se comparan | 30 | 5 a 120 |
| | Días mínimos | 5 | 2 a 30 |
| | Velas anteriores (elementos) | 20 | 0 a 200 (0 = solo su hora) |
| Tramo | Giro del tramo | 2 ATR | 0.5 a 10 |
| Grados | Volumen bajo / alto / ultra / rango ancho | 0.6-0.95 / 1.2-1.8 / 2-3 / 1.2-1.8 | |
| | Un elemento cuenta desde | 0.5 | 0.1 a 1 |
| Medidor | Memoria | 0.75 | 0 a 0.98 |
| | Umbral | 1 | 0.2 a 5 |
| Elementos | Ruptura: velas / alto máximo | 20 / 6 ATR | 5-200 / 1-50 |
| | Retroceso / prueba / frenado / clímax | 8 / 20 / 3 / 6 velas | |
| Dibujo | Medidor, signos, ancho por volumen, una casilla por elemento | ver capítulo 4 | |

- Se guardan **por moneda** en el navegador (`vpa_settings_<moneda>`) y valen para todos los marcos.
- **Aplicar y cerrar** los aplica; **Restablecer** solo llena el modal con los de fábrica.

## Volumen de Respuesta

| Ajuste | De fábrica | Límites |
|---|---|---|
| Giro del tramo | 2 ATR | 1 a 6 |
| Ventana | 10 velas | 5 a 60 |
| Velas principales por lado | 5 | 1 a 10 |
| Comparar con el volumen normal de su hora | sí | |
| La tendencia domina desde | 2 veces | |
| Señal de equilibrio (rombo) | 1 vez | siempre menor que el dominio |
| Flechas de agresión desde | 2 veces lo normal | |

Se guardan en `response_balance_settings_<moneda>`.

# Lo medido

| Qué | Cómo | Resultado |
|---|---|---|
| Absorción (esfuerzo sin resultado) contra el delta real | Fase 1 (21/11) | La lectura de Coulling **coincide** con el delta: donde dice absorción, el delta va en contra de la vela. |
| ¿La absorción anticipa el giro? | Fase 1, 4h | **No.** Seguir el color de la vela rinde más. |
| Ruptura con volumen (QB), 4h, 1.5 ATR, 3R | Fases 1 a 3, 50 monedas | Fase 1 +0.12 R sobre el azar (borde del margen). **Fase 2: pasa** (+0.21 R; +0.22 y +0.18 sobre los controles). **Fase 3: pasa en las 43 nuevas** (+0.09 R) y cae en las 7 de siempre (−0.02). |
| QB con el costo del libro grabado | 22/11 | A 10,000 USD cuesta 0 a 0.04 R por trade: la fase 3 baja de +0.134 a +0.120 R. |
| Prueba de poco volumen (QT) y cruce del medidor (QE) | Fase 1 | **Pierden.** Por eso vienen apagados. |
| El medidor como filtro | Fase 1 | No ayuda. |
| Causa y efecto (el largo de la congestión anticipa el recorrido) | Fase 3 del estudio | **No se sostiene** (correlación de 0.08 o menos). |
| Salida VPA (`exit.vpa`) | Fase 4 | Con todas las lecturas sale muy pronto; ninguna supera al trailing de 4 ATR. |
| El ripple (marco mayor a favor) | 22/11 | Va **al revés del libro**: con el marco mayor fuerte a favor, QB pierde. |

> [medido] Lo único con ventaja medida es la **ruptura con volumen en 4h**, y su ventaja se achica en los datos más nuevos. Todo lo demás es ayuda de lectura. Volumen dice tamaño, no dirección.

# Dónde más se usa

- **Backtesting global:** los elementos QA a QG como gatillo, el filtro `vpaf` (el medidor a favor, con banda ±0.3; `vpaf.tf` para leerlo en otro marco) y la salida `exit.vpa`.
- **La cocina:** los diez elementos como bloques (familia «Lector VPA», con su grado mínimo) y el bloque «Medidor VPA de un lado» (de fábrica, 0.3 a favor); usa los ajustes del modal de la sesión.
- **El Observador:** guarda la lectura del VPA de cada orden (`reading['vpa']`) para «Tú contra el lector».
- **El Gimnasio Trading:** la etapa «Leer el VPA» (v1-v5).
- **La suite:** el mismo gráfico de App 1 con velas en vivo; los dos indicadores se ven igual.

# Trampas, errores comunes y ficha

## Trampas

> [trampa] **Las primeras velas no se leen:** necesitan 5 días de esa misma hora. Con una moneda nueva o una fecha al inicio de la historia, el lector queda en blanco al principio.

> [trampa] **Lo normal cambia con el mercado:** en una semana de volumen alto, la vela que ayer era «ultra alta» hoy es normal. El grado se compara con los últimos 30 días, no con un número fijo.

> [trampa] **Frenado y clímax son uno por tramo.** Si el tramo sigue después de un frenado, no aparece otro aunque las velas se repitan.

> [trampa] **La ruptura sin volumen se dibuja en contra:** el ✕ rojo arriba de una ruptura alcista no es una ruptura bajista, es la sospecha de que la alcista es falsa.

## Errores comunes

- **«Cambié un ajuste y no se ve»:** falta **Aplicar y cerrar**.
- **«El VPA de 4h no coincide con el de 1h»:** cada marco compara con su hora y tiene su propio tramo.
- **«El rombo no dice hacia dónde ir»:** no lo hace: solo avisa de menos continuidad.

## Ficha

| | Lector VPA | Volumen de Respuesta |
|---|---|---|
| Qué lee | Esfuerzo (volumen) contra resultado (rango) | Volumen de la tendencia contra el de la retracción |
| Lo normal | Mediana de su hora, 30 días | Su hora, 30 días |
| Salida | Diez elementos y un medidor (memoria 0.75, umbral ±1) | Panel de equilibrio, flechas y rombo |
| De fábrica | ◆ ▲ ✕ ↺ S C y el medidor | Ventana 10, 5 velas, dominio 2, rombo en 1 |
| Lo medido | Solo QB en 4h con ventaja, que se achica en lo nuevo | El rombo: menos continuidad en 15m y 1h |
| Atención | Sin lectura las primeras velas; frenado y clímax uno por tramo | No da dirección |
