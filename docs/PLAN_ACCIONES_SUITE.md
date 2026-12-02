# Plan: acciones de EE. UU. (Alpaca) en la suite (30/11/2026)

**Pedido:** llevar a la suite (App 12) el seguimiento y el trading de las acciones de Alpaca. App 1 ya tiene 99 acciones
con su histórico; la suite no tiene nada a la vista. Evaluar cómo serían los footprints y si las acciones van al
almacén, sumarlas al bot, al scanner, al journal y a la cocina, y medir cuánto disco ocupan y con cuántas acciones se
puede empezar con el order flow completo. **Sin código todavía:** solo el concepto.

**Lo decidido el 30/11:** plan gratis y todo simulado, sin la vista en vivo de IEX. Las acciones van en diferido, con el
SIP completo unos 17 minutos atrás, y sus órdenes se simulan en la suite. Lo del trading real (el bot con Alpaca y el
grabador en vivo) se construye y se prueba también ahora: pasar al plan de pago será un cambio de configuración (ver
«Listo para los trades reales»).

## Resumen

1. **El disco no es el freno.** Con el formato compacto del almacén, las 99 acciones completas (todos sus trades, el
   almacén y el flujo) ocupan unos **28 GB por año**, y el núcleo de 20 que propongo, unos **13 GB**. Hoy el libro de
   Bybit graba unos 82 GB por año. Lo que sí llenaría el disco es guardar los mensajes tal como llegan de Alpaca (unos
   0.7 TB por año) o guardar los quotes.
2. **El plan gratis da el SIP completo, 15 minutos tarde.** En vivo solo da IEX, cerca del 4-5 % del volumen, con un
   tope de 30 acciones. Todas las estrategias del usuario usan volumen: por eso todo va en diferido, con el SIP
   completo, y las órdenes se simulan.
3. **Recomiendo empezar con un núcleo de 20 acciones** con el order flow completo (unos 11.7 millones de trades por
   día). Las otras 79 van con sus velas para la Watchlist, el scanner y la cocina, y su almacén se arma cada noche. Las
   99 caben: se suman cuando la carga medida lo confirme.
4. **Las acciones van al almacén:** el mismo formato de App 1, en su carpeta aparte (`OrderFlowData/alpaca`), como ya
   lo hace App 1 con AAPL, NVDA y SPY. El lector de App 1 ya distingue acciones de monedas.
5. **Las acciones no necesitan la nube.** El histórico SIP de Alpaca cumple el papel del archivo oficial de Bybit: un
   pedido que falla o un tramo con el PC apagado se vuelven a pedir.
6. **Queda todo listo para los trades reales.** La fuente de datos (hoy el SIP con atraso) y el ejecutor de las órdenes
   (hoy el simulador) se construyen como piezas que se cambian, y el grabador en vivo y el bot con Alpaca se construyen
   y se prueban ahora. Con el plan de pago, pasar a vivo es cambiar la configuración.

## Decidido el 30/11: plan gratis y todo simulado

En orden, el usuario decidió:
- seguir con el plan gratis;
- operar con el order flow completo con el atraso del SIP: «no sería perfecto, pero me sirve para entrenar»;
- todo simulado, porque todas sus estrategias usan volumen y en vivo el plan gratis solo da el de IEX;
- sin la vista en vivo de IEX: ninguna estrategia la podía usar, y ver el precio de ahora arruinaba el entrenamiento;
- todo listo para los trades reales: lo del vivo se construye y se prueba ya, y se usa al pasar al plan de pago.

| | Las acciones en la suite |
|---|---|
| Reloj | unos 17 minutos atrás, a velocidad real |
| Datos | el SIP completo, minuto a minuto: velas, trades, volumen y order flow |
| Lo que se ve | velas, footprints, cinta, Elementos OF, delta, CVD, VWAP, perfiles y volumen, completos |
| Órdenes | simuladas en la suite al precio del reloj: las del panel de trading y las de la semiautomática de la cocina |
| Journal | trades de entrenamiento, aparte de los de Bybit |

**Por qué no Alpaca paper:** paper llena al precio de ahora, 17 minutos después de lo que se vio. El resultado mediría el
atraso, no la lectura del order flow. Además, con paper no se podría pausar ni repetir un tramo, y los últimos 17
minutos de la sesión no se podrían operar: a las 16:00 reales el mercado ya cerró. Simulada al precio del reloj, cada
orden se decide y se llena en el mismo momento, como en la simulación manual de App 1.

**Cómo se llena una orden simulada:** sin proyecciones. Se llena con los trades que de verdad pasaron después de
ponerla, que la pantalla todavía no había mostrado:
- limit y objetivo: cuando un trade pasa más allá de su precio; no basta con tocarlo, como en App 1 desde el 13/11;
- a mercado: al precio del siguiente trade, con el costo por lado que usa App 1 para acciones;
- stop: con el primer trade que lo toca o lo pasa, a su precio. Si el precio saltó, sale peor, como pasaría de verdad;
- si el stop y el objetivo caen en el mismo minuto, se sabe cuál fue primero: cada trade trae su hora exacta;
- solo disparan los trades que mueven el último precio. Los de condiciones especiales (precio promedio, fuera de
  secuencia y otros) no;
- supuestos: la orden no mueve el mercado ni hace cola. Con tamaños chicos en acciones líquidas, el error es pequeño.

**Reglas del diferido** (mías, por confirmar):
- nada de la suite muestra una acción posterior a su reloj: ni el precio de ahora ni avisos. Es el «sin futuro» de
  App 1;
- los trades de cada minuto se reproducen en su orden, así la vela y el footprint se forman como pasaron. Por eso el
  reloj va unos 17 minutos atrás: el minuto tiene que estar completo antes de mostrarlo;
- se puede pausar y avanzar más rápido hasta alcanzar el borde de los 17 minutos, nunca más allá;
- usa el gestor de órdenes y el reloj de la reproducción de App 1, sin copiarlos;
- la cocina corre en diferido: las estrategias se arman en acciones, se evalúan al cierre de cada vela con el SIP
  completo y sus trades quedan simulados;
- el journal separa el entrenamiento de los trades de Bybit.

**Cómo llegan los datos:**
- cada minuto se pide el minuto que acaba de quedar disponible, de todas las acciones en un solo pedido: el histórico
  acepta varias acciones a la vez, en páginas de 10,000 trades;
