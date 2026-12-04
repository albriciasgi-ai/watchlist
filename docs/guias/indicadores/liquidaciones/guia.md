---
titulo: Liquidaciones
subtitulo: El indicador Liquidaciones: dónde se liquidó mucho dinero en los últimos 30 días, de qué fuente sale cada dato y cuándo se conoce, cómo se arman las zonas, cómo fijar la liquidación de una vela y lo que se ha medido.
cubre: Guía 8 de 10 · Indicador: Liquidaciones (zonas y velas fijadas). Con una nota sobre las liquidaciones de Hyperliquid de la suite.
archivo: GUIA_LIQUIDACIONES.pdf
actualizado: 2026-12-04
---

# Qué es una liquidación

Cuando una posición apalancada pierde su margen, el exchange la **cierra a la fuerza** con una orden a mercado: es una **liquidación**.

- Un **largo** liquidado se cierra **vendiendo**: pasa cuando el precio **baja**.
- Un **corto** liquidado se cierra **comprando**: pasa cuando el precio **sube**.
- Muchas liquidaciones juntas empujan el precio en la misma dirección y pueden liquidar a otros: una **cascada**. La caída del 10 de octubre de 2025 fue una.

El indicador dibuja **dónde ya ocurrieron** liquidaciones grandes. No es un mapa de dónde «están» los stops de otros (eso es un modelo; lo que se dibuja aquí son eventos).

> [clave] Las zonas sirven para **estar alerta a un barrido violento** en ese precio, no como entrada ni como imán.

# De dónde salen los datos

Cuatro fuentes, **nunca mezcladas**. La «Automática» (de fábrica) usa, en cada fecha, la primera que la cubre:

| Fuente | Qué cubre | Se conoce | BTC desde |
|---|---|---|---|
| **MarginPad** | Todo el mercado, precio real por día | Al cerrar el día UTC | 30 días atrás (la más reciente) |
| **Coinalyze** | Todo el mercado (11 de 26 perpetuos de BTC), por intervalo, sin precio | Al cerrar su intervalo | Diario desde 07/2021; 12 h desde 10/2024; 4 h desde 03/2026; 1 h desde 09/2026; 15 min desde 10/2026 |
| **Binance Coin-M** | Un mercado, eventos con hora | Al momento | 25/06/2023 a 14/10/2024 |
| **Bitfinex** | Un mercado pequeño, eventos con hora | Al momento | Tramos de 2021, 2023 y 2024 |

- Los archivos están en `OrderFlowData/liquidations/`, uno por fuente; los arma `backend/liq_update.py` (solo agrega).
- **Nada del futuro:** el backend nunca entrega una liquidación conocida después de la hora simulada. MarginPad se conoce al cerrar el día; Coinalyze, al cerrar su intervalo.
- Coinalyze suma unas **18 veces** lo de Binance Coin-M: un mercado solo no ve el todo.

# Las zonas

[captura caida.png recorte=200,40,1166,728 pie=«BTCUSDT 1h, simulación iniciada el 11/10/2025: las zonas de liquidación cerca del precio después de la caída.»]

## Cómo se arman

1. Las liquidaciones de los últimos **30 días** se suman en un **histograma por precio**, en franjas de **0.1 %**, suavizado.
2. Cada **pico** es una zona de hasta 3 franjas. Su línea va en la franja con más dinero.
3. Se muestran **3 por lado**, las mayores, a menos de **6 %** del precio, con al menos el **5 %** del tamaño de la mayor y **0.25 %** de espacio entre ellas. Las que tienen el precio adentro salen siempre.
4. Una zona **nace** cuando junta la mitad de su dinero: antes no existe.

## Cómo se ven

- **Rosada:** se liquidaron **largos** (el precio bajó hasta ahí). **Celeste:** **cortos**.
- **Más opaca, más dinero:** la opacidad es la raíz de su parte de la mayor de la ventana (35 % la mayor).
- **Etiqueta donde nace:** el monto y la edad, «L 85.2M · 2d».
- **Cruzada:** el precio salió de la zona con un cierre y después pasó su borde contrario. Queda a media opacidad, punteada, con «cruzada»; no se borra (sigue sirviendo de referencia).
- **▲ / ▼:** zonas fuera de la vista, con la distancia a la más cercana («▲ 2 zonas · 3.4 %»).
- **Arriba a la izquierda:** la fuente, la ventana y los avisos («datos desde …», «sin datos en esta fecha …»).

