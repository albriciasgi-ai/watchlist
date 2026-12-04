---
titulo: Bill Williams
subtitulo: Los ocho indicadores de Trading Chaos: Alligator, Fractales, Tres sabios, Zonas, AO, AC, Gator y MFI. Cómo los calcula la app con reglas propias, cuándo se sabe cada uno, cómo leerlos y lo que se ha medido.
cubre: Guía 4 de 10 · Indicadores: Alligator, Fractales, Tres sabios, Zonas de Williams, AO, AC, Gator y MFI.
archivo: GUIA_WILLIAMS.pdf
actualizado: 2026-12-04
---

# La idea de Williams

Bill Williams (*Trading Chaos*, 2.ª edición) describe el mercado como un sistema que pasa largos ratos **dormido** (lateral) y despierta en tendencias. Sus indicadores buscan tres cosas:

- **¿Hay tendencia?** El Alligator y el Gator.
- **¿Cambia el impulso?** El AO, el AC y las Zonas.
- **¿Dónde entrar?** Los Fractales y los Tres sabios.

La app los calcula con **reglas propias** escritas a partir del libro (no se copió ningún código). Todos salen de **velas cerradas**, y vienen apagados. `williams.js` (página) y `backend/williams.py` (backtesting global) dan lo mismo, al bit.

> [clave] Los ocho leen un solo cálculo de la ventana a la vista (`WilliamsHub`): encender varios no cuesta más.

# Alligator, Fractales y Tres sabios

[captura alligator.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, 5 de marzo de 2026: el Alligator con su tira de estado, los fractales y los tres sabios.»]

## Alligator

- **Tres medias suavizadas** (SMMA) del **precio medio** `(máximo + mínimo) ÷ 2`, **desplazadas** hacia adelante:
  - **mandíbula** (azul): 13 velas, desplazada 8;
  - **dientes** (rojo): 8 velas, desplazada 5;
  - **labios** (verde): 5 velas, desplazada 3.
- **La tira de estado:** verde «despierto al alza», roja «despierto a la baja», gris **dormido** (menos de **0.5 ATR** de abertura entre las líneas).
- Con el desplazamiento, las líneas se dibujan también **adelante** de la última vela: es la proyección, calculada con lo ya conocido.

## Fractales

- Un **máximo** con **dos máximos menores a cada lado** (un mínimo, al revés). Hasta 20 velas a la derecha con máximos **iguales** se aceptan.
- Se sabe al cerrar **la segunda vela menor de su derecha**: antes no aparece.
- En **gris** los que se supieron **dentro de la boca** del Alligator (entre sus líneas): el libro no los usa.

## Tres sabios

| Sabio | La regla (alcista; la bajista, al revés) | Entrada y stop |
|---|---|---|
| **1. Barra divergente** | Mínimo más bajo que la vela anterior y **cierre en la mitad de arriba**; entera **bajo las tres líneas**, a **1.3 ATR** o más de la más cercana, con la mecha del lado del giro; **angulación** de 20° o más contra los labios; **AO rojo**; la boca abierta hacia la bajada de la que viene, tras **20 velas** o más de tendencia. Es un swing: se sabe **2 velas después** o más. | Entrada stop en su máximo; stop en su mínimo. |
| **2. AO de tres barras** | La **tercera barra** seguida de un color del AO después de una del otro, con el AO **bajo el cero** (en un largo), y solo con un 1.er sabio del mismo lado que todavía vale. | Entrada stop pasando la vela. |
| **3. Ruptura de fractal** | Una vela **cierra** más allá del último fractal de su lado, del lado correcto de los dientes, y solo después del 1.º y el 2.º. | Entrada stop en el fractal. |

- Las entradas del 1.º y el 2.º **esperan** unas velas: se cancelan si antes se toca su stop, y una señal nueva del mismo sabio y lado reemplaza a la anterior.
- Las reglas son las de los **motores 10 a 14** (28 a 30/11), decididas por ti en la galería 3.
- El sabio **breakout (B)** existe pero viene apagado.
- Cada sabio se dibuja numerado, con su **entrada** y su **stop**.

# Los osciladores: AO, AC, Gator y MFI

[captura osciladores.png recorte=200,40,1166,728 pie=«Los cuatro paneles: AO, AC, Gator y MFI.»]