- para el núcleo son unos 3 pedidos por minuto de promedio y 8 en la apertura. Para las 99, unos 6 y hasta 15 en el
  cierre. El conector usa 190 por minuto;
- las velas de 1 minuto llegan por el mismo camino; las de todo el universo del scanner caben en un pedido por minuto;
- con eso se arman la cinta, el almacén y el flujo, 16 minutos tarde. No hace falta grabar un stream, y la carga es
  baja: lotes por minuto, sin ráfagas;
- cada noche se repasa el día completo, por las correcciones y anulaciones del SIP.

## Listo para los trades reales

Lo del vivo se construye y se prueba ahora, con el plan gratis, y queda apagado. Algo Trader Plus (99 USD al mes) da el
SIP en vivo, sin tope de acciones. Lo que cambia al pasar:

| Parte | Hoy (plan gratis) | Con el plan de pago |
|---|---|---|
| Datos | el SIP minuto a minuto por el histórico, 16 minutos tarde | un grabador en vivo por WebSocket (trades, velas de 1 minuto, halts y LULD; quotes si se usa Lee-Ready), en un proceso propio que junta las ráfagas por lotes. El minuto a minuto queda de respaldo y los huecos se tapan al momento |
| Reloj | unos 17 minutos atrás | ahora. El diferido puede seguir para entrenar |
| Acciones con order flow | el núcleo, después las 99 | las 99 y más, sin tope, tras medir la carga |
| Órdenes | el simulador | el bot con Alpaca: paper primero, real después (ver «El bot con Alpaca») |
| Cocina y semiautomática | al simulador | al bot, con los frenos del vivo: señal tarde, precio lejos, órdenes por día |
| Panel, posiciones en el gráfico y Cabina | el simulador | la cuenta de Alpaca, como hoy con Bybit |
| Journal | entrenamiento | también los trades reales, aparte del entrenamiento |
| Scanner | 16 minutos tarde | en vivo; puede sumar listas rápidas, como «Rápidos» en cripto |
| Celular | nada | las posiciones de Alpaca por la puerta móvil |

**Cómo se prueba ahora, sin pagar:**
- **el bot con Alpaca:** con un Alpaca falso y después con Alpaca paper y órdenes chicas. Paper funciona con el plan
  gratis: Alpaca llena las órdenes de paper contra el NBBO con cualquier cuenta. Prueba la tubería (bracket, stop,
  `trade_updates`, journal), no las estrategias;
- **el grabador en vivo:** con el WebSocket de IEX, que manda los mismos mensajes que el del SIP, y la carga
  reproduciendo días reales del histórico a su velocidad y a 5 veces;
- **el cambio de fuente y de ejecutor:** en una copia aislada, con la configuración.

**El día del paso a real:**
1. suscribirse a Algo Trader Plus;
2. cambiar en la configuración la fuente a «en vivo» y el ejecutor a «bot»;
3. una semana en paper con el SIP en vivo, comparando con lo simulado;
4. abrir y fondear la cuenta real, y empezar con poco. Lo hace el usuario: pide sus datos personales y el formulario
   W-8BEN. Margen o efectivo: en efectivo, la liquidación T+1 limita volver a usar el dinero el mismo día;
5. con dinero real conviene el servidor 24/7: el stop del bracket vive en Alpaca, pero cerrar antes del cierre depende
   del bot encendido.

Al suscribirse, confirmar si la suscripción vale también para las claves paper y si el stream permite más de una
conexión.

**Lo que no cambia**, si ahora se construye pensando en esto:
- la cinta, el almacén, el flujo y sus lectores;
- el gráfico y sus indicadores;
- la cocina y sus estrategias;
- el journal y el registro de activos.

Para eso, dos piezas se hacen intercambiables desde el principio:
- **la fuente de datos:** el SIP con atraso hoy, el stream mañana, con el mismo formato de salida;
- **el ejecutor de órdenes:** el simulador hoy, el bot mañana, con la misma orden (entrada, stop, objetivo y tamaño).

**Lo que más trabajo lleva:** el adaptador de Alpaca en el bot, porque mueve dinero: lleva su Alpaca falso, sus pruebas
y su prueba en paper. El grabador en vivo es mediano. Lo demás es cambiar de fuente o de destino.

Lo simulado sirve después de referencia: los trades simulados de una estrategia se comparan con los que dé en paper o
en real.

## Lo que hay hoy

| Pieza | Dónde | Estado al 30/11 |
|---|---|---|
| Velas de 99 acciones desde 2016 (15m, 1h, 4h, 1D; sesión regular; ajustadas por splits) | `OrderFlowData/alpaca/candles` (206 MB) | App 1 las usa en el probador (grupo «acciones») |
| Almacén de order flow de acciones | `OrderFlowData/alpaca/store` y `flow` | AAPL, NVDA y SPY, 31 días (07/10 a 18/11), celda de 0.01 USD, solo sesión regular |
| Trades crudos bajados por el conector | `OrderFlowData/alpaca/trades` (567 MB) | los mismos 3 × 31 días, en `.npz` |
| Conector de datos | `12.AltagraciaTradingSuite/server/alpaca_data.py` | trades SIP con lado (regla del tick o Lee-Ready), footprints, velas, OI de opciones; rutas `/api/alpaca/*`; el gráfico no lo usa |
| Lector del almacén | `footprint_store.py` de App 1 (`is_stock`, `store_root`) | lee acciones de su carpeta; sin modo en vivo para ellas |
| Cuenta | solo paper, con el plan de datos Basic (visto en su panel el 30/11); claves paper en `config/suite.json` | probadas el 20/11 |
| Celular | puerta móvil | los eventos ya llevan `broker` |
| Bot | `3.TradingBot_Python` | solo Bybit |
| Suite (gráfico, Watchlist, scanner, journal, cocina, semáforos) | `12.AltagraciaTradingSuite` | solo Bybit; los símbolos deben terminar en USDT |

Lo decidido el 20/11: selector de broker por pestaña, plan gratis con 15 minutos de atraso, solo la sesión regular
(09:30 a 16:00 de Nueva York), Alpaca paper desde el principio y nunca una orden de acción al bot de Bybit. El 30/11
cambió lo de Alpaca paper: por ahora todo va simulado.

## Lo que da Alpaca (verificado el 30/11/2026)

