---
id: app1.of-setups
app: app1
pantalla: app1:manual/orderflow
tipo: referencia
titulo: Setups de Order Flow (recetas)
capitulo: 05 · Order flow
orden: 3
actualizado: 2026-12-04
captura: app1-of-setups.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/OrderFlowSetupsSettings.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/ofSetups.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OrderFlowElementsIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/of_setups.py
---

Un setup es una **receta** de [Elementos OF](pagina:app1.of-elementos): qué elementos deben coincidir, en la misma vela o en una ventana, y en qué orden.
La biblioteca trae los 91 setups de Orderflows Unlocked; puedes encender los que quieras ver en el gráfico, evaluarlos en el histórico y hacer recetas propias.

[marcas]
1. **Reglas de la evaluación:** días, stop en ATR, objetivo en R, horizonte en velas y la fecha de corte.
2. **Filtros de la lista:** Todos, Activos, Giro, Continuación y Propios.
3. **«Evaluar los N de la lista»,** «Ordenar por ventaja» y «+ Receta propia».
4. **Una receta:** su casilla para verla en el gráfico, su número (S1…), nombre, notación y tipo.
5. **«Evaluar»** y **«Comprobación final»** de esa receta.
6. **«Apagar todos»** y **«Aplicar y cerrar».**

> [nota] Las láminas del libro no traen entrada, stop ni resultados: cada receta es una hipótesis.

## Abrir los setups

1. Enciende **Elementos OF** en la lista de Indicadores (los setups se dibujan dentro de ese indicador).
2. Pulsa su ⚙ y, abajo, **Setups (recetas)…**
3. Se abre «Setups de Order Flow - BTCUSDT».

## Ver un setup en el gráfico

1. Marca la casilla de la receta (4). Todas vienen apagadas.
2. **Aplicar y cerrar.**
3. En el gráfico sale un corchete bajo las velas que votaron (alcista) o sobre ellas (bajista), con la etiqueta `S2`, o las iniciales de una receta propia.

Un setup del gráfico se puede sumar al análisis de una orden con el menú «Incluir en el análisis», como un elemento.

## La notación

| Notación | Quiere decir |
|---|---|
| `A+B` | las casillas en la misma vela |
| `A+B@3` | en una ventana de 3 velas; la vela que dispara aporta un voto |
| `A>B@2` | secuencia: A en una vela anterior y B en la que dispara, dentro de 2 velas |
| `SW\|BR` | una casilla que acepta cualquiera de esos códigos |
| ` m` | exige momentum (EMA 14 con pendiente) |
| ` s` | exige swing de 5 velas |

Los 15, 43, 53 y 70 dicen «sin Market Weakness»: ese elemento no tiene regla en las láminas y la app no lo detecta.

## Evaluar una receta

> [cuidado] Antes de evaluar, revisa: la hora simulada (la evaluación mira los días anteriores a ella), la fecha de corte y los umbrales de Elementos OF (la evaluación usa sus «Velas marcadas» y su «Volumen mínimo»).

1. Pon las reglas (1). De fábrica: 180 días, stop 1.5 ATR, objetivo 2 R, horizonte 96 velas, corte 2025-07-01.
2. Pulsa **Evaluar** en la receta, o **Evaluar los N de la lista** para todas las que se ven (**Detener** la corta).
3. Bajo la receta sale una línea: «N casos · acierto X% (intervalo) · R neto · base · ventaja», y «· muestra pequeña» con menos de 30 casos.
4. **Ordenar por ventaja** pone arriba las de más ventaja.

- **Entrada:** al cierre de la vela con la que se conoce el setup. Stop en ATR, objetivo en R u horizonte, con comisión taker de entrada y salida. Si stop y objetivo caen en la misma vela, cuenta el stop.
- **Base:** las velas del mismo color con las mismas reglas. **Ventaja** = R neto de la receta − R neto de la base.

