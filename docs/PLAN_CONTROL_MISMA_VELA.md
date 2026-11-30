# Control de la misma vela: el lado contrario y el lado al azar (29/11/2026)

## El pedido

Tras separar el veredicto del tablero, el usuario propuso dos controles nuevos:
- **el lado contrario:** cuando la estrategia abre un trade, abrir también la posición opuesta, para ver si convendría operarla al revés;
- **el lado al azar:** abrir en el momento que decide la estrategia, pero con el lado al azar.

Aprobó probarlos («Sí, hazlo así») y planteó una duda sobre el azar de su trimestre y lado. En un trimestre con tendencia, entrar al azar del mismo lado sale bien. Así, el mercado sube la vara, y una estrategia puede quedar descartada no por mala, sino porque en ese mercado era fácil ganar.

## Lo que dejan fijo y lo que cambian

Los dos controles dejan igual la vela de la señal, el precio de entrada, el stop (la misma distancia en ATR) y la salida. Solo cambia el lado.

- **Gemelo:** el trade de la regla simulado con la regla que usa su azar (`_random_rule`: a mercado y sin la salida por la señal contraria). Sirve para comparar parejo con el espejo. Si difiere del trade de la regla, se dice.
- **Espejo:** en la misma vela, el lado contrario.
- **El lado al azar no se sortea:** su resultado esperado es exacto.
  - con lados mitad y mitad, es el promedio del gemelo y el espejo;
  - con la proporción de largos de la regla en esa moneda (p), es p por el largo más (1 − p) por el corto.
- **Velas al azar:** 3,000 por moneda, en cualquier vela de la fase (sin los filtros de la regla), cada una con los dos lados.

## Las medidas

Por trade, con R ya descontada la comisión:
1. **Dirección** = (gemelo − espejo) / 2. ¿La regla acierta el lado en sus velas?
2. **Elección del lado** = el gemelo menos el lado al azar con la proporción de largos de la regla.
   - Es (1 − p) · (gemelo − espejo) en un largo y p · (gemelo − espejo) en un corto.
   - Le da mérito a elegir el lado según el momento (largos cuando el mercado sube), pero no a tener siempre el mismo lado.
   - En una regla de un solo lado vale cero: no elige.
3. **Momento** = el promedio del gemelo y el espejo, menos el mismo promedio en velas al azar de esa moneda. ¿Las velas de la regla sirven para su salida, vaya el precio hacia donde vaya?
   - Incluye que en esas velas la comisión pesa distinto: el stop va en ATR.
4. **Espejo** = el R del espejo: ¿operarla al revés gana?
5. **Contra el tramo en la misma vela** (descriptiva): en cada vela, «a favor del tramo» es el gemelo o el espejo, según el tramo al cierre de la vela de la señal (`measures.zigzag`, 2 ATR, como el control del tramo). Mide si la regla elige mejor lado que la tendencia en sus mismas velas.
6. **Por trimestre** (descriptiva): la dirección y la elección del lado en cada trimestre con 20 pares o más, y en cuántos son positivas.
7. **Comisión** (descriptiva): la comisión en R y el ATR en % del precio en las velas de la regla y en las velas al azar.

## Cómo se junta

Como el informe «Todas»:
- todas las monedas de un grupo juntas;
- el margen es de 1.96 errores, con los pares agrupados por la semana de entrada;
- en el momento, se suma el error de las velas al azar de cada moneda, pesado por sus trades.

## Las estrategias y los datos

- **Fase 1 solamente** (exploración): no se mira ninguna fase nueva.
- **Las siete del consolidado,** todas en 4 horas, a mercado y con stop en ATR. Son las reglas exactas que corrieron los scripts del consolidado:
  - B5 (FVG nuevo con EMA 50 y el OI subiendo);
  - Impulso (2 ATR en 3 velas);
  - FVG nuevo de 0.3 ATR;
  - B1 (FVG de 0.6 ATR y volumen alto, con EMA 50);
  - la ruptura con volumen del VPA (QB);
  - la ruptura de caja con EMA 200 y CVD;
  - la misma solo con cortos.
- Con el motor de hoy (8), en las monedas de siempre (7) y en las nuevas (43).
- **Sin escribir en las carpetas del probador del usuario:** se trabaja en una carpeta temporal, con una copia de su caché.

## Los criterios, fijados antes de correr

Cada uno pide el borde bajo del margen sobre cero **en los dos grupos de monedas** (réplica):
- **H1, la regla acierta el lado:** dirección positiva con margen.
- **H2, elige el lado mejor que una moneda cargada como ella:** elección del lado positiva con margen. Es la que responde la duda del usuario: le da mérito a elegir el lado según el mercado del momento, que el azar de su trimestre y lado no le da.
- **H3, sus velas sirven para su salida:** momento positivo con margen.
- **H4, al revés gana:** el espejo con R positivo y margen. Si pasa, es solo una hipótesis para la fase 2.