| | Basic (gratis) | Algo Trader Plus (99 USD/mes) |
|---|---|---|
| En vivo | solo IEX (4.3 % del volumen en el 3.er trimestre de 2026) | SIP: todas las bolsas y lo de fuera de bolsa |
| Acciones por WebSocket | 30 | sin tope |
| Pedidos de histórico | 200 por minuto | 10,000 por minuto |
| Histórico SIP | sin los últimos 15 minutos | sin restricción |

Además:
- **Sin libro:** Alpaca da el mejor precio de compra y de venta (NBBO), no la profundidad. El mapa de liquidez, el
  ladder, los niveles sostenidos, la defensa de zona y AB, BL y LD no existen para acciones.
- **Sin lado del agresor:** se estima con la regla del tick o con la del quote (Lee-Ready).
- **Cada trade trae su bolsa y sus condiciones:** fuera de bolsa (un poco más de la mitad del volumen), lote impar,
  barrido entre bolsas (ISO), subastas de apertura y cierre, fuera de secuencia, precio promedio, correcciones y
  anulaciones.
- **El stream de datos admite una sola conexión por cuenta:** un solo proceso la abre.
- **Órdenes:**
  - bracket (entrada con stop y objetivo), con vigencia de día o GTC;
  - el bracket no sirve en horario extendido, y las fraccionarias solo van como órdenes de día;
  - cortos solo en acciones que se pueden pedir prestadas;
  - los cambios de cada orden llegan por el WebSocket `trade_updates`.
- **Paper:**
  - según el personal de Alpaca, las órdenes se llenan contra el NBBO completo del SIP (compras al ask, ventas al bid)
    con cualquier plan de datos;
  - no simula el impacto ni la cola: una limit se llena cuando el quote la cruza;
  - el 10 % de las órdenes recibe llenados parciales al azar;
  - una orden al cierre se llena al bid, no al precio de la subasta.
- **Day trading:** FINRA retiró la regla del pattern day trader (y su mínimo de 25,000 USD) desde el 04/06/2026, y
  Alpaca pasó a su marco de margen intradía. Queda el mínimo de 2,000 USD para una cuenta de margen.
- **Para el scanner:** fotos de muchas acciones en un pedido (`snapshots`), las más activas (hasta 100), las que más
  suben y bajan, y noticias de Benzinga.
- **24/5:** hay trading nocturno, solo con órdenes limit. Queda fuera por la decisión de la sesión regular.
- **Claves de solo lectura:** no encontré cómo restringir una clave de la Trading API a solo lectura. Para el celular,
  Alpaca se leería por la puerta móvil, no en modo directo.

## Medido en este PC (30/11/2026, solo leyendo)

**AAPL, NVDA y SPY**, 31 sesiones del 07/10 al 18/11, con los trades que ya bajó el conector:

| | AAPL | NVDA | SPY |
|---|---|---|---|
| Trades por día (con pre y post) | 685,535 | 1,917,297 | 560,291 |
| Pre y post sobre la sesión regular | +5 % | +6 % | +6 % |
| Cinta en formato OFT1, hora en 1e-4 s | 2.05 MB (3.0 B/trade) | 4.66 MB (2.4 B/trade) | 1.72 MB (3.1 B/trade) |
| Cinta con hora en microsegundos | 2.59 MB | 6.12 MB | 2.17 MB |
| `.npz` del conector, para comparar | 3.36 MB | 8.35 MB | 2.80 MB |
| Almacén (minuto × precio) por día | 88 KB | 102 KB | 94 KB |
| Flujo (delta dentro del minuto y órdenes) por día | 29 KB | 47 KB | 70 KB |
| Trades por segundo, promedio de la sesión | 27 | 78 | 22 |
| Primeros 5 minutos | 99/s | 185/s | 52/s |
| Pico del día (mediana de los 31) | 2,475/s | 8,430/s | 1,332/s |
| El segundo más cargado de los 31 días | 7,704 | 60,625 | 2,620 |
| Trades de menos de 100 acciones | 91 % | 83 % | 86 % |

Sobre la cinta, el almacén, el flujo, los picos y el promedio:
- la cinta es el formato del almacén de Bybit (`ingest.py`): cada columna con zlib;
- el almacén y el flujo son los de App 1;
- el pico y el promedio son de la sesión regular.

**Las 99 acciones**, con las velas diarias de App 1 (traen el número de trades), mediana de las 20 sesiones hasta el
19/11:

| Conjunto | Trades por día (sesión regular) | Promedio | Primeros 15 minutos | Últimos 15 minutos |
|---|---|---|---|---|
| Núcleo de 20 (abajo) | 11.7 millones | 501/s | 1,187/s | 1,109/s |
| Las 30 de más trades | 16.2 millones | 691/s | 1,675/s | 1,531/s |
| Las 99 | 22.9 millones | 981/s | 2,146/s | 2,499/s |

Para comparar: BTC hizo 1.97 millones de trades el 29/11, un promedio de 23 por segundo durante 24 horas, y su cinta
pesó 2.8 MB (1.4 B/trade). Durante la sesión, el núcleo recibe unas 22 veces el ritmo de BTC y las 99, unas 43 veces.

## Resultados de la fase 0 (30/11/2026)

Medido contra Alpaca, solo leyendo, con la cuenta solo paper y el plan gratis. El script es `fase0_alpaca.py`, en el
scratchpad de la sesión.

**El SIP minuto a minuto funciona con la cuenta solo paper.** A las 09:51 de Nueva York se pidió el minuto de las 09:35
de las 20 del núcleo:
- llegaron 65,537 trades de 19 bolsas: fuera de bolsa (D) el 52 %, Nasdaq el 15 %, Arca el 12 % e IEX (V) el 3 %;
- fueron 7 páginas en 3.4 segundos, con 0.95 MB por la red (6.3 MB de JSON);
- el minuto de hace 10 minutos fue rechazado («subscription does not permit querying recent SIP data»), como dice el
  FAQ.

**Quotes y lado del agresor**, el 25/11, en tres ventanas de 15 minutos (apertura · mediodía · cierre):