| Panel | Cálculo | Lectura |
|---|---|---|
| **AO** (Awesome Oscillator) | Media simple de **5** menos media de **34** del precio medio | Verde si sube contra la vela anterior, rojo si baja. Sobre cero: impulso alcista. |
| **AC** (Accelerator) | El AO menos su media de **5** | Cambia antes que el AO: la aceleración del impulso. |
| **Gator** | Arriba, la distancia entre mandíbula y dientes; abajo, entre dientes y labios | Verde si crece, roja si se achica: el Alligator comiendo o durmiendo. |
| **MFI** (Market Facilitation Index) | (máximo − mínimo) ÷ volumen, contra la vela anterior | **Verde** (MFI y volumen suben), **Fade** (los dos bajan), **Fake** (MFI sube y volumen baja), **Squat** (MFI baja y volumen sube). |

- El **Squat** también se marca sobre el precio: mucho volumen sin avance, como el «esfuerzo sin resultado» del VPA.
- La vela en formación no lleva MFI: «su volumen sigue creciendo».

# Zonas de Williams

[captura zonas.png recorte=200,40,1166,728 pie=«Las Zonas de Williams encendidas: el color de cada vela pasa a ser el de su zona (verde, roja o gris), no el de su apertura y cierre.»]

- **Verde:** el AO **y** el AC suben. **Roja:** los dos bajan. **Gris:** lo demás.
- Repinta las velas. Con los footprints a la vista, usa una **tira** en lugar de colorear.
- El libro: no comprar en zona roja ni vender en zona verde.

# Los ajustes

[captura ajustes-alligator.png recorte=281,48,804,904 ancho=72% pie=«El modal «Alligator - BTCUSDT».»]

| Indicador | De fábrica |
|---|---|
| Alligator | 13/8, 8/5 y 5/3; dormido con menos de 0.5 ATR de abertura |
| Fractales | Hasta 20 velas con máximos iguales |
| Tres sabios | Los tres encendidos; el sabio B apagado |
| Zonas | Colorear las velas (tira con footprints) |
| AO / AC | 5 y 34 / 5 |
| Gator | Usa las líneas del Alligator |
| MFI | El Squat también sobre el precio |

- Cada uno tiene su modal («Alligator - BTCUSDT», «AO - BTCUSDT»…) con **Restablecer** y **Aplicar y cerrar**. El del AC muestra el AO que usa; el del Gator, las líneas del Alligator.
- Se guardan en `williams_settings_<moneda>`, un objeto por indicador.

# Lo medido

| Qué | Dónde | Resultado |
|---|---|---|
| 12 reglas con sabios, order blocks, breakers, rupturas e iguales | Backtesting global, fase 1, 4h, siete monedas (20/11) | **Ninguna** le ganó a los dos controles al azar con margen. |
| Ruptura de fractal del libro | Ídem | +0.08 R, sobre el azar pero **bajo seguir el tramo**: su ventaja era la tendencia. |
| Barra divergente con 2R | Ídem | Pierde más que el azar. |
| Filtro del Alligator | Ídem | Parecía sumar con el azar sin filtrar; con el azar filtrado igual (`_side_ok`), no. |
| Sabios afinados (motores 10 a 14) | Galería 3, revisada por ti | Mejoraron **qué** se marca (todos «Sí»), no el resultado. |

> [medido] Los indicadores de Williams describen tendencia e impulso; como reglas de entrada no le ganaron al azar. La guía de elementos `GUIA_ELEMENTOS_WILLIAMS_SMC.pdf` muestra los sabios caso por caso.

# Dónde más se usa, errores comunes y ficha

- **Backtesting global:** los elementos WD (barra divergente), WA (AO de tres barras) y WF (ruptura de fractal), con entrada stop, y el filtro `bwf`.
- **La cocina:** los mismos elementos como bloques; el AO también como serie («gira», «cruza el cero»).
- **La suite:** el mismo gráfico; `wise_smc_watch.py` anota en vivo los sabios (sin enviar órdenes).

## Errores comunes

- **«El fractal no sale en el último máximo»:** le faltan sus dos velas de la derecha.
- **«La barra divergente apareció tarde»:** se sabe 2 velas después o más.
- **«La vela en formación no tiene MFI»:** su volumen todavía crece.

## Ficha

| | |
|---|---|
| Alligator | SMMA 13/8, 8/5, 5/3 del precio medio; dormido < 0.5 ATR |
| Fractales | 2 menores a cada lado; gris dentro de la boca |
| Sabios | 1 barra divergente, 2 AO de tres barras, 3 ruptura de fractal |
| AO / AC | SMA 5 − SMA 34 / AO − SMA 5 del AO |
| Gator / MFI | Distancias del Alligator / rango ÷ volumen: Verde, Fade, Fake, Squat |
| Lo medido | Ninguna regla con ventaja sobre el azar |
