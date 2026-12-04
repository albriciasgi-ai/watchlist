---
titulo: Estructura SMC
subtitulo: Smart Money Concepts con reglas propias: pivotes, BOS y CHoCH, order blocks y breakers, iguales y barridos, rango premium y discount. Qué calcula la app, cuándo se sabe cada pieza, cómo leerla y lo que se ha medido.
cubre: Guía 5 de 10 · Indicador: Estructura SMC (interna y mayor, order blocks, breakers, EQH y EQL, rango y niveles anteriores).
archivo: GUIA_ESTRUCTURA_SMC.pdf
actualizado: 2026-12-04
---

# Qué es

*Smart Money Concepts* (SMC) es una forma de leer el gráfico por su **estructura**: dónde quedaron los máximos y mínimos de cada tramo, cuándo el precio los rompe y qué zonas dejó atrás la ruptura. La idea de fondo es que los grandes participantes dejan huella en esas zonas.

La **Estructura SMC** de la app toma las ideas del indicador *Smart Money Concepts* de LuxAlgo, pero **con reglas propias**: su código tiene licencia no comercial (CC BY-NC-SA) y no se copió. Al reescribirlo se corrigieron fallas del original:

- LuxAlgo dibuja en la vela del máximo lo que solo supo 50 velas después; aquí, lo que se supo después va **punteado** hasta la vela en que se supo.
- En vivo, LuxAlgo no espera el cierre de la vela; aquí todo sale de **velas cerradas**.
- LuxAlgo borra los order blocks mitigados; aquí siguen a la vista, tenues, y pueden pasar a **breaker**.

> [clave] La estructura no predice: ordena. Dice dónde está la tendencia, qué niveles la definen y qué zonas quedaron. Lo medido en el backtesting global (capítulo 8) no encontró ventaja en ninguna de sus piezas como señal.

# La estructura: pivotes, BOS y CHoCH

[esquema estructura.svg]

## Pivotes de tramo

- Una vela es el **pivote** (el extremo de su tramo) cuando las **N velas siguientes** no la pasan. Ahí el tramo cambia de sentido; los máximos y mínimos se alternan.
- Hay dos estructuras a la vez:
  - **Interna:** pivotes de **5** velas. Muestra los movimientos cortos.
  - **Mayor (swing):** pivotes de **50** velas, como LuxAlgo. Muestra la tendencia de fondo.
- **Etiquetas** (solo en la mayor): HH (máximo más alto), HL (mínimo más alto), LH (máximo más bajo) y LL (mínimo más bajo).

## Se sabe después

[esquema pivote.svg]

> [trampa] Un pivote de 50 velas se supo **50 velas después** de su vela: en 4h son 8 días, en 1h dos días. El gráfico lo dibuja en su vela, pero **punteado** desde ahí hasta la vela en que se supo. En la simulación y en el backtesting global no existe antes.

## Rupturas

- **BOS** (*break of structure*): un **cierre** más allá del último pivote sin romper, **a favor** de la tendencia que había (o si no había ninguna).
- **CHoCH** (*change of character*): el mismo cierre, **en contra** de la tendencia: la da vuelta.
- Se sabe al cerrar la vela de la ruptura. Cada pivote se rompe una sola vez.
- La interna no repite una ruptura del mismo pivote que ya marcó la mayor.

# Order blocks y breakers

- **El order block** nace con cada ruptura. De fábrica es **la vela del extremo** entre el pivote roto y la ruptura (en una ruptura alcista, la del mínimo más bajo), **entera** (con sus mechas). Opciones: «la última vela contraria antes del extremo» y «solo el cuerpo».
- **Hasta 5 activos** de la estructura interna y 5 de la mayor.
- **Su vida:**
  - **tocado:** el precio vuelve a su borde;
  - **a la mitad:** llega a su línea del medio (encendida de fábrica);
  - **roto:** un **cierre** más allá de su borde lejano (opción: una mecha).
- **Breaker:** un OB roto queda tenue y pasa a ser zona **del lado contrario**, hasta que un cierre lo atraviesa de vuelta.
- **POC y delta reales:** si la moneda tiene almacén de trades, el OB muestra el POC y el delta de su vela («POC · Δ»).

> [nota] La regla del OB y del breaker se afinó en el protocolo de pruebas (motores 10 a 14, galerías 3, 3b y 3c, revisadas por ti). La guía de elementos `GUIA_ELEMENTOS_WILLIAMS_SMC.pdf` muestra esos casos uno por uno; esta guía explica el indicador del gráfico.

# Iguales, barridos y rango

## Iguales (EQH y EQL)