| | Quotes por trade | Quotes por segundo | Tick igual a Lee-Ready, en volumen | Delta del minuto: correlación | Delta del minuto: mismo signo |
|---|---|---|---|---|---|
| AAPL | 1.2 · 1.7 · 1.3 | 100 · 49 · 120 | 86 · 86 · 86 % | 1.00 · 0.69 · 0.93 | 87 · 80 · 93 % |
| NVDA | 1.0 · 2.4 · 1.3 | 468 · 365 · 278 | 86 · 86 · 86 % | 1.00 · 0.96 · 0.97 | 80 · 87 · 60 % |
| SPY | 6.3 · 9.8 · 4.7 | 543 · 385 · 403 | 83 · 83 · 85 % | 0.77 · 0.76 · 0.94 | 73 · 80 · 80 % |

- Los quotes son el NBBO: solo del 19 al 32 % tienen la compra y la venta en la misma bolsa, y los cruzados son menos
  del 0.2 %.
- La regla del quote decide del 77 al 86 % de los trades; el resto va con la regla del tick.

**Un día completo de NVDA** (25/11, día UTC):
- 4,191,832 trades en 420 páginas, en 8.5 minutos;
- 57.7 MB por la red y 413 MB de JSON: 14 bytes por trade comprimido;
- los campos son `c`, `i`, `p`, `s`, `t`, `u`, `x` y `z`. El campo `u` marca 12 anulados, 2 corregidos y 2
  incorrectos;
- condiciones: lote impar (I) el 74 % de los trades, barrido ISO (F) el 21 %, fuera de hora (T) el 10 % y derivado (4)
  el 3 %. Las que no son agresión suman el 12.9 % del volumen;
- la vela diaria de Alpaca cuenta 4,191,104 trades.

**Lo que cambió en el plan:**
- Lee-Ready en el núcleo, porque cabe y cambia el delta;
- el volumen de las condiciones que no son agresión;
- las correcciones marcadas con `u`;
- el barrido ISO como grupo;
- el tiempo de bajar la historia.

## El disco

Con unos 4 bytes por trade (los 3 medidos más la bolsa y las condiciones, que en cripto no existen) y unos 0.15 MB de
almacén y flujo por acción y día:

| Conjunto | Trades por sesión (con pre y post) | Cinta | Almacén y flujo | Por sesión | Por año (252 sesiones) |
|---|---|---|---|---|---|
| Núcleo de 20 | 12.4 millones | ~50 MB | ~3 MB | ~53 MB | ~13 GB |
| Las 30 de más trades | 17.1 millones | ~69 MB | ~4.5 MB | ~73 MB | ~18 GB |
| Las 99 | 24.3 millones | ~97 MB | ~15 MB | ~112 MB | ~28 GB |

Lo que sí llenaría el disco:

| Si se guardara… | Las 99, por año |
|---|---|
| el formato compacto (lo propuesto) | ~28 GB |
| el `.npz` del conector (4.4 a 4.9 B/trade) | ~33 GB, y sin la bolsa ni las condiciones |
| el JSON tal como llega (unos 120 bytes por trade) | ~0.7 TB |
| los quotes del SIP | no se guardan: serían de 1 a 10 veces los trades (fase 0) |

El disco C tiene 140 GB libres (30/11). Hoy lo que más crece es el libro de Bybit, unos 225 MB por día, todos los días.

**Retención propuesta:**
- el día en curso vive en `live/` hasta el repaso nocturno, y ahí pasa a las carpetas de siempre;
- la cinta, el almacén y el flujo quedan siempre (son la historia);
- los quotes no se guardan. Con Lee-Ready, cada trade guarda el NBBO que tenía, como desfase en centavos (cerca de 2
  bytes más por trade);
- lo viejo puede pasar al disco externo del plan del servidor 24/7.

## Cuántas acciones con el order flow completo

| Límite | Plan gratis, en diferido | Plan de pago, en vivo |
|---|---|---|
| Datos | el SIP de todas, 16 minutos tarde | el SIP de todas, sin tope |
| Pedidos al histórico | unos 3 por minuto para el núcleo y hasta 15 para las 99, de 190 | sobran: 10,000 por minuto |
| Disco | las 99: 28 GB por año | igual |
| Red | Alpaca comprime: unos 14 bytes por trade y 11 por quote. Unos 0.45 GB por sesión para el núcleo con sus quotes, y 0.6 GB con las otras 79 sin quotes (fase 0) | las 99: unos 120 KB/s de promedio y ráfagas de pocos MB en un segundo |
| Proceso | bajo: lotes por minuto | ráfagas de 10,000 a 60,000 trades en un segundo (NVDA): un proceso propio que las junte por lotes |
| Quotes (Lee-Ready) | caben: con los trades, unos 10 pedidos por minuto para el núcleo y 25 en la apertura (fase 0) | de 1 a 2.4 por trade en las acciones y de 5 a 10 en SPY: más mensajes, pero manejables |

**Núcleo propuesto (20):** SPY, QQQ, IWM, NVDA, TSLA, AAPL, MSFT, AMZN, META, GOOGL, AVGO, AMD, MU, PLTR, NFLX, COIN,
MSTR, HOOD, JPM y XOM.
- Son los índices y las más negociadas, con tres ligadas a cripto (COIN, MSTR y HOOD) para cruzar con Bybit, una
  financiera y una de energía.
- Dejé fuera los ETF apalancados (SOXL, TQQQ): tienen muchos trades, pero son derivados de los índices.
- Se cambia desde el módulo de activos.

Recomendación: empezar con el núcleo y pasar a las 99 cuando la carga lo confirme.

## Footprints y almacén

**Sí van al almacén**, en el formato de App 1 y en su carpeta aparte, sin mezclarse con las monedas:

```
OrderFlowData/alpaca/
  candles/                    ya existe: velas de las 99 desde 2016
  tape/<ACC>/<año>/...tape    nuevo: la cinta del SIP, formato OFT1 con la bolsa y las condiciones
  store/<ACC>/<año>/...npz    ya existe: minuto × precio, celda de 0.01 USD
  flow/<ACC>/<año>/...npz     ya existe: delta dentro del minuto y órdenes agresivas
  live/tape|store|flow/       nuevo: el día en curso, que crece minuto a minuto (trade a trade con el plan de pago);
                              pasa a las carpetas de arriba con el repaso nocturno
```

**Cómo llegarán los datos con el plan de pago** (hoy, ver «Cómo llegan los datos» en «Decidido el 30/11»):

