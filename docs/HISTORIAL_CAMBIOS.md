# Historial de cambios del repositorio

Movido desde el `CLAUDE.md` de la raíz el 03/12/2026, sin cambios, para que no se cargue en cada llamada.
Las entradas nuevas van arriba, con el mismo formato.

### App 1 + Suite + App 15 - 4 Diciembre 2026: La Cocina ya no Queda en Blanco al Abrir una Estrategia de la Suite

**Pedido:** «en el backtester manual, al intentar abrir una estrategia hecha en la cocina del en vivo, se sigue crasheando la app».

**Causa** (con la pila del error que ahora guarda la app 15): al abrir una versión guardada, la cocina compara sus ajustes de indicadores con los del gráfico. Las versiones hechas en la cocina de la suite en vivo no guardan esos ajustes: la comparación da `null` («no se sabe») y el panel le pedía su largo (`settingsDiff.length`): TypeError y la página en blanco. Pasa cuando la estrategia que se abre, o la que estaba en la cocina, lee ajustes del gráfico (el VWAP de «Prueba Shorts», por ejemplo). Venía del 03/12 (la mesa del backtesting global), no de los bloques del Contexto OI.

**Cambios:**
1. **`KitchenPanel.jsx`:** una versión sin ajustes guardados cuenta como cambiada (`settingsDiff === null`), como ya decía su aviso, en vez de leer su largo.
2. **App 15:** la pila de un error de la página también va a `data/registros/app.log` (con ella se encontró).

**IMPORTANTE:**
- Reproducido en una copia aislada con la página armada de la app 15 del usuario: abrir «Prueba Shorts» la dejaba en blanco con el mismo error; con la corrección abre bien.

### Altagracia unificada (carpeta 15) - 4 Diciembre 2026: Los Errores de la Página Quedan en el Registro

**Pedido:** «en el backtester manual, al intentar abrir una estrategia hecha en la cocina del en vivo, se sigue crasheando la app» (pantalla en blanco).

**Cambios:**
1. **`main.cjs`:** los errores de JavaScript de cada página van a `data/registros/app.log`, para ver el mensaje de una pantalla en blanco. Notas técnicas de la carpeta 15.

**IMPORTANTE:**
- No se pudo reproducir: con la estrategia «prueba_OI_delta» (copia), abierta con «Abrir…» y con «Ver su gráfico», en 15m y 5m, el 11/10/2025 y el 31/05/2026, con la página de desarrollo y con la página armada de la app 15 del usuario, abre bien y sin errores. El backend respondió bien en el registro del usuario. Falta que el usuario lo reproduzca para leer el error.
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: El Servidor ya no se Para con el Trabajo de Fondo

**Pedido:** el journal se sentía «muy lento», y el registro de la app 15 tenía `/api/suite/status`, el bot y el ticker de 7 a 20 s (algunos con 504), sobre todo con los Informes del Journal de 365 días y las velas del gráfico. El bot directo respondía en 0.01 s.

**Causa** (medida en una copia aislada con bot falso): el servidor gasta ~1 núcleo en hilos de fondo (DX, la historia de monedas, los Elementos OF). Python corre un hilo a la vez, y el bucle que atiende los pedidos y el libro esperaba 5 ms cada vez para recuperar el turno: se atrasaba hasta 10-20 s.

**Cambios** (`12.AltagraciaTradingSuite/server`, que la app 15 usa):
1. **`main.py`:** el intervalo del GIL a 0.5 ms (`SUITE_SWITCH_INTERVAL`). Con un hilo ocupado, el bot pasa de más de 60 s a 0.05 s.
2. **`/api/suite/status`:** ya no espera 2 s en cada pedido a que Windows niegue el 11000 apagado: 0.5 s de conexión y la respuesta guardada 30 s.
3. **`candles.py`:** dos filas para Bybit, una de fondo y otra de la página, cada una con su límite de 10 por segundo. Las velas y los indicadores del gráfico ya no esperan al scanner ni a los informes.
4. **`journal_insights.py`:** los informes que simulan señales ya no bajan a la vez las mismas velas: una simulación a la vez, lo de las señales abiertas guardado 2 minutos y a lo sumo 2 pedidos suyos en la fila de Bybit. El régimen de 4h se calcula en otro hilo.
5. **Notas técnicas** («El servidor ya no se para con el trabajo de fondo (04/12)») y una prueba nueva en `swing_checks.py`.

**Medido después** (copia aislada, peor que el servidor real): con los informes de 365 días y el gráfico a la vez, `/api/suite/status` responde en 0.2 s de mediana (p90 0.8 s, máximo 4 s), y el bot en 0.05 s.

**IMPORTANTE:**
- Las velas del gráfico siguen tardando 4-6 s con carga (2.5-3.8 s sin ella): es lo que tarda Bybit en mandarlas.
- El régimen de 365 días tarda más la primera vez (71 s en la prueba). Después lo guarda 30 minutos.
- El trabajo de fondo sigue gastando ~1 núcleo. Si las paradas vuelven, hay que bajar ese gasto (DX, `coin_history`).
- No cambia ninguna pantalla: no hubo que poner al día los manuales.
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Trades en Firme o de Prueba desde el Ticket y el Panel

**Pedido:** «Podemos dejar una opción de los tickets para que se pueda escoger si son trades de prueba o en firmes? así es más fácil seleccionar luego cuáles se deben borrar».

**Cambios** (`12.AltagraciaTradingSuite`):
1. **Ticket y automática de la central:** «Sus trades: En firme / De prueba». Cada orden de prueba que sale queda anotada por su número (`data/journal/test_orders.jsonl`).
2. **Panel de trading:** fila «Trade» en el cuadro de confirmar, que se recuerda; la decisión lleva `test`.
3. **Journal:** los de prueba salen con «PRUEBA», no cuentan en los análisis desde el principio y tienen su filtro «De prueba» para borrarlos juntos. «Devolver» los hace contar sin quitarles la marca.
4. Manual (Trades, panel de trading, Semáforos), notas técnicas y 7 pruebas nuevas.

**IMPORTANTE:**
- Una orden de prueba es de verdad: va a la cuenta activa del bot como cualquiera.
- Los trades de antes no se marcan solos: se apartan a mano como hasta ahora.
- El panel de acciones no tiene la opción.

### App 1 + Suite + App 15 - 4 Diciembre 2026: El Contexto OI de la Cocina ya no Traba la App

**Pedido:** «hice una estrategia en la cocina de la app en vivo y parece que quedó bien pero al pasar al backtester, armarla y pedir a la app que la use, se crashea».

**Causa:** la estrategia (BTC 5m, gatillo «Nace el respaldo OI») hacía que el motor de la cocina recalculara el Contexto OI vela por vela en Python: 7.6 s en las 48,000 velas de un pedido. El armado en la simulación lo repite con cada vela nueva (8 a 10 s por vela) y la central de la suite, en cada moneda: el registro de la app 15 muestra el servidor de la suite «caído (sigue vivo pero no responde)» a las 14:20.

**Cambios:**
1. **`oi_context.compute`** con ventanas de numpy: 0.05 s en 48,000 velas (antes 7.6 s). Cada vela nueva del armado cuesta ahora 0.6 a 0.8 s en total. Misma regla: la paridad con el gráfico sigue exacta.
2. **Prueba** de tiempo (menos de 1 s en 48,000 velas) en `tests/test_oi_context.py`. Notas técnicas.

**IMPORTANTE:**
- No se vio el fallo en la pantalla del usuario: la causa sale de los registros de la app 15 y de medir su estrategia en el motor.

### App 1 + Suite + App 15 - 4 Diciembre 2026: El Contexto OI en la Cocina

**Pedido:** «incluir este nuevo indicador en la cocina tanto en el modo en vivo como en los dos de backtesting, con bloques para armar estrategias basadas en él».

**Cambios:**
1. **`backend/oi_context.py`** (nuevo): la regla del indicador en Python, igual a la del gráfico (prueba de paridad por node con 3 juegos de ajustes).
2. **`kitchen.py`:** tres bloques en la familia «Contexto OI: respaldo y liquidaciones»: «Respaldo OI» (estado), «Nace el respaldo OI» y «Liquidación OI» (eventos), con los ajustes del indicador; la liquidación con sus condiciones (zona de liquidaciones, iguales del SMC, swing; cualquiera o todas). La tarjeta de la vela los ofrece. Sirven en la simulación manual, el backtesting global y la central en vivo (mismo motor).
3. **OI:** el de 5 minutos de Bybit al cierre de cada vela; en la suite, las últimas velas se completan con Bybit en vivo (`kitchen.OI_LIVE` en `server/main.py`).
4. **Página:** los bloques en `kitchenCatalog.js`; el kit para Sonnet se volvió a escribir.
5. **Pruebas:** `tests/test_oi_context.py` (7) y las de la cocina siguen pasando. Manual (`cocina.md`, `ind-oi.md`) y notas técnicas.

**IMPORTANTE:**
- Con BTC 15m real (dos meses): la liquidación del lado contrario a un largo, 83 veces sin condiciones, 16 en zona, 8 con SMC.
- Diferencias con el gráfico: las zonas de liquidaciones son las de la apertura de cada vela (en la simulación, solo en las últimas 1,300 velas), el delta es el estimado salvo «real», y Hyperliquid no cuenta.
- Probado en la pantalla de la cocina (copia aislada, BTC 15m al 11/10/2025): la familia aparece en el buscador, «Liquidación OI» en el paso 1 se cumple 15 veces y su fila marca las velas del desplome. Sin probar en la central en vivo de la suite; el OI en vivo (Bybit) no se probó contra la red.
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Apartar Trades sin Esperar al Servidor

**Pedido:** «el proceso de borrado o de selección, etc es muy lento. Cómo lo podemos acelerar?»

**Diagnóstico:** el bot da el journal en 0.01 s y la ruta de la suite en 0.02 s cuando está libre, pero el registro de la suite muestra al servidor entero parado a ratos (`/api/suite/status` de 10 a 20 s), junto al seguimiento de Informes de 365 días y las velas del gráfico. Marcar esperaba esa cola dos veces (guardar y volver a leer). Además, cada clic al elegir redibujaba la lista entera y la ficha abierta.

**Cambios** (`12.AltagraciaTradingSuite/web/src`):
1. **`JournalView.jsx`:** la marca se ve al instante y se guarda detrás, de a una; una lectura vieja no la deshace; si no se guarda, avisa y la lista vuelve a como está en el servidor.
2. **`JournalTrades.jsx`:** filas y ficha con `React.memo`: un clic redibuja solo su fila (300 trades con la ficha abierta: de 32 ms a 3 ms).
3. Notas técnicas y manual al día.

**IMPORTANTE:**
- Probado con un servidor aislado que tarda 6 s en cada pedido: la lista cambia en el mismo clic y el servidor queda igual después.
- Las paradas del servidor siguen: afectan a todo (la barra, la cabina, el gráfico), no solo al journal.

### App 1 + Suite + App 15 - 4 Diciembre 2026: Contexto OI, el Detalle de una Señal con un Clic

**Pedido:** «que podamos hacer click sobre uno de los círculos y nos muestre un mensaje con la información de esa señal y las velas alrededor».

**Cambios:**
1. **`OIContextIndicator.js`:** guarda dónde dibujó cada círculo y arma su detalle (`detailAt`, `signalDetail`): hora, lado y lectura, OI/delta/volumen, la zona con su fuente y precios, el barrido del SMC o el swing, las condiciones cumplidas, y una tabla de 5 velas antes y hasta 5 después (cambio, volumen contra la media, delta, cambio del OI, estado). Solo velas ya conocidas.
2. **`IndicatorManager.signalDetailAt()`** y **`MiniChart.jsx`:** el clic en un círculo abre el globo en vez del menú de niveles; su botón «Incluir en el análisis…» abre ese menú. Sirve en App 1, el 2.º gráfico, el backtesting global, la suite y la app 15.
3. **Manual** y notas técnicas al día.
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Apartar los Trades de Prueba del Journal

**Pedido:** «quiero que en el journal de la app 15 tengamos la opción de seleccionar trades para no tomar en cuenta en los análisis e incluso poder borrarlos del registro o archivarlos. Estamos haciendo debug y hay muchos trades que no se han abierto para comprar sino sólo por probar la app».

**Cambios** (`12.AltagraciaTradingSuite`, que la app 15 muestra):
1. **`journal_store.py`:** la marca de cada trade apartado en `data/journal/marks.json`: excluido, archivado o borrado.
2. **`POST /api/journal/marks`** para marcar o devolver varios a la vez.
3. **Las rutas del journal** (Bybit, Alpaca y entrenamiento) dejan fuera los apartados, salvo los abiertos; con `marked=1` la lista del Journal los trae con su marca. El informe, las medidas a Excel y el seguimiento no cuentan ninguno.
4. **Journal › Trades:** botón «Seleccionar» con su barra (Excluir de los análisis, Archivar, Devolver, Borrar… con confirmación), filtros «Excluidos» y «Archivados», filas atenuadas con «FUERA» o «ARCHIVADO», el total del día sin ellos y «Devolver a los análisis» en la ficha.
5. **Manual** (Trades y Resumen), un síntoma del diagnóstico y notas técnicas al día; 8 pruebas nuevas en `journal_checks.py`.

**IMPORTANTE:**
- «Borrar» quita el trade del journal de la suite, no del bot ni de Bybit: el bot lo volvería a traer al sincronizar. No se devuelve desde la app.
- Lo apartado sale también de la Cabina, la barra «Hoy» y los Semáforos. Un trade abierto apartado sigue en la Cabina hasta cerrarse.
- La app Android, los avisos por Telegram y correo siguen viendo todos los trades.

### App 1 + Suite + App 15 - 4 Diciembre 2026: Contexto OI, de Dónde Sale Cada Señal Ámbar

**Pedido:** «en el modo de liquidación sería bueno que diga cuál es la fuente de liquidaciones (cuál indicador) y que dibuje la zona horizontal que está mandando el indicador».

**Cambios:**
1. **La tarjeta y la lectura de la vela** nombran el indicador y la fuente: «en zona 65.8M de Liquidaciones (Coinalyze)», «en franja de largos 30.9M de Liquidaciones Hyperliquid», «barrió EQL del SMC». Con fecha oculta, sin la fuente.
2. **Sobre el precio** (`_drawSources()`): la zona que mandó, punteada en ámbar desde que nació hasta unas velas después de la señal, con su etiqueta («4 · Liquidaciones (Coinalyze) · 65.8M en 30 d»), y la línea de los iguales del SMC barridos. Ajuste «La zona, la franja de Hyperliquid o el nivel del SMC…» en «Sobre el precio».
3. **Manual** y notas técnicas al día.

### App 1 + Suite + App 15 - 4 Diciembre 2026: Contexto OI, la Señal Ámbar en Zonas de Liquidaciones y Barridos del SMC

**Pedido:** «es más útil cuando pinta de rojo o verde… el de liquidaciones no es tan efectivo»; combinarlo con el indicador de Liquidaciones y/o el de Hyperliquid para que la señal amarilla salga solo cuando el precio esté en una de esas zonas. Después: «combinémoslo de una vez con el SMC».

**Cambios:**
1. **`oiContext.js`:** ajustes `liqWhere` (zona, zona o swing, swing, siempre), `useLiqZones`, `useHyperliquid` y `zoneTolPct`; `zonesTouched()` y `liqQualifies()`. Sale `onlyAtSwing`.
2. **`OIContextIndicator.js`:** cada candidata busca la zona que dibujaría Liquidaciones a la hora de la vela (solo con lo conocido) o, en vivo, una franja de Hyperliquid del mismo lado; si no cumple, no se marca. La tarjeta dice la zona («en zona de liq. 61.9M») o por qué no hay zonas.
3. **Barrido de iguales del SMC:** `equalSweeps()` repite la regla de EQH/EQL del SMC (con sus ajustes, aunque esté apagado); coincide con el SMC en 21 de 21 barridos de una prueba con 2,000 velas. La candidata cuenta si barre los iguales del lado liquidado en esa vela o la anterior.
4. **Condiciones combinables** (`liqAtZone`, `liqAtSmc`, `liqAtSwing`, «cualquiera» o «todas»); de fábrica zona o SMC, y con las dos el número lleva un aro.
5. **`OIContextSettings.jsx`:** las condiciones y las dos fuentes de zonas. **Manual** y notas técnicas al día.

**IMPORTANTE:**
- Probado en la copia aislada con BTC 15m el 10/10/2025 (las liquidaciones del desplome salen en zonas de 60-62M), sin errores. Hyperliquid sin probar (solo en vivo en la suite).
- Ese día de desplome salieron 9 señales: las zonas cerca del precio son varias y angostas, y un día violento toca muchas. Sin medir.

### Altagracia unificada (carpeta 15) - 4 Diciembre 2026: Arranque Rápido con Código Nuevo, y el Servidor Vivo que no Responde

**Pedido:** «el inicio de la app funcionaba bien pero en algunas ocasiones se está demorando»; tras el diagnóstico, «Sí, hazlo aquí».

**Diagnóstico (su `app.log`):** dos causas. (1) Esperas de 2 minutos (03:21 y 03:25): el servidor de la suite seguía vivo pero ya no escuchaba (WinError 64, ya corregido con `accept_guard.py`); su `cmd` tenía el registro abierto y la app esperaba su «arranque en curso». (2) De 20 a 50 s cada vez que entraba código de la suite o de App 1 a main: se esperaba el armado de las páginas (15-40 s), luego el reinicio del servidor con código viejo, y el backend de App 1 esperaba a su página. Sin código nuevo, 3-4 s.

**Cambios** (`15.AltagraciaUnificada`):
1. **La página anterior se muestra enseguida** y la nueva se arma por detrás (`lib/build.cjs`: `pageState`, armado en `data/armando`, `publish` sin vaciar `dist`). Al terminar, la suite se recarga sola; App 1 solo si todavía no se ha usado, si no, aviso en la bandeja. Solo la primera vez se espera.
2. **El backend de App 1 se lanza a la vez** que se prepara su página.
3. **El servidor vivo que no responde se reconoce en segundos** (`sysproc.logHolders`: quién tiene abierto su registro y desde cuándo). La suite y App 1 lo cierran y se lanzan de nuevo; el bot se marca en rojo y «Reiniciar» lo resuelve. En la revisión cada 10 s, uno propio vivo que no responde pasa a «caído» tras 3 vueltas (antes seguía en verde).

**IMPORTANTE:**
- `run_checks.cjs` 36 de 36 (cuatro nuevas). Probado en la app de prueba con código nuevo: ver `NOTAS_TECNICAS.md`.
- El bot del usuario corre desde el 03/12 22:13, sin `accept_guard.py`: conviene reiniciarlo sin posiciones abiertas.
### App 1 + Suite + App 15 - 4 Diciembre 2026: Indicador Contexto OI (Respaldo y Liquidaciones)

**Pedido:** un indicador con el open interest, el delta y el volumen, con dos modos: movimientos con respaldo (OI subiendo, delta a favor y volumen creciendo como filtro) y liquidaciones (caída brusca del OI con delta y volumen grandes, normalmente barriendo un swing). Primero 3 prototipos; eligió el C con el histograma de A, y después pidió poder apagar la barra y el histograma por separado, con los colores del histograma iguales a los de la barra (prototipo E, https://claude.ai/artifact/SjjFAcWRaPvibyYjnKar6S).

**Cambios:**
1. **`indicators/oiContext.js`** (nuevo): el cálculo de los dos modos, sin mirar al futuro (OI al cierre de cada vela, swings confirmados).
2. **`indicators/OIContextIndicator.js`** (nuevo): panel con barra de confluencia e histograma del cambio del OI, los dos con los mismos colores (verde, rojo, tenue, gris y ámbar) y cada uno con su interruptor; sobre el precio, la tarjeta «Contexto ahora» con ✓/✗ del OI, el delta y el volumen, y las liquidaciones numeradas (el mismo número en el precio, el histograma y la tarjeta).
3. **`OIContextSettings.jsx`** (nuevo): ajustes de los dos modos y de lo que se dibuja, por moneda.
4. **Registrado** en la simulación de App 1, el 2.º gráfico, el backtesting global y el gráfico de la suite (y por eso en la app 15).
5. **Manual:** `app1/ind-oi.md` con la sección del Contexto OI, `app1/indicadores.md` y un síntoma más en el diagnóstico.

**IMPORTANTE:**
- Probado en una copia aislada de App 1 (BTC 15m, 09-10/10/2025, a 1366x768): tarjeta, números, panel y los interruptores, sin errores en la consola. Sin probar en la suite en vivo ni dentro de la app 15 (usa el mismo código).
- No está medido: es contexto, no una señal. Sin Order Flow encendido el delta es el estimado (lo dice la tarjeta). En la prueba salieron 5 liquidaciones en día y medio, ninguna en un swing intacto: los umbrales de fábrica pueden necesitar ajuste.
- Falta lo que el prototipo mostraba como salida (Semáforos, bloque de la cocina, aviso por Telegram, medida del journal).
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: El Cuadro de Confirmar Orden ya no se Corta

**Pedido:** «en el panel de trading se nos queda cortado», con una captura del cuadro «Confirmar orden DEMO en Cuenta principal» cortado por los dos lados.

**Cambios:**
1. **Causa:** la barra lateral (`.backtesting-sidebar`) tiene `transform` para su animación, y eso encierra cualquier `position: fixed` de adentro en sus 340 px.
2. **Arreglo:** el cuadro de confirmar de `TradingPanel.jsx` (criptos) y el de `StockTradingPanel.jsx` (acciones) se dibujan en el `body` con `createPortal`, centrados en la ventana.
3. **Rayas a la derecha:** ya fuera de la barra, la tabla salía del cuadro (no parte el texto y «Pierde / gana» es más largo que el cuadro) y sus rayas pasaban del borde. La columna de los valores parte el texto solo en este cuadro (`suite.css`); comprobado en el navegador con el CSS real: la tabla mide lo mismo que el cuadro.

**IMPORTANTE:**
- Revisado con esbuild. La cocina ya usaba un portal para su cuadro emergente por lo mismo.

### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Guía en PDF de los Avisos por Telegram y Correo

**Pedido:** «haz ahora una guía en pdf con un paso a paso sobre lo que debemos hacer con el tema de las notificaciones de telegram y correo, también con pasos a seguir para troubleshooting».

**Cambios:**
1. **`docs/guias/GUIA_AVISOS_TELEGRAM_CORREO.pdf`** (11 hojas): cómo funciona y dónde está; Telegram paso a paso (@BotFather, escribirle al bot, chat id, prueba); el correo con Brevo (remitente verificado, SMTP key) o Gmail (contraseña de aplicación), y por qué Hotmail no sirve; qué se avisa y el registro; el mensaje y el correo al abrir y al cerrar; probar de punta a punta en Demo, y el diagnóstico en tablas (síntoma, por qué, qué hacer) para Telegram, correo, ninguno y «llega pero no cuadra», con dónde mirar.
2. **`docs/guias/avisos-telegram-correo/`**: `guia.html`, `ejemplos.py` (el mensaje y los correos con las funciones del servidor), `capturar.cjs`, `pdf.cjs` y `LEEME.md`. Capturas de una suite aislada con datos de ejemplo (nada del usuario).
3. **Arreglo encontrado al armarla:** el aviso de cierre adjuntaba la imagen como `apertura.png`; ahora `cierre.png` (42 de 42 pruebas).
4. **Manual:** `suite/bot-config.md` remite a la guía.

**IMPORTANTE:**
- **Visto** el PDF hoja por hoja. El Telegram de cierre de ejemplo repite la imagen de apertura (lo dice la guía).
- Las rutas de los menús de Brevo pueden cambiar; la guía da también las direcciones directas.
### App 1 + Suite + App 15 - 4 Diciembre 2026: Lector VPA sin Histograma y Ancho por Volumen más Notorio

**Pedido:** «poder apagar el histograma (que no aparezca abajo en el canvas) desde el modal» y «poder filtrar el volumen usado para el cálculo del ancho de las velas» con «Velas con ancho por volumen».

**Cambios:**
1. **Histograma abajo del gráfico** (`show.panel`, encendido de fábrica): apagado, `VPAIndicator.getHeight()` da 0 y el panel no ocupa lugar; las marcas y el ancho de las velas siguen. Antes «Medidor en el panel» solo quitaba las barras y el panel quedaba vacío.
2. **Escala del ancho** (sale con el ancho por volumen encendido): de / a veces lo normal de su hora, de fábrica 0.15 y 2 (la curva de antes). Con el primero o menos, la vela más angosta; con el segundo o más, llena su lugar; en medio crece (`volumeWidthFactor(rv, from, to)` en `vpa.js`, `widthFrom` y `widthTo` fuera de `params`). Primero fue un filtro que dejaba las velas bajo el umbral con el ancho de siempre; el usuario pidió cambiarlo porque así una vela floja «se vería como si tuviera buen volumen». Con «de 1 a 2», lo normal o menos queda angosto y solo se ensancha el buen volumen.
3. **La más ancha** (de fábrica 1 vez su lugar, hasta 3): pedido después, «que llene un poco más» con volumen muy alto. Pasado el segundo valor de la escala la vela sigue creciendo hasta ese tope; `MiniChart` dibuja esas velas al final, encima de sus vecinas. Con 1.6 y la escala de fábrica, 5 veces el volumen normal llega a 1.6.
4. **Manual:** `app1/ind-vpa.md` con las opciones y el error común del panel que no se iba.

**IMPORTANTE:**
- Es el modal de App 1 (`VPASettings.jsx`), el mismo que usan la suite y la app 15: vale en las tres.
- Revisado con esbuild, la lógica con Node y `vpa.parity.test.mjs` pasa (con los casos de la escala; lo normal da ahora 0.697 en vez de 0.7). **Sin probar en pantalla**; la captura `app1-ind-vpa-ajustes.png` del manual no muestra las opciones nuevas.

### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: Aviso de Cada Posición por Telegram y Correo

**Pedido:** «enviar mensajes a telegram y a un correo electrónico cada que se abra una posición, ya sea de manera manual, semiautomática o automática»; el correo con la información del trade y Telegram con la orden y la imagen del journal. Y revisar qué tipos de órdenes manda la app a Bybit.

**Cambios:**
1. **`server/trade_notify.py`** (nuevo): vigila el journal del bot cada 5 s y, en cada apertura nueva, espera la imagen de apertura del journal (hasta 75 s; si no, la de la decisión) y manda Telegram (foto con la orden) y correo (todo el trade, la imagen adjunta). Distingue manual, semiautomática (ticket), automática y otras alertas, cada una con su interruptor. Rutas `/api/notify`, `/api/notify/config` y `/api/notify/test`.
2. **Bot › Configuración › «Avisos (Telegram y correo)»** (`NotifyConfig.jsx`): token y chat id, servidor de correo, prueba de cada canal, qué aperturas se avisan y los últimos avisos. Con las piezas de estilo de las otras secciones.
3. **Pruebas:** `tests/notify_checks.py` (26 de 26); `run_checks.py` sigue 55 de 55.
4. **Manual:** `suite/bot-config.md` con la sección de avisos y el diagnóstico «No me llegó el aviso…».
5. **Tras la primera prueba del usuario:** escribió el chat id y pulsó «Enviar prueba» sin «Guardar», y no pasó nada (el botón esperaba lo guardado). Ahora «Enviar prueba» guarda antes lo escrito y se activa con lo que hay en los campos.
6. **El correo:** con «ALTAGRACIA_BOT» de remitente, Gmail cortaba la conexión (SMTPServerDisconnected): se usaba como dirección de envío. Ahora un remitente sin @ es solo el nombre visible y el envío sale siempre del usuario (28 de 28 pruebas). Telegram ya se probó con una apertura manual real en Demo, con su imagen.
7. **Seguía cortándose:** la clave guardada no era una contraseña de aplicación (11 caracteres, no 16 letras), y Gmail cortaba al iniciar sesión. El error dice ahora el paso (conectar, cifrar, iniciar sesión, enviar) y, con Gmail, pide la contraseña de aplicación; sus espacios se quitan solos (30 de 30 pruebas). La conexión a smtp.gmail.com por 587 y 465 se comprobó desde este PC.
8. **Con Brevo:** Telegram llegó y el correo quedó «enviado» (Brevo lo aceptó) pero no apareció en Gmail: salía con remitente `…@smtp-brevo.com`, que no es un remitente verificado. «Remitente» acepta ahora «Nombre <correo>» para poner el verificado (31 de 31 pruebas). Hotmail personal no sirve por SMTP con clave (Microsoft pide OAuth).
9. **El cierre también** (pedido: «también envíe un mensaje al cerrar cada trade, con el mismo formato»): resultado en USDT y R, salida, por dónde salió, duración y la imagen de cierre del journal; interruptores «Aperturas» y «Cierres» en la página. 41 de 41 pruebas; la página vista en la suite aislada.

**IMPORTANTE:**
- Sin probar con Telegram ni un correo reales: faltan el token del bot de Telegram y la contraseña de aplicación del correo del usuario. La captura del manual (`suite-bot-monedas.png`) no muestra la sección nueva.
- Los avisos los manda el servidor de la suite: con la suite cerrada no hay aviso, y con la ventana cerrada no hay imagen (sale el texto).
- Revisión de los tipos de orden (sin cambios en el bot): el panel elige Market o Limit (en «Automática», Market si la entrada está a 0.1 % del precio, Limit si está del lado bueno; nunca stop); la central (ticket y automática) siempre Market; las alertas de otras apps, Market salvo que traigan Limit. Market sale IOC y Limit GTC; Limit fuerza el método integrado; SL y TP se disparan por el último precio y salen a mercado; cerrar es Market reduceOnly.

### App 1 (y la app 15) - 4 Diciembre 2026: Guía en PDF de las Reglas con Sonnet

**Pedido:** «puedes hacer una guía pdf con el procedimiento para las reglas con sonnet?»

**Cambios:**
1. **`docs/guias/GUIA_REGLAS_CON_SONNET.pdf`** (11 hojas):
   - el recorrido en cinco pasos, los botones de la sección Guardar y un esquema del chat con Sonnet;
   - pegar la respuesta, revisar las capas y la salida, y los avisos al pegar con qué hacer en cada uno;
   - el bloque por fórmula (dónde está, escribirlo y corregirlo, la tabla de series, funciones y ejemplos), probar y consejos.
2. **Nueve capturas** de una copia aislada (backend en el 9100 con estrategias temporales, página en el 5180), tomadas con `capturar.cjs` a 2x; el texto en `guia.html` y el PDF con `pdf.cjs` (`docs/guias/reglas-con-sonnet/`, con su `LEEME.md`).
3. **Arreglo encontrado al capturar:** en las opciones de un bloque por fórmula, la revisión de la fórmula guardada (al abrirlo) podía llegar después de la de «Aplicar» y borrar el aviso en rojo. Ahora solo cuenta la última (`KitchenPanel.jsx`).
4. **Manual:** `app1/cocina-formula.md` remite a la guía.

**IMPORTANTE:**
- Las fórmulas de ejemplo de la guía se revisaron con `kitchen_formula.check`. El esquema del chat no es una captura de claude.ai.
- **Visto** el PDF hoja por hoja. Sin capturas en la simulación manual ni en Electron de la app 15 (la cocina es la misma).

### Guías de indicadores - 4 Diciembre 2026: Guía del Contexto OI

**Pedido:** «tenemos un nuevo indicador que funciona con el open interest, el volume delta y las liquidaciones. Quiero que hagas un manual como los que hicimos esta mañana».

**Cambios:**
1. **`docs/guias/indicadores/pdf/GUIA_CONTEXTO_OI.pdf`** (12 páginas, de `contexto-oi/guia.md`): qué responde, el modo respaldo y el modo liquidación con la regla de `oiContext.js` y un esquema de los dos, las condiciones de zona, SMC y swing, la tarjeta, las señales numeradas con su zona, el detalle con un clic, los ajustes, lo que falta medir y las trampas.
2. **Capturas** de la copia aislada (BTC 15m del 10/10/2025 y 1h del 5/3/2026), con `capturas_trio.py`; el detalle con un clic simulado sobre la señal 7. Esquema con `esquemas_contexto_oi.py`.

**IMPORTANTE:**
- El Contexto OI toma el OI al cierre de cada vela: no tiene la vela de atraso del panel Open Interest (la guía lo explica).
- Sin medir: la guía lo dice.

### Guías de indicadores - 4 Diciembre 2026: Las Once Guías en PDF de los Indicadores

**Pedido:** guías en PDF para cada indicador de la app 15, «similar a las de VPA y elementos de order flow, con imágenes y explicaciones claras y profundas». Se aprobó el concepto (10 guías por familia) y el piloto con la de Interés abierto.

**Cambios:**
1. **`docs/guias/indicadores/`** (nueva), con su `LEEME.md`: la lista de las 10 guías, el formato del texto y cómo se arma.
2. **La guía piloto:** `pdf/GUIA_INTERES_ABIERTO.pdf`, de `interes-abierto/guia.md`. Trata Open Interest (Histogram, Cumulative y Flow) y OI-Volume Confluence: qué es el OI, de dónde salen los datos, el cálculo de cada modo tomado del código, la confluencia paso a paso, los ajustes, cinco casos reales de BTC 1h, lo medido antes y una medición nueva, dónde más se usa (cocina, backtesting global, suite), errores comunes y una ficha.
3. **Herramientas** (`herramientas/`):
   - `guia.cjs` arma el PDF con Electron, como los del manual. Lee capturas con recorte y números, esquemas SVG, avisos y tablas.
   - `servir_app1.mjs` sirve la página de App 1 en 9351 contra un backend aislado, cambiando su `config.js` al vuelo como la app 15.
   - `casos_oi.py` elige los casos con el cálculo del panel y hace la medición.
   - `esquemas_oi.py` dibuja los 5 esquemas con las fórmulas del panel.
   - `capturas_oi.py` escribe la lista de capturas.
4. **La guía del VPA** (pedida después: «haz la del VPA, con esfuerzo bajo y medidos el gasto del plan»): `pdf/GUIA_VPA_INDICADORES.pdf` (18 páginas), de `vpa/guia.md`. Trata el Lector VPA (lo normal por hora, grados, tramo, el medidor con sus pesos, los diez elementos con su regla exacta del código) y el Volumen de Respuesta, con 7 capturas, 2 esquemas (`esquemas_vpa.py`), 5 casos de BTC 4h elegidos con `backend/vpa.py` (`casos_vpa.py`), los ajustes y lo medido.
5. **Cuatro guías más** (pedidas en ese orden, «seguimos midiendo el consumo»):
   - `GUIA_ESTRUCTURA_SMC.pdf` (17 páginas, `smc/`): pivotes, BOS y CHoCH, OB y breakers, iguales y barridos, rango; casos de BTC 4h elegidos con `backend/smc.py` (`casos_smc.py`).
   - `GUIA_EL_LIBRO.pdf` (12 páginas, `libro/`): mapa de liquidez, niveles sostenidos y defensa de zona (con la regla de cada letra de `book_study.pattern`), desde una suite aislada que lee el libro grabado.
   - `GUIA_ORDER_FLOW.pdf` (15 páginas, `order-flow/`): footprints y Elementos OF en la caída del 10/10/2025, con un esquema del footprint.
   - `GUIA_VWAP.pdf` (13 páginas, `vwap/`): la fórmula, los tres tipos, las bandas y las barras de volatilidad (BandWidth, BBWP, TTM, con sus colores).
6. **Tres más** (pedidas después): `GUIA_VOLUMEN_PERFIL.pdf` (12 páginas: qué es real y qué estimado en cada uno), `GUIA_NIVELES.pdf` (12: EMA, FVG con esquema, S&R, S&R v2, Swing, Range Detection y Rangos horizontales) y `GUIA_LIQUIDACIONES.pdf` (12: fuentes y cuándo se conoce cada dato, cómo se arman las zonas, velas fijadas). Después, `GUIA_PATRONES.pdf` (10 páginas: la regla de cada vela de rechazo con esquema, Validated Only, Double Top/Bottom) y `GUIA_WILLIAMS.pdf` (10: Alligator, fractales, la regla real de los tres sabios de los motores 10 a 14, AO, AC, Gator, MFI y zonas). Capturas con `capturas_trio.py`. **Con eso están las 10 guías (11 PDF, con la del VWAP aparte).**
7. **`docs/manual/herramientas/capturar.cjs`:** `CAPTURAS_DIR` elige otra carpeta de capturas, y una marca con `punto` pone el número en un lugar fijo, para lo que se dibuja en el lienzo del gráfico. El manual no cambia.

**IMPORTANTE:**
- **El panel de Open Interest va una vela atrasado.** Cada vela toma el OI de su inicio, así que su barra es el cambio de **la vela anterior**. En la caída del 10/10/2025, el OI de 5 minutos cae entre las 16:10 y las 16:25 (hora de Colombia), y la barra de −17,559 sale en la vela de las 17:00. La confluencia compara el delta de una vela con el OI de la anterior. Los filtros del backtesting global usan el OI al cierre y no tienen el atraso. No se cambió el código: la guía lo explica como trampa.
- **Los grupos de la confluencia** cuentan barras seguidas entre las dibujadas, no velas seguidas. Un «4x» real abarca cuatro días.
- **Medido para la guía** (BTC 4h, 2021-2026): después de un día en cada cuadrante de precio y OI, ninguno se separa del promedio en las 6 velas siguientes.
- El backend aislado reescribe `backtesting_cache/BTCUSDT_backtesting_data.json.gz` (restaurado con git). Las alertas de Rejection Patterns a `localhost:5000` solo salen fuera de la simulación: las capturas no las mandaron.
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: El Servidor ya no Deja de Escuchar

**Pedido:** la app 15 no abría: «Servidor de la suite: error · no respondió el arranque en curso».

**Causa:** el servidor de la suite seguía vivo (grabando) pero ya no escuchaba en el 13000. En `suite.log`: «Accept failed on a socket» con `OSError [WinError 64] El nombre de red especificado ya no está disponible`. En Windows, asyncio (Proactor, Python 3.14) cierra el socket que escucha ante cualquier error al aceptar, y un cliente que se va a mitad del accept da ese error. No venía del cambio del journal; las pruebas en el navegador de esa tarde pudieron ser el cliente que se fue.

**Cambios:**
1. **`server/accept_guard.py` (nuevo):** reemplaza el bucle de accept de asyncio por uno igual que, con WinError 64, 1236, 10053 o 10054, descarta esa conexión, lo anota en el registro («accept: el cliente se fue… sigue escuchando») y sigue aceptando. Cualquier otro error se comporta como antes.
2. **`server/main.py`:** lo instala antes de `uvicorn.run`.

**IMPORTANTE:**
- Probado con un servidor de asyncio y un accept que falla con WinError 64: sin la protección, las conexiones siguientes no entran; con ella, sí.
- Después, a pedido del usuario («Sí, en los dos»), el mismo `accept_guard.py` va en el bot (`3.TradingBot_Python/backend`, Python 3.13, lo instala antes de `uvicorn.run` con la etiqueta BOT) y en el backend de App 1 (Python 3.14, al cargar `main.py`, que también vale con `--reload`, etiqueta APP1). Cambiar otra versión de Python no ayudaba: la falla está en 3.13 y en 3.14. Probado con el Python de cada uno. Toma efecto al reiniciar cada proceso.

### Instalador (carpeta 16) - 4 Diciembre 2026: Exportar los Datos por Monedas, para una USB

**Pedido:** llevar en una USB solo BTC y ETH para empezar, y después ir copiando las otras monedas hasta completar el almacén.

**Cambios:**
1. `EXPORTAR_DATOS.bat F:\Altagracia BTCUSDT ETHUSDT`: solo el almacén (store y flow) de esas monedas, más lo liviano y las velas del backtester, sin las acciones de Alpaca (unos 5 GB con BTC y ETH). Sin monedas, todo como antes.
2. Por tandas: otras monedas a la USB y el mismo Setup otra vez en el otro PC; copia solo lo que falta y conserva claves y registros.

**IMPORTANTE:** la suite pone al día sola solo las monedas que ya tienen almacén. Probado con la copia de prueba (4 casos).
### Altagracia Trading Suite + App 15 - 4 Diciembre 2026: La Regla del Laboratorio y las Medidas en Dibujos

**Pedido:** en la ficha del trade del journal, «Regla del laboratorio» y «Medidas» eran todo texto y no eran fáciles de entender; pidió un prototipo visual que cupiera en el panel. Tras verlo en el lienzo: «hagámoslo así pero que el rojo sea más suave, como en tonos pastel», y un PDF que explique cada aspecto con imágenes de lo construido.

**Cambios:**
1. **`web/src/JournalVisual.jsx` (nuevo):** `ReadingVisual` dibuja la lectura de la regla: el puntaje (x de 8 partes, barra de segmentos y lista ✓/×, franja de lectura parcial), los tres marcos (contexto, eficiencia, volumen a favor e impulso), «Dónde entró» (regla de precio con la entrada, la zona y los impulsos, y lo que daría el azar), el OI por hora, el volumen de 15m contra 1x y el medidor VPA de −2 a +2 con cada marco. `MeasuresVisual` dibuja las medidas: el balance (a favor, sin inclinarse, en contra), las 4 que más empujan de cada lado, cada grupo plegable como mapa de calor por marco (15m, 1h, 4h) o en fichas con su barra (percentil, posición, hora, parejas delante/detrás, con dirección, veces lo normal).
2. **`JournalParts.jsx`:** `ReadingTable` y `MeasuresTable` usan esos dibujos; los avisos (abierto, leyendo, sin lectura) y los momentos siguen igual. «Los tres» pasa a **Comparar**: cada celda con su valor al decidir y al cerrarse. Lo que calculan el servidor y App 1 no cambió.
3. **`ux.css`:** las clases `jv-*`, con las variables `--ux-*` del estilo elegido; el rojo es pastel (`--ux-down` mezclado con la tarjeta, 9-30% en las celdas), el verde más vivo.
4. **Guía PDF:** `docs/guias/GUIA_REGLA_Y_MEDIDAS.pdf` (14 páginas, 36 capturas a 2x): cada parte de la regla con su umbral sacado de `observer.py` de App 1, los momentos, el balance con su tabla de escalas, la leyenda y cada grupo de medidas. Fuente en `docs/guias/regla-y-medidas/` (`guia.html`, `capturar.cjs`, `pdf.cjs`, la página de muestra y `LEEME.md`).
5. **Manual:** `suite/journal-trades.md` al día, síntoma nuevo `suite.regla-parcial` en el diagnóstico y los PDF del manual rehechos.

**IMPORTANTE:**
- Qué medida tiene dirección se decide en el dibujo por su nombre («a favor», más `ctx_` y `vol_bias_`), sin posiciones, distancias ni conteos. La escala de cada color está en `scaleOf` de `JournalVisual.jsx`.
- Probado en el navegador con los trades reales (LPTUSDT y otros) en Nítido y con colores oscuros puestos a mano en la página; sin probar en la app 15 de Electron ni en los otros estilos guardados.
- Las capturas de la guía salen de la lectura guardada de dos trades (LPTUSDT largo, INJUSDT corto) en una página de muestra, sin el bot ni la cuenta. Sus datos (`muestraDatos.json`) no van al repositorio.

### Altagracia unificada + instalador (carpeta 16) - 4 Diciembre 2026: Instalar Altagracia en Otro PC

**Pedido:** el instalador profesional de la app 15 para otro PC (otra cuenta de Windows, sin OneDrive, otra cuenta Bybit Demo y otra de Alpaca paper), en una carpeta nueva, hecho de forma autónoma y probado en cada etapa.

**Cambios:**
1. **`ORDERFLOW_DATA` en un solo lugar:** `of_paths.py` en el backend de App 1 (13 archivos lo usan, y las carpetas que App 1 guardaba junto a su backend), `settings.py` de la suite, el panel de Order Flow. De fábrica, la ruta de siempre.
2. **Carpeta de la instalación (`ALTAGRACIA_HOME`):** la variable o `instalacion.json` en la raíz del programa. Con ella, App 1, la suite, el bot, la tarea de liquidaciones y la app 15 leen sus datos, claves y configuración de esa carpeta. Sin ella, nada cambia.
3. **App 15:** «Exportar mis registros…» e «Importar registros de otro PC…» en el menú Altagracia (`lib/registros.py`): el Observador, la cocina, las sesiones de App 1 (de su IndexedDB), el journal y la central de la suite y los trades del bot. Las estrategias se suman sin repetir; lo demás entra aparte en `OrderFlowData/del_otro_pc/<pc>_<fecha>`; las sesiones con «(del otro PC: …)».
4. **`16.AltagraciaInstalador/`:** `ARMAR.bat` arma `Altagracia-Setup-1.0.0.exe` (NSIS con desinstalador; Python 3.14 con todos los paquetes, las dos páginas armadas, Electron y el código). El asistente pide la carpeta del programa y la de datos, «Copiar la historia de mercado del disco», las claves (Bybit Demo, Alpaca paper, Coinalyze) y las opciones (acceso directo, menú Inicio, abrir con Windows, tarea diaria). `EXPORTAR_DATOS.bat` arma `datos\` en el disco externo. Actualizar = otro Setup encima.

**IMPORTANTE:**
- Probado de punta a punta en este PC, en otra carpeta y con otra carpeta de datos, puertos aparte y claves falsas: instalar, la app con la suite y App 1, el bot en Demo, exportar e importar, actualizar y desinstalar. Ninguna orden; los procesos del usuario sin tocar.
- **Sin probar con otro usuario de Windows** (no creé una cuenta) ni el asistente con ventanas (se probó en silencio). El Setup no está firmado: SmartScreen avisa.
- Las pruebas de App 1 y de la suite dan lo mismo antes y después. Detalle en `16.AltagraciaInstalador/NOTAS_TECNICAS.md`.
### App 1 (y la app 15) - 4 Diciembre 2026: Reglas Nuevas sin Código: Bloque por Fórmula y Kit para Sonnet

**Pedido:** «cómo podemos hacer nuevas reglas para la cocina de estrategias en app 15 utilizando sonnet en un plan gratuito de claude en lugar del max?» y luego «ok, hagamos los 2. En la app 15» (el bloque por fórmula y el kit para pegar estrategias).

**Cambios:**
1. **Bloque por fórmula** (`backend/kitchen_formula.py`, nuevo): una condición escrita a mano sobre las velas, como `cierre > ema(cierre, 50) y volumen > 2 * media(ant(volumen, 1), 20)`.
   - Dos bloques en la familia «Fórmula escrita a mano»: `fx` (estado) y `fxe` (evento: la vela en que pasa de no a sí).
   - Series: apertura, alto, bajo, cierre, volumen, atr, hora, dia, lado y delta (real, con almacén). Funciones: ema, media, rsi, maximo, minimo, suma, mediana, desv, ant, cruza_arriba, cruza_abajo, mayor, menor, abs, signo.
   - Se lee con `ast` y nunca se ejecuta. `ant` solo mira atrás; una vela sin dato no cuenta. `ema(cierre, 50)` es la EMA 50 de los demás bloques.
   - La caja de la fórmula se revisa con «Aplicar» (Ctrl+Enter) en `POST /api/kitchen/formula/check`; el motivo sale en rojo.
2. **Kit para Sonnet** (`kitchenKit.js`, nuevo), en la sección Guardar de la cocina:
   - «Copiar kit para Sonnet» y «Bajar el kit (.md)»: el formato y todos los bloques, armados con el catálogo de la página (unos 42 KB). También en `docs/KIT_COCINA_SONNET.md` (`node tests/kitchen_kit.mjs`).
   - «Pegar estrategia (JSON)»: toma el bloque JSON de la respuesta entera de la IA y lo abre como borrador sin guardar; dice qué bloques descartó, si faltaba la salida y qué fórmulas no valen.
   - «Copiar como JSON»: la estrategia de la cocina, para guardarla aparte o pedir cambios.
   - Si el sistema no deja copiar, el texto queda a la vista para copiarlo con Ctrl+C.
3. **Manual:** página nueva `app1/cocina-formula.md`; `app1/cocina.md` y el síntoma `app1.cocina-formula` del diagnóstico, al día.
4. **Pruebas:** `tests/test_kitchen_formula.py` (31, con «lo ya cerrado no cambia al llegar velas nuevas»); `test_kitchen.py` conoce el evento nuevo. Pasan las de la cocina (138), `kitchen.test.mjs` (46) y `test_search_kitchen.py` (11).

**IMPORTANTE:**
- La app 15 usa la misma cocina de App 1: hay que reiniciar el backend de App 1 y volver a armar su página (`build_app1.mjs`) para verlo ahí.
- Nada de esto valida una estrategia: lo dice «Probar» en el backtesting global.
- **Visto** en una copia aislada (backend del worktree en 9100 con estrategias en una carpeta temporal, página en 5180), a 1366×768, en el backtesting global: pegar con un bloque inventado y una fórmula mala, corregirla (14,730 de 129,214 velas en la fase 1), el evento por fórmula (11,445) y copiar el kit con un clic. Sin ver en la simulación manual (la copia no terminó de cargar las velas), en Electron ni en Oscuro. Sin capturas nuevas para el manual.
- **Después (04/12, al revisar «pruebaSonnet»):** al pegar, un estado dentro de un paso quedaba sin su «se cumple en esas velas» y un evento en el contexto sin su «en las últimas N velas»: el motor lo ponía solo, pero la página lo rotulaba distinto. `normalizeDoc` lo saca ahora de la capa, como `addBlock`.
### Altagracia unificada + Suite - 4 Diciembre 2026: El Mapa de Liquidez sin Etiquetas Encima

**Pedido:** «mirando el heatmap de la app15, veo que aparecen muchos mensajes encima del gráfico y no se ve lo que ocurre»; eligió mostrar el detalle solo al pasar el mouse y juntar las leyendas de arriba en una fila corta («haz a+d, para la app 15, las otras las estamos dejando atrás»).

**Cambios:**
1. **`indicators/overlayHover.js` (nuevo):** fichas cortas en una sola fila arriba (`legendChip`) y globos de detalle que se dibujan al final, encima de todo (`addTip`, `drawTips`). La fila y los globos viven en el `priceContext` de cada cuadro.
2. **El gráfico (`MiniChart.jsx`)** pasa la posición del mouse a los indicadores (`priceContext.mouse`, null al salir o al arrastrar); `IndicatorManager.renderOverlays` dibuja los globos al final.
3. **Defensa de zona:** solo los círculos con su letra; el detalle de una visita (cuánto quedó, lo negociado, la antigüedad) al pasar el mouse por ella. Las zonas cercanas al precio, una marca chica en el borde derecho («DX ◂»), con su estado al pasar el mouse. Antes, la última visita de cada zona y cada zona cercana llevaban una etiqueta larga siempre a la vista.
4. **Las cuatro leyendas** (mapa, niveles sostenidos, defensa y liquidaciones de Hyperliquid), antes una línea larga cada una, son fichas: «Mapa 30 min ■ compra ■ venta», «Niveles ≥ 30 min», «Defensa 12/31», «Liq. HL»; con ⓘ, la explicación al pasar el mouse. Error y «cargando…» siguen a la vista.
5. **Manual:** `suite/mapa-liquidez.md` al día.

**IMPORTANTE:**
- El código es de App 1 (lo usan la suite y la app 15): App 1 también lo ve así donde tenga esas capas.
- Probado en el navegador con datos inventados (círculos, fichas, globos de una letra, una zona y una ficha). Sin ver en la app 15 con libro real ni en Oscuro. La captura `suite-mapa.png` del manual sigue con las leyendas viejas.

### Altagracia unificada (carpeta 15) - 4 Diciembre 2026: Copia de los Artefactos de claude.ai

**Pedido:** «revisa los artefactos y guarda una copia en la carpeta de la app15», por si la cuenta deja el plan Max (la ayuda de Anthropic no dice qué pasa con ellos al bajar al plan gratuito).

**Cambios:**
1. **`15.AltagraciaUnificada/artefactos/`:** los 12 artefactos de la cuenta en su última versión, uno por carpeta (`01_` a `12_`), con `LEEME.md` (título, fecha y enlace de cada uno). 75 archivos, 6,8 MB; las huellas sha256 coinciden con las del servidor. Ninguno tenía imágenes ni archivos subidos aparte.
2. **Tres páginas web** (Gimnasio Trading, Price ladder y footprint, Laboratorio de Order Flow): un `index.html` completo cada una. El laboratorio (4,7 MB) es la copia local de `OrderFlowData\research\lab\laboratorio.html`, igual a la publicada salvo las primeras líneas que pone el servidor. Cada una se abre con su `.bat` en la carpeta de la app 15 (`ABRIR_GIMNASIO_TRADING.bat`, `ABRIR_PRICE_LADDER.bat`, `ABRIR_LABORATORIO_ORDER_FLOW.bat`), pedidos después.
3. **Nueve lienzos** (manuales, panel del backtesting global, informes del journal, barrido y búsqueda, radiografía del trade, tira de los semáforos, watchlist, concepto de Bot/Journal/Semáforos, editor por bloques): sus pantallas `project/*.dc.html` y `project/canvas.json`.

**IMPORTANTE:**
- El visor «Design» que dibuja los lienzos en claude.ai es de Anthropic y no se descarga: fuera de claude.ai se ve el contenido, pero lo interactivo o la colocación pueden fallar.

### App 1 + Altagracia Trading Suite - 4 Diciembre 2026: El Manual Completo (fases 2 a 5)

**Pedido:** «Haz ahora las demás fases de manera completamente autónoma con gráficos claros y explicativos de cada parte de la app. Muéstrame el trabajo ya terminado.»

**Cambios:**
1. **Fase 2, el resto de las páginas (47 nuevas):**
   - App 1: inicio y simulación, 2.º gráfico, dibujo y caja TP/SL, panel de trading, historial y cuentas, estilos, Observador y niveles; ocho de indicadores por familia; footprints, Elementos OF y setups; la cocina, armar y cuentas; el backtesting global (mesa y fases, Armar, Informe, Patrones, Archivo); Barrido, Búsqueda, Régimen y Revisión; Panel Order Flow, liquidaciones y acciones.
   - Suite: escritorio y barra común, pestañas, Watchlist, scanner, Activos, Seguimiento, mapa de liquidez, ladder y cinta, acciones (diferido y simulador), Alpaca y la app Android.
2. **Fase 3, ocho tutoriales** (capítulo «12 · Tutoriales» de cada app), paso a paso con «Deberías ver», «Si no lo ves» y «Por qué importa».
3. **Fase 4, los PDF:** `docs/manual/herramientas/pdf.cjs` (o `npm run manual:pdf` en el escritorio de la suite) arma en `docs/manual/pdf/` los dos manuales con portada, índice y capturas numeradas, las dos fichas rápidas y el diagnóstico.
4. **Fase 5, el tour:** sale solo la primera vez que se abre una pantalla, y con «Ver el tour» en el panel de ayuda. Usa los números de las capturas de esa pantalla, con su texto, sobre el mismo elemento donde los pone `capturar.cjs`. No toca las pantallas de las apps (no usa `data-help`).
5. **El lector:** tablas, la duración de los tutoriales; `capturar.cjs` hace varias capturas seguidas (se cerraba tras la primera) y salta una marca que no encuentra.
6. **Capturas:** unas 110 de copias aisladas (App 1 en 9350/9351 con copias del observador y las estrategias; la Suite en 13400/13401 con un bot falso de datos inventados). Pruebas: `help.test.mjs` suma 2 (18).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla; App 1, recargar. Sin CSS: todo con estilos en línea.
- **Sin captura** (la copia no tenía esos datos: una búsqueda guardada, una sesión de revisión, hallazgos de Seguimiento, la cocina con una estrategia armada): 13 capturas, que quedaron como lista sin imagen; varias capturas quedaron con menos números. Se rehacen con `capturar.cjs` cuando haya datos.
- **Lo que los agentes encontraron distinto en el código** (sin tocar): la barra espaciadora no reproduce en App 1 (solo Alt+C); las letras de la barra de dibujo no eligen herramienta en ninguna de las dos apps; el aviso del panel de la Suite nombra «Sincronizar precisión» (hoy «Leer otra vez»); App 1 dice «inicia hace ~1 año» y empieza unos 180 días atrás; el cuadro «Orden Creada» calcula sin comisiones; textos en inglés en los modales de S&R, Rejection y DTB; Mapa de liquidez, Activos y Seguimiento sin botón «?».
- **Visto** el tour en la Cabina, el panel con varias capturas y una hoja de cada PDF, a 1366×768. Sin ver en Electron ni en Oscuro.
### App 1 + Altagracia unificada - 4 Diciembre 2026: Pasar los Ajustes de App 1 a la App 15, y la Medición en 5m

**Pedido:** «súbelo y sigue» (el paso 1 de la fusión: los ajustes de App 1 del navegador a la app 15); y un fallo: al medir con el mouse en 5m, el tiempo cuadraba pero las velas se contaban como de 15 minutos.

**Cambios:**
1. **Exportar e Importar** en el menú de inicio de App 1 (`settingsTransfer.js`):
   - «Exportar» guarda todo lo que App 1 tiene en el navegador (estilo, dibujos, indicadores, ajustes de la simulación) en `app1-ajustes-AAAA-MM-DD.json`;
   - «Importar» lo lee en otra dirección, como la app 15: pregunta antes y recarga. Lo de igual nombre se reemplaza; lo demás queda.
2. **La medición** (`MeasurementTool.js`, `MeasurementShape.js`) conoce los marcos de la suite («5m», «1h»…). Antes, con uno que no conocía, contaba velas de 15 minutos.
3. **Manual:** `app1/inicio.md`, al día. Pruebas: `tests/settingstransfer.test.mjs` (4).

**IMPORTANTE:**
- **Para pasarlos:**
  1. abre App 1 en tu navegador de siempre (localhost:9001) y pulsa **Exportar** en su menú de inicio;
  2. en la app 15, en Backtester, pulsa **Importar** y elige el archivo.
- Las sesiones, el Observador y las estrategias ya están en el backend.
- **Visto en la app de prueba:** los dos botones en el menú de inicio. La importación entre dos direcciones, solo con las pruebas.

**Después:** en App 1 (la simulación manual, su 2.º gráfico y el backtesting global) también queda solo «VP fijo» sobre el gráfico, como en la suite (`minimalButtons` pasa a ser lo de fábrica). Los ajustes de cada indicador siguen con su engranaje en Indicadores; salen los presets de zoom (1D, 3D, 1W, ALL) y «ir a la última vela».

---

### Altagracia unificada + Suite + App 1 - 4 Diciembre 2026: Más Gráfico, y el VP Fijo con Dos Clics

**Pedido:** quitar los botones de arriba a la derecha del gráfico de la suite menos pantalla completa y «VP fijo»; un VP fijo con dos puntos del gráfico, sin dibujar el rectángulo, en vivo y en el backtester (manual y global); y la fila de arriba de la app 15 plegada en un menú, con el gráfico más alto.

**Cambios:**
1. **Suite** (`ChartView.jsx`): sobre el gráfico solo pantalla completa y «VP fijo». `MiniChart` de App 1 suma `minimalButtons`, que App 1 no pasa: allá siguen todos los botones.
2. **VP fijo con dos clics** (`MiniChart.jsx` y `FixedRangeProfilesManager.jsx` de App 1, que usan la suite y las dos ventanas de App 1):
   - «Marcar dos puntos» en el gestor de «VP fijo»;
   - un clic marca el inicio (queda una línea punteada) y otro el final, y el perfil se crea entre esas velas, sin rectángulo;
   - arriba se lee qué clic falta, y Esc cancela.
3. **App 15:** sin la barra de título de Windows. Queda una sola fila de 32 px con **☰ Altagracia ▾** (módulos, procesos y los menús), el módulo a la vista y los tres puntos de estado.
4. **Manual:** `suite/grafico.md` y `app1/simulacion-encabezado.md`, al día.

**IMPORTANTE:**
- **Medido a 1366×768:** la página de la suite pasa de 693 a 736 px de alto.
- **Probado en la app de prueba:** un VP fijo con dos clics en la suite en vivo y en el backtesting global de App 1, los dos con volumen real.
- **Sin probar:** la Simulación manual (usa el mismo gráfico).
- La app 15 se carga reiniciando la ventana desde la bandeja; arma sola las dos páginas.

**Después:** también sale el botón de pantalla completa («no aporta mucho, se ve mejor en el modo normal»): sobre el gráfico de la suite queda solo «VP fijo».

---

### Altagracia unificada (carpeta 15) - 3 Diciembre 2026: Sin Ventanas Negras

**Pedido:** «se están abriendo con cierta frecuencia ventanas de terminal sin ningún mensaje, todo en negro».

**Causa:** los procesos sueltos de la app 15 se lanzaban sin consola. La suite lanza auxiliares (la bajada de la nube cada minuto, el grabador), y Windows le abría a cada uno una consola nueva y visible.

**Cambio** (`15.AltagraciaUnificada/lib/lanzador.cjs`): los procesos sueltos los crea WMI con una consola oculta, que heredan sus auxiliares. Siguen sin padre vivo y fuera del grupo de la app. `tests/run_checks.cjs` suma 2 (30).

**IMPORTANTE:**
- La suite y App 1 que ya corrían, lanzadas por la versión anterior, siguen abriendo ventanas hasta reiniciarlas una vez desde su menú en la barra («Reiniciar…»).
- **Probado** comparando las dos formas con un programa de prueba, y la app de prueba en puertos aparte.

**Ver:** `15.AltagraciaUnificada/NOTAS_TECNICAS.md`, «Sin ventanas negras»

**Después, el mismo día** («siguen abriéndose ventanas negras»): la suite que corría era la de la versión anterior y «Reiniciar» de la bandeja reinicia solo la ventana. Ahora la app, al abrirse, reinicia sola la suite y App 1 lanzados sin consola por la versión anterior; el bot solo se marca (↻). «Reiniciar» pasa a «Reiniciar la ventana (los servidores siguen)». `run_checks.cjs` suma 1 (31).

**Y después:** un «EBUSY … suite.log» en la página de estado, porque la ventana se reinició mientras la suite arrancaba y la nueva intentó lanzar otra. Ahora, si el registro está ocupado, espera el arranque en curso, y el pid se guarda al lanzar. `run_checks.cjs` suma 1 (32).

---

### App 1 - 3 Diciembre 2026: El Menú de Inicio se Desplaza si no Cabe

**Pedido:** en la app unificada, el menú de inicio de la Simulación manual no cabía en la pantalla y no se podía pulsar el botón para comenzar.

**Causa:** la pantalla de inicio va dentro de un contenedor de alto fijo sin desplazamiento, con 100 px de margen arriba. A 1366×768, con la barra de la app, el botón quedaba 65 px bajo el borde.

**Cambio** (`backtesting_styles.css`): solo la pantalla de inicio se desplaza si no cabe, y con 820 px de alto o menos su margen de arriba baja a 24 px. La simulación sigue sin desplazamiento externo. Vale también en el navegador.

**IMPORTANTE:** probado en la app unificada a 1366×768: la Simulación manual mide 793 px en 663 visibles y el botón se alcanza al bajar. La app unificada vuelve a armar la página de App 1 al abrirse; en el navegador basta recargar.

---

### Altagracia unificada (carpeta 15) - 3 Diciembre 2026: Todo se Maneja desde la App, con los Procesos Sueltos

**Pedido:** «que todo se controle desde la app 15 (los servidores y el bot) aunque sean independientes»; después, «con el servidor de la suite desprendido, con todas las medidas de seguridad necesarias y que todo quede centralizado en la app 15». Antes, el mismo día: las pestañas de la suite no tenían cómo volver al Backtester.

**Cambios** (solo `15.AltagraciaUnificada/`):
1. **Un clic en el punto de cada proceso abre su menú:**
   - lanzar, reiniciar y detener;
   - su registro, dentro de la app;
   - «Al salir de la app»: dejarlo corriendo o cerrarlo.
2. **También los que lanzó otro** (la app vieja, un `.bat`): se encuentran por su puerto y solo se cierran si se reconocen (un Python con su script).
3. **Procesos sueltos:** la suite, App 1 y el bot se lanzan sin padre vivo. Si la app se traba, se cae o se cierra con «Finalizar tarea», siguen.
4. **Seguridad:**
   - detener pide confirmación;
   - la del bot dice sus posiciones, sus órdenes y cuáles no tienen stop, y con alguna sin stop pide una segunda;
   - un proceso detenido a mano queda así hasta «Lanzar», también al reabrir la app;
   - «Cerrarlo al salir» vale solo para lo que lanzó la app.
5. **Al abrir la app,** un servidor de la suite con código viejo se reinicia solo (como su app de escritorio). El bot con código viejo solo se marca (↻).
6. **Las pestañas 2 a 5 de la suite** llevan la misma barra; «Backtester» y Ctrl+2 traen la ventana principal con App 1.
7. **Pruebas:** `tests/run_checks.cjs` (28).

**IMPORTANTE:**
- **De fábrica al salir:** la suite y el bot siguen; App 1 se cierra.
- **Probado en puertos aparte, con capturas:** la suite y App 1 siguieron tras cerrar la app con «Finalizar árbol». Detener, lanzar, reiniciar y el reinicio por código viejo, también.
- **Sin probar:** con los procesos reales del usuario y con el bot real.

**Ver:** `15.AltagraciaUnificada/CLAUDE.md` y `NOTAS_TECNICAS.md`

---

### Altagracia Trading Suite - 4 Diciembre 2026: Manual de la Suite, el Día a Día (fase 2, tanda 1)

**Pedido:** la tanda 1 de la fase 2 del manual (`docs/PLAN_MANUALES.md`): las páginas del día a día de la suite, «con mucha más información, más específica y gráfica, para que no tenga que preguntar cómo funcionan las cosas», en el formato de `panel-trading.md`.

**Cambios:**
1. **Doce páginas nuevas en `docs/manual/suite/`:** el gráfico en vivo; Bot › Cabina, Actividad, Configuración y las cuentas de Bybit; Semáforos › armar y cómo le va a cada estrategia, ticket/semiautomática/automática/frenos (con el permiso de Real y el tope del día) y Señales; Journal › Resumen, Trades (ficha y radiografía), Días e Informes. Cada una con tareas paso a paso, qué revisar, los avisos con su texto exacto, errores comunes y cómo funciona por dentro, verificadas contra el código.
2. **Al día:** el panel de trading (la Automática que anuncia «STOP» y la bloquea, y lo que viaja «Para el análisis»), el mapa de los Semáforos (la vista «Lista por etapa» y la diferencia entre «Ver su gráfico ↗» y «Abrir en el gráfico») y la página de inicio.
3. **Corregido en el manual:** la cuenta DEMO se ve en ámbar, no en verde; el botón de la precisión se llama «Leer otra vez» (el aviso del panel dice «Sincronizar precisión»), también en el síntoma del diagnóstico; las letras de la barra de dibujo no son atajos en la suite.
4. **Varias capturas numeradas por página:** el lector admite `[marcas otra.png]` (`helpMarkdown.js`, `helpIndex.js`, `HelpUI.jsx`); la prueba revisa que cada captura con números tenga su lugar y su entrada en `LISTA.json`. `help.test.mjs` suma 1 (16).
5. **18 capturas nuevas** en `docs/manual/img/`, de una copia aislada: servidor en 13400 con copias de `data/`, página en 13401 y un bot falso con datos inventados («Cuenta de prueba», Demo) que rechaza todo cambio. No muestran la cuenta, el saldo ni los trades del usuario; los Semáforos sí muestran sus estrategias armadas y sus señales.

**IMPORTANTE:**
- Solo contenido y el lector de la ayuda: sin CSS. La suite se reinicia sola al abrirla; App 1, recargar.
- **Visto** en la copia aislada a 1366×768: la ayuda de Bot › Configuración con sus tres capturas numeradas. Sin ver en Electron ni en Oscuro.
- `capturar.cjs` toma una captura por llamada: con varios archivos solo hace el primero.
- **Pendiente en el código (no tocado):** el aviso del panel nombra «Sincronizar precisión», que ya no existe; debería decir «Leer otra vez».
- Sigue la tanda 2: App 1, la simulación manual.

---

### Altagracia Trading Suite - 4 Diciembre 2026: El Centro de Ayuda ya no Atrapa la Suite

**Pedido:** al abrir el centro de ayuda la suite «entra en un loop»: no dejaba hacer nada más, y al cerrarlo volvía a abrirse. Además, la información del manual era «muy básica y no es útil»; el diagnóstico sí servía como guía.

**Causa:** «Pestañas › Ayuda · Abrir aquí» abría el centro como un módulo de la pestaña, y la suite guarda el último módulo de cada pestaña: al cerrar la ventana y abrirla otra vez, volvía a la ayuda, con solo un «← Volver al gráfico» pequeño para salir.

**Cambios:**
1. **El centro de ayuda se abre encima** (`SuiteApp.jsx`), con × y Esc. Ya no es un módulo (`tabs.js`); una pestaña que lo tenía guardado vuelve al gráfico.
2. **La página del panel de trading, rehecha como guía práctica:** mandar una orden paso a paso, qué revisar antes de confirmar, qué tipo de orden elegir, manejar una posición, qué significa cada aviso y errores comunes. Es el formato propuesto para la fase 2.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- **Visto** en una copia aislada de la página, sin servidor: el estado guardado en la ayuda vuelve al gráfico, y el centro se cierra con × y con Esc. Sin ver en Electron.

---

### Altagracia unificada (carpeta 15) - 3 Diciembre 2026: App 1, la Suite y el Bot en una Sola App de Electron

**Pedido:** tras evaluar la fusión de App 1, la suite y el bot (dificultad media), «arranquemos con la implementación. Que sea una nueva app en otra carpeta y hazlo completamente autónomo y ve haciendo pruebas en cada etapa del proceso».

**Cambios** (solo la carpeta nueva `15.AltagraciaUnificada/`; App 1, la suite y el bot no cambian):
1. **Una ventana con una barra:**
   - «Tiempo real» (la página de la suite) y «Backtester» (la de App 1, con la Simulación manual y el Backtesting global), cada una en su origen y su proceso;
   - a la derecha, el estado de los tres procesos.
2. **Los procesos:** cada uno se usa si ya corre o se lanza sin ventana.
   - Se relanzan si se caen.
   - Al salir se cierran la suite y App 1 propias; el bot sigue, porque protege las posiciones.
3. **La página de App 1** se arma con su código (`build_app1.mjs`) y llama a su backend por un puente local (9002).
4. **Las ventanas de las páginas:** las pestañas 2 a 5 de la suite, el 2.º gráfico, el probador y el Observador aparte. Bandeja y sin el freno en segundo plano.
5. **Pruebas:** `tests/run_checks.cjs` (19), la integración real y la app en Electron con capturas.

**IMPORTANTE:**
- Se abre con `15.AltagraciaUnificada/INICIAR.bat`.
- **Probado** en puertos aparte (suite 13500, App 1 9450, bot falso), con la app del usuario abierta y sin tocarla: los dos módulos, el Backtesting global de BTC 15m, las ventanas, el relevo de procesos caídos y la salida.
- **Sin probar:** con los procesos reales del usuario, lanzar el bot de verdad y la bandeja con el mouse.
- Los ajustes que App 1 guardaba en el navegador (localhost:9001) no pasan solos: la app es otro origen.

**Ver:** `15.AltagraciaUnificada/CLAUDE.md` y `NOTAS_TECNICAS.md`

---


### Altagracia Trading Suite - 3 Diciembre 2026: El Bot y los Semáforos Abren el Gráfico en Otra Pestaña

**Pedido:** que el gráfico de la moneda que se abre desde cada trade del bot, y desde el semáforo, salga en una pestaña nueva y no en la misma ventana.

**Cambios** (`tabs.js`, `tabChoice.js`, `SuiteApp.jsx`):
1. **Bot › Cabina** («Gráfico» de cada posición) y **Semáforos** («Abrir en el gráfico» del menú de una fila y del detalle del mapa, las señales de hoy y la tabla de Señales) abren la moneda en otra pestaña, como el scanner: cada módulo reusa la suya («Pestaña N · Bot» o «· Semáforos») o toma la primera libre de la 2 a la 5, sin tocar un gráfico abierto a mano.
2. **Con las pestañas 2 a 5 ocupadas** se abre en esta, como antes, con un aviso. «Ver su gráfico ↗» de una estrategia ya iba aparte y no cambia.
3. **Pruebas:** `tabchoice.test.mjs` suma 1 (7); la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- **Sin ver en pantalla** ni en Electron: el panel de pruebas no abre ventanas.

---

### App 1 + Altagracia Trading Suite - 3 Diciembre 2026: Manuales Dentro de las Apps (fase 1)

**Pedido:** manuales y tutoriales de App 1 y la suite, visuales, con todo y con solución de problemas. Vio un concepto y seis prototipos en un lienzo (https://claude.ai/artifact/1eBQmXra59vbHnxdKuTo13) y decidió:
- solo para uso interno, en español, dentro de la app y en PDF;
- los seis formatos, el botón «?» arriba a la derecha, los PDF en git y el tour;
- la regla de mantenimiento en «Reglas del proyecto».

Después, «Sí, fase 1».

**Cambios:**
1. **Una sola fuente en `docs/manual`:** páginas en Markdown con su encabezado, el diagnóstico (`diagnostico/app1.json` y `suite.json`) y las capturas con sus números (`img/`).
2. **El lector** (`components/help/` de App 1, que la suite importa): un panel con las páginas de la pantalla a la vista, el centro de ayuda con búsqueda y capítulos, y «Algo no funciona», que pregunta Sí o No hasta la causa y qué hacer.
3. **Dónde se entra:**
   - App 1: «Ayuda» en el encabezado de la simulación manual y en la pantalla de inicio, y «?» en la barra del backtesting global;
   - Suite: en el encabezado del gráfico y en la barra común (Bot, Journal, Semáforos), y «Ayuda · Abrir aquí» en «Pestañas».
4. **El contenido de la fase 1:** dos páginas de inicio, el panel de trading, el encabezado de la simulación y el mapa de los Semáforos (con su captura numerada), y 20 problemas frecuentes, 10 por app.
5. **Herramientas:** `docs/manual/herramientas/capturar.cjs` toma las capturas de una copia aislada con Electron a 1366×768, y `docs/manual/revisar.py` lista las páginas cuyo código cambió después de su fecha.
6. **Pruebas:** `frontend/tests/help.test.mjs` (el lector y que el manual real esté completo).

**IMPORTANTE:**
- Basta recargar App 1; la suite se reinicia sola al abrirla. Sin CSS nuevo: el panel toma los colores del estilo.
- **Visto en pantalla** en copias aisladas a 1366×768: el panel, el centro, la búsqueda, un diagnóstico hasta su causa, las capturas con sus números y el módulo «Ayuda» de la suite; la suite también en Oscuro. Sin ver en Electron.
- **Lo que sigue:** la fase 2, las ~54 páginas de referencia (`docs/PLAN_MANUALES.md`).

**Ver:** `docs/PLAN_MANUALES.md` y `docs/manual/LEEME.md`

---

### App 1 - 3 Diciembre 2026: Patrones, Búsqueda, Régimen y Revisión a Mano, más Visuales

**Pedido:** construir los prototipos E a H del lienzo (https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL): «Sí, los cuatro».

**Cambios** (`PatternsView.jsx`, `SearchParts.jsx`, `MesaRegime.jsx` y `ReviewParts.jsx`, nuevos; `RuleTesterApp.jsx`, `RuleSearchTab.jsx`, `RegimeTab.jsx`, `mesa.js`, `kitchen.py`, `rule_tester.py`):
1. **Patrones:**
   - cuándo gana, en barras de R por trade por corte, con una frase de lo que salta;
   - qué había alrededor de la señal, cada elemento con y sin él;
   - qué separa a ganadores de perdedores, desde el 50 % con la franja del azar.

   Las tablas de siempre, plegadas al final.
2. **Búsqueda:**
   - de dónde parte y qué puede cambiar, como tarjetas;
   - deslizadores para las candidatas y las generaciones;
   - la fase 1 dibujada con sus tramos y la puerta;
   - mientras corre, la mejor y la mediana por generación, que dice si se estancó.
3. **Régimen:**
   - arriba, en qué mercado de 4 horas gana lo que está en la mesa (rango, subida o bajada, y la volatilidad);
   - con una estrategia de la cocina, «Sumar al contexto» la abre en «Armar» con el bloque nuevo «El mercado de 4 horas».
4. **Revisión a mano:**
   - parte de lo que está en la mesa;
   - una fila de puntos con cómo vas;
   - tres botones grandes con las teclas 1, 2 y 3;
   - y tú contra la regla en barras.
5. **Pruebas:** `mesa.test.mjs` (7) y `test_rule_runs.py` (3); pasan las de la cocina.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Visto en pantalla** en una copia aislada con copias de sus corridas de T02, a 1366×768:
  - las cuatro;
  - «Sumar al contexto» abriendo «Armar»;
  - una sesión de revisión de T02 v4, con 17 señales y la tecla 3.

  Sin ver: los estilos oscuros.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Patrones, Búsqueda, Régimen y Revisión a mano, más visuales (03/12)"

---

### Altagracia Trading Suite - 3 Diciembre 2026: Cómo le va a Cada Estrategia, en los Semáforos

**Pedido:** en Semáforos › Estrategias, el gráfico de lo ganado por cada estrategia (el de las tarjetas del informe nuevo del journal) «y otra info importante para que sea fácil decidir desactivarlas o dejarlas trabajando».

**Cambios** (`CentralStrategies.jsx`, `journalStory.js`, `JournalStory.jsx`): cada tarjeta suma una columna de los últimos 30 días:
- la luz: va bien, revisar o falta muestra;
- el R por señal en vivo y la curva de sus señales, con lo ganado en total;
- los trades reales, con su R y su P&L;
- la tira del mercado de 4h;
- una línea de dónde pierde o dónde gana.

Los trades reales salen del journal del bot: no esperan al informe de ganadoras. `journalstory.test.mjs` suma 1 (13).

**Después, el mismo día (pedido del usuario):** las armadas van primero ordenadas por lo que hicieron en 30 días: las que tienen trades reales, después las que solo dieron señales en vivo, al final las que no hicieron nada (`workRank`). `journalstory.test.mjs` suma 1 (14).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- **Visto en pantalla** en una copia aislada con los datos reales, a 1366×768. Sin ver con los estilos oscuros ni en Electron.
- **El medidor del dashboard que titilaba (resuelto el 03/12):** era el de la derecha, Profit Factor. La librería del medidor (`react-gauge-chart`) borra y vuelve a armar su dibujo cada vez que la página se repinta, aunque nada cambie: con el pulso del bot, unas 23 veces en 40 s. Ahora el medidor solo se vuelve a dibujar si cambia lo que muestra (`StillGauge.jsx` de App 1, en sus dos medidores): medido en una copia aislada, 0 veces en 40 s. Vale también en App 1. Lo de que la tarjeta no suba al pasar el mouse queda.

---

### Altagracia Trading Suite - 3 Diciembre 2026: Informes del Journal más Gráficos

**Pedido:** los informes del journal eran «en su mayoría texto»; quería algo «más gráfico, intuitivo y claro», con el estilo de lo hecho esos días en App 1 y la suite, y 3 prototipos antes de tocar la app. Los vio en un lienzo (https://claude.ai/artifact/Q2JTKMtWUmwNVdxUnYCjZM), pidió «los 3 unidos [...] más bonito e inspirador» (el prototipo D) y que se construyera.

**Cambios** (`JournalStory.jsx` y `journalStory.js` nuevos; `JournalView.jsx` y `JournalInsights.jsx`; en el servidor, `journal_measures.py` y `watch_measures.py`):
1. **Arriba de Informes, el informe nuevo:**
   - la respuesta del periodo en una frase (con qué ganas, en qué mercado, con qué pierdes) y su curva de R;
   - cuatro cifras: el acierto en un anillo, el P&L, la peor caída y cuántas estrategias van en verde.
2. **Tus estrategias:** una tarjeta por estrategia con la luz de los Semáforos (verde, fucsia o gris), su curva en vivo y la tira del régimen de 4h. Un clic abre su diagnóstico en palabras, su R por régimen y qué bloque sobra.
3. **El viaje de los trades:** antes de entrar, al entrar, mientras está abierto y al salir, con ocho preguntas numeradas, cada una con su gráfico y su respuesta.
4. **Qué hacer ahora:** hasta tres pasos sacados de los datos (un freno que dejó fuera ganadoras, una lección para el peor mercado de una estrategia, el backtest que falta). Cada uno abre su parte del detalle; la lección llega escrita, sin crearla.
5. **«Ver el detalle»,** plegado: el informe de ganadoras y las diez partes del seguimiento de siempre. El informe de ganadoras ya no hay que armarlo a mano: se pide al entrar a Informes.
6. **Más rápido:** las medidas de cada trade bajan de unos 19 s a unos 5.5 s (las velas de la misma moneda se piden una vez) y Hyperliquid lee solo la vuelta que hace falta (de 0.51 s a 9 ms). El seguimiento y el informe esperaban por esto varios minutos.
7. **Pruebas:** `journalstory.test.mjs` (12) y `watch_measures_checks.py` suma 1 (19). Pasan las demás de la página y del journal, y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- **Con medidas por calcular** (un día con muchos trades nuevos), la frase y «Antes de entrar» tardan unos minutos la primera vez: el informe calcula de a 8 medidas por pedido. Las tarjetas y lo demás salen antes.
- **Visto en pantalla** en una copia aislada (servidor 13400 con copias del journal y la cocina, y un bot que solo lee) con los datos reales de 30 días, a 1366×768: la frase, las tarjetas, el diagnóstico de dos estrategias, los cuatro momentos, los pasos y «Escribir la lección» llegando a Lecciones con el texto. Sin ver con los estilos oscuros ni en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", «El informe nuevo de Informes»

---

### App 1 - 3 Diciembre 2026: El Perfil de la Sesión Anterior en la Cocina, Zonas por Tipo, el Marco y la Pantalla Completa

**Pedido:** en la cocina no aparecía el VP Periodic ni había cómo escoger una zona (el buscador solo ofrecía «Contexto» o «Paso 1»), ni cómo cambiar el marco; y el panel lateral, en pantalla completa. Además, prototipos de Patrones, la Búsqueda, Régimen y Revisión a mano (en el lienzo https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL, fila de abajo).

**Cambios** (`kitchen.py`, `kitchen_tester.py`, `kitchenCatalog.js`, `kitchenDoc.js`, `KitchenPanel.jsx`, `MesaParts.jsx` y `RuleTesterApp.jsx`):
1. **El perfil de la sesión anterior:** sus cuatro elementos (regreso al valor, fallo fuera del valor, aceptación fuera del valor y extremo del valor) como bloques, y dos zonas: su área de valor y su POC. Con el volumen real del almacén de trades.
2. **Zonas por tipo:** «Sumar todas las de un tipo» en la capa 2, y una sección «Zonas» en el buscador.
3. **El marco** en la mesa, en «Armar».
4. **«Ampliar»:** el panel a pantalla completa, sin el gráfico. «Reducir» o Esc lo devuelve.
5. **Pruebas:** `test_kitchen.py` suma una (75).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Visto en pantalla** en una copia aislada con BTC 4h, fase 1 entera: 1,277 zonas del área de valor anterior, 308 regresos al valor y 77 señales juntos.
- **Sin hacer:** el perfil en el barrido y la búsqueda.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "El perfil de la sesión anterior, las zonas por tipo, el marco y la pantalla completa (03/12)"

---

### Altagracia Trading Suite + TradingBot - 3 Diciembre 2026: El Permiso de Real lo Comprueba el Bot, y el Tope del Día en Disco

**Pedido:** los dos fallos de la central que dejó la prueba a fondo (entrada de abajo): «haz lo del permiso de Real y el tope diario».

**Cambios:**
1. **El permiso de Real, en el bot:** sin el permiso, la central manda `practice_only` en cada orden (`kitchen_auto.py`). El bot (`/api/trade/manual`) la rechaza con 409 si su cuenta, mirada con el candado de la moneda y con el cliente con que envía, no es Demo ni testnet. Antes la suite miraba la cuenta, después pedía posiciones y órdenes, y recién enviaba: si la cuenta pasaba a Real entre tanto, la señal salía en Real.
2. **El tope del día, en disco** (`auto_sent.json`, día UTC): cuenta las órdenes que salieron o pudieron salir (enviadas o sin confirmar), por número de órdenes, como antes. Antes salía de las últimas 2,000 señales que el vigilante guarda en memoria: con muchas estrategias en 1 minuto, las de la mañana dejaban de contar. Sigue contando al reiniciar la suite.
3. **Pruebas:** `kitchen_auto_checks.py` (95) y `central_checks.py` del bot (13). Pasan `kitchen_checks.py`, `central_stock_checks.py`, `stock_exec_checks.py`, `bot_checks.py`, `run_checks.py` y las demás del bot.

**IMPORTANTE:**
- **Hay que reiniciar el bot** (5000) para que compruebe `practice_only`: el que corre lo ignora, y hasta entonces queda la revisión de la suite de siempre. La suite se reinicia sola al abrirla.
- **Después, también las acciones** («hagámoslo también para las acciones de Alpaca»): con el ejecutor «bot» y sin el permiso de Real, la central manda `practice_only` con cada orden de acciones (`kitchen_auto.py`, `stock_exec.py`). El bot (`/api/stocks/order`, `alpaca_broker.place_order`) la rechaza con 409 (`REJECTED_NOT_PRACTICE`) si su cliente de Alpaca no es paper, mirado bajo el candado de la acción y antes de pedir nada a Alpaca. Pruebas: `alpaca_checks.py` (131), `kitchen_auto_checks.py` (97) y `stock_exec_checks.py` (55). Las órdenes del panel de acciones no lo llevan.

---

### App 1 - 3 Diciembre 2026: El Panel del Backtesting Global, Rehecho

**Pedido:** el panel lateral del backtesting global era «confuso». Tras cuatro prototipos (https://claude.ai/artifact/HZ7wzciYewivMqbvN2zhYL), eligió el D: el camino en tres pasos con la barra de corrida fija, y la curva del equity en el informe.

**Cambios** (`MesaParts.jsx`, `mesa.js` y `RuleTesterApp.jsx`; `KitchenPanel.jsx` y `rule_tester.py`):
1. **Cuatro lugares a la izquierda** en lugar de las 13 pestañas: Armar, Informe, Explorar y Archivo, cada uno con sus vistas.
2. **Arriba, siempre, lo que está en la mesa** (la estrategia y su versión, o «cambios sin guardar») y sus tres fases como tarjetas, cada una con su resultado. Un clic elige la fase.
3. **El informe es de lo que está en la mesa:** la fase sin correr lo dice, con las otras versiones aparte y «Ponerla en la mesa».
4. **Abajo, la barra de corrida:** dice en palabras qué se corre («T02 … · v5 · BTCUSDT · 4h · fase 2») y es la única que corre.
5. **La respuesta del informe:** una frase y tres preguntas (¿gana algo?, ¿es más que suerte?, ¿se aguanta? con la curva y su mayor caída). Lo demás, plegado en «Análisis completo».
6. **Corregido de paso:** «Probar» con una versión vieja abierta la guardaba otra vez como la última; ahora una versión sin cambios se corre tal cual.
7. **Pruebas:** `mesa.test.mjs` (5) y `test_rule_runs.py` (2).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Visto en pantalla** en una copia aislada con copias de sus corridas de T02, a 1366×768. Sin ver: los estilos oscuros y el gráfico con velas.
- **En la copia corrí T02 v1 en la fase 3, sin gasto** (para probar la barra): −0.05 R en 123 trades. No está en su registro.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "El panel del backtesting global, rehecho (03/12)"

---

### Altagracia Trading Suite - 3 Diciembre 2026: Prueba a Fondo de la Suite y lo que Corrigió

**Pedido:** «probemos a profundidad la app 12 para encontrar posibles bugs en la operación», pestaña por pestaña y botón por botón, de manera autónoma.

**Cómo se probó:**
- todas las pruebas de la suite (40 del servidor y 21 de la página);
- una copia aislada (servidor 13400 con copias de `data/` y de las estrategias, sin grabar) y un bot falso que solo lee del bot real: ninguna orden ni cambio llegó al bot ni a Bybit;
- un recorrido que pulsa cada botón de cada módulo y anota errores, pedidos fallidos y diálogos, más una revisión del camino de las órdenes reales.

**Corregido:**
1. **Panel de trading** (`TradingPanel.jsx`, `bot_routes.py`):
   - tras una respuesta perdida (504 o «unknown») se podía mandar otra orden igual: el bot no frena una manual repetida. Ahora otra orden de esa moneda espera 10 minutos o «Ya revisé la Cabina»;
   - la cuenta se leía cada 30 s: la confirmación podía decir DEMO con la Real ya activa. Se lee otra vez al preparar, y el servidor rechaza la orden (409) si el bot opera con otra cuenta (`expect_account`);
   - una Limit escrita a mano pasaba a la moneda siguiente;
   - el tamaño por riesgo usaba el stop sin llevar al tick: con un tick grande frente al precio arriesgaba de más;
   - una moneda sin tick o paso de cantidad en el bot se bloquea («Sincronizar precisión»);
   - textos: «Pierde / gana» sí incluye las comisiones, y «Automática» ya no dice «espera ese precio» cuando entra a mercado.
2. **Gráfico** (`ChartView.jsx`): los dibujos de la moneda anterior, si llegaban tarde, dejaban su caja TP/SL en el panel de la nueva.
3. **Central** (`kitchen_auto.py`): con varias señales a la vez se pasaba el tope de órdenes del día (con tope 2, tres a la vez sacaban 3). Ahora se decide una a la vez.
4. **Bot › Configuración › Acciones:** con un bot de antes de Alpaca, la lista mostraba las cuentas de Bybit como de Alpaca, con «Usar esta…» sobre la Real. Ahora solo pasan las de Alpaca.
5. **Journal › Informes con un mes elegido:** el informe y el Excel de medidas tomaban «los últimos N días» (Noviembre traía los cierres de diciembre: 39 trades en lugar de 16) y el dashboard decía «últimos 34 días». Ahora piden solo el mes (`since`, `until`).
6. **Pruebas:** `bot_checks.py` suma 3 (69), `kitchen_auto_checks.py` 1 (90), y `follow_checks.py` al día con el sabio breakout (36 elementos).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Nada cambia en el bot.
- **El permiso de Real y el tope del día** quedaron para decidir y se corrigieron después, el mismo día (entrada de arriba).
- **El bot del usuario es de antes de la fase 8:** Bot › Configuración › Acciones lo avisa; hay que reiniciarlo para Alpaca.
- **Sin ver:** Electron, los estilos oscuros, las acciones (la copia corrió sin ellas) y la Cocina del gráfico botón por botón.

---

### App 1 - 3 Diciembre 2026: Guardar una Candidata de la Búsqueda como Estrategia Nueva

**Pedido:** una búsqueda desde T02 dio una candidata, pero al darle «Guardar como versión nueva» no aparecía en las estrategias de «Armar».

**Causa:** el botón no creaba otra estrategia: sumaba una versión a T02. Los dos clics del usuario quedaron como las versiones 2 y 3 de T02, y además iguales a la 1, porque la finalista era «la estrategia tal como está».

**Cambios** (`search_kitchen.py`, `rule_search.py`, `main.py`, `RuleSearchTab.jsx`, `KitchenPanel.jsx`, `kitchenSync.js`):
1. **«Guardar como estrategia nueva»** (de fábrica): otra estrategia, «<base> · búsq. dd/mm #n», con la moneda, el marco y los ajustes de la base. Guardarla otra vez no la repite.
2. **«Como versión de la base»:** lo de antes, aparte.
3. **Sin copias:** una candidata igual a una versión ya guardada no se guarda, y lo dice. «La estrategia tal como está» no ofrece guardar.
4. **Bajo la candidata,** lo que se guardó y «Abrirla en «Armar»». La lista de «Armar» se pone al día sola, en las dos ventanas.
5. **Pruebas:** `test_search_kitchen.py`, al día (11). Pasa `test_sweep_kitchen.py`.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- Las versiones 2 y 3 que ya tiene T02 son iguales a la 1; se pueden dejar.
- La estrategia nueva sale al final de la lista de «Armar».
- **Visto en pantalla** en una copia aislada con una copia de la búsqueda del 03/12 a 1366×768, sin el gráfico: el servidor de prueba no terminó de cargar las velas de 4h.
- **Después, la fase 2 «de otra estrategia»:** el usuario corrió T02 v3 en la fase 1 desde «Armar» y la fase 2 con el botón verde de abajo, que corría la regla del formulario de «Avanzado» («nueva»), otra regla. Ahora (`RuleTesterApp.jsx`):
  - con una estrategia de la cocina a la vista (la de «Resumen», también después de cambiar de fase), los dos botones de abajo corren esa misma versión y lo dicen: «Correr «T02… v3» en la fase 2»;
  - si no, dicen «Correr la regla de «Avanzado»…» con su nombre; ir a «Avanzado» suelta la estrategia;
  - la confirmación de las fases 2 y 3 empieza con lo que se va a correr.
  - Visto en la copia aislada con su corrida de la fase 1 (sin correr la fase 2). Volver a correr la regla guardada de una corrida da la misma huella que «Probar».
- **Después, «la fase 2 no incluye el contexto»:** el usuario sumó un contexto (v5, «cruza la EMA 20 a favor») y, al pasar a la fase 2, la pantalla mostraba la fase 2 que ya había corrido de la v3. Cada fase guardaba su última corrida aunque fuera de otra regla. Ahora una corrida nueva deja en las otras fases solo las de la misma regla y moneda. **El motor sí lo toma:** comprobado sin guardar nada, la v3 da 289 trades en la fase 1 y 117 en la 2, y la v5, 240 y 113.

---

### Altagracia Trading Suite + App 1 - 3 Diciembre 2026: La Radiografía con Todas sus Señales

**Pedido:** la radiografía del journal daba «solo algunas de las métricas» del diseño; después, que una medida vacía diga por qué («nada en tu entrada», «ningún FVG») en lugar de «—».

**Cambios:**
1. **Liquidaciones de las monedas de la suite** (`liq_auto.py`, `liq_update.py` de App 1): la tarea diaria «App1 Liquidaciones» baja también de Coinalyze (15min, 1hour y daily) las monedas de la suite y las armadas en la central; `--suite` las baja solas. Bajadas las 29 (SHIB1000 no está en Coinalyze).
2. **Hyperliquid sin nada cerca** cuenta como neutral, no como sin dato (`journal_insights._ratio`).
3. **Medidas versión 6:** cada medida vacía dice por qué cuando se sabe: «ningún FVG», «ningún order block», «ninguno», «no aplica: es BTC», «nada en tu entrada» y «nada entre tu entrada y tu stop» (el libro, solo si estaba grabado).
4. **Pruebas:** `insights_checks.py` (53), `book_checks.py` (84) y `journalmoments.test.mjs` (7).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y vuelve a calcular las medidas de cada trade.
- **En los 34 trades del usuario,** «Liquidado delante − detrás» pasa de 10 sin dato a 1 y Hyperliquid de 16 a 7 (trades de antes del 21/11). Siguen sin dato el funding de Hyperliquid en 9 y el delta de 4 h en 4 (monedas sin grabar en esas horas).
- Visto en una copia aislada con sus trades de BTC; sin ver en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", «La radiografía»

---

### App 1 - 3 Diciembre 2026: El Informe Nuevo del Barrido y la Búsqueda

**Pedido:** un formato del informe del barrido y de la búsqueda «más fácil de entender, visualmente atractivo e intuitivo», con 3 prototipos antes de tocar la app. Vio los tres (https://claude.ai/artifact/Pw9mzBmjyCZVgTZpuHcWiD), pidió combinarlos «sin generar información redundante», eligió el cuarto, y pidió al final la lista de las otras mejores, para elegir cada una y ver su análisis completo.

**Cambios** (`ReportParts.jsx` nuevo; `SweepTab.jsx`, `SweepKitchen.jsx` y `RuleSearchTab.jsx`):
1. **Barrido** (los dos formatos):
   - la respuesta en una frase y tres preguntas con un gráfico cada una;
   - el mapa de las pruebas: el tramo 1 y el 2 como puntos, verde si ayudan en los dos, rojo si perjudican, gris si se contradicen, y la nota contra el umbral;
   - la ficha en palabras de la fila elegida y qué hacer;
   - al final, el análisis completo de la elegida, con la lista de las mejores.
2. **Búsqueda:**
   - la respuesta, el embudo y el gráfico de búsqueda contra validación con una tarjeta por finalista;
   - al final, la lista de las finalistas y el análisis de siempre de la elegida (antes se desplegaban todas).

**IMPORTANTE:**
- Basta recargar la página de App 1: el backend no cambió.
- **Visto en pantalla** en una copia aislada a 1366×768, con copias del barrido de T13, un barrido de 45m y la búsqueda del 23/11. No en los estilos oscuros ni en Electron.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)", "El informe nuevo, del barrido y de la búsqueda (03/12)"

---

### App 1 - 3 Diciembre 2026: El Barrido de Señales con la Cocina

**Pedido:** «lo mismo pero con el barrido»: que el barrido, como la búsqueda, parta de las estrategias de la cocina. Al proponérselo pidió «2 formatos del barrido, el actual y el que usa la cocina», con las estrategias ya hechas (como las de las pruebas) «o estrategias nuevas desde 0 y que se les puedan asignar su contexto, zonas, etc.», y las opciones «por familias».

**Cambios** (`sweep_kitchen.py`, `SweepKitchen.jsx`; `signal_sweep.py` y `SweepTab.jsx`, al día):
1. **Dos formatos** en la pestaña «Barrido»: «los elementos» (el de siempre, sin cambios) y «con la cocina».
2. **La base:**
   - una estrategia guardada con su versión (también las T01 a T50);
   - o una nueva armada ahí: marco, lado, contexto (bloques del catálogo, a favor o en contra) y zona (los tipos que detecta el motor; cerca, la toca o sale de ella).
3. **Qué se barre,** por familias (Williams, SMC, VPA, velas y volumen, FVG/impulso/cajas/canal, EMA y tramos; order flow aparte), cada una con sus bloques para quitar:
   - **sumando a la estrategia:** en el contexto, dentro del último paso o como paso nuevo;
   - **cada bloque como gatillo:** con el contexto y la zona de la estrategia (la única manera para una nueva);
   - a favor o en contra, con los parámetros de fábrica o ×0.5, ×1.5, ×2. Hasta 300 pruebas.
4. **La nota:** lo que el bloque deja contra lo que quita (a la estrategia sola, o al bloque sin el contexto y la zona), por los dos primeros tramos de la fase 1, sin la puerta, con el umbral por número de pruebas. Las pruebas con las mismas señales que otra cuentan una vez. Cada fila se abre en «Armar».
5. **«Sin gasto»** también en el barrido: no suma a la cuenta de pruebas de los demás.
6. **Pruebas:** `test_sweep_kitchen.py` (7). Pasan `test_signal_sweep.py`, `test_search_kitchen.py`, `test_kitchen_tester.py` y `test_search_funnel.py`.

**IMPORTANTE:**
- Basta recargar la página de App 1: el backend se recarga solo.
- **Probado** en una copia aislada (9350/9351), sin tocar el registro, el tablero ni los barridos del usuario: con T02, T03 y T04 (4h) sumando cada bloque, T13 (1h) en su contexto, T04 como gatillo y una nueva (EMA 200 a favor y cerca de un FVG, 4h). **Ningún bloque pasa su umbral.** Lo más cerca: el medidor VPA en el contexto de T13, nota 1.26 contra un umbral de 1.78. Tiempos: de 9 s a 4.5 minutos (la primera vez de cada moneda en su marco).
- **Visto en pantalla** a 800×600 en la copia: los dos formatos, una guardada (T02) y una nueva, las familias, un barrido de T02 lanzado desde la pestaña, su tabla, el detalle y «Abrir en «Armar»». Sin ver a 1366×768 ni en los estilos oscuros.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)", "Con la cocina (03/12)"

---

### Altagracia Trading Suite - 3 Diciembre 2026: El Seguimiento del Journal (Radiografía, Diez Informes, Cabina y Semáforos)

**Pedido:** la información nueva del journal era «difícil de entender, necesitamos algo más gráfico y atractivo» para el seguimiento, el feedback y la mejora. Vio los prototipos en un lienzo (https://claude.ai/artifact/U66rHhFBXgMsFrHRprkDXX) y pidió «me gustan todas, hazlas completas».

**Cambios** (`server/journal_insights.py`; en la página `JournalXray.jsx`, `JournalInsights.jsx`, `LiveXray.jsx` y `journalInsights.js`):
1. **La radiografía,** la primera pestaña de la ficha del trade: 7 señales (tendencia, volumen, order flow, lector VPA y SMC, liquidaciones, multitud y BTC) a favor, neutrales o en contra, al decidir, al abrirse y al cerrarse. El veredicto separa la entrada del resultado («Buena entrada, mala suerte»), con la salida en una línea y el recorrido.
2. **Informes › Seguimiento,** diez partes:
   - lo mejor contra lo peor de cada trade, los stops barridos, las liquidaciones delante y detrás, y el costo de entrar;
   - las señales de la central que no se abrieron, simuladas con su salida, por freno;
   - lo amontonado, cada versión en vivo contra su backtest, qué bloque sobra y cada estrategia por régimen de 4h;
   - las lecciones: reglas que no operan y se prueban solas con las señales, contra su sombra.
3. **Cabina:** la radiografía en vivo de las posiciones abiertas, con aviso si se dan vuelta, y el aviso de lo amontonado. **Semáforos:** el régimen de 4h de ahora y cómo le fue a la estrategia en él.
4. **De paso:** «hace 20769 d» en la salud del bot (la hora venía en segundos), los trades de la central con su estrategia en el dashboard y los precios de la semiautomática sin decimales de más.
5. **Pruebas:** `insights_checks.py` (50) y `journalinsights.test.mjs` (9). Pasan las del journal, la central, la cocina, los testigos y `run_checks.py`, y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Nada opera: todo mira, simula o anota.
- **Lo lento va en segundo plano:** la radiografía de cada señal y la de las posiciones abiertas tardan de 10 a 20 s cada una la primera vez; la página se completa sola.
- **Visto en pantalla** en una copia aislada con los datos reales del usuario (un bot que solo reenvía lecturas), a 1366×768: las diez partes, la ficha, la Cabina (7 cortos, 6 ligados a BTC: salió el aviso) y los Semáforos. Sin ver en Electron.
- **Ninguna versión en vivo tiene corridas en el backtesting global:** «Vivo vs backtest» dice «sin backtest» hasta probarla en «Armar».

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", «El seguimiento»

---

### App 1 - 3 Diciembre 2026: La Búsqueda Suma Bloques de Otros Indicadores, se Compara con la Base y las Fases Pueden no Gastarse

**Pedido:** que la búsqueda desde una estrategia pruebe otros indicadores («un fractal o elementos del smc») y no solo valores, «hasta 5» bloques; y «dejemos la forma de desactivar el "gasto" de las fases porque hacer innovación teniendo como restricción el límite de las veces que pruebo una estrategia, hace el proceso inviable».

**Cambios:**
1. **«Sumar y cambiar bloques»** en la búsqueda desde una estrategia:
   - hasta 1 a 5 bloques sumados, de los grupos que se eligen (Williams, SMC, VPA, velas y volumen, FVG/impulso/cajas/canal, EMA y tramos; order flow aparte);
   - cada uno en el contexto, dentro de un paso o como paso nuevo, a favor o en contra, con parámetros de fábrica o multiplicados;
   - y cambiar un bloque por otro de su familia.
2. **«Pedir más R por trade que la estrategia»** (de fábrica): la aptitud resta lo que le falta para el R de la base y a la puerta solo llega la que le gana en sus dos tramos. Cada bloque sumado resta 0.05 R.
3. **Botón «Con gasto / Sin gasto»** en la barra del backtesting global. Sin gasto:
   - en la fase 1, «Armar» muestra los trades, el acierto y el R de la estrategia mientras cuenta, y lo probado no cuenta como variante ni como fase gastada;
   - las fases 2 y 3 corren sin confirmar y la 3 no pide la 2;
   - su gráfico se ve;
   - la puerta de la búsqueda no suma las miradas de búsquedas anteriores, y una búsqueda sin gasto no cuenta para las demás.
4. **Pruebas:** `test_search_kitchen.py` (11) y `test_search_funnel.py` (10).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- Una corrida sin gasto queda en el registro con `free` en su `gate`: ya no es una comprobación limpia.
- **Probado con T01-T04 y T13** (copia aislada, 6 generaciones de 20): ningún bloque sumado quedó con aptitud positiva; lo que más movió fue cambiar un bloque por otro de su familia (T01 con el FVG nuevo es T02). Solo T03 llevó una finalista a la puerta, y ahí perdió.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BÚSQUEDA GENÉTICA DE REGLAS (18/11/2026)", "Sumar bloques de otros indicadores, contra la base y sin gasto (03/12)"

---

### App 1 - 3 Diciembre 2026: Las 50 Estrategias de la Cocina en el Backtesting Global

**Pedido:** probar las T01 a T50 en el backtesting global, como en la simulación manual, solo para buscar fallos: sin que cuenten en tus mediciones del azar ni en tu registro.

**Cambios:**
1. **La prueba:** las 50 en la fase 1 de una copia aislada (con su propio registro, tablero y candados), cada una en su moneda y su marco, más T03, T04 y T14 en ETH. Cada una se comparó con un oráculo propio: las señales del motor por ventanas y un simulador simple de los trades.
2. **Resultado: las 50 dan los trades del oráculo.** Lo que difiere se explica así:
   - velas con stop y objetivo a la vez, que el probador decide con los minutos;
   - zonas y líneas de antes del calentamiento de la simulación (FVG y order blocks de hace meses, la EMA 200), que el global conoce porque calienta con toda la fase: con un calentamiento largo, el motor da las mismas señales.
3. **Corregido: una estrategia guardada se abre en su marco.** En «Armar», T01 (de 4h) abierta con el gráfico en 15m se contaba en 15m, y «Probar» la habría corrido en 15m. Ahora el gráfico pasa a su marco, y el botón lo dice: «Probar en la fase 1 · BTCUSDT · 4h».
4. **Corregido: el order flow propio de la fase, desde el calentamiento.** La tabla exacta de la vela (Máx Δ, Mín Δ) y los Elementos OF con valores propios empezaban en la primera vela de la fase. Así, en sus primeras velas, «N veces lo típico» se medía con menos historia: T24 daba una señal menos al empezar la fase 2.
5. **Pruebas:** `test_kitchen_tester.py` suma una (19).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- La primera corrida de una estrategia con la tabla exacta de la vela o con Elementos OF de valores propios vuelve a leer el order flow de su fase. En 5m, unos 14 minutos.
- **Visto en pantalla** en la copia aislada:
  - «Armar» y «Probar»;
  - Resumen, Trades y el trade elegido con sus filas de la cocina;
  - Historial, el tablero, «Probar en todas» y «Todas»;
  - una estrategia que lee el VWAP en 15m, y los avisos de lo que no se puede probar.
- **Para decidir:** el calentamiento de la simulación es corto para la EMA 200 en 4h (300 velas), y el global no opera las señales cuya comisión pasa de 0.3 R, que la simulación sí opera.

**Ver:** `docs/PRUEBAS_COCINA.md`, «En el backtesting global: las 50 en la fase 1», y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, «Las 50 estrategias de prueba en el backtesting global (03/12)»

---

### App 1 - 3 Diciembre 2026: La Búsqueda Genética Parte de una Estrategia de la Cocina

**Pedido:** «refinar las estrategias de la cocina en el backtesting global con el sistema que ya tenemos de búsqueda con el algoritmo genético», sin arrancar desde cero, con un panel para elegir entre una estrategia y los elementos básicos, y probarlo con unas 5 estrategias.

**Cambios:**
1. **Pestaña «Búsqueda»:** «Partir de: los elementos básicos | una estrategia de la cocina». Con una estrategia, se elige ella, su versión y qué variar (parámetros de cada bloque, pasos, contexto, zona, salida y, apagado, el lado), con la lista desplegable de lo que se varía.
2. **`search_kitchen.py`:** los genes de una estrategia, alrededor de sus valores; su estructura queda fija. La primera candidata es la estrategia tal como está y las demás nacen cerca de ella. Cada candidata es otra versión, juzgada como una regla de la búsqueda de siempre (tramos, puerta con cupo, el azar como pared, vecinas); el azar entra donde dejan su contexto y su zona.
3. **Candidatas con los mismos trades** toman el mismo resultado: un valor que no se usa no gana por ruido del azar (lo mostró la primera búsqueda de T02).
4. **El informe** trae «La estrategia tal como está» para comparar, y cada candidata dice en palabras qué cambió, con «Abrir en «Armar»» y «Guardar como versión nueva».
5. **Pruebas:** `test_search_kitchen.py` (7). Pasan `test_rule_search.py`, `test_search_funnel.py` y `test_kitchen_tester.py`.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Las candidatas no van al registro del probador ni al tablero,** como las de la búsqueda de siempre; cuentan en su umbral de suerte.
- **Probado con T01, T02, T03, T04 (4h) y T13 (1h)** en una copia aislada: ninguna finalista le gana a su base en la puerta por R por trade. La aptitud premia ganarle al azar con margen, y un stop más corto lo logra con un R casi en cero (T02). Si debe compararse contra la base queda por decidir.
- La puerta de una estrategia armada mirando la fase 1 entera no llega limpia.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BÚSQUEDA GENÉTICA DE REGLAS (18/11/2026)", "Desde una estrategia de la cocina (02/12)"

---

### Altagracia Trading Suite - 3 Diciembre 2026: La Ficha del Journal con Ancho Ajustable

**Pedido:** en el journal de la suite, que el panel lateral se pueda ampliar o reducir arrastrando con el mouse.

**Cambios** (`JournalTrades.jsx` y `journalView.js`):
1. **El borde izquierdo de la ficha del trade** (Journal › Trades) se arrastra. Al pasar el mouse se ve en azul.
2. **Límites:** la ficha va de 320 px a lo que deja a la lista al menos 680 px (con menos, la lista pierde columnas). A 1366 px, hasta 642 px.
3. **Doble clic** vuelve a 452 px, el ancho de antes. El ancho se guarda en el navegador (`suite_journal_sheet_w`).
4. **Pruebas:** `journalview.test.mjs` suma 1 (8).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Sin CSS nuevo: el ancho va en la pieza.
- **Visto en pantalla** en una página de prueba aparte, con trades inventados, a 1366×768: arrastrar a los dos lados, los límites, el doble clic y el ancho al recargar. No se vio dentro de la suite ni en Electron.

---

### App 1 + Altagracia Trading Suite - 2 Diciembre 2026: El VWAP Recuerda su Modo, y Rolling de Fábrica

**Pedido:** el modal del VWAP tiene varias opciones, pero «siempre se resetea y queda con el modo de "session"»; dejar «rolling» de fábrica.

**Causa:** nada guardaba lo elegido en el modal. Solo cambiaba el VWAP del marco a la vista: los otros cuatro marcos, un gráfico nuevo, otra moneda y la página recargada nacían con el de sesión.

**Cambios** (`VWAPIndicator.js`, que usan App 1 y la suite):
1. **Guardado por moneda** en `vwap_settings_{símbolo}`. Cada gráfico lo carga al crearse; los umbrales de volatilidad (calibrados por marco) se guardan por marco.
2. **Al instante en los otros marcos** de la moneda en la misma página, que se vuelven a calcular. En vivo, el gráfico a la vista vuelve a pedir el VWAP y uno oculto lo hace al verse.
3. **Rolling de fábrica, de 200 velas** (el 03/12; antes 20), también en el preset global del modal (`PresetManager`).
   - «Aplicar a todas las monedas» (03/12) solo guardaba un preset que ya ningún gráfico leía: ahora se guarda en `vwap_settings__todas` con su hora y llega a los gráficos abiertos de cualquier moneda. Lo más reciente manda: lo de todas sobre lo que una moneda tenía de antes, y un cambio posterior en una moneda sobre lo de todas.
4. **El 2.º gráfico y las pestañas 2 a 5 de la suite** guardan el suyo aparte, como los demás indicadores (`secondaryStorage.js`).
5. **Pruebas:** `tests/vwapsettings.test.mjs` (6).

**IMPORTANTE:**
- Basta recargar la página de App 1; la suite se reinicia sola al abrirla. El backend no cambia.
- La primera vez cada moneda abre en rolling: lo elegido antes no estaba guardado.
- **No cambian** los de fábrica del servidor: una estrategia de la cocina guardada sin ajustes del VWAP y el filtro VWAP del Swing de la suite siguen con el de sesión.
- **Sin ver en pantalla:** compila en Node y las pruebas pasan (en la página, solo falla `liquidations.test.mjs`, como desde el 13/11).

---

### Altagracia Trading Suite - 2 Diciembre 2026: De Demo a Real sin Tocar el Código, y las Monedas que le Faltaban al Bot

**Pedido:** con la semiautomática abriendo posiciones en Demo, el usuario preguntó qué haría falta para órdenes automáticas en una cuenta Real. Después: «sí, agrégalas y dejemos hecho todo lo de hacer los trades automáticos en cuenta real. Quiero poder simplemente cambiar fácilmente de demo a real en un futuro, que no tengamos que codificar nuevamente».

**Cambios:**
1. **Las monedas del bot:** 14 de sus 29 tickets eran de 13 monedas que el bot no tenía, y el bot rechazaba sus órdenes (404). Con su visto bueno se agregaron a la configuración del bot, que vale para todas sus cuentas, con 10x y «Ambos lados»: AAVE, ACE, ALGO, APE, EUL, FIGHT, HYPER, LPT, MEME, RARE, SHIB1000, TRB y VANA.
2. **El permiso de operar en Real** (`kitchen_auto.py`, `real` en `auto.json`, apagado de fábrica):
   - sin él, la central (tickets y automática) solo envía con una cuenta Demo activa en el bot (paper en Alpaca); con la Real activa, la señal solo avisa;
   - con él, envía a la cuenta activa;
   - permitirlo pide `OPERAR_EN_REAL`, y «Apagar todo» lo quita.

   Reemplaza el «solo Demo» fijo en el código de esa mañana, que valía solo para la automática.
3. **Página (Semáforos):**
   - en la tarjeta de la semiautomática, un enlace dice «solo Demo», «cuenta Real: solo avisa», «Real permitido» u «operando en Real», y lo cambia con su confirmación;
   - en el tablero y al armar, un aviso de las monedas con ticket o en automática que el bot no opera, con «Agregarlas al bot…»;
   - los textos de armar, del ticket, de la automática y del detalle del mapa dicen la regla de la cuenta.
4. **Pruebas:** `kitchen_auto_checks.py` suma 8 (89, con la de la misma vela que trajo main) y `central.test.mjs` 2 (17); `centralboard.test.mjs` (14), al día. Pasan `kitchen_checks.py` (55), `central_stock_checks.py` (22), `stock_exec_checks.py` (53) y `run_checks.py` (55), y la página se arma.

**IMPORTANTE:**
- **Pasar a Real, el día que se quiera:**
  1. agregar la cuenta Real en Bot › Configuración › Cuentas;
  2. activarla con «Usar esta…»;
  3. permitir Real en el tablero de los Semáforos.

  Volver a Demo es activar la Demo. Las estrategias, los tickets y la automática no se tocan.
- **Antes de Real, revisar** el riesgo diario del bot (20,000 USDT) y el tope de órdenes por día de la central.
- **Quedan sin configurar** ANIME, BARD, BNB, BTW, SAHARA y WLFI: armadas sin ticket, solo avisan. Si se ponen en automática, el aviso lo dice.
- **Visto en una copia aislada** (servidor 13400, un bot falso con cuenta Demo o Real, velas reales de Bybit):
  - con la cuenta Real y el permiso, cinco señales de 1 minuto salieron solas al bot falso; al quitarlo, la siguiente solo avisó;
  - «Agregarlas al bot…» agregó la moneda que faltaba y el aviso se fue.

  Nada contra una cuenta Real de verdad ni contra Bybit.
- **Decidido por mí, por confirmar:**
  - el ticket también queda bajo el permiso (antes enviaba con cualquier cuenta);
  - el permiso es uno para toda la central;
  - una moneda agregada desde aquí lleva 10 USDT, 1 %, 2 % y 10x.
- Llega a la suite al unir esta rama a main; la suite se reinicia sola al abrirla.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo", "Demo o Real (02/12)"

---

### Altagracia Trading Suite - 2 Diciembre 2026: La Automática de la Central (paso 5), con la Salida de cada Estrategia

**Pedido:** «vamos en el paso 1.3. Puedes revisar el plan para ver qué sigue y continuar con el trabajo». En el plan:
- el 1.3 está hecho salvo «Mis casos», que queda por decidir;
- el 1.4 se hizo como la cocina en el backtesting global;
- lo siguiente que no esperaba una decisión del usuario era el paso 5 de la suite: la automática con la capa «Salida».

Ese día el usuario ya operaba en Demo con la semiautomática y las estrategias de las pruebas de App 1 (T04 a T08), con 29 tickets, uno por moneda.

**Cambios:**
1. **Suite, servidor** (`kitchen_auto.py`): un interruptor por estrategia armada. Cada señal, en cualquiera de sus monedas, sale sin ticket con la salida de la versión armada, la misma que juzga el backtesting global. Un ticket manda en su moneda. Usa los mismos frenos, el mismo tope del día y el interruptor general. Encenderla pide `ARMAR_AUTOMATICA`.
2. **Solo en Demo:** con una cuenta Real, o si el bot no dice cuál está activa, la señal solo avisa. En acciones con el bot, solo paper. Desde la tarde, salvo con el permiso de Real del tablero (entrada de arriba).
3. **Largo y corto en la misma vela no abren ninguno,** con ticket o en automática (`both` en la señal del vigilante), como el backtesting global y App 1. Antes la semiautomática abría el largo.
4. **Página:**
   - el paso «Automática» al armar, con su salida en palabras y su confirmación;
   - la etiqueta en la tarjeta, en el tablero, en el detalle del mapa y en las señales;
   - la cantidad de una orden, con 6 cifras.
5. **Pruebas:** `kitchen_auto_checks.py` (80), `central.test.mjs` (15) y `centralboard.test.mjs` (14). Pasan `kitchen_checks.py` (54), `central_stock_checks.py` (22), `stock_exec_checks.py` (53), `run_checks.py` (55) y las demás de la página; la página se arma.

**IMPORTANTE:**
- Llega a la suite al unir esta rama a main; la suite se reinicia sola al abrirla. **Nada cambia hasta encenderla en una estrategia:** los tickets siguen como están.
- **Visto en una copia aislada** (servidor 13400, bot falso, velas reales de Bybit, a 1366×768):
  - el paso «Automática» al armar T08, su confirmación y su etiqueta;
  - con una estrategia de prueba de 1 minuto en automática, dos señales reales (SOL y ETH) salieron solas al bot falso, a mercado, con el stop a 2 ATR, el objetivo a 2.5R y 10 USDT de riesgo con las comisiones;
  - con el bot falso en «cuenta Real», la siguiente (DOGE) solo avisó; y otra de prueba, que da largo y corto a la vez, anotó las dos señales y no abrió ninguna. Así se ve en «Señales».
- **Hoy en la suite del usuario:**
  - 5 órdenes enviadas;
  - 6 señales frenadas por el tope de 5 órdenes por día;
  - 8 señales frenadas por una posición ya abierta en la moneda: ETH, por ejemplo, la comparten T04, T06, T07 y T08.
- **Decidido por mí, por confirmar:** solo en Demo (después, salvo con el permiso de Real); un ticket manda sobre la automática; al armar, automática o el mismo ticket en todas las monedas; la automática cuelga del interruptor general.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo", "La automática (paso 5, 02/12)", y `docs/PLAN_CENTRAL_ESTRATEGIAS.md`

---

### Altagracia Trading Suite - 2 Diciembre 2026: Testigos, los Tres Momentos y el Informe por Estrategia (fases 2 a 4)

**Pedido:** tras la fase 1, «haz el commit y sigue con la fase 2», que un trade manual tenga todo el registro menos el de la cocina «con los indicadores de vigilancia», y «sigue con las fases 2 a 4 sin pedirme autorización».

**Cambios:**
1. **Fase 2, testigos** (`watch_measures.py`): 30 medidas más en cada trade (manual o de la central), desde su lado: EMA 20/50/200 y su pendiente en 15m, 1h y 4h, la VWAP de la sesión, el medidor del Lector VPA, los Elementos OF de las últimas 24 horas, las liquidaciones cercanas, Hyperliquid (liquidaciones y funding), el funding de Bybit, BTC y el régimen de 4h. Con lo conocido antes de la hora.
2. **Fase 3:** las mismas medidas al abrirse y al cerrarse la posición, y la trayectoria vela a vela en R (cuándo tocó +1R, lo mejor, lo peor antes de lo mejor), con su dibujo en la ficha y «Los tres» en «Medidas».
3. **Fase 4:** el informe de ganadoras contra perdedoras por estrategia (o los manuales) y por momento, con una tabla por estrategia (acierto, P&L y R), y «Medidas a Excel» con una fila por trade y una columna por medida y momento.
4. **Pruebas:** `watch_measures_checks.py` (18), `journal_checks.py` (106) y `journalmoments.test.mjs` (6).

**IMPORTANTE:**
- Llega a la suite al unir esta rama a main; la suite se reinicia sola al abrirla. Las medidas guardadas se vuelven a calcular (versión 5): cada trade pide sus velas otra vez al abrir su ficha o en el informe, de a 8.
- **Medido con datos reales** (solo leyendo) y **visto en pantalla** en una copia aislada con un bot falso. Sin ver en Electron.
- Los testigos no están validados contra el azar: sirven para comparar ganadoras contra perdedoras, con el aviso de muestra pequeña de siempre.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", «Los testigos, los tres momentos y el informe por estrategia»

---

### Altagracia Trading Suite + App 1 - 2 Diciembre 2026: La Estrategia de Cada Trade en el Journal (fase 1)

**Pedido:** «en el observador podamos medir todas las variables posibles de cada trade, principalmente los indicadores que se usan en la estrategia y posiblemente otros indicadores que tengamos por default». Se propusieron cuatro fases y el usuario pidió empezar la 1: la lectura de la estrategia en cada trade.

**Cambios:**
1. **Pestaña «Estrategia»** en la ficha del trade del Journal de la suite:
   - un trade de la semiautomática muestra lo que decía su estrategia al cierre de la vela de la señal, con la versión exacta armada: contexto, zona (a cuántos ATR), cada paso (cuántos bloques juntos de cuántos y su plazo), la señal, cada bloque (hace cuántas velas se cumplió) y la tira de sus últimas 60 velas, más lo que hizo la semiautomática;
   - un trade del panel muestra lo que decía cada estrategia armada en esa moneda al decidir.
2. **Se anota en su momento** (nada posterior): el vigilante de la central guarda la lectura de cada señal (`data/kitchen/readings`) y, al guardar una decisión del panel, la foto de las estrategias armadas con la última vela cerrada antes de decidir (`data/journal/central.jsonl`). Ruta `GET /api/journal/strategy/{id}`.
3. **App 1:** `kitchen.status` trae `blocks` en cada lado, sin cambiar lo que evalúa.
4. **Pruebas:** `kitchen_checks.py` (65), `journal_checks.py` (95), `journalstrategy.test.mjs` (8) y `test_kitchen.py` al día. De paso, `central_stock_checks.py` volvió a 22 de 22: fallaba desde la regla de «largo y corto en la misma vela» por su señal de prueba.

**IMPORTANTE:**
- Llega a la suite al unir esta rama a main; la suite se reinicia sola al abrirla. El backend de App 1 se recarga solo.
- **Solo desde ahora:** los trades anteriores no tienen lectura (la ficha lo dice).
- **Visto en pantalla** en una copia aislada con un bot falso y una señal real de BTC 15m armada con el motor de App 1. Sin ver en Electron.
- **Lo que seguía** (fases 2 a 4) se hizo el mismo día: entrada de arriba.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", «La estrategia en cada trade»

---

### App 1 + Altagracia Trading Suite - 2 Diciembre 2026: Lo Decidido tras las 50 Estrategias de la Cocina

**Pedido:** las respuestas del usuario a lo que las pruebas dejaron para decidir: «1. guardar las zonas por moneda y marco 2. que todas incluyan las comisiones 3. que sean 30 4. que sea más lenta, sólo para esas que tienen el swing 5. No se qué decidir, qué sugieres?».

**Cambios:**
1. **Zonas por moneda y marco** (`kitchen.py`): los soportes y resistencias, los FVG y los order blocks salen de la historia de la moneda (las velas del caché de App 1), por tramos fijos que comparten los pedidos. Ya no dependen de cuántas velas trae el pedido. Sin historia que llegue a la última vela (la suite en vivo), como antes.
2. **Comisiones en el tamaño por riesgo** (`orderPlan.js`): la de entrada (0.02 % en una limit, 0.055 % en las demás) y la de salida en el stop. En el panel de trading de App 1 y de la suite, la orden de una señal, las estrategias armadas, el backtesting global y el R de «Comparar». Lo que se ve («pierde», «gana») también.
3. **31 días en 1m:** la cocina calienta con 44,640 velas.
4. **El Swing:** ya detenía el reloj solo en las estrategias que lo leen; no cambió.
5. **El caché de las fases, sin choques:** al probar una de las estrategias de prueba en BTC 15m, todas las pestañas del backtesting global decían «PermissionError: [WinError 32]». Dos pedidos armaban la misma fase a la vez; ahora uno espera al otro y el guardado no choca (`rule_tester.save_npz`, `path_lock`).
6. **Las filas del trade elegido, como en la cocina:** con una estrategia de la cocina, una fila por capa con su color, solo donde se cumple, y debajo de las velas sin taparlas (la escala les deja lugar, también en la cocina y en la suite).
7. **La semiautomática de la suite** (el usuario, tras la sugerencia: «Sí, que no abra»): con largo y corto en la misma vela no abre ninguno, como la cocina y el global (`both` en la señal del vigilante).
8. **Pruebas:** `test_cache_save.py` (3), `ruletester.test.mjs` (22); `test_kitchen.py` suma 3 y cambia una (74), `orders.test.mjs`, `kitchen.test.mjs` y `semmap.test.mjs` al día; `kitchen_checks.py` (55) y `kitchen_auto_checks.py` (49).

**IMPORTANTE:**
- Basta reiniciar el backend de App 1 (se recarga solo) y recargar su página; la suite se reinicia sola al abrirla.
- **Medido con las velas reales:** T17 (BTC 4h) da 67 señales con 300 o 2,000 velas hacia atrás, y T14 en ETH, 131 con 840 o 3,000. El primer pedido de cada marco lee el archivo de velas (unos 5 s).
- **Cambia el tamaño de las órdenes** por riesgo: un poco menor, porque el riesgo incluye las comisiones.
- **Sin ver en pantalla:** compila y las pruebas pasan.

**Ver:** `docs/PRUEBAS_COCINA.md`, "Lo decidido tras las 50 (02/12)", y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, "Lo decidido tras las 50 estrategias (02/12)"

---

### Altagracia Trading Suite - 2 Diciembre 2026: El Riesgo del Ticket de la Semiautomática Incluye las Comisiones

**Pedido:** las primeras órdenes de la semiautomática (cuenta Demo, BTC 5m) salieron bien, pero los dos stops costaron 13.16 y 14.97 USDT con 10 de riesgo en el ticket: la cuenta era solo de precio. El usuario pidió incluir las comisiones.

**Cambios:**
1. **App 1** (`kitchen.signal_plan`): parámetro `fee`, 0 de fábrica. Con el tamaño por riesgo, la cantidad sale de lo que cuesta una unidad en el stop: el precio y las dos comisiones.
2. **Suite** (`kitchen_auto.py`): la semiautomática de las monedas pasa la comisión taker (0.055% por lado), como las alertas del bot. Las acciones van al simulador sin comisión.
3. **Ticket:** el campo dice «Arriesga (en el stop, con comisiones)» y la nota lo explica.
4. **Pruebas:** `kitchen_auto_checks.py` (48), `test_kitchen.py` y `test_kitchen_tester.py` (87).

**IMPORTANTE:**
- Llega a la suite del usuario al unir esta rama a main y poner al día su carpeta; la suite se reinicia sola al abrirla.
- **El deslizamiento sigue fuera:** no se sabe antes. En el segundo trade de Demo el llenado salió 51 USDT de BTC peor que el precio con que se calculó.
- **La cocina de App 1 y el backtesting global no cambian.**
- **Sin ver en pantalla:** compila y las pruebas pasan.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo"

---

### App 1 - 2 Diciembre 2026: Pruebas a Fondo de la Cocina, las 50 Estrategias y lo que Corrigieron

**Pedido:** «crea 50 estrategias diferentes para utilizar los diferentes elementos de la cocina [...] y corre la reproducción», de a 4, armadas a la vez, empezando por las que dieron buenos resultados en el backtesting global; dejarlas en el registro de App 1 para abrirlas y simularlas él. Tras la tanda 1: «sí, arregla todos y une a main para seguir con la siguiente tanda».

**Cambios:**
1. **La orden automática de una señal entra a mercado:** en la parada del reloj se decidía con el precio de la pantalla, hasta una hora simulada atrás a 50000x, y 48 de 57 quedaban limit o stop. Ahora con el precio de la hora del reloj (`priceAt` en `kitchenOrder`): 58 de 58 a mercado en el cierre de su vela.
2. **El Profit Factor es la ganancia total entre la pérdida total** en Métricas, en el medidor del dashboard (que deja la razón de promedios como «Ratio») y en el Excel del journal de la suite. Antes era la razón de promedios: una estrategia que perdía decía 2.79.
3. **«Comparar»:** «sin abrir» suma las señales tarde y con error, no solo las de la posición ocupada.
4. **La barra de cuentas** ya no muestra la estrategia abierta en la Cocina si no está armada ni tiene órdenes.
5. **La cantidad** sale con 6 cifras significativas (Historial, Rendimiento, Órdenes pendientes, confirmación y dashboard).
7. **Tras la tanda 2 (T05 a T08, 1h): el stop en el swing o en la zona tiene un tope** (lo eligió el usuario: «sí, ponle tope»). El corto de T08 entró con el swing a 9 % del precio y quedó abierto semanas. Ahora, a más de 5 ATR de la entrada (de fábrica; 0 = sin tope) va en ATR. En la cocina, la semiautomática de la suite y el backtesting global. Las salidas con otros stops conservan su huella; en el backtesting global, una estrategia con el stop en la zona o en el swing es otra regla y se vuelve a correr.
8. **Tras la tanda 3 (T09 a T12, 15m):**
   - una señal vista tarde entra al precio de la hora del reloj: antes quedaba como una limit al cierre de su vela y la cuenta ocupada (en T09, 18 días);
   - las zonas de liquidaciones cubren todo lo recorrido: con lo adelantado, la vela de ahora quedaba fuera de las últimas 1,300 velas y no veía ninguna;
   - el reloj espera a que cada estrategia armada tenga lo calculado para la vela de ahora: antes su primera señal podía verse tarde o perderse.
9. **Tras la tanda 4 (T13 a T16, 1h):**
   - largo y corto en la misma vela no abren ninguno, como el backtesting global (H19): la cocina abría el largo y no anotaba el corto;
   - una estrategia armada que lee una serie del gráfico con su indicador apagado lo avisa bajo lo armado;
   - al encender o apagar un indicador, las armadas que leen series del gráfico vuelven a pedir: antes seguían sin la serie hasta agotar lo adelantado.
10. **Tandas 5 a 7 (T17 a T28):** «Solo avisa», monto fijo, el contexto en la señal, order flow en 5m y las series del gráfico, todas iguales al motor. Corregido: una estrategia que no se adelanta (marcas del Swing) veía su señal una vela tarde, y la reproducción retenida se veía en pausa pero seguía sola. Para decidir: las zonas viejas que conoce la cocina dependen de cuántas velas lleva el pedido, y con stops cortos el tamaño por riesgo no cuenta las comisiones (en 5m, una pérdida es de 2.4R).
11. **Tandas 8 a 13 (T29 a T50):** 1h, 4h, 15m y 5m en otros periodos de 2026, y la tanda 13 en ETH (con dos de BTC armadas allí). Todas iguales al motor, sin arreglos nuevos. El resumen de las 50, con lo corregido y lo que queda para decidir, está al final de `docs/PRUEBAS_COCINA.md`.
6. **Tanda 1** (T01 a T04, las cuatro mejores del backtesting global, BTC 4h): cada corredor vio exactamente las señales del motor y cada una abrió un trade o encontró la posición ocupada. En el registro de App 1 del usuario como «T01…» a «T04…».

**IMPORTANTE:**
- Recargar App 1 (el backend se recarga solo con el tope). La suite se reinicia sola al abrirla.
- **Visto en pantalla** en una copia aislada con T03 y T04 armadas: los cuatro arreglos.
- Las tandas siguientes, en `docs/PRUEBAS_COCINA.md`.

**Ver:** `docs/PRUEBAS_COCINA.md` y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Pruebas a fondo: lo que corrigió la tanda 1 (02/12)"

---

### App 1 - 2 Diciembre 2026: Las Filas de la Estrategia en el 2.º Gráfico

**Pedido:** al probar el paso 1.3, el foco y la tira, el 2.º gráfico de una estrategia no tenía los recuadros de seguimiento que la pestaña Cocina pinta bajo las velas: «no sé cómo está evolucionando y no puedo comparar entre las 2 estrategias al tiempo». Preguntó además qué diferencia hay entre el panel de la cocina de App 1 y el de la suite.

**Cambios:**
1. **Las filas en el 2.º gráfico:** contexto, zona, cada paso y la señal, con sus triángulos, en el marco de ese gráfico, como la pestaña Cocina en la principal. Las calcula un corredor solo para mirar (`kitchenRunner.js`, `watch`): no avisa ni abre órdenes, y nada pasa de la última vela cerrada en la hora que se dibuja.
2. **El encabezado** dice cuántas señales da la estrategia, «leyendo el order flow…», «⚠ enciende VWAP» si falta un indicador del que lee una serie, o que el backend no respondió.
3. **Solo los trades de su cuenta,** con más de una cuenta, como el foco de la principal. «Soltar» vuelve a mostrar todo.
4. **Pruebas:** `runner.test.mjs` suma 4 (11), `focus.test.mjs` 2 (6) y `kitchen.test.mjs` una comprobación.

**IMPORTANTE:**
- **En main desde el 02/12.** Basta recargar las dos pestañas de App 1: no cambió el backend.
- **Visto en pantalla** en una copia aislada con las dos estrategias del usuario (BTC 15m, 28/11 a 01/12): cada gráfico con sus filas a la misma hora, el aviso del VWAP apagado y los trades por cuenta.
- **Sin ver:** el 2.º gráfico en una ventana aparte de su navegador, los estilos oscuros y una estrategia que lee el interés abierto o el Swing.
- La pregunta del panel se contestó en el chat: es la misma pieza; App 1 suma el aviso y la orden de la señal en la pestaña, el armado en la simulación y los botones del gráfico de cada estrategia.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Las filas de una estrategia en el 2.º gráfico (02/12)"

---

### Altagracia Trading Suite + App 1 - 2 Diciembre 2026: Order Flow de Acciones en el Probador y Práctica en Vivo con Alpaca Paper

**Pedido:** para el probador, «sólo 3 acciones [...] Apple, nvidia y google», con los días completos de 2023 a 2025 y la
opción de bajar otras; y «haz lo que falta para que podamos pasar a hacer trades simulados pero en vivo, para poder
empezar a practicar en demo».

**Cambios:**
1. **Suite, el periodo largo:** una cola de días por acción y periodo, con Lee-Ready y el calendario real de Alpaca de esos
   años; en Activos › Acciones, «Bajar AAPL, NVDA y GOOGL…», «Periodo…» por acción y los días de cada una en cada fase del
   probador.
2. **App 1, el probador:** una regla con Elementos OF (o una estrategia de la cocina con order flow) en una acción con su
   almacén de Alpaca corre sobre ese almacén, solo en sus días, y sus fases salen de ellos. Las reglas de solo velas siguen
   con las velas desde 2016.
3. **Suite, Bot › Configuración › Acciones (Alpaca):** agregar la cuenta paper (también con las claves de la suite),
   activarla o apagar Alpaca; los datos en vivo (apagado, IEX o SIP) y el ejecutor (simulador o bot), guardados en
   `config/suite.json`; los ajustes de las acciones del bot, sus orígenes y las cuentas LIVE.
4. **Pruebas:** `stock_exec_checks.py` (53) y `test_stock_flow.py` de App 1 (4).

**IMPORTANTE:**
- **Nada se bajó todavía:** el periodo de AAPL, NVDA y GOOGL se pide desde Activos con la suite al día: unos 2,250 días,
  unas 18 GB y unas 75 horas con la suite abierta, después de los 60 días que ya bajan.
- **Para practicar:** reiniciar el bot (el que corre es de antes de la fase 8); en la suite, la paper activa, IEX y el
  ejecutor «bot», y reiniciar la suite. Con IEX el precio va en vivo pero el order flow del día es de un solo exchange.
- Visto en una copia aislada con un bot falso; ninguna orden a Alpaca paper ni al bot real. El backtesting global de App 1
  con acciones y order flow se probó con AAPL leyendo su almacén real, no en pantalla.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "El periodo largo para el probador, y practicar en vivo con Alpaca
paper (02/12)" y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md`, «Acciones en el probador»

---

### Altagracia Trading Suite - 2 Diciembre 2026: Activos, la Decisión de Alpaca en el Journal y Alpaca en la Cabina

**Pedido:** lo que quedaba del plan de acciones antes del plan de pago: el módulo «Activos», la decisión de una orden de
Alpaca en un journal, las posiciones de Alpaca en la Cabina, la historia de 60 días del núcleo y el order flow de las
acciones en el probador.

**Cambios:**
1. **Activos:** «Monedas» pasa a «Activos», con «Cripto» (lo de siempre) y «Acciones»: por acción, su grupo, el lado
   del agresor, los días de historia, lo que ocupa y la cola; pasar al núcleo o sacarla, y pedir 30 o 60 días.
2. **La decisión de Alpaca:** con el ejecutor «bot», la imagen, lo elegido y la nota van al journal de la suite con la
   orden de Alpaca, y se unen a su trade. El Journal suma la fuente «Alpaca (acciones)».
3. **La Cabina:** las posiciones y órdenes de la cuenta de Alpaca del bot, con cerrar, mover y cancelar.
4. **La historia de 60 días** del núcleo, pedida a la suite: unas 17 horas.
5. **Pruebas:** `stock_exec_checks.py` (31).

**IMPORTANTE:**
- **El order flow en el probador:** hecho después, el mismo día (entrada de arriba).
- Visto en una copia aislada con un bot falso; nada contra el bot real ni Alpaca paper.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Activos, la decisión de Alpaca en el Journal y Alpaca en la
Cabina (02/12)"

---

### App 1 + Altagracia Trading Suite - 2 Diciembre 2026: los Elementos OF Guardan sus Umbrales entre Pedidos

**Pedido:** con el arreglo de las acciones ya en su suite (PR #106), la medición con `/api/suite/cpu` mostró que lo que más pesaba
eran los Elementos OF de BTC 5m que piden sus gráficos (pedidos de 11 a 35 s en el registro). El usuario pidió revisarlo («Sí,
revísalo»).

**Cambios:**
1. **Causa:** cada pedido recalculaba los umbrales de cada día con las velas de sus 30 días anteriores (`of_elements._thresholds`):
   el 81 % del pedido.
2. **App 1** (`of_elements.py`): los umbrales se guardan entre pedidos (`_thr_cache`, hasta 3,000) con una huella de las velas de
   esa ventana; si un día en vivo cambia, se calculan otra vez. Nada más cambia.
3. **Pruebas:** `test_of_elements.py` suma 1 (21).

**IMPORTANTE:**
- Hay que reiniciar el backend de App 1 (9000); la suite se reinicia sola al abrirla.
- **Medido en un proceso aparte** con los trades reales de BTC: el pedido del gráfico de 1.4 a 0.24 s, e igual al bit en 6 casos
  (5m, 15m y 1h, con ajustes propios y un tramo de hace 40 días).
- **Sin medir en su suite:** con el código en la carpeta principal y la suite reabierta, `/api/suite/cpu` lo dice.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ELEMENTOS DE ORDER FLOW", "Umbrales guardados entre pedidos
(02/12)"

---

### Altagracia Trading Suite - 2 Diciembre 2026: las Acciones ya no Ocupan el Servidor

**Pedido:** con el arreglo del VWAP en su suite, el usuario la abrió para medirla: de 0.93 a 0.54 núcleos. Lo que quedaba era casi todo de las acciones, en el hilo que atiende la página. Pidió corregirlo («Sí, corrígelo»).

**Cambios:**
1. **El horario de Nueva York** se calcula una vez por año y por día (`alpaca_data.ny_offset_ms`, `stocks.et_to_utc_ms`, `stock_feed.utc_day`). Armar un año de velas de 1 hora de una acción: de 10.3 s a 0.4 s, igual al bit.
2. **Fuera del hilo de la página:** armar las velas de acciones, leer las páginas grandes de Alpaca y pasar sus trades a columnas.
3. **El estado del almacén** se guarda 2 minutos.
4. **Después, medido en su suite:** sin picos, 0.28 núcleos. Quedaba una ráfaga cada 10 minutos: la bajada del libro de la nube releía 7 días de libro de cada moneda (63 s por vuelta). Ahora guarda lo leído de cada archivo (`book_store.minute_cov`): con sus archivos, de 2.1 s a 5 ms. «Sí, corrígela». `book_cloud_checks.py` suma 3 (19).
5. **Pruebas:** `stocks_checks.py` suma 4 (89). Pasan las de acciones, la central, la cocina, las reglas y `run_checks.py` (55).

**IMPORTANTE:**
- Llega a la suite al unir esta rama a main; la suite se reinicia sola al abrirla.
- **Medido en su suite tras unirlo (PR #106):** de 0.54 a 0.28 núcleos sin picos. La corrección de la nube del libro, sin medir todavía en su suite.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Servidor más liviano (01/12)", "Las acciones (02/12)"

---

### App 1 - 2 Diciembre 2026: Motor 16, la Segunda Revisión de la Galería del Perfil y las Liquidaciones

**Pedido:** el usuario revisó la galería 5 con el motor 11: Sí 21 y No 3 de 24. Los tres No eran del extremo del valor
(56, 261 y 290): «debería apuntar al poc anterior, acá va para el otro lado». Se revisaron con sus velas y se midieron
variantes (`pruebas_backtesting/revision_visual/G5_RESPUESTAS.md`, sección 8); eligió «Sí, las dos».

**Cambios:**
1. **El extremo del valor tras tocar el borde** (`vp_sessions.py`): la vela que toca cierra dentro del valor (antes, a
   0.5 ATR del borde) y hacia el POC: verde en un largo, roja en un corto. Una vela que toca sin cumplirlo no gasta el
   borde: la señal pasa a la siguiente.
2. **Motor 16** en el probador: quedan fuera las corridas con el extremo tras tocar el borde. En la regla, la casilla «y
   hacia el POC» y el cierre de fábrica en 0 ATR; lo del motor 11 queda como opción.
3. **Galería de los cambios** (`GALERIA_5b_cambios_motor16.html`): los tres No en su vela nueva y un corto que no vio. La
   página 5 queda como estaba, con sus marcas; el 358, su Sí, no cambia.
4. **La guía** `GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf`, al día: la ficha del extremo con su esquema nuevo y sus casos,
   y las marcas de la segunda revisión.
5. **Pruebas:** `test_motor16.py` (7) y `test_motor11.py`, al día.

**IMPORTANTE:**
- **En main desde el 02/12** (PR #104). Hay que reiniciar el backend de App 1 (9000) y recargar su página. La suite no
  cambia: no usa el perfil por sesión.
- **Medido en BTC 15m, fase 1:** 953 → 853 señales; la app da exactamente lo medido. Los tres No pasan a la primera vela
  verde que toca el VAL y cierra dentro, 1 o 2 velas después. La corrida de la galería: 553 → 461 trades, −0.07 R por
  trade, sin margen sobre el azar.
- **Otra lectura que se le dio:** la caja (el stop detrás del mínimo anterior es el doble del objetivo en los tres No).
  Eso no es del elemento sino del stop de la regla.
- **Pruebas:** todas las del backend, 1,172 pasan y fallan las 13 de siempre; en la página, 53 de 54 (falla
  `liquidations.test.mjs`, como desde el 13/11).
- **La página 5b, revisada el mismo día:** Sí 4 de 4. La galería 5 queda sin pendientes: lo último de cada elemento quedó
  en Sí (`G5_RESPUESTAS.md`, sección 10).

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 16", y
`pruebas_backtesting/revision_visual/G5_RESPUESTAS.md`, secciones 8 a 10

---

### Altagracia Trading Suite + App 1 - 1 Diciembre 2026: la Suite ya no Tarda al Cambiar de Pestaña

**Pedido:** cada vez que el usuario elegía una pestaña (el Bot, la Watchlist…) la app tardaba en responder; preguntó si era la conexión. Medido con su suite: no era la red ni el bot. El servidor de la suite usaba 0.93 núcleos sin parar, sobre todo en el VWAP, y cada pedido esperaba turno. Después pidió corregirlo («Sí, corrígelo»).

**Cambios:**
1. **El cálculo del VWAP** (`vwap_calculator.py` de App 1): sin buscar la sesión desde la primera vela en cada punto. Las bandas dan igual al bit. Los 5 marcos de una moneda: de 2.4 s a 0.7 s.
2. **El servidor de la suite guarda el VWAP de cada sesión** y calcula solo lo que cambió (`market_routes._session_vwap`). Cada 30 s: 65 ms para los 5 marcos, contra unos 2,400.
3. **Solo el gráfico a la vista repide el VWAP** (App 1: `setLiveActive` del VWAP y del `IndicatorManager`, con el `isActive` de `MiniChart`). Antes eran los 5 marcos de cada moneda, también con otro módulo a la vista.
4. **El Bot, el Journal y los Semáforos quedan armados** al salir de ellos, sin pedir nada mientras no se ven. Antes se armaban de cero en cada visita.
5. **`/api/suite/cpu?seconds=N`:** en qué gasta el servidor su tiempo, sin instalar nada (`cpu_sampler.py`).
6. **Pruebas:** `test_vwap_fast.py` (5) de App 1, contra el cálculo de antes; `run_checks.py` de la suite suma 6 (55); `leaks.test.mjs` suma 2 (45).

**IMPORTANTE:**
- Llega a la suite del usuario al unir esta rama a main y poner al día su carpeta. La suite se reinicia sola al abrirla y arma la página nueva. En App 1, reiniciar su backend (9000) o esperar a que se recargue solo; su reproducción no cambia.
- **Probado en una copia aislada** con BTC 15m: mirando el gráfico, un solo pedido del VWAP cada 30 s (el de 15m); en el Bot, ninguno; al volver, al instante. El Bot, la Watchlist y los Semáforos, bien al ir y volver.
- **Sin medir:** lo demás que hace el servidor en segundo plano en la suite del usuario (se cerró en plena medición). Con este código, `/api/suite/cpu` lo dice. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Servidor más liviano (01/12)"

---

### Altagracia Trading Suite - 1 Diciembre 2026: Acciones, el Ejecutor de las Órdenes (el Simulador o el Bot con Alpaca)

**Pedido:** unir a main la fase 8 (el bot con Alpaca, hecho por otra sesión el 30/11) y construir el cambio de ejecutor.

**Cambios:**
1. **La fase 8 en main** con el PR #101 (fusión fdb30aeb).
2. **`stock_exec.py`:** el panel de acciones, las posiciones del gráfico y la semiautomática pasan por un ejecutor: el
   simulador de fábrica, o el bot con Alpaca con `"stocks_executor": "bot"`, que traduce la misma orden a
   `/api/stocks/order` del bot y devuelve su estado con la forma del simulador.
3. **Página:** con el bot, el panel dice la cuenta de Alpaca (PAPER o LIVE).
4. **Pruebas:** `stock_exec_checks.py` (18).

**IMPORTANTE:**
- Apagado de fábrica, y el ejecutor «bot» solo vale con los datos en vivo (`stocks_live`).
- Sin probar contra el bot real ni Alpaca paper: pide tu visto bueno.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones: el ejecutor de las órdenes, el simulador o el bot con
Alpaca (01/12)"

---

### Altagracia Trading Suite + App 1 - 1 Diciembre 2026: Los Semáforos con la Tira de Cada Estrategia, en Verde y Fucsia

**Pedido:** en el mapa de los Semáforos, cada estrategia traía una línea de precio que el usuario vio «genérica», sin
relación con la moneda analizada y sin poder hacerle clic: pidió algo más útil. Aceptó la propuesta, la vio en un mock
(https://claude.ai/artifact/FZboGAfWL8xuNMYwaPQngb) y pidió construirla. De los colores: «me gustan los verdes del verde
semáforo. Puedes mezclarlo con otros colores, no sólo amarillo? como rosado, fucsia y otros»; entre dos temas eligió el
fucsia.

**Cambios:**
1. **La tira de cada cuadro,** en lugar de la línea de 24 h de la moneda (que era la misma en todas sus estrategias):
   - las últimas velas de la estrategia en su marco, una fila por capa (C contexto, Z zona y 1, 2… los pasos), cada
     celda llena, a medias o vacía;
   - ▲ o ▼ donde dio señal y la vela de ahora enmarcada; la última columna es lo que dicen las luces de ahora;
   - al pasar el mouse, la hora de esa vela y cada capa en palabras.
2. **El detalle del elegido:**
   - las velas de su marco con la franja de su zona, sus señales y las líneas de «Si se da»;
   - al pasar el mouse dice cada capa, y un clic abre su gráfico;
   - los cuadros tienen un tamaño máximo (330 × 200 px): con pocas estrategias no llenan el mapa.
3. **Los colores:** el «verde semáforo» para lo que está listo y el fucsia a medio camino, en todos los estilos,
   mezclados con el fondo de las tarjetas, y también en «Lista por etapa».
4. **Servidor:**
   - cada fila de `/api/central/state` trae `trail`, sus últimas 60 velas capa por capa (`kitchen.status(trail=)` y
     `side_trail` de App 1, sin cambiar lo que se evalúa);
   - la ruta nueva `/api/central/candles/{symbol}` da las velas que ya guarda el vigilante.
5. **Las acciones** (fase 5, en main desde el mismo día con el PR #99): su tira y las velas de su detalle son las de su
   reloj en diferido, con la hora de cada vela (las noches no son velas). Ya no piden su línea de la sesión.
6. **Pruebas:** `kitchen_checks.py` (54), `central_stock_checks.py` (22), `test_kitchen.py` de App 1 (69) y
   `semmap.test.mjs` (20). Pasan las 18 de la página y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla con la carpeta principal al día, y arma la página nueva. App 1 no cambia a la
  vista.
- **Visto en pantalla** en una copia aislada (bot falso, velas reales de Bybit), a 1366×768, en Muhammad y Oscuro: la
  tira y su globo, el detalle con sus velas, «Si se da» y la zona fuera de la vista, «Uno por estrategia y moneda» y
  «Lista por etapa». Las estrategias de la copia solo daban «quieta» y «con su contexto».
- **Sin ver en pantalla:** los cuadros en verde con datos reales (solo en las pruebas y en el mock), una acción en el
  mapa (su tira y sus velas, solo con las pruebas), el clic del detalle abriendo su gráfico, Nítido, Personalizado,
  Electron, y nada contra el bot real ni Bybit.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "La tira de los Semáforos y el fucsia (01/12)"

---

### Altagracia Trading Suite - 1 Diciembre 2026: Acciones, Listo para el Vivo en Datos (Fase 7)

**Pedido:** «Sí, sigue»: la fase 7 del plan de acciones.

**Cambios:**
1. **Servidor:** `stock_stream.py`, el grabador por el WebSocket de Alpaca: junta las ráfagas por minuto, escribe el día
   en curso con el código del minuto a minuto, cura al momento con el histórico lo que el WebSocket no tuvo entero, y
   aplica anulaciones y correcciones. El reloj de las acciones va sin atraso con el vivo encendido.
2. **Apagado de fábrica:** se enciende con `"stocks_live": "sip"` (plan de pago). `/api/stocks/live` da su estado.
3. **Página:** el encabezado dice «En vivo» con el reloj sin atraso.
4. **Pruebas:** `stock_stream_checks.py` (16).

**IMPORTANTE:**
- Nada cambia con la configuración de fábrica.
- **Probado** con el WebSocket real de IEX (clave y suscripción, con la bolsa cerrada) y con el cierre real del 30/11 de 5
  acciones reproducido a velocidad real y a 5 veces: siguió el ritmo con el 5 y el 14 % de un núcleo, y la cinta quedó
  idéntica a armarla de una vez.
- **Sin ver:** el flujo real con la bolsa abierta.
- Lo que sigue según el plan es la fase 8 (el bot con Alpaca), empezada por otra sesión.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones: listo para el vivo, los datos (01/12, fase 7)" y
`docs/PLAN_ACCIONES_SUITE.md`

---

### Altagracia Trading Suite + App 1 - 1 Diciembre 2026: Acciones en Diferido, el Núcleo y la Fase 6 (los Detectores)

**Pedido:** las decisiones del plan de acciones («núcleo de 20 para medir y con los datos decidimos si pasar a las 99»;
Lee-Ready; 30 días y luego 60; «las de mayor capitalización y mejor desempeño de los últimos 3 años»), y después la
fase 6.

**Cambios:**
1. **El núcleo:** de las 40 mayores por capitalización, las 20 con la mejor suma de su puesto por capitalización y por
   rendimiento de 3 años. Es el núcleo de fábrica de la suite. La historia de 30 días con Lee-Ready se baja aparte
   (`stock_history_run.py`).
2. **Servidor:** el Swing y los sabios y SMC en las acciones (`stock_detect.py`), y las reglas en vivo (Impulso y FVG
   nuevo) con `rule_watch` y `stocks=True`.
3. **Página:** la pestaña «Detectores» del panel de acciones de la Watchlist.
4. **App 1:** ABBV en las velas de acciones (`alpaca_candles.py`).
5. **Pruebas:** `stock_detect_checks.py` (20).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Nada se envía.
- GE no entra en las reglas: App 1 no tiene sus velas a propósito (sus spin-offs).
- **Sin hacer de la fase 6:** el order flow de las acciones en el probador de App 1, que pide 60 días de almacén.
- Lo que sigue según el plan es la fase 7.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones en diferido: los detectores (01/12, fase 6)" y
`docs/PLAN_ACCIONES_SUITE.md`

---

### Altagracia Trading Suite + App 1 - 1 Diciembre 2026: Acciones en Diferido, Fase 5 (Cocina, Central y Semáforos)

**Pedido:** «Sí, sigue»: la fase 5 del plan de acciones.

**Cambios:**
1. **Servidor:**
   - el vigilante de la central evalúa las estrategias armadas en acciones del registro con el reloj en diferido y sus
     velas (una noche no es un hueco), y anota sus señales con la hora del mercado;
   - lo que calcula el gráfico: la VWAP de la sesión regular, y el interés abierto «no aplica»;
   - la semiautomática manda las señales de una acción al simulador (nunca al bot), con origen CENTRAL.
2. **App 1** (`kitchen.py`): con la suite, una acción del núcleo cuenta con su almacén de Alpaca para los bloques de
   order flow. En App 1 nada cambia.
3. **Página:** la pestaña «Cocina» en el gráfico de una acción, y los Semáforos con acciones (su línea, su reloj y «Si se
   da» en acciones enteras).
4. **Pruebas:** `central_stock_checks.py` (19); `stock_sim_checks.py` suma una (48).
5. **Corregido al probar:** el simulador leía mal el día oficial de una acción del núcleo, y la semiautomática no
   conseguía el precio.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Nada de acciones va al bot ni a Alpaca.
- **Visto en una copia aislada** con el 30/11 repetido y datos reales de Alpaca: armar en AAPL desde la Cocina, el
  semáforo, y la semiautomática mandando la señal al simulador.
- **Sin ver:** una sesión en vivo, Electron, los estilos Personalizado y Muhammad y una estrategia de acciones con order flow.
- Lo que sigue según el plan es la fase 6: Swing, sabios y reglas en vivo en acciones, y el almacén para el probador.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones en diferido: la cocina, la central y los semáforos (01/12,
fase 5)" y `docs/PLAN_ACCIONES_SUITE.md`

---

### Altagracia Trading Suite - 1 Diciembre 2026: Acciones en Diferido, Fase 4 (el Scanner)

**Pedido:** «Sí, sigue»: la fase 4 del plan de acciones, el scanner en diferido.

**Cambios:**
1. **Servidor:**
   - `stock_scanner.py` (nuevo): el universo líquido de cada sesión (NYSE, Nasdaq y ARCA, de 5 USD o más y 20 M USD
     diarios o más, hasta 1,500) y sus velas de 1 minuto hasta el reloj;
   - el volumen relativo a su hora, el costo en R con el spread al reloj, y las listas En juego, Hueco de apertura,
     Tendencia con fuerza y Mis acciones, con sus entradas y salidas anotadas;
   - rutas `/api/stocks/scanner/*` y `/api/stocks/map?extra=`.
2. **Página:** en la Watchlist con acciones, «Qué acciones › Scanner» para el mapa y la cuadrícula, y la pestaña
   «Scanner» del panel (`StockScannerPanel.jsx`). Una acción del scanner se abre en el gráfico y se opera simulada aunque
   no esté en la suite; «Agregar a la suite» la suma al registro.
3. **Pruebas:** `stock_scanner_checks.py` (39).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Solo mira: no envía nada ni graba estas acciones.
- **Medido con datos reales** (el 01/12, con la bolsa cerrada: la sesión completa): el universo en unos 4 minutos y
  ponerse al día en unos 2; 30 en juego, 207 con hueco y 71 en tendencia. Visto a 1366×768 en Nítido y Oscuro.
- **Sin ver:** una sesión en vivo con la bolsa abierta (con las pruebas), Electron y los estilos Personalizado y Muhammad.
- Lo que sigue según el plan es la fase 5: la cocina, la central y los semáforos en diferido.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones en diferido: el scanner (01/12, fase 4)" y
`docs/PLAN_ACCIONES_SUITE.md`

---

### Altagracia Trading Suite - 1 Diciembre 2026: Acciones en Diferido, Fase 3 (el Simulador y el Journal de Entrenamiento)

**Pedido:** «Sí, sigue con la 3»: el simulador de órdenes y el journal de entrenamiento del plan de acciones.

**Cambios:**
1. **Servidor:** `stock_sim.py` (nuevo):
   - llena cada orden con los trades reales que siguen al reloj en diferido, sin proyecciones: a mercado con el siguiente
     trade; limit y objetivo cuando un trade pasa más allá; stop al precio del trade que lo toca;
   - el núcleo con su cinta y las demás con sus velas de 1 minuto; costo de 0.02 % por lado; órdenes del día y «cerrar
     antes del cierre» (15:55 de Nueva York);
   - rutas `/api/stocks/sim/*`, con el journal en la forma del del bot y las medidas de `journal_measures`.
2. **Página:**
   - el panel de trading de acciones (`StockTradingPanel.jsx`): Trading, Posición y Cinta, todo SIMULADO;
   - las órdenes y posiciones en el gráfico con sus acciones (`simBook.js`);
   - las imágenes de decisión, apertura y cierre, y el análisis post-trade;
   - el Journal con la fuente «Bybit · Entrenamiento (acciones)».
3. **Pruebas:** `stock_sim_checks.py` (47).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. Nunca envía nada a Alpaca ni al bot de Bybit.
- **Visto en pantalla** en una copia aislada con datos reales, con su reloj corrido para repetir sesiones (la bolsa ya
  había cerrado), a 1366×768 en Nítido y Oscuro: cinco órdenes con la cinta real iguales trade a trade a un cálculo
  aparte, y una con velas de punta a punta (panel, gráfico, SL movido, cierre, Journal con imágenes y medidas).
- **Sin ver:** Electron, los estilos Personalizado y Muhammad, el cierre antes del cierre en vivo y una posición que pasa
  la noche (estos dos, con las pruebas).
- Lo que sigue según el plan es la fase 4: el scanner de acciones en diferido.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones en diferido: el simulador y el journal de entrenamiento
(01/12, fase 3)" y `docs/PLAN_ACCIONES_SUITE.md`

---

### Altagracia Trading Suite + App 1 - 30 Noviembre 2026: Acciones en Diferido, Fase 2 (el Gráfico)

**Pedido:** «Sí, sigue»: la fase 2 del plan, el reloj de acciones y el gráfico en diferido.

**Cambios:**
1. **Suite, servidor:**
   - `stock_candles.py` (nuevo): las velas de acciones al reloj, 17.5 minutos atrás, en todos los marcos;
     `/api/historical` y los indicadores del servidor las usan;
   - rutas `/api/stocks/clock`, `/stream`, `/tape/{ACC}` y `/map`;
   - la VWAP de la sesión regular; sin interés abierto, y las acciones nunca van al bot.
2. **Suite, página:**
   - el gráfico: «Cripto · Acciones» por pestaña, el núcleo y «solo velas», el reloj en el encabezado, sin los
     indicadores de los futuros, y la cinta del núcleo en el panel derecho;
   - `stockStream.js`: el vivo de las acciones, por el WebSocketManager de App 1;
   - la Watchlist: «Cripto · Acciones», el mapa contra el cierre anterior con el hueco de la apertura, la cuadrícula y
     la acción elegida.
3. **App 1:** los footprints y Elementos OF de una acción de 1 hora al día van desde la apertura, como sus velas;
   `vwap_calculator` acepta la sesión; `WebSocketManager` acepta otra fuente.
4. **Pruebas:** `stock_chart_checks.py` (58), `stockstream.test.mjs` (7) y `stockclock.test.mjs` (4); al día
   `watchmap.test.mjs` (14) y `test_alpaca_store.py` (11).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arranca el minuto a minuto con las claves de Alpaca. Al primer arranque con la
  bolsa abierta se pone al día desde las 04:00 de Nueva York: unos 9 minutos con 3 acciones de núcleo; con las 20, más.
- **Visto en pantalla** en una copia aislada con datos reales de Alpaca (30/11, hacia las 11 de Nueva York en
  diferido), a 1366×768, en Nítido y Oscuro:
  - el mapa, la cuadrícula y la acción elegida;
  - AAPL de 1m a 1h con footprints, Elementos OF, VWAP de la sesión y la cinta;
  - la vela en curso hasta el segundo del reloj, y nada posterior;
  - cripto como antes.
- **Sin ver:** Electron, los estilos Personalizado y Muhammad, el mercado cerrado y el cierre de una sesión en vivo.
- Lo que sigue según el plan es la fase 3: el simulador de órdenes y el journal de entrenamiento. La fase 8 va en otra
  sesión.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones en diferido: el gráfico (30/11, fase 2)" y
`docs/PLAN_ACCIONES_SUITE.md`

---

### Altagracia Trading Suite + App 1 - 30 Noviembre 2026: Acciones en Diferido, Fase 1 (los Datos)

**Pedido:** tras el concepto (entrada de abajo), el usuario pidió «hagamos todo como si ya tuviéramos esto solucionado»:
todo simulado en diferido, mientras él abre su cuenta real.

**Cambios:**
1. **App 1:**
   - `alpaca_tape.py` (nuevo): la cinta de acciones con el lado de Lee-Ready, la bolsa, las condiciones y el NBBO de
     cada trade;
   - `alpaca_store.py`: el precio de cada minuto sin lotes impares (como la vela de Alpaca), y unir tramos de un día;
   - `footprint_store.py` y `of_elements.py` leen el día en curso de una acción.
2. **Suite:**
   - `stocks.py`: el registro y el calendario;
   - `stock_feed.py`: el SIP minuto a minuto, 16 minutos tarde;
   - `stock_history.py`: el repaso nocturno y la historia;
   - `stock_routes.py`: las rutas `/api/stocks`.
3. **Pruebas:** `stocks_checks.py` (85).

**IMPORTANTE:**
- La suite lo arranca sola con las claves de Alpaca. Al primer arranque arma los últimos 3 días de bolsa del núcleo, con
  cerca de 1.5 horas de descarga en segundo plano. La historia de 30 días espera a que se pida.
- **Probado con datos reales:** 20 minutos de la apertura de AAPL, NVDA y SPY contra las velas de 1 minuto de Alpaca:
  59 de 60 minutos idénticos en volumen, trades y precios. El otro tenía 19 trades anulados de menos.
- Las otras 79 acciones guardan solo sus velas de 1 minuto. Armar su día oficial cada noche espera la decisión del
  usuario.
- Nada se ve todavía: el gráfico en diferido es la fase 2. La fase 8 (el bot con Alpaca) va en otra sesión.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Acciones en diferido: los datos (30/11, fase 1)" y
`docs/PLAN_ACCIONES_SUITE.md`

---

### TradingBot - 30 Noviembre 2026: El Bot con Alpaca, Probado en Alpaca Paper (fase 8 del plan de acciones)

**Pedido:** el usuario decidió el 30/11 llevar las acciones de Alpaca a la suite: plan gratis, todo simulado en diferido y todo listo para los trades reales. Esta es la fase 8 de ese plan: el adaptador de Alpaca en el bot, probado y apagado para las estrategias. Lo usará al pasar al plan de pago, con la cuenta real que está abriendo.

**Cambios** (`3.TradingBot_Python/backend`; la suite no cambia):
1. **Capa de broker** (`trading/brokers.py`): Bybit quedó detrás de ella sin cambiar su comportamiento. Una acción (símbolo sin USDT) va siempre a Alpaca: las rutas de Bybit la rechazan sin llamar a Bybit.
2. **Cuentas por broker:** cada cuenta dice su broker y su modo (Demo o Real; Paper o Live), con una activa por broker. Riesgo diario por broker y una sola pausa. Una cuenta Live de Alpaca se activa solo con `live_allowed`.
3. **Orden de acciones** (`trading/alpaca_broker.py`):
   - bracket Market o Limit con stop y objetivo, vigencia de día o GTC;
   - acciones enteras por riesgo: si 1 acción arriesga más de lo fijado, no sale;
   - un `client_order_id` que sale de la señal: un reintento no la duplica.
4. **Frenos:** mercado abierto, cierre del día cerca, cuenta y acción que se pueden operar, corto prestable, sin posición ni orden pendiente, cotización al día (si no, puede estar en halt), precio cerca de la señal, spread, poder de compra, órdenes automáticas por día y riesgo diario; además pausa, origen y señal vieja.
5. **Protección:**
   - una posición sin su stop recibe uno nuevo; si no se puede, se cierra con el mercado abierto y se avisa;
   - mover el stop o el objetivo reemplaza su pata; cerrar cancela antes las patas;
   - «cerrar antes del cierre» por ticket: de fábrica en marcos intradía, 5 minutos antes del cierre según el reloj de Alpaca.
6. **Cuenta en vivo** (`trading/alpaca_stream.py`): el WebSocket `trade_updates` (marcos binarios) y una foto por REST cada 4 s, con las órdenes «held» que Alpaca no da como abiertas.
7. **Journal de acciones** (`trading/alpaca_journal.py`, aparte del de Bybit): trades FIFO con las ejecuciones, P&L neto de las tasas de las ventas (SEC y TAF, estimadas), R contra el stop inicial y su origen.
8. **Rutas** `/api/stocks/*`: orden, cerrar, mover el stop, cancelar, posiciones, órdenes, ajustes, apagar y journal, con las palabras de confirmación de la suite.
9. **Pruebas:** `alpaca_checks.py` (129) con un Alpaca falso (`alpaca_fake.py`: REST por `httpx.MockTransport` y WebSocket local), que imita también lo visto en paper. Las cinco de Bybit siguen pasando igual (129).
10. **Prueba en Alpaca paper,** con el visto bueno del usuario: 2 acciones de F (unos 24 USD), en tres vueltas. La última pasó 25 de 25 y la cuenta quedó sin posiciones ni órdenes.
    - Se vieron la orden y su reintento sin duplicar, el stream, mover el stop, quitar y poner el objetivo, reponer un stop cancelado, cerrar y el journal (R −0.12).
    - También una Limit con sus patas y su cancelación, y el rechazo de un `client_order_id` repetido.

**IMPORTANTE:**
- Hay que reiniciar el bot. Sin una cuenta de Alpaca activa nada cambia: Bybit sigue como siempre.
- **Apagado para las estrategias:** los orígenes automáticos de acciones vienen bloqueados, aparte de los de Bybit. Las órdenes de acciones de la suite siguen yendo a su simulador.
- **Hallado al revisar:** Alpaca no activa el stop de un bracket hasta que la entrada se llena entera. Una entrada a medias deja lo lleno sin stop: a los 20 s el bot cancela el resto y lo protege con su stop y su objetivo.
- **El halt se estima por la cotización:** Alpaca no lo da por REST.
- **Hallado en paper y corregido:**
  - Alpaca no da como abiertas (`status=open`, ni con `nested=true`) las órdenes «held»: el stop de un bracket lleno y el de una OCO. El bot veía la posición sin stop. Ahora pide también las de `status=all`;
  - justo después de mover el stop, la lista todavía daba el viejo como «held» junto al nuevo: el bot descarta el que ya fue reemplazado;
  - el estado no traía el reloj de Alpaca hasta la primera orden.
- **Confirmado en paper:**
  - las patas heredan la vigencia del bracket;
  - el stop «held» se mueve con PATCH y sigue en su bracket;
  - cancelar una pata de una OCO cancela la otra.
- **Sin probar:** una entrada que se queda a medias, el halt, cerrar a las 15:55, un corto y live.
- La suite todavía no tiene la interfaz (Cabina, selector de broker): es de otra fase.
- En main desde el 01/12 (PR #101).

**Ver:** `10.TradingBotDesktop/CLAUDE.md` sección "Broker Alpaca: acciones de EE. UU. (30 Noviembre 2026)" y `docs/PLAN_ACCIONES_SUITE.md`, «El bot con Alpaca»

---

### Acciones de Alpaca en la Suite - 30 Noviembre 2026: Concepto y Medición (sin Código en las Apps)

**Pedido:** llevar a la suite el seguimiento y el trading en vivo de las acciones de Alpaca (App 1 ya tiene 99 con su
histórico). Evaluar:
- cómo serían los footprints y si las acciones van al almacén;
- su lugar en el bot, el scanner, el journal y la cocina;
- cuánto disco ocupan y con cuántas empezar con el order flow completo en tiempo real.

Sin código todavía.

**Cambios:** ninguno en el código de las apps.
1. **Plan:** `docs/PLAN_ACCIONES_SUITE.md`, con:
   - lo verificado de Alpaca y lo medido;
   - el diseño por módulo y el bot;
   - las fases y las decisiones pendientes.
2. **Medición**, solo leyendo `OrderFlowData/alpaca`: 31 sesiones de AAPL, NVDA y SPY, y las velas diarias de las 99,
   que traen el número de trades.

**IMPORTANTE:**
- **El disco no es el freno:**
  - con el formato de la cinta de Bybit, una acción pesa de 2.4 a 3.1 bytes por trade (unos 4 con la bolsa y las
    condiciones);
  - las 99 completas, con el almacén y el flujo, serían unos 28 GB por año, y el núcleo de 20 propuesto, unos 13 GB;
  - guardar el JSON tal como llega serían unos 0.7 TB por año.
- **El freno es el plan de datos:**
  - gratis, solo IEX en vivo (4.3 % del volumen) y 30 acciones, y el SIP completo llega con 15 minutos de atraso;
  - el order flow completo en vivo pide Algo Trader Plus (99 USD al mes).
- **Las 99 juntas:**
  - 22.9 millones de trades por sesión: 981 por segundo de promedio y unos 2,500 en el cierre, unas 43 veces el ritmo
    de BTC;
  - NVDA llegó a 60,625 en un segundo.
- **Las acciones van al almacén,** en el formato de App 1 y en su carpeta. El histórico SIP de Alpaca hace de día
  oficial y tapa los huecos: no hace falta la nube.
- **Decidido el 30/11:** plan gratis y todo simulado, porque todas las estrategias del usuario usan volumen y en vivo el
  plan gratis solo da el de IEX:
  - las acciones van en diferido, con el SIP completo unos 17 minutos atrás;
  - sus órdenes se simulan en la suite con los trades reales que siguen, sin proyecciones;
  - sin la vista en vivo de IEX;
  - todo listo para los trades reales: el bot con Alpaca y el grabador en vivo se construyen y se prueban ahora (con
    un Alpaca falso, paper y el WebSocket de IEX), y se usan al pasar al plan de pago.
- **Riesgo del SIP, revisado el 30/11:**
  - el FAQ de datos de Alpaca dice que sin suscripción se puede pedir el SIP del histórico de hace 15 minutos o más;
  - la página de paper dice que una cuenta solo paper solo tiene derecho a IEX.

  Técnicamente funciona; el riesgo es de condiciones de uso. **Visto en su panel el 30/11: la cuenta es solo paper,**
  con el plan Basic, así que el riesgo aplica. Salidas: abrir la cuenta de corretaje (la abre el usuario), preguntarle
  a Alpaca o pagar Algo Trader Plus.
  El usuario decidió seguir como si estuviera resuelto: abre la cuenta real en paralelo, y con la app lista se prueba
  si funciona sin ella.
- **Fase 0, medida el 30/11** (solo lectura, con la cuenta solo paper):
  - el minuto del SIP de hace 16 llegó completo: 65,537 trades del núcleo de 19 bolsas en 3.4 s; el de hace 10
    minutos fue rechazado;
  - los quotes son el NBBO y caben (de 1 a 2.4 por trade en acciones, de 5 a 10 en SPY);
  - la regla del tick coincide con Lee-Ready en el 83 a 86 % del volumen, y el delta del minuto cambia de signo en 1
    de cada 5 minutos: se propone Lee-Ready en el núcleo;
  - el histórico marca las correcciones con el campo `u`, y las condiciones que no son agresión son el 12.9 % del
    volumen de NVDA, que hoy el conector deja fuera;
  - un día de NVDA pesa 58 MB comprimido (14 bytes por trade).
- **Pendiente:**
  - las decisiones del usuario: el núcleo, el lado del agresor y la historia;
  - la fase 0, que usa las claves paper y pide su visto bueno.

**Ver:** `docs/PLAN_ACCIONES_SUITE.md`

---

### App 1 - 1 Diciembre 2026: Guía de Perfil y Liquidaciones Rehecha, con Esquemas Paso a Paso

**Pedido:** rehacer también la guía de perfil y liquidaciones, «con dibujos claros explicativos y fáciles de entender».

**Cambios:** ninguno en el código de las apps.
1. **`1.Altagracia_Crypto_Backtester/Backtester/GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf`** (22 páginas), reemplaza la del
   25/11, con las reglas del motor 11:
   - las piezas: el perfil de la sesión anterior y las zonas de liquidaciones, cada una con su dibujo, y la sesión en el
     probador;
   - qué cambió en cada elemento con tu revisión y lo que decidiste el 29/11;
   - una ficha por elemento (regreso al valor, fallo y aceptación fuera del valor, extremo del valor, barrido de la zona
     y barrido de un swing), como la de Williams y SMC: en una frase, un esquema con marcas numeradas, en el probador,
     de fábrica, lo decidido, lo medido (con el control del perfil desplazado o de los barridos sin liquidaciones) y 3
     casos reales de la galería 5.
2. **El generador:** el mismo de la guía de Williams y SMC (`guia5.py`, `contenido5.py`; `corridas5.py` para lo medido).

**IMPORTANTE:**
- **La galería 5 tiene casos nuevos sin tu marca:** cada caso dice si es tuyo (Sí), si viene de uno tuyo o si es nuevo.
- **Lo medido es de la galería** (BTC 15m, fase 1): ninguna regla se distingue del azar con margen.
- **En main desde el 01/12** (PR #98). El 02/12 se puso al día con el motor 16 (PR #104).

---

### App 1 - 1 Diciembre 2026: Guía de Williams y SMC Rehecha, con Esquemas Paso a Paso

**Pedido:** rehacer la guía de Williams y SMC con las reglas de hoy, «con imágenes para cada caso para que sea muy
intuitivo y fácil de entender», en PDF.

**Cambios:** ninguno en el código de las apps.
1. **`1.Altagracia_Crypto_Backtester/Backtester/GUIA_ELEMENTOS_WILLIAMS_SMC.pdf`** (36 páginas), reemplaza la del 25/11:
   - las piezas (Alligator, fractal y AO, estructura SMC), la cadena de los tres sabios, los filtros y cómo cambió cada
     elemento con tus revisiones (motores 10 a 14);
   - una ficha por elemento: la barra divergente, el AO tres barras, la ruptura de fractal, el sabio breakout y su
     opción de los labios, la ruptura de estructura, el order block y su opción de la mitad, el breaker y el barrido de
     iguales;
   - en cada ficha, el elemento en una frase, un **esquema dibujado** con marcas numeradas que se explican una por una,
     cómo se opera en el probador, sus valores de fábrica, lo que decidiste en cada revisión, lo medido y 2 o 3 casos
     reales de la galería 3, todos marcados Sí.
2. **El generador:** `OrderFlowData/research/guias_elementos/2026-12-01/` (`guia.py`, `esquemas.py`, `contenido.py`;
   `corridas.py` lee lo medido de la copia aislada).

**IMPORTANTE:**
- **Lo medido es de la galería:** BTC 4h, fase 1, a mercado, stop de 1.5 ATR y 3R, de 14 a 44 trades. Ninguna regla se
  distingue del azar con margen; la guía lo dice.
- **Los esquemas son dibujos** para entender la regla, no datos reales; los casos reales van debajo.
- **En main desde el 01/12** (PR #97).

---

### App 1 + Altagracia Trading Suite - 1 Diciembre 2026: Motor 15, el Barrido Real de 4 Celdas

**Pedido:** el usuario revisó por tercera vez la galería 4 (order flow), con el motor 9: Sí 116, No 3 y No sé 1 de 120.
El único No nuevo fue el barrido real 587: «deberían ser al menos 5 celdas seguidas, en este caso son sólo 2», sin
galería nueva. Con 5 celdas salía también la 315, que marcó Sí, y eligió «4 celdas».

**Cambios:**
1. **El barrido real** (`of_elements.py`): la mayor orden de la vela que cruza 4 celdas seguidas del step de análisis o
   más (antes bastaban 3 precios). El umbral, la dominancia del motor 9 y la orden grande no cambian.
2. **Motor 15** en el probador: quedan fuera solo las corridas con el barrido real, y el caché de la fase se arma otra vez.
3. **En el modal de Elementos OF:** «Barrido real (4 celdas o más)».
4. **Pruebas:** `test_motor15.py` (4) y las del motor 9 y 10, al día.

**IMPORTANTE:**
- **En main desde el 01/12** (PR #96, con los motores 12 a 14). Hay que reiniciar el backend de App 1 (9000) y
  recargar su página; la suite se reinicia sola.
- **Medido en BTC 15m, fase 1:** 3,782 → 3,344 señales. La 138, la 315 y la 953 siguen; la 587 sale.
- **Las demás marcas** (Thin Print 3823, orden grande 1705, Zero Print 2513 y las notas) tenían el texto de la revisión
  anterior, palabra por palabra. La imagen del Thin Print 3823 ya enmarca sus tres celdas, de venta sin compra.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 15", y
`pruebas_backtesting/revision_visual/G4_RESPUESTAS.md`, sección 7

---

### App 1 + Altagracia Trading Suite - 30 Noviembre 2026: Motor 14, la Cuarta Revisión de la Galería de Williams y SMC

**Pedido:** el usuario revisó la galería de los cambios del motor 13: Sí 19 y No 1 de 20
(`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, secciones 15 a 18). Decidió:
- «Propuesta 19, sí, que sea un swing»;
- «probemos con lo que dices de que los labios queden por fuera», en el sabio breakout;
- sobre su No, el 22: «si ha bajado/subido poco tiempo, posiblemente va a seguir en su dirección», y pidió medir cuántas
  velas lleva la tendencia para usarlo como filtro.

Como con los motores 12 y 13, otra galería solo con los cambios.

**Cambios:**
1. **La barra divergente** (`williams.py` y `williams.js`, con paridad):
   - es un swing: un fractal de su lado (dos velas a cada lado; un mínimo en un largo). Se sabe cuando se confirma, 2 velas
     después, y esa vela es la señal. El 2.º y el 3.º la cuentan desde ahí;
   - viene de una tendencia de 20 velas o más: las velas desde el máximo (en un largo) de las 100 anteriores. Se elige de
     0 a 100.
2. **El sabio breakout:** la opción, apagada de fábrica, de los labios por fuera de los dientes y de la mandíbula, a favor
   de la ruptura.
3. **En el probador y en el modal del indicador Tres sabios:** el motor 14 y los controles nuevos. La orden de la barra
   divergente espera desde la vela que la confirma.
4. **Galería de los cambios:** `GALERIA_3d_cambios_motor14.html`, con 16 casos:
   - 4 barras divergentes, con la de la derecha del 66, que el usuario vio mejor;
   - 4 del AO tres barras que no vio (no hay señales nuevas);
   - en la ruptura de fractal, la señal nueva y 3 que no vio;
   - 4 breakouts con la opción.

   Las páginas 3, 3b y 3c quedan como estaban, con sus marcas.
5. **Pruebas:** `test_motor14.py` (9) y las que ya había, al día.

**IMPORTANTE:**
- **En main desde el 01/12** (PR #96, con los motores 12, 13 y 15). Hay que reiniciar el backend de App 1 (9000) y
  recargar su página; la suite se reinicia sola.
- **Corridas que quedan fuera:** las de la barra divergente, y las del 2.º o el 3.º que piden el 1.º. El breakout no
  cambia de fábrica.
- **Medido en BTC 4h, fase 1:**
  - barra divergente 88 → 45 (solo con el swing, 50);
  - AO tres barras 64 → 56;
  - ruptura de fractal 55 → 56 (1 nueva);
  - sabio breakout con la opción, 18 de 38.
- **Los casos del usuario que salen:** el No 22 y el AO 34, cuyo 1.er sabio marcó mal; los Sí 24 y 81, que no son un
  swing; el 66, al que reemplaza la barra de su derecha; y el AO 26 de la segunda revisión. En el breakout con la opción
  salen el 27 y el 33.
- **La tendencia, sin margen grande:** con 15 velas solo sale el 22. Con 20 salen también los 1.er sabios del AO 34 (No)
  y del AO 26 (Sí), que empatan en 17 velas. El usuario confirmó las 20 velas («sí, 20 velas»).
- **Los labios por fuera, por poco:** en tres de los cuatro casos de la galería quedan a menos de 0.1 ATR de la línea más
  cercana.
- **La galería de los cambios, revisada el mismo día:** Sí 16 de 16. La galería 3 queda sin pendientes: lo último de cada
  elemento quedó en Sí (`G3_RESPUESTAS.md`, sección 19).
- **Pruebas:**
  - todas las del backend: 1,096 pasan y fallan las 13 de siempre;
  - en la página, 47 de 48 (falla `liquidations.test.mjs`, como desde el 13/11);
  - en la suite, `wise_smc_checks.py` 40 de 40, `run_checks.py` 48 de 48 y `rule_checks.py` 53 de 53.
- **La suite** detecta los sabios con las reglas de App 1: anota la barra divergente al confirmarse su swing.
- **Falta:** la guía de Williams y SMC (`GUIA_ELEMENTOS_WILLIAMS_SMC.pdf`) describe los elementos de antes del motor 10.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 14", y
`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, secciones 15 a 19

---

### App 1 + Altagracia Trading Suite - 30 Noviembre 2026: Motor 13, la Tercera Revisión de la Galería de Williams y SMC

**Pedido:** el usuario revisó la galería de los cambios del motor 12: Sí 13 y No 7 de 20. Cada No se revisó con sus velas
(`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, secciones 11 y 12). Salieron cuatro propuestas medidas, y dijo
«sí, aplícalas». Como con el motor 12, otra galería solo con los cambios.

**Cambios:**
1. **Los sabios** (`williams.py` y `williams.js`, con paridad):
   - la barra divergente a 1.3 ATR o más de las líneas (antes 1) y con la boca del Alligator abierta hacia la tendencia:
     los labios más allá de la mandíbula. El usuario la pidió «bien abierta»;
   - el 2.º con el AO del otro lado del cero: bajo el cero en un largo, sobre él en un corto («si es para un long, el AO
     sea negativo»). Vale también en la cadena del 3.º;
   - el sabio breakout, además, con las líneas casi horizontales: en las 12 velas de antes caben en una franja de 1 ATR.
     Las dos cifras se eligen.
2. **El order block** (`smc.py`): la opción, apagada de fábrica, de esperar a que el precio llegue a la mitad de la zona
   antes del rebote. Al encenderla, la ventana sube a 10 velas.
3. **En el probador y en el modal del indicador Tres sabios:** el motor 13 y los controles nuevos.
4. **Galería de los cambios:** `GALERIA_3c_cambios_motor13.html`, con 20 casos:
   - 4 barras divergentes y 4 breakouts que quedan y el usuario no vio;
   - 4 del AO tres barras que no vio (no hay señales nuevas);
   - en la ruptura de fractal, las 2 señales nuevas y 2 que no vio;
   - 4 order blocks con la opción, con el 7 y el 17 del usuario.

   Las páginas 3 y 3b quedan como estaban, con sus marcas.
5. **Pruebas:** `test_motor13.py` (11) y las que ya había, al día.

**IMPORTANTE:**
- **En main desde el 01/12** (PR #96, con los motores 12, 14 y 15). Hay que reiniciar el backend de App 1 (9000) y
  recargar su página; la suite se reinicia sola.
- **Corridas que quedan fuera:** las de la barra divergente, el 2.º, el 3.º que pide el 1.º y el 2.º, y el sabio breakout.
  El order block no cambia de fábrica.
- **«Bien abiertos» no es el Alligator despierto de la app:** pedir las tres líneas en orden sacaba 7 de los 10 Sí del
  usuario. Lo que separaba sus casos era la distancia y la boca cruzada.
- **Medido en BTC 4h, fase 1:**
  - barra divergente 143 → 88;
  - AO tres barras 120 → 64;
  - ruptura de fractal 75 → 55 (2 nuevas);
  - sabio breakout 62 → 38;
  - order block con la opción, 14 señales (33 sin ella).
- **Las cifras, sin margen grande:** con 1.5 ATR saldría un Sí del usuario (1.46), y la boca del 194, que marcó Sí dos
  veces, es de 0.10 ATR. La galería trae barras con la boca apenas abierta, como la de 0.07 ATR.
- **El order block con la opción** pierde más en la fase 1 (−0.75 R por trade contra −0.52). Para seguir la tendencia que
  crea el order block, la regla ya tiene «al crearse» (+0.08 R).
- **El filtro del AO del lado del cero a favor** es lo contrario del 2.º nuevo: juntos no dejan trades del AO tres barras.
- **Pruebas:**
  - todas las del backend: 1,087 pasan y fallan las 13 de siempre;
  - en la página, 47 de 48 (falla `liquidations.test.mjs`, como desde el 13/11);
  - en la suite, `wise_smc_checks.py` 40 de 40, `run_checks.py` 48 de 48 y `rule_checks.py` 53 de 53.
- **La suite** detecta los sabios con las reglas de App 1: su barra divergente, su 2.º y su 3.º cambian con ellas.
- **Falta:**
  - que el usuario mire la galería de los cambios;
  - la guía de Williams y SMC (`GUIA_ELEMENTOS_WILLIAMS_SMC.pdf`) describe los elementos de antes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 13", y
`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, secciones 11 a 14

---

### App 1 + Altagracia Trading Suite - 29 Noviembre 2026: Motor 12, la Segunda Revisión de la Galería de Williams y SMC

**Pedido:** el usuario volvió a revisar la galería 3 con el motor 10: Sí 20 y No 8 de 28. Cada No se revisó con sus
velas (`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, sección 8). Aprobó las propuestas («sí, aplícalas») con
tres precisiones:
- del 1.er sabio: «es mejor medirlo por distancia, más que por ángulo»;
- del sabio breakout que había pedido, que el Alligator esté entrecruzado «durante varias velas, no sólo la última», con
  las velas configurables;
- «dame otra galería sólo con los cambios».

**Cambios:**
1. **Los tres sabios** (`williams.py` y `williams.js`, con paridad):
   - la barra divergente con la cauchera: a 1 ATR o más de la línea más cercana del Alligator y con la mecha del giro de
     0.33 del rango. El ángulo de 20° sigue: sin él volvía el 246 de la primera revisión;
   - el 2.º y el 3.º piden este 1.er sabio;
   - **sabio breakout (WB), nuevo:** con el Alligator dormido en las 5 velas anteriores (se eligen de 1 a 50), una vela
     cierra más allá del último fractal de su lado con 2 veces o más la mediana del volumen de las 20 anteriores (0 no
     lo pide).
2. **El order block** (`smc.py`): un toque de impulso contra la zona (cuerpo de 1.5 ATR o más) no es el rebote; se
   espera desde la vela siguiente.
3. **En el probador:**
   - el motor 12 y los controles en la regla;
   - en el trade elegido de un breakout, los sabios con la «B», el Alligator y los fractales;
   - en el indicador Tres sabios, la «B» (apagada de fábrica) y sus ajustes;
   - el breakout va también en la cocina, el barrido y la búsqueda.
4. **Galería de los cambios:** `GALERIA_3b_cambios_motor12.html`, con 20 casos:
   - 4 barras divergentes que quedan;
   - 4 señales nuevas del 2.º y 4 del 3.º;
   - los 4 order blocks que se movieron, con el 4 y el 7 del usuario;
   - 4 breakouts, con el 50 del usuario.

   La página 3 queda como estaba, con sus marcas.
5. **Pruebas:** `test_motor12.py` (10) y las que ya había, al día.

**IMPORTANTE:**
- **En main desde el 01/12** (PR #96, con los motores 13 a 15). Hay que reiniciar el backend de App 1 (9000) y recargar
  su página; la suite se reinicia sola.
- **Corridas que quedan fuera:** las de la barra divergente, las del 2.º o el 3.º que piden el 1.º y las del order block
  en el rebote.
- **Medido en BTC 4h, fase 1:**
  - barra divergente 309 → 143;
  - AO tres barras 169 → 120 (29 nuevas);
  - ruptura de fractal 95 → 75 (24 nuevas);
  - order block 33 → 33 (9 en una vela posterior);
  - sabio breakout 62.
- **El sabio breakout con más velas:** 8 velas dan 34 señales y 10, 28. Es «dormido» y no «cruzado»: en el caso 50 las
  líneas se cruzaban solo en las 2 velas de antes, pero el Alligator dormía desde hacía 12.
- **Salen el 16 y el 23 de la ruptura de fractal,** que el usuario marcó Sí: su 1.er sabio estaba pegado al Alligator.
- **Pruebas:**
  - todas las del backend: 1,076 pasan y fallan las 13 de siempre;
  - en la página, 47 de 48 (falla `liquidations.test.mjs`, como desde el 13/11);
  - en la suite, `wise_smc_checks.py` 40 de 40, `run_checks.py` 48 de 48 y `rule_checks.py` 53 de 53.
- **La suite** detecta los sabios y SMC con las reglas de App 1: su barra divergente y su order block cambian con ellas.
  El sabio breakout no lo detecta: tiene su propia lista.
- **Falta:**
  - que el usuario mire la galería de los cambios;
  - la guía de Williams y SMC (`GUIA_ELEMENTOS_WILLIAMS_SMC.pdf`) describe los elementos de antes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 12", y
`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, secciones 8 a 10

---

### Altagracia Trading Suite - 29 Noviembre 2026: La Actividad del Bot hasta Todo el Historial y el Clic del Mapa

**Pedido:** tras probar el mapa, el usuario pidió dos cosas. En el Bot, la «Actividad» llegaba a lo sumo a 7 días, «muy poco»: varias opciones hasta 6 meses y otra con todo el historial. En la Watchlist, que un clic en una moneda del mapa abra su gráfico en una pestaña aparte.

**Cambios** (la página y el servidor de la suite; el bot no cambia):
1. **Bot › Actividad:** de 4 horas a 6 meses (4 h, 24 h, 7 días, 15 días, 1 mes, 3 meses y 6 meses) y «Todo el historial», recordado por pestaña.
   - Las órdenes salen de todo el historial del bot (ruta nueva `/api/bot/orders/history?days=`), no de las últimas 50.
   - Las alertas ya no se cortan en 7 días.
   - La lista se muestra de a 300 («Mostrar 300 más»), y una ventana larga se vuelve a leer cada 2 minutos.
2. **Watchlist, el mapa:** un clic abre la moneda en el gráfico de otra pestaña, siempre la misma, y el panel la muestra. Esa pestaña se llama ahora «Pestaña N · Watchlist».
3. **Pruebas:** `bot_checks.py` suma 7 (66), `run_checks.py` 1 (49) y `botcabin.test.mjs` 1 (10). Pasan las 16 de la página y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- **Visto en pantalla** en la copia aislada, con una copia del historial real del bot servida por el bot falso: «Todo el historial» son 7,421 sucesos (desde noviembre de 2025) y carga en menos de un segundo. El clic del mapa pidió la pestaña 2 con la moneda, y esa pestaña se abrió bien con su dirección.
- **Hallado al probar y corregido:** la pestaña «Actividad» salía en blanco (un nombre viejo en la lista de ventanas).
- **Sin ver en pantalla:** las ventanas de Electron (el panel de pruebas no abre ventanas) y el bot real.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Actividad del Bot hasta todo el historial, y el clic del mapa (29/11)"

---

### App 1 + Altagracia Trading Suite - 29 Noviembre 2026: La Cocina en el Backtesting Global (etapa 1)

**Pedido:** el usuario prefirió armar las estrategias del backtesting global con la cocina de la simulación manual, no con el formulario de la regla. Aprobó en general un concepto con la cocina en las dos ventanas de App 1 y pidió su etapa 1. Decidió además dos cosas que el encargo le dejaba: el CVD y el OI acumulado de la cocina «sin ventana, en todos», y que una versión guardada sin ajustes se pruebe con los del gráfico, en una versión nueva.

**Cambios:**
1. **Pestaña «Armar»** del backtesting global, la primera: la cocina sobre la fase 1 entera de la moneda.
   - Cuenta sin gastar nada (no es una variante), con el embudo y ayudas en palabras: el stop en % del precio, la comisión en R, el acierto mínimo y «muy raro» con menos de 30;
   - mientras se arma no hay R ni acierto, y las fases 2 y 3 no se ven;
   - la pestaña «Regla» pasa a llamarse «Avanzado».
2. **«Probar»** (`kitchen_tester.py`): guarda la versión y la corre como una regla del probador, en una moneda o en todas.
   - Con sus fases y candados, los tres controles (la pared es el azar de toda la fase, y el azar entra solo donde dejan el contexto y la zona), el registro de variantes, «Resumen», «Todas», el tablero y el trade elegido con las filas de la estrategia;
   - lo que no se puede probar lo dice: las zonas fijas, el order flow sin almacén de trades y el interés abierto donde no hay.
3. **Las series del gráfico en el servidor:** `kitchen_page.py` y `swing_rules.py` pasan de la suite a App 1, que arma con ellos la fase entera (VWAP, interés abierto, CVD, delta y Swing). Cada versión guarda los ajustes de los indicadores que lee.
4. **Las dos ventanas** comparten la estrategia abierta y se la pasan: «Probar en el backtesting global ↗» y «Verla en la simulación manual ↗». Lo cocinado en la simulación con fechas de las fases 2 y 3 queda anotado, y el global lo avisa.
5. **Pruebas:** `test_kitchen_tester.py` (18) y `kitchensync.test.mjs` (11). Todas las del backend de App 1: pasan 1,129 y fallan las 13 de siempre; en la página, solo `liquidations.test.mjs`, como desde el 13/11. En la suite pasan las de la cocina, el Swing y `run_checks.py`, y su página se arma.

**IMPORTANTE:**
- Hay que reiniciar el backend de App 1 (9000) y recargar su página; la suite se reinicia sola al abrirla.
- **Paridad con el Impulso:** el Impulso de la cocina da los mismos 804 trades que la regla del Impulso (fase 1, 4h, las 7 de siempre). Para eso `SIGNAL_GAP` del motor de la cocina pasó de 3 a 0 (con 3 daba 801). **Cambia también la simulación manual y la suite:** dos señales del mismo lado ya pueden salir en velas seguidas.
- **El CVD y el OI acumulado, sin ventana:** el CVD es la suma del delta de las últimas N velas (N, su reinicio, 100 de fábrica) y el OI acumulado, el cambio en las últimas 1,000 velas. Antes dependían de dónde empezaba la ventana de 1,000 velas. Vale en la página, el global y la suite.
- **Costo** (BTC, fase 1): en 4h, contar tarda 0.3 s y después 0.1 s por cambio, y «Probar», 0.8 s. En 15m, contar tarda 5.4 s y después 0.8 s, «Probar» 6 s, y la primera vela elegida 65 s (una vez por moneda y marco mientras el backend siga abierto; las siguientes, menos de 1 s). Al medirlo se corrigió lo que en 15m tardaba 12 s por cambio y 104 s por vela.
- **Visto en pantalla** en una copia aislada (BTC 4h, a 1366×768): armar, contar, la ventana de una vela, «Probar» en la fase 1 (216 trades, lo mismo que la regla del probador), «Probar en todas», el tablero, el trade elegido, «Abrir en «Armar»» y las dos ventanas en las dos direcciones, también con una versión guardada en la simulación en marzo de 2024.
- **Sin ver en pantalla:** la confirmación de las fases 2 y 3, una estrategia que lee una serie del gráfico en el global, una moneda sin almacén, los estilos oscuros y la suite con este código.
- Llega a la app del usuario al unir esta rama a main.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "En el backtesting global (etapa 1, 29/11)", y `docs/PLAN_CENTRAL_ESTRATEGIAS.md`, «La cocina en el backtesting global»

---

### Altagracia Trading Suite - 29 Noviembre 2026: La Watchlist y los Semáforos como Mapa de Calor

**Pedido:** para la Watchlist, el menú del Bot, un panel lateral más amable y prototipos para que sea «más armoniosa y bonita». El usuario eligió un híbrido de las tarjetas y el mapa de calor (cada cuadro con su línea), el panel con Mercado, Scanner y Detectores, y el detalle de la moneda elegida. Propuso un mapa igual para los Semáforos, que muestre qué tan lista está cada estrategia (anticipar el movimiento, no verlo después). Aprobó los dos con un cambio: «tonos de verdes, amarillos y blancos... un semáforo real donde el rojo lo reemplaza el blanco». Pidió construirlos por fases.

**Cambios** (solo la página de la suite, y tres datos más en el estado en vivo):
1. **Watchlist:**
   - la barra común del Bot, con «Mapa» (de fábrica) y «Gráficos» (la cuadrícula de siempre), «Monedas ▾» y «+ Moneda»;
   - el mapa: un cuadro por moneda con el color del cambio de 24 h (los colores del estilo) y su línea de 24 h, con escala propia o común;
   - el panel lateral: la moneda elegida y tres pestañas, Mercado, Scanner (rehecho) y Detectores (Swing, sabios y SMC, DX y reglas en vivo).
2. **Semáforos, vista «Mapa»** (de fábrica; «Lista por etapa» es la de antes):
   - un cuadro por moneda (o por estrategia y moneda), lo más listo primero;
   - **verde:** con señal, a punto o con una señal en sus últimas 10 velas (lo decidió el usuario), en ese orden; **amarillo:** con su contexto, cerca de la zona, en ella o con pasos del gatillo; **blanco:** quieta;
   - en cada cuadro, la línea de 24 h con la franja de su zona, el triángulo de la señal y una luz por capa;
   - al lado, el detalle del elegido: cada capa, «Si se da» (la orden que saldría con una señal ahora, con la cuenta de la cocina y su ticket), el ticket, «Ver su gráfico ↗» y las demás estrategias de esa moneda.
   - «Lista por etapa» toma los mismos colores en su mapa de proximidad y sus grupos.
3. **Servidor:** `/api/watch/map` (precio, cambio y línea de 24 h de cada moneda). El estado de la central trae los precios de la zona más cercana, la vela de ahora y el swing anterior (`kitchen.py` de App 1, sin cambiar lo que evalúa).
4. **Pruebas:** `watch_map_checks.py` (28), `watchmap.test.mjs` (13), `semmap.test.mjs` (15) y dos más en `test_kitchen.py` (67). Las 16 de la página pasan y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. App 1 no cambia a la vista.
- **Sin cambios** en el gráfico, el panel de trading, la pestaña «Cocina», el bot, las rutas de órdenes ni los frenos de la semiautomática.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, bot falso, velas reales de Bybit), a 1366×768, en Nítido y Oscuro. En los Semáforos, las estrategias de la copia solo daban «quieta» y «con su contexto»: cada estado se vio con filas simuladas en la página.
- **Sin ver en pantalla:** Electron, los estilos Personalizado y Muhammad, una señal real llegando mientras se mira, y nada contra el bot real ni Bybit.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Watchlist y Semáforos como mapa (29/11)"

---

### Altagracia Trading Suite - 29 Noviembre 2026: Bot, Journal y Semáforos Rediseñados

**Pedido:** el usuario encontró el bot, el journal y los semáforos de la suite «rudimentarios y poco intuitivos», con una
experiencia «tediosa y confusa». Pidió un concepto profesional con imágenes, inspirado solo en el formato visual de
TradeZella, TraderMake.money, TraderSync, Tradervue y Trademetria. Tras ver el concepto (un lienzo con 8 pantallas), pidió
construirlo por fases, cada una probada, y verlo al final listo para commit y PR.

**Cambios** (solo la página de la suite):
1. **Barra común** en Bot, Journal y Semáforos: los módulos, la cuenta activa (DEMO o REAL), el P&L abierto y el de hoy,
   la salud del bot, de Bybit y de los datos, y pausar o reanudar. Confirmaciones propias que dicen la cuenta, antes →
   después y lo que va a pasar. Los colores salen del estilo elegido de App 1 (también Oscuro).
2. **Bot** en tres pestañas:
   - Cabina: las posiciones con una barra del stop al objetivo y sus acciones, «SIN STOP» arriba, las pendientes, el
     riesgo del día y la actividad;
   - Actividad: órdenes, cierres, alertas y avisos en palabras;
   - Configuración: por secciones, con un editor de cada moneda.
3. **Journal, ahora un módulo propio:** Resumen (cifras, curva, calendario, por origen y moneda, distribución de R),
   Trades (lista por día y una hoja con imágenes, regla, medidas y notas), Días e Informes (con el dashboard de App 1).
4. **Semáforos:**
   - tablero en vivo: el vigilante, las señales de hoy con lo que se hizo, la semiautomática y un mapa de proximidad
     (cada estrategia en cada moneda, con su etapa);
   - la lista por etapa con una luz por capa y «cómo va» en palabras;
   - las estrategias como tarjetas, con un panel para armar, cambiar lo armado o desarmar, y un ticket opcional;
   - las señales de 8 días con filtros.
5. **Pruebas:** `ux.test.mjs` (10), `botcabin.test.mjs` (9), `journalview.test.mjs` (7) y `centralboard.test.mjs` (13).
   Las 14 de la página pasan (128) y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. **No cambió el servidor ni el bot:** las rutas, las
  palabras de confirmación y los frenos de la semiautomática son los de siempre.
- El gráfico, el panel de trading, la pestaña «Cocina», la Watchlist, el Mapa, Monedas y Seguimiento no cambian. Lo único
  del gráfico: «Nueva en la Cocina» de los Semáforos abre su pestaña «Cocina».
- **Armar desde los Semáforos** usa los ajustes de fábrica del gráfico (o los que ya tenía), como antes; para los del
  gráfico se arma desde la pestaña «Cocina», y el panel lo dice.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, bot falso, velas reales de Bybit), a 1366×768,
  en Nítido y Oscuro: cada fase con sus acciones contra el bot falso; en los Semáforos, dos estrategias de la carpeta
  armadas desde la pantalla nueva, el tablero con sus filas reales, un ticket, el cambio de marco y los filtros.
- **Sin ver en pantalla:** Electron, los estilos Personalizado y Muhammad, una señal real llegando mientras se mira, la
  semiautomática enviando una orden, y nada contra el bot real ni Bybit.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Bot, Journal y Semáforos (29/11)"

---

### App 1 - 29 Noviembre 2026: Una Sola Pared, el Azar, en el Tablero y en la Búsqueda Genética

**Pedido:** tras la prueba de la misma vela (entrada de abajo), el usuario pidió que el azar del trimestre y lado y el tramo dejaran de ser una pared: «sí, hazlo pero cambia también la búsqueda genética. es una buena decisión que da aire a las búsquedas».

**Cambios** (`rule_tester.py`, `strategy_board.py`, `rule_search.py`, `StrategiesTab.jsx`, `RuleSearchTab.jsx`, `RuleTesterApp.jsx`):
1. **Pasa** con R por trade positivo, 30 trades o más y ventaja con margen sobre el azar general.
2. **El margen** agrupa los trades por la semana y por el mes de su salida, y usa el más ancho (`period_se`). Vale en el tablero, en «Resumen», en «Todas» y en la búsqueda. Una corrida guardada antes se muestra con este margen (`public_run`).
3. **El azar del trimestre y lado y el tramo, como información:** en el tablero, «· trim» y «· tend» cuando una fase que pasa además les gana. Si no les gana a ninguno de los dos, la lectura dice «gana lo que da el mercado».
4. **La búsqueda genética nueva** (`controls: "azar"`) elige y juzga sus candidatas contra el azar; los otros dos controles se muestran. Con «constancia», cada trimestre se mide contra el azar de la moneda. Las búsquedas de antes siguen con su criterio al retomarlas.
5. **El resumen de cada corrida** del tablero pasa a `run_stats_v5.json`, con los meses. La primera vez se arma otra vez en segundo plano.
6. **Pruebas:** `test_strategy_board.py` (7), `test_controles_b07_b08.py` (6), `test_rule_search.py` (11) y `test_search_funnel.py` (una nueva). Todas las del backend de App 1: pasan 1,073 y fallan las 13 de siempre (11 de `tests/audit/test_oraculo_a_casos.py` y las 2 de siempre).

**IMPORTANTE:**
- Basta recargar la página de App 1: el backend se recarga solo.
- **Con la pared nueva,** el Impulso es la única de las siete del consolidado que pasa todas sus comprobaciones: las fases 1 y 2 de los dos grupos. Las demás caen en la fase 1 de las nuevas, y las que ya habían mirado la fase 3 siguen cayendo ahí. Medido solo en fases ya vistas; la tabla está en `docs/PLAN_CONTROL_MISMA_VELA.md`.
- **La fase 3 del Impulso** (nunca mirada) se corrió después, una sola vez, con este criterio fijado antes: **no pasa.** Gana +0.06 y +0.09 R por trade, pero su ventaja sobre el azar (+0.04 y +0.12) no tiene margen en ninguno de los dos grupos. La ponen los cortos. Cae en la fase 3 como lo demás de seguir el movimiento de 4 horas. Su registro en vivo en la suite sigue.
- **El margen por mes** fue más ancho que el de la semana en 6 de 34 celdas, todas con pocos trades, y no cambió ningún veredicto. Lo que cambió es que el trimestre y el tramo dejaron de frenar.
- **Visto en pantalla** en una página de prueba con datos inventados pasados por `strategy_board`. Sin ver dentro del backtesting global, y sin correr una búsqueda nueva.
- Reemplaza los dos niveles de esa misma mañana (dos entradas más abajo).

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Tablero de estrategias (19/11)", "Una sola pared: el azar (29/11)", y "BÚSQUEDA GENÉTICA DE REGLAS (18/11/2026)", "El azar como pared (29/11)"

---

### Control de la Misma Vela - 29 Noviembre 2026: el Lado Contrario y el Lado al Azar, en la Fase 1 (sin Código en las Apps)

**Pedido:** dos ideas del usuario. Cuando la estrategia entra, abrir también el lado contrario; y abrir en su momento con el lado al azar. Aprobó probarlas («Sí, hazlo así»). Después planteó dos cosas:
- **una duda:** el azar de su trimestre y lado podría descartar estrategias buenas, porque con tendencia cualquier trade del lado del mercado gana;
- **una propuesta:** probar solo contra ese azar.

**Cambios:** ninguno en el código de las apps.
1. **Plan,** con las hipótesis y el criterio fijados antes de correr: `docs/PLAN_CONTROL_MISMA_VELA.md`.
2. **La prueba:** fase 1 de las siete estrategias del consolidado, en los dos grupos de monedas, con el motor de hoy.
   - Para cada trade, en la misma vela y con el mismo stop y la misma salida: el gemelo (su lado) y el espejo (el contrario).
   - Además, velas al azar con los dos lados.
   - El lado al azar no se sortea: sale exacto, como el promedio del gemelo y el espejo.
   - Script y datos en `OrderFlowData/research/misma_vela/2026-11-29/`.

**IMPORTANTE:**
- **Ninguna gana operada al revés:** los espejos pierden, varios con margen.
- **B5 acierta el lado** en los dos grupos (+0.18 y +0.09 R por trade).
- **El Impulso tiene buenas velas:** sirven para su objetivo de 3R, vaya el precio hacia donde vaya (+0.09 y +0.06).
- **El lado de las siete es el del tramo:** van contra el tramo en el 1 % al 11 % de sus velas. Su dirección es positiva en las 14 celdas (con margen en 7) y se repite en los trimestres.
- **La comisión casi no pesa:** de 0.001 a 0.006 R de diferencia con velas al azar.
- **Sobre la propuesta del usuario:** para el Impulso y la ruptura con volumen el control exigente es el azar de su trimestre y lado, no el general. Probar solo contra ese azar no los ayudaría.
- **Sobre la duda:** el mérito que quita ese control es seguir la tendencia. El margen del azar general no se ensancha al agruparlo por mes (Impulso en las nuevas: borde bajo de +0.043 por semana, +0.078 por mes).
- **Lo que se propuso** (pasar contra el azar general, con el margen más ancho entre semana y mes, y el trimestre y el tramo como información) **se hizo después, el mismo día** (entrada de arriba).

**Ver:** `docs/PLAN_CONTROL_MISMA_VELA.md`

---

### App 1 - 29 Noviembre 2026: El Tablero de Estrategias Separa «Gana» de «Gana más que la Tendencia»

**Reemplazado el mismo día** por una sola pared, el azar general (dos entradas más arriba). Lo que sigue es lo que se hizo primero.

**Pedido:** el usuario dudó del control «seguir el tramo al azar»: seguir la tendencia es deseable, y el tablero marcaba igual una regla que gana como seguidora de tendencia y una que pierde. Aceptó separar el veredicto («sí, sepáralo»).

**Cambios** (`strategy_board.py`, `StrategiesTab.jsx`):
1. **Tres marcas por celda:**
   - ✓ **gana más que la tendencia:** lo que antes era «pasa»;
   - ≈ **gana:** R por trade positivo, 30 trades o más, y ventaja con margen sobre el azar y sobre el azar de su trimestre y lado, pero no sobre seguir el tramo;
   - ✗ **no gana**, con lo primero que le falta.
2. **Veredicto y orden:** una regla cae solo si en una comprobación no gana. «Las más sólidas» pone primero las que ganan más que la tendencia en más comprobaciones.
3. **El informe** («Resumen» y «Todas») explica los dos niveles.
4. **Corregido de paso:** en «Las más sólidas», los trimestres a favor salían de otra estrategia.
5. **Pruebas:** `test_strategy_board.py` suma 3 (7), y pasa `test_controles_b07_b08.py`.

**IMPORTANTE:**
- Basta recargar la página de App 1: el backend se recarga solo.
- **Ahora el tablero pide 30 trades** para ganar; antes no lo pedía.
- **Ningún veredicto cambia** en las 40 celdas del consolidado (motores 6 y 7: B5, Impulso, FVG nuevo, B1, ruptura con volumen y cajas). Donde falla el tramo, también falla el azar de su trimestre y lado: ese es el control que frena, no el del tramo.
- **Visto en pantalla** en una página de prueba, con datos inventados que pasan por `strategy_board`: las tres marcas, sus colores, el motivo al pasar el mouse, la lectura y el orden. Sin ver dentro del backtesting global.
- **El control de la misma vela,** a partir de dos ideas del usuario, se probó después el mismo día (entrada de arriba).

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Tablero de estrategias (19/11)", "Una sola pared: el azar (29/11)"

---

### Libros de Grimes, Little y Teo - 29 Noviembre 2026: Lectura, Análisis y Seis Pruebas en la Fase 1 (sin Código en las Apps)

**Pedido:** tras cerrar las ondas de Elliott, leer y analizar los otros tres libros de `Backtester/libros trading`. Después: «probemos las 6 cosas que podríamos medir. En orden y vamos descartando».

**Cambios:** ninguno en el código de las apps.
1. **Análisis:** `docs/PLAN_GRIMES_LITTLE_TEO.md`, con lo que trae cada libro, lo que la app ya probó, lo nuevo y medible en orden, las seis pruebas fijadas antes de correrlas y sus resultados.
2. **Lectura:** el libro de Teo es de imágenes y se leyó con el OCR de Windows. Notas por libro, textos y las pruebas (`libros_bt.py`) en `OrderFlowData/research/libros_tecnico/2026-11-29/`.
3. **Las seis pruebas, en la fase 1, con la simulación y los controles del probador y réplica en los dos grupos de monedas: ninguna pasa.**
   - Fuerza relativa entre monedas: +0.10 % por semana neto, sin margen, negativa en dos de tres tramos.
   - Tres cierres seguidos en el extremo: no anuncian un giro (−1.7 a +0.8 puntos).
   - Ruptura confirmada por volumen (Little): no le gana al azar; en 1h pierde menos que la sospechosa, pero pierde.
   - Vela ancha no superada en seis velas: +0.04 a +0.05 R en 4h, negativa en 1h.
   - Moneda tendencial o reversora: el impulso rinde más en las «reversoras» (al revés de lo esperado).
   - Filtros del impulso y el FVG: el obstáculo sale al revés; el «estirado» mejora en las cuatro celdas pero solo con margen en las monedas nuevas.

**IMPORTANTE:**
- **Ninguno trae estadísticas de sus setups.** Grimes es el único que mide, y lo que reporta que no funciona coincide con lo que la app ya halló: soportes y resistencias al azar se comportan igual que los «buenos», las medias no tienen ventaja, el volumen «ayuda tanto como estorba» y la mayoría de las rupturas fallan.
- **Casi todo ya está probado** (soportes, patrones de vela, falsos rompimientos, rupturas tras acumulación, retrocesos, filtros de media y de régimen).
- **Lo visto de paso no es una ventaja confirmada:** con unas 75 comparaciones en el día (Elliott y estos libros), algunas diferencias con margen salen por azar. Seguir alguna sería una hipótesis nueva, fijada antes. Las fases 2 y 3 no se tocaron.

**Ver:** `docs/PLAN_GRIMES_LITTLE_TEO.md`

---

### Ondas de Elliott - 29 Noviembre 2026: Lectura de los Cinco Libros, Fase 0 y Prueba Rápida en la Fase 1 (sin Código en las Apps)

**Pedido:** analizar los cinco libros de `Backtester/libros trading/elliot waves` y encontrar qué sirve para la app, atendiendo lo que el usuario considera clave: el conteo de ondas es subjetivo y los indicadores de Elliott que usó fueron erráticos. Después: probar esos primeros indicios como con Byko y Dale, antes de construir nada.

**Cambios:** ninguno en el código de las apps.
1. **Plan:** `docs/PLAN_ONDAS_ELLIOTT.md`, con lo que trae cada libro, por qué los conteos son erráticos, el principio para que no lo sean, las opciones, la prueba rápida y sus resultados.
2. **Lectura:** el libro de Neely es escaneado y se leyó con el OCR de Windows. Notas por libro, textos, la fase 0 y la prueba en `OrderFlowData/research/elliott/2026-11-29/`.
3. **Fase 0** (solo la identificación; fase 1 de las 7 monedas, 4h y 1h, pivotes de 2, 4 y 8 ATR sin repintar, reglas duras y estructura 5-3 por subtramos):
   - quedan de 3 a 5 conteos válidos por pivote, y todos coinciden en lo que viene en el 4 % al 15 % de los pivotes;
   - un conteo único (el que cumple más guías) cambia la etiqueta de un pivote en el 75 % al 78 % de los casos con el pivote siguiente, y en el 97 % al 99 % con tres más;
   - la regla de similitud y equilibrio de Neely casi no lo cambia.
4. **Prueba rápida en la fase 1** (`bt.py`, hipótesis y criterio fijados en el plan antes de correrla): onda 3, fin de C y fin de impulso (los dos con la confirmación en dos etapas de Neely), en 4h y 1h, con 4 y 2 ATR, en las 7 de siempre y las 43 nuevas, con la simulación, los costos y los controles del probador más un control propio (la misma geometría sin Elliott). Y la predicción unánime de los conteos.

**IMPORTANTE:**
- **Ninguna hipótesis pasa.** En las celdas con 30 trades o más, el R por trade queda entre −0.18 y +0.11, y ninguna celda le gana con margen al azar, al tramo ni al azar de su trimestre y lado. La onda 3 le gana a «cualquier mínimo más alto» en 2 de 8 celdas (solo en las nuevas), pero queda en cero: Elliott quita trades malos, no da ventaja.
- **La predicción unánime parecía predecir** («el tramo siguiente no pasará el extremo anterior»: 58-72 % contra 52-55 %), pero contra pivotes con el último tramo del mismo tamaño el exceso queda en cero o negativo: era el tamaño del tramo, no Elliott.
- **Cerrado:** el usuario decidió no avanzar más con las ondas de Elliott; no se construye el motor ni el indicador. Las fases 2 y 3 no se tocaron.
- **Dos de los cinco PDF no son lo que dicen:** el de Gorman y Kennedy es solo su apéndice A (18 páginas, sin los capítulos de cómo operar cada patrón) y «Secrets on Fibonacci Trading: Trading Plan» es una plantilla de diario en blanco. Ningún libro trae estadísticas.
- **Lo errático es de la teoría, no del indicador:** un conteo único cambia con casi cada pivote nuevo.

**Ver:** `docs/PLAN_ONDAS_ELLIOTT.md`

---

### App 1 - 29 Noviembre 2026: Motor 11, lo que Decidió el Usuario en la Galería del Perfil y las Liquidaciones

**Pedido:** el usuario revisó la galería 5 del protocolo de pruebas (perfil por sesión y liquidaciones): 11 Sí y 13 No de
24. Cada caso se revisó con sus velas (`pruebas_backtesting/revision_visual/G5_RESPUESTAS.md`), sin fallos del motor, con
seis propuestas medidas antes. Aceptó cinco tal cual. De la aceptación dijo «mejor a más tiempo, unas 8 horas», y del plazo
de la zona barrida, «ese valor depende del timeframe».

**Cambios:**
1. **El perfil por sesión** (`vp_sessions.py`):
   - el fallo fuera del valor es un segundo intento: el primero en las 24 velas anteriores, y el nuevo llega a la mitad de
     su extremo sin pasarlo. Su zona va hasta el extremo del primero, así el stop queda detrás de los dos;
   - la aceptación fuera del valor pide 8 horas de cierres fuera, con los de antes de la sesión, que quepan en 6 ATR. Con
     8 horas, los 3 ATR propuestos dejaban 9 señales: 6 ATR son esos 3 crecidos con la raíz del tiempo;
   - el extremo del valor tras tocar el borde pide un cierre dentro o a 0.5 ATR, sin un impulso de más de 2 ATR en 4 velas.
2. **Las liquidaciones** (`liq_sweeps.py`):
   - una zona barrida no vuelve a contar en 2,880 velas: va en velas, como pidió el usuario (30 días en 15m, 120 en 1h);
   - los dos barridos piden el rechazo: la vela del barrido cierra en su mitad a favor y una cierra de vuelta, esa o la
     siguiente. Es la variante de fábrica; las de antes quedan como opción y las reglas guardadas traen la suya.
3. **En el probador:** el motor 11, los controles nuevos en la regla y, en el trade elegido, cada zona desde que se ve, las
   ya barridas con su barrido anterior, «Abre la sesión», el primer intento del fallo y desde dónde cierra fuera la
   aceptación (O-47 y O-48).
4. **Galería 5:** los cinco, corridos y capturados otra vez, con lo que mide el motor 11 al pie de cada caso. El 270 del
   extremo y el 165 del swing conservan la marca del usuario; la señal nueva de sus demás casos entra como caso nuevo.
5. **Pruebas:** `test_motor11.py` (15) y las que ya había, al día.

**IMPORTANTE:**
- **En main desde el 29/11** (PR #90, con los motores 9 y 10). Hay que reiniciar el backend de App 1 (9000) y recargar
  su página.
- **Corridas que quedan fuera:** las que usan el fallo, la aceptación, el extremo del valor tras tocar el borde o el
  barrido de la zona. El regreso al valor y el barrido de un swing con su variante no cambiaron.
- **Medido en BTC 15m, fase 1:** fallo 5,555 → 501, aceptación 1,436 → 669, extremo 1,034 → 953, barrido de la zona
  3,711 → 180, barrido de un swing 3,138 → 1,076. El motor da lo medido, señal por señal, salvo 4 velas que barren dos
  swings y solo uno con rechazo.
- **El 1157 del fallo y el 821 del swing** tienen su señal nueva donde se midió (16:15 en los dos), pero no dan trade con
  la regla de la galería: el POC queda a menos de 0.3 R y la comisión se come el riesgo.
- **Pruebas:** todas las del backend, 1,066 pasan y fallan las 13 de siempre; en la página, 47 de 48 (falla
  `liquidations.test.mjs`, como desde el 13/11); en la suite, `run_checks.py` 48 de 48 y `rule_checks.py` 53 de 53.
- **La suite no cambia:** no usa el perfil por sesión ni los barridos.
- **Falta:**
  - que el usuario mire en la galería 5 los casos nuevos;
  - la guía de perfil y liquidaciones (`GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf`) describe los elementos de antes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 11", y
`pruebas_backtesting/revision_visual/G5_RESPUESTAS.md`, secciones 6 y 7

---

### App 1 + Altagracia Trading Suite - 29 Noviembre 2026: Motor 10, lo que Decidió el Usuario en la Galería de Williams y SMC

**Pedido:** el usuario revisó la galería 3 del protocolo de pruebas (Williams y SMC): 10 Sí, 17 No y 1 No sé de 28. Cada
caso se revisó con sus velas (`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`): sin fallos del motor, con diez
propuestas medidas antes. Respondió las dos preguntas abiertas:
- el 3.er sabio, «siempre luego de los sabios 1 y 2»;
- la estructura: «la opción de escoger una o las dos».

Y para el BOS: «me parece mejor hacerlo al retraerse luego del rompimiento». Las demás propuestas, como se recomendaron.

**Cambios:**
1. **Los tres sabios** (`williams.py` y `williams.js`, con paridad):
   - la barra divergente con angulación: 20° o más entre la recta del precio y la de los labios, desde que tocó el
     Alligator;
   - el 2.º solo tras un 1.er sabio que todavía vale;
   - la ruptura de fractal con el cierre más allá y solo tras el 1.º y el 2.º.
2. **SMC** (`smc.py`):
   - la ruptura de estructura en la retracción: se aleja, vuelve al nivel y hace un mínimo; la señal es la vela que no
     hace otro;
   - la estructura puede ser la mayor, la interna o las dos;
   - el order block en el rebote y el breaker en el regreso, con la ruptura con volumen como casilla;
   - el barrido de iguales recientes, en el giro.

   Lo de antes queda como opción.
3. **En el probador:** el motor 10 y los controles en la regla. En el indicador Tres sabios, sus ajustes. En el trade
   elegido, los sabios que la regla pide antes, con el Alligator y el AO (O-45).
4. **Galería 3:** los siete, corridos y capturados otra vez, con las imágenes arregladas (O-44, O-46) y lo que mide el
   motor 10 al pie de cada caso. La barra divergente 301 conserva la marca del usuario; la señal nueva de sus demás
   casos entra como caso nuevo.
5. **Pruebas:** `test_motor10.py` (12) y las que ya había, al día; la paridad, con y sin el motor 10.

**IMPORTANTE:**
- **En main desde el 29/11** (PR #90, con los motores 9 y 11). Hay que reiniciar el backend de App 1 (9000) y recargar
  su página; la suite se reinicia sola.
- **Corridas que quedan fuera:** solo las que usan uno de los siete elementos. Los filtros de Williams y de SMC no
  cambiaron.
- **Medido en BTC 4h, fase 1:** barra divergente 844 → 309, AO tres barras 955 → 169, ruptura de fractal 978 → 95,
  ruptura de estructura 57 → 34, order block 57 → 33, breaker 44 → 31, barrido de iguales 49 → 17.
- **El caso 42 de la ruptura** entra el 16/02/23 23:00, tras el mínimo de la retracción, en 23,640.1: «luego de la
  última vela roja de la derecha». El 52 sale: no tuvo retracción.
- **Pruebas:** todas las del backend, 1,051 pasan y fallan las 13 de siempre; en la página, 47 de 48 (falla
  `liquidations.test.mjs`, como desde el 13/11); en la suite, `wise_smc_checks.py` 40 de 40 y `run_checks.py` 48 de 48.
- **La suite** detecta los sabios y SMC con las reglas de App 1: su detección en vivo cambia con ellas.
- **Falta:**
  - que el usuario mire en la galería 3 los casos nuevos;
  - la galería 5, revisada en otra sesión, se decidió después, el mismo día: es el motor 11 (entrada de arriba);
  - la guía de Williams y SMC (`GUIA_ELEMENTOS_WILLIAMS_SMC.pdf`) describe los siete de antes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 10", y
`pruebas_backtesting/revision_visual/G3_RESPUESTAS.md`, secciones 6 y 7

---

### App 1 - 28 Noviembre 2026: «Comparar» las Cuentas y el Observador por Cuenta (etapa 4 de varias estrategias a la vez)

**Pedido:** la última etapa: comparar las estrategias armadas en una sola vista y separar el Observador por cuenta.

**Cambios** (`CompareAccounts.jsx`, `accounts.js`, `observer.py`, `patterns.py`):
1. **«Comparar las cuentas»** sobre el dashboard: las curvas de todas las cuentas en un gráfico y una tabla con trades, acierto, P&L, R por trade, caída mayor, peor racha y señales de cada estrategia (con cuántas no abrieron por tener ya una posición).
2. **El Observador anota la cuenta** de cada orden, y su informe tiene un selector de cuenta. «Qué te hace entrar» también se filtra.
3. **Pruebas:** `accounts.test.mjs` (9) y `test_observer.py` (una más). Pasan `runner`, `focus`, `observer`, `kitchen` y `levels`, `test_patterns.py` y `test_kitchen.py`, y la página compila.

**IMPORTANTE:**
- **Hay que reiniciar el backend de App 1 (9000)** para el filtro del Observador (el suyo se recarga solo al llegar el código), y recargar la página.
- **El R por trade incluye las comisiones:** con el stop mínimo de la cocina (0.25 ATR), una pérdida en el stop da cerca de −1.6 R, no −1 R.
- Las órdenes de estrategias registradas antes de este cambio quedan como «Manual» en el Observador.
- **Visto en pantalla** en una copia aislada (BTC 15m, 3000x): «Comparar» con tres cuentas, y el informe del Observador filtrado a una estrategia (4 órdenes y sus 4 entradas contra 40 momentos sin entrada).
- **Con esto quedan las cuatro etapas,** en main desde el 28/11 (avance directo, f73525c2). Lo que se dejó fuera: cambiar el foco con un clic en la tira o con teclas, y «Ver en su ventana» para una estrategia armada.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "«Comparar» y el Observador por cuenta (etapa 4, 28/11)"

---

### App 1 - 28 Noviembre 2026: El Foco del Gráfico y la Tira de Señales (etapa 3 de varias estrategias a la vez)

**Pedido:** que varias estrategias en el mismo gráfico no lo vuelvan ilegible. Concepto aceptado por el usuario: el gráfico muestra completa solo la estrategia en foco y, del resto, una tira de señales.

**Cambios** (`focus.js`):
1. **El foco:** la cuenta elegida en la barra de cuentas (ahora también en «Trading»), o la estrategia de la pestaña Cocina si está abierta. El gráfico muestra sus filas, sus trades (las cajas de las demás cuentas se ocultan, sin borrarse), sus resaltados y sus indicadores.
2. **La tira de señales** bajo las velas: una línea por estrategia armada, con su color: fuerte donde dio señal, clara donde estuvo en posición. La del foco lleva «▸».
3. **La barra de cuentas** muestra las estrategias armadas aunque todavía no tengan trades.
4. **Pruebas:** `focus.test.mjs` (4). Pasan `runner`, `accounts`, `kitchen` y `levels`, y la página compila.

**IMPORTANTE:**
- Basta recargar la página de App 1.
- **Corregido al probar:** la página no abría (una variable usada antes de declararla) y la estrategia armada sin trades no salía en la barra.
- **Visto en pantalla** en una copia aislada (BTC 15m, 3000x, estilo Oscuro): la tira con dos estrategias, el foco en «Manual» sin las cajas de la estrategia y el foco en la estrategia con sus filas, sus trades, su resaltado y su indicador.
- **Sin hacer:** cambiar el foco con un clic en la tira o con las teclas 1 a 4, y «Ver en su ventana» para una estrategia armada. **Falta la etapa 4:** «Comparar» en el dashboard y el Observador por cuenta.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "El foco del gráfico y la tira de señales (etapa 3, 28/11)"

---

### App 1 - 28 Noviembre 2026: Varias Estrategias Armadas a la Vez en la Simulación Manual (etapa 2)

**Pedido:** la etapa 2 de «varias estrategias en una sola reproducción»: que operen varias a la vez, sin depender de la pestaña Cocina.

**Cambios** (`kitchenRunner.js`, `ArmControls.jsx`):
1. **«Armar en esta simulación»** bajo cada estrategia guardada de la pestaña Cocina: versión y modo («Automática» o «Solo avisa»). Hasta 4 a la vez.
2. **Un corredor por estrategia armada:** la cocina sin pantalla, con las mismas cuentas. Abre la orden en la cuenta de su estrategia, con la pestaña abierta o cerrada.
3. **La parada del reloj es compartida:** el reloj se detiene en el cierre de la vela de la próxima señal de cualquiera; cada una la atiende y la reproducción sigue.
4. **Sin doble orden:** si la estrategia abierta en la pestaña está armada, la pestaña solo pinta.
5. **La sesión** guarda lo armado y lo vuelve a armar al cargarla.
6. **Pruebas:** `runner.test.mjs` (7). Pasan `accounts`, `journal`, `orders`, `kitchen`, `levels` y `clock`, y la página compila.

**IMPORTANTE:**
- Basta recargar la página de App 1.
- **Corregido al probar:** al abrir la pestaña Cocina, la reproducción podía arrancar sola (tomaba una parada vieja del reloj como suya).
- **Visto en pantalla** en una copia aislada (BTC 15m, 3000x): dos estrategias armadas, cada una con sus trades en su cuenta al cierre exacto de su vela, con la pestaña cerrada y abierta, sin órdenes dobles, y la sesión guardada con las dos.
- **Sin ver en pantalla:** cargar esa sesión, «Solo avisa», y estrategias distintas en marcos distintos.
- **Falta** (etapas 3 y 4): el foco y la tira de señales en el gráfico, «Comparar» y el Observador por cuenta.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Varias estrategias armadas a la vez: corredores (etapa 2, 28/11)"

---

### App 1 - 28 Noviembre 2026: Una Cuenta por Estrategia en la Simulación Manual (etapa 1 de varias estrategias a la vez)

**Pedido:** varias estrategias en una sola reproducción, cada una con sus trades, su historial y su dashboard. El usuario eligió esa forma (no ventanas en paralelo) y, para no saturar el gráfico, el «foco» con «Ver en su ventana ↗» como opción. Pidió empezar por la etapa 1.

**Cambios** (`accounts.js`, `AccountsBar.jsx`):
1. **Cada orden dice su cuenta:** la de la cocina, la de su estrategia; la del panel de trading, «Manual».
2. **Barra de cuentas** sobre métricas, historial y dashboard, con los trades, el P&L y el acierto de cada una: la elegida decide lo que muestran. Con solo «Manual» no aparece.
3. **Una posición a la vez, por cuenta:** una orden manual abierta no frena a la estrategia.
4. **Pruebas:** `accounts.test.mjs` (7). Pasan `journal`, `orders`, `kitchen` y `levels`, y la página compila.

**IMPORTANTE:**
- Basta recargar la página de App 1. Una sesión guardada antes se abre igual: todo es «Manual».
- Un solo gestor de órdenes, como antes: el reloj y las órdenes no cambian. El saldo de inicio es el mismo para todas las cuentas.
- **Falta** (etapas 2 a 4): varias estrategias armadas a la vez, el foco y la tira de señales en el gráfico, «Comparar» y el Observador por cuenta. Hoy solo opera la estrategia abierta en la cocina.
- **Visto en pantalla** en una copia aislada (BTC 15m, 3000x): una compra a mano abierta y «Prueba A» con 2 trades en su cuenta, cada una con sus métricas, su historial y su dashboard, y la sesión guardada con la cuenta de cada orden.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Varias estrategias en una sola reproducción: cuentas (etapa 1, 28/11)"

---

### App 1 + Altagracia Trading Suite - 28 Noviembre 2026: Lo Resaltado, Propio de Cada Estrategia, y lo de Hoy También en App 1

**Pedido:** «en cada estrategia necesitamos que sea distinto lo que se muestre como importante», y que los cambios del día estén también en App 1.

**Cambios:**
1. **Una lista de resaltados por estrategia** (`strategyLevelsKey` en `analysisLevels.js`): con la pestaña «Cocina» abierta, el clic en un nivel dice «Resaltar en esta estrategia» y el número sobre el gráfico es el de la estrategia que muestra la cocina. Lo de las demás estrategias no se ve.
   - La lista del análisis del trade (panel de trading, journal, Observador) no cambia: vuelve al salir de la cocina y es la única que pasa a una orden;
   - una guardada tiene su lista en todas sus versiones y pestañas; un borrador, la suya, que pasa a la estrategia al guardarla;
   - la cocina suma la capa «Resaltado» con la lista, sus papeles y sus notas.
2. **El gráfico de una estrategia en App 1:** bajo cada estrategia guardada, «Ver su gráfico» (la abre y enciende los indicadores que usa) y «2.º gráfico ↗» (otra pestaña que sigue la reproducción, con esos indicadores y lo resaltado de ella).
3. **Suite:** el gráfico usa la lista de la estrategia con la cocina a la vista, también en la pestaña abierta con «Ver su gráfico ↗».
4. **Pruebas:** `levels.test.mjs` suma 2 (58). Pasan `kitchen.test.mjs` (46), `test_kitchen.py` (65), `central.test.mjs` (14) y `kitchen_checks.py` (45), y las dos páginas compilan.

**IMPORTANTE:**
- Basta recargar la página de App 1; la suite se reinicia sola al abrirla. No cambió el backend.
- **Decisión mía, por confirmar:** los bloques y las zonas de la estrategia no se resaltan solos (la cocina ya los pinta): lo resaltado es lo que se marca a mano. Queda en el navegador, no en el disco, y no cuenta como versión nueva.
- **Visto en pantalla en App 1** (copia aislada, backend 9330, página 9331, BTC 15m): dos estrategias con lo suyo sin mezclarse, «Trading» sin los números de la cocina, «Ver su gráfico», el 2.º gráfico de una estrategia con «Soltar», y lo de la suite de hoy (la ventana de la vela, también arrastrada y en Oscuro; «En firme»; el lado de los bloques; el buscador; «sale de» la zona).
- **Sin ver en pantalla:** los clusters del VP fijo en App 1, el panel en ventana aparte, el botón del 2.º gráfico abriendo la ventana (se probó con la dirección) y nada de esto en la pantalla de la suite.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Lo resaltado de cada estrategia y su gráfico en App 1 (28/11)", y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo (28/11)"

---

### Altagracia Trading Suite + App 1 - 28 Noviembre 2026: Un Gráfico por Estrategia y Semáforos que Dicen Cuánto Lleva Cada Paso

**Pedido:** con dos estrategias armadas, las luces no se encendían (solo el cuadro azul del contexto): saber si funciona o hay errores. Y un gráfico en una pestaña aparte por estrategia, con la cocina, sus indicadores y sus capas.

**Lo hallado** (leyendo el servidor del usuario, sin tocar nada): no había errores. Las dos estrategias se evaluaban en cada vela, sin bloques sin contar. Estaban lejos de su zona (a 5.96 y 1.75 ATR, y piden 0.5 y 1), y la segunda pide 3 de 4 elementos en 15 velas. El semáforo no decía cuánto llevaba un paso.

**Cambios:**
1. **«Ver su gráfico ↗»** en cada fila de los semáforos: abre en la primera pestaña libre (2 a 5) el gráfico de esa moneda y ese marco, con la cocina en esa versión de la estrategia, sus filas bajo las velas y los indicadores que usa encendidos (`strategyIndicators`). Sin pestaña libre, lo abre en la misma.
   - La cocina usa ahí un borrador propio de esa estrategia: el borrador de siempre de la moneda no se toca. «Soltar» vuelve a él.
   - En las pestañas 2 a 5 quedan solo los indicadores de la estrategia; en la 1 se suman a los que hay.
2. **Cuánto lleva cada paso:** el motor dice cuántos bloques de un paso están juntos y cuántos pide (`have`, `need`, `of` en `side_now`). El cuadro de un paso a medias va claro, y «Cómo va» lo dice: «el paso 1 lleva 2 de 3 bloques juntos», o que sus bloques ya están y falta lo anterior.
3. **Pruebas:** `test_kitchen.py` (65), `kitchen.test.mjs` (46) y `central.test.mjs` (14).

**IMPORTANTE:**
- Hay que reiniciar la suite; el backend de App 1 se recarga solo.
- Las EMA de una estrategia no encienden el indicador EMA: la cocina ya pinta sus líneas.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, sin bot, velas reales): la pestaña 3 abierta con ETH 15m, la cocina en la estrategia guardada con su borrador propio y sus filas; el botón en los semáforos y el texto de los pasos.
- **Sin ver en pantalla:** el botón abriendo de verdad otra ventana (el panel de pruebas no abre ventanas; se probó con la dirección), una estrategia con indicadores que encender, Electron y el estilo Oscuro.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo (28/11)"

---

### App 1 + Altagracia Trading Suite - 28 Noviembre 2026: Clusters del VP Fijo, Salir de la Zona, Vela Elegida en una Ventana y Monedas a Elegir

**Pedido:** nueve puntos tras probar la cocina y los semáforos en la suite: clusters de volumen del VP fijo como zona; que el precio salga de la zona; qué son armar, desarmar y ticket; elegir monedas al armar; el indicador EMA en la suite; si «Paso 1» sirve de zona; confirmar que un elemento quedó en firme; un solo bloque por elemento con su lado; y no llenar el panel al elegir una vela.

**Cambios** (la pestaña «Cocina» es la misma en App 1 y en la suite):
1. **Clusters del VP fijo** (`volumeNodes.js`): las zonas de más volumen de cada perfil, dentro o fuera del área de valor, hasta 5 por perfil, cada una con su parte del volumen. Se suman como zona fija desde «Tus VP fijos» o desde la vela elegida.
2. **«El precio sale de» la zona** (capa 2): estuvo en ella en alguna de las N velas anteriores (5 de fábrica) y cierra fuera, por cualquier lado, hacia arriba, hacia abajo, o a favor o en contra del trade. Es una condición de la zona, no un gatillo.
   - Vale también si la zona termina justo al salir (un soporte roto con un cierre, un FVG que se llena).
   - Los semáforos lo dicen: lleno al salir, claro mientras sigue dentro.
3. **Vela elegida en una ventana flotante:** se abre sobre el gráfico, a la izquierda del panel, con pestañas (Zonas, Eventos, Estados y, si hubo, Líneas). Se arrastra por su título. El panel queda como estaba.
4. **«En firme»:** bajo la frase, lo que tiene la estrategia por capa y lo recién agregado («quedó en el paso 2»). En la ventana de la vela, lo ya sumado dice dónde está. Cada bloque abierto lo aclara.
5. **Un bloque por elemento, con su lado:** en cada bloque, «▲ Alcista» o «▼ Bajista» (con largos y cortos, a favor o en contra) en lugar de «Dar vuelta». El borde y la marca cambian de color: verde o rojo. El buscador tiene el mismo selector para lo que se agregue.
6. **Semáforos:**
   - «Qué significa cada cosa»: guardar, armar, desarmar, ticket y semiautomática;
   - «elegir monedas…» al armar (`CoinPicker.jsx`): las de la suite y las que el scanner tiene ahora en sus listas, con casillas. También en la pestaña «Cocina», en lugar de la lista escrita.
7. **Indicador EMA en la suite:** en el gráfico, con su modal, y en la Watchlist.
8. **Pruebas:** `test_kitchen.py` (64), `kitchen.test.mjs` (45), `levels.test.mjs` (56) y `central.test.mjs` (13).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo; hay que recargar su página y reiniciar la suite.
- Una estrategia guardada antes se abre igual, y no cuenta como versión nueva.
- **«Contexto» o «Paso N» no vuelven zona a un elemento:** el contexto lo pide como condición previa y el paso, como parte del gatillo. Las zonas van en la capa 2, desde la pestaña «Zonas» de la vela elegida.
- **Las monedas del scanner que no están en la suite no se graban:** armada en ellas, una estrategia no cuenta sus bloques de order flow, y los semáforos lo dicen.
- Sin CSS nuevo: la ventana usa la clase del menú de niveles, y los colores van en la pieza.
- **Visto en pantalla** en una copia aislada de la suite (servidor 13400, página 13401, sin bot, velas reales de Bybit, a 1366×768, estilo Nítido): la ventana de la vela con sus pestañas y el aviso «quedó en firme»; «sale de» con sus opciones y su cuenta; los clusters de un VP fijo; el selector de lado y el buscador con «bajistas»; el EMA en la lista y en el gráfico; las explicaciones y el menú de monedas.
- **Sin ver en pantalla:** App 1, arrastrar la ventana, el estilo Oscuro, Electron, las listas del scanner con monedas (estaban vacías en la copia) y armar de verdad con monedas elegidas.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Tras la prueba en la suite (28/11)", y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo (28/11)"

---

### App 1 + Altagracia Trading Suite - 28 Noviembre 2026: Una Estrategia Nueva sobre la Misma Moneda se Guarda Aparte

**Problema:** en la cocina, con una estrategia ya guardada (y armada) en una moneda, no se podía guardar otra estrategia nueva sobre esa moneda.

**Causa:** la cocina recuerda, por moneda, de qué estrategia guardada viene su borrador. «Guardar versión» guardaba siempre sobre esa: la estrategia nueva quedaba como una versión más de la anterior, con el nombre cambiado, o decía «sin cambios».

**Cambios** (`KitchenPanel.jsx`, `kitchenDoc.js`; la pestaña es la misma en App 1 y en la suite):
1. **Con otro nombre, es una estrategia nueva** (`saveTarget`): la que estaba abierta queda como está, y el aviso dice «Guardada como estrategia nueva».
2. **Botón «Guardar como nueva»,** junto a «Guardar versión», cuando hay una estrategia abierta: guarda aparte aunque el nombre sea el mismo.
3. **Con el mismo nombre,** «Guardar versión» sigue sumando una versión a la abierta.
4. **Pruebas:** `kitchen.test.mjs` suma 1 (43).

**IMPORTANTE:**
- Basta recargar la página de App 1; la suite se reinicia sola al abrirla.
- **Cambiar el nombre ya no renombra** una estrategia guardada: crea otra. La anterior se borra con su botón.
- Lo armado no cambia: apunta a una versión exacta de su estrategia.
- **Sin ver en pantalla:** la prueba pasa y el archivo compila. El botón usa la clase de los demás.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "En disco y en vivo (28/11)"

---

### Altagracia Trading Suite - 28 Noviembre 2026: Semáforo de Cuadros en la Pestaña de Semáforos

**Pedido:** ver en la pestaña de semáforos los cuadros de cada capa de la estrategia, como los que la cocina pinta bajo las velas: que de verdad se vea como un semáforo, uno por estrategia y moneda.

**Cambios** (`CentralView.jsx`, `central.js`):
1. **Una fila por estrategia y moneda,** con la columna «Semáforo»: una pila de cuadros por lado (largo, corto), con los colores de las filas de la cocina:
   - arriba, el triángulo de la señal: hacia arriba un largo y hacia abajo un corto;
   - el contexto (azul), la zona (verde) y un cuadro por paso del gatillo (naranja);
   - una capa que la estrategia no tiene no lleva cuadro.
2. **Tres estados:** lleno, se cumple; claro, cerca, a medias o el paso que se espera (en la señal, «a punto»); vacío, no.
3. **«Cómo va»:** al lado, cada lado en una línea con el texto de siempre. Al pasar el mouse, el semáforo dice cada capa.
4. **Pruebas:** `central.test.mjs` suma 1 (11).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Sin CSS nuevo: los cuadros llevan su estilo en la misma pieza.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, sin bot, velas reales de Bybit): estrategias de uno y de dos pasos en BTC, ETH y SOL, en 1m y 15m, con «a punto» y el paso que se espera. Con el estilo Nítido; no con Oscuro ni en Electron, y sin una estrategia con zona a la vista (solo con la prueba).

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo (28/11)"

---

### App 1 + Altagracia Trading Suite - 28 Noviembre 2026: Stop en el Swing Anterior y Estrategias Guardadas en los Semáforos

**Pedido:** tras probar la central: poder poner el stop en el swing alto o bajo anterior, y una estrategia guardada que no aparecía en la pestaña de semáforos.

**Cambios:**
1. **Stop «en el swing anterior»** en la capa 4 · Salida de la cocina (App 1 y la suite) y en el ticket de la semiautomática:
   - en un largo, bajo el último swing bajo ya confirmado que queda por debajo del cierre de la vela de la señal; en un corto, sobre el último swing alto por encima;
   - un swing pide 5 velas a cada lado, ya cerradas: nada posterior a la señal. Se busca en las últimas 300 velas;
   - con el aire en ATR de siempre. Sin un swing de ese lado, el stop vuelve al de ATR y el aviso lo dice.
2. **Motor:** cada señal trae `swing` ([mínimo, máximo], `Facts.swing_before`), en `evaluate` y en `status`. `signal_plan` (servidor) y `signalPlan` (página) hacen la misma cuenta.
3. **Semáforos, «Estrategias guardadas»:** la pestaña muestra solo lo armado, y guardar una estrategia no la arma: por eso no aparecía. Ahora lista todas las guardadas, dice cuáles están sin armar y deja armarlas ahí (versión, marco, y su moneda o todas las de la suite).
4. **Pruebas:** `test_kitchen.py` (62), `kitchen.test.mjs` (42), `kitchen_auto_checks.py` (48) y `central.test.mjs` (10).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo; hay que recargar su página y reiniciar la suite.
- Una estrategia guardada antes se abre igual: su stop sigue como estaba.
- **Armada desde los semáforos,** una estrategia usa los ajustes de fábrica del VWAP, del interés abierto y del CVD (o los que ya tenía). Para que tome los del gráfico, o para una lista de monedas, se arma desde la pestaña «Cocina».
- **Sin ver en pantalla:** nada de esta entrada. Las pruebas pasan y los archivos compilan.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "En disco y en vivo (28/11)", y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo (28/11)"

---

### App 1 - 28 Noviembre 2026: Las Cajas TP/SL Vuelven al Cargar una Sesión Guardada

**Problema:** en la simulación manual, al cargar una sesión guardada volvían el registro, el historial y el dashboard, y en el gráfico las dos líneas verticales de cada trade, pero no sus cajas TP/SL.

**Causa:** las líneas verticales salen de las órdenes. La caja de cada trade es un dibujo del gráfico, y al cargar la sesión los dibujos del gráfico son los de ahora: la caja pudo borrarse o no estar entre ellos.

**Cambios:**
1. **Las cajas salen de las órdenes** cuando su dibujo no está (`missingOrderBoxes` en `tradeJournal.js`): entrada, stop, objetivo, desde la ejecución hasta la salida. Las dibuja el gráfico por `getTradeBoxes`, como las del 2.º gráfico.
2. **Sin repetir:** una orden cuya caja sigue dibujada no se dibuja dos veces.
3. **Solo las órdenes que volvieron con la sesión.** Las de la corrida en curso siguen con su caja como dibujo; si se borra, no vuelve.
4. **Sin futuro:** si la simulación retrocede, una caja no aparece antes de empezar ni pasa de la hora simulada.
5. **Pruebas:** `journal.test.mjs` suma 1 (46).

**IMPORTANTE:**
- Basta recargar la página de App 1: no cambió el backend.
- Una caja recuperada así no es un dibujo: no se puede mover ni borrar, como las del 2.º gráfico.
- **Sin ver en pantalla:** la prueba pasa y el archivo compila.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "JOURNAL DE TRADES", "Cajas al cargar una sesión (28/11)"

---

### Altagracia Trading Suite + App 1 + TradingBot - 28 Noviembre 2026: Central de Estrategias en Vivo (pasos 1 a 4)

**Pedido:** adelantar el vivo: llevar la cocina de App 1 a la suite antes del paso 1.4. Decidido por el usuario:
- el servidor evalúa y la página dibuja, con un solo motor;
- estrategias por moneda y por lista de monedas;
- la semiautomática vale hasta que él la quite;
- las mismas filas de colores de App 1 y una pestaña de semáforos de proximidad.

**Cambios:**
1. **Estrategias en disco** (`kitchen_store.py`, App 1): pasan del navegador a `OrderFlowData/strategies/strategies.json`, con la misma forma. La pestaña Cocina sube lo que había en el navegador y lo deja como copia. Las leen App 1 y la suite.
2. **Vigilante en el servidor de la suite** (`kitchen_watch.py`): una estrategia se arma apuntando a una versión exacta y a un marco, para unas monedas o para todas las de la suite. Al cierre de cada vela la evalúa con `kitchen.py` de App 1 y anota sus señales en `data/kitchen`. Solo registra.
3. **«Cómo va ahora»** (`kitchen.status`, App 1): en la última vela cerrada, por lado: contexto (se cumple, hace cuántas velas), zona (cerca, tocando, distancia en ATR), el paso cumplido y vigente con las velas que le quedan, «a punto» y señal. No cambia lo que da `evaluate`.
4. **Cocina en la suite:** pestaña «Cocina» junto al panel de trading, con la pestaña de App 1 importada sin copiarla y las mismas filas bajo las velas, en vivo. Cada estrategia guardada trae «Armar» y «Desarmar».
5. **Módulo «Semáforos»:** una fila por estrategia, moneda y lado con tres luces por etapas (contexto; zona: lejos, cerca, tocando; gatillo: paso k de n y su plazo), lo más avanzado primero. Abajo, las señales con lo que se hizo con cada una. Aviso de Windows por señal y, con la puerta móvil encendida, al celular.
6. **Semiautomática** (`kitchen_auto.py`): un ticket por estrategia armada y moneda (lados, tamaño por riesgo o fijo, stop y objetivo). Con la señal, la orden va sola al bot por el camino del panel, con origen `CENTRAL`. Apagada de fábrica.
7. **Bot:** `/api/trade/manual` acepta `origin`, `pattern` y `client_key`. El origen `CENTRAL` viene bloqueado y se permite en «Orígenes de alertas».
8. **Pruebas:**
   - App 1: `test_kitchen.py` (60), `test_kitchen_store.py` (6) y `kitchen.test.mjs` (40);
   - suite: `kitchen_checks.py` (45), `kitchen_auto_checks.py` (46), `kitchen_page_checks.py` (33) y `central.test.mjs` (9);
   - bot: `central_checks.py` (10).

**IMPORTANTE:**
- **Ninguna estrategia ha pasado las tres fases del probador:** la semiautomática no se probó con dinero real ni contra Bybit, solo contra un bot falso.
- **Para que opere hacen falta cuatro cosas a la vez:** el origen `CENTRAL` permitido en el bot, la semiautomática encendida, un ticket listo y una señal que pase los frenos. Encender y dejar un ticket piden confirmación en la página y la palabra `ARMAR_SEMIAUTOMATICA` en el servidor.
- **Frenos** (cualquiera deja la señal en «solo avisó»):
  - la señal llegó tarde, con una vela faltante, con el order flow atrasado o con bloques que no cuentan en vivo;
  - el precio se alejó más de 0.5 ATR del cierre de la vela;
  - ya hay una posición o una orden en la moneda, el bot está en pausa o no responde;
  - se llegó al tope de órdenes del día (5 de fábrica).
- **Sin futuro:** una prueba compara el estado vela a vela con el cálculo de una sola vez, y otra, las señales anotadas vela a vela con las del motor.
- **Lo anterior a armar no cuenta,** y tras un reinicio solo cuenta lo que cierra desde que arrancó: no se repite ni se dispara una señal vieja.
- **Lo que en la cocina calcula el gráfico, lo arma el servidor** (pedido después, el mismo día: «se usan en las estrategias»): el VWAP y sus bandas, el interés abierto en sus tres modos, el CVD, el delta de volumen y el Swing (`kitchen_page.py`).
  - Con la cuenta de cada indicador, sobre las últimas 1,000 velas cerradas, y con los ajustes del gráfico al armar (tipo de VWAP, suavizado del flow, reinicio del CVD), que quedan guardados con lo armado.
  - Una prueba corre la función de la página en node y compara serie por serie.
  - El delta es siempre el estimado de las velas: la página usa el real cuando todas las velas a la vista tienen su footprint. Para el delta real están los bloques «Delta de la vela» y «CVD de N velas».
  - Si una serie no se puede armar (Bybit no da el interés abierto), ese bloque no se cumple y los semáforos dicen por qué.
- **Order flow en vivo:** la suite enciende `kitchen.LIVE` y el motor lee también los días de la nube y el PC. El vigilante espera hasta 170 s a que el almacén tenga la vela.
- **Monedas con solo días en vivo** (pedido después: «usa los días en vivo para las monedas que lo tengan»): en la suite, una moneda sin almacén oficial sirve para los bloques de order flow con 3 días grabados o más. Sus umbrales se calibran con los días que haya (lo normal son 30), y la cocina y los semáforos lo dicen. App 1 no cambia.
  - Medido con los trades reales, solo leyendo (3 días, AVAX, BNB e INJ, con 17 días en vivo): en 15m y 1h los elementos relativos marcan una parte de las velas parecida a la de BTC (mediana de 2.8 a 4.5 %, contra 4.2 y 2.8 % de BTC).
  - En 4h todavía no marcan: hacen falta 100 velas anteriores, unos 17 días completos.
- **Gatillo con todos los bloques** (después, tras la primera prueba del usuario): cada paso del gatillo tiene «+ Agregar un bloque a este paso», que abre el buscador con todos los bloques (order flow, volumen alto, velas, VPA…). Antes solo se ofrecía lo ocurrido en la vela del clic, y el buscador estaba al final de la pestaña. Vale en App 1 y en la suite.
- **Llega al usuario al unir esta rama a main.** Hay que reiniciar el backend de App 1 (9000), la suite y el bot.
- **Visto en pantalla** en una copia aislada (servidor 13400, página 13401, sin bot, velas reales de Bybit, a 1366×768):
  - los semáforos de BTC, ETH y SOL en 1 minuto, y una señal real de ETH anotada 5 s después del cierre de su vela;
  - la pestaña Cocina con sus fichas, una estrategia guardada abierta desde el disco (51 señales en BTC 15m), las filas bajo las velas y la vela elegida con un clic;
  - el editor del ticket y «Encender…», con sus confirmaciones;
  - una estrategia que lee las cinco series del gráfico, armada en BTC y ETH en 1m y 15m: ningún bloque sin contar y ningún error, con el interés abierto real de Bybit.
- **Sin ver en pantalla:** armar desde la pestaña Cocina (se armó por la ruta), una orden de la semiautomática, el aviso de Windows, el celular, los estilos oscuros, Electron y la pestaña Cocina de App 1 con el guardado en disco.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Central de estrategias en vivo (28/11)", `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "En disco y en vivo (28/11)", y `docs/PLAN_CENTRAL_ESTRATEGIAS.md`

---

### App 1 - 28 Noviembre 2026: Variables en los Demás Bloques de la Cocina y Umbral Propio por Elemento OF

**Pedido:** lo que había quedado fuera al dar variables a los bloques: los patrones de vela, el cambio de carácter, las cajas, el Volumen de Respuesta y el canal gaussiano, y un umbral propio por Elemento OF, que pedía cambiar el motor de order flow.

**Cambios:**
1. **Patrones de vela** (martillo o estrella, envolvente, doji): si piden un movimiento previo y de cuántas velas, el tamaño mínimo en ATR, las velas del swing antes y después y el volumen mínimo de su vela (z-score; 0 = sin filtro). El martillo, además, su mecha mínima.
2. **Cambio de carácter:** las velas de cada swing, los máximos y mínimos seguidos de la tendencia, qué swing se rompe y si la tendencia se confirma con cierres.
3. **Cajas:** el alto máximo de la caja en la ruptura y en la compresión (0 = cualquiera). En el borde, la parte de la caja que cuenta como borde, el cuerpo máximo de la vela, dónde tiene que cerrar y si pide además un patrón de rechazo a favor (apagado de fábrica).
4. **Volumen de Respuesta:** en la flecha, el volumen pedido, el tramo y si va a favor del tramo, en contra o como sea. En el rombo, el tramo y si se lee como giro o como continuación.
5. **Canal gaussiano:** periodo, polos, ancho de las bandas y si pide el canal a favor.
6. **Motor de order flow** (`of_elements.detect`, parámetro nuevo `overrides`): cada elemento puede llevar sus propios valores. En la cocina:
   - los relativos: su parte de las velas, ahora propia de cada uno;
   - los que piden mucho volumen: su propio filtro;
   - el mínimo de niveles de Stacked, Volume Imbalance, Sequencing, Sweep, Vertical Liquidity e Inverse Imbalance;
   - la absorción: sus velas y qué parte de las celdas cuenta como «mucho volumen»;
   - el Open POC: cuánto fuera del rango queda el POC y de cuántas velas es ese rango;
   - el barrido real y la orden grande: un tamaño mínimo en USD.
7. **Pruebas:** `test_kitchen.py` (55), `test_of_elements.py` (20) y `kitchen.test.mjs` (39).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo; hay que recargar su página. Llega a la app del usuario al unir esta rama a main.
- **Sin valores propios, el motor de order flow da lo de siempre:** el probador, la suite, el indicador y los setups no cambian. Una prueba lo compara con todos los campos en su valor de fábrica.
- **Medido con los trades reales de BTC** (15m, del 1 al 6 de octubre, solo leyendo):
  - Stacked con 5 niveles: de 34 a 11; con 2, 56; con filtro de volumen 4, 16;
  - Exhaustion Print con el 15 % de las velas: de 17 a 59;
  - Open POC con 1 ATR de margen: de 31 a 5;
  - la absorción con el 15 % de las celdas: de 6 a 30;
  - en cada caso, los demás elementos quedaron iguales.
- **Corregido de la entrada anterior:** el campo «parte de las velas» de la absorción no hacía nada (su umbral es de celdas, no de velas). Ahora tiene el suyo, «celdas que cuentan como mucho volumen».
- **Cada bloque de order flow con algo cambiado es otra lectura de los trades,** solo para ese elemento. Dos bloques del mismo elemento con los mismos valores la comparten; los de fábrica comparten la de siempre.
- **El tamaño mínimo en USD se suma al umbral relativo:** en BTC, 3 millones no quitó ninguna orden grande, porque el umbral relativo ya estaba por encima.
- **Sin ver en pantalla:** nada de esta entrada. Los campos usan los mismos controles de los bloques que se vieron el 27/11, y una prueba compara la lista de la página con la del motor, campo por campo.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Las demás variables y el umbral propio por Elemento OF (28/11)"

---

### App 1 - 27 Noviembre 2026: Variables en los Bloques de VPA, Williams, SMC y Order Flow de la Cocina

**Pedido:** antes del paso 1.4, dar variables a los bloques de VPA, Williams, SMC y order flow, que tenían pocas o ninguna. El usuario quiere cada variable de cada indicador editable junto a su bloque.

**Cambios:**
1. **Lector VPA:** el grado desde el que cuenta el elemento y el tramo en ATR. En las rupturas, las velas y el alto máximo del rango que se rompe; en el retroceso, sus velas; en el medidor (cruza y gira), su umbral y su memoria.
2. **Sabios de Williams:** en la barra divergente, las velas anteriores que supera, la angulación, la distancia mínima a la mandíbula y si pide el AO en contra. En la ruptura de fractal, si exige el lado correcto de los dientes. El AO de tres barras no tiene nada que cambiar.
3. **Estructura SMC:**
   - ruptura de estructura: la mayor o la interna, BOS o CHoCH, y las velas de cada estructura;
   - order block y breaker: además, qué vela se toma, cuerpo o vela entera y con qué se da por roto;
   - barrido de iguales: las velas por lado, qué tan iguales y si pide el cierre de vuelta.
4. **Elementos OF:**
   - los 15 relativos: qué parte de las velas los marcan (5 % de fábrica);
   - los 7 que piden mucho volumen: el filtro de volumen (2 veces de fábrica; 0 lo apaga);
   - la absorción: además, las velas del segundo intento.
5. **Un bloque con un valor cambiado lo dice:** «(con ajustes propios)» en su texto y en la frase de la estrategia.
6. **Pruebas:** `test_kitchen.py` (54) y `kitchen.test.mjs` (39).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo; hay que recargar su página. Llega a la app del usuario al unir esta rama a main.
- **Son los campos de la regla del probador,** con sus mismos rangos: lo que se afine aquí tiene equivalente directo en el backtesting global (paso 1.4). Una prueba compara la lista de la página con la del motor, campo por campo.
- **Un documento guardado antes se abre igual:** cada campo nuevo entra con su valor de fábrica.
- **VPA, Williams y SMC con el modal del indicador:** un campo que sigue en su valor de fábrica usa el ajuste del modal, si se cambió ahí; uno cambiado en el bloque manda.
- **Order flow:** cada juego distinto de valores es otra lectura de los trades, en segundo plano. El bloque dice «detectando…» mientras tanto y los demás siguen contando. Dos bloques con los mismos valores comparten la lectura.
- **Probado en pantalla** en una copia aislada con BTC 15m:
  - el umbral del medidor VPA de 1 a 0.4: de 23 a 117 veces;
  - el filtro de volumen del Stacked Imbalance de 2 a 4: «detectando…» y después de 83 a 41 veces, sin mover los otros bloques;
  - la ruptura de estructura de la mayor a la interna: de 10 a 57 veces;
  - las opciones de cada bloque, con su texto de ayuda, y la frase con «(con ajustes propios)».
- **Sin ver en pantalla:** Williams, order block, breaker e iguales, la parte de las velas de un elemento relativo, las velas de la absorción y el ajuste del modal mandando sobre un campo de fábrica (todo con sus pruebas).
- **Lo que sigue sin variables en su bloque:** los patrones de vela, el cambio de carácter, las cajas, el Volumen de Respuesta y el canal gaussiano. Sus campos existen en el probador; no se pidieron ahora.
- **De los Elementos OF no hay un umbral por elemento:** el motor de order flow acepta esos tres valores para todos. Un mínimo propio de cada elemento (niveles apilados, tamaño de la orden) pediría cambiar `of_elements.py`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Variables de VPA, Williams, SMC y order flow (27/11)"

---

### App 1 - 27 Noviembre 2026: Footprints y Elementos OF por Adelantado al Reproducir

**Pedido:** tras adelantar la cocina, el usuario pidió lo mismo para los footprints y los Elementos OF del gráfico: son claves en sus estrategias y no pueden ir atrás al reproducir rápido.

**Cambios:**
1. **Footprints** (`OrderFlowIndicator.js`): en reproducción, los de las velas que vienen se piden antes (300 por pedido, hasta 1,200 si la reproducción se los come) a un depósito que el dibujo no lee. Cada uno pasa a la vista cuando su vela cierra en la hora simulada. La vela en formación se sigue pidiendo en vivo.
2. **Elementos OF** (`OrderFlowElementsIndicator.js`): los elementos, la tabla de la vela y los setups de las velas que vienen se piden antes (400 por pedido, hasta 1,600). Cada evento ya traía la hora en que se conoce y el dibujo ya filtraba por ella: no hubo que cambiar el dibujo.
3. **Cocina:** el delta de volumen del gráfico también va adelantado cuando es el estimado de las velas, que es lo usual con mil velas. Si es el real de los footprints ya vistos, sigue vela por vela.
4. **Pruebas:** `orderflow.test.mjs` (42), `ofahead.test.mjs` (5, nuevo) y una más en `test_of_elements.py` (19).

**IMPORTANTE:**
- Basta recargar la página de App 1: no cambió el backend. Llega a la app del usuario al unir esta rama a main.
- **Solo en reproducción.** La suite, en vivo, pide como siempre.
- **La prueba que lo sostiene** (backend): el footprint, los elementos y la tabla de una vela cerrada son iguales pedidos en su momento o con la hora más adelante, también con el filtro de volumen relativo y pidiendo solo el tramo que viene.
- **Nada del futuro a la vista:** lo adelantado de los footprints vive en un depósito aparte (`ahead.map`), que no leen el dibujo, el delta real ni la escala de precios. Al retroceder la hora o cambiar una regla se vacía.
- **Probado en pantalla** en una copia aislada con BTC 15m, a 50000x con los dos indicadores encendidos: 6 días en 10 segundos, con 3 pedidos adelantados de footprints (unos 170 velas y 30 ms cada uno) y 2 de elementos (unas 230 velas y 0.4 s). Al pausar, el panel de delta decía «trades reales» (todas las velas a la vista tenían su footprint), y con zoom se veían las celdas, el delta y la tabla de las últimas velas.
- **Sin ver en pantalla:** los setups adelantados, retroceder la hora, cambiar de marco reproduciendo, 1m, 5m, 1h y 4h, el 2.º gráfico y el delta estimado adelantado en la cocina (este, sin prueba propia: solo compila).
- **Lo que sigue pidiéndose con cada vela:** el footprint parcial de la vela en formación, uno a la vez. A velocidad alta casi no se alcanza a ver.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "ORDER FLOW SOBRE LAS VELAS", "Por adelantado al reproducir (27/11)", y "ELEMENTOS DE ORDER FLOW", "Por adelantado al reproducir (27/11)"

---

### App 1 - 27 Noviembre 2026: La Cocina Calcula por Adelantado y No se Atrasa al Reproducir Rápido

**Pedido:** a 50000x la cocina no alcanzaba: las filas iban atrás y las señales se perdían. La idea fue del usuario: calcular antes lo de los próximos segundos de reproducción y, al avanzar, solo mostrar, sin enseñar nada del futuro. Pidió incluir el VWAP, el interés abierto, el delta y el CVD.

**Cambios:**
1. **Pedido por adelantado:** la cocina manda al motor también las velas de los próximos 30 segundos de reproducción (entre 200 y 2,000 velas, según la velocidad). Guarda la respuesta entera y muestra solo el recorte a la hora simulada (`asOf`). Pide otro tramo al pasar la mitad.
2. **Nada del futuro a la vista:** filas, triángulos, zonas, líneas, cuentas, aviso y orden salen del recorte. Una zona que todavía no nació no se dibuja, y una que sigue viva llega hasta ahora.
3. **El reloj se detiene en la vela de la señal:** como la cocina ya sabe dónde cae la próxima, el reloj para justo en el cierre de esa vela (`TimeController.stopAt`), la cocina avisa y abre o propone la orden, y sigue solo si no toca pausar.
4. **Series del gráfico por adelantado:** el VWAP y sus bandas, el interés abierto (sus tres modos) y el CVD.
5. **Lo que no se adelanta:** el delta de volumen del gráfico (puede ser el real de los footprints ya vistos) y el Swing. Una estrategia que los lee se calcula vela por vela, como antes, y la pestaña lo dice.
6. **Motor:** la respuesta trae lo que hace falta para recortar (`doneAt`, `arriveAt`, `spans`). No cambia lo que calcula.
7. **Pruebas:** `test_kitchen.py` (49), `kitchen.test.mjs` (37) y `clock.test.mjs` (34).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo; hay que recargar su página. Llega a la app del usuario al unir esta rama a main.
- **La prueba que lo sostiene:** con zonas, contexto, dos pasos y largos y cortos, la respuesta adelantada y recortada es igual, campo por campo, a la calculada con las velas de ese momento.
- **Probado en pantalla** en una copia aislada con BTC 15m, a 50000x:
  - una estrategia de un bloque, en automático: más de 100 órdenes, cada una en el cierre exacto de su vela (antes entraban unos minutos después), y la pestaña «Al día»;
  - «Preguntar» con pausa: el reloj quedó en 07:15 para la señal de la vela de 07:00, con su caja; «Descartar» quitó la caja;
  - una estrategia con el cruce del VWAP: un minuto seguido, del 2 de febrero al 17 de marzo, sin pedidos al backend durante 10 segundos de reproducción.
- **Lo que frena a esa velocidad no es la cocina:** cada orden detiene el reloj unos 150 ms para su imagen. Con órdenes automáticas, 50000x en 15m rinde cerca de la mitad.
- **Visto al probar, sin tocar:** con muchas órdenes por segundo, el backend rechaza parte de las imágenes de los trades (error 429, su límite de pedidos). Las órdenes quedan bien; a esos trades les falta la imagen.
- **En 1 minuto, a 50000x, no alcanza:** son 833 velas por segundo y el tope adelantado es de 2,000. Va bien hasta unos 10000x.
- **Sin ver en pantalla:** el interés abierto y el CVD adelantados (solo con las pruebas del recorte), una estrategia con el delta o el Swing y su aviso, 1m, 5m, 1h y 4h, retroceder la simulación con lo adelantado, y cambiar la velocidad en plena reproducción.
- **Los footprints y los Elementos OF del gráfico** se adelantaron después, el mismo día (entrada de arriba).

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Pedido por adelantado (27/11)"

---

### App 1 - 27 Noviembre 2026: La Señal de la Cocina Avisa, Dibuja la Caja TP/SL y Abre el Trade (paso 1.3 de la central)

**Pedido:** al probar la cocina, el usuario dijo que «cuando se cumplen todas las condiciones, no está abriendo el trade ni dibujando la caja de takeprofit/stoploss». Eso no estaba construido: es el paso 1.3 de la central.

**Cambios:**
1. **Capa 4 · Salida** en la pestaña «Cocina», con su ficha con imagen. Es parte de la estrategia: entra en la frase y en las versiones guardadas.
   - **stop:** a una distancia en ATR de la entrada (1.5 de fábrica, el del probador), detrás de la vela de la señal o en el borde lejano de la zona, con un aire en ATR;
   - **objetivo:** en R (2 de fábrica);
   - **tamaño:** por riesgo (10 USDT de fábrica) o monto fijo, con la cuenta del panel de trading (`orderQuantity`).
2. **Aviso al reproducir:** cuando cierra una vela con señal, la cocina lo dice arriba de la pestaña y, si está marcado (de fábrica sí), pausa la reproducción.
3. **Caja de la señal:** una caja TP/SL de las de siempre (`TPSLBox`) en la vela que empieza, con la entrada al precio del momento, el stop y el objetivo de la salida.
4. **La orden, de dos maneras:**
   - «Preguntar» (de fábrica): la caja queda propuesta, se puede mover, y «Abrir la orden» la manda con la confirmación de siempre;
   - «Automática»: la orden se abre sola.

   Pasa por `OrderManager` como una orden manual: historial, imágenes, sesión y Observador. Queda marcada en su nota y en `order.kitchen` con el nombre y la versión de la estrategia.
5. **Una posición a la vez:** con una abierta o una orden esperando, la señal solo avisa.
6. **Motor:** cada señal trae el ATR de su vela y, con capa de zona, la zona que le toca (`Facts.zone_by`).
7. **Pruebas:** `test_kitchen.py` (48) y `kitchen.test.mjs` (33). Pasan también `levels`, `orders`, `journal`, `replay` y `observer`.

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo al llegar el código; hay que recargar su página. Llega a la app del usuario al unir esta rama a main.
- **Un documento guardado antes se abre igual:** entra con la salida de fábrica, y no cuenta como versión nueva.
- **Sin futuro:** avisa solo por velas ya cerradas en la hora simulada. Al armar o cambiar la estrategia, lo que ya pasó no avisa: cuenta desde la próxima vela que cierre.
- **Solo con la pestaña «Cocina» abierta.** En otra pestaña no avisa ni abre órdenes.
- **Decisiones mías, por confirmar al probar:**
  - el stop de fábrica va en ATR desde la entrada, lo más ancho de los tres;
  - un stop que no se puede poner (sin zona, o del lado equivocado de la entrada) vuelve al de ATR y el aviso lo dice; uno a menos de 0.25 ATR de la entrada se lleva hasta ahí;
  - reproduciendo rápido, el cálculo va unas velas atrás: una señal vale hasta 3 velas después de la suya, con la entrada al precio de ese momento. Más tarde solo avisa;
  - una propuesta sin abrir vence a las 3 velas, y su caja se quita;
  - al pausar por una señal, la hora queda unos minutos dentro de la vela siguiente (a 3000x en 15m, 5 minutos).
- **Probado en pantalla** en una copia aislada con BTC 15m desde el 01/01/2023:
  - la capa nueva, su ficha y la frase con la salida;
  - el aviso, la pausa y la caja al cerrar una vela con señal, a 3000x;
  - «Abrir la orden» con su confirmación (trade #1) y tres órdenes automáticas (#2 a #4), cada una al cerrarse la anterior;
  - el trade cerrado en el historial, con su nota «Cocina: «Prueba 1.3» (sin guardar) · señal de corto · confirmada a mano», y sus imágenes guardadas;
  - el stop cambiado a 10 ATR sin rearmar la estrategia, y una señal con la posición abierta, que solo avisó.
- **Sin ver en pantalla:** el stop detrás de la vela y en la zona (solo con las pruebas), «Descartar», la propuesta vencida, la señal que llega tarde o se pierde, mover la caja antes de abrir, una orden que queda esperando su precio, la fecha oculta, largos o cortos solos, el Observador con estas órdenes, el panel en ventana aparte y los estilos Oscuro, Personalizado y Muhammad.
- **Falta del paso 1.3 del plan:** «Mis casos». El paso 1.4 (pasar la estrategia al backtesting global) sigue sin construir.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Salida, aviso y orden de una señal (paso 1.3, 27/11)"

---

### App 1 - 27 Noviembre 2026: Volumen, Umbrales y Tabla de la Vela en la Cocina, y Filas al Día al Reproducir

**Pedido:** tras probar la cocina, el usuario pidió:
- el volumen como elemento: muy alto en una vela, o creciendo en las últimas N velas;
- que cada variable de un bloque se pueda cambiar junto a él (velas, cuánto tiene que subir, umbrales);
- las casillas de la tabla de la vela de Elementos OF (Máx Δ, Mín Δ, Δ/Vol…) como elementos, cada una con su umbral;
- que las filas bajo las velas no queden atrás al reproducir.

**Cambios:**
1. **Volumen:** serie del motor (`vol`), sin encender ningún indicador. «Marca N veces lo típico», de cualquier color o del que se elija, y «sube o baja», de fábrica con el promedio de 5 velas contra las 5 anteriores.
2. **Tabla de la vela:** delta, Δ/Vol, Máx Δ, Mín Δ y delta acumulado del día (`of_*`), del almacén de trades. Bloque nuevo «un valor pasa un umbral» (`pumbral`): al menos o no más de, tal cual, en % del volumen de la vela o en veces lo típico. La tarjeta de la vela ofrece cada casilla con el umbral que cumple justo; un clic en la tabla lleva a esa tarjeta por el menú de siempre.
3. **Más variables por bloque:**
   - «sube o baja»: cómo se mide (contra hace N velas, promedio contra promedio, N velas seguidas) y un mínimo, en veces lo típico o en %;
   - «un valor muy grande»: el umbral y la ventana de lo típico;
   - delta y CVD reales: peso mínimo sobre el volumen.
4. **Sentido fijo** (`up`, `down`, `any`): una serie puede ir hacia arriba o hacia abajo sin depender del lado del trade. No se da vuelta al espejar.
5. **Opciones a la vista:** botón «Opciones» en cada bloque, y un bloque recién sumado queda abierto.
6. **Filas al día:** reproduciendo va un pedido a la vez, y el siguiente sale al terminar. Antes cada vela nueva cortaba el pedido en curso y a velocidad alta ninguno terminaba. Mientras vaya atrás, la última fila dice «faltan N» y el panel, hasta qué vela está calculado.
7. **La frase de la estrategia** se repite junto a la cuenta de señales.
8. **Pruebas:** `test_kitchen.py` (47) y `kitchen.test.mjs` (28).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo; hay que recargar su página.
- Un documento guardado antes se abre igual: los parámetros nuevos entran con el valor que deja todo como estaba.
- **Sin ver en pantalla:** nada de esta entrada. Las pruebas pasan y la pestaña compila.
- **Lo que la cocina sigue sin hacer** (paso 1.3): no abre el trade ni dibuja la caja TP/SL al darse la señal.
- Los elementos de VPA, Williams, SMC y order flow siguen con pocas o ninguna variable en su bloque.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Volumen, umbrales y tabla de la vela (27/11)"

---

### Altagracia Trading Suite - 27 Noviembre 2026: Dos Semanas del Libro, el Ancla del Minuto y la Medición de las Zonas Corregidas

**Pedido:** dos semanas después de montar el heatmap y el price ladder, revisar cómo va la recolección del libro y si
ya hay patrones o indicadores útiles para estrategias, con un concepto profesional. Tras el concepto: «Sí, corrígelos»
(los dos defectos hallados).

**Cambios:**
1. **Estudio de 14 días** (13 al 27/11, 23 monedas; sin cambios en las apps), en `OrderFlowData/research/libro/2026-11-27/`:
   - la grabación cubre el 99.8% de los minutos en las 20 monedas que también graba la nube (RUNE, MUBARAK y ALGO, solo
     en el PC: 77 a 84%), y es coherente por dentro y con los trades;
   - el perfil del día anterior y los FVG no aguantan más que un precio al azar del mismo ancho, y la liquidez que espera
     no lo cambia;
   - los muros sostenidos casi nunca se retiran cerca del precio: se retiran lejos (85%) o se consumen, y aguantan menos
     que el azar;
   - el desequilibrio junto al precio predice segundos (0.1 a 0.4 bps), no 15 minutos a 4 horas;
   - AB, BL y LD de Elementos OF no dan dirección contra el azar.
2. **El ancla del minuto** (`book_recorder.py`, `book_store.py` y sus copias en `5.Order_flow/cloud_collector`):
   - cada lado del libro se guardaba desde el precio al abrir el minuto hacia afuera, y si el precio se movía dentro del
     minuto, lo que lo seguía no se grababa hasta el minuto siguiente;
   - ahora cada lado guarda también los cubos que pasan ese precio, al final de cada bloque (`"v": 2` con `"m"`). Los
     lectores de antes leen lo mismo que antes, y los de ahora leen los bloques viejos;
   - los lectores (`book_levels`, `book_heatmap`, `book_measures` y `book_study`) usan `book_store.side_len` y `side_k`.
3. **La medición de las zonas** (`book_study.py`):
   - un FVG terminaba al empezar la vela que lo llenaba, y quedaban fuera justo las llegadas que lo cruzan. Ahora vale
     hasta el final del minuto en que se llena, y después de la primera visita que lo atraviesa no cuenta otra;
   - la diferencia contra el azar se mide tipo por tipo: juntas, la mezcla de tipos la inflaba.
4. **Pruebas:** `book_checks.py` (81) y `book_heatmap_checks.py` (27). Pasan también `book_cloud_checks` (16),
   `book_levels_checks` (16), `book_defense_checks` (21), `book_events_checks` (18), `ladder_checks` (24),
   `journal_checks` (89), `run_checks` (48) y `test_book_reading.py` de App 1 (4).

**IMPORTANTE:**
- **Probado en vivo** con Bybit real, 13 minutos y 7 monedas en una carpeta aparte, contra lo que grabó la suite del
  usuario en los mismos minutos:
  - segundos con un lado sin grabar junto al precio: de 62.4% a 0%;
  - la parte de siempre de cada bloque, igual a la de la suite: los minutos, 84 de 84; los segundos, 70 de 84, y los
    otros 14 son los del proceso de prueba detenido (abajo);
  - el lector de antes lee los bloques nuevos;
  - el peso sube un 6%; la CPU, 1.8% de un núcleo para las 7.
- **Lo grabado hasta el 27/11 queda con el defecto:** cada lado se ve completo solo desde el precio al abrir cada
  minuto. Eso no se recupera.
- **La suite graba así cuando corra este código.** La nube, al desplegar sus dos copias en la rama `deploy` de
  `footprint-collector`. Mientras tanto, lo que baja de la nube sigue con el defecto.
- **Lo que cambia la medición:** los +8 puntos de la primera lectura del 13/11 venían del sesgo de los FVG. Con 13 días
  y 23 monedas: perfil 46.7% contra 47.0% del azar, FVG de 15m 59.8% contra 60.4% y de 1h 68.5% contra 66.8%; tipo por
  tipo, −0.2 puntos.
- **Visto en la prueba, sin corregir:** si el proceso del grabador se detiene más de 1.5 s, el reloj de respaldo toma
  esos segundos con el libro sin los cambios que esperaban en cola. Afecta solo a los segundos, no a los minutos. Pasó
  una vez en el proceso de prueba (unos 5 s).

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Libro completo (13/11)" y `OrderFlowData/research/libro/2026-11-27/`

---

### App 1 - 27 Noviembre 2026: Indicador EMA, y la Cocina Lee lo que Calcula el Gráfico con los Ajustes de la Sesión

**Pedido:** al probar los pasos 1.1 y 1.2, el usuario encontró que:
- el VWAP y el interés abierto se dejaban elegir en el gráfico pero no aparecían en la cocina;
- una zona de liquidaciones elegida en el gráfico no salía en la lista de la vela;
- todo quedaba atado a la vela del clic, también una línea que cambia con cada vela.

Pidió que la cocina tenga todos los indicadores de App 1, con los valores de la sesión, y un indicador EMA con varios periodos a la vez.

**Cambios:**
1. **Indicador «EMA»** (`EMAIndicator.js`, modal `EMASettings.jsx`): hasta 6 líneas, cada una con su periodo (2 a 400), color y grosor. Es la EMA del cierre del backtesting global. En la simulación manual, el 2.º gráfico y el backtesting global.
2. **Un nivel de cualquier indicador como zona** (tipo `ind`): el clic sobre un nivel manda a la cocina lo que dibuja el indicador con los ajustes de la sesión. Sale en la tarjeta como «bajo tu clic · cuenta desde ahora» y entra como zona fija, igual que un dibujo.
3. **Líneas del gráfico** (`p:<clave>`): el VWAP y sus tres bandas por lado sirven en «cierra de un lado», «lejos», «cruza» y «rebota».
4. **«Línea bajo tu clic»:** un clic sobre el VWAP, una EMA o el Alligator ofrece esas cuatro condiciones sin atarlas a la vela.
5. **Series de un panel:** interés abierto, delta de volumen y CVD del gráfico, como «sube o baja en N velas» y «sobre o bajo cero».
   - **Los tres modos del interés abierto, cada uno a su manera** (pedido después): el histograma, «un valor muy grande» (N veces lo típico de las 100 velas anteriores, 3 de fábrica); el acumulado, «sube o baja en N velas»; el flow, «cruza el cero» y «gira» (pasa un máximo y empieza a bajar, o un mínimo y empieza a subir, como el AO).
   - **Los ajustes del modal en el motor:** SMC (longitudes de la estructura, order block e iguales), los sabios de Williams, el Lector VPA, el tramo del Volumen de Respuesta y S&R v2 (velas por lado y % de agrupación) calculan con lo que tiene la sesión.
6. **Marcas:** las señales del Swing Detector como evento.
7. **Aviso:** si un bloque lee un indicador que está apagado, la cocina dice cuál encender.
8. **Pruebas:** `test_kitchen.py` (44), `kitchen.test.mjs` (28) y `ema.test.mjs` (4).

**IMPORTANTE:**
- El backend de App 1 (9000) se recarga solo al llegar el código; hay que recargar su página.
- **La causa de la zona que no salía:** el indicador dibuja las zonas de ahora a lo largo de todo el gráfico, y la cocina buscaba las que había en la vela del clic.
- **Lo que manda la página no se puede probar en el backtesting global:** sale del gráfico, con los ajustes de la sesión. Tampoco los ajustes del modal: allá cada elemento va con los de su regla.
- **Falta para «todos los indicadores con los valores de la sesión»:**
  - los ajustes que no tienen equivalente en el motor: el FVG (el modal mide en % y el motor en ATR), las longitudes del Alligator, los Rangos y los patrones de vela;
  - las marcas de Double Top/Bottom, Rejection, Volumen de Respuesta y Lector VPA con los ajustes de la sesión;
  - AO, AC, Gator y MFI como series;
  - el indicador EMA en la suite.
- **Probado en pantalla** en una copia aislada con BTC 15m desde el 01/01/2023: las tres EMA y su modal, el clic sobre la zona de liquidaciones, el clic sobre la EMA 200 y una banda del VWAP, y una estrategia con el interés abierto y un cruce de la banda (4 señales).
- **Sin ver en pantalla:** los tres modos del interés abierto y los ajustes del modal (solo con las pruebas), el Swing como marca, el aviso del indicador apagado, la fecha oculta con estos bloques, el 2.º gráfico y el backtesting global con el EMA.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Lo que calcula el gráfico (27/11)"

---

### App 1 + Altagracia Trading Suite - 27 Noviembre 2026: Motor 9, la Segunda Revisión de la Galería de Order Flow

**Pedido:** el usuario volvió a revisar la galería 4 con el motor 8: 114 Sí, 5 No y 1 No sé de 120. Los nueve elementos
del motor 8 quedaron con sus casos en Sí. De los No salieron tres propuestas, medidas antes, y un arreglo de las
imágenes (O-43). Dijo «Sí a todo, y sobre la gran orden: déjala como está, tomando en cuenta las verdaderas órdenes
grandes, no la suma de muchas».

**Cambios:**
1. **Motor 9** (`of_elements.py`; el indicador de App 1 y el de la suite piden al backend):
   - el barrido real, además de su umbral: en las celdas de la orden y 5 a cada lado, su lado suma al menos el doble que
     el contrario;
   - la absorción: la vela de la señal con la forma del rechazo, su mecha del lado del nivel de un tercio del rango o
     más, o la otra de 5% o menos;
   - el Exhaustion Print, solo en un swing: hace el máximo o el mínimo de 5 velas (no los dos) y las 2 siguientes no lo
     alcanzan. Se conoce al cerrar la segunda;
   - la orden grande no cambia: la mayor orden agresiva de un solo instante, no la suma de muchas.
2. **Las velas que confirman, en el día siguiente:** `detect` carga el día siguiente si esas velas ya cerraron, y la
   cocina vuelve a detectar un bloque de días hasta conocerlas. Los setups («Evaluar») no pedían una vela de más: ahí la
   VA abandonada de la última vela de un tramo antes faltaba, y ahora sale.
3. **Imágenes (O-43):** el marco de cerca del barrido real y de la orden grande, en las celdas enteras de la orden.
4. **Galería 4:** los tres, corridos y capturados otra vez con el motor 9, y los 4 casos de la orden grande con el marco
   nuevo. Las velas que ya eran caso conservan la marca del usuario.
5. **Pruebas:** `test_motor9.py` (11) y `test_motor8.py`, al día.

**IMPORTANTE:**
- **En main desde el 29/11** (PR #90, con los motores 10 y 11). Hay que reiniciar el backend de App 1 (9000) y recargar
  su página; la suite se reinicia sola.
- **Corridas que quedan fuera:** solo las que usan el barrido real, la absorción o el Exhaustion Print. El caché de los
  elementos de cada fase se arma otra vez (BTC 15m, fase 1, unos 4 minutos).
- **Medido en BTC 15m, fase 1:** barrido real de 6,750 a 3,782; absorción de 4,020 a 2,835; Exhaustion Print de 6,552 a
  651. Ningún otro elemento cambió.
  - Lo medido para las propuestas daba 3,769, 2,835 y 684. En el barrido real, 13 más: velas sin color, que la medición
    no contaba. En el Exhaustion Print, 33 menos: velas que hacen el máximo y el mínimo a la vez, que la regla deja fuera.
- **El Exhaustion Print se conoce dos velas después:** su voto cae en la vela que lo confirma, y el stop de la vela del
  elemento cubre desde la suya. Detectado en tramos de un día da lo mismo que de una vez.
- **Pruebas:** todas las del backend, 1,039 pasan y fallan las 13 de siempre; en la página, 47 de 48 archivos (falla
  `liquidations.test.mjs`, como desde el 13/11); en la suite, `run_checks.py`, 48 de 48.
- **Falta:**
  - que el usuario mire en la galería 4 los 7 casos nuevos y los 4 de la orden grande con el marco nuevo;
  - el Thin Print 3823 y la recarga 593 y 2072, que conservan la marca de antes de rehacer sus imágenes;
  - las galerías 3 y 5;
  - la guía de order flow (`GUIA_ELEMENTOS_ORDER_FLOW.pdf`) describe el barrido real, la absorción y el Exhaustion Print
    del motor 8.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 9", y
`pruebas_backtesting/revision_visual/G4_RESPUESTAS.md`, sección 6

---

### App 1 + Altagracia Trading Suite - 26 Noviembre 2026: Motor 8, lo que Decidió el Usuario en la Galería de Order Flow

**Pedido:** el usuario revisó la galería 4 del protocolo de pruebas (order flow): 96 Sí, 14 No y 14 No sé. Cada caso se
revisó con las celdas de su vela (`pruebas_backtesting/revision_visual/G4_RESPUESTAS.md`): sin fallos del motor. Salieron
once propuestas, medidas antes, y tres cosas de las imágenes. El usuario dijo «Todas pero Delta Tail B. Absorción como
dices, pero que se pueda ver en hasta 50 velas y que sea configurable por el usuario».

**Cambios:**
1. **Motor 8 de los elementos de order flow** (`of_elements.py`; el indicador de App 1 y el de la suite piden al backend):
   - Exhaustion Print y Volume Decline, en el extremo hacia donde fue el precio (máximo o mínimo de 5 velas);
   - Delta Tail B: la mecha donde empieza la vela, la mitad de su rango o más, con el cuerpo a favor y la mecha en contra;
   - Delta Divergence sin la vela que envuelve a las anteriores; Inverse Imbalance con el cierre de su lado;
   - Sequencing y Vertical Liquidity con el agresor ganándole al otro lado; Acumulación/Distribución con el pasivo al
     menos el doble;
   - **absorción en varios intentos** (la idea del usuario): un segundo intento en el mismo nivel, con mucho volumen
     agresivo y sin un cierre más allá, en las N velas siguientes al primero; la señal va en contra. N es 10 de fábrica y
     se elige de 1 a 50 en el modal de Elementos OF y en el probador;
   - la recarga, una franja por celda; el ratio de extremos, fuera de las listas (también de la cocina de estrategias,
     que llegó a main el mismo día y queda con 30 Elementos OF).
2. **Imágenes de la galería (O-42):** el barrido real y la orden grande con su imagen de cerca, y el Thin Print y la
   recarga con un marco por celda.
3. **Galería 4:** los nueve elementos que cambiaron, corridos y capturados otra vez con el motor 8 (en la absorción, un
   marco en la celda de cada intento). Las velas que ya eran caso conservan la marca del usuario.
4. **Pruebas:** `test_motor8.py` (13) y las que ya había, al día; en la página y en la suite, las suyas.
5. **La guía de order flow** (`1.Altagracia_Crypto_Backtester/Backtester/GUIA_ELEMENTOS_ORDER_FLOW.pdf`, 65 páginas),
   rehecha el mismo día a pedido del usuario:
   - las reglas del motor 8 y sus señales, y 30 elementos (el ratio de extremos salió);
   - lo que salió de la galería en cada ficha, y la marca del usuario al pie de cada caso, o que es un caso nuevo;
   - los casos nuevos de los nueve que cambiaron y las imágenes corregidas.

   Generador: `OrderFlowData/research/guias_elementos/2026-11-26/` (`marcas.py` lee las marcas; las otras cuatro guías
   siguen con el del 25/11).

**IMPORTANTE:**
- **En main desde el 26/11.** Hay que reiniciar el backend de App 1 (9000) y recargar su página; la suite se reinicia
  sola. La guía rehecha llegó a main después, en otro PR.
- **Corridas que quedan fuera:** solo las que usan uno de los nueve elementos que cambiaron. El caché de los elementos de
  cada fase se arma otra vez (BTC 15m, fase 1, unos 4 minutos).
- **Delta Tail B, con su umbral medido:** sola marcaba un tercio de las velas, y un umbral relativo sacaba casos que el
  usuario quiere. Con la mecha de la mitad de la vela: 14,540 señales (11%), y sus seis casos quedan como los ve.
- **Medido en BTC 15m, fase 1:** Sequencing de 6,221 a 354; Delta Tail de 1,720 a 14,540; absorción 4,020 con 10 velas
  (5,078 con 50); los demás cambian poco. Ningún otro elemento cambió.
- **La recarga por celda** no cambia las señales ni la zona del probador, que ya juntaba las celdas de la vela.
- **Falta:** que el usuario mire los casos nuevos de la galería 4 (y los 16 de las imágenes corregidas), y las galerías
  3 y 5.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 8", y
`pruebas_backtesting/revision_visual/G4_RESPUESTAS.md`

---

### App 1 - 26 Noviembre 2026: Zonas y Order Flow en la Cocina de Estrategias (paso 1.2 de la central)

**Pedido:** el paso 1.2 de la central: que la capa de zona de la cocina funcione, con las zonas elegidas en el gráfico de las dos maneras ya decididas, y los bloques de order flow.

**Cambios:**
1. **Capa 2 · Zona:** un clic en una vela lista las zonas que cuentan en ella, la del clic primero:
   - soportes y resistencias, FVG abiertos, order blocks y zonas de liquidaciones;
   - cada una se suma como «Todas» (todas las de su tipo: una regla, que después se puede probar) o «Solo esta» (esa franja fija, para la simulación manual);
   - un rectángulo o una línea horizontal dibujados aparecen en «Tus dibujos» y se suman como zona fija;
   - un perfil de rango fijo del gráfico aparece en «Tus VP fijos» (pedido después, el mismo día): su POC, su VAH, su VAL y su área de valor se suman como zona fija, desde esa lista o con un clic sobre su línea.
2. **Lo que pide la capa:** que el precio quede a 0.5 ATR o menos de alguna de sus zonas, o que la toque, mirado mientras se junta el paso 1 o en la señal.
3. **Dos eventos para los pasos:** «el precio llega a la zona» y «rechazo en la zona» (la toca y cierra fuera, del lado del trade).
4. **Order flow:** los 31 Elementos OF como eventos y dos estados, «Delta de la vela» y «CVD de N velas», en las monedas con almacén de trades. Se detectan en segundo plano: la pantalla dice «leyendo los trades de este tramo» y sigue respondiendo.
5. **En el gráfico:** la fila «Zona» bajo las velas, la zona fija siempre dibujada y las de un tipo resaltadas mientras su elección está abierta.
6. **Ficha de la zona** con su imagen nueva, y la ficha general con las tres capas.
7. **Pruebas:** `test_kitchen.py` (35), `kitchen.test.mjs` (25) y dos más en `levels.test.mjs` (56). Todas las del backend de App 1: 1,014 pasan y fallan 13, las mismas que en main sin este cambio (11 de `tests/audit/test_oraculo_a_casos.py` y las 2 de siempre).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. Llega a la app del usuario al unir esta rama a main.
- **Un solo motor:** cada zona sale de la función del probador (el swing y el FVG, `smc.py`, `liq_sweeps.py`), y el order flow, de `of_elements.detect` con sus valores de fábrica.
- **Los soportes y resistencias son los de S&R v2:** una prueba corre el indicador del navegador y compara nivel por nivel. La cocina cuenta todos los niveles vigentes; el indicador dibuja los 5 más cercanos por lado.
- **Sin futuro:** una zona cuenta desde la vela que abre cuando ya se conoce y deja de contar en la vela que la termina. Un dibujo cuenta desde que se suma, no hacia atrás. Dos pruebas comparan las zonas y el order flow con 900 velas y con 1,200.
- **Un nivel de un VP fijo:**
  - es el que tiene calculado el indicador a la hora simulada, solo con las velas ya ocurridas;
  - como un dibujo, cuenta desde que se suma y con el precio de ese momento: si el perfil cambia después, la zona no;
  - la lista muestra los perfiles que dibuja el gráfico del marco a la vista.
- **La cocina conoce las zonas nacidas en las velas que recibe:** unos 45 días en 15m, 76 en 1h y 216 en 4h. Un nivel más viejo que eso no entra.
- **El order flow queda en memoria:** al reiniciar el backend se detecta otra vez. En BTC tarda unos 2.5 s la primera vez en 15m y 1h, y 14 s en 1m.
- **Probado en pantalla** en una copia aislada con BTC desde el 01/01/2023, en 15m, 5m y 1h: las dos maneras de sumar una zona, el rechazo como paso, un Elemento OF como paso (30 señales en 5m), el aviso de order flow, un rectángulo dibujado, el menú de S&R v2 y la fecha oculta. El VP fijo, en 15m: la lista, el POC y el área de valor sumados (pasan a «vigente» al avanzar una vela) y el clic sobre la línea del POC.
- **Sin ver en pantalla:** el panel en ventana aparte, los estilos Oscuro, Personalizado y Muhammad, 1m y 4h, una moneda sin almacén, una línea horizontal dibujada y un VP fijo con la fecha oculta.
- **Lo que todavía no hace** (pasos 1.3 y 1.4): no avisa al reproducir, no dibuja la caja de la señal, no abre órdenes y no pasa la estrategia al backtesting global.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)", "Zonas" y "Order flow", y `docs/PLAN_CENTRAL_ESTRATEGIAS.md`

---

### App 1 - 26 Noviembre 2026: Cocina de Estrategias en la Simulación Manual (paso 1.1 de la central)

**Pedido:** tras aprobar el prototipo 4, el usuario preguntó si el aspecto del prototipo era el definitivo y dijo que le gusta más el de App 1, «más rico» y con gráficos «más agradables». Después pidió fichas con imágenes claras de cómo funcionan el contexto, los pasos y el gatillo, desplegables con un clic, y construir la cocina.

**Cambios:**
1. **Pestaña «Cocina»** en el panel derecho de la simulación manual, junto al Observador. Abre en blanco. El gráfico es el de App 1, con sus indicadores y el estilo elegido.
2. **Se llena desde el gráfico:** un clic en una vela lista lo que se cumple ahí (los eventos de esa vela y los estados vigentes), cada uno con su botón.
   - Lo de una misma vela va al mismo paso; lo de una vela posterior, a un paso después, con su plazo.
   - Un clic sobre un nivel abre el menú de siempre, que suma «Usar en la estrategia».
3. **Capas:** contexto (lo que ya venía pasando) y gatillo por pasos, hasta 4. Cada paso pide «todos», «al menos N» o «cualquiera», en N velas.
4. **Responde enseguida:** cada bloque dice cuántas veces se cumple en las últimas 1,000 velas cerradas. Bajo las velas va una fila por capa, pintada donde se cumple, con un triángulo en cada señal. En la vela elegida dice si la estrategia entra, si está a punto y qué falta.
5. **Fichas con imagen,** una por capa, que se despliegan con «¿Cómo funciona?»: cómo se arma una estrategia, cómo se llena, contexto, zona, gatillo y qué es un paso.
6. **Además:** la frase que se arma sola, el buscador de bloques y el guardado por versiones.
7. **Motor** (`backend/kitchen.py`): 42 bloques. Cada evento sale de la misma función del probador de reglas, con sus valores de fábrica: un bloque de la cocina y un elemento del backtesting global son el mismo cálculo.
8. **Pruebas:** `test_kitchen.py` (16) y `kitchen.test.mjs` (15).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. Llega a la app del usuario al unir esta rama a main.
- **Sin futuro:** la página manda solo velas ya cerradas en la hora simulada, y cada evento cuenta en la vela con que se conoce. Una prueba compara cada bloque con 900 velas y con 1,200.
- **Lo que todavía no hace** (pasos 1.3 y 1.4): no avisa al reproducir, no dibuja la caja de la señal, no abre órdenes y no pasa la estrategia al backtesting global. Las zonas y los bloques de order flow llegaron después, el mismo día (entrada de arriba).
- Solo con la pestaña abierta: al cambiar de pestaña el borrador se conserva, pero las filas salen del gráfico.
- `MiniChart` suma el clic en una vela, el tono de las filas y la vela resaltada, todo opcional: sin la cocina nada cambia.
- **Probado en pantalla** en una copia aislada con BTC desde el 01/01/2023, en 15m y 1h: las fichas, una estrategia de dos pasos (7 señales en 15m), el guardado, «Una vela más», el cambio de marco y de pestaña. Sin errores en la consola.
- **Sin ver en pantalla:** la fecha oculta, el panel en ventana aparte y los estilos Oscuro, Personalizado y Muhammad.
- La cocina sirve para armar y mirar. Lo que valida una estrategia es el backtesting global.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "COCINA DE ESTRATEGIAS (26/11/2026)" y `docs/PLAN_CENTRAL_ESTRATEGIAS.md`

---

### App 1 - 26 Noviembre 2026: Botón «Una vela más» en la Simulación Manual

**Pedido:** al probar el prototipo de la central de estrategias, el usuario usó su botón «Una vela más» y pidió tenerlo en App 1, que no tenía cómo avanzar de a una vela.

**Cambios:**
1. **Botón** en el encabezado de la simulación manual, después de "Detener": avanza hasta el cierre de la vela del marco a la vista y queda en pausa. Si estaba reproduciendo, pausa primero.
2. **Reloj** (`TimeController.stepCandle`): con la hora justo en un cierre avanza una vela entera; no pasa del final de los datos.
3. **Órdenes:** se revisan con todas las velas cerradas en el tramo, como en un tick. Ninguna se salta.
4. **Pruebas:** `clock.test.mjs` suma 5 (33).

**IMPORTANTE:**
- Basta recargar la página de App 1: no cambió el backend.
- Usa la clase de los botones de reproducir y detener: no hay CSS nuevo.
- Sin atajo de teclado.
- **Visto en pantalla** el mismo día, en la copia aislada de la cocina: en 15m avanzó de 12:00 a 12:15 y a 12:30, y quedó en pausa.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REPRODUCCIÓN LIGERA", "«Una vela más» (26/11)"

---

### Central de Estrategias - 25 y 26 Noviembre 2026: Concepto y Cuatro Prototipos (sin Código en las Apps)

**Pedido:** una central para armar estrategias de forma visual, con bloques y capas, a partir de los indicadores que ya existen. Primero el concepto, sin codificar; después, prototipos para decidir. El usuario decidió empezar en la simulación manual de App 1, como una «cocina» en blanco donde se diseñan las estrategias nuevas que después pasan al backtesting global.

**Cambios:** ninguno en el código de las apps.
1. **Plan:** `docs/PLAN_CENTRAL_ESTRATEGIAS.md`, con el pedido, lo decidido, los principios, los prototipos, las etapas y las decisiones pendientes.
2. **Cuatro prototipos** en un lienzo privado del usuario (https://claude.ai/artifact/9g6JfDANvRWKeP2XWEGDAL), con velas reales de BTC de 1 hora y los detectores de App 1, solo leyendo:
   - 1 y 2: el editor por carriles con bloques tipados (estado, evento, zona) y las zonas elegidas en el gráfico;
   - 3: la cocina dentro de la simulación manual, con reproducción, «¿qué hay en esta vela?», pasos, avisos y «¿entra aquí?»;
   - 4: la misma cocina con todo elegible sobre el gráfico: zonas como bandas con borde, marcas de dos letras sobre las velas, líneas y volumen.
3. **Fuentes y pruebas** de los prototipos 3 y 4: `OrderFlowData/research/central_estrategias/2026-11-25/`.

**IMPORTANTE:**
- **Decidido por el usuario:** carriles en vez de cables; pasos que no son solo secuencia; todo se elige sobre el gráfico; la distribución con el gráfico grande y el panel a la derecha (tres columnas, no).
- **Lo que su prueba mostró:** juntar en un solo paso lo visto en velas distintas no da señales. Por eso cada bloque va al paso de la vela de donde se tomó.
- El motor de los prototipos es una versión simplificada dentro de la página, no el del probador.
- **El paso 1.1 se construyó el 26/11,** con su visto bueno (entrada de arriba). En App 1 la cocina se ve como App 1: el aspecto de los prototipos es solo de los prototipos.

**Ver:** `docs/PLAN_CENTRAL_ESTRATEGIAS.md`

---

### App 1 + Altagracia Trading Suite - 25 Noviembre 2026: Guías de Elementos con Imágenes Reales, el Consolidado con el Motor 7 y el Registro en Vivo en las 50 Monedas

**Pedido:** tres cosas tras el consolidado:
- corregir el registro en vivo, que vigilaba 43 de las 50 monedas («sí, corrígelo»);
- correr con el motor 7 las estrategias que faltaban y poner sus cifras en el informe;
- un PDF explicativo por familia de elementos, según lo que salió de las galerías, y rehacer los de order flow y VPA con
  imágenes reales de cada elemento.

**Cambios:**
1. **El registro en vivo** (`rule_tester.py` y `measures.py` de App 1):
   - la ruta del caché de velas va junto al archivo, no relativa a la carpeta de trabajo;
   - desde la carpeta de la suite salen las 50 monedas;
   - pruebas: una más en `test_new_coins.py` y en `rule_checks.py` (53).
2. **El motor 7 en el consolidado:**
   - la B5, la ruptura con volumen y la Ruptura de caja (también la de solo cortos), repetidas con el motor 7 en las
     fases ya vistas;
   - por script y sin guardar corridas (`OrderFlowData/research/consolidado/2026-11-25/motor7/`);
   - el PDF del consolidado quedó al día.
3. **Cinco guías de elementos** en `1.Altagracia_Crypto_Backtester/Backtester/` (152 páginas):
   - `GUIA_ELEMENTOS_VELAS_PATRONES_CAJAS.pdf`, con 15 elementos;
   - `GUIA_ELEMENTOS_VPA.pdf`, con 10;
   - `GUIA_ELEMENTOS_WILLIAMS_SMC.pdf`, con 7;
   - `GUIA_ELEMENTOS_ORDER_FLOW.pdf`, con 31 (rehecha el 26/11 con el motor 8: 30; ver la entrada del motor 8);
   - `GUIA_ELEMENTOS_PERFIL_LIQUIDACIONES.pdf`, con 6.

   Cada ficha dice cómo lo calcula la app hoy, qué mirar, sus parámetros de fábrica, qué salió de la galería y lo medido.
   Trae dos o tres casos reales de la galería del protocolo; en order flow, con el footprint en las celdas del elemento y
   de cerca. Generador: `OrderFlowData/research/guias_elementos/2026-11-25/guias.py`.

**IMPORTANTE:**
- **El registro llega a la suite al unir esta rama a main** y poner al día su carpeta; la suite se reinicia sola al
  abrirla. Las 7 de siempre empiezan en el primer cierre de 4 horas que vea, y lo registrado en las 43 vale.
- **Con el motor 7 ningún veredicto cambia** (R por trade; las 7 de siempre · las 43 nuevas):

| Regla | Fase 1 | Fase 2 | Fase 3 |
|---|---|---|---|
| B5 | +0.193 (pasa) · +0.048 | +0.205 (pasa) · +0.067 | −0.036 · −0.008 |
| Ruptura con volumen | +0.194 · +0.065 | +0.216 · +0.208 | +0.007 · +0.028 |
| Ruptura de caja | +0.300 · +0.139 | +0.264 · +0.133 | −0.069 · +0.048 |

- La B5 sigue siendo la única que pasa la fase 2, en las 7 de siempre, y cae en la 3.
- **Las guías anteriores siguen en su lugar:** la de pruebas de order flow del 10/11, con los 91 setups y la lista de
  chequeo, y la del VPA del 22/11, con el tutorial y el informe de reglas.
- **Las galerías 3 a 5 siguen sin revisar:** sus fichas dicen lo que aclaró el protocolo de pruebas.
- Las imágenes son de la galería (BTC, fase 1, copia aislada); los elementos que cambió el motor 7 traen casos del
  motor 7.

**Ver:** los PDF.

---

### App 1 + Altagracia Trading Suite - 25 Noviembre 2026: Nuevo Consolidado de Estrategias, con un Esquema de Cada Una

**Pedido:** un consolidado nuevo de las estrategias probadas, en PDF. Debía traer imágenes claras de cómo funcionaría cada una, con énfasis en lo que sí funciona, y explicar:
- los controles (azar, tramo);
- por qué cada corrida sesga más los resultados;
- las fases con sus partes y la puerta.

**Cambios:** ninguno en el código de las apps.
1. **`1.Altagracia_Crypto_Backtester/Backtester/CONSOLIDADO_ESTRATEGIAS_2026-11-25.pdf`** (26 páginas):
   - el mapa de las 35 ideas probadas, con hasta qué fase llegó cada una;
   - el método: las fases con sus tramos y la puerta, los tres controles con un esquema y cómo se lee la ventaja;
   - un gráfico de cuánto gana la mejor regla por puro azar según cuántas se prueben;
   - lo que sí funciona;
   - una ficha con su esquema por estrategia, y las compras desde el scanner y el pump.
2. **El generador:** `OrderFlowData/research/consolidado/2026-11-25/consolidado_v2.py`, con `graficos.py`. El consolidado del 24/11 sigue en su lugar.

**IMPORTANTE:**
- **Hallado al prepararlo: el registro en vivo de Impulso, FVG nuevo y B1 vigila 43 monedas y no las 50 del plan.**
  - Le faltan las 7 de siempre: BTC, ETH, SOL, ARB, GALA, SUI y TRX.
  - La causa: `rule_tester.base_symbols()` de App 1 busca `backtesting_cache` con una ruta relativa, y el servidor de la suite no corre desde la carpeta de App 1.
  - Se corrigió después, el mismo día (entrada de arriba). Lo registrado en las 43 vale.
- **Las cuentas del informe:**
  - el registro del probador tiene 2,013 corridas, de 192 reglas distintas;
  - las 8 búsquedas genéticas probaron 4,823 reglas, todas sobre la fase 1;
  - con 300 trades por regla, la mejor de 192 reglas sin ventaja muestra +0.25 R por trade por puro azar, y la mejor de 4,823, +0.34 R. Es lo que mostraban las mejores.
- **El motor 7 no se había repetido** en la B5, la ruptura con volumen ni la Ruptura de caja. Se repitió después, el
  mismo día, y el PDF quedó con esas cifras (entrada de arriba).
- **DX en vivo al 25/11:** 88 trades y −0.04 R por trade (de −0.34 a +0.26).

**Ver:** el PDF.

---

### Altagracia Trading Suite + App 1 - 25 Noviembre 2026: Las Reglas de App 1 en las Monedas del Scanner (parte 4 del concepto de compras)

**Pedido:** tras ver que H1 y H3 no pasan la fase 2, el usuario aceptó probar si las reglas del registro en vivo rinden más en las monedas del scanner («Sí, pruébalo»).

**Cambios** (fuera del repositorio, en `OrderFlowData/research/scanner/historia/`):
1. **Fijado antes de mirar** en `docs/PLAN_SEGUIMIENTO_SCANNER.md`, «Parte 4, primer paso»:
   - las tres reglas exactas del registro (`rule_watch.RECORDS`), con el probador de App 1;
   - cada trade según la moneda al decidir: en el scanner (En juego o Tendencia), candidata sin lista o fuera;
   - el criterio, y que la fase 2 solo se mide para la regla que pase la 1.
2. **El OI de 4 horas** de las 828 monedas, también de las cerradas (`oi_hist.py`), para B1. El probador lee el OI, el funding y su carpeta de trabajo de la historia: las carpetas de App 1 no se tocan.
3. **`reglas.py`:** las reglas sobre las velas de 4 horas de la historia, y cada trade con el scanner reconstruido.

**IMPORTANTE:**
- **Comprobado:**
  - sobre la historia dan los mismos trades que sobre las velas de App 1: 748 de 748 en 5 monedas, B1 incluida;
  - el OI bajado es igual al de App 1.
- **Fase 1 (2023), 31,757 trades: ninguna pasa.** R por trade después del costo:

| Regla | En el scanner | Candidatas sin lista | Diferencia |
|---|---|---|---|
| Impulso | 4,270 trades, +0.05 ± 0.16 | 992, +0.04 ± 0.18 | +0.02 ± 0.18 |
| FVG nuevo | 5,274, −0.01 ± 0.14 | 2,041, +0.03 ± 0.20 | −0.04 ± 0.16 |
| B1 | 2,025, −0.08 ± 0.12 | 275, +0.04 ± 0.28 | −0.12 ± 0.23 |

- **No hay fase 2:** esta prueba no la tocó.
- **Lo que queda:** ni las hipótesis de la historia ni estas reglas sacan una compra del scanner. El scanner dice qué monedas se mueven, no hacia dónde.
- No cambió el código de las apps.

**Ver:** `OrderFlowData/research/scanner/historia/resumen.md` y `docs/PLAN_SEGUIMIENTO_SCANNER.md`, «Parte 4»

---

### Altagracia Trading Suite - 25 Noviembre 2026: La Historia del Scanner, Fases 1 y 2 (parte 3 del concepto de compras)

**Pedido:** con el seguimiento en main, el usuario eligió «La historia»: reconstruir el scanner de 2023 a 2026, también con las monedas ya cerradas, para tener miles de hallazgos en mercados distintos. Tras la fase 1 eligió las hipótesis H1 y H3 para la fase 2 («H1 y H3»).

**Cambios** (fuera del repositorio, en `OrderFlowData/research/scanner/historia/`):
1. **Fijado antes de mirar** en `docs/PLAN_SEGUIMIENTO_SCANNER.md`, «Parte 3»:
   - el universo, sin sesgo de supervivencia;
   - los datos;
   - lo que no se puede reconstruir: el libro, Rápidos y el OI;
   - las fases de App 1.
2. **Datos:** velas de 15 min y funding de las 828 monedas de cripto e innovación, también las 312 cerradas (`descarga.py`, en `OrderFlowData/scanner_history`).
3. **El scanner reconstruido:** las medidas de `scanner.py` sobre toda la historia (`replay.py`) y las listas vuelta a vuelta, con los hallazgos y el control de la parte 1 (`fase.py`). También los elementos del probador de App 1 (`elementos.py`) y el informe (`informe.py`).
4. **Las hipótesis, fijadas antes de reconstruir la fase 2** (plan, «Las hipótesis de la fase 2»; `hipotesis.py`):
   - **H1:** ir en contra de los hallazgos con 10 ATR de 1 h o más a favor en 24 h;
   - **H3:** seguirlos con un canal gaussiano de 15 min en contra en la hora anterior;
   - **la apuesta:** objetivo y stop a 2 ATR de 1 h, 24 h como mucho y 14 bps de costo;
   - **pasan** si son positivas con margen y le ganan con margen a la misma apuesta sin la condición. El margen agrupa los trades por semana.

**IMPORTANTE:**
- **Comprobado contra el scanner en vivo:**
  - las medidas coinciden en el 99.3 % al 100 % de 1,260 filas;
  - en las listas, encuentra el 98 % de En juego sin las monedas de la suite ni el libro. La historia incluye cerca de un tercio más de miembros: las de libro caro.
- **Fase 1 (2023):** 25,192 hallazgos y 69,720 controles.
  - Se mueven más y antes que el control, sin dirección: la carrera a 2 ATR sigue en el 49.6 % contra el 51.3 %.
  - Los elementos dan estructura (32 de 127 pruebas, contra 5.8 del azar), pero de 2 a 6 puntos, del orden del costo.
  - Con la regla exacta, H1 daba +0.32 ± 0.40 ATR por trade y H3 +0.03 ± 0.20: ya en la fase 1 el margen tocaba el cero. La cuenta rápida anterior (+0.53 ATR en H1) no tenía margen, y dejaba fuera los trades que tocan los dos niveles en la misma vela o ninguno.
- **Fase 2 (2024 a mitad de 2025), medida una vez:** 50,545 hallazgos en 622 monedas. **Ninguna pasa, y no hay fase 3:**

| | Trades | Acierto | Después del costo (ATR) | Contra sin la condición |
|---|---|---|---|---|
| H1 | 511 | 50.0 % | −0.11 ± 0.37 | +0.03 ± 0.37 |
| H3 | 2,288 | 50.9 % | −0.07 ± 0.16 | −0.02 ± 0.17 |

- **Lo que queda:** el scanner encuentra monedas que se mueven más y antes, pero no dice hacia dónde. Una compra basada en él necesita otra hipótesis, fijada con la fase 1 y medida en la 2.
- No cambió el código de las apps.

**Ver:** `OrderFlowData/research/scanner/historia/resumen.md` y `docs/PLAN_SEGUIMIENTO_SCANNER.md`, «Parte 3»

---

### App 1 - 25 Noviembre 2026: El Trade Elegido de Order Flow con su Footprint, y las Galerías 3 a 5 con lo que Faltaba

**Pedido:** en la galería 3 del protocolo de pruebas, al 2.º sabio le faltaba el AO. El usuario pidió revisar qué otras
imágenes no traían los indicadores que hacen falta para juzgar y corregirlas de una vez. Después aceptó llevar a la app
lo que faltaba en el order flow («Sí, hazlo»).

**Cambios:**
1. **Galerías 3 a 5** (solo las capturas, O-38):
   - el 1.º y el 2.º sabio, con el panel del AO;
   - el order flow, con el footprint en las celdas con que se calcula cada elemento, sus Elementos OF, el volumen y la
     tabla de la vela;
   - en los 16 elementos de celdas, una imagen de cerca con las cifras y un marco en las del elemento;
   - al pie, el valor contra su umbral;
   - el regreso, el fallo y el extremo del valor, con el área de valor entera.
2. **En la app, el trade elegido de una regla de order flow (O-39):** con «Ver en el gráfico lo que usó la regla»:
   - enciende el footprint y los Elementos OF de la regla;
   - el footprint va con el step de análisis del día de la señal (`ofStep` del contexto, `of_elements.day_step`) y, en
     las reglas de desequilibrios, con los del elemento;
   - el tope de 200 niveles es por vela (`step_cap=candle`): una vela ancha ya no sube el step de todas;
   - al desmarcar la casilla vuelve lo guardado.
3. **O-41:** desde el motor 6 la ventana no abría la corrida de la dirección (`&run=`), tampoco al abrir otra moneda
   desde «Todas»: el id termina en 4 cifras hexadecimales. Corregido (`isRunOf`).
4. **Pruebas:** `ruletester.test.mjs` (17), `test_trade_context.py` (7) y `test_footprint_rules.py`, una más cada una.

**IMPORTANTE:**
- **En main desde el 25/11,** junto con el motor 7 (lo pidió el usuario).
- Reiniciar el backend de App 1 (9000) y recargar su página.
- Sin `step_cap` el footprint queda como antes: la suite conserva su step parejo.
- **Probado en pantalla** con la copia aislada y el Zero Print, trade 559. Antes, las 162 velas salían con celdas de 2.5 en
  vez de 2. Ahora 161 van con 2 y la única ancha, con 4.
- Las marcas de las galerías siguen: cada caso conserva su clave.
- **Después, con el tope por vela:** los 8 casos del order flow con las celdas agrandadas se capturaron otra vez. Quedan 4
  agrupados en múltiplos redondos (hueco 526, apilado 773, Volume Imbalance 843 y 1264): la vela misma de la señal pasaría
  de 200 niveles. El pie lo dice.
- **Pendiente (O-40):** el Historial lista solo las 200 corridas más recientes de cada moneda.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", «Los de order
flow (25/11, O-39…)», y `pruebas_backtesting/REGISTRO.md`, punto 12

---

### App 1 + Altagracia Trading Suite - 24 Noviembre 2026: Motor 7, lo que Decidió el Usuario en la Galería del Lector VPA

**Pedido:** el usuario revisó la galería 2 del protocolo de pruebas (Lector VPA): 16 Sí, 12 No y 4 No sé. Casi todos los
"No" tenían la misma causa: la app medía el volumen contra lo normal de su hora, y el usuario lo comparaba con las velas
de al lado. Se le hicieron siete propuestas, medidas antes (`pruebas_backtesting/revision_visual/G2_RESPUESTAS.md`), y las
aceptó todas. Después juzgó el caso 2 del esfuerzo sin resultado: esa vela grande tuvo resultado. Y pidió que el medidor
la lea igual.

**Cambios:**
1. **Lector VPA del motor 7**, en `vpa.py` y `vpa.js`, iguales al bit:
   - el volumen alto de los elementos lo es también frente a las 20 velas anteriores;
   - el esfuerzo sin resultado no cuenta en una vela ancha ni tras ella;
   - el medidor lee la vela ancha con volumen alto como esfuerzo con resultado, no sin él. En las demás velas no cambia;
   - la prueba de poco volumen va solo dentro de una caja del Régimen y tras un frenado o un clímax de su lado;
   - el frenado o techo pide media vela de mecha;
   - el retroceso pide una vela en contra antes de la que confirma;
   - dos elementos nuevos: **esfuerzo con resultado** (QV), la vela ancha con volumen alto, y **el medidor gira** (QG).
2. **También cambian:**
   - en la salida VPA, los avisos que leen esos elementos y el del medidor;
   - el cruce del umbral y el filtro del medidor;
   - la lectura VPA del Observador, que pasa a la versión 2.
3. **Galería:**
   - los elementos que cambiaron o son nuevos traen casos nuevos, con el panel del lector más alto y sus cifras al pie
     (O-37);
   - todos los casos del lector se capturaron otra vez con el medidor nuevo; cada vela que ya era caso conserva la marca
     del usuario.
4. **Pruebas:**
   - `test_motor7.py` (17) y `test_vpa.py`, al día;
   - la paridad `vpa.parity.test.mjs` (12);
   - con las velas reales de BTC 4h, el navegador y el backend dan los mismos 2,037 elementos.

**IMPORTANTE:**
- **En main desde el 25/11,** como el resto del motor 7.
- **Corridas que quedan fuera:**
  - las que usan un elemento del lector, salvo la ruptura sin volumen;
  - las que usan el filtro del medidor, también el ripple de la ruptura con volumen;
  - las que usan la salida VPA, salvo con solo el esfuerzo que se agota.
- **Medido en BTC 4h, fase 1:**
  - el esfuerzo sin resultado pasa de 197 a 25 y la prueba de poco volumen, de 430 a 10;
  - el frenado, de 75 a 30, y el clímax, de 44 a 18;
  - el esfuerzo con resultado da 1,066 y el medidor que gira, 183;
  - el cruce del umbral, de 244 a 247: 76 salen y 79 entran;
  - el medidor suma distinto en 529 de 8,076 velas.
- **En la suite**, el indicador Lector VPA tiene los elementos nuevos y el medidor nuevo, porque usa el de App 1. Los dos
  elementos nuevos vienen apagados.
- La primera vez, el informe del Observador vuelve a leer el lector de las órdenes (unos 20 s).
- **El caso 2 del esfuerzo sin resultado** (17/04/21: 10 veces su rango normal con 20 veces su volumen): el usuario lo
  juzgó esfuerzo con resultado, y así quedó (`wideResult`). Las marcas de los casos que siguen se conservan.
- **El medidor también** (lo pidió el usuario, `wideMeter`):
  - esa vela lo subía de +0.28 a +0.72; ahora lo baja a −0.29;
  - el caso 75 del cruce, un «No» del usuario, ya no es un cruce: en el desplome de junio de 2022 las rojas con mucho
    volumen subían el medidor.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 7", y
`pruebas_backtesting/revision_visual/G2_RESPUESTAS.md`

---

### App 1 + Altagracia Trading Suite - 24 Noviembre 2026: Motor 7, lo que Decidió el Usuario en la Galería de Elementos

**Pedido:** el usuario revisó la galería 1 del protocolo de pruebas (velas, patrones y cajas): 38 Sí, 20 No y 1 No sé.
Cada caso se revisó con los datos de su corrida (`pruebas_backtesting/revision_visual/G1_RESPUESTAS.md`). Después pidió
4 casos por elemento en vez de 12, la barra de volumen en los elementos de volumen, y decidió cómo deben ser cinco
elementos.

**Cambios:**
1. **Motor 7** del probador (lo decidió el usuario):
   - patrones de vela, solo con tamaño (0.5 ATR) y en un swing confirmado por las 2 velas siguientes;
   - rombo del Volumen de Respuesta, solo cuando sube la respuesta (también en el indicador);
   - ruptura de caja, con el primer cierre afuera;
   - borde de caja, con la franja del 5%;
   - cambio de carácter, con el swing que originó el tramo y la tendencia confirmada por cierres.
2. **Fallos que salieron de la galería, corregidos:**
   - F-18: la ruptura tras una caja que terminaba por su eficiencia, también en el filtro "tras romper";
   - F-19: el rearme del borde de caja;
   - F-20: el extremo del cambio de carácter;
   - O-34: las cajas de los elementos tapaban la mecha de su vela.
3. **Galería:**
   - 4 casos por elemento (268), con sus marcas de antes;
   - el volumen a la vista y su cifra al pie en los elementos de volumen;
   - las cinco páginas capturadas otra vez;
   - los 8 elementos que cambiaron, con casos nuevos del motor 7.
4. **Pruebas:**
   - `test_motor7.py` (9), y una más en `test_response_volume.py` y en `response.test.mjs`;
   - las demás, al día;
   - la paridad del indicador del Volumen de Respuesta con la investigación da 0 de diferencia.

**IMPORTANTE:**
- **En main desde el 25/11:** el usuario pidió unirlo antes de terminar las cinco galerías. Las galerías 3 a 5 siguen en
  revisión, y lo que decida en ellas irá en otro cambio.
- **El barrido de señales** de main lee los elementos con el motor 7, y el esfuerzo con resultado (QV) y el medidor que
  gira (QG) entran a la familia Volumen y VPA. Los barridos guardados antes quedan con sus cifras.
- **Corridas que quedan fuera con el motor 7:** solo las que usan algo que cambió (`_touched_by_engine7`): patrones, rombo,
  ruptura o borde de caja, cambio de carácter, el filtro "tras romper" sin rango mayor, o un filtro con "velas desde el
  último equilibrio".
- **La tabla de medidas** del Observador se vuelve a armar (`measures.VERSION` 2), por la medida del último equilibrio.
- **En la suite**, el indicador Volumen de Respuesta muestra el rombo nuevo, porque usa el de App 1.
- **Medido en BTC 4h, fase 1:**
  - patrones: de 215, 578 y 18 a 96, 143 y 11;
  - cambio de carácter: de 181 a 87;
  - bordes de caja: de 178 a 80;
  - rupturas de caja (cajas de hasta 5.5 ATR): 147.
- **Gaussian Channel 42:** sin fallo, lo confirmó el usuario.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 7", y
`pruebas_backtesting/revision_visual/G1_RESPUESTAS.md`

---

### App 1 + Scanner - 25 Noviembre 2026: Estudio del Pump (sin Cambios en las Apps)

**Pedido:** probar en App 1 lo que el scanner muestra como moneda «en juego», pensado como una estrategia de pump, para refinarlo. El usuario pidió comparar el volumen también con las últimas N velas, dejar fuera las monedas muy pequeñas y empezar con trades de unos 2,500 USDT para crecer hasta 10,000.

**Cambios:** ninguno en el código de las apps.
1. **Plan fijado antes de correr:** `docs/PLAN_PUMP.md`, con la definición del pump, los datos, los controles y el criterio.
2. **Datos:** velas de 1 hora de los 837 perpetuos USDT de Bybit (cripto e innovación), con los 321 cerrados, en `OrderFlowData/research/pump/2026-11-24/candles/` (240 MB).
3. **Liquidez:** foto del libro de las 516 monedas en operación, con órdenes de 2,500, 5,000 y 10,000 USDT. De ahí salen tres escalones por el volumen diario de los 30 días anteriores: 5 M, 10 M y 32 M.
4. **Estudio** (`estudio.py` de esa carpeta): solo los dos primeros tramos de la fase 1.
5. **15 y 5 minutos** (pedido después: los pumps son cortos): velas de 5 minutos de las 124 monedas con historia, bajadas solo hasta 2022, y `estudio_fino.py`. Hipótesis fijada aparte en el mismo plan, con el umbral subido a 3.1 por ser 26 pruebas.

**IMPORTANTE:**
- **Ninguna de las 14 pruebas pasa.** La que más se acerca queda en 1.7 errores, y el umbral era 2.9.
- **La subida con volumen no sigue: tiende a devolverse** (de 4 a 10 puntos bajo el azar con volumen de 5 a 10 veces, en los dos tramos). Es lo único con el mismo signo en los dos, pero no pasa el umbral.
- **La regla del scanner sola no separa** (de −1.9 a +4.0 puntos, con el signo cambiando).
- **La caída con volumen siguió cayendo en 2022** y no antes: es el año bajista.
- **Liquidez:** 10,000 USDT a mercado con 10 bps o menos caben hoy en 15 monedas (desde 32 M por día); 2,500 USDT, con unos 11 bps, desde 5 M (unas 75 monedas). Las monedas en pleno pump tienen mucho volumen y libro fino: de 70 a 117 bps para 10,000 USDT.
- **Muestra chica:** solo 124 monedas tienen historia suficiente antes de 2023.
- **En 15 minutos no hay nada.**
- **En 5 minutos las 12 pruebas salen al revés en los dos tramos:** tras una vela con volumen y avance, el precio tiende a volver, 3 a 6 puntos más que el azar. Una pasa el umbral (la caída con volumen de 3 veces). Pero ir al revés deja cerca de 0.15 ATR por trade y la comisión son 0.26 a 0.29 ATR: no alcanza.
- **Cierre:** en 1 hora, 15 y 5 minutos, entrar a favor de un pump no gana, y entrar en contra gana menos que su costo. La moneda «en juego» sirve para elegir dónde mirar, no como señal.

**Ver:** `docs/PLAN_PUMP.md` y `docs/RESULTADOS_PUMP.txt`

---

### Altagracia Trading Suite - 24 Noviembre 2026: Seguimiento de los Hallazgos del Scanner (partes 1 y 2 del concepto de compras)

**Pedido:** ver, desde que el scanner encuentra una moneda, en qué punto ocurrió un movimiento importante y qué variables e indicadores se estaban encendiendo, para definir un procedimiento de compra. Se le dio un concepto en 4 partes: el seguimiento, la pantalla, la historia del scanner y el procedimiento. Pidió empezar por el seguimiento («Sí, empieza»).

**Cambios:**
1. **Plan:** `docs/PLAN_SEGUIMIENTO_SCANNER.md`, con las definiciones fijadas antes de registrar y lo medido el 24/11.
2. **Servidor** (`server/scan_follow.py`): lee el registro del scanner sin cambiarlo.
   - Un hallazgo es una moneda que entra a una lista sin estar en ninguna.
   - Cada vuelta suma 2 controles.
   - A las 24 h y 10 min mide, con la historia de Bybit:
     - el movimiento importante (3 ATR de 1 h) y la carrera a 2 ATR;
     - las variables al hallazgo;
     - los 33 elementos de velas del probador de App 1.
   - Nunca envía nada.
3. **Página:** módulo "Seguimiento", desde el panel del scanner o "Pestañas". Tiene:
   - la lista;
   - el detalle con sus 48 h: un gráfico propio en ATR desde el hallazgo, con OI, cuentas en largo, BTC y una fila por elemento;
   - el informe contra el control.
4. **Pruebas:** `follow_checks.py` (98) y `follow.test.mjs` (11). Pasan las demás del servidor y de la página, y la página se arma.

**IMPORTANTE:**
- Llega a la suite del usuario al unir esta rama a main y poner al día su carpeta. La suite se reinicia sola al abrirla y arma la página nueva.
- Al encenderse arma lo anotado desde el 23/11 (unos 170 hallazgos y 270 controles) en cerca de una hora, primero los hallazgos.
- Ocupa unos 1.6 MB por día, comprimido.
- Es para mirar y elegir hipótesis: una regla de compra se fija aparte y se juzga en datos que no se miraron.
- **No está el order flow:** las monedas del scanner no se graban. Bajarlo de los archivos del día siguiente es un paso aparte.
- **Probado en una copia aislada** con una copia del registro real del scanner y Bybit real, a 1366×768. No se probó en Electron.

**Ver:** `docs/PLAN_SEGUIMIENTO_SCANNER.md` y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Seguimiento del scanner (24/11)"

---

### Altagracia Trading Suite - 24 Noviembre 2026: Panel Lateral de la Watchlist con Partes Plegables

**Pedido:** con el panel de las reglas en vivo, el panel lateral de la Watchlist quedó muy largo y lo último queda muy abajo. El usuario pidió que cada parte sea desplegable.

**Cambios** (`WatchlistView.jsx`, `suite.css`):
1. **Cada parte se pliega con un clic en su título:** las 12 del panel (Swing, sus monedas y sus señales; sabios y SMC y sus últimas; DX, sus órdenes y sus últimas; reglas en vivo, sus posiciones y sus últimas).
2. **Plegada, deja el título con una nota corta:** el estado y la cuenta («Registra en vivo · 0 trades · 2 abiertas», «65 trades · +0.013 R», «168 esperando»).
3. **Se recuerda** en la pestaña (`suite_wl_folds`). De fábrica todo sigue desplegado.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- No se vio en pantalla: el archivo compila.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Reglas en vivo (24/11)", "Panel"

---

### Altagracia Trading Suite + App 1 - 24 Noviembre 2026: Impulso, FVG Nuevo y B1 Registradas en Vivo

**Pedido:** las tres reglas que quedaron cerca de la fase 2 con el motor 6 no tienen su fase 3 mirada. En lugar de gastarla, el usuario pidió grabarlas en vivo.

**Cambios:**
1. **Plan fijado antes de registrar:** `docs/PLAN_REGLAS_EN_VIVO.md`, con las reglas exactas, las monedas, los datos y el juicio.
2. **Registro en vivo** (`12.AltagraciaTradingSuite/server/rule_watch.py`):
   - tras el cierre de cada vela de 4 horas pide las velas a Bybit y corre `rule_tester.run` de App 1 con cada regla, en las 50 monedas del probador;
   - anota la señal, la entrada, la salida con su R, las señales que no entran por tener una posición abierta y las que no se operan;
   - si la suite estuvo cerrada, al abrirla se pone al día: las velas de Bybit están completas y el registro queda igual;
   - lo anotado como final no se reescribe: una diferencia queda como revisión, una sola vez.
3. **B1 y el OI:** el registro pone al día el OI y el funding de App 1 antes de evaluar. Si el dato de una moneda no llega al cierre de la vela, B1 de esa moneda espera; las otras dos reglas siguen.
4. **App 1** (`flow_filters.py`): el OI de BTC salía solo de su serie de 5 minutos, que termina el 05/11/2026, así que sus filtros de OI no pasaban en las fechas nuevas. Desde ahí sigue con la de 4 horas, como las demás monedas. Lo anterior no cambia.
5. **Panel:** en la Watchlist, debajo de DX: por regla, trades, R por trade con su margen y abiertas; las posiciones abiertas y las últimas entradas y salidas.
6. **Pruebas:** `server/tests/rule_checks.py` (52). Pasan las de DX, el Swing, los sabios y `run_checks.py`, y las de flujo de App 1.

**IMPORTANTE:**
- **El registro empieza cuando la suite del usuario corra este código** (al unir la rama a main y poner al día su carpeta). Cada moneda arranca en el primer cierre de 4 horas que ve: lo anterior no cuenta.
- **No envía nada al bot.** `SUITE_RULES=0` lo apaga; también el botón del panel.
- **El juicio, por regla, con las 50 monedas juntas y el margen por semanas:** a los 3 y a los 6 meses se descarta si el margen queda entero bajo cero; a los 12 meses pasa si queda entero sobre cero.
- **Lo que puede esperarse:** con unas 50 semanas en un año el margen ronda ±0.2 R. Sirve para descartar con claridad; confirma solo una ventaja grande.
- **Diferencia con el probador:** sin minuto a minuto, también en las 7 monedas de siempre (una vela con el stop y el objetivo dentro sigue su recorrido supuesto).
- **Probado con Bybit real,** en una carpeta temporal: BTC, SOL, DOGE y LINK, 30 días vela a vela, dieron el mismo registro que una corrida del probador, sin revisiones. El OI de BTC llegó al último cierre tras ponerlo al día. El panel compila; no se vio en pantalla ni se probó dentro de la suite.
- Las pruebas hallaron un fallo antes de registrar nada: un hueco en medio de las velas que da Bybit no se detectaba. Corregido.

**Ver:** `docs/PLAN_REGLAS_EN_VIVO.md` y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Reglas en vivo (24/11)"

---

### App 1 - 24 Noviembre 2026: Consolidado de Estrategias y las Abiertas Repetidas con el Motor 6

**Pedido:** un informe consolidado de todo lo probado en las distintas sesiones, con los parámetros, los resultados y el análisis de cada estrategia que llegó a la fase 2 o a la 3 (incluida la del VPA), y qué se podría mejorar. Después, repetir con el motor 6 las fases ya vistas de las que habían quedado abiertas.

**Cambios:** ninguno en el código.
1. **`1.Altagracia_Crypto_Backtester/Backtester/CONSOLIDADO_ESTRATEGIAS.pdf`** (14 páginas): cuadro general, una ficha por estrategia, lo que no salió de la fase 1, lo que cambió la forma de medir, qué tienen en común las que fallaron y qué probar distinto.
2. **Repetición con el motor 6,** por script, con las reglas exactas del registro, juntadas como el informe "Todas" y sin guardar corridas (`OrderFlowData/research/consolidado/2026-11-24/`).

**IMPORTANTE:**
- **Con el motor 6 ninguna estrategia pasa las tres fases, y solo la B5 pasa la fase 2** (en las 7 monedas de siempre; cae en la fase 3).
- **Las que habían pasado la fase 2 con la medición anterior ya no la pasan,** aunque ganan lo mismo:

| Regla | Fase 2, de siempre | Fase 2, nuevas | Lo que le falta |
|---|---|---|---|
| Impulso, 3R | 652 trades, +0.207 R | 3,539 trades, +0.197 R | Le gana al azar con margen; al tramo y a su trimestre y lado, +0.15 con el borde bajo en −0.02 |
| FVG nuevo a mercado, 3R | 781, +0.184 R | 4,709, +0.100 R | Sin margen sobre el tramo ni su trimestre. Pasa solo la fase 1 de las de siempre |
| B1 | 213, +0.271 R | 1,283, +0.141 R | Solo le gana al azar, y en las de siempre |
| Ruptura con volumen (VPA) | 586, +0.166 R | 3,379, +0.205 R | Ningún control con margen. En la fase 3 queda bajo el azar de su trimestre y lado (−0.13 y −0.08) |

- **Lo que cambió es el margen, no el R:** con los trades agrupados por semana, una fase de 18 meses da un margen de ±0.17 a ±0.20 R. Una ventaja real de +0.15 no se puede confirmar en una sola fase.
- **Impulso es la que queda más cerca:** positiva en las dos fases y los dos grupos, 38 de 43 monedas nuevas.
- **La fase 3 de Impulso, FVG nuevo y B1 no se corrió:** nunca se miró.
- **La lectura de fondo:** casi todo lo que llegó lejos es la misma apuesta (momentum de 4 horas, stop de 1 a 2 ATR, 2 a 3R), que gana junta en las fases 1 y 2 y cae junta en la 3.
- Hay dos B5 con el mismo nombre (stop en la vela del elemento o de 1.5 ATR): el informe dice de cuál es cada cifra.

**Ver:** el PDF, y `OrderFlowData/research/consolidado/2026-11-24/motor6_abiertas.log`

---

### App 1 + Altagracia Trading Suite - 24 Noviembre 2026: DX no Pasa con el Motor 6, y el Registro en Vivo ya no Repite Revisiones

**Pedido:** el usuario preguntó cómo se iba a probar DX. Al mirar su registro en vivo salieron las mismas 13 revisiones repetidas en cada vela, y pidió investigarlo.

**Cambios:**
1. **Suite** (`dx_watch.py`): una diferencia con lo anotado como final se avisa una sola vez. Antes se volvía a anotar en cada vela de 30 minutos: 534 revisiones en dos días.
2. **Pruebas:** `dx_checks.py` suma 1 (49).
3. **Las tres fases de DX repetidas con el motor 6,** por script y sin guardar corridas (`OrderFlowData/research/dale/2026-11-24/`).

**IMPORTANTE:**
- **La causa de las revisiones:** las 13 órdenes se armaron antes del 23/11 a las 15:18 UTC, cuando el motor 6 del probador entró a la carpeta del usuario. El motor nuevo corrige qué orden entra cuando dos se llenan en la misma vela, y da otro resultado para ellas.
- **DX no pasa con el motor 6.** Es la regla que el 22/11 había pasado las fases 2 y 3 por poco:

| Fase | Motor 4 (22/11), las 7 monedas | Motor 6 (24/11), las mismas 7 |
|---|---|---|
| 1 | 15,986 trades, +0.099 R | 20,882 trades, −0.075 R |
| 2 | 10,747 trades, +0.056 R (de +0.028 a +0.084) | 14,651 trades, −0.077 R |
| 3 | 11,416 trades, +0.030 R (de +0.003 a +0.057) | 15,128 trades, −0.123 R |

- **Por qué:** DX va con limit y una posición a la vez, el caso exacto que el protocolo de pruebas corrigió (F-04 y H15). El motor anterior le daba a la regla la orden mejor ubicada y saltaba las que se llenaban en la vela de una salida.
- **Comprobado:** GALA en la fase 2 da +0.142 R con el backend del motor 4, igual a lo del 22/11, y −0.114 R con el del motor 6.
- **Con esto, ninguna regla de los PDF de Byko y Dale pasa.** Las entradas anteriores de DX en este historial (22/11) quedan superadas por esta.
- **El registro en vivo sigue corriendo.** Sus 53 trades cerrados dan −0.02 R (−0.05 con la ejecución medida), ±0.39. Seguir o apagarlo queda por decidir.
- La suite se reinicia sola al abrirla, cuando este cambio esté en la carpeta del usuario.

**Ver:** `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, «DX con el motor 6: no pasa», y `12.AltagraciaTradingSuite/CLAUDE.md` sección "DX en vivo (22/11)"

---

### App 1 - 23 Noviembre 2026: Barrido por Contexto (Estudio, sin Cambios en la App)

**Pedido:** ver si el contexto separa a los elementos. El usuario pidió correr las simulaciones aparte y ver el resultado, sin construirlo en la app.

**Cambios:** ninguno en el código. Script y resultados en `OrderFlowData/research/barrido/2026-11-23/`.

**IMPORTANTE:**
- **Cómo se midió:** cada señal según la tendencia de 4 horas respecto a su lado (a favor, en contra o en rango), contra las velas de su trimestre, lado y contexto. En 30m, 45m y 1h, las 7 monedas, los dos primeros tramos. La puerta no se miró.
- **La tendencia de 4 horas no separa:** la diferencia entre ir a favor y en contra es la del azar (0 de 58, 2 de 53 y 0 de 51 pasan de ±2).
- **Lo poco que hay está con 4 horas en rango:** fallan los patrones de giro y suman los de continuación, con 2 a 4 puntos. Una sola celda pasa su umbral: Desequilibrio repetido en rango, en 30 minutos.
- **Se cierra la pregunta de los elementos solos:** ni por marco, ni por parejas, ni por contexto superan la comisión.
- **La tendencia anterior al rango (idea del usuario) tampoco separa:** con 4 horas en rango, ir a favor o en contra de la tendencia que había antes da lo mismo. Fueron 6 pruebas fijadas de antemano (continuación y giro, en 30m, 45m y 1h): diferencias de un punto con márgenes de 3 a 5.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)", "Por contexto"

---

### App 1 - 23 Noviembre 2026: Marco de 45 Minutos en la Regla y el Martillo al Revés

**Pedido:** el barrido de 45 minutos dio una sola prueba sobre el umbral: tras un Martillo o estrella, el precio sigue en contra del patrón. El usuario pidió sumar 45 minutos al formulario de la regla y armar esa regla.

**Cambios:**
1. **45 minutos** en el marco de la regla del backtesting global. El gráfico no tiene ese marco, como con 30m y 1D.
2. **La regla,** fijada antes de correr: Martillo o estrella invertido, stop de 2 ATR, objetivo de 1R y cierre a las 48 velas; a mercado y con limit. Por los dos primeros tramos del embudo, con los tres controles, sin guardar nada en el registro del usuario.

**IMPORTANTE:**
- Basta recargar la página: el backend ya tenía el marco desde el barrido.
- **No pasa:**
  - a mercado, 2,478 trades y 0.00 R por trade; les gana a los tres controles por 0.05 R (de +0.01 a +0.10), que es lo que se lleva la comisión;
  - en el tramo 1 la ventaja no tiene margen (+0.01);
  - con limit es peor: se llena cuando el precio va primero en contra.
- **La puerta del embudo no se miró:** con nota negativa (−0.07) la regla no llega a ella.
- El botón de 45 minutos del formulario no se vio en pantalla: las pruebas de la página pasan.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)", "La pista del martillo al revés, como regla"

---

### App 1 - 23 Noviembre 2026: Barrido en 30 y 45 Minutos

**Pedido:** tras barrer 5m, 15m, 1h y 4h, el usuario cree que entre 15 minutos y 1 hora puede haber algo: montar el barrido en 30 y 45 minutos.

**Cambios:**
1. **30 minutos** en la pestaña "Barrido": el probador ya lo tenía.
2. **45 minutos**, marco nuevo en el backend (`rule_tester.py`): tres velas de 15 minutos, contadas desde las 00:00 UTC. Solo lo ofrece el barrido; el formulario de la regla sigue con sus marcos.
3. **Pruebas:** las del barrido, del probador, del embudo, de las monedas nuevas y de las acciones pasan (45).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar la página.
- Los elementos de order flow de 30 y 45 minutos ya quedaron detectados y guardados (6 y 11 minutos la primera vez): en la app del usuario el barrido tarda poco.
- **Lo que corrió el usuario antes:**
  - 5 minutos: 9 de 64 pasan de ±2 (por azar 2.9) y una pasa el umbral, la Ruptura con volumen al revés, con un punto sobre 50%: muy bajo el costo;
  - 1 hora: 4 de 59 (por azar 2.7), ninguna pasa el umbral.
- Probado con datos reales en 45 minutos: sin order flow en BTC y TRX; con order flow en BTC (56 pruebas, 43 s), y el barrido completo de las 7 monedas con `run()`, sin anotarlo en el registro del usuario: **45 minutos**, 59 pruebas, 5 pasan de ±2 (por azar 2.7) y una pasa el umbral (±2.04), Martillo o estrella al revés (nota −2.75; −4.0 y −3.6 puntos; 1,640 y 1,929 señales), en 6 minutos; **30 minutos**, 60 pruebas, 16 pasan de ±2 (por azar 2.7) y ninguna pasa el umbral (±2.05) por poco: Breaker +2.01 (+6.0 y +6.6 puntos; 293 y 431 señales), en 11 minutos. Los patrones de giro fallan en todos los marcos (Martillo o estrella y Barra divergente negativos en 30m, 45m y 1h): el precio tiende a seguir. A ±2 ATR, 54% a 57% deja de 0.15 a 0.28 ATR antes de comisiones, del orden de la comisión taker en esos marcos.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)"

---

### Altagracia Trading Suite - 23 Noviembre 2026: Módulo "Monedas", un Solo Registro de lo que se Guarda de Cada Moneda (fase 1)

**Pedido:** al agregar RUNE desde el scanner, el usuario preguntó qué hacía falta para bajar de ella lo mismo que de las monedas guardadas. Después pidió centralizar la lista: elegir desde un menú de la suite, moneda por moneda, lo que se guarda en Northflank, el almacén de trades y lo demás. Aceptó el plan de tres fases: la 1 es el PC.

**Cambios:**
1. **Plan:** `docs/PLAN_MONEDAS.md`, con la lista de hoy de cada parte, las decisiones y las fases 2 (la nube, por una ruta con clave) y 3 (App 1, en un grupo aparte).
2. **Registro** (`server/coins.py`, `data/coins.json`): solo lo elegido. Sin entrada, una moneda graba todo y su almacén se pone al día si ya tiene historia: el primer día no cambia nada.
3. **Grabar en el PC:** trades, libro y Hyperliquid, cada uno aparte. Encender vale al instante; apagar, al reiniciar la suite (los grabadores del libro y de Hyperliquid son copias exactas de los del collector y no se tocan).
4. **Almacén** (`server/coin_history.py`): baja la historia con `ingest.py` del panel, una moneda a la vez y aparte (sigue aunque se cierre la suite), con su avance. Al terminar una descarga, de quien sea, la arma con `build_store.py` si nadie la está armando. «Detener» como en el panel. `official.py` pone al día las que tienen el almacén encendido.
5. **Página:** módulo "Monedas" desde "Pestañas" → "Monedas · Abrir aquí". «Agregar a la suite» del scanner lo abre con esa moneda. Por moneda: en la suite, las tres grabaciones, lo que escriben por día, lo que ocupa, el almacén con su botón, el Swing, y la nube, App 1, DX y el bot como información.
6. **Pruebas:** `coins_checks.py` (94) y `coins.test.mjs` (9). Pasan las demás del servidor y de la página, y la página se arma.

**IMPORTANTE:**
- Llega a la suite del usuario al unir esta rama a main y poner al día su carpeta. La suite se reinicia sola al abrirla y arma la página nueva.
- **La historia de RUNE se está bajando desde el panel** (el 23/11 desde las 15:53, 1,820 días). Con este código, la suite arma su almacén al terminar aunque el panel esté cerrado.
- Las copias de prueba (`SUITE_RECORD=0`) solo miran: no bajan ni arman nada.
- **Probado en dos copias aisladas** a 1366×768: una con el `OrderFlowData` real, solo mirando (sus 23 monedas, unos 204 MB por día entre todas y RUNE al 57 %), y otra con herramientas falsas (bajar, esperar, detener, seguir, armar y el scanner). No se probó en Electron ni con una descarga real de Bybit.
- Un botón en la barra de la Watchlist la partía en dos líneas a 1366 px: no se puso.

**Ver:** `docs/PLAN_MONEDAS.md` y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Monedas (23/11)"

---

### App 1 - 23 Noviembre 2026: Panel Lateral del Backtesting Global con Ancho Ajustable

**Pedido:** poder ampliar o reducir hacia los lados el panel lateral donde están las reglas, arrastrando con el mouse: las tablas del barrido no cabían.

**Cambios** (`RuleTesterApp.jsx`, `rule_tester.css`):
1. **Borde arrastrable** entre el panel y el gráfico. El ancho va de 300 px hasta dejarle 320 al gráfico.
2. **Doble clic** en el borde vuelve al ancho de fábrica (420 px).
3. **Se guarda** con la vista de la ventana y se ajusta si la ventana se achica.

**IMPORTANTE:**
- Basta recargar la página: no cambió el backend.
- No se vio en pantalla: la ventana compila.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Ventana"

---

### App 1 - 23 Noviembre 2026: Barrido por Familias

**Pedido:** tras su primer barrido, el usuario preguntó si tomaba los elementos por parejas y pidió poder barrer por familias. Eligió dejar el modo actual y sumar los dos de familias.

**Cambios** (pestaña "Barrido", `signal_sweep.py` y `SweepTab.jsx`):
1. **Nueve familias** de elementos: Volumen y VPA, Delta del footprint, Desequilibrios y agresión, Valor y POC, Estructura y SMC, Williams, Patrones de vela, Cajas, impulso y canal, e Interés abierto.
2. **Tres formas de barrer parejas**, sobre la tabla de un barrido de elementos:
   - a mano, marcando elementos (lo de antes);
   - dentro de una familia: un clic en la familia marca sus elementos;
   - entre dos familias: cada elemento de una con cada uno de la otra.
3. **Tope:** 150 parejas por barrido, en lugar de 12 elementos marcados. La pestaña dice cuántas van antes de correr.
4. **Pruebas:** `test_signal_sweep.py` suma 1 (11).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar la página.
- Las familias salen de un barrido de elementos ya hecho, con los que ese barrido juzgó.
- "Barrer los elementos" sigue igual: cada elemento solo.
- No se vio en pantalla: las pruebas pasan y la pestaña compila.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)"

---

### App 1 - 23 Noviembre 2026: Barrido de Señales

**Pedido:** un barrido ordenado para ver dónde puede haber algo antes de usar la búsqueda genética. La idea del usuario: no clasificar por stop y objetivo, sino mirar en cada punto de entrada hasta dónde fue el precio a favor y hasta dónde se devolvió, para ver las dos direcciones sin sesgarse por valores de ATR. En los marcos de la app: 5m, 15m, 1h, 4h y 1D.

**Cambios:**
1. **Pestaña "Barrido"** en el backtesting global (`signal_sweep.py`, `SweepTab.jsx`). Para cada elemento, en cada señal:
   - si el precio llega a +2 ATR antes que a −2 ATR (sin ventaja es 50%);
   - lo máximo a favor y en contra a 6, 12, 24 y 48 velas.
2. **Contra el control:** las velas del mismo trimestre y lado en esa moneda. El margen agrupa las señales por semana.
3. **Por los dos primeros tramos del embudo:** la nota es el peor de los dos. Negativa y pareja, el elemento sirve al revés. La puerta no se mira.
4. **El reparto, primero:** cuántas pruebas pasan de ±2 errores contra lo que da el azar, y el umbral según el número de pruebas.
5. **Parejas:** se marcan elementos y se barren sus parejas, como segundo paso.
6. **Pruebas:** `test_signal_sweep.py` (10).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar la página.
- **Medido en la fase 1, las 7 monedas de siempre:**
  - 4 horas: 48 elementos, 2 pasan de ±2 y por azar se esperan 2.2. No hay nada;
  - 15 minutos: 61 elementos, 15 pasan de ±2 contra 2.8 por azar. Hay estructura, pero los efectos son de un punto sobre 50%: quedan bajo la comisión;
  - ninguno pasa el umbral en ningún marco.
- La primera vez en 15 minutos tarda 42 minutos, por detectar los elementos de order flow; después queda guardado. En 5 minutos no se corrió.
- Sin comisiones: dice dónde buscar, no qué operar.
- La pestaña se vio en una página de prueba con un barrido real; no dentro del backtesting global.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BARRIDO DE SEÑALES (23/11/2026)"

---

### App 1 - 23 Noviembre 2026: Filtro de Mercado, Búsqueda con las Monedas Nuevas y la Regla del VPA por Tramos

**Pedido:** usar el embudo para buscar variaciones de la ruptura con volumen del VPA, la regla que había pasado las tres fases. Tras ver su resultado por tramos, el usuario pidió las dos cosas que faltaban: buscar con las monedas nuevas y un filtro de régimen para la regla.

**Cambios:**
1. **Filtro de mercado** en la regla del backtesting global (Filtros → Tendencia): seis casillas con la tendencia (subida, bajada, rango) y la volatilidad (alta, baja) de 4 horas al cerrar la vela de la señal. Los controles al azar entran solo donde él deja. Sin filtrar nada, la regla conserva su identidad.
2. **Búsqueda:** el filtro de mercado como pieza (casilla "mercado") y "Elegir con": las 7 monedas de siempre, las nuevas o todas.
3. **Corregido:** una moneda con muy pocas velas en un tramo dejaba al tramo entero sin las tres ventajas. Ahora esa moneda no entra en ese tramo.
4. **Pruebas:** `test_market_filter.py` (6). Las demás del probador y de la búsqueda siguen pasando.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar la página. Si algo nuevo no aparece, mirar si quedó un backend viejo vivo en el 9000.
- **La regla del VPA no pasa con el criterio del motor 6.** En la fase 1 gana algo contra el azar simple, pero contra el azar de su trimestre y lado queda en cero, en las de siempre y en las nuevas. Su nota en el embudo es negativa: no llegaría a la puerta.
- **Quitarle la subida con volatilidad alta no la arregla:** mejora dos de tres tramos en las de siempre y nada en las nuevas.
- Buscar con las monedas nuevas tarda unas 5 veces más por regla (10 s contra 45 s en esta regla).
- Probado con datos reales, solo leyendo. La ventana compila, pero no se vio en pantalla.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "EMBUDO DE LA BÚSQUEDA (23/11/2026)", "Filtro de mercado, grupo de monedas y la regla del VPA por tramos"

---

### Altagracia Trading Suite - 23 Noviembre 2026: El Registro del Servidor Deja de Crecer 20 MB por Día

**Pedido:** al medir cuánto guarda el scanner por día, salió que lo que más crecía en la carpeta de datos de la suite era el registro del servidor: `data/servidor_desktop.log`, con 221 MB en 11 días, dentro de OneDrive. El usuario pidió arreglarlo.

**Causa:** la app de escritorio le añade todo lo que escribe el servidor y nunca lo recorta, y uvicorn anota cada pedido. El 76% eran pedidos que salieron bien y el 24%, errores 503 del bot apagado, que la página pide cada pocos segundos.

**Cambios:**
1. **Servidor** (`server/quiet_log.py`, dos líneas en `main.py`):
   - los pedidos que salen bien no se anotan;
   - un mismo error se anota a lo sumo una vez cada 10 min, con una línea que dice cuántos no se anotaron;
   - un pedido de 5 s o más se anota como lento;
   - `SUITE_ACCESS_LOG=1` vuelve a anotarlo todo.
2. **App de escritorio** (`desktop/main.cjs`): al lanzar el servidor, un registro de más de 20 MB pasa a `servidor_desktop.log.1` y empieza otro.
3. **Pruebas:** `server/tests/log_checks.py` (22). Pasan las demás del servidor.

**IMPORTANTE:**
- Llega a la suite del usuario al unir esta rama a main y poner al día su carpeta. La suite se reinicia sola al abrirla, también la app de escritorio.
- La primera vez, el registro de 221 MB queda entero en `servidor_desktop.log.1`. Se puede borrar a mano; si no, se reemplaza en la rotación siguiente.
- Con lo medido, el registro crecería unos 0.1 a 0.2 MB por día.
- **Probado en una copia aislada** del servidor: sin líneas de los pedidos que salieron bien, una sola de los errores repetidos y los pedidos lentos al abrir la página. La rotación, con un script aparte. No se probó dentro de Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Escritorio (Electron)", "Registros"

---

### Altagracia Trading Suite - 23 Noviembre 2026: El Scanner Mide a Todas las que Llegan y Retoma sus Listas al Reiniciar

**Pedido:** el usuario preguntó qué seguía en el plan del scanner. El registro de su suite de esa mañana mostró dos fallos del paso 1, y pidió corregirlos.

**Cambios** (`12.AltagraciaTradingSuite/server/scanner.py`):
1. **"En juego" se tapaba en las horas de más movimiento:**
   - para entrar hace falta el libro medido, y se medían 40 libros cada 5 min, primero los de las listas;
   - con las listas en más de 40 monedas, ninguna nueva se medía. A las 09:45 cumplían la regla 74 monedas y en la lista había 36;
   - quedaron fuera ACE (volumen ×147) y ELSA (×34), y la duodécima de la lista tenía ×1.2.

   Ahora se miden los libros de todas las de las listas y de todas las que cumplen una regla, y las nuevas entran en la misma vuelta de 15 min. También las de 10 a 20 bps de spread en el ticker, que el costo estimado descartaba sin medir (MMT, con ×32).
2. **Un reinicio vaciaba las listas y repetía entradas:** los dos de esa mañana anotaron unas 40 entradas de monedas que ya estaban, de las 145 del día. Ahora las listas y los libros recientes se guardan en `data/scanner/state.json` y se retoman al arrancar. Tras un corte más largo que la espera de la lista, sus monedas salen marcadas ("· corte" en el panel).
3. **Pruebas:** `scanner_checks.py` suma 20 (120). Pasan las demás del servidor y de la página, y la página se arma.

**IMPORTANTE:**
- Llega a la suite del usuario al unir esta rama a main y poner al día su carpeta. La suite se reinicia sola al abrirla y arma la página nueva.
- **Probado en una copia aislada** con Bybit real (sin grabar ni bot):
  - la primera vuelta trajo en el registro todas las que cumplían con libro suficiente;
  - un reinicio retomó las 16 de En juego con su hora de entrada, sin entradas repetidas;
  - un estado de hace 3 h dio las listas vacías y las salidas con "· corte".
- La lista Rápidos ya se vio en vivo en la suite del usuario (hasta 8 a la vez). El registro ocupa cerca de 1 MB por día, el doble de lo calculado.
- Una moneda con el libro justo en el límite entra y sale según cada medición: se vio y no se cambió.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Scanner (22/11)", "Tras el primer día (23/11)"

---

### App 1 - 23 Noviembre 2026: Embudo de la Búsqueda

**Pedido:** del análisis de LuxAlgo Quant, que lo que se gasta probando reglas quede en la fase 1 y las fases 2 y 3 lleguen limpias. Diseño acordado el 23/11.

**Cambios** (búsqueda genética del backtesting global, `rule_search.py`):
1. **Tres tramos de la fase 1**, con un hueco de 30 días tras cada corte (2022-01-01 y 2023-01-01). La búsqueda trabaja en los dos primeros y califica cada regla por el peor.
2. **La puerta** es el tercer tramo: mientras se busca no se calcula para nadie. Al terminar la miran solo las mejores que ganaron en sus dos tramos, con un cupo de 10.
3. **El margen sube con las miradas:** 1.64 errores con una, 2.58 con 10. Cuentan también las de búsquedas anteriores con el mismo corte. A la fase 2 quedan a lo sumo 5.
4. **Lo ya gastado:** el umbral de suerte sale por tramo y con todas las reglas de las búsquedas guardadas.
5. **Régimen de cada trade** (`trade_regime.py`): tendencia y volatilidad de 4 horas al entrar, en una tabla por finalista. Solo describe.
6. **Pruebas:** `test_search_funnel.py` (9). Las demás de la búsqueda siguen pasando.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar la página.
- Una búsqueda guardada sigue con sus dos tramos, también al retomarla. "Embudo" se puede desmarcar.
- **No está hecho:** buscar reglas especializadas dentro de un régimen, ni la fase 2 con una sola mirada para varias finalistas.
- Probado con una búsqueda corta sobre las 7 monedas reales en 4h (141 reglas, 47 minutos, en una carpeta temporal). No se vio la pestaña en pantalla ni se corrió una búsqueda larga.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "EMBUDO DE LA BÚSQUEDA (23/11/2026)"

---

### App 1 + Altagracia Trading Suite + Entrenamiento - 23 Noviembre 2026: Monte Carlo de Trades, Frecuencia de la Señal y Figuras del Entrenador

**Pedido:** del análisis de LuxAlgo Quant, construir lo que el usuario eligió: el Monte Carlo de trades, los informes de frecuencia dentro del probador y que Claude pueda señalar en el gráfico en `/entrenar`.

**Cambios:**
1. **Monte Carlo de trades** (`monteCarlo.js`): entre qué valores pudo quedar la curva por el orden y la suerte, remuestreando o barajando, con 2,000 corridas.
   - Dashboard de App 1 y dashboard del journal de la suite: una tarjeta bajo "Riesgo y Recompensa", con los trades seleccionados. La suite, en dólares o en R.
   - Probador: "Monte Carlo de los trades" en "Resumen" y en "Todas", por semanas de salida.
2. **Frecuencia de la señal** (`rule_frequency.py`, en "Resumen" del probador): cuántas veces el precio llega a tantos ATR, llega a favor antes que en contra, o cierra a favor, en las N velas tras la señal de la regla. Sin entrada ni salida. Solo en la fase 1, contra una vela cualquiera, y cada pregunta queda anotada.
3. **Figuras del entrenador:** `window.__app1Coach.draw()` y `clearDrawings()`: líneas, zonas y marcas en una capa aparte con la etiqueta "Claude". El skill las permite solo después de la predicción.
4. **Pruebas:** `montecarlo.test.mjs` (13), `test_rule_frequency.py` (9) y `coach.test.mjs` (12).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) para la frecuencia y recargar su página. La suite se reinicia sola al abrirla.
- El Monte Carlo no dice si la ventaja es real: eso lo dicen los controles al azar.
- **No está hecho** el embudo de búsqueda por tramos, también acordado.
- Probado: las tarjetas del Monte Carlo en una página de prueba con trades inventados, y la frecuencia con velas reales de TRX 4h. Nada se vio dentro de App 1, de la suite ni del probador, ni en una sesión de `/entrenar`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "MONTE CARLO, FRECUENCIA DE LA SEÑAL Y FIGURAS DEL ENTRENADOR (23/11/2026)"

---

### App 1 - 23 Noviembre 2026: La Búsqueda Genética con los Tres Controles del Tablero, y E-02 y E-08 Decididos

**Pedido:** tras el protocolo de pruebas quedaban tres decisiones. Se midieron mientras el usuario revisaba la galería, y
aceptó las recomendaciones con una condición: que en la búsqueda se pueda elegir si la validación pide el margen, para no
descartar estrategias prometedoras que podrían mejorarse.

**Cambios:**
1. **Búsqueda genética** (`rule_search.py`, pestaña Búsqueda):
   - elige con los tres controles del tablero (el azar, seguir el tramo y el azar del trimestre y el lado de cada trade),
     con el margen agrupado por semanas: la ventaja es la del control que más le exige;
   - "Candidata a la fase 2" si en la validación les gana a los tres y sus vecinas aguantan;
   - casilla "En la validación, pedir también el margen", apagada de fábrica: con ella, además con margen y con R
     positivo, como "pasa" en el tablero;
   - cada finalista muestra sus tres ventajas con su margen.
2. **E-02 y E-08 quedan como están:** el fallo fuera del valor en la primera vela de la sesión mira si la sesión abrió
   dentro del valor, y la primera vela que toca el borde de caja decide la llegada.
3. **Pruebas:** `test_rule_search.py` suma 3 (9).

**IMPORTANTE:**
- **Medido antes de decidir** (`pruebas_backtesting/REGISTRO.md`, pruebas adicionales 6 y 7):
  - E-02: mirando el cierre de la vela anterior cambian 3 señales de 12,340;
  - E-08: las otras dos lecturas dan 2.3 y 5.3 veces las señales y no le dan ventaja al borde;
  - la búsqueda: de 14 finalistas que fueron candidatas, con el motor 6 siguen 7 sin el margen y ninguna con él (en 2023
    hay de 85 a 423 trades).
- Una búsqueda de antes sigue con su criterio, también al retomarla.
- Con el motor 6, la aptitud de B5 en la búsqueda baja de +0.10 a −0.07; en el tablero sigue pasando las fases 1 y 2.
- **Al unir con main (DX, Byko y Dale):**
  - las corridas de DX, de Byko y de Dale también quedan fuera con el motor 6;
  - DX en vivo de la suite sigue registrando la regla como se juzgó: va sin el tope de la comisión (`maxFeeR: 0` en
    `dx_watch.py`). En el probador, con el tope de fábrica DX deja fuera las señales de stop más corto; para repetirla
    como se juzgó, poner el tope en 0;
  - las 3 pruebas de `test_dale.py` con zonas de pocos ticks van sin el tope.
- **Probado en pantalla** con una copia aislada: la casilla (un clic la guarda en la configuración), la línea de la
  búsqueda («con los tres controles · candidatas sin margen en la validación») y una búsqueda corta de 10 reglas en 4h,
  con sus 4 finalistas, su veredicto y sus tres ventajas. Con el margen pedido, solo con las pruebas.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "BÚSQUEDA GENÉTICA DE REGLAS (18/11/2026)", "Los tres
controles del tablero (23/11)"

---

### Altagracia Trading Suite - 23 Noviembre 2026: Las Monedas del Scanner se Abren en Otra Pestaña

**Pedido:** el scanner sacó su primera tanda en la suite del usuario. Un clic en una de sus monedas la abría en el gráfico principal y cambiaba el análisis que estaba haciendo: mejor en una pestaña nueva.

**Cambios:**
1. **Otra pestaña:** un clic en una moneda del scanner en la Watchlist, o "Abrir en otra pestaña" de su panel, la abre en otra pestaña, en el marco de la cuadrícula. En Electron es su propia ventana.
   - Usa la que ya abrió el scanner, si sigue con el gráfico, o la primera libre de la 2 a la 5.
   - Nunca usa un gráfico abierto a mano. Esa pestaña se llama "Pestaña N · scanner".
2. **Lo que no cambia:** las monedas de la suite siguen abriéndose en el gráfico principal, también con la cuadrícula en "Las dos".
3. **Pruebas:** `web/tests/tabchoice.test.mjs` (6). Las demás de la página pasan y la página se arma.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- **Probado en una copia aislada** con Bybit real: abrir, reusar la pestaña del scanner, no tocar un gráfico abierto a mano, sin pestañas libres, "Las dos" y el botón del panel. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Scanner (22/11)", "En otra pestaña (23/11)"

---

### App 1 - 22 Noviembre 2026: Motor 6, las Correcciones del Protocolo de Pruebas del Backtesting Global

**Pedido:** el protocolo de pruebas (`1.Altagracia_Crypto_Backtester/Backtester/pruebas_backtesting/`) terminó la revisión
con un informe final (`INFORME_FINAL.md`). El usuario aceptó todas las recomendaciones ("Acepta todas") y pidió la etapa 7:
corregir y repetir.

**Cambios:**
1. **Motor 6:** lo que cambia trades o el azar va junto, y todas las corridas anteriores quedan fuera (siguen en el disco).
   - Datos y sin futuro: liquidaciones (F-16), velas de las monedas nuevas (F-02 y F-03, `candles_update.py --repair`),
     huella de los datos de cada corrida (H20) y las velas de antes de la fase para calentar (H2).
   - Trades: la señal de la vela de la salida ya entra (H15), sin enfriamiento al comenzar (F-01), señales opuestas en
     la misma vela (H19), el stop de un FVG con sus tres velas (H16), tope de la comisión en 0.3 R (H18), lo a favor
     desde el llenado (H4), el medidor VPA simétrico (H22) y el ruido de coma flotante en los bordes (O-25 y otros).
   - El azar: con los filtros de lado (F-07), la línea y el horario (H1), la tasa base del funding (F-08) y la
     confluencia como el panel (F-09).
2. **"Pasa":** pide ganarle también al azar del trimestre y el lado de cada trade (B-07), con el margen agrupado por
   semanas (B-08). Resumen, "Todas" y el tablero muestran las tres ventajas.
3. **Opciones nuevas, apagadas de fábrica:** deslizamiento por lado y funding (B-05 y B-06), con su efecto en "Todas".
4. **Lote menor y pantalla:** unos 40 arreglos de textos, embudo, registro y gráfico del trade elegido (ver `DEFECTOS.md`).
5. **Hallado en la regresión y corregido:**
   - la suite (`wise_smc_watch.detect`) habría tomado como rupturas de fractal las órdenes de F-06 que nunca se rompen:
     esas órdenes quedan solo para el probador (`williams.events(..., orders=True)`);
   - la Revisión de candidatos rechazaba la caja propia con un stop corto por el tope de la comisión: ahora se simula
     con su comisión (`candidate_review._own_trade`);
   - el verificador del Gimnasio nombra el martillo invertido;
   - en la galería (abajo): si llegaban a la vez varios pedidos de trades de una corrida que se estaba repitiendo para
     su contexto, cada uno la repetía entera (O-33). Ahora esperan esa repetición (`rule_tester._replay`).
6. **Pruebas:** `test_motor6.py` (17), `test_controles_b07_b08.py` (4), `test_lote_menor.py` (7), `test_data_mark.py`
   (5), `test_flujo_azar.py` (4) y `test_candles_update.py` (4), más las que ya había, al día. Todas las del backend de
   App 1: 581 pasan y fallan las 2 de siempre. En la página solo falla `liquidations.test.mjs`, como desde el 13/11.
   Las del servidor y de la página de la suite pasan con este App 1.
7. **Regresión del protocolo:** invariantes en 296 combinaciones de reglas y monedas y capa A de cuatro reglas, todo
   bien; velas de las 43 monedas nuevas reparadas (117,624).
8. **Pruebas adicionales (22 y 23/11), pedidas antes de limpiar la copia aislada:**
   - **galería de todos los elementos** para que el usuario confirme que cada concepto es el suyo antes de mezclar recetas:
     `1.Altagracia_Crypto_Backtester/Backtester/pruebas_backtesting/revision_visual/galeria/` (5 páginas, 67 elementos en
     BTC fase 1, con 4 casos cada uno desde el 23/11: 268 de los 802 capturados; se abren con doble clic desde el
     Explorador y guardan las marcas en el navegador);
   - los casos nuevos del motor 6 en pantalla, la simulación manual con el 2.º gráfico y el tablero de sus estrategias
     (igual a la regresión), bien. La búsqueda genética corta corrió entera con el motor 6, sin candidatas.

**IMPORTANTE:**
- **En main desde el 23/11** (PR #53). Hay que reiniciar el backend de App 1 (9000) y recargar su página.
- **Todas las corridas guardadas quedan fuera** y hay que volver a correrlas. La primera corrida de cada moneda con
  almacén vuelve a detectar los elementos de la fase (caché `_e2`; BTC 15m, unos minutos).
- **Tus veredictos cambian:** de los 18, pasaban 11 y ahora pasan 2 (B5 en las fases 1 y 2 de las monedas de siempre).
  En las de siempre los cambia sobre todo H1 (el azar entra solo donde deja la línea); en las nuevas, B-08: con 43
  monedas el margen por semanas es de 1.7 a 3.4 veces el de antes, más de lo que decía el informe (1.0 a 1.4).
- **Las 28 corridas con liquidaciones:** ninguna pasa, y las liquidaciones no aportan con margen, como antes.
- **E-02 y E-08 quedan como están:** lo decidió el usuario el 23/11, tras medirlos (ver la entrada del 23/11).
- **Probado en pantalla** en la copia aislada: la sección Stop, las tres ventajas, el embudo y un trade elegido. Con el
  motor 6 no se repitió la captura de cada trade.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Motor 6: lo que
corrigió el protocolo de pruebas (22/11)", y `pruebas_backtesting/REGISTRO.md`, "Etapa 7 · Correcciones"

---

### Altagracia Trading Suite - 22 Noviembre 2026: Scanner de Monedas para la Watchlist (plan y paso 1)

**Pedido:** un scanner que busque en Bybit las mejores monedas para operar según las condiciones del mercado y las muestre en la Watchlist de la suite, con el Pump Screener de WunderTrading como referencia. Primero, averiguar qué variables mirar y pensar a fondo qué hace falta. Con el plan aprobado, el paso 1. Decidido con el usuario:
- órdenes de 1,000 USDT de fábrica;
- cripto e innovación, sin las ST;
- las monedas del scanner no se graban hasta agregarlas a la suite;
- LPT, TRB y KAS se quedan.

**Cambios:**
1. **Plan** `docs/PLAN_SCANNER.md`:
   - la evidencia: screeners, "Stocks in Play" (elegir por volumen relativo), momentum, reversión en poco volumen, OI, funding y costo;
   - lo medido en Bybit (scripts y foto en `OrderFlowData/research/scanner/2026-11-22/`);
   - el diseño, cómo probar si sirve y cuatro pasos.
2. **Scanner en el servidor** (`server/scanner.py`):
   - mira los 831 perpetuos USDT con un pedido cada 30 s y elige candidatas por liquidez (unas 77);
   - mide, para cada una, el costo de operar en R, el volumen relativo contra días del mismo tipo, el movimiento propio contra BTC, la volatilidad, el OI y el funding;
   - arma las listas En juego, Tendencia con fuerza, Rápidos y Mis monedas, con el estado del mercado;
   - anota cada vuelta para juzgarlo después. Nunca envía nada.
3. **En la Watchlist:**
   - botón "Scanner" con su panel;
   - la cuadrícula puede mostrar las monedas de una lista (o las dos), con el porqué en cada celda;
   - fijar una moneda, "Agregar a la suite" y abrirla en el gráfico principal ("· sin grabar").
4. **Pruebas:** `scanner_checks.py` (100). Pasan también las demás del servidor y de la página.

**IMPORTANTE:**
- **La suite se reinicia sola al abrirla y arma la página nueva.** El scanner arranca 30 s después y su primera vuelta tarda de 40 a 74 s.
- **Probado en una copia aislada** con Bybit real (sin grabar ni bot), a 1366×768 en Nítido y Oscuro:
  - 77 candidatas, unos 310 pedidos por vuelta, sin rechazos;
  - el proceso sube unos 35 MB;
  - En juego, con 16 o 17 monedas, la encabezó PIEVERSE (volumen ×69, costo 0.02 R).

  No se vio la lista Rápidos en vivo ni en Electron.
- **Lo que vale la pena saber:**
  - la comisión taker de ida y vuelta es 0.14 ATR de 1 h en BTC: las más baratas en R son las líquidas que se mueven;
  - 8 de las 20 monedas de fábrica mueven menos de 10 M USD por día;
  - la suite no acepta monedas de una letra (H, A, B…): el scanner las mira.
- **Falta** (pasos 2 a 4): posicionamiento y listas Compresión y Posicionamiento extremo; el estudio en App 1 de si elegir por volumen relativo mejora las reglas, con el universo sin sesgo de supervivencia (Bybit da las 321 cerradas con sus velas); y, si lo confirma, los detectores y la central de alertas.

**Ver:** `docs/PLAN_SCANNER.md` y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Scanner (22/11)"

---

### App 1 - 22 Noviembre 2026: La EMA Leída en un Marco Mayor y DX con T1 por el Probador

**Pedido:** que el probador lea la EMA en velas de 4 horas y correr DX con T1 (el cierre de 4 horas a favor de su EMA 200) en la fase 1, con sus controles.

**Cambios:**
1. **EMA leída en un marco mayor** en el probador (`backend/rule_tester.py`, `lines[].tf`: 1 hora, 4 horas o 1 día). Las velas de la regla se unen en bloques UTC de ese marco, como el medidor VPA «leído en». Cada vela lee la EMA y el cierre de la última vela mayor ya cerrada, y la pendiente en 5 velas de ese marco. Solo en la EMA, y solo si se pide: una regla sin `tf` conserva su identidad.
2. **Ventana:** «leída en» en el filtro de la EMA, el trade elegido con su línea en escalones, y el texto de la regla («EMA 200 de 4 horas a favor»).
3. **El criterio de DXT** quedó fijado antes de correrlo en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` («DX con T1 por el probador»). Se corrió con `OrderFlowData/research/dale/2026-11-22/dxt.py`, sin guardar corridas en el registro del usuario.
4. **Pruebas:** `tests/test_line_tf.py` (3) y una más en `rulefacets.test.mjs` (15). Pasan también `test_structure.py`, `test_rule_tester.py`, `test_dale.py` y `test_trade_context.py`, y la página compila.

**IMPORTANTE:**
- **DXT no se queda:** 9,974 trades y +0.117 R por trade, contra 15,986 y +0.099 de DX. La diferencia (+0.018, de −0.019 a +0.055) no tiene margen, ni contra las anclas al azar. Con una posición a la vez, cada señal quitada deja entrar a otra.
- La tendencia ayuda a la mecánica, no a los apilados: con el filtro, las anclas al azar suben más que DX.
- **Se cierra la versión refinada:** el ripple, las salidas más lejanas, una orden por zona y la tendencia por el precio no le ganan a DX con margen. DX sigue con su registro en vivo.
- Como las demás líneas, el azar y el tramo del probador no copian el filtro de la EMA (la H1 del protocolo de pruebas).
- Reiniciar el backend de App 1 (9000) y recargar su página para usar «leída en».

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", «Filtros de línea», y `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`

---

### App 1 - 22 Noviembre 2026: DX con la Tendencia por el Precio y una Orden por Zona (Fase 1)

**Pedido:** probar en la fase 1 las dos ideas que quedaban para la versión refinada de DX: una orden por zona y la tendencia medida con el precio.

**Cambios:**
1. **Fijado antes de correrlo** en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` («Versión refinada de DX: una orden por zona y la tendencia por el precio»):
   - DX1: de las zonas que se arman en la misma vela y del mismo lado, solo la más cercana al precio;
   - tres cortes de tendencia al armarse la orden: T1, el cierre de 4 horas contra su EMA 200; T2, el de 1 día contra su EMA 50; T3, la pendiente de la EMA 50 de 4 horas;
   - el criterio de cada uno.
2. **Corrido** con `OrderFlowData/research/dale/2026-11-22/refinada_dx.py`, sin guardar corridas en el registro del usuario.

**IMPORTANTE:**
- **La tendencia por el precio pasa en los 3 cortes.** Con T1, DX da +0.143 R con la tendencia a favor contra +0.055 en contra: +0.088 (+0.042 a +0.134), en las 7 monedas, con la mitad de los trades. El medidor VPA (el ripple) no lo mostraba; el precio sí.
- **DX1 no se adopta:** su R por trade baja de +0.099 a +0.084, en 6 de 7 monedas. Tiene un 50% más de trades porque las órdenes unidas ocupaban la posición mucho tiempo, y su R total sube, pero el criterio fijado era el R por trade.
- **Lo que sigue:** DX con T1 por el probador en la fase 1, con sus controles. Para eso el probador tiene que leer la EMA en velas de 4 horas.

**Ver:** `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` y `OrderFlowData/research/dale/2026-11-22/REFINADA_DX.md`

---

### App 1 - 22 Noviembre 2026: El Ripple del VPA no le Suma a DX (Estudio de la Fase 1)

**Pedido:** usar para la versión refinada de DX el ripple de la sesión de los indicadores de volumen: el medidor del lector VPA leído en un marco mayor. Se miden dos momentos:
- A, al armarse la orden;
- B, mientras la limit espera: cancelarla si el marco mayor se pone en contra.

Así se sabe si vale la pena seguir con C, la señal en el marco mayor y la entrada DX en 30 minutos.

**Cambios:**
1. **Estudio fijado antes de correrlo** en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` («Versión refinada de DX: el ripple entre marcos»): 8 cortes en 4 horas y en 1 día y el criterio para seguir.
2. **Corrido en la fase 1** de las 7 monedas con almacén, con `OrderFlowData/research/dale/2026-11-22/ripple_dx.py`, sin guardar corridas en el registro del usuario.

**IMPORTANTE:**
- **Ningún corte pasa: el ripple no le suma a DX.** El más cercano, solo con el marco mayor de 4 horas a favor, deja el 26% de los trades y gana +0.043 R sobre lo que quita, con un margen que toca el cero.
- Con el medidor neutro, DX rinde menos que con él a favor o en contra: no hay una dirección.
- B va al revés: cancelar la limit cuando el marco mayor se pone en contra habría quitado trades que ganan igual o más.
- C no se hace por ahora.
- **Después, a pregunta del usuario:** con el stop y el objetivo 2 a 4 veces más lejos, la comisión baja de 0.13 a 0.03 R, pero lo que gana cada trade baja más (de +0.23 a +0.10 R antes de comisiones). El R neto pasa de +0.10 a +0.06 o +0.07, entran muchos menos trades y se pierde lo que aportaban los apilados. Ensanchar no ayuda (`ancho_dx.py`, plan, «Stop y objetivo más lejos»).
- La primera corrida tomó también AAVE (con almacén desde después de fijar el estudio) y le faltaba el medidor de 4 horas de BTC, ETH y SOL antes del 24/10/2021. Se repitió con las 7 monedas y las velas completas: da lo mismo.

**Ver:** `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, «Versión refinada de DX: el ripple entre marcos», y `OrderFlowData/research/dale/2026-11-22/RIPPLE_DX.md`

---

### Altagracia Trading Suite - 22 Noviembre 2026: DX en Vivo no Salta la Vela que Toca un Hueco

**Pedido:** al reiniciar la suite con DX ya en main, la vela de las 21:00 UTC no entró al registro: cada moneda siguió en 960 velas. El usuario pidió arreglarlo y llevarlo hasta la fusión.

**Causa:** el reinicio dejó 65 s sin grabar (21:27:30 a 21:28:36 UTC) en las 7 monedas. `of_elements` de App 1 no da una vela que toca un hueco hasta que la nube lo tapa. `dx_watch.py` avanzaba hasta donde decía el almacén, sin esa vela, y ya no volvía por ella.

**Cambios** (`12.AltagraciaTradingSuite/server/dx_watch.py`):
1. **Desde `since` no se salta ninguna vela.** La que falta (toca un hueco o pasa del último guardado) se espera hasta que la nube o el día oficial la completen, y las siguientes esperan con ella. El estado de la moneda dice cuál espera.
2. **Un registro que ya saltó una vela la vuelve a leer** (`_heal`). Lo anotado después se calcula otra vez:
   - la orden que esperaba o estaba abierta y con la vela completa no existe se anula, con un evento "anulada";
   - si algo final cambia, queda como estaba, con una revisión.
3. **Una vela que en dos días no llega se salta**, una sola vez, con un evento "hueco" en el registro.
4. **Panel:** las anuladas salen entre las últimas entradas y salidas de DX.
5. **Pruebas:** `dx_checks.py` suma 9 (48).

**IMPORTANTE:**
- La nube ya tapó el hueco del 22/11: al correr este código, el registro del usuario vuelve a leer desde la vela de las 21:00 UTC.
- **Probado en una copia de su registro** (el original no se tocó): en las 7 monedas vuelve a leer esa vela y quedan seguidas. Las órdenes que el hueco había armado una vela tarde (7) se anulan, y se arman en su vela. ARB, que tenía dos posiciones abiertas, queda con una.
- La suite del usuario corre lo de su carpeta principal: hay que ponerla al día con main y reiniciar la suite.
- Es cómo se leen los datos, no la regla ni el juicio de DX. Quedó anotado en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, "DX en vivo".

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "DX en vivo (22/11)"

---

### App 1 - 22 Noviembre 2026: Deslizamiento Real de QB con el Libro y Guía del VPA con Imágenes

**Pedido:** medir el deslizamiento real de la ruptura con volumen (QB), y una guía en PDF del VPA con imágenes reales de la app. Debe enseñar a usar lo programado y relacionarlo con el libro de Coulling, con un informe de las reglas corridas y recomendaciones.

**Cambios:**
1. **Deslizamiento real** (`OrderFlowData/research/vpa/deslizamiento_real_qb.py`, `DESLIZAMIENTO_REAL_QB.md`): órdenes a mercado simuladas sobre el libro completo grabado por la suite (13/11 al 22/11, 22 monedas), en la apertura de 4h y en la salida por el stop en movimientos rápidos.
   - A 10k USD cuesta de 0 R (BTC, ETH) a 0.04 R (GALA) por trade; RUNE, 0.12.
   - Fase 3, monedas nuevas con libro (546 trades): de +0.134 R a +0.120 con 10k, +0.107 con 50k y +0.069 con 250k.
   - El supuesto de 0.05% por lado (+0.104) era más duro que lo real hasta 50k.
   - Las de siempre siguen en negativo (−0.034 con 10k).
2. **Guía** `1.Altagracia_Crypto_Backtester/Backtester/GUIA_VPA.pdf` (21 páginas, reemplaza la del 21/11):
   - las ideas y la tabla «del libro al código»;
   - el tutorial con capturas reales: lector, panel, cuadro de la vela, modal, velas con ancho, probador, trade elegido, Observador;
   - el informe de todas las reglas;
   - qué explorar después.

**IMPORTANTE:**
- No cambió código de las apps: no hay que reiniciar nada.
- El libro cubre solo 9 días sin un desplome fuerte, aplicados a trades de otras fechas.
- Las capturas se tomaron en una copia aislada de App 1 con BTC.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LECTOR VPA", "Deslizamiento real con el libro" y "Guía en PDF"

---

### Altagracia Trading Suite + App 1 - 22 Noviembre 2026: DX en Vivo (paso 4 de las estrategias de Byko y Dale)

**Pedido:** seguir con el paso 4 del plan: llevar a la suite DX, la única regla de Byko y Dale que pasó las fases 2 y 3, como un detector en vivo que no envía nada al bot. El usuario pidió además entender la estrategia. Después opinó que le falta mirar la tendencia del mercado, y que podría servir refinando la lógica.

**Cambios:**
1. **Fijado antes de registrar,** en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, "DX en vivo":
   - la regla de las fases 2 y 3, sin cambiar nada, en las 7 monedas con almacén;
   - cómo se mide la ejecución con la cinta;
   - el juicio, con el R por trade de las 7 con la ejecución medida: a los 3 y a los 6 meses se descarta si su margen al 95% queda entero bajo cero; a los 12 meses pasa si queda entero sobre cero.
2. **Registro en vivo** (`12.AltagraciaTradingSuite/server/dx_watch.py`):
   - al cierre de cada vela de 30 minutos corre `rule_tester.run` de App 1 sobre lo visto en vivo;
   - anota las órdenes armadas, las entradas, las salidas con su R, las vencidas y las que se llenan con otra posición abierta;
   - cada vela se guarda como se vio y no se recalcula.
3. **La ejecución con la cinta:** en cada salida, el precio de una orden a mercado disparada en el stop o el objetivo, y con él el R con la ejecución medida. Además, si el precio pasó el objetivo.
   - Ese precio es el peor entre el trade del disparo y el promedio de los 100 ms siguientes.
   - Antes de registrar nada se corrigió el medio segundo que se había fijado primero: en una mecha de BTC tomaba precios de después de la vuelta.
4. **En la suite:** un panel en la Watchlist, debajo del Swing y de los sabios. Además, las limit de DX en la defensa de zona de la pestaña Mapa.
5. **App 1:** `rule_tester.run` suma `since` y `minutes` para el registro. Sin ellos, nada cambia.
6. **Pruebas:**
   - `dx_checks.py` de la suite (39): el registro vela a vela da los mismos trades que el probador, sin futuro, y al reiniciar no repite nada;
   - `test_dale.py` de App 1 suma 1 (13);
   - todas las del backend de App 1: 557 pasan y fallan las 2 de siempre. También pasan `run_checks.py`, `book_defense_checks.py` y `wise_smc_checks.py`.

**IMPORTANTE:**
- **El registro empieza cuando la suite corre este código.** La del usuario corre desde main: empieza al unir esta rama.
- **Probado con datos reales,** como si hubiera arrancado el 15/11, solo leyendo el almacén y la cinta. Esos días ya estaban en la fase 3: prueba el código, no la estrategia.
  - En las 7 monedas, lo anotado es igual a una corrida del probador.
  - 164 trades en 7.6 días: +0.27 R con la cuenta del probador y +0.26 con la ejecución medida.
  - Deslizamiento en los stops: 0.011% en la mediana; el 10% peor, más de 0.048%.
  - Una copia aislada del servidor registró en vivo, y el panel se vio en la Watchlist.
- **Zonas unidas:** si dos zonas se arman en la misma vela y del mismo lado, el probador las une. El stop queda lejos del 10% al 20% del ATR diario que pide Dale: 17 de 164 trades, con 2.8% del precio de riesgo y −0.32 R. Las fases 2 y 3 se corrieron así, y el registro lo conserva.
- **Confirmar la ventaja lleva tiempo:** las 7 monedas dan unos 650 trades por mes. Para confirmar con margen los +0.03 R de la fase 3 hace falta un año.
- **Una versión refinada** sería otra hipótesis: la tendencia a favor y una orden por zona. Se explora en la fase 1 y se juzga con su propio registro, sin tocar el de DX.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "DX en vivo (22/11)" y `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, "DX en vivo"

---

### App 1 - 22 Noviembre 2026: Hipótesis de los Apilados Desplazados (DX), Juzgada en las Fases 2 y 3

**Pedido:** juzgar la curiosidad de la fase 1 de Dale (las zonas desplazadas de los apilados ganaban) como una hipótesis nueva, fijada antes de correrla y juzgada en las fases 2 y 3.

**Cambios:**
1. **Fijada antes de correrla** en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, "Hipótesis nueva: los apilados desplazados (DX)":
   - la regla, las 7 monedas con almacén juntas y el control;
   - el criterio: R por trade positivo con margen y ventaja con margen sobre el azar y el tramo;
   - la fase 3, solo si pasaba la 2.
2. **DX** en el probador (`backend/dale.py`): el control de DS como regla, con su misma semilla. Su control son las mismas zonas ancladas en velas al azar ("¿Aporta anclar en los apilados?").
3. **Ventana:** DX va con las zonas de Dale, con su nombre y su control.
4. **Pruebas:** `test_dale.py` suma 2 (12). Todas las del backend de App 1: 556 pasan y fallan las 2 de siempre. La página compila y sus pruebas pasan.

**IMPORTANTE:**
- **Pasa la fase 2 y la fase 3**, por poco:
  - fase 2: 10,747 trades y +0.056 R por trade (de +0.028 a +0.084);
  - fase 3: 11,416 trades y +0.030 R (de +0.003 a +0.057);
  - en las dos le gana con margen al azar y al tramo.

  Es la única regla de los PDF de Byko y Dale que pasa.
- **Lo que la debilita:**
  - la ventaja se achica: +0.099, +0.056 y +0.030 en las tres fases;
  - antes de comisiones es estable (+0.18 R), pero los stops son de 0.6% del precio y la comisión se lleva de 0.12 a 0.14 R;
  - BTC pierde en las dos fases, por la comisión;
  - en la fase 3 las zonas ancladas en velas al azar casi la igualan.
- **Con deslizamiento** (medido después, sin cambiar el veredicto) aguanta solo con el objetivo como orden limit y el stop deslizando 0.02% o menos. Con las dos salidas a mercado y 0.02%, se va.
- Se corrió con `OrderFlowData/research/dale/2026-11-22/dx.py` y `costes.py`, sin guardar corridas en el registro del usuario. Resumen en `resumen.md` de esa carpeta.
- **Lo que sigue** según el plan es el paso 4: un detector en vivo en la suite, sin enviar nada al bot. Serían los primeros datos frescos de verdad, con el llenado y el deslizamiento reales.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ZONAS DE TRADER DALE CON EL PRIMER REGRESO (21/11/2026)", "Hipótesis DX"

---

### App 1 - 22 Noviembre 2026: Zonas de Trader Dale con el Primer Regreso (paso 3 de las estrategias de Byko y Dale)

**Pedido:** "Sigue con Dale", tras cerrar Byko. La idea de *Order Flow Trading Setups*: una zona marcada por el volumen, el precio se aleja una o dos velas completas y se entra en el primer regreso. El probador nunca lo había probado: AP y GR no se habían corrido, y ST solo a mercado en la vela del evento.

**Cambios:**
1. **Cifras fijadas antes de correr**, en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` (paso 3):
   - la zona se arma con 2 velas completas seguidas del mismo lado, sin tocarla, en 200 velas como mucho;
   - limit en su borde cercano, válida 200 velas, y stop entre el 10% y el 20% del ATR diario, como pide Dale;
   - 2R, en 30 minutos, y las variantes declaradas;
   - la condición para ser candidata, la misma de Byko.
2. **Cinco elementos** en el probador (`backend/dale.py`):
   - **DS, apilados**, **DN, nodo doble** y **DG, orden grande:** las franjas de ST, AP y GR, en las monedas con almacén;
   - **DA, acumulación:** el POC de la caja que termina con una ruptura, tras un movimiento de 3 ATR;
   - **DC, cluster del tramo:** el pico de volumen del tramo, mirado cada 5 ATR que crece. Es también el proceso manual del usuario.
3. **Control "zonas desplazadas":** las mismas zonas movidas de 1 a 3 ATR, con la misma mecánica. El informe "Todas" lo junta.
4. **Ventana:** las fichas, sus parámetros, el botón «Entrada, stop y objetivo de Dale» y "¿Aporta dónde estuvo el volumen?".
5. **Arreglado en el probador:** el tramo de una moneda cuyo almacén se está armando ya no se guarda, y uno guardado antes de que se escribieran sus días se vuelve a detectar (`_store_settled`). Pasó con SUI durante la fase 1.
6. **Pruebas:** `tests/test_dale.py` (10) y una más en `test_rule_tester.py` (17). Todas las del backend de App 1: 554 pasan y fallan las 2 de siempre.

**IMPORTANTE:**
- Como con Byko, el backend del usuario corre desde main y no conoce estos elementos hasta que se una esta rama. La fase 1 se corrió con `OrderFlowData/research/dale/2026-11-21/fase1.py`, sin guardar corridas en su registro.
- **Fase 1: ninguna es candidata** (16 corridas):
  - **dónde estuvo el volumen no aporta:** ninguna zona le gana con margen a sus zonas desplazadas. Los apilados dan +0.01 R por trade en 16,703 trades, y sus zonas desplazadas, +0.10;
  - **la mecánica le gana al azar, pero pierde:** entrar con una limit en el primer regreso da más que entrar a mercado al azar en 15 de 16 corridas. Aun así, salvo los apilados, todas pierden de −0.07 a −0.19 R;
  - **el proceso del usuario** (el cluster del tramo con el OI sostenido) tampoco: −0.10 y −0.13 R.
- **Cierre:** las cinco zonas quedan descartadas. Resumen en `OrderFlowData/research/dale/2026-11-21/resumen.md`. Después, la curiosidad de los apilados desplazados pasó las fases 2 y 3 como hipótesis nueva (entrada de arriba).
- **SUI:** el panel armó su almacén mientras corría la fase 1. El tramo a medio armar que quedó guardado se borró, y DS, DN y DG se repitieron con SUI: dan lo mismo.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ZONAS DE TRADER DALE CON EL PRIMER REGRESO (21/11/2026)" y `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`

---

### App 1 - 22 Noviembre 2026: El Ripple entre Marcos del VPA (Estudio y Filtro)

**Pedido:** el «ripple» de Coulling (el marco mayor manda): primero un estudio y, después, el filtro.

**Cambios:**
1. **Estudio** (fase 1, QB en 1h y 4h, con el medidor de 4h y de 1 día en su última vela cerrada):
   - va al revés del libro: con el marco mayor fuerte a favor, QB pierde en los cuatro grupos (de −0.14 a −0.48 R);
   - con el mayor neutro suele rendir más.
2. **Filtro del medidor en un marco mayor** en el probador: «leído en» 1 hora, 4 horas o 1 día, sin futuro, y el modo nuevo «que no esté a favor más de».
3. **Por el probador**, sin entrar con el marco mayor fuerte a favor: QB 4h pasa de +0.063 a +0.073 R en las monedas nuevas y de +0.14 a +0.13 en las de siempre. QB 1h pierde con o sin el filtro. No mueve la ventaja: el ripple no se lleva a la fase 2.
4. **Pruebas:** `test_vpa.py` suma 2 (10) y `rulefacets.test.mjs` 1 (14).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- Las corridas de QB en 1h y con el filtro quedaron en el registro y en el tablero, solo en la fase 1.
- No se vio en pantalla: la página compila.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LECTOR VPA", "El ripple entre marcos" y `OrderFlowData/research/vpa/RIPPLE_QB.md`

---

### App 1 + Altagracia Trading Suite - 22 Noviembre 2026: Deslizamiento de la Ruptura con Volumen, el Observador contra el Lector VPA y Signos en el Modal

**Pedido:** medir el deslizamiento de la ruptura con volumen (QB), que el Observador compare las lecturas del usuario con las del lector VPA, y poner en el modal del lector, junto a cada casilla, el signo que se ve en el gráfico.

**Cambios:**
1. **Deslizamiento de QB** (`OrderFlowData/research/vpa/deslizamiento_qb.py`, sobre las corridas guardadas):
   - el stop de 1.5 ATR en 4h es ancho: 0.05% por lado cuesta 0.02 a 0.04 R por trade;
   - fase 3 en las 43 monedas nuevas: de +0.09 a +0.06 R con 0.05% (el margen apenas toca el cero) y +0.04 con 0.10%;
   - deja el R en cero con unos 0.18% por lado.
2. **Observador contra el lector:** cada orden guarda lo que decía el Lector VPA al decidir, en su marco, en 1 hora y en 4 horas: el medidor a favor, neutro o en contra (desde ±0.3) y los elementos Q de las 3 últimas velas. Las órdenes de antes se leen una vez y quedan en `observer/vpa_readings.json`.
   - En cada orden cerrada, la fila «Lector VPA»;
   - en el informe, «Tú contra el lector VPA» (acierto y R según el lector) y seis condiciones nuevas.
3. **Modal del Lector VPA:** cada elemento con su signo entre paréntesis: «Ruptura con volumen (▲)».
4. **Suite:** su journal muestra la fila del lector en los trades nuevos.
5. **Pruebas:** `test_observer.py` suma 3 (60), `observer.test.mjs` 1 (45) y `journal_checks.py` de la suite pasa (89).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. La suite se reinicia sola al abrirla y arma la página nueva.
- La primera vez, el informe del Observador tarda unos 20 s mientras lee el lector de las órdenes anteriores.
- Con las 32 órdenes cerradas del usuario: con el lector a favor, 8 órdenes, 75% y +1.24 R; neutro, 19, 21% y −0.31 R; en contra, 5, 40% y −0.02 R. Son muy pocas para concluir.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LECTOR VPA", "Deslizamiento", "El Observador contra el lector" y "Signos en el modal"

---

### Altagracia Trading Suite + Collector de Northflank - 22 Noviembre 2026: Hyperliquid También en la Nube

**Pedido:** el usuario preguntó por el cupo de Northflank y si convenía una segunda cuenta para guardar Hyperliquid. Como es un prototipo, tiene que ser gratis: va dentro del collector que ya existe.

**Cambios:**
1. **Lista de cuentas por partes** (`hl_recorder.py`): el leaderboard (~38 MB) se lee a medida que llega, sin tenerlo entero en memoria. Con la lista real da las mismas 1,218 cuentas, con 1 MB de memoria contra 258 MB. Vale también en el PC.
2. **Collector de Northflank:** corre el mismo grabador (copia exacta) y guarda 14 días (`HL_KEEP_DAYS`), unos 180 MB. Rutas para bajar cada día desde un byte.
3. **Suite** (`hl_cloud.py`): cada 10 minutos baja lo nuevo a `OrderFlowData/live/hyperliquid_cloud`. `hl_recorder.read_rows` junta PC y nube.
4. **Pruebas:** `hl_checks.py` (34) y `hl_cloud_checks.py` (16).

**IMPORTANTE:**
- **Desplegado el 22/11** (build `clear-muscle-9783`, commit 0db5b61 de la rama `deploy`). En la nube: la lista de cuentas (46,409 filas, 1,217 cuentas) bajó en segundos y la primera vuelta completa tardó 226 s, con 1,009 posiciones. El servicio quedó en 181 de 512 MB. Antes de reiniciarlo, tras 8 días encendido, estaba en 362 MB.
- La suite se reinicia sola al abrirla y desde ahí baja lo de la nube. Probado contra la nube real, en una carpeta temporal: la primera vuelta bajó 126 KB y la segunda, nada.
- La página de Northflank tardó unos 3 minutos en cargar: su archivo principal baja a unos 25 KB/s.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Hyperliquid (21/11)", "En la nube (22/11)", y `5.Order_flow/cloud_collector/DEPLOY_NORTHFLANK.md` sección "Hyperliquid (22/11/2026)"

---

### App 1 - 21 Noviembre 2026: Orden de las Órdenes que se Llenan en la Misma Vela (motor 5)

**Pedido:** el protocolo de pruebas del backtesting global (`1.Altagracia_Crypto_Backtester/Backtester/pruebas_backtesting/`) encontró en la etapa 3 un fallo grave del motor, F-04. En el punto de control, el usuario pidió corregirlo antes de seguir.

**Cambios:**
1. **El fallo:** con limit u orden stop y una posición a la vez, si las órdenes de dos señales se llenaban en la misma vela, entraba la de la señal más vieja, aunque los minutos dijeran que la otra se llenó antes.
   - Con limit favorecía a la regla: la orden más vieja suele estar más adentro, así que se llena después y a mejor precio.
   - Los controles al azar entran a mercado y no lo tenían.
2. **Arreglo:** `_fill_time()` da cuándo se llena cada orden en su vela, por los minutos o por el recorrido supuesto, y `run()` ordena por eso dentro de la vela del llenado. Solo si empatan va primero la señal más vieja.
3. **Motor 5:** las corridas anteriores con órdenes que esperan y una posición a la vez no se reusan ni se cuentan. Siguen en el disco.
4. **Pruebas:** `test_fill_order.py` (11; con el motor anterior fallan las de orden). `test_williams_smc.py` dice ahora qué corridas deja fuera cada versión.

**IMPORTANTE:**
- **En main desde el 23/11** (PR #53). Hay que reiniciar el backend de App 1 (9000) y recargar su página.
- **Medido** en BTC 4h, fase 1, con limit en el FVG: en todas las velas con dos llenados entraba la que se llenó después. El R medio pasa:
  - borde cercano: de +0.241 a +0.200;
  - mitad: de +0.018 a +0.008;
  - borde lejano: de −0.124 a −0.150;
  - con trailing: de +0.044 a +0.025.

  Con orden stop casi no cambia. La selección se comprueba con el oráculo A del protocolo, con su propio cálculo del minuto del llenado.
- **Corridas del usuario:** las 1,793 a mercado no cambian. Quedan fuera 68 con limit (VA abandonada y las búsquedas 1 y 5), ninguna de las cuales pasó una fase.
- **No cambia (H15, por decidir):** una orden que se llena en la vela en que salió el trade anterior no entra, aunque se llene después de la salida.
- Todas las del backend de App 1: 531 pasan y fallan las 2 de siempre.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Orden de llenado dentro de la vela (motor 5, 21/11)", y `pruebas_backtesting/DEFECTOS.md` (F-04)

---

### App 1 - 21 Noviembre 2026: Elementos de Byko en el Probador (paso 2 de las estrategias de Byko y Dale)

**Pedido:** "Sigue con Byko", tras aprobar el concepto y bajar el OI de 5 minutos.

**Cambios:**
1. **Cifras fijadas antes de correr**, en `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md` (paso 2):
   - las reglas: 1 hora, las cajas de la pestaña Régimen, entrada a mercado, stop en el borde lejano de la zona con 0.1 ATR y objetivo de 3R;
   - las variantes declaradas;
   - la condición para ser candidata a la fase 2: R positivo, ventaja sobre el azar y el tramo, y diferencia positiva contra "sin la firma", las tres con margen.
2. **Cuatro elementos** en el probador (`backend/byko.py`):
   - **FB, falso rompimiento:** perfora el borde de una caja y vuelve adentro. Firma: llegada impulsiva y volumen 3 veces o más el de su hora;
   - **BA, ruptura tras acumulación:** firma, 6 velas pegadas al borde con mínimos crecientes;
   - **TA, trampa de absorción:** en el borde, el OI salta y el precio no avanza;
   - **PO, purga de OI:** el OI cae de golpe al final de un movimiento acelerado con volumen.
3. **Control "sin la firma":** cada corrida repite la regla con los candidatos que no la cumplen (como el barrido sin liquidaciones). El informe "Todas" lo junta para todas las monedas.
4. **Ventana:** las fichas, sus parámetros con las cifras del plan, «Vas a correr» y "¿Aporta la firma de Byko?".
5. **Pruebas:** `tests/test_byko.py` (9). `test_stocks.py` se ajustó: las acciones no tienen OI, así que tampoco trampa ni purga. Todas las del backend de App 1: pasan todas, salvo las 2 de siempre.

**IMPORTANTE:**
- El backend del usuario corre desde main y no conoce estos elementos hasta que se una esta rama. Por eso la fase 1 se corrió con un script aparte que no guarda corridas en su registro: `OrderFlowData/research/byko/2026-11-21/fase1.py`, con los resultados en `resultados.json` y `resumen.md` de esa carpeta.
- **Fase 1:**
  - el falso rompimiento no funciona: en 1 hora, con 6,135 trades, pierde como el azar, y en 4 horas la firma empeora;
  - la ruptura tras acumulación es candidata a la fase 2 solo en 4 horas y en las monedas nuevas: 95 trades, +0.58 R, con margen sobre el azar, el tramo y las rupturas sin la firma. La pone casi toda 2022 y los cortos, y fue una de 10 corridas.
- **Fase 2 de la ruptura en 4 horas** (aprobada por el usuario, con el criterio fijado antes): **no pasa y queda descartada.** En las monedas nuevas da 74 trades y −0.43 R, y pierde con margen contra los tres controles. En las de siempre, 11 trades y +0.07 R; en las acciones, 33 y −0.59 R.
- **Trampa y purga** (fase 1, al terminar la bajada del OI):
  - **trampa:** no es candidata. En 1 hora, en las monedas nuevas, el salto del OI separa algo (+0.29 R contra las llegadas sin él, con margen), pero no le gana al azar ni al tramo, y con el OI de Bybit solo se va;
  - **purga:** pierde como el azar.
- **Cierre:** ninguna de las cuatro reglas de Byko da ventaja (22 corridas de la fase 1 y una de la fase 2). Resumen en `OrderFlowData/research/byko/2026-11-21/resumen.md`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ELEMENTOS DE BYKO EN EL PROBADOR (21/11/2026)"

---

### App 1 - 21 Noviembre 2026: OI de 5 Minutos de Bybit y Binance (paso 1 de las estrategias de Byko y Dale)

**Pedido:** leer tres PDF de estrategias aparte y dar un concepto para App 1 y la suite: dos de Byko (Bikotrading: tres firmas del OI, falso rompimiento y ruptura) y *Order Flow Trading Setups*, de Trader Dale. El usuario aprobó el concepto: dos experimentos, cómo llega el precio al borde y la zona con el primer regreso. Después preguntó por qué bajar el OI de 1 hora de Bybit y el de 5 minutos de Binance, en vez de los dos marcos de los dos.

**Cambios:**
1. **Plan:** `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`, con:
   - las reglas literales de los PDF y lo que falta fijar antes de correrlas;
   - los controles propios: el mismo borde sin la firma y zonas al azar con la misma mecánica;
   - cuatro pasos.
2. **OI de 5 minutos** de Bybit y de Binance, desde que listan cada moneda (`backend/oi_history.py`, en `OrderFlowData/oi/5m/`):
   - el OI es una foto: 15 minutos, 1 hora y 4 horas salen de tomar el de 5 minutos en su marca;
   - Binance trae, además, las proporciones de largos y cortos y la de compra contra venta agresiva;
   - la lectura no mira el futuro: cada dato se usa 5 minutos después de su marca;
   - da la suma de los dos: Binance + Bybit ÷ 2;
   - `market_update.py` pone al día lo nuevo al arrancar el backend.
3. **Pruebas:** `tests/test_oi_history.py` (14). Pasan también las de `test_market_update.py`.

**IMPORTANTE:**
- La nota "5min ~416 días (límites de Bybit)" era el tope del descargador viejo: Bybit da 5 minutos desde que lista cada moneda. Quedó corregida en `1.Altagracia_Crypto_Backtester/CLAUDE.md`.
- **Ningún filtro usa todavía esta serie**, así que ninguna regla ya corrida cambia. La usarán los elementos de Byko (paso 2).
- **La bajada completa de las 50 monedas** se lanzó aparte el 21/11. Si se corta, se retoma con `python -B oi_history.py --backfill`. Registro en `OrderFlowData/oi/5m/descarga.log`.
- **Comprobado en ARB:**
  - las 3,333 marcas de 4 horas son iguales a las de `ARBUSDT_4h.json`;
  - Binance trae ceros sueltos (57) y 4 huecos propios.
- El código está en la rama de esta sesión: la actualización automática llega al backend del usuario cuando se una a main.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "OI DE 5 MINUTOS DE BYBIT Y BINANCE (21/11/2026)" y `docs/PLAN_ESTRATEGIAS_BYKO_DALE.md`

---

### Altagracia Trading Suite + App 1 - 21 Noviembre 2026: Indicador "Liquidaciones Hyperliquid" y Grabación Cada Minuto

**Pedido:** tras ver el mapa de liquidaciones de Hyperliquid, el usuario eligió llevarlo como indicador al gráfico principal, y preguntó si se podía grabar minuto a minuto para el mapa.

**Cambios:**
1. **Indicador "Liquidaciones Hyperliquid"** en la lista del gráfico principal de la suite:
   - las 3 franjas más cargadas de cada lado: cortos arriba, largos abajo;
   - cada una con su USD, sus cuentas y a qué % del precio está;
   - se puede elegir para el análisis del trade;
   - se actualiza cada minuto.

   El código está en App 1 (`HyperliquidLiqIndicator.js`, `hlLiquidations.js`), que no lo ofrece.
2. **Grabación más fina:**
   - el estado de cada moneda pasa de cada 5 minutos a cada minuto;
   - nueva vuelta rápida cada minuto con las cuentas que tienen liquidaciones a menos de 10% del precio, hasta 200 (`fast/`);
   - las 1,200 cuentas siguen cada 15 minutos: la API no deja consultarlas todas cada minuto.
3. **Arreglado:** la primera vuelta de posiciones llegaba unos 20 minutos después de abrir la suite: si la lista de cuentas todavía bajaba, dormía la vuelta entera. Ahora reintenta cada 30 s.
4. **Pruebas:** `hl_checks.py` (29) y `hlliquidations.test.mjs` de App 1 (6). `liquidations.test.mjs` sigue con su falla de siempre.
5. **Probado en pantalla** en una copia aislada de la suite (BTC 15m y 4H): las franjas, sus etiquetas, el estado y el menú de análisis. No en Electron.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. El indicador viene apagado: se enciende en "Indicadores".
- Las franjas son de cuentas concretas, a veces de una sola. No está validado contra el azar: el estudio necesita semanas de datos.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Hyperliquid (21/11)"

---

### App Android (carpeta 13) + Altagracia Trading Suite - 21 Noviembre 2026: App de Solo Lectura y Pantalla del QR (fase 2)

**Pedido:** seguir con la fase 2 de la app Android: la app de solo lectura, la pantalla del QR en la suite y ver las posiciones de Bybit con el PC apagado.

**Cambios:**
1. **App** (`13.AltagraciaMobile`, React + Vite + Capacitor 7):
   - inicio con la cuenta activa, el P&L abierto y las posiciones sin stop;
   - posiciones con P&L, stop, objetivo, "Al SL" y "Al TP";
   - trades de 30 días con su decisión y sus capturas;
   - avisos, guardados en el celular;
   - ajustes: emparejar por QR o pegando el código, avisos y claves del modo directo.
2. **Modo directo:** sin respuesta de la suite, la app lee posiciones y saldo directo de Bybit con una clave de solo lectura guardada en el celular. Solo hace GET.
3. **Suite:** Bot > "Configuración y riesgo" > "Celulares (app Android)": emparejar con QR, revocar y aviso de prueba.
4. **Puerta móvil:** corrige el reloj del celular y deja leer a la página local de la app.
5. **Pruebas:** `13.AltagraciaMobile/tests/app.test.mjs` (8) y `mobile_checks.py` de la suite (90).

**IMPORTANTE:**
- **El APK no se armó:** este PC no tiene Java ni el SDK de Android. Los pasos están en `13.AltagraciaMobile/CLAUDE.md`.
- **Probado en el navegador** a tamaño de celular, contra una puerta de demostración con datos inventados.
- **No probado:** en un celular, el lector de QR, los avisos push, el modo directo contra Bybit real ni la pantalla del QR de la suite en pantalla.
- La suite se reinicia sola al abrirla e instala el paquete nuevo de la página (`qrcode`).
- Falta la fase 3: cerrar una posición desde la app, con huella y confirmación.

**Ver:** `13.AltagraciaMobile/CLAUDE.md` y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Puerta móvil"

---

### Altagracia Trading Suite - 21 Noviembre 2026: Puerta Móvil (fase 1 de la app Android)

**Pedido:** una app Android para seguir los trades que el bot abre en Bybit y, cuando exista, en Alpaca: aviso al abrirse una posición, las capturas de apertura y cierre, y cerrar una posición desde el celular. El usuario aceptó el concepto y pidió la fase 1. También pidió ver las posiciones de Bybit con el PC apagado.

**Cambios** (solo el servidor de la suite; la app todavía no existe):
1. **Puerta móvil** (`server/mobile_gate.py`): otra aplicación, en su propio puerto (13002), apagada de fábrica. Solo lectura: resumen, posiciones, trades con sus imágenes y eventos. Sin rutas de órdenes ni de claves.
2. **Celulares emparejados** (`server/mobile_devices.py`): el secreto se muestra una vez en el PC (para un QR) y cada pedido va firmado, con hora y número único.
3. **Vigilante y avisos** (`server/mobile_events.py`): lee el bot cada 5 s y anota aperturas, cierres con P&L y R, avisos críticos, pausa y bot sin responder. Los envía por Firebase cuando esté configurado.
4. **Pruebas:** `server/tests/mobile_checks.py` (86).

**IMPORTANTE:**
- **Nada cambia hasta encenderla:** hace falta `mobile_host` (la IP de Tailscale del PC) en `config/suite.json`.
- **Avisos push:** faltan el proyecto de Firebase del usuario y el paquete `google-auth`, que no está instalado.
- **Con el PC apagado** (fase 2): la app leerá las posiciones directo de Bybit con una clave de solo lectura guardada en el celular.
- **Alpaca:** el bot no opera ahí. Todo lleva el campo `broker` para sumarlo después.
- **No probado** con un celular, Tailscale, Firebase real ni el bot real.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Puerta móvil (21/11): fase 1 de la app Android"

---

### Altagracia Trading Suite - 21 Noviembre 2026: Grabación de Hyperliquid (paso 2 del plan on-chain)

**Pedido:** grabar Hyperliquid, el paso 2 de `docs/PLAN_INDICADORES_ONCHAIN.md`. Sus posiciones con precio de liquidación son públicas, pero su historia gratis empieza en 2025.

**Cambios:**
1. **`server/hl_recorder.py`:** arranca con el servidor de la suite y solo lee la API pública `info`. Graba en `OrderFlowData/live/hyperliquid/`:
   - el estado de cada moneda de la suite cada 5 minutos: interés abierto, funding, precio marca y de oráculo, prima y volumen;
   - una vez al día, las cuentas a seguir: 300 por capital y 1,000 por volumen del mes, unas 1,200;
   - sus posiciones, con su precio de liquidación, cada 15 minutos.
2. **Rutas:** `/api/hyperliquid/status`, `/ctx/{símbolo}` y `/liqmap/{símbolo}` (el USD que se liquidaría por franja de precio). `/api/suite/status` trae `hyperliquid`.
3. **Pruebas:** `server/tests/hl_checks.py` (22). Siguen pasando `run_checks.py` (46) y `book_checks.py` (69).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla, y graba desde entonces. `SUITE_HL=0` lo apaga.
- Graba solo con la suite abierta: para semanas seguidas habría que llevarlo a Northflank.
- **Medido en vivo el 21/11:**
  - las cuentas a seguir tardan 2.5 minutos, una vez al día;
  - la vuelta de posiciones tarda 5 minutos;
  - en BTC, 150 M USD de largos y 170 M de cortos se liquidarían a menos de 25% del precio;
  - ocupa unos 6 MB por día.
- **Falta:** el indicador del mapa en el gráfico y, con semanas de datos, el estudio contra niveles al azar.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Hyperliquid (21/11)"

---

### App 1 - 21 Noviembre 2026: Objetivo Mixto con los Flujos On-Chain

**Pedido:** tras ver que el filtro de emisión de stablecoins no mejora la ventaja de las reglas, el usuario propuso usarlo para el objetivo: en los días que pasa, buscar un objetivo más alto porque el mercado da más, y en los demás dejar el de siempre. Después pidió confirmarlo con la regla mixta en la fase 1 y llevarlo a la app.

**Lo medido** (fase 1, 4h, Impulso, FVG nuevo y Ruptura de caja, las 7 monedas de siempre y las 43 nuevas):
1. **Con el filtro, los trades llegan más lejos.** De 3R a 5R el R por trade sube en las tres reglas. Sin el filtro, subir el objetivo empeora.
2. **La regla mixta** (5R con la emisión de 30 días a favor, 3R sin ella) en una corrida, con los controles usando la misma salida:
   - da el mayor R total en 5 de 6 casos. Impulso en las monedas nuevas: +623 R, contra +376 con 3R siempre y +548 con 5R siempre;
   - sube en 2021, 2022 y 2023.
   - Mejora la salida, no la entrada.

**Cambios:**
1. **Salida "Otro objetivo con los flujos on-chain a favor"** en el probador (`exit.chainTarget`). Solo va con el objetivo en R y sin arrastre. Los controles al azar y del tramo usan la misma salida. Cada trade guarda `chain_on`.
2. **Comprobado:** da los mismos números que el script del estudio.
3. **Pruebas:** `test_onchain_flows.py` suma 1 (7). `rulefacets.test.mjs` suma 1 (13).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- Es un hallazgo de la fase 1, que ya se miró. La prueba de la fase 2 quedó definida antes de mirar en `docs/PLAN_INDICADORES_ONCHAIN.md`.
- **Fase 2 (corrida el mismo día): no pasa.** En las monedas nuevas da menos R total en las tres reglas: Impulso +520 contra +608 con 3R siempre. Los días con el filtro fueron los peores, al revés que en la fase 1. La emisión queda como dato. Las tres reglas con 3R sí pasan la fase 2 contra los controles.
- No se vio en pantalla.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "FLUJOS ON-CHAIN (21/11/2026)" y `OrderFlowData/research/onchain/2026-11-21/`

---

### App 1 + Altagracia Trading Suite + Entrenamiento - 21 Noviembre 2026: Fase 2 de la Ruptura con Volumen, Velas con Ancho por Volumen y Etapa VPA del Gimnasio

**Pedido:** tres cosas: correr la fase 2 de la ruptura con volumen, las velas con ancho por volumen y una etapa del VPA en el Gimnasio.

**Cambios:**
1. **Fase 2 de la ruptura con volumen** (4h, a mercado, stop 1.5 ATR, 3R):
   - en las 43 monedas nuevas pasa en las dos fases: en la fase 2 da +0.21 R por trade, con 2,985 trades, +0.22 sobre el azar y +0.18 sobre el tramo, con margen, en 35 de 43 monedas;
   - en las 7 de siempre la fase 2 da +0.16 R: supera al azar con margen y al tramo sin él.

   Es la primera regla del VPA que pasa la fase 2. Las corridas quedaron en el registro y en el tablero.
2. **Velas con ancho por volumen**, una opción del Lector VPA:
   - el cuerpo es más ancho con más volumen frente a lo normal de su hora; con el volumen normal queda el ancho de siempre;
   - las velas no se mueven en el tiempo;
   - vale en la simulación manual, el 2.º gráfico, el backtesting global y la suite.
3. **Etapa «Leer el VPA»** del Gimnasio, que pasa a llamarse **Gimnasio Trading**, con cinco habilidades y sus fichas para `/entrenar`. El entrenador de la página ya conoce el lector, y `verificar.py` da la lectura VPA de la vela.
4. **Pruebas:** `vpa.parity.test.mjs` suma 1 (8).

**IMPORTANTE:**
- Basta recargar la página de App 1: el backend no cambió en esta entrada. La suite se reinicia sola al abrirla y arma la página nueva.
- El Gimnasio publicado ya tiene la etapa nueva. Las sesiones anotadas antes siguen igual.
- **Probado en pantalla** con una copia aislada en BTC 4h, midiendo los cuerpos de las velas con la opción apagada y encendida. App 1 y la suite compilan. La etapa del Gimnasio no se vio en pantalla: su código es válido.
- **Fase 3, corrida después:** en las 43 monedas nuevas pasa (+0.09 R por trade, 2,765 trades, +0.09 sobre el azar y +0.13 sobre el tramo, con margen, 31 de 43 monedas), con la ventaja a la mitad de la fase 2; en las 7 de siempre cae (−0.02 R). Ver `OrderFlowData/research/vpa/FASE3_QB.md`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LECTOR VPA" y `OrderFlowData/research/vpa/FASE2_QB.md`

---

### App 1 - 21 Noviembre 2026: Flujos On-Chain en el Backtesting Global (paso 1 del plan on-chain)

**Pedido:** evaluar indicadores de la actividad de las blockchains (como el flujo privado y el MEV) que avisen un movimiento del precio, y usarlos en el backtesting global con datos gratis de varios años. Después, dejar un plan con el paso a paso.

**Lo que se encontró:**
- el MEV y el flujo privado quedaron descartados: son efectos de segundos en los DEX;
- lo único gratis con años de historia son los datos diarios de Coin Metrics;
- Dune ya no es gratis para correr consultas;
- Hyperliquid solo tiene historia desde 2025, así que hay que grabarlo.

**Cambios:**
1. **Datos:** `backend/onchain_flows.py` baja de Coin Metrics a `OrderFlowData/onchain/`:
   - flujos de BTC y ETH a los exchanges y su saldo, desde 2011 y 2015;
   - la emisión de USDT y USDC;
   - `market_update.py` los pone al día al arrancar el backend.
2. **Filtro "Flujos on-chain (diarios)"** en el probador, con gen en la búsqueda genética, apagado de fábrica. Dos medidas en z-score contra el año anterior:
   - el flujo neto a los exchanges;
   - la emisión de stablecoins.
   Cada dato se usa desde las 06:00 UTC del día siguiente.
3. **Plan:** `docs/PLAN_INDICADORES_ONCHAIN.md`, con cinco pasos:
   - flujos diarios (hecho);
   - grabar Hyperliquid;
   - mempool de BTC;
   - stablecoins por hora, de pago, solo si algo muestra ventaja;
   - en vivo en la suite.
4. **Pruebas:** `test_onchain_flows.py` (6). `rulefacets.test.mjs` suma la pieza nueva (11).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Primer estudio** (fase 1, 4h, siete monedas):
  - la emisión de stablecoins a favor sube el Impulso de +0.16 a +0.38 R por trade, sobre los dos controles, en las 7 monedas;
  - pero son 137 días distintos, casi todo de 2022 y 2023: es candidata, no resultado.
- **Flujo neto:** mejora hasta las entradas al azar, pero no les suma a las reglas.
- **Licencia:** Coin Metrics es no comercial (CC BY-NC 4.0).
- **No se probó en pantalla.**

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "FLUJOS ON-CHAIN (21/11/2026)" y `docs/PLAN_INDICADORES_ONCHAIN.md`

---

### App 1 - 21 Noviembre 2026: VPA, Causa y Efecto y Salida VPA (Fases 3 y 4)

**Pedido:** seguir con las fases 3 y 4 de la propuesta del VPA, y una guía en PDF para usarlo.

**Cambios:**
1. **Fase 3, causa y efecto (solo estudio):** el largo y el alto de una congestión no predicen lo que recorre su ruptura (ρ de −0.08 a +0.08, 4h y 1h, en las monedas de siempre y en las nuevas). El objetivo medido no gana a uno fijo. No se agregó un objetivo por la congestión.
2. **Fase 4, salida VPA** en el probador: sale en la apertura siguiente al primer aviso en contra, con las lecturas que se marquen (clímax o frenado, esfuerzo en contra, retroceso con volumen, medidor en contra, esfuerzo que se agota) y armada desde N R. Los controles al azar usan la misma salida.
3. **Medido** (fase 1, 4h, tres entradas):
   - con todas las lecturas sale a las 2 o 3 velas y la ventaja casi desaparece;
   - con una sola queda como un objetivo de 3R;
   - ninguna supera al trailing de 4 ATR.
4. **Guía** `1.Altagracia_Crypto_Backtester/Backtester/GUIA_VPA.pdf`.
5. **Pruebas:** `test_vpa.py` suma 1 (8), `rulefacets.test.mjs` 1 (12) y `ruletester.test.mjs` una comprobación (15).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Probado en pantalla** con una copia aislada, en el backtesting global con BTC 4h: la salida VPA encendida, la corrida y un trade con su salida. Las del probador en el backend (76) pasan.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LECTOR VPA", "Fase 3" y "Fase 4"

---

### App 1 + Altagracia Trading Suite - 21 Noviembre 2026: Lector VPA (Volume Price Analysis de Anna Coulling)

**Pedido:** leer *A Complete Guide To Volume Price Analysis* de Anna Coulling y proponer qué aprovechar. La autora dice que VPA "es un arte" y no se automatiza; el usuario cree que sí, con algo difuso que se adapte. Eligió las fases 1 y 2 de la propuesta.

**Cambios:**
1. **Lector VPA** (`vpa.js` y `backend/vpa.py`, iguales al bit), con reglas propias: el libro no trae números.
   - Volumen y rango de cada vela contra la mediana de su misma hora en 30 días.
   - Cada lectura es un grado de 0 a 100%: esfuerzo sin resultado, resultado sin esfuerzo, validado, estrella, martillo, hanging man, doji y esfuerzo que se agota.
   - El tramo y lo que lleva recorrido pesan las lecturas de giro.
   - Un medidor de fuerza y debilidad suma la evidencia de cada vela y se desvanece: ninguna vela decide sola, como pide el libro.
2. **Indicador "Lector VPA"** en la simulación manual, el 2.º gráfico, el backtesting global y la suite (gráfico y Watchlist), con su modal: panel con el medidor, los elementos sobre las velas con su grado y el cuadro de cada vela para "Incluir en el análisis".
3. **Probador:**
   - ocho elementos: esfuerzo sin resultado, ruptura con volumen, ruptura sin volumen, retroceso sin volumen, prueba de poco volumen, frenado o techo, clímax y cruce del medidor;
   - el filtro del medidor (a favor, o que no esté en contra), con los controles al azar filtrados igual y su fila en el trade elegido;
   - la búsqueda genética lo suma apagado de fábrica.
4. **Estudio con el delta real** (fase 1, seis monedas): en las velas de esfuerzo sin resultado el lado contrario al color pesa más, como dice el libro. En la estrella con volumen alto pesan más los compradores agresivos: son los atrapados.
5. **Fase 1 por el probador** (4h, siete monedas):
   - la ruptura con volumen da +0.12 a +0.14 R por trade, +0.12 sobre los controles, 6 de 7 monedas, en el borde de su margen;
   - el esfuerzo sin resultado no anticipa el giro: seguir el color de la vela da +0.14;
   - la prueba de poco volumen (−0.23) y el cruce del medidor (−0.11) pierden en todas las monedas;
   - como filtro, el medidor no mejora al FVG nuevo ni a la ruptura de caja.
6. **Pruebas:** `test_vpa.py` (7), `vpa.parity.test.mjs` (7) y una más en `rulefacets.test.mjs` (11).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. La suite se reinicia sola al abrirla y arma la página nueva.
- Son 16 reglas probadas sobre los mismos datos: la ruptura con volumen es candidata a la fase 2, no un resultado.
- **Probado en pantalla** con una copia aislada, en el backtesting global con BTC 4h: el panel, las marcas, el modal y una corrida con su trade elegido. No se vio la simulación manual, el 2.º gráfico ni la suite.
- Todas las del backend de App 1: 509 pasan y fallan las 2 de siempre. En la página solo falla `liquidations.test.mjs`, como desde el 13/11.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LECTOR VPA: VOLUME PRICE ANALYSIS DE COULLING (21/11/2026)" y `OrderFlowData/research/vpa/`

---

### App 1 - 21 Noviembre 2026: Ruptura de Fractal sin Futuro y Monedas Nuevas en 15m y 5m (Backtesting Global)

**Pedido:** una corrida de los sabios de Williams en 15m, fase 1, en todas las monedas, tomó solo 8 y daba cifras prometedoras (684 trades, +0.21 R por trade, 8 de 8 monedas positivas). El usuario pidió revisarla, y después bajar las velas de las monedas nuevas en los demás marcos.

**Cambios:**
1. **La ruptura de fractal miraba el futuro:**
   - con entrada a mercado, el evento iba en la vela en que se supo el fractal, pero solo existía si el precio lo rompía después;
   - en los 684 trades la regla decidió antes de la ruptura.

   Ahora, salvo con la orden stop (que espera en el fractal, como en el libro), va en la vela que lo rompe. La suite ya lo hacía bien.
2. **Motor 4:** las corridas anteriores con la ruptura de fractal y otra entrada no se reusan ni se cuentan.
3. **La regla corregida:** 1,531 trades, 41.4% y −0.105 R por trade, igual que el azar en cada moneda.
4. **Monedas nuevas en 15m, 30m y 5m:**
   - `candles_update.py --tf 15,5` baja esos marcos desde 2020, cada uno en su carpeta (`OrderFlowData/candles/15/` y `/5/`);
   - el probador las lee, y 30m sale de dos velas de 15m;
   - el plan de «todas las monedas» salta con su motivo la moneda sin velas de ese marco: antes quedaba para correr y daba 0 trades.
5. **Pruebas:** una nueva en `test_williams_smc.py` y otra ampliada en `test_new_coins.py`. Todas las del backend: 503 pasan y fallan las 2 de siempre.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- La corrida de 684 trades sigue en el disco, pero queda fuera del tablero y de «Todas»: hay que volver a correr la regla.
- Sin almacén de trades, en 15m y 5m las monedas nuevas corren solo con los elementos de velas.
- **Después, automático:** al arrancar, el backend lanza en segundo plano `market_update.py`, que pone al día las velas de las monedas nuevas, el OI y el funding, como mucho cada 2 horas. Registro en `OrderFlowData/candles/actualizacion.log`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Ruptura de fractal sin futuro y monedas nuevas en 15m y 5m (21/11)"

---

### App 1 - 21 Noviembre 2026: Los Indicadores de la Regla en el Trade Elegido (Backtesting Global)

**Pedido:** al hacer clic en un trade no se pintaban en el gráfico los indicadores que usó la regla. Se veían las marcas de sus elementos y las filas de sus filtros, pero no el Alligator, los fractales ni el AO, por ejemplo. El usuario lo probó en la fase 1 y no sabía si pasaba en las otras.

**Cambios:**
1. **Con «Ver en el gráfico lo que usó la regla» marcado,** el gráfico enciende un rato los indicadores de la regla, sin tocar la lista guardada:
   - los de Williams de sus elementos y filtros (Tres sabios, Alligator, Fractales, Zonas, AO, AC, Gator y MFI);
   - la estructura SMC;
   - los paneles de CVD e interés abierto de sus filtros de flujo.

   Al desmarcarla vuelven los de siempre.
2. **Con los ajustes de la regla:** los de Williams y SMC calculan como el backend, y «Tres sabios» muestra solo los de la regla. Los colores son los del gráfico. `MiniChart` recibe `indicatorOverrides`, que reemplazan los ajustes guardados mientras vienen.
3. **En el marco de la regla:** al elegir el trade, el gráfico pasa al marco de la regla, porque en otro serían otros indicadores.
   - En otro marco, el detalle avisa y ofrece volver.
   - Las reglas de 30m y 1D no tienen marco en el gráfico, y el detalle lo dice.
4. **Pruebas:** `ruletester.test.mjs` suma 1 (15).

**IMPORTANTE:**
- Basta recargar la página de App 1: no cambió el backend.
- **Probado en pantalla** con una copia aislada y la regla de las corridas del usuario (los tres sabios, con el cierre del lado de los dientes) en BTC 4h:
  - en las fases 1, 2 y 3, desde el gráfico en 15M o 1H, pasó a 4H con el Alligator, los sabios, los fractales y el panel del AO;
  - desmarcar la casilla los apagó.
- En la página solo falla `liquidations.test.mjs`, como desde el 13/11.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Lo que usó la regla en el trade elegido (20/11)"

---

### App 1 + Altagracia Trading Suite - 21 Noviembre 2026: Menús de Indicadores en Dos Columnas y Filtros del AO, el AC, el Gator y el MFI

**Pedido:** tras probar los indicadores de Williams y SMC, dos cosas:
- el menú desplegable de los indicadores era largo y parte no se veía;
- en el backtesting global no aparecían los sabios, el AO ni el AC para armar reglas: de Williams solo estaban el Alligator y las zonas. El usuario quiere probar el AO de tres barras.

**Cambios:**
1. **Menús de indicadores en dos columnas**, leídos de arriba abajo: simulación manual, 2.º gráfico, backtesting global y gráfico de la suite. Si la ventana es más baja, se desplazan.
   - El ícono de ajustes va junto al nombre: bajaba a una línea propia.
   - Con Oscuro, el selector del modo del interés abierto se lee: salía negro sobre negro.
2. **Por qué no aparecían los sabios:** no faltaba en el código. En el 9000 respondía un backend de App 1 de antes de la actualización, que seguía vivo sin ventana a la vista junto al nuevo. La lista de elementos de la regla la da el backend; los filtros del Alligator y la zona, la página. Con el backend nuevo salen «Barra divergente», «AO tres barras» y «Ruptura de fractal».
3. **Filtros nuevos de Williams** en la regla, en la vela de la señal:
   - AO y AC: su barra a favor, del lado del cero a favor o las dos;
   - Gator: comiendo, despierto o dormido;
   - MFI: vela verde, squat, verde o squat, o todo menos fake.

   Los controles al azar entran solo donde dejan, y la búsqueda genética los suma apagados de fábrica.
4. **Trade elegido:** cada filtro de Williams y SMC tiene su fila bajo las velas y su línea en el cuadro de la vela de la señal, con su valor. Hasta hoy ninguno la tenía.
5. **Textos:**
   - las fichas de «Vas a correr» dicen el nombre de cada filtro de Williams;
   - el resumen de una regla con solo el AO de tres barras ya no menciona la angulación ni el «AO en contra», que son de la barra divergente;
   - el resumen de la flecha y el rombo de volumen dice sus detalles, que nunca salían.
6. **Pruebas:** `test_williams_smc.py` suma 5 (14) y `rulefacets.test.mjs` suma 1 (10); la paridad Python contra JavaScript compara también el Gator y el MFI.

**IMPORTANTE:**
- **El backend viejo:** hay que cerrar el backend de App 1 que quedó corriendo y abrirlo de nuevo con `1.start_backtester.bat`. Sus procesos se cierran desde PowerShell con `Stop-Process` y sus números (ver `Get-NetTCPConnection -LocalPort 9000`). Claude no tiene permiso para detener procesos.
- Reiniciar el backend de App 1 (9000) y recargar su página. La suite se reinicia sola al abrirla y arma la página nueva.
- **Probado en pantalla** con una copia aislada a 1366×768, en Nítido y en Oscuro:
  - los cuatro menús;
  - la regla «AO tres barras» con los filtros AO del lado del cero, Gator despierto y MFI verde o squat, en BTC 4h, fase 1: 52 trades (prueba de pantalla, no un estudio);
  - el trade elegido con sus filas.
- Todas las del backend de App 1: 502 pasan y fallan las 2 de siempre. En la página solo falla `liquidations.test.mjs`, como desde el 13/11. Las de la suite que usan `williams.py` pasan.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "SMART MONEY CONCEPTS E INDICADORES DE BILL WILLIAMS (20/11/2026)", "Después (21/11)"

---

### App 1 + Altagracia Trading Suite - 20 Noviembre 2026: Smart Money Concepts e Indicadores de Bill Williams

**Pedido:** un indicador de Smart Money Concepts, con el de LuxAlgo para TradingView como referencia, y los indicadores de Bill Williams de *Trading Chaos*, en App 1 y en la suite. Tras el análisis, el usuario eligió "todo, por fases" y pidió sumar los demás de Williams (AC, zonas, Gator y MFI).

**Cambios:**
1. **Nueve indicadores** en App 1 (simulación manual, 2.º gráfico y backtesting global) y en la suite, con sus modales: Alligator, Fractales, Tres sabios, Zonas de Williams, AO, AC, Gator, MFI y Estructura SMC.
   - **Estructura SMC:** estructura interna y mayor con BOS y CHoCH, order blocks con su vida y breakers, máximos y mínimos iguales con su barrido, premium/discount con extremo fuerte y débil, y niveles del día, la semana y el mes anteriores.
   - **Reglas propias:** el código de LuxAlgo tiene licencia no comercial y no se copió.
   - **Sin futuro:** lo que se sabe después de su vela (un pivote de 50 velas, un fractal) va punteado hasta la vela en que se supo.
   - El order block lleva el POC y el delta reales de su vela, y los iguales lo liquidado cerca.
2. **Probador de reglas:**
   - siete elementos: barra divergente, AO tres barras, ruptura de fractal, ruptura de estructura, order block, breaker y barrido de iguales;
   - la entrada con orden stop a favor, la salida bajo el mínimo de N velas y el objetivo en el rango SMC;
   - cuatro filtros: Alligator, zona de Williams, premium/discount y estructura a favor. Los controles al azar entran solo donde ellos dejan;
   - la búsqueda genética usa todo eso, apagado de fábrica.
3. **Fase 1 contra el azar** (4h, siete monedas, 12 reglas): ninguna supera a los dos controles con margen.
   - La ruptura de fractal del libro da +0.08 R por trade, sobre el azar (+0.02) pero bajo seguir el tramo al azar.
   - La barra divergente con 2R pierde más que el azar, con margen.
   - Los order blocks no se distinguen del azar.
4. **Suite:**
   - el servidor detecta las siete señales al cierre de cada vela (de fábrica en 4h, con todas las monedas) y las anota en `data/wsmc`, sin enviar nada; panel en la Watchlist;
   - los order blocks de 1h entran a la defensa de zona;
   - doce medidas nuevas en el journal, en el grupo "Williams y SMC".
5. **Arreglado:** `clean_rule()` perdía el objetivo de nivel (POC, borde o rango SMC) al limpiar otra vez una regla ya limpia, como al correr en todas las monedas una regla de la búsqueda. Quedaba con el cierre a las 96 velas.
6. **Pruebas:**
   - App 1: `williams.test.mjs` (12), `smc.test.mjs` (11), `williamssmc.parity.test.mjs` (2, Python igual a JavaScript bit a bit), `rulefacets.test.mjs` (9) y `test_williams_smc.py` (9);
   - suite: `wise_smc_checks.py` (40) y `book_defense_checks.py` (21).
   - todas las del backend de App 1: 497 pasan y fallan 2 que ya fallaban (`test_endpoints` por la versión y `test_lru_cache::test_clear`). En la página, `liquidations.test.mjs` sigue fallando en la prueba del orden de los indicadores, como desde el 13/11. Las de la suite pasan todas.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. La suite se reinicia sola al abrirla y arma la página nueva.
- Las medidas del journal pasan a la versión 3: las guardadas se vuelven a calcular, de a 8 por pedido.
- **Probado:**
  - en pantalla en App 1, con una copia aislada en BTC 4h: los nueve indicadores y sus modales;
  - en la suite, en una copia aislada del servidor con velas reales de Bybit: las 20 monedas revisadas en 3.4 s, las señales de los dos últimos días en el panel, y el clic que abre la moneda en 4h.

  Los order blocks de la defensa y las medidas del journal, solo con las pruebas. No se probó en Electron.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "SMART MONEY CONCEPTS E INDICADORES DE BILL WILLIAMS (20/11/2026)" y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Sabios de Williams y estructura SMC (20/11)"

---

### App 1 - 20 Noviembre 2026: Panel de la Regla más Claro (Backtesting Global)

**Pedido:** una corrida de 7 trades parecía tener trailing y filtros que no eran. Los tenía, heredados de la B5, pero en el formulario no se notaba que estaban encendidos. El usuario pidió ideas para un panel más claro (las fichas de los elementos están bien) y eligió las ocho.

**Cambios:**
1. **Interruptores:** cada filtro y cada salida tiene el suyo.
   - Encendido, resalta y muestra sus valores; apagado, es una línea gris sin números.
   - Al volver a encenderlo recuerda su modo: el OI vuelve con la confluencia, si la tenía.
2. **Sección "Filtros"** con todo junto y la cuenta de los activos, en cuatro grupos:
   - Tendencia: VWAP, EMA y régimen;
   - Flujo: CVD, OI, multitud y OI sostenido;
   - Forma de la señal: extremo, momentum y confirmación;
   - Horario y medidas del Observador.

   Antes estaban mezclados con los elementos.
3. **Secciones plegables:** Elementos, Filtros, Entrada, Stop, Salida y Detección. Plegadas, dicen en una línea lo que tienen.
4. **«Vas a correr»**, sobre el botón de correr:
   - la regla en una línea: «Cambio de carácter → 2 de …, en 10 velas»;
   - una ficha por filtro, entrada, stop y salida. La × quita esa pieza, y un clic lleva a su control, resaltado;
   - punteado, el cierre a las 96 velas que pone el backend cuando no hay otra salida;
   - se pliega en una línea con la cuenta de filtros y salidas.
5. **Salida como carrera:** el trade sale por lo primero que ocurra entre lo encendido.
   - Opciones: el stop inicial, el objetivo (con su arrastre colgando), el trailing del stop (con su arranque), el stop a la entrada, el cierre por tiempo, la señal contraria y la salida por el canal del Gaussian Channel, que estaba entre los elementos.
   - Debajo, una escala en R.
   - «Una posición a la vez» pasa a "Operación".
6. **Aviso en Resumen y Trades** cuando el formulario ya no es la regla de la corrida a la vista:
   - «Esta corrida usó: EMA 50 a favor (en el formulario: sin filtro)»;
   - un enlace a cada control;
   - el botón «Cargar la de la corrida».
7. **Embudo de señales** en el Resumen: lo que quitó cada filtro o motivo. La corrida del usuario: 14 señales, el filtro de CVD u OI quitó 7 y quedaron 7 trades.
8. **«Regla nueva»** y, al cargar una regla (guardada, del Historial, del tablero o de la búsqueda), un aviso con lo que trae: «Trae: EMA 50 a favor · OI sube más de 2% en 6 velas · … · trailing del stop a 3 ATR del mejor precio, desde la entrada».
9. **Resumen de la regla:** en secuencia dice «2 de A, B, C». Con «A + B + C» se leía como "los tres".
10. **Pruebas:** `ruleFacets.js` (las piezas de una regla en palabras) con `rulefacets.test.mjs` (8).

**IMPORTANTE:**
- Basta recargar la página de App 1: no cambió el backend, y ninguna regla cambia su identidad.
- **Comparado con el registro del usuario:** de 887 reglas distintas, 848 cargadas en el formulario dicen lo mismo que su corrida. Las otras 39 son reglas viejas de un elemento con ventana 10, que el formulario ya no permite: el aviso lo muestra.
- **Probado en pantalla** con una copia aislada y la corrida de 7 trades del usuario, a 1366×700 y 840×700, en Nítido y Oscuro:
  - cargar desde el Historial;
  - las ×, volver a encender y el clic que lleva al control;
  - las secciones plegadas;
  - el aviso y «Cargar la de la corrida»;
  - el embudo y «Regla nueva»;
  - el cierre a las 96 velas y la salida por el canal.
- `liquidations.test.mjs` sigue fallando en una prueba desde el 13/11, sin relación con esto.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Panel de la regla más claro (20/11)"

---

### App 1 - 20 Noviembre 2026: Objetivo Arrastrado (Trailing Take Profit) en el Backtesting Global

**Pedido:** un trailing take profit como el de un bot: un objetivo fijo; antes de llegar a él se activa el trailing, que arrastra el objetivo hasta que el precio se devuelve, y el trade se cierra en el valor nuevo del objetivo.

**Cambios:**
1. **Salida nueva** en la pestaña Regla, bajo "Objetivo": "Arrastrar el objetivo desde N R, a N R, ATR o % del mejor precio".
   - El objetivo queda fijo hasta que el precio llega al arranque, antes del objetivo o en él como máximo.
   - Desde ahí deja de ser fijo: sigue al mejor precio a esa distancia, y el trade se cierra cuando el precio vuelve hasta él, aunque haya pasado el objetivo.
   - La distancia en R es del riesgo del trade; en ATR, el de la vela de la señal; en %, del mejor precio, como el retroceso de un bot.
   - Solo con el objetivo en R. Una regla sin él conserva su identidad: sus corridas guardadas siguen valiendo.
2. **Dentro de la vela**, como una orden trailing del exchange: minuto a minuto o, sin minutos, el recorrido supuesto. Sale por el nivel que el precio toca primero: el stop vigente o el objetivo arrastrado.
   - Las entradas al azar usan la misma salida.
   - La caja propia de la Revisión, no: sale en su objetivo.
3. **En el trade elegido:**
   - la línea donde se activa: «Se activa el trailing · 2.5R»;
   - el objetivo arrastrado en escalones verdes;
   - la salida: «Salida en el objetivo arrastrado · +3.25 R»;
   - el detalle dice cuándo se activó.

   El cuadro de la vela de la señal va abajo en los largos: arriba tapaba el objetivo arrastrado.
4. **Sensibilidad:** con el objetivo arrastrado, mueve el arranque y la distancia en vez del objetivo.
5. **Más rápido:** los minutos ya leídos quedan en la corrida, hasta 1,000 velas: el azar volvía a leer las mismas velas. La B5 en BTC 4h con el objetivo arrastrado y sus controles pasó de 20 a 10 s.
6. **Arreglado:** el contexto del trade elegido fallaba con las reglas en secuencia, como Compresión → Delta Breakout o Delta/Volumen: del disco, los mínimos por grupo vuelven con llaves de texto.
7. **Pruebas:** `test_tp_trail.py` (12), una más en `test_trade_context.py` (6) y dos más en `ruletester.test.mjs` (14).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- **Medido** con la B5 de 108 trades (BTC 4h, fase 1, stop a la entrada en 1.5R):
  - trailing del stop a 3 ATR desde 1R, la del usuario: +0.71 R por trade, azar +0.20;
  - objetivo fijo en 3R: +0.44 R, azar +0.01, con margen;
  - objetivo de 3R arrastrado desde 2.5R a 0.5R: +0.37 R, porque casi todos se cierran en la misma vela en que se activa;
  - a 1.5 ATR: +0.48 R; a 3 ATR: +0.75 R, azar +0.18.

  El arrastre amplio gana como el trailing del stop, pero también su azar: es la tendencia de 4h. Solo la fase 1 de una moneda.
- **Probado:**
  - 40 variantes repetidas igual con la versión rápida;
  - 6 corridas guardadas del usuario repetidas trade por trade;
  - en pantalla, en el backtesting global con una copia aislada: trades 3, 22 y 57.
- `liquidations.test.mjs` falla en una prueba desde el 13/11: el mapa de liquidez quedó primero en IndicatorManager. No tiene que ver con este cambio.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Objetivo arrastrado (20/11)"

---

### App 1 - 20 Noviembre 2026: Lo que Usó la Regla en el Trade Elegido (Backtesting Global)

**Pedido:** al elegir un trade en el backtesting global se veían la caja TP/SL y la del elemento, pero no los indicadores de la regla, que solo se nombraban. Para depurar hace falta verlos como estaban, con los ajustes de la prueba.

**Cambios:**
1. **Backend:** `trade_context()` vuelve a correr la regla de la corrida, sin controles (`run(..., trace)`), y da una ventana alrededor del trade con:
   - sus líneas enteras (EMA, VWAP móvil con su tope y canal gaussiano);
   - todas las apariciones de sus elementos;
   - las cajas del régimen;
   - una fila por filtro que dice si pasa en cada vela;
   - cada señal con lo que pasó: su trade o por qué no entró.

   Ruta `/api/tester/result/{id}/trade/{n}/context`.
2. **Gráfico:** las líneas con su nombre, los elementos tenues y, bajo las velas, una fila por filtro (verde pasa, rojo no pasa, gris sin dato). Los triángulos son las señales: rellenos los que dieron trade.
3. **Detalle del trade:**
   - la casilla "Ver en el gráfico lo que usó la regla";
   - una tabla con cada condición al cerrar la vela de la señal, que es cuando la regla decidió: ✓ o ✗, la condición y su valor (por ejemplo, "✓ OI sube más de 2% en 6 velas · OI +6.89% en 6 velas");
   - las señales que no entraron, con su motivo, en una lista plegable.
4. **La vela de la señal en el gráfico** (pedido tras verlo: no se notaba si al abrir el trade se cumplía todo): va resaltada de arriba abajo, con su casilla enmarcada en cada fila de filtros. Al lado lleva un cuadro con la misma lista de condiciones. Un trade que se repite igual tiene todo en ✓.
5. **El stop y la salida** (pedido al probar el trailing):
   - el trade elegido dibuja su stop vela a vela en escalones: rojo el inicial, gris a la entrada y naranja arrastrado;
   - su salida va con una cruz y su motivo: «Salida por tiempo · +22.87 R»;
   - un trade sin objetivo ya no pinta su salida como un TP: su caja es la del riesgo y la salida va como una marca al final.

   Antes, un ganador salía con su zona verde y uno que salió en la entrada o perdiendo, solo con la roja.
6. **Pruebas:** `test_trade_context.py` (5) y tres más en `ruletester.test.mjs` (12).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- La primera vez de cada corrida el backend repite la regla (2 s en BTC 4h, fase 1); los demás trades de esa corrida responden al instante.
- Si al repetirla hoy la señal no da el mismo trade, el detalle lo avisa: pasaría con una corrida de un motor anterior.
- **Probado:**
  - en la B5 de BTC 4h, fase 1, los 119 trades se repiten iguales;
  - corridas con régimen, CVD, VWAP con tope, canal gaussiano, funding, OI sostenido y horario;
  - en pantalla, en el backtesting global con una copia aislada.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR", "Lo que usó la regla en el trade elegido (20/11)"

---

### App 1 + Altagracia Trading Suite - 20 Noviembre 2026: Perfil de Volumen sobre los Rangos Horizontales

**Pedido:** que el indicador de rangos pueda dibujar el volume profile sobre cada rango detectado, y que el perfil crezca con el rango a medida que avanza el tiempo, en App 1 y en la suite.

**Cambios:**
1. **Opción "Perfil de volumen"** en el modal del indicador, apagada de fábrica:
   - va sobre las cajas o sobre el rango mayor;
   - se eligen las franjas (50), el área de valor (70%) y el largo de la barra mayor (30% del ancho del rango);
   - dibuja las líneas del POC, el VAH y el VAL, y el precio del POC.
2. **El perfil** es el de las velas cerradas del rango, de su primera vela a la última, con la regla de VP Periodic (`rangeProfiles.js`). El de un rango vivo crece con cada vela que cierra, y la vela en formación no entra.
3. **Sin la ruptura** (pedido tras verlo):
   - las velas del final que cierran fuera de la caja no cuentan;
   - el rango mayor sigue vivo hasta N cierres fuera, y esas velas le daban al perfil otra forma que la D;
   - si el precio vuelve a cerrar dentro, cuentan;
   - en 5 años de BTC 4h, con 6 cierres, el volumen del perfil fuera de la caja bajó de 14.6% a 3.0%.
4. **Volumen real** del almacén si cubre el 99% del rango; la etiqueta dice «real». Se pide hasta el cierre de la última vela del perfil, nunca después. En una reproducción rápida, el de un rango vivo se pide al pausar.
5. **Para el análisis:** el POC, el VAH y el VAL de cada perfil se ofrecen en "Incluir en el análisis".
6. **Pruebas:** `horizontalranges.test.mjs` suma 9 (17).

**IMPORTANTE:**
- Basta recargar App 1: no cambió el backend. La suite se reinicia sola al abrirla y arma la página nueva.
- **Probado** en BTC 4h con una copia aislada:
  - en el backtesting global, con volumen real, también sobre el rango mayor;
  - en la simulación manual a 5000x: el rango vivo sumó una vela cada 3 segundos y su perfil creció con ella;
  - sin la ruptura: los rangos mayores de noviembre de 2023 dejaron fuera sus 5 velas de ruptura.
- **Sin probar en pantalla:** la suite solo se armó; tampoco se vio el 2.º gráfico.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "RANGOS HORIZONTALES (20/11/2026)", "Perfil de volumen sobre cada rango (20/11)"

---

### App 1 + Altagracia Trading Suite - 20 Noviembre 2026: Rangos Horizontales y Guía de Pruebas de las Reglas

**Pedido:** primero, un tutorial como el de los Elementos OF (PDF y Excel con lista de chequeo) para depurar el backtesting global opción por opción. Después, un indicador de rangos horizontales con los métodos y parámetros de la pestaña Régimen, para la simulación manual, el backtesting global y la suite, con el método elegido en un modal.

**Cambios:**
1. **Guía de pruebas de las reglas:** `GUIA_PRUEBAS_REGLAS.pdf` (27 páginas) y `CHEQUEO_PRUEBAS_REGLAS.xlsx` en `1.Altagracia_Crypto_Backtester/Backtester/`, con el formato de la guía de los Elementos OF. El Excel trae 100 pasos de chequeo, los 104 controles de la pestaña Regla, los 50 elementos, 43 comportamientos que confunden al depurar (2 comprobados en el código, el resto "por comprobar") y un registro de corridas que calcula las ventajas y si pasa el criterio.
2. **Indicador "Rangos horizontales"** (`HorizontalRangesIndicator.js`, modal `HorizontalRangesSettings.jsx`): los ocho detectores de la pestaña Régimen y el rango mayor, calculados en el navegador con `regimeDetectors.js`, que da lo mismo que `regime_detectors.py` al bit (26,960 zonas comparadas). Solo con velas cerradas: punteado hasta la vela en que se supo, marcado desde ahí. Está en la simulación manual, el 2.º gráfico, el backtesting global y el gráfico principal de la suite.
3. **Hallado:** el Range Detection de la pestaña Régimen repinta (un cierre fuera que no termina el rango pasa a ser rango si el precio vuelve). Los otros siete detectores no.
4. **Arreglado en el backtesting global:** cambiar el marco del gráfico durante su primera carga dejaba el aviso "Completando las velas de…" y el gráfico tapado.
5. **Pruebas:** `horizontalranges.test.mjs` (8) y `regimedetectors.test.mjs` (35).

**IMPORTANTE:**
- Basta recargar App 1 (no cambió el backend). La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en el backtesting global con una copia aislada (BTC 4h, eficiencia con caja y TTM con rango mayor). No se probó en pantalla la simulación manual, el 2.º gráfico ni la suite en vivo; las dos páginas se arman.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "RANGOS HORIZONTALES (20/11/2026)"

---

### App 1 - 19 y 20 Noviembre 2026: Acciones de Alpaca (Almacén de Order Flow y Velas Históricas)

**Pedido:** llevar las acciones de EE. UU. de Alpaca a App 1, con footprints y Elementos OF de unos días recientes y, para el probador, velas históricas profundas de unas 100 acciones, sin la granularidad de los footprints.

**Cambios:**
1. **Almacén de order flow** (`alpaca_store.py`): los trades del conector de la suite (`alpaca_data.py`, importado sin copiarlo; SIP con el lado del agresor por la regla del tick), solo de la sesión regular, armados en el formato de App 1. Hay minuto × precio en `OrderFlowData/alpaca/store`, y delta dentro del minuto y órdenes en `OrderFlowData/alpaca/flow`. La celda es de 0.01 USD. Una orden son los trades del mismo lado separados por 1 ms o menos. Nunca escribe en el almacén de las monedas.
2. **Lectores:** `footprint_store.py` (`is_stock`, `store_root`) y `of_elements.py` (`_flow_path`) leen esas carpetas para un símbolo sin USDT con carpeta de acciones. Las monedas no cambian.
3. **Velas históricas** (`alpaca_candles.py`): 99 acciones en 4 grupos:
   - índices: 6, con TQQQ y SOXL apalancados;
   - tecnológicas: 38;
   - consumo y otros: 30;
   - volátiles: 25.

   Son velas de 15 minutos de la sesión regular desde 2016 (o desde su salida a bolsa), más las de 1 hora y 4 horas, que empiezan a las 09:30 de Nueva York, y el día. Están ajustadas por splits y usan el calendario de Alpaca, con los cierres tempranos y los feriados. Se guardan en `OrderFlowData/alpaca/candles`: 206 MB. El probador las lee desde la entrada 37 del Probador de Reglas.
4. **Pruebas:** `test_alpaca_store.py` (9) y `test_alpaca_candles.py` (6).

**IMPORTANTE:**
- **Cómo correrlo:** las claves de Alpaca están en `12.AltagraciaTradingSuite/config/suite.json`. Desde otra copia, pasar su ruta con `SUITE_CONFIG`.
  - Almacén: `python -B alpaca_store.py AAPL,SPY,NVDA 2026-10-07 2026-11-18`. Hoy tiene AAPL, SPY y NVDA, 31 días cada una.
  - Velas: `python -B alpaca_candles.py [ACCIONES] [--rebuild]`. Sin acciones, actualiza todas en unos 2 minutos; bajarlas todas desde cero tarda unos 68 minutos.
  - Al actualizar se repiten los últimos 7 días, y si cambiaron por un split nuevo, la acción se baja entera otra vez.
- **El plan gratis de Alpaca** da los datos con 15 minutos de atraso: no se pide lo de hoy.
- **Huecos conocidos:**
  - SMCI no tiene 349 días (de 2018-08 a 2020-01, cuando estuvo fuera del Nasdaq);
  - ROKU termina el 2026-11-06, porque Alpaca la da como inactiva;
  - NIO, DKNG y RIOT empiezan en la fecha en que el ticker pasó a ser de esa empresa (`START`).
- **GE quedó fuera:** sus spin-offs dejan caídas que el ajuste por splits no corrige.
- **El gráfico de la simulación manual no abre acciones:** pide sus velas a Bybit.
- **Probado** con datos reales de Alpaca: almacén de 3 acciones y velas de las 99, revisadas acción por acción (inicio, días que faltan y saltos grandes). No se probó en pantalla.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ACCIONES DE ALPACA: ALMACÉN Y VELAS (19/11/2026)"

---

### App 1 - 17 Noviembre 2026: Probador de Reglas del Observador

**Pedido:** la parte que sigue del Observador: probar sobre el histórico por fases, para que lo decidido en la primera parte se compruebe con datos frescos en la segunda y la tercera. Elegir elementos de order flow (varios a la vez), con stop y objetivo (o sin objetivo, para ver hasta dónde llega), ver todo en pantalla sin reproducción, contabilizar cada trade con un informe y guardar lo que había en cada trade aunque no esté en la regla. Marcos de 15 y 5 minutos, con 30 minutos, 1 hora y 4 horas habilitados, en ventana aparte.

**Cambios:**
1. **Ventana "Probador de reglas"** (`?probador=1`, botón en el Observador): a la izquierda la regla y el informe; a la derecha el gráfico de la fase completa, sin reproducción, con la caja de cada trade. Un clic en la lista, o las flechas, lleva al trade.
2. **Regla:** hasta 6 elementos (todos o al menos N, en una ventana de 1 a 5 velas), lado o invertida, entrada a mercado o limit en la zona del elemento, stop (swing anterior, vela del elemento, borde de la zona o ATR) y salida (objetivo en R, sin objetivo, stop arrastrado, tiempo o señal contraria). Hasta 3 filtros con las medidas del Observador.
3. **Tres fases por fecha:** 1 Exploración (hasta el 31/12/2023), 2 Validación (01/01/2024 al 30/06/2025) y 3 Final (desde el 01/07/2025). La 2 y la 3 piden confirmar, guardan el resultado por regla exacta y no lo recalculan; la 3 exige haber pasado por la 2, y su gráfico no se muestra hasta pedirlo.
4. **Informe:** acierto, R neto de comisiones, profit factor, caída, rachas, curva, contra entradas al azar con margen, hasta dónde llegó cada trade antes del stop, cortes por año, lado, hora y salida, aporte de cada elemento, sensibilidad a valores vecinos y CSV.
5. **Registro por trade:** todos los elementos presentes en su ventana (a favor y en contra) y las 58 medidas del Observador al decidir, con ganadores contra perdedores.
6. **Menú de inicio con dos modos** (pedido después de probarlo): "Simulación manual", la de siempre, y "Backtesting global", que abre esta ventana en la misma pestaña, con sus fechas fijas y sin depender de la reproducción.
7. **Órdenes manuales:** en el backtesting global, la pestaña "Mis órdenes" dibuja las órdenes del Observador de cualquier sesión, sea cual sea su fecha. En la simulación manual, cada orden del Observador tiene "Ver en el gráfico", que la dibuja si la simulación ya pasó por su fecha.
8. **Pruebas:** `test_rule_tester.py` (16), `ruletester.test.mjs` (8) y `observer.test.mjs` (44).
9. **Después de la primera prueba del usuario:** "Esperar N velas tras cerrar" (8 de fábrica) y, con la VA elegida, "hueco mínimo" en ATR entre el área de valor y la vela que la abandona (0 de fábrica: la regla literal del libro).
10. **Barrido de liquidaciones (LIQ):** elemento nuevo del probador. El precio pasa un swing que coincide con una zona del indicador Liquidaciones: barrer un mínimo es alcista y un máximo, bajista. Dos variantes: basta pasar el swing, o además una vela cierra de vuelta. Con LIQ la regla va "en secuencia": primero el contexto y después el gatillo, en la misma vela o hasta 10 velas después. El gatillo puede ser cualquier elemento o **VH**, volumen alto para su hora. El informe suma "¿Aportan las liquidaciones?": la misma regla tras barrer un swing sin liquidaciones. Cada trade guarda la zona barrida (`liq_sweeps.py`, `test_liq_sweeps.py`, 8).
11. **Ajustes de los indicadores** en el backtesting global: ⚙️ junto a cada indicador encendido, con los modales de la principal (`ChartIndicatorSettings.jsx`). Son los mismos ajustes de la simulación manual.
12. **Barrido de la zona y lo que la regla vio (18/11):** LIQ también como barrido de la zona de liquidaciones de lado a lado (de fábrica), además del swing dentro de una zona. Al elegir un trade, el gráfico dibuja las zonas de liquidaciones que había en su barrido, con la barrida resaltada, el nivel pasado y la zona de cada elemento de la regla.
13. **Perfil por sesión (18/11):** tres elementos contra el POC, el VAH y el VAL de la sesión anterior ya cerrada, con volumen real y el periodo del VP Periodic (4 h a 1 semana, en UTC): **VR** regreso al valor (la "regla del 80%"), **VF** fallo fuera del valor y **VX** aceptación fuera del valor. El objetivo puede ir en el POC anterior o en el borde contrario del valor. Al elegir un trade se dibuja el valor de la sesión anterior. Salieron de buscar las prácticas publicadas, que casi no traen pruebas (`vp_sessions.py`, `test_vp_sessions.py`, 7).
14. **Velas de toda la fase 1** en el gráfico: lo anterior al caché de velas (5 años) sale del almacén de trades, así se abren los trades más viejos.
15. **Cambio de carácter y horario (18/11):** elemento **CC** (una tendencia de swings crecientes y una vela que cierra bajo su último mínimo, o al revés), con la estructura en velas mayores que las de la regla y contadas desde la apertura de Nueva York, y un filtro de horario en UTC para cualquier regla (`structure.py`, `test_structure.py`, 5). En BTC, fase 1, estructura de 4 horas y señales de la sesión de Nueva York: 49 trades, 59.2% y +0.15 R a 1R; sin el horario, -0.06 R. Con tan pocos trades no pasa su margen.
16. **Otras monedas (18/11):** selector de moneda en el backtesting global. ETH, SOL, ARB y GALA tienen almacén de trades y corren con todos los elementos; SUI y TRX corren sobre sus velas guardadas, solo con CC, VH y LIQ. El cambio de carácter no pasó la fase 3 en BTC (92 trades en las tres fases, +0.04 R) ni se repite en las otras seis monedas (124 trades en la fase 1, +0.02 R).
17. **Patrones de rechazo y filtros de VWAP y EMA (18/11):** los patrones del indicador Rejection Patterns como elementos (**HM** martillo o estrella, **EN** envolvente, **DJ** doji), con tendencia previa y volumen mínimo, y dos filtros para cualquier regla: VWAP móvil de N velas y EMA de N velas (cierra a favor, o la mecha la toca, con pendiente opcional). `test_structure.py` (8). En BTC, fase 1: en 15m pierden; en 1h, con volumen y tocando la EMA 14, 291 trades y +0.01 R contra -0.09 del azar.

18. **Volumen de Respuesta como elementos (18/11):** **RF**, la flecha (vela con el doble o más del volumen de su hora), a favor del tramo, en contra o cualquiera, y **RB**, el rombo, operado como giro o siguiendo el tramo. Solo necesitan velas: valen en todas las monedas (`response_volume.py`, `test_response_volume.py`, 4). Estudio previo en las siete monedas, 4h, stop de 2 ATR y 2R: la flecha a favor del tramo dio +0.12 R en la fase 1 (657 trades) y +0.21 R en la fase 2 (549), pero seguir el tramo en velas al azar dio +0.04 y +0.11. El rombo no sirvió ni como giro ni para seguir.
19. **Todas las monedas (18/11):** botón "Correr en todas las monedas": corre la fase elegida en cada moneda con velas guardadas, una tras otra, y la pestaña "Todas" da el informe conjunto: trades juntos, contra el azar, hasta dónde llegó, por moneda, por año y por lado. Lo ya corrido no se repite; las fases 2 y 3 piden confirmar y la 3 exige la 2 en cada moneda. Además, con un solo elemento la ventana vale 1: quedaba escondida con el valor de una regla anterior.
20. **Como cuenta (18/11):** en "Resumen" y en "Todas", un selector "Por trade / Como cuenta". Como cuenta, cada trade arriesga un % del capital que hay al entrar (1% de fábrica): retorno total y anual, mayor caída en %, Sharpe y Sortino anuales con retornos diarios, meses positivos, posiciones a la vez y peor día. La flecha de 4 horas con 1% por trade en las siete monedas: fase 1, +31% anual, caída de 19.7%, Sharpe 1.21 y Sortino 2.35; fase 2, +85% anual, caída de 15.7%, Sharpe 1.99 y Sortino 3.87. El botón de todas las monedas avisa "Preparando…" y no lanza un segundo trabajo.
21. **La flecha no pasó la fase 3, y control del tramo (18/11):** el usuario corrió la fase 3 en las siete monedas: 491 trades, 35.0% y +0.01 R, sin distinguirse del azar; como cuenta con 1%, -3.6% anual y 40% de caída. El informe suma el control "Seguir el tramo al azar" (3,000 entradas por moneda, siempre a favor del tramo en curso) en "Contra el azar", en "Resumen" y en "Todas", con una columna "Vs. tramo" por moneda. Una corrida guardada antes lo recibe al abrirla, sin recalcular la regla. Con ese control, seguir el tramo de 4 horas dio -0.01 R en la fase 1 y +0.03 en la fase 2: la flecha quedó +0.15 R por encima en las dos, con margen. La curva del informe medía 2 px más que el panel y sacaba una barra horizontal: corregido.
22. **Gaussian Channel (18/11):** elemento **GC**, traído del Strategy Builder de App 8, que no funcionaba bien: una vela cierra fuera de la banda con el canal a favor (arriba, largo; abajo, corto), y la salida propia de la estrategia, al cerrar de vuelta dentro de la banda o al otro lado de la línea central. Periodo, polos y ancho ajustables (144, 4 y 1.414 de fábrica). Solo necesita velas: vale en todas las monedas (`gaussian_channel.py`, `test_gaussian_channel.py`, 5). Fase 1, siete monedas, solo largos con stop en la línea central: en 4h, 432 trades, 15.7% y +0.03 R, menos que entrar largo al azar con la misma salida (+0.19); en 1h, 1,952 trades, +0.10 R y +0.15 sobre el azar, pero casi todo lo pone BTC (3 de 7 monedas positivas).
23. **Tope de desviaciones del VWAP y caché de elementos (18/11):** con el filtro de VWAP móvil, "La vela abre a no más de N desviaciones del VWAP": no opera si la vela de la señal abrió más allá de esa banda, del lado del trade. La desviación es la de las bandas del indicador VWAP móvil. Flecha de 4 horas, fase 1, siete monedas: sin filtro, 757 trades y +0.15 R; con VWAP 200 a favor, 612 y +0.20 R; con tope de 2, 1.5, 1 y 0.5 desviaciones, +0.16, +0.11, +0.10 y -0.03 R: el tope quita trades buenos. Además se corrigió un fallo del caché de elementos del probador (CC, HM, EN, DJ, RF, RB, GC, LIQ y perfil): se guardaban por la dirección en memoria de las velas, y al correr varias monedas seguidas una podía recibir los elementos de otra. Pasó en 2 de 42 corridas de prueba. Las fases 1 y 2 de la flecha, recalculadas, dan lo mismo; la fase 3 del usuario no se recalculó.
24. **Marco de 1 día (18/11):** la regla puede ir en 1D, en todas las monedas. Corre sobre velas (las de 4 horas unidas por día UTC y, antes, las del almacén de trades), así que solo valen CC, VH, LIQ, HM, EN, DJ, RF, RB y GC. El Gaussian Channel arranca con las velas anteriores a la fase. El gráfico sigue en sus marcos, hasta 4h. Gaussian Channel diario, fase 1, solo largos, stop en la línea central y salida por la banda: 27 trades entre todas las monedas (BTC 4), 25.9% y +0.03 R, contra +0.27 de entrar largo al azar con la misma salida. Con tan pocos trades no dice nada. Solo se probó GC en 1D (`test_gaussian_channel.py`, 6).
25. **Revisión de candidatos por sesiones (18/11):** pestaña "Revisión" del backtesting global, pedida para medir lo que agrega el criterio del usuario sobre una regla. La regla de la pestaña "Regla" propone momentos de un tramo seguido de la fase 1 (28 días de fábrica), y el usuario decide en cada uno, en orden y con fecha y precio ocultos: entra como la regla, entra con su caja TP/SL (lado, stop y objetivo propios) o no entra. El gráfico avanza al candidato siguiente y el resultado de cada decisión sale solo cuando ya quedó atrás. El informe compara sus trades con lo que dejó pasar y con tomar todo como la regla, por lugar en la sesión (para ver si mejora al ir leyendo el mercado), tras ganar y tras perder, con los segundos por decisión. Registro en `OrderFlowData/observer/review/sessions.jsonl` (`candidate_review.py`, `candidateReview.js`; pruebas 5 y 3). Probado en la copia aislada con BTC 4h: sesión, decisiones, caja propia, retomar al recargar e informe. No se probó con moneda al azar ni en 15m. Después, el mismo día, tras la primera sesión del usuario: botón "Dibujo" en la barra del backtesting global con todas las herramientas (los dibujos siguen al cambiar de marco), y "Tras entrar, seguir hasta que el trade cierre" (de fábrica): el gráfico avanza hasta la salida del trade y 8 velas más, y los candidatos que caen ahí no se deciden, como al operar una posición a la vez.
26. **Búsqueda genética de reglas (18/11):** pestaña "Búsqueda" del backtesting global, pedida tras leer los artículos de algoritmos genéticos en trading. Un algoritmo genético arma reglas con las casillas del probador (elementos de velas CC, VH, HM, EN, DJ, RF, RB, GC y, si se elige, LIQ; ventana, invertir, parámetros de cada elemento, entrada, stop, salida y un filtro de VWAP o EMA), las corre en las siete monedas y cruza y muta las mejores. Solo usa la **fase 1**, partida por fecha (01/01/2023 de fábrica): la aptitud sale de lo anterior (ventaja sobre el mejor de los dos controles al azar, menos su error estándar, menos 0.02 R por pieza extra y 0.05 R por moneda que falte a favor), y lo posterior es una validación que no elige nada y solo se muestra al terminar. Al final da hasta 5 finalistas distintas con sus vecinas (cada valor movido al de al lado), un veredicto, el umbral de suerte por haber probado tantas y si las mejores superaron al resto en la validación. "Cargar en la pestaña Regla" la deja lista para correrla como cualquier otra. Corre en el backend sin gastar tokens, guarda cada generación y se retoma si se corta (`rule_search.py`, `RuleSearchTab.jsx`; `test_rule_search.py`, 6). Una regla tarda 2 a 4 s en las siete monedas en 4h: 60 × 25 son una a dos horas. Probado en la copia aislada con una búsqueda corta en 4h (87 reglas, ninguna candidata); no se probó en 1h ni en 1D, ni una búsqueda larga.
27. **Regímenes, tendencia u horizontalidad (19/11):** pestaña "Régimen" del backtesting global, pedida para no aplicar una misma estrategia en tendencia y en rango. Una referencia que mira el futuro a propósito (eficiencia de la ventana centrada de 48 velas: el 25% más derecho es tendencia) califica a los detectores, todos sin futuro: el Range Detection de App 1 y el "Progresivo (D creciente)" de App 8, corregidos; TTM, BBWP y el BandWidth del VWAP de sesión; una eficiencia con caja nueva, y ADX y eficiencia como referencias simples. Se dibujan en el gráfico de la fase 1: arriba la referencia, abajo una barra morada mientras el detector dice rango, con su caja. Afinados con lo anterior a 2023 y calificados en 2023 en las siete monedas: el mejor en 4h queda en J 0.32 (rango hallado − tendencia confundida); el TTM, 0.22; el VWAP de App 1, 0.01. El techo es la demora: conocer la referencia 12 velas tarde da 0.49. Detectar en 1h o 15m para calificar en 4h, pedido por el usuario, separa peor (`regime.py`, `regime_detectors.py`, `RegimeTab.jsx`; `test_regime.py`, 13).
28. **Rango mayor y filtro de régimen (19/11):** en la pestaña Régimen, la casilla "Construir el rango mayor" une las cajas del detector hasta un alto máximo en ATR y termina tras N cierres seguidos fuera (con 6, rangos de 8 a 12 días, que el usuario comparó a ojo con 3). En la pestaña Regla, "Régimen": solo dentro de un rango, solo fuera o solo tras romper uno, con los controles al azar en el mismo régimen. Comparado en la fase 1, 4h, siete monedas: la flecha gana fuera de las cajas (+0.16 R) y no dentro (+0.01), y las reglas de giro pierden menos dentro; pero los márgenes se tocan, y seguir el tramo al azar fuera de los rangos no gana de forma estable por año ni por moneda. El detector, así, no separa todavía cuándo conviene seguir el movimiento.
29. **Régimen en 1D y bloques de construcción (19/11):** el filtro puede medir el régimen en velas diarias (cada vela usa el último día cerrado); en 4h separa peor. `regime_study.py` registra indicadores en cada ruptura de caja y en cada llegada a un borde dentro de la caja, en la fase 1. Rupturas a favor (1.5 ATR, 3R): +0.13 R antes de 2023 y +0.10 en 2023, contra −0.07 a +0.06 del azar; lo que más se repite es ir a favor de la EMA 200 (+0.21 y +0.15). Bordes hacia el centro: pierden (−0.08 y −0.11); lo que más daña es entrar contra una vela grande. Ningún margen deja de tocar el cero.
30. **Ruptura y borde de caja como elementos (19/11):** **BX** (la vela que rompe una caja, a favor) y **BE** (la llegada al borde de una caja vigente, hacia el centro, con filtros de cuerpo y cierre) en el probador, en todas las monedas; el objetivo de BE puede ir al centro de la caja y cada trade dibuja su caja (`box_elements.py`). Fase 1, 4h, siete monedas: BX a favor de la EMA 200 con cajas de hasta 5.5 ATR, stop de 1.5 ATR y 3R, +0.24 R antes de 2023 y +0.21 en 2023, contra +0.02 de los controles; BE, cerca de 0.
31. **OI, CVD, FVG, patrones y swing (19/11):** medidos primero en rupturas y bordes de las cajas, y después como piezas del probador: filtros de **CVD de N velas a favor** y de **OI** (sube, baja, confluencia OI-volumen a favor o sin ella en contra; `flow_filters.py`, con los controles al azar en las mismas velas), "con patrón de rechazo" en BE y los elementos **FV** (FVG nuevo) y **SP** (swing del detector) (`fvg_swing.py`). `oi_update.py` baja el OI de 4 horas de Bybit (siete monedas, desde 2020 hasta hoy) a `OrderFlowData/oi`. Fase 1, 4h, siete monedas: BX con EMA 200, caja ≤ 5.5 ATR y CVD 20 a favor, +0.32 R antes de 2023 y +0.32 en 2023 (6 de 7 monedas); FV a mercado con hueco ≥ 0.3 ATR, 1.5 ATR y 3R, +0.23 y +0.31 (6 de 7), con controles cerca de 0. Se probaron 17 reglas en los mismos datos: son candidatas a la fase 2, no resultados. El OI solo, el swing y los filtros sobre BE no se repiten (`test_flow_elements.py`, 5).
37. **Acciones en el probador (20/11):** las 99 acciones de Alpaca que baja la otra sesión (`OrderFlowData/alpaca/candles`, desde 2016) son un grupo más del probador, del tablero (A) y de la comprobación de la búsqueda. Sus velas se leen con su hora de 09:30 de Nueva York; la noche y el fin de semana no cierran el trade (una apertura más allá del stop sale en la apertura); el costo es 0.02% por lado; solo valen los elementos de velas. El gráfico de la ventana lee del disco las velas de las monedas nuevas y de las acciones: antes, abrir una moneda nueva la bajaba de Bybit al caché de App 1, que está en git. El Impulso en las acciones, fase 1 en 4h: +0.004 R contra −0.027 del azar, sin ventaja clara (`test_stocks.py`, 6). Corregido el mismo día: el filtro de régimen medido en 1D descartaba todas las señales de las acciones, porque pedía días con 24 horas de velas. Las corridas de acciones hechas antes con él no se reusan ni se cuentan.
38. **Azar con el minuto a minuto (20/11):** la regla se simulaba con los minutos de la moneda (las que tienen almacén) y las entradas al azar sin ellos, donde en la duda cuenta el stop. Con dos órdenes stop cerca de la apertura casi todo llenado del azar era una pérdida, y la primera búsqueda de esa noche convergió en eso: 5 finalistas con +0.33 a +0.94 R sobre el azar que perdían en las monedas nuevas. Ahora el azar del probador y el de la búsqueda se simulan como la regla (motor 3). En la fase 1 de BTC, la finalista 2 da +0.86 R con minutos y el azar con sus órdenes +0.57 (sin minutos, −0.36): su ventaja era de unos +0.29 R, no de +1.2. Una regla a mercado casi no cambia. También queda corregido lo del 19/11: las dos órdenes en velas al azar con objetivo 3R dan +0.03 R, no −0.36, y la compresión no supera al azar. En el registro del usuario lo tocan 60 corridas con limit en monedas con almacén, ninguna de las cuales pasó una fase. Además, sin minutos una vela dudosa ya no cuenta siempre el stop. Sigue su recorrido supuesto (apertura, el extremo más cercano, el otro y cierre, como el emulador de TradingView). Comparado contra los minutos reales en las seis monedas que los tienen, la ventaja de cuatro reglas quedó a 0.03 R o menos. Contar siempre el stop erraba hasta 0.8 R por trade con dos órdenes y le inventaba +0.13 R a la compresión (`test_trailing_straddle.py`, 7).
39. **Noche de búsquedas y fase 2 (20/11):** tres búsquedas de 60 × 25 en 4h, con el azar corregido. Con la constancia por trimestre (A y C) no salió ninguna candidata, y las mejores se sobreajustaron. Con el promedio (B) salieron 5 candidatas, todas sobre el FVG nuevo de 0.6 ATR o más. De las tres llevadas a la fase 2 en las 50 monedas, la **B5** pasa el criterio para la fase 3. Es un FVG nuevo con la EMA 50 a favor y el OI subiendo, y en las monedas de siempre da +0.17 R por trade, +0.24 sobre el azar y +0.20 sobre el tramo, con margen; en las nuevas, +0.08. Su stop corto la hace sensible al deslizamiento: con 0.05% por lado baja a +0.07 y +0.01. La B1 queda en el borde (ventaja sobre el tramo de −0.03 a +0.37) y aguanta más el deslizamiento. La fase 3 no se corrió. Resultados en `OrderFlowData/research/busqueda_genetica/2026-11-20/`. Después, a pedido del usuario, "Búsquedas anteriores" pasó al principio de la pestaña Búsqueda: estaba al final, bajo el informe de la búsqueda abierta. Y tras correr en todas las monedas, Resumen, Trades y Patrones señalan la tabla "Por moneda" de "Todas", donde cada moneda abre su corrida con sus trades, también las de otra ventana.
36. **Multitud, OI sostenido y constancia (20/11):** tras entender por qué cayó la Ruptura de caja (su ventaja venía de 4 trimestres de 23; ir con la multitud según el funding resta unos 0.10 R por trade en 8 reglas; que el OI suba de forma sostenida suma unos 0.05), el probador suma el funding de Bybit (`funding_update.py`), el filtro "Multitud (funding)" (no ir con ella, o solo contra ella) y el filtro "OI sostenido", también como genes de la búsqueda, y la **constancia por trimestre** (cada trade contra el azar de su trimestre): en el informe "Todas", en el tablero y como forma de elegir de la búsqueda (`test_crowd_constancy.py`, 6).
35. **Tablero de estrategias (19/11):** pestaña "Estrategias" del backtesting global con cada regla corrida, su resultado por fase en las monedas de siempre y en las nuevas, si pasa (ventaja sobre los dos controles con margen y R positivo), una lectura automática (si se achica en datos frescos, si la pone un lado, una moneda o un año) y "Las más sólidas" con el porqué; estado y nota por estrategia (`strategy_board.py`, `StrategiesTab.jsx`, `test_strategy_board.py`, 4). Ese día, en las 43 monedas nuevas, la Ruptura de caja con EMA 200 y CVD pasó las fases 1 y 2 (fase 2: +0.25 R, ventaja +0.23, casi todo en los cortos) y su versión de solo cortos pasó la fase 2 (+0.42 R, ventaja +0.30) pero cayó en la fase 3 (+0.12 R contra +0.13 de vender al azar).
34. **Monedas nuevas y búsqueda con todas las piezas (19/11):** `candles_update.py` baja velas de 1h y 4h de Bybit de 43 monedas más (las de más volumen que cotizan desde antes de 2022) a `OrderFlowData/candles`, fuera del repositorio. En el probador son el grupo "nuevas": ninguna regla se eligió con ellas, así que sirven de datos frescos en todas sus fechas. Selector de grupo en "Correr en todas las monedas". La búsqueda genética suma los elementos nuevos, las dos órdenes stop, el trailing, los filtros de CVD y OI y el régimen, con los controles en las mismas velas que dejan los filtros, y al terminar corre cada finalista en las monedas nuevas (`test_new_coins.py`, 2). Antes, en las fases de las 7 monedas de siempre, la Ruptura de caja con EMA 200 y CVD pasó la fase 2 (+0.39 R, ventaja +0.31) y cayó en la fase 3 (+0.11 R contra +0.15 del azar), y las dos FVG no pasaron la fase 2.
33. **Trailing, dos órdenes stop, Impulso y Compresión (19/11):** pedido tras recordar un bot de cripto con stop fijo y la ganancia con trailing. El probador suma trailing a una distancia en ATR o en % del mejor precio (con arranque en R y stop a la entrada), la entrada con dos órdenes stop, una arriba y otra abajo, en la que entra la primera que se llena (con su control al azar), y los elementos **Impulso** (avanza varios ATR en pocas velas) y **Compresión** (se detecta una caja; va con las dos órdenes). Fase 1, 4h, siete monedas: con entradas al azar el trailing ajustado pierde y uno amplio (stop 2 ATR, trailing 4) gana solo +0.10 y +0.04 R, por la tendencia de 4h; con ese trailing todas las reglas suben, pero también sus controles, y antes de 2023 casi ninguna los supera. Impulso con objetivo 3R: +0.13 y +0.22 contra +0.01. Las dos órdenes en velas al azar pierden −0.36 R con 3R (el golpe en horizontal que vio el usuario); por fuera de una compresión quedan cerca de 0 (`test_trailing_straddle.py`, 6).
32. **Nombres de los elementos (19/11):** en el probador, cada elemento se lee con un nombre corto en español en lugar de sus iniciales (casillas, descripción de la regla, trades, cortes, búsqueda, revisión y mensajes del backend), con el código al pasar el mouse (`elementLabels.js`). Los códigos internos no cambian: las reglas y corridas guardadas siguen valiendo.

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página.
- Perfil por sesión en BTC 15m, fase 1, sin gatillo: VR de 1 día al borde contrario, 256 trades y -0.25 R contra -0.16 del azar; VF de 1 día al POC, 1,931 trades y -0.44 R contra -0.40; VX de 1 día a 2R con stop de 1.5 ATR, 1,336 trades y -0.17 R contra -0.26. Ninguna gana, y solo la última se separa del azar, por poco (+0.10 R, de 0.00 a 0.19).
- LIQ en BTC 15m, fase 1 (desde julio de 2021, cuando empiezan las liquidaciones): 3,239 barridos con liquidaciones y 4,221 sin ellas. Con volumen alto de gatillo, stop detrás del barrido y 2R: 607 trades, -0.20 R por trade, contra -0.22 del azar y -0.25 de los barridos sin liquidaciones. No se distingue de ninguno de los dos.
- La primera corrida de cada marco y fase detecta los elementos de todo el tramo: en BTC 15m, 3 minutos la fase 1 y cerca de 1.5 la fase 2. Las siguientes tardan segundos.
- BTC tiene historia para las tres fases desde 2020; ETH, SOL, ARB y GALA tienen almacén desde más tarde (ver el punto 16). Los elementos del libro (AB, BL, LD) no se pueden probar: el libro existe desde el 13/11/2026.
- Las medidas empiezan donde empieza la tabla de medidas (unos 5 años atrás): los trades de 2020 y parte de 2021 no las llevan. Los indicadores que solo calcula el navegador (VWAP, S&R, Swing, patrones) no se guardan por trade.
- Primera corrida real (VA abandonada, stop en el swing, 2R, BTC 15m): fase 1, 2,154 trades y -0.20 R por trade contra -0.28 del azar; fase 2, 863 trades y -0.22 R contra -0.32. En ninguna se distingue del azar.
- Probado en la copia aislada con el almacén real de BTC: fases 1 y 2 en 15m, gráfico con cajas, lista, patrones, CSV y el candado de las fases. También el menú de inicio y "Mis órdenes" con una copia del registro real (30 órdenes). No se probó en 5m, la fase 3, el botón desde el Observador ni "Ver en el gráfico" de la simulación manual.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "PROBADOR DE REGLAS DEL OBSERVADOR (17/11/2026)"

---

### App 1 + Entrenamiento - 17 Noviembre 2026: Claude Ve App 1 al Entrenar

**Pedido:** que en el entrenamiento Claude pueda mirar App 1 (indicadores, footprints, lo que está haciendo) y aconsejar cuando se le pida, no solo interpretar una captura.

**Cambios:**
1. **App 1:** `window.__app1Coach` (`coachState.js`), de solo lectura. `state()` da moneda, marco, hora, precio, velas a la vista, indicadores con sus ajustes, lo elegido para el análisis, órdenes y caja TP/SL. `footprints()` y `elements()` piden al backend lo que está a la vista, cortado en la hora simulada. Con fecha oculta todo sale como lo ve el usuario.
2. **Skill `/entrenar`:** cómo leerlo con el navegador integrado o con Claude in Chrome. Sin futuro, sin revelar la fecha oculta, la predicción primero y sin tocar la página.
3. **Pruebas:** `coach.test.mjs` (7). Las demás de App 1 siguen pasando.

**IMPORTANTE:**
- Basta recargar la página de App 1: no hay cambios en el backend ni en lo que se ve.
- Con Chrome, instalar la extensión Claude in Chrome y permitirle `localhost`. Claude usa la pestaña de App 1 que ya está abierta, sin recargarla.
- Probado en la copia aislada con BTC 15m: estado, footprints y Elementos OF, sin nada después de la hora simulada. La fecha oculta, solo con pruebas. No se probó con Chrome ni en una sesión de `/entrenar`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ESTADO PARA EL ENTRENADOR (17/11/2026)" y `.claude/skills/entrenar/SKILL.md`, "Ver App 1 en vivo"

---

### App 1 + Altagracia Trading Suite - 16 Noviembre 2026: Rejection Patterns con la Regla Corregida

**Pedido:** revisar si el indicador de patrones de rechazo identifica bien los patrones, y corregirlo.

**Hallado** con 1000 velas reales de BTC por marco:
- el envolvente del servidor nunca salía (en cripto la vela abre en el cierre anterior), y el del navegador salía en el 26% de las velas;
- la mecha contraria se medía contra el cuerpo: se perdía la mitad de los martillos;
- no se miraba la tendencia previa;
- el filtro de volumen no filtraba;
- el modo validado medía con el cierre y sin lado.

**Cambios:**
1. **Una sola regla** para los dos detectores: `candlePatterns.js` (navegador) y `candle_patterns.py` (servidor y suite), con las formas de Nison y Bulkowski.
2. **Tendencia previa** de fábrica, que se apaga en el modal. El filtro de volumen (Z-Score) vale en los dos modos. Solo velas cerradas.
3. **Validado:** cuenta la mecha que toca el nivel y que la vela cierre de su lado.
4. **Pruebas:** `test_candle_patterns.py` (9, con paridad navegador contra servidor), `test_rejection_known.py` (13) y `leaks.test.mjs` (43).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. La suite se reinicia sola al abrirla.
- Con la tendencia, en BTC 15m marca 29 martillos, 19 estrellas y 130 envolventes en 999 velas; antes, 0 o 271 envolventes según el modo.
- Se verá distinto: menos envolventes, martillos que antes faltaban y ninguno tras una subida.
- Probado con velas reales y en la pantalla de la suite. No en Electron ni en la pantalla de App 1 (usa el mismo indicador).

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REJECTION PATTERNS: REGLA CORREGIDA (16/11/2026)"

---

### Altagracia Trading Suite + App 1 - 16 Noviembre 2026: Marcos 1D, 1W y 1M y Triángulos de Elementos OF Explicados

**Pedido:** los marcos de 1 día, 1 semana y 1 mes, y explicar en el modal de Elementos OF qué son los triángulos rojos y verdes.

**Cambios:**
1. **1D, 1W y 1M** en el gráfico principal y en la Watchlist de la suite, con velas de Bybit. La semana empieza el lunes y el mes el día 1 (UTC). Sus gráficos se arman la primera vez que se abren.
2. **Indicadores:** los de velas funcionan en los tres. Footprints y Elementos OF, solo en 1D. Interés abierto, con el diario de Bybit. Swing, en 1D y 1W.
3. **Modal de Elementos OF (App 1):** debajo de "Triángulo con los códigos", qué significa el ▲ verde y el ▼ rojo, desde qué zoom salen los códigos y que no son señales.
4. **App 1:** `TimeframeTabs` acepta los marcos que le pasen, y `MiniChart` y los indicadores conocen `1M`. App 1 sigue con sus cinco marcos.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- En 1W y 1M no hay footprints ni Elementos OF, y en 1M tampoco Swing.
- Probado en la copia aislada con velas reales de BTC. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Marcos de 1 día, 1 semana y 1 mes (16/11)"

---

### Altagracia Trading Suite - 16 Noviembre 2026: Hueco del Mapa Sostenido y Cinta que Titilaba

**Pedido:** el mapa tenía un hueco de unos 30 minutos, y la cinta titilaba al elegir una orden.

**Cambios:**
1. **Hueco del mapa:** el minuto de las 12:50 (17:50 UTC) de BTC quedó incompleto por una resincronización del libro. Con "Solo la sostenida 30 min", un solo minuto así dejaba en blanco las velas de los 30 minutos siguientes. Ahora se saltan los minutos que faltan mientras sean a lo sumo 5 seguidos y esté al menos el 80% de la ventana (`book_heatmap.py`). Con el libro real, las velas de 17:50 a 18:15 UTC ya tienen datos.
2. **Cinta:** los botones de la fila elegida no cabían y la lista se desbordaba de lado (249 contra 235 px). Ahora bajan de línea, la lista no se desborda, cada fila conserva su lugar al llegar órdenes nuevas y la cinta solo se redibuja si cambiaron sus líneas (`TapePanel.jsx`).
3. **Pruebas:** `book_heatmap_checks.py` (24). Las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- El titileo no se pudo ver en la copia aislada: se corrigió el desborde que lo causa con pocas filas. Si sigue titilando, avisar con una captura o un video corto.
- Las resincronizaciones del libro siguen ocurriendo (286 en las 22 monedas desde el 15/11); este cambio solo evita que un minuto suelto borre media hora del mapa.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` secciones "Mapa de liquidez" y "Órdenes de la cinta como líneas en el gráfico (14/11)"

---

### Entrenamiento - 14 Noviembre 2026: Gimnasio de Order Flow y Skill /entrenar

**Pedido:** un plan para aprender order flow (footprints, Elementos OF y el libro) practicando con las herramientas que ya hay, a pasos pequeños y sin mucha teoría.

**Cambios:**
1. **Gimnasio de Order Flow** (desde el 21/11 se llama **Gimnasio Trading**; artefacto privado, https://claude.ai/artifact/H8pzTyhuPvJcHheAEcQVho): 5 etapas y 21 habilidades (16/11: los Elementos OF por familias, zonas, giro, continuación, tabla y libro, con un código del día que rota y se anota en la sesión), cada una con su ejercicio "predice, revela y anota" en App 1 o en la suite, registro de sesiones, repasos a 1, 3, 7, 14 y 30 días y un entrenador. Fuente: `.claude/skills/entrenar/gimnasio.html`.
2. **Skill `/entrenar`** (`.claude/skills/entrenar/SKILL.md`): sesión de práctica con Claude Code sobre las capturas del usuario. Con una ficha por habilidad (`fichas.md`): qué es, cómo lo hace la herramienta, qué mirar, errores típicos y lo medido en sus datos. Se lee solo la del día; `/entrenar ficha LD` muestra una. Lee y anota el registro del gimnasio, y comprueba cada lectura con `verificar.py` (solo lectura: delta, volumen, POC, imbalances, Elementos OF con AB, BL y LD, y lo que hizo el precio después).

**IMPORTANTE:**
- El skill aparece en una sesión nueva de Claude Code abierta en el repositorio.
- Con "Fecha al azar y oculta" la captura no trae la fecha ni el precio real: ahí se corrige con lo que se ve.
- Probado: `verificar.py` con velas reales de BTC 15m, y escribir y borrar una sesión de prueba en el registro. El entrenador de la página y una sesión completa de `/entrenar` no se probaron.

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Libro Delgado y Medidas del Libro en el Observador

**Pedido:** lo que faltaba del plan del libro: el evento "libro delgado" (poca profundidad cerca del precio) y las medidas del libro en el Observador de App 1, que solo tenía el journal de la suite.

**Cambios:**
1. **Libro delgado (LD)** en Elementos OF: lo que espera a 0.25% del precio en la vela queda bajo el percentil 5 de las 24 horas anteriores. Marca con celdas el lado más delgado: alcista si son las ventas, bajista si son las compras. Lo calcula la suite (`book_events.py`); App 1 lo tiene en su catálogo, encendido de fábrica.
2. **Observador de App 1:** las 9 medidas del libro del journal en la lectura de cada orden (grupo "Libro") y en el informe de ganadoras contra perdedoras. `book_reading.py` importa `book_measures.py` de la suite sin copiarlo.
3. **Pruebas:** `book_events_checks.py` (18) y `test_book_reading.py` de App 1 (4). Las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. **Reiniciar el backend de App 1 (9000)** para las medidas del libro.
- El libro existe desde el 13/11/2026: una orden de App 1 simulada en una fecha anterior queda sin estas medidas.
- LD marcó en 5m, en las 24 horas hasta el 14/11 a las 22 h, 31 de 288 velas en BTC, 42 en ETH y 46 en SOL, casi todas del sábado por la tarde. El umbral sale de las 24 horas anteriores, y el libro del sábado es más delgado que el del viernes. No está validado contra el azar.
- Probado en la copia aislada con el libro real: LD en la ruta de Elementos OF de BTC 15m y en el modal. Las medidas, con una orden de BTC de hace 3 horas (9 medidas en 0.25 s). No se probó con una orden real en la pantalla de App 1 ni en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Menú "Capas", filtro, zonas automáticas y absorción y barrido del libro (14/11)", "Después", y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REGISTRO AUTOMÁTICO"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Líneas de la Cinta para el Análisis, sin Vencer y con Estilo

**Pedido:** que las líneas de la cinta en firme se puedan incluir en el análisis del trade (Observador), que no se borren con el tiempo sino solo a mano, y poder cambiar su estilo: se veían muy protagonistas.

**Cambios:**
1. **Análisis:** un clic sobre una línea en firme en el gráfico principal abre "Incluir en el análisis" ("Orden de venta 98k (16:00) · Cinta"). Entra a la lista del panel con su papel y va con la orden al journal y al Observador.
2. **"En firme (N)"** en la cinta: todas las líneas en firme de la moneda, aunque su orden ya salió de la cinta, con "Borrar".
3. **Estilo** (⚙ en la cinta): grosor, trazo, opacidad y texto (corto, completo o sin texto, con su tamaño), para todas. De fábrica, discretas: 1 px, 55% y texto corto.
4. **App 1:** `HorizontalLine.js` suma opacidad y tamaño y fondo del texto, opcionales; `tapeDrawingLevels` y el clic que abre el menú en `MiniChart`. Sin líneas de la cinta, nada cambia.
5. **Defensa de zona:** la línea de la cinta es una zona con su texto corto, y las demás líneas salen con su precio redondeado.
6. **Pruebas:** `tapelines.test.mjs` (6) y `tapelevels.test.mjs` de App 1 (1). Las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en la copia aislada con trades en vivo: estilo discreto, "En firme (1)", y el clic en la línea abrió el menú y la orden entró a la lista del panel. No se probó en Electron ni con una orden real.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Órdenes de la cinta como líneas en el gráfico (14/11)", "Después"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Órdenes de la Cinta como Líneas en el Gráfico

**Pedido:** al hacer clic en una orden de la cinta, verla en el gráfico como una línea horizontal con su información, y poder dejarla en firme o borrarla.

**Cambios:**
1. **Clic en la cinta:** pone una línea a su precio promedio, con el texto de la orden ("Cinta ▼ venta 1.16 · 76k · 14:47:19"), provisional y punteada. Una sola provisional por moneda.
2. **"Dejar en firme" y "Borrar"** en la fila. En firme queda continua; es un dibujo de la moneda y se ve en el mapa, el gráfico principal y la Watchlist (`tapeLines.js`).
3. **App 1:** `HorizontalLine.js` acepta un texto opcional (`label`). Sin texto se ve igual.
4. **Pruebas:** `tapelines.test.mjs` (4). Las demás de App 1 siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en la copia aislada con trades en vivo: provisional, en firme y borrada. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Órdenes de la cinta como líneas en el gráfico (14/11)"

---

### Altagracia Trading Suite - 14 Noviembre 2026: Stop y Objetivo desde el Ladder y Cinta de Operaciones Grandes

**Pedido:** sin una caja TP/SL dibujada, el clic en el ladder solo ponía el precio. El usuario pidió elegir en el ladder también el stop y el objetivo, que la app redibuje la caja, y la cinta de operaciones grandes.

**Cambios:**
1. **"Clic pone: Entrada · Stop · Objetivo"** en el ladder (`ladderPlan.js`), que avanzan solos. Con los tres, el ladder dibuja la caja TP/SL de la moneda (una, que se reemplaza), la guarda y la avisa a las otras pestañas; el panel la toma y la orden se confirma como siempre.
2. **Cinta de operaciones grandes** (`TapePanel.jsx`) a la derecha del ladder, con su opción en Capas. Muestra las órdenes a mercado grandes, con los trades del mismo instante y lado juntos: hora, lado, precio o rango (barrido), cantidad y USD. El mínimo puede ser automático (el 1% más grande de 30 minutos) o fijo. Arriba, compra contra venta de los últimos 30 s.
3. **Servidor:** `/api/book/tape/{símbolo}` (`ladder.py`), de los trades que ya recibe la suite.
4. **Pruebas:** `ladder_checks.py` (24), `ladderplan.test.mjs` (5) y `ladder.test.mjs` (12).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en la copia aislada con el libro y los trades en vivo: la caja se dibujó y el panel de otra pestaña la tomó. No se probó en Electron ni con el bot.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Stop y objetivo desde el ladder, y cinta de operaciones grandes (14/11)"

---

### Altagracia Trading Suite - 14 Noviembre 2026: Ladder para Ejecutar

**Pedido:** el ladder para ejecutar.

**Cambios:**
1. **Clic en el ladder → panel de trading:** en Compra pone una Limit de compra a ese precio; en Venta, una de venta. El panel deja la caja TP/SL y avisa; el stop, el objetivo y el tamaño se revisan ahí, y enviarla sigue pidiendo la confirmación de siempre. El precio viaja entre pestañas y ventanas (`ladderPick.js`); si el panel estaba oculto, el gráfico de esa moneda lo abre.
2. **Cola estimada** de tus Limit en el ladder: "delante 0.5–2.0 · negoc. 1.0". Lo negociado en tu precio te acerca; lo retirado da un rango, porque no se sabe si estaba delante.
3. **Servidor:** `/api/book/ladder` con `watch=precio:desde` da lo que espera y lo negociado en el precio exacto.
4. **Pruebas:** `ladder_checks.py` (19) y `ladder.test.mjs` (12).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en la copia aislada con el libro en vivo: el clic llegó al panel de otra pestaña. La cola solo con pruebas, sin órdenes reales. No se probó en Electron ni con el bot.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Ladder para ejecutar (14/11)"

---

### Altagracia Trading Suite + PanelOrderFlow - 14 Noviembre 2026: Una Bajada de la Nube a la Vez

**Pedido:** el registro de la suite tenía errores al bajar los trades de la nube ("el proceso no tiene acceso al archivo porque está siendo utilizado por otro proceso", ETH del 14/11). Tras un reinicio, la bajada anterior seguía corriendo y chocaba con la nueva.

**Cambios** (`PanelOrderFlow/sync_nube.py`, que usan la suite y el 11000):
1. **Candado** `live/cloud/descarga.lock`: una bajada a la vez; si otra sigue, esa vuelta no baja nada.
2. **Reemplazo con reintentos:** el archivo de la nube se reemplaza reintentando hasta 15 s, porque el armado de cada minuto puede estar leyéndolo.
3. **Temporal que no se puede borrar:** ya no corta la vuelta.
4. **Menú "Capas":** crece con su contenido, sin barra de desplazamiento (pedido del usuario).
5. **Pruebas:** `sync_checks.py` suma 5 (31).

**IMPORTANTE:** la suite se reinicia sola al abrirla. Una bajada vieja que siga corriendo no usa el candado: desde el siguiente reinicio todas lo usan.

**Ver:** `PanelOrderFlow/LEEME.md` sección "Días recientes: nube y PC", "Una bajada a la vez"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Menú Capas, Filtro, Zonas Automáticas y Absorción y Barrido del Libro

**Pedido:** tras probar:
- la defensa no mostraba nada en BTC;
- los minutos de Niveles no parecían cambiar el gráfico;
- un control para dejar solo lo significativo;
- absorción y barrido en los elementos del footprint;
- un menú para la barra llena.

**Cambios:**
1. **Menú "Capas ▾"** en la pestaña "Mapa": modo y minutos del mapa, colores, Niveles, Defensa, Ladder y seguir al gráfico principal. En la barra quedan la moneda, los marcos y el filtro.
2. **Filtro "Solo lo grande"** (0 a 100): en el mapa deja transparente lo de menos; en Niveles deja los de más USD.
3. **Defensa con zonas automáticas:** BTC no tenía dibujos. Ahora suma POC, VAH y VAL del día anterior, FVG de 1h y niveles del journal.
4. **Niveles:** los minutos sí cambian lo que se dibuja (BTC: 57 niveles con 15 min, 4 con 4 h). Las franjas gruesas son del mapa, que tiene sus propios minutos.
5. **Elementos OF con el libro** (`book_events.py`, solo en la suite): **AB** absorción en el libro y **BL** barrido de un nivel sostenido. En BTC 5m, 12 horas: AB en 12 de 144 velas, BL 19.
6. **Pruebas:** `book_events_checks.py` (11), `book_defense_checks.py` (15), y en App 1 `sustainedlevels.test.mjs` (6) y `liquiditymap.test.mjs` (14). Las demás siguen pasando, también las de Elementos OF.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en la copia aislada con el libro, los trades y el almacén reales de BTC y ETH; no se probó en Electron. Nada está validado contra el azar.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Menú "Capas", filtro, zonas automáticas y absorción y barrido del libro (14/11)"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Retiro Cerca y Defensa de Zona

**Pedido:** primero marcar aparte el nivel que se retira con el precio cerca, y después la defensa de las zonas: si una zona se sostiene hasta que el precio vuelve.

**Cambios:**
1. **Retiro cerca** en "Niveles": un retirado a media ATR de 15m o menos del precio lleva ✕ grande con su etiqueta, y el estado dice el último de la última hora. En 24 horas: BTC 2 de 11 retirados, ETH 0 de 14.
2. **Botón "Defensa"** en la pestaña "Mapa", con tus líneas horizontales y rectángulos:
   - en cada llegada del precio, la letra del patrón: D defensa, A absorción, B barrido, R retiro y rebote, X retiro y cruce, C consumida;
   - la última visita de cada zona dice cuánto quedó al llegar, lo negociado y la antigüedad;
   - las zonas cerca del precio dicen lo que hay de su lado contra hace 30 minutos.
3. **Servidor:** `/api/book/defense/{símbolo}` (`book_defense.py`) con la regla de `book_study.visits`, sin copiarla. `book_levels.py` suma `near` y `dist_atr`.
4. **App 1:** `ZoneDefenseIndicator.js` y `zoneDefense.js`. App 1 no lo ofrece.
5. **Pruebas:** `book_defense_checks.py` (13), `book_levels_checks.py` (16), y en App 1 `zonedefense.test.mjs` (4) y `sustainedlevels.test.mjs` (5). Las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Con el libro real, la línea de 65,500 de BTC: defensa a las 10:15, consumida a las 10:18 (12.6M negociados contra la compra) y después resistencia defendida. No es una señal ni está validado contra el azar.
- Probado en la copia aislada con el libro y los trades reales de BTC y ETH y zonas de prueba; no se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Retiro cerca y defensa de zona (14/11)"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Mapa con Compra y Venta por Separado

**Pedido:** en BTC, una franja naranja en 65,500 no se borró cuando el precio la pasó. En el libro grabado, las compras de ese precio se fueron a las 10:19 y en el mismo precio aparecieron ventas: el mapa sumaba los dos lados. El usuario pidió separarlos.

**Cambios:**
1. **"Compra y venta"** (de fábrica) o "Una escala" en la pestaña "Mapa". Cada precio va con el lado que más tiene, en los colores del interés abierto del estilo (Nítido: azul la compra y naranja la venta), con leyenda.
2. **Servidor:** `/api/book/heatmap` con `sides=1` da `cells_b` y `cells_a`, cada lado con su propio promedio o mínimo. Así un soporte roto desaparece y la resistencia en ese precio aparece cuando se sostiene.
3. **App 1:** `liquidityMap.js` guarda y pinta los dos lados (`sideRamp`, `hexRgb`). App 1 no tiene el mapa.
4. **Pruebas:** `book_heatmap_checks.py` (22) y `liquiditymap.test.mjs` de App 1 (12). Las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Probado en la copia aislada con el libro real de BTC, en los dos modos y con Nítido y Oscuro. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Mapa con compra y venta por separado (14/11)"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Niveles de Liquidez Sostenida

**Pedido:** de las ideas de indicadores con el mapa y el ladder, el usuario eligió los niveles sostenidos: como DOM Levels de ATAS, pero filtrados por tiempo y diciendo cómo terminó cada nivel.

**Cambios:**
1. **Botón "Niveles"** en la pestaña "Mapa", con "≥ 15 min" a "≥ 4 h". Una línea por nivel encima del mapa, verde si es compra y roja si es venta, punteada hasta que se sabe que es sostenido. Al final: ● consumido (el precio llegó), × retirado (se fue antes) o | sin dato. Los que siguen llevan su USD, cuánto llevan y sus toques.
2. **Servidor:** `/api/book/levels/{símbolo}` (`book_levels.py`), del libro de minutos. Grande = percentil 95 de su lado a ±2% y al menos 3 veces la mediana; sigue mientras tenga la mitad de lo que tenía al empezar. Solo usa lo ya ocurrido.
3. **App 1:** `SustainedLevelsIndicator.js` y `sustainedLevels.js`, dibujados de fondo. App 1 no lo ofrece.
4. **Pruebas:** `book_levels_checks.py` (12) y `sustainedlevels.test.mjs` de App 1 (4). Las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- El mapa suma compra y venta en cada precio. El 14/11, BTC tuvo compras en 65,500 desde las 07:52; a las 10:19 se fueron y aparecieron ventas en ese precio, y la franja del mapa siguió. "Niveles" separa los dos lados.
- La mayoría de los retirados están lejos del precio: no es carnada. Los umbrales no están validados contra el azar.
- Probado en la copia aislada con el libro real de BTC y ETH; con Oscuro las líneas se distinguen poco sobre un mapa cargado. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Niveles de liquidez sostenida (14/11)"

---

### Altagracia Trading Suite + App 1 - 14 Noviembre 2026: Franjas de Imbalances con Zoom, Filtros Relativos, Perfil de Delta y Cierres que Bybit no Da

**Pedido:**
- con zoom, no se veían las franjas de los imbalances en los footprints;
- el volumen mínimo del lado dominante, en % respecto a las velas anteriores en lugar de monedas;
- un perfil de delta junto al de volumen, o cualquiera de los dos;
- luego llevarlo a App 1.

**Cambios** (indicador Order Flow y modal de App 1, que la suite importa: valen en las dos):
1. **Franjas con zoom:** cada stacked deja una franja desde su vela hacia la derecha ("Largo" del modal, 3 velas), con borde arriba y abajo. Con Nítido, un imbalance suelto lleva una barra de 2 px en su celda.
2. **Filtros relativos** (tras la primera prueba, en lugar del % por nivel; los calcula `footprint_store.py`):
   - volumen de la vela en % del promedio de las N velas anteriores (1 a 100, 20 de fábrica), solo con velas anteriores;
   - volumen de la celda del imbalance en % de su vela; un stacked se mide por la suma de sus celdas.
3. **Perfil de delta:** "Perfil junto al footprint": Volumen, Delta, o Volumen y al lado el delta.
   Después, el **área de valor de cada vela** (70% de fábrica) en el perfil de volumen del footprint, en el color "Área de valor" del estilo.
4. **Pruebas:** `orderflow.test.mjs` (36) y `test_footprint_rules.py` (con `test_footprint_live.py`, 35). Las de la suite siguen pasando.
5. **Bot, trade que no llegaba al journal:** el TP de un short de BTC (abierto desde el 12/11) se ejecutó el 14/11 a las 10:25 en la cuenta Demo, pero Bybit nunca lo dio en `closed-pnl`, de donde el journal toma los cierres: quedó abierto. Ahora, si la posición lleva 3 minutos sin existir y `closed-pnl` no la cerró, el bot arma el cierre con las ejecuciones de la orden que cerró (`/v5/execution/list`): salida y comisión de cierre reales, apertura estimada. Queda marcado "≈" en la suite; si después llega la fila de `closed-pnl` de esa orden, la reemplaza. Los cierres se piden con 7 días cada minuto (antes 1). Pruebas: `journal_checks.py` del bot (37).

**IMPORTANTE:**
- Reiniciar el backend de App 1 (9000) y recargar su página. La suite se reinicia sola al abrirla.
- El mínimo en monedas guardado antes se ignora: empieza sin filtro.
- **Bot:** hay que cerrar el que corre (desde el 13/11 a las 14:42; un segundo arranque falla con "10048": el puerto 5000 ya está ocupado por él) y volver a abrirlo. Unos 4 minutos después de arrancar, el short de BTC queda cerrado con P&L aproximado.
- Probado en la copia aislada de la suite con el almacén real de BTC; App 1 usa el mismo dibujo y se probó su modo de 10 niveles en el almacén, no en su pantalla. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Footprints: franjas con zoom, mínimo relativo y perfil de delta (14/11)" y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ORDER FLOW SOBRE LAS VELAS", "Parámetros"

---

### Altagracia Trading Suite - 14 Noviembre 2026: Price Ladder en la Pestaña del Mapa

**Pedido:** hacer el ladder en la misma pestaña del mapa, y revisar cómo va el mapa.

**Cambios:**
1. **Ladder** a la derecha del mapa (`LadderPanel.jsx`, `ladderLogic.js`), con el botón "Ladder" para mostrarlo u ocultarlo. Por precio:
   - lo agregado o retirado en los últimos 5 s, en compra y en venta;
   - la compra y la venta en espera, con los muros en negrita;
   - lo negociado en la ventana, de 1 a 30 minutos;
   - tus posiciones y órdenes;
   - step automático o de 1 a 1000 ticks, y "Centrar". La rueda lo mueve.
2. **Servidor:** `/api/book/ladder/{símbolo}` (`ladder.py`) lee el libro que el grabador ya tiene en memoria y los trades que ya recibe: no abre otra conexión a Bybit. Cada pedido tarda 5 a 7 ms.
3. **Huecos del mapa:** en "Solo la sostenida", una vela queda en blanco si falta un minuto de su ventana. En BTC son del 13/11 15:15 a 15:42 y el 13/11 22:12, un minuto incompleto en la nube mientras la suite estaba cerrada.
4. **Step en precio y por moneda:** cada opción dice el precio y los ticks ("2.5 · 250 ticks"), y cada moneda recuerda el suyo. Antes 10 ticks eran 0.1 USD en ETH y 1 USD en BTC.
5. **Pruebas:** `ladder_checks.py` (16) y `ladder.test.mjs` (8). Las demás de la suite siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- Solo para mirar: falta el clic que pone el precio en la Limit del panel y la cola estimada de tu Limit.
- Probado en la copia aislada con el libro real de BTC, en BTC 5m y en ETH 1m con Oscuro; las marcas de tus posiciones, solo en las pruebas. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Price ladder en la pestaña "Mapa" (14/11)"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Mapa de Liquidez en una Pestaña Aparte

**Pedido:** construir el mapa de liquidez como una opción del gráfico principal que abra una pestaña aparte. Así se mantiene la visualización original y sus datos sin mezclarlos con el mapa.

**Cambios:**
1. **Botón "Mapa"** en el encabezado del gráfico principal: abre el mapa en otra pestaña (en Electron, otra ventana), con la moneda y el marco a la vista. Usa la pestaña que ya lo muestra, o la primera libre de la 2 a la 5: cada pestaña anota cada 4 s que está abierta. El menú "Pestañas" suma "Mapa". El gráfico principal no cambia.
2. **Pestaña "Mapa"** (`LiquidityMapView.jsx`):
   - un gráfico solo con el mapa, detrás de las velas;
   - tus dibujos se ven sin editarse, y las posiciones del bot sin acciones;
   - "Solo la sostenida" (de 5 minutos a 4 horas) o "Toda la liquidez";
   - "Seguir al gráfico principal".
3. **Servidor:** `/api/book/heatmap/{símbolo}` (`book_heatmap.py`), por vela y precio, del libro grabado en el PC y bajado de la nube. Cada celda va en un byte.
4. **App 1:**
   - `MiniChart` suma un fondo para los indicadores (`renderBackground`), dibujado antes de las velas;
   - el indicador "Mapa de liquidez" (`LiquidityMapIndicator.js`, `liquidityMap.js`). App 1 no lo ofrece: no tiene libro de sus fechas. Sin él, nada cambia.
5. **Pruebas:** `book_heatmap_checks.py` de la suite (17) y `liquiditymap.test.mjs` de App 1 (10). Las demás siguen pasando.
6. **Tras la primera prueba del usuario:**
   - el mapa vuelve a pedir cada minuto las velas recientes incompletas, y lo que llega de la nube aparece sin recargar;
   - la grabación de trades reintenta si la suite abre sin red. Ese día no grabó ni bajó la nube, y faltaron footprints de más de una hora (`local_tape.py`; prueba `local_tape_checks.py`, 3);
   - un pedido del libro a la nube se da por perdido tras 2 minutos sin datos.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva.
- El mapa existe desde el 13/11 a las 14:43. Lo que no se grabó, como las 15:15 a 15:42, queda vacío.
- **Probado en la copia aislada con el libro real:**
  - BTC y ETH, en 15m y 1m, en los dos modos y con Nítido y Oscuro;
  - la pestaña siguió al gráfico principal;
  - ETH 1m de 2 horas pesó 36 KB y tardó 14 ms.

  El panel de pruebas abrió el mapa en la misma pestaña porque no abre ventanas. No se probó en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Mapa de liquidez" y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REPRODUCCIÓN LIGERA", "Fondo de los indicadores"

---

### Altagracia Trading Suite + TradingBot + App 1 - 13 Noviembre 2026: Prueba en Demo, Apalancamiento, Nube contra el Oficial y Excel del Dashboard

**Pedido:** para cerrar la etapa, cuatro cosas:
- probar a fondo en Demo cerrar, mover el SL y el TP y cancelar órdenes;
- cambiar el apalancamiento desde la suite (el bot no tenía cómo);
- comparar un día completo de la nube con el archivo oficial de Bybit;
- "Exportar a Excel" en el dashboard del journal.

**Cambios:**
1. **Prueba en Demo**, con la suite, el bot y la cuenta Demo del usuario, en XRPUSDT con 20 XRP:
   - abrir, mover el SL y el TP, quitar y poner el TP, cerrar a mercado y cancelar una Limit llegaron a Bybit, cada uno con su confirmación;
   - se rechazaron, sin tocar la posición, quitar el SL, un SL del lado equivocado y cerrar sin la palabra;
   - el short de BTC del usuario no se tocó, y el trade quedó en el journal con una nota de prueba.
2. **Apalancamiento:**
   - **bot:** ruta `POST /api/config/leverage`. Lo fija en Bybit bajo el candado de la moneda y lo guarda solo si Bybit lo acepta;
   - **suite:** "Aplicar" en la celda de cada moneda, con la palabra `CAMBIAR_APALANCAMIENTO`.
3. **Nube contra el oficial:** `PanelOrderFlow/comparar_nube.py` compara trade por trade, minuto a minuto y celda por celda. Solo lee OrderFlowData y baja el oficial aparte. Resultado del 13/11, el primer día entero de la nube, en BTC, ETH, SOL y XRP:
   - fuera de los minutos que tocan un hueco, la nube fue idéntica al oficial y nunca tuvo un trade de más. Del 99.989% al 99.993% de los trades tuvo pareja exacta, y todos los minutos enteros y todas las celdas del footprint fueron iguales;
   - lo perdido pasa hasta 9 s el hueco anotado. Por eso la unión nube + PC dejó 2 o 3 minutos "enteros" por moneda con menos volumen, donde la nube volvía de un reinicio. El peor, SOL a las 17:51 UTC, tiene 40% menos;
   - arreglo posible, no hecho: ensanchar los huecos 10 s al unir. El usuario prefirió dejarlo así y volver a comparar en unos días, ya sin los reinicios del collector.
4. **Excel del dashboard:**
   - el botón de App 1 con las hojas del journal: trades, resumen, por origen y por moneda, más las imágenes de los gráficos;
   - exporta los trades seleccionados con los filtros puestos.

   App 1 suma `addSheets`, `fileName` e `imageBackground`, que App 1 no pasa. Además, el botón termina los gráficos de Chart.js antes de copiarlos: exportando durante su animación, la imagen salía en blanco o con la curva anterior. Esto vale también en App 1.
5. **Pruebas:**
   - `leverage_checks.py` del bot (13);
   - en la suite, `bot_checks.py` (59) y `journalExcel.test.mjs` (12).

   Las demás de la suite y del bot siguen pasando.

**IMPORTANTE:**
- **Reiniciar:** el bot (5000), para la ruta del apalancamiento. La suite se reinicia sola al abrirla. Los paquetes del Excel (`exceljs` y `html2canvas`) ya quedaron instalados en la copia principal.
- **Apalancamiento:** probado en la copia aislada con un bot falso, no en Demo.
- **Excel en Electron:** la descarga llegó a Electron con su nombre y su tamaño (probado en una ventana aparte). El diálogo para guardar no se vio.
- **Demo:** la página de prueba se abrió con `?tab=5` en lugar de `?pestana=5`, quedó como pestaña 1 y tomó una segunda imagen de cierre del trade de XRP.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` secciones "Posiciones en el gráfico", "Configuración del bot", "Nube contra el archivo oficial" y "Journal"; `10.TradingBotDesktop/CLAUDE.md` sección "Apalancamiento desde la suite y prueba en Demo"; `PanelOrderFlow/LEEME.md` sección "Nube contra el archivo oficial"; `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "DASHBOARD DE TRADING, COMPARTIDO CON LA SUITE"

---

### Altagracia Trading Suite - 13 Noviembre 2026: Medición del Libro con Antigüedad, Velocidad y Patrones

**Pedido:** saber si en sus zonas hay órdenes que se sostienen hasta que el precio vuelve, o una "carnada". El usuario pidió sumar a la medición la antigüedad de la liquidez, la velocidad de llegada y el patrón de cada visita.

**Cambios** (`server/book_study.py`):
1. **Antigüedad:** minutos seguidos, hasta 4 horas, en que la zona tuvo al menos la mitad de lo que tenía en el minuto antes de acercarse el precio, y qué parte estuvo toda la hora anterior. Usa el promedio de cada minuto. La suma de los mínimos de cada precio salía en la mediana al 44% del promedio aunque nada se retirara, porque cada precio baja en un segundo distinto.
2. **Velocidad de llegada:** segundos en recorrer el último 1/4 de ATR hasta la zona.
3. **Patrón de cada visita**, con la misma regla para tus zonas y el azar: barrido, absorción, defensa, retiro y rebote, retiro y cruce (lo esperable de un muro falso) y consumida.
4. **Pruebas:** `book_checks.py` suma 9 (69).

**IMPORTANTE:**
- **Primera lectura**, con unas 5 horas de libro en 8 monedas, que no permite concluir nada:
  - tus zonas aguantaron 8 puntos más que el azar, con un margen de −5.8 a +21.8;
  - la liquidez es joven: tiene 7 a 8.5 minutos de antigüedad mediana, y solo un 9-11% estuvo toda la hora anterior;
  - en el 20% más cargado de tus zonas, 9 de cada 10 visitas fueron defensa, contra el 59% en el azar.
- Se probó también una vista previa del mapa de liquidez con el BTC grabado, fuera del repositorio: toda la liquidez contra la que se sostuvo 30 minutos.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Libro completo", "Antigüedad, velocidad y patrones"

---

### Altagracia Trading Suite - 13 Noviembre 2026: Borrar Imágenes del Análisis y Volver al Journal

**Pedido:** tras probar el análisis post-trade: poder borrar una imagen desde la suite, y un botón en la barra del gráfico para volver al journal.

**Cambios:**
1. **"Volver al journal"** al final de la barra del trade, con o sin análisis. Quita el trade del gráfico y abre el journal en ese trade, con su detalle a la vista.
2. **"Borrar"** bajo cada imagen de análisis del trade, con confirmación. Solo las de análisis; los dibujos del análisis no se tocan. El archivo de contextos solo se agrega: una línea la quita del journal y el PNG se borra.
3. **Conclusión sin guardar:** "Terminar análisis", "Quitar" y "Volver al journal" preguntan antes de perderla (solo se guarda con la imagen).
4. **Barra centrada sobre el gráfico:** en una ventana angosta su comienzo quedaba bajo la barra de dibujo.
5. **Pruebas:** `journal_checks.py` (89). Las demás de la suite siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- Un borrado no se puede deshacer.
- Probado en la copia aislada con un bot falso y la ventana a 1024 px; no en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", "Análisis post-trade"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Análisis Post-Trade desde el Journal

**Pedido:** desde "Ver en el gráfico" de un trade del journal, poder dibujar sobre el gráfico (por ejemplo conclusiones) y guardar una imagen en el journal: un análisis post-trade.

**Cambios:**
1. **"Análisis post-trade"** en la barra de "Ver en el gráfico". Mientras dura:
   - lo dibujado va a una capa del trade, no a los dibujos de la moneda;
   - los cinco marcos la muestran en lugar de los de la moneda;
   - no pasa al panel de trading, al Swing ni a las otras pestañas;
   - al volver a abrir el análisis del trade, sus dibujos siguen ahí y se pueden editar.
2. **Lo elegido:** el gráfico muestra los niveles de la decisión de ese trade, numerados, en lugar de la lista del panel.
3. **"Guardar imagen en el journal":** la imagen del marco a la vista, tal como se ve, con una conclusión opcional. El journal la muestra entre las imágenes del trade como "Análisis post-trade", con su conclusión. Se pueden guardar varias.
4. **Termina** con "Terminar análisis", "Quitar", otra moneda u otro trade: vuelven los dibujos de la moneda.
5. **App 1:** `MiniChart` suma dos props opcionales que App 1 no pasa: `drawingsSource`, otra capa de dibujos, y `chosenItems`, lo elegido a la vista. Sus imágenes ya no salen con la selección ni el resaltado de un dibujo.
6. **Pruebas:** `journal_checks.py` de la suite (79). Las demás de la suite y de App 1 siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- Una imagen guardada se borra desde el journal (agregado después, ver la entrada de arriba).
- Probado en la copia aislada con un bot falso y un trade de BTC con su decisión:
  - una línea de BTC dibujada antes desapareció en el análisis y volvió al terminarlo;
  - la línea y la caja de texto del análisis quedaron solo en el trade, también en 1H, y volvieron al abrirlo otra vez;
  - la imagen llevó la caja del trade, el ① de su VAL y lo dibujado, sin la línea de BTC, y salió en el journal con su conclusión.

  No se probó con trades reales ni en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", "Análisis post-trade"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Pendientes del Journal (Regla del Laboratorio, Delta y OI Recientes, Lo Elegido en la Apertura)

**Pedido:** los tres pendientes del journal:
- la lectura de la regla del laboratorio, como en el Observador de App 1;
- el delta y el interés abierto de los días recientes en las medidas, que salían "—";
- lo elegido para el trade en la imagen de apertura, como App 1.

**Cambios:**
1. **Regla del laboratorio:** al abrir un trade cerrado, el detalle muestra lo que leía la regla en el minuto de la decisión: contexto de 4 horas y de 1 hora, movimiento con volumen, zona cerca de la entrada, OI y volumen. Usa `observer.read_at` de App 1 sin copiarlo (`journal_reading.py`), con lo ocurrido antes de decidir. Con el trade abierto no se ve, como en App 1.
2. **Lectura parcial:** la regla mira 45 días hacia atrás. Una moneda con menos días de trades grabados sale con aviso y no entra en el informe. Hoy son completas BTC, ETH, SOL y ARB; las demás tienen trades desde el 12/11.
3. **Informe:** suma "Lo que leía la regla", con las tablas del informe del Observador:
   - acierto y R con y sin cada condición;
   - cuánto se sigue cada parte de la regla;
   - entradas cerca de una zona contra el azar;
   - mejores trades contra peores.
4. **Delta y OI recientes** (medidas versión 2; las guardadas se recalculan):
   - **OI:** el de App 1 más lo que le falta, de Bybit;
   - **delta:** los días de la nube y el PC donde falta el oficial, sin las velas con un hueco de 10 s o más.
5. **Imagen de apertura:** dibuja, con sus números, los niveles de la decisión de ese trade (`openDecision.js`). La busca en el journal hasta 4 veces, porque la decisión se guarda cuando el bot responde. Un trade de una alerta no lleva nada elegido.
6. **App 1:** `read_at` y `compute` aceptan `live` y la serie de OI. App 1 no los pasa, así que no cambia.
7. **Pruebas:**
   - suite: `journal_checks.py` (63) y `openDecision.test.mjs` (5);
   - App 1: `test_observer.py` y `test_measures.py` suman 5 (163 con patrones y footprints en vivo);
   - las demás siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- El informe calcula hasta 8 medidas y 8 lecturas por pedido. Tras esta actualización conviene pedirlo varias veces: las medidas se recalculan.
- Las reconexiones del WebSocket (5.8 s) no dejan sin delta su vela. Comparado con Bybit, el volumen quedó entre 0.1% y 0.6% bajo, y una vez, en XRP, 6.4%.
- Probado en la copia aislada con el almacén real (solo lectura), un bot falso y el OI real de Bybit:
  - la lectura de un long de BTC fue igual a una llamada directa a App 1;
  - el OI y el delta de las medidas coincidieron con un cálculo aparte;
  - las imágenes de apertura de BTC, ETH, SOL, ADA y DOGE salieron con sus niveles numerados, y la de XRP, sin decisión, sin ninguno.

  No se probó con trades reales ni en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal" y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "OBSERVADOR" y "REGISTRO AUTOMÁTICO"

---

### Altagracia Trading Suite + Collector de Northflank - 13 Noviembre 2026: Libro Completo También en la Nube y Collector sin Quedarse sin Memoria

**Pedido:** la grabación del libro corre solo con la suite abierta. El usuario no puede tenerla abierta todas las semanas que necesita la medición, y pidió llevarla a Northflank.

**Cambios:**
1. **Collector** (`5.Order_flow/cloud_collector`): graba todo el día el libro completo de sus monedas con el grabador de la suite (copias exactas de `book_recorder.py` y `book_store.py`).
   - Guarda 7 días (`BOOK_KEEP_DAYS`), unos 1.4 GB del volumen de 6 GB.
   - Si el volumen queda con menos de 150 MB libres, borra los días más viejos del libro, nunca los trades ni los footprints.
   - Rutas `/api/book/days` y `/api/book/{símbolo}/{día}/{tipo}`; `/health` dice el espacio libre.
2. **Suite** (`book_cloud.py`): cada 10 minutos baja de la nube solo los minutos que el PC no tiene completos, a `OrderFlowData/live/book_cloud`. El journal y la medición de semanas leen las dos carpetas sin repetir minutos.
3. **Monedas cerradas:** una moneda que Bybit no da como "Trading" (TONUSDT) no se graba ni se reintenta.
4. **Memoria del collector:** Northflank lo había reiniciado 4 veces en un día por falta de memoria ("OOMKilled", 512 MB), y cada reinicio deja un hueco en los trades.
   - **Causa:** cada 5 minutos reescribía el día de trades de cada moneda con varias copias en memoria. BTC, con 2.7 millones de trades por la tarde, ocupaba 260 MB.
   - **Ahora:** `append_tape` suma los nuevos al final sin decodificar el día y ocupa 41 MB. El archivo queda byte a byte igual, y el Dockerfile suma `MALLOC_ARENA_MAX=2`.
5. **Pruebas:**
   - de la suite: `book_cloud_checks.py` (16) y `book_checks.py` (60);
   - del collector: `tape_append_checks.py` (13), byte a byte contra la unión de antes y con el día real de BTC.

   Las demás siguen igual. Las 4 que fallan en `tape_checks.py` ya fallaban antes: usan el 12/11 como día en curso.

**IMPORTANTE:**
- **Desplegado el 13/11** en Northflank (build `composed-eggnog-3952`), con la sesión del usuario en el navegador integrado. En los primeros 10 minutos:
  - 0 reinicios; 167 MB de memoria y 14% de la CPU del plan, menos que antes sin el libro (226 MB y 22%);
  - las 20 monedas del libro listas;
  - los trades guardados con el método nuevo se leen bien y empiezan igual que la copia del PC;
  - las descargas pasaron de 15-40 KB/s a unos 620 KB/s.
- La suite baja la nube desde que se abre con este código. En la del usuario, al abrirla tras 3.5 horas cerrada, bajó 3,540 minutos en 82 s. El libro quedó seguido, de la nube hasta las 18:39 y del PC desde las 18:40. Entre las 15:15 y las 15:42 del 13/11 no se grabó en ningún lado.
- La nube guarda 7 días: con el PC apagado más tiempo, lo más viejo se pierde. Con lo medido, bajar un día completo de las 20 monedas tarda unos 6 minutos.
- Un cambio al grabador se hace en la suite y se copia al collector, y de ahí a la rama `deploy` de `footprint-collector`.

**Ver:** `5.Order_flow/cloud_collector/DEPLOY_NORTHFLANK.md` sección "Libro completo de Bybit" y `12.AltagraciaTradingSuite/CLAUDE.md` sección "Libro completo", "Nube"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Libro Completo Grabado y Limit que se Llenan al Cruzar

**Pedido:** tras los informes del price ladder (`reports/` del worktree `price-ladder-orderflow`):
- corregir el llenado de las limit en App 1, y en la suite si pasaba lo mismo;
- empezar a grabar el libro completo;
- preparar la medición con semanas de datos, tus zonas contra zonas al azar;
- llevar medidas del libro al journal.

**Cambios:**
1. **App 1, llenado de las limit:** una limit se llena solo si el precio pasa más allá de su precio; antes bastaba con tocarlo, y los resultados con limit salían inflados. El stop de entrada, el SL y el TP siguen al tocar. Cada limit guarda su regla (`fillRule`) y el Observador la recibe; `localStorage.setItem('limit_fill_rule', 'touch')` vuelve a la anterior.
2. **Suite:** no simula llenados (sus limit las llena Bybit), así que ahí no había nada que corregir.
3. **Suite, grabación del libro** (`book_recorder.py`, `book_store.py`):
   - el libro completo de Bybit (`orderbook.full` y la foto REST) de las monedas de la suite;
   - cada segundo, cubos finos hasta ±0.8%; cada minuto, profundidad ponderada por tiempo y mínima hasta ±5%;
   - en `OrderFlowData/live/book`, con la hora de Bybit;
   - un proceso por carpeta, y `SUITE_BOOK=0` lo apaga;
   - rutas `/api/book/status` y `/api/book/depth/{símbolo}`.
4. **Journal:** nueve medidas del libro por trade, en el grupo "Libro" del detalle y en el informe de ganadoras contra perdedoras. Son la liquidez cerca del precio y en tu entrada, su persistencia, el retiro entre tu entrada y tu stop, y al llenarse, lo retirado y lo negociado en tu entrada.
5. **Medición de semanas** (`book_study.py`):
   - tus zonas: perfil del día anterior, FVG de 15m y 1h, y los niveles del journal;
   - contra zonas al azar, con un aguante de 1/2 ATR de 15m;
   - en cada visita, lo que había al acercarse y al llegar, y lo negociado.
6. **Pruebas:** `book_checks.py` de la suite (57); en App 1, `replay.test.mjs` (20), `journal.test.mjs` (45), `observer.test.mjs` (43) y `test_observer.py`. Las demás de la suite y de App 1 siguen pasando.

**IMPORTANTE:**
- **Arranque:** la grabación empieza al reiniciarse la suite con este código. Ocupa unos 200 MB por día con 20 monedas, unos 6 GB por mes.
- **Probado en vivo** 12 minutos, en una carpeta temporal, con las 20 monedas de fábrica:
  - ningún hueco;
  - el libro de BTC y el de ETH, idénticos a una foto nueva de Bybit (16,413 y 7,943 niveles);
  - 4% de un núcleo.
- **Semanas:** la medición necesita semanas de libro; antes no distingue nada del azar.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Libro completo" y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ÓRDENES"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Dashboard del Journal con el Estilo Elegido

**Pedido:** llevar al journal de la suite lo que tiene App 1 como dashboard (gráficos de trades, P&L, etc.), con los widgets en el estilo elegido por el usuario.

**Cambios:**
1. **Bot > Journal > "Dashboard"**, junto a "Trades". Son los widgets del dashboard de App 1, importados sin copiarlos, con los trades reales del bot:
   - **Equity Curve:** P&L neto acumulado o R acumulado. Es dinero real, sin saldo inicial: no hay %;
   - **Profit/Loss por Trade:** en dólares, en % a favor o en R;
   - **Win Rate** y **Profit Factor**;
   - **Riesgo y Recompensa:** mayor caída y mejor racha, en dólares y en R;
   - **Trades Detallados:** con moneda, origen y R, y selección que cambia los gráficos.

   Suma filtros por moneda, origen y cuenta. Los días y "Pedir cierres a Bybit" valen para las dos vistas.
2. **Estilo:** gráficos, medidores, tarjetas y tabla toman los colores y la letra del estilo elegido (Nítido, Oscuro, Personalizado o Muhammad), y cambian al instante al elegir otro. Con el Clásico se ve como el de App 1.
3. **App 1:** sus widgets suman opciones que App 1 no pasa (`themed`, modo R, pie, columnas y formatos), así que su dashboard no cambia. Lo nuevo:
   - `dashboardPalette.js`, con los colores de los widgets;
   - `readableOn()` en `uiTheme.js`, para un color legible como texto sobre un fondo.
4. **Paquetes:** la página de la suite suma `chart.js`, `react-chartjs-2` y `react-gauge-chart`, y además `prop-types` y `lodash`, que `react-gauge-chart` usa sin declararlos. La app de escritorio instala los paquetes cuando cambia `web/package.json`.
5. **Pruebas:** `12.AltagraciaTradingSuite/web/tests/journalStats.test.mjs` (9). Las de App 1 siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla y arma la página nueva. Los paquetes ya quedaron instalados en la copia principal.
- No trae "Exportar a Excel": el de App 1 depende de su simulación.
- "Reason" (TP, SL o Manual) se deduce de los precios: Bybit no dice qué orden cerró la posición.
- Probado en la copia aislada con 33 trades de prueba en el journal real del bot (bot falso). Los números coincidieron con un cálculo aparte:
  - P&L +40.99 y 21.24 R;
  - acierto 63.6% y Profit Factor 1.33;
  - mayor caída $5.66 y mejor racha $12.59.

  Se probaron los filtros, la selección, los modos y los estilos Nítido, Oscuro, Muhammad y Clásico, también cambiando en vivo. No se probó con trades reales ni en Electron.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", "Dashboard"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Pestañas con los Indicadores del Gráfico Principal y VWAP que no se Detenía

**Pedido:** al abrir una moneda desde la Watchlist, el gráfico salía con indicadores livianos y no con los del gráfico principal.

**Causa:** según el registro del servidor de esa sesión, el gráfico de la ventana principal sí cargaba todo: VWAP, Elementos OF, Order Flow y Liquidaciones. ETH se abrió en una pestaña de la 2 a la 5 con solo Order Flow y Liquidaciones. Cada pestaña tenía sus propios indicadores, y una nueva empezaba con los de fábrica.

**Cambios:**
1. **Pestañas 2 a 5:** usan los indicadores de la pestaña 1 y los siguen al instante, hasta que se cambie uno en ellas. Desde ahí tienen los suyos; "Usar los de la pestaña 1", en la lista, las vuelve a sincronizar. Lo guardado antes en una pestaña pasa a seguir a la 1.
2. **VWAP (App 1):** al cambiar de moneda, el VWAP de la anterior seguía pidiendo sus datos cada 30 s, en los cinco marcos, hasta cerrar la página. En la sesión del usuario, XRP se pidió 117 veces. Ahora `IndicatorManager.destroy()` lo detiene con `dispose()`, y un pedido que llega después ya no lo vuelve a arrancar. En reproducción no cambia nada.
3. **Pruebas:** `leaks.test.mjs` de App 1 suma una (43); detecta los dos fallos del VWAP.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- Una pestaña configurada a propósito con otros indicadores ahora sigue a la 1: cambiar uno en ella le devuelve los suyos.
- Probado en la copia aislada:
  - una pestaña 4 guardada con Order Flow y Liquidaciones abrió ETH desde su Watchlist con los de la 1 (VWAP, Elementos OF, Order Flow y Delta) en los cinco marcos;
  - CVD encendido en la 1 llegó a la 4; al encender FVG en la 4, esta conservó sus indicadores aunque la 1 cambiara, y "Usar los de la pestaña 1" la volvió a sincronizar;
  - tras pasar de BTC a ETH, ningún pedido del VWAP de BTC en 40 s.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Pedidos tras probar la Watchlist (13/11)", "Indicadores de las pestañas"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Watchlist que se Mueve, Pestañas y los Mismos Indicadores en Todos los Marcos

**Pedido:** tras probar la Watchlist, el usuario pidió seis cosas:
1. mover y acercar sus gráficos, con la compresión de velas de App 1;
2. agregar monedas sin salir de la Watchlist;
3. abrir otras pestañas con la Watchlist, el journal o el bot y, si se podía, hasta 5 monedas con su gráfico completo;
4. que una moneda abierta desde la Watchlist llegue con todos los indicadores, también los pesados;
5. los mismos indicadores en todos los marcos, y elegir si todas las monedas los comparten o cada una tiene los suyos;
6. ocultar el panel lateral de la Watchlist.

**Cambios:**
1. **Gráficos de la Watchlist:** se arrastran y se acercan o alejan con la rueda, como en App 1; →| vuelve a la última vela. Son solo para mirar:
   - los dibujos se ven y llegan al instante si cambian en el gráfico principal, pero no se mueven;
   - no hay divisores de altura ni menú de niveles.

   Un clic en el nombre abre la moneda en el gráfico principal. App 1 suma `viewOnly` a `MiniChart`; sin él, todo sigue igual.
2. **"+ Moneda"** en la barra de la Watchlist. La moneda aparece al instante en la Watchlist, en el gráfico y en las otras pestañas.
3. **Menú "Pestañas":** abre de la 2 a la 5 (en Electron, ventanas) con el gráfico, la Watchlist, el journal o el bot.
   - Cada una tiene su moneda, sus marcos y sus indicadores; los dibujos son los mismos.
   - Varias con el gráfico dan varias monedas con su gráfico completo a la vez.
   - Solo la 1 toma las imágenes del journal y da los avisos de Windows.
   - En Electron cada una es una ventana con su propio hilo. Abierta por la página, compartía el de la principal: 1.5 s ocupados en la 2 la detuvieron 1505 ms. Ahora la crea `desktop/main.cjs`.
   - "Nueva ventana" de la bandeja abre la primera libre: antes abría otra pestaña 1, que repetía las imágenes y los avisos.
4. **Indicadores:** un solo conjunto para los cinco marcos. La lista elige "Los mismos en todas las monedas" o "Propios de cada moneda"; una moneda sin los suyos usa los comunes. Lo guardado antes toma los del marco que estaba a la vista. Una moneda abierta desde la Watchlist llega con ese conjunto completo.
5. **Panel del Swing:** "Ocultar ›" en su encabezado, y el botón "Panel del Swing" lo vuelve a abrir.
6. **App 1:** `installOwnSettings` acepta otro prefijo: las pestañas 3 a 5 usan `suite_p<n>:`. `secondarystorage.test.mjs` suma una prueba (7).

**IMPORTANTE:**
- La suite se reinicia sola al abrirla. En App 1 nada cambia a la vista.
- Sobre un gráfico de la Watchlist la rueda acerca y aleja: la cuadrícula se desplaza con su barra o con la rueda sobre los nombres. Ctrl + rueda cambia la escala de precios.
- Probado en la copia aislada con velas reales de Bybit:
  - zoom y arrastre en las celdas, sin abrir el gráfico principal;
  - un dibujo hecho en el gráfico principal llegó a la celda, y arrastrar sobre él en la celda movió las velas sin tocarlo;
  - LTCUSDT agregada desde la Watchlist, el panel oculto y vuelto a abrir;
  - CVD encendido en 15m quedó en los cinco marcos, y con "Propios de cada moneda" ETH tuvo FVG mientras BTC seguía con los comunes;
  - las pestañas 2, 3 y 4 abiertas con la Watchlist, el gráfico y el journal, cada una con sus ajustes;
  - SOL abierta desde la Watchlist llegó en 15m con Delta de volumen y Order Flow.
- En Electron, con la app real cerrada, se probó una copia con perfil propio:
  - cinco monedas a la vez, cada una en su ventana con 8 indicadores, se dibujaron en vivo;
  - la principal se retrasó a lo sumo 22 ms;
  - la app entera ocupó 1.1 GB, unos 140-150 MB por cada ventana de gráfico.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Pedidos tras probar la Watchlist (13/11)"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: Vista Watchlist (paso 5, parte C)

**Pedido:** la parte C del paso 5: la vista Watchlist con todas las monedas. El usuario pidió no pausar los gráficos que no se ven y redibujarlos cada 30 s, y medir si eso pone lenta la app; solo en ese caso, un límite de 10 gráficos en vivo elegidos por él.

**Cambios:**
1. **Módulo Watchlist:** todas las monedas de la suite en una cuadrícula con el gráfico de App 1 en vivo:
   - marco y días comunes, de 1 a 5 columnas y orden al arrastrar;
   - precio y cambio de 24 h en cada celda;
   - un clic abre la moneda en el gráfico principal.
2. **Indicadores livianos, para todas a la vez:** Swing del servidor (por omisión), Delta de volumen, CVD, FVG, S&R v2, Perfil de volumen y Volumen de Respuesta. Los pesados quedan en el gráfico principal.
3. **Nada se pausa:** los gráficos a la vista se dibujan a lo sumo cada 0.5 s y los que no se ven cada 30 s, con las velas siempre al día. App 1 suma `liveRedrawMs` a `MiniChart` (`redrawPacer.js`); sin él dibuja como siempre.
4. **Panel del Swing del servidor:** encenderlo o apagarlo, su marco, las monedas que vigila y las últimas señales. No envía alertas.
5. **Bybit:** el servidor deja pasar a lo sumo 10 pedidos por segundo y reintenta con "Too many visits". Las monedas de la cuadrícula se arman de a una.
6. **Pruebas:** `swing_checks.py` de la suite (102) y `redrawPacer.test.mjs` de App 1 (5). Las demás siguen pasando. En `run_checks.py`, dos comprobaciones del interés abierto comparaban con la hora del inicio de las pruebas y fallaban a veces: ahora usan la hora de la comprobación.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- Medido en la copia aislada con 21 monedas:
  - un dibujo de la cuadrícula cuesta 0.4 ms, contra 2.1 ms del gráfico principal;
  - con el ritmo, la cuadrícula ocupa cerca del 1% de cada segundo;
  - la memoria pasó de 28 a 34 MB.

  El límite de 10 gráficos no hizo falta. La fluidez en vivo no se pudo ver, porque el navegador de pruebas corría en segundo plano, y en Electron no se probó.
- Probado en la copia aislada con velas reales de Bybit: las flechas de las 21 monedas iguales a las del servidor, el clic al gráfico principal, el orden, las columnas, los indicadores y el panel.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Watchlist"

---

### Altagracia Trading Suite + App 1 - 13 Noviembre 2026: El Gráfico Muestra el Swing del Servidor (paso 5, parte B)

**Pedido:** seguir con la parte B del paso 5: que el indicador del gráfico muestre lo mismo que detecta el servidor, y arreglar el rectángulo que no guardaba su nuevo tamaño.

**Cambios:**
1. **Señales del servidor:** el indicador Swing de cada marco dibuja las que calcula el servidor, solo con velas cerradas. En el marco que el servidor vigila (1m) son las mismas que anota en vivo; en los otros, solo para ver. Las pide al cerrar cada vela y al cambiar las reglas, los dibujos o los VP Fixed.
2. **Configuración:** el modal del Swing guarda las reglas en el servidor para la moneda. El tamaño de las flechas se guarda en la pestaña.
3. **Servidor:**
   - cada actualización pide a Bybit solo las últimas 200 velas;
   - una vela cuenta como cerrada 4 s después de su cierre;
   - los ajustes de una moneda se suman a los que tenía.
4. **App 1:** el indicador Swing acepta señales de afuera (`setExternalSignals`); en reproducción no cambia nada. Un rectángulo cambiado de tamaño ahora se guarda con su tamaño nuevo: antes volvía al anterior al recargar o pasar a otro marco.
5. **Pruebas:** `swing_checks.py` de la suite (97), y `swing.test.mjs` (6) y `rectangle.test.mjs` (4) de App 1. Las demás de la suite y de App 1 siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- La flecha nueva aparece de 5 a 10 s después del cierre de la vela.
- Probado en la copia aislada con velas reales de Bybit: en 1m y 15m el gráfico y el servidor dieron las mismas señales, también al cambiar las reglas, encender el filtro VWAP y dibujar un rectángulo.
- Con recargas seguidas, Bybit llegó a rechazar pedidos de velas por exceso; la primera carga del Swing usa la caché del gráfico para no sumar pedidos.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Swing del servidor"

---

### Altagracia Trading Suite + App 1 - 12 Noviembre 2026: Swing en el Servidor (paso 5, parte A)

**Pedido:** del plan del paso 5, el usuario autorizó que el servidor detecte el Swing. Sus alertas no se usarán por ahora: irán a una central de alertas de confluencia. También aprobó que el gráfico muestre lo que detecta el servidor (B) y la vista Watchlist sin pausar los gráficos que no se ven (C).

**Cambios:**
1. **Reglas:** `server/swing_rules.py` es la regla del indicador Swing de App 1, la que se ve en el gráfico. Las pruebas corren el indicador de App 1 en node: en 15 casos dan las mismas señales, con el z-score idéntico.
2. **Detección:** 4 s después del cierre de cada vela, `server/swing_watch.py` pide las últimas velas a Bybit y anota las señales confirmadas. La vela en curso no cuenta. Un corte o una pausa del PC se recuperan con su demora, y un solo proceso detecta por carpeta.
3. **Nada se envía:** ni al bot ni a otro lado. Lo detectado queda en `data/swing/signals`, un archivo por día.
4. **Configuración:** la primera vez se toma del Swing de la Watchlist (1m, 11 monedas). Se cambia con `/api/swing/config`, que valida cada campo.
5. **Rutas** `/api/swing/*`: estado, configuración, señales para el gráfico, registro y rectángulos de un VP Fixed.
6. **App 1:** una vela que es swing alto y bajo a la vez tomaba el mínimo como precio de su swing alto. Ahora toma el máximo, el de su flecha.
7. **Pruebas:** `swing_checks.py` de la suite (84). Las otras de la suite y las 27 de App 1 siguen pasando.

**IMPORTANTE:**
- La suite se reinicia sola al abrirla.
- Con la configuración de la Watchlist salen los mismos swings que en ella. La Watchlist da el cierre como precio y la suite el máximo o el mínimo.
- Probado en la copia aislada, en 1m con las 11 monedas de la Watchlist y velas reales de Bybit (solo lectura). En 7 minutos anotó 19 señales, las mismas que da la regla con esas velas, entre 4.0 y 5.7 s después del cierre que las confirma. Reiniciada, no repitió nada. Con las monedas pedidas a la vez, cada vuelta tarda 1 s y anota a unos 4.7 s del cierre. El filtro VWAP se probó con velas simuladas: en la configuración de la Watchlist está apagado.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Swing del servidor"

---

### Altagracia Trading Suite + App 1 - 12 Noviembre 2026: "Al TP" y "Al SL" en el Journal y Caja con el SL y TP Movidos

**Pedido:**
- dos columnas en el journal con el % que le falta a cada trade para llegar al TP y al SL;
- al probar con ARB, el usuario movió el TP y el SL, y la imagen de cierre dibujó la caja con los valores iniciales.

**Cambios:**
1. **Columnas "Al TP" y "Al SL":** para los trades abiertos, cuánto debe moverse el precio marca, en % del precio, para tocar el TP o el SL vigentes. Negativo si ya lo pasó; "sin TP" o "sin SL" si no lo tiene.
2. **Caja de cierre:** lleva el SL y el TP vigentes al cerrar. Lo mismo la imagen "10 velas después" y "Ver en el gráfico" de un trade cerrado. Los iniciales siguen en "SL inicial" y en el R.
3. **App 1, caja TP/SL:** en monedas de menos de 10, sus precios llevan los decimales que hacen falta. Antes un SL de ARB en 0.14702 decía "0.15". Desde 10 sigue con 2.
4. **Pruebas:** `orders.test.mjs` de App 1 (34).

**IMPORTANTE:** la suite se reinicia sola al abrirla, o con "Reiniciar" en la bandeja. En App 1 basta recargar la página. Probado en la copia aislada con un bot falso, con un ARB al que se le movieron el SL y el TP.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal"

---

### Altagracia Trading Suite - 12 Noviembre 2026: Imagen 10 Velas Después del Cierre

**Pedido:** agregar, como en App 1, una imagen 10 velas después del cierre, para ver lo que hizo el precio después de salir.

**Cambios:**
1. **La imagen:** la de cierre (trade desde su apertura, con su caja y lo elegido) en el mismo marco, pero termina 10 velas después del cierre. En 15m son 2.5 horas. `captureScreenshot` de App 1 acepta `showUntil`; App 1 no lo usa.
2. **Programada:** al cerrar queda guardada en la página, así que se toma aunque la suite se cierre o se reinicie en ese tiempo. Las vencidas se toman fuera de la pantalla al abrir y cada 30 s. Una tomada tarde termina igual a las 10 velas.
3. **Journal:** contexto `after`, unido al trade como la de cierre. Se ve como "10 velas después" con la hora en que termina.
4. **Pruebas:** `journal_checks.py` de la suite (43).

**IMPORTANTE:** la suite se reinicia sola al abrirla, o con "Reiniciar" en la bandeja. Se descarta si venció hace más de 3 días. Probado en la copia aislada con un bot falso.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", "10 velas después"

---

### Altagracia Trading Suite - 12 Noviembre 2026: Imagen de Cierre como en App 1

**Pedido:** que la imagen de cierre de un trade sea como la de App 1: el trade encuadrado desde su apertura, con su caja.

**Cambios:**
1. **Encuadre:** la imagen va desde la apertura del trade (del journal del bot) hasta la vela más reciente, con velas antes como contexto.
2. **Caja del trade:** entrada, SL y TP iniciales hasta el cierre, como la caja TP/SL de App 1. La escala la abarca completa.
3. **Lo elegido:** los niveles de su decisión, con sus números.
4. **Marco:** el que está a la vista si el trade cabe en 200 velas; si no, uno mayor, tomado fuera de la pantalla. Un trade de 3 días con la vista en 15m sale en 1h.
5. **App 1:** durante una imagen, la escala también abarca las cajas de `getTradeBoxes`. La principal de App 1 no pasa cajas, así que no cambia.

**IMPORTANTE:** la suite se reinicia sola al abrirla, o con "Reiniciar" en la bandeja. Sin el trade en el journal del bot, la imagen sale como antes. Probado en la copia aislada con un bot falso.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal", "Imagen de cierre como en App 1"

---

### App 1 + Altagracia Trading Suite - 12 Noviembre 2026: Números en App 1 e Imágenes de Monedas que no se Ven

**Pedido:**
- llevar a App 1 los números en lugar de las etiquetas de lo elegido;
- tomar las imágenes de apertura y cierre aunque la moneda no esté a la vista, sin invadir lo que se está mirando.

**Cambios:**
1. **App 1:** la principal y el 2.º gráfico muestran lo elegido con su número y su etiqueta al pasar el mouse. La lista del panel de trading lleva los mismos números. Las imágenes de las órdenes llevan solo las líneas: el visor del Observador les pone los números encima, los mismos.
2. **Suite:** cuando se abre o se cierra una posición de una moneda que no está a la vista, o con el gráfico oculto en el módulo del bot, se arma su gráfico fuera de la pantalla (`OffscreenCapture.jsx`) y se toma la imagen:
   - usa el marco a la vista, sus indicadores y las líneas de la posición;
   - tarda unos 10 s y toma una imagen a la vez;
   - no se abre ninguna ventana ni cambia la vista;
   - solo la pestaña 1 las toma, y un cambio de cuenta no cuenta.

**IMPORTANTE:** en App 1 basta recargar la página. La suite se reinicia sola al abrirla, o con "Reiniciar" en la bandeja. Lo de App 1 no se probó en su pantalla: usa el mismo dibujo probado en la suite, y sus pruebas pasan (`levels.test.mjs`, 54). Lo de la suite se probó en la copia aislada con un bot falso.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal" y `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REGISTRO AUTOMÁTICO"

---

### Altagracia Trading Suite + App 1 + TradingBot - 12 Noviembre 2026: Vela Repetida, "Solo Dato", Números y Lo Elegido que se Borraba

**Pedido:** al probar la suite con PAXGUSDT 15m, el usuario vio:
- la última vela dibujada dos veces;
- el VWAP sin opción de elegirse solo como dato, y pidió revisar los demás indicadores;
- las etiquetas de lo elegido muy encima del gráfico; pidió un número, como en las imágenes de App 1;
- lo elegido para la compra se borraba si se cambiaba algo en la orden, y no llegaba al análisis.

También pidió escribir todo en español.

**Cambios:**
1. **Vela repetida:** una recarga del histórico (cada 5 min) justo tras el cierre de una vela la dejaba entre las cerradas y además como vela en curso. `liveCandles.js` de App 1 (`mergeHistory`, `applyKline`, `withForming`) nunca repite una hora.
2. **"Solo dato":** todo nivel de cualquier indicador lo ofrece, en el menú y en las listas (`DATA_ONLY`). Queda como precio de referencia sin papel en el trade. Las marcas siguen con "Solo marca".
3. **Números:** en la suite cada elegido lleva un círculo pequeño con su número, sin tapar las últimas velas. La etiqueta sale al pasar el mouse. Los números son los mismos en:
   - la lista del panel;
   - la confirmación;
   - la imagen de la decisión;
   - el journal.

   App 1 siguió con etiquetas hasta la entrada siguiente, de la misma noche.
4. **Lo elegido no se pierde:**
   - sale de la lista solo si la orden queda en Bybit. Si el bot la rechaza, siguen lo elegido y la nota;
   - al cancelar una Limit sin llenar, lo elegido vuelve a la lista. App 1 hace lo mismo con una orden pendiente cancelada;
   - la decisión guarda la orden de Bybit y se une al trade que esa orden abrió, a cualquier hora.
5. **Bot:**
   - el journal guarda la orden que abrió cada trade, por su ejecución del WebSocket;
   - una Limit del panel llenada horas después y una orden a mercado ya no quedan "externa";
   - el historial y `/api/trade/manual` dan `order_id`.
6. **Pruebas:**
   - App 1: `liveCandles.test.mjs` (9) y `levels.test.mjs` (54); `test_patterns.py` suma una;
   - suite: `journal_checks.py` (39);
   - bot: `journal_checks.py` (29).

**IMPORTANTE:**
- Reiniciar el bot y la suite ("Reiniciar" en la bandeja). En App 1 basta recargar la página.
- Las órdenes del historial anteriores a este cambio no tienen número: sus trades se unen por hora, como antes.
- Una orden rechazada deja su imagen de decisión sin usar.
- Probado en la copia aislada con un bot falso y velas reales de Bybit. Nada se probó contra el bot real.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Correcciones tras la prueba del journal (12/11)", `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REGISTRO AUTOMÁTICO" y `10.TradingBotDesktop/CLAUDE.md` sección "Journal de trades reales"

---

### Altagracia Trading Suite - 12 Noviembre 2026: Journal con lo del Observador (paso 4, segunda parte)

**Pedido:** seguir con la parte del Observador del journal, con trades reales.

**Cambios** (con las piezas de App 1, sin copiarlas):
1. **Decisión:** al confirmar una orden en el panel se guardan:
   - la imagen del gráfico;
   - los niveles y marcas elegidos para el análisis, con su papel y nota;
   - la orden propuesta;
   - una nota opcional "Por qué entro".
2. **Apertura y cierre:** imágenes automáticas cuando se abre o se cierra una posición de la moneda a la vista.
3. **Medidas al decidir:** las 58 de App 1 (`measures.compute`) con velas de Bybit. También lo máximo a favor y en contra, en R.
4. **Informe:** qué distingue a las ganadoras de las perdedoras (`patterns.compare_groups`), con aviso de muestra pequeña.
5. **Ver en el gráfico:** la moneda del trade, la vista en su apertura y su caja con entrada, SL y TP.
6. **App 1:** `flow_columns()` salta los días del almacén fuera de las velas. El resultado es el mismo; antes una tabla corta leía los miles de días de BTC.
7. **Pruebas:** `server/tests/journal_checks.py` (28), y las de medidas y patrones de App 1 (96) siguen pasando.

**IMPORTANTE:**
- Reiniciar la suite ("Reiniciar" en la bandeja).
- De una moneda que no está a la vista no hay imagen de apertura ni cierre.
- Faltan la lectura de la regla del laboratorio, y el delta y el OI de los días recientes en las medidas.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal"

---

### Altagracia Trading Suite + TradingBot - 12 Noviembre 2026: Journal de Trades Reales (paso 4, primera parte)

**Pedido:** seguir con el journal del paso 4: el Observador de App 1 con trades reales.

**Cambios:**
1. **Bot** (`trading/trade_journal.py`, `journal/trades.jsonl` fuera de git):
   - **apertura:** la ve el WebSocket privado, con SL y TP iniciales y su origen (la orden del bot de esa moneda y lado en los 10 minutos anteriores: Swing, panel, etc.; "externa" si no la abrió el bot);
   - **cierres:** de Bybit (`closed-pnl`), con el resultado neto de comisiones: al arrancar los últimos 7 días, cada minuto, y al bajar o cerrarse una posición;
   - **R** sobre el riesgo del SL inicial;
   - **notas.**
2. **Suite**, Bot > "Journal":
   - resumen: acierto, P&L neto, R promedio y por origen;
   - trades abiertos con el P&L de Bybit y cerrados con salida, R y duración;
   - detalle con cierres parciales, cambios de SL/TP y notas.
3. **Pruebas:** `journal_checks.py` del bot (21) y `bot_checks.py` de la suite (56).

**IMPORTANTE:**
- Reiniciar el bot. Al arrancar trae los cierres de la última semana: los de antes quedan "sin apertura", y las posiciones ya abiertas, "anterior".
- Falta lo del Observador: medidas, imágenes de decisión, apertura y cierre, niveles elegidos, informe e ir al gráfico desde un trade.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Journal" y `10.TradingBotDesktop/CLAUDE.md` sección "Journal de trades reales"

---

### Altagracia Trading Suite + TradingBot - 12 Noviembre 2026: Posiciones en el Gráfico y Bot en Tiempo Real (paso 4)

**Pedido:** empezar el paso 4 de la integración (el journal con el bot endurecido). Se agregó al plan ver en el gráfico de cada moneda el estado y el P&L de las posiciones, como en TradingView, como parte del servicio del bot.

**Cambios:**
1. **Bot en tiempo real:** escucha la cuenta activa por el WebSocket privado de Bybit (posiciones, órdenes y ejecuciones), con una foto por REST al conectar, cada 60 s y cada 5 s si el WebSocket no conecta. `/api/positions` sale de ahí: antes pedía 21 posiciones a Bybit en cada consulta.
2. **Acciones nuevas del bot:**
   - cerrar una posición a mercado (también en pausa);
   - mover el SL o el TP: el SL nunca se quita y va al tick hacia el precio;
   - cancelar una orden de entrada pendiente.
   
   Cada una toma el candado de su moneda y valida contra el precio de Bybit.
3. **Posiciones sin stop:** aviso crítico al arrancar, al cambiar de cuenta, o si una posición sigue 20 s sin SL. Solo avisa, no toca nada.
4. **Guardado seguro:** los archivos de estado del bot se escriben con temporal y reemplazo.
5. **Gráfico** (`positionLines.js` de App 1, usado por la suite):
   - entrada con tamaño y P&L en vivo, SL y TP con lo que se perdería o ganaría, liquidación y órdenes pendientes;
   - × cierra o cancela; las etiquetas de SL y TP se arrastran para moverlos o ponerlos;
   - todo pide confirmación con el precio llevado al tick y el P&L ahí.
6. **Panel de trading:** la pestaña Posición tiene los mismos botones. La suite da avisos de Windows de alertas críticas, pausa y posiciones abiertas o cerradas.
7. **Tras la primera prueba del usuario (12/11):** su short de BTC tenía entrada, SL y TP lejos de las velas a la vista. Las etiquetas quedaban en el borde sin decir su precio y los botones del gráfico las tapaban. Ahora:
   - dicen su precio real ("@ 79261.4") y van bajo los botones;
   - ⇕ ajusta la escala para ver las líneas hasta el eje;
   - el % es el ROI como en Bybit.
   
   Los valores eran correctos: +23.18 USD contra +23.07 de Bybit, que usa el precio marca.
8. **Pruebas:**
   - `3.TradingBot_Python/backend/tests/positions_checks.py` (38), con un WebSocket falso local que comprueba la firma;
   - `bot_checks.py` de la suite (52);
   - `tests/positions.test.mjs` de App 1 (13).

**IMPORTANTE:**
- Reiniciar el bot (puerto 5000). La suite se reinicia sola al abrirla.
- Nada se probó contra Bybit real: conviene probar primero el WebSocket y las acciones con una cuenta Demo.
- Falta el journal del paso 4.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Posiciones en el gráfico" y `10.TradingBotDesktop/CLAUDE.md` sección "Cuenta en tiempo real y posiciones desde la suite"

---

### Altagracia Trading Suite + TradingBot - 12 Noviembre 2026: Varias Cuentas de Bybit

**Pedido:** agregar otras claves de Bybit, para trading real o de otras cuentas, y manejarlas todas desde la suite. El usuario eligió una cuenta activa a la vez.

**Cambios:**
1. **Bot** (`3.TradingBot_Python`):
   - cuentas con nombre en `config/accounts.json`, fuera de git;
   - rutas `/api/accounts` para listar, agregar, activar, renombrar, borrar y leer el saldo y las posiciones de cada cuenta;
   - la primera vez, la clave de `credentials.json` pasa a ser la "Cuenta principal".
   
   `credentials.json` sigue siendo la clave activa, así App 10 funciona igual.
2. **Cambio seguro:** con una orden ejecutándose, el cambio responde 409. Mientras cambia, ninguna orden empieza, así una orden nunca revisa en una cuenta y envía por otra. Vale también para las claves puestas desde App 10.
3. **Suite:** "Cuentas de Bybit" en Bot > "Configuración y riesgo":
   - patrimonio, disponible y posiciones de cada cuenta;
   - "Usar esta…", renombrar, borrar y agregar;
   - cada acción pide confirmación y una palabra en el servidor (`CAMBIAR_CUENTA`, `CAMBIAR_CLAVES`).
4. **Cuenta a la vista:** el panel de trading, su confirmación y el módulo del bot dicen la cuenta activa.
5. **Pruebas:** `3.TradingBot_Python/backend/tests/accounts_checks.py` (31) y `bot_checks.py` de la suite (42).

**IMPORTANTE:**
- Reiniciar el bot (puerto 5000) para que cargue las cuentas. La suite se reinicia sola al abrirla.
- La configuración por moneda, el riesgo diario, la pausa y los orígenes son del bot y valen para la cuenta activa.
- Las posiciones de la cuenta anterior quedan en Bybit con su SL y TP, pero el bot deja de vigilarlas.
- Probado con un bot falso y un Bybit simulado. Nada se probó contra Bybit real.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Cuentas de Bybit" y `10.TradingBotDesktop/CLAUDE.md` sección "Cuentas de Bybit"

---

### Altagracia Trading Suite (carpeta 12) - 12 Noviembre 2026: Correcciones tras la Primera Prueba

**Pedido:** al probar la suite, el usuario vio:
- sin footprints en 1m;
- un footprint de 15m más bajo que su vela;
- dibujos que no se borraban;
- Elementos OF vacíos;
- velas de otro tiempo al final del gráfico.

También pidió ver los íconos posibles para la app.

**Causas y cambios:**
1. **Footprints:** el armado de cada minuto esperaba la descarga de la nube, que se colgaba y pasaba de 600 s. Ahora la nube se baja aparte (`sync_nube.py --solo-nube`) y el armado de cada minuto nunca la espera.
2. **Nube:** el collector guardaba sus footprints releyendo el día entero dentro de su bucle y se trababa hasta 30 s, así que las descargas se quedaban a mitad. Ahora guarda en un hilo y por líneas, sin releer el día (rama `deploy` baad6bc, desplegado el 12/11 como build `abrupt-horn-9829`). Las descargas llegan completas, aunque lentas: BTC tarda de 48 a 93 s.
3. **Velas de otro marco:** `MiniChart` no reconocía "1m", "1h" ni "4h", y los cinco gráficos pedían velas de 15m por un WebSocket de un solo marco. Ahora hay un WebSocket por moneda y marco, y se descartan las velas ajenas.
4. **Dibujos:** los cinco gráficos respondían a Suprimir y los ocultos guardaban su lista vieja. Ahora solo responde el gráfico a la vista.
5. **Footprint parcial:** la grabación empezó a mitad de la vela y la nube no llegaba. Esas velas llevan "parcial".
6. **Elementos OF:** estaban vacíos por lo mismo, sin datos de esas horas. Los días oficiales del 05 al 11/11 de BTC ya se bajaron solos.
7. **Velas de Bybit:** el servidor reintenta tres veces en vez de dar error 500.
8. **App 1:** los botones 1D, 3D y 1W ahora muestran ese tiempo en 1m, 5m, 1h y 4h. Antes calculaban con velas de 15m.
9. **Después (12/11 en la tarde):**
   - **Footprints que llegan solos:** el servidor dice hasta qué minuto llega el almacén, y el gráfico vuelve a pedir lo que falta.
   - **Step parejo:** sale del rango típico de las velas, unos 10 niveles. En BTC 15m da 20, como la App 1 del usuario.
   - **Reabrir la app:** se reinicia sola si el código cambió. La X solo la ocultaba en la bandeja y seguía corriendo la versión vieja.
   - **Bandeja:** "Reiniciar" y "Registro del servidor".
   - **Nube en el PC:** `sync_nube.py` baja con httpx. Con `urllib`, el proxy de Northflank cortaba a mitad las descargas de BTC y ETH.

**IMPORTANTE:**
- Cerrar la suite desde la bandeja ("Salir") y abrirla de nuevo.
- Lo anterior a la apertura de la app llega de la nube en la siguiente bajada (cada 15 minutos).
- **Ícono:** el perfil de volumen azul y oro con fondo blanco (`desktop/make_icon.py`), elegido por el usuario.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md` sección "Correcciones tras la primera prueba del usuario"

---

### Altagracia Trading Suite (carpeta 12) - 12 Noviembre 2026: Segunda Ronda tras Probarla

**Pedido:** el usuario probó la suite y pidió ocho cosas:
1. Electron, para que no se congele ni pierda datos o alertas.
2. Los indicadores que faltaban, sobre todo Elementos OF.
3. Que se dibujen los footprints.
4. Las opciones del bot original.
5. El formato de la pestaña principal de App 1, con la herramienta de dibujo.
6. Agregar monedas.
7. Dos pestañas con sus propios indicadores y los mismos dibujos.
8. El panel de trading.

**Cambios:**
1. **Electron** (`desktop/`, `INICIAR_DESKTOP.bat`):
   - sin freno en segundo plano;
   - bandeja del sistema y una sola instancia;
   - lanza el servidor si no corre y lo relanza si se cae;
   - vuelve a armar la página si cambió el código.
2. **Footprints:** no se veían porque el 11000 no corría y el almacén oficial de BTC llegaba al 04/11.
   - La suite graba sola los trades de sus monedas con `local_tape.py`. Un candado deja grabar a un solo proceso, ella o el 11000.
   - Baja cada 6 horas los días oficiales que faltan, con las herramientas del panel.
3. **Indicadores:** los 18 de App 1, con rutas nuevas en el servidor (`market_routes.py`): Interés abierto, VWAP, S&R, patrones, Elementos OF y setups en vivo. `of_elements.py` de App 1 acepta `live`.
4. **Formato:** el de la pestaña principal: barra de dibujo, marcos en el encabezado, un gráfico por marco y el panel a la derecha. "+" agrega monedas.
5. **Dos pestañas:**
   - "2.ª pestaña" tiene sus propios marcos, indicadores y ajustes;
   - los dibujos son por moneda y pasan al instante a los otros marcos y a la otra pestaña.
6. **Panel de trading:**
   - toma la caja TP/SL;
   - tamaño fijo o por riesgo, y tipo Market o Limit automático;
   - siempre con stop y objetivo, y con confirmación;
   - va al bot por `/api/bot/trade` con `ENVIAR_ORDEN_REAL`.
7. **Bot:** "Configuración y riesgo" como App 10:
   - cada moneda con riesgo, SL, TP, dirección y precisión, y agregar monedas con apalancamiento;
   - riesgo diario y método de ejecución;
   - orígenes de alertas y claves de Bybit.
   
   Cada cambio pide confirmación y una palabra en el servidor.
8. **App 1, solo para el modo en vivo:** Interés abierto vuelve a pedir al abrir una vela nueva, y `MiniChart` avisa los dibujos guardados. La reproducción no cambia.
9. **`sync_nube.py`:** guardaba una descarga de la nube cortada a mitad, y el día ya no se podía unir. Ahora la rechaza, y si un archivo es ilegible une el día con lo del PC y lo vuelve a bajar.
10. **Pruebas:**
    - `server/tests/run_checks.py` (41) y `bot_checks.py` (33);
    - `test_of_elements_live.py` (10) en App 1;
    - `sync_checks.py`, que sube a 24.

**IMPORTANTE:**
- Se abre con `12.AltagraciaTradingSuite/INICIAR_DESKTOP.bat`. El bot debe correr para el panel y la configuración.
- Probado en una copia aislada que grabó de verdad, con un bot falso. Nada se probó contra el bot real, con claves reales ni con el 11000 grabando a la vez.
- El bot no tiene rutas para cerrar posiciones, mover el stop ni cambiar el apalancamiento después de agregar la moneda.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md`

---

### Altagracia Trading Suite (carpeta 12) - 12 Noviembre 2026: Cáscara, Bot y Gráfico en Vivo (pasos 1 y 3)

**Pedido:** crear la carpeta nueva y hacer los pasos 1 y 3 del plan local: la cáscara con los estilos de App 1, el bot como primer módulo y el gráfico de App 1 en vivo con el almacén de order flow.

**Cambios:**
1. **Servidor** (`12.AltagraciaTradingSuite/server`, 127.0.0.1:13000):
   - velas de Bybit, y footprints, perfil real y liquidaciones con los lectores de App 1 importados;
   - footprints con `live=True`: días oficiales y, donde faltan, nube + PC;
   - dibujos por moneda;
   - el bot leído y pausado por su API.

   Configuración en `config/suite.json` y variables `SUITE_*`. Rechaza Host u Origin ajenos
2. **Página** (`web`): el `MiniChart`, los indicadores, los modales y el modal "Estilo" son los de App 1, importados sin copiar. Un plugin de Vite cambia su `config.js` por el de la suite. Trae módulos Gráfico y Bot, y una barra de estado con el almacén, la grabación del 11000 y el bot
3. **Bot:** estado, pausa con confirmación (en la página y con `CAMBIAR_PAUSA` en el servidor), avisos críticos, posiciones, órdenes y alertas
4. **App 1:** en el modo en vivo de `MiniChart`, la escala sigue las velas a la vista. Antes las aplastaba con 30 días de historia. La reproducción de App 1 no cambia
5. **Pruebas:** `server/tests/run_checks.py` (16)

**IMPORTANTE:**
- Se abre con `12.AltagraciaTradingSuite/INICIAR.bat`. Para footprints recientes debe correr el backend 11000, reiniciado para que grabe; para el módulo del bot, el bot.
- Indicadores en vivo: Volume Delta, Volume Profile, CVD, Order Flow, FVG, VP Periodic, Volumen de Respuesta, Liquidaciones y S&R v2. Faltan Interés abierto, VWAP, Elementos OF y los patrones.
- Probado en una copia aislada con un bot falso. No se probó contra el bot real.

**Ver:** `12.AltagraciaTradingSuite/CLAUDE.md`

---

### Backend de Order Flow (11000) - 12 Noviembre 2026: Últimas Horas Grabadas en el PC (fase 4, integración)

**Pedido:** que las últimas horas tengan la misma finura de App 1, grabadas en el PC.

**Cambios:**
1. **Grabador local:** `5.Order_flow/backend/local_tape.py` usa el grabador de la nube (`cloud_collector/tape_recorder.py`, sin copiarlo) con las monedas del Swing. Escribe en `OrderFlowData/live/local/tape` y guarda cada 60 s. Los huecos empiezan con el último mensaje recibido y terminan con el primer trade tras reconectar
2. **Unión nube + PC:** `PanelOrderFlow/sync_nube.py` une cada día por tramos cubiertos: manda la nube y el PC llena lo demás. Lo que ninguna cubre queda como hueco. Arma `live/store` y `live/flow` aparte y los reemplaza
3. **Automático:** el backend corre la unión cada minuto en un proceso aparte, para no frenar el Swing: 1.5 s por moneda. Baja la nube cada 15 minutos. Estado en `/api/orderflow/local-tape`
4. **Pruebas:** `PanelOrderFlow/tests/sync_checks.py` (21) y las 94 del backend

**IMPORTANTE:**
- Reiniciar el backend (11000) para que empiece a grabar. `LOCAL_TAPE=0` lo apaga.
- Probado en vivo con el WebSocket real, sin el resto del backend y con un corte simulado: las 50 velas de 1 minuto completas y sin hueco de BTC, ETH y XRP coincidieron con Bybit, y el corte de 3 s quedó como hueco.
- El minuto en curso no está en el almacén: llega hasta el último minuto guardado.

**Ver:** `PanelOrderFlow/LEEME.md` sección "Días recientes: nube y PC"

---

### Collector de Northflank - 12 Noviembre 2026: Trades en el Formato del Almacén de App 1 (fase 4, integración)

**Pedido:** primer paso de la integración: que el order flow en vivo sea igual al de App 1. Un solo almacén (el de App 1, desde los archivos diarios de Bybit), el collector de la nube para los días recientes que el almacén aún no tiene, y el backend local para las últimas horas.

**Cambios:**
1. **Collector:** además de los footprints de 1 minuto (App 9 los sigue usando), graba todos los trades en `.tape`, el mismo formato de `OrderFlowData/tools/ingest.py`. Un archivo por moneda y día UTC, con los huecos anotados (cortes y reinicios). Cada 5 min los trades nuevos se suman al archivo del disco: en memoria quedan solo esos minutos, porque el servicio tiene 512 MB. Rutas `/api/tape/days` y `/api/tape/{symbol}/{day}`
2. **`/health`:** ya no descomprime todos los archivos en cada consulta
3. **`PanelOrderFlow/sync_nube.py`:** baja esos días a `OrderFlowData/live/` y arma su almacén y su flujo con `build_store.py` y `build_flow.py` sin cambios. El día oficial siempre manda
4. **Pruebas:** `5.Order_flow/cloud_collector/tests/tape_checks.py` (22 sin conexión)
5. **Desplegado el 12/11:** Northflank construye desde otro repositorio, `albriciasgi-ai/footprint-collector`, rama `deploy` (commit 89543a2), no desde este. Construye solo al subir, pero el despliegue se hace a mano con "Deploy" en Builds. `MAX_DAYS=0` sigue siendo sin límite

**IMPORTANTE:**
- La nube graba trades desde el 12/11 a las 06:56 UTC, 01:56 en Colombia (20 monedas; TONUSDT está cerrada en Bybit). Ese día queda incompleto por empezar a mitad.
- Probado en el PC (12 de 12 minutos y 18 de 18 antes) y en la nube (12 de 12): iguales a las velas oficiales de Bybit en volumen y cierre; XRP pasa de celdas de 0.005 a 0.0001. Falta comparar un día completo de la nube contra el archivo oficial.
- Un cambio al collector hay que copiarlo también a la rama `deploy` de `footprint-collector`.
- **Lector (12/11):** `footprint_store.py` de App 1 lee `OrderFlowData/live/store` cuando falta el día oficial, solo con `live=True` o `ORDERFLOW_USE_LIVE=1`. Está apagado: App 1 sigue solo con días oficiales y lo encenderá la app en tiempo real, que usará este lector. Sus velas llevan `source: "live"`, `gap` si tocan un hueco y `complete: false` si pasan del último guardado de la nube. En el PC, las 19 velas de 1 minuto completas y sin hueco de BTC y ETH bajadas de la nube coincidieron con Bybit. Faltan los Elementos OF (`OrderFlowData/live/flow`) y un endpoint que lo pida.

**Ver:** `5.Order_flow/cloud_collector/DEPLOY_NORTHFLANK.md` sección "Trades en el formato del almacen de App 1" y `PanelOrderFlow/LEEME.md`

---

### APP 1 (Backtester) - 12 Noviembre 2026: Ajustes Propios del 2.º Gráfico

**Pedido:** el 2.º gráfico podía encender indicadores pero no cambiar sus ajustes, y usaba los de la principal.

**Cambios:**
1. **⚙️ por indicador** en la lista "Indicadores" del 2.º gráfico, con los mismos modales de la principal
2. **Ajustes aparte:** `secondaryStorage.js` guarda en esa pestaña las claves de ajustes con el prefijo `app1_g2:`. Mientras no se cambien ahí, usa los de la principal; cambiarlos no toca la principal
3. **Compartido a propósito:** lo elegido para el análisis, las velas fijadas, las recetas de los setups y el estilo

**IMPORTANTE:** basta recargar las dos pestañas: no hay cambios en el backend.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11", "Ajustes propios del 2.º gráfico"

---

### APP 7 (WatchlistDesktop) + Backend de App 2 - 11 Noviembre 2026: Pruebas y Correcciones, Fases 1 y 2

**Pedido:** probar App 7 como App 8 y App 9 antes de seguir con la integración, y corregir las fases 1 y 2 del diagnóstico.

**Cambios:**
1. **El gráfico solo lee:** App 7 ya no mueve el WebSocket del backend ni cambia el Swing al mirar otro timeframe o marcar "Swing Detector". En otro timeframe las flechas son `displayOnly`. El backend solo cambia timeframe, monedas o encendido del Swing con `confirm: "CAMBIAR_ALERTAS"`, y el Swing fija sus canales del WebSocket
2. **Modal del Swing:** como en App 9, con "Alertas al bot en Xm · el gráfico está en Ym" y botones con confirmación
3. **Backend del Swing:** servicio Swing, WebSocket con relleno tras cortes y servicio VWAP del backend de App 5, con origen `WATCHLIST`. Config ilegible: Swing sin alertas y copia del archivo
4. **Patrones apagados:** DTB, Rejection, `/api/pattern-alert` y `/api/rejection-patterns/detect` ya no mandan nada al bot. Solo opera el Swing
5. **Interruptor "Alertas":** estado desconocido si no lee, se refresca cada 15 s, solo maneja el Swing y exige `true` o `false`
6. **Pruebas al bot:** "Test 1x" y "Test 10x" piden confirmación y el backend `?confirm=ENVIAR_ALERTA_REAL`
7. **Protección:** Origin y Host como el bot, símbolos validados, dibujos con temporal y error 500 si el archivo está dañado; `START_PRODUCTION.bat` levanta la Watchlist solo en 127.0.0.1
8. **Gráficos:** WebSocket que se reconecta y recarga el histórico, timeframe y días en un paso, VWAP pedido una vez por moneda, pantalla completa que se limpia, carga vigente, vela en curso correcta (también la semanal) y dibujos que no se pisan
9. **Pruebas:** `2.WatchlistConIndicadores/backend/tests/run_checks.py` corre 114 pruebas sin conexión

**IMPORTANTE:**
- Reiniciar el backend (8000) y App 7.
- El Swing de la Watchlist tiene las alertas encendidas (15m, 10 monedas); hoy no opera porque el bot no permite el origen `WATCHLIST`.
- El `.venv` del backend 2 está roto (le falta `aiohttp`); el backend corre con el Python global.
- Probado en una copia aislada, en el navegador y con un bot falso. Nada se probó dentro de Electron ni contra el bot o Bybit reales. Queda la fase 3.

**Ver:** `7.WatchlistDesktop/CLAUDE.md` sección "Pruebas y Correcciones, Fases 1 y 2 (11 Noviembre 2026)"

---

### APP 1 (Backtester) - 12 Noviembre 2026: 2.º Gráfico Fluido

**Problema:** por encima de 1000x el 2.º gráfico avanzaba a saltos. Recibía la hora solo cuando cambiaba la pantalla de la principal, 8.5 veces por segundo, y a 10000x cada aviso traía 20 minutos: más de una vela de 15m por dibujo.

**Cambios:**
1. **Seguidor de la hora** (`replayFollower.js`): el 2.º gráfico avanza en cada cuadro de la pantalla, minuto a minuto, a la velocidad de la reproducción. Nunca muestra una hora posterior a la de la pantalla de la principal; va cerca de 0.1 s detrás y al pausar queda igual
2. **Paso de 1 minuto** en el reloj mientras el 2.º gráfico está a la vista (de a 5 si la fecha no tiene velas de 1 minuto). Al dejar de verlo, la principal vuelve a su paso y el reloj se realinea
3. **Ritmo según el costo del dibujo:** con muchos indicadores o miles de velas a la vista avanza cada varios cuadros
4. **Una sola principal:** con dos pestañas principales abiertas sigue una, y cambia si esa se cierra o queda en pausa mientras la otra reproduce
5. **Medición a pedido:** `?grafico=2&medir=1` muestra horas recibidas y dibujadas por segundo

**IMPORTANTE:** basta recargar las dos pestañas: no hay cambios en el backend. Medido con cuadros reales, principal en 1h y segundo en 15m: a 10000x pasó de 8.5 dibujos por segundo con 20 minutos cada uno a 59 con 3 minutos. Con 16 indicadores queda en unos 32 por segundo. Con el 2.º gráfico a la vista, la principal también forma sus velas minuto a minuto.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11", "2.º gráfico fluido"

---

### APP 9 (OrderFlowDesktop) - 11 Noviembre 2026: App 9 Reemplaza a App 8

**Pedido:** el usuario decidió dejar App 8 (Analizador Desktop) y operar desde App 9. Pidió traer de App 8 las órdenes limit y las correcciones del Swing, y después todo lo que faltaba para dejarla.

**Cambios:**
1. **Panel de trading:** tipo de orden Auto, Market o Limit, como en App 8. Auto usa Market si la entrada está a 0.1% o menos del precio; si no, Limit. Una Limit que cruza el precio y un SL o TP del lado equivocado bloquean el botón y dicen el motivo. En Market, cantidad y riesgo salen del precio actual
2. **Caja TP/SL:** el panel toma la caja tocada más recientemente (creada o movida, `updatedAt`), no la última creada. El doble clic para salir del modo dibujo ya no deja una caja suelta. Las etiquetas de la caja usan decimales según el precio
3. **Swing desde el gráfico:** el gráfico solo lee. Mirar otro timeframe, cambiar los días o abrir una moneda ya no cambia la config del Swing ni suma la moneda a las alertas. En otro timeframe las flechas se calculan aparte, solo para dibujar (`displayOnly`)
4. **Modal del Swing:** dice "Alertas al bot en Xm · el gráfico está en Ym" y trae botones para cambiar el timeframe de las alertas, usar los días del gráfico y agregar o quitar la moneda de las alertas, con confirmación
5. **Servicio Swing (backend de App 5):**
   - cooldown propio de cada moneda, guardado en `config/swing_cooldowns.json`;
   - señales con hueco, viejas o sin VWAP bloqueadas (`BLOCKED_GAP`, `BLOCKED_STALE`, `BLOCKED_NO_VWAP`);
   - un re-análisis a la vez y la detección histórica en un hilo;
   - config guardada con temporal y reemplazo, e intervalo inválido rechazado.
6. **Velas del backend:** tras un corte se rellenan en orden, y la vela en curso ya no se precarga como cerrada
7. **Servicio VWAP:** el de App 8. Cada moneda y timeframe tiene su estado, y el cálculo corre fuera del hilo principal. En 1m con 6,000 velas pasó de 12.7 s a 0.14 s, con los mismos valores (374,000 comparados, 0 diferencias). El filtro VWAP del Swing usa el VWAP de su propio timeframe
8. **Protección del backend:**
   - solo acepta páginas de este PC (Origin y Host, como el bot);
   - símbolos y nombres de archivo validados;
   - dibujos guardados con temporal y reemplazo, y un archivo ilegible responde error en vez de una lista vacía;
   - las alertas de prueba piden `?confirm=ENVIAR_ALERTA_REAL`, y `/api/clear-cache` ya no dispara una.
9. **Sin el Analizador:** App 9 ya no llama al puerto 10000
10. **Datos del usuario:** sus dibujos y la config del Swing del Analizador quedaron copiados en `5.Order_flow/backend` de su carpeta, con respaldo en `respaldo_2026-11-11_antes_de_dejar_app8`
11. **Pruebas:** `5.Order_flow/backend/tests/run_checks.py` corre 94 pruebas sin conexión

**IMPORTANTE:**
- Reiniciar el backend (11000) y App 9 para aplicar los cambios.
- El Swing de este backend envía con origen `ORDERFLOW`: el bot solo lo opera si ese origen está permitido en "Alert Origins".
- Conserva la espera de 120 s al arrancar, propia de este backend.
- El Swing de Order Flow quedó como el del Analizador: 15m, 90 días y 15 monedas. Dejó de vigilar AAVE, AVAX, INJ, KAS, LPT, SHIB1000, TON y UNI; se agregan desde el modal.
- Una página que use este backend tiene que venir de localhost o 127.0.0.1 (o `null` / `file://`). Los programas sin Origin, como el panel de descargas, siguen igual.
- De App 8 no se trajo el resto de su fase 2 (decimales del eje, Open Interest ordenado, zoom y escala de precios) ni lo que el usuario decidió dejar: Zonas V2, VP Zone Scanner, Strategy Builder en tiempo real, backtest de VP Periodic y Liquidation Clusters.
- Probado en una copia aislada, en el navegador y con un bot falso. Nada se probó dentro de Electron ni contra el bot o Bybit reales.

**Ver:** `9.OrderFlowDesktop/CLAUDE.md` sección "App 9 Reemplaza a App 8 (11 Noviembre 2026)"

---

### APP 1 (Backtester) - 11 Noviembre 2026: Panel de Trading Aparte, Cajas TP/SL y Velas que se Forman en el 2.º Gráfico

**Pedido:** después de probar el segundo gráfico, que avance fluido y no por saltos, que dibuje las cajas TP/SL de los trades, que la caja de texto cuadre con el estilo y que el panel de trading se pueda abrir aparte.

**Cambios:**
1. **Velas que se forman:** el reloj avanzaba con el paso del marco con que se creó (con 1h, de a 15 minutos). Ahora el segundo gráfico avisa su marco y el reloj toma el paso del más fino a la vista (`TimeController.setStepTimeframes()`). La velocidad no cambia
2. **Cajas TP/SL en el segundo gráfico:** con entrada, stop y objetivo de cada orden no cancelada, hasta su salida o la hora simulada
3. **Caja de texto:** con los estilos nuevos, fondo del gráfico, borde gris oscuro y texto del estilo. El Clásico sigue amarillo
4. **Panel de trading en ventana aparte:** botón ⧉ en su encabezado. La confirmación de orden y las imágenes del historial se abren en esa ventana; "Traerlo aquí" lo devuelve
5. **Sin saltos a velocidad alta (12/11):** al mirar el 2.º gráfico, la principal queda en segundo plano y el navegador frenaba su reloj a un paso por segundo (a 10000x, casi 3 horas por paso). Ahora el tick lo marca un Worker, que el navegador no frena
6. **Una sola principal:** con dos pestañas principales abiertas, el 2.º gráfico saltaba entre sus horas. Ahora sigue una, y pasa a otra solo si su hora avanza

**IMPORTANTE:** basta recargar la página: no hay cambios en el backend. Probado en una copia aislada; las ventanas se simularon con un marco, porque el panel de pruebas no abre ventanas emergentes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11"

---

### APP 1 (Backtester) - 11 Noviembre 2026: Segundo Gráfico, Observador en Ventana Aparte y Mejoras

**Pedido:** seis mejoras después de probar la fase 4: más indicadores en el Observador, VP fijo de unos 400 niveles, el Observador en una ventana aparte, numeración de trades sin contar los cancelados, caja de texto en los dibujos y un segundo gráfico que siga la reproducción en otra pestaña.

**Cambios:**
1. **Segundo gráfico:** botón "2.º gráfico" en el encabezado. Abre otra pestaña que sigue la hora simulada de la principal (BroadcastChannel), con su propio marco e indicadores. Las velas salen del caché del navegador. Lo que se elige ahí para el análisis llega a la orden de la principal. No tiene reloj, órdenes ni los dibujos de la principal
2. **Observador en ventana aparte:** botón "Ventana aparte". Comparte los datos con la principal; el informe y el visor de imágenes se abren en ella
3. **Más para "Incluir en el análisis":** línea y bandas del VWAP, barras de volumen y la columna de cada vela en Delta de volumen, CVD, Interés abierto, Confluencia OI y volumen y Volumen de Respuesta
4. **Caja de texto:** botón "Texto" en la barra de dibujo; se escribe al crearla, doble clic la edita. Antes la caja existía en el código pero no tenía botón ni forma de escribir, y seleccionarla daba error
5. **Números de trade:** se asignan al ejecutarse la orden, así una cancelada no gasta número. Las sesiones viejas se numeran al cargarlas
6. **VP de rango fijo:** 400 niveles (antes 50), con el modal de 50 a 1000

**IMPORTANTE:** reiniciar el backend de App 1 (el registro guarda el número de trade) y recargar la página. El navegador debe permitir ventanas emergentes para la ventana del Observador. El segundo gráfico ocupa otra vez la memoria de las velas.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "SEGUNDO GRÁFICO, VENTANAS Y MEJORAS DEL 11/11"

---

### APP 1 (Backtester) - 10 Noviembre 2026: Prueba Manual de los Setups y Precio como Índice (fase 4)

**Pedido:** decidir a mano las reglas de cada setup sin gastar las fechas con que se comprueban. Además, con "Fecha al azar y oculta", que el precio tampoco delate la época: lo que importa son los porcentajes.

**Cambios:**
1. **Fecha de corte** en el modal de Setups (2025-07-01 por defecto): "Evaluar" nunca mira desde esa fecha, aunque la hora simulada sea posterior
2. **Comprobación final:** botón por receta que la corre solo en lo reservado, pide confirmar y queda registrada con su versión en `OrderFlowData/observer/setup_validations.jsonl`. El modal muestra cuántas veces se comprobó y el último resultado
3. **Versiones:** cada receta guardada suma una versión con fecha (`v1`, `v2`...)
4. **Tus trades por setup:** el informe del Observador da acierto y R de tus órdenes con cada setup elegido para el análisis, contra las que no lo tenían
5. **Precio como índice:** con fecha oculta el precio del inicio vale un número al azar entre 80 y 120 y el resto se mueve en el mismo porcentaje, con 3 decimales. Volumen, delta, CVD, OI y cantidades van en una escala donde la vela típica del inicio vale 1,000. Cubre gráfico, indicadores, dibujos, panel de trading, historial, dashboard, Excel y Observador. Las órdenes y el registro siguen en precios reales; "Revelar fecha" vuelve a mostrarlos
6. **Fallo de la fase 3:** "Evaluar" medía solo los últimos 70 días aunque pidiera 180. Ahora pide en tramos

**IMPORTANTE:** reiniciar el backend de App 1. Las evaluaciones anteriores a este cambio cubrieron 70 días como mucho. La comprobación final gasta lo reservado para esa receta: conviene usarla una vez, con las reglas ya decididas.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "ELEMENTOS DE ORDER FLOW" ("Prueba manual") y "OBSERVADOR" ("Retrocesos y fecha oculta")

---

### APP 1 (Backtester) - 10 Noviembre 2026: Setups de Order Flow como Recetas (fase 3)

**Problema:** los 91 setups de Orderflows Unlocked son combinaciones de elementos sin entrada, stop ni resultados. Strategic Flows, el producto del mismo autor, los combina con un "Consenso", pero no los mide.

**Cambios:**
1. **Recetas:** `backend/of_setups.py` combina los elementos de "Elementos OF":
   - modos: misma vela, al menos N, grupos con mínimo y secuencia en orden;
   - ventana de 1 a 5 velas;
   - filtros: swing, momentum (EMA 14) y confirmación de entrada.
   
   Cada voto cuenta en la vela con la que se conoce su elemento
2. **Biblioteca:** los 91 setups con el orden y la ventana leídos de las láminas, apagados de fábrica. Los cuatro que usan Market Weakness quedan marcados
3. **Gráfico:** corchete bajo o sobre las velas que votaron, con la etiqueta del setup, elegible para el análisis del trade
4. **Modal "Setups de Order Flow"** (desde el modal de Elementos OF): activar, evaluar una receta o toda la lista en los días anteriores a la hora simulada con costos y contra la base, ordenar por ventaja, editar y crear recetas propias

**IMPORTANTE:** reiniciar el backend de App 1. La evaluación usa solo lo ocurrido antes de la hora simulada; con menos de 30 casos avisa "muestra pequeña".

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ELEMENTOS DE ORDER FLOW", "Setups como recetas"

---

### APP 1 (Backtester) - 10 Noviembre 2026: Elementos de Order Flow con Delta Exacto y Órdenes Reales (fase 2)

**Problema:** el almacén guarda compra y venta por minuto, así que el Max/Min Delta de una vela salía con resolución de 1 minuto. En BTC 15m eso marcaba Small Min/Max en 30% de las velas contra 12% exacto. Tampoco había forma de ver una orden que cruza varios precios ni las órdenes grandes.

**Cambios:**
1. **Almacén de flujo:** `OrderFlowData/tools/build_flow.py` guarda por minuto el máximo y el mínimo del delta dentro del minuto, y las órdenes agresivas de 3 precios o más (desde 100,000 USD) o de 250,000 USD o más. BTC completo: 2,416 días y 116 MB. `build_store.py` lo arma también para los días nuevos que descarga el panel
2. **Cuatro elementos nuevos en "Elementos OF":** Extreme Delta (XD) y Small Min/Max Delta (SM) en la tabla de la vela, barrido real (BR) y orden grande (GR) como franjas. Cada uno marca cerca del 5% de las velas
3. **Tabla de la vela:** suma Máx Δ y Mín Δ exactos

**IMPORTANTE:** reiniciar el backend de App 1. Del 07/12/2021 al 19/12/2022 Bybit publicó la hora en segundos: esos días tienen delta exacto, pero no barridos ni órdenes grandes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ELEMENTOS DE ORDER FLOW"

---

### APP 1 (Backtester) - 9 Noviembre 2026: Elementos de Order Flow (fase 1)

**Problema:** los 91 setups de Orderflows Unlocked combinan unos 30 elementos de order flow, y App 1 solo dibujaba imbalances, stacked y delta. Los umbrales del libro son contratos del ES y en BTC marcan entre 30% y 90% de las velas.

**Cambios:**
1. **Lectura y calibración:** cinco agentes leyeron las 270 láminas de los PDF, y la fase 0 midió cada regla en BTC de 2020 a 2026. Todo quedó en `C:\Users\inven\OrderFlowData\research\orderflows_unlocked\`
2. **Motor:** `backend/of_elements.py` detecta 27 elementos con un step de análisis fijo por marco. Ocho de ellos (Stacked, Volume Imbalance, Reversal, Reload, Volume Decline, Thin Print, Open POC y ratio de extremos) solo aparecen en velas con volumen ≥ 2 veces la mediana de las 20 anteriores, ajustable en el modal. Los umbrales salen de los 30 días anteriores, para que cada elemento marque cerca del 5% de las velas. Solo usa velas cerradas antes de la hora simulada. Endpoint `/api/orderflow/elements/{symbol}`
3. **Indicador "Elementos OF":**
   - franjas que siguen hasta que el precio vuelve;
   - celdas marcadas, contornos de dos o tres velas y un triángulo con códigos;
   - panel "Tabla de la vela" (delta, Δ/Vol y delta acumulado del día) y EMA 14 opcional;
   - modal por grupos: Zonas, Giro en la zona y Continuación;
   - todo se puede elegir para el análisis del trade.
4. **Fuera por ahora:** Market Weakness, que las láminas no definen, y Extreme y Small Min/Max Delta, que necesitan el Max/Min Delta exacto (fase 2)

**IMPORTANTE:** reiniciar el backend de App 1 para aplicar los cambios. Son ayudas de lectura, no señales: el estudio de los 91 setups no encontró uno robusto. Solo BTC tiene almacén de trades.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ELEMENTOS DE ORDER FLOW"

---

### APP 1 (Backtester) - 9 Noviembre 2026: Estilos Oscuro, Personalizado y Muhammad

**Pedido:** tres estilos más:
- un modo oscuro;
- un Personalizado basado en Nítido que guarde los colores cambiados sin tocar el Nítido original;
- Muhammad, basado en Nítido con una paleta del arte islámico investigada a fondo.

**Cambios:**
1. **Cinco estilos** en el modal "Estilo": Nítido, Oscuro, Personalizado, Muhammad y Clásico. Oscuro, Personalizado y Muhammad dejan cambiar sus colores; Nítido queda fijo, con sus colores grises y una nota
2. **Colores propios por estilo:** cada estilo editable guarda solo lo distinto a su paleta: `ui_theme_colors` (Personalizado, que parte de Nítido), `ui_theme_colors_oscuro` y `ui_theme_colors_muhammad`. Cada color y cada estilo vuelven a su paleta con un botón. Lo que antes se cambiaba en Nítido queda ahora en Personalizado, y Nítido vuelve a sus colores de fábrica
3. **Oscuro, en el lienzo:** fondo `#131722`, barras `#1E222D`, texto con 12:1 de contraste y velas como Nítido. Los textos derivados se aclaran en vez de oscurecerse. CVD, Volumen de Respuesta, Interés abierto, Liquidaciones, S&R, S&R v2 y el perfil dejan sus blancos y negros fijos
4. **Oscuro, fuera del lienzo:**
   - el encabezado, las barras y los botones toman las variables del estilo;
   - el panel de trading, los menús, la pantalla de inicio y los modales se oscurecen con un filtro que invierte la luz y devuelve el tono, así un botón verde sigue verde;
   - fotos y selectores de color mantienen sus colores reales;
   - la confirmación de orden y "Nuevo VP Fixed Range" van al body, para que el filtro no los encierre
5. **Muhammad:** papel marfil de manuscrito, turquesa de cobre y rojo bol de Iznik en las velas, cobalto en el POC, oro de iluminación en el área de valor, azul y verde nazaríes medidos en la Alhambra, morado de manganeso, minio, tinta negra y acento verde esmeralda. Texto 16:1 y datos 3.3:1 o más. Fuentes: mediciones publicadas de la Alhambra y de un santuario safávida, fotos del Art Institute of Chicago, V&A, Khalili y Ashmolean

**IMPORTANTE:**
- Basta recargar la página: no hay cambios en el backend.
- Comparado con el código de antes en Edge sin ventana, con ocho indicadores, Nítido y Clásico dan 0 píxeles distintos en la vista general y en el footprint.
- Un indicador nuevo dibuja sus paneles con `THEME.chartBg`, sus etiquetas con `THEME.labelBg` y sus textos de color fijo con `chartInk()`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ESTILO NÍTIDO", "Oscuro, Personalizado y Muhammad" y "Paleta Muhammad"

---

### APP 1 (Backtester) - 9 Noviembre 2026: Liquidaciones de Velas Fijadas en su Mecha

**Problema:** al fijar el máximo o el mínimo de una vela en el indicador Liquidaciones, se contaba lo liquidado en la mitad de la vela de ese lado, y la franja medía siempre 0.2%. El usuario preguntó si era solo el precio del máximo. Pidió contar el pabilo, como un rango de precios con un alto máximo en % que él pueda ajustar.

**Cambios:**
1. **Rango:** el máximo cuenta su mecha de arriba, del cuerpo al extremo; el mínimo, la de abajo. Suma 0.1% por fuera por redondeo, como antes
2. **Mínimo y tope:** hacia adentro toma al menos 0.1%, así una vela que cerró en su extremo cuenta lo de ese precio, y a lo sumo el "Alto máximo de la mecha (% del precio)" del modal ⚙️: 0.5% por defecto, de 0.1 a 5
3. **Franja y etiqueta:** la franja cubre el rango contado y la etiqueta lo dice (`rango 0.24%`), con `(tope)` si la mecha era más larga
4. **Velas fijadas antes:** no guardaron su cuerpo y cuentan la mitad de la vela, ahora con el tope. Para pasarlas a la mecha, soltarlas y fijarlas de nuevo

**IMPORTANTE:** basta recargar la página: no hay cambios en el backend. Probado en una copia con una vela de BTC 15m del 24/10 con mecha de 0.237%: la franja fue del cuerpo a 0.1% sobre el máximo. Con tope de 0.12% se acortó y la etiqueta dijo "(tope)". Con datos por día de MarginPad, el monto es el del día completo en esos precios, como antes.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LIQUIDACIONES", "Velas fijadas"

---

### APP 1 (Backtester) - 9 Noviembre 2026: Footprints al Alejar la Vista

**Problema:** con la simulación iniciada el 01/01/2026, el Order Flow solo se dibujaba desde el 24/12/2025, aunque el almacén tiene todo 2025. El indicador dejaba de pedir footprints con más de 400 velas en pantalla, unos 4 días en 15m. Lo ya cargado se seguía viendo y lo anterior quedaba vacío, sin aviso.

**Cambios:**
1. **Más velas:** pide footprints con hasta 1600 velas en pantalla, sin pasar de 70 días de trades. En 4h queda casi igual: hasta 420 velas
2. **Pedidos acotados:** al desplazarse pide media pantalla de más a cada lado, hasta 200 velas, y ningún pedido pasa de 70 días
3. **Aviso:** con más velas, el gráfico dice "Order Flow: acerca el zoom para cargar los footprints", y lo ya cargado se sigue dibujando

**IMPORTANTE:** basta recargar la página: no hay cambios en el backend. Reproducido y probado en una copia: con 481 velas, el desplazamiento hacia atrás antes se detenía en el 21/12 y ahora carga hasta el 15/12. Medido en el backend: 1600 velas de 15m tardan 0.3 a 0.6 s (3 MB); 1600 de 1h, 2 s la primera vez.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ORDER FLOW SOBRE LAS VELAS", "Dibujo"

---

### APP 1 (Backtester) - 9 Noviembre 2026: Colores Propios en los Modales de los Indicadores

**Problema:** con el estilo Nítido, un color cambiado en el modal del perfil de volumen no cambiaba nada; desde el modal "Estilo" sí. El usuario pidió que el estilo ponga los colores de todo, pero que lo cambiado en el modal de cada indicador se respete, incluidos el degradado y las intensidades de los perfiles.

**Cambios:**
1. **Regla:** cada indicador guarda en `customVisual` lo que el usuario cambió en su modal. Con Nítido eso se dibuja como lo dejó y el resto sigue el estilo. Una configuración anterior cuenta como propia si difiere del valor de fábrica
2. **Modales:**
   - perfil de volumen y VP de rango fijo: colores, clusters y degradado;
   - Order Flow: stacked de compra y de venta, y tamaño de las cifras;
   - confluencia OI y volumen: colores alcista y bajista;
   - volumen: intensidad, opacidad, degradado y brillo.
3. **Volver al estilo:** "Usar los del estilo" en el perfil y en la confluencia, y el botón de restablecer de los otros modales. Con Nítido, cada modal muestra el color que se dibuja
4. **Perfil de volumen:** el modal editaba un estado que los gráficos no leían. Ahora cambia el marco activo y sus colores pasan a todos los marcos. El modal "Estilo" suma el color "Clusters"
5. **Área de valor:** el perfil dinámico recibía 70 donde esperaba 0.70. Su área de valor abarcaba todo el perfil, con VAH y VAL en los extremos. En BTC 15m al 25/10 pasó de 81472.96 / 79186.95 a 81057.32 / 79925.86. Cambia también el Clásico
6. **VP de rango fijo:** el modal guardaba el ancho y el área de valor en otra unidad, y "Restaurar Defecto" dejaba las barras invisibles
7. **Volumen:** "Restaurar Valores por Defecto" borraba los colores de cluster y podía romper el dibujo hasta recargar. Además, cada cambio del modal se dibujaba con el valor anterior

**IMPORTANTE:**
- Basta recargar la página: no hay cambios en el backend.
- El Clásico da 0 píxeles distintos sin el perfil de volumen. Con el perfil activo, cambian solo el área de valor y sus líneas.
- Un VAH o VAL del perfil dinámico elegido para un trade anterior quedó en el extremo del perfil, y Rejection con el contexto "VP Dinámico" usaba esos mismos valores.
- La confluencia no guarda sus colores al recargar, como antes.
- Un indicador nuevo con colores en su modal sigue el patrón de `VP_FACTORY` con `isCustom()`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ESTILO NÍTIDO", "Ajustes propios en el modal de cada indicador"

---

### APP 1 (Backtester) - 8 Noviembre 2026: Estilo Nítido con Colores Configurables

**Problema:** el usuario comparó App 1 con ATAS en su PC: App 1 se veía menos profesional. Mezclaba tres letras (el gráfico pedía "Inter", que no se carga y caía en Arial) y 240 colores sueltos de cuatro estilos distintos. Usaba 69 emojis como íconos, el eje de precios ponía valores sueltos y el footprint coloreaba oscuro el lado dominante aunque tuviera poco volumen. Pidió el cambio de estilo, eligió "Nítido" entre cinco paletas de prueba y pidió poder cambiar cada color.

**Cambios:**
1. **Estilo Nítido (por defecto):**
   - una sola letra, Segoe UI de 12 px;
   - velas #089981 y #F23645, con contraste parejo;
   - precios y horas redondos en los ejes, con el decimal de la moneda y la hora de Colombia;
   - leyenda con O, H, L, C, cambio y volumen de la vela bajo la cruz, y último precio en el eje;
   - sin brillo en el volumen.
2. **Footprint graduado:** cada celda toma color según su volumen. Las cifras van sin contorno y los desequilibrios en negrita, sin recuadro amarillo. El POC del perfil va en el color de acento.
3. **Interfaz:**
   - íconos de línea en lugar de emojis;
   - barra de dibujo con íconos y nombres, que se contrae a solo íconos;
   - botones neutros sobre el gráfico;
   - paneles de Delta, Interés abierto y Confluencia con títulos en español.
4. **Modal "Estilo y colores":** botón "Estilo" en el encabezado. Elige Nítido o Clásico y cambia 20 colores en seis grupos. Se ve al instante, se guarda en `localStorage` (`ui_theme`, `ui_theme_colors`) y se restablece. Los colores de texto se oscurecen solos si no se leen.
5. **Clásico:** el aspecto anterior queda idéntico, 0 píxeles distintos en el gráfico y el footprint.

**IMPORTANTE:** el usuario autorizó este cambio de estilos el 8/11. Basta recargar la página: el backend no cambió. Un indicador nuevo pregunta `isNewTheme()` al dibujar y toma sus colores de `THEME` (`components/uiTheme.js`).

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ESTILO NÍTIDO"

---

### APP 9 (OrderFlowDesktop) - 8 Noviembre 2026: Pruebas y Correcciones de Datos, Trading y Footprints

**Problema:** las pruebas de App 9 encontraron fallos que perdían datos, arriesgaban dinero real o mostraban footprints equivocados. El archivo local de footprints no se actualizaba desde el 05/11: cada sondeo de 5 s lanzaba otra descarga de 48 h a la nube, y la nube terminaba cortándolas. En BTC 5m las celdas mostraban el doble del volumen real, y en las monedas baratas cada vela quedaba en una sola celda.

**Cambios:**
1. **Panel de Trading:** abrirlo ya no deja el timeframe en `[object Promise]`: el temporizador del panel llamaba al setter del timeframe. La caja TP/SL se vuelve a leer cada 5 s y al cambiar de moneda, así que una orden ya no puede salir con el SL/TP de otra moneda. El badge muestra LIVE, TESTNET o DEMO según el bot, y los precios usan el tick de la moneda. Si la posición queda sin stop o el resultado es desconocido, un aviso pide no reintentar
2. **Archivo local:** una sola descarga por moneda a la vez y un intento cada 15 min. Baja las horas que faltan (48 a 168), comprimida y con corte real a los 180 s. Escribe primero a un temporal y luego reemplaza el archivo, en JSON compacto: BTC pasó de 89 a 64 MB con más datos. Si el archivo existente no se puede leer, no se sobrescribe. Se relee del disco solo si cambió
3. **Aplicar a historial:** ya no borra el archivo local y pausa de verdad el sondeo de Order Flow. El backend también limpia su caché en memoria: antes devolvía lo mismo. El historial conserva el step con que se grabó
4. **Footprints de 5m:** cada nivel va entero a la celda de su precio medio. El step de cada vela es el mayor entre el configurado y el de sus datos, y se aceptan steps menores de 0.01 (antes pasaban a 0.1). Volumen y delta se conservan exactos. POC, imbalances, stacked y z-score siguen la regla del backend en 1m. Archivo y backend se unen por minuto antes de agregar, y las velas del archivo quedan en caché
5. **Sondeo al backend:** pide los footprints completos cada 60 s y, entre medio, solo los últimos 10
6. **Gráfico:** con poco zoom o pocos días, Order Flow, VWAP y los paneles usan el mismo ancho por vela que las velas; antes se estiraban. El delta va debajo de la vela y el perfil marca el POC aunque sea el primer nivel. El campo de step size acepta valores como 0.002
7. **WebSocket de velas:** se reconecta tras un corte, envía ping cada 20 s y reconecta si pasan 60 s sin datos o vuelve la red
8. **Backend (App 5):**
   - La caché de velas se refresca al vencer; antes devolvía la misma foto hasta reiniciar
   - La consulta a la nube va en segundo plano; antes congelaba todo el backend hasta 50 s
   - El DELETE de caché valida el símbolo
   - Rejection solo avisa al bot por patrones de la vela actual o la anterior, con la hora del patrón para que el bot no repita la señal
9. **Arranque:** `1.START_ALL_ultimo.bat` espera hasta 10 min al backend y lo levanta solo en 127.0.0.1

**IMPORTANTE:** reiniciar el backend (11000) y App 9 para aplicar los cambios. Todo se probó en una copia aislada: backend en 11300, frontend en 11301, Electron oculto con una copia del archivo y un bot falso. Nada se probó contra el bot ni contra Bybit real.

**Pendiente (fases 3 y 4):**
- Swing cambia la config global desde el gráfico
- Steps del collector en la nube (XRP sigue en 0.005: 1 o 2 celdas por vela)
- Imbalance diagonal y tope de 100 niveles
- El relleno desde la nube al arrancar no llega a la API
- Hueco de 41 h del 03/11 en el archivo de BTC: se rellena con "Descargar ahora" del panel de Archivo

**Ver:** `9.OrderFlowDesktop/CLAUDE.md` sección "Pruebas y Correcciones (8 Noviembre 2026)"

---

### APP 1 (Backtester) - 8 Noviembre 2026: Referencias en las Tres Imágenes

**Problema:** en el Observador, algunas referencias de un trade faltaban en una o dos de sus imágenes (Decisión, Apertura y Cierre) y sí salían en las otras. Un nivel nacido antes del borde izquierdo de la imagen se dibujaba, pero quedaba sin número. Uno fuera del rango de precio de la imagen no se dibujaba, como un objetivo justo debajo de las velas. Una marca fuera de la vista tampoco tenía número.

**Cambios:**
1. **Precio:** cada imagen abarca el precio de todos los niveles de su orden, con aire para su etiqueta
2. **Niveles anteriores:** un nivel que nace antes de la primera vela de la imagen lleva su número en el borde izquierdo, donde empieza su línea
3. **Marcas:** la imagen se aleja hasta la vela de cada marca, sin perder lo que mostraba y hasta 3 veces sus velas. Más lejos la imagen no cambia, para no dejar el trade en un rincón, y el número de la marca queda en el borde izquierdo, a su precio
4. **Gráfico:** no cambia. Solo las imágenes de los trades nuevos usan esto

**IMPORTANTE:** las imágenes ya tomadas no cambian: les siguen faltando esos números. No hay cambios en el backend: basta recargar la página.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "JOURNAL DE TRADES"

---

### APP 1 (Backtester) - 8 Noviembre 2026: Nitidez del Gráfico

**Problema:** el gráfico se veía borroso y en pantallas grandes no mejoraba. El lienzo no usaba la densidad de la pantalla: con escala de Windows o zoom del navegador distinto de 100% el navegador lo estiraba. Además velas, mechas, líneas y celdas del footprint caían entre dos píxeles y se pintaban a medio tono, incluso a 100%. Las imágenes de trades se guardaban al tamaño de la pantalla.

**Cambios:**
1. **Densidad real:** el lienzo tiene los píxeles reales de la pantalla y se dibuja en píxeles CSS con esa escala. Se ajusta solo al mover la ventana a otro monitor o cambiar el zoom del navegador
2. **Píxeles enteros:** `components/chartPixels.js` lleva rectángulos y líneas horizontales y verticales a píxeles reales enteros: velas, volumen, ejes, cruz, perfiles, footprints, paneles, niveles y dibujos. Las mechas quedan centradas en el cuerpo
3. **Texto:** el lienzo es opaco, así el texto del gráfico sale con ClearType como el resto de la pantalla
4. **Imágenes de trades:** con el doble de píxeles que la pantalla, como mínimo. "Ver a tamaño real" del visor deja leer las cifras del footprint. Las marcas del Observador siguen en su lugar
5. **Sin cambios de estilo:** mismos colores, tamaños de letra y disposición. Una línea fina semitransparente ahora cae en una sola fila de píxeles y se ve más definida
6. **Velocidad:** igual que antes: 60 cuadros por segundo a 10000x con el lienzo a 1x, 1.5x, 2.25x y 3x, sin tareas largas, y el redibujo cuesta lo mismo (unos 4 ms)

**IMPORTANTE:** basta recargar la página: no hay cambios en el backend. En la consola, `localStorage.setItem('chart_pixel_ratio', 'off')` y recargar vuelve al dibujo anterior; `removeItem` lo deshace. Un indicador nuevo dibuja sus líneas horizontales con `alignY` y `crispWidth`, y las verticales con `alignX`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "NITIDEZ DEL GRÁFICO"

---

### APP 1 (Backtester) - 8 Noviembre 2026: Niveles Elegidos por Trade

**Problema:** los niveles y marcas elegidos para un trade seguían elegidos al abrir el siguiente, y cada orden nueva se los volvía a llevar. Valen solo para el caso en que se eligieron.

**Cambios:**
1. **Al crear la orden:** lo elegido pasa a ella con su papel y su nota (`takeLevels()`), y la lista del panel queda vacía para el trade siguiente. En el gráfico se quitan sus líneas y aros, y el menú los muestra sin marcar
2. **Registro:** la orden conserva su copia. El historial, el Observador y el informe la siguen usando igual
3. **Imágenes:** cada imagen dibuja los niveles de su orden, no la lista del panel. La de una limit que se llena después no muestra lo elegido para otro trade
4. **Lista anterior:** la lista guardada antes de este cambio juntaba lo elegido para todos los trades y ya no se carga (`analysis_levels_v2_`). Después de la actualización empieza vacía

**IMPORTANTE:** no hay cambios en el backend: basta recargar la página.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "REGISTRO AUTOMÁTICO" y "JOURNAL DE TRADES"

---

### APP 1 (Backtester) - 8 Noviembre 2026: Liquidaciones de Velas Fijadas

**Problema:** las zonas del indicador Liquidaciones solo miran 30 días hacia atrás, pero un barrido muy grande de hace meses puede seguir siendo soporte o resistencia.

**Cambios:**
1. **Fijar una vela:** con Liquidaciones activo, un clic en el máximo o el mínimo de una vela abre el menú de niveles con "Fijar liq. del máximo" o "Fijar liq. del mínimo"
2. **Franja propia:** queda una franja ámbar en ese precio, desde la vela hasta hoy, con lo liquidado en esa mitad de la vela y la fuente de su fecha. Si el precio la cruza queda tenue y punteada
3. **Lista propia:** las velas fijadas no son lo elegido para un trade. Siguen después de cada orden hasta que se sueltan, desde el menú o desde la lista del modal ⚙️ de Liquidaciones
4. **Análisis del trade:** un clic en la franja ofrece "Liq. de vela fijada", que entra con papel y nota a lo elegido y pasa a la orden como los demás niveles del Observador
5. **Sin futuro:** cada vela pide aparte sus liquidaciones, cortadas en la hora simulada. Con datos por día queda "parcial" hasta que cierra su día

**IMPORTANTE:** basta recargar la página: no hay cambios en el backend.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LIQUIDACIONES", "Velas fijadas"

---

### APP 1 (Backtester) - 7 Noviembre 2026: Indicador de Liquidaciones

**Problema:** el usuario usa las liquidaciones como zonas de barrido violento para estar alerta, y App 1 no tenía ese dato. Pidió "una especie de heatmap" con pocos niveles cerca del precio que cambien al avanzar la reproducción.

**Cambios:**
1. **Indicador "Liquidaciones":** hasta 3 zonas arriba y 3 abajo, a menos de 6%, con lo liquidado en 30 días. Rosada si se liquidaron largos y celeste si cortos, más opaca cuanto más dinero. Dos zonas mostradas dejan 0.25% de espacio, así un barrido ancho no llena el gráfico. Una zona que el precio atravesó queda tenue, punteada y marcada "cruzada"
2. **Fuentes:** MarginPad (todo el mercado, precio real por día), Coinalyze (todo el mercado, precio estimado con velas de 5 minutos), Binance Coin-M (un mercado) y Bitfinex (un mercado pequeño). En cada fecha manda la primera que la cubre, nunca se mezclan, y el gráfico dice cuál usa. En ⚙️ se puede fijar una
3. **Cobertura:** BTC tiene Coinalyze de julio 2021 a hoy, MarginPad del 08/10 al 07/11/2026, Coin-M de junio 2023 a octubre 2024 y Bitfinex en tramos sueltos. Las otras 6 monedas de App 1 tienen Coinalyze desde que Bybit tiene sus velas y MarginPad desde el 10/10/2026. Fuera de eso el indicador avisa y no dibuja nada
4. **Sin futuro:** el backend corta en la hora simulada. Un día de MarginPad se conoce al cerrar, un intervalo de Coinalyze también, y un evento en su hora. Con fecha oculta no muestra fuente, fechas ni montos
5. **Evidencia:** las zonas de Coinalyze coinciden con 76% de las de MarginPad, contra 33% por azar. Bitfinex acierta el lado como el azar, así que queda al final
6. **Velocidad:** a 10000x en 15m, 60 cuadros por segundo y ninguna tarea larga, igual que con el indicador apagado
7. **Datos:** `backend/liq_update.py` arma `OrderFlowData/liquidations`. La clave de Coinalyze la creó el usuario y está en `coinalyze_key.txt`, fuera del repositorio
8. **Actualización automática:** tarea programada de Windows "App1 Liquidaciones", todos los días a las 7:30 (`backend/liq_auto.py`, sin ventana). Coinalyze cada día y MarginPad cada 5 días. Registro en `OrderFlowData/liquidations/actualizacion.log`

**IMPORTANTE:** reiniciar el backend de App 1 para aplicar los cambios. MarginPad solo alcanza 30 días hacia atrás y Coinalyze unos 20 días en intervalos de 15 minutos: si la tarea deja de correr más de dos semanas, se pierde ese detalle.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "LIQUIDACIONES"

---

### TradingBot + App 10 - 7 Noviembre 2026: Auditoría de Órdenes en Bybit

**Problema:** la auditoría de App 10 y del bot encontró 17 fallos que podían abrir operaciones sin stop, duplicarlas o darlas por fallidas cuando sí se ejecutaron. También fallaban el redondeo de precios en las alertas del Analizador y de OrderFlow, y el paso de cantidad en los formularios de App 8 y App 9.

**Cambios:**
1. **SL heredado:** cada alerta trabaja con una copia de la configuración (`get_coin_config()`), así que su SL o TP no pasa a la siguiente. Al cargar se limpian los restos guardados en `trading_config.json`
2. **Respuesta perdida:** `order/create` no se reenvía a ciegas. El bot busca la orden por su `orderLinkId` y revisa la posición. Si no la encuentra, queda `unknown` con aviso crítico
3. **Posiciones sin SL:** los dos métodos comprueban el SL de la posición. Si no se puede poner, la posición se cierra a mercado (`closed_unprotected`) con aviso crítico. El secuencial pone TP y SL sobre la posición
4. **Duplicados:** una alerta se salta si ya hay una entrada pendiente en la moneda. Un Limit automático que ya cruza el mercado se rechaza. Se descartan las alertas repetidas y las que llegan más de 120 s tarde (`sent_at`)
5. **Tamaño:** el riesgo incluye la comisión taker de entrada y salida, y a mercado se usa el último precio de Bybit. Si el mínimo de Bybit arriesga más que lo configurado, la orden no se envía. Paso, tick y mínimo salen de `instruments-info`
6. **Riesgo diario:** se reserva bajo un candado común antes de ejecutar, también en `/api/alert` y `/api/trade/manual`
7. **Apalancamiento:** se fija en Bybit el `leverage` de la configuración, una vez por moneda. El modo de posición y el de margen no se cambian
8. **API local:** escucha solo en `127.0.0.1` y rechaza peticiones de otras páginas web (CORS, `Origin` y Host)
9. **Pausa:** "Pausar todo el trading" en el panel de orígenes y en la bandeja (`/api/settings/trading-paused`)
10. **App 10:** notificación del sistema cuando una posición queda sin protección. En modo cobertura muestra los dos lados, cada uno con su SL y TP
11. **Otras apps:** el Analizador y OrderFlow ya no redondean a 2 decimales precios, distancias ni SL/TP, y mandan `sent_at`. El envío por lotes del Analizador solo manda zonas con el trade abierto. Los formularios de App 8 y App 9 leen `step_size`

**IMPORTANTE:** reiniciar el bot y los backends de App 4 y App 5 para aplicar los cambios. Las 26 pruebas pasan contra un Bybit simulado, y 25 fallan con el código anterior, pero nada se probó contra Bybit real: hay que confirmarlo en modo Demo antes de operar en real. Las copias de `TradingBot_Python` dentro de App 2, 4 y 5 no se tocaron y conservan los fallos.

**Ver:** `10.TradingBotDesktop/CLAUDE.md` sección "Correcciones de la auditoria"

---

### Panel Order Flow - 7 Noviembre 2026: Descargas de Bybit y Collector de App 9

**Cambios:**
1. **Descargas:** ventana tkinter en `PanelOrderFlow/` (doble clic en `Abrir panel.bat`). Descarga cualquier moneda, la pausa, la reanuda y la detiene, maneja la cola de `queue.txt` y arma el almacén de App 1
2. **Collector:** una segunda pestaña muestra el estado de la nube (Northflank), del backend local en el puerto 11000 y de la copia de App 9. "Buscar huecos" revisa las últimas 6 horas
3. **Qué toca:** solo escribe `control.json` y `queue.txt`, y lanza `ingest.py`, `build_store.py` y `queue_runner.py`. No modifica las herramientas ni borra archivos. "Detener ya" corta solo los procesos de esas herramientas

**IMPORTANTE:** del 2021-12-05 hacia atrás, Bybit entrega los archivos de BTC con las filas invertidas, y esos días quedan para "revisar": el volumen no cuadra en 180 a 270 de los 1,440 minutos. Falta investigarlo.

**Ver:** `PanelOrderFlow/LEEME.md`

---

### APP 1 (Backtester) - 7 Noviembre 2026: Filtro VWAP del Swing con Rectángulos, Imágenes con Contexto e Historial sin Retroceso

**Problema:** el filtro VWAP del Swing no actuaba en App 1. La primera imagen de cada trade salía con el zoom de leer footprints y mostraba pocas velas. Ir a un trade desde el historial retrocedía la hora simulada y ocultaba las velas posteriores. Los círculos del visor del Observador se confundían con los aros morados del gráfico.

**Cambios:**
1. **Swing:** con su filtro VWAP encendido y el indicador VWAP activo, el filtro actúa dentro de los rectángulos dibujados en el gráfico. Afuera las señales no cambian: los rectángulos no son lista blanca. No cuentan los rectángulos que definen un VP Fixed. Entre bandas la señal se descarta; cerca de la banda inferior solo quedan mínimos y cerca de la superior solo máximos
2. **Caché del Swing:** se recalcula al cambiar un rectángulo (al soltarlo, no mientras se arrastra) y con cada cálculo nuevo del VWAP. En reproducción no se recalcula en cada tick
3. **Imágenes:** la de decisión y la de apertura muestran unas 5 veces las velas que había a la vista, sin bajar de 3 px por vela. Tu vista no cambia. La de cierre sigue encuadrando el trade completo
4. **Historial:** la fila y 📍 llevan la vista a la entrada del trade sin mover la hora simulada, con lo que pasó después a la derecha. Para volver al presente está "Ir a última vela". Un trade posterior a la hora simulada, después de retroceder el reloj, no se abre
5. **Observador:** los círculos numerados sobre las imágenes y los números de "Marcas y notas" son azul claro, igual que la marca de "Ir al gráfico". Los aros de lo elegido en el gráfico siguen morados

**IMPORTANTE:** no hay cambios en el backend: basta recargar la página.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "JOURNAL DE TRADES" y "REPRODUCCIÓN LIGERA"

---

### APP 1 (Backtester) - 7 Noviembre 2026: Niveles con Papel, Marcas con Nota y Carga sin Velas Duplicadas

**Problema:** las medidas del Observador no decían qué papel cumplía cada nivel ni por qué importaba una señal, y desde la imagen de un trade no se podía volver al punto exacto del gráfico. Además algunas órdenes no se abrían, la carga inicial enviaba cada vela dos veces y seguían pendientes las bandas de VWAP y el filtro del Swing.

**Cambios:**
1. **Papel:** al elegir un nivel con un clic se marca si es Soporte, Resistencia, Entrada u Objetivo, con una nota de por qué importa. Se ve en el menú, en el panel, en el gráfico y en la lectura de la orden
2. **Más niveles:** FVG (borde alto, 50% y borde bajo), la línea de Double Top/Bottom y Order Flow (POC de la vela, stacked e imbalances sueltos). Order Flow solo ofrece con footprints a la vista y no dibuja nada extra
3. **Marcas con nota:** rombos y flechas de Volumen de Respuesta, señales de Swing, extremos de Double Top/Bottom, rechazos y rombos de delta contrario. Entran como "Solo marca" y pueden recibir un papel
4. **Imágenes:** cada imagen guarda dónde quedó cada nivel o marca de la orden. En el Observador salen numeradas sobre la imagen, con su nota al pasar el mouse. "Ir al gráfico" lleva la vista a ese punto sin mover la hora simulada
5. **Delta:** debajo de los footprints a 13 px, con tamaño elegible en el modal de Order Flow
6. **Órdenes que no se abrían:** con "Automática" y "Usar precio actual", un clic justo cuando cambiaba el precio dejaba la orden pendiente al precio anterior: 1 de cada 6 a 10 clics con la app cargada. Ahora entra a mercado. La caja TP/SL de una orden viva se podía mover y la orden seguía en sus precios: ahora vuelve a los de la orden
7. **Carga inicial:** cada vela viajaba dos veces, porque `subdivisions` era copia de `main`. La respuesta bajó de 422 a 238 MB y la primera carga de unos 80 s a unos 60 s. Baja a unos 40 s cuando el caché del servidor se guarde sin la copia
8. **VWAP:** las bandas de sesión empiezan en la primera vela de su sesión, como el backend. Antes salían de 2.5 a 3.7 veces más anchas. BandWidth, BBWP y TTM se recalibraron por marco y las primeras velas de cada sesión quedan en gris
9. **Swing:** el filtro VWAP lee las bandas correctas. Actúa dentro de los rectángulos del gráfico desde la entrada "Filtro VWAP del Swing con Rectángulos, Imágenes con Contexto e Historial sin Retroceso"
10. **Observador:** sin análisis por sesión del mercado, porque cripto opera 24/7. La hora UTC se queda
11. **ARB, SUI y TRX:** no recibían velas nuevas desde el 22-23 de octubre. La expansión hacia atrás terminaba sin la actualización ni el guardado. Ahora sigue con las velas nuevas y guarda `first_available_ts` para no repetirla. El Open Interest nuevo se suma por hora al guardado: antes reemplazaba una serie larga por unas semanas
12. **Presets de VWAP:** uno guardado en otro marco, sin marco o antes de esta ronda conserva la calibración del marco donde se carga

**IMPORTANTE:** reiniciar el backend de App 1 para aplicar los cambios. Un indicador nuevo con ayudas visuales las ofrece en `selectableLevels()` con su lugar ya calculado en el dibujo (`x`, `y`, `r`, o `left`, `right`, `top`, `bottom`) y sin dibujar nada para eso.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "REGISTRO AUTOMÁTICO", "JOURNAL DE TRADES", "ÓRDENES", "REPRODUCCIÓN LIGERA" y "ORDER FLOW SOBRE LAS VELAS"

---

### APP 1 (Backtester) - 7 Noviembre 2026: Reproducción Ligera, S&R v2 Nuevo e Imágenes en el Observador

**Problema:** la reproducción se frenaba, el filtro z-score de S&R v2 no parecía hacer nada y las medidas del Observador no se podían confirmar a ojo.

**Cambios:**
1. **Reproducción:** con S&R v2 y z=1.5 en 15m pasó de 4.5 ticks por segundo y bloqueos de 475 ms a la velocidad pedida exacta, sin bloqueos y con 9% del navegador. El Observador no era la causa: cuesta 0.1 ms por tick
2. **Reloj:** si un tick llega tarde recupera el tiempo debido. Las velocidades sobre 18750x ya funcionan. Las órdenes se revisan en cada tick y la pantalla se actualiza 10 veces por segundo
3. **Gráfico:** solo trabaja el marco visible, no copia ni filtra todo el historial en cada dibujo, y el límite de 33 ms ya actúa al mover el mouse. Salieron unos 55 console.log por tick
4. **Indicadores:** Double Top/Bottom, Swing, VP Fixed y VWAP dejaron de recorrer todo el historial. VWAP en 5m bloqueaba 23 s al activarse
5. **S&R v2:** recorre las velas hacia adelante (`swingLevels.js`). Un nivel vale hasta que una vela cierra más allá de todos sus toques. El filtro ahora quita líneas y el modal muestra su efecto antes de aplicar. Se aplica a todos los marcos y se conserva al reiniciar. Un campo vacío no se aplica y un valor fuera de rango queda en el límite del modal
6. **S&R clásico:** ya no usa velas ni niveles futuros (caché, backend y vela final)
7. **Imágenes en el Observador:** miniaturas de Decisión, Apertura y Cierre. Al abrirlas se ven junto a las medidas. Cada imagen dice su marco y su hora simulada. Las limit y stop guardan además lo que se veía al decidir
8. **Sin futuro:** el reloj se detiene un momento para tomar cada imagen. Informe y CSV ya no usan la lectura de órdenes vivas. Controles del informe y reglas solo usan lo que la corrida ya vivió. Una imagen o un resultado no se muestran si pasan de lo vivido o si revelan la fecha oculta, salvo con "Ver igual". Ir a un trade de la vela en curso ya no adelanta el reloj. La línea vertical, el CSV y el Excel también ocultan la fecha. Con fecha oculta la prueba de reglas no muestra la tabla por año y el CSV deja esas órdenes al final
9. **Órdenes:** una orden ya no puede cerrarse antes de llenarse. Con el equipo cargado, el efecto de la hora repasaba velas viejas y la orden salía con un resultado que no ocurrió. El fallo ya existía antes de esta ronda
10. **Configurar:** el reloj anterior se detiene al iniciar otra vez, y el nuevo toma la velocidad del selector. Antes quedaba andando sin poder pausarlo

**Pendiente, anterior a esta ronda:** las bandas de VWAP de sesión y el filtro VWAP del Swing. Se corrigieron en la entrada "Niveles con Papel, Marcas con Nota y Carga sin Velas Duplicadas".

**IMPORTANTE:** medido en BTC contra niveles al azar, los niveles de S&R v2 no aguantan más que un precio cualquiera, con o sin filtro de volumen. Es un mapa de estructura. Un indicador nuevo no debe recorrer `knownCandles` entero en cada dibujo: usa búsqueda binaria o calcula al cerrar una vela.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "REPRODUCCIÓN LIGERA" y "JOURNAL DE TRADES", y `1.Altagracia_Crypto_Backtester/CLAUDE.md` sección S&R v2

---

### APP 1 (Backtester) - 6 Noviembre 2026: Registro Automático de Operaciones + Zone Detector Eliminado

**Problema:** marcar motivos antes de entrar depende de la memoria y estorba la decisión. Para encontrar patrones en las operaciones hacían falta datos que se guardaran solos y momentos sin entrada con qué compararlas.

**Cambios:**
1. **Medidas:** `measures.py` arma una tabla con una fila por vela de 15m cerrada y 58 medidas de 15m, 1h y 4h: contexto, tramo, volumen contra lo normal de su hora, Volumen de Respuesta, volatilidad, FVG, perfil, OI, delta y hora UTC. Cada orden se lee ahí al decidir y al llenarse. Nada se muestra hasta que la orden termina
2. **Dibujos:** cada orden guarda los trazos hechos en las últimas 100 velas o que tocan esas velas. Los posteriores a la orden no cuentan
3. **Niveles:** clic sobre un POC, VAH, VAL, soporte o resistencia en el canvas abre un menú con la casilla "Incluir en el análisis". Sirve en Volume Profile, VP Fixed Range, VP Periodic, S&R y S&R v2. La lista queda en el panel de trading y viaja con cada orden
4. **Resultado:** R neto, lo máximo a favor y en contra, duración y espera. Las canceladas también cuentan
5. **Motivos:** salieron de la entrada. Son opcionales y se agregan cuando la orden termina
6. **Informe:** qué distingue las entradas de 10 momentos sin entrada por orden, qué separa ganadoras de perdedoras y referencias. Una diferencia se marca solo si supera lo que da el azar
7. **Reglas:** hasta 3 condiciones probadas en fechas no operadas, con costos, por año y contra la base sin condición. También hay CSV con todo el registro
8. **Zone Detector:** eliminado de App 1: pestaña Zonas, `ZoneDetectorTester`, `ZoneVisualizerIndicator`, `/api/zones/*`, `zone_*.py` y sus exportes. Las otras apps tienen el suyo y no dependían de este

**IMPORTANTE:** `measures.py` repite la regla de `responseBalance.js` y `research/response_volume/engine.py`. Si cambia una fórmula, hay que subir `VERSION` en `measures.py` para reconstruir la tabla.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "REGISTRO AUTOMÁTICO"

---

### APP 1 (Backtester) - 6 Noviembre 2026: Orden y Altura de Paneles + Estrategia Eliminada

**Cambios:**
1. **Orden:** cada panel de indicador tiene ▲▼ en el margen derecho
2. **Altura:** se arrastra el borde superior de cada panel. Solo cambia ese panel: el precio cede o recibe la diferencia
3. **Reparto:** se guarda por símbolo y lo comparten todos los marcos. La lista de indicadores trae un botón para restablecerlo
4. **Estrategia:** se quitaron la pestaña, `components/strategy/`, los endpoints `/api/strategies` y `strategy_*.py`. El panel Zonas no dependía de ella

**IMPORTANTE:** todo sigue en un solo canvas. El intento anterior con paneles separados dejó de dibujar los indicadores: los controles son HTML encima del canvas y el dibujo sigue centralizado en `renderIndicators()`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "Orden y altura de los paneles"

---

### APP 1 (Backtester) - 6 Noviembre 2026: Volumen de Respuesta con Evidencia

**Problema:** el indicador usaba respuesta e iniciativa de Market Profile, que no es el concepto del usuario. Su idea viene de observación propia: cerca de una pausa o un giro, el volumen de la retracción se equipara al de la tendencia.

**Cambios:**
1. **Panel:** velas principales de compra contra las de venta. Arriba de cero pesa la compra y abajo la venta
2. **Señales:** rombo cuando la tendencia dominó y la respuesta la igualó. Flecha en velas con el doble o más del volumen normal de su hora
3. **Volumen por hora:** cada vela se compara con su misma hora en los 30 días anteriores. Sin ese ajuste la idea no se sostiene
4. **Evidencia:** en 2025 y 2026 el precio hizo nuevo extremo 5.6 pts menos en 15m y 10.6 menos en 1h que en situaciones iguales sin señal. En 4h no hay muestra. No anticipa dirección ni detecta techos o suelos
5. **Sin futuro:** `ResponseSeries` solo mira hacia atrás y se extiende con cada vela cerrada. 15m completo tarda 0.7 s

**IMPORTANTE:** `responseBalance.js` repite `research/response_volume/engine.py`. Si cambia la regla, hay que cambiar los dos y correr la paridad.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "VOLUMEN DE RESPUESTA" y `OrderFlowData/research/response_volume/INFORME.md`

---

### APP 1 (Backtester) - 6 Noviembre 2026: Órdenes por Riesgo, VP Periodic y Volumen de Respuesta

**Cambios:**
1. **Órdenes:** tamaño por monto fijo o por capital arriesgado, y tipo automático como en App 8. Toman entrada, stop y objetivo de la última caja TP/SL libre. Lejos del precio esperan: limit si el precio debe volver, stop si debe avanzar. Lógica en `orderPlan.js`
2. **Cajas TP/SL:** nacen con 45 px de riesgo, 130 px de ancho y riesgo beneficio 2, sin salirse del gráfico. Se miden en píxeles para verse igual en cualquier marco
3. **VP Periodic:** traído de App 8, con sesiones en hora UTC. Solo usa velas ya ocurridas y volumen real en sesiones terminadas
4. **Volumen de Respuesta:** ver la entrada "Volumen de Respuesta con Evidencia"
5. **Step:** con step automático una vela no pasa de 10 niveles (`maxLevels`). Una vela ancha une niveles y sube su propio step. Un step escrito a mano se respeta hasta 200 niveles
6. **Footprints:** se dibujan encima de los perfiles y demás indicadores
7. **Modales:** los de indicadores y el Observador quedaron en modo claro
8. **Pestaña Estrategia:** eliminada del frontend y del backend. Sus resultados dependían del futuro: detectaba las zonas con todas las velas antes de simular. También se borraron sus 8 estrategias guardadas, que siguen en el historial de git. El panel Zonas no dependía de ella

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` secciones "ÓRDENES", "SESIONES" y "ORDER FLOW SOBRE LAS VELAS"

---

### APP 1 (Backtester) - 6 Noviembre 2026: Journal de Trades con Imagen

**Problema:** la imagen de cada trade nunca se pudo ver. El archivo se guardaba, pero al pedirlo `sanitize_filename()` le quitaba el punto y el backend buscaba `order_123png.png`. Además se tomaba al cerrar, y nada llegaba a la sesión sin guardarla a mano.

**Cambios:**
1. **Imagen de apertura:** se toma al abrir la posición, con indicadores y caja TP/SL. Mercado al crearla, limit y stop al ejecutarse. `OrderManager` ahora emite `tradeOpened` en los dos casos
2. **Imagen de cierre:** 10 velas después de cerrar (`EXIT_CAPTURE_CANDLES`), con el trade completo encuadrado sin cambiar la vista del usuario. Si la simulación no ha llegado, queda pendiente en `order.exitCaptureAt`, también al cargar la sesión
3. **Historial:** columna 📸 que abre las imágenes, con Apertura y Cierre. La fila y 📍 siguen llevando a la línea vertical
4. **Líneas verticales:** salen de las órdenes con `tradeBoundaries()`. Se ven en todos los marcos y vuelven al cargar una sesión. Antes solo existían en el marco activo y se perdían
5. **Navegación:** va a la ejecución del trade. En una orden limit iba a la hora en que se creó
6. **Sesión:** cada orden, ejecución, cierre y cancelación se guarda sola con `saveTradeSession()`. La primera operación crea la sesión si no existe. `mergeSession()` conserva nombre, fecha y notas
7. **Caja TP/SL:** su id queda en `order.tpslBoxId` y al cerrar termina en la hora de salida. `extendTPSLBox()` buscaba el tipo `tpslbox`, pero el tipo real es `tpsl`, así que nunca la encontraba

**IMPORTANTE:** todo dato nuevo de un trade va en la orden. `exportToJSON()` lo lleva a la sesión sin más código.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "JOURNAL DE TRADES"

---

### APP 1 (Backtester) - 6 Noviembre 2026: Indicadores sin Futuro

**Problema:** VWAP, Swing, Rejection, Double Top/Bottom y Range Detection dejaban ver información que todavía no ocurría en la reproducción.

**Cambios:**
1. **VWAP:** la vela en formación salía de la vela final. En 4h eso anticipaba la dirección del resto de la vela en 81% de los casos. Ahora `_pointFor()` la calcula con lo ya ocurrido
2. **Swing:** no reconocía los marcos `1m` a `4h` y en 4h usaba 1 hora. Ahora una señal aparece al cerrar la última vela de su derecha
3. **Rejection:** marcaba la forma final de la vela mientras se formaba. Ahora solo marca velas cerradas y ya no analiza todo el historial en cada dibujo
4. **Double Top/Bottom:** todos los patrones aparecían 6 velas antes de poder conocerse. El detector entrega `knownAt` y `replacedAt`, y la flecha de entrada espera a que cierre su vela
5. **Range Detection:** el modal analizaba todas las velas, incluidas las futuras. Ahora recibe las cerradas y se ocultan rangos guardados que terminan después de la hora simulada
6. **Hora simulada:** Swing y Double Top/Bottom la leen de `priceContext.knownUntil` en cada dibujo. Antes solo la recibía la pestaña activa
7. **Double Top/Bottom al marcarlo:** calcula con la casilla, sin abrir ⚙️. Antes el precálculo corría cuando los gráficos aún no existían. Si el backend perdió las velas responde `needsCandles` y el indicador las reenvía. El detector ya no copia el historial por cada extremo: 15m completo tarda 0.7 s
8. **Rejection validado:** ahora sirve en backtesting. Envía las velas cerradas de la hora simulada y el backend valida cada vela solo con niveles cuyo rango ya terminó. Antes pedía velas recientes y el modal nunca le entregaba su configuración. Una simulación no envía alertas al bot

**IMPORTANTE:** un indicador nuevo que mire velas a la derecha debe decir cuándo se conoce cada señal. `allCandles` trae el futuro en backtesting: para calcular se usa `priceContext.knownCandles`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "INDICADORES SIN FUTURO"

---

### APP 1 (Backtester) - 6 Noviembre 2026: Observador + Parámetros de Order Flow y FVG

**Problema:** faltaba poder cambiar step, imbalances y FVG, y faltaba medir cada operación manual contra la regla del laboratorio.

**Cambios:**
1. **Modal de Order Flow:** step por marco, ratio, comparación por nivel o diagonal, volumen mínimo, stacked, qué se muestra y zoom. El ⚙️ está junto al indicador. Aplica a todos los marcos y se guarda por símbolo
2. **Modal de FVG:** tamaño mínimo, cuándo deja de estar abierto, edad máxima, colores y opacidad
3. **Observador:** cada orden queda en `OrderFlowData/observer/journal.jsonl` con hora simulada, marco, perfiles, marcas y la lectura de la regla en ese minuto: contexto, movimiento, zona, OI y volumen
4. **Lectura oculta:** el backend no entrega la lectura hasta que la orden se cierra o se cancela. Ahí la pestaña 🔭 Observador muestra en qué coincidieron
5. **Informe:** qué condiciones se repiten, con y sin cada una, tú contra la regla, zona contra azar y mejores contra peores. Avisa si la muestra es pequeña
6. **Fecha oculta:** opción al iniciar. Elige un día al azar con trades descargados y muestra días relativos
7. **Retrocesos:** una orden creada después de retroceder el tiempo queda marcada y el informe la excluye por defecto

**IMPORTANTE:** `backend/observer.py` repite `readAt()` de `research/lab/engine.js`. Si cambia la regla, hay que cambiar los dos y correr `observer_parity.py`.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "OBSERVADOR"

---

### APP 1 (Backtester) - 6 Noviembre 2026: Reproducción sin Futuro + Footprints Reales sobre las Velas

**Problema:** la reproducción dejaba ver el futuro, la vista seguía 35% de pantalla detrás de la hora simulada y el order flow usaba un archivo de un mes. App 1 pasa a ser el puesto de trabajo manual, con los footprints de App 9 sobre las velas.

**Cambios:**
1. **Sin futuro:** `replayClock.js` arma la vela en formación con el marco más fino ya cerrado. Órdenes, VP y S/R solo usan lo ocurrido hasta la hora simulada
2. **Vista:** al seguir el precio, la vela más reciente queda a la vista (antes se escondían las últimas: unas 13 horas en 15m)
3. **Costos:** maker 0.02% y taker 0.055%, con TP y SL como taker, igual que el bot
4. **Almacén:** `OrderFlowData/store/` guarda por día, minuto y precio la compra y venta reales. `tools/build_store.py` lo crea desde `.tape` y `backend/footprint_store.py` lo lee
5. **Footprints:** `OrderFlowIndicator.js` usa el dibujo de App 9, pide solo las velas visibles y corta en `known_until`. Desde 16px el footprint reemplaza la vela, desde 60px hay cifras y delta; más angosto quedan líneas de stacked y marcas de delta contrario
6. **Zoom:** velas hasta 400px. Doble clic sobre una vela, con Order Flow activo, la acerca a 160px. El zoom vertical ahora se ancla al mouse con la escala real del dibujo
7. **Perfil y delta reales:** VP Fixed Range usa volumen real si el almacén cubre 99% del rango (muestra `· real` junto al POC). El panel Volume Delta usa delta real cuando todas las velas visibles lo tienen
8. **FVG:** indicador nuevo con la regla del laboratorio, solo con velas ya cerradas
9. **Caché:** si IndexedDB no puede guardar, la app sigue. Antes quedaba para siempre en "Cargando datos..."
10. **Open Interest:** `backend/oi_store.py` lee `OrderFlowData/oi/{SYMBOL}_5min.csv`, y el indicador pide solo la ventana visible. Antes solo había unos 22 días en caché
11. **Altura:** el gráfico llena la ventana sin scroll. El precio recibe primero su parte (`priceChartRatio`, 65% por defecto) y los paneles se comprimen hasta 48px. Antes el alto salía de la mitad del ancho

**IMPORTANTE:** después de descargar más días, correr `python -B C:\Users\inven\OrderFlowData\tools\build_store.py BTCUSDT`. Reiniciar el backend de App 1 para aplicar los cambios.

**Ver:** `1.Altagracia_Crypto_Backtester/Backtester/CLAUDE.md` sección "ORDER FLOW SOBRE LAS VELAS"

---

### TradingBot + Backends - 4 Noviembre 2026: Filtro de Alertas por Origen

**Problema:** Se atribuian al Analizador alertas que en realidad enviaba el backend de Order Flow (`5.Order_flow/backend`). Los backends 2, 4 y 5 usan la misma etiqueta `SWING_DETECTOR`, y la configuracion por simbolo ignoraba el apagado global.

**Cambios:**
1. **Filtro en el bot:** `/api/watchlist-alert` exige un campo `origin` permitido (`ANALIZADOR`, `WATCHLIST`, `ORDERFLOW`). Lo desconocido o sin origen responde 403 y se registra como `BLOCKED_ORIGIN:<origen>` en `alerts_received.log`
2. **Persistencia:** `allowed_origins` en `3.TradingBot_Python/config/bot_settings.json`. Por defecto solo `ANALIZADOR` esta habilitado
3. **UI:** panel "Alert Origins" en el dashboard de App 10 (`AlertOriginsPanel.jsx`)
4. **Swing (backends 4 y 5):** el apagado global tiene prioridad sobre la configuracion por simbolo
5. **Analizador:** `toggle-alerts` ya no detiene el servicio Swing, `/api/pattern-alert` respeta `alertsEnabled` y Rejection queda deshabilitado por defecto
6. **Watchlist:** DTB y Rejection siguen detectando con alertas apagadas; solo se omite el envio
7. **Order Flow:** `POST /api/swing/toggle-alerts` y un interruptor global de Swing en App 9, igual al del Analizador. Reemplaza la casilla por simbolo
8. **Swing en Analizador y Order Flow:** al cambiar de timeframe el servicio ahora se suscribe al nuevo intervalo (`reanalyze_historical`). Antes solo se suscribia al arrancar, y las velas en vivo se descartaban sin dejar rastro en `swing_alerts.log`
9. **Origen visible:** `origin` aparece en System Logs, como ultima columna de `alerts_received.log`, en `/api/alerts/recent` y en el historial de ordenes. La columna `source` no cambia porque la usa el Trading Journal
10. **Swing en Watchlist:** mismos limites del Analizador (`MAX_DAYS_BY_INTERVAL`, `MAX_CANDLES_ABSOLUTE`). Antes 1m con 90 dias pedia 129,600 velas por simbolo y congelaba el backend
11. **Watchlist, alertas:** el boton global usaba atributos inexistentes de `ConfigStore` y nunca confirmaba. El WebSocket arranca con los simbolos e intervalo del Swing (antes solo BTC y ETH). Bandas VWAP con sumas acumuladas (7200 velas: de 30s a 0.4s, mismo resultado), porque bloqueaban el backend y hacian caducar las alertas. El bot muestra cada bloqueo en System Logs

**IMPORTANTE:** Todo emisor nuevo hacia `/api/watchlist-alert` debe incluir `origin`, o el bot lo rechazara. Reiniciar el bot y los backends para aplicar los cambios.

---

### APP 9 (OrderFlowDesktop) - 4 Noviembre 2026: Limpieza de Rendimiento + Fix Footprints 5min

**Problema:** Aplicación muy lenta por exceso de console.log (151 en OrderFlowIndicator.js) y código debug acumulado.

**Cambios:**
1. **Limpieza de logs:** De 151 a 43 console.log/warn/error. Eliminados todos los logs per-frame, per-cell y per-second
2. **Eliminado aggregation-logger.js:** Módulo que escribía JSON a disco en cada agregación
3. **Eliminado debug rendering:** Columna de precios amarilla con sombras CSS costosas por celda por frame
4. **Fix footprints 5min recientes:** Backend retorna fps de 1min pero no se agregaban antes del merge. Agregado paso 2.5 en `fetchFootprints()` que agrega backend fps de 1min→5min antes del merge

**Archivos modificados:**
- `9.OrderFlowDesktop/src/components/indicators/OrderFlowIndicator.js` - Limpieza masiva de logs y debug
- `9.OrderFlowDesktop/src/utils/aggregation-logger.js` - **ELIMINADO**

**Ver:** `9.OrderFlowDesktop/CLAUDE.md` secciones "Limpieza de Rendimiento" y "Fix: Footprints no Cubren Velas en 5min Recientes"

---

### APP 8 (AnalizadorDesktop) - 20 Octubre 2026: Indicador Liquidation Clusters

**Implementación completa del indicador Liquidation Clusters con visualización en 3 capas y configuración UI.**

**Sistema de Renderizado en 3 Capas (Opción 4 - Modo Sutil):**
- **Top 3:** Líneas completas + labels compactos (opacidad 0.5-0.7)
- **Clusters 4-10:** Triángulos en borde + líneas punteadas (opacidad 0.2-0.5)
- **Clusters 11-50:** Sombreado muy sutil (opacidad 0.05)

**Labels Compactos:** Formato `🔥 🔻$2.5M 85%` (icono ranking + dirección + volumen + magnetic strength)

**Configuración Visual:**
- `labelPosition`: 'left' | 'right'
- `showTop3Lines`, `showMid7Markers`, `showRestShading`: true/false

**Bugs Corregidos:**
1. Gráfico desaparece → Firma incorrecta `renderOverlay()` → Corregida
2. Canvas corrupto → 120 `save()/restore()` por frame → Optimizado a 2
3. `priceToY` undefined → Sin validación `priceContext` → Helper con fallback
4. Bounds incorrectos → `.left/.right/.top/.bottom` → Cambiado a `.x/.y/.width/.height`

**Archivos modificados:**
- `src/components/indicators/LiquidationClustersIndicator.js` - Sistema 3 capas + updateConfig()
- `src/components/LiquidationClustersSettings.jsx` - Modal de configuración (NUEVO)
- `src/components/SingleSymbolAnalyzer.jsx` - Handlers + integración modal
- `src/components/MiniChart.jsx` - Botón config `🔥 LC` (rosa #E91E63)
- `src/components/indicators/IndicatorManager.js` - Getter `getLiquidationClustersIndicator()`

**Rendimiento:** 60x más rápido (de 5ms a 0.8ms por frame)

**Acceso:** Activar indicador → Click botón `🔥 LC` → Modal de configuración

**Ver documentación detallada:** `8.AnalizadorDesktop/CLAUDE.md` sección "Indicador Liquidation Clusters"

---

### APP 9 (OrderFlowDesktop) - 20 Octubre 2026: Fix Footprints Solo en Últimas 12h + Alturas Inconsistentes

**Problema:** Footprints solo se mostraban en las últimas 12h en timeframe 5min (20-30 días disponibles). Adicionalmente, celdas con alturas inconsistentes.

**Fixes implementados (todos resueltos):**
1. Preservar price_min/price_max en agregación (evita levelHeight=0)
2. Auto-download de archivos desactualizados (>12h)
3. Timestamp tolerance (30s)
4. Regenerar levels con step_size uniforme (grid fijo)
5. Step_size GLOBAL como MODA + sistema de 4 prioridades (backend > config > moda > default)
6. Expansión dinámica de levels en renderizado
7. Callback `onBackendConfigSaved` con pausa de PollingCoordinator + eliminación de archivo local
8. Backend DELETE endpoint limpia memoria + disco

**Ver documentación detallada:** `9.OrderFlowDesktop/CLAUDE.md`

---

### APP 1 (Backtester) - Octubre 2026: Header Fusionado + Fix Open Interest + UI Optimizations

**Cambios completados:**
1. **Header Fusionado (40px único)**: Eliminado header duplicado en main.jsx, consolidado todo en BacktestingApp.jsx con position fixed
2. **Fix Open Interest Endpoint**: Corrección de parámetros `Optional[int]` para start/end timestamps + import de typing
3. OI descarga datos a resolución real del timeframe (sin forward-fill/interpolación)
4. Mapeo directo: 1m→5min, 5m→5min, 15m→15min, 1h→1h, 4h→4h
5. MAX_OI_REQUESTS aumentado a 600 para máxima cobertura histórica
6. Backend retorna metadata de cobertura OI (fecha desde/hasta, intervalo)
7. Frontend muestra mensaje informativo con fecha exacta de disponibilidad
8. Helper `_getOICoverageMessage()` centraliza lógica en 3 modos de render

**Archivos modificados:**
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/main.jsx` - Eliminado header duplicado (50px)
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/BacktestingApp.jsx` - Header único con icono, 40px
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/backtesting_styles.css` - Header position fixed, padding-top
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/backtesting/TimeframeTabs.css` - Tabs compactos (26px)
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/drawing/DrawingSidebar.css` - Alineado (top: 40px)
- `1.Altagracia_Crypto_Backtester/Backtester/backend/main.py` - Fix parámetros `Optional[int]` (líneas 5, 633-634)
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/OpenInterestIndicator.js` - metadata, cobertura

**IMPORTANTE**: Después de modificar `main.py`, es necesario **reiniciar el backend** para que los cambios tomen efecto (Ctrl+C y `start_backend.bat`).

### APP 1 (Backtester) - Febrero 2026: Reversion IndicatorPanel + Fix Open Interest Loading

**Problema 1: Intento Fallido de IndicatorPanel con Drag-and-Drop**

Se implementó un sistema de paneles de indicadores separados con funcionalidad de drag-and-drop para reordenar, redimensionar y gestionar indicadores de manera independiente:
- `IndicatorPanel.jsx` - Componente de panel individual con drag handles y resize
- `IndicatorPanel.css` - Estilos profesionales con animaciones y estados drag/drop
- Integración en `MiniChart.jsx` con estado `indicatorLayout` y ref `indicatorBoundsRef`

**Síntomas del fallo:**
- Los indicadores dejaron de aparecer completamente en el gráfico
- El canvas no mostraba ningún indicador después de la integración
- La lógica condicional para renderizar en IndicatorPanel vs canvas directo causaba conflictos
- El renderizado se intentaba hacer en refs de canvas individuales en lugar del canvas principal

**Solución aplicada:** Reversión completa de todos los cambios relacionados con IndicatorPanel

**Archivos revertidos:**
- `MiniChart.jsx`: Eliminado import, estado `indicatorLayout`, ref `indicatorBoundsRef`, lógica condicional, componente JSX
- Restaurado renderizado simple directo en canvas principal con `indicatorManagerRef.current.renderIndicators()`

**Resultado:** Los indicadores volvieron a aparecer correctamente.

**Lección aprendida:**
- El renderizado de indicadores en canvas es extremadamente sensible a la sincronización de bounds y contexts
- Separar indicadores en paneles independientes requiere arquitectura más compleja que la actual
- La lógica condicional para alternar modos de renderizado puede causar race conditions
- Es mejor mantener un sistema de renderizado simple y centralizado para indicadores en canvas

---

**Problema 2: Open Interest Data Loading**

Después de revertir los cambios de IndicatorPanel, el indicador de Open Interest no cargaba datos:
- UI mostraba "no hay datos de open interest para btcusdt"
- Backend no mostraba logs de fetch a Bybit API
- El indicador estaba habilitado pero no disparaba `fetchData()`

**Causa raíz:** Validación de datos incompleta en `IndicatorManager.js` método `updateIndicatorStates()`:

```javascript
// INCORRECTO (línea 332):
if (!indicator.dataMap || indicator.data.length === 0) {
  // Error: dataMap es un Map, necesita .size no .length
}
```

**Solución aplicada:**

```javascript
// CORRECTO:
if (!indicator.dataMap || indicator.dataMap.size === 0 || indicator.data.length === 0) {
  console.log(`[${this.symbol}] 🔄 ${indicator.name} habilitado pero sin datos, recargando...`);
  promises.push(indicator.fetchData());
}
```

**Logging de diagnóstico agregado:**
- `OI State Check` - Verifica estado inicial del indicador
- `OI Data Validation` - Valida presencia de datos y decide si recargar

**Archivos modificados:**
- `1.Altagracia_Crypto_Backtester/Backtester/frontend/src/components/indicators/IndicatorManager.js` - Fix validación Open Interest + logging

**Resultado:** Open Interest ahora carga datos correctamente al estar habilitado.

**Patrón de validación para indicadores backend:**

Todos los indicadores que requieren datos del backend deben validar correctamente en `updateIndicatorStates()`:

```javascript
const backendIndicators = ["VWAP", "Open Interest", "Double Top/Bottom", "Support & Resistance", "Rejection Patterns"];

// En bloque: else if (shouldBeEnabled && wasEnabled)
if (backendIndicators.includes(indicator.name)) {
  // Validación específica por tipo de estructura de datos:

  // Arrays:
  if (indicator.name === "Support & Resistance") {
    if ((!indicator.resistances || indicator.resistances.length === 0) &&
        (!indicator.supports || indicator.supports.length === 0)) {
      promises.push(indicator.fetchData());
    }
  }

  // Maps (usar .size):
  else if (indicator.name === "Open Interest") {
    if (!indicator.dataMap || indicator.dataMap.size === 0 || indicator.data.length === 0) {
      promises.push(indicator.fetchData());
    }
  }

  // Objetos:
  else if (indicator.name === "VWAP") {
    if (!indicator.vwapData || Object.keys(indicator.vwapData || {}).length === 0) {
      promises.push(indicator.fetchData());
    }
  }
}
```

---

# APP 1: ALTAGRACIA CRYPTO BACKTESTER

**Ubicacion:** `1.Altagracia_Crypto_Backtester/Backtester/`

Sistema profesional de backtesting para criptomonedas con analisis avanzado de patrones, volumen y momentum.

## Estructura