Lo demás es descriptivo.

**Cuidados:**
- Son 28 pruebas, pero pedir las dos réplicas las vuelve exigentes. Una que pase en un solo grupo no cuenta.
- Si H1 o H2 pasan en una estrategia que no le gana al azar de su trimestre y lado, se mira si se repite en los trimestres. Si la ponen 2 o 3 trimestres, puede ser suerte: con pocos cambios de mercado, una regla puede quedar del lado bueno sin saberlo.

## Resultados (29/11, corrido una vez)

Script y datos en `OrderFlowData/research/misma_vela/2026-11-29/` (`misma_vela.py`, `resumen.py`, `resumen.txt`).

**Comprobado:**
- Los trades de la regla son los del consolidado (Impulso: 804 y +0.193 R en las de siempre, 4,887 y +0.126 en las nuevas). En las nuevas hay unos pocos más en B5, la ruptura con volumen y la caja de solo cortos, por las velas y el OI puestos al día después.
- El gemelo da lo mismo que la regla (B5: +0.191 contra +0.193, sin la salida por la señal contraria).
- El azar general de esta prueba da lo mismo que el del probador (Impulso en las de siempre: +0.188, de +0.038 a +0.338, contra +0.193, de +0.038 a +0.348).
- No se escribió nada en las carpetas del probador del usuario.

R por trade de la fase 1. ✓: el margen no toca el cero; ✗: queda entero bajo cero.

| Estrategia | Grupo | Regla | Espejo | Dirección | Elección del lado | Momento |
|---|---|---|---|---|---|---|
| B5 | siempre | +0.19 | −0.17 | +0.18 (+0.07 a +0.29) ✓ | +0.18 (+0.07 a +0.28) ✓ | +0.04 (−0.01 a +0.10) |
| B5 | nuevas | +0.06 | −0.11 | +0.09 (+0.00 a +0.17) ✓ | +0.08 (−0.01 a +0.16) | −0.00 (−0.03 a +0.03) |
| Impulso | siempre | +0.19 | −0.01 | +0.10 (−0.02 a +0.22) | +0.10 (−0.03 a +0.22) | +0.09 (+0.01 a +0.17) ✓ |
| Impulso | nuevas | +0.13 | −0.10 | +0.11 (+0.01 a +0.21) ✓ | +0.11 (+0.01 a +0.21) ✓ | +0.06 (+0.01 a +0.11) ✓ |
| FVG nuevo | siempre | +0.25 | −0.14 | +0.20 (+0.10 a +0.29) ✓ | +0.19 (+0.09 a +0.28) ✓ | +0.06 (−0.01 a +0.13) |
| FVG nuevo | nuevas | +0.04 | −0.10 | +0.07 (−0.01 a +0.15) | +0.07 (−0.01 a +0.15) | +0.01 (−0.04 a +0.06) |
| B1 | siempre | +0.20 | −0.24 | +0.22 (+0.04 a +0.39) ✓ | +0.21 (+0.04 a +0.39) ✓ | +0.04 (−0.04 a +0.12) |
| B1 | nuevas | +0.02 | −0.22 | +0.12 (−0.01 a +0.24) | +0.10 (−0.02 a +0.22) | −0.05 (−0.10 a −0.00) ✗ |
| Ruptura con volumen | siempre | +0.19 | −0.15 | +0.17 (+0.02 a +0.32) ✓ | +0.16 (+0.01 a +0.31) ✓ | +0.03 (−0.06 a +0.11) |
| Ruptura con volumen | nuevas | +0.06 | −0.08 | +0.07 (−0.05 a +0.19) | +0.07 (−0.05 a +0.19) | +0.03 (−0.02 a +0.08) |
| Ruptura de caja | siempre | +0.30 | −0.19 | +0.25 (+0.03 a +0.47) ✓ | +0.19 (−0.01 a +0.39) | +0.05 (−0.07 a +0.18) |
| Ruptura de caja | nuevas | +0.14 | −0.07 | +0.11 (−0.04 a +0.26) | +0.10 (−0.04 a +0.24) | +0.08 (+0.02 a +0.14) ✓ |
| Caja, solo cortos | siempre | +0.32 | −0.07 | +0.20 (−0.11 a +0.50) | no aplica | +0.12 (−0.04 a +0.27) |
| Caja, solo cortos | nuevas | +0.32 | −0.09 | +0.21 (−0.04 a +0.45) | no aplica | +0.16 (+0.07 a +0.25) ✓ |