```
Alpaca SIP ─┬─ WebSocket de datos (una conexión) ── grabador de acciones (proceso propio)
            │     trades, velas de 1 minuto, halts y LULD          │
            │     [+ quotes, solo si se adopta Lee-Ready]          ├─ live/tape ── cada minuto: live/store y live/flow
            │                                                      └─ velas en vivo para el gráfico y la cocina
            ├─ histórico REST ── curación de huecos, al momento
            │                 └─ repaso nocturno ── tape/ ── store/ y flow/ (los lee App 1)
            └─ snapshots, más activas, movers y noticias ── scanner de acciones (no graba)
```

- **El repaso nocturno:** cada noche se baja el día SIP completo, se aplican las correcciones y anulaciones, y el día
  pasa de `live/` a las carpetas de siempre. Con el plan gratis, el núcleo con sus quotes son unos 3,900 pedidos (unos
  20 minutos); las otras 79, con la regla del tick, unos 1,200 más. Si el PC estuvo apagado, el día se baja igual.
- **Sin nube:** un pedido que falla o un tramo con el PC apagado se vuelven a pedir al histórico. En cripto eso lo hace
  la nube de Northflank; en acciones no hace falta.
- **Lado del agresor: Lee-Ready en el núcleo** (tras la fase 0):
  - la regla del tick coincide con Lee-Ready en el 83 a 86 % del volumen, y el delta de cada minuto cambia de signo en
    1 de cada 5 minutos. Para leer order flow, la diferencia pesa;
  - los quotes del SIP son el NBBO y caben: en las acciones hay de 1 a 2.4 por trade, y en SPY de 5 a 10;
  - cada minuto se piden los trades y los quotes juntos, y cada trade guarda el NBBO que tenía, así la clasificación
    se puede rehacer;
  - la regla del tick queda de respaldo, para un trade sin quote, y para las 79 que no son del núcleo.
- **Lo que no entra al delta** (con la tabla de condiciones que publica Alpaca en su FAQ):
  - las subastas de apertura y cierre van como una marca aparte con su volumen; hoy el cierre queda fuera solo porque
    cae a las 16:00:00;
  - las condiciones que no son agresión (precio promedio, fuera de secuencia, contingentes, precio anterior y otras)
    suman al volumen, como en la vela de Alpaca, pero no al delta. Hoy el conector las deja fuera del todo. En NVDA
    el 25/11 fueron el 3 % de los trades y el 12.9 % del volumen: el footprint de hoy se queda corto;
  - las oficiales de apertura y cierre (M y Q) y el cierre corregido (9) no suman nada;
  - el lote impar suma volumen, pero no mueve el precio de la vela ni dispara una orden simulada. Son el 74 % de los
    trades de NVDA;
  - las correcciones vienen marcadas en el histórico, no aplicadas: el campo `u` dice canceled, incorrect o corrected
    (16 de 4.19 millones de trades de NVDA el 25/11). Los anulados y los incorrectos quedan fuera, y lo que se corrija
    después de pedir el minuto lo arregla el repaso nocturno.
- **Splits:** el almacén guarda el precio negociado. El gráfico lo ajusta con las acciones corporativas de Alpaca, como
  ya vienen ajustadas las velas de App 1.
- **Step:** el automático de la suite (la mediana del rango sobre 10, redondeada) da, en 15m:
  - unos 0.10 USD en AAPL y NVDA, 0.15 en SPY, 0.20 en TSLA y 0.50 en LLY;
  - el mínimo de 0.01 en las de pocos dólares. En F o PLUG una vela de 15m cabe en 2 a 5 celdas: el centavo limita el
    detalle del footprint.
- **Historia para empezar:** los Elementos OF calibran sus umbrales con los 30 días anteriores. Con Lee-Ready, cada día
  del núcleo son unos 3,900 pedidos (1,240 de trades y unos 2,600 de quotes): 30 días son unas 10 horas con el plan
  gratis, y 60, unas 20. Primero 30 días, y los otros 30 en segundo plano, cediendo siempre el paso al minuto a minuto.
  Por la red baja comprimido: unos 14 bytes por trade y 11 por quote (el JSON son 99 por trade).

**Elementos OF en acciones:**
- funcionan los que salen de los trades: desequilibrios, apilados, delta, absorción, barridos de 3 precios y órdenes
  grandes, entre otros;
- no aplican AB, BL y LD (libro) ni el barrido de liquidaciones;
- propios de las acciones, para medir antes de creerlos:
  - el barrido ISO: el SIP marca con F las órdenes que limpian varias bolsas a la vez. Son muchas (el 21 % de los
    trades de NVDA el 25/11), así que el elemento es un grupo de ISO del mismo lado, en el mismo instante y cruzando
    precios, no uno suelto;
  - las impresiones de bloque;
  - la parte del volumen fuera de bolsa;
  - el volumen de las subastas.

## Módulo por módulo

| Módulo | Con acciones | Notas |
|---|---|---|
| «Monedas» pasa a «Activos» (**hecho el 02/12**, `StockAssets.jsx`) | dos secciones, Cripto y Acciones. Por acción: en la suite, en el núcleo (order flow), quotes, días de historia y lo que ocupa | el registro suma el mercado y el broker; los símbolos de acciones no llevan USDT |
| Barra común y pestañas | selector Cripto · Acciones por pestaña (lo decidido el 20/11), con el reloj de acciones a la vista: «Acciones · 17 min atrás» | estado del mercado: «Abierto», «Cierra en 23 min», «Cerrado · abre el lunes 09:30» |
| Gráfico | en diferido: velas, footprints, Elementos OF, VWAP de la sesión, perfiles y dibujos, todo del SIP; 1h y 4h desde las 09:30, como en App 1 | se ocultan OI, funding, liquidaciones, Hyperliquid y el mapa; los halts quedan marcados |
| Cinta | sí, en diferido: cada trade con su bolsa, fuera de bolsa, ISO, bloque y subasta | aquí las acciones traen más que cripto |
| Ladder, mapa de liquidez, niveles, defensa | no hay libro | en su lugar, la cinta; el NBBO solo si se bajan los quotes |
| Watchlist y su mapa | en diferido: el cambio contra el cierre anterior y la línea de la sesión, además del hueco de la apertura | con el mercado cerrado muestra la última sesión |
| Scanner | uno propio de acciones, en diferido: las velas de 1 minuto del universo líquido de NYSE, Nasdaq y ARCA (de 5 USD o más y con volumen suficiente; estimo de 1,000 a 1,500 acciones) | listas: En juego (volumen relativo a su hora), Hueco de apertura, Tendencia con fuerza y Mis acciones; costo en R por el spread; no graba hasta agregar |
| Seguimiento del scanner | después, con la misma regla de las 24 h | — |
| Simulador de órdenes | nuevo: el panel de trading y la semiautomática le mandan las órdenes; las llena con los trades reales que siguen | con el plan de pago, el ejecutor pasa a ser el bot |
| Journal | trades de entrenamiento con P&L, R, imágenes, decisión y medidas, aparte de los de Bybit | sin el informe del laboratorio (usa OI) ni las medidas del libro |
| Cocina, central y semáforos | en diferido: las estrategias se arman en acciones y se evalúan al cierre de cada vela con el SIP completo; la semiautomática va al simulador | velas por mercado; una noche o un fin de semana no son un hueco; los bloques de OI, funding, liquidaciones y libro dicen «no aplica» |
| Swing, sabios, SMC, reglas en vivo | después, en diferido; salen de las velas | — |
| Bot | el adaptador de Alpaca se construye y se prueba ahora, con un Alpaca falso y con paper | las estrategias lo usan al pasar al plan de pago |
| Celular | las posiciones de Alpaca por la puerta móvil, cuando haya trades reales | — |
| App 1 | **hecho el 02/12:** el probador usa el order flow en acciones con almacén (una regla con Elementos OF corre en los días del almacén; las de velas, desde 2016) | — |

