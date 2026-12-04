---
id: app1.explorar-busqueda
app: app1
pantalla: app1:global/explorar/busqueda
tipo: referencia
titulo: La búsqueda genética
capitulo: 10 · Barrido, búsqueda y régimen
orden: 2
actualizado: 2026-12-04
captura: app1-busqueda.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleSearchTab.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/SearchParts.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_search.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/search_kitchen.py
---

Un algoritmo genético que arma variantes, las corre en todas las monedas y se queda con las mejores para cruzarlas y mutarlas. Trabaja **solo en la fase 1** y en el backend, sin gastar tokens. Puede partir de cero o de una estrategia de la cocina.

[marcas]
1. **Explorar › Búsqueda.**
2. **«¿De dónde parte?» › Los elementos básicos:** arma reglas desde cero con las casillas de «Avanzado».
3. **Una estrategia de la cocina:** parte de ella y prueba variaciones, sin cambiar su estructura.
4. **La estrategia y su versión** (solo las guardadas en 5m, 15m, 1h o 4h).
5. **«¿Qué puede cambiar?»:** una tarjeta por parte de la estrategia. Debajo, «Pedir más R por trade que la estrategia» (marcada de fábrica).

## Las tres partes de la fase 1: el embudo

[marcas app1-busqueda-embudo.png]
1. **La línea de la fase 1:** Tramo 1, Tramo 2 y Puerta.
2. **«Embudo: tres tramos y una puerta con cupo»** (marcado de fábrica).
3. **Primer corte** (01/01/2022) y **hueco** (30 días).
4. **Cupo de la puerta** (10, de 5 a 20) y **para la fase 2** (5, de 3 a 5).
5. **Puerta desde** (01/01/2023), hasta el final de la fase 1 (31/12/2023).
6. **«Empezar la búsqueda».**

- La búsqueda trabaja en los **tramos 1 y 2** y califica cada variante por **el peor de los dos**.
- La **puerta** (el tercer tramo) nadie la mira mientras se busca. Al terminar solo la ven las finalistas que ganaron en sus dos tramos, hasta el cupo.
- **Cada mirada sube el margen** que pide la puerta: «con 10, 2.6 errores en vez de 1.6». Las miradas de búsquedas anteriores con el mismo corte también cuentan.
- Así lo que se gasta probando queda en la fase 1, y las fases 2 y 3 llegan limpias.

Sin el embudo: dos tramos, búsqueda y validación, con la validación calculada para todas las reglas.

## Buscar desde una estrategia de la cocina

1. Explorar › **Búsqueda** › **Una estrategia de la cocina**.
2. Elige la **estrategia**: toma su última versión. Si no hay: «No hay estrategias guardadas en 5m, 15m, 1h o 4h: se arman en la pestaña «Armar».»
3. Marca qué puede cambiar:
   - **Parámetros de cada bloque**, **Pasos**, **Contexto**, **Zona**, **Salida** y **Sumar y cambiar bloques** (marcadas de fábrica);
   - **Lado** (probar solo largos o solo cortos), sin marcar.
4. Con «Sumar y cambiar bloques», elige **Sumar hasta** N bloques (2 de fábrica, de 1 a 5) y de qué grupos: Williams, SMC, VPA, Velas y volumen, FVG/impulso/cajas/canal, EMA y tramos (order flow, solo monedas con almacén).
5. Abre el desplegable «N cosas que variar…» para ver cada opción, con la de la estrategia en negrita.
6. Ajusta **¿Cuánto busca?** y **¿Cómo la juzga?** y pulsa **Empezar la búsqueda**.

- La primera candidata es la estrategia tal como está; las demás nacen cerca de ella.
- Con «Pedir más R por trade que la estrategia», a la puerta solo llega la que le gana a la estrategia en sus dos tramos. Sin marcar, basta ganarle al azar («con un stop más corto se le gana al azar con un R casi en cero»).

> [cuidado] «Si la estrategia se armó mirando la fase 1 entera, la puerta no llega limpia.»

## Buscar desde los elementos básicos

- **Marcos:** 1h, 4h o 1D (de fábrica, 4h). «En 1h, la primera vez detecta los elementos de la fase en cada moneda con almacén: varios minutos por moneda.»
- **Elementos** que puede usar, hasta 2 por regla de fábrica.
- **Puede usar:** filtros de CVD y OI, régimen, mercado, trailing, dos órdenes stop, orden stop a favor, filtros de Williams y SMC, medidor VPA y flujos on-chain.
- **Elegir por:** promedio (la ventaja sobre el azar menos su margen) o constancia (la mediana por trimestre).

