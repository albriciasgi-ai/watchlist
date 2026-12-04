---
titulo: El libro de órdenes
subtitulo: Mapa de liquidez, Niveles sostenidos y Defensa de zona: lo que la suite graba del libro completo de Bybit, cómo lo dibuja detrás de las velas, cómo leerlo y lo que se ha medido.
cubre: Guía 10 de 10 · Indicadores de la pestaña «Mapa» de la suite: Mapa de liquidez, Niveles sostenidos y Defensa de zona. Solo en la suite.
archivo: GUIA_EL_LIBRO.pdf
capturas: Capturas de la pestaña «Mapa» de la suite (la página «Tiempo real» de la app 15), con el libro de Bybit que grabó la suite.
actualizado: 2026-12-04
---

# Qué es el libro y qué graba la suite

El **libro de órdenes** es la lista de órdenes límite que esperan en cada precio: compras abajo del precio, ventas arriba. Cuando una orden a mercado llega, se come la liquidez del libro.

La suite graba el **libro completo** de Bybit (no solo los 50 niveles que muestra el exchange) y lo dibuja detrás de las velas. App 1 no tiene estos indicadores: no hay libro grabado de sus fechas.

- **Grabación** (`server/book_recorder.py`): el libro completo por WebSocket (`orderbook.full`), los cambios cada 200 ms y una foto REST al conectar. En memoria, los niveles a ±20 % del precio.
- **Archivos** en `OrderFlowData/live/book/<MONEDA>/<año>/`:
  - cada **segundo**, en cubos de ~0.01 % del precio, hasta ±0.8 % (`.bks`);
  - cada **minuto**, en cubos de ~0.03 %, hasta ±5 % (`.bkm`). El mapa usa estos.
- **Nube:** el collector graba el libro todo el día y guarda 7 días; la suite baja cada 10 minutos lo que al PC le falta (`live/book_cloud`).
- **Desde cuándo:** el 13/11/2026. Unos 200 MB por día para 20 monedas; BTC unos 20 MB.

> [cuidado] El libro **cambia sin parar**: del 97.6 % al 99.8 % de lo que se ve se cancela antes de negociarse. Lo que se dibuja es lo que **esperaba**, no lo que se iba a negociar.

# La pestaña «Mapa»

[captura vista.png pie=«BTCUSDT 15m, el 4/12/2026 de madrugada, en una copia aislada de la suite que lee el libro grabado: mapa sostenido 30 minutos, niveles y defensa de zona, sin el ladder ni la cinta.»]

[marcas]
1. **Capas ▾:** qué se dibuja (capítulo 3 a 5).
2. **Filtro:** de «todo» hasta 100 %: deja solo la liquidez más grande.
3. **Leyenda del mapa:** «sostenida 30 min», azul la compra y naranja la venta.
4. **Leyenda de los niveles:** «≥ 30 min», ● consumido, × retirado, ✕ retiro cerca.
5. **Leyenda de la defensa:** las letras y cuántas zonas aguantaron («aguantaron 2 de 10»).
6. **Una visita a una zona:** el círculo con la letra (aquí C, consumida) y su etiqueta.
7. **Una zona a menos de 2 ATR**, antes de que el precio llegue: lo que hay de su lado.
8. **Un nivel retirado** (×): se fue del libro sin que el precio llegara.

- Se abre con el botón **Mapa** del gráfico principal (otra pestaña, la misma moneda y marco), o con **Más › Mapa de liquidez**.
- Mientras no elijas otra moneda o marco aquí, **sigue al gráfico principal**.
- A la derecha van el **ladder** y la **cinta**; en esta guía están apagados (no son indicadores; ver el manual de la suite).

## Las capas

[captura capas.png recorte=0,0,1366,420 pie=«El menú Capas.»]

| Capa | Opciones | De fábrica |
|---|---|---|
| Mapa | «Solo la sostenida» (5 min a 4 h) o «Toda la liquidez» | sostenida, **30 min** |
| Colores | «Compra y venta» o «Una escala» | compra y venta |
| Niveles | ≥ 15 min a ≥ 4 h | encendidos, **≥ 30 min** |
| Defensa de zona | | encendida |
| Ladder y cinta | | encendidos |

# Mapa de liquidez