## El bot con Alpaca (se construye ahora, opera con el plan de pago)

Se construye y se prueba ahora, con un Alpaca falso y con paper. Las órdenes de las estrategias de acciones siguen
yendo al simulador hasta el paso al plan de pago.

- **Dónde:**
  - una capa de broker dentro de `3.TradingBot_Python`, con un cliente de Bybit (el de hoy) y otro de Alpaca, sin un
    segundo bot;
  - el primer paso solo separa lo de Bybit detrás de esa capa, sin cambiar su comportamiento: las pruebas que ya tiene
    el bot deben seguir pasando igual.
- **Cuentas:**
  - cada cuenta dice su broker y su modo (Demo o Real en Bybit; Paper o Live en Alpaca), con una activa por broker;
  - riesgo diario por broker, y una pausa que vale para los dos;
  - la acción va siempre a Alpaca según el registro de activos: nunca al cliente de Bybit.
- **Entrada:**
  - bracket: limit o a mercado, con el stop (orden stop) y el objetivo (limit) colgados;
  - tamaño por riesgo en acciones enteras; si una acción arriesga más que lo fijado, la orden no sale, como hoy con el
    mínimo de Bybit;
  - un `client_order_id` hace que un reintento no duplique la orden.
- **Frenos propios de acciones:**
  - mercado abierto, según el reloj de Alpaca;
  - la acción no está en halt;
  - para un corto, que se pueda pedir prestada;
  - poder de compra suficiente;
  - spread razonable para una orden a mercado;
  - y los que ya tiene el bot: precio lejos de la señal, señal vieja y órdenes por día.
- **Protección:**
  - si una posición queda sin su stop, se pone uno nuevo; si no se puede, se cierra con el mercado abierto y se avisa;
  - mover el stop o el objetivo reemplaza su orden;
  - cerrar la posición cancela antes las patas que quedan.
- **Fin de la sesión:**
  - cada estrategia o ticket elige «cerrar antes del cierre» (por ejemplo, 15:55);
  - de fábrica, sí para marcos intradía: una posición que pasa la noche puede abrir más allá de su stop.
- **Cuenta en vivo:**
  - el WebSocket `trade_updates` da las ejecuciones, las cancelaciones y los reemplazos;
  - una foto de las posiciones por REST cada pocos segundos, porque Alpaca no tiene un stream de posiciones.
- **Journal del bot:**
  - un trade sale de juntar las ejecuciones de la acción, la primera que entra con la primera que sale;
  - el P&L es neto de las tasas regulatorias de las ventas; Alpaca no cobra comisión;
  - el R se mide contra el stop inicial.
- **Pruebas:**
  - un Alpaca falso (REST y WebSocket locales), como el Bybit falso de la auditoría del 7/11;
  - después, Alpaca paper real con órdenes chicas, como la prueba en Demo del 13/11.

## Sesión y calendario

- Gráfico, cocina y simulador: solo la sesión regular (lo decidido el 20/11). En diferido, la sesión de 09:30 a 16:00 se
  ve de 09:47 a 16:17, hora de Nueva York.
- La cinta guarda también el pre y el post (un 6 % más), así ese día no hay que volver a bajar nada si se decide
  mostrarlos.
- Los días y horarios salen del calendario de Alpaca, con feriados y cierres a la 13:00 (el viernes 27/11 fue uno). El
  horario de verano hoy se calcula a mano porque Windows no trae `tzdata`; el paquete `tzdata` lo resolvería.

## Fases

