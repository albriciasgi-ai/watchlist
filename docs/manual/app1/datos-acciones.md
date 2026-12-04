---
id: app1.datos-acciones
app: app1
pantalla: app1:global/armar/acciones
tipo: referencia
titulo: Las acciones de Alpaca en el backtesting global
capitulo: 11 · Datos
orden: 3
actualizado: 2026-12-04
captura: app1-global-acciones.png
archivos:
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/alpaca_candles.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/alpaca_store.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/alpaca_tape.py
  - 1.Altagracia_Crypto_Backtester/Backtester/backend/rule_tester.py
  - 1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/RuleTesterApp.jsx
---

El backtesting global también corre reglas y estrategias en acciones de EE. UU. (NYSE y NASDAQ), con las velas y los trades de Alpaca. Sirve para ver si lo encontrado en cripto se repite en otro mercado. Son datos de solo lectura: aquí no se opera nada.

[marcas]
1. **La moneda o acción.** Las acciones salen en la misma lista que las monedas (sin «USDT»).
2. **Monedas:** «las acciones (N)» corre lo que está en la mesa en todas las acciones con velas.
3. **Correr en estas monedas.**
4. **La barra de corrida:** lo que está en la mesa en la acción y la fase elegidas.

## Correr una regla en una acción

1. En el backtesting global, elige la acción en la lista de arriba (por ejemplo `AAPL`). La ventana se recarga con ella.
2. Arma o abre la estrategia en **Armar**. Marcos posibles: 15 minutos, 1 hora, 4 horas y 1 día.
3. Elige la fase y pulsa la barra de corrida.

Si la regla trae elementos que la acción no tiene, la ventana avisa: «… es una acción y corre sobre sus velas: aquí solo se pueden usar … Quita … de la regla».

## Correr en todas las acciones

1. Con algo corrible en la mesa, en la barra de abajo elige **las acciones (N)** en **Monedas**.
2. Pulsa **Correr en estas monedas**.
3. El informe dice «… monedas (acciones)».

«Todas las monedas» no incluye las acciones: son otro mercado.

## Las dos clases de datos

- **Velas** (`alpaca_candles.py`): 15 minutos, 1 hora, 4 horas y 1 día desde 2016 (o desde que la acción salió a bolsa), solo de la sesión regular (09:30 a 16:00 de Nueva York), ajustadas por splits. Las 100 de fábrica van en cuatro grupos: índices, tecnológicas, consumo y volátiles.
- **Almacén de trades** (`alpaca_store.py`): por minuto y precio, como el de las monedas, con el lado del agresor deducido (regla del tick o Lee-Ready). Solo de los días bajados; pesa mucho más.

Una regla **de solo velas** corre sobre las velas desde 2016. Una regla **con order flow** (Elementos OF, o una estrategia de la cocina con bloques de order flow) corre sobre el almacén de Alpaca, solo en sus días, y sus fases salen de esos días. La ventana lo dice:

«… es una acción: una regla de solo velas corre sobre sus velas desde 2016; con order flow corre sobre su almacén de Alpaca, solo en sus N días (del … al …), y sus fases salen de esos días. Los elementos que no valen en acciones (liquidaciones, interés abierto) están apagados.»

> [cuidado] Una acción necesita al menos 60 días en su almacén para correr order flow. Con menos, solo corre sobre velas.

## En la búsqueda genética

1. **«y en las acciones»:** al terminar, cada finalista se corre también en las acciones de Alpaca, en su fase 1 con los mismos dos tramos. Solo informa.
2. **Comprobar las finalistas en las monedas nuevas**, la casilla de al lado.

La búsqueda, el barrido y la frecuencia siempre corren sobre velas en las acciones, aunque tengan almacén.

## Errores comunes

- **«No hay datos de esa fase para este símbolo en los días de su almacén de Alpaca»:** la regla tiene order flow y el almacén no cubre 30 días de esa fase. Quita el order flow o elige otra fase.
- **Esperar OI, funding o liquidaciones:** las acciones no los tienen. El CVD se estima con cada vela salvo con el almacén.
- **0 trades con el régimen medido en 1D:** en acciones cuenta cada día de sesión, ya terminado; antes del arreglo del 20/11 daba 0.
- **Comparar R con cripto sin más:** la comisión es otra (abajo) y el corto no cuenta el costo de pedir prestadas las acciones.

## Cómo funciona por dentro

- **Carpetas** en `OrderFlowData/alpaca/`: `candles/<ACCIÓN>.json.gz` (velas), `store/` y `flow/` (almacén por minuto y flujo, con la misma forma que el de las monedas), `trades/` (crudos) y `live/` (el día en curso, que arma la suite).
- **Costo:** 0.02 % por lado (`STOCK_FEE`): sin comisión, solo el spread.
- **Noches, fines de semana y feriados** no son huecos: un trade sigue abierto hasta 5 días sin velas, y una apertura más allá del stop sale en la apertura.
- **Calendario de Alpaca:** los cierres tempranos terminan a las 13:00 y los feriados no tienen velas. Un día con menos de la mitad de sus velas se quita.
- **Almacén:** precio con 4 decimales, celda de 0.01 USD, cantidad con 2 decimales. Una orden son los trades seguidos del mismo lado a 1 ms o menos; se guardan las que cruzan 3 precios con 100,000 USD o más y las de 500,000 USD o más.
- Se bajan con la conexión de Alpaca de la suite (sus claves están en la configuración de la suite). App 1 solo los lee.

[ficha]
- Las acciones están en la lista de símbolos del backtesting global.
- Solo velas: desde 2016. Con order flow: solo los días del almacén (mínimo 60).
- Costo: 0.02 % por lado; sin OI, funding ni liquidaciones.
- «Todas las monedas» no las incluye: grupo «las acciones».