**Los criterios, en los dos grupos:**
- H1, la regla acierta el lado: **pasa B5**. Las demás, en un solo grupo, salvo la caja de solo cortos, que en ninguno.
- H2, elige el lado mejor que una moneda cargada como ella: ninguna en los dos. Pasan en un solo grupo B5, Impulso, FVG nuevo, B1 y la ruptura con volumen.
- H3, sus velas sirven para su salida: **pasa el Impulso** (+0.09 y +0.06). Las dos cajas, en un solo grupo.
- H4, al revés gana: **ninguna.** Los espejos pierden, varios con margen.

**Lo que se ve además:**
- **La dirección es positiva en las 14 celdas** (con margen en 7) y se repite en los trimestres. Trimestres a favor:
  - FVG nuevo en las de siempre: 15 de 15;
  - B1 en las nuevas: 10 de 10;
  - Impulso: 11 de 13 y 10 de 12;
  - ruptura con volumen: 11 de 13 y 9 de 12.
- **El lado es el del tramo:** las siete van contra el tramo en solo el 1 % al 11 % de sus velas, y contra «a favor del tramo en la misma vela» quedan en cero. Su elección del lado es seguir la tendencia, y lo hacen de forma constante.
- **La comisión casi no pesa:** en sus velas cuesta de 0.001 a 0.006 R menos que en velas al azar (Impulso: 0.036 contra 0.040). Lo que se sospechaba en el concepto no cambia nada.
- **El momento es positivo en 12 de 14 celdas,** pero con margen solo en 4. B1 en las nuevas entra en velas peores que el azar para su salida (−0.05, con margen).

## La duda del usuario, con estos datos

Pidió probar solo contra el azar de su trimestre y lado, pensando que así subiría el margen del Impulso y de la ruptura con volumen. Es al revés: para esas dos, el azar de su trimestre y lado es el control exigente, y el azar general, el fácil. Fase 1, R por trade y margen:

| Estrategia | Azar general (siempre / nuevas) | Azar de su trimestre y lado (siempre / nuevas) |
|---|---|---|
| Impulso | +0.19 (+0.04) / +0.17 (+0.04) | +0.10 (−0.06) / +0.10 (−0.03) |
| Ruptura con volumen | +0.19 (+0.02) / +0.12 (−0.03) | +0.09 (−0.08) / +0.04 (−0.10) |

(Entre paréntesis, el borde bajo del margen.)

Lo que sí sostienen los datos de su idea de fondo, que el control del trimestre descarta un mérito real:
- **El mérito que quita es seguir la tendencia,** de forma constante en los trimestres. En el Impulso y la ruptura con volumen es cerca de la mitad de lo que le sacan al azar.
- **La razón de ese control** (quedar del lado bueno por suerte con pocos cambios de mercado, que el margen por semanas no ve) no aparece en el Impulso, el FVG nuevo ni la ruptura con volumen. Al agrupar el margen por mes o por trimestre no se ensancha. Por ejemplo, el Impulso en las nuevas: +0.043 por semana, +0.078 por mes y +0.099 por trimestre en el borde bajo. Con 12 a 15 trimestres el último es poco preciso; el mes (unos 40) es el que vale.

**La propuesta:**
- **«Gana»:** contra el azar general, con el margen más ancho entre agrupar por semana y por mes, más R por trade positivo y 30 trades o más.
- **El azar de su trimestre y lado y el del tramo, como niveles aparte,** como el tramo hoy: dicen si gana más que el mercado de su trimestre y más que la tendencia.
- **Decidirlo antes de mirar datos nuevos.** Con ese criterio el Impulso ganaría en las fases 1 y 2 de los dos grupos (borde bajo de +0.032 y +0.019 en la fase 2). Su fase 3 nunca se miró: sería la prueba de verdad, una sola vez.
- **El riesgo:** cambiar la vara después de ver a quién deja pasar. Aquí lo justifican los datos de esta prueba, medidos en la fase 1, y la fase 3 sigue intacta.

