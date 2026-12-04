---
id: app1.global-mesa
app: app1
pantalla: app1:global/armar
tipo: referencia
titulo: La mesa y las tres fases
capitulo: 09 · Backtesting global
orden: 1
actualizado: 2026-12-04
captura: app1-global-mesa.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/MesaParts.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/mesa.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
---

El backtesting global prueba una estrategia sobre todo el histórico de una moneda, sin reproducción. El histórico está partido en **tres fases de fechas fijas**: en la 1 se busca, en la 2 y la 3 se comprueba. Cada corrida se compara con entradas al azar.

[marcas]
1. **Los cuatro lugares:** Armar, Informe, Explorar y Archivo. Abajo, **Ampliar** pone el panel a pantalla completa (Esc vuelve).
2. **En la mesa:** la estrategia que se va a correr, su versión y si tiene cambios sin guardar (● en ámbar). **Cambiar** lleva al Archivo.
3. **Fase 1 · Exploración:** sus fechas y, si ya corrió, su R por trade y sus trades.
4. **Fase 2 · Validación.**
5. **Fase 3 · Final:** con candado («pide la 2») hasta que esta versión corra en la fase 2.
6. **La barra de corrida:** dice en palabras qué se corre («Corre» · estrategia · moneda y marco · fase) y la corre.
7. **«Con gasto» / «Sin gasto»:** si las fases se gastan.
8. **Ayuda** de esta pantalla.

## Cómo se abre

1. En el menú de inicio de App 1, elige **Backtesting global** y la moneda.
2. Pulsa **«Abrir backtesting global de BTCUSDT»** (con la moneda elegida).
3. Abre en **Armar**. Con la cocina en blanco, la mesa dice «Estrategia nueva» · «Sin bloques todavía».

La moneda se cambia arriba a la izquierda (si hay más de una): la página se recarga con esa moneda. **← Inicio** vuelve al menú.

> [nota] Una estrategia de la cocina de la simulación manual llega aquí con **«Probar en el backtesting global ↗»**. Si esta ventana ya está abierta, la toma en su «Armar»; si no, la abre. Ver [La cocina](pagina:app1.cocina).

## Las tres fases

[marcas app1-global-fase-oculta.png]
1. **La fase elegida** (borde de color). Un clic en otra tarjeta la elige.
2. **El gráfico tapado:** en las fases 2 y 3 no se ve hasta que lo pidas.
3. **La barra** corre la fase elegida.

| Fase | Nombre | Fechas |
|---|---|---|
| 1 | Exploración | del primer día con datos (más 31 días de calentamiento) al 31/12/2023 |
| 2 | Validación | del 01/01/2024 al 30/06/2025 |
| 3 | Final | del 01/07/2025 al último día con datos |

- **Fase 1:** se corre las veces que haga falta. Aquí se mira, se cambia y se vuelve a correr.
- **Fase 2:** comprobación. Cada versión exacta se corre **una sola vez**: después se muestra lo guardado.
- **Fase 3:** la última comprobación. Pide haber corrido **esa misma versión** en la fase 2.
- Una fase con menos de 30 días de datos sale gris: «El almacén de trades no cubre esta fase».

> [cuidado] Si cambias la estrategia por lo que viste en la fase 2 o la 3, esa fase queda **gastada** para la versión nueva: ya no es una comprobación limpia. La app lo recuerda: «Esta fase es de comprobación. Si cambias la regla por lo que veas aquí, la fase queda gastada para la regla nueva.»

## Correr una fase

1. Pon algo en la mesa: arma una estrategia ([Armar](pagina:app1.global-armar)) o abre una del [Archivo](pagina:app1.global-archivo).
2. Elige la fase en su tarjeta (3, 4 o 5).
3. Lee la barra (6). Dice, por ejemplo, «Correr «T02 FVG… · v5» en la fase 1»; con cambios sin guardar, «Guardar como versión nueva y correrla en la fase 1».
4. Pulsa la barra. Mientras corre dice la etapa («Elementos del tramo», «Simulando los trades») y su avance.
5. Al terminar abre el **Informe** con la respuesta. Ver [Informe](pagina:app1.global-informe).

La primera corrida de un marco y una fase tarda: «La primera corrida de cada marco y fase detecta los elementos de todo el tramo y tarda varios minutos. Las siguientes, segundos.»

### Antes de correr la fase 2 o la 3, revisa

- Que la versión en la mesa es la que quieres comprobar: la fase se gasta para ella.
- Cuántas variantes llevas: la confirmación lo dice.

La confirmación de la fase 2 dice, con tus cifras: «Esta regla exacta se corre una sola vez aquí: el resultado queda guardado y no se recalcula. Llevas N variantes probadas en la fase 1 y M reglas distintas corridas en la fase 2.» Si esa versión no corrió en la 1, lo agrega: «Esta regla exacta no se corrió en la fase 1.»

La de la fase 3: «Es la última comprobación de esta regla y se corre una sola vez.»