| Fase | Qué | Cómo se prueba | Tamaño |
|---|---|---|---|
| 0 | Hecha el 30/11: ver «Resultados de la fase 0» | scripts aparte, solo lectura | pequeña |
| 1 | **Hecha el 30/11.** Datos: registro de acciones, calendario, el SIP minuto a minuto (trades, quotes y velas, 16 minutos tarde), el repaso nocturno, retención e historia del núcleo (`stocks.py`, `stock_feed.py`, `stock_history.py` y `alpaca_tape.py`) | 59 de 60 minutos reales idénticos a la vela de 1 minuto de Alpaca; 85 pruebas sin conexión | grande |
| 2 | **Hecha el 30/11.** El reloj de acciones (17.5 minutos atrás) y el gráfico en diferido: velas (1h y 4h desde las 09:30, el día a la medianoche de Nueva York), footprints, Elementos OF, VWAP de la sesión, cinta del núcleo, Watchlist y su mapa (contra el cierre anterior), selector Cripto · Acciones (`stock_candles.py`, `stockStream.js`, `stockClock.js`; ver `12.AltagraciaTradingSuite/CLAUDE.md`, «Acciones en diferido: el gráfico») | visto en una copia aislada con datos reales el 30/11, a 1366×768, en Nítido y Oscuro: nada posterior al reloj; 58 pruebas sin conexión en el servidor y 11 en la página | media |
| 3 | **Hecha el 01/12.** El simulador de órdenes (con la cinta del núcleo o las velas de 1 minuto, costo de 0.02 % por lado, órdenes del día y «cerrar antes del cierre») y el journal de entrenamiento: el panel de trading de acciones, las posiciones en el gráfico, las imágenes y las medidas, y la fuente «Entrenamiento» del Journal (`stock_sim.py`, `StockTradingPanel.jsx`, `simBook.js`; ver `12.AltagraciaTradingSuite/CLAUDE.md`, «Acciones en diferido: el simulador») | copia aislada con datos reales: cinco órdenes iguales trade a trade a un cálculo aparte sobre la cinta; 47 pruebas sin conexión | media |
| 4 | **Hecha el 01/12.** Scanner de acciones en diferido: el universo líquido de cada sesión (1,500 de 12,848), minuto a minuto hasta el reloj, el volumen relativo a su hora, el costo en R con el spread al reloj, y las listas En juego, Hueco de apertura, Tendencia con fuerza y Mis acciones en la Watchlist (`stock_scanner.py`, `StockScannerPanel.jsx`; ver `12.AltagraciaTradingSuite/CLAUDE.md`, «Acciones en diferido: el scanner») | copia aislada con datos reales (la sesión del 01/12 completa); 39 pruebas sin conexión | media |
| 5 | **Hecha el 01/12.** Cocina, central y semáforos en diferido: el vigilante evalúa las acciones del registro con su reloj y sus velas (una noche no es un hueco), el núcleo con su order flow, la VWAP de la sesión y el OI «no aplica», y la semiautomática al simulador (`kitchen_watch.check_stock`, `kitchen_auto._to_sim`; ver `12.AltagraciaTradingSuite/CLAUDE.md`, «Acciones en diferido: la cocina, la central y los semáforos») | copia aislada con datos reales (el 30/11 repetido); 19 pruebas sin conexión | media |
| 6 | **Hecha el 01/12, menos el probador.** El Swing, los sabios y SMC (`stock_detect.py`) y las reglas en vivo (Impulso y FVG nuevo, `rule_watch` con `stocks=True`) en las acciones del núcleo, en diferido, en la pestaña «Detectores» del panel de acciones. El order flow de las acciones en el probador de App 1: **hecho el 02/12**, sobre el almacén de Alpaca y solo en sus días; el usuario eligió AAPL, NVDA y GOOGL con los días completos de 2023 a 2025 (las demás, a pedido, desde Activos) (ver `12.AltagraciaTradingSuite/CLAUDE.md`, «Acciones en diferido: los detectores») | 20 pruebas sin conexión; copia aislada con datos reales | media |
| 7 | **Hecha el 01/12.** Listo para el vivo, datos: el grabador por WebSocket (`stock_stream.py`, por minuto y con los mismos archivos del minuto a minuto), el reloj sin atraso y la curación al momento del histórico, apagados de fábrica (`stocks_live`; ver `12.AltagraciaTradingSuite/CLAUDE.md`, «Acciones: listo para el vivo, los datos») | el WebSocket real de IEX (clave y suscripción, con la bolsa cerrada); el cierre del 30/11 de 5 acciones reproducido a 1 y 5 veces, con la cinta idéntica; 16 pruebas sin conexión | media |
| 8 | **Hecha el 30/11, en main desde el 01/12.** Listo para el vivo, órdenes: el adaptador de Alpaca en el bot (cuentas por broker, bracket, frenos, protección, `trade_updates` y journal real), apagado para las estrategias (ver `10.TradingBotDesktop/CLAUDE.md`, «Broker Alpaca: acciones de EE. UU.»). El cambio de ejecutor en la suite, hecho el 01/12 (`stock_exec.py`, `"stocks_executor": "bot"`, apagado de fábrica y solo con los datos en vivo) | Alpaca falso; después Alpaca paper con órdenes chicas | grande |
| Paso a real | Suscribirse, cambiar la fuente y el ejecutor, una semana en paper con el SIP en vivo y después real con poco. **Desde el 02/12** todo se hace desde la suite (Bot › Configuración › Acciones (Alpaca): la cuenta, los datos en vivo y el ejecutor), y se puede practicar ya en paper con IEX (gratis, order flow de un solo exchange) | ver «Listo para los trades reales» | — |

Cada fase se prueba como siempre: copia aislada y nada contra la cuenta real.

## Decisiones para el usuario

1. **Plan de datos: decidido el 30/11.** Plan gratis.
2. **Órdenes: decidido el 30/11.** Todo simulado, en diferido.
3. **Vista en vivo de IEX: decidido el 30/11.** Se quita.
4. **Trades reales: decidido el 30/11.** Todo listo: lo del vivo se construye y se prueba ahora, y se usa al pasar al
   plan de pago.
5. **Núcleo inicial: decidido el 01/12.** 20 acciones para medir; con los datos se decide si pasar a las 99. El
   usuario pidió «las de mayor capitalización y mejor desempeño de los últimos 3 años». Regla: de las 40 mayores por
   capitalización que cotizan en EE. UU. y tienen 3 años de historia (companiesmarketcap.com, 01/12), las 20 con la menor
   suma del puesto por capitalización y del puesto por rendimiento de 3 años (SIP diario de Alpaca, con dividendos y
   splits, del 27/11/2023 al 27/11/2026). SpaceX quedó fuera (cotiza desde el 12/06/2026); en el empate de 41, Cisco y
   Costco por rendimiento. Sin ETF: no tienen capitalización.

   | Acción | Puesto por capitalización | 3 años | Acción | Puesto por capitalización | 3 años |
   |---|---|---|---|---|---|
   | NVDA | 2 | +210 % | GE | 27 | +237 % |
   | AVGO | 8 | +227 % | META | 7 | +84 % |
   | MU | 13 | +683 % | ABBV | 19 | +134 % |
   | AMD | 15 | +231 % | AMZN | 5 | +66 % |
   | LLY | 9 | +140 % | JNJ | 17 | +97 % |
   | WMT | 11 | +161 % | TSLA | 6 | +61 % |
   | GOOGL | 3 | +102 % | PANW | 32 | +165 % |
   | PLTR | 21 | +757 % | MSFT | 4 | +32 % |
   | AAPL | 1 | +90 % | CSCO | 24 | +112 % |
   | JPM | 12 | +120 % | COST | 20 | +95 % |

   Con solo el rendimiento habrían quedado fuera Apple, Microsoft, Amazon, Meta y Tesla. Script:
   `nucleo_3y.py` (scratchpad de la sesión del 01/12, solo lectura).
