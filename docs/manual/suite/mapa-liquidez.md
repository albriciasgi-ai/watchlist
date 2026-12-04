---
id: suite.mapa-liquidez
app: suite
pantalla: suite:mapa
tipo: referencia
titulo: El mapa de liquidez
capitulo: 11 · Mapa de liquidez
orden: 1
actualizado: 2026-12-04
captura: suite-mapa.png
archivos:
  - 12.AltagraciaTradingSuite/web/src/LiquidityMapView.jsx
  - 12.AltagraciaTradingSuite/server/book_recorder.py
  - 12.AltagraciaTradingSuite/server/book_levels.py
  - 12.AltagraciaTradingSuite/server/book_defense.py
---

El libro completo de Bybit que la suite graba, dibujado detrás de las velas: dónde esperaba la liquidez en cada precio y cuánto tiempo. Va en su propia pestaña, sin los indicadores del gráfico principal. Solo para mirar.

[marcas]
1. **Moneda y marco** (1m a 4h).
2. **Capas ▾:** qué se muestra (mapa, colores, niveles, defensa, ladder, cinta).
3. **Filtro:** de «todo» a 100 %: deja solo lo grande.
4. **El mapa** detrás de las velas: compra en un color, venta en otro.
5. **El ladder** y **la cinta**, a la derecha. Ver [El ladder y la cinta](pagina:suite.ladder-cinta).

## Abrir el mapa

1. En el gráfico principal, pulsa **Mapa**. Se abre en otra pestaña con esa moneda y ese marco: «este gráfico no cambia».
2. Mientras no elijas otra moneda u otro marco aquí, **sigue al gráfico principal**.
3. También: **Más › Mapa de liquidez** (en esta pestaña) o el menú Pestañas.

Con las pestañas 2 a 5 ocupadas: «Las pestañas 2 a 5 están abiertas: cierra una para abrir el mapa».

## Las capas

[marcas suite-mapa-capas.png]
1. **Mapa:** «Solo la sostenida» (con sus minutos: 5 min a 4 h, 30 de fábrica) o «Toda la liquidez».
2. **Colores:** «Compra y venta» (de fábrica) o «Una escala».
3. **Niveles** y sus minutos (≥ 15 min a ≥ 4 h, 30 de fábrica).
4. **Defensa de zona**, **Ladder** y **Cinta de operaciones grandes.**
5. **Seguir al gráfico principal** (solo en las pestañas 2 a 5).

- **Solo la sostenida:** lo que estuvo los últimos N minutos hasta el cierre de cada vela, sin lo que aparece y desaparece.
- **Toda la liquidez:** el promedio de la vela.
- **Compra y venta:** cada lado en su color; así se ve un soporte que pasa a resistencia. **Una escala** las suma.

## Los niveles sostenidos

- Solo lo **grande** que esperó en el libro al menos los minutos elegidos, verde la compra y rojo la venta.
- Cómo terminó: **●** consumido (el precio llegó cuando se fue), **×** retirado (se fue sin que llegara), **✕ grande** «retiro cerca» (se retiró con el precio a media ATR de 15m o menos). Los que siguen llevan su USD, cuánto llevan y sus toques.
- Retirarse lejos del precio es lo normal del libro: lo que importa es el retiro cerca.

## La defensa de zona

Qué hizo la liquidez cuando el precio llegó a tus líneas y rectángulos de esa moneda, y a zonas automáticas (POC, VAH y VAL del día anterior, FVG de 1h abiertos y niveles del journal).

- Un círculo en cada llegada, con su letra: verde **D** defensa y **A** absorción; ámbar **B** barrido y **R** retiro y rebote; rojo **X** retiro y cruce y **C** consumida; gris **…** en curso.
- **Pasa el mouse por una letra** para ver su detalle: cuánto quedó de la liquidez al llegar, lo negociado y su antigüedad.
- Las zonas a 2 ATR o menos del precio llevan una **marca chica en el borde derecho** («DX ◂», «POC ◂»…). Al pasar el mouse muestra su estado antes de que llegue: lo que hay de su lado contra hace 30 minutos, su antigüedad y a cuántas ATR está.

## La fila de arriba

Cada capa pone una ficha corta arriba a la izquierda: «Mapa 30 min» con sus colores, «Niveles ≥ 30 min», «Defensa 12/31» (cuántas visitas aguantaron) y «Liq. HL». Al pasar el mouse por una ficha con **ⓘ** sale su explicación completa (las letras de la defensa, los símbolos de los niveles). Si algo falla o está cargando, la ficha lo dice sin pasar el mouse.

> [cuidado] Ni los niveles, ni la defensa, ni el mapa están validados contra el azar. Son para mirar, no señales.

## Errores comunes

- **El mapa sale vacío:** no hay libro grabado de esa moneda o de ese tiempo. Se graba solo con la suite abierta (o en la nube) y desde el 13/11. Revisa en [Activos](pagina:suite.activos) que su **Libro** esté encendido.
- **Cambié de moneda y ya no sigue al principal:** elegir aquí otra moneda u otro marco apaga «Seguir al gráfico principal». Enciéndelo en Capas.
- **Mover un dibujo aquí:** no se puede; los dibujos se ven pero no se mueven ni se borran.

## Cómo funciona por dentro

- **Grabación** (`server/book_recorder.py`): el libro completo por WebSocket (`orderbook.full`), cambios cada 200 ms, con una foto REST al conectar. Solo los niveles a ±20 % del precio en memoria.
- **Archivos** en `OrderFlowData/live/book/<MONEDA>/<año>/`: cada segundo en cubos de ~0.01 % del precio hasta ±0.8 % (`.bks`) y cada minuto en cubos de ~0.03 % hasta ±5 % (`.bkm`). El mapa usa el de minutos.
- **Nube:** el collector graba el libro todo el día y guarda 7 días; la suite baja cada 10 minutos lo que el PC no tiene, a `OrderFlowData/live/book_cloud`.
- **Peso medido** (13/11, 20 monedas): unos 200 MB por día; BTC unos 20 MB.
- **Nivel grande:** el USD del cubo pasa el percentil 95 de su lado a ±2 % y es 3 veces su mediana; sigue mientras tenga la mitad de lo del principio.
- **Desde el 27/11** cada minuto guarda también el lado que el precio cruzó dentro del minuto; lo grabado antes no tiene ese lado junto al precio.
- Rutas: `/api/book/heatmap/{moneda}`, `/api/book/levels/{moneda}`, `/api/book/defense/{moneda}`, `/api/book/status`. `SUITE_BOOK=0` apaga la grabación.

[ficha]
- Botón «Mapa» del gráfico: otra pestaña, misma moneda y marco.
- Sostenida: solo lo que se quedó N minutos.
- Niveles: ● consumido, × retirado, ✕ retiro cerca.
- Defensa: D, A verdes; B, R ámbar; X, C rojas.
- El detalle de cada letra, zona o ficha: al pasar el mouse.
- Nada validado contra el azar: solo para mirar.