[captura normal.png recorte=200,40,1166,728 pie=«Un día sin cascada (5 de marzo de 2026): zonas más chicas y de los dos lados.»]

[captura lejos.png recorte=200,40,1166,728 pie=«En 4h: la ventana sigue siendo de 30 días; se ven las zonas de todo el mes.»]

# Fijar las liquidaciones de una vela

Para guardar un nivel grande de hace meses, que suele volverse soporte o resistencia:

1. Con el indicador encendido y **4 px o más** por vela, haz clic en el **máximo** o el **mínimo** de una vela cerrada.
2. En el menú de niveles marca «Fijar liq. del máximo» o «Fijar liq. del mínimo».
3. Queda una franja **ámbar** desde esa vela hasta hoy, con lo liquidado en su mecha: «Vela 1h · Coinalyze: C 4.0M + L 1.1M · rango 0.24 %».

- Cuenta **la mecha** del lado elegido, del cuerpo al extremo, a lo sumo **0.5 %** del precio («(tope)» si era más larga).
- Mientras el día de la vela no cierra (UTC), dice «parcial».
- La vela sigue fijada en todos los marcos hasta que la sueltes.

# Los ajustes

[captura ajustes.png recorte=281,48,804,904 ancho=72% pie=«El modal de Liquidaciones.»]

| Grupo | Ajuste | De fábrica |
|---|---|---|
| Zonas | Por lado | **3** (1 a 8) |
| | Distancia máxima / espacio mínimo | **6 %** / **0.25 %** |
| | Ventana | **30** días (1 a 90) |
| | Ancho de franja / tamaño mínimo | **0.1 %** / **5 %** de la mayor |
| Qué se muestra | Largos y cortos, monto y edad, aviso de zonas fuera de la vista | encendidos |
| | Opacidad de la mayor | 35 % |
| Velas fijadas | Ofrecer máximo y mínimo al hacer clic, mostrarlas | encendidos |
| | Alto máximo de la mecha | 0.5 % |
| Datos | Fuente | Automática |

- Se guardan por moneda (`liquidations_settings_<moneda>`); las velas fijadas, en `liquidation_pins_<moneda>`.
- **Restablecer** no suelta las velas fijadas.

# Lo medido

| Qué | Resultado |
|---|---|
| ¿Las zonas de Coinalyze coinciden con las de todo el mercado (MarginPad)? | Sí: **76 %** de las zonas (azar 33 %), 86 % solo con el diario, el mismo lado en 97-100 %. |
| Coinalyze contra Binance Coin-M | 56 % (azar 37 %). |
| Bitfinex contra Coinalyze (febrero 2024) | 50 % (azar 30 %), pero su lado es como el azar (48 %). |
| ¿Las velas violentas encuentran los barridos reales? | Cerca de la mitad (`research/liq/sweep_check.py`). |
| Zonas como entrada | **Sin validar** contra el azar. |
| Elementos de liquidaciones de la galería 5 | Revisados por ti y afinados (motor 11); como señal, sin ventaja medida. |

> [medido] Lo que se comprobó es la **calidad de la fuente**, no que las zonas sirvan para entrar. Úsalas para saber dónde puede haber un barrido.

# La suite: Hyperliquid

En la suite hay además **Liquidaciones Hyperliquid**, que solo enciende el gráfico principal de la suite: franjas como las de este indicador, con las liquidaciones de Hyperliquid que graba la suite (y su copia en la nube). App 1 no tiene esos datos.

# Errores comunes y ficha

- **«No sale nada»:** la fecha queda fuera de toda fuente. Para BTC, Coinalyze empieza el 01/07/2021.
- **«Sin datos cargados para BTCUSDT»** en el modal: la moneda no tiene archivos; se actualizan con `liq_update.py`.
- **«El clic no ofrece fijar la vela»:** menos de 4 px por vela, la vela en formación, o la opción apagada.
- **«Dos fuentes dan montos distintos»:** nunca se mezclan; cada una ve una parte distinta del mercado.

| | |
|---|---|
| Colores | Rosado: largos liquidados; celeste: cortos; ámbar: vela fijada |
| Zonas | 3 por lado, a menos de 6 %, ventana de 30 días, franjas de 0.1 % |
| Fuente | Automática (MarginPad, Coinalyze, Coin-M, Bitfinex), sin mezclar |
| Sin futuro | Cada dato se conoce al cerrar su día o su intervalo |
| Lo medido | La fuente coincide con el mercado (76 %); como entrada, sin validar |