**Hecho el 29/11.** El usuario preguntó si el trimestre y el tramo serían opcionales y no una pared («sí»), y pidió hacerlo también en la búsqueda genética: «es una buena decisión que da aire a las búsquedas». Detalle en `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, «Tablero de estrategias (19/11)», «Una sola pared: el azar», y «El azar como pared (29/11)» en la búsqueda genética.

## Las siete estrategias con la pared nueva (29/11)

Medido con el código de ese día, solo en fases ya vistas: la 1 y la 2 de todas, y la 3 de las que ya la habían mirado. Juntadas como el informe «Todas», sin guardar corridas, en una carpeta temporal (`pared_nueva.py`, `pared_nueva.json` y `pared_nueva.log` en `OrderFlowData/research/misma_vela/2026-11-29/`). Tardó 50 minutos.

✓ pasa (R positivo, 30 trades o más y ventaja con margen sobre el azar); «trim» y «tend», si además les gana al azar de su trimestre y lado y al tramo; ✗ no pasa.

| Estrategia | F1 siempre | F1 nuevas | F2 siempre | F2 nuevas | F3 siempre | F3 nuevas |
|---|---|---|---|---|---|---|
| B5 | ✓ trim tend | ✗ | ✓ trim tend | ✗ | ✗ | ✗ |
| **Impulso** | **✓** | **✓ tend** | **✓** | **✓** | sin mirar | sin mirar |
| FVG nuevo | ✓ trim tend | ✗ | ✓ | ✗ | sin mirar | sin mirar |
| B1 | ✓ tend | ✗ | ✓ | ✗ | sin mirar | sin mirar |
| Ruptura con volumen | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ |
| Ruptura de caja | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Caja, solo cortos | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |

- **El Impulso es la única que pasa todas sus comprobaciones.** En el tablero diría: «Pasa 3 comprobaciones y le falta la fase 3; le gana también a su trimestre en 0 de 3 y a la tendencia en 1 de 3». Bordes bajos sobre el azar: +0.038 y +0.043 en la fase 1, +0.032 y +0.022 en la fase 2.
- **Las demás caen en la fase 1 de las monedas nuevas,** como antes.
- **Lo que ya había mirado la fase 3 sigue cayendo ahí:** B5, la ruptura con volumen y las dos cajas.
- **El margen por mes** quedó más ancho que el de la semana en 6 de 34 celdas, todas con pocos trades (las cajas y B1 en las de siempre). No cambió ningún veredicto.
- **Siguiente paso, si el usuario lo pide:** la fase 3 del Impulso, nunca mirada, una sola vez y con este criterio ya fijado. Pasa si en los dos grupos tiene R positivo, 30 trades o más y ventaja con margen sobre el azar. El Impulso es de la misma familia que lo que cayó en la fase 3 (seguir el movimiento de 4 horas): no conviene esperar mucho.

## La fase 3 del Impulso (29/11, una sola vez): no pasa

El usuario la pidió («Sí, córrela»). Corrida una vez con `fase3_impulso.py`, que no corre si ya existe su resultado (`fase3_impulso.json` y `fase3_impulso.log` en `OrderFlowData/research/misma_vela/2026-11-29/`). Del 01/07/2025 al 28/11/2026 (al 25/11 en ATOM y BNB), con el motor 8, sin guardar corridas.

| | Las de siempre | Las nuevas |
|---|---|---|
| Trades | 606 en 7 monedas (4 positivas) | 3,361 en 43 monedas (25 positivas) |
| Acierto | 27.7 % | 28.0 % |
| R por trade | +0.060 | +0.087 |
| **Sobre el azar (la pared)** | **+0.039 (−0.196 a +0.275): no pasa** | **+0.123 (−0.064 a +0.310): no pasa** |
| Sobre su trimestre y lado | −0.060 (−0.307 a +0.186) | +0.053 (−0.133 a +0.240) |
| Sobre el tramo | +0.099 (−0.136 a +0.334) | +0.148 (−0.039 a +0.335) |
| Largos y cortos | −0.12 y +0.23 | +0.00 y +0.19 |
| 2025 y 2026 | +0.14 y +0.02 | +0.03 y +0.12 |
| Trimestres sobre su azar | 2 de 6 | 3 de 6 |

- **Veredicto, con el criterio fijado antes: no pasa** en ninguno de los dos grupos.
- **No pierde,** pero su ventaja sobre el azar bajó: +0.19 y +0.17 en la fase 1, +0.21 y +0.21 en la fase 2, +0.04 y +0.12 en la fase 3. Con un margen de unos ±0.2 R, no se distingue de cero.
- **Lo ponen los cortos:** los largos quedaron en cero o en contra. Es la misma apuesta de seguir el movimiento de 4 horas, y cae en la fase 3 como B5, la ruptura con volumen y las cajas.
- **Lo que no conviene hacer ahora:** probar «el Impulso solo con cortos». Saldría de mirar esta fase 3, y ya no quedan datos históricos sin mirar para juzgarlo. Solo serviría el registro en vivo.
- **El registro en vivo** de la suite (Impulso, FVG nuevo y B1, desde el 24/11) sigue: son los únicos datos de verdad nuevos.