6. **Lado del agresor: decidido el 01/12.** Lee-Ready en el núcleo, con la regla del tick de respaldo y para las
   demás.
7. **Historia: decidido el 01/12.** Order flow completo del núcleo: 30 días primero, después 60. Se baja con
   `12.AltagraciaTradingSuite/server/stock_history_run.py` (la cola de `stock_history`, que sigue donde iba si se
   corta). Lanzado el 01/12 con los 30 días; registro en `OrderFlowData/alpaca/historia_nucleo.log`. El almacén de las
   99 cada noche queda para cuando se decida pasar a las 99.
8. **Derecho al SIP: decidido el 30/11.** Se sigue como si estuviera resuelto, y el usuario abre la cuenta real en
   paralelo.

## Riesgos y lo que falta verificar

- **El derecho al SIP con el plan gratis (lo más importante),** revisado el 30/11. Dos páginas de Alpaca dicen cosas
  distintas:
  - el FAQ de datos y la página de planes: sin suscripción se puede pedir el SIP del histórico si el final del pedido
    tiene 15 minutos o más, y el plan gratis es el de fábrica de las cuentas paper y de las reales;
  - la página de paper: una cuenta *solo paper* (la que se abre solo con el correo, sin cuenta de corretaje) solo tiene
    derecho a los datos de IEX.

  Técnicamente funciona: el conector bajó el SIP el 19 y el 20/11, y el 30/11 llegó el minuto a minuto (ver
  «Resultados de la fase 0»).

  **Revisado en su panel el 30/11: la cuenta es solo paper.** El panel dice «You are on Paper Trading» y ofrece «Open
  Live Account» y «Apply for your Live account». El plan de datos es Basic, y el panel ofrece subir a Algo Trader Plus.

  El riesgo aplica: por las condiciones de la página de paper, el SIP con atraso no le corresponde a esta cuenta. Tres
  salidas:
  - abrir la cuenta de corretaje. La abre el usuario, con sus datos; ver si pide fondearla. Ya hace falta para los
    trades reales;
  - preguntarle a Alpaca, porque sus páginas se contradicen;
  - pagar Algo Trader Plus, que el panel ofrece a esta cuenta.

  Abrir la cuenta real no obliga a pagar ningún plan:
  - el Basic es el plan de fábrica también de las cuentas reales;
  - no hay depósito mínimo para personas: Alpaca quitó el de 30,000 USD para quienes viven fuera de EE. UU.;
  - lo que cuesta son los giros: 35 USD por cada retiro internacional, y lo que cobre el banco por enviar y cambiar
    moneda;
  - las cuentas se abren como de margen; con menos de 2,000 USD no hay margen ni cortos.

  La página de la cuenta real también dice que da «datos consolidados en tiempo real», pero la de planes, del mismo
  mes, dice que el Basic de las cuentas reales solo da IEX en vivo. Al abrirla, «Plans & Features» lo confirma.

  **Decidido el 30/11:** seguir como si estuviera resuelto. El usuario abre la cuenta real en paralelo. Con la app
  lista se prueba si funciona sin ella: la página de paper puede estar desactualizada.
- **Los quotes:** resuelto en la fase 0: son el NBBO y caben (de 1 a 10 por trade).
- **Datos del SIP:** resuelto. Las correcciones vienen marcadas con el campo `u`, no aplicadas, y las condiciones
  siguen la tabla del FAQ de Alpaca.
- **La simulación no es el mercado:** la orden no mueve el precio ni hace cola. Con el plan de pago, correr la misma
  estrategia en paper dirá cuánto se aleja.
- **Ninguna estrategia ha pasado las tres fases del probador:** nada de esto se prueba con dinero real todavía. En
  acciones, el Impulso no mostró ventaja en la fase 1 (20/11).

## Fuentes

- Condiciones de cada trade y el SIP sin suscripción: [Market Data FAQ](https://docs.alpaca.markets/us/docs/market-data-faq)
- Planes y límites de Alpaca: [About Market Data API](https://docs.alpaca.markets/us/docs/about-market-data-api),
  [WebSocket Stream](https://docs.alpaca.markets/us/docs/streaming-market-data)
- Histórico de varias acciones a la vez: [Historical trades](https://docs.alpaca.markets/us/reference/stocktrades-1)
- Cuenta real: [Trading Account](https://docs.alpaca.markets/us/docs/account-plans),
  [depósito mínimo](https://alpaca.markets/support/alpaca-minimum-deposit),
  [tarifas](https://files.alpaca.markets/disclosures/library/BrokFeeSched.pdf)
- Paper: [Paper Trading](https://docs.alpaca.markets/us/docs/paper-trading),
  [llenados con cualquier plan, en el foro](https://forum.alpaca.markets/t/does-a-paid-account-give-more-accurate-paper-market-fills/14303)
- Órdenes: [Placing Orders](https://docs.alpaca.markets/us/docs/orders-at-alpaca),
  [24/5](https://alpaca.markets/blog/introducing-stocks-24_5-overnight-with-alpaca-trading-api/)
- Day trading: [Alpaca, el fin del PDT](https://alpaca.markets/blog/finra-retires-the-pdt-rule-introducing-alpacas-new-intraday-margin-framework/),
  [Intraday Margin Rule](https://docs.alpaca.markets/us/docs/understanding-the-new-intraday-margin-rule)
- Scanner: [Most actives](https://docs.alpaca.markets/us/reference/mostactives-1),
  [Movers](https://docs.alpaca.markets/us/reference/movers-1), [Snapshots](https://alpaca.markets/learn/snapshot-api),
  [News](https://alpaca.markets/blog/introducing-news-api-for-real-time-fiancial-news/)
- Claves: [Credentials Management](https://docs.alpaca.markets/us/docs/credential-management),
  [OAuth2](https://docs.alpaca.markets/us/docs/using-oauth2-and-trading-api)
- Cuota de IEX y volumen fuera de bolsa: [IEX, estadísticas](https://iextrading.com/stats/),
  [IEX, noticias](https://iex.io/news)
- Medición: `medir_acciones.py`, en el scratchpad de esta sesión. Lee `OrderFlowData/alpaca` y no escribe en él.
