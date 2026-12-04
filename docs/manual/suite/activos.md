---
id: suite.activos
app: suite
pantalla: suite:monedas
tipo: referencia
titulo: Activos: qué se guarda de cada moneda
capitulo: 03 · Watchlist y scanner
orden: 3
actualizado: 2026-12-04
captura: suite-activos.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/CoinsView.jsx
  - 12.AltagraciaTradingSuite/web/src/StockAssets.jsx
  - 12.AltagraciaTradingSuite/server/coins.py
---

Una fila por moneda con todo lo que la suite guarda de ella: si está en la suite, qué se graba en este PC, su historia descargada, lo que ocupa y si la vigila el Swing. Se abre con **Más › Activos**. Nada de lo guardado se borra desde aquí.

[marcas]
1. **Mercado:** Cripto (las monedas de Bybit) o Acciones (las de EE. UU. del registro).
2. **Cuatro recuadros:** cuántas hay en la suite, qué se graba, cuánto escriben por día y la historia que se está bajando.
3. **Agregar a la suite:** la moneda, qué grabar y si bajar su historia.
4. **La tabla:** una fila por moneda, con sus casillas y botones.

## Agregar una moneda

1. Escribe la moneda (ej: LINKUSDT).
2. Marca lo que se graba en este PC: **Trades** (footprints recientes y cinta), **Libro** (mapa de liquidez y ladder) y **Hyperliquid** (sus liquidaciones). De fábrica, las tres.
3. **Bajar su historia:** los trades de Bybit desde que cotiza, para el almacén. De fábrica, marcada.
4. **Agregar a la suite…** La confirmación dice qué se graba y: «El libro ocupa de 4 a 21 MB por día.»
5. Confirma. Sale «LINK quedó en la suite.» y, si pediste la historia, cuántos días faltan y desde cuándo.

La moneda se comprueba en Bybit antes de agregarla. Desde el scanner, «Agregar a la suite…» abre este formulario con la moneda puesta.

> [cuidado] La historia «puede tardar horas y ocupar varios GB. Se baja una moneda a la vez y sigue aunque cierres la suite.»

## La tabla

- **En la suite:** «Quitar» la saca de la Watchlist y del gráfico. Las de abajo («Fuera de la suite: con algo guardado o en otra lista») tienen «Agregar…».
- **Trades, Libro, Hyperliquid:** una casilla cada una. **Encender** graba al instante; **apagar** vale al reiniciar la suite, y pide confirmar: «Se deja de grabar al reiniciar la suite. Lo ya grabado queda.»
- **Por día:** lo que escriben su libro y su cinta, promedio de sus últimos 3 días.
- **Almacén:** la casilla lo tiene al día con los días oficiales de Bybit (cada 6 h). Botones: **Bajar la historia…**, **Seguir bajando…** o **Sacar** (de la espera).
- **En el disco:** su almacén más lo grabado en vivo.
- **Swing:** si el Swing del servidor la vigila. Al menos una moneda tiene que quedar: «El Swing vigila al menos una moneda: agrega otra antes de quitar esta».
- **Nube, App 1, DX, Bot:** se muestran como están; no se cambian aquí. «Bot» dice si está configurada en el bot (`?` si el bot no respondió).

## Bajar o detener una historia

1. En la fila, **Bajar la historia…** y confirma.
2. Arriba aparece **Descargas de la historia** con el avance y **Detener**.
3. Detener «Termina el día que está bajando y se cierra, como «Detener» del panel de Order Flow. Las que esperan se cancelan. Se puede seguir después.»

Al terminar una descarga, el almacén se arma solo («Armando el almacén de …»).

- «La cola del panel de Order Flow está activa: lo pedido aquí espera a que termine.»
- «Las descargas están en pausa desde el panel de Order Flow.»
- Si este servidor no puede bajar nada: «Desde aquí no se baja ni se arma nada: …».

## Acciones

Con **Acciones** (1) la tabla es la del registro de acciones: el núcleo (todos sus trades y quotes, con Lee-Ready) y las demás (solo velas de 1 minuto). Ver [Acciones en diferido](pagina:suite.acciones).

- **Bajar 30 días… / Bajar 60 días…:** la historia del núcleo. «Bajar 60 días con el núcleo de 20 toma unas 17 horas.»
- **Historia para el probador de App 1:** un periodo largo de unas acciones.
- Pasar una acción al núcleo o sacarla cambia lo que baja el minuto a minuto: pide confirmar.

## Errores comunes

- **Apagué el libro y sigue grabando:** se deja de grabar al reiniciar la suite (bandeja › Reiniciar).
- **«Quitar» no libera espacio:** no borra nada; lo grabado se conserva.
- **El recuadro «Se graban en este PC» dice —:** ese grabador no corre en este servidor; al pasar el mouse dice por qué.

## Cómo funciona por dentro

- La lista de la suite está en `data/symbols.json`; lo elegido de cada moneda, en `data/coins.json` (una moneda sin entrada graba todo). Con `coins.json` ilegible se graba todo y no se puede cambiar nada hasta arreglarlo. Lo grabado en vivo, en `OrderFlowData/live` (el libro en `live/book/<MONEDA>/`).
- La historia se baja con las herramientas del panel de Order Flow, una moneda a la vez, con su límite de velocidad.
- La pantalla se lee cada 10 s. Lo elegido (Cripto o Acciones) se guarda por pestaña (`suite_activos_N`).
- La nube (Northflank) y App 1 no cambian con nada de aquí.

[ficha]
- Agregar: moneda + Trades, Libro, Hyperliquid + historia.
- Encender graba ya; apagar, al reiniciar.
- Quitar no borra nada.
- La historia: horas y GB; una moneda a la vez.
- El libro: de 4 a 21 MB por día por moneda.