## Cuánto busca

- **Candidatas por generación:** 60 (de 10 a 300). **Generaciones:** 25 (de 1 a 200). **Mutación:** 0.1.
- **Mínimo:** 150 trades y a favor en 4 monedas.
- **Elegir con:** las 7 de siempre, las nuevas o todas. Con las nuevas, cada regla tarda unas 6 veces más.
- Cada regla tarda unos 2 a 4 s en 4h. Cada generación queda guardada: **Detener** («Se detiene al terminar la regla en curso. Lo hecho queda guardado y se puede retomar.») y después **Retomar desde la generación N**.

## Leer el resultado y guardar una candidata

1. **El veredicto de cada finalista:** «Candidata a la fase 2», «Pasa la puerta, fuera del cupo de la fase 2», «Pasa la puerta pero sus vecinas no aguantan: frágil», «… en la puerta: descartar» o «Pocos trades en la puerta (N): no se puede juzgar».
2. **«Abrir en «Armar»»:** la pone en la mesa como cambio sin guardar de la estrategia de la base.
3. **«Guardar como estrategia nueva»:** aparte, con la moneda, el marco y los ajustes de indicadores de la base.
4. **«Como versión de la base»:** una versión nueva de la estrategia de partida.
5. **«Cómo se juzgó»:** cuántas reglas se probaron y el umbral de suerte en R.

Al guardar, la app dice:

- «Guardada como estrategia nueva: «…». Sale en la lista de «Armar» y en la simulación manual (…).»
- «Guardada como versión N de «…»: en «Armar», ábrela y elige la versión N.»
- «Es igual a la versión N de «…»: ya estaba guardada y no se guardó otra.»
- Si la candidata es la base: «Es la estrategia tal como está (versión N): no hace falta guardarla.»

Después del aviso, **Abrirla en «Armar»** la pone en la mesa.

> [nota] El umbral de suerte: «Entre tantas, una regla sin ventaja puede verse hasta N R sobre los controles por pura suerte». Una ventaja menor en el tramo de búsqueda no dice nada.

## «Sin gasto»

Con **Sin gasto** encendido ([la mesa](pagina:app1.global-mesa)): «Sin gasto de las fases: la puerta no suma las miradas de búsquedas anteriores.» En el informe: «el margen cuenta solo las miradas de esta búsqueda». Esa búsqueda tampoco suma a las de después.

## Antes de llevar una candidata a la fase 2, revisa

- Que diga «Candidata a la fase 2» y que sus vecinas aguanten.
- Que también gane en las monedas nuevas (y en las acciones, si las comprobó): esas no eligieron nada.
- Lleva **dos o tres**, elegidas ahora y sin ajustarlas después: cada regla que pasa por la fase 2 la gasta un poco.

> [cuidado] Nada de lo que sale aquí está validado contra el azar fuera de la fase 1. Ver [el informe](pagina:app1.global-informe).

## Errores comunes

- **Partir de una estrategia afinada mirando toda la fase 1:** la puerta ya no es limpia.
- **Correr muchas búsquedas con el mismo corte:** las miradas se suman y la puerta pide cada vez más.
- **Ajustar la candidata después de verla en la puerta:** es otra regla; vuelve a la fase 1.

## Cómo funciona por dentro

- Cada búsqueda se guarda en `OrderFlowData/observer/tester/search/` (o en `RULE_SEARCH_DIR` si está definido). El formulario queda en el navegador (`tester_search_v1`).
- Castigos de la aptitud: 0.02 R por pieza extra (elementos), 0.05 R por bloque sumado (cocina) y 0.05 R por moneda que falta a favor.
- Desde la cocina se prueban 16 vecinas por finalista; dos finalistas tienen que diferir en al menos 2 cosas.
- Las candidatas no se anotan en el registro del probador: cuentan en la suerte de la búsqueda.

[ficha]
- Solo fase 1: tramo 1, tramo 2 y la puerta (01/01/2022, 01/01/2023).
- 60 candidatas × 25 generaciones; mínimo 150 trades en 4 monedas.
- Puerta: 10 miradas de cupo, 5 a la fase 2.
- Guardar una candidata: estrategia nueva o versión de la base.
