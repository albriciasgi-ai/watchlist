---
id: app1.datos-orderflow
app: app1
pantalla: app1:inicio/datos-orderflow
tipo: referencia
titulo: El Panel Order Flow y el almacén de trades
capitulo: 11 · Datos
orden: 1
actualizado: 2026-12-04
captura: app1-global-fases-almacen.png
archivos:
  - PanelOrderFlow/panel.pyw
  - PanelOrderFlow/LEEME.md
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/footprint_store.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/MesaParts.jsx
---

De dónde salen los footprints, los Elementos OF y el order flow del backtesting global: los trades diarios de Bybit, bajados con el **Panel Order Flow** y guardados como un almacén por minuto y precio en la carpeta `OrderFlowData`.

El Panel Order Flow es un programa aparte (una ventana de Windows), no una pantalla de App 1: no tiene captura en este manual. Las capturas muestran dónde se nota el almacén dentro de App 1.

[marcas]
1. **La moneda** del backtesting global. Las que no tienen almacén de trades solo corren los elementos hechos con velas.
2. **Fase 1**, con sus fechas. Su tramo empieza donde empieza el almacén de la moneda (más 31 días de calentamiento).
3. **Fase 2.**
4. **Fase 3.** Una fase gris no se puede elegir: «El almacén de trades no cubre esta fase».

## Abrir el panel

1. Doble clic en el ícono **Panel Order Flow** del escritorio (tres velas), o en `Abrir panel.bat` o `panel.pyw` de la carpeta `PanelOrderFlow`.
2. Tiene dos pestañas: **Descargas de Bybit** y **Collector de App 9**.
3. Si ya está abierto, avisa «El panel ya está abierto en otra ventana.» y no abre otro.

> [nota] Cerrar la ventana no detiene ninguna descarga.

## Bajar los trades de una moneda

1. En **Descargas de Bybit**, elige la moneda en la tabla **Monedas** o escríbela en **Moneda:** (como en Bybit: `SOLUSDT`).
2. Opcional: **Desde (opcional):** el día más viejo que quieres, como AAAA-MM-DD. Vacío baja todo lo que publica Bybit.
3. Marca **Armar el almacén de App 1 al terminar** si quieres que App 1 la vea sola al acabar.
4. Pulsa **Descargar ahora**. Baja del día más nuevo al más viejo.

Con la moneda completa, **Descargar ahora** solo baja los días nuevos. Bybit publica el día anterior cerca de las 01:10 UTC (20:10 en Colombia).

Mensajes que puede dar:
- «Escribe el nombre de la moneda como en Bybit, por ejemplo SOLUSDT.»
- «La fecha va como AAAA-MM-DD, por ejemplo 2024-01-01. Déjala vacía para bajar todo.»
- «Bybit no publica trades diarios de … Revisa el nombre.»
- «… ya tiene todos los días. Bybit publica el día anterior cerca de las 01:10 UTC.»
- «Ya se está bajando … Detenla o agrega … a la cola.»

## Pausar, detener y la velocidad

- **Pausar:** termina el archivo en curso y espera. **Reanudar** sigue «en menos de 20 segundos».
- **Detener:** pregunta «La descarga termina el archivo que está bajando y se cierra. La cola también se detiene.» Termina el archivo y se cierra.
- **Detener ya:** corta en el acto. Solo se pierde el archivo a medias, que se vuelve a bajar la próxima vez.
- **Velocidad máxima:** 250 KB/s, 500 KB/s, 1 MB/s, 2 MB/s o Sin límite. Rige desde el siguiente archivo.

Pausar, Detener y la velocidad valen para todas las descargas a la vez (las guarda `control.json`).

## La cola

1. Escribe una moneda y pulsa **Agregar**; ▲ ▼ cambian el orden y **Quitar** la saca.
2. **Iniciar cola:** baja las monedas de `queue.txt` una tras otra y salta las que terminaron su última descarga.
3. **Detener cola:** la moneda actual sigue hasta terminar y después no empieza otra.

Con la cola activa, **Descargar ahora** queda apagado para no bajar dos monedas a la vez.

## Armar el almacén de App 1