- Dos pivotes de **3** velas seguidos del mismo lado, a menos de **0.1 ATR de 200 velas** entre sí. Se saben con el segundo.
- La idea SMC: debajo de dos mínimos iguales (o encima de dos máximos) se juntan los stops: es **liquidez**.
- **Barrido:** la primera vela que pasa el nivel. **Con regreso** si esa vela cierra de vuelta del lado de adentro.
- **Lo liquidado:** si la fecha está en las fuentes de liquidaciones, el barrido dice cuánto se liquidó a 0.15 % del nivel.

## Rango premium y discount (apagado de fábrica)

- Del último máximo mayor al último mínimo mayor, cada uno estirado por los precios que lo pasan después.
- Arriba de la mitad es **premium** (caro para comprar); abajo, **discount**. Estilo «mitad» o «franjas» de 5 % en los extremos.

## Máximo y mínimo fuertes o débiles (encendido)

Con la tendencia alcista, el mínimo es **fuerte** (el que la sostiene) y el máximo **débil** (el que se espera romper): «Mín. fuerte», «Máx. débil». Con la bajista, al revés.

## Niveles anteriores (apagados)

Máximo y mínimo del día (PDH, PDL), la semana desde el lunes (PWH, PWL) y el mes (PMH, PML) anteriores, en **UTC** y ya cerrados.

# El indicador en el gráfico

[captura vista.png recorte=200,40,1166,728 pie=«BTCUSDT 4h, simulación iniciada el 29/08/2025: la estructura con los ajustes de fábrica y el resto de los indicadores apagados.»]

- **Líneas punteadas con su etiqueta:** cada ruptura, desde el pivote hasta la vela que lo rompió, con «BOS» o «CHoCH»; la mayor más marcada que la interna.
- **Cajas verdes o rojas:** los order blocks; tenues los rotos; con su línea del medio.
- **EQH / EQL:** la línea de los iguales y su barrido.
- **«Máx. débil» / «Mín. fuerte»:** a la derecha, los extremos del rango mayor.
- **«POC · Δ»** en el borde derecho de cada OB: el POC y el delta reales de su vela (BTC tiene almacén de trades).
- **«EQH · 112.6M liq.»:** los iguales con lo liquidado cerca del nivel, y «barrido» donde los pasaron.

> [cuidado] Con todo encendido, el gráfico se llena: en este ejemplo hay más de veinte cajas. Para leer, apaga la estructura interna (o sus OB) y deja la mayor.

# Cómo leerlo: casos reales

Casos de BTCUSDT en 4h elegidos con `herramientas/casos_smc.py`, que corre `backend/smc.py` (el mismo cálculo del gráfico, al bit) sobre la historia desde 2025.

## Caso 1 · CHoCH alcista

[captura caso-choch.png recorte=800,40,566,728 ancho=72% pie=«6 de enero de 2025: un cierre sobre 99,950 rompe el último máximo mayor y da vuelta la tendencia bajista (CHoCH).»]

- **Qué mirar:** la línea punteada del máximo roto y la etiqueta CHoCH en la vela que cerró arriba.
- **Lectura:** el mercado dejó de hacer máximos más bajos. El OB que nace con la ruptura es la zona donde, según SMC, el precio debería sostenerse si vuelve.

## Caso 2 · Un order block tocado

[captura caso-ob.png recorte=800,40,566,728 ancho=72% pie=«2 de febrero de 2025: el precio vuelve al OB alcista de 89,100 a 93,050, nacido de la ruptura de enero.»]

- **Qué mirar:** la caja verde y la vela que llega a su borde. Con el almacén de trades, su POC y su delta.
- **Lectura:** es la entrada clásica de SMC: comprar en el OB a favor de la estructura. Medido: no se distingue del azar.

## Caso 3 · CHoCH bajista y breaker

[captura vista.png recorte=800,40,566,728 ancho=72% pie=«25 de agosto de 2025: un cierre bajo 111,870 da vuelta la tendencia (CHoCH) y rompe el OB alcista, que pasa a breaker bajista.»]

- **Qué mirar:** la caja del OB alcista se vuelve tenue y su zona pasa a resistencia (breaker).
- **Lectura:** quien compró en ese OB quedó atrapado; si el precio vuelve a la zona desde abajo, SMC espera que esos compradores vendan para salir.

## Caso 4 · Iguales barridos

[captura caso-iguales.png recorte=800,40,566,728 ancho=72% pie=«Febrero de 2025: EQH con 37.1M liquidados cerca y su barrido con regreso (↩); EQL con 44.3M, también barrido. Las ✕ marcan la vela del barrido.»]

- **Qué mirar:** la línea EQH o EQL entre los dos pivotes y la vela que la pasa y cierra de vuelta.
- **Lectura:** el barrido con regreso es la «toma de liquidez» de SMC: se llevan los stops y el precio vuelve.

# Los ajustes

[captura ajustes.png recorte=281,48,804,904 ancho=72% pie=«El modal de Estructura SMC (se desplaza hacia abajo).»]

