---
id: app1.global-archivo
app: app1
pantalla: app1:global/archivo
tipo: referencia
titulo: El archivo (Estrategias, Historial y Mis órdenes)
capitulo: 09 · Backtesting global
orden: 5
actualizado: 2026-12-04
captura: app1-global-archivo.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/StrategiesTab.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/strategy_board.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
---

**Archivo** guarda todo lo corrido. **Estrategias** dice cómo salió cada una en cada fase y cuál es más sólida; **Historial** lista cada corrida; **Mis órdenes** muestra tus órdenes manuales de la simulación sobre el histórico.

[marcas]
1. **Estrategias:** la vista que abre.
2. **Buscar** por nombre o regla, y el filtro por estado.
3. **«solo las corridas en 2 monedas o más».**
4. **Actualizar.**

También:

- **Las más sólidas:** el orden que arma la app, con su veredicto y su porqué.

## Leer Estrategias

Cada estrategia lleva una etiqueta por fase y grupo de monedas: **F1 a F3** en las de siempre (**S**), las nuevas (**N**) o las acciones (**A**), con su R por trade y sus trades.

- **✓** pasa: R por trade positivo, 30 trades o más y ventaja con margen sobre el azar.
- **✗** no pasa.
- **«trim»** y **«tend»**: además le gana con margen al azar de su trimestre y lado, y a seguir el tramo al azar. «información, no una pared».

**Las más sólidas** ordena así: «Primero las que no cayeron en ninguna comprobación, después las que pasan más, luego las que además les ganan más veces a su trimestre y a la tendencia, y entre iguales la de peor margen sobre el azar más alto.»

> [nota] «Comprobación es todo lo que no se usó para elegir la regla: las fases 2 y 3, y cualquier fase de las monedas nuevas.» Una estrategia que solo pasa la fase 1 dice «Pasa la exploración; falta comprobarla (fase 2 o monedas nuevas)».

## Abrir una estrategia del archivo

1. **Archivo › Estrategias** (o **Cambiar** en la mesa).
2. Haz clic en su nombre: se abre su tabla por fase, con trades, R, vs. azar, vs. tramo, vs. trimestre, largos, cortos, monedas + y trimestres.
3. Un clic en una fila abre el informe **Todas las monedas** de esa fase y ese grupo, con lo ya corrido: no se recalcula nada.
4. **Abrir en «Armar»** (estrategias de la cocina) o **Cargar en la pestaña Avanzado** (reglas) la pone en la mesa, en la fase 1.

## Marcar una estrategia

1. Ábrela.
2. En **Estado** elige «candidata», «en prueba» o «descartada».
3. Escribe una **Nota**: «se guarda al salir del campo».

## El historial

[marcas app1-global-historial.png]
1. **Historial:** la vista.
2. **Las variantes:** «Variantes distintas probadas en la fase 1: N. Con muchas variantes, la mejor se ve bien por azar.»
3. **La tabla:** regla, marco y fecha, fase, trades, R medio y ventaja.

También:

- **Ver** abre la corrida en el Informe; **Armar** o **Regla** pone esa versión en la mesa.

## Mis órdenes

[marcas app1-global-ordenes.png]
1. **Mis órdenes:** la vista.
2. **El aviso:** son tus órdenes manuales de esta moneda, de todas las sesiones.

- Lista #, entrada, marco, lado, estado y R de cada orden del registro del Observador (sin las pendientes).
- Al elegir una, «el gráfico deja la fase y muestra el histórico completo, incluidas las fechas de las fases 2 y 3».
- **«Volver a la fase N»** tapa otra vez lo que no toca.

> [cuidado] Ver tus órdenes sobre las fechas de las fases 2 y 3 te muestra esas fechas. Hazlo cuando no estés por comprobar una estrategia en ellas.

## Errores comunes

- **«Resumiendo las corridas guardadas: N de M…»:** la primera vez la app resume el registro (cerca de una por segundo) y la lista sale incompleta. Se actualiza sola cada 4 segundos.
- **No encuentro una estrategia corrida en una sola moneda:** desmarca «solo las corridas en 2 monedas o más».
- **«No hay órdenes de BTCUSDT en el registro.»:** esa moneda no tiene órdenes manuales, o todas siguen pendientes.

## Cómo funciona por dentro

- Las corridas están en `runs.jsonl` y `runs/` de la carpeta `tester` del Observador; el resumen de Estrategias, en su `cache/run_stats_v5.json`.
- El estado y la nota de cada estrategia se guardan en `strategy_notes.json`, en la misma carpeta.
- El orden y los veredictos los arma `strategy_board.py`, sin Claude.
- Las corridas de motores anteriores no salen en el Historial, pero cuentan como variantes.

[ficha]
- Estrategias: ✓/✗ por fase (F1-F3) y grupo (S, N, A).
- Comprobación: fases 2 y 3, y cualquier fase de las monedas nuevas.
- Historial: «Ver» abre la corrida; las variantes de la fase 1 están arriba.
- Mis órdenes muestra fechas de las fases 2 y 3.
