---
id: app1.ind-liquidaciones
app: app1
pantalla: app1:manual/indicadores
tipo: referencia
titulo: El indicador Liquidaciones (zonas y velas fijadas)
capitulo: 04 · Indicadores
orden: 7
actualizado: 2026-12-04
captura: app1-ind-liquidaciones.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/LiquidationsIndicator.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/liquidationZones.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/liquidationPins.js
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/LiquidationsSettings.jsx
---

**Liquidaciones** dibuja cerca del precio las zonas donde se liquidó mucho dinero en los últimos 30 días.
Sirven para estar alerta a un barrido violento, no como entrada ni como imán. De dónde salen los datos y qué fechas cubren: [Las liquidaciones: fuentes, cobertura y actualización](pagina:app1.datos-liquidaciones).

[marcas]
1. **Indicadores:** marca **Liquidaciones** (viene apagado); su ícono de ajustes abre el modal.
2. **Las zonas sobre las velas,** con su etiqueta y, arriba a la izquierda, la fuente y la ventana.

Lo que se ve en el gráfico:

- **Una zona:** rosada si se liquidaron largos (el precio bajó hasta ahí), celeste si fueron cortos; una línea en la franja con más dinero.
- **Su etiqueta** donde nace: el monto y la edad, como «L 85.2M · 2d»; «cruzada» si el precio ya la atravesó.
- **▲ / ▼:** zonas elegidas que quedan fuera de la vista, con la distancia a la más cercana («▲ 2 zonas · 3.4%»).
- **Arriba a la izquierda:** la fuente, la ventana y los avisos («datos desde …», «sin datos en esta fecha …»).

## Leer una zona

- Se muestran **3 por lado**, las mayores, a menos de **6%** del precio, con al menos **5%** del tamaño de la mayor y **0.25%** de espacio entre ellas. Las que tienen el precio adentro salen siempre.
- **Más opaca, más dinero:** la opacidad es la raíz de su parte de la mayor zona de la ventana (35% la mayor).
- **Cruzada:** el precio salió de la zona con un cierre y después pasó su borde contrario. Queda a media opacidad, punteada, con «cruzada».
- Una zona **nace** cuando junta la mitad de su dinero: antes no existe.
- **Fecha oculta:** sin fuente ni fechas, y con la parte de la mayor zona en vez del monto.

## Fijar las liquidaciones de una vela

Para guardar un nivel grande de hace meses, que suele volverse soporte o resistencia:

1. Con el indicador encendido, acerca el zoom hasta tener 4 px o más por vela.
2. Haz clic en el **máximo** o el **mínimo** de una vela cerrada.
3. En el menú de niveles marca «Fijar liq. del máximo» o «Fijar liq. del mínimo».
4. Queda una franja **ámbar** desde esa vela hasta hoy, con lo liquidado en su mecha: «Vela 1h · Coinalyze: C 4.0M + L 1.1M · rango 0.24%».
5. Para usarla en el análisis de una orden, haz clic en su franja y marca «Liq. de vela fijada».

La vela sigue fijada después de cada orden, en todos los marcos, hasta que la sueltes en el menú, con × en el modal o con **Soltar todas**.

- Cuenta la mecha del lado elegido, del cuerpo al extremo, a lo sumo **0.5%** del precio («Alto máximo de la mecha»); dice «(tope)» si era más larga.
- Mientras el día de la vela no cierra (en UTC), dice «parcial» y se vuelve a pedir.

## Los ajustes

[marcas app1-ind-liquidaciones-ajustes.png]
1. **Zonas:** por lado (**3**, de 1 a 8), distancia máxima (**6%**), espacio mínimo (**0.25%**), ventana (**30** días, de 1 a 90), ancho de franja (**0.1%**) y tamaño mínimo (**5%**).
2. **Qué se muestra:** largos y cortos liquidados, «Monto y edad de cada zona», el aviso de zonas fuera de la vista, la opacidad de la mayor (**35%**) y los dos colores.
3. **Velas fijadas:** ofrecer el máximo y el mínimo al hacer clic, mostrarlas, el alto máximo de la mecha y la lista con su ×.
5. **Restablecer** y **Aplicar y cerrar.** Restablecer no suelta las velas fijadas.

También:

- **Datos disponibles:** la **Fuente** («Automática: la mejor de cada fecha» de fábrica) y lo que cubre cada una para esta moneda.

## Errores comunes

- **No sale nada:** la fecha queda fuera de toda fuente. Para BTC, Coinalyze empieza el 01/07/2021. Ver [Un indicador encendido no muestra nada](diagnostico:app1.indicador-vacio).
- **«Sin datos cargados para BTCUSDT. Se actualizan con backend/liq_update.py.»** en el modal: la moneda no tiene archivos de liquidaciones.
- **El clic en una vela no ofrece fijarla:** hay menos de 4 px por vela, es la vela en formación, o «Ofrecer el máximo y el mínimo de cada vela al hacer clic» está apagado.
- **Dos fuentes dan montos distintos:** nunca se mezclan; la automática usa la primera que cubre la fecha (MarginPad, Coinalyze, Binance Coin-M, Bitfinex).

## Cómo funciona por dentro

- El backend nunca entrega una liquidación conocida después de la hora simulada: MarginPad se conoce al cerrar el día UTC; Coinalyze, al cerrar su intervalo.
- `liquidationZones.js` arma un histograma suavizado por franjas de precio; cada pico es una zona de hasta 3 franjas.
- Ajustes en `liquidations_settings_<símbolo>`, para todos los marcos; velas fijadas en `liquidation_pins_<símbolo>`.
- Al retroceder el tiempo quita lo conocido después y el cruce empieza de cero.

> [cuidado] Las zonas son una ayuda para estar alerta. Usarlas como señal de entrada no está validado contra el azar. Lo que sí se comparó es la fuente: las zonas de Coinalyze coinciden con las de todo el mercado (MarginPad) el 76% de las veces, contra 33% al azar, en un mes de BTC.

[ficha]
- Rosado: largos liquidados; celeste: cortos.
- 3 zonas por lado, a menos de 6%, ventana de 30 días.
- Clic en el máximo o el mínimo de una vela: fijar sus liquidaciones.
- Nunca mezcla fuentes; automática de fábrica.