1. Elige la moneda.
2. Pulsa **Armar almacén de App 1**. Corre `tools\build_store.py` (minuto × precio) y omite los días ya armados. Según el `LEEME.md` del panel, desde el 10/11/2026 arma también el almacén de flujo (delta dentro de cada minuto y órdenes agresivas).
3. App 1 ve los días nuevos sin reiniciar.

> [cuidado] Una moneda con menos de **60 días** de almacén cuenta como «sin almacén» en el backtesting global: solo corre los elementos de velas.

## Lo que se nota dentro de App 1

[marcas app1-global-almacen-avanzado.png]
1. **Marco de la regla.** En 1 día la regla corre sobre velas, aunque la moneda tenga almacén.
2. **Los elementos.** Sin almacén, los que no son de velas salen apagados y la ventana avisa «… no tiene almacén de trades: la regla corre sobre las velas guardadas y solo valen …».
3. **Monedas** donde correr la misma regla (las de siempre, las nuevas, todas, las acciones).
4. **Correr en estas monedas.** Las monedas que no pueden correrla dicen por qué (por ejemplo, «sin datos de esa fase»).

- **Footprints e indicador Order Flow** de la simulación manual: salen del almacén, cortados en la hora simulada. Si no se puede leer: «Order Flow: no se pudo leer el almacén de trades».
- **Elementos OF:** igual, «Elementos OF: no se pudo leer el almacén de trades».
- **La cocina:** sin almacén, los bloques de order flow dicen «sin almacén de trades» y no cuentan. Con cobertura parcial: «El almacén de trades cubre el N % de estas velas: en el resto, los bloques de order flow no cuentan.»
- **Filtro CVD a favor:** con almacén usa la delta real; sin él, o en 1D, la estima por dónde cerró cada vela.

## Errores comunes

- **«No hay datos de esa fase para este símbolo»** al correr: el almacén (o las velas) no cubre al menos 30 días de esa fase.
- **Bajé los trades y App 1 no ve nada:** falta **Armar almacén de App 1**. Bajar solo deja los `.tape`.
- **Los días de hoy no salen en App 1:** la simulación y el probador usan solo días oficiales de Bybit. Los días de la nube (`live/store`) solo los usa la suite.
- **Un ⚠ en Step** del Collector de App 9: el step es 1 % o más del precio; el footprint no se puede leer.

## Cómo funciona por dentro

- **Carpetas** dentro de `OrderFlowData` (la cambia `ORDERFLOW_DATA` en el panel y `ORDERFLOW_STORE` en App 1):
  - `tape/<MONEDA>/<AAAA>/<MONEDA>_<día>.tape`: los trades de cada día;
  - `store/<MONEDA>/<AAAA>/<MONEDA>_<día>.npz`: por minuto y precio, compra, venta y trades (lo lee `footprint_store.py`);
  - `flow/…`: delta dentro del minuto y órdenes, para los elementos «que necesitan el almacén de flujo»;
  - `live/…`: los días recientes armados con la nube y el PC (`sync_nube.py`). App 1 no los usa: `ORDERFLOW_USE_LIVE` viene en 0.
- **Cobertura:** `GET /api/orderflow/coverage/{moneda}` da el primer día, el último y cuántos hay.
- **Fases:** empiezan en el primer día del almacén más 31 días (los umbrales piden 30 días previos) y se cortan el 2024-01-01 y el 2025-07-01. Una fase con menos de 30 días no está disponible.
- **Sin almacén** (menos de 60 días, `MIN_STORE_DAYS`): las fases salen del caché de velas de App 1 (`backend/backtesting_cache`).
- Cada día se verifica contra el original y queda anotado en `manifest` antes de borrar el archivo crudo: ningún día se pierde ni se repite.
- Registro de procesos del panel: `%LOCALAPPDATA%\PanelOrderFlow\salidas`; errores del panel: `panel_errores.txt` en la misma carpeta. Cada moneda tiene su pestaña **Errores y días para revisar**.

[ficha]
- Panel Order Flow: un programa aparte; baja los trades de Bybit y arma el almacén.
- Bajar no basta: **Armar almacén de App 1**.
- Menos de 60 días de almacén = la moneda corre solo con velas.
- App 1 usa solo días oficiales; Bybit los publica cerca de las 01:10 UTC.