## Toda la liquidez o solo la sostenida

[captura mapa-toda.png recorte=0,40,1366,630 pie=«Toda la liquidez: el promedio de cada vela. Las franjas que siguen al precio a distancia fija son de los creadores de mercado.»]

[captura mapa-sostenida.png recorte=0,40,1366,630 pie=«Solo la sostenida 30 minutos: lo mismo sin lo que aparece y desaparece. Quedan las zonas donde alguien esperó de verdad.»]

- **Toda la liquidez:** cada celda es el USD promedio que hubo en ese precio durante la vela.
- **Solo la sostenida N minutos:** el USD que estuvo **todos** los últimos N minutos hasta el cierre de la vela. Quita las órdenes que entran y salen (los creadores de mercado, las carnadas).
- **Compra y venta:** cada lado en su color (azul y naranja, los del interés abierto del estilo). Así se ve una zona de compra que, cuando el precio la cruza, pasa a ser de venta.
- **El filtro** deja transparente lo de poco valor: subirlo muestra solo los muros.

## Cómo lo calcula

- `GET /api/book/heatmap/{moneda}` (`book_heatmap.py`), en modo «toda» o «sostenida» de N minutos, con un byte por celda.
- Una columna por vela y una fila por precio, estirada sin suavizar detrás de las velas.
- Se pide con margen (el doble del rango a la vista) y la última vela cada 30 segundos.

# Niveles sostenidos

[captura niveles.png recorte=0,40,1366,630 pie=«Los niveles sostenidos 30 minutos o más, sobre el mapa: verde la compra, rojo la venta; tenues hasta que se supo que eran sostenidos.»]

Como los *DOM Levels* de ATAS, pero solo lo **grande** que esperó al menos N minutos, y diciendo cómo terminó.

- **Nivel grande:** el USD de un cubo pasa el **percentil 95** de su lado a ±2 % del precio y es **3 veces** su mediana. Sigue mientras tenga la mitad de lo que tenía al principio.
- **El dibujo:** una línea en su precio, verde la compra y roja la venta. **Tenue** desde que empezó hasta que se supo que era sostenido (N minutos después) y **firme** desde ahí.
- **Cómo terminó:**
  - **●** consumido: el precio llegó y se negoció contra él;
  - **×** retirado: se fue sin que el precio llegara;
  - **✕ grande «retiro cerca»:** se retiró con el precio a **media ATR de 15m** o menos. Se parece a una carnada.
- **Los que siguen** llevan su etiqueta en el borde derecho: USD promedio, cuánto llevan y los toques en que siguió.

> [nota] Retirarse **lejos** del precio es lo normal del libro: el 85 % de los muros se van así. Lo que llama la atención es el **retiro cerca**: solo el 3 %.

# Defensa de zona

[captura defensa.png recorte=0,40,1366,630 pie=«La defensa de zona: cada llegada del precio a una zona, con su letra, y la etiqueta de la última visita.»]

Qué hizo la liquidez **cuando el precio llegó** a una zona. Las zonas son:

- **las tuyas:** las líneas horizontales (su precio ± 0.05 %) y los rectángulos (hasta 1.5 % de alto) que dibujaste en esa moneda;
- **automáticas:** el POC, el VAH y el VAL del perfil del día anterior, los FVG de 1h abiertos, los niveles elegidos en el journal y los order blocks de la Estructura SMC en 1h.

## La regla de una visita (`book_study.py`)

- **Llega:** el precio estuvo al menos **1/4 de ATR de 15m** lejos y toca la zona.
- **Aguantó** si se aleja **1/2 ATR** antes de pasarla por 1/4 ATR; si no, **la cruzó**.
- Mide lo que había en la zona **al acercarse** y **al llegar** (libro de cada segundo), lo **negociado** contra ese lado (trades exactos) y la **antigüedad** de esa liquidez.

## Las letras

