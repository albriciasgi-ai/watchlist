---
id: app1.tut-tres-fases
app: app1
pantalla: app1:global/armar
tipo: tutorial
titulo: Probar una estrategia en las tres fases sin engañarte
capitulo: 12 · Tutoriales
orden: 3
duracion: 30 minutos
actualizado: 2026-12-04
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/MesaParts.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/mesa.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/kitchen/KitchenPanel.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
---

De una estrategia guardada en la cocina a su respuesta en las tres fases: la 1 para mirar y ajustar, la 2 y la 3 para comprobar una sola vez. Al terminar sabrás si le gana al azar fuera de los datos con que la armaste.

> [nota] Antes: una estrategia guardada en la cocina, con gatillo y sin zonas fijas (ver [Armar una estrategia en la cocina](pagina:app1.tut-cocina-grafico)).

> [cuidado] La regla de este tutorial: **lo que ves en la fase 2 o la 3 no se usa para cambiar la estrategia.** Si la cambias, esa fase queda gastada para la versión nueva.

## Paso 1 · Llévala al backtesting global

[marcas app1-cocina-guardar.png]

También:

- **Probar en el backtesting global ↗.**
- **Estrategias guardadas.**

En la cocina de la simulación manual, con la estrategia abierta, pulsa **Probar en el backtesting global ↗**.

**Deberías ver:** otra pestaña (o la que ya estaba abierta) en **Armar**, con la estrategia en la mesa.

**Si no lo ves:** abre el backtesting global desde el menú de inicio y búscala en **Archivo › Estrategias**. Si no está, ver [Una estrategia guardada no aparece en «Armar»](diagnostico:app1.estrategia-no-aparece).

**Por qué importa:** «Probar ↗» la guarda si cambió, así lo que se prueba es siempre una versión con número.

## Paso 2 · Revisa la mesa

3. **Marco:** el de la estrategia.
4. **La frase.**
7. **La barra de corrida.**

Lee la frase de punta a punta y revisa el marco. La barra debe decir «Correr «nombre · vN» en la fase 1».

**Deberías ver:** la estrategia tal como la guardaste y, arriba, el botón **Con gasto**.

**Si no lo ves:** la barra gris dice qué falta («Arma la estrategia para correrla»). «Para probarla hace falta un gatillo: al menos un bloque en la capa 3.» pide un bloque en el gatillo; una zona fija hay que cambiarla por todas las de su tipo. Ver [Armar una estrategia](pagina:app1.global-armar).

**Por qué importa:** deja **Con gasto**. Con «Sin gasto» puedes explorar, pero el resultado «ya no es una comprobación limpia».

## Paso 3 · Cuenta antes de probar

1. **El conteo:** cuántas señales da en la fase 1, de largo y de corto.
2. **El embudo:** dónde se pierden las señales.
3. **El costo:** la comisión en R y el acierto que hace falta para no perder.

Espera el conteo de la fase 1 entera.

**Deberías ver:** «En la fase 1 de … la estrategia da N señales», con su embudo y su costo.

**Si no lo ves:** «Muy pocas: con menos de 30 señales no alcanza para 30 trades…»: aflójala en la cocina antes de probar, no después.

**Por qué importa:** contar no gasta nada ni queda en el registro. «Probar» sí: cada versión probada es una variante más, y con muchas variantes la mejor parece buena por azar.

## Paso 4 · Corre la fase 1

[marcas app1-global-mesa.png]
3. **Fase 1 · Exploración:** elígela.
6. **La barra de corrida.**
7. **«Con gasto» / «Sin gasto».**

Elige la tarjeta **Fase 1** y pulsa la barra.

**Deberías ver:** la etapa y su avance mientras corre, y al terminar el **Informe**. La primera corrida de un marco y una fase tarda varios minutos; las siguientes, segundos.

**Si no lo ves:** si la fase sale gris o la barra no deja, ver [El backtesting global no deja correr una fase](diagnostico:app1.fase-bloqueada).

**Por qué importa:** la fase 1 (hasta el 31/12/2023) es la única donde se mira y se ajusta. Ajusta pocas veces y con una razón, no hasta que el número salga bonito.

## Paso 5 · Lee la respuesta

[marcas app1-global-informe.png]
2. **¿Gana algo?**
3. **¿Es más que suerte?**
4. **¿Se aguanta?**

Lee la frase de arriba y las tres preguntas.

**Deberías ver:** una de estas: «No dejó trades cerrados», «Muy pocos trades (N) para decir algo», «No gana», «Gana, pero todavía puede ser suerte» o «Gana y le gana al azar».

**Si no lo ves:** si no abrió el Informe, búscala en **Archivo › Historial › Ver**. Ver [El informe de una corrida](pagina:app1.global-informe).

**Por qué importa:** en la fase 1, «Gana y le gana al azar» es una idea por comprobar, no una prueba. Si dice «No gana» o «puede ser suerte», una o dos versiones más con una razón clara; si sigue igual, déjala.

## Paso 6 · Mira cuántas variantes llevas

[marcas app1-global-historial.png]
1. **Historial.**
2. **Las variantes** probadas en la fase 1.

Abre **Archivo › Historial**.

**Deberías ver:** «Variantes distintas probadas en la fase 1: N. Con muchas variantes, la mejor se ve bien por azar.»

**Si no lo ves:** si las pestañas dicen «PermissionError», ver [Las pestañas dicen «PermissionError»](diagnostico:app1.permission-error).

**Por qué importa:** cuantas más variantes, menos vale el mejor resultado de la fase 1. Ese número es tu honestidad por escrito.

## Paso 7 · La fase 2, una sola vez

[marcas app1-global-fase-oculta.png]
1. **La fase elegida.**
2. **El gráfico tapado.**
3. **La barra.**

Con la versión que te convenció en la fase 1, sin cambiarle nada, elige **Fase 2** y pulsa la barra. Lee la confirmación y acepta.

**Deberías ver:** la confirmación «Esta regla exacta se corre una sola vez aquí: el resultado queda guardado y no se recalcula. Llevas N variantes probadas en la fase 1…» y, al terminar, el Informe con «Gana y pasa la comprobación» o no.

**Si no lo ves:** si sale «Esta regla exacta ya se había corrido en esta fase: se muestra el resultado guardado.», esa versión ya gastó su fase 2.

**Por qué importa:** el gráfico de la fase queda tapado para que no lo mires antes del informe. Si no pasa, **no** la ajustes por lo que viste: vuelve a la fase 1 con otra idea.

## Paso 8 · La fase 3, solo si pasó la 2

[marcas app1-global-trades.png]
1. **Trades N.**
2. **El trade elegido.**

Si la fase 2 dijo «Gana y pasa la comprobación», elige **Fase 3** con la **misma versión** y córrela. Después revisa sus trades en **Informe › Trades**.

**Deberías ver:** «Es la última comprobación de esta regla y se corre una sola vez.» y su respuesta.

**Si no lo ves:** «La fase 3 pide haber corrido antes esta misma regla en la fase 2»: cualquier cambio hizo otra versión, que empieza de cero.

**Por qué importa:** pasa si gana, tiene 30 trades o más y su ventaja sobre el azar no toca el cero, en la 2 **y** en la 3. Casi nada de lo probado hasta hoy lo logra. Aun así, eso no es una garantía para operar con dinero real.

[ficha]
- Contar no gasta; cada versión probada es una variante.
- Fase 1: mirar y ajustar, pocas veces.
- Fase 2 y 3: una vez por versión, sin cambiar nada por lo que veas.
- Pasa: R positivo, 30 trades o más, ventaja que no toca el cero.