Si la estrategia se cocinó en la simulación manual con fechas de esa fase, se suma: «Ojo: esta estrategia se cocinó en la simulación manual con fechas de la fase N: esta fase no llega limpia.»

## En varias monedas

Bajo la barra hay un selector y **«Correr en estas monedas»**:

- **las de siempre:** las monedas con velas de App 1, con las que se eligen las reglas;
- **las nuevas:** monedas que nunca se usaron para elegir: sirven para comprobar;
- **todas las monedas:** las dos anteriores (sin las acciones);
- **las acciones:** las de Alpaca. Ver [Acciones de Alpaca](pagina:app1.datos-acciones).

En las fases 2 y 3 también pide confirmar: «Se corre una sola vez por moneda y el resultado queda guardado.», con las que se corren, las ya corridas y las que «No entran» (y por qué). El resultado sale en **Informe › Todas las monedas**.

## Sin gasto

El botón **«Con gasto»** (7) cambia a **«Sin gasto»**. Sirve para explorar sin la disciplina de las fases:

- En **Armar** se ven el R y el acierto mientras se cuenta.
- Lo que se prueba **no cuenta como variante** ni como fase gastada.
- Las fases 2 y 3 corren **sin confirmar**, la 3 no pide la 2 y su gráfico se ve.
- La búsqueda no suma las miradas anteriores.

> [cuidado] Un resultado sin gasto «ya no es una comprobación limpia». Úsalo para entender una idea, no para darla por buena.

El modo queda guardado en el navegador para la próxima vez.

## El gráfico

- **1M, 5M, 15M, 1H y 4H** arriba: el marco del gráfico. El de la estrategia se elige en la mesa (Armar) o en la regla (Avanzado).
- **Dibujo:** las herramientas de siempre. «Los dibujos siguen al cambiar de marco y se pierden al cerrar la ventana.»
- **Indicadores N:** los del gráfico. Sus ⚙️ son los mismos ajustes de la simulación manual: «lo que cambies aquí vale también allá».
- En las fases 2 y 3 el gráfico queda tapado: «El gráfico de esta fase no se muestra hasta que lo pidas: primero el informe.» Con una corrida, **«Ver el gráfico de la fase N»** lo muestra. «Verlo no gasta nada por sí solo; cambiar la regla por lo que veas, sí.»
- La línea entre el panel y el gráfico se arrastra; doble clic vuelve al ancho de fábrica (420 px).

## Errores comunes

- **La barra está gris:** la mesa está vacía o la estrategia no tiene gatillo. La barra dice qué falta («Arma la estrategia para correrla», «Elige al menos un elemento»).
- **«La fase 3 pide haber corrido antes esta misma regla en la fase 2»:** cualquier cambio hace otra versión, que empieza de cero.
- **La fase 2 sale igual que antes sin correr:** esa versión exacta ya corrió; sale «Esta regla exacta ya se había corrido en esta fase: se muestra el resultado guardado.»
- **Buscar en la fase 2 o la 3:** lo que se mira ahí ya no vale como prueba. Busca en la 1.

## Cómo funciona por dentro

- Los cortes están en `rule_tester.py` (`CUTS = 2024-01-01 y 2025-07-01`). La fase 1 empieza 31 días después del primer dato: los umbrales relativos necesitan 30 días previos.
- Cada corrida entra al registro `runs.jsonl` y su detalle a `runs/<id>.json.gz`, en la carpeta `tester` del Observador. Una corrida guardada de la fase 2 o 3 solo se reusa si las velas siguen siendo las mismas.
- Las **variantes** son las versiones distintas corridas en la fase 1, sin contar las «sin gasto». Con muchas variantes, la mejor se ve bien por azar.
- Simulación: entra a mercado en la apertura de la vela siguiente a la señal, con comisión de 0.055 % por lado, una posición a la vez. Una señal cuyo stop está tan cerca que la comisión pasa de 0.3 R no se opera. Sin otra salida, el trade cierra a las 96 velas.
- **Contra el azar:** hasta 3000 entradas al azar con el mismo stop, la misma salida y la misma proporción de largos y cortos. La ventaja tiene un margen del 95 % (1.96 errores), con los trades agrupados por semana y por mes (el más ancho).
- **Pasa** si gana (R por trade positivo), tiene 30 trades o más y su ventaja sobre el azar no toca el cero.

> [nota] Casi nada de lo probado hasta hoy le gana al azar en las fases 2 y 3. Un resultado bueno en la fase 1 es solo una idea por comprobar.

[ficha]
- Fase 1 hasta el 31/12/2023; fase 2 hasta el 30/06/2025; fase 3 desde el 01/07/2025.
- La 1 se repite; la 2 y la 3 se corren una vez por versión; la 3 pide la 2.
- Pasa con R positivo, 30 trades o más y ventaja sobre el azar que no toca el cero.
- «Sin gasto» explora, pero deja de ser una comprobación limpia.