| Letra | Patrón | Cuándo |
|---|---|---|
| **D** verde | Defensa | Aguantó, sin perforarla, con la liquidez todavía ahí, y se negoció menos de lo que había. |
| **A** verde | Absorción | Aguantó con la liquidez ahí y **se negoció tanto o más** de lo que había: alguien la reponía. |
| **B** ámbar | Barrido | Aguantó, pero el precio **la perforó** antes de volver (una límite ahí se habría llenado). |
| **R** ámbar | Retiro y rebote | Aguantó aunque **se fue la mitad o más** de la liquidez al llegar. |
| **X** rojo | Retiro y cruce | La cruzó **después de que se retiró** la liquidez. |
| **C** rojo | Consumida | La cruzó **con la liquidez ahí**: se la comieron. |
| **…** gris | En curso | Todavía no se resolvió. |

- La etiqueta de la última visita de cada zona dice cuánto quedó al llegar («quedó 134 %»), lo negociado («negoc. 54M») y la antigüedad.
- Las zonas a **2 ATR** o menos, antes de que el precio llegue, dicen en el borde derecho lo que hay de su lado **contra hace 30 minutos**.

# Lo medido

Estudio del 27/11/2026 con 14 días de libro de 23 monedas (`OrderFlowData/research/libro/2026-11-27/`). Un solo régimen: BTC bajó 12 % en esos días.

| Qué | Resultado |
|---|---|
| ¿Aguantan más las zonas del perfil y los FVG que un precio al azar del mismo ancho? | **No**, ni a 1/2 y 1/4 ATR de 15m ni a 2 y 1 ATR. |
| ¿La cantidad de liquidez esperando predice si la zona aguanta? | **No.** |
| Muros sostenidos | El 85 % se retira lejos del precio y solo el 3 % cerca. Cuando el precio llega, el muro sigue ahí y **se consume**: aguantan menos que el azar (2 h: 16.9 % contra 24.8 %). |
| Desequilibrio de compra y venta junto al precio | Predice **segundos**: 12 % de correlación a 1 s, 6 % a 1 min, cero a 15-60 min. Vale 0.1-0.4 puntos básicos contra 4-11 de costo. |
| AB, BL y LD de Elementos OF (del libro) | Sin dirección contra el azar. |
| Libro delgado | Avisa movimiento, pero casi todo lo dice ya la volatilidad reciente. |

> [medido] El libro sirve para la **ejecución** (dónde poner una límite, qué hay junto al precio) y para el **contexto**, no como señal de dirección de 15 minutos a 4 horas. Ni el mapa, ni los niveles, ni la defensa están validados contra el azar.

> [cuidado] Lo grabado antes del 27/11 tiene un defecto: cada minuto anclaba los cubos al precio de su apertura, y con el precio en movimiento quedaba sin grabar parte de lo junto al precio (85 a 91 % de los segundos en BTC). Lo lejano y los muros no se afectan. Está corregido desde el 27/11.

# Trampas, errores comunes y ficha

> [trampa] **Sostenido no quiere decir firme:** un muro que esperó horas igual se retira en un segundo; el 85 % lo hace.

> [trampa] **Lo dibujado se supo después:** un nivel sostenido 30 minutos se dibuja tenue desde su inicio, pero solo se supo a los 30 minutos.

> [trampa] **Las zonas anchas «aguantan» más por geometría:** comparar siempre contra un precio al azar del mismo ancho.

## Errores comunes

- **«El mapa sale vacío»:** no hay libro grabado de esa moneda o de ese tiempo. Se graba con la suite abierta o en la nube, desde el 13/11; revisa en **Activos** que su **Libro** esté encendido.
- **«Dejó de seguir al gráfico principal»:** elegiste otra moneda o marco aquí. Enciende «Seguir al gráfico principal» en Capas.
- **«No veo mis zonas en la defensa»:** la línea o el rectángulo es de otra moneda, o el rectángulo pasa de 1.5 % de alto.

## Ficha

| | Mapa | Niveles sostenidos | Defensa de zona |
|---|---|---|---|
| Qué muestra | La liquidez que esperaba en cada precio | Los muros grandes que esperaron N minutos | Qué hizo la liquidez al llegar el precio |
| De fábrica | Sostenida 30 min, compra y venta | ≥ 30 min | Tus dibujos y zonas automáticas |
| Signos | Azul compra, naranja venta | ● consumido, × retirado, ✕ retiro cerca | D A verdes, B R ámbar, X C rojas |
| Lo medido | No predice dirección | Se consumen más que el azar | Sin validar |
| Ruta | `/api/book/heatmap` | `/api/book/levels` | `/api/book/defense` |