Mensajes que puede dar:
- «La ventana queda en menos de 7 días: la hora simulada está muy cerca de la fecha de corte».
- «Sin velas suficientes en el almacén para ese rango».
- «La receta no tiene elementos conocidos».

## La fecha de corte y la comprobación final

- Desde la **Fecha de corte (UTC)** los datos quedan reservados: «Evaluar» nunca los mira, aunque la hora simulada sea posterior.
- **Comprobación final** corre la receta solo en lo reservado, desde el corte hasta el último día del almacén, y queda registrada con su versión.
- Antes pide confirmar: «Esos datos dejan de estar reservados para esta receta: si después la ajustas mirando este resultado, la próxima comprobación ya no es limpia.»
- Bajo la receta queda «Comprobada N vez/veces. Última: vN el …».

> [cuidado] Úsala una vez, cuando ya decidiste las reglas. Una segunda comprobación tras ajustar mirando la primera ya no es limpia.

## Editar o crear una receta

[marcas app1-of-setups-editor.png]
1. **Lado:** Los dos, Solo alcista o Solo bajista.
2. **Cómo se combinan:** «Todas las casillas», «Al menos N casillas», «Grupos con su mínimo» o «Grupos en orden (preparación y disparo)».
3. **Ventana (velas):** de 1 a 5; 1 es la misma vela.
4. **«+ Casilla»:** hasta 6, cada una con uno o más códigos separados por «|».
5. **Guardar** y **Cancelar.** Al editar una del libro sale también **Guardar como propia**.

1. Pulsa **Editar** en una receta, o **+ Receta propia**.
2. Llena casillas, modo, ventana y los filtros: momentum, swing (mínimo o máximo de 5 velas de fábrica, de 2 a 20) y «Confirmar la entrada» (0.25 ATR a favor dentro de 2 velas, de fábrica).
3. **Guardar** crea una versión nueva (v1, v2…). **Guardar como propia** deja la del libro intacta y agrega una copia propia, ya encendida.
4. **Del libro** deshace lo editado en una del libro; **Quitar** borra una propia.

Un código que no existe da «Códigos desconocidos: …»; una receta sin casillas, «La receta necesita al menos una casilla con un código».

## Errores comunes

- **No ver ningún corchete:** Elementos OF está apagado, o la receta no está marcada, o no se aplicó.
- **Tomar «ventaja» positiva como prueba:** con pocos casos no se distingue del azar. Mira el intervalo y «muestra pequeña».
- **Comprobar varias veces la misma receta:** la línea de comprobaciones dice cuántas van.

## Cómo funciona por dentro

- Las recetas activas, las propias, lo editado y las versiones (hasta 30 por receta) viven en el navegador (`of_setups_<MONEDA>`).
- Las coincidencias las calcula `backend/of_setups.py` sobre los elementos de `of_elements.py`. Un voto cuenta en la vela con la que se conoce su elemento; con confirmación de entrada, el setup se conoce al cerrar la vela que avanzó a favor.
- La evaluación pide los elementos en tramos de 60 días. 180 días de 15m tardan unos 22 s la primera vez.
- Cada comprobación final queda en `OrderFlowData/observer/setup_validations.jsonl` con la receta exacta, su versión y el resultado.
- El informe del Observador muestra «Tus trades por setup»: acierto y R de tus órdenes con y sin cada setup que incluiste en su análisis.

> [cuidado] Ningún setup está validado contra el azar. La única medida anotada (S2 en BTC 15m) dio 23 casos: demasiado pocos para distinguirse del azar.

[ficha]
- Se abren desde el ⚙ de Elementos OF, «Setups (recetas)…».
- 91 recetas del libro, todas apagadas; también propias.
- Evaluar: 180 días, stop 1.5 ATR, 2 R, horizonte 96, corte 2025-07-01.
- La comprobación final se usa una vez por versión.
- Menos de 30 casos: «muestra pequeña».