| Grupo | Ajuste | De fábrica |
|---|---|---|
| Estructura interna | Mostrar, velas del pivote, BOS, CHoCH | sí, **5**, sí, sí |
| Estructura mayor | Mostrar, velas del pivote, BOS, CHoCH, etiquetas HH/HL/LH/LL | sí, **50**, sí, sí, sí |
| Order blocks | De la interna / de la mayor, cuántos activos | sí / sí, **5** y **5** |
| | Qué vela | la del extremo (o la última contraria) |
| | Qué área | la vela entera (o el cuerpo) |
| | Qué los rompe | un cierre (o una mecha) |
| | Rotos a la vista, breakers, línea del medio, POC y delta reales | sí, sí, sí, sí |
| Iguales | Mostrar, velas del pivote, distancia máxima | sí, **3**, **0.1** ATR de 200 velas |
| | Barridos, lo liquidado cerca del nivel | sí, sí |
| Rango | Premium y discount | **no** (estilo mitad) |
| | Máximo y mínimo fuertes o débiles | sí |
| Niveles anteriores | Día, semana, mes (UTC) | no, no, no |
| Dibujo | Punteado hasta que se supo, colores, opacidad de los OB | sí, verde #089981 y rojo #F23645, 0.14 |

- Se guardan por moneda (`smc_settings_<moneda>`) y valen para todos los marcos. **Aplicar y cerrar** los aplica.
- **Para ver la estructura mayor antes,** baja sus velas del pivote (por ejemplo a 20): sale antes, pero con más ruido.

# Lo medido

| Qué | Dónde | Resultado |
|---|---|---|
| 12 reglas con rupturas (BS), order blocks (OB), breakers (BK) e iguales (EQ), y con los sabios de Williams | Backtesting global, fase 1, 4h, siete monedas (20/11) | **Ninguna** le ganó a los dos controles al azar con margen. |
| Los OB, el breaker y los iguales | Ídem | No se distinguen del azar. |
| Las reglas afinadas (motores 10 a 14) | Protocolo de pruebas, galerías 3 a 3d | Mejoraron **qué** se marca (tus revisiones, todas «Sí»), no el resultado. |

> [medido] La estructura ordena la lectura, pero ninguna de sus piezas tuvo ventaja medible como señal. Úsala para saber en qué tendencia y en qué zona estás, no para decidir la entrada sola.

En BTC 4h, desde octubre de 2021, el lector encuentra **48** rupturas de la estructura mayor, **52** toques de OB, **41** de breakers y **32** barridos de iguales (`datos/casos_smc.json`, con las reglas del probador): piezas grandes y poco frecuentes.

# Dónde más se usa

- **Backtesting global:** los elementos BS (ruptura), OB, BK (breaker) y EQ (iguales), con su entrada stop y su salida por velas, y el filtro `smcf`; también sus genes en la búsqueda.
- **La cocina:** los mismos elementos como bloques, con los ajustes del modal.
- **La suite:** el mismo gráfico; `wise_smc_watch.py` anota en vivo las piezas (sin enviar órdenes), los OB de 1h entran en la defensa de zona y el journal guarda sus medidas.

# Trampas, errores comunes y ficha

> [trampa] **La mayor llega tarde:** con 50 velas, el pivote se sabe 50 velas después. Lo punteado no estaba disponible en su momento.

> [trampa] **Un OB «aguantó» en el gráfico no es un OB que se podía operar:** a veces el OB se supo después de que el precio ya lo había tocado.

> [trampa] **Premium y discount dependen del último pivote mayor:** cambian cuando se confirma uno nuevo, 50 velas tarde.

## Errores comunes

- **«No veo la estructura mayor»:** con pocas velas a la vista puede no haber ningún pivote confirmado. Aleja el gráfico o baja sus velas del pivote.
- **«El OB no dice POC · Δ»:** la moneda no tiene almacén de trades.
- **«Los iguales no dicen lo liquidado»:** la fecha está fuera de las fuentes de liquidaciones.
- **«Cambié un ajuste y no se ve»:** falta **Aplicar y cerrar**.

## Ficha

| | |
|---|---|
| Pivote | El extremo que las N velas siguientes no pasan: 5 (interna) y 50 (mayor) |
| BOS / CHoCH | Cierre más allá del último pivote: a favor / en contra de la tendencia |
| Order block | La vela del extremo entre el pivote roto y la ruptura, entera; 5 activos por estructura |
| Breaker | OB roto por un cierre, del lado contrario |
| Iguales | Dos pivotes de 3 velas a 0.1 ATR o menos; barrido con o sin regreso |
| Atención | Lo punteado se supo después; la mayor llega 50 velas tarde |
| Lo medido | Ninguna pieza con ventaja sobre el azar |
